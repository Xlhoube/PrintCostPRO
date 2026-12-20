import { useCallback, useMemo, useState } from 'react';
import type { AppNotification, NotificationPermissionState } from '@/types';
import { createId } from '@/engine/numbers';
import {
  getNotificationPermission,
  loadStoredNotifications,
  requestBrowserNotificationPermission,
  saveStoredNotifications,
  showLocalPushNotification,
  subscribeToWebPush,
  unsubscribeFromWebPush,
} from '@/services/pushNotificationService';

const PUSH_ENABLED_STORAGE_KEY = 'pcp_v4_push_enabled';
const DEDUPE_WINDOW_MS = 10_000;

export interface PushCloudContext {
  workspaceId: string;
  userId: string;
  teamId: string;
}

export interface NotifyInput extends Omit<AppNotification, 'id' | 'createdAt' | 'read'> {
  url?: string;
}

export interface UsePushNotificationsResult {
  permission: NotificationPermissionState;
  enabled: boolean;
  busy: boolean;
  notifications: AppNotification[];
  unreadCount: number;
  enablePush: (cloudCtx?: PushCloudContext) => Promise<NotificationPermissionState>;
  disablePush: (workspaceId?: string) => Promise<void>;
  notify: (input: NotifyInput) => void;
  sendTestNotification: (title: string, body: string) => Promise<void>;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  clearNotifications: () => void;
}

function readEnabledFlag(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(PUSH_ENABLED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeEnabledFlag(value: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PUSH_ENABLED_STORAGE_KEY, value ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function usePushNotifications(): UsePushNotificationsResult {
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const [enabled, setEnabled] = useState<boolean>(
    () => readEnabledFlag() && getNotificationPermission() === 'granted'
  );
  const [busy, setBusy] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    loadStoredNotifications()
  );

  const unreadCount = useMemo(
    () => notifications.reduce((acc, item) => acc + (item.read ? 0 : 1), 0),
    [notifications]
  );

  const persistNotifications = useCallback((next: AppNotification[]) => {
    saveStoredNotifications(next);
    return next;
  }, []);

  const enablePush = useCallback(
    async (cloudCtx?: PushCloudContext): Promise<NotificationPermissionState> => {
      setBusy(true);
      try {
        const perm = await requestBrowserNotificationPermission();
        setPermission(perm);
        if (perm === 'granted') {
          if (cloudCtx) {
            await subscribeToWebPush(cloudCtx.workspaceId, cloudCtx.userId, cloudCtx.teamId);
          }
          setEnabled(true);
          writeEnabledFlag(true);
        } else {
          setEnabled(false);
          writeEnabledFlag(false);
        }
        return perm;
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const disablePush = useCallback(async (workspaceId?: string) => {
    setBusy(true);
    try {
      await unsubscribeFromWebPush(workspaceId);
      setEnabled(false);
      writeEnabledFlag(false);
    } finally {
      setBusy(false);
    }
  }, []);

  const notify = useCallback(
    (input: NotifyInput) => {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      let inserted = false;

      setNotifications((prev) => {
        if (input.quoteId) {
          const isDuplicate = prev.some((existing) => {
            if (existing.quoteId !== input.quoteId || existing.type !== input.type) {
              return false;
            }
            const existingMs = new Date(existing.createdAt).getTime() || 0;
            return nowMs - existingMs < DEDUPE_WINDOW_MS;
          });
          if (isDuplicate) {
            return prev;
          }
        }

        inserted = true;
        const entry: AppNotification = {
          id: createId('notif'),
          type: input.type,
          title: input.title,
          body: input.body,
          quoteId: input.quoteId ?? null,
          quoteNumber: input.quoteNumber ?? null,
          clientName: input.clientName ?? null,
          clientComment: input.clientComment ?? null,
          createdAt: nowIso,
          read: false,
        };
        return persistNotifications([entry, ...prev].slice(0, 50));
      });

      if (inserted && enabled && getNotificationPermission() === 'granted') {
        void showLocalPushNotification({
          title: input.title,
          body: input.body,
          tag: input.quoteId ? `quote-${input.quoteId}-${input.type}` : 'printcost-pro',
          url: input.url || '/app',
        });
      }
    },
    [enabled, persistNotifications]
  );

  const sendTestNotification = useCallback(
    async (title: string, body: string) => {
      const entry: AppNotification = {
        id: createId('notif'),
        type: 'system',
        title,
        body,
        createdAt: new Date().toISOString(),
        read: false,
      };
      setNotifications((prev) => persistNotifications([entry, ...prev].slice(0, 50)));
      if (getNotificationPermission() === 'granted') {
        await showLocalPushNotification({
          title,
          body,
          tag: 'printcost-pro-test',
          url: '/app',
        });
      }
    },
    [persistNotifications]
  );

  const markAsRead = useCallback(
    (id: string) => {
      setNotifications((prev) =>
        persistNotifications(prev.map((item) => (item.id === id ? { ...item, read: true } : item)))
      );
    },
    [persistNotifications]
  );

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) =>
      persistNotifications(prev.map((item) => (item.read ? item : { ...item, read: true })))
    );
  }, [persistNotifications]);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
    saveStoredNotifications([]);
  }, []);

  return {
    permission,
    enabled,
    busy,
    notifications,
    unreadCount,
    enablePush,
    disablePush,
    notify,
    sendTestNotification,
    markAsRead,
    markAllAsRead,
    clearNotifications,
  };
}
