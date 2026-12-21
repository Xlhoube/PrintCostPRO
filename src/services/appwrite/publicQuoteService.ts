import { ID, Permission, Query, Role, type Models } from 'appwrite';
import type { PublicQuoteRecord } from '@/types';
import {
  decideLocalPublicQuote,
  loadLocalPublicQuote,
  saveLocalPublicQuote,
} from '@/utils/publicQuote';
import { APPWRITE_CONFIG } from './config';
import { getAppwriteServices } from './client';

interface PublicQuoteDoc extends Models.Document {
  token: string;
  workspaceId: string;
  quoteId: string;
  quoteNumber: string;
  decision: string;
  decidedAt: string | null;
  approvedByName: string | null;
  clientComment: string | null;
  payloadJson: string;
}

export async function publishPublicQuote(
  record: PublicQuoteRecord,
  teamId?: string
): Promise<PublicQuoteRecord> {
  // Always persist locally so instant same-browser preview / offline demo works seamlessly
  saveLocalPublicQuote(record);

  const services = getAppwriteServices();
  if (!services || !teamId) {
    return record;
  }

  const dbId = APPWRITE_CONFIG.databaseId;
  const colId = APPWRITE_CONFIG.collections.publicQuotes;

  try {
    const existing = await services.databases.listDocuments<PublicQuoteDoc>({
      databaseId: dbId,
      collectionId: colId,
      queries: [Query.equal('token', record.token), Query.limit(1)],
    });

    const data = {
      token: record.token,
      workspaceId: record.workspaceId,
      quoteId: record.quoteId,
      quoteNumber: record.quoteNumber,
      decision: record.decision,
      decidedAt: record.decidedAt,
      approvedByName: record.approvedByName,
      clientComment: record.clientComment,
      payloadJson: JSON.stringify(record),
    };

    if (existing.documents.length > 0) {
      await services.databases.updateDocument({
        databaseId: dbId,
        collectionId: colId,
        documentId: existing.documents[0].$id,
        data,
      });
    } else {
      await services.databases.createDocument({
        databaseId: dbId,
        collectionId: colId,
        documentId: ID.unique(),
        data,
        permissions: [
          Permission.read(Role.team(teamId)),
          Permission.update(Role.team(teamId)),
          Permission.delete(Role.team(teamId)),
        ],
      });
    }
  } catch {
    // Non-fatal fallback: keep local snapshot available
  }

  return record;
}

export async function fetchPublicQuote(token: string): Promise<PublicQuoteRecord | null> {
  const cleanToken = token.trim();
  if (!cleanToken) return null;

  if (APPWRITE_CONFIG.publicQuoteFunctionUrl) {
    try {
      const url = new URL(APPWRITE_CONFIG.publicQuoteFunctionUrl);
      url.searchParams.set('token', cleanToken);
      const res = await fetch(url.toString(), { method: 'GET' });
      if (res.ok) {
        const json = (await res.json()) as { ok?: boolean; quote?: PublicQuoteRecord };
        if (json.ok && json.quote) {
          saveLocalPublicQuote(json.quote);
          return json.quote;
        }
      }
    } catch {
      // Fallback to local snapshot if network unreachable
    }
  }

  return loadLocalPublicQuote(cleanToken);
}

export type PublicQuoteDecisionResponse =
  | { ok: true; quote: PublicQuoteRecord }
  | {
      ok: false;
      error: 'already_decided' | 'not_found' | 'server_error' | 'network_error';
      quote?: PublicQuoteRecord;
    };

export async function submitPublicQuoteDecision(
  token: string,
  decision: 'approved' | 'rejected',
  approvedByName: string,
  clientComment: string
): Promise<PublicQuoteDecisionResponse> {
  const cleanToken = token.trim();
  if (!cleanToken) return { ok: false, error: 'not_found' };

  if (APPWRITE_CONFIG.publicQuoteFunctionUrl) {
    try {
      const res = await fetch(APPWRITE_CONFIG.publicQuoteFunctionUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: cleanToken,
          decision,
          approvedByName,
          clientComment,
        }),
      });
      if (res.ok) {
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          quote?: PublicQuoteRecord;
        } | null;
        if (json?.ok && json.quote) {
          saveLocalPublicQuote(json.quote);
          return { ok: true, quote: json.quote };
        }
        return { ok: false, error: 'server_error' };
      }
      if (res.status === 409) {
        const latest = await fetchPublicQuote(cleanToken);
        return {
          ok: false,
          error: 'already_decided',
          quote: latest ?? undefined,
        };
      }
      if (res.status === 404) {
        return { ok: false, error: 'not_found' };
      }
      // Never fake a local approval when the authoritative server endpoint rejects or fails
      return { ok: false, error: 'server_error' };
    } catch {
      return { ok: false, error: 'network_error' };
    }
  }

  // Strictly local demo mode (no remote function URL configured)
  const localUpdated = decideLocalPublicQuote(cleanToken, decision, approvedByName, clientComment);
  return localUpdated
    ? { ok: true, quote: localUpdated }
    : { ok: false, error: 'not_found' };
}
