import React, { useState } from 'react';
import { Check, CreditCard, ExternalLink, Sparkles, X } from 'lucide-react';
import type { TranslatorFn } from '../i18n';
import type { ToastType } from '../hooks/useToast';
import { buildCheckoutUrl, getLocalizedPricing } from '../engine/plans';
import { BILLING_CONFIG } from '../services/appwrite/config';
import type {
  BillingCycle,
  CurrencyCode,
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
  userEmail?: string;
  userName?: string;
  isLocalDemo: boolean;
  demoSimulatedPlan: PlanTier;
  onChangeDemoPlan: (plan: PlanTier) => void;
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
  userEmail,
  userName,
  isLocalDemo,
  demoSimulatedPlan,
  onChangeDemoPlan,
  t,
  showToast,
}) => {
  const [cycle, setCycle] = useState<BillingCycle>('annual');

  if (!isOpen) return null;

  const pricing = getLocalizedPricing(currency);
  const portalUrl = workspace.customerPortalUrl || BILLING_CONFIG.customerPortalUrl;

  const planLabel = (tier: PlanTier) => {
    switch (tier) {
      case 'solo':
        return t('plan_solo');
      case 'pro':
        return t('plan_pro');
      case 'founding':
        return t('plan_founding');
      default:
        return t('plan_free');
    }
  };

  const openCheckout = (tier: 'solo' | 'pro' | 'founding') => {
    let rawUrl = '';
    if (tier === 'founding') {
      rawUrl = BILLING_CONFIG.foundingAnnualUrl;
    } else if (tier === 'solo') {
      rawUrl = cycle === 'annual' ? BILLING_CONFIG.soloAnnualUrl : BILLING_CONFIG.soloMonthlyUrl;
    } else {
      rawUrl = cycle === 'annual' ? BILLING_CONFIG.proAnnualUrl : BILLING_CONFIG.proMonthlyUrl;
    }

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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t('billing_modal_title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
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
              <div className="mt-1 flex items-center gap-2">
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
                <span className="font-mono">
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
                <span className="font-mono">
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

          {/* Local Demo Plan Simulator */}
          {isLocalDemo && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{t('billing_demo_switch_plan')}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {(['free', 'solo', 'pro'] as const).map((tier) => (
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

          {/* Billing Cycle Toggle */}
          <div className="flex justify-center">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setCycle('monthly')}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  cycle === 'monthly'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                {t('billing_cycle_monthly')}
              </button>
              <button
                type="button"
                onClick={() => setCycle('annual')}
                className={`px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors ${
                  cycle === 'annual'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                <span>{t('billing_cycle_annual')}</span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 text-[10px]">
                  {t('billing_save_pct')}
                </span>
              </button>
            </div>
          </div>

          {/* Checkout Plan Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Solo */}
            <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {t('plan_solo')}
                </h3>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-extrabold">
                    {pricing.symbol}
                    {cycle === 'annual' ? pricing.soloAnnual : pricing.soloMonthly}
                  </span>
                  <span className="text-xs text-slate-500">
                    {cycle === 'annual' ? t('billing_per_year') : t('billing_per_month')}
                  </span>
                </div>
                <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t('billing_unlimited')} ({t('client_quotes_count')})</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t('company_modal_title')}</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t('landing_feat4_title')}</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t('export_csv')} & {t('share_whatsapp')}</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openCheckout('solo')}
                className="mt-5 w-full py-2 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
              >
                {t('billing_checkout_btn')}
              </button>
            </div>

            {/* Pro */}
            <div className="border-2 border-emerald-500 rounded-xl p-5 flex flex-col justify-between bg-emerald-50/30 dark:bg-emerald-950/20">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    {t('plan_pro')}
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                    {t('landing_popular_badge')}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {pricing.symbol}
                    {cycle === 'annual' ? pricing.proAnnual : pricing.proMonthly}
                  </span>
                  <span className="text-xs text-slate-500">
                    {cycle === 'annual' ? t('billing_per_year') : t('billing_per_month')}
                  </span>
                </div>
                <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t('team_modal_title')} (5)</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t('machines_settings_btn')}</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t('production_order_pdf')}</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t('nav_analytics')}</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openCheckout('pro')}
                className="mt-5 w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
              >
                {t('billing_checkout_btn')}
              </button>
            </div>

            {/* Founding */}
            <div className="border border-amber-300 dark:border-amber-700 rounded-xl p-5 flex flex-col justify-between bg-amber-50/30 dark:bg-amber-950/10">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {t('plan_founding')}
                </h3>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                    {pricing.symbol}
                    {pricing.foundingAnnual}
                  </span>
                  <span className="text-xs text-slate-500">{t('billing_per_year')}</span>
                </div>
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t('landing_founding_desc')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCheckout('founding')}
                className="mt-5 w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition-colors"
              >
                {t('landing_founding_cta')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
