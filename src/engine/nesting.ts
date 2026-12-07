import type { NestingResult } from '@/types';

export interface RollNestingParams {
  pieceWidthM: number;
  pieceHeightM: number;
  quantity: number;
  rollWidthM: number;
  gapMm?: number;
  sideMarginMm?: number;
  allowRotation?: boolean;
}

interface OrientationCandidate {
  rotated: boolean;
  itemAcrossM: number;
  itemAlongM: number;
  piecesAcross: number;
  rows: number;
  linearMeters: number;
}

const EPSILON = 1e-9;

export function calculateRollNesting(params: RollNestingParams): NestingResult {
  const pieceWidthM = Number.isFinite(params.pieceWidthM) ? Math.max(0, params.pieceWidthM) : 0;
  const pieceHeightM = Number.isFinite(params.pieceHeightM) ? Math.max(0, params.pieceHeightM) : 0;
  const quantity = Number.isFinite(params.quantity) ? Math.max(1, Math.floor(params.quantity)) : 1;
  const rollWidthM = Number.isFinite(params.rollWidthM) ? Math.max(0, params.rollWidthM) : 0;
  const gapM = Number.isFinite(params.gapMm) ? Math.max(0, (params.gapMm as number) / 1000) : 0.005;
  const sideMarginM = Number.isFinite(params.sideMarginMm) ? Math.max(0, (params.sideMarginMm as number) / 1000) : 0.01;
  const allowRotation = params.allowRotation ?? true;

  const usableWidthM = Math.max(0, rollWidthM - 2 * sideMarginM);
  const printedAreaM2 = pieceWidthM * pieceHeightM * quantity;

  if (pieceWidthM <= 0 || pieceHeightM <= 0 || rollWidthM <= 0) {
    return {
      fitsOnRoll: false,
      exceedsRollWidth: false,
      rotated: false,
      rollWidthM,
      usableWidthM,
      gapM,
      sideMarginM,
      itemAcrossM: pieceWidthM,
      itemAlongM: pieceHeightM,
      piecesAcross: 0,
      rows: 0,
      linearMeters: 0,
      consumedRollAreaM2: 0,
      printedAreaM2: 0,
      wasteAreaM2: 0,
      wastePercent: 0,
      efficiencyPercent: 0,
    };
  }

  const evaluate = (acrossM: number, alongM: number, rotated: boolean): OrientationCandidate | null => {
    if (acrossM <= 0 || alongM <= 0 || usableWidthM <= 0) return null;
    if (acrossM > usableWidthM + EPSILON) return null;

    const denominator = acrossM + gapM;
    const rawCount = denominator > 0 ? Math.floor((usableWidthM + gapM + EPSILON) / denominator) : 1;
    const piecesAcross = Math.max(1, rawCount);
    const rows = Math.ceil(quantity / piecesAcross);
    const linearMeters = rows * alongM + Math.max(0, rows - 1) * gapM;

    return {
      rotated,
      itemAcrossM: acrossM,
      itemAlongM: alongM,
      piecesAcross,
      rows,
      linearMeters,
    };
  };

  const candidates: OrientationCandidate[] = [];
  const normal = evaluate(pieceWidthM, pieceHeightM, false);
  if (normal) candidates.push(normal);

  if (allowRotation && Math.abs(pieceWidthM - pieceHeightM) > EPSILON) {
    const rotated = evaluate(pieceHeightM, pieceWidthM, true);
    if (rotated) candidates.push(rotated);
  }

  if (candidates.length === 0) {
    return {
      fitsOnRoll: false,
      exceedsRollWidth: true,
      rotated: false,
      rollWidthM,
      usableWidthM,
      gapM,
      sideMarginM,
      itemAcrossM: pieceWidthM,
      itemAlongM: pieceHeightM,
      piecesAcross: 0,
      rows: 0,
      linearMeters: printedAreaM2 / rollWidthM,
      consumedRollAreaM2: printedAreaM2,
      printedAreaM2,
      wasteAreaM2: 0,
      wastePercent: 0,
      efficiencyPercent: 100,
    };
  }

  candidates.sort((a, b) => {
    const diff = a.linearMeters - b.linearMeters;
    if (Math.abs(diff) > EPSILON) return diff;
    return a.rotated === b.rotated ? 0 : a.rotated ? 1 : -1;
  });

  const best = candidates[0];
  const consumedRollAreaM2 = Math.max(printedAreaM2, rollWidthM * best.linearMeters);
  const wasteAreaM2 = Math.max(0, consumedRollAreaM2 - printedAreaM2);
  const wastePercent = consumedRollAreaM2 > 0 ? (wasteAreaM2 / consumedRollAreaM2) * 100 : 0;
  const efficiencyPercent = consumedRollAreaM2 > 0 ? (printedAreaM2 / consumedRollAreaM2) * 100 : 0;

  return {
    fitsOnRoll: true,
    exceedsRollWidth: false,
    rotated: best.rotated,
    rollWidthM,
    usableWidthM,
    gapM,
    sideMarginM,
    itemAcrossM: best.itemAcrossM,
    itemAlongM: best.itemAlongM,
    piecesAcross: best.piecesAcross,
    rows: best.rows,
    linearMeters: best.linearMeters,
    consumedRollAreaM2,
    printedAreaM2,
    wasteAreaM2,
    wastePercent,
    efficiencyPercent,
  };
}
