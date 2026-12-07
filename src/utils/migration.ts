import type {
  BackupPayloadV1,
  CompanyProfile,
  CurrencyCode,
  Language,
  LineItemInput,
  LiquidMaterial,
  LogisticsCatalog,
  MaterialsCatalog,
  PackagingOption,
  QuoteDraft,
  RollMaterial,
  SavedQuote,
  ShippingOption,
  ThemeMode,
  UnitKey,
  UnitMaterial,
  UserPreferences,
} from '@/types';
import { calculateQuote, createDefaultLineItem } from '@/engine/calculator';
import { createId, parseNonNegative, parsePositiveInt } from '@/engine/numbers';
import { createDefaultCompanyProfile } from '@/data/defaultCatalog';

interface LegacyMaterialBase {
  nome: string;
  preco: number;
  discount?: number;
}

interface LegacyRollMaterial extends LegacyMaterialBase {
  largura: number;
  comprimento: number;
}

interface LegacyLiquidMaterial extends LegacyMaterialBase {
  ml: number;
}

interface LegacyUnitMaterial extends LegacyMaterialBase {
  qtd: number;
}

interface LegacyJob {
  data?: string;
  nome?: string;
  obs?: string;
  totalCusto?: number;
  precoVenda?: number;
  unitSalePrice?: number;
  lucro?: number;
  specs?: {
    width?: number;
    height?: number;
    unit?: string;
    inkUsed?: number;
    inkUsedPerPiece?: number;
    laborTime?: number;
    laborRate?: number;
  };
  materialsUsed?: {
    vinil?: LegacyRollMaterial | null;
    laminacao?: LegacyRollMaterial | null;
    tinteiro?: LegacyLiquidMaterial | null;
    extras?: Array<LegacyUnitMaterial & { quantity?: number }>;
    shipping?: LegacyMaterialBase | null;
    packaging?: (LegacyUnitMaterial & { quantity?: number }) | null;
  };
  piecesSold?: number;
  taxRate?: number;
}

export type BackupParseResult =
  | { ok: true; payload: BackupPayloadV1; migratedFromLegacy: boolean }
  | { ok: false; error: 'invalid_json' | 'invalid_schema' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidLang(v: unknown): v is Language {
  return v === 'pt' || v === 'en' || v === 'fr' || v === 'es';
}

function isValidUnit(v: unknown): v is UnitKey {
  return v === 'metric' || v === 'cm' || v === 'mm' || v === 'inch' || v === 'feet';
}

function isValidCurrency(v: unknown): v is CurrencyCode {
  return v === 'EUR' || v === 'USD' || v === 'BRL' || v === 'GBP';
}

function isValidTheme(v: unknown): v is ThemeMode {
  return v === 'light' || v === 'dark';
}

function normalizeRollList(arr: unknown): RollMaterial[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.nome === 'string')
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId('vin'),
      nome: item.nome as string,
      preco: parseNonNegative(item.preco as number),
      largura: parseNonNegative(item.largura as number) || 1,
      comprimento: parseNonNegative(item.comprimento as number) || 1,
      discount: typeof item.discount === 'number' && Number.isFinite(item.discount)
        ? Math.min(100, Math.max(0, item.discount))
        : undefined,
    }));
}

function normalizeLiquidList(arr: unknown): LiquidMaterial[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.nome === 'string')
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId('ink'),
      nome: item.nome as string,
      preco: parseNonNegative(item.preco as number),
      ml: parseNonNegative(item.ml as number) || 1,
      discount: typeof item.discount === 'number' && Number.isFinite(item.discount)
        ? Math.min(100, Math.max(0, item.discount))
        : undefined,
    }));
}

function normalizeUnitList(arr: unknown): UnitMaterial[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.nome === 'string')
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId('ext'),
      nome: item.nome as string,
      preco: parseNonNegative(item.preco as number),
      qtd: parsePositiveInt(item.qtd as number, 1),
      discount: typeof item.discount === 'number' && Number.isFinite(item.discount)
        ? Math.min(100, Math.max(0, item.discount))
        : undefined,
    }));
}

function normalizeShippingList(arr: unknown): ShippingOption[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.nome === 'string')
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId('shp'),
      nome: item.nome as string,
      preco: parseNonNegative(item.preco as number),
    }));
}

function normalizePackagingList(arr: unknown): PackagingOption[] {
  return normalizeUnitList(arr);
}

function normalizeCompanyProfile(raw: unknown): CompanyProfile {
  const base = createDefaultCompanyProfile();
  if (!isRecord(raw)) return base;
  return {
    name: typeof raw.name === 'string' ? raw.name : '',
    taxId: typeof raw.taxId === 'string' ? raw.taxId : '',
    address: typeof raw.address === 'string' ? raw.address : '',
    email: typeof raw.email === 'string' ? raw.email : '',
    phone: typeof raw.phone === 'string' ? raw.phone : '',
    iban: typeof raw.iban === 'string' ? raw.iban : '',
    defaultTerms: typeof raw.defaultTerms === 'string' ? raw.defaultTerms : '',
    logoDataUrl: typeof raw.logoDataUrl === 'string' ? raw.logoDataUrl : '',
  };
}

