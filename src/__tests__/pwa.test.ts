import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  APP_VERSION,
  hasUnseenUpdate,
  isRemoteBuildNewer,
  RELEASE_NOTES,
} from '@/data/changelog';
import { createTranslator } from '@/i18n';

const ROOT_DIR = path.resolve(__dirname, '../..');

describe('PWA installability, icons, changelog & update helpers', () => {
  it('validates manifest.webmanifest and real raster PNG icons under public/icons', () => {
    const manifestPath = path.join(ROOT_DIR, 'public/manifest.webmanifest');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      name: string;
      short_name: string;
      start_url: string;
      display: string;
      icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
      shortcuts?: Array<{ name: string; url: string }>;
    };

    expect(manifest.name).toContain('PrintCost Pro');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toContain('/app');

    const iconSrcs = manifest.icons.map((i) => i.src);
    expect(iconSrcs).toContain('/icons/icon-192.png');
    expect(iconSrcs).toContain('/icons/icon-512.png');
    expect(iconSrcs).toContain('/icons/icon-maskable-512.png');
    expect(manifest.icons.find((i) => i.src === '/icons/icon-maskable-512.png')?.purpose).toBe(
      'maskable'
    );

    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const file of [
      'public/icons/icon-192.png',
      'public/icons/icon-512.png',
      'public/icons/icon-maskable-512.png',
      'public/icons/apple-touch-icon.png',
    ]) {
      const buf = fs.readFileSync(path.join(ROOT_DIR, file));
      expect(buf.subarray(0, 8).equals(pngMagic)).toBe(true);
      expect(buf.byteLength).toBeGreaterThan(1000);
    }
  });

  it('tracks unseen version updates accurately without spamming first-time users', () => {
    expect(hasUnseenUpdate(null, '4.1.0')).toBe(false);
    expect(hasUnseenUpdate('', '4.1.0')).toBe(false);
    expect(hasUnseenUpdate('4.1.0', '4.1.0')).toBe(false);
    expect(hasUnseenUpdate('4.0.0', '4.1.0')).toBe(true);
  });

  it('detects newer remote buildId while skipping local -dev builds', () => {
    expect(isRemoteBuildNewer('4.1.0-dev', '4.1.0-abc1234')).toBe(false);
    expect(isRemoteBuildNewer('4.1.0-abc1234', '4.1.0-abc1234')).toBe(false);
    expect(isRemoteBuildNewer('4.1.0-abc1234', '')).toBe(false);
    expect(isRemoteBuildNewer('4.1.0-abc1234', '4.1.1-def5678')).toBe(true);
  });

  it('provides valid translated release notes matching current APP_VERSION', () => {
    expect(APP_VERSION).toBe('4.1.0');
    expect(RELEASE_NOTES[0].version).toBe('4.1.0');
    const t = createTranslator('pt');
    for (const release of RELEASE_NOTES) {
      expect(t(release.titleKey).length).toBeGreaterThan(3);
      for (const itemKey of release.highlightKeys) {
        expect(t(itemKey).length).toBeGreaterThan(5);
      }
    }
  });
});
