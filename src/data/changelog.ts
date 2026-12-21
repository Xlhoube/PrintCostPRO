import type { TranslationKey } from '@/i18n';

export const APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '4.3.1';

export const APP_BUILD_ID =
  typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : '4.3.1-dev';

export const SEEN_VERSION_STORAGE_KEY = 'pcp_v4_seen_version';

export interface ReleaseEntry {
  version: string;
  date: string;
  titleKey: TranslationKey;
  highlightKeys: readonly TranslationKey[];
}

export const RELEASE_NOTES: readonly ReleaseEntry[] = [
  {
    version: '4.3.1',
    date: '2026-12-21',
    titleKey: 'pwa_release_v431_title',
    highlightKeys: [
      'pwa_release_v431_item_compare',
      'pwa_release_v431_item_docs',
    ],
  },
  {
    version: '4.3.0',
    date: '2026-12-21',
    titleKey: 'pwa_release_v430_title',
    highlightKeys: [
      'pwa_release_v430_item_geo',
      'pwa_release_v430_item_pricing',
      'pwa_release_v430_item_ux',
    ],
  },
  {
    version: '4.2.4',
    date: '2026-12-21',
    titleKey: 'pwa_release_v424_title',
    highlightKeys: [
      'pwa_release_v424_item_security',
      'pwa_release_v424_item_sync',
      'pwa_release_v424_item_a11y',
    ],
  },
  {
    version: '4.2.3',
    date: '2026-12-21',
    titleKey: 'pwa_release_v423_title',
    highlightKeys: [
      'pwa_release_v423_item_a11y',
      'pwa_release_v423_item_ui',
      'pwa_release_v423_item_i18n',
    ],
  },
  {
    version: '4.2.2',
    date: '2026-12-21',
    titleKey: 'pwa_release_v422_title',
    highlightKeys: [
      'pwa_release_v422_item_cloud',
      'pwa_release_v422_item_sync',
      'pwa_release_v422_item_cutter',
    ],
  },
  {
    version: '4.2.1',
    date: '2026-12-21',
    titleKey: 'pwa_release_v421_title',
    highlightKeys: [
      'pwa_release_v421_item_ssrf',
      'pwa_release_v421_item_billing',
      'pwa_release_v421_item_isolation',
    ],
  },
  {
    version: '4.2.0',
    date: '2026-12-20',
    titleKey: 'pwa_release_v42_title',
    highlightKeys: [
      'pwa_release_v42_item_approval',
      'pwa_release_v42_item_history',
      'pwa_release_v42_item_push',
      'pwa_release_v42_item_printer',
    ],
  },
  {
    version: '4.1.0',
    date: '2026-12-08',
    titleKey: 'pwa_release_v41_title',
    highlightKeys: [
      'pwa_release_v41_item_pwa',
      'pwa_release_v41_item_support',
      'pwa_release_v41_item_pdf',
      'pwa_release_v41_item_brand',
      'pwa_release_v41_item_ux',
      'pwa_release_v41_item_plans',
    ],
  },
  {
    version: '4.0.0',
    date: '2026-12-01',
    titleKey: 'pwa_release_v40_title',
    highlightKeys: ['pwa_release_v40_item_core'],
  },
];

export function hasUnseenUpdate(
  seenVersion: string | null | undefined,
  currentVersion: string = APP_VERSION
): boolean {
  const cleanSeen = String(seenVersion ?? '').trim();
  const cleanCurrent = String(currentVersion ?? '').trim();
  if (!cleanSeen || !cleanCurrent) return false;
  return cleanSeen !== cleanCurrent;
}

export function isRemoteBuildNewer(
  localBuildId: string,
  remoteBuildId: string | null | undefined
): boolean {
  const cleanLocal = String(localBuildId ?? '').trim();
  const cleanRemote = String(remoteBuildId ?? '').trim();
  if (!cleanLocal || !cleanRemote || cleanLocal.endsWith('-dev')) {
    return false;
  }
  return cleanLocal !== cleanRemote;
}
