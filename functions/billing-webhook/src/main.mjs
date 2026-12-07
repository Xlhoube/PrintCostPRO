import { parseBillingWebhookEvent, verifyLemonSqueezySignature } from './handler.mjs';

export default async ({ req, res, log, error }) => {
  const endpoint = (process.env.APPWRITE_ENDPOINT || '').replace(/\/+$/, '');
  const projectId = process.env.APPWRITE_PROJECT_ID || process.env.APPWRITE_FUNCTION_PROJECT_ID || '';
  const apiKey = process.env.APPWRITE_API_KEY || '';
  const databaseId = process.env.APPWRITE_DATABASE_ID || 'printcost_pro';
  const workspacesCol = process.env.APPWRITE_COLLECTION_WORKSPACES || 'workspaces';
  const webhookSecret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET || '';

  if (!endpoint || !projectId || !apiKey || !webhookSecret) {
    error('Missing required environment variables for billing webhook.');
    return res.json({ ok: false, error: 'misconfigured' }, 500);
  }

  const rawBody = typeof req.bodyText === 'string'
    ? req.bodyText
    : typeof req.body === 'string'
    ? req.body
    : JSON.stringify(req.body || {});

  const signature = req.headers?.['x-signature'] || req.headers?.['X-Signature'] || '';
  if (!verifyLemonSqueezySignature(rawBody, signature, webhookSecret)) {
    error('Invalid webhook signature.');
    return res.json({ ok: false, error: 'invalid_signature' }, 401);
  }

  let payload;
  try {
    payload = typeof req.body === 'object' && req.body !== null ? req.body : JSON.parse(rawBody);
  } catch {
    return res.json({ ok: false, error: 'invalid_json' }, 400);
  }

  const variantMap = {};
  if (process.env.LEMONSQUEEZY_VARIANT_SOLO_MONTHLY) {
    variantMap[process.env.LEMONSQUEEZY_VARIANT_SOLO_MONTHLY] = 'solo';
  }
  if (process.env.LEMONSQUEEZY_VARIANT_SOLO_ANNUAL) {
    variantMap[process.env.LEMONSQUEEZY_VARIANT_SOLO_ANNUAL] = 'solo';
  }
  if (process.env.LEMONSQUEEZY_VARIANT_PRO_MONTHLY) {
    variantMap[process.env.LEMONSQUEEZY_VARIANT_PRO_MONTHLY] = 'pro';
  }
  if (process.env.LEMONSQUEEZY_VARIANT_PRO_ANNUAL) {
    variantMap[process.env.LEMONSQUEEZY_VARIANT_PRO_ANNUAL] = 'pro';
  }
  if (process.env.LEMONSQUEEZY_VARIANT_FOUNDING) {
    variantMap[process.env.LEMONSQUEEZY_VARIANT_FOUNDING] = 'founding';
  }

  const parsed = parseBillingWebhookEvent(payload, variantMap);
  if (!parsed) {
    log('Ignored webhook event without actionable workspace_id.');
    return res.json({ ok: true, ignored: true }, 200);
  }

  const updateRes = await fetch(
    `${endpoint}/databases/${databaseId}/collections/${workspacesCol}/documents/${parsed.workspaceId}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Appwrite-Project': projectId,
        'X-Appwrite-Key': apiKey,
      },
      body: JSON.stringify({ data: parsed.update }),
    }
  );

  if (!updateRes.ok) {
    const errText = await updateRes.text();
    error(`Failed updating workspace ${parsed.workspaceId}: ${errText}`);
    return res.json({ ok: false, error: 'workspace_update_failed' }, 500);
  }

  log(`Updated workspace ${parsed.workspaceId} (${parsed.eventName}) -> ${JSON.stringify(parsed.update)}`);
  return res.json({ ok: true, workspaceId: parsed.workspaceId, event: parsed.eventName }, 200);
};
