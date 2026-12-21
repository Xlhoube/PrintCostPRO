import {
  canApplyBillingUpdate,
  parseBillingWebhookEvent,
  verifyLemonSqueezySignature,
} from './handler.mjs';

function queryParamEqual(attribute, value) {
  return JSON.stringify({ method: 'equal', attribute, values: [value] });
}

async function appwriteRequest(url, { projectId, apiKey, method = 'GET', body }) {
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-Project': projectId,
      'X-Appwrite-Key': apiKey,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text().catch(() => '');
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  return { ok: res.ok, status: res.status, data, text };
}

export default async ({ req, res, log, error }) => {
  const endpoint = (process.env.APPWRITE_ENDPOINT || '').replace(/\/+$/, '');
  const projectId = process.env.APPWRITE_PROJECT_ID || process.env.APPWRITE_FUNCTION_PROJECT_ID || '';
  const apiKey = process.env.APPWRITE_API_KEY || '';
  const databaseId = process.env.APPWRITE_DATABASE_ID || 'printcost_pro';
  const workspacesCol = process.env.APPWRITE_COLLECTION_WORKSPACES || 'workspaces';
  const billingCol = process.env.APPWRITE_COLLECTION_WORKSPACE_BILLING || 'workspace_billing';
  const webhookSecret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET || '';

  if (!endpoint || !projectId || !apiKey || !webhookSecret) {
    error('Missing required environment variables for billing webhook.');
    return res.json({ ok: false, error: 'misconfigured' }, 500);
  }

  // Strictly verify HMAC against the exact raw request bytes — never re-serialized JSON.
  const rawBody =
    typeof req.bodyRaw === 'string'
      ? req.bodyRaw
      : typeof req.bodyText === 'string'
      ? req.bodyText
      : typeof req.body === 'string'
      ? req.body
      : '';

  if (!rawBody) {
    error('Missing raw request body for webhook signature verification.');
    return res.json({ ok: false, error: 'raw_body_required' }, 400);
  }

  const signature = req.headers?.['x-signature'] || req.headers?.['X-Signature'] || '';
  if (!verifyLemonSqueezySignature(rawBody, signature, webhookSecret)) {
    error('Invalid webhook signature.');
    return res.json({ ok: false, error: 'invalid_signature' }, 401);
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return res.json({ ok: false, error: 'invalid_json' }, 400);
  }

  const variantMap = {};
  const variantDurations = {};
  if (process.env.LEMONSQUEEZY_VARIANT_CLOUD_QUARTERLY) {
    const id = process.env.LEMONSQUEEZY_VARIANT_CLOUD_QUARTERLY;
    variantMap[id] = 'cloud';
    variantDurations[id] = 90;
  }
  if (process.env.LEMONSQUEEZY_VARIANT_CLOUD_SEMIANNUAL) {
    const id = process.env.LEMONSQUEEZY_VARIANT_CLOUD_SEMIANNUAL;
    variantMap[id] = 'cloud';
    variantDurations[id] = 180;
  }
  if (process.env.LEMONSQUEEZY_VARIANT_CLOUD_ANNUAL) {
    const id = process.env.LEMONSQUEEZY_VARIANT_CLOUD_ANNUAL;
    variantMap[id] = 'cloud';
    variantDurations[id] = 365;
  }
  if (process.env.LEMONSQUEEZY_VARIANT_LOCAL_LIFETIME) {
    variantMap[process.env.LEMONSQUEEZY_VARIANT_LOCAL_LIFETIME] = 'lifetime';
  }

  const parsed = parseBillingWebhookEvent(payload, variantMap, variantDurations);
  if (!parsed) {
    log('Ignored webhook event without actionable valid workspace_id.');
    return res.json({ ok: true, ignored: true }, 200);
  }

  const safeWorkspaceId = encodeURIComponent(parsed.workspaceId);
  const wsUrl = `${endpoint}/databases/${databaseId}/collections/${workspacesCol}/documents/${safeWorkspaceId}`;
  const authCtx = { projectId, apiKey };

  // Fetch existing workspace first to enforce cross-tenant subscription binding
  const existingRes = await appwriteRequest(wsUrl, authCtx);
  if (!existingRes.ok || !existingRes.data) {
    error(`Workspace ${parsed.workspaceId} not found (${existingRes.status}).`);
    return res.json({ ok: false, error: 'workspace_not_found' }, 404);
  }

  const existingWs = existingRes.data;

  // Read authoritative server-only workspace_billing BEFORE binding check
  const qWs = encodeURIComponent(queryParamEqual('workspaceId', parsed.workspaceId));
  let listBilling = null;
  let existingBillingDoc = null;
  try {
    listBilling = await appwriteRequest(
      `${endpoint}/databases/${databaseId}/collections/${billingCol}/documents?queries[]=${qWs}`,
      authCtx
    );
    if (listBilling.ok) {
      existingBillingDoc = listBilling.data?.documents?.[0] ?? null;
    }
  } catch (err) {
    log(`workspace_billing read warning: ${err instanceof Error ? err.message : err}`);
  }

  const authoritativeExisting = existingBillingDoc
    ? { ...existingWs, ...existingBillingDoc }
    : existingWs;

  const bindingCheck = canApplyBillingUpdate(authoritativeExisting, parsed);
  if (!bindingCheck.ok) {
    error(`Rejected billing update for ${parsed.workspaceId}: ${bindingCheck.error}`);
    return res.json({ ok: false, error: bindingCheck.error }, 409);
  }

  // Write authoritative server-only workspace_billing record and fail if write fails (no split-brain)
  const billingData = {
    workspaceId: parsed.workspaceId,
    ownerId: String(existingWs.ownerId || ''),
    teamId: String(existingWs.teamId || ''),
    plan: parsed.update.plan ?? String(authoritativeExisting.plan || 'free'),
    planStatus: parsed.update.planStatus,
    trialEndsAt:
      parsed.update.trialEndsAt !== undefined
        ? parsed.update.trialEndsAt
        : authoritativeExisting.trialEndsAt ?? null,
    validUntil:
      parsed.update.validUntil !== undefined
        ? parsed.update.validUntil
        : authoritativeExisting.validUntil ?? null,
    subscriptionId:
      parsed.update.subscriptionId !== undefined
        ? parsed.update.subscriptionId
        : authoritativeExisting.subscriptionId ?? null,
    customerPortalUrl:
      parsed.update.customerPortalUrl !== undefined
        ? parsed.update.customerPortalUrl
        : authoritativeExisting.customerPortalUrl ?? null,
    updatedAt: parsed.eventUpdatedAt || new Date().toISOString(),
  };

  if (listBilling?.ok) {
    const writeRes = existingBillingDoc?.$id
      ? await appwriteRequest(
          `${endpoint}/databases/${databaseId}/collections/${billingCol}/documents/${encodeURIComponent(existingBillingDoc.$id)}`,
          { ...authCtx, method: 'PATCH', body: { data: billingData } }
        )
      : await appwriteRequest(
          `${endpoint}/databases/${databaseId}/collections/${billingCol}/documents`,
          {
            ...authCtx,
            method: 'POST',
            body: {
              documentId: 'unique()',
              data: billingData,
              permissions: [
                ...(billingData.teamId ? [`read("team:${billingData.teamId}")`] : []),
                ...(billingData.ownerId ? [`read("user:${billingData.ownerId}")`] : []),
              ],
            },
          }
        );

    if (!writeRes.ok) {
      error(`Failed writing workspace_billing for ${parsed.workspaceId}: ${writeRes.text}`);
      return res.json({ ok: false, error: 'billing_write_failed' }, 502);
    }
  } else if (listBilling && listBilling.status !== 404) {
    error(`Failed querying workspace_billing for ${parsed.workspaceId}: ${listBilling.text}`);
    return res.json({ ok: false, error: 'billing_read_failed' }, 502);
  } else {
    log('workspace_billing collection not provisioned yet (404); falling back to legacy mirror.');
  }

  // Legacy mirror PATCH on workspaces for backward compatibility
  const updateRes = await appwriteRequest(wsUrl, {
    ...authCtx,
    method: 'PATCH',
    body: { data: parsed.update },
  });

  if (!updateRes.ok) {
    error(`Failed updating workspace ${parsed.workspaceId}: ${updateRes.text}`);
    return res.json({ ok: false, error: 'workspace_update_failed' }, 500);
  }

  log(`Updated workspace ${parsed.workspaceId} (${parsed.eventName}) -> ${JSON.stringify(parsed.update)}`);
  return res.json({ ok: true, workspaceId: parsed.workspaceId, event: parsed.eventName }, 200);
};
