import { describe, expect, it } from 'vitest';
import { simulateQuantityTiers } from '@/engine/tiers';
import { createDefaultLineItem } from '@/engine/calculator';
import { createDefaultLogistics, createDefaultMachines, createDefaultMaterials } from '@/data/defaultCatalog';

describe('simulateQuantityTiers', () => {
  it('shows decreasing unit cost and positive scale savings as fixed setup & shipping amortize across quantities', () => {
    const materials = createDefaultMaterials();
    const logistics = createDefaultLogistics();
    const machines = createDefaultMachines();

    const item = createDefaultLineItem('cm', 'Autocolantes 30x30cm');
    item.width = '30';
    item.height = '30';
    item.vinilId = 'demo-vinil-mono';
    item.inkId = 'demo-ink-eco';
    item.inkMode = 'ml_per_m2';
    item.inkValue = '12';
    item.machineId = 'demo-machine-ecosol';
    item.laborTime = '20';
    item.laborRate = '30';
    item.laborMode = 'per_job';
    item.shippingId = 'demo-ship-ctt';
    item.shippingMode = 'per_job';
    item.desiredMargin = '40';

    const tiers = simulateQuantityTiers(item, materials, logistics, machines);
    expect(tiers).toHaveLength(6);
    expect(tiers[0].quantity).toBe(1);
    expect(tiers[5].quantity).toBe(100);

    // Unit cost at 100 units must be substantially lower than at 1 unit
    expect(tiers[5].unitCost).toBeLessThan(tiers[0].unitCost);
    expect(tiers[5].savingsVsSinglePct).toBeGreaterThan(50);
    expect(tiers[0].savingsVsSinglePct).toBe(0);
    expect(tiers[0].linearMetersOrSheetsLabel).toMatch(/m$/);
  });
});
