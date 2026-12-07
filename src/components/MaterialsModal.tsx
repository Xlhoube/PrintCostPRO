import React, { useEffect, useState } from 'react';
import { Package, Pencil, Sparkles, Trash2, X } from 'lucide-react';
import type {
  CurrencyCode,
  LiquidMaterial,
  MaterialType,
  MaterialsCatalog,
  RollMaterial,
  UnitKey,
  UnitMaterial,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import { CURRENCIES, UNITS } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { createId, parseNum } from '@/engine/numbers';

interface MaterialsModalProps {
  isOpen: boolean;
  onClose: () => void;
  materials: MaterialsCatalog;
  setMaterials: <K extends MaterialType>(type: K, newMaterials: MaterialsCatalog[K]) => void;
  onRequestLoadDemo: () => void;
  onRequestConfirm: (message: string, onConfirm: () => void, danger?: boolean) => void;
  t: TranslatorFn;
  unit: UnitKey;
  currency: CurrencyCode;
  showToast: (message: string, type?: ToastType) => void;
}

const MATERIAL_TYPES: MaterialType[] = ['vinil', 'laminacao', 'tinta', 'extras'];

const TAB_KEYS: Record<MaterialType, 'tab_vinyl' | 'tab_lamination' | 'tab_ink' | 'tab_extras'> = {
  vinil: 'tab_vinyl',
  laminacao: 'tab_lamination',
  tinta: 'tab_ink',
  extras: 'tab_extras',
};

interface FormState {
  nome: string;
  largura: string;
  comprimento: string;
  ml: string;
  qtd: string;
  preco: string;
  discount: string;
}

const INITIAL_FORM_STATE: FormState = {
  nome: '',
  largura: '',
  comprimento: '',
  ml: '',
  qtd: '',
  preco: '',
  discount: '',
};

export const MaterialsModal: React.FC<MaterialsModalProps> = ({
  isOpen,
  onClose,
  materials,
  setMaterials,
  onRequestLoadDemo,
  onRequestConfirm,
  t,
  unit,
  currency,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<MaterialType>('vinil');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState>(INITIAL_FORM_STATE);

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

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const unitConfig = UNITS[unit];
  const curSymbol = CURRENCIES[currency].symbol;

  const handleEditClick = (item: RollMaterial | LiquidMaterial | UnitMaterial) => {
    setEditingId(item.id);
    setFormState({
      nome: item.nome,
      preco: String(item.preco),
      largura: 'largura' in item ? String(Number((item.largura / unitConfig.conversion).toFixed(2))) : '',
      comprimento: 'comprimento' in item ? String(Number((item.comprimento / unitConfig.conversion).toFixed(2))) : '',
      ml: 'ml' in item ? String(item.ml) : '',
      qtd: 'qtd' in item ? String(item.qtd) : '',
      discount: item.discount && item.discount > 0 ? String(item.discount) : '',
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

    const rawDiscount = formState.discount.trim() === '' ? undefined : parseNum(formState.discount);
    if (rawDiscount !== undefined && (rawDiscount < 0 || rawDiscount > 100)) {
      showToast(t('toast_validation_material'), 'error');
      return;
    }
    const discount = rawDiscount && rawDiscount > 0 ? rawDiscount : undefined;

    const currentItems = materials[activeTab];
    const hasDuplicateName = currentItems.some(
      (item) => item.id !== editingId && item.nome.trim().toLowerCase() === nome.toLowerCase()
    );
    if (hasDuplicateName) {
      showToast(t('duplicate_name_warning'), 'warning');
    }

    if (activeTab === 'vinil' || activeTab === 'laminacao') {
      const larguraRaw = parseNum(formState.largura);
      const comprimentoRaw = parseNum(formState.comprimento);
      if (larguraRaw <= 0 || comprimentoRaw <= 0) {
        showToast(t('toast_validation_material'), 'error');
        return;
      }
      const nextItem: RollMaterial = {
        id: editingId ?? createId(activeTab === 'vinil' ? 'vin' : 'lam'),
        nome,
        preco,
        largura: larguraRaw * unitConfig.conversion,
        comprimento: comprimentoRaw * unitConfig.conversion,
        discount,
      };
      const nextList = editingId
        ? materials[activeTab].map((m) => (m.id === editingId ? nextItem : m))
        : [...materials[activeTab], nextItem];
      setMaterials(activeTab, nextList);
    } else if (activeTab === 'tinta') {
      const ml = parseNum(formState.ml);
      if (ml <= 0) {
        showToast(t('toast_validation_material'), 'error');
        return;
      }
      const nextItem: LiquidMaterial = {
        id: editingId ?? createId('ink'),
        nome,
        preco,
        ml,
        discount,
      };
      const nextList = editingId
        ? materials.tinta.map((m) => (m.id === editingId ? nextItem : m))
        : [...materials.tinta, nextItem];
      setMaterials('tinta', nextList);
    } else {
      const qtd = Math.floor(parseNum(formState.qtd));
      if (qtd <= 0) {
        showToast(t('toast_validation_material'), 'error');
        return;
      }
      const nextItem: UnitMaterial = {
        id: editingId ?? createId('ext'),
        nome,
        preco,
        qtd,
        discount,
      };
      const nextList = editingId
        ? materials.extras.map((m) => (m.id === editingId ? nextItem : m))
        : [...materials.extras, nextItem];
      setMaterials('extras', nextList);
    }

    setFormState(INITIAL_FORM_STATE);
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    onRequestConfirm(
      t('confirm_delete_material'),
      () => {
        if (activeTab === 'vinil') {
          setMaterials('vinil', materials.vinil.filter((m) => m.id !== id));
        } else if (activeTab === 'laminacao') {
          setMaterials('laminacao', materials.laminacao.filter((m) => m.id !== id));
        } else if (activeTab === 'tinta') {
          setMaterials('tinta', materials.tinta.filter((m) => m.id !== id));
        } else {
          setMaterials('extras', materials.extras.filter((m) => m.id !== id));
        }
        if (editingId === id) {
          setEditingId(null);
          setFormState(INITIAL_FORM_STATE);
        }
      },
      true
    );
  };

  const itemsList = materials[activeTab];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--modal-overlay)] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="relative bg-[var(--glass-bg)] backdrop-blur-xl border border-[var(--border-color)] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center justify-between bg-blue-500/5">
          <h2 className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Package className="w-5 h-5 text-[var(--accent-primary)]" />
            <span>{t('materials_modal_title')}</span>
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRequestLoadDemo}
              className="btn-outline btn-sm text-xs flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{t('load_demo_catalog')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 rounded-lg"
              aria-label={t('cancel_btn')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <div className="flex flex-wrap sm:flex-nowrap bg-[var(--bg-secondary)] rounded-xl p-1 gap-1 border border-[var(--border-color)]">
            {MATERIAL_TYPES.map((type) => (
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                name="nome"
                value={formState.nome}
                onChange={handleFormChange}
                placeholder={t('item_label_name')}
                className="modal-input"
                required
              />
              <input
                name="preco"
                value={formState.preco}
                onChange={handleFormChange}
                placeholder={`${t('price_label')} (${curSymbol})`}
                type="text"
                inputMode="decimal"
                className="modal-input"
                required
              />
              <input
                name="discount"
                value={formState.discount}
                onChange={handleFormChange}
                placeholder={t('supplier_discount_pct')}
                type="text"
                inputMode="decimal"
                className="modal-input"
              />

              {(activeTab === 'vinil' || activeTab === 'laminacao') && (
                <>
                  <input
                    name="largura"
                    value={formState.largura}
                    onChange={handleFormChange}
                    placeholder={`${t('roll_width')} (${unitConfig.defaultUnit})`}
                    type="text"
                    inputMode="decimal"
                    className="modal-input"
                    required
                  />
                  <input
                    name="comprimento"
                    value={formState.comprimento}
                    onChange={handleFormChange}
                    placeholder={`${t('roll_length')} (${unitConfig.defaultUnit})`}
                    type="text"
                    inputMode="decimal"
                    className="modal-input"
                    required
                  />
                </>
              )}

              {activeTab === 'tinta' && (
                <input
                  name="ml"
                  value={formState.ml}
                  onChange={handleFormChange}
                  placeholder={t('volume_ml')}
                  type="text"
                  inputMode="decimal"
                  className="modal-input"
                  required
                />
              )}

              {activeTab === 'extras' && (
                <input
                  name="qtd"
                  value={formState.qtd}
                  onChange={handleFormChange}
                  placeholder={t('pack_qty')}
                  type="text"
                  inputMode="numeric"
                  className="modal-input"
                  required
                />
              )}
            </div>

            <button type="submit" className="btn-primary w-full text-sm font-semibold">
              {editingId ? t('update_btn') : t('save_btn')}
            </button>
          </form>

          <div className="space-y-2.5">
            {itemsList.length > 0 ? (
              itemsList.map((mat) => {
                let details = '';
                if ('largura' in mat) {
                  details = `${(mat.largura / unitConfig.conversion).toFixed(2)} x ${(
                    mat.comprimento / unitConfig.conversion
                  ).toFixed(2)} ${unitConfig.defaultUnit}`;
                } else if ('ml' in mat) {
                  details = `${mat.ml} ml`;
                } else if ('qtd' in mat) {
                  details = `${t('qty_short')}: ${mat.qtd}`;
                }

                return (
                  <div
                    key={mat.id}
                    className="flex justify-between items-center gap-3 p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text-primary)] truncate">{mat.nome}</div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5 flex flex-wrap items-center gap-2">
                        <span>({details})</span>
                        <span className="font-semibold text-[var(--text-secondary)]">
                          {curSymbol}
                          {mat.preco.toFixed(2)}
                        </span>
                        {mat.discount && mat.discount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold">
                            -{mat.discount}%
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditClick(mat)}
                        className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-blue-500/10"
                        aria-label={t('edit_item')}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(mat.id)}
                        className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-red-500/10"
                        aria-label={t('delete_action')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-center text-sm text-[var(--text-muted)] py-8">{t('empty_inventory')}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
