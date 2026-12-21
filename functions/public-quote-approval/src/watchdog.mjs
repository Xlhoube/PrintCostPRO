const DEFAULT_MAX_SESSIONS = 3;
const DEFAULT_ALERT_EMAIL = 'printcostpro.support@gmail.com';

async function appwriteGet({ endpoint, projectId, apiKey }, path) {
  const res = await fetch(`${endpoint}${path}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-Project': projectId,
      'X-Appwrite-Key': apiKey,
    },
    signal: AbortSignal.timeout(10000),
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

function parseEventBody(req) {
  if (req?.bodyJson && typeof req.bodyJson === 'object') return req.bodyJson;
  if (typeof req?.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  if (req?.body && typeof req.body === 'object') return req.body;
  return {};
}

export async function runSessionWatchdog({ req, res, ctx, log, error }) {
  const maxSessions = Number(process.env.WATCHDOG_MAX_SESSIONS || DEFAULT_MAX_SESSIONS);
  const limit = Number.isFinite(maxSessions) && maxSessions > 0 ? Math.floor(maxSessions) : DEFAULT_MAX_SESSIONS;
  const alertTo = (process.env.WATCHDOG_ALERT_EMAIL || DEFAULT_ALERT_EMAIL).trim();
  const webhookUrl = (process.env.GOOGLE_APPS_SCRIPT_WEBHOOK_URL || '').trim();
  const secret = (process.env.GOOGLE_APPS_SCRIPT_SECRET || '').trim();

  const payload = parseEventBody(req);
  const targetUserId = String(payload.userId || '').trim();

  let users = [];
  if (targetUserId) {
    const userRes = await appwriteGet(ctx, `/users/${encodeURIComponent(targetUserId)}`);
    if (!userRes.ok) {
      error?.(`Watchdog failed to load user ${targetUserId}: ${userRes.status}`);
      return res.json({ ok: false, error: 'user_fetch_failed' }, 502);
    }
    users = [userRes.data];
  } else {
    let cursor = null;
    for (let page = 0; page < 50; page += 1) {
      const queries = [encodeURIComponent(JSON.stringify({ method: 'limit', values: [100] }))];
      if (cursor) {
        queries.push(encodeURIComponent(JSON.stringify({ method: 'cursorAfter', values: [cursor] })));
      }
      const listRes = await appwriteGet(ctx, `/users?queries[]=${queries.join('&queries[]=')}`);
      if (!listRes.ok) {
        error?.(`Watchdog failed to list users: ${listRes.status}`);
        return res.json({ ok: false, error: 'users_list_failed' }, 502);
      }
      const batch = Array.isArray(listRes.data?.users) ? listRes.data.users : [];
      if (batch.length === 0) break;
      users.push(...batch);
      if (batch.length < 100) break;
      cursor = batch[batch.length - 1]?.$id || null;
      if (!cursor) break;
    }
  }

  const nowMs = Date.now();
  let alertsTriggered = 0;

  for (const user of users) {
    if (!user?.$id) continue;
    const sessRes = await appwriteGet(ctx, `/users/${encodeURIComponent(user.$id)}/sessions`);
    if (!sessRes.ok) {
      log?.(`Watchdog skipping user ${user.$id}: sessions returned ${sessRes.status}`);
      continue;
    }

    const list = Array.isArray(sessRes.data?.sessions) ? sessRes.data.sessions : [];
    const active = list.filter((s) => {
      if (!s || typeof s !== 'object') return false;
      if (!s.expire) return true;
      const expMs = Date.parse(s.expire);
      return !Number.isFinite(expMs) || expMs > nowMs;
    });

    if (active.length <= limit) continue;

    const countries = new Set();
    const ips = new Set();
    const deviceLines = active.map((s, idx) => {
      const country = String(s.countryName || s.countryCode || 'Unknown').trim();
      const ip = String(s.ip || 'Unknown').trim();
      if (country && country !== 'Unknown') countries.add(country);
      if (ip && ip !== 'Unknown') ips.add(ip);
      const os = [s.osName, s.osVersion].filter(Boolean).join(' ').trim() || 'Unknown OS';
      const client = [s.clientName, s.clientVersion].filter(Boolean).join(' ').trim() || 'Unknown client';
      return `  ${idx + 1}. ${os} | ${client} | ${country} | IP: ${ip}${s.$createdAt ? ` | ${s.$createdAt}` : ''}`;
    });

    const email = String(user.email || 'sem-email');
    const name = String(user.name || '').trim();
    const subject = `[PrintCost Pro Alerta] ${active.length} sessões activas — ${email}`;
    const body = [
      'Alerta de monitorização de sessões (PrintCost Pro)',
      '--------------------------------------------------',
      `Conta: ${name ? `${name} <${email}>` : email}`,
      `User ID: ${user.$id}`,
      `Sessões activas: ${active.length} (limite: ${limit})`,
      `Países distintos: ${countries.size > 0 ? Array.from(countries).join(', ') : 'N/D'}`,
      `IPs distintos: ${ips.size}`,
      `Data (UTC): ${new Date(nowMs).toISOString()}`,
      '',
      'Dispositivos activos:',
      ...deviceLines,
      '',
      'Nota: Nenhuma password nem dados de orçamentos são incluídos neste alerta.',
    ].join('\n');

    let delivery = { sent: false, reason: 'webhook_not_configured' };
    if (webhookUrl) {
      const hookRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'follow',
        body: JSON.stringify({ secret, to: alertTo, subject, body }),
        signal: AbortSignal.timeout(10000),
      });
      delivery = { sent: hookRes.ok, status: hookRes.status };
    }

    log?.(`Watchdog alert triggered (${active.length} active sessions), sent=${delivery.sent}`);
    alertsTriggered += 1;
  }

  // Never include PII (emails, userIds, IPs) in HTTP responses
  return res.json({
    ok: true,
    mode: 'session-watchdog',
    checkedUsers: users.length,
    alertsTriggered,
  });
}
