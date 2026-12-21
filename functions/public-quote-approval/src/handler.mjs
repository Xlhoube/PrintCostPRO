import net from 'node:net';

const PUBLIC_TOKEN_RE = /^[a-zA-Z0-9_-]{6,64}$/;

/**
 * Validate public quote share token format.
 * @param {unknown} token
 * @returns {boolean}
 */
export function isValidPublicToken(token) {
  return typeof token === 'string' && PUBLIC_TOKEN_RE.test(token.trim());
}

/**
 * Validate Web Push subscription endpoint to prevent SSRF via stored endpoints.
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
  const host = parsed.hostname.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  if (!host) return false;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    return false;
  }
  const ipVer = net.isIP(host);
  if (ipVer === 4) {
    const [a, b] = host.split('.').map((n) => Number.parseInt(n, 10));
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  } else if (ipVer === 6) {
    if (
      host === '::' ||
      host === '::1' ||
      /^fe[89ab]/.test(host) ||
      /^f[cd]/.test(host) ||
      host.includes('ffff:')
    ) {
      return false;
    }
  }
  return true;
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
