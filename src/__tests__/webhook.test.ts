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
    expect(verifyLemonSqueezySignature(rawBody, validSig.replace(/^./, validSig[0] === 'a' ? 'b' : 'a'), secret)).toBe(false);
    expect(verifyLemonSqueezySignature('', validSig, secret)).toBe(false);
    expect(verifyLemonSqueezySignature(rawBody, '', secret)).toBe(false);
    expect(verifyLemonSqueezySignature(rawBody, validSig, '')).toBe(false);
  });

  it('maps subscription lifecycle and founding order webhook payloads accurately', () => {
    const variantMap: Record<string, 'solo' | 'pro' | 'founding'> = {
      'var-solo': 'solo',
      'var-pro': 'pro',
      'var-founding': 'founding',
    };

    const subCreated = parseBillingWebhookEvent(
      {
        meta: { event_name: 'subscription_created', custom_data: { workspace_id: 'ws-100' } },
        data: {
          id: 'sub-900',
          attributes: {
            variant_id: 'var-pro',
            status: 'active',
            renews_at: '2026-07-15T00:00:00.000Z',
            urls: { customer_portal: 'https://portal.lemonsqueezy.com/sub-900' },
          },
        },
      },
      variantMap
    );
    expect(subCreated).toEqual({
      eventName: 'subscription_created',
      workspaceId: 'ws-100',
      update: {
        plan: 'pro',
        planStatus: 'active',
        subscriptionId: 'sub-900',
        trialEndsAt: null,
        validUntil: '2026-07-15T00:00:00.000Z',
        customerPortalUrl: 'https://portal.lemonsqueezy.com/sub-900',
      },
    });

    const foundingOrder = parseBillingWebhookEvent(
      {
        meta: { event_name: 'order_created', custom_data: { workspace_id: 'ws-200' } },
        data: {
          id: 'ord-555',
          attributes: {
            status: 'paid',
            first_order_item: { variant_id: 'var-founding', product_name: 'PrintCost Founding' },
            urls: { receipt: 'https://receipt.lemonsqueezy.com/ord-555' },
          },
        },
      },
      variantMap
    );
    expect(foundingOrder?.workspaceId).toBe('ws-200');
    expect(foundingOrder?.update.plan).toBe('founding');
    expect(foundingOrder?.update.planStatus).toBe('active');
    expect(foundingOrder?.update.customerPortalUrl).toBe('https://receipt.lemonsqueezy.com/ord-555');

    const unpaidOrder = parseBillingWebhookEvent({
      meta: { event_name: 'order_created', custom_data: { workspace_id: 'ws-200' } },
      data: { id: 'ord-556', attributes: { status: 'pending' } },
    });
    expect(unpaidOrder).toBeNull();

    const canceled = parseBillingWebhookEvent({
      meta: { event_name: 'subscription_cancelled', custom_data: { workspace_id: 'ws-100' } },
      data: {
        id: 'sub-900',
        attributes: {
          variant_name: 'Solo Plan',
          ends_at: '2026-08-01T00:00:00.000Z',
        },
      },
    });
    expect(canceled?.update.plan).toBe('solo');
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
