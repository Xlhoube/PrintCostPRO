import { describe, expect, it } from 'vitest';
import { calculateRollNesting } from '@/engine/nesting';

describe('calculateRollNesting', () => {
  it('fits multiple pieces across roll width and computes linear meters and waste accurately', () => {
    // 1.37m roll with 10mm side margins => 1.35m usable width
    // 0.50m x 0.50m pieces with 5mm gap:
    // Across: 2 pieces need 0.50 + 0.005 + 0.50 = 1.005m <= 1.35m (3 would need 1.51m)
    // 4 pieces => 2 rows => linearMeters = 2 * 0.50 + 0.005 = 1.005m
    const res = calculateRollNesting({
      pieceWidthM: 0.5,
      pieceHeightM: 0.5,
      quantity: 4,
      rollWidthM: 1.37,
      gapMm: 5,
      sideMarginMm: 10,
      allowRotation: true,
    });

    expect(res.fitsOnRoll).toBe(true);
    expect(res.exceedsRollWidth).toBe(false);
    expect(res.rotated).toBe(false);
    expect(res.piecesAcross).toBe(2);
    expect(res.rows).toBe(2);
    expect(res.linearMeters).toBeCloseTo(1.005, 5);
    expect(res.printedAreaM2).toBeCloseTo(1.0, 5);
    expect(res.consumedRollAreaM2).toBeCloseTo(1.37 * 1.005, 5);
    expect(res.wasteAreaM2).toBeCloseTo(1.37 * 1.005 - 1.0, 5);
    expect(res.wastePercent).toBeGreaterThan(25);
    expect(res.efficiencyPercent + res.wastePercent).toBeCloseTo(100, 5);
  });

  it('auto-rotates 90 degrees when rotation reduces linear meters', () => {
    // Roll width 1.37m, usable 1.35m.
    // Piece: width 0.80m, height 0.40m, qty 3, gap 5mm.
    // 0°: 1 across (0.80 <= 1.35, 2*0.805 > 1.35) => 3 rows => 3*0.40 + 2*0.005 = 1.21m
    // 90°: across=0.40, along=0.80 => 3 across (3*0.40 + 2*0.005 = 1.21m <= 1.35m) => 1 row => 0.80m!
    const res = calculateRollNesting({
      pieceWidthM: 0.8,
      pieceHeightM: 0.4,
      quantity: 3,
      rollWidthM: 1.37,
      gapMm: 5,
      sideMarginMm: 10,
      allowRotation: true,
    });

    expect(res.fitsOnRoll).toBe(true);
    expect(res.rotated).toBe(true);
    expect(res.piecesAcross).toBe(3);
    expect(res.rows).toBe(1);
    expect(res.linearMeters).toBeCloseTo(0.8, 5);
  });

  it('respects allowRotation: false even when rotation would be better', () => {
    const res = calculateRollNesting({
      pieceWidthM: 0.8,
      pieceHeightM: 0.4,
      quantity: 3,
      rollWidthM: 1.37,
      gapMm: 5,
      sideMarginMm: 10,
      allowRotation: false,
    });

    expect(res.fitsOnRoll).toBe(true);
    expect(res.rotated).toBe(false);
    expect(res.piecesAcross).toBe(1);
    expect(res.rows).toBe(3);
    expect(res.linearMeters).toBeCloseTo(1.21, 5);
  });

  it('flags exceedsRollWidth when piece cannot fit even rotated', () => {
    const res = calculateRollNesting({
      pieceWidthM: 1.6,
      pieceHeightM: 2.0,
      quantity: 2,
      rollWidthM: 1.37,
      gapMm: 5,
      sideMarginMm: 10,
      allowRotation: true,
    });

    expect(res.fitsOnRoll).toBe(false);
    expect(res.exceedsRollWidth).toBe(true);
    expect(res.consumedRollAreaM2).toBeCloseTo(1.6 * 2.0 * 2, 5);
  });

  it('handles zero or negative dimensions safely without NaN', () => {
    const res = calculateRollNesting({
      pieceWidthM: -5,
      pieceHeightM: 0,
      quantity: 0,
      rollWidthM: 1.37,
    });

    expect(res.fitsOnRoll).toBe(false);
    expect(res.exceedsRollWidth).toBe(false);
    expect(res.consumedRollAreaM2).toBe(0);
    expect(Number.isNaN(res.wastePercent)).toBe(false);
  });
});
