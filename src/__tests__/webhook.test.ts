import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  parseBillingWebhookEvent,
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
});
