import React, { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Package, Pencil, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type {
  CurrencyCode,
  FinishingCalcMode,
  FinishingOption,
  LiquidMaterial,
  MaterialType,
  MaterialsCatalog,
  RigidSheetMaterial,
  RollMaterial,
  UnitKey,
  UnitMaterial,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import { CURRENCIES, UNITS } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { createId, parseNum } from '@/engine/numbers';
import { downloadSupplierCsvTemplate, parseSupplierCatalogCsv } from '@/utils/catalogImport';
import { InfoBanner } from './HelpTip';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';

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

const MATERIAL_TYPES: MaterialType[] = ['vinil', 'chapas', 'laminacao', 'tinta', 'acabamentos', 'extras'];

const TAB_KEYS: Record<
  MaterialType,
  'tab_vinyl' | 'tab_sheets' | 'tab_lamination' | 'tab_ink' | 'tab_finishings' | 'tab_extras'
> = {
  vinil: 'tab_vinyl',
  chapas: 'tab_sheets',
  laminacao: 'tab_lamination',
  tinta: 'tab_ink',
  acabamentos: 'tab_finishings',
  extras: 'tab_extras',
};

const MATERIAL_HELP_KEYS: Record<
  MaterialType,
  | 'help_mat_roll_intro'
  | 'help_mat_sheet_intro'
  | 'help_mat_ink_intro'
  | 'help_mat_finishing_intro'
  | 'help_mat_extras_intro'
> = {
  vinil: 'help_mat_roll_intro',
  laminacao: 'help_mat_roll_intro',
  chapas: 'help_mat_sheet_intro',
  tinta: 'help_mat_ink_intro',
  acabamentos: 'help_mat_finishing_intro',
  extras: 'help_mat_extras_intro',
};

const FINISHING_MODES: Array<{ value: FinishingCalcMode; key: 'fin_mode_linear' | 'fin_mode_spacing' | 'fin_mode_m2' | 'fin_mode_unit' }> = [
  { value: 'per_linear_meter', key: 'fin_mode_linear' },
  { value: 'per_spacing_perimeter', key: 'fin_mode_spacing' },
  { value: 'per_m2', key: 'fin_mode_m2' },
  { value: 'per_unit', key: 'fin_mode_unit' },
];

interface FormState {
  nome: string;
  largura: string;
  comprimento: string;
  espessuraMm: string;
  ml: string;
  qtd: string;
  preco: string;
  discount: string;
  finMode: FinishingCalcMode;
  spacingCm: string;
}

const INITIAL_FORM_STATE: FormState = {
  nome: '',
  largura: '',
  comprimento: '',
  espessuraMm: '',
  ml: '',
  qtd: '',
  preco: '',
  discount: '',
  finMode: 'per_linear_meter',
  spacingCm: '50',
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
  const csvInputRef = useRef<HTMLInputElement>(null);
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

  const unitConfig = UNITS[unit];
  const curSymbol = CURRENCIES[currency].symbol;

  const handleEditClick = (
    item: RollMaterial | RigidSheetMaterial | LiquidMaterial | FinishingOption | UnitMaterial
  ) => {
    setEditingId(item.id);
    setFormState({
      nome: item.nome,
      preco: String(item.preco),
      largura: 'largura' in item ? String(Number((item.largura / unitConfig.conversion).toFixed(2))) : '',
      comprimento: 'comprimento' in item ? String(Number((item.comprimento / unitConfig.conversion).toFixed(2))) : '',
      espessuraMm: 'espessuraMm' in item && item.espessuraMm ? String(item.espessuraMm) : '',
      ml: 'ml' in item ? String(item.ml) : '',
      qtd: 'qtd' in item ? String(item.qtd) : '',
      discount: item.discount && item.discount > 0 ? String(item.discount) : '',
      finMode: 'mode' in item ? item.mode : 'per_linear_meter',
      spacingCm: 'spacingCm' in item && item.spacingCm ? String(item.spacingCm) : '50',
    });
  };

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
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

    const currentItems = materials[activeTab] ?? [];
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
    } else if (activeTab === 'chapas') {
      const larguraRaw = parseNum(formState.largura);
      const comprimentoRaw = parseNum(formState.comprimento);
      if (larguraRaw <= 0 || comprimentoRaw <= 0) {
        showToast(t('toast_validation_material'), 'error');
        return;
      }
      const espessura = formState.espessuraMm.trim() ? parseNum(formState.espessuraMm) : undefined;
      const nextItem: RigidSheetMaterial = {
        id: editingId ?? createId('sht'),
        nome,
        preco,
        largura: larguraRaw * unitConfig.conversion,
        comprimento: comprimentoRaw * unitConfig.conversion,
        espessuraMm: espessura && espessura > 0 ? espessura : undefined,
        discount,
      };
      const chapas = materials.chapas ?? [];
      const nextList = editingId
        ? chapas.map((m) => (m.id === editingId ? nextItem : m))
        : [...chapas, nextItem];
      setMaterials('chapas', nextList);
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
    } else if (activeTab === 'acabamentos') {
      const spacing = formState.finMode === 'per_spacing_perimeter' ? parseNum(formState.spacingCm) : undefined;
      if (formState.finMode === 'per_spacing_perimeter' && (!spacing || spacing <= 0)) {
        showToast(t('toast_validation_material'), 'error');
        return;
      }
      const nextItem: FinishingOption = {
        id: editingId ?? createId('fin'),
        nome,
        mode: formState.finMode,
        preco,
        spacingCm: spacing,
        discount,
      };
      const acabamentos = materials.acabamentos ?? [];
      const nextList = editingId
        ? acabamentos.map((m) => (m.id === editingId ? nextItem : m))
        : [...acabamentos, nextItem];
      setMaterials('acabamentos', nextList);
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
        } else if (activeTab === 'chapas') {
          setMaterials('chapas', (materials.chapas ?? []).filter((m) => m.id !== id));
        } else if (activeTab === 'laminacao') {
          setMaterials('laminacao', materials.laminacao.filter((m) => m.id !== id));
        } else if (activeTab === 'tinta') {
          setMaterials('tinta', materials.tinta.filter((m) => m.id !== id));
        } else if (activeTab === 'acabamentos') {
          setMaterials('acabamentos', (materials.acabamentos ?? []).filter((m) => m.id !== id));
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

  const handleCsvFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onerror = () => showToast(t('csv_import_empty'), 'error');
    reader.onload = (e) => {
      const text = typeof e.target?.result === 'string' ? e.target.result : '';
      const result = parseSupplierCatalogCsv(text, activeTab);
      if (result.items.length === 0) {
        showToast(t('csv_import_empty'), 'error');
        return;
      }

      const existing = materials[activeTab] ?? [];
      const mergedMap = new Map<string, (typeof existing)[number]>();
      for (const item of existing) {
        mergedMap.set(item.nome.trim().toLowerCase(), item);
      }
      for (const imported of result.items) {
        const key = imported.nome.trim().toLowerCase();
        const prev = mergedMap.get(key);
        mergedMap.set(key, prev ? { ...imported, id: prev.id } : imported);
      }

      setMaterials(
        activeTab,
        Array.from(mergedMap.values()) as MaterialsCatalog[typeof activeTab]
      );
      showToast(t('csv_import_success', { n: result.items.length }), 'success');
    };
    reader.readAsText(file);
  };

  const itemsList = materials[activeTab] ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--modal-overlay)] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="materials-modal-title"
      onClick={onClose}
    >
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleCsvFileChange}
        className="hidden"
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative bg-[var(--glass-bg)] backdrop-blur-xl border border-[var(--border-color)] rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2 bg-blue-500/5">
          <h2 id="materials-modal-title" className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Package className="w-5 h-5 text-[var(--accent-primary)]" />
            <span>{t('materials_modal_title')}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadSupplierCsvTemplate(activeTab)}
              className="btn-outline btn-sm text-xs flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t('csv_template_btn')}</span>
            </button>
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="btn-outline btn-sm text-xs flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{t('csv_import_btn')}</span>
            </button>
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
          <div className="flex flex-wrap bg-[var(--bg-secondary)] rounded-xl p-1 gap-1 border border-[var(--border-color)]">
            {MATERIAL_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setActiveTab(type)}
                className={`flex-1 min-w-[100px] py-2 px-2.5 text-xs font-semibold rounded-lg transition-all ${
                  activeTab === type
                    ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
                }`}
              >
                {t(TAB_KEYS[type])}
              </button>
            ))}
          </div>

          {itemsList.some((m) => m.id.startsWith('demo-')) && (
            <InfoBanner>{t('demo_catalog_notice')}</InfoBanner>
          )}

          <InfoBanner>{t(MATERIAL_HELP_KEYS[activeTab])}</InfoBanner>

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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="mat_nome">
                  {t('item_label_name')} *
                </label>
                <input
                  id="mat_nome"
                  name="nome"
                  value={formState.nome}
                  onChange={handleFormChange}
                  placeholder={t('item_label_name')}
                  className="modal-input"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="mat_preco">
                  {t('price_label')} ({curSymbol}) *
                </label>
                <input
                  id="mat_preco"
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

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="mat_discount">
                  {t('supplier_discount_pct')}
                </label>
                <input
                  id="mat_discount"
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

              {(activeTab === 'vinil' || activeTab === 'laminacao' || activeTab === 'chapas') && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="mat_largura">
                      {t('roll_width')} ({unitConfig.defaultUnit}) *
                    </label>
                    <input
                      id="mat_largura"
                      name="largura"
                      value={formState.largura}
                      onChange={handleFormChange}
                      placeholder="0.00"
                      type="text"
                      inputMode="decimal"
                      className="modal-input"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="mat_comprimento">
                      {t('roll_length')} ({unitConfig.defaultUnit}) *
                    </label>
                    <input
                      id="mat_comprimento"
                      name="comprimento"
                      value={formState.comprimento}
                      onChange={handleFormChange}
                      placeholder="0.00"
                      type="text"
                      inputMode="decimal"
                      className="modal-input"
                      required
                    />
                  </div>
                </>
              )}

              {activeTab === 'chapas' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="mat_espessura">
                    {t('sheet_thickness_mm')}
                  </label>
                  <input
                    id="mat_espessura"
                    name="espessuraMm"
                    value={formState.espessuraMm}
                    onChange={handleFormChange}
                    placeholder="5"
                    type="text"
                    inputMode="decimal"
                    className="modal-input"
                  />
                </div>
              )}

              {activeTab === 'tinta' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="mat_ml">
                    {t('volume_ml')} *
                  </label>
                  <input
                    id="mat_ml"
                    name="ml"
                    value={formState.ml}
                    onChange={handleFormChange}
                    placeholder="1000"
                    type="text"
                    inputMode="decimal"
                    className="modal-input"
                    required
                  />
                </div>
              )}

              {activeTab === 'acabamentos' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="mat_finMode">
                      {t('finishing_mode_label')}
                    </label>
                    <select
                      id="mat_finMode"
                      name="finMode"
                      value={formState.finMode}
                      onChange={handleFormChange}
                      className="modal-input"
                    >
                      {FINISHING_MODES.map((m) => (
                        <option key={m.value} value={m.value}>
                          {t(m.key)}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                      {t('help_finishing_mode')}
                    </p>
                  </div>
                  {formState.finMode === 'per_spacing_perimeter' && (
                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="mat_spacingCm">
                        {t('spacing_cm_label')} *
                      </label>
                      <input
                        id="mat_spacingCm"
                        name="spacingCm"
                        value={formState.spacingCm}
                        onChange={handleFormChange}
                        placeholder="50"
                        type="text"
                        inputMode="decimal"
                        className="modal-input"
                        required
                      />
                      <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                        {t('help_spacing_cm')}
                      </p>
                    </div>
                  )}
                </>
              )}

              {activeTab === 'extras' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="mat_qtd">
                    {t('pack_qty')} *
                  </label>
                  <input
                    id="mat_qtd"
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
                  const thick = 'espessuraMm' in mat && mat.espessuraMm ? ` • ${mat.espessuraMm}mm` : '';
                  details = `${(mat.largura / unitConfig.conversion).toFixed(2)} x ${(
                    mat.comprimento / unitConfig.conversion
                  ).toFixed(2)} ${unitConfig.defaultUnit}${thick}`;
                } else if ('ml' in mat) {
                  details = `${mat.ml} ml`;
                } else if ('mode' in mat) {
                  const modeObj = FINISHING_MODES.find((fm) => fm.value === mat.mode);
                  const modeLabel = modeObj ? t(modeObj.key) : mat.mode;
                  details = mat.spacingCm ? `${modeLabel} (${mat.spacingCm} cm)` : modeLabel;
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
                        <span className="font-semibold text-[var(--text-secondary)] tabular-nums">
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
