import https from 'node:https';
import {
  assertAllowedTargetUrl,
  signPayloadHmacSha256,
  validateBridgeRequest,
} from './handler.mjs';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://printcostpro-psi.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'https://localhost',
];

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const MAX_RATE_BUCKETS = 5000;

function checkUserRateLimit(rateBuckets, userId) {
  const now = Date.now();
  const key = userId || 'unknown';
  const bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.start > RATE_WINDOW_MS) {
    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now - v.start > RATE_WINDOW_MS) rateBuckets.delete(k);
      }
      while (rateBuckets.size >= MAX_RATE_BUCKETS) {
        const oldestKey = rateBuckets.keys().next().value;
        if (oldestKey === undefined) break;
        rateBuckets.delete(oldestKey);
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

function sendPinnedHttpsRequest({
  url,
  resolvedAddress,
  resolvedFamily,
  headers,
  body,
  timeoutMs = 15000,
}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const bareHost = parsed.hostname.replace(/^\[|\]$/g, '');
    const req = https.request(
      {
        hostname: bareHost,
        port: parsed.port ? Number.parseInt(parsed.port, 10) : 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: 'POST',
        headers: {
          ...headers,
          'Content-Length': String(Buffer.byteLength(body, 'utf8')),
        },
        servername: bareHost,
        timeout: timeoutMs,
        lookup: (_host, opts, cb) => {
          if (opts && opts.all) {
            cb(null, [{ address: resolvedAddress, family: resolvedFamily }]);
          } else {
            cb(null, resolvedAddress, resolvedFamily);
          }
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        res.resume();
        res.destroy();
        resolve({ status });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('upstream_timeout'));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function getAllowedOrigins() {
  const raw = (process.env.ALLOWED_ORIGINS || '').trim();
  if (!raw) return DEFAULT_ALLOWED_ORIGINS;
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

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
  const origin = getHeader(req, 'origin').trim();
  const allowed = getAllowedOrigins();
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Appwrite-JWT',
    Vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    return { headers, originAllowed: true };
  }
  if (!origin) {
    return { headers, originAllowed: true };
  }
  return { headers, originAllowed: false };
}

function extractJwt(req) {
  const auth = getHeader(req, 'authorization').trim();
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return getHeader(req, 'x-appwrite-jwt').trim();
}

async function verifyCallerAuth(req) {
  const appwriteUserId = getHeader(req, 'x-appwrite-user-id').trim();
  if (appwriteUserId) {
    return { ok: true, userId: appwriteUserId };
  }

  const jwt = extractJwt(req);
  if (!jwt) {
    return { ok: false, status: 401, error: 'unauthorized' };
  }

  const endpoint = (process.env.APPWRITE_ENDPOINT || '').replace(/\/+$/, '');
  const projectId = process.env.APPWRITE_PROJECT_ID || process.env.APPWRITE_FUNCTION_PROJECT_ID || '';
  if (!endpoint || !projectId) {
    return { ok: false, status: 500, error: 'misconfigured' };
  }

  try {
    const accountRes = await fetch(`${endpoint}/account`, {
      method: 'GET',
      headers: {
        'X-Appwrite-Project': projectId,
        'X-Appwrite-JWT': jwt,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!accountRes.ok) {
      return { ok: false, status: 401, error: 'unauthorized' };
    }
    const account = await accountRes.json().catch(() => null);
    if (!account || typeof account.$id !== 'string' || !account.$id) {
      return { ok: false, status: 401, error: 'unauthorized' };
    }
    return { ok: true, userId: account.$id };
  } catch {
    return { ok: false, status: 401, error: 'unauthorized' };
  }
}

export function createAccountingBridgeHandler(deps = {}) {
  const {
    lookupFn,
    sendRequest = sendPinnedHttpsRequest,
    rateBuckets = new Map(),
  } = deps;

  return async ({ req, res, log, error }) => {
    const { headers: corsHeaders, originAllowed } = buildCorsHeaders(req);
    if (!originAllowed) {
      return res.json({ ok: false, error: 'origin_not_allowed' }, 403, corsHeaders);
    }

    const method = String(req.method || 'POST').toUpperCase();

    if (method === 'OPTIONS') {
      return res.text('', 204, corsHeaders);
    }

    if (method !== 'POST') {
      return res.json({ ok: false, error: 'method_not_allowed' }, 405, corsHeaders);
    }

    const authCheck = await verifyCallerAuth(req);
    if (!authCheck.ok) {
      return res.json({ ok: false, error: authCheck.error }, authCheck.status, corsHeaders);
    }

    if (!checkUserRateLimit(rateBuckets, authCheck.userId)) {
      return res.json({ ok: false, error: 'rate_limited' }, 429, corsHeaders);
    }

    let body;
    try {
      if (typeof req.body === 'object' && req.body !== null) {
        body = req.body;
      } else if (typeof req.bodyText === 'string' && req.bodyText.trim()) {
        body = JSON.parse(req.bodyText);
      } else if (typeof req.body === 'string' && req.body.trim()) {
        body = JSON.parse(req.body);
      } else {
        return res.json({ ok: false, error: 'empty_body' }, 400, corsHeaders);
      }
    } catch {
      return res.json({ ok: false, error: 'invalid_json' }, 400, corsHeaders);
    }

    const validation = validateBridgeRequest(body);
    if (!validation.ok) {
      return res.json({ ok: false, error: validation.error }, 400, corsHeaders);
    }

    const targetCheck = await assertAllowedTargetUrl(validation.webhookUrl, lookupFn);
    if (!targetCheck.ok) {
      return res.json({ ok: false, error: targetCheck.error }, 400, corsHeaders);
    }

    const serializedPayload = JSON.stringify(validation.payload);
    const timestamp = new Date().toISOString();
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent': 'PrintCostPro-AccountingBridge/1.0',
      'X-PrintCost-Event': validation.event,
      'X-PrintCost-Timestamp': timestamp,
    };

    if (validation.signingSecret) {
      headers['X-PrintCost-Signature'] = signPayloadHmacSha256(
        serializedPayload,
        validation.signingSecret
      );
    }

    if (validation.customHeader) {
      headers[validation.customHeader.name] = validation.customHeader.value;
    }

    try {
      const upstreamRes = await sendRequest({
        url: validation.webhookUrl,
        resolvedAddress: targetCheck.resolvedAddress,
        resolvedFamily: targetCheck.resolvedFamily,
        headers,
        body: serializedPayload,
        timeoutMs: 15000,
      });

      const status = Number(upstreamRes?.status || 0);
      if (status >= 300 && status < 400) {
        log(`Accounting bridge blocked redirect event=${validation.event} status=${status}`);
        return res.json({ ok: false, error: 'redirects_not_allowed' }, 400, corsHeaders);
      }

      const isOk = status >= 200 && status < 300;
      log(`Accounting bridge forwarded event=${validation.event} status=${status}`);

      return res.json(
        {
          ok: isOk,
          httpStatus: status,
        },
        isOk ? 200 : 502,
        corsHeaders
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'upstream_request_failed';
      error(`Accounting bridge error: ${message}`);
      return res.json({ ok: false, error: 'upstream_request_failed' }, 502, corsHeaders);
    }
  };
}

export default createAccountingBridgeHandler();
