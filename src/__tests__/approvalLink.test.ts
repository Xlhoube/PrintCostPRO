import { describe, expect, it, vi } from 'vitest';
import {
  buildPdfCoverMessage,
  buildQuoteShareText,
  resolveApprovalLinkForShare,
  toSafeApprovalUrl,
} from '@/utils/share';
import { buildClientQuotePdfBytes } from '@/utils/quotePdf';
import { buildReportHtml } from '@/utils/printReport';
import { createTranslator } from '@/i18n';
import { calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import {
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMaterials,
} from '@/data/defaultCatalog';

const APPROVAL_URL = 'https://printcostpro-psi.vercel.app/q/tok_ABC123xyz';

function buildFixture() {
  const t = createTranslator('pt');
  const materials = createDefaultMaterials();
  const logistics = createDefaultLogistics();
  const company = createDefaultCompanyProfile();
  company.name = 'Grafica Aprovacao Lda';

  const draft = createEmptyQuoteDraft('ORC-2026-0500', 'cm');
  draft.clientName = 'Loja Central';
  draft.validUntil = '2026-12-31';
  draft.internalNotes = 'NOTA_INTERNA_SECRETA_42';

  const item = createDefaultLineItem('cm', 'Autocolante Montra');
  item.width = '100';
  item.height = '50';
  item.piecesSold = '2';
  item.vinilId = materials.vinil[0].id;
  item.salePrice = '90';
  draft.items = [item];

  const result = calculateQuote(draft, materials, logistics);
  return { t, company, draft, result };
}

describe('Cloud Pro online approval link', () => {
  it('only accepts http(s) or relative approval URLs', () => {
    expect(toSafeApprovalUrl(APPROVAL_URL)).toBe(APPROVAL_URL);
    expect(toSafeApprovalUrl('  /q/tok_1  ')).toBe('/q/tok_1');
    expect(toSafeApprovalUrl('javascript:alert(1)')).toBeNull();
    expect(toSafeApprovalUrl('data:text/html,<script>')).toBeNull();
    expect(toSafeApprovalUrl('')).toBeNull();
    expect(toSafeApprovalUrl(null)).toBeNull();
  });

  it('appends the approval link to WhatsApp/Email cover message and copy summary when provided', () => {
    const { t, company, draft, result } = buildFixture();
    const base = { draft, result, companyProfile: company, lang: 'pt' as const, currency: 'EUR' as const, t };

    const coverWith = buildPdfCoverMessage({ ...base, approvalUrl: APPROVAL_URL });
    const coverWithout = buildPdfCoverMessage(base);
    const coverXss = buildPdfCoverMessage({ ...base, approvalUrl: 'javascript:alert(1)' });
    expect(coverWith).toContain(APPROVAL_URL);
    expect(coverWithout).not.toContain('/q/');
    expect(coverXss).not.toContain('javascript:');

    const coverEmail = buildPdfCoverMessage({ ...base, channel: 'email', approvalUrl: APPROVAL_URL });
    expect(coverEmail).toContain(APPROVAL_URL);
    expect(coverEmail).toContain(`${APPROVAL_URL}?action=approve`);
    expect(coverEmail).toContain(`${APPROVAL_URL}?action=reject`);

    const coverWhatsapp = buildPdfCoverMessage({ ...base, channel: 'whatsapp', approvalUrl: APPROVAL_URL });
    expect(coverWhatsapp).toContain(APPROVAL_URL);
    expect(coverWhatsapp).not.toContain('?action=approve');
    expect(coverWhatsapp).not.toContain('?action=reject');

    const textWith = buildQuoteShareText({ ...base, approvalUrl: APPROVAL_URL });
    const textWithout = buildQuoteShareText(base);
    expect(textWith).toContain(APPROVAL_URL);
    expect(textWithout).not.toContain('/q/');
    expect(textWith).not.toContain('NOTA_INTERNA_SECRETA_42');
  });

  it('embeds clickable Approved and Rejected button annotations in the client PDF without printing raw URL text', async () => {
    const { t, company, draft, result } = buildFixture();
    const base = {
      draft,
      result,
      companyProfile: company,
      lang: 'pt' as const,
      currency: 'EUR' as const,
      whiteLabelAllowed: true,
      t,
    };

    const withLink = Buffer.from(await buildClientQuotePdfBytes({ ...base, approvalUrl: APPROVAL_URL })).toString('latin1');
    expect(withLink).toContain('/URI');
    expect(withLink).toContain(`${APPROVAL_URL}?action=approve`);
    expect(withLink).toContain(`${APPROVAL_URL}?action=reject`);
    expect(withLink).toContain(t('pdf_approval_btn_approve'));
    expect(withLink).toContain(t('pdf_approval_btn_reject'));
    expect(withLink).toContain(t('pdf_online_approval_title').toUpperCase());
    expect(withLink).not.toContain(`(${APPROVAL_URL}) Tj`);
    expect(withLink).not.toContain('NOTA_INTERNA_SECRETA_42');

    const withoutLink = Buffer.from(await buildClientQuotePdfBytes(base)).toString('latin1');
    expect(withoutLink).not.toContain('/URI');
    expect(withoutLink).not.toContain('/q/tok_');

    const relativeOnly = Buffer.from(await buildClientQuotePdfBytes({ ...base, approvalUrl: '/q/tok_rel' })).toString('latin1');
    expect(relativeOnly).not.toContain('/URI');
  });

  it('renders Approved and Rejected buttons on client reports without raw URL text', () => {
    const { t, company, draft, result } = buildFixture();
    const base = { draft, result, companyProfile: company, lang: 'pt' as const, currency: 'EUR' as const, t };

    const clientHtml = buildReportHtml({ ...base, reportType: 'client', approvalUrl: APPROVAL_URL });
    expect(clientHtml).toContain(`href="${APPROVAL_URL}?action=approve"`);
    expect(clientHtml).toContain(`href="${APPROVAL_URL}?action=reject"`);
    expect(clientHtml).toContain(`>${t('pdf_approval_btn_approve')}</a>`);
    expect(clientHtml).toContain(`>${t('pdf_approval_btn_reject')}</a>`);
    expect(clientHtml).not.toContain(`>${APPROVAL_URL}</a>`);
    expect(clientHtml).toContain(t('pdf_online_approval_title'));

    for (const reportType of ['production', 'internal'] as const) {
      const html = buildReportHtml({ ...base, reportType, approvalUrl: APPROVAL_URL });
      expect(html).not.toContain(APPROVAL_URL);
    }

    const xssHtml = buildReportHtml({ ...base, reportType: 'client', approvalUrl: 'javascript:alert(1)' });
    expect(xssHtml).not.toContain('javascript:alert');
  });

  it('resolves approval link on first send/print and falls back cleanly on transient failure', async () => {
    const publishFirst = vi.fn(async () => '/q/tok_first');
    const first = await resolveApprovalLinkForShare({
      approvalLinkActive: true,
      existingPath: null,
      publishSilent: publishFirst,
      origin: 'https://example.com',
    });
    expect(publishFirst).toHaveBeenCalledTimes(1);
    expect(first).toEqual({
      path: '/q/tok_first',
      absoluteUrl: 'https://example.com/q/tok_first',
    });

    const publishReturnsNull = vi.fn(async () => null);
    const fallbackOnNull = await resolveApprovalLinkForShare({
      approvalLinkActive: true,
      existingPath: '/q/tok_existing',
      publishSilent: publishReturnsNull,
      origin: 'https://example.com',
    });
    expect(fallbackOnNull).toEqual({
      path: '/q/tok_existing',
      absoluteUrl: 'https://example.com/q/tok_existing',
    });

    const publishThrows = vi.fn(async () => {
      throw new Error('network down');
    });
    const fallbackOnThrow = await resolveApprovalLinkForShare({
      approvalLinkActive: true,
      existingPath: '/q/tok_existing',
      publishSilent: publishThrows,
      origin: 'https://example.com',
    });
    expect(fallbackOnThrow).toEqual({
      path: '/q/tok_existing',
      absoluteUrl: 'https://example.com/q/tok_existing',
    });

    const publishSkipped = vi.fn(async () => '/q/tok_never');
    const inactive = await resolveApprovalLinkForShare({
      approvalLinkActive: false,
      existingPath: '/q/tok_existing',
      publishSilent: publishSkipped,
      origin: 'https://example.com',
    });
    expect(publishSkipped).not.toHaveBeenCalled();
    expect(inactive).toEqual({
      path: '/q/tok_existing',
      absoluteUrl: null,
    });
  });
});
