import React from 'react';
import { Copy, Layers, Plus, Trash2 } from 'lucide-react';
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onDuplicateItem(activeItemId)}
            className="btn-outline btn-sm text-xs flex items-center gap-1"
            title={t('duplicate_item')}
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('duplicate_item')}</span>
          </button>
          <button
            type="button"
            onClick={onAddItem}
            className="btn-primary btn-sm text-xs flex items-center gap-1 font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('add_item')}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {items.map((item, idx) => {
          const calc = itemResults[idx];
          const isActive = item.id === activeItemId;
          const label = item.name.trim() || `${t('item_default_name')} #${idx + 1}`;
          const saleTotal = calc ? calc.pricing.totalSalePrice : 0;

          return (
            <div
              key={item.id}
              className={`group flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-all cursor-pointer ${
                isActive
                  ? 'border-[var(--accent-primary)] bg-blue-500/10 text-[var(--text-primary)] font-semibold shadow-sm'
                  : 'border-[var(--border-color)] bg-[var(--bg-tertiary)]/50 text-[var(--text-secondary)] hover:border-[var(--text-muted)]'
              }`}
              onClick={() => onSelectItem(item.id)}
            >
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[10px] font-bold">
                {idx + 1}
              </span>
              <span className="max-w-[160px] truncate">{label}</span>
              <span className="tabular-nums text-[var(--accent-primary)] font-bold">
                {formatCurrency(saleTotal)}
              </span>
              {items.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveItem(item.id);
                  }}
                  className="p-0.5 rounded text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10"
                  title={t('remove_item')}
                  aria-label={t('remove_item')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
