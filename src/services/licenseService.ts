import type { LocalLicenseState } from '@/types';
import { BILLING_CONFIG } from './appwrite/config';

export const LICENSE_STORAGE_KEY = 'pcp_v4_local_license';
export const LICENSE_REVALIDATE_INTERVAL_MS = 72 * 60 * 60 * 1000; // 72h
export const DEFAULT_LICENSE_API_BASE = 'https://api.lemonsqueezy.com/v1/licenses';

export interface ExpectedLicenseProduct {
  storeId?: string;
  productId?: string;
  variantId?: string;
}

export interface LicenseServiceOptions {
  apiBaseUrl?: string;
  expected?: ExpectedLicenseProduct;
  instanceName?: string;
  fetchImpl?: typeof fetch;
  now?: Date;
}

export type LicenseActivationResult =
  | { ok: true; license: LocalLicenseState }
  | {
      ok: false;
      code: 'empty_key' | 'invalid' | 'wrong_product' | 'network_error';
      error?: string;
    };

export type LicenseValidationResult =
  | { ok: true; license: LocalLicenseState }
  | {
      ok: false;
      revoked: boolean;
      code: 'invalid' | 'wrong_product' | 'network_error';
      error?: string;
    };

interface LemonSqueezyLicenseMeta {
  store_id?: unknown;
  product_id?: unknown;
  variant_id?: unknown;
  product_name?: string;
  customer_name?: string;
  customer_email?: string;
}

interface LemonSqueezyLicenseApiResponse {
  activated?: boolean;
  valid?: boolean;
  deactivated?: boolean;
  error?: string | null;
  license_key?: {
    status?: string;
    activation_limit?: number;
    activation_usage?: number;
    expires_at?: string | null;
  };
  instance?: {
    id?: string;
    name?: string;
  };
  meta?: LemonSqueezyLicenseMeta;
}

function defaultExpectedProduct(): ExpectedLicenseProduct {
  return {
    storeId: BILLING_CONFIG.localLicenseStoreId || undefined,
    productId: BILLING_CONFIG.localLicenseProductId || undefined,
    variantId: BILLING_CONFIG.localLicenseVariantId || undefined,
  };
}

function normalizeBaseUrl(baseUrl?: string): string {
  return (baseUrl || BILLING_CONFIG.licenseApiBaseUrl || DEFAULT_LICENSE_API_BASE).replace(/\/+$/, '');
}

function buildDefaultInstanceName(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `PrintCostPro-Web-${rand}`;
}

export function isLocalLicenseActive(
  license: LocalLicenseState | null | undefined,
  now: Date = new Date()
): boolean {
  if (!license || !license.licenseKey || !license.instanceId) return false;
  if (license.status !== 'active') return false;
  if (license.expiresAt) {
    const expMs = Date.parse(license.expiresAt);
    if (Number.isFinite(expMs) && expMs <= now.getTime()) {
      return false;
    }
  }
  return true;
}

export function needsLicenseRevalidation(
  license: LocalLicenseState | null | undefined,
  now: Date = new Date()
): boolean {
  if (!isLocalLicenseActive(license, now) || !license) return false;
  const lastMs = Date.parse(license.lastValidatedAt);
  if (!Number.isFinite(lastMs)) return true;
  const elapsedMs = now.getTime() - lastMs;
  // Also trigger revalidation if lastValidatedAt is tampered into the future (>5m clock skew)
  return elapsedMs >= LICENSE_REVALIDATE_INTERVAL_MS || elapsedMs < -5 * 60 * 1000;
}

export function maskLicenseKey(key: string): string {
  const clean = key.trim();
  if (!clean) return '';
  if (clean.length <= 8) return `${clean.slice(0, 2)}****${clean.slice(-2)}`;
  return `${clean.slice(0, 4)}-****-****-${clean.slice(-4)}`;
}

export function matchesExpectedProduct(
  meta: Pick<LemonSqueezyLicenseMeta, 'store_id' | 'product_id' | 'variant_id'> | undefined,
  expected?: ExpectedLicenseProduct
): boolean {
  if (!expected) return true;
  const storeId = expected.storeId?.trim();
  const productId = expected.productId?.trim();
  const variantId = expected.variantId?.trim();

  if (!storeId && !productId && !variantId) {
    return true;
  }
  if (!meta) return false;

  if (storeId && String(meta.store_id ?? '').trim() !== storeId) {
    return false;
  }
  if (productId && String(meta.product_id ?? '').trim() !== productId) {
    return false;
  }
  if (variantId && String(meta.variant_id ?? '').trim() !== variantId) {
    return false;
  }
  return true;
}

async function postLicenseForm(
  url: string,
  fields: Record<string, string>,
  fetchImpl: typeof fetch
): Promise<{ status: number; ok: boolean; json: LemonSqueezyLicenseApiResponse }> {
  const body = new URLSearchParams(fields);
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });
  let json: LemonSqueezyLicenseApiResponse = {};
  try {
    json = (await res.json()) as LemonSqueezyLicenseApiResponse;
  } catch {
    json = {};
  }
  return { status: res.status, ok: res.ok, json };
}

