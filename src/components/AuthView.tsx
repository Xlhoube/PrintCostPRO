import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Moon,
  Sun,
  User,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { TranslatorFn } from '../i18n';
import type { ToastType } from '../hooks/useToast';
import { isAppwriteConfigured } from '../services/appwrite/config';
import {
  completePasswordRecovery,
  getCurrentUser,
  loginWithEmail,
  registerWithEmail,
  requestPasswordRecovery,
} from '../services/appwrite/authService';
import {
  acceptTeamInvitation,
  PENDING_TEAM_STORAGE_KEY,
} from '../services/appwrite/workspaceService';
import type { AppRoute, AuthUser, Language, ThemeMode } from '../types';

const LANGUAGE_CODES: readonly Language[] = ['pt', 'en', 'fr', 'es'];

interface AuthViewProps {
  mode: 'login' | 'register' | 'reset';
  lang: Language;
  setLang: (lang: Language) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  t: TranslatorFn;
  navigate: (to: AppRoute | string) => void;
  onAuthSuccess: (user: AuthUser) => Promise<void> | void;
  onContinueLocalDemo: () => void;
  showToast: (message: string, type?: ToastType) => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  mode,
  lang,
  setLang,
  theme,
  toggleTheme,
  t,
  navigate,
  onAuthSuccess,
  onContinueLocalDemo,
  showToast,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [inviteAccepted, setInviteAccepted] = useState(false);
  const [acceptingInvite, setAcceptingInvite] = useState(false);
  const didAcceptInviteRef = useRef(false);
  const appwriteReady = isAppwriteConfigured();

  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const resetUserId = searchParams?.get('userId')?.trim() || '';
  const resetSecret = searchParams?.get('secret')?.trim() || '';
  const inviteTeamId = searchParams?.get('teamId')?.trim() || '';
  const inviteMembershipId = searchParams?.get('membershipId')?.trim() || '';
  const hasTeamInvite = Boolean(
    mode !== 'reset' && inviteTeamId && inviteMembershipId && resetUserId && resetSecret
  );

