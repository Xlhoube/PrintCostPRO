import type { NestingResult, SheetNestingResult } from '@/types';

export interface RollNestingParams {
  pieceWidthM: number;
  pieceHeightM: number;
  quantity: number;
  rollWidthM: number;
  gapMm?: number;
  sideMarginMm?: number;
  allowRotation?: boolean;
}

export interface SheetNestingParams {
  pieceWidthM: number;
  pieceHeightM: number;
  quantity: number;
  sheetWidthM: number;
  sheetHeightM: number;
  gapMm?: number;
  edgeMarginMm?: number;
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

interface SheetCandidate {
  rotated: boolean;
  itemW: number;
  itemH: number;
  cols: number;
  rows: number;
  piecesPerSheet: number;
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

export function calculateSheetNesting(params: SheetNestingParams): SheetNestingResult {
  const pieceWidthM = Number.isFinite(params.pieceWidthM) ? Math.max(0, params.pieceWidthM) : 0;
  const pieceHeightM = Number.isFinite(params.pieceHeightM) ? Math.max(0, params.pieceHeightM) : 0;
  const quantity = Number.isFinite(params.quantity) ? Math.max(1, Math.floor(params.quantity)) : 1;
  const sheetWidthM = Number.isFinite(params.sheetWidthM) ? Math.max(0, params.sheetWidthM) : 0;
  const sheetHeightM = Number.isFinite(params.sheetHeightM) ? Math.max(0, params.sheetHeightM) : 0;
  const gapM = Number.isFinite(params.gapMm) ? Math.max(0, (params.gapMm as number) / 1000) : 0.005;
  const edgeMarginM = Number.isFinite(params.edgeMarginMm)
    ? Math.max(0, (params.edgeMarginMm as number) / 1000)
    : 0.01;
  const allowRotation = params.allowRotation ?? true;

  const usableWidthM = Math.max(0, sheetWidthM - 2 * edgeMarginM);
  const usableHeightM = Math.max(0, sheetHeightM - 2 * edgeMarginM);
  const printedAreaM2 = pieceWidthM * pieceHeightM * quantity;

  if (pieceWidthM <= 0 || pieceHeightM <= 0 || sheetWidthM <= 0 || sheetHeightM <= 0) {
    return {
      fitsOnSheet: false,
      exceedsSheetSize: false,
      rotated: false,
      sheetWidthM,
      sheetHeightM,
      usableWidthM,
      usableHeightM,
      gapM,
      edgeMarginM,
      itemW: pieceWidthM,
      itemH: pieceHeightM,
      cols: 0,
      rows: 0,
      piecesPerSheet: 0,
      sheetsNeeded: 0,
      fullSheetsAreaM2: 0,
      fractionalSheetAreaM2: 0,
      printedAreaM2: 0,
      wasteAreaM2: 0,
      wastePercent: 0,
      efficiencyPercent: 0,
    };
  }

  const evaluate = (itemW: number, itemH: number, rotated: boolean): SheetCandidate | null => {
    if (itemW <= 0 || itemH <= 0 || usableWidthM <= 0 || usableHeightM <= 0) return null;
    if (itemW > usableWidthM + EPSILON || itemH > usableHeightM + EPSILON) return null;

    const cols = Math.max(1, Math.floor((usableWidthM + gapM + EPSILON) / (itemW + gapM)));
    const rows = Math.max(1, Math.floor((usableHeightM + gapM + EPSILON) / (itemH + gapM)));
    return {
      rotated,
      itemW,
      itemH,
      cols,
      rows,
      piecesPerSheet: cols * rows,
    };
  };

  const candidates: SheetCandidate[] = [];
  const normal = evaluate(pieceWidthM, pieceHeightM, false);
  if (normal) candidates.push(normal);

  if (allowRotation && Math.abs(pieceWidthM - pieceHeightM) > EPSILON) {
    const rotated = evaluate(pieceHeightM, pieceWidthM, true);
    if (rotated) candidates.push(rotated);
  }

  if (candidates.length === 0) {
    return {
      fitsOnSheet: false,
      exceedsSheetSize: true,
      rotated: false,
      sheetWidthM,
      sheetHeightM,
      usableWidthM,
      usableHeightM,
      gapM,
      edgeMarginM,
      itemW: pieceWidthM,
      itemH: pieceHeightM,
      cols: 0,
      rows: 0,
      piecesPerSheet: 0,
      sheetsNeeded: 0,
      fullSheetsAreaM2: printedAreaM2,
      fractionalSheetAreaM2: printedAreaM2,
      printedAreaM2,
      wasteAreaM2: 0,
      wastePercent: 0,
      efficiencyPercent: 100,
    };
  }

  candidates.sort((a, b) => {
    const diff = b.piecesPerSheet - a.piecesPerSheet;
    if (diff !== 0) return diff;
    return a.rotated === b.rotated ? 0 : a.rotated ? 1 : -1;
  });

  const best = candidates[0];
  const singleSheetArea = sheetWidthM * sheetHeightM;
  const sheetsNeeded = Math.ceil(quantity / best.piecesPerSheet);
  const fullSheetsAreaM2 = Math.max(printedAreaM2, sheetsNeeded * singleSheetArea);
  const fractionalSheetAreaM2 = Math.max(printedAreaM2, (quantity / best.piecesPerSheet) * singleSheetArea);
  const wasteAreaM2 = Math.max(0, fullSheetsAreaM2 - printedAreaM2);
  const wastePercent = fullSheetsAreaM2 > 0 ? (wasteAreaM2 / fullSheetsAreaM2) * 100 : 0;
  const efficiencyPercent = fullSheetsAreaM2 > 0 ? (printedAreaM2 / fullSheetsAreaM2) * 100 : 0;

  return {
    fitsOnSheet: true,
    exceedsSheetSize: false,
    rotated: best.rotated,
    sheetWidthM,
    sheetHeightM,
    usableWidthM,
    usableHeightM,
    gapM,
    edgeMarginM,
    itemW: best.itemW,
    itemH: best.itemH,
    cols: best.cols,
    rows: best.rows,
    piecesPerSheet: best.piecesPerSheet,
    sheetsNeeded,
    fullSheetsAreaM2,
    fractionalSheetAreaM2,
    printedAreaM2,
    wasteAreaM2,
    wastePercent,
    efficiencyPercent,
  };
}
