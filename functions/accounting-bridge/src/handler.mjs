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

function parseIpv6Bytes(ip) {
  let clean = ip.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  if (!clean) return null;

  // Convert trailing embedded IPv4 dotted-quad into two hex hextets
  const lastColon = clean.lastIndexOf(':');
  if (lastColon !== -1 && clean.slice(lastColon + 1).includes('.')) {
    const v4Part = clean.slice(lastColon + 1);
    if (net.isIP(v4Part) !== 4) return null;
    const octets = v4Part.split('.').map((n) => Number.parseInt(n, 10));
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    clean = `${clean.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const dblIdx = clean.indexOf('::');
  if (dblIdx !== -1 && clean.indexOf('::', dblIdx + 2) !== -1) {
    return null;
  }

  let hextets;
  if (dblIdx !== -1) {
    const left = clean.slice(0, dblIdx);
    const right = clean.slice(dblIdx + 2);
    const leftParts = left ? left.split(':') : [];
    const rightParts = right ? right.split(':') : [];
    const missing = 8 - leftParts.length - rightParts.length;
    if (missing < 1) return null;
    hextets = [...leftParts, ...Array(missing).fill('0'), ...rightParts];
  } else {
    hextets = clean.split(':');
    if (hextets.length !== 8) return null;
  }

  const bytes = new Uint8Array(16);
  for (let i = 0; i < 8; i += 1) {
    if (!/^[0-9a-f]{1,4}$/.test(hextets[i])) return null;
    const val = Number.parseInt(hextets[i], 16);
    bytes[i * 2] = (val >> 8) & 0xff;
    bytes[i * 2 + 1] = val & 0xff;
  }
  return bytes;
}

function isPrivateIpv6(hostname) {
  const clean = hostname
    .replace(/^\[|\]$/g, '')
    .split('%')[0]
    .toLowerCase();
  if (!clean) return false;
  if (net.isIP(clean) !== 6) return false;

  const b = parseIpv6Bytes(clean);
  if (!b) return true; // Fail closed on unparseable IPv6 literal

  const first12Zero = b.slice(0, 12).every((v) => v === 0);
  // ::/96 (includes ::/128, ::1/128, and deprecated IPv4-compatible ::w.x.y.z)
  if (first12Zero) return true;

  // ::ffff:0:0/96 (IPv4-mapped IPv6)
  const isV4Mapped = b.slice(0, 10).every((v) => v === 0) && b[10] === 0xff && b[11] === 0xff;
  if (isV4Mapped) {
    return isPrivateIpv4(`${b[12]}.${b[13]}.${b[14]}.${b[15]}`);
  }

  // ::ffff:0:0:0/96 (IPv4-translated)
  const isV4Translated =
    b.slice(0, 8).every((v) => v === 0) &&
    b[8] === 0xff &&
    b[9] === 0xff &&
    b[10] === 0 &&
    b[11] === 0;
  if (isV4Translated) return true;

  // 64:ff9b::/96 and 64:ff9b:1::/48 (NAT64)
  if (b[0] === 0x00 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b) {
    const isLocalNat64 = b[4] === 0 && b[5] === 1;
    const isWellKnownNat64 = b.slice(4, 12).every((v) => v === 0);
    if (isLocalNat64 || isWellKnownNat64) return true;
  }

  // 100::/64 (discard-only)
  if (b[0] === 0x01 && b[1] === 0x00 && b.slice(2, 8).every((v) => v === 0)) return true;

  // 2001::/32 (Teredo), 2001:2::/48 (benchmarking), 2001:db8::/32 (documentation)
  if (b[0] === 0x20 && b[1] === 0x01) {
    if (b[2] === 0x00 && b[3] === 0x00) return true;
    if (b[2] === 0x00 && b[3] === 0x02 && b[4] === 0 && b[5] === 0) return true;
    if (b[2] === 0x0d && b[3] === 0xb8) return true;
  }

  // 2002::/16 (6to4)
  if (b[0] === 0x20 && b[1] === 0x02) return true;

  // fc00::/7 (Unique Local Address)
  if ((b[0] & 0xfe) === 0xfc) return true;

  // fe80::/10 (link-local) and fec0::/10 (deprecated site-local)
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0x80) return true;
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0xc0) return true;

  // ff00::/8 (multicast)
  if (b[0] === 0xff) return true;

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

  const literalVersion = net.isIP(bareHost);
  if (literalVersion !== 0) {
    return isPrivateIp(bareHost)
      ? { ok: false, error: 'disallowed_target_ip' }
      : { ok: true, resolvedAddress: bareHost, resolvedFamily: literalVersion === 6 ? 6 : 4 };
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

  const chosenAddress = records[0].address;
  const chosenFamily = net.isIP(chosenAddress) === 6 ? 6 : 4;
  return { ok: true, resolvedAddress: chosenAddress, resolvedFamily: chosenFamily };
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
