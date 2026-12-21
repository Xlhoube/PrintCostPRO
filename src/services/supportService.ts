import { ID, Permission, Role } from 'appwrite';
import type {
  CurrencyCode,
  Language,
  PlanTier,
  SupportCategory,
  SupportDeliveryStatus,
  SupportDiagnostics,
  SupportPriority,
  SupportTicket,
  SyncStatus,
  UnitKey,
} from '@/types';
import { createId } from '@/engine/numbers';
import { APP_VERSION } from '@/data/changelog';
import { buildMailtoUrl, buildWhatsAppUrl } from '@/utils/share';
import { APPWRITE_CONFIG, SUPPORT_CONFIG } from './appwrite/config';
import { getAppwriteServices } from './appwrite/client';

export const SUPPORT_TICKETS_STORAGE_KEY = 'pcp_v4_support_tickets';

export const SUPPORT_CATEGORIES: readonly SupportCategory[] = [
  'bug',
  'calculation',
  'billing',
  'pdf_share',
  'suggestion',
  'opinion',
];

const MAX_LOCAL_TICKETS = 50;

export function createSupportReference(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `SUP-${year}-${suffix}`;
}

export function collectSafeDiagnostics(ctx: {
  plan: PlanTier;
  syncStatus: SyncStatus;
  lang: Language;
  currency: CurrencyCode;
  unit: UnitKey;
}): SupportDiagnostics {
  const viewport =
    typeof window !== 'undefined' && typeof window.innerWidth === 'number'
      ? `${window.innerWidth}x${window.innerHeight}`
      : 'unknown';
  const platform =
    typeof navigator !== 'undefined' && typeof navigator.platform === 'string' && navigator.platform.trim()
      ? navigator.platform.trim().slice(0, 64)
      : 'web';

  return {
    appVersion: `v${APP_VERSION}`,
    plan: ctx.plan,
    syncStatus: ctx.syncStatus,
    lang: ctx.lang,
    currency: ctx.currency,
    unit: ctx.unit,
    viewport,
    platform,
  };
}

export function loadLocalSupportTickets(): SupportTicket[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SUPPORT_TICKETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SupportTicket =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && typeof item.subject === 'string')
    );
  } catch {
    return [];
  }
}

