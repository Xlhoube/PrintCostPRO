import type {
  CompanyProfile,
  CurrencyCode,
  Language,
  QuoteCalculationResult,
  QuoteDraft,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import { UNITS } from '@/i18n/constants';
import { formatCurrency } from '@/engine/numbers';

export interface QuoteShareParams {
  draft: QuoteDraft;
  result: QuoteCalculationResult;
  companyProfile: CompanyProfile;
  lang: Language;
  currency: CurrencyCode;
  approvalUrl?: string | null;
  t: TranslatorFn;
}

export function toSafeApprovalUrl(raw?: string | null): string | null {
  const cleaned = String(raw ?? '').trim();
  if (!cleaned) return null;
  if (/^(https?:\/\/|\/)/i.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function buildApprovalActionUrl(
  baseUrl: string,
  action: 'approve' | 'reject'
): string | null {
  const cleaned = String(baseUrl ?? '').trim();
  if (!/^https?:\/\//i.test(cleaned)) {
    return null;
  }
  try {
    const url = new URL(cleaned);
    url.searchParams.set('action', action);
    return url.toString();
  } catch {
    return null;
  }
}

export interface ResolveApprovalLinkOptions {
  approvalLinkActive: boolean;
  existingPath: string | null;
  publishSilent?: () => Promise<string | null>;
  origin?: string;
}

export interface ResolveApprovalLinkResult {
  path: string | null;
  absoluteUrl: string | null;
}

/**
 * Resolves the approval link path and absolute URL for sharing or printing a client quote.
 * Always tries `publishSilent` first when active, falling back to `existingPath` on null/error.
 */
export async function resolveApprovalLinkForShare(
  options: ResolveApprovalLinkOptions
): Promise<ResolveApprovalLinkResult> {
  const { approvalLinkActive, existingPath, publishSilent, origin } = options;
  if (!approvalLinkActive) {
    return { path: existingPath, absoluteUrl: null };
  }

  const baseOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : undefined);

  const toAbs = (rawPath: string | null): string | null => {
    const safe = toSafeApprovalUrl(rawPath);
    if (!safe) return null;
    if (/^https?:\/\//i.test(safe)) return safe;
    return baseOrigin ? `${baseOrigin}${safe}` : safe;
  };

  if (publishSilent) {
    try {
      const next = await publishSilent();
      if (next) {
        return { path: next, absoluteUrl: toAbs(next) };
      }
    } catch {
      // Fall back to existingPath if silent publish throws transiently
    }
  }

  if (existingPath) {
    return { path: existingPath, absoluteUrl: toAbs(existingPath) };
  }

  return { path: null, absoluteUrl: null };
}

export function buildQuoteShareText({
  draft,
  result,
  companyProfile,
  lang,
  currency,
  approvalUrl,
  t,
}: QuoteShareParams): string {
  const fmt = (val: number) => formatCurrency(val, currency, lang);
  const sender = companyProfile.name.trim() || 'PrintCost Pro';
  const lines: string[] = [];

  lines.push(`*${sender}* — ${t('pdf_quote_title')} ${draft.quoteNumber}`);
  if (draft.clientName.trim()) {
    lines.push(`${t('client_name')}: ${draft.clientName.trim()}`);
  }
  lines.push('');

  result.items.forEach((item, index) => {
    const unitMeta = UNITS[item.unit] ?? UNITS.metric;
    const itemTitle = item.name.trim() || `${t('item_default_name')} #${index + 1}`;
    const dims =
      item.width > 0 && item.height > 0 ? ` (${item.width}x${item.height}${unitMeta.defaultUnit})` : '';
    lines.push(
      `• ${itemTitle}${dims} × ${item.piecesSold} ${t('pieces_short')}: ${fmt(item.pricing.totalSalePrice)}`
    );
  });

  lines.push('');
  if (result.clientDiscountAmount > 0) {
    lines.push(`${t('gross_subtotal')}: ${fmt(result.grossSalePrice)}`);
    lines.push(
      `${t('client_discount_applied')} (-${result.clientDiscountPct.toFixed(1)}%): -${fmt(
        result.clientDiscountAmount
      )}`
    );
  }
  lines.push(`${t('subtotal_ex_tax')}: ${fmt(result.totalSalePrice)}`);
  if (result.taxRate > 0) {
    lines.push(`${t('tax_amount')} (${result.taxRate.toFixed(1)}%): ${fmt(result.taxAmount)}`);
  }
  lines.push(`*${t('final_price_inc_tax')}: ${fmt(result.totalPriceWithTax)}*`);

  if (draft.validUntil) {
    lines.push(`${t('valid_until')}: ${draft.validUntil}`);
  }
  if (draft.clientNotes.trim()) {
    lines.push('');
    lines.push(draft.clientNotes.trim());
  }

  const safeUrl = toSafeApprovalUrl(approvalUrl);
  if (safeUrl) {
    lines.push('');
    lines.push(t('share_approval_link_line', { url: safeUrl }));
  }

  return lines.join('\n');
}

export function buildPdfCoverMessage(
  params: QuoteShareParams & { channel?: SharePdfChannel }
): string {
  const { draft, result, companyProfile, lang, currency, approvalUrl, channel, t } = params;
  const sender = (companyProfile.name ?? '').trim() || 'PrintCost Pro';
  const formattedTotal = formatCurrency(result.totalPriceWithTax, currency, lang)
    .replace(/[\u00A0\u202F]/g, ' ');
  const lines: string[] = [
    t('share_pdf_cover_greeting', {
      quoteNumber: draft.quoteNumber ?? '',
      company: sender,
      total: formattedTotal,
    }),
  ];
  const validUntil = (draft.validUntil ?? '').trim();
  if (validUntil) {
    lines.push(t('share_pdf_cover_validity', { validUntil }));
  }
  const safeUrl = toSafeApprovalUrl(approvalUrl);
  if (safeUrl) {
    lines.push(t('share_approval_link_line', { url: safeUrl }));
    if (channel === 'email') {
      const approveUrl = buildApprovalActionUrl(safeUrl, 'approve');
      const rejectUrl = buildApprovalActionUrl(safeUrl, 'reject');
      if (approveUrl && rejectUrl) {
        lines.push(t('share_approval_approve_link_line', { url: approveUrl }));
        lines.push(t('share_approval_reject_link_line', { url: rejectUrl }));
      }
    }
  }
  return lines.join('\n');
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = String(phone ?? '').replace(/\D+/g, '');
  const encoded = encodeURIComponent(String(text ?? ''));
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildMailtoUrl(email: string, subject: string, body: string): string {
  const cleanEmail = String(email ?? '').trim();
  const qSubject = encodeURIComponent(String(subject ?? ''));
  const qBody = encodeURIComponent(String(body ?? ''));
  return `mailto:${cleanEmail}?subject=${qSubject}&body=${qBody}`;
}

export type SharePdfChannel = 'whatsapp' | 'email';

export interface ShareNavigatorLike {
  canShare?: (data?: ShareData) => boolean;
  share?: (data?: ShareData) => Promise<void>;
}

export interface ShareQuotePdfOptions {
  channel: SharePdfChannel;
  pdfFile: File;
  draft: Pick<QuoteShareParams['draft'], 'quoteNumber' | 'clientPhone' | 'clientEmail'>;
  title: string;
  coverMessage: string;
  subject: string;
}

export interface ShareQuotePdfDeps {
  navigator?: ShareNavigatorLike;
  downloadFile?: (file: File) => void;
  openWindow?: (url: string, target?: string, features?: string) => unknown;
  navigateMailto?: (url: string) => void;
}

export type ShareQuotePdfOutcome =
  | { mode: 'native_share'; filename: string }
  | { mode: 'cancelled'; filename: string }
  | { mode: 'fallback_download'; filename: string; url: string };

export function canSharePdfFile(
  file: File,
  nav: ShareNavigatorLike | undefined = typeof navigator !== 'undefined' ? navigator : undefined
): boolean {
  if (!nav || typeof nav.share !== 'function' || typeof nav.canShare !== 'function') {
    return false;
  }
  try {
    return Boolean(nav.canShare({ files: [file] }));
  } catch {
    return false;
  }
}

export function downloadPdfFile(file: File): void {
  const objectUrl = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = file.name;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}

export async function shareQuotePdfChannel(
  options: ShareQuotePdfOptions,
  deps: ShareQuotePdfDeps = {}
): Promise<ShareQuotePdfOutcome> {
  const { channel, pdfFile, draft, title, coverMessage, subject } = options;
  const nav = deps.navigator ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  const triggerDownload = deps.downloadFile ?? downloadPdfFile;
  const openWin =
    deps.openWindow ?? ((url: string, target?: string, features?: string) => window.open(url, target, features));
  const triggerMailto =
    deps.navigateMailto ??
    ((url: string) => {
      window.location.href = url;
    });

  if (canSharePdfFile(pdfFile, nav)) {
    try {
      await nav!.share!({
        files: [pdfFile],
        title,
        text: coverMessage,
      });
      return { mode: 'native_share', filename: pdfFile.name };
    } catch (error) {
      const errName = error && typeof error === 'object' ? (error as { name?: string }).name : undefined;
      if (errName === 'AbortError') {
        return { mode: 'cancelled', filename: pdfFile.name };
      }
      // Non-abort error (e.g., NotAllowedError on desktop): fall through to download + channel open
    }
  }

  triggerDownload(pdfFile);

  if (channel === 'whatsapp') {
    const url = buildWhatsAppUrl(draft.clientPhone, coverMessage);
    try {
      openWin(url, '_blank', 'noopener,noreferrer');
    } catch {
      /* ignore popup blocker errors after PDF download */
    }
    return { mode: 'fallback_download', filename: pdfFile.name, url };
  }

  const url = buildMailtoUrl(draft.clientEmail, subject, coverMessage);
  try {
    triggerMailto(url);
  } catch {
    /* ignore protocol handler restrictions after PDF download */
  }
  return { mode: 'fallback_download', filename: pdfFile.name, url };
}

