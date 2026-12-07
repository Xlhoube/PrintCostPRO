export type Language = 'pt' | 'en' | 'fr' | 'es';
export type UnitKey = 'metric' | 'cm' | 'mm' | 'inch' | 'feet';
export type CurrencyCode = 'EUR' | 'USD' | 'BRL' | 'GBP';
export type ThemeMode = 'light' | 'dark';

export type BillingMode = 'per_job' | 'per_unit';
export type RollMode = 'roll_nesting' | 'net_area';
export type InkMode = 'total_ml' | 'ml_per_m2';
export type QuoteStatus = 'draft' | 'sent' | 'approved' | 'production' | 'completed' | 'rejected';

export interface MaterialBase {
  id: string;
  nome: string;
  preco: number;
}

export interface DiscountableMaterial extends MaterialBase {
  discount?: number;
}

export interface RollMaterial extends DiscountableMaterial {
  largura: number; // in meters
  comprimento: number; // in meters
}

export interface LiquidMaterial extends DiscountableMaterial {
  ml: number;
}

export interface UnitMaterial extends DiscountableMaterial {
  qtd: number;
}

export interface ShippingOption extends MaterialBase {}
export interface PackagingOption extends UnitMaterial {}

export type MaterialType = 'vinil' | 'laminacao' | 'tinta' | 'extras';
export type ShippingType = 'shipping' | 'packaging';

export interface MaterialsCatalog {
  vinil: RollMaterial[];
  laminacao: RollMaterial[];
  tinta: LiquidMaterial[];
  extras: UnitMaterial[];
}

export interface LogisticsCatalog {
  shipping: ShippingOption[];
  packaging: PackagingOption[];
}

export interface CompanyProfile {
  name: string;
  taxId: string;
  address: string;
  email: string;
  phone: string;
  iban: string;
  defaultTerms: string;
  logoDataUrl: string;
}

export interface NestingResult {
  fitsOnRoll: boolean;
  exceedsRollWidth: boolean;
  rotated: boolean;
  rollWidthM: number;
  usableWidthM: number;
  gapM: number;
  sideMarginM: number;
  itemAcrossM: number;
  itemAlongM: number;
  piecesAcross: number;
  rows: number;
  linearMeters: number;
  consumedRollAreaM2: number;
  printedAreaM2: number;
  wasteAreaM2: number;
  wastePercent: number;
  efficiencyPercent: number;
}

export interface SelectedExtraInput {
  materialId: string;
  qty: string;
  mode: BillingMode;
}

export interface LineItemInput {
  id: string;
  name: string;
  width: string;
  height: string;
  unit: UnitKey;
  piecesSold: string;

  vinilId: string;
  laminationId: string;
  rollMode: RollMode;
  rollGapMm: string;
  rollMarginMm: string;
  allowRotation: boolean;
  extraWastePct: string;

  inkId: string;
  inkMode: InkMode;
  inkValue: string;

  extras: SelectedExtraInput[];

  laborTime: string; // minutes
  laborRate: string; // per hour
  laborMode: BillingMode;

  shippingId: string;
  shippingMode: BillingMode;

  packagingId: string;
  packagingQty: string;
  packagingMode: BillingMode;

  salePrice: string;
  unitSalePrice: string;
  priceSource: 'total' | 'unit';
  desiredMargin: string;
}

export interface QuoteDraft {
  id: string | null;
  quoteNumber: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientTaxId: string;
  status: QuoteStatus;
  validUntil: string;
  taxRate: string;
  clientNotes: string;
  internalNotes: string;
  items: LineItemInput[];
}

export interface ExtraBreakdownItem {
  materialId: string;
  name: string;
  mode: BillingMode;
  unitInputQty: number;
  totalQty: number;
  pricePerUnit: number;
  discount?: number;
  totalCost: number;
}

export interface LineItemBreakdown {
  vinil: {
    materialId: string;
    name: string;
    rollWidthM: number;
    rollLengthM: number;
    pricePerM2: number;
    billedAreaM2: number;
    discount?: number;
    nesting: NestingResult | null;
  } | null;
  lamination: {
    materialId: string;
    name: string;
    rollWidthM: number;
    rollLengthM: number;
    pricePerM2: number;
    billedAreaM2: number;
    discount?: number;
    nesting: NestingResult | null;
  } | null;
  ink: {
    materialId: string;
    name: string;
    pricePerMl: number;
    totalMl: number;
    mode: InkMode;
    discount?: number;
  } | null;
  extras: ExtraBreakdownItem[];
  shipping: {
    materialId: string;
    name: string;
    mode: BillingMode;
    unitPrice: number;
    multiplier: number;
    totalCost: number;
  } | null;
  packaging: {
    materialId: string;
    name: string;
    mode: BillingMode;
    unitInputQty: number;
    totalQty: number;
    pricePerUnit: number;
    discount?: number;
    totalCost: number;
  } | null;
  labor: {
    mode: BillingMode;
    inputMinutes: number;
    totalMinutes: number;
    ratePerHour: number;
    totalCost: number;
  } | null;
}

export interface LineItemCalculation {
  itemId: string;
  name: string;
  width: number;
  height: number;
  unit: UnitKey;
  widthM: number;
  heightM: number;
  piecesSold: number;
  printedAreaM2: number;
  billedAreaM2: number;
  totalInkMl: number;
  costs: {
    vinil: number;
    lamination: number;
    ink: number;
    extras: number;
    labor: number;
    shipping: number;
    packaging: number;
    total: number;
    costPerPiece: number;
    breakdown: LineItemBreakdown;
  };
  pricing: {
    totalSalePrice: number;
    unitSalePrice: number;
    totalProfit: number;
    unitProfit: number;
    margin: number;
    desiredMargin: number;
    suggestedTotalPrice: number;
    suggestedUnitPrice: number;
    marginError: 'margin_under_100' | null;
  };
}

export interface QuoteCalculationResult {
  items: LineItemCalculation[];
  totalPieces: number;
  totalPrintedAreaM2: number;
  totalBilledAreaM2: number;
  totalInkMl: number;
  totalCost: number;
  totalSalePrice: number;
  totalProfit: number;
  margin: number;
  taxRate: number;
  taxAmount: number;
  totalPriceWithTax: number;
  hasOversizedRollWarning: boolean;
}

export interface SavedQuote {
  id: string;
  quoteNumber: string;
  createdAt: string;
  updatedAt: string;
  validUntil: string;
  status: QuoteStatus;
  currency: CurrencyCode;
  draft: QuoteDraft;
  snapshot: QuoteCalculationResult;
}

export interface UserPreferences {
  lang: Language;
  unit: UnitKey;
  currency: CurrencyCode;
  theme: ThemeMode;
}

export interface BackupPayloadV1 {
  schemaVersion: 1;
  exportedAt: string;
  preferences: UserPreferences;
  companyProfile: CompanyProfile;
  materials: MaterialsCatalog;
  logistics: LogisticsCatalog;
  quotes: SavedQuote[];
}

export interface UnitConfig {
  conversion: number;
  label: Record<Language, string>;
  labelHeight: Record<Language, string>;
  defaultUnit: string;
}

export interface CurrencyConfig {
  symbol: string;
  label: string;
}
