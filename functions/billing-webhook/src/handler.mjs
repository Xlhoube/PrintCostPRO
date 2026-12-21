import crypto from 'node:crypto';

const WORKSPACE_ID_RE = /^[a-zA-Z0-9_-]{1,36}$/;

/**
 * Verify a Lemon Squeezy custom_data.workspace_id before interpolating into Appwrite API URLs.
 * @param {unknown} id
 * @returns {boolean}
 */
export function isValidWorkspaceId(id) {
  return typeof id === 'string' && WORKSPACE_ID_RE.test(id.trim());
}

/**
 * Accept only valid HTTPS URLs for customer portal / receipt links.
 * @param {unknown} rawUrl
 * @returns {string | null}
 */
export function sanitizeHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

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
  if (
    combined.includes('cloud') ||
    combined.includes('pro') ||
    combined.includes('quarterly') ||
    combined.includes('trimestr') ||
    combined.includes('semiannual') ||
    combined.includes('semestr') ||
    combined.includes('annual') ||
    combined.includes('anual')
  ) {
    return 'cloud';
  }
  return 'unknown';
}

function resolveOrderDurationDays(variantId, variantName, productName, variantDurations) {
  if (variantId && variantDurations && Number.isFinite(Number(variantDurations[variantId]))) {
    return Math.max(1, Math.floor(Number(variantDurations[variantId])));
  }
  const combined = `${variantName || ''} ${productName || ''}`.toLowerCase();
  if (combined.includes('quarterly') || combined.includes('trimestr')) {
    return 90;
  }
  if (combined.includes('semiannual') || combined.includes('semestr')) {
    return 180;
  }
  if (combined.includes('annual') || combined.includes('anual') || combined.includes('year')) {
    return 365;
  }
  return 30;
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
      return null;
  }
}

/**
 * Guard against cross-tenant subscription hijacking / downgrade DoS.
 * @param {any} existingWorkspace
 * @param {any} parsed
 */
export function canApplyBillingUpdate(existingWorkspace, parsed) {
  if (!existingWorkspace || typeof existingWorkspace !== 'object') {
    return { ok: false, error: 'workspace_not_found' };
  }

  const existingSubId = existingWorkspace.subscriptionId
    ? String(existingWorkspace.subscriptionId).trim()
    : '';
  const incomingSubId = parsed?.update?.subscriptionId
    ? String(parsed.update.subscriptionId).trim()
    : '';
  const eventName = String(parsed?.eventName || '');

  const lifecycleEvents = new Set([
    'subscription_cancelled',
    'subscription_expired',
    'subscription_payment_failed',
    'subscription_updated',
    'subscription_resumed',
    'subscription_unpaused',
  ]);

  if (lifecycleEvents.has(eventName)) {
    if (!existingSubId || !incomingSubId || existingSubId !== incomingSubId) {
      return { ok: false, error: 'subscription_mismatch' };
    }
  }

  if (eventName === 'subscription_created' || eventName === 'order_created') {
    const isProtectedStatus =
      existingWorkspace.planStatus === 'active' || existingWorkspace.planStatus === 'past_due';
    if (isProtectedStatus && existingSubId && incomingSubId && existingSubId !== incomingSubId) {
      return { ok: false, error: 'active_subscription_conflict' };
    }
  }

  if (existingWorkspace.updatedAt && parsed?.eventUpdatedAt) {
    const existingMs = Date.parse(String(existingWorkspace.updatedAt));
    const incomingMs = Date.parse(String(parsed.eventUpdatedAt));
    if (Number.isFinite(existingMs) && Number.isFinite(incomingMs) && incomingMs < existingMs) {
      return { ok: false, error: 'stale_event' };
    }
  }

  return { ok: true };
}

/**
 * Parse a Lemon Squeezy webhook payload into a workspace update payload.
 * Fails closed on invalid workspaceId, unknown variant, or unknown status.
 * @param {any} payload
 * @param {Record<string, 'lifetime' | 'cloud'>} variantMap
 * @param {Record<string, number>} variantDurations
 */
