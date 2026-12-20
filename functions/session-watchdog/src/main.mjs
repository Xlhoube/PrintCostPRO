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
    body: JSON.stringify({
      secret: secret || '',
      to: email.to,
      subject: email.subject,
      body: email.body,
    }),
  });
  return { sent: res.ok, status: res.status };
}

export default async ({ req, res, log, error }) => {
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
    const listRes = await appwriteFetch(ctx, '/users?queries[]=' + encodeURIComponent(JSON.stringify({ method: 'limit', values: [100] })));
    if (!listRes.ok) {
      error(`Failed to list users: ${listRes.status}`);
      return res.json({ ok: false, error: 'users_list_failed' }, 502);
    }
    users = Array.isArray(listRes.data?.users) ? listRes.data.users : [];
  }

  const alerts = [];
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
    log(`Alert triggered for ${analysis.email} (${analysis.activeCount} sessions), sent=${delivery.sent}`);
    alerts.push({
      userId: analysis.userId,
      email: analysis.email,
      activeCount: analysis.activeCount,
      distinctCountries: analysis.distinctCountries,
      delivery,
    });
  }

  return res.json({
    ok: true,
    checkedUsers: users.length,
    alertsTriggered: alerts.length,
    alerts,
  });
};
