import crypto from 'node:crypto';

/**
 * Verify Lemon Squeezy X-Signature HMAC-SHA256 header using constant-time comparison.
 * @param {string} rawBody
 * @param {string} signatureHeader
 * @param {string} secret
 * @returns {boolean}
 */
export function verifyLemonSqueezySignature(rawBody, signatureHeader, secret) {
  if (!rawBody || !signatureHeader || !secret) return false;

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('hex');

  const receivedHex = String(signatureHeader).trim().toLowerCase();
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const receivedBuf = Buffer.from(receivedHex, 'utf8');

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

function resolvePlanFromVariant(variantId, variantName, productName, variantMap) {
  if (variantId && variantMap && variantMap[variantId]) {
    return variantMap[variantId];
  }
  const combined = `${variantName || ''} ${productName || ''}`.toLowerCase();
  if (
    combined.includes('local') ||
    combined.includes('lifetime') ||
    combined.includes('vitalici') ||
    combined.includes('vitalíc')
  ) {
    return 'lifetime';
  }
  return 'cloud';
}

function mapLemonSqueezyStatus(lsStatus) {
  switch (String(lsStatus || '').toLowerCase()) {
    case 'active':
      return 'active';
    case 'on_trial':
      return 'trialing';
    case 'past_due':
    case 'unpaid':
      return 'past_due';
    case 'cancelled':
    case 'canceled':
    case 'paused':
      return 'canceled';
    case 'expired':
      return 'expired';
    default:
      return 'active';
  }
}

/**
 * Parse a Lemon Squeezy webhook payload into a workspace update payload.
 * @param {any} payload
 * @param {Record<string, 'lifetime' | 'cloud'>} variantMap
 */
export function parseBillingWebhookEvent(payload, variantMap = {}) {
  const eventName = payload?.meta?.event_name;
  const workspaceId = payload?.meta?.custom_data?.workspace_id;

  if (!eventName || !workspaceId) {
    return null;
  }

  const attrs = payload?.data?.attributes || {};
  const variantId = String(attrs?.variant_id ?? attrs?.first_order_item?.variant_id ?? '');
  const resolvedPlan = resolvePlanFromVariant(
    variantId,
    attrs?.variant_name,
    attrs?.product_name || attrs?.first_order_item?.product_name,
    variantMap
  );

  if (eventName === 'order_created') {
    if (String(attrs?.status || '').toLowerCase() !== 'paid') {
      return null;
    }
    // Local Lifetime licenses run without Appwrite Cloud and are activated via License Keys
    if (resolvedPlan === 'lifetime') {
      return null;
    }
    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + 365);
    return {
      eventName,
      workspaceId: String(workspaceId),
      update: {
        plan: 'cloud',
        planStatus: 'active',
        subscriptionId: String(payload?.data?.id ?? ''),
        validUntil: validUntil.toISOString(),
        trialEndsAt: null,
        customerPortalUrl: attrs?.urls?.receipt ?? null,
      },
    };
  }

  if (
    eventName === 'subscription_created' ||
    eventName === 'subscription_updated' ||
    eventName === 'subscription_resumed' ||
    eventName === 'subscription_unpaused'
  ) {
    return {
      eventName,
      workspaceId: String(workspaceId),
      update: {
        plan: 'cloud',
        planStatus: mapLemonSqueezyStatus(attrs?.status),
        subscriptionId: String(payload?.data?.id ?? ''),
        trialEndsAt: attrs?.trial_ends_at ?? null,
        validUntil: attrs?.ends_at ?? attrs?.renews_at ?? null,
        customerPortalUrl: attrs?.urls?.customer_portal ?? null,
      },
    };
  }

  if (eventName === 'subscription_cancelled') {
    return {
      eventName,
      workspaceId: String(workspaceId),
      update: {
        plan: 'cloud',
        planStatus: 'canceled',
        subscriptionId: String(payload?.data?.id ?? ''),
        validUntil: attrs?.ends_at ?? null,
        customerPortalUrl: attrs?.urls?.customer_portal ?? null,
      },
    };
  }

  if (eventName === 'subscription_expired') {
    return {
      eventName,
      workspaceId: String(workspaceId),
      update: {
        plan: 'free',
        planStatus: 'expired',
        subscriptionId: String(payload?.data?.id ?? ''),
        validUntil: attrs?.ends_at ?? null,
      },
    };
  }

  if (eventName === 'subscription_payment_failed') {
    return {
      eventName,
      workspaceId: String(workspaceId),
      update: {
        planStatus: 'past_due',
        subscriptionId: String(payload?.data?.id ?? ''),
      },
    };
  }

  return null;
}
