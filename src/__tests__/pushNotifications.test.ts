import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApprovalActionUrl } from '@/utils/share';
import {
  loadStoredNotifications,
  saveStoredNotifications,
  urlBase64ToUint8Array,
} from '@/services/pushNotificationService';
import type { AppNotification } from '@/types';

const ROOT_DIR = path.resolve(__dirname, '../..');

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('Push notifications & approval action URLs', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds safe action query URLs for approve and reject buttons', () => {
    expect(buildApprovalActionUrl('https://printcost.example/q/tok_123', 'approve')).toBe(
      'https://printcost.example/q/tok_123?action=approve'
    );
    expect(buildApprovalActionUrl('https://printcost.example/q/tok_123?lang=pt', 'reject')).toBe(
      'https://printcost.example/q/tok_123?lang=pt&action=reject'
    );
    expect(buildApprovalActionUrl('javascript:alert(1)', 'approve')).toBeNull();
    expect(buildApprovalActionUrl('/q/tok_rel', 'approve')).toBeNull();
    expect(buildApprovalActionUrl('', 'reject')).toBeNull();
  });

  it('decodes base64url VAPID keys with urlBase64ToUint8Array', () => {
    const encoded = 'SGVsbG8'; // "Hello"
    const bytes = urlBase64ToUint8Array(encoded);
    expect(Array.from(bytes)).toEqual([72, 101, 108, 108, 111]);

    const urlSafe = 'AQID-v8'; // [1, 2, 3, 250, 255]
    expect(Array.from(urlBase64ToUint8Array(urlSafe))).toEqual([1, 2, 3, 250, 255]);
  });

  it('persists notifications in localStorage capped at 50 items', () => {
    const storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);

    expect(loadStoredNotifications()).toEqual([]);

    const items: AppNotification[] = Array.from({ length: 65 }, (_, idx) => ({
      id: `notif_${idx}`,
      type: idx % 2 === 0 ? 'quote_approved' : 'quote_rejected',
      title: `Title ${idx}`,
      body: `Body ${idx}`,
      quoteId: `q_${idx}`,
      createdAt: new Date(2026, 0, 1, 12, idx).toISOString(),
      read: false,
    }));

    saveStoredNotifications(items);
    const loaded = loadStoredNotifications();
    expect(loaded).toHaveLength(50);
    expect(loaded[0].id).toBe('notif_0');
    expect(loaded[49].id).toBe('notif_49');
  });

  it('registers push and notificationclick listeners in public/sw.js', () => {
    const swPath = path.join(ROOT_DIR, 'public/sw.js');
    const swSource = fs.readFileSync(swPath, 'utf8');
    expect(swSource).toContain("self.addEventListener('push'");
    expect(swSource).toContain("self.addEventListener('notificationclick'");
    expect(swSource).toContain('showNotification');
    expect(swSource).toContain('openWindow');
  });
});
