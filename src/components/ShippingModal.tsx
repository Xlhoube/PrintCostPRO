import React, { useEffect, useRef, useState } from 'react';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import { Pencil, Trash2, Truck, X } from 'lucide-react';
import type { CurrencyCode, LogisticsCatalog, PackagingOption, ShippingOption, ShippingType } from '@/types';
import type { TranslatorFn } from '@/i18n';
import { CURRENCIES } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { createId, parseNum } from '@/engine/numbers';
import { InfoBanner } from './HelpTip';

interface ShippingModalProps {
  isOpen: boolean;
  onClose: () => void;
  logistics: LogisticsCatalog;
  setLogistics: <K extends ShippingType>(type: K, newOptions: LogisticsCatalog[K]) => void;
  onRequestConfirm: (message: string, onConfirm: () => void, danger?: boolean) => void;
  t: TranslatorFn;
  currency: CurrencyCode;
  showToast: (message: string, type?: ToastType) => void;
}

const SHIPPING_TYPES: ShippingType[] = ['shipping', 'packaging'];

const TAB_KEYS: Record<ShippingType, 'tab_shipping' | 'tab_packaging'> = {
  shipping: 'tab_shipping',
  packaging: 'tab_packaging',
};

interface FormState {
  nome: string;
  preco: string;
  qtd: string;
  discount: string;
}

const INITIAL_FORM_STATE: FormState = {
  nome: '',
  preco: '',
  qtd: '',
  discount: '',
};

