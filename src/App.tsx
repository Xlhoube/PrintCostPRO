import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudUpload, Loader2 } from 'lucide-react';
import type {
  AccountingBridgeConfig,
  AccountingSyncLogEntry,
  AppTab,
  AuthUser,
  BackupPayloadV2,
  BusinessSettings,
  ClientRecord,
  CompanyProfile,
  CurrencyCode,
  Language,
  LineItemInput,
  LocalLicenseState,
  LogisticsCatalog,
  MachineProfile,
  MaterialsCatalog,
  MaterialType,
  PlanTier,
  PublicQuoteRecord,
  QuoteDraft,
  QuoteStatus,
  SavedQuote,
  ShippingType,
  SyncStatus,
  ThemeMode,
  UnitKey,
  WorkspaceMeta,
} from '@/types';
import { createTranslator, CURRENCIES } from '@/i18n';
import {
  calculateQuote,
  canCreateQuote,
  countQuotesInCurrentMonth,
  createDefaultLineItem,
  createEmptyQuoteDraft,
  createId,
  formatCurrency as formatCurrencyEngine,
  getEntitlementsForTier,
  normalizePlanTier,
  parseNonNegative,
  resolveEntitlements,
} from '@/engine';
import {
  convertWorkspaceMonetaryData,
  detectInitialLocaleSync,
  fetchGeoCountry,
  LOCALE_MANUAL_STORAGE_KEY,
  resolveLocaleFromCountry,
} from '@/utils/localeDetect';
import {
  createDefaultBusinessSettings,
  createDefaultClients,
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMachines,
  createDefaultMaterials,
} from '@/data/defaultCatalog';
import { normalizeQuoteDraft, parseAndMigrateBackup } from '@/utils/migration';
import { buildPublicQuoteRecord, generatePublicToken } from '@/utils/publicQuote';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useToast } from '@/hooks/useToast';
import { useRoute } from '@/router';
import { APPWRITE_CONFIG, isAppwriteConfigured } from '@/services/appwrite/config';
import { getAppwriteServices } from '@/services/appwrite/client';
import { getCurrentUser, logout } from '@/services/appwrite/authService';
import { publishPublicQuote } from '@/services/appwrite/publicQuoteService';
import {
  activateLocalLicense,
  deactivateLocalLicense,
  isLocalLicenseActive,
  LICENSE_STORAGE_KEY,
  needsLicenseRevalidation,
  validateLocalLicense,
} from '@/services/licenseService';
import {
  ACCOUNTING_BRIDGE_STORAGE_KEY,
  ACCOUNTING_LOGS_STORAGE_KEY,
  buildAccountingWebhookPayload,
  DEFAULT_ACCOUNTING_BRIDGE_CONFIG,
  dispatchAccountingWebhook,
} from '@/services/accountingBridgeService';
import {
  clearAllQuotesInCloud,
  clearWorkspaceCloudCaches,
  deleteClientInCloud,
  deleteLogoFromAppwriteStorage,
  deleteQuoteInCloud,
  getOrCreateWorkspace,
  loadWorkspaceSnapshot,
  migrateLocalDataToCloud,
  saveWorkspaceProfileAndSettings,
  syncCatalogToCloud,
  uploadLogoToAppwriteStorage,
  upsertClientInCloud,
  upsertQuoteInCloud,
} from '@/services/appwrite/workspaceService';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Header } from '@/components/Header';
import { NotificationCenter } from '@/components/NotificationCenter';
import { NavTabs } from '@/components/NavTabs';
import { QuoteItemsBar } from '@/components/QuoteItemsBar';
import { LineItemEditor } from '@/components/LineItemEditor';
import { FinancialSidebar } from '@/components/FinancialSidebar';
import { Summary } from '@/components/Summary';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ToastContainer } from '@/components/ToastContainer';
import { PwaBanner } from '@/components/PwaBanner';
import { usePwa } from '@/hooks/usePwa';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { APP_VERSION } from '@/data/changelog';

