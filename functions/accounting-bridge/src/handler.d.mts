export const MAX_PAYLOAD_BYTES: number;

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
  error:
    | 'invalid_body'
    | 'invalid_or_disallowed_url'
    | 'invalid_payload'
    | 'payload_too_large'
    | 'invalid_event';
}

export type TargetUrlCheckResult =
  | { ok: true; resolvedAddress: string; resolvedFamily: 4 | 6 }
  | { ok: false; error: 'invalid_or_disallowed_url' | 'dns_resolution_failed' | 'disallowed_target_ip' };

export function isPrivateIp(ip: string): boolean;
export function isAllowedTargetUrl(rawUrl: string): boolean;
export function assertAllowedTargetUrl(
  rawUrl: string,
  lookupFn?: (hostname: string, options: { all: true; verbatim: true }) => Promise<Array<{ address: string }>>
): Promise<TargetUrlCheckResult>;
export function signPayloadHmacSha256(rawPayload: string, secret: string): string;
export function sanitizeCustomHeader(
  name: unknown,
  value: unknown
): { name: string; value: string } | null;
export function validateBridgeRequest(
  body: unknown
): ValidatedBridgeRequest | InvalidBridgeRequest;