  useEffect(() => {
    if (!hasTeamInvite || !appwriteReady || didAcceptInviteRef.current) return;
    didAcceptInviteRef.current = true;
    setAcceptingInvite(true);
    acceptTeamInvitation(inviteTeamId, inviteMembershipId, resetUserId, resetSecret)
      .then(async () => {
        try {
          window.sessionStorage.setItem(PENDING_TEAM_STORAGE_KEY, inviteTeamId);
        } catch {
          // ignore
        }
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', window.location.pathname);
        }
        const activeUser = await getCurrentUser().catch(() => null);
        if (activeUser) {
          await onAuthSuccess(activeUser);
          showToast(t('team_invite_accepted_toast'), 'success');
          navigate('/app');
          return;
        }
        setInviteAccepted(true);
        showToast(t('team_invite_accepted_toast'), 'success');
      })
      .catch(() => {
        setErrorMsg(t('team_invite_accept_failed'));
      })
      .finally(() => {
        setAcceptingInvite(false);
      });
  }, [appwriteReady, hasTeamInvite, inviteMembershipId, inviteTeamId, navigate, onAuthSuccess, resetSecret, resetUserId, showToast, t]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!appwriteReady) {
      setErrorMsg(t('auth_appwrite_not_configured'));
      return;
    }

    if (mode === 'reset') {
      if (!resetUserId || !resetSecret) {
        setErrorMsg(t('auth_reset_invalid_link'));
        return;
      }
      if (password.length < 8 || password !== confirmPassword) {
        setErrorMsg(t('auth_reset_mismatch'));
        return;
      }
      setSubmitting(true);
      try {
        await completePasswordRecovery(resetUserId, resetSecret, password);
        showToast(t('auth_reset_success'), 'success');
        navigate('/login');
      } catch {
        setErrorMsg(t('auth_reset_invalid_link'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const user =
        mode === 'register'
          ? await registerWithEmail(name.trim() || email.split('@')[0], email.trim(), password)
          : await loginWithEmail(email.trim(), password);

      await onAuthSuccess(user);
      showToast(
        mode === 'register' ? t('auth_register_success') : t('auth_login_success'),
        'success'
      );
      navigate('/app');
    } catch (err) {
      if (mode === 'register') {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? Number((err as { code?: unknown }).code)
            : 0;
        const msg = err instanceof Error ? err.message : '';
        if (code === 409 || /already exists|duplicate/i.test(msg)) {
          setErrorMsg(t('auth_email_exists'));
        } else if (/password/i.test(msg)) {
          setErrorMsg(t('auth_password_weak'));
        } else {
          setErrorMsg(t('auth_register_failed'));
        }
      } else {
        const errType =
          typeof err === 'object' && err !== null && 'type' in err
            ? String((err as { type?: unknown }).type)
            : '';
        const msg = err instanceof Error ? err.message : '';
        if (
          errType === 'user_session_already_exists' ||
          /session is active|session already exists/i.test(msg)
        ) {
          const activeUser = await getCurrentUser().catch(() => null);
          if (activeUser) {
            await onAuthSuccess(activeUser);
            navigate('/app');
            return;
          }
        }
        setErrorMsg(t('auth_invalid_credentials'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecovery = async () => {
    if (!appwriteReady) {
      showToast(t('auth_appwrite_not_configured'), 'info');
      return;
    }
    if (!email.trim()) {
      setErrorMsg(t('auth_email'));
      return;
    }
    try {
      await requestPasswordRecovery(email.trim(), `${window.location.origin}/reset-password`);
      showToast(t('auth_recovery_sent'), 'success');
    } catch {
      showToast(t('auth_recovery_sent'), 'info');
    }
  };

  const heading =
    mode === 'register'
      ? t('auth_register_title')
      : mode === 'reset'
      ? t('auth_reset_title')
      : t('auth_login_title');

  const isResetMissingParams = mode === 'reset' && (!resetUserId || !resetSecret);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5"
          >
            <BrandLogo className="w-9 h-9 shrink-0 shadow-sm" />
            <span className="font-bold text-lg">{t('app_name')}</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <select
                aria-label={t('language_label')}
                value={lang}
                onChange={(e) => setLang(e.target.value as Language)}
                className="bg-transparent text-xs font-medium focus:outline-none"
              >
                {LANGUAGE_CODES.map((code) => (
                  <option key={code} value={code} className="dark:bg-slate-800">
                    {code.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              title={t('toggle_theme')}
              aria-label={t('toggle_theme')}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 py-10">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5 text-center">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{heading}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('auth_subtitle')}</p>
          </div>

          {!appwriteReady && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{t('auth_appwrite_not_configured')}</span>
              </div>
              <button
                type="button"
                onClick={onContinueLocalDemo}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <span>{t('auth_continue_local')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {isResetMissingParams && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 space-y-2">
              <p>{t('auth_reset_invalid_link')}</p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
              >
                {t('auth_switch_to_login')}
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {(hasTeamInvite || inviteAccepted) && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
              <div className="flex items-center gap-2">
                {acceptingInvite ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {inviteAccepted
                    ? t('team_invite_accepted_toast')
                    : acceptingInvite
                    ? t('loading_label')
                    : t('team_invite_accept_banner')}
                </span>
              </div>
              {inviteAccepted && (
                <p className="pl-6 text-[11px] opacity-90">{t('team_invite_set_password_hint')}</p>
              )}
            </div>
          )}

          {mode === 'reset' ? (
            !isResetMissingParams && (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="auth_new_password" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {t('auth_new_password')}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth_new_password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth_confirm_password" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {t('auth_confirm_password')}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth_confirm_password"
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-60 transition-colors"
                >
                  {submitting ? (
                    <span className="inline-flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>{t('loading_label')}</span>
                    </span>
                  ) : (
                    t('auth_reset_btn')
                  )}
                </button>
              </form>
            )
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label htmlFor="auth_name" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {t('auth_name')}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth_name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="PrintShop Lda"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth_email" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {t('auth_email')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth_email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="geral@grafica.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="auth_password" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {t('auth_password')}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={handleRecovery}
                      className="text-xs text-emerald-600 hover:underline"
                    >
                      {t('auth_forgot_password')}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth_password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-60 transition-colors"
              >
                {submitting ? (
                  <span className="inline-flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{t('loading_label')}</span>
                  </span>
                ) : mode === 'register' ? (
                  t('auth_register_btn')
                ) : (
                  t('auth_login_btn')
                )}
              </button>
            </form>
          )}

          {appwriteReady && (
            <button
              type="button"
              onClick={onContinueLocalDemo}
              className="w-full py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {t('auth_continue_local')}
            </button>
          )}

          <div className="text-center text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div>
              <button
                type="button"
                onClick={() => navigate(mode === 'register' ? '/login' : '/register')}
                className="text-emerald-600 font-semibold hover:underline"
              >
                {mode === 'register' ? t('auth_switch_to_login') : t('auth_switch_to_register')}
              </button>
            </div>
            <div className="flex items-center justify-center gap-4 text-[11px]">
              <button type="button" onClick={() => navigate('/privacy')} className="hover:underline">
                {t('legal_privacy_title')}
              </button>
              <button type="button" onClick={() => navigate('/terms')} className="hover:underline">
                {t('legal_terms_title')}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
