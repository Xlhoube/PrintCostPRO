export type Language = 'pt' | 'en' | 'fr' | 'es';
export type UnitKey = 'metric' | 'cm' | 'mm' | 'inch' | 'feet';
export type CurrencyCode = 'EUR' | 'USD' | 'BRL' | 'GBP';
export type ThemeMode = 'light' | 'dark';

export type AppTab = 'quote' | 'history' | 'clients' | 'analytics';
export type AppRoute =
  | '/'
  | '/app'
  | '/login'
  | '/register'
  | '/reset-password'
  | '/pricing'
  | '/privacy'
  | '/terms'
  | '/q';
export type SyncStatus = 'local' | 'idle' | 'syncing' | 'synced' | 'error';

export type PlanTier = 'free' | 'lifetime' | 'cloud';
export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';
export type BillingCycle = 'quarterly' | 'semiannual' | 'annual';

export interface LocalLicenseState {
  licenseKey: string;
  instanceId: string;
  instanceName: string;
  status: 'active' | 'disabled' | 'expired';
  activatedAt: string;
  lastValidatedAt: string;
  expiresAt: string | null;
  productName?: string;
  customerName?: string;
  customerEmail?: string;
  activationUsage?: number;
  activationLimit?: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  emailVerification: boolean;
}

export interface WorkspaceMeta {
  id: string;
  name: string;
  ownerId: string;
  teamId: string;
  plan: PlanTier;
  planStatus: SubscriptionStatus;
  trialEndsAt: string | null;
  validUntil: string | null;
  subscriptionId: string | null;
  customerPortalUrl: string | null;
}

export interface TeamMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  roles: string[];
  confirmed: boolean;
}

export interface PlanEntitlements {
  effectivePlan: PlanTier;
  isTrialActive: boolean;
  trialDaysRemaining: number;
  maxQuotesPerMonth: number | null;
  maxItemsPerQuote: number | null;
  maxClients: number | null;
  maxTeamMembers: number;
  whiteLabelPdf: boolean;
  productionOrderPdf: boolean;
  quantityTiers: boolean;
  machinesAndOverhead: boolean;
  analyticsDashboard: boolean;
  csvAndShare: boolean;
  cloudSync: boolean;
  publicPortal: boolean;
}

export type PublicQuoteDecision = 'pending' | 'approved' | 'rejected';

export interface PublicQuoteLineItem {
  name: string;
  dimensionsLabel: string;
  piecesSold: number;
  doubleSided: boolean;
  substrateSummary: string;
  finishingsSummary: string[];
  unitSalePrice: number;
  totalSalePrice: number;
}

export interface PublicQuoteRecord {
  token: string;
  workspaceId: string;
  quoteId: string;
  quoteNumber: string;
  currency: CurrencyCode;
  lang: Language;
  issuedAt: string;
  validUntil: string;
  company: {
    name: string;
    taxId: string;
    email: string;
    phone: string;
    address: string;
    iban: string;
    terms: string;
    logoDataUrl: string;
  };
  whiteLabelAllowed: boolean;
  clientName: string;
  clientTaxId: string;
  clientNotes: string;
  items: PublicQuoteLineItem[];
  grossSalePrice: number;
  clientDiscountPct: number;
  clientDiscountAmount: number;
  subtotalExTax: number;
  taxRate: number;
  taxAmount: number;
  totalPriceWithTax: number;
  decision: PublicQuoteDecision;
  decidedAt: string | null;
  approvedByName: string | null;
  clientComment: string | null;
}

export type BillingMode = 'per_job' | 'per_unit';
export type RollMode = 'roll_nesting' | 'net_area';
export type SubstrateType = 'roll' | 'sheet';
export type SheetBillingMode = 'full_sheet' | 'fractional_sheet' | 'net_area';
export type InkMode = 'machine' | 'total_ml' | 'ml_per_m2';
export type QuoteStatus = 'draft' | 'sent' | 'approved' | 'production' | 'completed' | 'rejected';

export type FinishingCalcMode =
  | 'per_linear_meter'
  | 'per_spacing_perimeter'
  | 'per_m2'
  | 'per_unit';

export type ClientTier = 'retail' | 'reseller' | 'agency' | 'vip';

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

export interface RigidSheetMaterial extends DiscountableMaterial {
  largura: number; // in meters
  comprimento: number; // in meters
  espessuraMm?: number;
}

export interface LiquidMaterial extends DiscountableMaterial {
  ml: number;
}

export interface UnitMaterial extends DiscountableMaterial {
  qtd: number;
}

export interface FinishingOption extends DiscountableMaterial {
  mode: FinishingCalcMode;
  spacingCm?: number;
}

export interface ShippingOption extends MaterialBase {}
export interface PackagingOption extends UnitMaterial {}

