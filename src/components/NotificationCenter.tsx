import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { AppNotification, Language, NotificationPermissionState } from '@/types';
import type { TranslatorFn } from '@/i18n';
import { getLocaleForLang } from '@/engine/numbers';

interface NotificationCenterProps {
  notifications: AppNotification[];
  unreadCount: number;
  permission: NotificationPermissionState;
  enabled: boolean;
  busy: boolean;
  lang: Language;
  t: TranslatorFn;
  onEnablePush: () => void;
  onDisablePush: () => void;
  onSendTest: () => void;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
  onSelectQuote?: (quoteId: string) => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  unreadCount,
  permission,
  enabled,
  busy,
  lang,
  t,
  onEnablePush,
  onDisablePush,
  onSendTest,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
  onSelectQuote,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const formatTime = (iso: string) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleString(getLocaleForLang(lang), {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderTypeIcon = (type: AppNotification['type']) => {
    if (type === 'quote_approved') {
      return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />;
    }
    if (type === 'quote_rejected') {
      return <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />;
    }
    return <Bell className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />;
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={t('notifications_title')}
        aria-label={t('notifications_title')}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`relative h-9 w-9 flex items-center justify-center rounded-lg border transition-colors ${
          open
            ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
            : 'border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]'
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[var(--bg-secondary)]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/25 sm:hidden"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <div
            role="region"
            aria-label={t('notifications_title')}
            className="fixed inset-x-4 top-20 mx-auto max-w-[340px] sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 sm:max-w-none sm:mx-0 z-50 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] shadow-xl overflow-hidden text-left"
          >
            {/* Header */}
            <div className="px-3.5 py-2.5 border-b border-[var(--border-color)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  {t('notifications_title')}
                </span>
              </div>
              {notifications.length > 0 && (
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllAsRead}
                      className="text-[10px] font-semibold text-[var(--accent-primary)] hover:underline flex items-center gap-1"
                    >
                      <CheckCheck className="w-3 h-3" />
                      <span>{t('notifications_mark_all_read')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="text-[10px] font-semibold text-[var(--text-muted)] hover:text-rose-500 flex items-center gap-0.5"
                    title={t('notifications_clear_all')}
                    aria-label={t('notifications_clear_all')}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Push status banner */}
            <div className="px-3.5 py-2.5 bg-[var(--bg-tertiary)]/50 border-b border-[var(--border-color)]">
              {permission === 'unsupported' ? (
                <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                  <BellOff className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('notifications_push_unsupported')}</span>
                </div>
              ) : permission === 'denied' ? (
                <div className="flex items-center gap-2 text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                  <BellOff className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('notifications_push_denied')}</span>
                </div>
              ) : permission === 'granted' && enabled ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <BellRing className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('notifications_push_active')}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onSendTest}
                      className="px-2 py-0.5 rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[10px] font-semibold text-[var(--text-primary)] hover:border-emerald-500/50 disabled:opacity-50"
                    >
                      {t('notifications_test_btn')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onDisablePush}
                      className="px-2 py-0.5 rounded-md text-[10px] font-semibold text-[var(--text-muted)] hover:text-rose-500 disabled:opacity-50"
                    >
                      {t('notifications_push_disable')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onEnablePush}
                  className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>{t('notifications_push_enable')}</span>
                </button>
              )}
            </div>

            {/* Notification list */}
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-color)]/70">
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                  {t('notifications_empty')}
                </div>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onMarkAsRead(item.id);
                      if (item.quoteId && onSelectQuote) {
                        onSelectQuote(item.quoteId);
                        setOpen(false);
                      }
                    }}
                    className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-[var(--bg-tertiary)]/60 transition-colors ${
                      item.read ? 'opacity-75' : 'bg-emerald-500/5'
                    }`}
                  >
                    {renderTypeIcon(item.type)}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                          {item.title}
                        </span>
                        {!item.read && (
                          <span
                            className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 mt-1"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                        {item.body}
                      </p>
                      {item.clientComment && (
                        <p className="text-[10px] italic text-[var(--text-muted)] truncate">
                          “{item.clientComment}”
                        </p>
                      )}
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {formatTime(item.createdAt)}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
