import type {
  BusinessSettings,
  ExtraBreakdownItem,
  FinishingBreakdownItem,
  LineItemCalculation,
  LineItemInput,
  LogisticsCatalog,
  MachineProfile,
  MaterialsCatalog,
  NestingResult,
  QuoteCalculationResult,
  QuoteDraft,
  RigidSheetMaterial,
  RollMaterial,
  SheetNestingResult,
  UnitKey,
} from '@/types';
import { UNITS } from '@/i18n/constants';
import { calculateRollNesting, calculateSheetNesting } from './nesting';
import { createId, getDiscountedPrice, parseNonNegative, parsePositiveInt } from './numbers';

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  overheadPercent: 0,
  minimumOrderPrice: 0,
  defaultLaborRate: 30,
  defaultTaxRate: 23,
};

export function createDefaultLineItem(unit: UnitKey = 'cm', name = ''): LineItemInput {
  return {
    id: createId('item'),
    name,
    width: '',
    height: '',
    unit,
    piecesSold: '1',
    substrateType: 'roll',
    vinilId: '',
    sheetId: '',
    sheetBillingMode: 'full_sheet',
    laminationId: '',
    rollMode: 'roll_nesting',
    rollGapMm: '5',
    rollMarginMm: '10',
    allowRotation: true,
    extraWastePct: '0',
    doubleSided: false,
    machineId: '',
    inkId: '',
    inkMode: 'ml_per_m2',
    inkValue: '12',
    finishings: [],
    extras: [{ materialId: '', qty: '1', mode: 'per_unit' }],
    laborTime: '',
    laborRate: '',
    laborMode: 'per_job',
    shippingId: '',
    shippingMode: 'per_job',
    packagingId: '',
    packagingQty: '1',
    packagingMode: 'per_job',
    salePrice: '',
    unitSalePrice: '',
    priceSource: 'total',
    desiredMargin: '40',
  };
}

export function createEmptyQuoteDraft(
  quoteNumber: string,
  unit: UnitKey = 'cm',
  defaultTaxRate = '23'
): QuoteDraft {
  const validDate = new Date();
  validDate.setDate(validDate.getDate() + 15);
  return {
    id: null,
    quoteNumber,
    clientId: null,
    clientName: '',
    clientEmail: '',
    clientPhone: '',
    clientTaxId: '',
    clientDiscountPct: '0',
    status: 'draft',
    validUntil: validDate.toISOString().slice(0, 10),
    taxRate: defaultTaxRate,
    clientNotes: '',
    internalNotes: '',
    items: [createDefaultLineItem(unit)],
  };
}

function computeRollMaterialCost(
  material: RollMaterial | undefined,
  item: LineItemInput,
  widthM: number,
  heightM: number,
  piecesSold: number,
  printedAreaM2: number,
  extraWasteFactor: number,
  areaMultiplier = 1
): {
  cost: number;
  pricePerM2: number;
  billedAreaM2: number;
  nesting: NestingResult | null;
} {
  if (!material) {
    return { cost: 0, pricePerM2: 0, billedAreaM2: 0, nesting: null };
  }

  const discountedPrice = getDiscountedPrice(material.preco, material.discount);
  const rollAreaM2 = material.largura > 0 && material.comprimento > 0 ? material.largura * material.comprimento : 0;
  const pricePerM2 = rollAreaM2 > 0 ? discountedPrice / rollAreaM2 : 0;

  let nesting: NestingResult | null = null;
  let baseAreaM2 = printedAreaM2;

  if (item.rollMode === 'roll_nesting') {
    nesting = calculateRollNesting({
      pieceWidthM: widthM,
      pieceHeightM: heightM,
      quantity: piecesSold,
      rollWidthM: material.largura,
      gapMm: parseNonNegative(item.rollGapMm),
      sideMarginMm: parseNonNegative(item.rollMarginMm),
      allowRotation: item.allowRotation,
    });
    baseAreaM2 = nesting.consumedRollAreaM2;
  }

  const billedAreaM2 = baseAreaM2 * areaMultiplier * extraWasteFactor;
  const cost = billedAreaM2 * pricePerM2;

  return {
    cost,
    pricePerM2,
    billedAreaM2,
    nesting,
  };
}

