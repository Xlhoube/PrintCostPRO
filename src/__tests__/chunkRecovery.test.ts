import { describe, expect, it } from 'vitest';
import { isChunkLoadError } from '@/utils/chunkRecovery';

describe('chunkRecovery', () => {
  it('detects stale dynamic import errors from Vercel deployments', () => {
    expect(
      isChunkLoadError(
        'Failed to fetch dynamically imported module: https://printcostpro-psi.vercel.app/assets/WhatsNewModal-BBD8m2hI.js'
      )
    ).toBe(true);
    expect(isChunkLoadError('Importing a module script failed.')).toBe(true);
    expect(isChunkLoadError('Loading chunk 42 failed.')).toBe(true);
    expect(isChunkLoadError('Loading CSS chunk 7 failed.')).toBe(true);
  });

  it('ignores normal runtime errors', () => {
    expect(isChunkLoadError('Cannot read properties of undefined')).toBe(false);
    expect(isChunkLoadError('Network timeout')).toBe(false);
    expect(isChunkLoadError('')).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});
