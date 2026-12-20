import { describe, expect, it } from 'vitest';
import {
  buildAccountingWebhookPayload,
  computeHmacSha256Hex,
  validateWebhookUrl,
} from '@/services/accountingBridgeService';
import {
  isAllowedTargetUrl,
  sanitizeCustomHeader,
  signPayloadHmacSha256,
  validateBridgeRequest,
} from '../../functions/accounting-bridge/src/handler.mjs';
import {
  calculateQuote,
  createDefaultLineItem,
  createEmptyQuoteDraft,
} from '@/engine';
import {
  createDefaultBusinessSettings,
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMachines,
  createDefaultMaterials,
} from '@/data/defaultCatalog';
import type { SavedQuote } from '@/types';

function makeSampleQuote(): SavedQuote {
  const materials = createDefaultMaterials();
  const logistics = createDefaultLogistics();
  const machines = createDefaultMachines();
  const settings = createDefaultBusinessSettings();
  const draft = createEmptyQuoteDraft('ORC-2026-0099', 'cm', '23');
  draft.clientName = 'Gráfica Exemplo';
  draft.clientTaxId = '501234567';
  draft.clientEmail = 'faturacao@exemplo.pt';
  draft.clientPhone = '+351910000000';
  draft.clientDiscountPct = '10';
  draft.clientNotes = 'Prazo 5 dias úteis';
  draft.internalNotes = 'Custo extra de montagem interno';

  const item = createDefaultLineItem('cm');
  item.name = 'Banner Lona 440g';
  item.width = '200';
  item.height = '100';
  item.piecesSold = '2';
  item.priceSource = 'total';
  item.salePrice = '100';
  item.unitSalePrice = '50';
  draft.items = [item];

  const snapshot = calculateQuote(draft, materials, logistics, machines, settings);
  return {
    id: 'quote_99',
    quoteNumber: draft.quoteNumber,
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
    validUntil: '2027-01-19',
    status: 'approved',
    currency: 'EUR',
    draft,
    snapshot,
  };
}

describe('accountingBridgeService', () => {
  it('validates webhook URLs properly', () => {
    expect(validateWebhookUrl('https://hook.eu2.make.com/abc123')).toBe(true);
    expect(validateWebhookUrl('http://localhost:5678/webhook/test')).toBe(true);
    expect(validateWebhookUrl('http://127.0.0.1:3000/hook')).toBe(true);
    expect(validateWebhookUrl('http://example.com/insecure')).toBe(false);
    expect(validateWebhookUrl('ftp://example.com/file')).toBe(false);
    expect(validateWebhookUrl('')).toBe(false);
    expect(validateWebhookUrl('not-a-url')).toBe(false);
  });

  it('builds accounting webhook payload with accurate totals and respects internalNotes toggle', () => {
    const quote = makeSampleQuote();
    const companyProfile = {
      ...createDefaultCompanyProfile(),
      name: 'PrintCost Studio',
      taxId: '509999999',
    };

    const payloadPrivate = buildAccountingWebhookPayload({
      quote,
      companyProfile,
      event: 'quote.approved',
      providerPreset: 'moloni',
      includeInternalNotes: false,
    });

    expect(payloadPrivate.schemaVersion).toBe('1.0');
    expect(payloadPrivate.event).toBe('quote.approved');
    expect(payloadPrivate.providerPreset).toBe('moloni');
    expect(payloadPrivate.issuer.name).toBe('PrintCost Studio');
    expect(payloadPrivate.customer.taxId).toBe('501234567');
    expect(payloadPrivate.document.clientNotes).toBe('Prazo 5 dias úteis');
    expect(payloadPrivate.document.internalNotes).toBeUndefined();
    expect(payloadPrivate.totals.grossSubtotalExTax).toBe(100);
    expect(payloadPrivate.totals.discountPct).toBe(10);
    expect(payloadPrivate.totals.subtotalExTax).toBe(90);
    expect(payloadPrivate.totals.taxRatePct).toBe(23);
    expect(payloadPrivate.totals.taxAmount).toBe(20.7);
    expect(payloadPrivate.totals.totalIncTax).toBe(110.7);
    expect(payloadPrivate.lines).toHaveLength(1);
    expect(payloadPrivate.lines[0].netSubtotalExTax).toBe(90);
    expect(payloadPrivate.lines[0].taxAmount).toBe(20.7);
    expect(payloadPrivate.lines[0].lineTotalIncTax).toBe(110.7);

    const payloadWithInternal = buildAccountingWebhookPayload({
      quote,
      companyProfile,
      event: 'quote.manual_sync',
      providerPreset: 'n8n',
      includeInternalNotes: true,
    });

    expect(payloadWithInternal.document.internalNotes).toBe('Custo extra de montagem interno');
  });

  it('computes HMAC-SHA256 signatures matching the server-side Appwrite Function handler', async () => {
    const sample = JSON.stringify({ hello: 'printcost' });
    const secret = 'super-secret-key';

    const clientHex = await computeHmacSha256Hex(sample, secret);
    const serverSig = signPayloadHmacSha256(sample, secret);

    expect(serverSig).toBe(`sha256=${clientHex}`);
  });
});

describe('accounting-bridge Appwrite Function handler security', () => {
  it('blocks SSRF targets and non-HTTPS URLs', () => {
    expect(isAllowedTargetUrl('https://hook.eu2.make.com/xyz')).toBe(true);
    expect(isAllowedTargetUrl('https://n8n.example.com/webhook/abc')).toBe(true);

    expect(isAllowedTargetUrl('http://hook.eu2.make.com/xyz')).toBe(false);
    expect(isAllowedTargetUrl('https://localhost/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://127.0.0.1/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://10.0.0.1/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://192.168.1.10/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isAllowedTargetUrl('https://172.16.0.1/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://[::1]/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://user:pass@example.com/hook')).toBe(false);
  });

  it('sanitizes custom headers and rejects forbidden headers', () => {
    expect(sanitizeCustomHeader('X-API-Key', 'abc123')).toEqual({
      name: 'X-API-Key',
      value: 'abc123',
    });
    expect(sanitizeCustomHeader('Host', 'evil.com')).toBeNull();
    expect(sanitizeCustomHeader('Content-Length', '10')).toBeNull();
    expect(sanitizeCustomHeader('X-Bad\r\nHeader', 'val')).toBeNull();
    expect(sanitizeCustomHeader('X-Test', 'val\nInject')).toBeNull();
  });

  it('validates bridge request payloads', () => {
    expect(validateBridgeRequest(null)).toEqual({ ok: false, error: 'invalid_body' });
    expect(
      validateBridgeRequest({ webhookUrl: 'https://127.0.0.1/x', payload: {} })
    ).toEqual({ ok: false, error: 'invalid_or_disallowed_url' });
    expect(
      validateBridgeRequest({ webhookUrl: 'https://hook.eu2.make.com/x', payload: 'bad' })
    ).toEqual({ ok: false, error: 'invalid_payload' });

    const okRes = validateBridgeRequest({
      webhookUrl: 'https://hook.eu2.make.com/x',
      payload: { event: 'quote.approved' },
      signingSecret: 'mysecret',
      customHeaderName: 'X-API-Key',
      customHeaderValue: 'secret-token',
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.customHeader).toEqual({ name: 'X-API-Key', value: 'secret-token' });
      expect(okRes.signingSecret).toBe('mysecret');
    }
  });
});
