import React, { useEffect, useRef, useState } from 'react';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import { BookOpen, Cpu, Pencil, Plus, Scissors, Search, Sliders, Trash2, X } from 'lucide-react';
import type {
  BusinessSettings,
  CurrencyCode,
  InkTechnology,
  LiquidMaterial,
  MachineCategory,
  MachineInkChannel,
  MachinePrintMode,
  MachineProfile,
} from '@/types';
import {
  MACHINE_BRANDS,
  MACHINE_REFERENCE_LIBRARY,
  type MachineBrand,
  type MachineReferencePreset,
} from '@/data/machineReferenceLibrary';
import type { TranslatorFn } from '@/i18n';
import { CURRENCIES } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { createId, parseNum } from '@/engine/numbers';
import { InfoBanner } from './HelpTip';

interface MachinesSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  machines: MachineProfile[];
  setMachines: React.Dispatch<React.SetStateAction<MachineProfile[]>>;
  inks: LiquidMaterial[];
  businessSettings: BusinessSettings;
  setBusinessSettings: React.Dispatch<React.SetStateAction<BusinessSettings>>;
  onRequestConfirm: (message: string, onConfirm: () => void, danger?: boolean) => void;
  t: TranslatorFn;
  currency: CurrencyCode;
  showToast: (message: string, type?: ToastType) => void;
}

type ModalTab = 'machines' | 'settings';

interface PrintModeFormItem {
  id: string;
  name: string;
  speedM2PerHour: string;
  inkMlPerM2: string;
}

interface InkChannelFormItem {
  id: string;
  name: string;
  colorHex: string;
  volumeMl: string;
  price: string;
  isSpecial: boolean;
  defaultMlPerM2: string;
}

const INK_TECHNOLOGIES: InkTechnology[] = [
  'eco_solvent',
  'latex',
  'uv',
  'sublimation',
  'aqueous',
  'dtf',
  'other',
];

function inferInkTechnology(techStr: string): InkTechnology {
  const s = techStr.toLowerCase();
  if (s.includes('látex') || s.includes('latex')) return 'latex';
  if (s.includes('uv')) return 'uv';
  if (s.includes('sublima')) return 'sublimation';
  if (s.includes('água') || s.includes('agua') || s.includes('pigment')) return 'aqueous';
  if (s.includes('dtf') || s.includes('têxtil') || s.includes('textil')) return 'dtf';
  if (s.includes('solvente') || s.includes('solvent')) return 'eco_solvent';
  return 'other';
}

interface MachineFormState {
  nome: string;
  category: MachineCategory;
  inkTechnology: InkTechnology;
  hourlyCost: string;
  speedM2PerHour: string;
  setupMinutes: string;
  defaultInkId: string;
  defaultInkMlPerM2: string;
  inkChannels: InkChannelFormItem[];
  defaultRollMarginMm: string;
  printModes: PrintModeFormItem[];
}

const EMPTY_MACHINE_FORM: MachineFormState = {
  nome: '',
  category: 'print',
  inkTechnology: 'eco_solvent',
  hourlyCost: '',
  speedM2PerHour: '',
  setupMinutes: '10',
  defaultInkId: '',
  defaultInkMlPerM2: '10',
  inkChannels: [],
  defaultRollMarginMm: '15',
  printModes: [],
};

