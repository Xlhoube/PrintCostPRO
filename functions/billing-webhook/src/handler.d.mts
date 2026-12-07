export interface ParsedBillingWebhookResult {
  eventName: string;
  workspaceId: string;
  update: {
    plan?: 'free' | 'solo' | 'pro' | 'founding';
    planStatus: 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';
    subscriptionId?: string;
    trialEndsAt?: string | null;
    validUntil?: string | null;
    customerPortalUrl?: string | null;
  };
}

export function verifyLemonSqueezySignature(
  rawBody: string,
  signatureHeader: string,
  secret: string
): boolean;

export function parseBillingWebhookEvent(
  payload: unknown,
  variantMap?: Record<string, 'solo' | 'pro' | 'founding'>
): ParsedBillingWebhookResult | null;
