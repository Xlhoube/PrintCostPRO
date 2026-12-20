import { ID, Permission, Query, Role, type Models } from 'appwrite';
import type { AppNotification, NotificationPermissionState } from '@/types';
import { getAppwriteServices } from './appwrite/client';
import { APPWRITE_CONFIG, PUSH_CONFIG } from './appwrite/config';

const NOTIFICATIONS_STORAGE_KEY = 'pcp_v4_notifications';
const MAX_STORED_NOTIFICATIONS = 50;

interface PushSubscriptionDoc extends Models.Document {
  workspaceId: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
  createdAt: string;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (!isWebPushSupported()) return 'unsupported';
  const perm = Notification.permission;
  if (perm === 'granted' || perm === 'denied' || perm === 'default') {
    return perm;
  }
  return 'default';
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isWebPushSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const result = await Notification.requestPermission();
    return result === 'granted' || result === 'denied' ? result : 'default';
  } catch {
    return 'denied';
  }
}

export interface LocalPushPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}

export async function showLocalPushNotification(payload: LocalPushPayload): Promise<boolean> {
  if (getNotificationPermission() !== 'granted') return false;
  const tag = payload.tag || 'printcost-pro';
  const url = payload.url || '/app';

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(payload.title, {
          body: payload.body,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag,
          data: { url },
        });
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor
  }

  try {
    const n = new Notification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      tag,
    });
    n.onclick = () => {
      try {
        window.focus();
        if (url && window.location.pathname !== url) {
          window.history.pushState({}, '', url);
          window.dispatchEvent(new CustomEvent('printcost:navigate'));
        }
      } catch {
        // Ignore navigation errors
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

function arrayBufferToBase64(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
}

export async function subscribeToWebPush(
  workspaceId: string,
  userId: string,
  teamId?: string
): Promise<boolean> {
  if (getNotificationPermission() !== 'granted') return false;
  if (!PUSH_CONFIG.vapidPublicKey) return true;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return true;
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    if (!reg.pushManager) return true;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const applicationServerKey = urlBase64ToUint8Array(PUSH_CONFIG.vapidPublicKey);
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
      });
    }

    const services = getAppwriteServices();
    if (services && workspaceId && userId) {
      const dbId = APPWRITE_CONFIG.databaseId;
      const colId = APPWRITE_CONFIG.collections.pushSubscriptions;
      const endpoint = sub.endpoint;
      const p256dh = arrayBufferToBase64(sub.getKey('p256dh'));
      const auth = arrayBufferToBase64(sub.getKey('auth'));
      const ua = typeof navigator.userAgent === 'string' ? navigator.userAgent.slice(0, 250) : '';

      const existing = await services.databases.listDocuments<PushSubscriptionDoc>({
        databaseId: dbId,
        collectionId: colId,
        queries: [
          Query.equal('workspaceId', workspaceId),
          Query.equal('userId', userId),
          Query.limit(20),
        ],
      });

      const match = existing.documents.find((d) => d.endpoint === endpoint);
      const data = {
        workspaceId,
        userId,
        endpoint,
        p256dh,
        auth,
        userAgent: ua,
        createdAt: new Date().toISOString(),
      };

      if (match) {
        await services.databases.updateDocument({
          databaseId: dbId,
          collectionId: colId,
          documentId: match.$id,
          data,
        });
      } else {
        const permissions = teamId
          ? [
              Permission.read(Role.team(teamId)),
              Permission.update(Role.user(userId)),
              Permission.delete(Role.user(userId)),
            ]
          : [
              Permission.read(Role.user(userId)),
              Permission.update(Role.user(userId)),
              Permission.delete(Role.user(userId)),
            ];
        await services.databases.createDocument({
          databaseId: dbId,
          collectionId: colId,
          documentId: ID.unique(),
          data,
          permissions,
        });
      }
    }
    return true;
  } catch {
    // Still allow local browser notifications even if remote PushManager subscription fails
    return true;
  }
}

export async function unsubscribeFromWebPush(workspaceId?: string): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return;
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager?.getSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => undefined);

    const services = getAppwriteServices();
    if (services && workspaceId) {
      const dbId = APPWRITE_CONFIG.databaseId;
      const colId = APPWRITE_CONFIG.collections.pushSubscriptions;
      const existing = await services.databases.listDocuments<PushSubscriptionDoc>({
        databaseId: dbId,
        collectionId: colId,
        queries: [Query.equal('workspaceId', workspaceId), Query.limit(50)],
      });
      const matches = existing.documents.filter((d) => d.endpoint === endpoint);
      for (const doc of matches) {
        await services.databases.deleteDocument({
          databaseId: dbId,
          collectionId: colId,
          documentId: doc.$id,
        }).catch(() => undefined);
      }
    }
  } catch {
    // Ignore unsubscribe errors
  }
}

export function loadStoredNotifications(): AppNotification[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as AppNotification[]).slice(0, MAX_STORED_NOTIFICATIONS);
  } catch {
    return [];
  }
}

export function saveStoredNotifications(items: AppNotification[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const trimmed = items.slice(0, MAX_STORED_NOTIFICATIONS);
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}
