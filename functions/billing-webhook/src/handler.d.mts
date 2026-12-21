export interface ParsedBillingWebhookResult {
  eventName: string;
  workspaceId: string;
  eventUpdatedAt?: string;
  update: {
    plan?: 'free' | 'lifetime' | 'cloud';
    planStatus: 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';
    subscriptionId?: string;
    trialEndsAt?: string | null;
    validUntil?: string | null;
    customerPortalUrl?: string | null;
  };
}

export type BillingUpdateCheckResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | 'workspace_not_found'
        | 'subscription_mismatch'
        | 'active_subscription_conflict'
        | 'stale_event';
    };

export function isValidWorkspaceId(id: unknown): boolean;
export function sanitizeHttpsUrl(rawUrl: unknown): string | null;
export function canApplyBillingUpdate(
  existingWorkspace: Record<string, unknown> | null | undefined,
  parsed: ParsedBillingWebhookResult
): BillingUpdateCheckResult;

export function verifyLemonSqueezySignature(
  rawBody: string,
  signatureHeader: string,
  secret: string
): boolean;

export function parseBillingWebhookEvent(
  payload: unknown,
  variantMap?: Record<string, 'lifetime' | 'cloud'>,
  variantDurations?: Record<string, number>
): ParsedBillingWebhookResult | null;
