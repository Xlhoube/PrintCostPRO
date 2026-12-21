import { describe, expect, it } from 'vitest';
import {
  buildCheckoutUrl,
  canCreateQuote,
  countQuotesInCurrentMonth,
  getCloudCyclePrice,
  getCloudPerUserMonthly,
  getEntitlementsForTier,
  getLocalizedPricing,
  normalizePlanTier,
  resolveEntitlements,
} from '@/engine/plans';
import { calculateQuote, createEmptyQuoteDraft } from '@/engine/calculator';
import { createDefaultLogistics, createDefaultMaterials } from '@/data/defaultCatalog';
import type { SavedQuote } from '@/types';

function makeSavedQuote(id: string, createdAt: string): SavedQuote {
  const materials = createDefaultMaterials();
  const logistics = createDefaultLogistics();
  const draft = createEmptyQuoteDraft(`ORC-${id}`, 'metric');
  const snapshot = calculateQuote(draft, materials, logistics);
  return {
    id,
    quoteNumber: `ORC-${id}`,
    createdAt,
    updatedAt: createdAt,
    validUntil: '2026-12-31',
    status: 'draft',
    currency: 'EUR',
    draft,
    snapshot,
  };
}

describe('2-Plan Monetization, Entitlements & PPP Pricing', () => {
  it('returns accurate entitlements for free, lifetime (Local), and cloud (Cloud Pro) tiers', () => {
    const free = getEntitlementsForTier('free');
    expect(free.maxQuotesPerMonth).toBe(5);
    expect(free.maxItemsPerQuote).toBe(1);
    expect(free.maxClients).toBe(10);
    expect(free.maxTeamMembers).toBe(1);
    expect(free.whiteLabelPdf).toBe(false);
    expect(free.productionOrderPdf).toBe(false);
    expect(free.quantityTiers).toBe(false);
    expect(free.machinesAndOverhead).toBe(false);
    expect(free.analyticsDashboard).toBe(false);
    expect(free.csvAndShare).toBe(false);
    expect(free.cloudSync).toBe(false);
    expect(free.publicPortal).toBe(false);

    const lifetime = getEntitlementsForTier('lifetime');
    expect(lifetime.effectivePlan).toBe('lifetime');
    expect(lifetime.maxQuotesPerMonth).toBeNull();
    expect(lifetime.maxItemsPerQuote).toBeNull();
    expect(lifetime.maxClients).toBeNull();
    expect(lifetime.maxTeamMembers).toBe(1);
    expect(lifetime.whiteLabelPdf).toBe(true);
    expect(lifetime.productionOrderPdf).toBe(true);
    expect(lifetime.quantityTiers).toBe(true);
    expect(lifetime.machinesAndOverhead).toBe(true);
    expect(lifetime.analyticsDashboard).toBe(true);
    expect(lifetime.csvAndShare).toBe(true);
    // Strict boundary: Local Lifetime does NOT include Cloud Sync or Online Portal
    expect(lifetime.cloudSync).toBe(false);
    expect(lifetime.publicPortal).toBe(false);

    const cloud = getEntitlementsForTier('cloud');
    expect(cloud.effectivePlan).toBe('cloud');
    expect(cloud.maxQuotesPerMonth).toBeNull();
    expect(cloud.maxItemsPerQuote).toBeNull();
    expect(cloud.maxClients).toBeNull();
    expect(cloud.maxTeamMembers).toBe(5);
    expect(cloud.whiteLabelPdf).toBe(true);
    expect(cloud.productionOrderPdf).toBe(true);
    expect(cloud.quantityTiers).toBe(true);
    expect(cloud.machinesAndOverhead).toBe(true);
    expect(cloud.analyticsDashboard).toBe(true);
    expect(cloud.csvAndShare).toBe(true);
    expect(cloud.cloudSync).toBe(true);
    expect(cloud.publicPortal).toBe(true);
  });

  it('normalizes legacy tiers safely and resolves 14-day Cloud trial, canceled validUntil, and expired statuses', () => {
    expect(normalizePlanTier('lifetime')).toBe('lifetime');
    expect(normalizePlanTier('cloud')).toBe('cloud');
    expect(normalizePlanTier('pro')).toBe('cloud');
    expect(normalizePlanTier('solo')).toBe('cloud');
    expect(normalizePlanTier('founding')).toBe('cloud');
    expect(normalizePlanTier('unknown')).toBe('free');

    const now = new Date('2026-06-15T12:00:00.000Z');

    const activeTrial = resolveEntitlements(
      {
        plan: 'free',
        planStatus: 'trialing',
        trialEndsAt: '2026-06-29T12:00:00.000Z',
        validUntil: null,
      },
      now
    );
    expect(activeTrial.effectivePlan).toBe('cloud');
    expect(activeTrial.isTrialActive).toBe(true);
    expect(activeTrial.trialDaysRemaining).toBe(14);
    expect(activeTrial.cloudSync).toBe(true);
    expect(activeTrial.publicPortal).toBe(true);

    const expiredTrial = resolveEntitlements(
      {
        plan: 'free',
        planStatus: 'trialing',
        trialEndsAt: '2026-06-14T12:00:00.000Z',
        validUntil: null,
      },
      now
    );
    expect(expiredTrial.effectivePlan).toBe('free');
    expect(expiredTrial.isTrialActive).toBe(false);
    expect(expiredTrial.cloudSync).toBe(false);

    const canceledStillValid = resolveEntitlements(
      {
        plan: 'cloud',
        planStatus: 'canceled',
        trialEndsAt: null,
        validUntil: '2026-06-30T00:00:00.000Z',
      },
      now
    );
    expect(canceledStillValid.effectivePlan).toBe('cloud');
    expect(canceledStillValid.cloudSync).toBe(true);

    const canceledExpired = resolveEntitlements(
      {
        plan: 'cloud',
        planStatus: 'canceled',
        trialEndsAt: null,
        validUntil: '2026-06-01T00:00:00.000Z',
      },
      now
    );
    expect(canceledExpired.effectivePlan).toBe('free');

    const expiredStatus = resolveEntitlements(
      {
        plan: 'cloud',
        planStatus: 'expired',
        trialEndsAt: null,
        validUntil: null,
      },
      now
    );
    expect(expiredStatus.effectivePlan).toBe('free');

    const activePastValidUntil = resolveEntitlements(
      {
        plan: 'cloud',
        planStatus: 'active',
        trialEndsAt: null,
        validUntil: '2026-06-01T00:00:00.000Z',
      },
      now
    );
    expect(activePastValidUntil.effectivePlan).toBe('free');

    const pastDueNoGrace = resolveEntitlements(
      {
        plan: 'cloud',
        planStatus: 'past_due',
        trialEndsAt: null,
        validUntil: null,
      },
      now
    );
    expect(pastDueNoGrace.effectivePlan).toBe('free');
  });

  it('counts current month quotes and enforces monthly quote limit on free tier', () => {
    const now = new Date('2026-06-15T12:00:00.000Z');
    const quotes: SavedQuote[] = [
      makeSavedQuote('1', '2026-06-01T10:00:00.000Z'),
      makeSavedQuote('2', '2026-06-03T10:00:00.000Z'),
      makeSavedQuote('3', '2026-06-05T10:00:00.000Z'),
      makeSavedQuote('4', '2026-06-07T10:00:00.000Z'),
      makeSavedQuote('5', '2026-05-20T10:00:00.000Z'), // previous month
    ];

    expect(countQuotesInCurrentMonth(quotes, now)).toBe(4);
    const free = getEntitlementsForTier('free');
    expect(canCreateQuote(free, quotes, now)).toBe(true);

    quotes.push(makeSavedQuote('6', '2026-06-10T10:00:00.000Z'));
    expect(countQuotesInCurrentMonth(quotes, now)).toBe(5);
    expect(canCreateQuote(free, quotes, now)).toBe(false);

    expect(canCreateQuote(getEntitlementsForTier('lifetime'), quotes, now)).toBe(true);
    expect(canCreateQuote(getEntitlementsForTier('cloud'), quotes, now)).toBe(true);
  });

  it('returns localized PPP pricing and quarterly/semiannual/annual cycle math across EUR, USD, BRL, and GBP', () => {
    const eur = getLocalizedPricing('EUR');
    expect(eur).toMatchObject({
      symbol: '€',
      localOneTime: 10,
      cloudQuarterly: 117,
      cloudSemiannual: 204,
      cloudAnnual: 360,
    });
    expect(getCloudCyclePrice(eur, 'quarterly')).toEqual({
      total: 117,
      monthlyEquivalent: 39,
      months: 3,
      savingsPct: 0,
    });
    expect(getCloudCyclePrice(eur, 'semiannual')).toEqual({
      total: 204,
      monthlyEquivalent: 34,
      months: 6,
      savingsPct: 13,
    });
    expect(getCloudCyclePrice(eur, 'annual')).toEqual({
      total: 360,
      monthlyEquivalent: 30,
      months: 12,
      savingsPct: 23,
    });

    expect(getLocalizedPricing('USD')).toMatchObject({ symbol: '$', localOneTime: 10, cloudQuarterly: 117, cloudAnnual: 360 });
    expect(getLocalizedPricing('BRL')).toMatchObject({ symbol: 'R$', localOneTime: 55, cloudQuarterly: 645, cloudAnnual: 1980 });
    expect(getLocalizedPricing('GBP')).toMatchObject({ symbol: '£', localOneTime: 9, cloudQuarterly: 99, cloudAnnual: 306 });
  });

  it('calculates per-user monthly Cloud Pro cost safely across billing cycles', () => {
    expect(getCloudPerUserMonthly(30)).toBe(6);
    expect(getCloudPerUserMonthly(34)).toBe(6.8);
    expect(getCloudPerUserMonthly(39)).toBe(7.8);
    expect(getCloudPerUserMonthly(165)).toBe(33);
    expect(getCloudPerUserMonthly(0)).toBe(0);
    expect(getCloudPerUserMonthly(-10)).toBe(0);
    expect(getCloudPerUserMonthly(Number.NaN)).toBe(0);
    expect(getCloudPerUserMonthly(30, 0)).toBe(0);
  });

  it('builds Lemon Squeezy checkout URLs with or without workspace custom data', () => {
    expect(buildCheckoutUrl('', { workspaceId: 'ws-1' })).toBe('');

    const cloudUrl = buildCheckoutUrl('https://store.lemonsqueezy.com/checkout/buy/cloud', {
      workspaceId: 'ws-42',
      userEmail: 'owner@grafica.pt',
      userName: 'Grafica Central',
    });
    const parsedCloud = new URL(cloudUrl);
    expect(parsedCloud.searchParams.get('checkout[custom][workspace_id]')).toBe('ws-42');
    expect(parsedCloud.searchParams.get('checkout[email]')).toBe('owner@grafica.pt');
    expect(parsedCloud.searchParams.get('checkout[name]')).toBe('Grafica Central');

    const localUrl = buildCheckoutUrl('https://store.lemonsqueezy.com/checkout/buy/local', {
      userEmail: 'freelancer@grafica.pt',
    });
    const parsedLocal = new URL(localUrl);
    expect(parsedLocal.searchParams.get('checkout[custom][workspace_id]')).toBeNull();
    expect(parsedLocal.searchParams.get('checkout[email]')).toBe('freelancer@grafica.pt');
  });
});
