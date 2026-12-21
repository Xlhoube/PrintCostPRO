import React, { useEffect, useRef, useState } from 'react';
import { Building2, ImagePlus, Trash2, X } from 'lucide-react';
import type { CompanyProfile } from '@/types';
import type { TranslatorFn } from '@/i18n';
import type { ToastType } from '@/hooks/useToast';
import { compressLogoFile, dataUrlToFile } from '@/utils/imageUpload';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';

interface CompanyProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: CompanyProfile;
  onSave: (profile: CompanyProfile) => void;
  onUploadLogoFile?: (file: File) => Promise<string | null>;
  t: TranslatorFn;
  showToast: (message: string, type?: ToastType) => void;
}

export const CompanyProfileModal: React.FC<CompanyProfileModalProps> = ({
  isOpen,
  onClose,
  profile,
  onSave,
  onUploadLogoFile,
  t,
  showToast,
}) => {
  const [form, setForm] = useState<CompanyProfile>(profile);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (isOpen) {
      setForm(profile);
    }
  }, [isOpen, profile]);

  if (!isOpen) return null;

  const handleFieldChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const result = await compressLogoFile(file);
    if (!result.ok) {
      showToast(t('logo_invalid_format'), 'error');
      return;
    }

    // Keep the compressed PNG/JPEG dataUrl as the primary logo so jsPDF, print reports,
    // and public /q/:token pages render reliably without 401/403 or CORS failures.
    // Upload the compressed EXIF-free File (never the raw user upload) to Appwrite Storage.
    if (onUploadLogoFile) {
      const compressedFile = dataUrlToFile(result.dataUrl, 'company-logo');
      if (compressedFile) {
        void onUploadLogoFile(compressedFile).catch(() => null);
      }
    }

    setForm((prev) => ({ ...prev, logoDataUrl: result.dataUrl }));
    showToast(t('logo_upload_success'), 'success');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(form);
    showToast(t('company_saved'), 'success');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--modal-overlay)] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative bg-[var(--glass-bg)] backdrop-blur-xl border border-[var(--border-color)] rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--border-color)] flex items-center justify-between bg-blue-500/5">
          <h2 id="company-modal-title" className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[var(--accent-primary)]" />
            <span>{t('company_modal_title')}</span>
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

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          <div className="p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] flex flex-col sm:flex-row items-center gap-4">
            <div className="w-28 h-20 rounded-lg border border-dashed border-[var(--border-color)] bg-[var(--bg-tertiary)]/50 flex items-center justify-center overflow-hidden shrink-0">
              {form.logoDataUrl ? (
                <img src={form.logoDataUrl} alt="Company Logo" className="max-w-full max-h-full object-contain" />
              ) : (
                <span className="text-xs text-[var(--text-muted)] font-medium">LOGO</span>
              )}
            </div>
            <div className="flex-1 text-center sm:text-left">
              <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
                {t('company_logo_label')}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoChange}
                className="hidden"
              />
              <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-outline btn-sm flex items-center gap-1.5"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>{t('upload_logo_btn')}</span>
                </button>
                {form.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, logoDataUrl: '' }))}
                    className="btn-danger btn-sm flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{t('remove_logo_btn')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="company_name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                {t('company_name_label')}
              </label>
              <input
                id="company_name"
                name="name"
                value={form.name}
                onChange={handleFieldChange}
                className="modal-input"
              />
            </div>
            <div>
              <label htmlFor="company_tax_id" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                {t('company_tax_id_label')}
              </label>
              <input
                id="company_tax_id"
                name="taxId"
                value={form.taxId}
                onChange={handleFieldChange}
                className="modal-input"
              />
            </div>
            <div>
              <label htmlFor="company_email" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                {t('company_email_label')}
              </label>
              <input
                id="company_email"
                name="email"
                type="email"
                value={form.email}
                onChange={handleFieldChange}
                className="modal-input"
              />
            </div>
            <div>
              <label htmlFor="company_phone" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                {t('company_phone_label')}
              </label>
              <input
                id="company_phone"
                name="phone"
                value={form.phone}
                onChange={handleFieldChange}
                className="modal-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="company_address" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                {t('company_address_label')}
              </label>
              <input
                id="company_address"
                name="address"
                value={form.address}
                onChange={handleFieldChange}
                className="modal-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="company_iban" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                {t('company_iban_label')}
              </label>
              <input
                id="company_iban"
                name="iban"
                value={form.iban}
                onChange={handleFieldChange}
                className="modal-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="company_default_terms" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                {t('company_terms_label')}
              </label>
              <textarea
                id="company_default_terms"
                name="defaultTerms"
                value={form.defaultTerms}
                onChange={handleFieldChange}
                rows={3}
                className="w-full p-3 text-sm bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg resize-none"
              />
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
      </div>
    </div>
  );
};
