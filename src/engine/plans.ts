import type {
  BillingCycle,
  CurrencyCode,
  PlanEntitlements,
  PlanTier,
  SavedQuote,
  WorkspaceMeta,
} from '@/types';

export interface LocalizedPlanPricing {
  currency: CurrencyCode;
  symbol: string;
  localOneTime: number;
  cloudQuarterly: number;
  cloudSemiannual: number;
  cloudAnnual: number;
}

export interface CloudCyclePrice {
  total: number;
  monthlyEquivalent: number;
  months: 3 | 6 | 12;
  savingsPct: number;
}

const PRICING_TABLE: Record<CurrencyCode, LocalizedPlanPricing> = {
  EUR: {
    currency: 'EUR',
    symbol: '€',
    localOneTime: 10,
    cloudQuarterly: 117,
    cloudSemiannual: 204,
    cloudAnnual: 360,
  },
  USD: {
    currency: 'USD',
    symbol: '$',
    localOneTime: 10,
    cloudQuarterly: 117,
    cloudSemiannual: 204,
    cloudAnnual: 360,
  },
  BRL: {
    currency: 'BRL',
    symbol: 'R$',
    localOneTime: 55,
    cloudQuarterly: 645,
    cloudSemiannual: 1122,
    cloudAnnual: 1980,
  },
  GBP: {
    currency: 'GBP',
    symbol: '£',
    localOneTime: 9,
    cloudQuarterly: 99,
    cloudSemiannual: 174,
    cloudAnnual: 306,
  },
};

export function getLocalizedPricing(currency: CurrencyCode): LocalizedPlanPricing {
  return PRICING_TABLE[currency] ?? PRICING_TABLE.EUR;
}

export function getCloudCyclePrice(
  pricing: LocalizedPlanPricing,
  cycle: BillingCycle
): CloudCyclePrice {
  const baseMonthly = pricing.cloudQuarterly / 3;
  switch (cycle) {
    case 'quarterly': {
      const total = pricing.cloudQuarterly;
      return {
        total,
        monthlyEquivalent: Number((total / 3).toFixed(2)),
        months: 3,
        savingsPct: 0,
      };
    }
    case 'semiannual': {
      const total = pricing.cloudSemiannual;
      return {
        total,
        monthlyEquivalent: Number((total / 6).toFixed(2)),
        months: 6,
        savingsPct: Math.max(0, Math.round((1 - (total / 6) / baseMonthly) * 100)),
      };
    }
    case 'annual':
    default: {
      const total = pricing.cloudAnnual;
      return {
        total,
        monthlyEquivalent: Number((total / 12).toFixed(2)),
        months: 12,
        savingsPct: Math.max(0, Math.round((1 - (total / 12) / baseMonthly) * 100)),
      };
    }
  }
}

export function getCloudPerUserMonthly(
  monthlyEquivalent: number,
  maxSeats = 5
): number {
  if (!Number.isFinite(monthlyEquivalent) || monthlyEquivalent <= 0 || maxSeats <= 0) {
    return 0;
  }
  return Number((monthlyEquivalent / maxSeats).toFixed(2));
}

export function normalizePlanTier(raw: string | undefined | null): PlanTier {
  if (raw === 'lifetime') return 'lifetime';
  if (raw === 'cloud' || raw === 'pro' || raw === 'founding' || raw === 'solo') return 'cloud';
  return 'free';
}