const HistoryTable = lazy(() =>
  import('@/components/HistoryTable').then((m) => ({ default: m.HistoryTable }))
);
const ClientsView = lazy(() =>
  import('@/components/ClientsView').then((m) => ({ default: m.ClientsView }))
);
const AnalyticsDashboard = lazy(() =>
  import('@/components/AnalyticsDashboard').then((m) => ({ default: m.AnalyticsDashboard }))
);
const MaterialsModal = lazy(() =>
  import('@/components/MaterialsModal').then((m) => ({ default: m.MaterialsModal }))
);
const ShippingModal = lazy(() =>
  import('@/components/ShippingModal').then((m) => ({ default: m.ShippingModal }))
);
const MachinesSettingsModal = lazy(() =>
  import('@/components/MachinesSettingsModal').then((m) => ({ default: m.MachinesSettingsModal }))
);
const CompanyProfileModal = lazy(() =>
  import('@/components/CompanyProfileModal').then((m) => ({ default: m.CompanyProfileModal }))
);
const AccountingBridgeModal = lazy(() =>
  import('@/components/AccountingBridgeModal').then((m) => ({ default: m.AccountingBridgeModal }))
);
const LandingPage = lazy(() =>
  import('@/components/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const AuthView = lazy(() =>
  import('@/components/AuthView').then((m) => ({ default: m.AuthView }))
);
const BillingModal = lazy(() =>
  import('@/components/BillingModal').then((m) => ({ default: m.BillingModal }))
);
const TeamModal = lazy(() =>
  import('@/components/TeamModal').then((m) => ({ default: m.TeamModal }))
);
const SupportModal = lazy(() =>
  import('@/components/SupportModal').then((m) => ({ default: m.SupportModal }))
);
const WhatsNewModal = lazy(() =>
  import('@/components/WhatsNewModal').then((m) => ({ default: m.WhatsNewModal }))
);
const LegalPages = lazy(() =>
  import('@/components/LegalPages').then((m) => ({ default: m.LegalPages }))
);
const PublicQuoteView = lazy(() =>
  import('@/components/PublicQuoteView').then((m) => ({ default: m.PublicQuoteView }))
);

const STORAGE_KEYS = {
  initialized: 'pcp_v1_initialized',
  upgradedV2: 'pcp_v2_upgraded',
  demoPlan: 'pcp_v3_demo_plan',
  localLicense: LICENSE_STORAGE_KEY,
  lang: 'pcp_v1_lang',
  unit: 'pcp_v1_unit',
  currency: 'pcp_v1_currency',
  theme: 'pcp_v1_theme',
  materials: 'pcp_v1_materials',
  logistics: 'pcp_v1_logistics',
  company: 'pcp_v1_company',
  quotes: 'pcp_v1_quotes',
  machines: 'pcp_v2_machines',
  businessSettings: 'pcp_v2_settings',
  clients: 'pcp_v2_clients',
  accountingBridge: ACCOUNTING_BRIDGE_STORAGE_KEY,
  accountingLogs: ACCOUNTING_LOGS_STORAGE_KEY,
};

const ALLOW_DEMO_PLAN_SIMULATOR = Boolean(import.meta.env.DEV);

function createLocalDemoWorkspace(plan: PlanTier): WorkspaceMeta {
  if (!ALLOW_DEMO_PLAN_SIMULATOR) {
    return {
      id: 'local-demo-workspace',
      name: 'Demo Local',
      ownerId: 'local-user',
      teamId: 'local-team',
      plan: 'free',
      planStatus: 'active',
      trialEndsAt: null,
      validUntil: null,
      subscriptionId: null,
      customerPortalUrl: null,
    };
  }
  const normalized = normalizePlanTier(plan);
  const trialEnd = new Date();
  trialEnd.setDate(trialEnd.getDate() + 14);
  return {
    id: 'local-demo-workspace',
    name: 'Demo Local',
    ownerId: 'local-user',
    teamId: 'local-team',
    plan: normalized === 'cloud' ? 'free' : normalized,
    planStatus: normalized === 'cloud' ? 'trialing' : 'active',
    trialEndsAt: normalized === 'cloud' ? trialEnd.toISOString() : null,
    validUntil: null,
    subscriptionId: null,
    customerPortalUrl: null,
  };
}

interface ConfirmState {
  isOpen: boolean;
  message: string;
  danger: boolean;
  onConfirm: () => void;
}

function getNextQuoteNumber(quotes: SavedQuote[]): string {
  const year = new Date().getFullYear();
  const prefix = `ORC-${year}-`;
  let maxSeq = 0;
  for (const q of quotes) {
    if (q.quoteNumber.startsWith(prefix)) {
      const seq = Number.parseInt(q.quoteNumber.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function createOnboardingSampleDraft(quoteNumber: string, defaultTaxRate = '23'): QuoteDraft {
  const draft = createEmptyQuoteDraft(quoteNumber, 'cm', defaultTaxRate);
  const item = createDefaultLineItem('cm', 'Autocolantes Montra 50x50cm');
  item.width = '50';
  item.height = '50';
  item.piecesSold = '6';
  item.vinilId = 'demo-vinil-mono';
  item.laminationId = 'demo-lam-mate';
  item.inkId = 'demo-ink-eco';
  item.inkMode = 'ml_per_m2';
  item.inkValue = '12';
  item.machineId = 'demo-machine-ecosol';
  item.laborTime = '20';
  item.laborRate = '30';
  item.laborMode = 'per_job';
  item.shippingId = 'demo-ship-ctt';
  item.shippingMode = 'per_job';
  item.salePrice = '110.00';
  item.unitSalePrice = '18.33';
  item.priceSource = 'total';
  item.desiredMargin = '45';
  draft.items = [item];
  return draft;
}

function createUiEmptyQuoteDraft(
  quoteNumber: string,
  unit: UnitKey = 'cm',
  defaultTaxRate = '23'
): QuoteDraft {
  const draft = createEmptyQuoteDraft(quoteNumber, unit, defaultTaxRate);
  if (draft.items[0]) {
    draft.items[0].priceSource = 'margin';
    draft.items[0].desiredMargin = '40';
  }
  return draft;
}

function tryBootstrapFromLegacyStorage(): {
  materials: MaterialsCatalog;
  logistics: LogisticsCatalog;
  quotes: SavedQuote[];
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawVinis = window.localStorage.getItem('vinis');
    const rawLams = window.localStorage.getItem('lams');
    const rawTints = window.localStorage.getItem('tints');
    const rawExtras = window.localStorage.getItem('extrasmateriais');
    const rawShipping = window.localStorage.getItem('shippingOptions');
    const rawPackaging = window.localStorage.getItem('packagingOptions');
    const rawHistory = window.localStorage.getItem('historico');

    if (!rawVinis && !rawLams && !rawTints && !rawHistory) {
      return null;
    }

    const legacyJson = JSON.stringify({
      vinis: rawVinis ? JSON.parse(rawVinis) : [],
      laminations: rawLams ? JSON.parse(rawLams) : [],
      inks: rawTints ? JSON.parse(rawTints) : [],
      extras: rawExtras ? JSON.parse(rawExtras) : [],
      shippingOptions: rawShipping ? JSON.parse(rawShipping) : [],
      packagingOptions: rawPackaging ? JSON.parse(rawPackaging) : [],
      history: rawHistory ? JSON.parse(rawHistory) : [],
    });

    const parsed = parseAndMigrateBackup(legacyJson);
    if (!parsed.ok) return null;
    return {
      materials: parsed.payload.materials,
      logistics: parsed.payload.logistics,
      quotes: parsed.payload.quotes,
    };
  } catch {
    return null;
  }
}

export const App: React.FC = () => {
  const { toasts, showToast, dismissToast } = useToast();
  const quotaMessageRef = useRef(
    'Limite de armazenamento local atingido. Exporte um backup e limpe registos antigos.'
  );

  const handleStorageError = useCallback(
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : '';
      if (/quota/i.test(msg)) {
        showToast(quotaMessageRef.current, 'error');
      }
    },
    [showToast]
  );

  const initialLocaleRef = useRef<{ lang: Language; currency: CurrencyCode } | null>(null);
  if (initialLocaleRef.current === null) {
    initialLocaleRef.current = detectInitialLocaleSync();
  }
  const hadSavedLocaleRef = useRef<boolean>(false);
  const didCaptureSavedLocaleRef = useRef<boolean>(false);
  if (!didCaptureSavedLocaleRef.current) {
    didCaptureSavedLocaleRef.current = true;
    if (typeof window !== 'undefined') {
      try {
        hadSavedLocaleRef.current =
          window.localStorage.getItem(LOCALE_MANUAL_STORAGE_KEY) === '1' ||
          window.localStorage.getItem(STORAGE_KEYS.lang) !== null ||
          window.localStorage.getItem(STORAGE_KEYS.currency) !== null;
      } catch {
        hadSavedLocaleRef.current = false;
      }
    }
  }

  const [lang, setLang] = useLocalStorage<Language>(
    STORAGE_KEYS.lang,
    () => initialLocaleRef.current!.lang,
    handleStorageError
  );
  const [unit, setUnit] = useLocalStorage<UnitKey>(STORAGE_KEYS.unit, 'cm', handleStorageError);
  const [currency, setCurrency] = useLocalStorage<CurrencyCode>(
    STORAGE_KEYS.currency,
    () => initialLocaleRef.current!.currency,
    handleStorageError
  );
  const [theme, setTheme] = useLocalStorage<ThemeMode>(STORAGE_KEYS.theme, 'light', handleStorageError);

  const [materials, setMaterials] = useLocalStorage<MaterialsCatalog>(
    STORAGE_KEYS.materials,
    () => createDefaultMaterials(),
    handleStorageError
  );
  const [logistics, setLogistics] = useLocalStorage<LogisticsCatalog>(
    STORAGE_KEYS.logistics,
    () => createDefaultLogistics(),
    handleStorageError
  );
  const [machines, setMachines] = useLocalStorage<MachineProfile[]>(
    STORAGE_KEYS.machines,
    () => createDefaultMachines(),
    handleStorageError
  );
  const [accountingBridgeConfig, setAccountingBridgeConfig] = useLocalStorage<AccountingBridgeConfig>(
    STORAGE_KEYS.accountingBridge,
    () => DEFAULT_ACCOUNTING_BRIDGE_CONFIG,
    handleStorageError
  );
  const [accountingSyncLogs, setAccountingSyncLogs] = useLocalStorage<AccountingSyncLogEntry[]>(
    STORAGE_KEYS.accountingLogs,
    () => [],
    handleStorageError
  );
  const [businessSettings, setBusinessSettings] = useLocalStorage<BusinessSettings>(
    STORAGE_KEYS.businessSettings,
    () => createDefaultBusinessSettings(),
    handleStorageError
  );
  const [clients, setClients] = useLocalStorage<ClientRecord[]>(
    STORAGE_KEYS.clients,
    () => createDefaultClients(),
    handleStorageError
  );
  const [companyProfile, setCompanyProfile] = useLocalStorage<CompanyProfile>(
    STORAGE_KEYS.company,
    () => createDefaultCompanyProfile(),
    handleStorageError
  );
  const [quotes, setQuotes] = useLocalStorage<SavedQuote[]>(STORAGE_KEYS.quotes, [], handleStorageError);

  const t = useMemo(() => createTranslator(lang), [lang]);
  quotaMessageRef.current = t('toast_storage_quota');

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  // One-time geo-locale detection on first visit (never overrides saved/manual choice)
  const didRunGeoRef = useRef(false);
  useEffect(() => {
    if (didRunGeoRef.current || hadSavedLocaleRef.current) return;
    didRunGeoRef.current = true;
    const baseCurrency = initialLocaleRef.current?.currency ?? 'EUR';
    let cancelled = false;
    void fetchGeoCountry().then((country) => {
      if (cancelled || !country || typeof window === 'undefined') return;
      try {
        if (window.localStorage.getItem(LOCALE_MANUAL_STORAGE_KEY) === '1') return;
      } catch {
        // ignore
      }
      const resolved = resolveLocaleFromCountry(country, navigator.language);
      setLang(resolved.lang);
      if (resolved.currency !== baseCurrency) {
        setMaterials((prevMat) =>
          convertWorkspaceMonetaryData(baseCurrency, resolved.currency, {
            materials: prevMat,
            logistics: createDefaultLogistics(),
            machines: [],
            businessSettings: createDefaultBusinessSettings(),
            draft: createUiEmptyQuoteDraft('ORC', 'cm', '23'),
          }).materials
        );
        setLogistics((prevLog) =>
          convertWorkspaceMonetaryData(baseCurrency, resolved.currency, {
            materials: createDefaultMaterials(),
            logistics: prevLog,
            machines: [],
            businessSettings: createDefaultBusinessSettings(),
            draft: createUiEmptyQuoteDraft('ORC', 'cm', '23'),
          }).logistics
        );
        setMachines((prevMac) =>
          convertWorkspaceMonetaryData(baseCurrency, resolved.currency, {
            materials: createDefaultMaterials(),
            logistics: createDefaultLogistics(),
            machines: prevMac,
            businessSettings: createDefaultBusinessSettings(),
            draft: createUiEmptyQuoteDraft('ORC', 'cm', '23'),
          }).machines
        );
        setBusinessSettings((prevSet) =>
          convertWorkspaceMonetaryData(baseCurrency, resolved.currency, {
            materials: createDefaultMaterials(),
            logistics: createDefaultLogistics(),
            machines: [],
            businessSettings: prevSet,
            draft: createUiEmptyQuoteDraft('ORC', 'cm', '23'),
          }).businessSettings
        );
        setDraft((prevDraft) =>
          convertWorkspaceMonetaryData(baseCurrency, resolved.currency, {
            materials: createDefaultMaterials(),
            logistics: createDefaultLogistics(),
            machines: [],
            businessSettings: createDefaultBusinessSettings(),
            draft: prevDraft,
          }).draft
        );
        setCurrency(resolved.currency);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [setBusinessSettings, setCurrency, setLang, setLogistics, setMachines, setMaterials]);

  const pushNotifications = usePushNotifications();
  const [activeTab, setActiveTab] = useState<AppTab>('quote');

  // First-run legacy migration or v1 -> v2 catalog hydration
  const didBootstrapRef = useRef(false);
  const [draft, setDraft] = useState<QuoteDraft>(() => {
    const isFresh =
      typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEYS.initialized) !== '1';
    const nextNum = getNextQuoteNumber(quotes);
    return isFresh && quotes.length === 0
      ? createOnboardingSampleDraft(nextNum, String(businessSettings.defaultTaxRate))
      : createUiEmptyQuoteDraft(nextNum, unit, String(businessSettings.defaultTaxRate));
  });

  const [activeItemId, setActiveItemId] = useState<string>(() => draft.items[0].id);

  useEffect(() => {
    if (didBootstrapRef.current) return;
    didBootstrapRef.current = true;
    if (typeof window === 'undefined') return;

    if (window.localStorage.getItem(STORAGE_KEYS.initialized) !== '1') {
      const legacy = tryBootstrapFromLegacyStorage();
      if (legacy) {
        const defaults = createDefaultMaterials();
        setMaterials({
          ...legacy.materials,
          chapas: defaults.chapas,
          acabamentos: defaults.acabamentos,
        });
        setLogistics(legacy.logistics);
        setQuotes(legacy.quotes);
        setDraft(createUiEmptyQuoteDraft(getNextQuoteNumber(legacy.quotes), unit));
        showToast(t('toast_backup_migrated'), 'success');
      }
      try {
        window.localStorage.setItem(STORAGE_KEYS.initialized, '1');
        window.localStorage.setItem(STORAGE_KEYS.upgradedV2, '1');
      } catch {
        // ignore
      }
      return;
    }

    // Upgrade existing v1 localStorage catalog seamlessly with default rigid sheets & finishings
    if (window.localStorage.getItem(STORAGE_KEYS.upgradedV2) !== '1') {
      const defaults = createDefaultMaterials();
      setMaterials((prev) => ({
        ...prev,
        chapas: Array.isArray(prev.chapas) && prev.chapas.length > 0 ? prev.chapas : defaults.chapas,
        acabamentos:
          Array.isArray(prev.acabamentos) && prev.acabamentos.length > 0
            ? prev.acabamentos
            : defaults.acabamentos,
      }));
      try {
        window.localStorage.setItem(STORAGE_KEYS.upgradedV2, '1');
      } catch {
        // ignore
      }
    }
  }, [setLogistics, setMaterials, setQuotes, showToast, t, unit]);

  useEffect(() => {
    if (!draft.items.some((item) => item.id === activeItemId)) {
      setActiveItemId(draft.items[0].id);
    }
  }, [draft.items, activeItemId]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const { route, routeParam, navigate } = useRoute();

  // Support deep link `/app?openBilling=1` from landing page checkout fallback
  useEffect(() => {
    if (route !== '/app' || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('openBilling') === '1') {
      setIsBillingModalOpen(true);
      params.delete('openBilling');
      const nextSearch = params.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
      );
    }
  }, [route]);

  useEffect(() => {
    document.documentElement.lang = lang;
    switch (route) {
      case '/':
        document.title = `${t('app_name')} — ${t('app_subtitle')}`;
        break;
      case '/pricing':
        document.title = `${t('landing_nav_pricing')} | ${t('app_name')}`;
        break;
      case '/privacy':
        document.title = `${t('legal_privacy_title')} | ${t('app_name')}`;
        break;
      case '/terms':
        document.title = `${t('legal_terms_title')} | ${t('app_name')}`;
        break;
      case '/q':
        document.title = `${t('pdf_quote_title')} | ${t('app_name')}`;
        break;
      case '/login':
      case '/register':
      case '/reset-password':
        document.title = `${t('auth_account_btn')} | ${t('app_name')}`;
        break;
      case '/app':
      default:
        document.title = t('page_title');
        break;
    }
  }, [lang, route, t]);

  const [isMaterialsModalOpen, setIsMaterialsModalOpen] = useState(false);
  const [isShippingModalOpen, setIsShippingModalOpen] = useState(false);
  const [isMachinesModalOpen, setIsMachinesModalOpen] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [isAccountingModalOpen, setIsAccountingModalOpen] = useState(false);
  const [syncingAccountingQuoteId, setSyncingAccountingQuoteId] = useState<string | null>(null);
  const [isBillingModalOpen, setIsBillingModalOpen] = useState(false);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [isWhatsNewModalOpen, setIsWhatsNewModalOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState>({
    isOpen: false,
    message: '',
    danger: false,
    onConfirm: () => {},
  });

  const hasOpenModal =
    isMaterialsModalOpen ||
    isShippingModalOpen ||
    isMachinesModalOpen ||
    isCompanyModalOpen ||
    isAccountingModalOpen ||
    isBillingModalOpen ||
    isTeamModalOpen ||
    isSupportModalOpen ||
    isWhatsNewModalOpen ||
    confirmState.isOpen;

  useEffect(() => {
    if (hasOpenModal) {
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
    } else {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    }
    return () => {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    };
  }, [hasOpenModal]);

  const pwa = usePwa(() => {
    showToast(t('toast_pwa_installed'), 'success');
  });

  const handleInstallPwaFromUi = async () => {
    if (pwa.canInstallPrompt) {
      const choice = await pwa.promptInstall();
      if (choice === 'accepted') {
        return;
      }
    }
    setIsWhatsNewModalOpen(true);
  };

  const [user, setUser] = useState<AuthUser | null>(null);
  const [demoSimulatedPlan, setDemoSimulatedPlan] = useLocalStorage<PlanTier>(
    STORAGE_KEYS.demoPlan,
    'free',
    handleStorageError
  );
  const [localLicense, setLocalLicense] = useLocalStorage<LocalLicenseState | null>(
    STORAGE_KEYS.localLicense,
    null,
    handleStorageError
  );
  const [cloudWorkspace, setCloudWorkspace] = useState<WorkspaceMeta | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [showMigrateBanner, setShowMigrateBanner] = useState(false);
  const isHydratingCloudRef = useRef(false);

  const restoreInputRef = useRef<HTMLInputElement>(null);

  const normalizedDemoPlan = normalizePlanTier(demoSimulatedPlan);
  const hasActiveLocalLicense = useMemo(
    () => isLocalLicenseActive(localLicense),
    [localLicense]
  );

  const effectiveWorkspace = useMemo(
    () => (user && cloudWorkspace ? cloudWorkspace : createLocalDemoWorkspace(normalizedDemoPlan)),
    [user, cloudWorkspace, normalizedDemoPlan]
  );

  const entitlements = useMemo(() => {
    if (user && cloudWorkspace) {
      const cloudEnt = resolveEntitlements(cloudWorkspace);
      if (cloudEnt.effectivePlan === 'cloud') {
        return cloudEnt;
      }
      if (hasActiveLocalLicense) {
        return getEntitlementsForTier('lifetime', false, 0);
      }
      return cloudEnt;
    }

    if (hasActiveLocalLicense) {
      return getEntitlementsForTier('lifetime', false, 0);
    }

    return resolveEntitlements(effectiveWorkspace);
  }, [user, cloudWorkspace, hasActiveLocalLicense, effectiveWorkspace]);

  const isCloudSyncEnabled = Boolean(user && cloudWorkspace && entitlements.cloudSync);

  const quotesThisMonth = useMemo(() => countQuotesInCurrentMonth(quotes), [quotes]);

  useEffect(() => {
    if (activeTab === 'analytics' && !entitlements.analyticsDashboard) {
      setActiveTab('quote');
    }
  }, [activeTab, entitlements.analyticsDashboard]);

  // 72h background revalidation for activated Local License (offline-resilient)
  const didLicenseCheckRef = useRef(false);
  useEffect(() => {
    if (didLicenseCheckRef.current) return;
    if (!localLicense || !needsLicenseRevalidation(localLicense)) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    didLicenseCheckRef.current = true;

    validateLocalLicense(localLicense)
      .then((res) => {
        if (res.ok) {
          setLocalLicense(res.license);
        } else if (res.revoked) {
          setLocalLicense((prev) =>
            prev ? { ...prev, status: 'disabled', lastValidatedAt: new Date().toISOString() } : null
          );
          showToast(t('license_revoked_notice'), 'warning');
        }
      })
      .catch(() => {
        // Offline or unreachable network never revokes an active local license
      });
  }, [localLicense, setLocalLicense, showToast, t]);

  const handleActivateLicense = useCallback(
    async (rawKey: string): Promise<boolean> => {
      const res = await activateLocalLicense(rawKey);
      if (res.ok) {
        setLocalLicense(res.license);
        showToast(t('license_activated_toast'), 'success');
        return true;
      }
      if (res.code === 'wrong_product') {
        showToast(t('license_wrong_product_toast'), 'error');
      } else if (res.code === 'network_error') {
        showToast(t('license_network_error_toast'), 'error');
      } else {
        showToast(t('license_invalid_toast'), 'error');
      }
      return false;
    },
    [setLocalLicense, showToast, t]
  );

  const handleRevalidateLicense = useCallback(async () => {
    if (!localLicense) return;
    const res = await validateLocalLicense(localLicense);
    if (res.ok) {
      setLocalLicense(res.license);
      showToast(t('license_revalidated_toast'), 'success');
    } else if (res.revoked) {
      setLocalLicense((prev) =>
        prev ? { ...prev, status: 'disabled', lastValidatedAt: new Date().toISOString() } : null
      );
      showToast(t('license_revoked_notice'), 'warning');
    } else {
      showToast(t('license_network_error_toast'), 'error');
    }
  }, [localLicense, setLocalLicense, showToast, t]);

  const handleDeactivateLicense = useCallback(async () => {
    if (!localLicense) return;
    await deactivateLocalLicense(localLicense);
    setLocalLicense(null);
    showToast(t('license_deactivated_toast'), 'info');
  }, [localLicense, setLocalLicense, showToast, t]);

  const runCloudSync = useCallback(async (task: () => Promise<void>) => {
    setSyncStatus('syncing');
    try {
      await task();
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  }, []);

  const hydrateCloudSession = useCallback(
    async (authUser: AuthUser) => {
      setUser(authUser);
      setSyncStatus('syncing');
      isHydratingCloudRef.current = true;
      try {
        const { workspace: ws } = await getOrCreateWorkspace(authUser);
        const snap = await loadWorkspaceSnapshot(ws.id);
        setCloudWorkspace(snap.workspace);

        const cloudIsEmpty = !snap.hasCatalogDocs && snap.quotes.length === 0;
        const hasLocalData = quotes.length > 0 || clients.length > 0;

        if (cloudIsEmpty && hasLocalData) {
          setShowMigrateBanner(true);
        } else {
          setShowMigrateBanner(false);
          setMaterials(snap.materials);
          setLogistics(snap.logistics);
          setMachines(snap.machines);
          setBusinessSettings(snap.businessSettings);
          setCompanyProfile(snap.companyProfile);
          setClients(snap.clients);
          setQuotes(snap.quotes);
          if (snap.preferences.lang) setLang(snap.preferences.lang);
          if (snap.preferences.unit) setUnit(snap.preferences.unit);
          if (snap.preferences.currency) setCurrency(snap.preferences.currency);
          if (snap.preferences.theme) setTheme(snap.preferences.theme);
        }
        setSyncStatus(resolveEntitlements(snap.workspace).cloudSync ? 'synced' : 'local');
      } catch {
        setSyncStatus('error');
      } finally {
        setTimeout(() => {
          isHydratingCloudRef.current = false;
        }, 150);
      }
    },
    [
      clients.length,
      quotes.length,
      setBusinessSettings,
      setClients,
      setCompanyProfile,
      setCurrency,
      setLang,
      setLogistics,
      setMachines,
      setMaterials,
      setQuotes,
      setTheme,
      setUnit,
    ]
  );

  const didAuthBootstrapRef = useRef(false);
  useEffect(() => {
    if (didAuthBootstrapRef.current) return;
    didAuthBootstrapRef.current = true;
    if (!isAppwriteConfigured()) return;

    getCurrentUser()
      .then((authUser) => {
        if (authUser) {
          return hydrateCloudSession(authUser);
        }
      })
      .catch(() => {
        setSyncStatus('local');
      });
  }, [hydrateCloudSession]);

  // Debounced sync for profile, business settings & preferences
  useEffect(() => {
    if (!isCloudSyncEnabled || !cloudWorkspace || isHydratingCloudRef.current) return;
    const timer = window.setTimeout(() => {
      void runCloudSync(() =>
        saveWorkspaceProfileAndSettings(cloudWorkspace.id, {
          companyProfile,
          businessSettings,
          preferences: { lang, unit, currency, theme },
        })
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    isCloudSyncEnabled,
    cloudWorkspace,
    companyProfile,
    businessSettings,
    lang,
    unit,
    currency,
    theme,
    runCloudSync,
  ]);

  // Debounced sync for materials, logistics & machines catalog
  useEffect(() => {
    if (!isCloudSyncEnabled || !cloudWorkspace || isHydratingCloudRef.current) return;
    const timer = window.setTimeout(() => {
      void runCloudSync(() =>
        syncCatalogToCloud(cloudWorkspace.id, cloudWorkspace.teamId, materials, logistics, machines)
      );
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isCloudSyncEnabled, cloudWorkspace, materials, logistics, machines, runCloudSync]);

  const handleMigrateToCloud = async () => {
    if (!isCloudSyncEnabled || !cloudWorkspace) return;
    await runCloudSync(() =>
      migrateLocalDataToCloud(cloudWorkspace.id, cloudWorkspace.teamId, {
        companyProfile,
        businessSettings,
        preferences: { lang, unit, currency, theme },
        materials,
        logistics,
        machines,
        clients,
        quotes,
      })
    );
    setShowMigrateBanner(false);
    showToast(t('migrate_local_success'), 'success');
  };

  const handleLogout = async () => {
    const prevWorkspaceId = cloudWorkspace?.id;
    await pushNotifications.disablePush(prevWorkspaceId).catch(() => undefined);
    pushNotifications.clearNotifications();
    await logout();
    clearWorkspaceCloudCaches();
    setUser(null);
    setCloudWorkspace(null);
    setShowMigrateBanner(false);
    setSyncStatus('local');

    // Clear workspace-scoped data and ERP secrets to prevent cross-account leakage on shared devices
    const defaultSettings = createDefaultBusinessSettings();
    setMaterials(createDefaultMaterials());
    setLogistics(createDefaultLogistics());
    setMachines(createDefaultMachines());
    setBusinessSettings(defaultSettings);
    setCompanyProfile(createDefaultCompanyProfile());
    setClients(createDefaultClients());
    setQuotes([]);
    setAccountingBridgeConfig(DEFAULT_ACCOUNTING_BRIDGE_CONFIG);
    setAccountingSyncLogs([]);
    setDraft(createUiEmptyQuoteDraft(getNextQuoteNumber([]), unit, String(defaultSettings.defaultTaxRate)));

    if (typeof window !== 'undefined') {
      const sensitiveKeys = [
        STORAGE_KEYS.quotes,
        STORAGE_KEYS.clients,
        STORAGE_KEYS.company,
        STORAGE_KEYS.materials,
        STORAGE_KEYS.logistics,
        STORAGE_KEYS.machines,
        STORAGE_KEYS.businessSettings,
        STORAGE_KEYS.accountingBridge,
        STORAGE_KEYS.accountingLogs,
        'pcp_v4_notifications',
        'pcp_v4_push_enabled',
        'pcp_v4_public_quotes',
        'pcp_v4_support_tickets',
        'pcp_v4_active_workspace_id',
        'pcp_v4_cloud_logo_file_id',
      ];
      for (const key of sensitiveKeys) {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // ignore
        }
      }
    }

    navigate('/');
  };

  const requestConfirm = useCallback((message: string, onConfirm: () => void, danger = false) => {
    setConfirmState({ isOpen: true, message, danger, onConfirm });
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const quoteResult = useMemo(
    () => calculateQuote(draft, materials, logistics, machines, businessSettings),
    [draft, materials, logistics, machines, businessSettings]
  );

  const activeItemIndex = Math.max(
    0,
    draft.items.findIndex((item) => item.id === activeItemId)
  );
  const activeItem = draft.items[activeItemIndex] ?? draft.items[0];
  const activeItemCalc = quoteResult.items[activeItemIndex] ?? quoteResult.items[0];

  const formatCurrency = useCallback(
    (value: number) => formatCurrencyEngine(value, currency, lang),
    [currency, lang]
  );

  const curSymbol = CURRENCIES[currency]?.symbol ?? '€';

  const handleSelectTab = (tab: AppTab) => {
    if (tab === 'analytics' && !entitlements.analyticsDashboard) {
      showToast(t('paywall_feature_locked'), 'info');
      setIsBillingModalOpen(true);
      return;
    }
    setActiveTab(tab);
  };

  const handleOpenMachinesSettings = () => {
    if (!entitlements.machinesAndOverhead) {
      showToast(t('paywall_feature_locked'), 'info');
      setIsBillingModalOpen(true);
      return;
    }
    setIsMachinesModalOpen(true);
  };

  const handleUnitChange = (nextUnit: UnitKey) => {
    setUnit(nextUnit);
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => ({ ...item, unit: nextUnit })),
    }));
  };

  const handleLangChange = useCallback(
    (nextLang: Language) => {
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(LOCALE_MANUAL_STORAGE_KEY, '1');
        } catch {
          // ignore
        }
      }
      setLang(nextLang);
    },
    [setLang]
  );

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCALE_MANUAL_STORAGE_KEY, '1');
      } catch {
        // ignore
      }
    }
    if (nextCurrency === currency) return;
    const prevCurrency = currency;
    const converted = convertWorkspaceMonetaryData(prevCurrency, nextCurrency, {
      materials,
      logistics,
      machines,
      businessSettings,
      draft,
    });
    setMaterials(converted.materials);
    setLogistics(converted.logistics);
    setMachines(converted.machines);
    setBusinessSettings(converted.businessSettings);
    setDraft(converted.draft);
    setCurrency(nextCurrency);
    showToast(t('currency_converted_notice', { from: prevCurrency, to: nextCurrency }), 'info');
  };

  const handleUpdateActiveItem = (updater: (prev: LineItemInput) => LineItemInput) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === activeItem.id ? updater(item) : item)),
    }));
  };

  const handleAddItem = () => {
    if (entitlements.maxItemsPerQuote !== null && draft.items.length >= entitlements.maxItemsPerQuote) {
      showToast(t('paywall_multi_item_limit'), 'info');
      setIsBillingModalOpen(true);
      return;
    }
    const newItem = createDefaultLineItem(unit, `${t('item_default_name')} #${draft.items.length + 1}`);
    newItem.priceSource = 'margin';
    newItem.desiredMargin = '40';
    if (businessSettings.defaultLaborRate > 0) {
      newItem.laborRate = String(businessSettings.defaultLaborRate);
    }
    setDraft((prev) => ({ ...prev, items: [...prev.items, newItem] }));
    setActiveItemId(newItem.id);
  };

  const handleDuplicateItem = (itemId: string) => {
    if (entitlements.maxItemsPerQuote !== null && draft.items.length >= entitlements.maxItemsPerQuote) {
      showToast(t('paywall_multi_item_limit'), 'info');
      setIsBillingModalOpen(true);
      return;
    }
    const source = draft.items.find((i) => i.id === itemId);
    if (!source) return;
    const copy: LineItemInput = {
      ...source,
      id: createId('item'),
      name: source.name ? `${source.name} (2)` : `${t('item_default_name')} #${draft.items.length + 1}`,
      finishings: (source.finishings ?? []).map((f) => ({ ...f })),
      extras: source.extras.map((ex) => ({ ...ex })),
    };
    setDraft((prev) => ({ ...prev, items: [...prev.items, copy] }));
    setActiveItemId(copy.id);
  };

  const handleRemoveItem = (itemId: string) => {
    if (draft.items.length <= 1) return;
    setDraft((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== itemId),
    }));
  };

  const handleNewQuote = () => {
    const nextDraft = createUiEmptyQuoteDraft(
      getNextQuoteNumber(quotes),
      unit,
      String(businessSettings.defaultTaxRate)
    );
    if (businessSettings.defaultLaborRate > 0) {
      nextDraft.items[0].laborRate = String(businessSettings.defaultLaborRate);
    }
    setDraft(nextDraft);
    setActiveItemId(nextDraft.items[0].id);
  };

  const handleSelectSavedClient = (clientId: string) => {
    if (!clientId) {
      setDraft((prev) => ({ ...prev, clientId: null }));
      return;
    }
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    setDraft((prev) => ({
      ...prev,
      clientId: client.id,
      clientName: client.company ? `${client.name} (${client.company})` : client.name,
      clientEmail: client.email,
      clientPhone: client.phone,
      clientTaxId: client.taxId,
      clientDiscountPct: String(client.defaultDiscountPct),
    }));
  };

  const handleSaveClientQuick = () => {
    if (entitlements.maxClients !== null && clients.length >= entitlements.maxClients) {
      showToast(t('paywall_clients_limit'), 'info');
      setIsBillingModalOpen(true);
      return;
    }
    const name = draft.clientName.trim();
    if (!name) return;
    const newClient: ClientRecord = {
      id: createId('cli'),
      name,
      company: '',
      taxId: draft.clientTaxId.trim(),
      email: draft.clientEmail.trim(),
      phone: draft.clientPhone.trim(),
      address: '',
      tier: 'retail',
      defaultDiscountPct: Math.min(100, parseNonNegative(draft.clientDiscountPct)),
      notes: '',
      createdAt: new Date().toISOString(),
    };
    setClients((prev) => [newClient, ...prev]);
    setDraft((prev) => ({ ...prev, clientId: newClient.id }));
    if (isCloudSyncEnabled && cloudWorkspace) {
      void runCloudSync(() => upsertClientInCloud(cloudWorkspace.id, cloudWorkspace.teamId, newClient));
    }
    showToast(t('toast_client_saved'), 'success');
  };

  const handleCreateQuoteForClient = (client: ClientRecord) => {
    const nextDraft = createUiEmptyQuoteDraft(
      getNextQuoteNumber(quotes),
      unit,
      String(businessSettings.defaultTaxRate)
    );
    nextDraft.clientId = client.id;
    nextDraft.clientName = client.company ? `${client.name} (${client.company})` : client.name;
    nextDraft.clientEmail = client.email;
    nextDraft.clientPhone = client.phone;
    nextDraft.clientTaxId = client.taxId;
    nextDraft.clientDiscountPct = String(client.defaultDiscountPct);
    if (businessSettings.defaultLaborRate > 0) {
      nextDraft.items[0].laborRate = String(businessSettings.defaultLaborRate);
    }
    setDraft(nextDraft);
    setActiveItemId(nextDraft.items[0].id);
    setActiveTab('quote');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApplyMinimumOrder = () => {
    if (businessSettings.minimumOrderPrice <= 0) return;
    const discountPct = Math.min(99.9, parseNonNegative(draft.clientDiscountPct));
    const targetGross = businessSettings.minimumOrderPrice / (1 - discountPct / 100);
    const currentGross = quoteResult.grossSalePrice;

    setDraft((prev) => {
      if (currentGross <= 0) {
        const first = prev.items[0];
        const qty = Math.max(1, Number.parseInt(first.piecesSold, 10) || 1);
        return {
          ...prev,
          items: prev.items.map((item, idx) =>
            idx === 0
              ? {
                  ...item,
                  priceSource: 'total',
                  salePrice: targetGross.toFixed(2),
                  unitSalePrice: (targetGross / qty).toFixed(2),
                }
              : item
          ),
        };
      }
      const scale = targetGross / currentGross;
      return {
        ...prev,
        items: prev.items.map((item, idx) => {
          const itemCalc = quoteResult.items[idx];
          const newTotal = (itemCalc?.pricing.totalSalePrice ?? 0) * scale;
          const qty = Math.max(1, itemCalc?.piecesSold ?? 1);
          return {
            ...item,
            priceSource: 'total',
            salePrice: newTotal.toFixed(2),
            unitSalePrice: (newTotal / qty).toFixed(2),
          };
        }),
      };
    });
  };

  const handleSaveQuote = (asNew = false) => {
    const hasNameOrClient =
      Boolean(draft.clientName.trim()) || draft.items.some((item) => Boolean(item.name.trim()));
    const hasValue = quoteResult.totalCost > 0 || quoteResult.totalSalePrice > 0;

    if (!hasNameOrClient || !hasValue) {
      showToast(t('toast_validation_quote'), 'error');
      return;
    }

    const saveQuoteRecord = (forceNew: boolean): SavedQuote | null => {
      const now = new Date().toISOString();
      const isUpdatingExisting = Boolean(draft.id) && !forceNew;
      if (!isUpdatingExisting && !canCreateQuote(entitlements, quotes)) {
        showToast(t('paywall_quotes_limit'), 'info');
        setIsBillingModalOpen(true);
        return null;
      }

      const targetId = isUpdatingExisting ? (draft.id as string) : createId('quote');
      const quoteNumber = forceNew
        ? getNextQuoteNumber(quotes)
        : draft.quoteNumber.trim() || getNextQuoteNumber(quotes);

      const savedDraft: QuoteDraft = {
        ...draft,
        id: targetId,
        quoteNumber,
        items: draft.items.map((item) => ({
          ...item,
          finishings: (item.finishings ?? []).map((f) => ({ ...f })),
          extras: item.extras.map((ex) => ({ ...ex })),
        })),
      };

      const existing = isUpdatingExisting ? quotes.find((q) => q.id === targetId) : undefined;
      const savedQuote: SavedQuote = {
        id: targetId,
        quoteNumber,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        validUntil: savedDraft.validUntil,
        status: savedDraft.status,
        currency,
        draft: savedDraft,
        snapshot: quoteResult,
        publicToken: existing?.publicToken ?? null,
        approvedAt: existing?.approvedAt ?? null,
        approvedByName: existing?.approvedByName ?? null,
        clientComment: existing?.clientComment ?? null,
        accountingSyncedAt: existing?.accountingSyncedAt ?? null,
        accountingSyncStatus: existing?.accountingSyncStatus ?? null,
        accountingLastError: existing?.accountingLastError ?? null,
      };

      if (isUpdatingExisting) {
        setQuotes((prev) => prev.map((q) => (q.id === targetId ? savedQuote : q)));
        setDraft(savedDraft);
      } else {
        setQuotes((prev) => [savedQuote, ...prev]);
        setDraft(savedDraft);
      }

      if (isCloudSyncEnabled && cloudWorkspace) {
        void runCloudSync(() => upsertQuoteInCloud(cloudWorkspace.id, cloudWorkspace.teamId, savedQuote));
      }

      return savedQuote;
    };

    const isUpdating = Boolean(draft.id) && !asNew;
    const saved = saveQuoteRecord(asNew);
    if (!saved) return;

    showToast(isUpdating ? t('toast_quote_updated') : t('toast_quote_saved'), 'success');
  };

  const handlePublishPublicQuote = async (
    opts?: { silent?: boolean }
  ): Promise<string | null> => {
    const silent = Boolean(opts?.silent);
    if (!entitlements.publicPortal) {
      if (silent) return null;
      showToast(t('paywall_cloud_feature_locked'), 'info');
      setIsBillingModalOpen(true);
      return null;
    }

    let targetQuote = draft.id ? quotes.find((q) => q.id === draft.id) : undefined;
    if (!targetQuote) {
      const hasNameOrClient =
        Boolean(draft.clientName.trim()) || draft.items.some((item) => Boolean(item.name.trim()));
      const hasValue = quoteResult.totalCost > 0 || quoteResult.totalSalePrice > 0;
      if (silent) {
        if (!hasValue) return null;
      } else if (!hasNameOrClient || !hasValue) {
        showToast(t('toast_validation_quote'), 'error');
        return null;
      }
      const now = new Date().toISOString();
      const targetId = createId('quote');
      const quoteNumber = draft.quoteNumber.trim() || getNextQuoteNumber(quotes);
      const savedDraft: QuoteDraft = {
        ...draft,
        id: targetId,
        quoteNumber,
        items: draft.items.map((item) => ({
          ...item,
          finishings: (item.finishings ?? []).map((f) => ({ ...f })),
          extras: item.extras.map((ex) => ({ ...ex })),
        })),
      };
      const newQuote: SavedQuote = {
        id: targetId,
        quoteNumber,
        createdAt: now,
        updatedAt: now,
        validUntil: savedDraft.validUntil,
        status: savedDraft.status,
        currency,
        draft: savedDraft,
        snapshot: quoteResult,
        publicToken: generatePublicToken(),
        approvedAt: null,
        approvedByName: null,
      };
      if (!canCreateQuote(entitlements, quotes)) {
        if (silent) return null;
        showToast(t('paywall_quotes_limit'), 'info');
        setIsBillingModalOpen(true);
        return null;
      }
      setQuotes((prev) => [newQuote, ...prev]);
      setDraft(savedDraft);
      targetQuote = newQuote;
    }

    const token = targetQuote.publicToken || generatePublicToken();
    const record = buildPublicQuoteRecord({
      token,
      workspaceId: effectiveWorkspace.id,
      quoteId: targetQuote.id,
      draft: draft.id === targetQuote.id ? draft : targetQuote.draft,
      result: draft.id === targetQuote.id ? quoteResult : targetQuote.snapshot,
      companyProfile,
      currency,
      lang,
      whiteLabelAllowed: entitlements.whiteLabelPdf,
      existingDecision:
        targetQuote.status === 'approved'
          ? 'approved'
          : targetQuote.status === 'rejected'
          ? 'rejected'
          : 'pending',
      existingDecidedAt: targetQuote.approvedAt ?? null,
      existingApprovedByName: targetQuote.approvedByName ?? null,
      existingClientComment: targetQuote.clientComment ?? null,
    });

    try {
      await publishPublicQuote(
        record,
        isCloudSyncEnabled && cloudWorkspace ? cloudWorkspace.teamId : undefined
      );
    } catch (err) {
      if (silent) return null;
      throw err;
    }

    const updatedSavedQuote: SavedQuote = {
      ...targetQuote,
      publicToken: record.token,
      draft: { ...(draft.id === targetQuote.id ? draft : targetQuote.draft), id: targetQuote.id },
      snapshot: draft.id === targetQuote.id ? quoteResult : targetQuote.snapshot,
    };
    setQuotes((prev) => prev.map((q) => (q.id === updatedSavedQuote.id ? updatedSavedQuote : q)));

    if (isCloudSyncEnabled && cloudWorkspace) {
      void runCloudSync(() =>
        upsertQuoteInCloud(cloudWorkspace.id, cloudWorkspace.teamId, updatedSavedQuote)
      );
    }

    const path = `/q/${record.token}`;
    if (silent) return path;
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard?.writeText(fullUrl);
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts
    }
    showToast(t('public_portal_copied'), 'success');
    return path;
  };

  const currentPublicToken = draft.id
    ? quotes.find((q) => q.id === draft.id)?.publicToken ?? null
    : null;
  const currentPublicPath =
    entitlements.publicPortal && currentPublicToken ? `/q/${currentPublicToken}` : null;

  const quotesRef = useRef(quotes);
  quotesRef.current = quotes;
  const draftIdRef = useRef(draft.id);
  draftIdRef.current = draft.id;
  const langRef = useRef(lang);
  langRef.current = lang;
  const tRef = useRef(t);
  tRef.current = t;
  const pushNotifyRef = useRef(pushNotifications.notify);
  pushNotifyRef.current = pushNotifications.notify;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const notifyQuoteDecision = useCallback(
    (
      quote: Pick<SavedQuote, 'id' | 'quoteNumber' | 'currency' | 'draft' | 'snapshot'>,
      decision: 'approved' | 'rejected',
      approverName?: string | null,
      clientComment?: string | null
    ) => {
      const translate = tRef.current;
      const clientLabel =
        approverName?.trim() || quote.draft.clientName.trim() || translate('default_client_label');
      const totalFormatted = formatCurrencyEngine(
        quote.snapshot.totalPriceWithTax,
        quote.currency,
        langRef.current
      );
      const titleKey =
        decision === 'approved'
          ? 'notifications_quote_approved_title'
          : 'notifications_quote_rejected_title';
      const title = translate(titleKey, { quoteNumber: quote.quoteNumber });
      const body = translate('notifications_quote_decision_body', {
        client: clientLabel,
        total: totalFormatted,
      });

      pushNotifyRef.current({
        type: decision === 'approved' ? 'quote_approved' : 'quote_rejected',
        title,
        body,
        quoteId: quote.id,
        quoteNumber: quote.quoteNumber,
        clientName: clientLabel,
        clientComment: clientComment ?? null,
        url: '/app',
      });
      showToastRef.current(title, decision === 'approved' ? 'success' : 'info');
    },
    []
  );

  const handlePublicQuoteDecisionSync = (updated: PublicQuoteRecord) => {
    const nextStatus: QuoteStatus =
      updated.decision === 'approved' ? 'approved' : updated.decision === 'rejected' ? 'rejected' : 'sent';
    const existing = quotesRef.current.find(
      (q) => (updated.quoteId && q.id === updated.quoteId) || (updated.token && q.publicToken === updated.token)
    );

    if (existing) {
      const syncedQuote: SavedQuote = {
        ...existing,
        status: nextStatus,
        updatedAt: updated.decidedAt ?? new Date().toISOString(),
        publicToken: updated.token,
        approvedAt: updated.decidedAt,
        approvedByName: updated.approvedByName,
        clientComment: updated.clientComment ?? null,
        draft: { ...existing.draft, status: nextStatus },
      };

      setQuotes((prev) => prev.map((q) => (q.id === existing.id ? syncedQuote : q)));

      if (draft.id === existing.id || (updated.quoteId && draft.id === updated.quoteId)) {
        setDraft((prev) => ({ ...prev, status: nextStatus }));
      }

      if (updated.decision === 'approved' || updated.decision === 'rejected') {
        notifyQuoteDecision(existing, updated.decision, updated.approvedByName, updated.clientComment);
      }

      if (isCloudSyncEnabled && cloudWorkspace) {
        void runCloudSync(() => upsertQuoteInCloud(cloudWorkspace.id, cloudWorkspace.teamId, syncedQuote));
      }
    } else if (updated.quoteId && draft.id === updated.quoteId) {
      setDraft((prev) => ({ ...prev, status: nextStatus }));
    }
  };

  // Cross-tab detection when a public quote is approved/rejected in another browser tab
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== 'pcp_v4_public_quotes' || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as Record<string, PublicQuoteRecord>;
        if (!parsed || typeof parsed !== 'object') return;
        const currentQuotes = quotesRef.current;

        for (const rec of Object.values(parsed)) {
          if (!rec || (rec.decision !== 'approved' && rec.decision !== 'rejected')) continue;
          const match = currentQuotes.find(
            (q) => (rec.quoteId && q.id === rec.quoteId) || (rec.token && q.publicToken === rec.token)
          );
          if (!match) continue;
          if (match.status === rec.decision && match.approvedAt === rec.decidedAt) continue;

          const nextStatus: QuoteStatus = rec.decision;
          setQuotes((prev) =>
            prev.map((q) =>
              q.id === match.id
                ? {
                    ...q,
                    status: nextStatus,
                    updatedAt: rec.decidedAt ?? new Date().toISOString(),
                    publicToken: rec.token,
                    approvedAt: rec.decidedAt,
                    approvedByName: rec.approvedByName,
                    clientComment: rec.clientComment ?? null,
                    draft: { ...q.draft, status: nextStatus },
                  }
                : q
            )
          );
          if (draftIdRef.current === match.id) {
            setDraft((prev) => ({ ...prev, status: nextStatus }));
          }
          notifyQuoteDecision(match, rec.decision, rec.approvedByName, rec.clientComment);
        }
      } catch {
        // Ignore malformed storage payloads
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [notifyQuoteDecision, setQuotes]);

  // Appwrite Realtime detection for remote quote approvals/rejections
  useEffect(() => {
    if (!isCloudSyncEnabled || !cloudWorkspace) return;
    const services = getAppwriteServices();
    if (!services) return;

    const channel = `databases.${APPWRITE_CONFIG.databaseId}.collections.${APPWRITE_CONFIG.collections.quotes}.documents`;
    let unsubscribe: (() => void) | null = null;
    try {
      unsubscribe = services.client.subscribe<{
        workspaceId?: string;
        payloadJson?: string;
      }>(channel, (event) => {
        const doc = event.payload;
        if (!doc || doc.workspaceId !== cloudWorkspace.id || !doc.payloadJson) return;
        try {
          const remoteQuote = JSON.parse(doc.payloadJson) as SavedQuote;
          if (!remoteQuote || !remoteQuote.id) return;
          const prevQuote = quotesRef.current.find((q) => q.id === remoteQuote.id);
          const statusChanged = prevQuote
            ? prevQuote.status !== remoteQuote.status
            : false;

          setQuotes((prev) => {
            const exists = prev.some((q) => q.id === remoteQuote.id);
            if (!exists) return [remoteQuote, ...prev];
            return prev.map((q) => (q.id === remoteQuote.id ? remoteQuote : q));
          });

          if (draftIdRef.current === remoteQuote.id && statusChanged) {
            setDraft((prev) => ({ ...prev, status: remoteQuote.status }));
          }

          if (
            statusChanged &&
            (remoteQuote.status === 'approved' || remoteQuote.status === 'rejected')
          ) {
            notifyQuoteDecision(
              remoteQuote,
              remoteQuote.status,
              remoteQuote.approvedByName,
              remoteQuote.clientComment
            );
          }
        } catch {
          // Ignore malformed realtime payloads
        }
      });
    } catch {
      // Ignore realtime connection issues when offline
    }

    return () => {
      try {
        unsubscribe?.();
      } catch {
        // Ignore teardown errors
      }
    };
  }, [isCloudSyncEnabled, cloudWorkspace, notifyQuoteDecision, setQuotes]);

  const checkMissingMaterials = (targetDraft: QuoteDraft): boolean => {
    for (const item of targetDraft.items) {
      if (item.substrateType === 'roll' && item.vinilId && !materials.vinil.some((m) => m.id === item.vinilId)) {
        return true;
      }
      if (
        item.substrateType === 'sheet' &&
        item.sheetId &&
        !(materials.chapas ?? []).some((m) => m.id === item.sheetId)
      ) {
        return true;
      }
      if (item.laminationId && !materials.laminacao.some((m) => m.id === item.laminationId)) return true;
      if (item.inkId && !materials.tinta.some((m) => m.id === item.inkId)) return true;
      if (item.machineId && !machines.some((m) => m.id === item.machineId)) return true;
      if (item.cutterMachineId && !machines.some((m) => m.id === item.cutterMachineId)) return true;
      for (const fin of item.finishings ?? []) {
        if (fin.finishingId && !(materials.acabamentos ?? []).some((f) => f.id === fin.finishingId)) {
          return true;
        }
      }
      for (const ex of item.extras) {
        if (ex.materialId && !materials.extras.some((m) => m.id === ex.materialId)) return true;
      }
      if (item.shippingId && !logistics.shipping.some((s) => s.id === item.shippingId)) return true;
      if (item.packagingId && !logistics.packaging.some((p) => p.id === item.packagingId)) return true;
    }
    return false;
  };

  const handleLoadQuote = (quote: SavedQuote) => {
    const normalized = normalizeQuoteDraft({
      ...quote.draft,
      id: quote.id,
    });
    setDraft(normalized);
    setActiveItemId(normalized.items[0].id);
    setActiveTab('quote');

    if (checkMissingMaterials(normalized)) {
      showToast(t('toast_missing_materials_warning'), 'warning');
    } else {
      showToast(t('toast_quote_loaded'), 'success');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateQuote = (quote: SavedQuote) => {
    const normalized = normalizeQuoteDraft({
      ...quote.draft,
      id: null,
      quoteNumber: getNextQuoteNumber(quotes),
      status: 'draft',
    });
    normalized.items = normalized.items.map((it) => ({ ...it, id: createId('item') }));
    setDraft(normalized);
    setActiveItemId(normalized.items[0].id);
    setActiveTab('quote');
    showToast(t('toast_quote_duplicated'), 'info');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteQuote = (id: string) => {
    requestConfirm(
      t('confirm_delete_quote'),
      () => {
        setQuotes((prev) => prev.filter((q) => q.id !== id));
        if (draft.id === id) {
          setDraft((prev) => ({ ...prev, id: null }));
        }
        if (isCloudSyncEnabled && cloudWorkspace) {
          void runCloudSync(() => deleteQuoteInCloud(cloudWorkspace.id, id));
        }
        showToast(t('toast_quote_deleted'), 'success');
      },
      true
    );
  };

  const appendAccountingLog = useCallback(
    (entry: AccountingSyncLogEntry) => {
      setAccountingSyncLogs((prev) => [entry, ...prev].slice(0, 50));
    },
    [setAccountingSyncLogs]
  );

  const handleSyncQuoteToAccounting = useCallback(
    async (
      quote: SavedQuote,
      event: 'quote.approved' | 'quote.manual_sync' = 'quote.manual_sync'
    ) => {
      if (!entitlements.csvAndShare) {
        showToast(t('paywall_feature_locked'), 'info');
        setIsBillingModalOpen(true);
        return;
      }

      if (!accountingBridgeConfig.enabled || !accountingBridgeConfig.webhookUrl.trim()) {
        showToast(t('accounting_not_configured_toast'), 'info');
        setIsAccountingModalOpen(true);
        return;
      }

      setSyncingAccountingQuoteId(quote.id);
      try {
        const payload = buildAccountingWebhookPayload({
          quote,
          companyProfile,
          event,
          providerPreset: accountingBridgeConfig.providerPreset,
          includeInternalNotes: accountingBridgeConfig.includeInternalNotes,
        });

        const res = await dispatchAccountingWebhook({
          config: accountingBridgeConfig,
          payload,
          functionUrl: APPWRITE_CONFIG.accountingBridgeFunctionUrl,
        });

        const nowIso = new Date().toISOString();
        const baseQuote = quotesRef.current.find((q) => q.id === quote.id) ?? quote;
        const updatedTarget: SavedQuote = {
          ...baseQuote,
          accountingSyncedAt: res.ok ? nowIso : baseQuote.accountingSyncedAt ?? null,
          accountingSyncStatus: res.ok ? 'synced' : 'error',
          accountingLastError: res.ok ? null : res.message,
          updatedAt: nowIso,
        };
        setQuotes((prev) => prev.map((q) => (q.id === quote.id ? updatedTarget : q)));

        if (isCloudSyncEnabled && cloudWorkspace) {
          void runCloudSync(() => upsertQuoteInCloud(cloudWorkspace.id, cloudWorkspace.teamId, updatedTarget));
        }

        appendAccountingLog({
          id: createId('acclog'),
          quoteId: quote.id,
          quoteNumber: quote.quoteNumber,
          event,
          providerPreset: accountingBridgeConfig.providerPreset,
          status: res.ok ? 'synced' : 'error',
          httpStatus: res.httpStatus,
          message: res.message,
          timestamp: nowIso,
        });

        if (res.ok) {
          showToast(t('accounting_sync_success_toast', { quoteNumber: quote.quoteNumber }), 'success');
        } else {
          const errLabel =
            res.message === 'auth_required' ? t('accounting_proxy_auth_required') : res.message;
          showToast(t('accounting_sync_error_toast', { error: errLabel }), 'error');
        }
      } finally {
        setSyncingAccountingQuoteId(null);
      }
    },
    [
      accountingBridgeConfig,
      appendAccountingLog,
      cloudWorkspace,
      companyProfile,
      entitlements.csvAndShare,
      isCloudSyncEnabled,
      runCloudSync,
      setQuotes,
      showToast,
      t,
    ]
  );

  const handleQuoteStatusChange = (id: string, status: QuoteStatus) => {
    const existing = quotesRef.current.find((q) => q.id === id);
    if (!existing) return;
    const updatedQuote: SavedQuote = {
      ...existing,
      status,
      updatedAt: new Date().toISOString(),
      draft: { ...existing.draft, status },
    };
    setQuotes((prev) => prev.map((q) => (q.id === id ? updatedQuote : q)));
    if (draft.id === id) {
      setDraft((prev) => ({ ...prev, status }));
    }
    if (isCloudSyncEnabled && cloudWorkspace) {
      void runCloudSync(() => upsertQuoteInCloud(cloudWorkspace.id, cloudWorkspace.teamId, updatedQuote));
    }
    if (
      status === 'approved' &&
      accountingBridgeConfig.enabled &&
      accountingBridgeConfig.autoSyncOnApproved &&
      accountingBridgeConfig.webhookUrl.trim()
    ) {
      void handleSyncQuoteToAccounting(updatedQuote, 'quote.approved');
    }
  };

  const handleClearHistory = () => {
    requestConfirm(
      t('confirm_clear_history'),
      () => {
        setQuotes([]);
        if (draft.id) {
          setDraft((prev) => ({ ...prev, id: null }));
        }
        if (isCloudSyncEnabled && cloudWorkspace) {
          void runCloudSync(() => clearAllQuotesInCloud(cloudWorkspace.id));
        }
        showToast(t('toast_history_cleared'), 'success');
      },
      true
    );
  };

  const handleBackupExport = () => {
    const payload: BackupPayloadV2 = {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      preferences: { lang, unit, currency, theme },
      companyProfile,
      materials,
      logistics,
      machines,
      businessSettings,
      clients,
      quotes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `printcost_pro_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(t('toast_backup_exported'), 'success');
  };

  const handleRestoreFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onerror = () => showToast(t('toast_backup_invalid'), 'error');
    reader.onload = (e) => {
      const raw = typeof e.target?.result === 'string' ? e.target.result : '';
      const parsed = parseAndMigrateBackup(raw);
      if (!parsed.ok) {
        showToast(t('toast_backup_invalid'), 'error');
        return;
      }

      requestConfirm(t('confirm_restore_backup'), () => {
        const { payload, migratedFromLegacy } = parsed;
        setMaterials(payload.materials);
        setLogistics(payload.logistics);
        setMachines(payload.machines);
        setBusinessSettings(payload.businessSettings);
        setClients(payload.clients);
        setCompanyProfile(payload.companyProfile);
        setQuotes(payload.quotes);
        if (!migratedFromLegacy) {
          setLang(payload.preferences.lang);
          setUnit(payload.preferences.unit);
          setCurrency(payload.preferences.currency);
          setTheme(payload.preferences.theme);
        }
        if (isCloudSyncEnabled && cloudWorkspace) {
          void runCloudSync(async () => {
            await clearAllQuotesInCloud(cloudWorkspace.id);
            await migrateLocalDataToCloud(cloudWorkspace.id, cloudWorkspace.teamId, {
              companyProfile: payload.companyProfile,
              businessSettings: payload.businessSettings,
              preferences: payload.preferences,
              materials: payload.materials,
              logistics: payload.logistics,
              machines: payload.machines,
              clients: payload.clients,
              quotes: payload.quotes,
            });
          });
        }
        const fresh = createUiEmptyQuoteDraft(
          getNextQuoteNumber(payload.quotes),
          migratedFromLegacy ? unit : payload.preferences.unit,
          String(payload.businessSettings.defaultTaxRate)
        );
        setDraft(fresh);
        setActiveItemId(fresh.items[0].id);
        showToast(
          migratedFromLegacy ? t('toast_backup_migrated') : t('toast_backup_restored'),
          'success'
        );
      });
    };
    reader.readAsText(file);
  };

  const handleUpdateMaterialCategory = <K extends MaterialType>(
    type: K,
    newMaterials: MaterialsCatalog[K]
  ) => {
    setMaterials((prev) => ({ ...prev, [type]: newMaterials }));
  };

  const handleUpdateLogisticsCategory = <K extends ShippingType>(
    type: K,
    newOptions: LogisticsCatalog[K]
  ) => {
    setLogistics((prev) => ({ ...prev, [type]: newOptions }));
  };

  const handleRequestLoadDemo = () => {
    requestConfirm(t('confirm_load_demo'), () => {
      const demoMat = createDefaultMaterials();
      const demoLog = createDefaultLogistics();
      const demoMachines = createDefaultMachines();
      const mergeUnique = <T extends { id: string }>(existing: T[], incoming: T[]): T[] => {
        const ids = new Set(existing.map((e) => e.id));
        return [...existing, ...incoming.filter((item) => !ids.has(item.id))];
      };
      setMaterials((prev) => ({
        vinil: mergeUnique(prev.vinil, demoMat.vinil),
        chapas: mergeUnique(prev.chapas ?? [], demoMat.chapas),
        laminacao: mergeUnique(prev.laminacao, demoMat.laminacao),
        tinta: mergeUnique(prev.tinta, demoMat.tinta),
        acabamentos: mergeUnique(prev.acabamentos ?? [], demoMat.acabamentos),
        extras: mergeUnique(prev.extras, demoMat.extras),
      }));
      setLogistics((prev) => ({
        shipping: mergeUnique(prev.shipping, demoLog.shipping),
        packaging: mergeUnique(prev.packaging, demoLog.packaging),
      }));
      setMachines((prev) => mergeUnique(prev, demoMachines));
      showToast(t('toast_demo_loaded'), 'success');
    });
  };

  const hasCompanyProfile = Boolean(
    companyProfile.name.trim() || companyProfile.logoDataUrl.trim() || companyProfile.taxId.trim()
  );

  const pageFallback = (
    <div
      role="status"
      aria-busy="true"
      className="min-h-screen flex items-center justify-center gap-2 bg-slate-50 dark:bg-slate-950 text-sm text-slate-500 dark:text-slate-400"
    >
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      <span>{t('loading_label')}</span>
    </div>
  );

  if (route === '/' || route === '/pricing') {
    return (
      <ErrorBoundary t={t}>
        <Suspense fallback={pageFallback}>
          <LandingPage
            lang={lang}
            setLang={handleLangChange}
            currency={currency}
            onCurrencyChange={handleCurrencyChange}
            theme={theme}
            toggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            t={t}
            navigate={navigate}
            isAuthenticated={Boolean(user)}
            initialSection={route === '/pricing' ? 'pricing' : null}
            onOpenSupport={() => setIsSupportModalOpen(true)}
            onShowToast={showToast}
          />
          {isSupportModalOpen && (
            <SupportModal
              isOpen={isSupportModalOpen}
              onClose={() => setIsSupportModalOpen(false)}
              lang={lang}
              currency={currency}
              unit={unit}
              plan={entitlements.effectivePlan}
              syncStatus={syncStatus}
              user={user}
              workspaceId={cloudWorkspace?.id ?? null}
              companyProfile={companyProfile}
              t={t}
              showToast={showToast}
            />
          )}
          {isWhatsNewModalOpen && (
            <WhatsNewModal
              isOpen={isWhatsNewModalOpen}
              onClose={() => setIsWhatsNewModalOpen(false)}
              isInstalled={pwa.isInstalled}
              canInstallPrompt={pwa.canInstallPrompt}
              isIosInstallable={pwa.isIosInstallable}
              updateAvailable={pwa.updateAvailable}
              checkingUpdate={pwa.checkingUpdate}
              onInstall={pwa.promptInstall}
              onCheckForUpdates={pwa.checkForUpdates}
              onApplyUpdate={pwa.applyUpdate}
              onMarkSeen={pwa.markChangelogSeen}
              t={t}
              showToast={showToast}
            />
          )}
        </Suspense>
        <PwaBanner
          isInstalled={pwa.isInstalled}
          canInstallPrompt={pwa.canInstallPrompt}
          isIosInstallable={pwa.isIosInstallable}
          installBannerDismissed={pwa.installBannerDismissed}
          updateAvailable={pwa.updateAvailable}
          onDismissInstall={pwa.dismissInstallBanner}
          onInstall={() => {
            void handleInstallPwaFromUi();
          }}
          onApplyUpdate={pwa.applyUpdate}
          onOpenWhatsNew={() => setIsWhatsNewModalOpen(true)}
          t={t}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} closeLabel={t('close_label')} />
      </ErrorBoundary>
    );
  }

  if (route === '/login' || route === '/register' || route === '/reset-password') {
    return (
      <ErrorBoundary t={t}>
        <Suspense fallback={pageFallback}>
          <AuthView
            mode={
              route === '/register'
                ? 'register'
                : route === '/reset-password'
                ? 'reset'
                : 'login'
            }
            lang={lang}
            setLang={setLang}
            theme={theme}
            toggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            t={t}
            navigate={navigate}
            onAuthSuccess={hydrateCloudSession}
            onContinueLocalDemo={() => {
              setSyncStatus('local');
              navigate('/app');
            }}
            showToast={showToast}
          />
        </Suspense>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} closeLabel={t('close_label')} />
      </ErrorBoundary>
    );
  }

  if (route === '/privacy' || route === '/terms') {
    return (
      <ErrorBoundary t={t}>
        <Suspense fallback={pageFallback}>
          <LegalPages
            page={route === '/terms' ? 'terms' : 'privacy'}
            lang={lang}
            setLang={setLang}
            theme={theme}
            toggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            t={t}
            navigate={navigate}
          />
        </Suspense>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} closeLabel={t('close_label')} />
      </ErrorBoundary>
    );
  }

  if (route === '/q') {
    return (
      <ErrorBoundary t={t}>
        <Suspense fallback={pageFallback}>
          <PublicQuoteView
            token={routeParam}
            lang={lang}
            setLang={setLang}
            theme={theme}
            toggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            t={t}
            navigate={navigate}
            onDecisionApplied={handlePublicQuoteDecisionSync}
            showToast={showToast}
          />
        </Suspense>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} closeLabel={t('close_label')} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary t={t}>
      <div className="min-h-screen flex flex-col transition-colors duration-200">
        <input
          type="file"
          ref={restoreInputRef}
          onChange={handleRestoreFileChange}
          accept=".json,application/json"
          className="hidden"
        />

        <div className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-12">
          <Header
            lang={lang}
            setLang={handleLangChange}
            unit={unit}
            setUnit={handleUnitChange}
            currency={currency}
            onCurrencyChange={handleCurrencyChange}
            t={t}
            onBackup={handleBackupExport}
            onRestoreClick={() => restoreInputRef.current?.click()}
            onOpenCompanyProfile={() => setIsCompanyModalOpen(true)}
            onOpenMachinesSettings={handleOpenMachinesSettings}
            onOpenAccountingBridge={() => {
              if (!entitlements.csvAndShare) {
                showToast(t('paywall_feature_locked'), 'info');
                setIsBillingModalOpen(true);
                return;
              }
              setIsAccountingModalOpen(true);
            }}
            hasAccountingBridge={
              accountingBridgeConfig.enabled && Boolean(accountingBridgeConfig.webhookUrl.trim())
            }
            hasCompanyProfile={hasCompanyProfile}
            theme={theme}
            toggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            syncStatus={syncStatus}
            hasActiveLocalLicense={hasActiveLocalLicense}
            entitlements={entitlements}
            onOpenBilling={() => setIsBillingModalOpen(true)}
            onOpenTeam={() => setIsTeamModalOpen(true)}
            onOpenSupport={() => setIsSupportModalOpen(true)}
            onOpenWhatsNew={() => setIsWhatsNewModalOpen(true)}
            onInstallPwa={() => {
              void handleInstallPwaFromUi();
            }}
            isPwaInstalled={pwa.isInstalled}
            hasPwaUpdate={pwa.updateAvailable}
            hasUnseenChangelog={pwa.hasUnseenChangelog}
            notificationCenterSlot={
              <NotificationCenter
                notifications={pushNotifications.notifications}
                unreadCount={pushNotifications.unreadCount}
                permission={pushNotifications.permission}
                enabled={pushNotifications.enabled}
                busy={pushNotifications.busy}
                lang={lang}
                t={t}
                onEnablePush={() => {
                  const ctx =
                    isCloudSyncEnabled && cloudWorkspace && user
                      ? {
                          workspaceId: cloudWorkspace.id,
                          userId: user.id,
                          teamId: cloudWorkspace.teamId,
                        }
                      : undefined;
                  void pushNotifications.enablePush(ctx).then((perm) => {
                    if (perm === 'granted') {
                      showToast(t('toast_push_enabled'), 'success');
                    } else if (perm === 'denied') {
                      showToast(t('toast_push_denied'), 'error');
                    }
                  });
                }}
                onDisablePush={() => {
                  void pushNotifications
                    .disablePush(isCloudSyncEnabled && cloudWorkspace ? cloudWorkspace.id : undefined)
                    .then(() => {
                      showToast(t('toast_push_disabled'), 'info');
                    });
                }}
                onSendTest={() => {
                  void pushNotifications.sendTestNotification(
                    t('notifications_test_title'),
                    t('notifications_test_body')
                  );
                }}
                onMarkAsRead={pushNotifications.markAsRead}
                onMarkAllAsRead={pushNotifications.markAllAsRead}
                onClearAll={pushNotifications.clearNotifications}
                onSelectQuote={(quoteId) => {
                  const target = quotesRef.current.find((q) => q.id === quoteId);
                  if (target) {
                    handleLoadQuote(target);
                  } else {
                    setActiveTab('history');
                  }
                }}
              />
            }
            user={user}
            onLogout={handleLogout}
            onNavigate={navigate}
          />

          {isCloudSyncEnabled && showMigrateBanner && (
            <div className="mb-5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[var(--text-primary)]">
                <CloudUpload className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{t('migrate_local_banner')}</span>
              </div>
              <button
                type="button"
                onClick={handleMigrateToCloud}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
              >
                {t('migrate_local_btn')}
              </button>
            </div>
          )}

          <NavTabs
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            quotesCount={quotes.length}
            clientsCount={clients.length}
            analyticsLocked={!entitlements.analyticsDashboard}
            t={t}
          />

          {activeTab === 'quote' && (
            <>
              <main className="grid grid-cols-1 lg:grid-cols-3 gap-7 items-start">
                <div className="lg:col-span-2 space-y-6">
                  <QuoteItemsBar
                    items={draft.items}
                    itemResults={quoteResult.items}
                    activeItemId={activeItem.id}
                    onSelectItem={setActiveItemId}
                    onAddItem={handleAddItem}
                    onDuplicateItem={handleDuplicateItem}
                    onRemoveItem={handleRemoveItem}
                    formatCurrency={formatCurrency}
                    t={t}
                    renderActiveItem={() => (
                      <LineItemEditor
                        item={activeItem}
                        itemIndex={activeItemIndex}
                        calc={activeItemCalc}
                        quoteItems={draft.items.map((it, i) => ({
                          id: it.id,
                          label: it.name.trim() || `${t('item_default_name')} #${i + 1}`,
                        }))}
                        onSelectItem={setActiveItemId}
                        materials={materials}
                        logistics={logistics}
                        machines={machines}
                        businessSettings={businessSettings}
                        onChange={handleUpdateActiveItem}
                        onApplyTierToast={(qty) => showToast(t('tiers_applied_toast', { q: qty }), 'success')}
                        onOpenMaterialsModal={() => setIsMaterialsModalOpen(true)}
                        onOpenShippingModal={() => setIsShippingModalOpen(true)}
                        quantityTiersAllowed={entitlements.quantityTiers}
                        onUpgradeRequest={() => setIsBillingModalOpen(true)}
                        currencySymbol={curSymbol}
                        formatCurrency={formatCurrency}
                        t={t}
                        lang={lang}
                        onShowToast={showToast}
                      />
                    )}
                  />
                </div>

                <div className="lg:col-span-1 lg:sticky lg:top-6 lg:self-start lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:pr-1">
                  <FinancialSidebar
                    draft={draft}
                    result={quoteResult}
                    clients={clients}
                    onSelectSavedClient={handleSelectSavedClient}
                    onSaveClientQuick={handleSaveClientQuick}
                    onApplyMinimumOrder={handleApplyMinimumOrder}
                    onUpdateDraft={setDraft}
                    onSaveQuote={handleSaveQuote}
                    onNewQuote={handleNewQuote}
                    formatCurrency={formatCurrency}
                    t={t}
                  />
                </div>
              </main>

              <section className="mt-10">
                <h2 className="text-lg font-bold text-[var(--text-primary)] mb-4 px-1">
                  {t('breakdown_section_title')}
                </h2>
                <Summary
                  draft={draft}
                  result={quoteResult}
                  companyProfile={companyProfile}
                  lang={lang}
                  currency={currency}
                  formatCurrency={formatCurrency}
                  entitlements={entitlements}
                  onOpenBilling={() => setIsBillingModalOpen(true)}
                  onOpenCompanyProfile={() => setIsCompanyModalOpen(true)}
                  onApplySuggestedPvp={() => {
                    setDraft((prev) => ({
                      ...prev,
                      items: prev.items.map((it) => ({ ...it, priceSource: 'margin' })),
                    }));
                  }}
                  onPublishPublicQuote={handlePublishPublicQuote}
                  existingPublicPath={currentPublicPath}
                  onOpenPublicUrl={(path) => navigate(path)}
                  t={t}
                  showToast={showToast}
                />
              </section>
            </>
          )}

          <Suspense
            fallback={
              <div
                role="status"
                aria-busy="true"
                className="py-12 flex items-center justify-center gap-2 text-sm text-[var(--text-muted)]"
              >
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{t('loading_label')}</span>
              </div>
            }
          >
            {activeTab === 'history' && (
              <HistoryTable
                quotes={quotes}
                companyProfile={companyProfile}
                whiteLabelAllowed={entitlements.whiteLabelPdf}
                productionPdfAllowed={entitlements.productionOrderPdf}
                onSyncToAccounting={(quote) => void handleSyncQuoteToAccounting(quote, 'quote.manual_sync')}
                accountingBridgeEnabled={
                  accountingBridgeConfig.enabled && Boolean(accountingBridgeConfig.webhookUrl.trim())
                }
                syncingQuoteId={syncingAccountingQuoteId}
                onLoadQuote={handleLoadQuote}
                onDuplicateQuote={handleDuplicateQuote}
                onDeleteQuote={handleDeleteQuote}
                onStatusChange={handleQuoteStatusChange}
                onClearHistory={handleClearHistory}
                canExportCsv={entitlements.csvAndShare}
                onUpgradeRequest={() => setIsBillingModalOpen(true)}
                onShowToast={showToast}
                lang={lang}
                t={t}
              />
            )}

            {activeTab === 'clients' && (
              <ClientsView
                clients={clients}
                setClients={setClients}
                quotes={quotes}
                onCreateQuoteForClient={handleCreateQuoteForClient}
                onLoadQuote={handleLoadQuote}
                onRequestConfirm={requestConfirm}
                maxClients={entitlements.maxClients}
                onUpgradeRequest={() => setIsBillingModalOpen(true)}
                onClientSaved={(client) => {
                  if (isCloudSyncEnabled && cloudWorkspace) {
                    void runCloudSync(() =>
                      upsertClientInCloud(cloudWorkspace.id, cloudWorkspace.teamId, client)
                    );
                  }
                }}
                onClientDeleted={(clientId) => {
                  if (isCloudSyncEnabled && cloudWorkspace) {
                    void runCloudSync(() => deleteClientInCloud(cloudWorkspace.id, clientId));
                  }
                }}
                lang={lang}
                currency={currency}
                t={t}
                showToast={showToast}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsDashboard quotes={quotes} currency={currency} lang={lang} t={t} />
            )}
          </Suspense>
        </div>

        <footer className="text-center px-6 py-6 text-[var(--text-muted)] text-xs border-t border-[var(--border-color)] bg-[var(--bg-tertiary)]/30">
          <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>© {new Date().getFullYear()} PrintCost Pro v{APP_VERSION} • {t('footer_rights')}</span>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <button type="button" onClick={() => setIsWhatsNewModalOpen(true)} className="hover:underline">
                {t('pwa_updates_menu_btn')}
              </button>
              <button type="button" onClick={() => setIsSupportModalOpen(true)} className="hover:underline">
                {t('support_menu_btn')}
              </button>
              <button type="button" onClick={() => navigate('/pricing')} className="hover:underline">
                {t('landing_nav_pricing')}
              </button>
              <button type="button" onClick={() => navigate('/privacy')} className="hover:underline">
                {t('legal_privacy_title')}
              </button>
              <button type="button" onClick={() => navigate('/terms')} className="hover:underline">
                {t('legal_terms_title')}
              </button>
            </div>
          </div>
        </footer>

        <Suspense fallback={null}>
          {isMaterialsModalOpen && (
            <MaterialsModal
              isOpen={isMaterialsModalOpen}
              onClose={() => setIsMaterialsModalOpen(false)}
              materials={materials}
              setMaterials={handleUpdateMaterialCategory}
              onRequestLoadDemo={handleRequestLoadDemo}
              onRequestConfirm={requestConfirm}
              t={t}
              unit={unit}
              currency={currency}
              showToast={showToast}
            />
          )}

          {isShippingModalOpen && (
            <ShippingModal
              isOpen={isShippingModalOpen}
              onClose={() => setIsShippingModalOpen(false)}
              logistics={logistics}
              setLogistics={handleUpdateLogisticsCategory}
              onRequestConfirm={requestConfirm}
              t={t}
              currency={currency}
              showToast={showToast}
            />
          )}

          {isMachinesModalOpen && (
            <MachinesSettingsModal
              isOpen={isMachinesModalOpen}
              onClose={() => setIsMachinesModalOpen(false)}
              machines={machines}
              setMachines={setMachines}
              inks={materials.tinta}
              businessSettings={businessSettings}
              setBusinessSettings={setBusinessSettings}
              onRequestConfirm={requestConfirm}
              t={t}
              currency={currency}
              showToast={showToast}
            />
          )}

          {isCompanyModalOpen && (
            <CompanyProfileModal
              isOpen={isCompanyModalOpen}
              onClose={() => setIsCompanyModalOpen(false)}
              profile={companyProfile}
              onSave={(nextProfile) => {
                setCompanyProfile(nextProfile);
                if (!nextProfile.logoDataUrl && typeof window !== 'undefined') {
                  const prevLogoId = window.localStorage.getItem('pcp_v4_cloud_logo_file_id');
                  if (prevLogoId) {
                    void deleteLogoFromAppwriteStorage(prevLogoId);
                    window.localStorage.removeItem('pcp_v4_cloud_logo_file_id');
                  }
                }
              }}
              onUploadLogoFile={
                isCloudSyncEnabled && cloudWorkspace
                  ? async (file) => {
                      const uploaded = await uploadLogoToAppwriteStorage(file, cloudWorkspace.teamId);
                      if (uploaded?.fileId && typeof window !== 'undefined') {
                        const prevLogoId = window.localStorage.getItem('pcp_v4_cloud_logo_file_id');
                        if (prevLogoId && prevLogoId !== uploaded.fileId) {
                          void deleteLogoFromAppwriteStorage(prevLogoId);
                        }
                        try {
                          window.localStorage.setItem('pcp_v4_cloud_logo_file_id', uploaded.fileId);
                        } catch {
                          // ignore
                        }
                      }
                      return uploaded?.viewUrl ?? null;
                    }
                  : undefined
              }
              t={t}
              showToast={showToast}
            />
          )}

          {isAccountingModalOpen && (
            <AccountingBridgeModal
              isOpen={isAccountingModalOpen}
              onClose={() => setIsAccountingModalOpen(false)}
              config={accountingBridgeConfig}
              onSaveConfig={setAccountingBridgeConfig}
              logs={accountingSyncLogs}
              onAppendLog={appendAccountingLog}
              onClearLogs={() => setAccountingSyncLogs([])}
              companyProfile={companyProfile}
              functionUrl={APPWRITE_CONFIG.accountingBridgeFunctionUrl}
              lang={lang}
              t={t}
              showToast={showToast}
            />
          )}

          {isBillingModalOpen && (
            <BillingModal
              isOpen={isBillingModalOpen}
              onClose={() => setIsBillingModalOpen(false)}
              workspace={effectiveWorkspace}
              entitlements={entitlements}
              quotesThisMonth={quotesThisMonth}
              clientsCount={clients.length}
              currency={currency}
              lang={lang}
              userEmail={user?.email}
              userName={user?.name}
              isLocalDemo={!user}
              allowDemoPlanSwitch={ALLOW_DEMO_PLAN_SIMULATOR}
              demoSimulatedPlan={normalizedDemoPlan}
              onChangeDemoPlan={setDemoSimulatedPlan}
              localLicense={localLicense}
              hasActiveLocalLicense={hasActiveLocalLicense}
              onActivateLicense={handleActivateLicense}
              onRevalidateLicense={handleRevalidateLicense}
              onDeactivateLicense={handleDeactivateLicense}
              onRequireCloudAuth={() => {
                setIsBillingModalOpen(false);
                navigate('/register');
              }}
              t={t}
              showToast={showToast}
            />
          )}

          {isTeamModalOpen && (
            <TeamModal
              isOpen={isTeamModalOpen}
              onClose={() => setIsTeamModalOpen(false)}
              workspace={effectiveWorkspace}
              entitlements={entitlements}
              isLocalDemo={!user}
              t={t}
              showToast={showToast}
              onOpenBilling={() => setIsBillingModalOpen(true)}
            />
          )}

          {isSupportModalOpen && (
            <SupportModal
              isOpen={isSupportModalOpen}
              onClose={() => setIsSupportModalOpen(false)}
              lang={lang}
              currency={currency}
              unit={unit}
              plan={entitlements.effectivePlan}
              syncStatus={syncStatus}
              user={user}
              workspaceId={cloudWorkspace?.id ?? null}
              companyProfile={companyProfile}
              t={t}
              showToast={showToast}
            />
          )}

          {isWhatsNewModalOpen && (
            <WhatsNewModal
              isOpen={isWhatsNewModalOpen}
              onClose={() => setIsWhatsNewModalOpen(false)}
              isInstalled={pwa.isInstalled}
              canInstallPrompt={pwa.canInstallPrompt}
              isIosInstallable={pwa.isIosInstallable}
              updateAvailable={pwa.updateAvailable}
              checkingUpdate={pwa.checkingUpdate}
              onInstall={pwa.promptInstall}
              onCheckForUpdates={pwa.checkForUpdates}
              onApplyUpdate={pwa.applyUpdate}
              onMarkSeen={pwa.markChangelogSeen}
              t={t}
              showToast={showToast}
            />
          )}
        </Suspense>

        <PwaBanner
          isInstalled={pwa.isInstalled}
          canInstallPrompt={pwa.canInstallPrompt}
          isIosInstallable={pwa.isIosInstallable}
          installBannerDismissed={pwa.installBannerDismissed}
          updateAvailable={pwa.updateAvailable}
          onDismissInstall={pwa.dismissInstallBanner}
          onInstall={() => {
            void handleInstallPwaFromUi();
          }}
          onApplyUpdate={pwa.applyUpdate}
          onOpenWhatsNew={() => setIsWhatsNewModalOpen(true)}
          t={t}
        />

        <ConfirmDialog
          isOpen={confirmState.isOpen}
          message={confirmState.message}
          danger={confirmState.danger}
          onConfirm={() => {
            confirmState.onConfirm();
            closeConfirm();
          }}
          onCancel={closeConfirm}
          t={t}
        />

        <ToastContainer toasts={toasts} onDismiss={dismissToast} closeLabel={t('close_label')} />
      </div>
    </ErrorBoundary>
  );
};

export default App;