export async function activateLocalLicense(
  licenseKey: string,
  options: LicenseServiceOptions = {}
): Promise<LicenseActivationResult> {
  const trimmedKey = licenseKey.trim();
  if (!trimmedKey) {
    return { ok: false, code: 'empty_key', error: 'License key is required.' };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const apiBase = normalizeBaseUrl(options.apiBaseUrl);
  const instanceName = options.instanceName?.trim() || buildDefaultInstanceName();
  const expected = options.expected ?? defaultExpectedProduct();
  const nowIso = (options.now ?? new Date()).toISOString();

  try {
    const { ok, status, json } = await postLicenseForm(
      `${apiBase}/activate`,
      {
        license_key: trimmedKey,
        instance_name: instanceName,
      },
      fetchImpl
    );

    if (status >= 500) {
      return { ok: false, code: 'network_error', error: json.error || `HTTP ${status}` };
    }

    if (!ok || json.activated !== true || json.license_key?.status !== 'active' || !json.instance?.id) {
      return {
        ok: false,
        code: 'invalid',
        error: json.error || 'Invalid or exhausted license key.',
      };
    }

    if (!matchesExpectedProduct(json.meta, expected)) {
      // Best-effort deactivation so we don't leave a stray activation on wrong-product key
      try {
        await postLicenseForm(
          `${apiBase}/deactivate`,
          { license_key: trimmedKey, instance_id: json.instance.id },
          fetchImpl
        );
      } catch {
        // Ignore cleanup failure
      }
      return {
        ok: false,
        code: 'wrong_product',
        error: 'License key belongs to a different product.',
      };
    }

    const license: LocalLicenseState = {
      licenseKey: trimmedKey,
      instanceId: json.instance.id,
      instanceName: json.instance.name || instanceName,
      status: 'active',
      activatedAt: nowIso,
      lastValidatedAt: nowIso,
      expiresAt: json.license_key?.expires_at ?? null,
      productName: json.meta?.product_name,
      customerName: json.meta?.customer_name,
      customerEmail: json.meta?.customer_email,
      activationUsage: json.license_key?.activation_usage,
      activationLimit: json.license_key?.activation_limit,
    };

    return { ok: true, license };
  } catch (err) {
    return {
      ok: false,
      code: 'network_error',
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function validateLocalLicense(
  license: LocalLicenseState,
  options: LicenseServiceOptions = {}
): Promise<LicenseValidationResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const apiBase = normalizeBaseUrl(options.apiBaseUrl);
  const expected = options.expected ?? defaultExpectedProduct();
  const nowIso = (options.now ?? new Date()).toISOString();

  try {
    const { ok, status, json } = await postLicenseForm(
      `${apiBase}/validate`,
      {
        license_key: license.licenseKey,
        instance_id: license.instanceId,
      },
      fetchImpl
    );

    if (status >= 500) {
      return {
        ok: false,
        revoked: false,
        code: 'network_error',
        error: json.error || `HTTP ${status}`,
      };
    }

    if (ok && json.valid === true && json.license_key?.status === 'active') {
      if (!matchesExpectedProduct(json.meta, expected)) {
        return {
          ok: false,
          revoked: true,
          code: 'wrong_product',
          error: 'License key product mismatch.',
        };
      }

      return {
        ok: true,
        license: {
          ...license,
          status: 'active',
          lastValidatedAt: nowIso,
          expiresAt: json.license_key?.expires_at ?? license.expiresAt,
          productName: json.meta?.product_name ?? license.productName,
          customerName: json.meta?.customer_name ?? license.customerName,
          customerEmail: json.meta?.customer_email ?? license.customerEmail,
          activationUsage: json.license_key?.activation_usage ?? license.activationUsage,
          activationLimit: json.license_key?.activation_limit ?? license.activationLimit,
        },
      };
    }

    // Explicit 4xx / valid: false means the key was disabled, expired, or removed
    return {
      ok: false,
      revoked: true,
      code: 'invalid',
      error: json.error || 'License key is no longer valid.',
    };
  } catch (err) {
    // Offline/network error must NEVER revoke an active local license
    return {
      ok: false,
      revoked: false,
      code: 'network_error',
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function deactivateLocalLicense(
  license: Pick<LocalLicenseState, 'licenseKey' | 'instanceId'>,
  options: LicenseServiceOptions = {}
): Promise<{ ok: boolean; error?: string }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const apiBase = normalizeBaseUrl(options.apiBaseUrl);

  try {
    const { ok, json } = await postLicenseForm(
      `${apiBase}/deactivate`,
      {
        license_key: license.licenseKey,
        instance_id: license.instanceId,
      },
      fetchImpl
    );
    if (!ok && json.deactivated !== true) {
      return { ok: false, error: json.error || 'Failed to deactivate license.' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}