export type MaterialType = 'vinil' | 'chapas' | 'laminacao' | 'tinta' | 'acabamentos' | 'extras';
export type ShippingType = 'shipping' | 'packaging';

export interface MaterialsCatalog {
  vinil: RollMaterial[];
  chapas: RigidSheetMaterial[];
  laminacao: RollMaterial[];
  tinta: LiquidMaterial[];
  acabamentos: FinishingOption[];
  extras: UnitMaterial[];
}

export interface LogisticsCatalog {
  shipping: ShippingOption[];
  packaging: PackagingOption[];
}

export type MachineCategory = 'print' | 'cut';

export interface MachinePrintMode {
  id: string;
  name: string;
  speedM2PerHour: number;
  inkMlPerM2?: number;
}

export interface MachineInkChannel {
  id: string;
  name: string;
  colorHex?: string;
  volumeMl: number;
  price: number;
  isSpecial?: boolean;
  defaultMlPerM2?: number;
}

export type InkTechnology =
  | 'eco_solvent'
  | 'latex'
  | 'uv'
  | 'sublimation'
  | 'aqueous'
  | 'dtf'
  | 'other';

export interface MachineProfile {
  id: string;
  nome: string;
  category?: MachineCategory;
  inkTechnology?: InkTechnology;
  hourlyCost: number;
  speedM2PerHour: number;
  setupMinutes: number;
  defaultInkId?: string;
  defaultInkMlPerM2?: number;
  inkChannels?: MachineInkChannel[];
  cartridgePrice?: number;
  cartridgeVolumeMl?: number;
  specialInkLabel?: string;
  specialInkPrice?: number;
  specialInkVolumeMl?: number;
  specialInkMlPerM2?: number;
  defaultRollMarginMm?: number;
  printModes?: MachinePrintMode[];
}

export interface BusinessSettings {
  overheadPercent: number;
  minimumOrderPrice: number;
  defaultLaborRate: number;
  defaultTaxRate: number;
}

export interface ClientRecord {
  id: string;
  name: string;
  company: string;
  taxId: string;
  email: string;
  phone: string;
  address: string;
  tier: ClientTier;
  defaultDiscountPct: number;
  notes: string;
  createdAt: string;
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

export interface SheetNestingResult {
  fitsOnSheet: boolean;
  exceedsSheetSize: boolean;
  rotated: boolean;
  sheetWidthM: number;
  sheetHeightM: number;
  usableWidthM: number;
  usableHeightM: number;
  gapM: number;
  edgeMarginM: number;
  itemW: number;
  itemH: number;
  cols: number;
  rows: number;
  piecesPerSheet: number;
  sheetsNeeded: number;
  fullSheetsAreaM2: number;
  fractionalSheetAreaM2: number;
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

export interface SelectedFinishingInput {
  finishingId: string;
  qty: string;
}

export interface LineItemInput {
  id: string;
  name: string;
  width: string;
  height: string;
  unit: UnitKey;
  piecesSold: string;

  substrateType: SubstrateType;
  vinilId: string;
  sheetId: string;
  sheetBillingMode: SheetBillingMode;
  laminationId: string;
  rollMode: RollMode;
  rollGapMm: string;
  rollMarginMm: string;
  allowRotation: boolean;
  extraWastePct: string;
  doubleSided: boolean;

  machineId: string;
  machineModeId?: string;
  cutterMachineId?: string;
  cutterModeId?: string;
  artworkDataUrl?: string;
  artworkFileName?: string;

  inkId: string;
  inkMode: InkMode;
  inkValue: string;
  useSpecialInk?: boolean;
  specialInkMlPerM2?: string;
  specialInkSelections?: Record<string, string>;

