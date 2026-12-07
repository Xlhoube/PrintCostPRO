import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BackupPayloadV1,
  CompanyProfile,
  CurrencyCode,
  Language,
  LineItemInput,
  LogisticsCatalog,
  MaterialsCatalog,
  MaterialType,
  QuoteDraft,
  QuoteStatus,
  SavedQuote,
  ShippingType,
  ThemeMode,
  UnitKey,
} from '@/types';
import { createTranslator, CURRENCIES } from '@/i18n';
import {
  calculateQuote,
  createDefaultLineItem,
  createEmptyQuoteDraft,
  createId,
  formatCurrency as formatCurrencyEngine,
} from '@/engine';
import {
  createDefaultCompanyProfile,
  createDefaultLogistics,
  createDefaultMaterials,
} from '@/data/defaultCatalog';
import { parseAndMigrateBackup } from '@/utils/migration';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useToast } from '@/hooks/useToast';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Header } from '@/components/Header';
import { QuoteItemsBar } from '@/components/QuoteItemsBar';
import { LineItemEditor } from '@/components/LineItemEditor';
import { FinancialSidebar } from '@/components/FinancialSidebar';
import { Summary } from '@/components/Summary';
import { HistoryTable } from '@/components/HistoryTable';
import { MaterialsModal } from '@/components/MaterialsModal';
import { ShippingModal } from '@/components/ShippingModal';
import { CompanyProfileModal } from '@/components/CompanyProfileModal';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ToastContainer } from '@/components/ToastContainer';

const STORAGE_KEYS = {
  initialized: 'pcp_v1_initialized',
  lang: 'pcp_v1_lang',
  unit: 'pcp_v1_unit',
  currency: 'pcp_v1_currency',
  theme: 'pcp_v1_theme',
  materials: 'pcp_v1_materials',
  logistics: 'pcp_v1_logistics',
  company: 'pcp_v1_company',
  quotes: 'pcp_v1_quotes',
};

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

function createOnboardingSampleDraft(quoteNumber: string): QuoteDraft {
  const draft = createEmptyQuoteDraft(quoteNumber, 'cm');
  const item = createDefaultLineItem('cm', 'Autocolantes Montra 50x50cm');
  item.width = '50';
  item.height = '50';
  item.piecesSold = '6';
  item.vinilId = 'demo-vinil-mono';
  item.laminationId = 'demo-lam-mate';
  item.inkId = 'demo-ink-eco';
  item.inkMode = 'ml_per_m2';
  item.inkValue = '12';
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

function tryBootstrapFromLegacyStorage(): {
  materials: MaterialsCatalog;
  logistics: LogisticsCatalog;
  quotes: SavedQuote[];
  migrated: boolean;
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
      migrated: true,
    };
  } catch {
    return null;
  }
}

