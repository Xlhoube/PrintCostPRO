import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

export const MAX_PAYLOAD_BYTES = 262_144;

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
  'x-appwrite-jwt',
  'x-appwrite-project',
  'x-forwarded-for',
  'x-real-ip',
  'forwarded',
  'x-printcost-event',
  'x-printcost-timestamp',
  'x-printcost-signature',
]);

const EVENT_NAME_RE = /^[a-zA-Z0-9._-]{1,64}$/;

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
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 192 && b === 0 && c === 2) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(hostname) {
  const clean = hostname
    .replace(/^\[|\]$/g, '')
    .split('%')[0]
    .toLowerCase();
  if (!clean) return false;
  if (clean === '::' || clean === '::1' || clean === '0:0:0:0:0:0:0:1') return true;
  if (/^fe[89ab][0-9a-f]?:/.test(clean)) return true;
  if (/^f[cd][0-9a-f]{0,2}:/.test(clean)) return true;
  if (/^ff[0-9a-f]{0,2}:/.test(clean)) return true;
  if (clean.startsWith('100::') || clean.startsWith('2001:db8:') || clean.startsWith('2002:') || clean.startsWith('64:ff9b:')) {
    return true;
  }

  const mappedMatch = /^(?:(?:0*:){0,5}0*:)?ffff:(.+)$/.exec(clean);
  if (mappedMatch) {
    const suffix = mappedMatch[1];
    if (net.isIP(suffix) === 4) {
      return isPrivateIpv4(suffix);
    }
    const hexPair = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(suffix);
    if (hexPair) {
      const hi = Number.parseInt(hexPair[1], 16);
      const lo = Number.parseInt(hexPair[2], 16);
      const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
      return isPrivateIpv4(ipv4);
    }
    // Fail closed if IPv4-mapped suffix cannot be parsed cleanly
    return true;
  }

  return false;
}

export function isPrivateIp(ip) {
  if (typeof ip !== 'string') return false;
  const clean = ip.replace(/^\[|\]$/g, '').split('%')[0].trim();
  const version = net.isIP(clean);
  if (version === 4) return isPrivateIpv4(clean);
  if (version === 6) return isPrivateIpv6(clean);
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

  if (parsed.port) {
    const portNum = Number.parseInt(parsed.port, 10);
    if (!Number.isFinite(portNum) || portNum < 1 || portNum > 65535) return false;
    if (portNum < 1024 && portNum !== 443) return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (!host) return false;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa') ||
    host.endsWith('.home.arpa')
  ) {
    return false;
  }
  if (isPrivateIpv4(host) || isPrivateIpv6(host)) {
    return false;
  }

  return true;
}

export async function assertAllowedTargetUrl(rawUrl, lookupFn = dns.lookup) {
  if (!isAllowedTargetUrl(rawUrl)) {
    return { ok: false, error: 'invalid_or_disallowed_url' };
  }

  const parsed = new URL(rawUrl.trim());
  const bareHost = parsed.hostname.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();

  if (net.isIP(bareHost) !== 0) {
    return isPrivateIp(bareHost)
      ? { ok: false, error: 'disallowed_target_ip' }
      : { ok: true };
  }

  let records;
  try {
    records = await lookupFn(bareHost, { all: true, verbatim: true });
  } catch {
    return { ok: false, error: 'dns_resolution_failed' };
  }

  if (!Array.isArray(records) || records.length === 0) {
    return { ok: false, error: 'dns_resolution_failed' };
  }

  for (const rec of records) {
    if (!rec || typeof rec.address !== 'string' || isPrivateIp(rec.address)) {
      return { ok: false, error: 'disallowed_target_ip' };
    }
  }

  return { ok: true };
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

  let serializedSize = 0;
  try {
    serializedSize = Buffer.byteLength(JSON.stringify(body.payload), 'utf8');
  } catch {
    return { ok: false, error: 'invalid_payload' };
  }
  if (serializedSize > MAX_PAYLOAD_BYTES) {
    return { ok: false, error: 'payload_too_large' };
  }

  const rawEvent = typeof body.event === 'string' ? body.event.trim() : '';
  if (rawEvent && !EVENT_NAME_RE.test(rawEvent)) {
    return { ok: false, error: 'invalid_event' };
  }
  const event = rawEvent || 'quote.manual_sync';

  const signingSecret = typeof body.signingSecret === 'string' ? body.signingSecret.trim() : '';
  const customHeader = sanitizeCustomHeader(body.customHeaderName, body.customHeaderValue);

  return {
    ok: true,
    webhookUrl,
    payload: body.payload,
    signingSecret,
    customHeader,
    event,
  };
}
