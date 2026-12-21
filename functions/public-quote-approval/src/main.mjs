import {
  applyDecisionToPublicQuote,
  isSafePushEndpoint,
  isValidPublicToken,
  validateDecisionPayload,
} from './handler.mjs';
import { runSessionWatchdog } from './watchdog.mjs';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://printcostpro-psi.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'tauri://localhost',
  'https://localhost',
];

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const rateBuckets = new Map();

function getHeader(req, name) {
  const headers = req?.headers || {};
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return Array.isArray(value) ? String(value[0] || '') : String(value || '');
    }
  }
  return '';
}

function buildCorsHeaders(req) {
  const raw = (process.env.ALLOWED_ORIGINS || '').trim();
  const allowed = raw
    ? raw.split(',').map((o) => o.trim()).filter(Boolean)
    : DEFAULT_ALLOWED_ORIGINS;
  const origin = getHeader(req, 'origin').trim();
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function checkRateLimit(req, method) {
  const now = Date.now();
  const forwarded = getHeader(req, 'x-forwarded-for').split(',')[0].trim();
  const ip = forwarded || getHeader(req, 'x-real-ip').trim() || 'unknown';
  const key = `${ip}:${method}`;
  const bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.start > RATE_WINDOW_MS) {
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now - v.start > RATE_WINDOW_MS) rateBuckets.delete(k);
      }
    }
    rateBuckets.set(key, { start: now, count: 1 });
    return true;
  }
  if (bucket.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  bucket.count += 1;
  return true;
}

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

async function sendWorkspaceWebPush({
  ctx,
  databaseId,
  pushCol,
  workspaceId,
  quoteId,
  quoteNumber,
  decision,
  approvedByName,
  error,
}) {
  const vapidPublicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const vapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const vapidSubject = (process.env.VAPID_SUBJECT || 'mailto:suporte@printcostpro.com').trim();
  if (!vapidPublicKey || !vapidPrivateKey) {
    return;
  }

  let webpush;
  try {
    const mod = await import('web-push');
    webpush = mod.default || mod;
  } catch {
    // Optional dependency: skip silently if web-push is not installed
    return;
  }

  try {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    const qWs = encodeURIComponent(queryParamEqual('workspaceId', workspaceId));
    const subsRes = await appwriteFetch(
      ctx,
      `/databases/${databaseId}/collections/${pushCol}/documents?queries[]=${qWs}`
    );
    const subs = Array.isArray(subsRes.data?.documents) ? subsRes.data.documents : [];
    if (subs.length === 0) return;

    const title =
      decision === 'approved'
        ? `Orçamento ${quoteNumber} aprovado!`
        : `Orçamento ${quoteNumber} recusado`;
    const body = `${approvedByName} respondeu ao orçamento.`;
    const payload = JSON.stringify({
      title,
      body,
      url: '/app',
      tag: `quote-${quoteId}-${decision}`,
      quoteId,
      decision,
    });

    await Promise.all(
      subs.map(async (subDoc) => {
        if (!subDoc.endpoint || !subDoc.p256dh || !subDoc.auth) return;
        if (!isSafePushEndpoint(subDoc.endpoint)) {
          error?.(`Skipping unsafe Web Push endpoint for subscription ${subDoc.$id}`);
          return;
        }
        try {
          await webpush.sendNotification(
            {
              endpoint: subDoc.endpoint,
              keys: { p256dh: subDoc.p256dh, auth: subDoc.auth },
            },
            payload
          );
        } catch (err) {
          const statusCode = err && typeof err === 'object' ? err.statusCode : undefined;
          if (statusCode === 404 || statusCode === 410) {
            await appwriteFetch(
              ctx,
              `/databases/${databaseId}/collections/${pushCol}/documents/${subDoc.$id}`,
              'DELETE'
            ).catch(() => undefined);
          }
        }
      })
    );
  } catch (err) {
    error?.(`Web Push dispatch failed: ${err?.message || err}`);
  }
}

