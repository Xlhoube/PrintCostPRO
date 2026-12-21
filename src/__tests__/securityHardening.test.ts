import { describe, expect, it } from 'vitest';
import {
  buildSafeEmergencySnapshot,
  LOCAL_LICENSE_STORAGE_KEY,
  resetLocalStoragePreservingLicense,
} from '@/components/ErrorBoundary';
import { resolveAuthoritativeWorkspaceBilling } from '@/services/appwrite/workspaceService';
import { normalizeLineItem, parseAndMigrateBackup } from '@/utils/migration';
import type { WorkspaceMeta } from '@/types';

describe('Security hardening regressions', () => {
  it('excludes secrets, tokens, ERP webhook config, and license keys from emergency backups', () => {
    const entries: Array<[string, string]> = [
      ['cookieFallback', '{"session":"SECRET_SESSION_TOKEN"}'],
      ['pcp_v4_local_license', '{"licenseKey":"SECRET-LICENSE-KEY"}'],
      ['printcost_accounting_bridge_v1', '{"signingSecret":"ERP_SECRET","customHeaderValue":"Bearer XYZ"}'],
      ['printcost_accounting_logs_v1', '[{"message":"debug"}]'],
      ['pcp_v1_quotes', '[{"id":"q1","quoteNumber":"ORC-2026-0001"}]'],
      ['pcp_v2_clients', '[{"id":"c1","name":"Cliente Teste"}]'],
      ['pcp_v1_lang', '"pt"'],
    ];

    const mockStorage = {
      length: entries.length,
      key: (idx: number) => entries[idx]?.[0] ?? null,
      getItem: (key: string) => entries.find(([k]) => k === key)?.[1] ?? null,
    };

    const snapshot = buildSafeEmergencySnapshot(mockStorage);
    const serialized = JSON.stringify(snapshot);

    expect(serialized).not.toContain('SECRET_SESSION_TOKEN');
    expect(serialized).not.toContain('SECRET-LICENSE-KEY');
    expect(serialized).not.toContain('ERP_SECRET');
    expect(serialized).not.toContain('Bearer XYZ');
    expect(snapshot.cookieFallback).toBeUndefined();
    expect(snapshot.pcp_v4_local_license).toBeUndefined();
    expect(snapshot.printcost_accounting_bridge_v1).toBeUndefined();
    expect(snapshot.printcost_accounting_logs_v1).toBeUndefined();

    expect(snapshot.pcp_v1_quotes).toEqual([{ id: 'q1', quoteNumber: 'ORC-2026-0001' }]);
    expect(snapshot.pcp_v2_clients).toEqual([{ id: 'c1', name: 'Cliente Teste' }]);
    expect(snapshot.pcp_v1_lang).toBe('pt');
  });

  it('strips unsafe logoDataUrl and artworkDataUrl protocols during backup migration and item normalization', () => {
    const unsafeItem = normalizeLineItem({
      name: 'Unsafe SVG Item',
      artworkDataUrl: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
    });
    expect(unsafeItem.artworkDataUrl).toBeUndefined();

    const safePng = 'data:image/png;base64,iVBORw0KGgo=';
    const safeItem = normalizeLineItem({
      name: 'Safe PNG Item',
      artworkDataUrl: safePng,
    });
    expect(safeItem.artworkDataUrl).toBe(safePng);

    const parsed = parseAndMigrateBackup(
      JSON.stringify({
        schemaVersion: 2,
        companyProfile: {
          name: 'Test Studio',
          logoDataUrl: 'javascript:alert(1)',
        },
        materials: { vinil: [], chapas: [], laminacao: [], tinta: [], acabamentos: [], extras: [] },
        logistics: { shipping: [], packaging: [] },
        quotes: [],
      })
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.companyProfile.logoDataUrl).toBe('');
    }
  });

  it('prevents client-side plan escalation when workspace_billing has no paid doc and clamps unavailable fallback', () => {
    const tamperedWs: WorkspaceMeta = {
      id: 'ws_tampered',
      name: 'Tampered Studio',
      ownerId: 'usr_1',
      teamId: 'team_1',
      plan: 'cloud',
      planStatus: 'active',
      trialEndsAt: '2099-12-31T00:00:00.000Z',
      validUntil: null,
      subscriptionId: 'fake_sub',
      customerPortalUrl: null,
    };

    const now = new Date('2026-12-21T12:00:00.000Z');
    const createdRecently = '2026-12-18T12:00:00.000Z';
    const createdOld = '2026-11-01T12:00:00.000Z';

    const missingActiveTrial = resolveAuthoritativeWorkspaceBilling(
      tamperedWs,
      createdRecently,
      { status: 'missing' },
      now
    );
    expect(missingActiveTrial.plan).toBe('free');
    expect(missingActiveTrial.planStatus).toBe('trialing');
    expect(missingActiveTrial.subscriptionId).toBeNull();
    expect(missingActiveTrial.trialEndsAt).toBe('2027-01-01T12:00:00.000Z');

    const missingExpiredTrial = resolveAuthoritativeWorkspaceBilling(
      tamperedWs,
      createdOld,
      { status: 'missing' },
      now
    );
    expect(missingExpiredTrial.plan).toBe('free');
    expect(missingExpiredTrial.planStatus).toBe('expired');

    const foundPaid = resolveAuthoritativeWorkspaceBilling(
      { ...tamperedWs, plan: 'free', planStatus: 'expired' },
      createdOld,
      {
        status: 'found',
        doc: {
          $id: 'bill_1',
          $collectionId: 'workspace_billing',
          $databaseId: 'printcost_pro',
          $createdAt: createdOld,
          $updatedAt: '2026-12-20T12:00:00.000Z',
          $permissions: [],
          $sequence: '1',
          workspaceId: 'ws_tampered',
          ownerId: 'usr_1',
          teamId: 'team_1',
          plan: 'cloud',
          planStatus: 'active',
          trialEndsAt: null,
          validUntil: '2027-12-20T12:00:00.000Z',
          subscriptionId: 'sub_real',
          customerPortalUrl: 'https://portal.lemonsqueezy.com/sub_real',
          updatedAt: '2026-12-20T12:00:00.000Z',
        },
      },
      now
    );
    expect(foundPaid.plan).toBe('cloud');
    expect(foundPaid.planStatus).toBe('active');
    expect(foundPaid.subscriptionId).toBe('sub_real');

    const unavailableClamped = resolveAuthoritativeWorkspaceBilling(
      { ...tamperedWs, plan: 'free', planStatus: 'trialing', trialEndsAt: '2099-01-01T00:00:00.000Z' },
      createdOld,
      { status: 'unavailable' },
      now
    );
    expect(Date.parse(unavailableClamped.trialEndsAt!)).toBeLessThanOrEqual(
      Date.parse(createdOld) + 15 * 86_400_000
    );
  });

  it('preserves paid local license key when resetting local storage from ErrorBoundary', () => {
    const map = new Map<string, string>([
      [LOCAL_LICENSE_STORAGE_KEY, '{"licenseKey":"PCP-LIFE-1234"}'],
      ['pcp_v1_quotes', '[{"id":"corrupt"}]'],
    ]);
    const mockStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      clear: () => {
        map.clear();
      },
    };

    resetLocalStoragePreservingLicense(mockStorage);
    expect(map.get(LOCAL_LICENSE_STORAGE_KEY)).toBe('{"licenseKey":"PCP-LIFE-1234"}');
    expect(map.has('pcp_v1_quotes')).toBe(false);
  });
});
