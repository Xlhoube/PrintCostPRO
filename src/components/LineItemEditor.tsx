import React, { useRef } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Cpu,
  DollarSign,
  ImagePlus,
  Lock,
  Package,
  Plus,
  Ruler,
  Scissors,
  Settings,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type {
  BillingMode,
  BusinessSettings,
  InkMode,
  Language,
  LineItemCalculation,
  LineItemInput,
  LogisticsCatalog,
  MachineProfile,
  MaterialsCatalog,
  RollMode,
  SheetBillingMode,
  SubstrateType,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import { UNITS } from '@/i18n';
import { parseNonNegative, parsePositiveInt } from '@/engine/numbers';
import { compressLogoFile } from '@/utils/imageUpload';
import { Card } from './Card';
import { RollNestingPreview } from './RollNestingPreview';
import { SheetNestingPreview } from './SheetNestingPreview';
import { QuantityTiersCard } from './QuantityTiersCard';
import { HelpTip } from './HelpTip';

const AREA_LOCALES: Record<Language, string> = {
  pt: 'pt-PT',
  es: 'es-ES',
  fr: 'fr-FR',
  en: 'en-US',
};

const formatArea = (val: number, lang: Language): string =>
  new Intl.NumberFormat(AREA_LOCALES[lang] ?? 'pt-PT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);

interface LineItemEditorProps {
  item: LineItemInput;
  itemIndex: number;
  calc: LineItemCalculation;
  materials: MaterialsCatalog;
  logistics: LogisticsCatalog;
  machines: MachineProfile[];
  businessSettings: BusinessSettings;
  onChange: (updater: (prev: LineItemInput) => LineItemInput) => void;
  onApplyTierToast: (qty: number) => void;
  onOpenMaterialsModal: () => void;
  onOpenShippingModal: () => void;
  quantityTiersAllowed?: boolean;
  onUpgradeRequest?: () => void;
  currencySymbol: string;
  formatCurrency: (val: number) => string;
  t: TranslatorFn;
  lang: Language;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  quoteItems?: Array<{ id: string; label: string }>;
  onSelectItem?: (id: string) => void;
}

const BillingModeToggle: React.FC<{
  value: BillingMode;
  onChange: (mode: BillingMode) => void;
  t: TranslatorFn;
}> = ({ value, onChange, t }) => (
  <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-tertiary)]/70 p-0.5 text-[11px] shrink-0">
    <button
      type="button"
      onClick={() => onChange('per_job')}
      className={`px-2 py-1 rounded-md font-semibold transition-all ${
        value === 'per_job'
          ? 'bg-[var(--accent-primary)] text-white shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
      }`}
    >
      {t('billing_per_job')}
    </button>
    <button
      type="button"
      onClick={() => onChange('per_unit')}
      className={`px-2 py-1 rounded-md font-semibold transition-all ${
        value === 'per_unit'
          ? 'bg-[var(--accent-primary)] text-white shadow-xs'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
      }`}
    >
      {t('billing_per_unit')}
    </button>
  </div>
);

interface SelectByIdProps {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ id: string; nome: string }>;
  emptyLabel: string;
}

const SelectById: React.FC<SelectByIdProps> = ({
  id,
  label,
  value,
  onChange,
  options,
  emptyLabel,
}) => (
  <div className="w-full">
    {label && (
      <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor={id}>
        {label}
      </label>
    )}
    <div className="relative">
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-10 pl-3 pr-9 text-sm bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg appearance-none cursor-pointer"
      >
        <option value="">{emptyLabel}</option>
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.nome}
          </option>
        ))}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-[var(--text-secondary)]">
        <ChevronDown className="w-4 h-4" />
      </div>
    </div>
  </div>
);

