import type { PublicQuoteDecision, PublicQuoteRecord } from '@/types';

export type ValidatedDecisionResult =
  | {
      ok: true;
      value: {
        token: string;
        decision: 'approved' | 'rejected';
        approvedByName: string;
        clientComment: string | null;
      };
    }
  | { ok: false; error: string };

export type AppliedDecisionResult =
  | {
      ok: true;
      updatedPublicRecord: PublicQuoteRecord;
      quoteStatus: 'approved' | 'rejected';
    }
  | { ok: false; error: string; existingDecision?: PublicQuoteDecision };

export function isValidPublicToken(token: unknown): boolean;
export function sanitizePublicQuoteForClient<T extends Record<string, unknown>>(
  record: T
): Omit<T, 'workspaceId' | 'quoteId'>;
export function isSafePushEndpoint(rawUrl: unknown): boolean;
export function validateDecisionPayload(body: unknown): ValidatedDecisionResult;

export function applyDecisionToPublicQuote(
  record: PublicQuoteRecord,
  input: {
    decision: 'approved' | 'rejected';
    approvedByName: string;
    clientComment: string | null;
  },
  nowIso?: string
): AppliedDecisionResult;