  finishings: SelectedFinishingInput[];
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
  priceSource: 'total' | 'unit' | 'margin';
  desiredMargin: string;
}

export interface QuoteDraft {
  id: string | null;
  quoteNumber: string;
  clientId: string | null;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientTaxId: string;
  clientDiscountPct: string;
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

export interface FinishingBreakdownItem {
  finishingId: string;
  inputIndex?: number;
  name: string;
  mode: FinishingCalcMode;
  spacingCm?: number;
  computedUnits: number;
  unitLabel: 'm' | 'un' | 'm2';
  unitPrice: number;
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
  sheet: {
    materialId: string;
    name: string;
    sheetWidthM: number;
    sheetHeightM: number;
    espessuraMm?: number;
    billingMode: SheetBillingMode;
    pricePerM2: number;
    billedAreaM2: number;
    discount?: number;
    nesting: SheetNestingResult | null;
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
    specialInkLabel?: string;
    specialInkMl?: number;
    specialInkCost?: number;
    channelsSummary?: string;
  } | null;
  finishings: FinishingBreakdownItem[];
  extras: ExtraBreakdownItem[];
  machine: {
    machineId: string;
    name: string;
    hourlyCost: number;
    speedM2PerHour: number;
    setupMinutes: number;
    printHours: number;
    setupHours: number;
    totalHours: number;
    totalCost: number;
  } | null;
  cutter?: {
    machineId: string;
    name: string;
    hourlyCost: number;
    speedM2PerHour: number;
    setupMinutes: number;
    printHours: number;
    setupHours: number;
    totalHours: number;
    totalCost: number;
  } | null;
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
  overheadPercent: number;
  doubleSided: boolean;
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
  substrateType: SubstrateType;
  doubleSided: boolean;
  printedAreaM2: number;
  billedAreaM2: number;
  totalInkMl: number;
  costs: {
    vinil: number;
    sheet: number;
    lamination: number;
    ink: number;
    finishing: number;
    extras: number;
    machine: number;
    labor: number;
    shipping: number;
    packaging: number;
    overhead: number;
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
  totalMachineCost: number;
  totalOverhead: number;
  totalCost: number;
  grossSalePrice: number;
  clientDiscountPct: number;
  clientDiscountAmount: number;
  totalSalePrice: number;
  totalProfit: number;
  margin: number;
  taxRate: number;
  taxAmount: number;
  totalPriceWithTax: number;
  belowMinimumOrder: boolean;
  minimumOrderPrice: number;
  hasOversizedRollWarning: boolean;
  hasOversizedSheetWarning: boolean;
}

export interface QuantityTierRow {
  quantity: number;
  totalCost: number;
  unitCost: number;
  suggestedTotalPrice: number;
  suggestedUnitPrice: number;
  savingsVsSinglePct: number;
  linearMetersOrSheetsLabel: string;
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
  publicToken?: string | null;
  approvedAt?: string | null;
  approvedByName?: string | null;
  clientComment?: string | null;
  accountingSyncedAt?: string | null;
  accountingSyncStatus?: AccountingSyncStatus | null;
  accountingLastError?: string | null;
}

export type AccountingProviderPreset =
  | 'generic_webhook'
  | 'make'
  | 'zapier'
  | 'n8n'
  | 'moloni'
  | 'invoicexpress'
  | 'vendus'
  | 'toconline'
  | 'phc_primavera';

export type AccountingSyncStatus = 'idle' | 'pending' | 'synced' | 'error';

export interface AccountingBridgeConfig {
  enabled: boolean;
  providerPreset: AccountingProviderPreset;
  webhookUrl: string;
  signingSecret: string;
  customHeaderName: string;
  customHeaderValue: string;
  autoSyncOnApproved: boolean;
  includeInternalNotes: boolean;
}

export interface AccountingSyncLogEntry {
  id: string;
  quoteId?: string | null;
  quoteNumber: string;
  event: 'quote.approved' | 'quote.manual_sync' | 'bridge.test';
  providerPreset: AccountingProviderPreset;
  status: 'synced' | 'error';
  httpStatus?: number;
  message: string;
  timestamp: string;
}

export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';
export type AppNotificationType = 'quote_approved' | 'quote_rejected' | 'system';

export interface AppNotification {
  id: string;
  type: AppNotificationType;
  title: string;
  body: string;
  quoteId?: string | null;
  quoteNumber?: string | null;
  clientName?: string | null;
  clientComment?: string | null;
  createdAt: string;
  read: boolean;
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
  materials: Omit<MaterialsCatalog, 'chapas' | 'acabamentos'> & Partial<Pick<MaterialsCatalog, 'chapas' | 'acabamentos'>>;
  logistics: LogisticsCatalog;
  quotes: SavedQuote[];
}

export interface BackupPayloadV2 {
  schemaVersion: 2;
  exportedAt: string;
  preferences: UserPreferences;
  companyProfile: CompanyProfile;
  materials: MaterialsCatalog;
  logistics: LogisticsCatalog;
  machines: MachineProfile[];
  businessSettings: BusinessSettings;
  clients: ClientRecord[];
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

export type SupportCategory =
  | 'bug'
  | 'calculation'
  | 'billing'
  | 'pdf_share'
  | 'suggestion'
  | 'opinion';

export type SupportPriority = 'low' | 'normal' | 'urgent';

export type SupportDeliveryStatus = 'cloud_synced' | 'webhook_sent' | 'local_saved';

export interface SupportDiagnostics {
  appVersion: string;
  plan: PlanTier;
  syncStatus: SyncStatus;
  lang: Language;
  currency: CurrencyCode;
  unit: UnitKey;
  viewport: string;
  platform: string;
}

export interface SupportTicket {
  id: string;
  reference: string;
  category: SupportCategory;
  topic: string;
  priority: SupportPriority;
  rating: number | null;
  subject: string;
  message: string;
  contactName: string;
  contactEmail: string;
  diagnostics: SupportDiagnostics | null;
  deliveryStatus: SupportDeliveryStatus;
  createdAt: string;
}
