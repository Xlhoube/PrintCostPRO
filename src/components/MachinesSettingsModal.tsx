import React, { useEffect, useState } from 'react';
import { Cpu, Pencil, Sliders, Trash2, X } from 'lucide-react';
import type { BusinessSettings, CurrencyCode, MachineProfile } from '@/types';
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
  businessSettings: BusinessSettings;
  setBusinessSettings: React.Dispatch<React.SetStateAction<BusinessSettings>>;
  onRequestConfirm: (message: string, onConfirm: () => void, danger?: boolean) => void;
  t: TranslatorFn;
  currency: CurrencyCode;
  showToast: (message: string, type?: ToastType) => void;
}

type ModalTab = 'machines' | 'settings';

interface MachineFormState {
  nome: string;
  hourlyCost: string;
  speedM2PerHour: string;
  setupMinutes: string;
  defaultInkMlPerM2: string;
}

const EMPTY_MACHINE_FORM: MachineFormState = {
  nome: '',
  hourlyCost: '',
  speedM2PerHour: '',
  setupMinutes: '10',
  defaultInkMlPerM2: '12',
};

export const MachinesSettingsModal: React.FC<MachinesSettingsModalProps> = ({
  isOpen,
  onClose,
  machines,
  setMachines,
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

  const [overheadPct, setOverheadPct] = useState(String(businessSettings.overheadPercent));
  const [minOrder, setMinOrder] = useState(String(businessSettings.minimumOrderPrice));
  const [defaultLaborRate, setDefaultLaborRate] = useState(String(businessSettings.defaultLaborRate));
  const [defaultTaxRate, setDefaultTaxRate] = useState(String(businessSettings.defaultTaxRate));

  useEffect(() => {
    if (isOpen) {
      setOverheadPct(String(businessSettings.overheadPercent));
      setMinOrder(String(businessSettings.minimumOrderPrice));
      setDefaultLaborRate(String(businessSettings.defaultLaborRate));
      setDefaultTaxRate(String(businessSettings.defaultTaxRate));
    } else {
      setEditingId(null);
      setMachineForm(EMPTY_MACHINE_FORM);
    }
  }, [isOpen, businessSettings]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const curSymbol = CURRENCIES[currency].symbol;

  const handleEditMachine = (m: MachineProfile) => {
    setEditingId(m.id);
    setMachineForm({
      nome: m.nome,
      hourlyCost: String(m.hourlyCost),
      speedM2PerHour: String(m.speedM2PerHour),
      setupMinutes: String(m.setupMinutes),
      defaultInkMlPerM2: m.defaultInkMlPerM2 !== undefined ? String(m.defaultInkMlPerM2) : '',
    });
  };

  const handleMachineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nome = machineForm.nome.trim();
    const hourlyCost = parseNum(machineForm.hourlyCost);
    const speedM2PerHour = parseNum(machineForm.speedM2PerHour);
    const setupMinutes = parseNum(machineForm.setupMinutes);
    const defaultInk = machineForm.defaultInkMlPerM2.trim()
      ? parseNum(machineForm.defaultInkMlPerM2)
      : undefined;

    if (!nome || hourlyCost < 0 || speedM2PerHour <= 0 || setupMinutes < 0) {
      showToast(t('toast_validation_material'), 'error');
      return;
    }

    const nextMachine: MachineProfile = {
      id: editingId ?? createId('mch'),
      nome,
      hourlyCost,
      speedM2PerHour,
      setupMinutes,
      defaultInkMlPerM2: defaultInk && defaultInk > 0 ? defaultInk : undefined,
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
      onClick={onClose}
    >
      <div
        className="relative bg-[var(--glass-bg)] backdrop-blur-xl border border-[var(--border-color)] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center justify-between bg-blue-500/5">
          <h2 className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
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

          {activeTab === 'machines' ? (
            <>
              <InfoBanner>{t('help_machines_intro')}</InfoBanner>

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
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_name">
                      {t('item_label_name')} *
                    </label>
                    <input
                      id="machine_name"
                      value={machineForm.nome}
                      onChange={(e) => setMachineForm((p) => ({ ...p, nome: e.target.value }))}
                      placeholder="Ex: Impressora Eco-Solvente 1.60m"
                      className="modal-input"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_hourly_cost">
                      {t('machine_hourly_cost')} ({curSymbol}/h) *
                    </label>
                    <input
                      id="machine_hourly_cost"
                      value={machineForm.hourlyCost}
                      onChange={(e) => setMachineForm((p) => ({ ...p, hourlyCost: e.target.value }))}
                      placeholder="18.00"
                      type="text"
                      inputMode="decimal"
                      className="modal-input"
                      required
                    />
                    <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                      {t('help_machine_hourly_cost')}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_speed">
                      {t('machine_speed_m2h')} *
                    </label>
                    <input
                      id="machine_speed"
                      value={machineForm.speedM2PerHour}
                      onChange={(e) => setMachineForm((p) => ({ ...p, speedM2PerHour: e.target.value }))}
                      placeholder="12"
                      type="text"
                      inputMode="decimal"
                      className="modal-input"
                      required
                    />
                    <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                      {t('help_machine_speed')}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_setup">
                      {t('machine_setup_min')} *
                    </label>
                    <input
                      id="machine_setup"
                      value={machineForm.setupMinutes}
                      onChange={(e) => setMachineForm((p) => ({ ...p, setupMinutes: e.target.value }))}
                      placeholder="10"
                      type="text"
                      inputMode="decimal"
                      className="modal-input"
                      required
                    />
                    <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                      {t('help_machine_setup')}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1" htmlFor="machine_default_ink">
                      {t('machine_default_ink')}
                    </label>
                    <input
                      id="machine_default_ink"
                      value={machineForm.defaultInkMlPerM2}
                      onChange={(e) => setMachineForm((p) => ({ ...p, defaultInkMlPerM2: e.target.value }))}
                      placeholder="12"
                      type="text"
                      inputMode="decimal"
                      className="modal-input"
                    />
                    <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                      {t('help_machine_default_ink')}
                    </p>
                  </div>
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
                        <div className="font-semibold text-[var(--text-primary)] truncate">{m.nome}</div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5 flex flex-wrap gap-3">
                          <span>
                            {curSymbol}
                            {m.hourlyCost.toFixed(2)}/h
                          </span>
                          <span>{m.speedM2PerHour} m²/h</span>
                          <span>Setup: {m.setupMinutes} min</span>
                          {m.defaultInkMlPerM2 && <span>{m.defaultInkMlPerM2} ml/m²</span>}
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
