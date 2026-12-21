import React, { useRef, useState } from 'react';
import { useModalFocusTrap } from '../hooks/useModalFocusTrap';
import {
  Check,
  Cloud,
  CreditCard,
  ExternalLink,
  HardDrive,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { TranslatorFn } from '../i18n';
import type { ToastType } from '../hooks/useToast';
import {
  buildCheckoutUrl,
  getCloudCyclePrice,
  getCloudPerUserMonthly,
  getLocalizedPricing,
} from '../engine/plans';
import { formatCurrency, formatPriceCompact } from '../engine/numbers';
import { BILLING_CONFIG } from '../services/appwrite/config';
import { maskLicenseKey } from '../services/licenseService';
import type {
  BillingCycle,
  CurrencyCode,
  LocalLicenseState,
  PlanEntitlements,
  PlanTier,
  WorkspaceMeta,
} from '../types';

interface BillingModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: WorkspaceMeta;
  entitlements: PlanEntitlements;
  quotesThisMonth: number;
  clientsCount: number;
  currency: CurrencyCode;
  lang?: import('../types').Language;
  userEmail?: string;
  userName?: string;
  isLocalDemo: boolean;
  allowDemoPlanSwitch?: boolean;
  demoSimulatedPlan: PlanTier;
  onChangeDemoPlan: (plan: PlanTier) => void;
  localLicense: LocalLicenseState | null;
  hasActiveLocalLicense: boolean;
  onActivateLicense: (key: string) => Promise<boolean>;
  onRevalidateLicense: () => Promise<void>;
  onDeactivateLicense: () => Promise<void>;
  onRequireCloudAuth: () => void;
  t: TranslatorFn;
  showToast: (message: string, type?: ToastType) => void;
}

