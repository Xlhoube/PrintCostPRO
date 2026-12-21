import React, { useEffect, useState } from 'react';
import { Loader2, Lock, Send, Users, X } from 'lucide-react';
import type { TranslatorFn } from '../i18n';
import type { ToastType } from '../hooks/useToast';
import { inviteTeamMember, listTeamMembers } from '../services/appwrite/workspaceService';
import type {
  PlanEntitlements,
  TeamMember,
  WorkspaceMeta,
} from '../types';

interface TeamModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: WorkspaceMeta;
  entitlements: PlanEntitlements;
  isLocalDemo: boolean;
  t: TranslatorFn;
  showToast: (message: string, type?: ToastType) => void;
  onOpenBilling: () => void;
}

export const TeamModal: React.FC<TeamModalProps> = ({
  isOpen,
  onClose,
  workspace,
  entitlements,
  isLocalDemo,
  t,
  showToast,
  onOpenBilling,
}) => {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [inviting, setInviting] = useState(false);

  const canManageTeam = entitlements.maxTeamMembers > 1;

  useEffect(() => {
    if (!isOpen || isLocalDemo || !canManageTeam || !workspace.teamId) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    listTeamMembers(workspace.teamId)
      .then((list) => {
        if (!cancelled) setMembers(list);
      })
      .catch(() => {
        if (!cancelled) setMembers([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, isLocalDemo, canManageTeam, workspace.teamId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !workspace.teamId) return;

    setInviting(true);
    try {
      await inviteTeamMember(
        workspace.teamId,
        inviteEmail.trim(),
        inviteRole,
        `${window.location.origin}/login`
      );
      setInviteEmail('');
      const refreshed = await listTeamMembers(workspace.teamId);
      setMembers(refreshed);
      showToast(t('team_invite_sent'), 'success');
    } catch {
      showToast(t('team_invite_failed'), 'error');
    } finally {
      setInviting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-emerald-600" />
            <h2 id="team-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
              {t('team_modal_title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('cancel_btn')}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!canManageTeam ? (
            <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-5 text-center space-y-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {t('team_requires_pro')}
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBilling();
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
              >
                {t('upgrade_btn')}
              </button>
            </div>
          ) : isLocalDemo ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-5 text-sm text-slate-600 dark:text-slate-300 text-center">
              {t('team_local_only_notice')}
            </div>
          ) : (
            <>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t('team_members_limit', {
                  count: members.length,
                  max: entitlements.maxTeamMembers,
                })}
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto">
                {loading ? (
                  <div
                    role="status"
                    aria-busy="true"
                    className="text-sm text-slate-400 py-4 flex items-center justify-center gap-2"
                  >
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{t('loading_label')}</span>
                  </div>
                ) : (
                  members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {m.name || m.email}
                        </div>
                        <div className="text-xs text-slate-500">{m.email}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                          {m.roles.join(', ') || 'member'}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            m.confirmed
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                          }`}
                        >
                          {m.confirmed ? t('team_confirmed_badge') : t('team_pending_badge')}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleInvite} className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder={t('team_invite_email')}
                    disabled={members.length >= entitlements.maxTeamMembers}
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-50"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'member' | 'admin')}
                    disabled={members.length >= entitlements.maxTeamMembers}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none disabled:opacity-50"
                  >
                    <option value="member">{t('team_invite_role_member')}</option>
                    <option value="admin">{t('team_invite_role_admin')}</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={inviting || members.length >= entitlements.maxTeamMembers}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t('team_invite_btn')}</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
