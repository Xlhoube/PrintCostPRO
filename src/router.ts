import { useCallback, useEffect, useState } from 'react';
import type { AppRoute } from './types';

const VALID_ROUTES: readonly AppRoute[] = [
  '/',
  '/app',
  '/login',
  '/register',
  '/pricing',
  '/privacy',
  '/terms',
];

const NAV_EVENT = 'printcost:navigate';

export function parseRoute(pathOrUrl: string): AppRoute {
  const pathOnly = pathOrUrl.split('?')[0].split('#')[0];
  const normalized =
    pathOnly.length > 1 && pathOnly.endsWith('/') ? pathOnly.slice(0, -1) : pathOnly;

  if (normalized === '' || normalized === '/index.html') {
    return '/';
  }

  if ((VALID_ROUTES as readonly string[]).includes(normalized)) {
    return normalized as AppRoute;
  }

  return '/';
}

export function navigate(to: AppRoute | string): void {
  if (typeof window === 'undefined') return;
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (current !== to) {
    window.history.pushState({}, '', to);
  }
  window.dispatchEvent(new CustomEvent(NAV_EVENT));
}

export function useRoute(): { route: AppRoute; navigate: (to: AppRoute | string) => void } {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window === 'undefined' ? '/' : parseRoute(window.location.pathname)
  );

  useEffect(() => {
    const sync = () => {
      const next = parseRoute(window.location.pathname);
      setRoute(next);
      if (next !== '/pricing') {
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

  return { route, navigate: go };
}
