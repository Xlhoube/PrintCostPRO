export const DEFAULT_MAX_SESSIONS = 3;
export const DEFAULT_ALERT_EMAIL = 'printcostpro.support@gmail.com';

/**
 * Evaluates a user's Appwrite sessions and flags accounts exceeding `maxSessions`.
 */
export function analyzeUserSessions(
  user,
  sessions,
  maxSessions = DEFAULT_MAX_SESSIONS,
  now = new Date()
) {
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  const limit = Number.isFinite(Number(maxSessions)) && Number(maxSessions) > 0
    ? Math.floor(Number(maxSessions))
    : DEFAULT_MAX_SESSIONS;

  const list = Array.isArray(sessions) ? sessions : [];
  const active = list.filter((s) => {
    if (!s || typeof s !== 'object') return false;
    if (!s.expire) return true;
    const expMs = Date.parse(s.expire);
    return !Number.isFinite(expMs) || expMs > nowMs;
  });

  const countries = new Set();
  const ips = new Set();
  const devices = active.map((s) => {
    const country = String(s.countryName || s.countryCode || 'Unknown').trim();
    const ip = String(s.ip || 'Unknown').trim();
    if (country && country !== 'Unknown') countries.add(country);
    if (ip && ip !== 'Unknown') ips.add(ip);

    const os = [s.osName, s.osVersion].filter(Boolean).join(' ').trim() || 'Unknown OS';
    const client = [s.clientName, s.clientVersion].filter(Boolean).join(' ').trim() || 'Unknown client';
    return {
      os,
      client,
      country,
      ip,
      createdAt: s.$createdAt || '',
    };
  });

  return {
    userId: String(user?.$id || ''),
    email: String(user?.email || ''),
    name: String(user?.name || ''),
    activeCount: active.length,
    maxSessions: limit,
    distinctCountries: Array.from(countries),
    distinctIps: Array.from(ips),
    devices,
    suspicious: active.length > limit,
  };
}

/**
 * Formats a concise PT-PT alert email without including any passwords or quote payloads.
 */
export function formatAlertEmail({
  user,
  analysis,
  maxSessions = DEFAULT_MAX_SESSIONS,
  alertTo = DEFAULT_ALERT_EMAIL,
  now = new Date(),
}) {
  const email = String(user?.email || analysis?.email || 'sem-email');
  const userId = String(user?.$id || analysis?.userId || 'desconhecido');
  const name = String(user?.name || analysis?.name || '').trim();
  const timestamp = (now instanceof Date ? now : new Date()).toISOString();

  const subject = `[PrintCost Pro Alerta] ${analysis.activeCount} sessoes activas — ${email}`;

  const lines = [
    'Alerta de monitorizacao de sessoes (PrintCost Pro)',
    '--------------------------------------------------',
    `Conta: ${name ? `${name} <${email}>` : email}`,
    `User ID: ${userId}`,
    `Sessoes activas: ${analysis.activeCount} (limite: ${maxSessions})`,
    `Paises distintos: ${analysis.distinctCountries.length > 0 ? analysis.distinctCountries.join(', ') : 'N/D'}`,
    `IPs distintos: ${analysis.distinctIps.length}`,
    `Data (UTC): ${timestamp}`,
    '',
    'Dispositivos activos:',
  ];

  analysis.devices.forEach((d, idx) => {
    lines.push(
      `  ${idx + 1}. ${d.os} | ${d.client} | ${d.country} | IP: ${d.ip}${d.createdAt ? ` | ${d.createdAt}` : ''}`
    );
  });

  lines.push('');
  lines.push('Nota: Nenhuma password nem dados de orcamentos sao incluidos neste alerta.');

  return {
    to: String(alertTo || DEFAULT_ALERT_EMAIL).trim(),
    subject,
    body: lines.join('\n'),
  };
}