function computeSheetMaterialCost(
  material: RigidSheetMaterial | undefined,
  item: LineItemInput,
  widthM: number,
  heightM: number,
  piecesSold: number,
  printedAreaM2: number,
  extraWasteFactor: number
): {
  cost: number;
  pricePerM2: number;
  billedAreaM2: number;
  nesting: SheetNestingResult | null;
} {
  if (!material) {
    return { cost: 0, pricePerM2: 0, billedAreaM2: 0, nesting: null };
  }

  const discountedPrice = getDiscountedPrice(material.preco, material.discount);
  const sheetAreaM2 = material.largura > 0 && material.comprimento > 0 ? material.largura * material.comprimento : 0;
  const pricePerM2 = sheetAreaM2 > 0 ? discountedPrice / sheetAreaM2 : 0;

  const nesting = calculateSheetNesting({
    pieceWidthM: widthM,
    pieceHeightM: heightM,
    quantity: piecesSold,
    sheetWidthM: material.largura,
    sheetHeightM: material.comprimento,
    gapMm: parseNonNegative(item.rollGapMm),
    edgeMarginMm: parseNonNegative(item.rollMarginMm),
    allowRotation: item.allowRotation,
  });

  let baseAreaM2 = printedAreaM2;
  if (item.sheetBillingMode === 'full_sheet') {
    baseAreaM2 = nesting.fullSheetsAreaM2;
  } else if (item.sheetBillingMode === 'fractional_sheet') {
    baseAreaM2 = nesting.fractionalSheetAreaM2;
  }

  const billedAreaM2 = baseAreaM2 * extraWasteFactor;
  const cost = billedAreaM2 * pricePerM2;

  return {
    cost,
    pricePerM2,
    billedAreaM2,
    nesting,
  };
}

