import { describe, expect, it } from 'vitest';
import { calculateRollNesting, calculateSheetNesting } from '@/engine/nesting';

describe('calculateRollNesting', () => {
  it('fits multiple pieces across roll width and computes linear meters and waste accurately', () => {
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

describe('calculateSheetNesting', () => {
  it('picks orientation maximizing pieces per rigid sheet and computes full vs fractional area', () => {
    // Sheet 3.05m x 2.05m (10mm edge margins -> usable 3.03m x 2.03m)
    // Piece 1.00m x 0.90m with 5mm gap:
    // 0°: cols = floor((3.03+0.005)/1.005)=3, rows = floor((2.03+0.005)/0.905)=2 -> 6 pcs/sheet
    // 90°: itemW=0.90, itemH=1.00 -> cols = floor(3.035/0.905)=3, rows = floor(2.035/1.005)=2 -> 6 pcs/sheet
    // Let's test asymmetric: Sheet 3.05 x 2.05 (usable 3.03 x 2.03), Piece 1.45m x 0.65m, gap 5mm
    // 0°: cols = floor(3.035/1.455)=2, rows = floor(2.035/0.655)=3 -> 6 pcs/sheet
    // 90°: cols = floor(3.035/0.655)=4, rows = floor(2.035/1.455)=1 -> 4 pcs/sheet => 0° wins (6 pcs)
    // Now test Piece 0.65m x 1.45m: 0° gives 4 pcs, 90° gives 6 pcs => rotated = true wins!
    const res = calculateSheetNesting({
      pieceWidthM: 0.65,
      pieceHeightM: 1.45,
      quantity: 7,
      sheetWidthM: 3.05,
      sheetHeightM: 2.05,
      gapMm: 5,
      edgeMarginMm: 10,
      allowRotation: true,
    });

    expect(res.fitsOnSheet).toBe(true);
    expect(res.rotated).toBe(true);
    expect(res.piecesPerSheet).toBe(6);
    expect(res.sheetsNeeded).toBe(2);
    expect(res.fullSheetsAreaM2).toBeCloseTo(2 * 3.05 * 2.05, 5);
    expect(res.fractionalSheetAreaM2).toBeCloseTo((7 / 6) * 3.05 * 2.05, 5);
  });

  it('flags exceedsSheetSize when piece is larger than board even rotated', () => {
    const res = calculateSheetNesting({
      pieceWidthM: 3.5,
      pieceHeightM: 2.5,
      quantity: 1,
      sheetWidthM: 3.05,
      sheetHeightM: 2.05,
    });

    expect(res.fitsOnSheet).toBe(false);
    expect(res.exceedsSheetSize).toBe(true);
  });
});
