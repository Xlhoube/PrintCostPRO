import type {
  BackupPayloadV2,
  BusinessSettings,
  ClientRecord,
  ClientTier,
  CompanyProfile,
  CurrencyCode,
  FinishingCalcMode,
  FinishingOption,
  InkTechnology,
  Language,
  LineItemInput,
  LiquidMaterial,
  LogisticsCatalog,
  MachineCategory,
  MachineInkChannel,
  MachinePrintMode,
  MachineProfile,
  MaterialsCatalog,
  PackagingOption,
  QuoteDraft,
  RigidSheetMaterial,
  RollMaterial,
  SavedQuote,
  ShippingOption,
  ThemeMode,
  UnitKey,
  UnitMaterial,
  UserPreferences,
} from '@/types';
import {
  calculateQuote,
  createDefaultLineItem,
  DEFAULT_BUSINESS_SETTINGS,
} from '@/engine/calculator';
import { createId, parseNonNegative, parsePositiveInt } from '@/engine/numbers';
import {
  createDefaultBusinessSettings,
  createDefaultCompanyProfile,
} from '@/data/defaultCatalog';
import { sanitizePublicLogoUrl } from '@/utils/publicQuote';

const SAFE_ARTWORK_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

function sanitizeArtworkDataUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return SAFE_ARTWORK_DATA_URL_RE.test(trimmed) ? trimmed : undefined;
}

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
  | { ok: true; payload: BackupPayloadV2; migratedFromLegacy: boolean }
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

function isValidFinishingMode(v: unknown): v is FinishingCalcMode {
  return (
    v === 'per_linear_meter' ||
    v === 'per_spacing_perimeter' ||
    v === 'per_m2' ||
    v === 'per_unit'
  );
}

function isValidClientTier(v: unknown): v is ClientTier {
  return v === 'retail' || v === 'reseller' || v === 'agency' || v === 'vip';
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
      discount:
        typeof item.discount === 'number' && Number.isFinite(item.discount)
          ? Math.min(100, Math.max(0, item.discount))
          : undefined,
    }));
}

function normalizeSheetList(arr: unknown): RigidSheetMaterial[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.nome === 'string')
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId('sht'),
      nome: item.nome as string,
      preco: parseNonNegative(item.preco as number),
      largura: parseNonNegative(item.largura as number) || 1,
      comprimento: parseNonNegative(item.comprimento as number) || 1,
      espessuraMm:
        typeof item.espessuraMm === 'number' && Number.isFinite(item.espessuraMm) && item.espessuraMm > 0
          ? item.espessuraMm
          : undefined,
      discount:
        typeof item.discount === 'number' && Number.isFinite(item.discount)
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
      discount:
        typeof item.discount === 'number' && Number.isFinite(item.discount)
          ? Math.min(100, Math.max(0, item.discount))
          : undefined,
    }));
}

function normalizeFinishingList(arr: unknown): FinishingOption[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.nome === 'string')
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId('fin'),
      nome: item.nome as string,
      mode: isValidFinishingMode(item.mode) ? item.mode : 'per_linear_meter',
      preco: parseNonNegative(item.preco as number),
      spacingCm:
        typeof item.spacingCm === 'number' && Number.isFinite(item.spacingCm) && item.spacingCm > 0
          ? item.spacingCm
          : undefined,
      discount:
        typeof item.discount === 'number' && Number.isFinite(item.discount)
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
      discount:
        typeof item.discount === 'number' && Number.isFinite(item.discount)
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

const VALID_INK_TECHNOLOGIES = new Set<InkTechnology>([
  'eco_solvent',
  'latex',
  'uv',
  'sublimation',
  'aqueous',
  'dtf',
  'other',
]);

function normalizeOptionalNonNegative(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, val) : undefined;
}

function normalizeInkChannels(arr: unknown): MachineInkChannel[] | undefined {
  if (!Array.isArray(arr)) return undefined;
  const out: MachineInkChannel[] = [];
  for (const ch of arr) {
    if (!isRecord(ch) || typeof ch.name !== 'string') continue;
    out.push({
      id: typeof ch.id === 'string' && ch.id ? ch.id : createId('ch'),
      name: ch.name,
      colorHex: typeof ch.colorHex === 'string' ? ch.colorHex : undefined,
      volumeMl: parseNonNegative(ch.volumeMl as number),
      price: parseNonNegative(ch.price as number),
      isSpecial: Boolean(ch.isSpecial),
      defaultMlPerM2: normalizeOptionalNonNegative(ch.defaultMlPerM2),
    });
  }
  return out;
}

