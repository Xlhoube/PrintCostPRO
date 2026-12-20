import crypto from 'node:crypto';

const FORBIDDEN_HEADERS = new Set([
  'host',
  'content-length',
  'content-type',
  'connection',
  'transfer-encoding',
  'keep-alive',
  'upgrade',
  'proxy-authorization',
  'cookie',
  'x-appwrite-key',
]);

function isPrivateIpv4(hostname) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!match) return false;
  const [a, b, c, d] = match.slice(1).map((n) => Number.parseInt(n, 10));
  if ([a, b, c, d].some((octet) => octet < 0 || octet > 255)) return true;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIpv6(hostname) {
  const clean = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (clean === '::' || clean === '::1' || clean === '0:0:0:0:0:0:0:1') return true;
  if (clean.startsWith('fe80:') || clean.startsWith('fe8') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
    return true;
  }
  if (clean.startsWith('fc') || clean.startsWith('fd')) return true;
  if (clean.startsWith('::ffff:')) {
    const mapped = clean.slice('::ffff:'.length);
    if (isPrivateIpv4(mapped)) return true;
  }
  return false;
}

export function isAllowedTargetUrl(rawUrl) {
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

  const host = parsed.hostname.toLowerCase();
  if (!host) return false;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  if (isPrivateIpv4(host) || isPrivateIpv6(host)) {
    return false;
  }

  return true;
}

export function signPayloadHmacSha256(rawPayload, secret) {
  const digest = crypto.createHmac('sha256', String(secret)).update(String(rawPayload), 'utf8').digest('hex');
  return `sha256=${digest}`;
}

export function sanitizeCustomHeader(name, value) {
  if (typeof name !== 'string' || typeof value !== 'string') return null;
  const cleanName = name.trim();
  const cleanValue = value.trim();
  if (!cleanName || !cleanValue) return null;
  if (!/^[A-Za-z0-9-]+$/.test(cleanName)) return null;
  if (FORBIDDEN_HEADERS.has(cleanName.toLowerCase())) return null;
  if (/[\r\n]/.test(cleanValue)) return null;
  return { name: cleanName, value: cleanValue };
}

export function validateBridgeRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'invalid_body' };
  }

  const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
  if (!isAllowedTargetUrl(webhookUrl)) {
    return { ok: false, error: 'invalid_or_disallowed_url' };
  }

  if (!body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
    return { ok: false, error: 'invalid_payload' };
  }

  const signingSecret = typeof body.signingSecret === 'string' ? body.signingSecret.trim() : '';
  const customHeader = sanitizeCustomHeader(body.customHeaderName, body.customHeaderValue);

  return {
    ok: true,
    webhookUrl,
    payload: body.payload,
    signingSecret,
    customHeader,
    event: typeof body.event === 'string' && body.event.trim() ? body.event.trim() : 'quote.manual_sync',
  };
}