export const MachinesSettingsModal: React.FC<MachinesSettingsModalProps> = ({
  isOpen,
  onClose,
  machines,
  setMachines,
  inks,
  businessSettings,
  setBusinessSettings,
  onRequestConfirm,
  t,
  currency,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('machines');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [machineForm, setMachineForm] = useState<MachineFormState>(EMPTY_MACHINE_FORM);
  const [showLibrary, setShowLibrary] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryCategory, setLibraryCategory] = useState<MachineCategory | 'ALL'>('ALL');
  const [libraryBrand, setLibraryBrand] = useState<MachineBrand | 'ALL'>('ALL');

  const [overheadPct, setOverheadPct] = useState(String(businessSettings.overheadPercent));
  const [minOrder, setMinOrder] = useState(String(businessSettings.minimumOrderPrice));
  const [defaultLaborRate, setDefaultLaborRate] = useState(String(businessSettings.defaultLaborRate));
  const [defaultTaxRate, setDefaultTaxRate] = useState(String(businessSettings.defaultTaxRate));
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (isOpen) {
      setOverheadPct(String(businessSettings.overheadPercent));
      setMinOrder(String(businessSettings.minimumOrderPrice));
      setDefaultLaborRate(String(businessSettings.defaultLaborRate));
      setDefaultTaxRate(String(businessSettings.defaultTaxRate));
    } else {
      setEditingId(null);
      setMachineForm(EMPTY_MACHINE_FORM);
      setShowLibrary(false);
    }
  }, [isOpen, businessSettings]);

  if (!isOpen) return null;

  const curSymbol = CURRENCIES[currency].symbol;

  const filteredPresets = MACHINE_REFERENCE_LIBRARY.filter((preset) => {
    if (libraryCategory !== 'ALL' && preset.category !== libraryCategory) return false;
    if (libraryBrand !== 'ALL' && preset.brand !== libraryBrand) return false;
    const q = librarySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      preset.brand.toLowerCase().includes(q) ||
      preset.model.toLowerCase().includes(q) ||
      preset.technology.toLowerCase().includes(q)
    );
  });

  const handleApplyPreset = (preset: MachineReferencePreset) => {
    const techLower = preset.technology.toLowerCase();
    const matchedInk =
      preset.category === 'print'
        ? inks.find((ink) => {
            const inkName = ink.nome.toLowerCase();
            if (techLower.includes('eco')) return inkName.includes('eco');
            if (techLower.includes('uv')) return inkName.includes('uv');
            if (techLower.includes('látex') || techLower.includes('latex')) {
              return inkName.includes('látex') || inkName.includes('latex');
            }
            return inkName.includes(techLower);
          }) ?? null
        : null;

    const inferredTech = inferInkTechnology(preset.technology || '');
    setEditingId(null);
    setMachineForm({
      nome: `${preset.brand} ${preset.model}`,
      category: preset.category,
      inkTechnology: inferredTech,
      hourlyCost: String(preset.suggestedHourlyCost),
      speedM2PerHour: String(preset.speedM2PerHour),
      setupMinutes: String(preset.setupMinutes),
      defaultInkId: matchedInk?.id ?? '',
      defaultInkMlPerM2: preset.category === 'print' ? String(preset.defaultInkMlPerM2) : '',
      inkChannels:
        preset.category === 'print'
          ? inferredTech === 'latex'
            ? [
                { id: createId('inkch'), name: 'Ciano (C)', colorHex: '#06b6d4', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                { id: createId('inkch'), name: 'Magenta (M)', colorHex: '#ec4899', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                { id: createId('inkch'), name: 'Amarelo (Y)', colorHex: '#eab308', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                { id: createId('inkch'), name: 'Preto (K)', colorHex: '#0f172a', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                { id: createId('inkch'), name: 'Light Cyan (Lc)', colorHex: '#67e8f9', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                { id: createId('inkch'), name: 'Light Magenta (Lm)', colorHex: '#f9a8d4', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                { id: createId('inkch'), name: 'Optimizer (OP)', colorHex: '#cbd5e1', volumeMl: '775', price: '125', isSpecial: true, defaultMlPerM2: '0.35' },
              ]
            : [
                { id: createId('inkch'), name: 'Ciano (C)', colorHex: '#06b6d4', volumeMl: matchedInk ? String(matchedInk.ml) : '700', price: matchedInk ? String(matchedInk.preco) : '110', isSpecial: false, defaultMlPerM2: '' },
                { id: createId('inkch'), name: 'Magenta (M)', colorHex: '#ec4899', volumeMl: matchedInk ? String(matchedInk.ml) : '700', price: matchedInk ? String(matchedInk.preco) : '110', isSpecial: false, defaultMlPerM2: '' },
                { id: createId('inkch'), name: 'Amarelo (Y)', colorHex: '#eab308', volumeMl: matchedInk ? String(matchedInk.ml) : '700', price: matchedInk ? String(matchedInk.preco) : '110', isSpecial: false, defaultMlPerM2: '' },
                { id: createId('inkch'), name: 'Preto (K)', colorHex: '#0f172a', volumeMl: matchedInk ? String(matchedInk.ml) : '700', price: matchedInk ? String(matchedInk.preco) : '110', isSpecial: false, defaultMlPerM2: '' },
              ]
          : [],
      defaultRollMarginMm: String(preset.defaultRollMarginMm),
      printModes: preset.printModes.map((pm) => ({
        id: createId('mode'),
        name: pm.name,
        speedM2PerHour: String(pm.speedM2PerHour),
        inkMlPerM2:
          preset.category === 'print' && pm.inkMlPerM2 !== undefined ? String(pm.inkMlPerM2) : '',
      })),
    });
    setShowLibrary(false);
    showToast(
      t('machine_preset_loaded', { name: `${preset.brand} ${preset.model}` }),
      'info'
    );
  };

  const handleEditMachine = (m: MachineProfile) => {
    const legacyChannels: InkChannelFormItem[] = [];
    if (!m.inkChannels || m.inkChannels.length === 0) {
      if (m.cartridgePrice && m.cartridgeVolumeMl) {
        legacyChannels.push({
          id: createId('inkch'),
          name: 'CMYK',
          colorHex: '#06b6d4',
          volumeMl: String(m.cartridgeVolumeMl),
          price: String(m.cartridgePrice),
          isSpecial: false,
          defaultMlPerM2: '',
        });
      }
      if (m.specialInkPrice && m.specialInkVolumeMl) {
        legacyChannels.push({
          id: createId('inkch'),
          name: m.specialInkLabel || t('special_ink_default_label'),
          colorHex: '#e2e8f0',
          volumeMl: String(m.specialInkVolumeMl),
          price: String(m.specialInkPrice),
          isSpecial: true,
          defaultMlPerM2: m.specialInkMlPerM2 !== undefined ? String(m.specialInkMlPerM2) : '',
        });
      }
    }

    setEditingId(m.id);
    setMachineForm({
      nome: m.nome,
      category: m.category ?? 'print',
      inkTechnology: m.inkTechnology ?? 'eco_solvent',
      hourlyCost: String(m.hourlyCost),
      speedM2PerHour: String(m.speedM2PerHour),
      setupMinutes: String(m.setupMinutes),
      defaultInkId: m.defaultInkId ?? '',
      defaultInkMlPerM2: m.defaultInkMlPerM2 !== undefined ? String(m.defaultInkMlPerM2) : '',
      inkChannels:
        m.inkChannels && m.inkChannels.length > 0
          ? m.inkChannels.map((ch) => ({
              id: ch.id,
              name: ch.name,
              colorHex: ch.colorHex || (ch.isSpecial ? '#e2e8f0' : '#06b6d4'),
              volumeMl: String(ch.volumeMl),
              price: String(ch.price),
              isSpecial: Boolean(ch.isSpecial),
              defaultMlPerM2: ch.defaultMlPerM2 !== undefined ? String(ch.defaultMlPerM2) : '',
            }))
          : legacyChannels,
      defaultRollMarginMm: m.defaultRollMarginMm !== undefined ? String(m.defaultRollMarginMm) : '',
      printModes: (m.printModes ?? []).map((pm) => ({
        id: pm.id,
        name: pm.name,
        speedM2PerHour: String(pm.speedM2PerHour),
        inkMlPerM2: pm.inkMlPerM2 !== undefined ? String(pm.inkMlPerM2) : '',
      })),
    });
  };

  const handleMachineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isCut = machineForm.category === 'cut';
    const nome = machineForm.nome.trim();
    const rawHourlyCost = parseNum(machineForm.hourlyCost);
    const rawSpeedM2PerHour = parseNum(machineForm.speedM2PerHour);
    const hourlyCost = Math.max(0, rawHourlyCost);
    const speedM2PerHour = Math.max(0, rawSpeedM2PerHour);
    const setupMinutes = parseNum(machineForm.setupMinutes);
    const defaultInk = !isCut && machineForm.defaultInkMlPerM2.trim()
      ? parseNum(machineForm.defaultInkMlPerM2)
      : undefined;
    const defaultRollMargin = !isCut && machineForm.defaultRollMarginMm.trim()
      ? parseNum(machineForm.defaultRollMarginMm)
      : undefined;

    if (
      !nome ||
      rawHourlyCost < 0 ||
      rawSpeedM2PerHour < 0 ||
      setupMinutes < 0 ||
      (defaultRollMargin !== undefined && defaultRollMargin < 0)
    ) {
      showToast(t('toast_validation_material'), 'error');
      return;
    }

    const parsedModes: MachinePrintMode[] = machineForm.printModes
      .map((pm) => {
        const modeName = pm.name.trim();
        const modeSpeed = parseNum(pm.speedM2PerHour);
        const modeInk = !isCut && pm.inkMlPerM2.trim() ? parseNum(pm.inkMlPerM2) : undefined;
        if (!modeName || modeSpeed < 0) return null;
        return {
          id: pm.id || createId('mode'),
          name: modeName,
          speedM2PerHour: Math.max(0, modeSpeed),
          ...(modeInk && modeInk > 0 ? { inkMlPerM2: modeInk } : {}),
        };
      })
      .filter((pm): pm is MachinePrintMode => pm !== null);

    const parsedInkChannels: MachineInkChannel[] = isCut
      ? []
      : machineForm.inkChannels
          .map((ch): MachineInkChannel | null => {
            const chName = ch.name.trim();
            const volumeMl = parseNum(ch.volumeMl);
            const price = parseNum(ch.price);
            const defaultRate = ch.defaultMlPerM2.trim() ? parseNum(ch.defaultMlPerM2) : undefined;
            if (!chName || volumeMl <= 0 || price < 0) return null;
            return {
              id: ch.id || createId('inkch'),
              name: chName,
              ...(ch.colorHex ? { colorHex: ch.colorHex } : {}),
              volumeMl,
              price,
              isSpecial: ch.isSpecial,
              ...(ch.isSpecial && defaultRate && defaultRate > 0 ? { defaultMlPerM2: defaultRate } : {}),
            };
          })
          .filter((ch): ch is MachineInkChannel => ch !== null);

    const nextMachine: MachineProfile = {
      id: editingId ?? createId('mch'),
      nome,
      category: machineForm.category,
      inkTechnology: !isCut ? machineForm.inkTechnology : undefined,
      hourlyCost,
      speedM2PerHour,
      setupMinutes,
      defaultInkId: !isCut ? machineForm.defaultInkId || undefined : undefined,
      defaultInkMlPerM2: !isCut && defaultInk && defaultInk > 0 ? defaultInk : undefined,
      inkChannels: !isCut && parsedInkChannels.length > 0 ? parsedInkChannels : undefined,
      defaultRollMarginMm: !isCut && defaultRollMargin !== undefined ? defaultRollMargin : undefined,
      printModes: parsedModes.length > 0 ? parsedModes : undefined,
    };

    if (editingId) {
      setMachines((prev) => prev.map((m) => (m.id === editingId ? nextMachine : m)));
    } else {
      setMachines((prev) => [...prev, nextMachine]);
    }

    setEditingId(null);
    setMachineForm(EMPTY_MACHINE_FORM);
  };

  const handleDeleteMachine = (id: string) => {
    onRequestConfirm(
      t('confirm_delete_material'),
      () => {
        setMachines((prev) => prev.filter((m) => m.id !== id));
        if (editingId === id) {
          setEditingId(null);
          setMachineForm(EMPTY_MACHINE_FORM);
        }
      },
      true
    );
  };

  const handleSettingsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextOverhead = Math.max(0, parseNum(overheadPct));
    const nextMinOrder = Math.max(0, parseNum(minOrder));
    const nextLabor = Math.max(0, parseNum(defaultLaborRate));
    const nextTax = Math.min(100, Math.max(0, parseNum(defaultTaxRate)));

    setBusinessSettings({
      overheadPercent: nextOverhead,
      minimumOrderPrice: nextMinOrder,
      defaultLaborRate: nextLabor,
      defaultTaxRate: nextTax,
    });
    showToast(t('settings_saved'), 'success');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--modal-overlay)] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="machines-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative bg-[var(--glass-bg)] backdrop-blur-xl border border-[var(--border-color)] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center justify-between bg-blue-500/5">
          <h2 id="machines-modal-title" className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Cpu className="w-5 h-5 text-[var(--accent-primary)]" />
            <span>{t('machines_modal_title')}</span>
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
            <button
              type="button"
              onClick={() => setActiveTab('machines')}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                activeTab === 'machines'
                  ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>{t('tab_machines')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                activeTab === 'settings'
                  ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>{t('tab_business_settings')}</span>
            </button>
          </div>

          {activeTab === 'machines' && machines.some((m) => m.id.startsWith('demo-')) && (
            <InfoBanner>{t('demo_catalog_notice')}</InfoBanner>
          )}

          {activeTab === 'machines' ? (
            <>
              <InfoBanner>{t('help_machines_intro')}</InfoBanner>

              {/* Reference Equipment Library */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowLibrary((prev) => !prev)}
                  className="btn-outline w-full text-xs font-semibold flex items-center justify-center gap-2 py-2.5"
                >
                  <BookOpen className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>
                    {showLibrary
                      ? t('machine_library_close')
                      : t('machine_library_open', { n: MACHINE_REFERENCE_LIBRARY.length })}
                  </span>
                </button>

                {showLibrary && (
                  <div className="p-3.5 bg-[var(--bg-secondary)] border border-[var(--accent-primary)]/30 rounded-xl space-y-3">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        aria-label={t('machine_library_search')}
                        value={librarySearch}
                        onChange={(e) => setLibrarySearch(e.target.value)}
                        placeholder={t('machine_library_search')}
                        className="modal-input pl-8 text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5 pb-1 border-b border-[var(--border-color)]/60">
                      {(
                        [
                          { id: 'ALL', label: t('machine_cat_all') },
                          { id: 'print', label: t('machine_cat_print') },
                          { id: 'cut', label: t('machine_cat_cut') },
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setLibraryCategory(cat.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                            libraryCategory === cat.id
                              ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                              : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLibraryBrand('ALL')}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                          libraryBrand === 'ALL'
                            ? 'bg-[var(--accent-primary)] text-white'
                            : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {t('machine_brand_all')}
                      </button>
                      {MACHINE_BRANDS.map((brand) => (
                        <button
                          key={brand}
                          type="button"
                          onClick={() => setLibraryBrand(brand)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                            libraryBrand === brand
                              ? 'bg-[var(--accent-primary)] text-white'
                              : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {brand}
                        </button>
                      ))}
                    </div>

                    <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                      {filteredPresets.length > 0 ? (
                        filteredPresets.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleApplyPreset(preset)}
                            className="w-full text-left p-2.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-tertiary)]/40 hover:border-[var(--accent-primary)] hover:bg-blue-500/5 transition-all flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                                  {preset.brand} {preset.model}
                                </span>
                                {preset.category === 'cut' && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold shrink-0">
                                    {t('machine_cat_cut')}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap gap-2 mt-0.5">
                                <span>{preset.technology}</span>
                                <span>• {t('machine_modes_count', { n: preset.printModes.length })}</span>
                                <span>• {t('machine_rollers_mm', { mm: preset.defaultRollMarginMm })}</span>
                              </div>
                            </div>
                            <span className="text-xs font-bold text-[var(--accent-primary)] shrink-0 tabular-nums">
                              {preset.speedM2PerHour} m²/h
                            </span>
                          </button>
                        ))
                      ) : (
                        <p className="text-center text-xs text-[var(--text-muted)] py-4">
                          {t('machine_library_empty')}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <form
                onSubmit={handleMachineSubmit}
                className="p-4 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-[var(--text-primary)]">
                    {editingId ? t('edit_item') : t('add_new')} — {t('tab_machines')}
                  </h3>
                  {editingId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setMachineForm(EMPTY_MACHINE_FORM);
                      }}
                      className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline"
                    >
                      {t('cancel_edit_btn')}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                      {t('machine_equipment_type')}
                    </span>
                    <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--bg-tertiary)]/70 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setMachineForm((p) => ({ ...p, category: 'print' }))}
                        className={`px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 transition-all ${
                          machineForm.category === 'print'
                            ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Cpu className="w-3.5 h-3.5" />
                        <span>{t('machine_cat_print')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMachineForm((p) => ({ ...p, category: 'cut' }))}
                        className={`px-3 py-1.5 rounded-md font-semibold flex items-center gap-1.5 transition-all ${
                          machineForm.category === 'cut'
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Scissors className="w-3.5 h-3.5" />
                        <span>{t('machine_cat_cut_full')}</span>
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_name">
                      {t('item_label_name')} *
                    </label>
                    <input
                      id="machine_name"
                      value={machineForm.nome}
                      onChange={(e) => setMachineForm((p) => ({ ...p, nome: e.target.value }))}
                      placeholder={
                        machineForm.category === 'cut'
                          ? t('machine_name_placeholder_cut')
                          : t('machine_name_placeholder_print')
                      }
                      className="modal-input"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_hourly_cost">
                      {machineForm.category === 'cut'
                        ? t('cut_machine_cost_label')
                        : t('machine_hourly_cost')}{' '}
                      ({curSymbol}/h)
                    </label>
                    <input
                      id="machine_hourly_cost"
                      value={machineForm.hourlyCost}
                      onChange={(e) => setMachineForm((p) => ({ ...p, hourlyCost: e.target.value }))}
                      placeholder="18.00"
                      type="text"
                      inputMode="decimal"
                      className="modal-input"
                    />
                    {machineForm.category === 'print' && (
                      <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                        {t('help_machine_hourly_cost')}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_speed">
                      {t('machine_speed_m2h')}
                    </label>
                    <input
                      id="machine_speed"
                      value={machineForm.speedM2PerHour}
                      onChange={(e) => setMachineForm((p) => ({ ...p, speedM2PerHour: e.target.value }))}
                      placeholder={machineForm.category === 'cut' ? '0' : '12'}
                      type="text"
                      inputMode="decimal"
                      className="modal-input"
                    />
                    {machineForm.category === 'print' && (
                      <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                        {t('help_machine_speed')}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_setup">
                      {machineForm.category === 'cut'
                        ? t('cut_machine_time_label')
                        : t('machine_setup_min')}
                    </label>
                    <input
                      id="machine_setup"
                      value={machineForm.setupMinutes}
                      onChange={(e) => setMachineForm((p) => ({ ...p, setupMinutes: e.target.value }))}
                      placeholder="10"
                      type="text"
                      inputMode="decimal"
                      className="modal-input"
                    />
                    {machineForm.category === 'print' && (
                      <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                        {t('help_machine_setup')}
                      </p>
                    )}
                  </div>

                  {machineForm.category === 'print' && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_ink_technology">
                          {t('machine_ink_technology')}
                        </label>
                        <select
                          id="machine_ink_technology"
                          value={machineForm.inkTechnology}
                          onChange={(e) =>
                            setMachineForm((p) => ({
                              ...p,
                              inkTechnology: e.target.value as InkTechnology,
                            }))
                          }
                          className="modal-input cursor-pointer"
                        >
                          {INK_TECHNOLOGIES.map((tech) => (
                            <option key={tech} value={tech}>
                              {t(`ink_tech_${tech}`)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_default_ink">
                          {t('machine_default_ink')}
                        </label>
                        <input
                          id="machine_default_ink"
                          value={machineForm.defaultInkMlPerM2}
                          onChange={(e) => setMachineForm((p) => ({ ...p, defaultInkMlPerM2: e.target.value }))}
                          placeholder="10"
                          type="text"
                          inputMode="decimal"
                          className="modal-input"
                        />
                        <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                          {t('help_machine_default_ink')}
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_roll_margin">
                          {t('roll_margin_mm')}
                        </label>
                        <input
                          id="machine_roll_margin"
                          value={machineForm.defaultRollMarginMm}
                          onChange={(e) => setMachineForm((p) => ({ ...p, defaultRollMarginMm: e.target.value }))}
                          placeholder="15"
                          type="text"
                          inputMode="decimal"
                          className="modal-input"
                        />
                        <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                          {t('help_roll_margin')}
                        </p>
                      </div>

                      {/* Epson LFP-style Per-Printer Multi-Channel Ink Set */}
                      <div className="sm:col-span-2 mt-2 p-3.5 rounded-xl border border-blue-500/25 bg-blue-500/5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-[var(--text-primary)]">
                              {t('machine_ink_set_title')}
                            </div>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {t('machine_ink_set_hint')}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setMachineForm((p) => ({
                                ...p,
                                inkChannels: [
                                  ...p.inkChannels,
                                  { id: createId('inkch'), name: 'Ciano (C)', colorHex: '#06b6d4', volumeMl: '700', price: '110', isSpecial: false, defaultMlPerM2: '' },
                                  { id: createId('inkch'), name: 'Magenta (M)', colorHex: '#ec4899', volumeMl: '700', price: '110', isSpecial: false, defaultMlPerM2: '' },
                                  { id: createId('inkch'), name: 'Amarelo (Y)', colorHex: '#eab308', volumeMl: '700', price: '110', isSpecial: false, defaultMlPerM2: '' },
                                  { id: createId('inkch'), name: 'Preto (K)', colorHex: '#0f172a', volumeMl: '700', price: '110', isSpecial: false, defaultMlPerM2: '' },
                                ],
                              }))
                            }
                            className="btn-outline btn-sm text-[11px] py-1 px-2"
                          >
                            {t('machine_ink_preset_cmyk')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMachineForm((p) => ({
                                ...p,
                                inkTechnology: 'latex',
                                inkChannels: [
                                  ...p.inkChannels,
                                  { id: createId('inkch'), name: 'Ciano (C)', colorHex: '#06b6d4', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                                  { id: createId('inkch'), name: 'Magenta (M)', colorHex: '#ec4899', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                                  { id: createId('inkch'), name: 'Amarelo (Y)', colorHex: '#eab308', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                                  { id: createId('inkch'), name: 'Preto (K)', colorHex: '#0f172a', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                                  { id: createId('inkch'), name: 'Light Cyan (Lc)', colorHex: '#67e8f9', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                                  { id: createId('inkch'), name: 'Light Magenta (Lm)', colorHex: '#f9a8d4', volumeMl: '775', price: '125', isSpecial: false, defaultMlPerM2: '' },
                                  { id: createId('inkch'), name: 'Optimizer (OP)', colorHex: '#cbd5e1', volumeMl: '775', price: '125', isSpecial: true, defaultMlPerM2: '0.35' },
                                ],
                              }))
                            }
                            className="btn-outline btn-sm text-[11px] py-1 px-2"
                          >
                            {t('machine_ink_preset_hp_latex')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMachineForm((p) => ({
                                ...p,
                                inkChannels: [
                                  ...p.inkChannels,
                                  { id: createId('inkch'), name: 'Branco (W)', colorHex: '#f8fafc', volumeMl: '350', price: '165', isSpecial: true, defaultMlPerM2: '0.50' },
                                ],
                              }))
                            }
                            className="btn-outline btn-sm text-[11px] py-1 px-2"
                          >
                            {t('machine_ink_preset_white')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMachineForm((p) => ({
                                ...p,
                                inkChannels: [
                                  ...p.inkChannels,
                                  { id: createId('inkch'), name: 'Metálico (Ms)', colorHex: '#94a3b8', volumeMl: '350', price: '220', isSpecial: true, defaultMlPerM2: '0.40' },
                                ],
                              }))
                            }
                            className="btn-outline btn-sm text-[11px] py-1 px-2"
                          >
                            {t('machine_ink_preset_metallic')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMachineForm((p) => ({
                                ...p,
                                inkChannels: [
                                  ...p.inkChannels,
                                  { id: createId('inkch'), name: 'Verniz (V)', colorHex: '#cbd5e1', volumeMl: '500', price: '140', isSpecial: true, defaultMlPerM2: '0.45' },
                                ],
                              }))
                            }
                            className="btn-outline btn-sm text-[11px] py-1 px-2"
                          >
                            {t('machine_ink_preset_varnish')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMachineForm((p) => ({
                                ...p,
                                inkChannels: [
                                  ...p.inkChannels,
                                  { id: createId('inkch'), name: '', colorHex: '#6366f1', volumeMl: '700', price: '', isSpecial: false, defaultMlPerM2: '' },
                                ],
                              }))
                            }
                            className="btn-outline btn-sm text-[11px] py-1 px-2"
                          >
                            {t('machine_ink_add_channel')}
                          </button>
                        </div>

                        {machineForm.inkChannels.length > 0 && (
                          <div className="space-y-2">
                            <div className="hidden sm:grid grid-cols-12 gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] px-0.5">
                              <div className="col-span-4">{t('machine_ink_col_channel')}</div>
                              <div className="col-span-2">{t('machine_ink_col_type')}</div>
                              <div className="col-span-2">ml</div>
                              <div className="col-span-2">{curSymbol}</div>
                              <div className="col-span-1 text-right">{curSymbol}/ml</div>
                              <div className="col-span-1" />
                            </div>
                            {machineForm.inkChannels.map((ch, idx) => {
                              const vol = parseNum(ch.volumeMl);
                              const pr = parseNum(ch.price);
                              const unitCost = vol > 0 && pr >= 0 ? pr / vol : 0;
                              return (
                                <div key={ch.id} className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-2 space-y-1.5">
                                  <div className="grid grid-cols-12 gap-1.5 items-center">
                                    <div className="col-span-12 sm:col-span-4 flex items-center gap-1.5">
                                      <span
                                        className="w-3.5 h-3.5 rounded-full border border-slate-400/50 shrink-0"
                                        style={{ backgroundColor: ch.colorHex || '#64748b' }}
                                        aria-hidden="true"
                                      />
                                      <input
                                        type="text"
                                        value={ch.name}
                                        onChange={(e) =>
                                          setMachineForm((p) => ({
                                            ...p,
                                            inkChannels: p.inkChannels.map((x, i) =>
                                              i === idx ? { ...x, name: e.target.value } : x
                                            ),
                                          }))
                                        }
                                        placeholder="Ciano (C)"
                                        className="modal-input text-xs h-8 py-0 px-2"
                                      />
                                    </div>
                                    <div className="col-span-4 sm:col-span-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setMachineForm((p) => ({
                                            ...p,
                                            inkChannels: p.inkChannels.map((x, i) =>
                                              i === idx ? { ...x, isSpecial: !x.isSpecial } : x
                                            ),
                                          }))
                                        }
                                        className={`w-full h-8 rounded-lg text-[10px] font-bold border transition-colors ${
                                          ch.isSpecial
                                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                            : 'border-[var(--border-color)] bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
                                        }`}
                                      >
                                        {ch.isSpecial
                                          ? t('machine_ink_type_special')
                                          : t('machine_ink_type_standard')}
                                      </button>
                                    </div>
                                    <div className="col-span-3 sm:col-span-2">
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        value={ch.volumeMl}
                                        onChange={(e) =>
                                          setMachineForm((p) => ({
                                            ...p,
                                            inkChannels: p.inkChannels.map((x, i) =>
                                              i === idx ? { ...x, volumeMl: e.target.value } : x
                                            ),
                                          }))
                                        }
                                        placeholder="700"
                                        className="modal-input text-xs h-8 py-0 px-2 tabular-nums"
                                      />
                                    </div>
                                    <div className="col-span-3 sm:col-span-2">
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        value={ch.price}
                                        onChange={(e) =>
                                          setMachineForm((p) => ({
                                            ...p,
                                            inkChannels: p.inkChannels.map((x, i) =>
                                              i === idx ? { ...x, price: e.target.value } : x
                                            ),
                                          }))
                                        }
                                        placeholder="110"
                                        className="modal-input text-xs h-8 py-0 px-2 tabular-nums"
                                      />
                                    </div>
                                    <div className="col-span-1 text-right text-[10px] font-semibold text-[var(--text-primary)] tabular-nums">
                                      {vol > 0 ? unitCost.toFixed(3) : '—'}
                                    </div>
                                    <div className="col-span-1 flex justify-end">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setMachineForm((p) => ({
                                            ...p,
                                            inkChannels: p.inkChannels.filter((_, i) => i !== idx),
                                          }))
                                        }
                                        className="p-1 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10"
                                        aria-label={t('delete_action')}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                  {ch.isSpecial && (
                                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-dashed border-[var(--border-color)] text-[11px]">
                                      <span className="text-[var(--text-secondary)]">
                                        {t('machine_special_ink_rate')}:
                                      </span>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        value={ch.defaultMlPerM2}
                                        onChange={(e) =>
                                          setMachineForm((p) => ({
                                            ...p,
                                            inkChannels: p.inkChannels.map((x, i) =>
                                              i === idx ? { ...x, defaultMlPerM2: e.target.value } : x
                                            ),
                                          }))
                                        }
                                        placeholder="0.50"
                                        className="w-20 h-7 px-2 text-xs rounded-md border border-amber-500/40 bg-[var(--bg-primary)] tabular-nums"
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                            {(() => {
                              const stdRows = machineForm.inkChannels.filter(
                                (c) => !c.isSpecial && parseNum(c.volumeMl) > 0 && parseNum(c.price) >= 0
                              );
                              if (stdRows.length === 0) return null;
                              const avg =
                                stdRows.reduce(
                                  (acc, c) => acc + parseNum(c.price) / parseNum(c.volumeMl),
                                  0
                                ) / stdRows.length;
                              return (
                                <p className="text-[11px] font-semibold text-[var(--accent-primary)] tabular-nums px-1">
                                  {t('machine_ink_avg_summary', {
                                    cost: `${curSymbol}${avg.toFixed(3)}`,
                                    n: stdRows.length,
                                  })}
                                </p>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* Print Modes (Passes / Quality) or Cut Types */}
                <div className="pt-3 border-t border-[var(--border-color)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        {machineForm.category === 'cut'
                          ? t('cut_machine_modes_title')
                          : t('machine_print_modes_title')}
                      </span>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {machineForm.category === 'cut'
                          ? t('machine_cut_modes_hint')
                          : t('machine_print_modes_hint')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setMachineForm((p) => ({
                          ...p,
                          printModes: [
                            ...p.printModes,
                            { id: createId('mode'), name: '', speedM2PerHour: '', inkMlPerM2: '' },
                          ],
                        }))
                      }
                      className="btn-outline btn-sm text-xs flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('machine_add_mode')}</span>
                    </button>
                  </div>

                  {machineForm.printModes.length > 0 && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-12 gap-2 text-[11px] font-semibold text-[var(--text-secondary)] px-0.5">
                        <div className={machineForm.category === 'cut' ? 'col-span-8' : 'col-span-5'}>
                          {machineForm.category === 'cut'
                            ? t('cut_machine_modes_title')
                            : t('machine_mode_profile_col')}
                        </div>
                        <div className="col-span-3">{t('machine_speed_col')}</div>
                        {machineForm.category === 'print' && (
                          <div className="col-span-3">{t('machine_ink_col')}</div>
                        )}
                        <div className="col-span-1" />
                      </div>
                      {machineForm.printModes.map((pm, idx) => (
                        <div key={pm.id} className="grid grid-cols-12 gap-2 items-center">
                          <div className={machineForm.category === 'cut' ? 'col-span-8' : 'col-span-5'}>
                            <input
                              type="text"
                              value={pm.name}
                              onChange={(e) =>
                                setMachineForm((p) => ({
                                  ...p,
                                  printModes: p.printModes.map((x, i) =>
                                    i === idx ? { ...x, name: e.target.value } : x
                                  ),
                                }))
                              }
                              placeholder={
                                machineForm.category === 'cut'
                                  ? t('machine_cut_mode_placeholder')
                                  : t('machine_print_mode_placeholder')
                              }
                              className="modal-input text-xs"
                            />
                          </div>
                          <div className="col-span-3">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={pm.speedM2PerHour}
                              onChange={(e) =>
                                setMachineForm((p) => ({
                                  ...p,
                                  printModes: p.printModes.map((x, i) =>
                                    i === idx ? { ...x, speedM2PerHour: e.target.value } : x
                                  ),
                                }))
                              }
                              placeholder="m²/h"
                              className="modal-input text-xs"
                            />
                          </div>
                          {machineForm.category === 'print' && (
                            <div className="col-span-3">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={pm.inkMlPerM2}
                                onChange={(e) =>
                                  setMachineForm((p) => ({
                                    ...p,
                                    printModes: p.printModes.map((x, i) =>
                                      i === idx ? { ...x, inkMlPerM2: e.target.value } : x
                                    ),
                                  }))
                                }
                                placeholder={t('machine_ink_opt_placeholder')}
                                className="modal-input text-xs"
                              />
                            </div>
                          )}
                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setMachineForm((p) => ({
                                  ...p,
                                  printModes: p.printModes.filter((_, i) => i !== idx),
                                }))
                              }
                              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10"
                              aria-label={t('delete_action')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button type="submit" className="btn-primary w-full text-sm font-semibold">
                  {editingId ? t('update_btn') : t('save_btn')}
                </button>
              </form>

              <div className="space-y-2.5">
                {machines.length > 0 ? (
                  machines.map((m) => (
                    <div
                      key={m.id}
                      className="flex justify-between items-center gap-3 p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl text-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--text-primary)] truncate">{m.nome}</span>
                          {m.category === 'cut' ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold shrink-0">
                              {t('machine_cat_cut')}
                            </span>
                          ) : m.inkTechnology ? (
                            <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-[var(--accent-primary)] text-[10px] font-bold shrink-0">
                              {t(`ink_tech_${m.inkTechnology}`)}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5 flex flex-wrap gap-3 tabular-nums">
                          <span>
                            {curSymbol}
                            {m.hourlyCost.toFixed(2)}/h
                          </span>
                          {m.category === 'cut' ? (
                            <>
                              {m.speedM2PerHour > 0 && <span>{m.speedM2PerHour} m²/h</span>}
                              <span>
                                {t('cut_machine_time_short')}: {m.setupMinutes} min
                              </span>
                              {m.printModes && m.printModes.length > 0 && (
                                <span>
                                  {t('cut_machine_modes_title')}: {m.printModes.map((pm) => pm.name).join(' · ')}
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              {m.speedM2PerHour > 0 && <span>{m.speedM2PerHour} m²/h</span>}
                              {m.setupMinutes > 0 && (
                                <span>
                                  {t('machine_setup_short')}: {m.setupMinutes} min
                                </span>
                              )}
                              {m.defaultInkId && (
                                <span>{inks.find((ink) => ink.id === m.defaultInkId)?.nome ?? ''}</span>
                              )}
                              {m.defaultInkMlPerM2 && <span>{m.defaultInkMlPerM2} ml/m²</span>}
                              {m.inkChannels && m.inkChannels.length > 0 ? (() => {
                                const std = m.inkChannels.filter((c) => !c.isSpecial && c.volumeMl > 0);
                                const spc = m.inkChannels.filter((c) => c.isSpecial && c.volumeMl > 0);
                                const avg = std.length > 0
                                  ? std.reduce((acc, c) => acc + c.price / c.volumeMl, 0) / std.length
                                  : 0;
                                return (
                                  <>
                                    {std.length > 0 && (
                                      <span className="text-[var(--accent-primary)] font-semibold">
                                        {std.length} {t('machine_ink_type_standard').toLowerCase()} ({curSymbol}{avg.toFixed(3)}/ml)
                                      </span>
                                    )}
                                    {spc.length > 0 && (
                                      <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                        +{spc.length} {t('machine_ink_type_special').toLowerCase()}
                                      </span>
                                    )}
                                  </>
                                );
                              })() : (
                                <>
                                  {m.cartridgePrice && m.cartridgeVolumeMl && (
                                    <span>
                                      {curSymbol}
                                      {m.cartridgePrice}/{m.cartridgeVolumeMl}ml
                                    </span>
                                  )}
                                  {m.specialInkPrice && m.specialInkVolumeMl && (
                                    <span className="text-amber-600 dark:text-amber-400">
                                      {m.specialInkLabel || t('special_ink_default_label')}: {curSymbol}
                                      {m.specialInkPrice}/{m.specialInkVolumeMl}ml
                                    </span>
                                  )}
                                </>
                              )}
                              {m.defaultRollMarginMm !== undefined && (
                                <span>{t('machine_rollers_per_side', { mm: m.defaultRollMarginMm })}</span>
                              )}
                              {m.printModes && m.printModes.length > 0 && (
                                <span>
                                  {t('machine_modes_short')}:{' '}
                                  {m.printModes.map((pm) => `${pm.name} (${pm.speedM2PerHour} m²/h)`).join(' · ')}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditMachine(m)}
                          className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-blue-500/10"
                          aria-label={t('edit_item')}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMachine(m.id)}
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
            </>
          ) : (
            <form onSubmit={handleSettingsSubmit} className="space-y-4">
              <InfoBanner>{t('help_settings_intro')}</InfoBanner>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="settings_overhead">
                    {t('overhead_pct_label')}
                  </label>
                  <input
                    id="settings_overhead"
                    type="text"
                    inputMode="decimal"
                    value={overheadPct}
                    onChange={(e) => setOverheadPct(e.target.value)}
                    className="modal-input"
                  />
                  <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                    {t('help_overhead_pct')}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="settings_min_order">
                    {t('minimum_order_label')} ({curSymbol})
                  </label>
                  <input
                    id="settings_min_order"
                    type="text"
                    inputMode="decimal"
                    value={minOrder}
                    onChange={(e) => setMinOrder(e.target.value)}
                    className="modal-input"
                  />
                  <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                    {t('help_minimum_order')}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="settings_labor_rate">
                    {t('default_labor_rate_label')} ({curSymbol}/h)
                  </label>
                  <input
                    id="settings_labor_rate"
                    type="text"
                    inputMode="decimal"
                    value={defaultLaborRate}
                    onChange={(e) => setDefaultLaborRate(e.target.value)}
                    className="modal-input"
                  />
                  <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                    {t('help_default_labor_rate')}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5" htmlFor="settings_tax_rate">
                    {t('default_tax_rate_label')}
                  </label>
                  <input
                    id="settings_tax_rate"
                    type="text"
                    inputMode="decimal"
                    value={defaultTaxRate}
                    onChange={(e) => setDefaultTaxRate(e.target.value)}
                    className="modal-input"
                  />
                  <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                    {t('help_default_tax_rate')}
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={onClose} className="btn-outline btn-sm">
                  {t('cancel_btn')}
                </button>
                <button type="submit" className="btn-primary btn-sm px-5">
                  {t('save_btn')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