function normalizePrintModes(arr: unknown): MachinePrintMode[] | undefined {
  if (!Array.isArray(arr)) return undefined;
  const out: MachinePrintMode[] = [];
  for (const pm of arr) {
    if (!isRecord(pm) || typeof pm.name !== 'string') continue;
    out.push({
      id: typeof pm.id === 'string' && pm.id ? pm.id : createId('pm'),
      name: pm.name,
      speedM2PerHour: parseNonNegative(pm.speedM2PerHour as number),
      inkMlPerM2: normalizeOptionalNonNegative(pm.inkMlPerM2),
    });
  }
  return out;
}

function normalizeMachineList(arr: unknown): MachineProfile[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.nome === 'string')
    .map((item) => {
      const category: MachineCategory | undefined =
        item.category === 'cut' ? 'cut' : item.category === 'print' ? 'print' : undefined;
      const inkTechnology: InkTechnology | undefined =
        typeof item.inkTechnology === 'string' && VALID_INK_TECHNOLOGIES.has(item.inkTechnology as InkTechnology)
          ? (item.inkTechnology as InkTechnology)
          : undefined;
      return {
        id: typeof item.id === 'string' && item.id ? item.id : createId('mch'),
        nome: item.nome as string,
        category,
        inkTechnology,
        hourlyCost: parseNonNegative(item.hourlyCost as number),
        speedM2PerHour:
          category === 'cut'
            ? parseNonNegative(item.speedM2PerHour as number)
            : parseNonNegative(item.speedM2PerHour as number) || 10,
        setupMinutes: parseNonNegative(item.setupMinutes as number),
        defaultInkId:
          typeof item.defaultInkId === 'string' && item.defaultInkId.trim()
            ? item.defaultInkId.trim()
            : undefined,
        defaultInkMlPerM2: normalizeOptionalNonNegative(item.defaultInkMlPerM2),
        inkChannels: normalizeInkChannels(item.inkChannels),
        cartridgePrice: normalizeOptionalNonNegative(item.cartridgePrice),
        cartridgeVolumeMl: normalizeOptionalNonNegative(item.cartridgeVolumeMl),
        specialInkLabel:
          typeof item.specialInkLabel === 'string' && item.specialInkLabel.trim()
            ? item.specialInkLabel.trim()
            : undefined,
        specialInkPrice: normalizeOptionalNonNegative(item.specialInkPrice),
        specialInkVolumeMl: normalizeOptionalNonNegative(item.specialInkVolumeMl),
        specialInkMlPerM2: normalizeOptionalNonNegative(item.specialInkMlPerM2),
        defaultRollMarginMm: normalizeOptionalNonNegative(item.defaultRollMarginMm),
        printModes: normalizePrintModes(item.printModes),
      };
    });
}

function normalizeBusinessSettings(raw: unknown): BusinessSettings {
  const base = createDefaultBusinessSettings();
  if (!isRecord(raw)) return base;
  return {
    overheadPercent:
      typeof raw.overheadPercent === 'number' && Number.isFinite(raw.overheadPercent)
        ? Math.max(0, raw.overheadPercent)
        : base.overheadPercent,
    minimumOrderPrice:
      typeof raw.minimumOrderPrice === 'number' && Number.isFinite(raw.minimumOrderPrice)
        ? Math.max(0, raw.minimumOrderPrice)
        : base.minimumOrderPrice,
    defaultLaborRate:
      typeof raw.defaultLaborRate === 'number' && Number.isFinite(raw.defaultLaborRate)
        ? Math.max(0, raw.defaultLaborRate)
        : base.defaultLaborRate,
    defaultTaxRate:
      typeof raw.defaultTaxRate === 'number' && Number.isFinite(raw.defaultTaxRate)
        ? Math.min(100, Math.max(0, raw.defaultTaxRate))
        : base.defaultTaxRate,
  };
}

