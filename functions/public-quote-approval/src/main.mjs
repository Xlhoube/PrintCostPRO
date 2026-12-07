import { applyDecisionToPublicQuote, validateDecisionPayload } from './handler.mjs';

async function appwriteFetch({ endpoint, projectId, apiKey }, path, method = 'GET', body) {
  const res = await fetch(`${endpoint}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-Project': projectId,
      'X-Appwrite-Key': apiKey,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { message: text };
  }
  return { ok: res.ok, status: res.status, data: json };
}

function queryParamEqual(attribute, value) {
  return JSON.stringify({ method: 'equal', attribute, values: [value] });
}

export default async ({ req, res, error }) => {
  const endpoint = (process.env.APPWRITE_ENDPOINT || '').replace(/\/+$/, '');
  const projectId = process.env.APPWRITE_PROJECT_ID || process.env.APPWRITE_FUNCTION_PROJECT_ID || '';
  const apiKey = process.env.APPWRITE_API_KEY || '';
  const databaseId = process.env.APPWRITE_DATABASE_ID || 'printcost_pro';
  const publicQuotesCol = process.env.APPWRITE_COLLECTION_PUBLIC_QUOTES || 'public_quotes';
  const quotesCol = process.env.APPWRITE_COLLECTION_QUOTES || 'quotes';

  if (!endpoint || !projectId || !apiKey) {
    error('Missing Appwrite environment configuration.');
    return res.json({ ok: false, error: 'misconfigured' }, 500);
  }

  const ctx = { endpoint, projectId, apiKey };
  const method = String(req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    const token = String(req.query?.token || '').trim();
    if (!token) {
      return res.json({ ok: false, error: 'missing_token' }, 400);
    }

    const q = encodeURIComponent(queryParamEqual('token', token));
    const listRes = await appwriteFetch(
      ctx,
      `/databases/${databaseId}/collections/${publicQuotesCol}/documents?queries[]=${q}`
    );

    const doc = listRes.data?.documents?.[0];
    if (!listRes.ok || !doc) {
      return res.json({ ok: false, error: 'not_found' }, 404);
    }

    try {
      const quote = JSON.parse(doc.payloadJson);
      return res.json({ ok: true, quote }, 200);
    } catch {
      return res.json({ ok: false, error: 'corrupt_record' }, 500);
    }
  }

  if (method === 'POST') {
    let body = req.body;
    if (typeof req.body === 'string') {
      try {
        body = JSON.parse(req.body);
      } catch {
        return res.json({ ok: false, error: 'invalid_json' }, 400);
      }
    }

    const validation = validateDecisionPayload(body);
    if (!validation.ok) {
      return res.json({ ok: false, error: validation.error }, 400);
    }

    const { token, decision, approvedByName, clientComment } = validation.value;
    const qToken = encodeURIComponent(queryParamEqual('token', token));
    const listRes = await appwriteFetch(
      ctx,
      `/databases/${databaseId}/collections/${publicQuotesCol}/documents?queries[]=${qToken}`
    );

    const doc = listRes.data?.documents?.[0];
    if (!listRes.ok || !doc) {
      return res.json({ ok: false, error: 'not_found' }, 404);
    }

    let currentRecord;
    try {
      currentRecord = JSON.parse(doc.payloadJson);
    } catch {
      return res.json({ ok: false, error: 'corrupt_record' }, 500);
    }

    const applied = applyDecisionToPublicQuote(
      currentRecord,
      { decision, approvedByName, clientComment },
      new Date().toISOString()
    );
    if (!applied.ok) {
      return res.json(applied, 409);
    }

    const { updatedPublicRecord, quoteStatus } = applied;

    const patchPublic = await appwriteFetch(
      ctx,
      `/databases/${databaseId}/collections/${publicQuotesCol}/documents/${doc.$id}`,
      'PATCH',
      {
        data: {
          decision: updatedPublicRecord.decision,
          decidedAt: updatedPublicRecord.decidedAt,
          approvedByName: updatedPublicRecord.approvedByName,
          clientComment: updatedPublicRecord.clientComment,
          payloadJson: JSON.stringify(updatedPublicRecord),
        },
      }
    );

    if (!patchPublic.ok) {
      return res.json({ ok: false, error: 'update_failed' }, 500);
    }

    // Also sync decision status back to the workspace quote document
    const qWs = encodeURIComponent(queryParamEqual('workspaceId', updatedPublicRecord.workspaceId));
    const qId = encodeURIComponent(queryParamEqual('quoteId', updatedPublicRecord.quoteId));
    const quoteList = await appwriteFetch(
      ctx,
      `/databases/${databaseId}/collections/${quotesCol}/documents?queries[]=${qWs}&queries[]=${qId}`
    );

    const quoteDoc = quoteList.data?.documents?.[0];
    if (quoteList.ok && quoteDoc) {
      try {
        const parsedQuote = JSON.parse(quoteDoc.payloadJson);
        const nowIso = updatedPublicRecord.decidedAt;
        const updatedSavedQuote = {
          ...parsedQuote,
          status: quoteStatus,
          updatedAt: nowIso,
          publicToken: token,
          approvedAt: nowIso,
          approvedByName,
          draft: {
            ...parsedQuote.draft,
            status: quoteStatus,
          },
        };
        await appwriteFetch(
          ctx,
          `/databases/${databaseId}/collections/${quotesCol}/documents/${quoteDoc.$id}`,
          'PATCH',
          {
            data: {
              status: quoteStatus,
              updatedAt: nowIso,
              payloadJson: JSON.stringify(updatedSavedQuote),
            },
          }
        );
      } catch {
        // Non-fatal if private quote doc sync fails
      }
    }

    return res.json({ ok: true, quote: updatedPublicRecord }, 200);
  }

  return res.json({ ok: false, error: 'method_not_allowed' }, 405);
};
