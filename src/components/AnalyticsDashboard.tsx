import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Clock, Coins, Percent, TrendingUp } from 'lucide-react';
import type { CurrencyCode, Language, QuoteStatus, SavedQuote } from '@/types';
import type { TranslatorFn } from '@/i18n';
import { computeAnalytics, type AnalyticsPeriod } from '@/engine/analytics';
import { formatCurrency } from '@/engine/numbers';
import { Card } from './Card';

interface AnalyticsDashboardProps {
  quotes: SavedQuote[];
  currency: CurrencyCode;
  lang: Language;
  t: TranslatorFn;
}

const PERIOD_OPTIONS: AnalyticsPeriod[] = ['30d', '90d', 'year', 'all'];
const STATUS_ORDER: QuoteStatus[] = ['draft', 'sent', 'approved', 'production', 'completed', 'rejected'];

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  quotes,
  currency,
  lang,
  t,
}) => {
  const [period, setPeriod] = useState<AnalyticsPeriod>('90d');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyCode | 'all'>(currency);

  useEffect(() => {
    setCurrencyFilter((prev) => (prev === 'all' ? 'all' : currency));
  }, [currency]);

  const report = useMemo(
    () =>
      computeAnalytics(quotes, {
        period,
        currency: currencyFilter,
      }),
    [quotes, period, currencyFilter]
  );

  const displayCurrency: CurrencyCode = currencyFilter === 'all' ? currency : currencyFilter;
  const fmt = (val: number) => formatCurrency(val, displayCurrency, lang);

  const maxMonthlyVal = Math.max(
    1,
    ...report.monthlySeries.flatMap((m) => [m.revenue, m.cost, Math.max(0, m.profit)])
  );

  const maxStatusCount = Math.max(1, ...Object.values(report.statusCounts));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[var(--accent-primary)]" />
          <span>{t('analytics_title')}</span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as AnalyticsPeriod)}
            className="h-9 px-3 text-xs font-semibold"
            aria-label={t('analytics_period_label')}
          >
            {PERIOD_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {t(`period_${p}`)}
              </option>
            ))}
          </select>

          <select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value as CurrencyCode | 'all')}
            className="h-9 px-3 text-xs font-semibold"
            aria-label={t('currency_label')}
          >
            <option value="all">{t('all_currencies')}</option>
            <option value="EUR">{t('currency_eur')}</option>
            <option value="USD">{t('currency_usd')}</option>
            <option value="BRL">{t('currency_brl')}</option>
            <option value="GBP">{t('currency_gbp')}</option>
          </select>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] card-shadow">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
            <span>{t('kpi_won_revenue')}</span>
            <Coins className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
            {fmt(report.wonRevenue)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            {report.wonQuotesCount} {t('quotes_count_short')}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] card-shadow">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
            <span>{t('kpi_realized_profit')}</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div
            className={`mt-2 text-2xl font-extrabold tabular-nums ${
              report.realizedProfit >= 0 ? 'text-emerald-500' : 'text-red-500'
            }`}
          >
            {fmt(report.realizedProfit)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            {t('kpi_avg_ticket')}: {fmt(report.avgTicket)}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] card-shadow">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
            <span>{t('kpi_avg_margin')}</span>
            <Percent className="w-4 h-4 text-purple-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
            {report.avgMarginPct.toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            {report.wonQuotesCount} / {report.totalQuotesCount} {t('quotes_count_short')}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] card-shadow">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
            <span>{t('kpi_conversion_rate')}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
            {report.conversionRatePct.toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            {report.wonQuotesCount} / {report.wonQuotesCount + report.sentQuotesCount + report.rejectedQuotesCount}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] card-shadow">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
            <span>{t('kpi_open_pipeline')}</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-amber-500 tabular-nums">
            {fmt(report.openPipelineValue)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            {report.sentQuotesCount} {t('quotes_count_short')}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] card-shadow">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
            <span>{t('kpi_avg_ticket')}</span>
            <BarChart3 className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[var(--text-primary)] tabular-nums">
            {fmt(report.avgTicket)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            {report.totalQuotesCount} {t('quotes_count_short')}
          </div>
        </div>
      </div>

      {report.totalQuotesCount === 0 ? (
        <Card title={t('chart_monthly_title')}>
          <div className="py-10 text-center text-sm text-[var(--text-muted)]">{t('analytics_empty')}</div>
        </Card>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card title={t('chart_monthly_title')} className="lg:col-span-2">
              <div className="flex items-center gap-4 text-[11px] mb-3">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-500 inline-block" />
                  {t('sale_label')}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-red-400 inline-block" />
                  {t('cost_label')}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                  {t('profit_label')}
                </span>
              </div>

              <svg viewBox="0 0 540 190" className="w-full h-48" role="img" aria-label={t('chart_monthly_title')}>
                {report.monthlySeries.map((pt, idx) => {
                  const groupX = 24 + idx * 86;
                  const chartH = 140;
                  const baseY = 158;
                  const revH = (pt.revenue / maxMonthlyVal) * chartH;
                  const costH = (pt.cost / maxMonthlyVal) * chartH;
                  const profH = (Math.max(0, pt.profit) / maxMonthlyVal) * chartH;

                  return (
                    <g key={pt.monthKey}>
                      <rect
                        x={groupX}
                        y={baseY - revH}
                        width={16}
                        height={Math.max(2, revH)}
                        rx={3}
                        fill="#3b82f6"
                      />
                      <rect
                        x={groupX + 20}
                        y={baseY - costH}
                        width={16}
                        height={Math.max(2, costH)}
                        rx={3}
                        fill="#f87171"
                      />
                      <rect
                        x={groupX + 40}
                        y={baseY - profH}
                        width={16}
                        height={Math.max(2, profH)}
                        rx={3}
                        fill="#10b981"
                      />
                      <text
                        x={groupX + 28}
                        y={178}
                        textAnchor="middle"
                        fontSize="11"
                        fill="currentColor"
                        className="text-[var(--text-muted)]"
                      >
                        {pt.monthKey}
                      </text>
                    </g>
                  );
                })}
                <line x1="12" y1="158" x2="528" y2="158" stroke="currentColor" className="text-[var(--border-color)]" />
              </svg>
            </Card>

            <Card title={t('chart_funnel_title')}>
              <div className="space-y-3">
                {STATUS_ORDER.map((status) => {
                  const count = report.statusCounts[status] ?? 0;
                  const pct = (count / maxStatusCount) * 100;
                  return (
                    <div key={status} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[var(--text-secondary)]">
                          {t(`status_${status}`)}
                        </span>
                        <span className="font-bold text-[var(--text-primary)] tabular-nums">{count}</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[var(--bg-tertiary)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Top Clients & Top Materials */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card title={t('top_clients_title')}>
              {report.topClients.length > 0 ? (
                <div className="space-y-2.5">
                  {report.topClients.map((client) => (
                    <div
                      key={client.name}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[var(--bg-tertiary)]/50 border border-[var(--border-color)] text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--text-primary)] truncate">{client.name}</div>
                        <div className="text-[var(--text-muted)]">
                          {client.quotesCount} {t('quotes_count_short')}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-[var(--text-primary)] tabular-nums">
                          {fmt(client.revenue)}
                        </div>
                        <div className="text-emerald-500 font-semibold tabular-nums">
                          +{fmt(client.profit)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)] py-4 text-center">{t('analytics_empty')}</p>
              )}
            </Card>

            <Card title={t('top_materials_title')}>
              {report.topMaterials.length > 0 ? (
                <div className="space-y-2.5">
                  {report.topMaterials.map((mat) => (
                    <div
                      key={mat.name}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[var(--bg-tertiary)]/50 border border-[var(--border-color)] text-xs"
                    >
                      <span className="font-semibold text-[var(--text-primary)] truncate">{mat.name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-[var(--accent-primary)] font-bold tabular-nums shrink-0">
                        {mat.usageCount}x
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)] py-4 text-center">{t('analytics_empty')}</p>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