export function calculateLineItem(
  item: LineItemInput,
  materials: MaterialsCatalog,
  logistics: LogisticsCatalog,
  machines: MachineProfile[] = [],
  businessSettings: BusinessSettings = DEFAULT_BUSINESS_SETTINGS
): LineItemCalculation {
  const unitConfig = UNITS[item.unit] ?? UNITS.metric;
  const width = parseNonNegative(item.width);
  const height = parseNonNegative(item.height);
  const piecesSold = parsePositiveInt(item.piecesSold, 1);

  const widthM = width * unitConfig.conversion;
  const heightM = height * unitConfig.conversion;
  const printedAreaM2 = widthM * heightM * piecesSold;

  const extraWastePct = Math.min(500, parseNonNegative(item.extraWastePct));
  const extraWasteFactor = 1 + extraWastePct / 100;
  const substrateType = item.substrateType === 'sheet' ? 'sheet' : 'roll';
  const doubleSided = Boolean(item.doubleSided);
  const facesMultiplier = doubleSided ? 2 : 1;

  const vinilMat =
    substrateType === 'roll' ? materials.vinil.find((m) => m.id === item.vinilId) : undefined;
  const vinilCalc = computeRollMaterialCost(
    vinilMat,
    item,
    widthM,
    heightM,
    piecesSold,
    printedAreaM2,
    extraWasteFactor,
    1
  );

  const chapasList = materials.chapas ?? [];
  const sheetMat =
    substrateType === 'sheet' ? chapasList.find((m) => m.id === item.sheetId) : undefined;
  const sheetCalc = computeSheetMaterialCost(
    sheetMat,
    item,
    widthM,
    heightM,
    piecesSold,
    printedAreaM2,
    extraWasteFactor
  );

  const lamMat = materials.laminacao.find((m) => m.id === item.laminationId);
  const lamCalc = computeRollMaterialCost(
    lamMat,
    item,
    widthM,
    heightM,
    piecesSold,
    printedAreaM2,
    extraWasteFactor,
    facesMultiplier
  );

  const machineMat = machines.find((m) => m.id === item.machineId);
  const selectedMachineMode = machineMat?.printModes?.find((pm) => pm.id === item.machineModeId);
  const machineInkMlPerM2 = selectedMachineMode?.inkMlPerM2 ?? machineMat?.defaultInkMlPerM2;

  const inkMat = materials.tinta.find((m) => m.id === item.inkId);
  const inkRawValue = parseNonNegative(item.inkValue);
  const standardInkMl =
    item.inkMode === 'machine'
      ? printedAreaM2 *
        facesMultiplier *
        (machineInkMlPerM2 !== undefined && machineInkMlPerM2 > 0 ? machineInkMlPerM2 : inkRawValue)
      : item.inkMode === 'ml_per_m2'
      ? printedAreaM2 * facesMultiplier * inkRawValue
      : inkRawValue;

  const validStandardChannels = (machineMat?.inkChannels ?? []).filter(
    (ch) => !ch.isSpecial && ch.volumeMl > 0 && ch.price >= 0
  );
  const validSpecialChannels = (machineMat?.inkChannels ?? []).filter(
    (ch) => Boolean(ch.isSpecial) && ch.volumeMl > 0 && ch.price >= 0
  );
  const hasStandardChannels = validStandardChannels.length > 0;

  const hasMachineCartridge = Boolean(
    machineMat &&
      machineMat.cartridgePrice !== undefined &&
      machineMat.cartridgePrice > 0 &&
      machineMat.cartridgeVolumeMl !== undefined &&
      machineMat.cartridgeVolumeMl > 0
  );
  const discountedInkPrice = inkMat ? getDiscountedPrice(inkMat.preco, inkMat.discount) : 0;
  const usingMachineInkSource = item.inkMode === 'machine' || !inkMat;
  const pricePerMl =
    hasStandardChannels && usingMachineInkSource
      ? validStandardChannels.reduce((acc, ch) => acc + ch.price / ch.volumeMl, 0) /
        validStandardChannels.length
      : hasMachineCartridge && machineMat && usingMachineInkSource
      ? machineMat.cartridgePrice! / machineMat.cartridgeVolumeMl!
      : inkMat && inkMat.ml > 0
      ? discountedInkPrice / inkMat.ml
      : 0;
  const hasStandardInk = Boolean(inkMat) || hasStandardChannels || hasMachineCartridge;
  const standardInkCost = hasStandardInk ? standardInkMl * pricePerMl : 0;

  let specialInkMl = 0;
  let specialInkCost = 0;
  const activeSpecialLabels: string[] = [];

  if (validSpecialChannels.length > 0 && item.specialInkSelections) {
    for (const ch of validSpecialChannels) {
      if (!Object.prototype.hasOwnProperty.call(item.specialInkSelections, ch.id)) continue;
      const rawStr = item.specialInkSelections[ch.id] ?? '';
      const rate =
        rawStr.trim() !== ''
          ? parseNonNegative(rawStr)
          : Math.max(0, ch.defaultMlPerM2 ?? 0);
      const chMl = printedAreaM2 * facesMultiplier * rate;
      const chCost = chMl * (ch.price / ch.volumeMl);
      specialInkMl += chMl;
      specialInkCost += chCost;
      if (ch.name.trim()) activeSpecialLabels.push(ch.name.trim());
    }
  } else {
    const hasMachineSpecialInk = Boolean(
      item.useSpecialInk &&
        machineMat &&
        machineMat.specialInkPrice !== undefined &&
        machineMat.specialInkPrice > 0 &&
        machineMat.specialInkVolumeMl !== undefined &&
        machineMat.specialInkVolumeMl > 0
    );
    const specialInkRate =
      hasMachineSpecialInk && machineMat
        ? item.specialInkMlPerM2?.trim()
          ? parseNonNegative(item.specialInkMlPerM2)
          : Math.max(0, machineMat.specialInkMlPerM2 ?? 0)
        : 0;
    specialInkMl = hasMachineSpecialInk ? printedAreaM2 * facesMultiplier * specialInkRate : 0;
    specialInkCost =
      hasMachineSpecialInk && machineMat
        ? specialInkMl * (machineMat.specialInkPrice! / machineMat.specialInkVolumeMl!)
        : 0;
    if (specialInkMl > 0 && machineMat?.specialInkLabel?.trim()) {
      activeSpecialLabels.push(machineMat.specialInkLabel.trim());
    }
  }

  const totalInkMl = (hasStandardInk ? standardInkMl : 0) + specialInkMl;
  const costInk = standardInkCost + specialInkCost;

  // Finishings
  const finishingsCatalog = materials.acabamentos ?? [];
  const finishingsBreakdown: FinishingBreakdownItem[] = [];
  const perimeterM = 2 * (widthM + heightM);
  const finishingsList = item.finishings ?? [];
  for (let finIdx = 0; finIdx < finishingsList.length; finIdx += 1) {
    const selectedFin = finishingsList[finIdx];
    const finOpt = finishingsCatalog.find((f) => f.id === selectedFin.finishingId);
    if (!finOpt) continue;
    const qtyFactor = selectedFin.qty.trim() === '' ? 1 : parseNonNegative(selectedFin.qty);
    if (qtyFactor <= 0) continue;

    const unitPrice = getDiscountedPrice(finOpt.preco, finOpt.discount);
    let computedUnits = 0;
    let unitLabel: 'm' | 'un' | 'm2' = 'un';

    switch (finOpt.mode) {
      case 'per_linear_meter':
        computedUnits = perimeterM * piecesSold * qtyFactor;
        unitLabel = 'm';
        break;
      case 'per_spacing_perimeter': {
        const spacingM = Math.max(0.05, (finOpt.spacingCm ?? 50) / 100);
        const perPieceCount = perimeterM > 0 ? Math.ceil((perimeterM - 1e-9) / spacingM) : 0;
        computedUnits = perPieceCount * piecesSold * qtyFactor;
        unitLabel = 'un';
        break;
      }
      case 'per_m2':
        computedUnits = printedAreaM2 * qtyFactor;
        unitLabel = 'm2';
        break;
      case 'per_unit':
      default:
        computedUnits = piecesSold * qtyFactor;
        unitLabel = 'un';
        break;
    }

    const totalCost = computedUnits * unitPrice;
    finishingsBreakdown.push({
      finishingId: finOpt.id,
      inputIndex: finIdx,
      name: finOpt.nome,
      mode: finOpt.mode,
      spacingCm: finOpt.spacingCm,
      computedUnits,
      unitLabel,
      unitPrice,
      discount: finOpt.discount,
      totalCost,
    });
  }
  const costFinishing = finishingsBreakdown.reduce((sum, f) => sum + f.totalCost, 0);

  // Extras
  const extrasBreakdown: ExtraBreakdownItem[] = [];
  for (const selectedExtra of item.extras) {
    const extraMat = materials.extras.find((m) => m.id === selectedExtra.materialId);
    const inputQty = parseNonNegative(selectedExtra.qty);
    if (!extraMat || inputQty <= 0) continue;

    const discountedExtraPrice = getDiscountedPrice(extraMat.preco, extraMat.discount);
    const pricePerUnit = extraMat.qtd > 0 ? discountedExtraPrice / extraMat.qtd : 0;
    const multiplier = selectedExtra.mode === 'per_unit' ? piecesSold : 1;
    const totalQty = inputQty * multiplier;
    const totalCost = totalQty * pricePerUnit;

    extrasBreakdown.push({
      materialId: extraMat.id,
      name: extraMat.nome,
      mode: selectedExtra.mode,
      unitInputQty: inputQty,
      totalQty,
      pricePerUnit,
      discount: extraMat.discount,
      totalCost,
    });
  }
  const costExtras = extrasBreakdown.reduce((sum, e) => sum + e.totalCost, 0);

  // Machine cost (Printer + Cutter/CNC)
  let costPrinter = 0;
  let machineBreakdown: LineItemCalculation['costs']['breakdown']['machine'] = null;
  if (machineMat) {
    const selectedMode = selectedMachineMode;
    const effectiveSpeed =
      selectedMode && selectedMode.speedM2PerHour > 0
        ? selectedMode.speedM2PerHour
        : machineMat.speedM2PerHour;
    const printHours =
      effectiveSpeed > 0
        ? (printedAreaM2 * facesMultiplier) / effectiveSpeed
        : 0;
    const setupHours = Math.max(0, machineMat.setupMinutes) / 60;
    const totalHours = printHours + setupHours;
    costPrinter = totalHours * Math.max(0, machineMat.hourlyCost);
    machineBreakdown = {
      machineId: machineMat.id,
      name: machineMat.nome,
      hourlyCost: Math.max(0, machineMat.hourlyCost),
      speedM2PerHour: effectiveSpeed,
      setupMinutes: Math.max(0, machineMat.setupMinutes),
      printHours,
      setupHours,
      totalHours,
      totalCost: costPrinter,
    };
  }

  const cutterMat = item.cutterMachineId
    ? machines.find((m) => m.id === item.cutterMachineId)
    : undefined;
  let costCutter = 0;
  let cutterBreakdown: LineItemCalculation['costs']['breakdown']['cutter'] = null;
  if (cutterMat) {
    const selectedCutterMode = cutterMat.printModes?.find((pm) => pm.id === item.cutterModeId);
    const effectiveCutterSpeed =
      selectedCutterMode && selectedCutterMode.speedM2PerHour > 0
        ? selectedCutterMode.speedM2PerHour
        : cutterMat.speedM2PerHour;
    const cutHours = effectiveCutterSpeed > 0 ? printedAreaM2 / effectiveCutterSpeed : 0;
    const cutterSetupHours = Math.max(0, cutterMat.setupMinutes) / 60;
    const cutterTotalHours = cutHours + cutterSetupHours;
    costCutter = cutterTotalHours * Math.max(0, cutterMat.hourlyCost);
    cutterBreakdown = {
      machineId: cutterMat.id,
      name: cutterMat.nome,
      hourlyCost: Math.max(0, cutterMat.hourlyCost),
      speedM2PerHour: effectiveCutterSpeed,
      setupMinutes: Math.max(0, cutterMat.setupMinutes),
      printHours: cutHours,
      setupHours: cutterSetupHours,
      totalHours: cutterTotalHours,
      totalCost: costCutter,
    };
  }

  const costMachine = costPrinter + costCutter;

  // Labor
  const laborTime = parseNonNegative(item.laborTime);
  const laborRate =
    item.laborRate.trim() !== ''
      ? parseNonNegative(item.laborRate)
      : Math.max(0, businessSettings.defaultLaborRate ?? 0);
  const laborMultiplier = item.laborMode === 'per_unit' ? piecesSold : 1;
  const totalLaborMinutes = laborTime * laborMultiplier;
  const costLabor = (totalLaborMinutes / 60) * laborRate;

  // Shipping
  const shippingMat = logistics.shipping.find((s) => s.id === item.shippingId);
  const shippingMultiplier = item.shippingMode === 'per_unit' ? piecesSold : 1;
  const costShipping = shippingMat ? Math.max(0, shippingMat.preco) * shippingMultiplier : 0;

  // Packaging
  const packagingMat = logistics.packaging.find((p) => p.id === item.packagingId);
  const packagingInputQty = parseNonNegative(item.packagingQty);
  const packagingMultiplier = item.packagingMode === 'per_unit' ? piecesSold : 1;
  const packagingTotalQty = packagingInputQty * packagingMultiplier;
  const discountedPackagingPrice = packagingMat ? getDiscountedPrice(packagingMat.preco, packagingMat.discount) : 0;
  const pricePerPackagingUnit =
    packagingMat && packagingMat.qtd > 0 ? discountedPackagingPrice / packagingMat.qtd : 0;
  const costPackaging = packagingMat && packagingTotalQty > 0 ? packagingTotalQty * pricePerPackagingUnit : 0;

  const directCost =
    vinilCalc.cost +
    sheetCalc.cost +
    lamCalc.cost +
    costInk +
    costFinishing +
    costExtras +
    costMachine +
    costLabor +
    costShipping +
    costPackaging;

  const overheadPercent = Math.max(0, Number.isFinite(businessSettings.overheadPercent) ? businessSettings.overheadPercent : 0);
  const costOverhead = directCost * (overheadPercent / 100);
  const totalCost = directCost + costOverhead;
  const costPerPiece = totalCost / piecesSold;

  const desiredMargin = parseNonNegative(item.desiredMargin);
  let suggestedTotalPrice = 0;
  let suggestedUnitPrice = 0;
  let marginError: 'margin_under_100' | null = null;

  if (desiredMargin >= 100) {
    marginError = 'margin_under_100';
  } else if (desiredMargin > 0 && totalCost > 0) {
    suggestedTotalPrice = totalCost / (1 - desiredMargin / 100);
    suggestedUnitPrice = suggestedTotalPrice / piecesSold;
  }

  let totalSalePrice = 0;
  let unitSalePrice = 0;
  if (item.priceSource === 'margin') {
    totalSalePrice = suggestedTotalPrice;
    unitSalePrice = suggestedUnitPrice;
  } else if (item.priceSource === 'unit') {
    unitSalePrice = parseNonNegative(item.unitSalePrice);
    totalSalePrice = unitSalePrice * piecesSold;
  } else {
    totalSalePrice = parseNonNegative(item.salePrice);
    unitSalePrice = totalSalePrice / piecesSold;
  }

  const totalProfit = totalSalePrice - totalCost;
  const unitProfit = totalProfit / piecesSold;
  const margin = totalSalePrice > 0 ? (totalProfit / totalSalePrice) * 100 : 0;

  const primaryBilledAreaM2 =
    substrateType === 'sheet' && sheetMat
      ? sheetCalc.billedAreaM2
      : vinilMat
      ? vinilCalc.billedAreaM2
      : lamMat
      ? lamCalc.billedAreaM2
      : printedAreaM2 * extraWasteFactor;

  return {
    itemId: item.id,
    name: item.name,
    width,
    height,
    unit: item.unit,
    widthM,
    heightM,
    piecesSold,
    substrateType,
    doubleSided,
    printedAreaM2,
    billedAreaM2: primaryBilledAreaM2,
    totalInkMl,
    costs: {
      vinil: vinilCalc.cost,
      sheet: sheetCalc.cost,
      lamination: lamCalc.cost,
      ink: costInk,
      finishing: costFinishing,
      extras: costExtras,
      machine: costMachine,
      labor: costLabor,
      shipping: costShipping,
      packaging: costPackaging,
      overhead: costOverhead,
      total: totalCost,
      costPerPiece,
      breakdown: {
        vinil: vinilMat
          ? {
              materialId: vinilMat.id,
              name: vinilMat.nome,
              rollWidthM: vinilMat.largura,
              rollLengthM: vinilMat.comprimento,
              pricePerM2: vinilCalc.pricePerM2,
              billedAreaM2: vinilCalc.billedAreaM2,
              discount: vinilMat.discount,
              nesting: vinilCalc.nesting,
            }
          : null,
        sheet: sheetMat
          ? {
              materialId: sheetMat.id,
              name: sheetMat.nome,
              sheetWidthM: sheetMat.largura,
              sheetHeightM: sheetMat.comprimento,
              espessuraMm: sheetMat.espessuraMm,
              billingMode: item.sheetBillingMode,
              pricePerM2: sheetCalc.pricePerM2,
              billedAreaM2: sheetCalc.billedAreaM2,
              discount: sheetMat.discount,
              nesting: sheetCalc.nesting,
            }
          : null,
        lamination: lamMat
          ? {
              materialId: lamMat.id,
              name: lamMat.nome,
              rollWidthM: lamMat.largura,
              rollLengthM: lamMat.comprimento,
              pricePerM2: lamCalc.pricePerM2,
              billedAreaM2: lamCalc.billedAreaM2,
              discount: lamMat.discount,
              nesting: lamCalc.nesting,
            }
          : null,
        ink:
          hasStandardInk || specialInkCost > 0
            ? {
                materialId: inkMat?.id ?? machineMat?.id ?? '',
                name: inkMat?.nome ?? machineMat?.nome ?? '',
                pricePerMl,
                totalMl: totalInkMl,
                mode: item.inkMode,
                discount:
                  (hasStandardChannels || hasMachineCartridge) && usingMachineInkSource
                    ? undefined
                    : inkMat?.discount,
                ...(hasStandardChannels && usingMachineInkSource
                  ? {
                      channelsSummary: validStandardChannels.map((c) => c.name).join(', '),
                    }
                  : {}),
                ...(specialInkMl > 0
                  ? {
                      specialInkLabel: activeSpecialLabels.length > 0 ? activeSpecialLabels.join(', ') : undefined,
                      specialInkMl,
                      specialInkCost,
                    }
                  : {}),
              }
            : null,
        finishings: finishingsBreakdown,
        extras: extrasBreakdown,
        machine: machineBreakdown,
        cutter: cutterBreakdown,
        shipping: shippingMat
          ? {
              materialId: shippingMat.id,
              name: shippingMat.nome,
              mode: item.shippingMode,
              unitPrice: Math.max(0, shippingMat.preco),
              multiplier: shippingMultiplier,
              totalCost: costShipping,
            }
          : null,
        packaging:
          packagingMat && packagingTotalQty > 0
            ? {
                materialId: packagingMat.id,
                name: packagingMat.nome,
                mode: item.packagingMode,
                unitInputQty: packagingInputQty,
                totalQty: packagingTotalQty,
                pricePerUnit: pricePerPackagingUnit,
                discount: packagingMat.discount,
                totalCost: costPackaging,
              }
            : null,
        labor:
          totalLaborMinutes > 0
            ? {
                mode: item.laborMode,
                inputMinutes: laborTime,
                totalMinutes: totalLaborMinutes,
                ratePerHour: laborRate,
                totalCost: costLabor,
              }
            : null,
        overheadPercent,
        doubleSided,
      },
    },
    pricing: {
      totalSalePrice,
      unitSalePrice,
      totalProfit,
      unitProfit,
      margin,
      desiredMargin,
      suggestedTotalPrice,
      suggestedUnitPrice,
      marginError,
    },
  };
}

