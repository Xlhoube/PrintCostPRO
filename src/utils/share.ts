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
  t: TranslatorFn;
}

export function buildQuoteShareText({
  draft,
  result,
  companyProfile,
  lang,
  currency,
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

  return lines.join('\n');
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = phone.replace(/\D+/g, '');
  const encoded = encodeURIComponent(text);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildMailtoUrl(email: string, subject: string, body: string): string {
  const cleanEmail = email.trim();
  const qSubject = encodeURIComponent(subject);
  const qBody = encodeURIComponent(body);
  return `mailto:${cleanEmail}?subject=${qSubject}&body=${qBody}`;
}
