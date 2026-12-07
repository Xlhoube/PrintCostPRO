import type {
  BusinessSettings,
  LineItemInput,
  LogisticsCatalog,
  MachineProfile,
  MaterialsCatalog,
  QuantityTierRow,
} from '@/types';
import { calculateLineItem, DEFAULT_BUSINESS_SETTINGS } from './calculator';
import { parseNonNegative } from './numbers';

export function simulateQuantityTiers(
  item: LineItemInput,
  materials: MaterialsCatalog,
  logistics: LogisticsCatalog,
  machines: MachineProfile[] = [],
  businessSettings: BusinessSettings = DEFAULT_BUSINESS_SETTINGS,
  quantities: number[] = [1, 5, 10, 25, 50, 100]
): QuantityTierRow[] {
  const rawMargin = parseNonNegative(item.desiredMargin);
  const effectiveMargin = rawMargin > 0 && rawMargin < 100 ? rawMargin : 40;

  const uniqueQuantities = Array.from(
    new Set(quantities.filter((q) => Number.isFinite(q) && q >= 1).map((q) => Math.floor(q)))
  ).sort((a, b) => a - b);

  // Baseline for savings comparison: unit price at quantity = 1
  const singleCalc = calculateLineItem(
    {
      ...item,
      piecesSold: '1',
      desiredMargin: String(effectiveMargin),
    },
    materials,
    logistics,
    machines,
    businessSettings
  );
  const baselineUnitPrice = singleCalc.pricing.suggestedUnitPrice;

  return uniqueQuantities.map((qty) => {
    const simulatedItem: LineItemInput = {
      ...item,
      piecesSold: String(qty),
      desiredMargin: String(effectiveMargin),
    };
    const calc = calculateLineItem(
      simulatedItem,
      materials,
      logistics,
      machines,
      businessSettings
    );

    const unitCost = calc.costs.costPerPiece;
    const suggestedTotalPrice = calc.pricing.suggestedTotalPrice;
    const suggestedUnitPrice = calc.pricing.suggestedUnitPrice;

    const savingsVsSinglePct =
      baselineUnitPrice > 0 && suggestedUnitPrice > 0
        ? Math.max(0, ((baselineUnitPrice - suggestedUnitPrice) / baselineUnitPrice) * 100)
        : 0;

    let linearMetersOrSheetsLabel = '-';
    if (calc.costs.breakdown.sheet?.nesting?.fitsOnSheet) {
      linearMetersOrSheetsLabel = `${calc.costs.breakdown.sheet.nesting.sheetsNeeded} ch.`;
    } else if (calc.costs.breakdown.vinil?.nesting?.fitsOnRoll) {
      linearMetersOrSheetsLabel = `${calc.costs.breakdown.vinil.nesting.linearMeters.toFixed(2)} m`;
    } else if (calc.billedAreaM2 > 0) {
      linearMetersOrSheetsLabel = `${calc.billedAreaM2.toFixed(2)} m²`;
    }

    return {
      quantity: qty,
      totalCost: calc.costs.total,
      unitCost,
      suggestedTotalPrice,
      suggestedUnitPrice,
      savingsVsSinglePct,
      linearMetersOrSheetsLabel,
    };
  });
}
