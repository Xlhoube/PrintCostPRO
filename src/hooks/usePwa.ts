import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APP_BUILD_ID,
  APP_VERSION,
  hasUnseenUpdate,
  isRemoteBuildNewer,
  SEEN_VERSION_STORAGE_KEY,
} from '@/data/changelog';
import { isNativeShell } from '@/utils/platform';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALL_DISMISSED_KEY = 'pcp_v4_pwa_install_dismissed';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (isNativeShell()) return true;
  const mediaMatch =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return mediaMatch || iosStandalone;
}

function detectIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  return isIos && isSafari;
}

export interface UsePwaResult {
  isInstalled: boolean;
  canInstallPrompt: boolean;
  isIosInstallable: boolean;
  installBannerDismissed: boolean;
  dismissInstallBanner: () => void;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  updateAvailable: boolean;
  checkingUpdate: boolean;
  checkForUpdates: () => Promise<'update_found' | 'up_to_date'>;
  applyUpdate: () => void;
  hasUnseenChangelog: boolean;
  markChangelogSeen: () => void;
}

export function usePwa(onInstalled?: () => void): UsePwaResult {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIosInstallable] = useState<boolean>(() => !detectStandalone() && detectIosSafari());
  const [installBannerDismissed, setInstallBannerDismissed] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') return false;
    try {
      return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [hasUnseenChangelog, setHasUnseenChangelog] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') return false;
    try {
      const seen = localStorage.getItem(SEEN_VERSION_STORAGE_KEY);
      if (!seen) {
        localStorage.setItem(SEEN_VERSION_STORAGE_KEY, APP_VERSION);
        return false;
      }
      return hasUnseenUpdate(seen, APP_VERSION);
    } catch {
      return false;
    }
  });

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadingRef = useRef(false);
  const onInstalledRef = useRef(onInstalled);
  onInstalledRef.current = onInstalled;

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      onInstalledRef.current?.();
    };

    const media =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    media?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      media?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const checkForUpdates = useCallback(async (): Promise<'update_found' | 'up_to_date'> => {
    if (typeof window === 'undefined') return 'up_to_date';
    setCheckingUpdate(true);
    let found = false;

    try {
      if (registrationRef.current) {
        await registrationRef.current.update().catch(() => undefined);
        if (registrationRef.current.waiting) {
          found = true;
        }
      }

      if (typeof fetch === 'function') {
        const res = await fetch(`/version.json?ts=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { buildId?: string };
          if (isRemoteBuildNewer(APP_BUILD_ID, data?.buildId)) {
            found = true;
          }
        }
      }

      if (found) {
        setUpdateAvailable(true);
        return 'update_found';
      }
      return 'up_to_date';
    } catch {
      return found ? 'update_found' : 'up_to_date';
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  useEffect(() => {
    if (
      !import.meta.env.PROD ||
      typeof window === 'undefined' ||
      isNativeShell() ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }

    let cancelled = false;

    const handleControllerChange = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        if (cancelled) return;
        registrationRef.current = reg;

        if (reg.waiting) {
          setUpdateAvailable(true);
        }

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateAvailable(true);
            }
          });
        });
      })
      .catch(() => {
        // Ignore in private/restricted browsers
      });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    const intervalId = window.setInterval(() => {
      void checkForUpdates();
    }, 30 * 60 * 1000);

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [checkForUpdates]);

  const dismissInstallBanner = useCallback(() => {
    setInstallBannerDismissed(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const applyUpdate = useCallback(() => {
    const waiting = registrationRef.current?.waiting;
    if (waiting) {
      waiting.postMessage({ type: 'SKIP_WAITING' });
      window.setTimeout(() => {
        if (!reloadingRef.current) {
          reloadingRef.current = true;
          window.location.reload();
        }
      }, 1200);
      return;
    }

    if (typeof window !== 'undefined' && !reloadingRef.current) {
      reloadingRef.current = true;
      const url = new URL(window.location.href);
      url.searchParams.set('_upd', String(Date.now()));
      window.location.replace(url.toString());
    }
  }, []);

  const markChangelogSeen = useCallback(() => {
    setHasUnseenChangelog(false);
    try {
      localStorage.setItem(SEEN_VERSION_STORAGE_KEY, APP_VERSION);
    } catch {
      // Ignore storage errors
    }
  }, []);

  return {
    isInstalled,
    canInstallPrompt: Boolean(deferredPrompt),
    isIosInstallable,
    installBannerDismissed,
    dismissInstallBanner,
    promptInstall,
    updateAvailable,
    checkingUpdate,
    checkForUpdates,
    applyUpdate,
    hasUnseenChangelog,
    markChangelogSeen,
  };
}