export function migrateLegacyJobToSavedQuote(
  job: LegacyJob,
  index: number,
  materials: MaterialsCatalog,
  logistics: LogisticsCatalog,
  currency: CurrencyCode = 'EUR'
): SavedQuote {
  const safePieces = parsePositiveInt(job.piecesSold, 1);
  const rawUnit = job.specs?.unit;
  const safeUnit: UnitKey = isValidUnit(rawUnit) ? rawUnit : 'metric';

  const item: LineItemInput = createDefaultLineItem(safeUnit, job.nome || `Job #${index + 1}`);
  item.width = job.specs?.width ? String(job.specs.width) : '';
  item.height = job.specs?.height ? String(job.specs.height) : '';
  item.piecesSold = String(safePieces);

  // Preserve historical v0.0.41 calculation behavior for migrated records
  item.rollMode = 'net_area';
  item.extraWastePct = '0';
  item.inkMode = 'total_ml';
  const totalInk = job.specs?.inkUsed ?? (job.specs?.inkUsedPerPiece ?? 0) * safePieces;
  item.inkValue = totalInk > 0 ? String(totalInk) : '';
  item.laborMode = 'per_unit';
  item.laborTime = job.specs?.laborTime ? String(job.specs.laborTime) : '';
  item.laborRate = job.specs?.laborRate ? String(job.specs.laborRate) : '';
  item.shippingMode = 'per_unit';
  item.packagingMode = 'per_unit';
  item.desiredMargin = '';

  const totalSale = parseNonNegative(job.precoVenda);
  const unitSale = job.unitSalePrice !== undefined ? parseNonNegative(job.unitSalePrice) : totalSale / safePieces;
  item.salePrice = totalSale > 0 ? String(totalSale) : '';
  item.unitSalePrice = unitSale > 0 ? String(unitSale) : '';
  item.priceSource = 'total';

  const used = job.materialsUsed;
  if (used?.vinil?.nome) {
    const found = materials.vinil.find((m) => m.nome === used.vinil?.nome);
    if (found) item.vinilId = found.id;
  }
  if (used?.laminacao?.nome) {
    const found = materials.laminacao.find((m) => m.nome === used.laminacao?.nome);
    if (found) item.laminationId = found.id;
  }
  if (used?.tinteiro?.nome) {
    const found = materials.tinta.find((m) => m.nome === used.tinteiro?.nome);
    if (found) item.inkId = found.id;
  }
  if (used?.shipping?.nome) {
    const found = logistics.shipping.find((m) => m.nome === used.shipping?.nome);
    if (found) item.shippingId = found.id;
  }
  if (used?.packaging?.nome) {
    const found = logistics.packaging.find((m) => m.nome === used.packaging?.nome);
    if (found) {
      item.packagingId = found.id;
      item.packagingQty = String(parsePositiveInt(used.packaging.quantity, 1));
    }
  }
  if (Array.isArray(used?.extras) && used.extras.length > 0) {
    item.extras = used.extras.map((ex) => {
      const found = materials.extras.find((m) => m.nome === ex.nome);
      return {
        materialId: found?.id ?? '',
        qty: String(parsePositiveInt(ex.quantity, 1)),
        mode: 'per_unit' as const,
      };
    });
  }

  const quoteNumber = `LEG-${String(index + 1).padStart(4, '0')}`;
  const createdAt = job.data || new Date().toISOString();
  const validDate = new Date();
  validDate.setDate(validDate.getDate() + 15);

  const draft: QuoteDraft = {
    id: createId('quote'),
    quoteNumber,
    clientName: job.nome || `Job #${index + 1}`,
    clientEmail: '',
    clientPhone: '',
    clientTaxId: '',
    status: 'completed',
    validUntil: validDate.toISOString().slice(0, 10),
    taxRate: job.taxRate ? String(job.taxRate) : '0',
    clientNotes: '',
    internalNotes: job.obs || '',
    items: [item],
  };

  const snapshot = calculateQuote(draft, materials, logistics);
  // Preserve historical financial totals from the legacy record if catalog prices drifted or materials were deleted
  if (typeof job.totalCusto === 'number' && Number.isFinite(job.totalCusto) && job.totalCusto >= 0) {
    snapshot.totalCost = job.totalCusto;
    snapshot.totalSalePrice = totalSale;
    snapshot.totalProfit = typeof job.lucro === 'number' && Number.isFinite(job.lucro) ? job.lucro : totalSale - job.totalCusto;
    snapshot.margin = totalSale > 0 ? (snapshot.totalProfit / totalSale) * 100 : 0;
    snapshot.taxAmount = totalSale * (snapshot.taxRate / 100);
    snapshot.totalPriceWithTax = totalSale + snapshot.taxAmount;
  }

  return {
    id: draft.id as string,
    quoteNumber,
    createdAt,
    updatedAt: createdAt,
    validUntil: draft.validUntil,
    status: draft.status,
    currency,
    draft,
    snapshot,
  };
}

