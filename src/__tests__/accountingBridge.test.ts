import { describe, expect, it, vi } from 'vitest';
import {
  buildAccountingWebhookPayload,
  computeHmacSha256Hex,
  validateWebhookUrl,
} from '@/services/accountingBridgeService';
import {
  assertAllowedTargetUrl,
  isAllowedTargetUrl,
  MAX_PAYLOAD_BYTES,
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
  it('blocks SSRF targets, IPv6-mapped IPv4 bypasses, DNS rebinding, and non-HTTPS URLs', async () => {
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
    expect(isAllowedTargetUrl('https://[::ffff:127.0.0.1]/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://[::ffff:169.254.169.254]/latest/meta-data')).toBe(false);
    expect(isAllowedTargetUrl('https://[::ffff:10.0.0.1]/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://[0:0:0:0:0:ffff:127.0.0.1]/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://[::127.0.0.1]/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://[::a9fe:a9fe]/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://[2001::1]/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://[ff02::1]/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://198.18.0.1/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://user:pass@example.com/hook')).toBe(false);
    expect(isAllowedTargetUrl('https://example.com:22/hook')).toBe(false);

    const lookupPrivate = vi.fn().mockResolvedValue([{ address: '169.254.169.254' }]);
    expect(await assertAllowedTargetUrl('https://169.254.169.254.nip.io/hook', lookupPrivate)).toEqual({
      ok: false,
      error: 'disallowed_target_ip',
    });

    const lookupMapped = vi.fn().mockResolvedValue([{ address: '::ffff:10.0.0.5' }]);
    expect(await assertAllowedTargetUrl('https://evil.example/hook', lookupMapped)).toEqual({
      ok: false,
      error: 'disallowed_target_ip',
    });

    const lookupPublic = vi.fn().mockResolvedValue([{ address: '93.184.216.34' }]);
    expect(await assertAllowedTargetUrl('https://example.com/hook', lookupPublic)).toEqual({
      ok: true,
      resolvedAddress: '93.184.216.34',
      resolvedFamily: 4,
    });
  });

  it('sanitizes custom headers and rejects forbidden headers', () => {
    expect(sanitizeCustomHeader('X-API-Key', 'abc123')).toEqual({
      name: 'X-API-Key',
      value: 'abc123',
    });
    expect(sanitizeCustomHeader('Host', 'evil.com')).toBeNull();
    expect(sanitizeCustomHeader('Content-Length', '10')).toBeNull();
    expect(sanitizeCustomHeader('X-Appwrite-JWT', 'secret')).toBeNull();
    expect(sanitizeCustomHeader('X-Bad\r\nHeader', 'val')).toBeNull();
    expect(sanitizeCustomHeader('X-Test', 'val\nInject')).toBeNull();
  });

  it('validates bridge request payloads including event name and payload size limit', () => {
    expect(validateBridgeRequest(null)).toEqual({ ok: false, error: 'invalid_body' });
    expect(
      validateBridgeRequest({ webhookUrl: 'https://127.0.0.1/x', payload: {} })
    ).toEqual({ ok: false, error: 'invalid_or_disallowed_url' });
    expect(
      validateBridgeRequest({ webhookUrl: 'https://hook.eu2.make.com/x', payload: 'bad' })
    ).toEqual({ ok: false, error: 'invalid_payload' });
    expect(
      validateBridgeRequest({
        webhookUrl: 'https://hook.eu2.make.com/x',
        payload: { ok: true },
        event: 'bad\r\nheader',
      })
    ).toEqual({ ok: false, error: 'invalid_event' });
    expect(
      validateBridgeRequest({
        webhookUrl: 'https://hook.eu2.make.com/x',
        payload: { big: 'x'.repeat(MAX_PAYLOAD_BYTES + 10) },
      })
    ).toEqual({ ok: false, error: 'payload_too_large' });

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

  it('enforces auth, Windows Tauri CORS, DNS pinning, redirect blocking, rate limit, and omits responsePreview', async () => {
    const modUrl = new URL('../../functions/accounting-bridge/src/main.mjs', import.meta.url).href;
    const mod = (await import(/* @vite-ignore */ modUrl)) as {
      createAccountingBridgeHandler: (deps: {
        lookupFn?: (host: string, opts: { all: true; verbatim: true }) => Promise<Array<{ address: string }>>;
        sendRequest: (args: {
          url: string;
          resolvedAddress: string;
          resolvedFamily: 4 | 6;
          headers: Record<string, string>;
          body: string;
          timeoutMs: number;
        }) => Promise<{ status: number }>;
        rateBuckets?: Map<string, { start: number; count: number }>;
      }) => (ctx: {
        req: Record<string, unknown>;
        res: {
          json: (body: unknown, status?: number, headers?: Record<string, string>) => unknown;
          text: (body: string, status?: number, headers?: Record<string, string>) => unknown;
        };
        log: (msg: string) => void;
        error: (msg: string) => void;
      }) => Promise<{ status: number; body: Record<string, unknown>; headers?: Record<string, string> }>;
    };

    const makeRes = () => ({
      json: (body: unknown, status = 200, headers?: Record<string, string>) => ({ status, body, headers }),
      text: (body: string, status = 200, headers?: Record<string, string>) => ({ status, body, headers }),
    });

    const sendRequest = vi.fn();
    const lookupFn = vi.fn().mockResolvedValue([{ address: '93.184.216.34' }]);
    const handler = mod.createAccountingBridgeHandler({ lookupFn, sendRequest });

    const unauth = await handler({
      req: { method: 'POST', headers: {}, body: { webhookUrl: 'https://93.184.216.34/hook', payload: { a: 1 } } },
      res: makeRes(),
      log: () => {},
      error: () => {},
    });
    expect(unauth.status).toBe(401);
    expect(unauth.body.error).toBe('unauthorized');

    const badOrigin = await handler({
      req: {
        method: 'POST',
        headers: { origin: 'https://evil.example', 'x-appwrite-user-id': 'usr_ok' },
        body: { webhookUrl: 'https://hook.example.com/in', payload: { a: 1 } },
      },
      res: makeRes(),
      log: () => {},
      error: () => {},
    });
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error).toBe('origin_not_allowed');

    sendRequest.mockResolvedValueOnce({ status: 302 });
    const redir = await handler({
      req: {
        method: 'POST',
        headers: { origin: 'http://tauri.localhost', 'x-appwrite-user-id': 'usr_ok' },
        body: { webhookUrl: 'https://hook.example.com/in', payload: { a: 1 } },
      },
      res: makeRes(),
      log: () => {},
      error: () => {},
    });
    expect(redir.status).toBe(400);
    expect(redir.body.error).toBe('redirects_not_allowed');
    expect(redir.headers?.['Access-Control-Allow-Origin']).toBe('http://tauri.localhost');
    expect(sendRequest).toHaveBeenLastCalledWith(
      expect.objectContaining({
        resolvedAddress: '93.184.216.34',
        resolvedFamily: 4,
      })
    );

    sendRequest.mockResolvedValueOnce({ status: 200 });
    const ok = await handler({
      req: {
        method: 'POST',
        headers: { origin: 'http://tauri.localhost', 'x-appwrite-user-id': 'usr_ok' },
        body: { webhookUrl: 'https://hook.example.com/in', payload: { a: 1 } },
      },
      res: makeRes(),
      log: () => {},
      error: () => {},
    });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ ok: true, httpStatus: 200 });
    expect('responsePreview' in ok.body).toBe(false);

    const rateBuckets = new Map<string, { start: number; count: number }>([
      ['usr_limited', { start: Date.now(), count: 30 }],
    ]);
    const limitedHandler = mod.createAccountingBridgeHandler({ lookupFn, sendRequest, rateBuckets });
    const limited = await limitedHandler({
      req: {
        method: 'POST',
        headers: { 'x-appwrite-user-id': 'usr_limited' },
        body: { webhookUrl: 'https://hook.example.com/in', payload: { a: 1 } },
      },
      res: makeRes(),
      log: () => {},
      error: () => {},
    });
    expect(limited.status).toBe(429);
    expect(limited.body.error).toBe('rate_limited');
  });
});
