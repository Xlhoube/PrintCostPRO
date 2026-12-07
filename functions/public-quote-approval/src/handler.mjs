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

  if (!token || !/^[a-zA-Z0-9_-]{6,64}$/.test(token)) {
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
