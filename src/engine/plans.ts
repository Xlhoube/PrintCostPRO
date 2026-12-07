import type {
  CurrencyCode,
  PlanEntitlements,
  PlanTier,
  SavedQuote,
  WorkspaceMeta,
} from '@/types';

export interface LocalizedPlanPricing {
  currency: CurrencyCode;
  symbol: string;
  soloMonthly: number;
  soloAnnual: number;
  proMonthly: number;
  proAnnual: number;
  foundingAnnual: number;
}

const PRICING_TABLE: Record<CurrencyCode, LocalizedPlanPricing> = {
  EUR: {
    currency: 'EUR',
    symbol: '€',
    soloMonthly: 19,
    soloAnnual: 179,
    proMonthly: 39,
    proAnnual: 390,
    foundingAnnual: 149,
  },
  USD: {
    currency: 'USD',
    symbol: '$',
    soloMonthly: 19,
    soloAnnual: 179,
    proMonthly: 39,
    proAnnual: 390,
    foundingAnnual: 149,
  },
  BRL: {
    currency: 'BRL',
    symbol: 'R$',
    soloMonthly: 59,
    soloAnnual: 549,
    proMonthly: 119,
    proAnnual: 1149,
    foundingAnnual: 449,
  },
  GBP: {
    currency: 'GBP',
    symbol: '£',
    soloMonthly: 17,
    soloAnnual: 159,
    proMonthly: 35,
    proAnnual: 349,
    foundingAnnual: 129,
  },
};

export function getLocalizedPricing(currency: CurrencyCode): LocalizedPlanPricing {
  return PRICING_TABLE[currency] ?? PRICING_TABLE.EUR;
}

export function getEntitlementsForTier(
  effectivePlan: PlanTier,
  isTrialActive = false,
  trialDaysRemaining = 0
): PlanEntitlements {
  switch (effectivePlan) {
    case 'founding':
    case 'pro':
      return {
        effectivePlan,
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
        publicPortal: true,
      };
    case 'solo':
      return {
        effectivePlan: 'solo',
        isTrialActive: false,
        trialDaysRemaining: 0,
        maxQuotesPerMonth: null,
        maxItemsPerQuote: null,
        maxClients: null,
        maxTeamMembers: 1,
        whiteLabelPdf: true,
        productionOrderPdf: false,
        quantityTiers: true,
        machinesAndOverhead: false,
        analyticsDashboard: false,
        csvAndShare: true,
        publicPortal: true,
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
      return getEntitlementsForTier('pro', true, daysLeft);
    }
    return getEntitlementsForTier('free', false, 0);
  }

  if (workspace.planStatus === 'expired') {
    return getEntitlementsForTier('free', false, 0);
  }

  if (workspace.planStatus === 'canceled') {
    const validEndMs = workspace.validUntil ? Date.parse(workspace.validUntil) : NaN;
    if (!Number.isFinite(validEndMs) || validEndMs <= nowMs) {
      return getEntitlementsForTier('free', false, 0);
    }
  }

  return getEntitlementsForTier(workspace.plan, false, 0);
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
  params: { workspaceId: string; userEmail?: string; userName?: string }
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
