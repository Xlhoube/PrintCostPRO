import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  canApplyBillingUpdate,
  isValidWorkspaceId,
  parseBillingWebhookEvent,
  sanitizeHttpsUrl,
  verifyLemonSqueezySignature,
} from '../../functions/billing-webhook/src/handler.mjs';

describe('Lemon Squeezy Billing Webhook Handler', () => {
  it('verifies HMAC-SHA256 signatures cleanly and rejects forged or malformed headers', () => {
    const secret = 'test_webhook_secret_123';
    const rawBody = JSON.stringify({ meta: { event_name: 'subscription_created' } });
    const validSig = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');

    expect(verifyLemonSqueezySignature(rawBody, validSig, secret)).toBe(true);
    expect(verifyLemonSqueezySignature(rawBody, validSig.toUpperCase(), secret)).toBe(true);
    expect(verifyLemonSqueezySignature(rawBody, 'deadbeef', secret)).toBe(false);
    expect(
      verifyLemonSqueezySignature(
        rawBody,
        validSig.replace(/^./, validSig[0] === 'a' ? 'b' : 'a'),
        secret
      )
    ).toBe(false);
    expect(verifyLemonSqueezySignature('', validSig, secret)).toBe(false);
    expect(verifyLemonSqueezySignature(rawBody, '', secret)).toBe(false);
    expect(verifyLemonSqueezySignature(rawBody, validSig, '')).toBe(false);
  });

  it('maps quarterly, semiannual, and annual Cloud Pro subscriptions and ignores Local Lifetime orders', () => {
    const variantMap: Record<string, 'lifetime' | 'cloud'> = {
      'var-cloud-q': 'cloud',
      'var-cloud-s': 'cloud',
      'var-cloud-a': 'cloud',
      'var-local': 'lifetime',
    };

    const quarterlyCreated = parseBillingWebhookEvent(
      {
        meta: { event_name: 'subscription_created', custom_data: { workspace_id: 'ws-100' } },
        data: {
          id: 'sub-900',
          attributes: {
            variant_id: 'var-cloud-q',
            status: 'active',
            renews_at: '2026-09-15T00:00:00.000Z',
            urls: { customer_portal: 'https://portal.lemonsqueezy.com/sub-900' },
          },
        },
      },
      variantMap
    );
    expect(quarterlyCreated).toEqual({
      eventName: 'subscription_created',
      workspaceId: 'ws-100',
      update: {
        plan: 'cloud',
        planStatus: 'active',
        subscriptionId: 'sub-900',
        trialEndsAt: null,
        validUntil: '2026-09-15T00:00:00.000Z',
        customerPortalUrl: 'https://portal.lemonsqueezy.com/sub-900',
      },
    });

    const semiannualUpdated = parseBillingWebhookEvent(
      {
        meta: { event_name: 'subscription_updated', custom_data: { workspace_id: 'ws-101' } },
        data: {
          id: 'sub-901',
          attributes: {
            variant_id: 'var-cloud-s',
            status: 'active',
            renews_at: '2026-12-15T00:00:00.000Z',
          },
        },
      },
      variantMap
    );
    expect(semiannualUpdated?.update.plan).toBe('cloud');
    expect(semiannualUpdated?.update.planStatus).toBe('active');

    // Local Lifetime single-payment orders do NOT mutate Appwrite workspaces
    const localLifetimeOrder = parseBillingWebhookEvent(
      {
        meta: { event_name: 'order_created', custom_data: { workspace_id: 'ws-200' } },
        data: {
          id: 'ord-555',
          attributes: {
            status: 'paid',
            first_order_item: { variant_id: 'var-local', product_name: 'PrintCost Pro Local Lifetime' },
            urls: { receipt: 'https://receipt.lemonsqueezy.com/ord-555' },
          },
        },
      },
      variantMap
    );
    expect(localLifetimeOrder).toBeNull();

    // Paid Cloud annual one-off order updates workspace to cloud
    const paidCloudOrder = parseBillingWebhookEvent(
      {
        meta: { event_name: 'order_created', custom_data: { workspace_id: 'ws-201' } },
        data: {
          id: 'ord-556',
          attributes: {
            status: 'paid',
            first_order_item: { variant_id: 'var-cloud-a', product_name: 'PrintCost Cloud Pro' },
            urls: { receipt: 'https://receipt.lemonsqueezy.com/ord-556' },
          },
        },
      },
      variantMap
    );
    expect(paidCloudOrder?.update.plan).toBe('cloud');
    expect(paidCloudOrder?.update.planStatus).toBe('active');
    expect(paidCloudOrder?.update.customerPortalUrl).toBe('https://receipt.lemonsqueezy.com/ord-556');

    const unpaidOrder = parseBillingWebhookEvent({
      meta: { event_name: 'order_created', custom_data: { workspace_id: 'ws-200' } },
      data: { id: 'ord-557', attributes: { status: 'pending' } },
    });
    expect(unpaidOrder).toBeNull();

    const canceled = parseBillingWebhookEvent({
      meta: { event_name: 'subscription_cancelled', custom_data: { workspace_id: 'ws-100' } },
      data: {
        id: 'sub-900',
        attributes: {
          variant_name: 'Cloud Pro Annual',
          ends_at: '2026-08-01T00:00:00.000Z',
        },
      },
    });
    expect(canceled?.update.plan).toBe('cloud');
    expect(canceled?.update.planStatus).toBe('canceled');

    const expired = parseBillingWebhookEvent({
      meta: { event_name: 'subscription_expired', custom_data: { workspace_id: 'ws-100' } },
      data: { id: 'sub-900', attributes: { ends_at: '2026-08-01T00:00:00.000Z' } },
    });
    expect(expired?.update.plan).toBe('free');
    expect(expired?.update.planStatus).toBe('expired');

    const failedPayment = parseBillingWebhookEvent({
      meta: { event_name: 'subscription_payment_failed', custom_data: { workspace_id: 'ws-100' } },
      data: { id: 'sub-900', attributes: {} },
    });
    expect(failedPayment?.update.planStatus).toBe('past_due');

    expect(
      parseBillingWebhookEvent({
        meta: { event_name: 'subscription_created' },
        data: { id: 'sub-1', attributes: {} },
      })
    ).toBeNull();
  });

  it('guards against path injection, cross-tenant downgrades, fail-open mappings, and bad URLs', () => {
    expect(isValidWorkspaceId('ws_123-abc')).toBe(true);
    expect(isValidWorkspaceId('../quotes/1')).toBe(false);
    expect(isValidWorkspaceId('ws/bad')).toBe(false);
    expect(isValidWorkspaceId('ws with space')).toBe(false);
    expect(
      parseBillingWebhookEvent({
        meta: { event_name: 'subscription_expired', custom_data: { workspace_id: '../quotes/1' } },
        data: { id: 'sub-evil', attributes: {} },
      })
    ).toBeNull();

    expect(sanitizeHttpsUrl('https://portal.lemonsqueezy.com/sub-1')).toBe(
      'https://portal.lemonsqueezy.com/sub-1'
    );
    expect(sanitizeHttpsUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeHttpsUrl('http://insecure.example.com')).toBeNull();

    // Fail closed on unknown variant & unknown status
    expect(
      parseBillingWebhookEvent({
        meta: { event_name: 'subscription_created', custom_data: { workspace_id: 'ws-1' } },
        data: { id: 'sub-1', attributes: { variant_name: 'Mystery Bundle', status: 'active' } },
      })
    ).toBeNull();
    expect(
      parseBillingWebhookEvent({
        meta: { event_name: 'subscription_updated', custom_data: { workspace_id: 'ws-1' } },
        data: { id: 'sub-1', attributes: { variant_name: 'Cloud Pro', status: 'weird_state' } },
      })
    ).toBeNull();

    // Respect quarterly / semiannual / annual durations on order_created
    const nowMs = Date.now();
    const qOrder = parseBillingWebhookEvent(
      {
        meta: { event_name: 'order_created', custom_data: { workspace_id: 'ws-1' } },
        data: {
          id: 'ord-q',
          attributes: { status: 'paid', first_order_item: { variant_id: 'vq', product_name: 'Cloud Pro' } },
        },
      },
      { vq: 'cloud' },
      { vq: 90 }
    );
    const qDays = Math.round((Date.parse(qOrder!.update.validUntil!) - nowMs) / 86_400_000);
    expect(qDays).toBeGreaterThanOrEqual(89);
    expect(qDays).toBeLessThanOrEqual(91);

    // Cross-tenant subscription mismatch blocked
    const existingWs = {
      plan: 'cloud',
      planStatus: 'active',
      subscriptionId: 'sub-victim',
    };
    const forgedExpire = parseBillingWebhookEvent({
      meta: { event_name: 'subscription_expired', custom_data: { workspace_id: 'ws-victim' } },
      data: { id: 'sub-attacker', attributes: {} },
    })!;
    expect(canApplyBillingUpdate(existingWs, forgedExpire)).toEqual({
      ok: false,
      error: 'subscription_mismatch',
    });

    const forgedCreate = parseBillingWebhookEvent({
      meta: { event_name: 'subscription_created', custom_data: { workspace_id: 'ws-victim' } },
      data: { id: 'sub-attacker', attributes: { variant_name: 'Cloud Pro Annual', status: 'active' } },
    })!;
    expect(canApplyBillingUpdate(existingWs, forgedCreate)).toEqual({
      ok: false,
      error: 'active_subscription_conflict',
    });

    const legitimateExpire = parseBillingWebhookEvent({
      meta: { event_name: 'subscription_expired', custom_data: { workspace_id: 'ws-victim' } },
      data: { id: 'sub-victim', attributes: {} },
    })!;
    expect(canApplyBillingUpdate(existingWs, legitimateExpire)).toEqual({ ok: true });

    // Trial kill (existing subscriptionId null) and empty incoming subscriptionId must be blocked
    const trialWs = { plan: 'free', planStatus: 'trialing', subscriptionId: null };
    expect(canApplyBillingUpdate(trialWs, forgedExpire)).toEqual({
      ok: false,
      error: 'subscription_mismatch',
    });
    const emptySubExpire = parseBillingWebhookEvent({
      meta: { event_name: 'subscription_expired', custom_data: { workspace_id: 'ws-victim' } },
      data: { id: '', attributes: {} },
    })!;
    expect(canApplyBillingUpdate(existingWs, emptySubExpire)).toEqual({
      ok: false,
      error: 'subscription_mismatch',
    });

    // Hijacking past_due subscription with another checkout must be blocked
    const pastDueWs = { plan: 'cloud', planStatus: 'past_due', subscriptionId: 'sub-victim' };
    expect(canApplyBillingUpdate(pastDueWs, forgedCreate)).toEqual({
      ok: false,
      error: 'active_subscription_conflict',
    });

    // Out-of-order / stale webhook events must be rejected
    const stampedWs = {
      plan: 'cloud',
      planStatus: 'active',
      subscriptionId: 'sub-victim',
      updatedAt: '2026-12-20T12:00:00.000Z',
    };
    const staleUpdate = parseBillingWebhookEvent({
      meta: { event_name: 'subscription_cancelled', custom_data: { workspace_id: 'ws-victim' } },
      data: { id: 'sub-victim', attributes: { updated_at: '2026-12-19T12:00:00.000Z' } },
    })!;
    expect(canApplyBillingUpdate(stampedWs, staleUpdate)).toEqual({
      ok: false,
      error: 'stale_event',
    });

    // order_created anchors validUntil to attrs.created_at so replaying cannot extend access
    const anchoredOrder = parseBillingWebhookEvent(
      {
        meta: { event_name: 'order_created', custom_data: { workspace_id: 'ws-1' } },
        data: {
          id: 'ord-old',
          attributes: {
            status: 'paid',
            created_at: '2026-01-01T00:00:00.000Z',
            first_order_item: { variant_id: 'vq', product_name: 'Cloud Pro' },
          },
        },
      },
      { vq: 'cloud' },
      { vq: 90 }
    );
    expect(anchoredOrder?.update.validUntil).toBe('2026-04-01T00:00:00.000Z');
  });
});