export function getEntitlementsForTier(
  effectivePlan: PlanTier,
  isTrialActive = false,
  trialDaysRemaining = 0
): PlanEntitlements {
  switch (effectivePlan) {
    case 'cloud':
      return {
        effectivePlan: 'cloud',
        isTrialActive,
        trialDaysRemaining,
        maxQuotesPerMonth: null,
        maxItemsPerQuote: null,
        maxClients: null,
        maxTeamMembers: 5,
        whiteLabelPdf: true,
        productionOrderPdf: true,
        quantityTiers: true,
        machinesAndOverhead: true,
        analyticsDashboard: true,
        csvAndShare: true,
        cloudSync: true,
        publicPortal: true,
      };
    case 'lifetime':
      return {
        effectivePlan: 'lifetime',
        isTrialActive: false,
        trialDaysRemaining: 0,
        maxQuotesPerMonth: null,
        maxItemsPerQuote: null,
        maxClients: null,
        maxTeamMembers: 1,
        whiteLabelPdf: true,
        productionOrderPdf: true,
        quantityTiers: true,
        machinesAndOverhead: true,
        analyticsDashboard: true,
        csvAndShare: true,
        cloudSync: false,
        publicPortal: false,
      };
    case 'free':
    default:
      return {
        effectivePlan: 'free',
        isTrialActive: false,
        trialDaysRemaining: 0,
        maxQuotesPerMonth: 5,
        maxItemsPerQuote: 1,
        maxClients: 10,
        maxTeamMembers: 1,
        whiteLabelPdf: false,
        productionOrderPdf: false,
        quantityTiers: false,
        machinesAndOverhead: false,
        analyticsDashboard: false,
        csvAndShare: false,
        cloudSync: false,
        publicPortal: false,
      };
  }
}

export function resolveEntitlements(
  workspace: Pick<WorkspaceMeta, 'plan' | 'planStatus' | 'trialEndsAt' | 'validUntil'>,
  now: Date = new Date()
): PlanEntitlements {
  const nowMs = now.getTime();

  if (workspace.planStatus === 'trialing') {
    const trialEndMs = workspace.trialEndsAt ? Date.parse(workspace.trialEndsAt) : NaN;
    if (Number.isFinite(trialEndMs) && trialEndMs > nowMs) {
      const daysLeft = Math.max(1, Math.ceil((trialEndMs - nowMs) / (24 * 60 * 60 * 1000)));
      return getEntitlementsForTier('cloud', true, daysLeft);
    }
    return getEntitlementsForTier('free', false, 0);
  }

  if (workspace.planStatus === 'expired') {
    return getEntitlementsForTier('free', false, 0);
  }

  if (workspace.planStatus === 'past_due') {
    const validEndMs = workspace.validUntil ? Date.parse(workspace.validUntil) : NaN;
    if (!Number.isFinite(validEndMs) || validEndMs <= nowMs) {
      return getEntitlementsForTier('free', false, 0);
    }
  }

  if (workspace.planStatus === 'canceled') {
    const validEndMs = workspace.validUntil ? Date.parse(workspace.validUntil) : NaN;
    if (!Number.isFinite(validEndMs) || validEndMs <= nowMs) {
      return getEntitlementsForTier('free', false, 0);
    }
  }

  const normalizedPlan = normalizePlanTier(workspace.plan);
  if (workspace.planStatus === 'active' && normalizedPlan === 'cloud' && workspace.validUntil) {
    const validEndMs = Date.parse(workspace.validUntil);
    if (Number.isFinite(validEndMs) && validEndMs <= nowMs) {
      return getEntitlementsForTier('free', false, 0);
    }
  }

  return getEntitlementsForTier(normalizedPlan, false, 0);
}

export function countQuotesInCurrentMonth(quotes: SavedQuote[], now: Date = new Date()): number {
  const targetYear = now.getFullYear();
  const targetMonth = now.getMonth();
  let count = 0;

  for (const quote of quotes) {
    const dt = new Date(quote.createdAt);
    if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === targetYear && dt.getMonth() === targetMonth) {
      count++;
    }
  }
  return count;
}

export function canCreateQuote(
  entitlements: PlanEntitlements,
  quotes: SavedQuote[],
  now: Date = new Date()
): boolean {
  if (entitlements.maxQuotesPerMonth === null) return true;
  return countQuotesInCurrentMonth(quotes, now) < entitlements.maxQuotesPerMonth;
}

export function buildCheckoutUrl(
  baseUrl: string,
  params: { workspaceId?: string; userEmail?: string; userName?: string }
): string {
  const trimmed = baseUrl.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    if (params.userEmail) {
      url.searchParams.set('checkout[email]', params.userEmail);
    }
    if (params.userName) {
      url.searchParams.set('checkout[name]', params.userName);
    }
    if (params.workspaceId) {
      url.searchParams.set('checkout[custom][workspace_id]', params.workspaceId);
    }
    return url.toString();
  } catch {
    return '';
  }
}