export default async ({ req, res, log, error }) => {
  const endpoint = (process.env.APPWRITE_ENDPOINT || '').replace(/\/+$/, '');
  const projectId = process.env.APPWRITE_PROJECT_ID || process.env.APPWRITE_FUNCTION_PROJECT_ID || '';
  const apiKey = process.env.APPWRITE_API_KEY || '';
  const databaseId = process.env.APPWRITE_DATABASE_ID || 'printcost_pro';
  const publicQuotesCol = process.env.APPWRITE_COLLECTION_PUBLIC_QUOTES || 'public_quotes';
  const quotesCol = process.env.APPWRITE_COLLECTION_QUOTES || 'quotes';
  const pushCol = process.env.APPWRITE_COLLECTION_PUSH_SUBSCRIPTIONS || 'push_subscriptions';

  if (!endpoint || !projectId || !apiKey) {
    error('Missing Appwrite environment configuration.');
    return res.json({ ok: false, error: 'misconfigured' }, 500);
  }

  const ctx = { endpoint, projectId, apiKey };
  const trigger = String(req.headers?.['x-appwrite-trigger'] || '').toLowerCase();
  if (trigger === 'event' || trigger === 'schedule') {
    return runSessionWatchdog({ req, res, ctx, log, error });
  }

  const corsHeaders = buildCorsHeaders(req);
  const method = String(req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    return res.text('', 204, corsHeaders);
  }

  if (!checkRateLimit(req, method)) {
    return res.json({ ok: false, error: 'rate_limited' }, 429, corsHeaders);
  }

  if (method === 'GET') {
    const token = String(req.query?.token || '').trim();
    if (!token) {
      return res.json({ ok: false, error: 'missing_token' }, 400, corsHeaders);
    }
    if (!isValidPublicToken(token)) {
      return res.json({ ok: false, error: 'invalid_token' }, 400, corsHeaders);
    }

    const q = encodeURIComponent(queryParamEqual('token', token));
    const listRes = await appwriteFetch(
      ctx,
      `/databases/${databaseId}/collections/${publicQuotesCol}/documents?queries[]=${q}`
    );

    const doc = listRes.data?.documents?.[0];
    if (!listRes.ok || !doc) {
      return res.json({ ok: false, error: 'not_found' }, 404, corsHeaders);
    }

    try {
      const quote = JSON.parse(doc.payloadJson);
      return res.json({ ok: true, quote }, 200, corsHeaders);
    } catch {
      return res.json({ ok: false, error: 'corrupt_record' }, 500, corsHeaders);
    }
  }

  if (method === 'POST') {
    let body = req.body;
    if (typeof req.body === 'string') {
      try {
        body = JSON.parse(req.body);
      } catch {
        return res.json({ ok: false, error: 'invalid_json' }, 400, corsHeaders);
      }
    }

    const validation = validateDecisionPayload(body);
    if (!validation.ok) {
      return res.json({ ok: false, error: validation.error }, 400, corsHeaders);
    }

    const { token, decision, approvedByName, clientComment } = validation.value;
    const qToken = encodeURIComponent(queryParamEqual('token', token));
    const listRes = await appwriteFetch(
      ctx,
      `/databases/${databaseId}/collections/${publicQuotesCol}/documents?queries[]=${qToken}`
    );

    const doc = listRes.data?.documents?.[0];
    if (!listRes.ok || !doc) {
      return res.json({ ok: false, error: 'not_found' }, 404, corsHeaders);
    }

    // Fast indexed-field check to narrow concurrent decision TOCTOU window
    if (doc.decision === 'approved' || doc.decision === 'rejected') {
      return res.json(
        { ok: false, error: 'already_decided', existingDecision: doc.decision },
        409,
        corsHeaders
      );
    }

    let currentRecord;
    try {
      currentRecord = JSON.parse(doc.payloadJson);
    } catch {
      return res.json({ ok: false, error: 'corrupt_record' }, 500, corsHeaders);
    }

    const applied = applyDecisionToPublicQuote(
      currentRecord,
      { decision, approvedByName, clientComment },
      new Date().toISOString()
    );
    if (!applied.ok) {
      return res.json(applied, 409, corsHeaders);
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
      return res.json({ ok: false, error: 'update_failed' }, 500, corsHeaders);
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
          clientComment: updatedPublicRecord.clientComment ?? null,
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

    await sendWorkspaceWebPush({
      ctx,
      databaseId,
      pushCol,
      workspaceId: updatedPublicRecord.workspaceId,
      quoteId: updatedPublicRecord.quoteId,
      quoteNumber: updatedPublicRecord.quoteNumber,
      decision: updatedPublicRecord.decision,
      approvedByName: updatedPublicRecord.approvedByName || updatedPublicRecord.clientName || 'Cliente',
      error,
    });

    return res.json({ ok: true, quote: updatedPublicRecord }, 200, corsHeaders);
  }

  return res.json({ ok: false, error: 'method_not_allowed' }, 405, corsHeaders);
};
