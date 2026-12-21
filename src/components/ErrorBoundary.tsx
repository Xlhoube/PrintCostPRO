import React from 'react';
import { AlertOctagon, Download, RotateCcw, Trash2 } from 'lucide-react';
import type { TranslatorFn } from '@/i18n';
import {
  attemptChunkErrorReload,
  clearAppCaches,
  isChunkLoadError,
} from '@/utils/chunkRecovery';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  t: TranslatorFn;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export const SAFE_EMERGENCY_BACKUP_KEYS: readonly string[] = [
  'pcp_v1_materials',
  'pcp_v1_logistics',
  'pcp_v1_company',
  'pcp_v1_quotes',
  'pcp_v2_machines',
  'pcp_v2_settings',
  'pcp_v2_clients',
  'pcp_v1_lang',
  'pcp_v1_unit',
  'pcp_v1_currency',
  'pcp_v1_theme',
];

const SAFE_EMERGENCY_BACKUP_KEY_SET = new Set(SAFE_EMERGENCY_BACKUP_KEYS);

export function buildSafeEmergencySnapshot(
  storage: Pick<Storage, 'length' | 'key' | 'getItem'>
): Record<string, unknown> {
  const snapshot: Record<string, unknown> = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || !SAFE_EMERGENCY_BACKUP_KEY_SET.has(key)) continue;
    const val = storage.getItem(key);
    try {
      snapshot[key] = val ? JSON.parse(val) : val;
    } catch {
      snapshot[key] = val;
    }
  }
  return snapshot;
}

export const LOCAL_LICENSE_STORAGE_KEY = 'pcp_v4_local_license';

export function resetLocalStoragePreservingLicense(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'clear'>
): void {
  const savedLicense = storage.getItem(LOCAL_LICENSE_STORAGE_KEY);
  storage.clear();
  if (savedLicense !== null) {
    storage.setItem(LOCAL_LICENSE_STORAGE_KEY, savedLicense);
  }
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unknown error',
    };
  }

  componentDidCatch(error: Error) {
    if (isChunkLoadError(error?.message)) {
      attemptChunkErrorReload();
    }
  }

  handleReloadApp = () => {
    void clearAppCaches().finally(() => {
      window.location.reload();
    });
  };

  handleExportEmergencyBackup = () => {
    try {
      const snapshot = buildSafeEmergencySnapshot(window.localStorage);
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `printcost_emergency_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  };

  handleResetData = () => {
    if (
      typeof window !== 'undefined' &&
      typeof window.confirm === 'function' &&
      !window.confirm(this.props.t('error_boundary_reset_confirm'))
    ) {
      return;
    }
    try {
      resetLocalStoragePreservingLicense(window.localStorage);
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { t } = this.props;
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-primary)]">
        <div className="max-w-lg w-full bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl p-8 shadow-xl text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center mb-4">
            <AlertOctagon className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">{t('error_boundary_title')}</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">{t('error_boundary_desc')}</p>
          {this.state.errorMessage && (
            <details className="mt-4 text-left">
              <summary className="text-xs font-semibold text-[var(--text-muted)] cursor-pointer hover:text-[var(--text-primary)]">
                {t('error_boundary_tech_details')}
              </summary>
              <pre className="mt-2 p-3 rounded-lg bg-[var(--bg-tertiary)] text-xs text-red-500 overflow-x-auto">
                {this.state.errorMessage}
              </pre>
            </details>
          )}
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={this.handleExportEmergencyBackup}
              className="btn-outline btn-sm flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              {t('error_boundary_export')}
            </button>
            <button
              type="button"
              onClick={this.handleReloadApp}
              className="btn-primary btn-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              {t('error_boundary_reload')}
            </button>
            <button
              type="button"
              onClick={this.handleResetData}
              className="btn-danger btn-sm flex items-center justify-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              {t('error_boundary_reset')}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
