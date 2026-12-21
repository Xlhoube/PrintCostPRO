import { describe, expect, it } from 'vitest';
import { parseAndMigrateBackup } from '@/utils/migration';

describe('parseAndMigrateBackup', () => {
  it('rejects empty objects and malformed JSON without overwriting state', () => {
    expect(parseAndMigrateBackup('{bad json')).toEqual({ ok: false, error: 'invalid_json' });
    expect(parseAndMigrateBackup('{}')).toEqual({ ok: false, error: 'invalid_schema' });
    expect(parseAndMigrateBackup('[]')).toEqual({ ok: false, error: 'invalid_schema' });
  });

  it('migrates legacy v0.0.41 backup format straight into v2 schema with UUIDs and internalNotes separation', () => {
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
    expect(res.payload.schemaVersion).toBe(2);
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

  it('upgrades v1 backup cleanly into v2 schema', () => {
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
    expect(res.payload.schemaVersion).toBe(2);
    expect(res.payload.preferences.currency).toBe('USD');
    expect(res.payload.companyProfile.name).toBe('PrintLab');
    expect(res.payload.materials.chapas).toEqual([]);
    expect(res.payload.materials.acabamentos).toEqual([]);
    expect(res.payload.machines).toEqual([]);
    expect(res.payload.clients).toEqual([]);
  });

  it('parses native v2 backup preserving clients, machines, sheets, finishings, and businessSettings', () => {
    const v2 = JSON.stringify({
      schemaVersion: 2,
      exportedAt: '2026-12-07T12:00:00.000Z',
      preferences: { lang: 'pt', unit: 'cm', currency: 'EUR', theme: 'light' },
      companyProfile: { name: 'Gráfica PRO', taxId: '500123456', address: '', email: '', phone: '', iban: '', defaultTerms: '', logoDataUrl: '' },
      materials: {
        vinil: [],
        chapas: [{ id: 'c1', nome: 'PVC 5mm', preco: 45, largura: 3.05, comprimento: 2.05, espessuraMm: 5 }],
        laminacao: [],
        tinta: [],
        acabamentos: [{ id: 'f1', nome: 'Ilhoses', mode: 'per_spacing_perimeter', preco: 0.4, spacingCm: 50 }],
        extras: [],
      },
      logistics: { shipping: [], packaging: [] },
      machines: [{ id: 'm1', nome: 'UV Flatbed', hourlyCost: 35, speedM2PerHour: 15, setupMinutes: 10 }],
      businessSettings: { overheadPercent: 12, minimumOrderPrice: 25, defaultLaborRate: 30, defaultTaxRate: 23 },
      clients: [{ id: 'cli1', name: 'Agência Norte', company: 'Norte Lda', taxId: '', email: '', phone: '', address: '', tier: 'agency', defaultDiscountPct: 15, notes: '', createdAt: '2026-12-07T00:00:00Z' }],
      quotes: [],
    });

    const res = parseAndMigrateBackup(v2);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.payload.schemaVersion).toBe(2);
    expect(res.payload.materials.chapas).toHaveLength(1);
    expect(res.payload.materials.acabamentos[0].spacingCm).toBe(50);
    expect(res.payload.machines[0].hourlyCost).toBe(35);
    expect(res.payload.businessSettings.overheadPercent).toBe(12);
    expect(res.payload.clients[0].defaultDiscountPct).toBe(15);
  });

  it('preserves advanced machine fields and saved quote metadata on v2 backup restore', () => {
    const v2 = JSON.stringify({
      schemaVersion: 2,
      exportedAt: '2026-12-21T12:00:00.000Z',
      preferences: { lang: 'en', unit: 'cm', currency: 'EUR', theme: 'light' },
      companyProfile: { name: 'Studio', taxId: '', address: '', email: '', phone: '', iban: '', defaultTerms: '', logoDataUrl: '' },
      materials: { vinil: [], chapas: [], laminacao: [], tinta: [], acabamentos: [], extras: [] },
      logistics: { shipping: [], packaging: [] },
      machines: [
        {
          id: 'cut_1',
          nome: 'Summa S3',
          category: 'cut',
          hourlyCost: 22,
          speedM2PerHour: 0,
          setupMinutes: 5,
          printModes: [{ id: 'pm_cut', name: 'Kiss-Cut', speedM2PerHour: 18 }],
        },
        {
          id: 'prt_1',
          nome: 'Epson S80600',
          category: 'print',
          inkTechnology: 'eco_solvent',
          hourlyCost: 28,
          speedM2PerHour: 16,
          setupMinutes: 8,
          defaultRollMarginMm: 15,
          inkChannels: [{ id: 'ch_w', name: 'White', colorHex: '#ffffff', volumeMl: 700, price: 95, isSpecial: true, defaultMlPerM2: 4 }],
          printModes: [{ id: 'pm_8', name: '8 Pass', speedM2PerHour: 12, inkMlPerM2: 11 }],
        },
      ],
      businessSettings: { overheadPercent: 10, minimumOrderPrice: 0, defaultLaborRate: 25, defaultTaxRate: 23 },
      clients: [],
      quotes: [
        {
          id: 'q_meta',
          quoteNumber: 'ORC-2026-0500',
          createdAt: '2026-12-01T10:00:00.000Z',
          updatedAt: '2026-12-02T10:00:00.000Z',
          validUntil: '2027-01-01',
          status: 'approved',
          currency: 'EUR',
          publicToken: 'q_keep123456',
          approvedAt: '2026-12-02T09:00:00.000Z',
          approvedByName: 'Maria',
          clientComment: 'Pode avançar!',
          accountingSyncedAt: '2026-12-02T09:05:00.000Z',
          accountingSyncStatus: 'synced',
          accountingLastError: null,
          draft: {
            id: 'q_meta',
            quoteNumber: 'ORC-2026-0500',
            clientName: 'Cliente Meta',
            items: [{ id: 'it1', name: 'Banner', width: '100', height: '100', piecesSold: '1', unit: 'cm' }],
          },
        },
      ],
    });

    const res = parseAndMigrateBackup(v2);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const [cut, prt] = res.payload.machines;
    expect(cut.category).toBe('cut');
    expect(cut.speedM2PerHour).toBe(0);
    expect(cut.printModes?.[0]).toMatchObject({ id: 'pm_cut', name: 'Kiss-Cut', speedM2PerHour: 18 });

    expect(prt.category).toBe('print');
    expect(prt.inkTechnology).toBe('eco_solvent');
    expect(prt.defaultRollMarginMm).toBe(15);
    expect(prt.inkChannels?.[0]).toMatchObject({ id: 'ch_w', isSpecial: true, defaultMlPerM2: 4 });
    expect(prt.printModes?.[0]).toMatchObject({ id: 'pm_8', inkMlPerM2: 11 });

    const q = res.payload.quotes[0];
    expect(q.publicToken).toBe('q_keep123456');
    expect(q.approvedAt).toBe('2026-12-02T09:00:00.000Z');
    expect(q.approvedByName).toBe('Maria');
    expect(q.clientComment).toBe('Pode avançar!');
    expect(q.accountingSyncedAt).toBe('2026-12-02T09:05:00.000Z');
    expect(q.accountingSyncStatus).toBe('synced');
  });

  it('ignores malformed quote snapshot objects and falls back to computedSnapshot', () => {
    const backup = JSON.stringify({
      schemaVersion: 2,
      materials: { vinil: [], chapas: [], laminacao: [], tinta: [], acabamentos: [], extras: [] },
      logistics: { shipping: [], packaging: [] },
      quotes: [
        {
          id: 'q_bad_snap',
          quoteNumber: 'ORC-2026-0600',
          snapshot: {
            items: 'not-an-array',
            totalCost: Number.NaN,
            totalSalePrice: 'oops',
          },
          draft: {
            id: 'q_bad_snap',
            quoteNumber: 'ORC-2026-0600',
            items: [{ id: 'it1', name: 'Poster', width: '50', height: '70', piecesSold: '2', unit: 'cm' }],
          },
        },
      ],
    });

    const res = parseAndMigrateBackup(backup);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const q = res.payload.quotes[0];
    expect(Array.isArray(q.snapshot.items)).toBe(true);
    expect(q.snapshot.totalPieces).toBe(2);
    expect(Number.isFinite(q.snapshot.totalSalePrice)).toBe(true);
  });
});
