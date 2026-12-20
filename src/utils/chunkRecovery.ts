const CHUNK_RELOAD_STORAGE_KEY = 'pcp_chunk_reload_ts';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_RE =
  /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|loading chunk \d+ failed|loading css chunk/i;

export function isChunkLoadError(message: string | null | undefined): boolean {
  if (!message) return false;
  return CHUNK_ERROR_RE.test(message);
}

export async function clearAppCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const keys = await window.caches.keys();
    await Promise.all(
      keys.filter((k) => k.startsWith('printcost-pro-')).map((k) => window.caches.delete(k))
    );
  } catch {
    // ignore cache cleanup errors
  }
}

export function attemptChunkErrorReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const now = Date.now();
    const rawLast = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const last = rawLast ? Number.parseInt(rawLast, 10) : 0;
    if (Number.isFinite(last) && last > 0 && now - last < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
  } catch {
    // continue reload even if sessionStorage is unavailable
  }

  void clearAppCaches().finally(() => {
    window.location.reload();
  });
  return true;
}