function normalizeClientList(arr: unknown): ClientRecord[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.name === 'string')
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId('cli'),
      name: item.name as string,
      company: typeof item.company === 'string' ? item.company : '',
      taxId: typeof item.taxId === 'string' ? item.taxId : '',
      email: typeof item.email === 'string' ? item.email : '',
      phone: typeof item.phone === 'string' ? item.phone : '',
      address: typeof item.address === 'string' ? item.address : '',
      tier: isValidClientTier(item.tier) ? item.tier : 'retail',
      defaultDiscountPct:
        typeof item.defaultDiscountPct === 'number' && Number.isFinite(item.defaultDiscountPct)
          ? Math.min(100, Math.max(0, item.defaultDiscountPct))
          : 0,
      notes: typeof item.notes === 'string' ? item.notes : '',
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    }));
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
    logoDataUrl: typeof raw.logoDataUrl === 'string' ? sanitizePublicLogoUrl(raw.logoDataUrl) : '',
  };
}

export function normalizeLineItem(raw: Partial<LineItemInput>): LineItemInput {
  const base = createDefaultLineItem(isValidUnit(raw.unit) ? raw.unit : 'cm', raw.name ?? '');
  return {
    ...base,
    ...raw,
    id: raw.id || base.id,
    substrateType: raw.substrateType === 'sheet' ? 'sheet' : 'roll',
    sheetId: raw.sheetId ?? '',
    sheetBillingMode:
      raw.sheetBillingMode === 'fractional_sheet' || raw.sheetBillingMode === 'net_area'
        ? raw.sheetBillingMode
        : 'full_sheet',
    doubleSided: Boolean(raw.doubleSided),
    machineId: raw.machineId ?? '',
    artworkDataUrl: sanitizeArtworkDataUrl(raw.artworkDataUrl),
    finishings: Array.isArray(raw.finishings) ? raw.finishings : [],
    extras: Array.isArray(raw.extras) && raw.extras.length > 0 ? raw.extras : base.extras,
  };
}

