import React from 'react';
import { ChevronDown, ChevronUp, Copy, Layers, Plus, Trash2 } from 'lucide-react';
import type { LineItemCalculation, LineItemInput } from '@/types';
import type { TranslatorFn } from '@/i18n';

interface QuoteItemsBarProps {
  items: LineItemInput[];
  itemResults: LineItemCalculation[];
  activeItemId: string;
  onSelectItem: (id: string) => void;
  onAddItem: () => void;
  onDuplicateItem: (id: string) => void;
  onRemoveItem: (id: string) => void;
  formatCurrency: (val: number) => string;
  renderActiveItem?: (item: LineItemInput, index: number) => React.ReactNode;
  t: TranslatorFn;
}

export const QuoteItemsBar: React.FC<QuoteItemsBarProps> = ({
  items,
  itemResults,
  activeItemId,
  onSelectItem,
  onAddItem,
  onDuplicateItem,
  onRemoveItem,
  formatCurrency,
  renderActiveItem,
  t,
}) => {
  return (
    <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-3.5 card-shadow">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          <Layers className="w-4 h-4 text-[var(--accent-primary)]" />
          <span>
            {t('quote_items_title')} ({items.length})
          </span>
        </div>

        <button
          type="button"
          onClick={onAddItem}
          className="btn-primary btn-sm text-xs flex items-center gap-1 font-semibold"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t('add_item')}</span>
        </button>
      </div>

      <div className="space-y-1.5">
        {items.map((item, idx) => {
          const calc = itemResults[idx];
          const isActive = item.id === activeItemId;
          const label = item.name.trim() || `${t('item_default_name')} #${idx + 1}`;
          const saleTotal = calc ? calc.pricing.totalSalePrice : 0;
          const dimensions =
            item.width.trim() && item.height.trim()
              ? `${item.width.trim()}×${item.height.trim()} ${item.unit}`
              : null;
          const pieces = item.piecesSold.trim() ? `${item.piecesSold.trim()} un.` : null;
          const metaText = [dimensions, pieces].filter(Boolean).join(' · ');

          return (
            <div
              key={item.id}
              className={`rounded-xl border transition-all ${
                isActive
                  ? 'border-[var(--accent-primary)]/50 shadow-sm bg-[var(--bg-secondary)]'
                  : 'border-[var(--border-color)] bg-[var(--bg-tertiary)]/40 hover:border-[var(--text-muted)]'
              }`}
            >
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isActive}
                aria-current={isActive ? 'true' : undefined}
                onClick={() => onSelectItem(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectItem(item.id);
                  }
                }}
                className={`group flex items-center justify-between gap-2.5 px-3 py-2.5 transition-colors cursor-pointer select-none ${
                  isActive
                    ? 'sticky top-2 z-20 rounded-t-xl border-l-4 border-l-[var(--accent-primary)] bg-blue-50/95 dark:bg-slate-800/95 backdrop-blur-md shadow-sm text-[var(--text-primary)]'
                    : 'rounded-xl text-[var(--text-secondary)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 shrink-0 rounded-full border text-xs font-bold ${
                      isActive
                        ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                        : 'bg-[var(--bg-secondary)] border-[var(--border-color)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {idx + 1}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">{label}</div>
                    {metaText && (
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {metaText}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <span className="text-sm font-bold tabular-nums text-[var(--accent-primary)]">
                    {formatCurrency(saleTotal)}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateItem(item.id);
                    }}
                    className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-blue-500/10 transition-colors"
                    title={t('duplicate_item')}
                    aria-label={t('duplicate_item')}
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveItem(item.id);
                      }}
                      className="p-2 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 transition-colors"
                      title={t('remove_item')}
                      aria-label={t('remove_item')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}

                  {renderActiveItem && (
                    <span className="text-[var(--text-muted)] pl-0.5">
                      {isActive ? (
                        <ChevronUp className="w-4 h-4 text-[var(--accent-primary)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  )}
                </div>
              </div>

              {isActive && renderActiveItem && (
                <div className="border-t border-[var(--border-color)] rounded-b-xl p-3 sm:p-4 bg-[var(--bg-primary)]/40">
                  {renderActiveItem(item, idx)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
