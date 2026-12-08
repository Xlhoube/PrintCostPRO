import { describe, expect, it, vi } from 'vitest';
import {
  buildMailtoUrl,
  buildPdfCoverMessage,
  buildQuoteShareText,
  buildWhatsAppUrl,
  canSharePdfFile,
  shareQuotePdfChannel,
} from '@/utils/share';
import { createTranslator } from '@/i18n';
import { calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import {
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMaterials,
} from '@/data/defaultCatalog';

describe('quote sharing helpers', () => {
  it('builds customer-safe share text without internalNotes or cost/margin leaks', () => {
    const t = createTranslator('pt');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const company = createDefaultCompanyProfile();
    company.name = 'PrintLab Studio';

    const draft = createEmptyQuoteDraft('ORC-2026-0077', 'cm');
    draft.clientName = 'Café Central';
    draft.clientPhone = '+351 912 345 678';
    draft.clientEmail = 'cafe@example.com';
    draft.clientNotes = 'Entrega prevista em 48h.';
    draft.internalNotes = 'MARGEM INTERNA SECRETA 65% CUSTO 20';

    const item = createDefaultLineItem('cm', 'Vinil Montra');
    item.width = '100';
    item.height = '50';
    item.piecesSold = '2';
    item.vinilId = materials.vinil[0].id;
    item.salePrice = '100';
    draft.items = [item];

    const result = calculateQuote(draft, materials, logistics);
    const text = buildQuoteShareText({
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      t,
    });

    expect(text).toContain('PrintLab Studio');
    expect(text).toContain('ORC-2026-0077');
    expect(text).toContain('Vinil Montra');
    expect(text).toContain('Entrega prevista em 48h.');
    expect(text).not.toContain('MARGEM INTERNA SECRETA');

    const waUrl = buildWhatsAppUrl(draft.clientPhone, text);
    expect(waUrl.startsWith('https://wa.me/351912345678?text=')).toBe(true);

    const mailUrl = buildMailtoUrl(draft.clientEmail, 'Orçamento ORC-2026-0077', text);
    expect(mailUrl.startsWith('mailto:cafe@example.com?subject=')).toBe(true);
  });

  it('builds a concise PDF cover message without dumping line items or internal notes', () => {
    const t = createTranslator('pt');
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const company = createDefaultCompanyProfile();
    company.name = 'PrintLab Studio';

    const draft = createEmptyQuoteDraft('ORC-2026-0099', 'cm');
    draft.validUntil = '2026-12-31';
    draft.internalNotes = 'SEGREDO INTERNO TOTAL';

    const item = createDefaultLineItem('cm', 'Banner Gigante Exclusivo');
    item.width = '300';
    item.height = '100';
    item.piecesSold = '1';
    item.vinilId = materials.vinil[0].id;
    item.salePrice = '150';
    draft.items = [item];

    const result = calculateQuote(draft, materials, logistics);
    const cover = buildPdfCoverMessage({
      draft,
      result,
      companyProfile: company,
      lang: 'pt',
      currency: 'EUR',
      t,
    });

    expect(cover).toContain('ORC-2026-0099');
    expect(cover).toContain('PrintLab Studio');
    expect(cover).toContain('2026-12-31');
    expect(cover).not.toContain('Banner Gigante Exclusivo');
    expect(cover).not.toContain('SEGREDO INTERNO TOTAL');
  });

  it('uses Web Share Level 2 file sharing when supported and honors AbortError cancel silently', async () => {
    const pdfFile = new File(['%PDF-1.4 mock'], 'Orcamento_ORC-1.pdf', { type: 'application/pdf' });
    const shareSpy = vi.fn().mockResolvedValue(undefined);
    const downloadSpy = vi.fn();
    const openSpy = vi.fn();

    expect(
      canSharePdfFile(pdfFile, {
        canShare: () => true,
        share: shareSpy,
      })
    ).toBe(true);
    expect(canSharePdfFile(pdfFile, undefined)).toBe(false);

    const nativeOutcome = await shareQuotePdfChannel(
      {
        channel: 'whatsapp',
        pdfFile,
        draft: { quoteNumber: 'ORC-1', clientPhone: '+351912345678', clientEmail: '' },
        title: 'Orcamento ORC-1',
        coverMessage: 'Segue em anexo o PDF.',
        subject: 'Orcamento ORC-1',
      },
      {
        navigator: { canShare: () => true, share: shareSpy },
        downloadFile: downloadSpy,
        openWindow: openSpy,
      }
    );

    expect(nativeOutcome).toEqual({ mode: 'native_share', filename: 'Orcamento_ORC-1.pdf' });
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(shareSpy.mock.calls[0][0]?.files?.[0]).toBe(pdfFile);
    expect(downloadSpy).not.toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();

    const abortErr = Object.assign(new Error('User cancelled'), { name: 'AbortError' });
    const cancelledOutcome = await shareQuotePdfChannel(
      {
        channel: 'email',
        pdfFile,
        draft: { quoteNumber: 'ORC-1', clientPhone: '', clientEmail: 'a@b.pt' },
        title: 'Orcamento ORC-1',
        coverMessage: 'Segue em anexo o PDF.',
        subject: 'Orcamento ORC-1',
      },
      {
        navigator: { canShare: () => true, share: vi.fn().mockRejectedValue(abortErr) },
        downloadFile: downloadSpy,
        openWindow: openSpy,
      }
    );

    expect(cancelledOutcome).toEqual({ mode: 'cancelled', filename: 'Orcamento_ORC-1.pdf' });
    expect(downloadSpy).not.toHaveBeenCalled();
  });

  it('downloads PDF and opens short WhatsApp or Email cover draft on desktop fallback', async () => {
    const pdfFile = new File(['%PDF-1.4 mock'], 'Orcamento_ORC-2.pdf', { type: 'application/pdf' });
    const downloadSpy = vi.fn();
    const openSpy = vi.fn();
    const mailtoSpy = vi.fn();

    const waOutcome = await shareQuotePdfChannel(
      {
        channel: 'whatsapp',
        pdfFile,
        draft: { quoteNumber: 'ORC-2', clientPhone: '+351 911 222 333', clientEmail: 'cli@ex.pt' },
        title: 'Orcamento ORC-2',
        coverMessage: 'Segue PDF ORC-2',
        subject: 'Orcamento ORC-2',
      },
      {
        navigator: { canShare: () => false, share: vi.fn() },
        downloadFile: downloadSpy,
        openWindow: openSpy,
        navigateMailto: mailtoSpy,
      }
    );

    expect(waOutcome.mode).toBe('fallback_download');
    expect(downloadSpy).toHaveBeenCalledWith(pdfFile);
    expect(openSpy).toHaveBeenCalledWith(
      'https://wa.me/351911222333?text=Segue%20PDF%20ORC-2',
      '_blank',
      'noopener,noreferrer'
    );

    const emailOutcome = await shareQuotePdfChannel(
      {
        channel: 'email',
        pdfFile,
        draft: { quoteNumber: 'ORC-2', clientPhone: '', clientEmail: 'cli@ex.pt' },
        title: 'Orcamento ORC-2',
        coverMessage: 'Segue PDF ORC-2',
        subject: 'Orcamento ORC-2',
      },
      {
        navigator: { canShare: () => false },
        downloadFile: downloadSpy,
        openWindow: openSpy,
        navigateMailto: mailtoSpy,
      }
    );

    expect(emailOutcome.mode).toBe('fallback_download');
    expect(downloadSpy).toHaveBeenCalledTimes(2);
    expect(mailtoSpy).toHaveBeenCalledWith(
      'mailto:cli@ex.pt?subject=Orcamento%20ORC-2&body=Segue%20PDF%20ORC-2'
    );
  });
});
