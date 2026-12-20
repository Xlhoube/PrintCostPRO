import { useCallback, useEffect, useState } from 'react';
import type { AppRoute } from './types';
import { isNativeShell, resolveNativeInitialRoute } from './utils/platform';

const VALID_ROUTES: readonly AppRoute[] = [
  '/',
  '/app',
  '/login',
  '/register',
  '/reset-password',
  '/pricing',
  '/privacy',
  '/terms',
  '/q',
];

const NAV_EVENT = 'printcost:navigate';

export function parseRouteWithParam(
  pathOrUrl: string,
  isNative = isNativeShell()
): { route: AppRoute; param: string | null } {
  const pathOnly = pathOrUrl.split('?')[0].split('#')[0];
  const normalized =
    pathOnly.length > 1 && pathOnly.endsWith('/') ? pathOnly.slice(0, -1) : pathOnly;

  if (normalized === '' || normalized === '/index.html') {
    return { route: resolveNativeInitialRoute('/', isNative), param: null };
  }

  if (normalized.startsWith('/q/')) {
    const rawToken = normalized.slice(3).split('/')[0]?.trim() || '';
    return { route: '/q', param: rawToken || null };
  }

  if ((VALID_ROUTES as readonly string[]).includes(normalized)) {
    const matched = normalized as AppRoute;
    return { route: resolveNativeInitialRoute(matched, isNative), param: null };
  }

  return { route: resolveNativeInitialRoute('/', isNative), param: null };
}

export function parseRoute(pathOrUrl: string): AppRoute {
  return parseRouteWithParam(pathOrUrl).route;
}

export function navigate(to: AppRoute | string): void {
  if (typeof window === 'undefined') return;
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (current !== to) {
    window.history.pushState({}, '', to);
  }
  window.dispatchEvent(new CustomEvent(NAV_EVENT));
}

export function useRoute(): {
  route: AppRoute;
  routeParam: string | null;
  navigate: (to: AppRoute | string) => void;
} {
  const [state, setState] = useState<{ route: AppRoute; param: string | null }>(() =>
    typeof window === 'undefined'
      ? { route: '/', param: null }
      : parseRouteWithParam(window.location.pathname)
  );

  useEffect(() => {
    const sync = () => {
      const next = parseRouteWithParam(window.location.pathname);
      setState(next);
      if (next.route !== '/pricing') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };

    window.addEventListener('popstate', sync);
    window.addEventListener(NAV_EVENT, sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener(NAV_EVENT, sync);
    };
  }, []);

  const go = useCallback((to: AppRoute | string) => {
    navigate(to);
  }, []);

  return { route: state.route, routeParam: state.param, navigate: go };
}