export function parseAndMigrateBackup(rawJson: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'invalid_schema' };
  }

  // Case 1: Modern BackupPayloadV1
  if (parsed.schemaVersion === 1) {
    if (!isRecord(parsed.materials) || !isRecord(parsed.logistics) || !Array.isArray(parsed.quotes)) {
      return { ok: false, error: 'invalid_schema' };
    }

    const materials: MaterialsCatalog = {
      vinil: normalizeRollList(parsed.materials.vinil),
      laminacao: normalizeRollList(parsed.materials.laminacao),
      tinta: normalizeLiquidList(parsed.materials.tinta),
      extras: normalizeUnitList(parsed.materials.extras),
    };

    const logistics: LogisticsCatalog = {
      shipping: normalizeShippingList(parsed.logistics.shipping),
      packaging: normalizePackagingList(parsed.logistics.packaging),
    };

    const rawPrefs = isRecord(parsed.preferences) ? parsed.preferences : {};
    const preferences: UserPreferences = {
      lang: isValidLang(rawPrefs.lang) ? rawPrefs.lang : 'pt',
      unit: isValidUnit(rawPrefs.unit) ? rawPrefs.unit : 'cm',
      currency: isValidCurrency(rawPrefs.currency) ? rawPrefs.currency : 'EUR',
      theme: isValidTheme(rawPrefs.theme) ? rawPrefs.theme : 'light',
    };

    const validQuotes: SavedQuote[] = [];
    for (const q of parsed.quotes) {
      if (!isRecord(q) || !isRecord(q.draft) || !Array.isArray(q.draft.items) || q.draft.items.length === 0) {
        continue;
      }
      const draft = q.draft as unknown as QuoteDraft;
      const snapshot = isRecord(q.snapshot)
        ? (q.snapshot as unknown as SavedQuote['snapshot'])
        : calculateQuote(draft, materials, logistics);

      validQuotes.push({
        id: typeof q.id === 'string' && q.id ? q.id : createId('quote'),
        quoteNumber: typeof q.quoteNumber === 'string' && q.quoteNumber ? q.quoteNumber : 'ORC-0001',
        createdAt: typeof q.createdAt === 'string' ? q.createdAt : new Date().toISOString(),
        updatedAt: typeof q.updatedAt === 'string' ? q.updatedAt : new Date().toISOString(),
        validUntil: typeof q.validUntil === 'string' ? q.validUntil : '',
        status: typeof q.status === 'string' ? (q.status as SavedQuote['status']) : 'draft',
        currency: isValidCurrency(q.currency) ? q.currency : preferences.currency,
        draft,
        snapshot,
      });
    }

    return {
      ok: true,
      migratedFromLegacy: false,
      payload: {
        schemaVersion: 1,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
        preferences,
        companyProfile: normalizeCompanyProfile(parsed.companyProfile),
        materials,
        logistics,
        quotes: validQuotes,
      },
    };
  }

  // Case 2: Legacy v0.0.41 backup format
  const hasLegacyShape =
    Array.isArray(parsed.vinis) &&
    Array.isArray(parsed.laminations) &&
    Array.isArray(parsed.inks) &&
    Array.isArray(parsed.history);

  if (!hasLegacyShape) {
    return { ok: false, error: 'invalid_schema' };
  }

  const materials: MaterialsCatalog = {
    vinil: normalizeRollList(parsed.vinis),
    laminacao: normalizeRollList(parsed.laminations),
    tinta: normalizeLiquidList(parsed.inks),
    extras: normalizeUnitList(parsed.extras),
  };

  const logistics: LogisticsCatalog = {
    shipping: normalizeShippingList(parsed.shippingOptions),
    packaging: normalizePackagingList(parsed.packagingOptions),
  };

  const legacyHistory = Array.isArray(parsed.history) ? (parsed.history as LegacyJob[]) : [];
  const quotes = legacyHistory.map((job, idx) =>
    migrateLegacyJobToSavedQuote(job, idx, materials, logistics, 'EUR')
  );

  return {
    ok: true,
    migratedFromLegacy: true,
    payload: {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      preferences: {
        lang: 'pt',
        unit: 'cm',
        currency: 'EUR',
        theme: 'light',
      },
      companyProfile: createDefaultCompanyProfile(),
      materials,
      logistics,
      quotes,
    },
  };
}
