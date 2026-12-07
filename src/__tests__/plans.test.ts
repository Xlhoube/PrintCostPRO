import { describe, expect, it } from 'vitest';
import {
  buildCheckoutUrl,
  canCreateQuote,
  countQuotesInCurrentMonth,
  getEntitlementsForTier,
  getLocalizedPricing,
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

describe('SaaS Plans, Entitlements & PPP Pricing', () => {
  it('returns accurate entitlements for free, solo, pro, and founding tiers', () => {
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
    expect(free.publicPortal).toBe(false);

    const solo = getEntitlementsForTier('solo');
    expect(solo.maxQuotesPerMonth).toBeNull();
    expect(solo.maxItemsPerQuote).toBeNull();
    expect(solo.maxClients).toBeNull();
    expect(solo.maxTeamMembers).toBe(1);
    expect(solo.whiteLabelPdf).toBe(true);
    expect(solo.quantityTiers).toBe(true);
    expect(solo.csvAndShare).toBe(true);
    expect(solo.publicPortal).toBe(true);
    expect(solo.productionOrderPdf).toBe(false);
    expect(solo.machinesAndOverhead).toBe(false);
    expect(solo.analyticsDashboard).toBe(false);

    const pro = getEntitlementsForTier('pro');
    expect(pro.maxTeamMembers).toBe(5);
    expect(pro.productionOrderPdf).toBe(true);
    expect(pro.machinesAndOverhead).toBe(true);
    expect(pro.analyticsDashboard).toBe(true);
    expect(pro.publicPortal).toBe(true);

    const founding = getEntitlementsForTier('founding');
    expect(founding.maxTeamMembers).toBe(5);
    expect(founding.productionOrderPdf).toBe(true);
    expect(founding.publicPortal).toBe(true);
  });

  it('resolves active 14-day trial to pro, expired trial to free, and honors canceled validUntil', () => {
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
    expect(activeTrial.effectivePlan).toBe('pro');
    expect(activeTrial.isTrialActive).toBe(true);
    expect(activeTrial.trialDaysRemaining).toBe(14);
    expect(activeTrial.productionOrderPdf).toBe(true);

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
    expect(expiredTrial.maxQuotesPerMonth).toBe(5);

    const canceledStillValid = resolveEntitlements(
      {
        plan: 'solo',
        planStatus: 'canceled',
        trialEndsAt: null,
        validUntil: '2026-06-30T00:00:00.000Z',
      },
      now
    );
    expect(canceledStillValid.effectivePlan).toBe('solo');

    const canceledExpired = resolveEntitlements(
      {
        plan: 'solo',
        planStatus: 'canceled',
        trialEndsAt: null,
        validUntil: '2026-06-01T00:00:00.000Z',
      },
      now
    );
    expect(canceledExpired.effectivePlan).toBe('free');

    const expiredStatus = resolveEntitlements(
      {
        plan: 'pro',
        planStatus: 'expired',
        trialEndsAt: null,
        validUntil: null,
      },
      now
    );
    expect(expiredStatus.effectivePlan).toBe('free');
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

    const solo = getEntitlementsForTier('solo');
    expect(canCreateQuote(solo, quotes, now)).toBe(true);
  });

  it('returns localized PPP pricing across EUR, USD, BRL, and GBP', () => {
    expect(getLocalizedPricing('EUR')).toMatchObject({ symbol: '€', soloMonthly: 19, proMonthly: 39, foundingAnnual: 149 });
    expect(getLocalizedPricing('USD')).toMatchObject({ symbol: '$', soloMonthly: 19, proMonthly: 39 });
    expect(getLocalizedPricing('BRL')).toMatchObject({ symbol: 'R$', soloMonthly: 59, proMonthly: 119, foundingAnnual: 449 });
    expect(getLocalizedPricing('GBP')).toMatchObject({ symbol: '£', soloMonthly: 17, proMonthly: 35 });
  });

  it('builds Lemon Squeezy checkout URLs with workspace custom data and skips empty base URL', () => {
    expect(buildCheckoutUrl('', { workspaceId: 'ws-1' })).toBe('');

    const urlStr = buildCheckoutUrl('https://store.lemonsqueezy.com/checkout/buy/abc', {
      workspaceId: 'ws-42',
      userEmail: 'owner@grafica.pt',
      userName: 'Grafica Central',
    });
    const parsed = new URL(urlStr);
    expect(parsed.searchParams.get('checkout[custom][workspace_id]')).toBe('ws-42');
    expect(parsed.searchParams.get('checkout[email]')).toBe('owner@grafica.pt');
    expect(parsed.searchParams.get('checkout[name]')).toBe('Grafica Central');
  });
});
