import type {
  CompanyProfile,
  CurrencyCode,
  Language,
  PublicQuoteDecision,
  PublicQuoteLineItem,
  PublicQuoteRecord,
  QuoteCalculationResult,
  QuoteDraft,
} from '@/types';

const LOCAL_PUBLIC_QUOTES_KEY = 'pcp_v4_public_quotes';

export function generatePublicToken(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let body = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(18);
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      body += chars[b % chars.length];
    }
  } else {
    for (let i = 0; i < 18; i++) {
      body += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return `q_${body}`;
}

export function sanitizePublicLogoUrl(url: string): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed) return '';
  if (/data:image\/svg\+xml/i.test(trimmed) || /^javascript:/i.test(trimmed)) {
    return '';
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export interface BuildPublicQuoteParams {
  token?: string | null;
  workspaceId: string;
  quoteId: string;
  draft: QuoteDraft;
  result: QuoteCalculationResult;
  companyProfile: CompanyProfile;
  currency: CurrencyCode;
  lang: Language;
  whiteLabelAllowed: boolean;
  existingDecision?: PublicQuoteDecision;
  existingDecidedAt?: string | null;
  existingApprovedByName?: string | null;
  existingClientComment?: string | null;
}

export function buildPublicQuoteRecord(params: BuildPublicQuoteParams): PublicQuoteRecord {
  const {
    token,
    workspaceId,
    quoteId,
    draft,
    result,
    companyProfile,
    currency,
    lang,
    whiteLabelAllowed,
    existingDecision = 'pending',
    existingDecidedAt = null,
    existingApprovedByName = null,
    existingClientComment = null,
  } = params;

  const items: PublicQuoteLineItem[] = result.items.map((calc, idx) => {
    const raw = draft.items[idx];
    const b = calc.costs.breakdown;
    const substrateParts: string[] = [];
    if (b.vinil?.name) substrateParts.push(b.vinil.name);
    if (b.sheet?.name) substrateParts.push(b.sheet.name);
    if (b.lamination?.name) substrateParts.push(`+ ${b.lamination.name}`);

    return {
      name: calc.name || raw?.name || `#${idx + 1}`,
      dimensionsLabel: `${raw?.width || calc.width} × ${raw?.height || calc.height} ${calc.unit}`,
      piecesSold: calc.piecesSold,
      doubleSided: calc.doubleSided,
      substrateSummary: substrateParts.join(' '),
      finishingsSummary: b.finishings.map((f) => f.name),
      unitSalePrice: calc.pricing.unitSalePrice,
      totalSalePrice: calc.pricing.totalSalePrice,
    };
  });

  return {
    token: token && token.trim() ? token.trim() : generatePublicToken(),
    workspaceId,
    quoteId,
    quoteNumber: draft.quoteNumber,
    currency,
    lang,
    issuedAt: new Date().toISOString().slice(0, 10),
    validUntil: draft.validUntil,
    company: {
      name: companyProfile.name.trim(),
      taxId: companyProfile.taxId.trim(),
      email: companyProfile.email.trim(),
      phone: companyProfile.phone.trim(),
      address: companyProfile.address.trim(),
      iban: companyProfile.iban.trim(),
      terms: companyProfile.defaultTerms.trim(),
      logoDataUrl: sanitizePublicLogoUrl(companyProfile.logoDataUrl),
    },
    whiteLabelAllowed,
    clientName: draft.clientName.trim(),
    clientTaxId: draft.clientTaxId.trim(),
    clientNotes: draft.clientNotes.trim(),
    items,
    grossSalePrice: result.grossSalePrice,
    clientDiscountPct: result.clientDiscountPct,
    clientDiscountAmount: result.clientDiscountAmount,
    subtotalExTax: result.totalSalePrice,
    taxRate: result.taxRate,
    taxAmount: result.taxAmount,
    totalPriceWithTax: result.totalPriceWithTax,
    decision: existingDecision,
    decidedAt: existingDecidedAt,
    approvedByName: existingApprovedByName,
    clientComment: existingClientComment,
  };
}

function readLocalPublicMap(): Record<string, PublicQuoteRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_PUBLIC_QUOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PublicQuoteRecord>) : {};
  } catch {
    return {};
  }
}

function writeLocalPublicMap(map: Record<string, PublicQuoteRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_PUBLIC_QUOTES_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues
  }
}

export function saveLocalPublicQuote(record: PublicQuoteRecord): void {
  const map = readLocalPublicMap();
  map[record.token] = record;
  writeLocalPublicMap(map);
}

export function loadLocalPublicQuote(token: string): PublicQuoteRecord | null {
  if (!token) return null;
  const map = readLocalPublicMap();
  return map[token.trim()] ?? null;
}

export function decideLocalPublicQuote(
  token: string,
  decision: 'approved' | 'rejected',
  approvedByName: string,
  clientComment: string
): PublicQuoteRecord | null {
  const cleanToken = token.trim();
  const map = readLocalPublicMap();
  const current = map[cleanToken];
  if (!current) return null;

  const updated: PublicQuoteRecord = {
    ...current,
    decision,
    decidedAt: new Date().toISOString(),
    approvedByName: approvedByName.trim().slice(0, 120) || current.clientName || 'Cliente',
    clientComment: clientComment.trim().slice(0, 500) || null,
  };
  map[cleanToken] = updated;
  writeLocalPublicMap(map);
  return updated;
}
