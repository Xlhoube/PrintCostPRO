import { describe, expect, it, vi } from 'vitest';
import {
  buildPublicQuoteRecord,
  sanitizePublicLogoUrl,
} from '@/utils/publicQuote';
import {
  applyDecisionToPublicQuote,
  isSafePushEndpoint,
  isValidPublicToken,
  sanitizePublicQuoteForClient,
  validateDecisionPayload,
} from '../../functions/public-quote-approval/src/handler.mjs';
import { calculateQuote, createDefaultLineItem, createEmptyQuoteDraft } from '@/engine/calculator';
import {
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMachines,
  createDefaultMaterials,
} from '@/data/defaultCatalog';

describe('Public Quote Approval Portal & Cloud Function Handler', () => {
  it('builds a strictly client-safe PublicQuoteRecord without internalNotes, costs, margins, or unsafe logos', () => {
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const machines = createDefaultMachines();
    const company = createDefaultCompanyProfile();
    company.name = 'Gráfica Horizonte Lda';
    company.taxId = '501999888';
    company.iban = 'PT5000001234567890';
    company.logoDataUrl = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=';

    const draft = createEmptyQuoteDraft('ORC-2026-0777', 'metric');
    draft.clientName = 'Padaria Central';
    draft.clientTaxId = '509111222';
    draft.clientNotes = 'Prazo: 4 dias úteis.';
    draft.internalNotes = 'TOP_SECRET_INTERNAL_COST_MARGIN_48%';
    draft.clientDiscountPct = '10';
    draft.taxRate = '23';

    const item = createDefaultLineItem('metric', 'Lona Fachada');
    item.width = '3';
    item.height = '1';
    item.piecesSold = '2';
    item.vinilId = materials.vinil[0].id;
    item.machineId = machines[0].id;
    item.finishings = [{ finishingId: 'demo-fin-grommets', qty: '1' }];
    item.salePrice = '200';
    item.unitSalePrice = '100';
    item.laborTime = '30';
    item.laborRate = '40';
    draft.items = [item];

    const result = calculateQuote(draft, materials, logistics, machines);
    const pub = buildPublicQuoteRecord({
      token: 'q_testtoken123456',
      workspaceId: 'ws-1',
      quoteId: 'quote-777',
      draft,
      result,
      companyProfile: company,
      currency: 'EUR',
      lang: 'pt',
      whiteLabelAllowed: true,
    });

    const serialized = JSON.stringify(pub);
    expect(serialized).not.toContain('TOP_SECRET_INTERNAL_COST_MARGIN_48%');
    expect(serialized).not.toContain('internalNotes');
    expect(serialized).not.toContain('totalCost');
    expect(serialized).not.toContain('totalProfit');
    expect(pub.company.logoDataUrl).toBe('');
    expect(pub.items[0].totalSalePrice).toBeCloseTo(200, 2);
    expect(pub.subtotalExTax).toBeCloseTo(180, 2); // 200 minus 10% client discount
    expect(pub.taxAmount).toBeCloseTo(41.4, 2);
    expect(pub.totalPriceWithTax).toBeCloseTo(221.4, 2);
    expect(pub.decision).toBe('pending');
  });

  it('sanitizes logo URLs properly', () => {
    expect(sanitizePublicLogoUrl('https://cdn.example.com/logo.png')).toBe(
      'https://cdn.example.com/logo.png'
    );
    expect(sanitizePublicLogoUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(
      'data:image/png;base64,iVBORw0KGgo='
    );
    expect(sanitizePublicLogoUrl('javascript:alert(1)')).toBe('');
    expect(sanitizePublicLogoUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
  });

  it('validates decision payloads and applies immutable approval preventing double-submit', () => {
    expect(validateDecisionPayload(null).ok).toBe(false);
    expect(validateDecisionPayload({ token: 'bad!', decision: 'approved', approvedByName: 'Ana' }).ok).toBe(false);
    expect(validateDecisionPayload({ token: 'q_validtoken123', decision: 'maybe', approvedByName: 'Ana' }).ok).toBe(false);
    expect(validateDecisionPayload({ token: 'q_validtoken123', decision: 'approved', approvedByName: '   ' }).ok).toBe(false);

    const valid = validateDecisionPayload({
      token: 'q_validtoken123',
      decision: 'approved',
      approvedByName: '  João Silva  ',
      clientComment: '  Avançar conforme combinado. ',
    });
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;

    const draft = createEmptyQuoteDraft('ORC-2026-0888', 'metric');
    const result = calculateQuote(draft, createDefaultMaterials(), createDefaultLogistics());
    const record = buildPublicQuoteRecord({
      token: valid.value.token,
      workspaceId: 'ws-1',
      quoteId: 'quote-888',
      draft,
      result,
      companyProfile: createDefaultCompanyProfile(),
      currency: 'EUR',
      lang: 'pt',
      whiteLabelAllowed: true,
    });

    const applied = applyDecisionToPublicQuote(record, valid.value, '2026-12-07T18:00:00.000Z');
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;

    expect(applied.quoteStatus).toBe('approved');
    expect(applied.updatedPublicRecord.decision).toBe('approved');
    expect(applied.updatedPublicRecord.approvedByName).toBe('João Silva');
    expect(applied.updatedPublicRecord.decidedAt).toBe('2026-12-07T18:00:00.000Z');

    // Second decision attempt on already decided quote must return conflict
    const secondTry = applyDecisionToPublicQuote(
      applied.updatedPublicRecord,
      { decision: 'rejected', approvedByName: 'Outro', clientComment: null },
      '2026-12-07T19:00:00.000Z'
    );
    expect(secondTry.ok).toBe(false);
    if (!secondTry.ok) {
      expect(secondTry.error).toBe('already_decided');
    }
  });

  it('validates public tokens, push endpoint allowlist, and strips tenant IDs for clients', () => {
    expect(isValidPublicToken('q_validtoken123')).toBe(true);
    expect(isValidPublicToken('ab')).toBe(false);
    expect(isValidPublicToken('bad!token')).toBe(false);

    expect(isSafePushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isSafePushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
    expect(isSafePushEndpoint('https://wns2.notify.windows.com/w/?token=abc')).toBe(true);
    expect(isSafePushEndpoint('https://web.push.apple.com/abc')).toBe(true);
    expect(isSafePushEndpoint('https://fcm.googleapis.com:6379/fcm/send/abc')).toBe(false);
    expect(isSafePushEndpoint('https://evil.example/push')).toBe(false);
    expect(isSafePushEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(false);
    expect(isSafePushEndpoint('https://localhost/push')).toBe(false);
    expect(isSafePushEndpoint('https://127.0.0.1/push')).toBe(false);
    expect(isSafePushEndpoint('https://[::127.0.0.1]/push')).toBe(false);
    expect(isSafePushEndpoint('https://[ff02::1]/push')).toBe(false);
    expect(isSafePushEndpoint('https://198.18.0.1/push')).toBe(false);

    const sanitized = sanitizePublicQuoteForClient({
      token: 'q_abc123',
      workspaceId: 'ws_secret_tenant',
      quoteId: 'quote_internal_id',
      quoteNumber: 'ORC-2026-0001',
    });
    expect(sanitized).toEqual({
      token: 'q_abc123',
      quoteNumber: 'ORC-2026-0001',
    });
    expect('workspaceId' in sanitized).toBe(false);
    expect('quoteId' in sanitized).toBe(false);
  });

  it('allows http://tauri.localhost CORS, rejects disallowed POST origins, and strips workspaceId/quoteId on GET', async () => {
    const modUrl = new URL('../../functions/public-quote-approval/src/main.mjs', import.meta.url).href;
    const mod = (await import(/* @vite-ignore */ modUrl)) as {
      default: (ctx: {
        req: Record<string, unknown>;
        res: {
          json: (body: unknown, status?: number, headers?: Record<string, string>) => unknown;
          text: (body: string, status?: number, headers?: Record<string, string>) => unknown;
        };
        log: (msg: string) => void;
        error: (msg: string) => void;
      }) => Promise<{ status: number; body: Record<string, unknown>; headers?: Record<string, string> }>;
    };

    const resHelper = {
      json: (body: unknown, status = 200, headers?: Record<string, string>) => ({ status, body, headers }),
      text: (body: string, status = 200, headers?: Record<string, string>) => ({ status, body, headers }),
    };

    const prevEndpoint = process.env.APPWRITE_ENDPOINT;
    const prevProject = process.env.APPWRITE_PROJECT_ID;
    const prevKey = process.env.APPWRITE_API_KEY;
    const origFetch = globalThis.fetch;
    try {
      process.env.APPWRITE_ENDPOINT = 'https://appwrite.example.com/v1';
      process.env.APPWRITE_PROJECT_ID = 'proj-test';
      process.env.APPWRITE_API_KEY = 'key-test';

      const deniedPost = await mod.default({
        req: {
          method: 'POST',
          headers: { origin: 'https://evil.example', 'x-real-ip': '203.0.113.10' },
          body: { token: 'q_validtoken123', decision: 'approved', approvedByName: 'Evil' },
        },
        res: resHelper,
        log: () => {},
        error: () => {},
      });
      expect(deniedPost.status).toBe(403);
      expect(deniedPost.body.error).toBe('origin_not_allowed');

      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            documents: [
              {
                $id: 'pq_1',
                token: 'q_validtoken123',
                workspaceId: 'ws_secret',
                quoteId: 'q_internal',
                payloadJson: JSON.stringify({
                  token: 'q_validtoken123',
                  workspaceId: 'ws_secret',
                  quoteId: 'q_internal',
                  quoteNumber: 'ORC-10',
                  decision: 'pending',
                }),
              },
            ],
          }),
          { status: 200 }
        )
      ) as unknown as typeof fetch;

      const getRes = await mod.default({
        req: {
          method: 'GET',
          headers: { origin: 'http://tauri.localhost', 'x-real-ip': '203.0.113.11' },
          query: { token: 'q_validtoken123' },
        },
        res: resHelper,
        log: () => {},
        error: () => {},
      });
      expect(getRes.status).toBe(200);
      expect(getRes.headers?.['Access-Control-Allow-Origin']).toBe('http://tauri.localhost');
      const returnedQuote = getRes.body.quote as Record<string, unknown>;
      expect(returnedQuote.quoteNumber).toBe('ORC-10');
      expect('workspaceId' in returnedQuote).toBe(false);
      expect('quoteId' in returnedQuote).toBe(false);
    } finally {
      process.env.APPWRITE_ENDPOINT = prevEndpoint;
      process.env.APPWRITE_PROJECT_ID = prevProject;
      process.env.APPWRITE_API_KEY = prevKey;
      globalThis.fetch = origFetch;
    }
  });

  it('never fakes local approval when remote publicQuoteFunctionUrl returns 409 or 500', async () => {
    vi.resetModules();
    const { APPWRITE_CONFIG } = await import('@/services/appwrite/config');
    const originalUrl = APPWRITE_CONFIG.publicQuoteFunctionUrl;
    const originalFetch = globalThis.fetch;

    try {
      APPWRITE_CONFIG.publicQuoteFunctionUrl = 'https://fn.example.com/public-quote';
      const { submitPublicQuoteDecision } = await import('@/services/appwrite/publicQuoteService');

      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, error: 'already_decided' }), { status: 409 })
      ).mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, error: 'not_found' }), { status: 404 })
      ) as unknown as typeof fetch;

      const conflictRes = await submitPublicQuoteDecision('q_testtoken123', 'approved', 'Ana', '');
      expect(conflictRes).toEqual({ ok: false, error: 'already_decided', quote: undefined });

      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, error: 'boom' }), { status: 500 })
      ) as unknown as typeof fetch;

      const errRes = await submitPublicQuoteDecision('q_testtoken123', 'approved', 'Ana', '');
      expect(errRes).toEqual({ ok: false, error: 'server_error' });

      globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('offline')) as unknown as typeof fetch;
      const netRes = await submitPublicQuoteDecision('q_testtoken123', 'approved', 'Ana', '');
      expect(netRes).toEqual({ ok: false, error: 'network_error' });
    } finally {
      APPWRITE_CONFIG.publicQuoteFunctionUrl = originalUrl;
      globalThis.fetch = originalFetch;
    }
  });

  it('restricts session-watchdog/main.mjs to event/schedule triggers and strips PII from response', async () => {
    const modUrl = new URL('../../functions/session-watchdog/src/main.mjs', import.meta.url).href;
    const mod = (await import(/* @vite-ignore */ modUrl)) as {
      default: (ctx: {
        req: Record<string, unknown>;
        res: { json: (body: unknown, status?: number) => unknown };
        log: (msg: string) => void;
        error: (msg: string) => void;
      }) => Promise<{ status: number; body: Record<string, unknown> }>;
    };

    const resHelper = { json: (body: unknown, status = 200) => ({ status, body }) };

    const denied = await mod.default({
      req: { headers: { 'x-appwrite-trigger': 'http' } },
      res: resHelper,
      log: () => {},
      error: () => {},
    });
    expect(denied.status).toBe(403);
    expect(denied.body.error).toBe('forbidden_trigger');

    const prevEndpoint = process.env.APPWRITE_ENDPOINT;
    const prevProject = process.env.APPWRITE_PROJECT_ID;
    const prevKey = process.env.APPWRITE_API_KEY;
    const origFetch = globalThis.fetch;
    try {
      process.env.APPWRITE_ENDPOINT = 'https://appwrite.example.com/v1';
      process.env.APPWRITE_PROJECT_ID = 'proj-test';
      process.env.APPWRITE_API_KEY = 'key-test';
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ users: [{ $id: 'u1', email: 'secret@example.com', name: 'Test' }] }), {
            status: 200,
          })
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              sessions: [
                { expire: '2099-01-01T00:00:00Z', ip: '1.1.1.1' },
                { expire: '2099-01-01T00:00:00Z', ip: '2.2.2.2' },
                { expire: '2099-01-01T00:00:00Z', ip: '3.3.3.3' },
                { expire: '2099-01-01T00:00:00Z', ip: '4.4.4.4' },
              ],
            }),
            { status: 200 }
          )
        ) as unknown as typeof fetch;

      const ok = await mod.default({
        req: { headers: { 'x-appwrite-trigger': 'schedule' } },
        res: resHelper,
        log: () => {},
        error: () => {},
      });
      expect(ok.status).toBe(200);
      expect(ok.body).toEqual({
        ok: true,
        mode: 'session-watchdog',
        checkedUsers: 1,
        alertsTriggered: 1,
      });
      const serialized = JSON.stringify(ok.body);
      expect(serialized).not.toContain('secret@example.com');
      expect(serialized).not.toContain('u1');
      expect(serialized).not.toContain('1.1.1.1');
    } finally {
      process.env.APPWRITE_ENDPOINT = prevEndpoint;
      process.env.APPWRITE_PROJECT_ID = prevProject;
      process.env.APPWRITE_API_KEY = prevKey;
      globalThis.fetch = origFetch;
    }
  });
});
