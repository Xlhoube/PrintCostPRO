import {
  DEFAULT_ALERT_EMAIL,
  DEFAULT_MAX_SESSIONS,
  analyzeUserSessions,
  formatAlertEmail,
} from './handler.mjs';

async function appwriteFetch({ endpoint, projectId, apiKey }, path) {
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

async function sendAppsScriptAlert({ webhookUrl, secret, email }) {
  if (!webhookUrl) {
    return { sent: false, reason: 'webhook_not_configured' };
  }
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'follow',
    body: JSON.stringify({
      secret: secret || '',
      to: email.to,
      subject: email.subject,
      body: email.body,
    }),
    signal: AbortSignal.timeout(10000),
  });
  return { sent: res.ok, status: res.status };
}

export default async ({ req, res, log, error }) => {
  const trigger = String(req?.headers?.['x-appwrite-trigger'] || '').toLowerCase();
  if (trigger !== 'event' && trigger !== 'schedule') {
    return res.json({ ok: false, error: 'forbidden_trigger' }, 403);
  }

  const endpoint = (process.env.APPWRITE_ENDPOINT || '').replace(/\/+$/, '');
  const projectId = process.env.APPWRITE_PROJECT_ID || process.env.APPWRITE_FUNCTION_PROJECT_ID || '';
  const apiKey = process.env.APPWRITE_API_KEY || '';
  const maxSessions = Number(process.env.WATCHDOG_MAX_SESSIONS || DEFAULT_MAX_SESSIONS);
  const alertTo = (process.env.WATCHDOG_ALERT_EMAIL || DEFAULT_ALERT_EMAIL).trim();
  const webhookUrl = (process.env.GOOGLE_APPS_SCRIPT_WEBHOOK_URL || '').trim();
  const secret = (process.env.GOOGLE_APPS_SCRIPT_SECRET || '').trim();

  if (!endpoint || !projectId || !apiKey) {
    error('Missing APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, or APPWRITE_API_KEY');
    return res.json({ ok: false, error: 'missing_appwrite_config' }, 500);
  }

  const ctx = { endpoint, projectId, apiKey };
  const payload =
    req?.bodyJson && typeof req.bodyJson === 'object'
      ? req.bodyJson
      : {};
  const targetUserId = String(payload.userId || '').trim();

  let users = [];
  if (targetUserId) {
    const userRes = await appwriteFetch(ctx, `/users/${encodeURIComponent(targetUserId)}`);
    if (!userRes.ok) {
      error(`Failed to load user ${targetUserId}: ${userRes.status}`);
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
      const listRes = await appwriteFetch(ctx, `/users?queries[]=${queries.join('&queries[]=')}`);
      if (!listRes.ok) {
        error(`Failed to list users: ${listRes.status}`);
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

  let alertsTriggered = 0;
  for (const user of users) {
    if (!user?.$id) continue;
    const sessRes = await appwriteFetch(ctx, `/users/${encodeURIComponent(user.$id)}/sessions`);
    if (!sessRes.ok) {
      log(`Skipping user ${user.$id}: sessions returned ${sessRes.status}`);
      continue;
    }
    const sessions = Array.isArray(sessRes.data?.sessions) ? sessRes.data.sessions : [];
    const analysis = analyzeUserSessions(user, sessions, maxSessions);
    if (!analysis.suspicious) continue;

    const email = formatAlertEmail({ user, analysis, maxSessions, alertTo });
    const delivery = await sendAppsScriptAlert({ webhookUrl, secret, email });
    log(`Alert triggered (${analysis.activeCount} active sessions), sent=${delivery.sent}`);
    alertsTriggered += 1;
  }

  // Never include PII (emails, userIds, IPs) in HTTP responses
  return res.json({
    ok: true,
    mode: 'session-watchdog',
    checkedUsers: users.length,
    alertsTriggered,
  });
};