export const App: React.FC = () => {
  const { toasts, showToast, dismissToast } = useToast();

  const handleStorageError = useCallback(
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : '';
      if (/quota/i.test(msg)) {
        // Fallback alert string before translator is bound if needed
        showToast('Local storage limit reached. Export a backup and clear old records.', 'error');
      }
    },
    [showToast]
  );

  const [lang, setLang] = useLocalStorage<Language>(STORAGE_KEYS.lang, 'pt', handleStorageError);
  const [unit, setUnit] = useLocalStorage<UnitKey>(STORAGE_KEYS.unit, 'cm', handleStorageError);
  const [currency, setCurrency] = useLocalStorage<CurrencyCode>(STORAGE_KEYS.currency, 'EUR', handleStorageError);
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
  const [companyProfile, setCompanyProfile] = useLocalStorage<CompanyProfile>(
    STORAGE_KEYS.company,
    () => createDefaultCompanyProfile(),
    handleStorageError
  );
  const [quotes, setQuotes] = useLocalStorage<SavedQuote[]>(STORAGE_KEYS.quotes, [], handleStorageError);

  const t = useMemo(() => createTranslator(lang), [lang]);

  // First-run legacy migration or starter catalog seed
  const didBootstrapRef = useRef(false);
  const [draft, setDraft] = useState<QuoteDraft>(() => {
    const isFresh =
      typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEYS.initialized) !== '1';
    const nextNum = getNextQuoteNumber(quotes);
    return isFresh && quotes.length === 0 ? createOnboardingSampleDraft(nextNum) : createEmptyQuoteDraft(nextNum, unit);
  });

  const [activeItemId, setActiveItemId] = useState<string>(() => draft.items[0].id);

  useEffect(() => {
    if (didBootstrapRef.current) return;
    didBootstrapRef.current = true;
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem(STORAGE_KEYS.initialized) === '1') return;

    const legacy = tryBootstrapFromLegacyStorage();
    if (legacy) {
      setMaterials(legacy.materials);
      setLogistics(legacy.logistics);
      setQuotes(legacy.quotes);
      setDraft(createEmptyQuoteDraft(getNextQuoteNumber(legacy.quotes), unit));
      showToast(t('toast_backup_migrated'), 'success');
    }
    try {
      window.localStorage.setItem(STORAGE_KEYS.initialized, '1');
    } catch {
      // ignore
    }
  }, [setLogistics, setMaterials, setQuotes, showToast, t, unit]);

  // Keep activeItemId pointing to a valid item inside draft.items
  useEffect(() => {
    if (!draft.items.some((item) => item.id === activeItemId)) {
      setActiveItemId(draft.items[0].id);
    }
  }, [draft.items, activeItemId]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t('page_title');
  }, [lang, t]);

  const [isMaterialsModalOpen, setIsMaterialsModalOpen] = useState(false);
  const [isShippingModalOpen, setIsShippingModalOpen] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState>({
    isOpen: false,
    message: '',
    danger: false,
    onConfirm: () => {},
  });

  const restoreInputRef = useRef<HTMLInputElement>(null);

  const requestConfirm = useCallback((message: string, onConfirm: () => void, danger = false) => {
    setConfirmState({ isOpen: true, message, danger, onConfirm });
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const quoteResult = useMemo(
    () => calculateQuote(draft, materials, logistics),
    [draft, materials, logistics]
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

  const handleUnitChange = (nextUnit: UnitKey) => {
    setUnit(nextUnit);
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === activeItem.id ? { ...item, unit: nextUnit } : item)),
    }));
  };

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    if (nextCurrency === currency) return;
    setCurrency(nextCurrency);
    showToast(t('currency_change_notice'), 'info');
  };

  const handleUpdateActiveItem = (updater: (prev: LineItemInput) => LineItemInput) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === activeItem.id ? updater(item) : item)),
    }));
  };

  const handleAddItem = () => {
    const newItem = createDefaultLineItem(unit, `${t('item_default_name')} #${draft.items.length + 1}`);
    setDraft((prev) => ({ ...prev, items: [...prev.items, newItem] }));
    setActiveItemId(newItem.id);
  };

  const handleDuplicateItem = (itemId: string) => {
    const source = draft.items.find((i) => i.id === itemId);
    if (!source) return;
    const copy: LineItemInput = {
      ...source,
      id: createId('item'),
      name: source.name ? `${source.name} (2)` : `${t('item_default_name')} #${draft.items.length + 1}`,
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
    const nextDraft = createEmptyQuoteDraft(getNextQuoteNumber(quotes), unit);
    setDraft(nextDraft);
    setActiveItemId(nextDraft.items[0].id);
  };

  const handleSaveQuote = (asNew = false) => {
    const hasNameOrClient =
      Boolean(draft.clientName.trim()) || draft.items.some((item) => Boolean(item.name.trim()));
    const hasValue = quoteResult.totalCost > 0 || quoteResult.totalSalePrice > 0;

    if (!hasNameOrClient || !hasValue) {
      showToast(t('toast_validation_quote'), 'error');
      return;
    }

    const now = new Date().toISOString();
    const isUpdatingExisting = Boolean(draft.id) && !asNew;
    const targetId = isUpdatingExisting ? (draft.id as string) : createId('quote');
    const quoteNumber = asNew ? getNextQuoteNumber(quotes) : draft.quoteNumber.trim() || getNextQuoteNumber(quotes);

    const savedDraft: QuoteDraft = {
      ...draft,
      id: targetId,
      quoteNumber,
      items: draft.items.map((item) => ({
        ...item,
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
    };

    if (isUpdatingExisting) {
      setQuotes((prev) => prev.map((q) => (q.id === targetId ? savedQuote : q)));
      setDraft(savedDraft);
      showToast(t('toast_quote_updated'), 'success');
    } else {
      setQuotes((prev) => [savedQuote, ...prev]);
      setDraft(savedDraft);
      showToast(t('toast_quote_saved'), 'success');
    }
  };

  const checkMissingMaterials = (targetDraft: QuoteDraft): boolean => {
    for (const item of targetDraft.items) {
      if (item.vinilId && !materials.vinil.some((m) => m.id === item.vinilId)) return true;
      if (item.laminationId && !materials.laminacao.some((m) => m.id === item.laminationId)) return true;
      if (item.inkId && !materials.tinta.some((m) => m.id === item.inkId)) return true;
      for (const ex of item.extras) {
        if (ex.materialId && !materials.extras.some((m) => m.id === ex.materialId)) return true;
      }
      if (item.shippingId && !logistics.shipping.some((s) => s.id === item.shippingId)) return true;
      if (item.packagingId && !logistics.packaging.some((p) => p.id === item.packagingId)) return true;
    }
    return false;
  };

  const handleLoadQuote = (quote: SavedQuote) => {
    const clonedDraft: QuoteDraft = {
      ...quote.draft,
      id: quote.id,
      items: quote.draft.items.map((item) => ({
        ...item,
        extras: item.extras.map((ex) => ({ ...ex })),
      })),
    };
    setDraft(clonedDraft);
    setActiveItemId(clonedDraft.items[0].id);

    if (checkMissingMaterials(clonedDraft)) {
      showToast(t('toast_missing_materials_warning'), 'warning');
    } else {
      showToast(t('toast_quote_loaded'), 'success');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateQuote = (quote: SavedQuote) => {
    const clonedDraft: QuoteDraft = {
      ...quote.draft,
      id: null,
      quoteNumber: getNextQuoteNumber(quotes),
      status: 'draft',
      items: quote.draft.items.map((item) => ({
        ...item,
        id: createId('item'),
        extras: item.extras.map((ex) => ({ ...ex })),
      })),
    };
    setDraft(clonedDraft);
    setActiveItemId(clonedDraft.items[0].id);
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
        showToast(t('toast_quote_deleted'), 'success');
      },
      true
    );
  };

  const handleQuoteStatusChange = (id: string, status: QuoteStatus) => {
    setQuotes((prev) =>
      prev.map((q) =>
        q.id === id
          ? { ...q, status, updatedAt: new Date().toISOString(), draft: { ...q.draft, status } }
          : q
      )
    );
    if (draft.id === id) {
      setDraft((prev) => ({ ...prev, status }));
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
        showToast(t('toast_history_cleared'), 'success');
      },
      true
    );
  };

  const handleBackupExport = () => {
    const payload: BackupPayloadV1 = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      preferences: { lang, unit, currency, theme },
      companyProfile,
      materials,
      logistics,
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
        setCompanyProfile(payload.companyProfile);
        setQuotes(payload.quotes);
        if (!migratedFromLegacy) {
          setLang(payload.preferences.lang);
          setUnit(payload.preferences.unit);
          setCurrency(payload.preferences.currency);
          setTheme(payload.preferences.theme);
        }
        const fresh = createEmptyQuoteDraft(getNextQuoteNumber(payload.quotes), unit);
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
      setMaterials((prev) => {
        const mergeUnique = <T extends { id: string }>(existing: T[], incoming: T[]): T[] => {
          const ids = new Set(existing.map((e) => e.id));
          return [...existing, ...incoming.filter((item) => !ids.has(item.id))];
        };
        return {
          vinil: mergeUnique(prev.vinil, demoMat.vinil),
          laminacao: mergeUnique(prev.laminacao, demoMat.laminacao),
          tinta: mergeUnique(prev.tinta, demoMat.tinta),
          extras: mergeUnique(prev.extras, demoMat.extras),
        };
      });
      setLogistics((prev) => {
        const mergeUnique = <T extends { id: string }>(existing: T[], incoming: T[]): T[] => {
          const ids = new Set(existing.map((e) => e.id));
          return [...existing, ...incoming.filter((item) => !ids.has(item.id))];
        };
        return {
          shipping: mergeUnique(prev.shipping, demoLog.shipping),
          packaging: mergeUnique(prev.packaging, demoLog.packaging),
        };
      });
      showToast(t('toast_demo_loaded'), 'success');
    });
  };

  const hasCompanyProfile = Boolean(
    companyProfile.name.trim() || companyProfile.logoDataUrl.trim() || companyProfile.taxId.trim()
  );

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
            setLang={setLang}
            unit={unit}
            setUnit={handleUnitChange}
            currency={currency}
            onCurrencyChange={handleCurrencyChange}
            t={t}
            onBackup={handleBackupExport}
            onRestoreClick={() => restoreInputRef.current?.click()}
            onOpenCompanyProfile={() => setIsCompanyModalOpen(true)}
            hasCompanyProfile={hasCompanyProfile}
            theme={theme}
            toggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          />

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
              />

              <LineItemEditor
                item={activeItem}
                itemIndex={activeItemIndex}
                calc={activeItemCalc}
                materials={materials}
                logistics={logistics}
                onChange={handleUpdateActiveItem}
                onOpenMaterialsModal={() => setIsMaterialsModalOpen(true)}
                onOpenShippingModal={() => setIsShippingModalOpen(true)}
                currencySymbol={curSymbol}
                formatCurrency={formatCurrency}
                t={t}
                lang={lang}
              />
            </div>

            <div className="lg:col-span-1">
              <FinancialSidebar
                draft={draft}
                result={quoteResult}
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
              t={t}
              showToast={showToast}
            />
          </section>

          <section className="mt-10">
            <HistoryTable
              quotes={quotes}
              onLoadQuote={handleLoadQuote}
              onDuplicateQuote={handleDuplicateQuote}
              onDeleteQuote={handleDeleteQuote}
              onStatusChange={handleQuoteStatusChange}
              onClearHistory={handleClearHistory}
              lang={lang}
              t={t}
            />
          </section>
        </div>

        <footer className="text-center px-6 py-6 text-[var(--text-muted)] text-xs border-t border-[var(--border-color)] bg-[var(--bg-tertiary)]/30">
          <div className="max-w-[1600px] mx-auto">
            © {new Date().getFullYear()} PrintCost Pro v1.0.0 • {t('footer_rights')}
          </div>
        </footer>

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

        <CompanyProfileModal
          isOpen={isCompanyModalOpen}
          onClose={() => setIsCompanyModalOpen(false)}
          profile={companyProfile}
          onSave={setCompanyProfile}
          t={t}
          showToast={showToast}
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

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    </ErrorBoundary>
  );
};

export default App;
