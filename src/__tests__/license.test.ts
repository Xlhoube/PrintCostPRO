import { describe, expect, it, vi } from 'vitest';
import {
  activateLocalLicense,
  deactivateLocalLicense,
  isLocalLicenseActive,
  LICENSE_REVALIDATE_INTERVAL_MS,
  maskLicenseKey,
  needsLicenseRevalidation,
  validateLocalLicense,
} from '@/services/licenseService';
import type { LocalLicenseState } from '@/types';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Lemon Squeezy Local License Key Service', () => {
  it('activates a valid Local Lifetime key and populates LocalLicenseState', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      makeJsonResponse({
        activated: true,
        error: null,
        license_key: {
          status: 'active',
          activation_limit: 5,
          activation_usage: 1,
          expires_at: null,
        },
        instance: {
          id: 'inst-123',
          name: 'PrintCostPro-Web-ABC',
        },
        meta: {
          store_id: 1001,
          product_id: 2002,
          variant_id: 3003,
          product_name: 'PrintCost Pro Local',
          customer_name: 'Ana Silva',
          customer_email: 'ana@grafica.pt',
        },
      })
    );

    const now = new Date('2026-12-08T12:00:00.000Z');
    const res = await activateLocalLicense('  PCPR-1111-2222-3333  ', {
      fetchImpl: fetchMock as unknown as typeof fetch,
      apiBaseUrl: 'https://api.lemonsqueezy.com/v1/licenses',
      instanceName: 'PrintCostPro-Web-ABC',
      expected: { storeId: '1001', productId: '2002', variantId: '3003' },
      now,
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.license.licenseKey).toBe('PCPR-1111-2222-3333');
      expect(res.license.instanceId).toBe('inst-123');
      expect(res.license.status).toBe('active');
      expect(res.license.activatedAt).toBe(now.toISOString());
      expect(res.license.activationUsage).toBe(1);
      expect(res.license.activationLimit).toBe(5);
      expect(isLocalLicenseActive(res.license, now)).toBe(true);
    }

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects empty keys, invalid API responses, and wrong-product keys (with cleanup deactivate)', async () => {
    const emptyRes = await activateLocalLicense('   ');
    expect(emptyRes).toMatchObject({ ok: false, code: 'empty_key' });

    const invalidFetch = vi.fn().mockResolvedValueOnce(
      makeJsonResponse({ activated: false, error: 'license_key not found' }, 404)
    );
    const invalidRes = await activateLocalLicense('BAD-KEY', {
      fetchImpl: invalidFetch as unknown as typeof fetch,
    });
    expect(invalidRes).toMatchObject({ ok: false, code: 'invalid' });

    const wrongProductFetch = vi
      .fn()
      .mockResolvedValueOnce(
        makeJsonResponse({
          activated: true,
          license_key: { status: 'active' },
          instance: { id: 'inst-stray', name: 'Web' },
          meta: { store_id: 999, product_id: 888, variant_id: 777 },
        })
      )
      .mockResolvedValueOnce(makeJsonResponse({ deactivated: true }));

    const wrongRes = await activateLocalLicense('OTHER-PRODUCT-KEY', {
      fetchImpl: wrongProductFetch as unknown as typeof fetch,
      expected: { productId: '2002' },
    });
    expect(wrongRes).toMatchObject({ ok: false, code: 'wrong_product' });
    // Confirms stray activation was deactivated cleanly
    expect(wrongProductFetch).toHaveBeenCalledTimes(2);
    expect(String(wrongProductFetch.mock.calls[1][0])).toContain('/deactivate');
  });

  it('refreshes valid licenses, revokes explicitly disabled keys, and preserves license when offline', async () => {
    const baseLicense: LocalLicenseState = {
      licenseKey: 'PCPR-AAAA-BBBB-CCCC',
      instanceId: 'inst-1',
      instanceName: 'Web',
      status: 'active',
      activatedAt: '2026-12-01T00:00:00.000Z',
      lastValidatedAt: '2026-12-01T00:00:00.000Z',
      expiresAt: null,
    };

    const validNow = new Date('2026-12-08T12:00:00.000Z');
    const validFetch = vi.fn().mockResolvedValueOnce(
      makeJsonResponse({
        valid: true,
        license_key: { status: 'active', activation_usage: 1, activation_limit: 5, expires_at: null },
        meta: { store_id: 1, product_id: 2, variant_id: 3 },
      })
    );
    const validRes = await validateLocalLicense(baseLicense, {
      fetchImpl: validFetch as unknown as typeof fetch,
      now: validNow,
    });
    expect(validRes.ok).toBe(true);
    if (validRes.ok) {
      expect(validRes.license.lastValidatedAt).toBe(validNow.toISOString());
    }

    const revokedFetch = vi.fn().mockResolvedValueOnce(
      makeJsonResponse({
        valid: false,
        error: 'This license key is disabled.',
        license_key: { status: 'disabled' },
      }, 400)
    );
    const revokedRes = await validateLocalLicense(baseLicense, {
      fetchImpl: revokedFetch as unknown as typeof fetch,
    });
    expect(revokedRes).toMatchObject({ ok: false, revoked: true, code: 'invalid' });

    const offlineFetch = vi.fn().mockRejectedValueOnce(new Error('Network offline'));
    const offlineRes = await validateLocalLicense(baseLicense, {
      fetchImpl: offlineFetch as unknown as typeof fetch,
    });
    expect(offlineRes).toMatchObject({ ok: false, revoked: false, code: 'network_error' });
  });

  it('deactivates license instances, enforces 72h revalidation window, and masks license keys', async () => {
    const deactivateFetch = vi.fn().mockResolvedValueOnce(makeJsonResponse({ deactivated: true }));
    const deactRes = await deactivateLocalLicense(
      { licenseKey: 'PCPR-1234', instanceId: 'inst-9' },
      { fetchImpl: deactivateFetch as unknown as typeof fetch }
    );
    expect(deactRes.ok).toBe(true);

    const t0 = new Date('2026-12-01T00:00:00.000Z');
    const lic: LocalLicenseState = {
      licenseKey: 'PCPR-1111-2222-9999',
      instanceId: 'inst-9',
      instanceName: 'Web',
      status: 'active',
      activatedAt: t0.toISOString(),
      lastValidatedAt: t0.toISOString(),
      expiresAt: null,
    };

    expect(needsLicenseRevalidation(lic, new Date(t0.getTime() + LICENSE_REVALIDATE_INTERVAL_MS - 1000))).toBe(false);
    expect(needsLicenseRevalidation(lic, new Date(t0.getTime() + LICENSE_REVALIDATE_INTERVAL_MS + 1000))).toBe(true);
    // Future-dated lastValidatedAt tampering must force revalidation
    expect(
      needsLicenseRevalidation(
        { ...lic, lastValidatedAt: '2099-01-01T00:00:00.000Z' },
        t0
      )
    ).toBe(true);

    expect(
      isLocalLicenseActive({ ...lic, expiresAt: '2026-11-01T00:00:00.000Z' }, t0)
    ).toBe(false);
    expect(isLocalLicenseActive({ ...lic, status: 'disabled' }, t0)).toBe(false);

    expect(maskLicenseKey('PCPR-1111-2222-9999')).toBe('PCPR-****-****-9999');
  });
});
