import { describe, expect, it } from 'vitest';
import { buildSafeEmergencySnapshot } from '@/components/ErrorBoundary';
import { normalizeLineItem, parseAndMigrateBackup } from '@/utils/migration';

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
});