export function normalizeQuoteDraft(raw: Partial<QuoteDraft>): QuoteDraft {
  const items =
    Array.isArray(raw.items) && raw.items.length > 0
      ? raw.items.map((it) => normalizeLineItem(it))
      : [createDefaultLineItem('cm')];

  return {
    id: raw.id ?? null,
    quoteNumber: raw.quoteNumber || 'ORC-0001',
    clientId: raw.clientId ?? null,
    clientName: raw.clientName ?? '',
    clientEmail: raw.clientEmail ?? '',
    clientPhone: raw.clientPhone ?? '',
    clientTaxId: raw.clientTaxId ?? '',
    clientDiscountPct: raw.clientDiscountPct ?? '0',
    status: raw.status ?? 'draft',
    validUntil: raw.validUntil ?? '',
    taxRate: raw.taxRate ?? '23',
    clientNotes: raw.clientNotes ?? '',
    internalNotes: raw.internalNotes ?? '',
    items,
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
    clientId: null,
    clientName: job.nome || `Job #${index + 1}`,
    clientEmail: '',
    clientPhone: '',
    clientTaxId: '',
    clientDiscountPct: '0',
    status: 'completed',
    validUntil: validDate.toISOString().slice(0, 10),
    taxRate: job.taxRate ? String(job.taxRate) : '0',
    clientNotes: '',
    internalNotes: job.obs || '',
    items: [item],
  };

  const snapshot = calculateQuote(draft, materials, logistics, [], DEFAULT_BUSINESS_SETTINGS);
  if (typeof job.totalCusto === 'number' && Number.isFinite(job.totalCusto) && job.totalCusto >= 0) {
    snapshot.totalCost = job.totalCusto;
    snapshot.grossSalePrice = totalSale;
    snapshot.totalSalePrice = totalSale;
    snapshot.totalProfit =
      typeof job.lucro === 'number' && Number.isFinite(job.lucro) ? job.lucro : totalSale - job.totalCusto;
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

  // Case 1: Schema v1 or v2
  if (parsed.schemaVersion === 1 || parsed.schemaVersion === 2) {
    if (!isRecord(parsed.materials) || !isRecord(parsed.logistics) || !Array.isArray(parsed.quotes)) {
      return { ok: false, error: 'invalid_schema' };
    }

    const materials: MaterialsCatalog = {
      vinil: normalizeRollList(parsed.materials.vinil),
      chapas: normalizeSheetList(parsed.materials.chapas),
      laminacao: normalizeRollList(parsed.materials.laminacao),
      tinta: normalizeLiquidList(parsed.materials.tinta),
      acabamentos: normalizeFinishingList(parsed.materials.acabamentos),
      extras: normalizeUnitList(parsed.materials.extras),
    };

    const logistics: LogisticsCatalog = {
      shipping: normalizeShippingList(parsed.logistics.shipping),
      packaging: normalizePackagingList(parsed.logistics.packaging),
    };

    const machines = normalizeMachineList(parsed.machines);
    const businessSettings = normalizeBusinessSettings(parsed.businessSettings);
    const clients = normalizeClientList(parsed.clients);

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
      const draft = normalizeQuoteDraft(q.draft as unknown as Partial<QuoteDraft>);
      const computedSnapshot = calculateQuote(draft, materials, logistics, machines, businessSettings);
      const rawSnap = isRecord(q.snapshot) ? q.snapshot : null;
      const hasValidSnapshot =
        rawSnap !== null &&
        Array.isArray(rawSnap.items) &&
        typeof rawSnap.totalCost === 'number' &&
        Number.isFinite(rawSnap.totalCost) &&
        typeof rawSnap.totalSalePrice === 'number' &&
        Number.isFinite(rawSnap.totalSalePrice) &&
        typeof rawSnap.totalPriceWithTax === 'number' &&
        Number.isFinite(rawSnap.totalPriceWithTax) &&
        typeof rawSnap.totalPieces === 'number' &&
        Number.isFinite(rawSnap.totalPieces);
      const snapshot = hasValidSnapshot
        ? {
            ...computedSnapshot,
            ...(rawSnap as unknown as Partial<SavedQuote['snapshot']>),
          }
        : computedSnapshot;

      validQuotes.push({
        id: typeof q.id === 'string' && q.id ? q.id : createId('quote'),
        quoteNumber: typeof q.quoteNumber === 'string' && q.quoteNumber ? q.quoteNumber : draft.quoteNumber,
        createdAt: typeof q.createdAt === 'string' ? q.createdAt : new Date().toISOString(),
        updatedAt: typeof q.updatedAt === 'string' ? q.updatedAt : new Date().toISOString(),
        validUntil: typeof q.validUntil === 'string' ? q.validUntil : draft.validUntil,
        status: typeof q.status === 'string' ? (q.status as SavedQuote['status']) : draft.status,
        currency: isValidCurrency(q.currency) ? q.currency : preferences.currency,
        draft,
        snapshot,
        publicToken: typeof q.publicToken === 'string' ? q.publicToken : null,
        approvedAt: typeof q.approvedAt === 'string' ? q.approvedAt : null,
        approvedByName: typeof q.approvedByName === 'string' ? q.approvedByName : null,
        clientComment: typeof q.clientComment === 'string' ? q.clientComment : null,
        accountingSyncedAt: typeof q.accountingSyncedAt === 'string' ? q.accountingSyncedAt : null,
        accountingSyncStatus:
          q.accountingSyncStatus === 'synced' || q.accountingSyncStatus === 'error'
            ? q.accountingSyncStatus
            : null,
        accountingLastError: typeof q.accountingLastError === 'string' ? q.accountingLastError : null,
      });
    }

    return {
      ok: true,
      migratedFromLegacy: false,
      payload: {
        schemaVersion: 2,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
        preferences,
        companyProfile: normalizeCompanyProfile(parsed.companyProfile),
        materials,
        logistics,
        machines,
        businessSettings,
        clients,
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
    chapas: [],
    laminacao: normalizeRollList(parsed.laminations),
    tinta: normalizeLiquidList(parsed.inks),
    acabamentos: [],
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
      schemaVersion: 2,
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
      machines: [],
      businessSettings: createDefaultBusinessSettings(),
      clients: [],
      quotes,
    },
  };
}