export const BillingModal: React.FC<BillingModalProps> = ({
  isOpen,
  onClose,
  workspace,
  entitlements,
  quotesThisMonth,
  clientsCount,
  currency,
  lang = 'pt',
  userEmail,
  userName,
  isLocalDemo,
  allowDemoPlanSwitch = false,
  demoSimulatedPlan,
  onChangeDemoPlan,
  localLicense,
  hasActiveLocalLicense,
  onActivateLicense,
  onRevalidateLicense,
  onDeactivateLicense,
  onRequireCloudAuth,
  t,
  showToast,
}) => {
  const [cycle, setCycle] = useState<BillingCycle>('annual');
  const [licenseInput, setLicenseInput] = useState('');
  const [activatingKey, setActivatingKey] = useState(false);
  const [validatingKey, setValidatingKey] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(isOpen, dialogRef, onClose);

  if (!isOpen) return null;

  const pricing = getLocalizedPricing(currency);
  const cloudCycle = getCloudCyclePrice(pricing, cycle);
  const cloudPerUser = getCloudPerUserMonthly(cloudCycle.monthlyEquivalent, 5);
  const semiannualSavings = getCloudCyclePrice(pricing, 'semiannual').savingsPct;
  const annualSavings = getCloudCyclePrice(pricing, 'annual').savingsPct;
  const rawPortalUrl = workspace.customerPortalUrl || BILLING_CONFIG.customerPortalUrl;
  let portalUrl = '';
  if (rawPortalUrl) {
    try {
      const parsedPortal = new URL(rawPortalUrl.trim());
      if (parsedPortal.protocol === 'https:') {
        portalUrl = parsedPortal.toString();
      }
    } catch {
      portalUrl = '';
    }
  }

  const planLabel = (tier: PlanTier) => {
    switch (tier) {
      case 'lifetime':
        return t('plan_lifetime');
      case 'cloud':
        return t('plan_cloud');
      default:
        return t('plan_free');
    }
  };

  const cloudPeriodLabel =
    cycle === 'quarterly'
      ? t('billing_per_quarter')
      : cycle === 'semiannual'
      ? t('billing_per_semester')
      : t('billing_per_year');

  const openLocalCheckout = () => {
    const url = buildCheckoutUrl(BILLING_CONFIG.localLifetimeUrl, {
      userEmail,
      userName,
    });
    if (!url) {
      showToast(t('billing_checkout_not_configured'), 'info');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openCloudCheckout = () => {
    if (isLocalDemo) {
      showToast(t('billing_cloud_requires_account'), 'info');
      onRequireCloudAuth();
      return;
    }

    const rawUrl =
      cycle === 'quarterly'
        ? BILLING_CONFIG.cloudQuarterlyUrl
        : cycle === 'semiannual'
        ? BILLING_CONFIG.cloudSemiannualUrl
        : BILLING_CONFIG.cloudAnnualUrl;

    const url = buildCheckoutUrl(rawUrl, {
      workspaceId: workspace.id,
      userEmail,
      userName,
    });

    if (!url) {
      showToast(t('billing_checkout_not_configured'), 'info');
      return;
    }

    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseInput.trim() || activatingKey) return;
    setActivatingKey(true);
    try {
      const ok = await onActivateLicense(licenseInput.trim());
      if (ok) setLicenseInput('');
    } finally {
      setActivatingKey(false);
    }
  };

  const handleRevalidateClick = async () => {
    if (validatingKey) return;
    setValidatingKey(true);
    try {
      await onRevalidateLicense();
    } finally {
      setValidatingKey(false);
    }
  };

  const handleDeactivateClick = async () => {
    if (validatingKey) return;
    setValidatingKey(true);
    try {
      await onDeactivateLicense();
    } finally {
      setValidatingKey(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="billing-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto focus:outline-none"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-emerald-600" />
            <h2 id="billing-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
              {t('billing_modal_title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('cancel_btn')}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Current Plan & Usage Meters */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('billing_current_plan')}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold text-slate-900 dark:text-white">
                  {planLabel(entitlements.effectivePlan)}
                </span>
                {entitlements.isTrialActive && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                    {t('plan_trial_badge', { d: entitlements.trialDaysRemaining })}
                  </span>
                )}
              </div>
              {portalUrl && (
                <a
                  href={portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
                >
                  <span>{t('billing_manage_portal')}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                <span>{t('billing_usage_quotes')}</span>
                <span className="font-mono tabular-nums">
                  {quotesThisMonth} / {entitlements.maxQuotesPerMonth ?? t('billing_unlimited')}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all"
                  style={{
                    width: entitlements.maxQuotesPerMonth
                      ? `${Math.min(100, (quotesThisMonth / entitlements.maxQuotesPerMonth) * 100)}%`
                      : '25%',
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                <span>{t('billing_usage_clients')}</span>
                <span className="font-mono tabular-nums">
                  {clientsCount} / {entitlements.maxClients ?? t('billing_unlimited')}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all"
                  style={{
                    width: entitlements.maxClients
                      ? `${Math.min(100, (clientsCount / entitlements.maxClients) * 100)}%`
                      : '20%',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Local Demo Plan Simulator (development only) */}
          {allowDemoPlanSwitch && isLocalDemo && !hasActiveLocalLicense && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{t('billing_demo_switch_plan')}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['free', 'lifetime', 'cloud'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => onChangeDemoPlan(tier)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      demoSimulatedPlan === tier
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {planLabel(tier)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 2-Plan Cards: Local Lifetime vs Cloud Pro */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {/* Plan 1: Local Lifetime (One-Time, No Cloud) */}
            <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-5 flex flex-col justify-between bg-slate-50/40 dark:bg-slate-900/60 space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="font-bold text-base text-slate-900 dark:text-white">
                      {t('plan_lifetime')}
                    </h3>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
                    {t('landing_plan_local_badge')}
                  </span>
                </div>

                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {t('landing_plan_local_desc')}
                </p>

                <div className="mt-4 flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {formatPriceCompact(pricing.localOneTime, currency, lang)}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {t('billing_one_time')}
                  </span>
                </div>

                <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <span>{t('landing_local_feat_1')}</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <span>{t('landing_local_feat_2')}</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <span>{t('landing_local_feat_3')}</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <span>{t('landing_local_feat_4')}</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <span>{t('landing_local_feat_5')}</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-3 pt-2">
                {!hasActiveLocalLicense && (
                  <button
                    type="button"
                    onClick={openLocalCheckout}
                    className="w-full py-2.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold transition-colors"
                  >
                    {t('billing_buy_lifetime_btn')}
                  </button>
                )}

                {/* License Key Activation / Management Panel */}
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 p-3 space-y-2.5">
                  {hasActiveLocalLicense && localLicense ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          <ShieldCheck className="w-4 h-4" />
                          <span>{t('license_active_badge')}</span>
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {maskLicenseKey(localLicense.licenseKey)}
                        </span>
                      </div>

                      {typeof localLicense.activationUsage === 'number' &&
                        typeof localLicense.activationLimit === 'number' && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t('license_activations_label', {
                              used: localLicense.activationUsage,
                              max: localLicense.activationLimit,
                            })}
                          </div>
                        )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          disabled={validatingKey}
                          onClick={handleRevalidateClick}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${validatingKey ? 'animate-spin' : ''}`} />
                          <span>{t('license_revalidate_btn')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={validatingKey}
                          onClick={handleDeactivateClick}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-rose-300 dark:border-rose-700 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{t('license_deactivate_btn')}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <form onSubmit={handleActivateSubmit} className="space-y-2">
                      <label htmlFor="local_license_key_input" className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <KeyRound className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>{t('license_section_title')}</span>
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id="local_license_key_input"
                          type="text"
                          value={licenseInput}
                          onChange={(e) => setLicenseInput(e.target.value)}
                          placeholder={t('license_input_placeholder')}
                          aria-label={t('license_section_title')}
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          type="submit"
                          disabled={activatingKey || !licenseInput.trim()}
                          className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shrink-0 transition-colors"
                        >
                          {activatingKey ? t('license_activating') : t('license_activate_btn')}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>

            {/* Plan 2: Cloud Pro (Quarterly / Semiannual / Annual with Appwrite Cloud) */}
            <div className="border-2 border-emerald-500 rounded-xl p-5 flex flex-col justify-between bg-emerald-50/30 dark:bg-emerald-950/20 space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="font-bold text-base text-slate-900 dark:text-white">
                      {t('plan_cloud')}
                    </h3>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                    {t('landing_popular_badge')}
                  </span>
                </div>

                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {t('landing_plan_cloud_desc')}
                </p>

                {/* 3-Way Cloud Billing Cycle Toggle: Quarterly / Semiannual / Annual */}
                <div className="mt-4 grid grid-cols-3 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1">
                  <button
                    type="button"
                    onClick={() => setCycle('quarterly')}
                    className={`px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                      cycle === 'quarterly'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {t('billing_cycle_quarterly')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCycle('semiannual')}
                    className={`px-2 py-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                      cycle === 'semiannual'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>{t('billing_cycle_semiannual')}</span>
                    {semiannualSavings > 0 && (
                      <span className="px-1 py-0.2 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 text-[9px] font-bold">
                        {t('billing_save_dynamic', { pct: semiannualSavings })}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCycle('annual')}
                    className={`px-2 py-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                      cycle === 'annual'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>{t('billing_cycle_annual')}</span>
                    {annualSavings > 0 && (
                      <span className="px-1 py-0.2 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 text-[9px] font-bold">
                        {t('billing_save_dynamic', { pct: annualSavings })}
                      </span>
                    )}
                  </button>
                </div>

                <div className="mt-4">
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(cloudCycle.monthlyEquivalent, currency, lang)}
                    </span>
                    <span className="text-xs text-slate-500">{t('billing_per_month')}</span>
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {t('billing_billed_cycle', {
                      amount: formatPriceCompact(cloudCycle.total, currency, lang),
                      period: cloudPeriodLabel,
                    })}
                  </div>
                  <div className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold tabular-nums">
                    {t('pricing_cloud_per_user_badge', {
                      amount: formatCurrency(cloudPerUser, currency, lang),
                    })}
                  </div>
                </div>

                <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t('landing_cloud_feat_1')}</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t('landing_cloud_feat_2')}</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t('landing_cloud_feat_3')}</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t('landing_cloud_feat_4')}</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t('landing_cloud_feat_5')}</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={openCloudCheckout}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors shadow-sm"
              >
                {t('billing_subscribe_cloud_btn')}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-1">
            <h3 className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
              {t('pricing_why_cloud_title')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('pricing_why_cloud_subtitle')}
            </p>
          </div>

          <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
            {t('pricing_tax_note')}
          </p>
        </div>
      </div>
    </div>
  );
};
