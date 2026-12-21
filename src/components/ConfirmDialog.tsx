import React, { useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { TranslatorFn } from '@/i18n';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';

interface ConfirmDialogProps {
  isOpen: boolean;
  message: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  t: TranslatorFn;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  message,
  danger = false,
  onConfirm,
  onCancel,
  t,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(isOpen, dialogRef, onCancel);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-[var(--modal-overlay)] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onCancel}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--glass-bg)] shadow-2xl p-6 focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`p-2 rounded-xl ${
                danger
                  ? 'bg-red-500/15 text-red-500'
                  : 'bg-blue-500/15 text-blue-500'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 id="confirm-dialog-title" className="text-base font-bold text-[var(--text-primary)]">
              {t('confirm_title')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1"
            aria-label={t('cancel_btn')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-[var(--text-secondary)] leading-relaxed">
          {message}
        </p>

        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} className="btn-outline btn-sm">
            {t('cancel_btn')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`btn-sm px-4 py-2 rounded-lg text-white font-semibold ${
              danger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)]'
            }`}
          >
            {t('confirm_btn')}
          </button>
        </div>
      </div>
    </div>
  );
};
