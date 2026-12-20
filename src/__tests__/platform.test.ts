import { describe, expect, it } from 'vitest';
import { parseRouteWithParam } from '@/router';
import { resolveNativeInitialRoute } from '@/utils/platform';

describe('native platform routing helpers', () => {
  it('keeps marketing landing route on web', () => {
    expect(resolveNativeInitialRoute('/', false)).toBe('/');
    expect(parseRouteWithParam('/', false)).toEqual({ route: '/', param: null });
    expect(parseRouteWithParam('/index.html', false)).toEqual({ route: '/', param: null });
  });

  it('opens calculator directly on native shells (Tauri / Capacitor)', () => {
    expect(resolveNativeInitialRoute('/', true)).toBe('/app');
    expect(parseRouteWithParam('/', true)).toEqual({ route: '/app', param: null });
    expect(parseRouteWithParam('/index.html', true)).toEqual({ route: '/app', param: null });
  });

  it('preserves explicit routes and quote approval tokens in both web and native', () => {
    expect(parseRouteWithParam('/login', true)).toEqual({ route: '/login', param: null });
    expect(parseRouteWithParam('/app', true)).toEqual({ route: '/app', param: null });
    expect(parseRouteWithParam('/q/abc123', true)).toEqual({ route: '/q', param: 'abc123' });
  });
});