export function calculateQuote(
  draft: QuoteDraft,
  materials: MaterialsCatalog,
  logistics: LogisticsCatalog,
  machines: MachineProfile[] = [],
  businessSettings: BusinessSettings = DEFAULT_BUSINESS_SETTINGS
): QuoteCalculationResult {
  const itemResults = draft.items.map((item) =>
    calculateLineItem(item, materials, logistics, machines, businessSettings)
  );

  const totalPieces = itemResults.reduce((acc, r) => acc + r.piecesSold, 0);
  const totalPrintedAreaM2 = itemResults.reduce((acc, r) => acc + r.printedAreaM2, 0);
  const totalBilledAreaM2 = itemResults.reduce((acc, r) => acc + r.billedAreaM2, 0);
  const totalInkMl = itemResults.reduce((acc, r) => acc + r.totalInkMl, 0);
  const totalMachineCost = itemResults.reduce((acc, r) => acc + r.costs.machine, 0);
  const totalOverhead = itemResults.reduce((acc, r) => acc + r.costs.overhead, 0);
  const totalCost = itemResults.reduce((acc, r) => acc + r.costs.total, 0);

  const grossSalePrice = itemResults.reduce((acc, r) => acc + r.pricing.totalSalePrice, 0);
  const clientDiscountPct = Math.min(100, parseNonNegative(draft.clientDiscountPct));
  const clientDiscountAmount = grossSalePrice * (clientDiscountPct / 100);
  const totalSalePrice = Math.max(0, grossSalePrice - clientDiscountAmount);

  const totalProfit = totalSalePrice - totalCost;
  const margin = totalSalePrice > 0 ? (totalProfit / totalSalePrice) * 100 : 0;

  const taxRate = Math.min(100, parseNonNegative(draft.taxRate));
  const taxAmount = totalSalePrice * (taxRate / 100);
  const totalPriceWithTax = totalSalePrice + taxAmount;

  const minimumOrderPrice = Math.max(0, Number.isFinite(businessSettings.minimumOrderPrice) ? businessSettings.minimumOrderPrice : 0);
  const belowMinimumOrder = minimumOrderPrice > 0 && totalSalePrice > 0 && totalSalePrice < minimumOrderPrice;

  const hasOversizedRollWarning = itemResults.some(
    (r) =>
      Boolean(r.costs.breakdown.vinil?.nesting?.exceedsRollWidth) ||
      Boolean(r.costs.breakdown.lamination?.nesting?.exceedsRollWidth)
  );
  const hasOversizedSheetWarning = itemResults.some((r) =>
    Boolean(r.costs.breakdown.sheet?.nesting?.exceedsSheetSize)
  );

  return {
    items: itemResults,
    totalPieces,
    totalPrintedAreaM2,
    totalBilledAreaM2,
    totalInkMl,
    totalMachineCost,
    totalOverhead,
    totalCost,
    grossSalePrice,
    clientDiscountPct,
    clientDiscountAmount,
    totalSalePrice,
    totalProfit,
    margin,
    taxRate,
    taxAmount,
    totalPriceWithTax,
    belowMinimumOrder,
    minimumOrderPrice,
    hasOversizedRollWarning,
    hasOversizedSheetWarning,
  };
}
