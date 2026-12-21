import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Layers } from 'lucide-react';
import type {
  BusinessSettings,
  LineItemInput,
  LogisticsCatalog,
  MachineProfile,
  MaterialsCatalog,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import { parseNonNegative } from '@/engine/numbers';
import { simulateQuantityTiers } from '@/engine/tiers';

interface QuantityTiersCardProps {
  item: LineItemInput;
  materials: MaterialsCatalog;
  logistics: LogisticsCatalog;
  machines: MachineProfile[];
  businessSettings: BusinessSettings;
  onApplyTier: (quantity: number, totalPrice: number, unitPrice: number) => void;
  formatCurrency: (val: number) => string;
  t: TranslatorFn;
}

export const QuantityTiersCard: React.FC<QuantityTiersCardProps> = ({
  item,
  materials,
  logistics,
  machines,
  businessSettings,
  onApplyTier,
  formatCurrency,
  t,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  const rawMargin = parseNonNegative(item.desiredMargin);
  const displayMargin = rawMargin > 0 && rawMargin < 100 ? rawMargin : 40;

  const rows = useMemo(
    () => simulateQuantityTiers(item, materials, logistics, machines, businessSettings),
    [item, materials, logistics, machines, businessSettings]
  );

  const hasMeaningfulCost = rows.some((r) => r.totalCost > 0);
  if (!hasMeaningfulCost) return null;

  return (
    <div className="mt-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-tertiary)]/40 overflow-hidden">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((prev) => !prev)}
        className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]/80 transition-colors"
      >
        <span className="flex items-center gap-2">
          <Layers className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          <span>{t('tiers_title')}</span>
        </span>
        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {isExpanded && (
        <div className="p-3.5 pt-1 space-y-2.5">
          <p className="text-[11px] text-[var(--text-muted)]">
            {t('tiers_subtitle', { m: displayMargin })}
          </p>
          <div className="overflow-x-auto rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)]">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--bg-tertiary)]/80 text-[10px] uppercase text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3 py-2">{t('tiers_qty_col')}</th>
                  <th className="px-3 py-2 text-right">{t('tiers_unit_cost_col')}</th>
                  <th className="px-3 py-2 text-right">{t('tiers_unit_pvp_col')}</th>
                  <th className="px-3 py-2 text-right">{t('tiers_total_col')}</th>
                  <th className="px-3 py-2 text-right">{t('tiers_savings_col')}</th>
                  <th className="px-3 py-2 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {rows.map((row) => (
                  <tr key={row.quantity} className="hover:bg-blue-500/5 transition-colors">
                    <td className="px-3 py-2 font-bold text-[var(--text-primary)]">
                      {row.quantity} <span className="text-[10px] font-normal text-[var(--text-muted)]">({row.linearMetersOrSheetsLabel})</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--text-secondary)]">
                      {formatCurrency(row.unitCost)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums font-semibold text-[var(--text-primary)]">
                      {formatCurrency(row.suggestedUnitPrice)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums font-bold text-[var(--accent-primary)]">
                      {formatCurrency(row.suggestedTotalPrice)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {row.savingsVsSinglePct > 0.5 ? (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold">
                          -{row.savingsVsSinglePct.toFixed(0)}%
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onApplyTier(row.quantity, row.suggestedTotalPrice, row.suggestedUnitPrice)
                        }
                        className="px-2 py-1 rounded-md border border-[var(--border-color)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] font-semibold text-[11px]"
                      >
                        {t('tiers_use_btn')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
