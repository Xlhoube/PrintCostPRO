const PUBLIC_TOKEN_RE = /^[a-zA-Z0-9_-]{6,64}$/;

const ALLOWED_PUSH_EXACT_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
  'web.push.apple.com',
]);

const ALLOWED_PUSH_SUFFIXES = [
  '.push.services.mozilla.com',
  '.notify.windows.com',
  '.push.apple.com',
];

/**
 * Validate public quote share token format.
 * @param {unknown} token
 * @returns {boolean}
 */
export function isValidPublicToken(token) {
  return typeof token === 'string' && PUBLIC_TOKEN_RE.test(token.trim());
}

/**
 * Strip internal tenant identifiers (workspaceId, quoteId) before returning
 * a public quote record to anonymous viewers.
 * @param {any} record
 */
export function sanitizePublicQuoteForClient(record) {
  if (!record || typeof record !== 'object') return record;
  const { workspaceId: _w, quoteId: _q, ...safe } = record;
  return safe;
}

/**
 * Validate Web Push subscription endpoint against an explicit allowlist of
 * official Web Push service hosts on HTTPS port 443 to prevent SSRF.
 * @param {unknown} rawUrl
 * @returns {boolean}
 */
export function isSafePushEndpoint(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;
  const host = parsed.hostname.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  if (!host) return false;
  if (ALLOWED_PUSH_EXACT_HOSTS.has(host)) return true;
  return ALLOWED_PUSH_SUFFIXES.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
}

/**
 * Validate incoming public quote approval/rejection payload.
 * @param {unknown} body
 */
export function validateDecisionPayload(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'invalid_payload' };
  }
  const obj = /** @type {Record<string, unknown>} */ (body);
  const token = typeof obj.token === 'string' ? obj.token.trim() : '';
  const decision = typeof obj.decision === 'string' ? obj.decision.trim().toLowerCase() : '';
  const approvedByName =
    typeof obj.approvedByName === 'string' ? obj.approvedByName.trim().slice(0, 120) : '';
  const clientComment =
    typeof obj.clientComment === 'string' ? obj.clientComment.trim().slice(0, 500) : '';

  if (!isValidPublicToken(token)) {
    return { ok: false, error: 'invalid_token' };
  }

  if (decision !== 'approved' && decision !== 'rejected') {
    return { ok: false, error: 'invalid_decision' };
  }

  if (!approvedByName) {
    return { ok: false, error: 'missing_approver_name' };
  }

  return {
    ok: true,
    value: {
      token,
      decision: /** @type {'approved' | 'rejected'} */ (decision),
      approvedByName,
      clientComment: clientComment || null,
    },
  };
}

/**
 * Apply client decision immutably onto a PublicQuoteRecord.
 * Prevents overwriting an already finalized decision.
 * @param {any} record
 * @param {{ decision: 'approved' | 'rejected'; approvedByName: string; clientComment: string | null }} input
 * @param {string} nowIso
 */
export function applyDecisionToPublicQuote(record, input, nowIso = new Date().toISOString()) {
  if (!record || typeof record !== 'object') {
    return { ok: false, error: 'not_found' };
  }

  if (record.decision === 'approved' || record.decision === 'rejected') {
    return { ok: false, error: 'already_decided', existingDecision: record.decision };
  }

  const updatedPublicRecord = {
    ...record,
    decision: input.decision,
    decidedAt: nowIso,
    approvedByName: input.approvedByName,
    clientComment: input.clientComment,
  };

  return {
    ok: true,
    updatedPublicRecord,
    quoteStatus: input.decision,
  };
}