export const ShippingModal: React.FC<ShippingModalProps> = ({
  isOpen,
  onClose,
  logistics,
  setLogistics,
  onRequestConfirm,
  t,
  currency,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<ShippingType>('shipping');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState>(INITIAL_FORM_STATE);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (!isOpen) {
      setEditingId(null);
      setFormState(INITIAL_FORM_STATE);
    }
  }, [isOpen]);

  useEffect(() => {
    setEditingId(null);
    setFormState(INITIAL_FORM_STATE);
  }, [activeTab]);

  if (!isOpen) return null;

  const curSymbol = CURRENCIES[currency].symbol;

  const handleEditClick = (item: ShippingOption | PackagingOption) => {
    setEditingId(item.id);
    setFormState({
      nome: item.nome,
      preco: String(item.preco),
      qtd: 'qtd' in item ? String(item.qtd) : '',
      discount: 'discount' in item && item.discount && item.discount > 0 ? String(item.discount) : '',
    });
  };

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormState((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nome = formState.nome.trim();
    const preco = parseNum(formState.preco);

    if (!nome || formState.preco.trim() === '' || preco < 0) {
      showToast(t('toast_validation_material'), 'error');
      return;
    }

    if (activeTab === 'shipping') {
      const nextOption: ShippingOption = {
        id: editingId ?? createId('shp'),
        nome,
        preco,
      };
      const nextList = editingId
        ? logistics.shipping.map((s) => (s.id === editingId ? nextOption : s))
        : [...logistics.shipping, nextOption];
      setLogistics('shipping', nextList);
    } else {
      const qtd = Math.floor(parseNum(formState.qtd));
      if (qtd <= 0) {
        showToast(t('toast_validation_material'), 'error');
        return;
      }
      const rawDiscount = formState.discount.trim() === '' ? undefined : parseNum(formState.discount);
      if (rawDiscount !== undefined && (rawDiscount < 0 || rawDiscount > 100)) {
        showToast(t('toast_validation_material'), 'error');
        return;
      }
      const nextOption: PackagingOption = {
        id: editingId ?? createId('pkg'),
        nome,
        preco,
        qtd,
        discount: rawDiscount && rawDiscount > 0 ? rawDiscount : undefined,
      };
      const nextList = editingId
        ? logistics.packaging.map((p) => (p.id === editingId ? nextOption : p))
        : [...logistics.packaging, nextOption];
      setLogistics('packaging', nextList);
    }

    setFormState(INITIAL_FORM_STATE);
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    onRequestConfirm(
      t('confirm_delete_material'),
      () => {
        if (activeTab === 'shipping') {
          setLogistics('shipping', logistics.shipping.filter((s) => s.id !== id));
        } else {
          setLogistics('packaging', logistics.packaging.filter((p) => p.id !== id));
        }
        if (editingId === id) {
          setEditingId(null);
          setFormState(INITIAL_FORM_STATE);
        }
      },
      true
    );
  };

  const optionsList = logistics[activeTab];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--modal-overlay)] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shipping-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative bg-[var(--glass-bg)] backdrop-blur-xl border border-[var(--border-color)] rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center justify-between bg-blue-500/5">
          <h2 id="shipping-modal-title" className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Truck className="w-5 h-5 text-[var(--accent-primary)]" />
            <span>{t('shipping_modal_title')}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 rounded-lg"
            aria-label={t('cancel_btn')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <div className="flex bg-[var(--bg-secondary)] rounded-xl p-1 gap-1 border border-[var(--border-color)]">
            {SHIPPING_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setActiveTab(type)}
                className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
                  activeTab === type
                    ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                }`}
              >
                {t(TAB_KEYS[type])}
              </button>
            ))}
          </div>

          <InfoBanner>
            {activeTab === 'shipping' ? t('help_shipping_intro') : t('help_packaging_intro')}
          </InfoBanner>

          {optionsList.some((o) => o.id.startsWith('demo-')) && (
            <InfoBanner>{t('demo_catalog_notice')}</InfoBanner>
          )}

          <form
            onSubmit={handleSubmit}
            className="p-4 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-[var(--text-primary)]">
                {editingId ? t('edit_item') : t('add_new')} — {t(TAB_KEYS[activeTab])}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setFormState(INITIAL_FORM_STATE);
                  }}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline"
                >
                  {t('cancel_edit_btn')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="ship_nome">
                  {t('item_label_name')} *
                </label>
                <input
                  id="ship_nome"
                  name="nome"
                  value={formState.nome}
                  onChange={handleFormChange}
                  placeholder={t('item_label_name')}
                  className="modal-input"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="ship_preco">
                  {t('price_label')} ({curSymbol}) *
                </label>
                <input
                  id="ship_preco"
                  name="preco"
                  value={formState.preco}
                  onChange={handleFormChange}
                  placeholder="0.00"
                  type="text"
                  inputMode="decimal"
                  className="modal-input"
                  required
                />
              </div>

              {activeTab === 'packaging' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="ship_qtd">
                      {t('pack_qty')} *
                    </label>
                    <input
                      id="ship_qtd"
                      name="qtd"
                      value={formState.qtd}
                      onChange={handleFormChange}
                      placeholder="1"
                      type="text"
                      inputMode="numeric"
                      className="modal-input"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="ship_discount">
                      {t('supplier_discount_pct')}
                    </label>
                    <input
                      id="ship_discount"
                      name="discount"
                      value={formState.discount}
                      onChange={handleFormChange}
                      placeholder="0"
                      type="text"
                      inputMode="decimal"
                      className="modal-input"
                    />
                    <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                      {t('help_supplier_discount')}
                    </p>
                  </div>
                </>
              )}
            </div>

            <button type="submit" className="btn-primary w-full text-sm font-semibold">
              {editingId ? t('update_btn') : t('save_btn')}
            </button>
          </form>

          <div className="space-y-2.5">
            {optionsList.length > 0 ? (
              optionsList.map((option) => (
                <div
                  key={option.id}
                  className="flex justify-between items-center gap-3 p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)] truncate">{option.nome}</div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5 flex flex-wrap items-center gap-2">
                      {'qtd' in option && <span>({t('qty_short')}: {option.qtd})</span>}
                      <span className="font-semibold text-[var(--text-secondary)] tabular-nums">
                        {curSymbol}
                        {option.preco.toFixed(2)}
                      </span>
                      {'discount' in option && option.discount && option.discount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold">
                          -{option.discount}%
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditClick(option)}
                      className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-blue-500/10"
                      aria-label={t('edit_item')}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(option.id)}
                      className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-red-500/10"
                      aria-label={t('delete_action')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-center text-sm text-[var(--text-muted)] py-8">{t('empty_inventory')}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