export function saveLocalSupportTickets(tickets: SupportTicket[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SUPPORT_TICKETS_STORAGE_KEY, JSON.stringify(tickets.slice(0, MAX_LOCAL_TICKETS)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function deleteLocalSupportTicket(id: string): SupportTicket[] {
  const next = loadLocalSupportTickets().filter((t) => t.id !== id);
  saveLocalSupportTickets(next);
  return next;
}

export function filterSupportTickets(
  tickets: SupportTicket[],
  opts: { category: SupportCategory | 'all'; query: string }
): SupportTicket[] {
  const cleanQuery = opts.query.trim().toLowerCase();
  return tickets.filter((ticket) => {
    if (opts.category !== 'all' && ticket.category !== opts.category) {
      return false;
    }
    if (!cleanQuery) return true;
    const haystack = [ticket.reference, ticket.subject, ticket.topic, ticket.message]
      .join(' ')
      .toLowerCase();
    return haystack.includes(cleanQuery);
  });
}

export function formatSupportTicketText(
  ticket: SupportTicket,
  labels: {
    categoryLabel: string;
    priorityLabel: string;
    ratingLabel: string;
    diagnosticsLabel: string;
  }
): string {
  const lines: string[] = [
    `[${ticket.reference}] PrintCost Pro — ${labels.categoryLabel}`,
    ticket.topic ? `${ticket.topic}` : '',
    ticket.rating !== null
      ? `${labels.ratingLabel}: ${'★'.repeat(Math.max(1, Math.min(5, ticket.rating)))} (${ticket.rating}/5)`
      : labels.priorityLabel,
    `${ticket.subject}`,
    '',
    ticket.message,
  ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''));

  const contactParts = [ticket.contactName.trim(), ticket.contactEmail.trim()].filter(Boolean);
  if (contactParts.length > 0) {
    lines.push('', `Contact: ${contactParts.join(' | ')}`);
  }

  if (ticket.diagnostics) {
    const d = ticket.diagnostics;
    lines.push(
      `${labels.diagnosticsLabel}: ${d.appVersion} | plan=${d.plan} | sync=${d.syncStatus} | ${d.lang}/${d.currency}/${d.unit} | ${d.viewport} (${d.platform})`
    );
  }

  return lines.join('\n');
}

export function buildSupportMailtoUrl(
  ticket: SupportTicket,
  supportEmail: string,
  formattedBody: string
): string {
  const recipient = (supportEmail || SUPPORT_CONFIG.email).trim();
  const subject = `[${ticket.reference}] ${ticket.subject}`.trim();
  return buildMailtoUrl(recipient, subject, formattedBody);
}

export function buildSupportWhatsAppUrl(phone: string, formattedBody: string): string {
  return buildWhatsAppUrl(phone, formattedBody);
}

export interface SubmitSupportTicketInput {
  category: SupportCategory;
  topic: string;
  priority: SupportPriority;
  rating: number | null;
  subject: string;
  message: string;
  contactName: string;
  contactEmail: string;
  diagnostics: SupportDiagnostics | null;
  userId?: string | null;
  workspaceId?: string | null;
}

export interface SubmitSupportTicketDeps {
  webhookUrl?: string;
  fetchFn?: typeof fetch;
  getServices?: typeof getAppwriteServices;
}

export async function submitSupportTicket(
  input: SubmitSupportTicketInput,
  deps: SubmitSupportTicketDeps = {}
): Promise<{ ticket: SupportTicket; allTickets: SupportTicket[] }> {
  const cleanSubject = String(input.subject ?? '').trim().slice(0, 160);
  const cleanMessage = String(input.message ?? '').trim().slice(0, 4000);
  if (!cleanSubject || !cleanMessage) {
    throw new Error('support_validation_required');
  }

  const now = new Date();
  let deliveryStatus: SupportDeliveryStatus = 'local_saved';

  const ticket: SupportTicket = {
    id: createId('sup'),
    reference: createSupportReference(now),
    category: input.category,
    topic: String(input.topic ?? '').trim().slice(0, 128),
    priority: input.priority,
    rating:
      typeof input.rating === 'number' && Number.isFinite(input.rating)
        ? Math.min(5, Math.max(1, Math.round(input.rating)))
        : null,
    subject: cleanSubject,
    message: cleanMessage,
    contactName: String(input.contactName ?? '').trim().slice(0, 120),
    contactEmail: String(input.contactEmail ?? '').trim().slice(0, 160),
    diagnostics: input.diagnostics,
    deliveryStatus,
    createdAt: now.toISOString(),
  };

  const services = (deps.getServices ?? getAppwriteServices)();
  const webhookUrl = (deps.webhookUrl ?? SUPPORT_CONFIG.webhookUrl).trim();
  const fetchFn = deps.fetchFn ?? (typeof fetch === 'function' ? fetch : undefined);

  if (services && input.userId) {
    try {
      await services.databases.createDocument({
        databaseId: APPWRITE_CONFIG.databaseId,
        collectionId: APPWRITE_CONFIG.collections.supportTickets,
        documentId: ID.unique(),
        data: {
          reference: ticket.reference,
          workspaceId: input.workspaceId ?? 'personal',
          userId: input.userId,
          category: ticket.category,
          topic: ticket.topic,
          priority: ticket.priority,
          rating: ticket.rating === null ? '' : String(ticket.rating),
          subject: ticket.subject,
          contactEmail: ticket.contactEmail,
          createdAt: ticket.createdAt,
          payloadJson: JSON.stringify(ticket),
        },
        permissions: [
          Permission.read(Role.user(input.userId)),
          Permission.delete(Role.user(input.userId)),
        ],
      });
      deliveryStatus = 'cloud_synced';
    } catch {
      // Fallback to local or webhook below
    }
  }

  if (deliveryStatus === 'local_saved' && /^https?:\/\//i.test(webhookUrl) && fetchFn) {
    try {
      const res = await fetchFn(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ticket),
      });
      if (res.ok) {
        deliveryStatus = 'webhook_sent';
      }
    } catch {
      // Non-fatal: still save locally so user never loses ticket
    }
  }

  ticket.deliveryStatus = deliveryStatus;

  const existing = loadLocalSupportTickets();
  const allTickets = [ticket, ...existing].slice(0, MAX_LOCAL_TICKETS);
  saveLocalSupportTickets(allTickets);

  return { ticket, allTickets };
}