export const LineItemEditor: React.FC<LineItemEditorProps> = ({
  item,
  itemIndex,
  calc,
  materials,
  logistics,
  machines,
  businessSettings,
  onChange,
  onApplyTierToast,
  onOpenMaterialsModal,
  onOpenShippingModal,
  quantityTiersAllowed = true,
  onUpgradeRequest,
  currencySymbol,
  formatCurrency,
  t,
  lang,
  onShowToast,
  quoteItems,
  onSelectItem,
}) => {
  const unitMeta = UNITS[item.unit] ?? UNITS.metric;
  const piecesSold = parsePositiveInt(item.piecesSold, 1);
  const artworkInputRef = useRef<HTMLInputElement | null>(null);

  const handleArtworkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await compressLogoFile(file);
    if (res.ok) {
      onChange((prev) => ({
        ...prev,
        artworkDataUrl: res.dataUrl,
        artworkFileName: file.name,
      }));
    } else {
      onShowToast?.(t('logo_invalid_format'), 'error');
    }
  };

  const handleField = <K extends keyof LineItemInput>(field: K, value: LineItemInput[K]) => {
    onChange((prev) => ({ ...prev, [field]: value }));
  };

  const handlePiecesChange = (rawQty: string) => {
    const nextPieces = parsePositiveInt(rawQty, 1);
    onChange((prev) => {
      if (prev.priceSource === 'unit') {
        const unitVal = parseNonNegative(prev.unitSalePrice);
        return {
          ...prev,
          piecesSold: rawQty,
          salePrice: prev.unitSalePrice.trim() === '' ? '' : (unitVal * nextPieces).toFixed(2),
        };
      }
      const totalVal = parseNonNegative(prev.salePrice);
      return {
        ...prev,
        piecesSold: rawQty,
        unitSalePrice: prev.salePrice.trim() === '' ? '' : (totalVal / nextPieces).toFixed(2),
      };
    });
  };

  const handleUnitPriceChange = (rawUnit: string) => {
    const unitVal = parseNonNegative(rawUnit);
    onChange((prev) => ({
      ...prev,
      priceSource: 'unit',
      unitSalePrice: rawUnit,
      salePrice: rawUnit.trim() === '' ? '' : (unitVal * piecesSold).toFixed(2),
    }));
  };

  const handleTotalPriceChange = (rawTotal: string) => {
    const totalVal = parseNonNegative(rawTotal);
    onChange((prev) => ({
      ...prev,
      priceSource: 'total',
      salePrice: rawTotal,
      unitSalePrice: rawTotal.trim() === '' ? '' : (totalVal / piecesSold).toFixed(2),
    }));
  };

  const handleApplySuggestedPrice = () => {
    if (calc.pricing.suggestedTotalPrice <= 0) return;
    const totalStr = calc.pricing.suggestedTotalPrice.toFixed(2);
    const unitStr = calc.pricing.suggestedUnitPrice.toFixed(2);
    onChange((prev) => ({
      ...prev,
      priceSource: 'total',
      salePrice: totalStr,
      unitSalePrice: unitStr,
    }));
  };

  const handleApplyTier = (quantity: number, totalPrice: number, unitPrice: number) => {
    onChange((prev) => ({
      ...prev,
      piecesSold: String(quantity),
      priceSource: 'total',
      salePrice: totalPrice.toFixed(2),
      unitSalePrice: unitPrice.toFixed(2),
    }));
    onApplyTierToast(quantity);
  };

  const printMachines = machines.filter((m) => (m.category ?? 'print') === 'print');
  const cutMachines = machines.filter((m) => m.category === 'cut');
  const selectedMachine = machines.find((m) => m.id === item.machineId);
  const selectedCutter = cutMachines.find((m) => m.id === item.cutterMachineId);

  const handleMachineChange = (machineId: string) => {
    const m = machines.find((x) => x.id === machineId);
    const keyword = m?.nome.toLowerCase().split(' ')[1] ?? '';
    const resolvedInkId = m
      ? m.defaultInkId ||
        (keyword
          ? materials.tinta.find((ink) => ink.nome.toLowerCase().includes(keyword))?.id
          : undefined) ||
        materials.tinta[0]?.id ||
        ''
      : '';
    const firstMode = m?.printModes?.[0];
    const resolvedInkMl = firstMode?.inkMlPerM2 ?? m?.defaultInkMlPerM2;
    onChange((prev) => ({
      ...prev,
      machineId,
      machineModeId: firstMode?.id ?? '',
      inkId: resolvedInkId,
      inkMode: m
        ? ('machine' as InkMode)
        : prev.inkMode === 'machine'
        ? ('ml_per_m2' as InkMode)
        : prev.inkMode,
      ...(resolvedInkMl !== undefined && resolvedInkMl > 0
        ? { inkValue: String(resolvedInkMl) }
        : {}),
      useSpecialInk: false,
      specialInkSelections: {},
      specialInkMlPerM2:
        m?.specialInkMlPerM2 !== undefined && m.specialInkMlPerM2 > 0
          ? String(m.specialInkMlPerM2)
          : '',
      ...(m?.defaultRollMarginMm !== undefined
        ? { rollMarginMm: String(m.defaultRollMarginMm) }
        : {}),
    }));
  };

  const handleMachineModeChange = (modeId: string) => {
    const mode = selectedMachine?.printModes?.find((pm) => pm.id === modeId);
    const nextInkMl = mode?.inkMlPerM2 ?? selectedMachine?.defaultInkMlPerM2;
    onChange((prev) => ({
      ...prev,
      machineModeId: modeId,
      ...(nextInkMl !== undefined && nextInkMl > 0
        ? { inkValue: String(nextInkMl) }
        : {}),
    }));
  };

  const handleCutterChange = (cutterId: string) => {
    const cutter = cutMachines.find((x) => x.id === cutterId);
    const firstMode = cutter?.printModes?.[0];
    onChange((prev) => ({
      ...prev,
      cutterMachineId: cutterId,
      cutterModeId: firstMode?.id ?? '',
      ...(!prev.machineId && cutter?.defaultRollMarginMm !== undefined
        ? { rollMarginMm: String(cutter.defaultRollMarginMm) }
        : {}),
    }));
  };

  const handleCutterModeChange = (modeId: string) => {
    onChange((prev) => ({
      ...prev,
      cutterModeId: modeId,
    }));
  };
  const activeRollNesting =
    item.substrateType === 'roll'
      ? calc.costs.breakdown.vinil?.nesting ?? calc.costs.breakdown.lamination?.nesting ?? null
      : null;
  const activeRollNestingName =
    calc.costs.breakdown.vinil?.nesting
      ? calc.costs.breakdown.vinil.name
      : calc.costs.breakdown.lamination?.name ?? '';

  const activeSheetNesting =
    item.substrateType === 'sheet' ? calc.costs.breakdown.sheet?.nesting ?? null : null;
  const activeSheetNestingName = calc.costs.breakdown.sheet?.name ?? '';

  const effectivePrintedAreaM2 = calc.printedAreaM2 * (item.doubleSided ? 2 : 1);

  return (
    <div className="space-y-6">
      {/* 1. Item Specs */}
      <Card
        title={`${t('job_specs_title')} — #${itemIndex + 1}`}
        icon={<Ruler className="w-4 h-4" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-6">
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="item_name">
              {t('item_name')}
            </label>
            <input
              id="item_name"
              type="text"
              value={item.name}
              onChange={(e) => handleField('name', e.target.value)}
              placeholder={t('item_name_placeholder')}
              className="w-full h-10 px-3 text-sm"
            />
          </div>

          <div className="md:col-span-6 grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="item_width">
                {unitMeta.label[lang]}
              </label>
              <input
                id="item_width"
                type="text"
                inputMode="decimal"
                value={item.width}
                onChange={(e) => handleField('width', e.target.value)}
                placeholder="0.00"
                className="w-full h-10 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="item_height">
                {unitMeta.labelHeight[lang]}
              </label>
              <input
                id="item_height"
                type="text"
                inputMode="decimal"
                value={item.height}
                onChange={(e) => handleField('height', e.target.value)}
                placeholder="0.00"
                className="w-full h-10 px-3 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="item_pieces">
              {t('pieces_qty')}
            </label>
            <input
              id="item_pieces"
              type="number"
              min={1}
              step={1}
              value={item.piecesSold}
              onChange={(e) => handlePiecesChange(e.target.value)}
              className="w-full h-10 px-3 text-sm font-semibold"
            />
          </div>

          <div
            className={`h-10 px-3 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
              item.doubleSided
                ? 'border-[var(--accent-primary)] bg-blue-500/10 text-[var(--accent-primary)]'
                : 'border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]'
            }`}
          >
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer select-none min-w-0 flex-1">
              <input
                type="checkbox"
                checked={item.doubleSided}
                onChange={(e) => handleField('doubleSided', e.target.checked)}
                className="w-4 h-4 accent-[var(--accent-primary)] rounded shrink-0"
              />
              <span className="truncate">{t('double_sided')}</span>
            </label>
            <HelpTip title={t('double_sided')} text={t('help_double_sided')} />
          </div>

          <div className="px-3.5 py-2 rounded-lg bg-[var(--bg-tertiary)]/60 border border-[var(--border-color)]">
            <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase text-[var(--text-muted)]">
              <span className="truncate">{t('total_printed_area')}</span>
              {item.doubleSided && (
                <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-[var(--accent-primary)] text-[9px] font-bold shrink-0">
                  ×2
                </span>
              )}
            </div>
            <div className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
              {formatArea(effectivePrintedAreaM2, lang)} m²
            </div>
          </div>

          <div className="px-3.5 py-2 rounded-lg bg-blue-500/5 border border-blue-500/20">
            <div className="text-[10px] font-bold uppercase text-[var(--accent-primary)] flex items-center justify-between gap-1">
              <span className="truncate">{t('billed_roll_area')}</span>
              <HelpTip title={t('billed_roll_area')} text={t('help_billed_area')} />
            </div>
            <div className="text-sm font-bold text-[var(--accent-primary)] tabular-nums">
              {formatArea(calc.billedAreaM2, lang)} m²
            </div>
          </div>
        </div>

        {/* Job Artwork / File Upload for Work Order & Nesting */}
        <div className="mt-4 pt-3.5 border-t border-[var(--border-color)] flex flex-wrap items-center justify-between gap-3">
          <input
            ref={artworkInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleArtworkUpload}
            className="hidden"
          />
          <div className="flex items-center gap-3 min-w-0">
            {item.artworkDataUrl ? (
              <>
                <img
                  src={item.artworkDataUrl}
                  alt={item.artworkFileName || item.name || t('artwork_alt')}
                  className="w-10 h-10 object-contain rounded-lg border border-[var(--border-color)] bg-white shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {item.artworkFileName || t('artwork_loaded')}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {t('artwork_visible_hint')}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <ImagePlus className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                <span>{t('artwork_section_label')}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => artworkInputRef.current?.click()}
              className="btn-outline btn-sm text-xs flex items-center gap-1.5"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{item.artworkDataUrl ? t('artwork_change_btn') : t('artwork_upload_btn')}</span>
            </button>
            {item.artworkDataUrl && (
              <button
                type="button"
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    artworkDataUrl: undefined,
                    artworkFileName: undefined,
                  }))
                }
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 transition-colors"
                title={t('remove_item')}
                aria-label={t('artwork_remove_label')}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 2. Materials, Rigid Sheets, Machine, Finishings & Nesting (Unified inside Article Card) */}
        <div className="mt-6 pt-6 border-t-2 border-[var(--border-color)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Package className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>{t('materials_title')}</span>
            </h3>
            <button
              type="button"
              onClick={onOpenMaterialsModal}
              className="text-xs text-[var(--accent-primary)] hover:underline font-semibold flex items-center gap-1"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t('manage_inventory')}</span>
            </button>
          </div>
        {/* Substrate Type Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-4 border-b border-[var(--border-color)]">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            <span>{t('substrate_type')}</span>
            <HelpTip title={t('substrate_type')} text={t('help_substrate_type')} />
          </span>
          <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-tertiary)]/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleField('substrateType', 'roll' as SubstrateType)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                item.substrateType === 'roll'
                  ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t('substrate_roll')}
            </button>
            <button
              type="button"
              onClick={() => handleField('substrateType', 'sheet' as SubstrateType)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                item.substrateType === 'sheet'
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t('substrate_sheet')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {item.substrateType === 'roll' ? (
            <SelectById
              id="selected_vinil"
              label={t('vinyl')}
              value={item.vinilId}
              onChange={(val) => handleField('vinilId', val)}
              options={materials.vinil}
              emptyLabel={t('select_none')}
            />
          ) : (
            <SelectById
              id="selected_sheet"
              label={t('rigid_sheet')}
              value={item.sheetId}
              onChange={(val) => handleField('sheetId', val)}
              options={materials.chapas ?? []}
              emptyLabel={t('select_none')}
            />
          )}

          <SelectById
            id="selected_lamination"
            label={t('lamination')}
            value={item.laminationId}
            onChange={(val) => handleField('laminationId', val)}
            options={materials.laminacao}
            emptyLabel={t('select_none')}
          />

          <SelectById
            id="selected_machine"
            label={t('machine_select')}
            value={item.machineId}
            onChange={handleMachineChange}
            options={printMachines}
            emptyLabel={t('select_none')}
          />

          <SelectById
            id="selected_cutter"
            label={t('cutter_select_label')}
            value={item.cutterMachineId ?? ''}
            onChange={handleCutterChange}
            options={cutMachines}
            emptyLabel={t('select_none')}
          />
        </div>

        {selectedMachine && (
          <div className="mt-3 px-3.5 py-2.5 rounded-lg bg-[var(--bg-tertiary)]/50 border border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 text-[var(--text-primary)]">
              <Cpu className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
              <strong>{selectedMachine.nome}</strong>
            </div>

            {selectedMachine.printModes && selectedMachine.printModes.length > 0 && (
              <div className="flex items-center gap-1.5">
                <label htmlFor="selected_machine_mode" className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  {t('machine_print_mode_label')}
                </label>
                <select
                  id="selected_machine_mode"
                  value={
                    selectedMachine.printModes.some((pm) => pm.id === item.machineModeId)
                      ? item.machineModeId
                      : ''
                  }
                  onChange={(e) => handleMachineModeChange(e.target.value)}
                  className="h-8 pl-2.5 pr-7 text-xs bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg cursor-pointer"
                >
                  <option value="">{t('machine_print_mode_default')}</option>
                  {selectedMachine.printModes.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {selectedCutter && (
          <div className="mt-2.5 px-3.5 py-2.5 rounded-lg bg-amber-500/5 border border-amber-500/25 flex flex-wrap items-center justify-between gap-2.5 text-xs tabular-nums">
            <div className="flex items-center gap-2 text-[var(--text-secondary)]">
              <Scissors className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                <strong>{selectedCutter.nome}</strong> •{' '}
                {calc.costs.breakdown.cutter
                  ? `${Math.round(calc.costs.breakdown.cutter.totalHours * 60)} min`
                  : ''}{' '}
                •{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatCurrency(calc.costs.breakdown.cutter?.totalCost ?? 0)}
                </strong>
              </span>
            </div>

            {selectedCutter.printModes && selectedCutter.printModes.length > 0 && (
              <div className="flex items-center gap-1.5">
                <label htmlFor="selected_cutter_mode" className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  {t('cut_machine_modes_title')}:
                </label>
                <select
                  id="selected_cutter_mode"
                  value={
                    selectedCutter.printModes.some((pm) => pm.id === item.cutterModeId)
                      ? item.cutterModeId
                      : ''
                  }
                  onChange={(e) => handleCutterModeChange(e.target.value)}
                  className="h-8 pl-2.5 pr-7 text-xs bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg cursor-pointer"
                >
                  <option value="">{t('machine_print_mode_default')}</option>
                  {selectedCutter.printModes.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Roll or Sheet Nesting Controls */}
        <div className="mt-5 pt-4 border-t border-[var(--border-color)] space-y-4">
          {item.substrateType === 'roll' ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <span>{t('roll_mode_label')}</span>
                <HelpTip title={t('roll_mode_label')} text={t('help_roll_mode')} />
              </span>
              <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-tertiary)]/70 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleField('rollMode', 'roll_nesting' as RollMode)}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                    item.rollMode === 'roll_nesting'
                      ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t('roll_mode_nesting')}
                </button>
                <button
                  type="button"
                  onClick={() => handleField('rollMode', 'net_area' as RollMode)}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-all ${
                    item.rollMode === 'net_area'
                      ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t('roll_mode_net')}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <span>{t('sheet_billing_label')}</span>
                <HelpTip title={t('sheet_billing_label')} text={t('help_sheet_billing')} />
              </span>
              <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-tertiary)]/70 p-0.5 text-xs">
                {(['full_sheet', 'fractional_sheet', 'net_area'] as SheetBillingMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleField('sheetBillingMode', mode)}
                    className={`px-2.5 py-1.5 rounded-md font-semibold transition-all ${
                      item.sheetBillingMode === mode
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t(
                      mode === 'full_sheet'
                        ? 'sheet_billing_full'
                        : mode === 'fractional_sheet'
                        ? 'sheet_billing_fractional'
                        : 'sheet_billing_net'
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
            {(item.substrateType === 'sheet' || item.rollMode === 'roll_nesting') && (
              <>
                <div>
                  <label htmlFor="item_roll_gap_mm" className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    <span>{t('roll_gap_mm')}</span>
                    <HelpTip title={t('roll_gap_mm')} text={t('help_roll_gap')} />
                  </label>
                  <input
                    id="item_roll_gap_mm"
                    type="text"
                    inputMode="decimal"
                    value={item.rollGapMm}
                    onChange={(e) => handleField('rollGapMm', e.target.value)}
                    placeholder="5"
                    className="w-full h-9 px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="item_roll_margin_mm" className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    <span>{t('roll_margin_mm')}</span>
                    <HelpTip title={t('roll_margin_mm')} text={t('help_roll_margin')} />
                  </label>
                  <input
                    id="item_roll_margin_mm"
                    type="text"
                    inputMode="decimal"
                    value={item.rollMarginMm}
                    onChange={(e) => handleField('rollMarginMm', e.target.value)}
                    placeholder="10"
                    className="w-full h-9 px-3 text-sm"
                  />
                </div>
              </>
            )}
            <div>
              <label htmlFor="item_extra_waste_pct" className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                <span>{t('extra_waste_pct')}</span>
                <HelpTip title={t('extra_waste_pct')} text={t('help_extra_waste')} />
              </label>
              <input
                id="item_extra_waste_pct"
                type="text"
                inputMode="decimal"
                value={item.extraWastePct}
                onChange={(e) => handleField('extraWastePct', e.target.value)}
                placeholder="0"
                className="w-full h-9 px-3 text-sm"
              />
            </div>
            {(item.substrateType === 'sheet' || item.rollMode === 'roll_nesting') && (
              <div className="h-9 px-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer select-none min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={item.allowRotation}
                    onChange={(e) => handleField('allowRotation', e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent-primary)] rounded shrink-0"
                  />
                  <span className="truncate">{t('allow_rotation')}</span>
                </label>
                <HelpTip title={t('allow_rotation')} text={t('help_allow_rotation')} />
              </div>
            )}
          </div>

          {item.substrateType === 'roll' && item.rollMode === 'roll_nesting' && activeRollNesting && (
            <RollNestingPreview
              nesting={activeRollNesting}
              piecesSold={piecesSold}
              materialName={activeRollNestingName}
              artworkDataUrl={item.artworkDataUrl}
              quoteItems={quoteItems}
              activeItemId={item.id}
              onSelectItem={onSelectItem}
              lang={lang}
              t={t}
            />
          )}

          {item.substrateType === 'sheet' && activeSheetNesting && (
            <SheetNestingPreview
              nesting={activeSheetNesting}
              piecesSold={piecesSold}
              materialName={activeSheetNestingName}
              artworkDataUrl={item.artworkDataUrl}
              quoteItems={quoteItems}
              activeItemId={item.id}
              onSelectItem={onSelectItem}
              t={t}
            />
          )}
        </div>

        {/* Ink Consumption Controls */}
        {(() => {
          const activePrintMode = selectedMachine?.printModes?.find(
            (pm) => pm.id === item.machineModeId
          );
          const printerInkRate = activePrintMode?.inkMlPerM2 ?? selectedMachine?.defaultInkMlPerM2;
          const usingPrinterMode = item.inkMode === 'machine' && Boolean(selectedMachine);
          const hasPrinterRate = printerInkRate !== undefined && printerInkRate > 0;

          return (
            <div className="mt-5 pt-4 border-t border-[var(--border-color)]">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  <span>{t('ink_consumption')}</span>
                  <HelpTip title={t('ink_consumption')} text={t('help_ink_consumption')} />
                </span>
                <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-tertiary)]/70 p-0.5 text-xs">
                  {selectedMachine && (
                    <button
                      type="button"
                      onClick={() => handleField('inkMode', 'machine' as InkMode)}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                        item.inkMode === 'machine'
                          ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {t('ink_mode_machine')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleField('inkMode', 'ml_per_m2' as InkMode)}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                      item.inkMode === 'ml_per_m2' || (item.inkMode === 'machine' && !selectedMachine)
                        ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t('ink_mode_ml_m2')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleField('inkMode', 'total_ml' as InkMode)}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                      item.inkMode === 'total_ml'
                        ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t('ink_mode_total_ml')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                {usingPrinterMode && selectedMachine ? (
                  <div className="px-3.5 py-2 rounded-lg border border-blue-500/25 bg-blue-500/5 text-xs flex flex-wrap items-center justify-between gap-2 min-h-10">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text-primary)] truncate">
                        {selectedMachine.nome} •{' '}
                        {activePrintMode ? activePrintMode.name : t('machine_print_mode_default')}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {hasPrinterRate
                          ? t('ink_from_printer_label')
                          : t('ink_machine_not_configured')}
                      </div>
                    </div>
                    {hasPrinterRate && (
                      <div className="text-right tabular-nums whitespace-nowrap">
                        <div className="font-bold text-[var(--accent-primary)]">
                          {printerInkRate} ml/m²
                        </div>
                        {(() => {
                          const stdChannels = (selectedMachine.inkChannels ?? []).filter(
                            (c) => !c.isSpecial && c.volumeMl > 0
                          );
                          if (stdChannels.length === 0) return null;
                          const avgCost =
                            stdChannels.reduce((acc, c) => acc + c.price / c.volumeMl, 0) /
                            stdChannels.length;
                          return (
                            <div className="text-[10px] text-[var(--text-secondary)]">
                              {currencySymbol}
                              {avgCost.toFixed(3)}/ml
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                ) : (
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={item.inkMode === 'total_ml' ? t('ink_total_computed') : t('ink')}
                    value={item.inkValue}
                    onChange={(e) => handleField('inkValue', e.target.value)}
                    placeholder={item.inkMode === 'total_ml' ? '0 ml' : '12 ml/m²'}
                    className="w-full h-10 px-3 text-sm"
                  />
                )}
                <div className="px-3.5 py-2 rounded-lg bg-[var(--bg-tertiary)]/50 border border-[var(--border-color)] flex justify-between items-center text-xs min-h-10">
                  <span className="text-[var(--text-secondary)] font-medium">{t('ink_total_computed')}:</span>
                  <span className="font-bold text-[var(--text-primary)] tabular-nums">
                    {calc.totalInkMl.toFixed(2)} ml
                  </span>
                </div>
              </div>

              {(() => {
                const specialChannels = (selectedMachine?.inkChannels ?? []).filter(
                  (ch) => Boolean(ch.isSpecial) && ch.volumeMl > 0
                );
                if (specialChannels.length > 0) {
                  const selections = item.specialInkSelections ?? {};
                  return (
                    <div className="mt-3 p-3 rounded-lg border border-amber-500/25 bg-amber-500/5 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                        {t('special_inks_section_label')}
                      </div>
                      <div className="space-y-2">
                        {specialChannels.map((ch) => {
                          const isChecked = Object.prototype.hasOwnProperty.call(selections, ch.id);
                          const costPerMl = ch.price / ch.volumeMl;
                          return (
                            <div
                              key={ch.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    onChange((prev) => {
                                      const next = { ...(prev.specialInkSelections ?? {}) };
                                      if (e.target.checked) {
                                        next[ch.id] =
                                          ch.defaultMlPerM2 !== undefined && ch.defaultMlPerM2 > 0
                                            ? String(ch.defaultMlPerM2)
                                            : '';
                                      } else {
                                        delete next[ch.id];
                                      }
                                      return { ...prev, specialInkSelections: next };
                                    });
                                  }}
                                  className="w-4 h-4 accent-amber-500 rounded"
                                />
                                <span
                                  className="w-3 h-3 rounded-full border border-slate-400/50 shrink-0"
                                  style={{ backgroundColor: ch.colorHex || '#e2e8f0' }}
                                  aria-hidden="true"
                                />
                                <span>{ch.name}</span>
                                <span className="text-[11px] font-normal text-amber-700 dark:text-amber-300 tabular-nums">
                                  ({currencySymbol}
                                  {costPerMl.toFixed(3)}/ml)
                                </span>
                              </label>
                              {isChecked && (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] text-[var(--text-secondary)]">ml/m²:</span>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    aria-label={`${ch.name} ml/m²`}
                                    value={selections[ch.id] ?? ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      onChange((prev) => ({
                                        ...prev,
                                        specialInkSelections: {
                                          ...(prev.specialInkSelections ?? {}),
                                          [ch.id]: val,
                                        },
                                      }));
                                    }}
                                    placeholder={
                                      ch.defaultMlPerM2 !== undefined ? String(ch.defaultMlPerM2) : '0.50'
                                    }
                                    className="w-20 h-8 px-2 text-xs font-semibold bg-[var(--bg-secondary)] border border-amber-500/40 rounded-lg tabular-nums"
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                if (
                  selectedMachine &&
                  selectedMachine.specialInkPrice !== undefined &&
                  selectedMachine.specialInkPrice > 0 &&
                  selectedMachine.specialInkVolumeMl !== undefined &&
                  selectedMachine.specialInkVolumeMl > 0
                ) {
                  return (
                    <div className="mt-3 p-3 rounded-lg border border-amber-500/25 bg-amber-500/5 flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(item.useSpecialInk)}
                          onChange={(e) => handleField('useSpecialInk', e.target.checked)}
                          className="w-4 h-4 accent-amber-500 rounded"
                        />
                        <span>
                          {t('special_ink_toggle_label', {
                            label: selectedMachine.specialInkLabel?.trim() || t('special_ink_default_label'),
                          })}
                        </span>
                      </label>
                      {item.useSpecialInk && (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-[var(--text-secondary)]">{t('machine_special_ink_rate')}:</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={t('machine_special_ink_rate')}
                            value={
                              item.specialInkMlPerM2 ??
                              (selectedMachine.specialInkMlPerM2 !== undefined
                                ? String(selectedMachine.specialInkMlPerM2)
                                : '')
                            }
                            onChange={(e) => handleField('specialInkMlPerM2', e.target.value)}
                            placeholder="0.50"
                            className="w-24 h-8 px-2.5 text-xs font-semibold bg-[var(--bg-secondary)] border border-amber-500/40 rounded-lg tabular-nums"
                          />
                          <span className="font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                            {currencySymbol}
                            {(selectedMachine.specialInkPrice / selectedMachine.specialInkVolumeMl).toFixed(3)}/ml
                          </span>
                        </div>
                      )}
                    </div>
                  );
                }

                return null;
              })()}
            </div>
          );
        })()}

        {/* Finishings */}
        <div className="mt-5 pt-4 border-t border-[var(--border-color)]">
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[var(--text-secondary)] tracking-wider">
              <span>{t('finishings_title')}</span>
              <HelpTip title={t('finishings_title')} text={t('help_finishings')} />
            </span>
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  finishings: [...(prev.finishings ?? []), { finishingId: '', qty: '1' }],
                }))
              }
              className="text-xs font-semibold text-[var(--accent-primary)] hover:underline flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('add_finishing')}</span>
            </button>
          </div>

          {(item.finishings ?? []).length > 0 && (
            <div className="space-y-2.5">
              {(item.finishings ?? []).map((fin, idx) => {
                const finCalc =
                  calc.costs.breakdown.finishings.find((b) => b.inputIndex === idx) ??
                  calc.costs.breakdown.finishings.find((b) => b.finishingId === fin.finishingId);
                return (
                  <div key={idx} className="flex flex-wrap sm:flex-nowrap gap-2.5 items-center">
                    <div className="flex-1 min-w-[180px]">
                      <SelectById
                        id={`fin_mat_${idx}`}
                        value={fin.finishingId}
                        onChange={(val) =>
                          onChange((prev) => ({
                            ...prev,
                            finishings: (prev.finishings ?? []).map((f, i) =>
                              i === idx ? { ...f, finishingId: val } : f
                            ),
                          }))
                        }
                        options={materials.acabamentos ?? []}
                        emptyLabel={t('select_none')}
                      />
                    </div>
                    <div className="w-20">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`${t('finishing_label')} ${t('qty_short')} #${idx + 1}`}
                        value={fin.qty}
                        placeholder="1"
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            finishings: (prev.finishings ?? []).map((f, i) =>
                              i === idx ? { ...f, qty: e.target.value } : f
                            ),
                          }))
                        }
                        className="w-full h-10 px-2.5 text-sm text-center"
                      />
                    </div>
                    {finCalc && (
                      <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                        {finCalc.computedUnits.toFixed(1)} {finCalc.unitLabel} ={' '}
                        <strong className="text-[var(--text-primary)]">{formatCurrency(finCalc.totalCost)}</strong>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          finishings: (prev.finishings ?? []).filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-2 text-[var(--text-muted)] hover:text-red-500 rounded-lg hover:bg-red-500/10"
                      aria-label={t('delete_action')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Extras */}
        <div className="mt-5 pt-4 border-t border-[var(--border-color)]">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[var(--text-secondary)] mb-3 tracking-wider">
            <span>{t('extras')}</span>
            <HelpTip title={t('extras')} text={t('help_extras')} />
          </span>
          <div className="space-y-2.5">
            {item.extras.map((extra, idx) => (
              <div key={idx} className="flex flex-wrap sm:flex-nowrap gap-2.5 items-center">
                <div className="flex-1 min-w-[160px]">
                  <SelectById
                    id={`extra_mat_${idx}`}
                    value={extra.materialId}
                    onChange={(val) =>
                      onChange((prev) => ({
                        ...prev,
                        extras: prev.extras.map((ex, i) => (i === idx ? { ...ex, materialId: val } : ex)),
                      }))
                    }
                    options={materials.extras}
                    emptyLabel={t('select_none')}
                  />
                </div>
                <div className="w-20">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`${t('extra')} ${t('qty_short')} #${idx + 1}`}
                    value={extra.qty}
                    placeholder={t('qty_short')}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        extras: prev.extras.map((ex, i) => (i === idx ? { ...ex, qty: e.target.value } : ex)),
                      }))
                    }
                    className="w-full h-10 px-2.5 text-sm text-center"
                  />
                </div>
                <BillingModeToggle
                  value={extra.mode}
                  onChange={(mode) =>
                    onChange((prev) => ({
                      ...prev,
                      extras: prev.extras.map((ex, i) => (i === idx ? { ...ex, mode } : ex)),
                    }))
                  }
                  t={t}
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange((prev) => {
                      const nextExtras = prev.extras.filter((_, i) => i !== idx);
                      return {
                        ...prev,
                        extras:
                          nextExtras.length > 0
                            ? nextExtras
                            : [{ materialId: '', qty: '1', mode: 'per_unit' }],
                      };
                    })
                  }
                  className="p-2 text-[var(--text-muted)] hover:text-red-500 rounded-lg hover:bg-red-500/10"
                  aria-label={t('delete_action')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                extras: [...prev.extras, { materialId: '', qty: '1', mode: 'per_unit' }],
              }))
            }
            className="mt-3 text-xs font-semibold text-[var(--accent-primary)] hover:underline flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('add_extra')}</span>
          </button>
        </div>
        </div>
      </Card>

      {/* 3. Labor & Logistics */}
      <Card
        title={t('labor_logistics_title')}
        icon={<Truck className="w-4 h-4" />}
        action={
          <button
            type="button"
            onClick={onOpenShippingModal}
            className="text-xs text-[var(--accent-primary)] hover:underline font-semibold flex items-center gap-1"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{t('manage_shipping')}</span>
          </button>
        }
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-[var(--bg-tertiary)]/40 border border-[var(--border-color)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <span>{t('labor_label')}</span>
                <HelpTip title={t('labor_label')} text={t('help_billing_mode')} />
              </span>
              <BillingModeToggle
                value={item.laborMode}
                onChange={(mode) => handleField('laborMode', mode)}
                t={t}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="item_labor_time_min" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('labor_time_min')}
                </label>
                <input
                  id="item_labor_time_min"
                  type="text"
                  inputMode="decimal"
                  value={item.laborTime}
                  onChange={(e) => handleField('laborTime', e.target.value)}
                  placeholder="0"
                  className="w-full h-10 px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="item_labor_rate_hour" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  {t('labor_rate_hour')} ({currencySymbol})
                </label>
                <input
                  id="item_labor_rate_hour"
                  type="text"
                  inputMode="decimal"
                  value={item.laborRate}
                  onChange={(e) => handleField('laborRate', e.target.value)}
                  placeholder={
                    businessSettings.defaultLaborRate > 0
                      ? businessSettings.defaultLaborRate.toFixed(2)
                      : '0.00'
                  }
                  className="w-full h-10 px-3 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-[var(--bg-tertiary)]/40 border border-[var(--border-color)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  {t('shipping_method')}
                </span>
                <BillingModeToggle
                  value={item.shippingMode}
                  onChange={(mode) => handleField('shippingMode', mode)}
                  t={t}
                />
              </div>
              <SelectById
                id="selected_shipping"
                value={item.shippingId}
                onChange={(val) => handleField('shippingId', val)}
                options={logistics.shipping}
                emptyLabel={t('select_none')}
              />
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--bg-tertiary)]/40 border border-[var(--border-color)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  {t('packaging_type')}
                </span>
                <BillingModeToggle
                  value={item.packagingMode}
                  onChange={(mode) => handleField('packagingMode', mode)}
                  t={t}
                />
              </div>
              <div className="flex gap-2 items-center">
                <div className="flex-1">
                  <SelectById
                    id="selected_packaging"
                    value={item.packagingId}
                    onChange={(val) => handleField('packagingId', val)}
                    options={logistics.packaging}
                    emptyLabel={t('select_none')}
                  />
                </div>
                <div className="w-20">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={item.packagingQty}
                    onChange={(e) => handleField('packagingQty', e.target.value)}
                    placeholder={t('qty_short')}
                    aria-label={t('packaging_qty')}
                    className="w-full h-10 px-2.5 text-sm text-center"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* 4. Item Pricing & Quantity Tiers */}
      <Card
        title={t('item_pricing_title')}
        icon={<DollarSign className="w-4 h-4" />}
        action={
          <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-tertiary)]/70 p-0.5 text-xs">
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  priceSource: 'total',
                  ...(prev.salePrice.trim() === '' && calc.pricing.totalSalePrice > 0
                    ? {
                        salePrice: calc.pricing.totalSalePrice.toFixed(2),
                        unitSalePrice: calc.pricing.unitSalePrice.toFixed(2),
                      }
                    : {}),
                }))
              }
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                item.priceSource !== 'margin'
                  ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t('pricing_fixed_value', { symbol: currencySymbol })}
            </button>
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  priceSource: 'margin',
                }))
              }
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                item.priceSource === 'margin'
                  ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t('pricing_by_margin')}
            </button>
          </div>
        }
      >
        {item.priceSource === 'margin' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="desired_margin">
                <span>{t('target_margin_pct')}</span>
                <HelpTip title={t('target_margin_pct')} text={t('help_target_margin')} />
              </label>
              <input
                id="desired_margin"
                type="text"
                inputMode="decimal"
                value={item.desiredMargin}
                onChange={(e) => handleField('desiredMargin', e.target.value)}
                placeholder="40"
                className="w-full h-10 px-3 text-sm font-bold border-[var(--accent-primary)]"
              />
            </div>

            <div className="px-3.5 py-2 rounded-lg bg-[var(--bg-tertiary)]/60 border border-[var(--border-color)]">
              <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                {t('unit_price')} ({currencySymbol})
              </div>
              <div className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                {formatCurrency(calc.pricing.unitSalePrice)}
              </div>
            </div>

            <div className="px-3.5 py-2 rounded-lg bg-blue-500/5 border border-blue-500/20">
              <div className="text-[10px] font-bold uppercase text-[var(--accent-primary)]">
                {t('total_price_for')} {piecesSold} {t('units_word')}
              </div>
              <div className="text-sm font-bold text-[var(--accent-primary)] tabular-nums">
                {formatCurrency(calc.pricing.totalSalePrice)}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="unit_sale_price">
                {t('unit_price')} ({currencySymbol})
              </label>
              <input
                id="unit_sale_price"
                type="text"
                inputMode="decimal"
                value={item.unitSalePrice}
                onChange={(e) => handleUnitPriceChange(e.target.value)}
                placeholder="0.00"
                className="w-full h-10 px-3 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="total_sale_price">
                {t('total_price_for')} {piecesSold} {t('units_word')} ({currencySymbol})
              </label>
              <input
                id="total_sale_price"
                type="text"
                inputMode="decimal"
                value={item.salePrice}
                onChange={(e) => handleTotalPriceChange(e.target.value)}
                placeholder="0.00"
                className="w-full h-10 px-3 text-sm font-bold"
              />
            </div>

            <div className="px-3.5 py-2 rounded-lg bg-[var(--bg-tertiary)]/60 border border-[var(--border-color)]">
              <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                {t('real_margin')}
              </div>
              <div
                className={`text-sm font-bold tabular-nums ${
                  calc.pricing.margin < 0
                    ? 'text-red-500'
                    : calc.pricing.margin < 25
                    ? 'text-amber-500'
                    : 'text-emerald-500'
                }`}
              >
                {calc.pricing.margin.toFixed(1)}%
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 pt-3.5 border-t border-[var(--border-color)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              <span className="text-[var(--text-muted)]">{t('unit_cost')}: </span>
              <strong className="text-[var(--text-primary)] tabular-nums">
                {formatCurrency(calc.costs.costPerPiece)}
              </strong>
            </span>
            <span>
              <span className="text-[var(--text-muted)]">{t('total_cost')}: </span>
              <strong className="text-red-500 tabular-nums">{formatCurrency(calc.costs.total)}</strong>
            </span>
            <span>
              <span className="text-[var(--text-muted)]">{t('real_margin')}: </span>
              <strong
                className={`tabular-nums ${
                  calc.pricing.margin < 0
                    ? 'text-red-500'
                    : calc.pricing.margin < 25
                    ? 'text-amber-500'
                    : 'text-emerald-500'
                }`}
              >
                {calc.pricing.margin.toFixed(1)}%
              </strong>
            </span>
          </div>

          {calc.pricing.marginError === 'margin_under_100' ? (
            <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{t('margin_under_100_error')}</span>
            </div>
          ) : (
            item.priceSource !== 'margin' &&
            calc.pricing.suggestedTotalPrice > 0 && (
              <div className="flex items-center gap-2.5">
                <span className="text-[var(--text-secondary)]">
                  {t('suggested_pvp')} ({calc.pricing.desiredMargin}%):{' '}
                  <strong className="text-[var(--text-primary)] tabular-nums">
                    {formatCurrency(calc.pricing.suggestedTotalPrice)}
                  </strong>{' '}
                  ({formatCurrency(calc.pricing.suggestedUnitPrice)}/{t('pieces_short')})
                </span>
                <button
                  type="button"
                  onClick={handleApplySuggestedPrice}
                  className="btn-success btn-sm text-xs flex items-center gap-1 py-1 px-2.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{t('apply_suggested_price')}</span>
                </button>
              </div>
            )
          )}
        </div>

        {quantityTiersAllowed ? (
          <QuantityTiersCard
            item={item}
            materials={materials}
            logistics={logistics}
            machines={machines}
            businessSettings={businessSettings}
            onApplyTier={handleApplyTier}
            formatCurrency={formatCurrency}
            t={t}
          />
        ) : (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <div className="font-bold text-[var(--text-primary)]">{t('landing_feat4_title')}</div>
                <div className="text-[var(--text-secondary)]">{t('paywall_feature_locked')}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpgradeRequest?.()}
              className="btn-outline btn-sm text-xs font-bold flex items-center gap-1.5"
            >
              <span>{t('upgrade_btn')}</span>
            </button>
          </div>
        )}
      </Card>
    </div>
  );
};