export function parseBillingWebhookEvent(payload, variantMap = {}, variantDurations = {}) {
  const eventName = payload?.meta?.event_name;
  const rawWorkspaceId = payload?.meta?.custom_data?.workspace_id;

  if (!eventName || typeof rawWorkspaceId !== 'string') {
    return null;
  }

  const workspaceId = rawWorkspaceId.trim();
  if (!isValidWorkspaceId(workspaceId)) {
    return null;
  }

  const attrs = payload?.data?.attributes || {};
  const variantId = String(attrs?.variant_id ?? attrs?.first_order_item?.variant_id ?? '');
  const variantName = attrs?.variant_name;
  const productName = attrs?.product_name || attrs?.first_order_item?.product_name;
  const resolvedPlan = resolvePlanFromVariant(variantId, variantName, productName, variantMap);

  const rawEventUpdatedAt =
    typeof attrs?.updated_at === 'string' && attrs.updated_at.trim()
      ? attrs.updated_at.trim()
      : typeof attrs?.created_at === 'string' && attrs.created_at.trim()
      ? attrs.created_at.trim()
      : null;

  const withTimestamp = (result) =>
    rawEventUpdatedAt ? { ...result, eventUpdatedAt: rawEventUpdatedAt } : result;

  if (eventName === 'order_created') {
    if (String(attrs?.status || '').toLowerCase() !== 'paid') {
      return null;
    }
    // Local Lifetime licenses run without Appwrite Cloud and are activated via License Keys
    if (resolvedPlan !== 'cloud') {
      return null;
    }
    const durationDays = resolveOrderDurationDays(variantId, variantName, productName, variantDurations);
    const createdMs = typeof attrs?.created_at === 'string' ? Date.parse(attrs.created_at) : Number.NaN;
    const anchorDate = Number.isFinite(createdMs) ? new Date(createdMs) : new Date();
    const validUntil = new Date(anchorDate.getTime());
    validUntil.setUTCDate(validUntil.getUTCDate() + durationDays);
    return withTimestamp({
      eventName,
      workspaceId,
      update: {
        plan: 'cloud',
        planStatus: 'active',
        subscriptionId: String(payload?.data?.id ?? ''),
        validUntil: validUntil.toISOString(),
        trialEndsAt: null,
        customerPortalUrl: sanitizeHttpsUrl(attrs?.urls?.receipt),
      },
    });
  }

  if (
    eventName === 'subscription_created' ||
    eventName === 'subscription_updated' ||
    eventName === 'subscription_resumed' ||
    eventName === 'subscription_unpaused'
  ) {
    if (resolvedPlan !== 'cloud') {
      return null;
    }
    const mappedStatus = mapLemonSqueezyStatus(attrs?.status);
    if (!mappedStatus) {
      return null;
    }
    return withTimestamp({
      eventName,
      workspaceId,
      update: {
        plan: 'cloud',
        planStatus: mappedStatus,
        subscriptionId: String(payload?.data?.id ?? ''),
        trialEndsAt: attrs?.trial_ends_at ?? null,
        validUntil: attrs?.ends_at ?? attrs?.renews_at ?? null,
        customerPortalUrl: sanitizeHttpsUrl(attrs?.urls?.customer_portal),
      },
    });
  }

  if (eventName === 'subscription_cancelled') {
    return withTimestamp({
      eventName,
      workspaceId,
      update: {
        plan: 'cloud',
        planStatus: 'canceled',
        subscriptionId: String(payload?.data?.id ?? ''),
        validUntil: attrs?.ends_at ?? null,
        customerPortalUrl: sanitizeHttpsUrl(attrs?.urls?.customer_portal),
      },
    });
  }

  if (eventName === 'subscription_expired') {
    return withTimestamp({
      eventName,
      workspaceId,
      update: {
        plan: 'free',
        planStatus: 'expired',
        subscriptionId: String(payload?.data?.id ?? ''),
        validUntil: attrs?.ends_at ?? null,
      },
    });
  }

  if (eventName === 'subscription_payment_failed') {
    return withTimestamp({
      eventName,
      workspaceId,
      update: {
        planStatus: 'past_due',
        subscriptionId: String(payload?.data?.id ?? ''),
      },
    });
  }

  return null;
}
