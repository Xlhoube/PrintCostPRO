import type { AppRoute } from '@/types';

export function isTauriApp(): boolean {
  if (typeof window === 'undefined') return false;
  return '__TAURI_INTERNALS__' in window || '__TAURI__' in window;
}

export function isCapacitorApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function isNativeShell(): boolean {
  return isTauriApp() || isCapacitorApp();
}

export function resolveNativeInitialRoute(
  route: AppRoute,
  isNative = isNativeShell()
): AppRoute {
  if (isNative && route === '/') {
    return '/app';
  }
  return route;
}
