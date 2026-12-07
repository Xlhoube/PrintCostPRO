import { describe, expect, it } from 'vitest';
import { parseAndMigrateBackup } from '@/utils/migration';

describe('parseAndMigrateBackup', () => {
  it('rejects empty objects and malformed JSON without overwriting state', () => {
    expect(parseAndMigrateBackup('{bad json')).toEqual({ ok: false, error: 'invalid_json' });
    expect(parseAndMigrateBackup('{}')).toEqual({ ok: false, error: 'invalid_schema' });
    expect(parseAndMigrateBackup('[]')).toEqual({ ok: false, error: 'invalid_schema' });
  });

  it('migrates legacy v0.0.41 backup format into v1 schema with UUIDs and internalNotes separation', () => {
    const legacyBackup = JSON.stringify({
      vinis: [{ nome: 'Oracal 641', preco: 120, largura: 1.26, comprimento: 50 }],
      laminations: [],
      inks: [{ nome: 'EcoSol 440ml', preco: 80, ml: 440 }],
      extras: [{ nome: 'Ilhos', preco: 20, qtd: 500 }],
      shippingOptions: [{ nome: 'CTT', preco: 8 }],
      packagingOptions: [{ nome: 'Tubo', preco: 30, qtd: 10 }],
      history: [
        {
          data: '2026-04-04 15:00:00',
          nome: 'Cliente XPTO',
          obs: 'Nota secreta de margem',
          totalCusto: 45.5,
          precoVenda: 100,
          unitSalePrice: 50,
          lucro: 54.5,
          piecesSold: 2,
          taxRate: 23,
          specs: { width: 100, height: 50, unit: 'cm', inkUsed: 15, laborTime: 10, laborRate: 30 },
          materialsUsed: {
            vinil: { nome: 'Oracal 641', preco: 120, largura: 1.26, comprimento: 50 },
            laminacao: null,
            tinteiro: { nome: 'EcoSol 440ml', preco: 80, ml: 440 },
            extras: [{ nome: 'Ilhos', preco: 20, qtd: 500, quantity: 4 }],
            shipping: { nome: 'CTT', preco: 8 },
            packaging: null,
          },
        },
      ],
    });

    const res = parseAndMigrateBackup(legacyBackup);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.migratedFromLegacy).toBe(true);
    expect(res.payload.schemaVersion).toBe(1);
    expect(res.payload.materials.vinil[0].id).toBeTruthy();
    expect(res.payload.quotes).toHaveLength(1);

    const q = res.payload.quotes[0];
    expect(q.draft.clientName).toBe('Cliente XPTO');
    expect(q.draft.clientNotes).toBe('');
    expect(q.draft.internalNotes).toBe('Nota secreta de margem');
    expect(q.snapshot.totalCost).toBeCloseTo(45.5, 2);
    expect(q.snapshot.totalSalePrice).toBeCloseTo(100, 2);
    expect(q.snapshot.totalProfit).toBeCloseTo(54.5, 2);
    expect(q.draft.items[0].vinilId).toBe(res.payload.materials.vinil[0].id);
  });

  it('parses modern v1 backup cleanly', () => {
    const v1 = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-07T00:00:00.000Z',
      preferences: { lang: 'en', unit: 'metric', currency: 'USD', theme: 'dark' },
      companyProfile: { name: 'PrintLab', taxId: 'PT123', address: '', email: '', phone: '', iban: '', defaultTerms: '', logoDataUrl: '' },
      materials: { vinil: [], laminacao: [], tinta: [], extras: [] },
      logistics: { shipping: [], packaging: [] },
      quotes: [],
    });

    const res = parseAndMigrateBackup(v1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.migratedFromLegacy).toBe(false);
    expect(res.payload.preferences.currency).toBe('USD');
    expect(res.payload.companyProfile.name).toBe('PrintLab');
  });
});
