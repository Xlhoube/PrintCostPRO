import { signPayloadHmacSha256, validateBridgeRequest } from './handler.mjs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export default async ({ req, res, log, error }) => {
  const method = String(req.method || 'POST').toUpperCase();

  if (method === 'OPTIONS') {
    return res.text('', 204, CORS_HEADERS);
  }

  if (method !== 'POST') {
    return res.json({ ok: false, error: 'method_not_allowed' }, 405, CORS_HEADERS);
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
      return res.json({ ok: false, error: 'empty_body' }, 400, CORS_HEADERS);
    }
  } catch {
    return res.json({ ok: false, error: 'invalid_json' }, 400, CORS_HEADERS);
  }

  const validation = validateBridgeRequest(body);
  if (!validation.ok) {
    return res.json({ ok: false, error: validation.error }, 400, CORS_HEADERS);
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
    const upstreamRes = await fetch(validation.webhookUrl, {
      method: 'POST',
      headers,
      body: serializedPayload,
      signal: AbortSignal.timeout(15000),
    });

    const previewText = await upstreamRes.text().catch(() => '');
    const responsePreview = previewText.slice(0, 300);

    log(`Accounting bridge forwarded event=${validation.event} status=${upstreamRes.status}`);

    return res.json(
      {
        ok: upstreamRes.ok,
        httpStatus: upstreamRes.status,
        responsePreview,
      },
      upstreamRes.ok ? 200 : 502,
      CORS_HEADERS
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'upstream_request_failed';
    error(`Accounting bridge error: ${message}`);
    return res.json({ ok: false, error: message }, 502, CORS_HEADERS);
  }
};
