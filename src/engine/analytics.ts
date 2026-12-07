import type { CurrencyCode, QuoteStatus, SavedQuote } from '@/types';

export type AnalyticsPeriod = '30d' | '90d' | 'year' | 'all';

export interface MonthlySeriesPoint {
  monthKey: string;
  revenue: number;
  cost: number;
  profit: number;
}

export interface TopClientEntry {
  name: string;
  quotesCount: number;
  revenue: number;
  profit: number;
}

export interface TopMaterialEntry {
  name: string;
  usageCount: number;
}

export interface AnalyticsReport {
  totalQuotesCount: number;
  wonQuotesCount: number;
  sentQuotesCount: number;
  rejectedQuotesCount: number;
  wonRevenue: number;
  realizedProfit: number;
  avgMarginPct: number;
  conversionRatePct: number;
  openPipelineValue: number;
  avgTicket: number;
  monthlySeries: MonthlySeriesPoint[];
  statusCounts: Record<QuoteStatus, number>;
  topClients: TopClientEntry[];
  topMaterials: TopMaterialEntry[];
}

const WON_STATUSES = new Set<QuoteStatus>(['approved', 'production', 'completed']);

function getMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function computeAnalytics(
  quotes: SavedQuote[],
  filters: {
    period: AnalyticsPeriod;
    currency: CurrencyCode | 'all';
    referenceDate?: Date;
  }
): AnalyticsReport {
  const now = filters.referenceDate ?? new Date();
  const nowTime = now.getTime();

  const filtered = quotes.filter((q) => {
    if (filters.currency !== 'all' && q.currency !== filters.currency) {
      return false;
    }
    if (filters.period === 'all') return true;

    const dt = new Date(q.createdAt);
    if (Number.isNaN(dt.getTime())) return false;

    if (filters.period === 'year') {
      return dt.getFullYear() === now.getFullYear();
    }
    const days = filters.period === '30d' ? 30 : 90;
    const cutoff = nowTime - days * 24 * 60 * 60 * 1000;
    return dt.getTime() >= cutoff;
  });

  const statusCounts: Record<QuoteStatus, number> = {
    draft: 0,
    sent: 0,
    approved: 0,
    production: 0,
    completed: 0,
    rejected: 0,
  };

  let wonRevenue = 0;
  let realizedProfit = 0;
  let openPipelineValue = 0;
  let wonQuotesCount = 0;
  let sentQuotesCount = 0;
  let rejectedQuotesCount = 0;

  // Prepare last 6 months buckets
  const monthlyMap = new Map<string, MonthlySeriesPoint>();
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = getMonthKey(d);
    monthlyMap.set(key, { monthKey: key, revenue: 0, cost: 0, profit: 0 });
  }

  const clientMap = new Map<string, TopClientEntry>();
  const materialMap = new Map<string, number>();

  for (const quote of filtered) {
    statusCounts[quote.status] = (statusCounts[quote.status] ?? 0) + 1;

    const sale = quote.snapshot.totalSalePrice;
    const cost = quote.snapshot.totalCost;
    const profit = quote.snapshot.totalProfit;

    if (WON_STATUSES.has(quote.status)) {
      wonQuotesCount++;
      wonRevenue += sale;
      realizedProfit += profit;

      const dt = new Date(quote.createdAt);
      if (!Number.isNaN(dt.getTime())) {
        const mk = getMonthKey(dt);
        const bucket = monthlyMap.get(mk);
        if (bucket) {
          bucket.revenue += sale;
          bucket.cost += cost;
          bucket.profit += profit;
        }
      }

      const clientLabel = quote.draft.clientName.trim() || quote.quoteNumber;
      const existingClient = clientMap.get(clientLabel);
      if (existingClient) {
        existingClient.quotesCount += 1;
        existingClient.revenue += sale;
        existingClient.profit += profit;
      } else {
        clientMap.set(clientLabel, {
          name: clientLabel,
          quotesCount: 1,
          revenue: sale,
          profit,
        });
      }
    } else if (quote.status === 'sent') {
      sentQuotesCount++;
      openPipelineValue += sale;
    } else if (quote.status === 'rejected') {
      rejectedQuotesCount++;
    }

    for (const itemCalc of quote.snapshot.items) {
      const b = itemCalc.costs.breakdown;
      if (b.vinil?.name) {
        materialMap.set(b.vinil.name, (materialMap.get(b.vinil.name) ?? 0) + 1);
      }
      if (b.sheet?.name) {
        materialMap.set(b.sheet.name, (materialMap.get(b.sheet.name) ?? 0) + 1);
      }
      if (b.lamination?.name) {
        materialMap.set(b.lamination.name, (materialMap.get(b.lamination.name) ?? 0) + 1);
      }
    }
  }

  const avgMarginPct = wonRevenue > 0 ? (realizedProfit / wonRevenue) * 100 : 0;
  const decidedTotal = wonQuotesCount + sentQuotesCount + rejectedQuotesCount;
  const conversionRatePct = decidedTotal > 0 ? (wonQuotesCount / decidedTotal) * 100 : 0;
  const avgTicket = wonQuotesCount > 0 ? wonRevenue / wonQuotesCount : 0;

  const topClients = Array.from(clientMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const topMaterials = Array.from(materialMap.entries())
    .map(([name, usageCount]) => ({ name, usageCount }))
    .sort((a, b) => b.usageCount - a.usageCount)
    .slice(0, 5);

  return {
    totalQuotesCount: filtered.length,
    wonQuotesCount,
    sentQuotesCount,
    rejectedQuotesCount,
    wonRevenue,
    realizedProfit,
    avgMarginPct,
    conversionRatePct,
    openPipelineValue,
    avgTicket,
    monthlySeries: Array.from(monthlyMap.values()),
    statusCounts,
    topClients,
    topMaterials,
  };
}
