export interface ValidatedBridgeRequest {
  ok: true;
  webhookUrl: string;
  payload: Record<string, unknown>;
  signingSecret: string;
  customHeader: { name: string; value: string } | null;
  event: string;
}

export interface InvalidBridgeRequest {
  ok: false;
  error: 'invalid_body' | 'invalid_or_disallowed_url' | 'invalid_payload';
}

export function isAllowedTargetUrl(rawUrl: string): boolean;
export function signPayloadHmacSha256(rawPayload: string, secret: string): string;
export function sanitizeCustomHeader(
  name: unknown,
  value: unknown
): { name: string; value: string } | null;
export function validateBridgeRequest(
  body: unknown
): ValidatedBridgeRequest | InvalidBridgeRequest;
