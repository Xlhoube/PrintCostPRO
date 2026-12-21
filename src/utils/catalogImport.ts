import type {
  FinishingCalcMode,
  FinishingOption,
  LiquidMaterial,
  MaterialType,
  MaterialsCatalog,
  RigidSheetMaterial,
  RollMaterial,
  UnitMaterial,
} from '@/types';
import { createId } from '@/engine/numbers';

export function detectCsvDelimiter(headerLine: string): ',' | ';' | '\t' {
  const semicolons = (headerLine.match(/;/g) || []).length;
  const tabs = (headerLine.match(/\t/g) || []).length;
  const commas = (headerLine.match(/,/g) || []).length;

  if (tabs >= semicolons && tabs > commas) return '\t';
  if (semicolons >= commas && semicolons > 0) return ';';
  return ',';
}

export function parseCsvRows(rawText: string): string[][] {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r\n|\n|\r/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];

  const delimiter = detectCsvDelimiter(lines[0]);
  const rows: string[][] = [];

  for (const line of lines) {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    rows.push(cells);
  }

  return rows;
}

function normalizeHeader(cell: string): string {
  return cell
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function parseLocalizedNumber(raw: string | undefined): number {
  if (!raw) return NaN;
  let cleaned = raw
    .trim()
    .replace(/[\s€$£%]/g, '')
    .replace(/R\$/gi, '')
    .replace(/[^0-9.,-]/g, '');

  if (!cleaned) return NaN;

  // Handle European "1.250,50" -> "1250.50" or simple "12,50" -> "12.50"
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    cleaned = cleaned.replace(',', '.');
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function findColIndex(headers: string[], aliases: string[]): number {
  return headers.findIndex((h) => aliases.includes(h));
}

function parseFinishingMode(raw: string | undefined): FinishingCalcMode {
  const norm = normalizeHeader(raw ?? '');
  if (norm.includes('spacing') || norm.includes('espacamento') || norm.includes('ilhos') || norm.includes('grommet')) {
    return 'per_spacing_perimeter';
  }
  if (norm === 'perm2' || norm === 'm2' || norm.includes('area')) {
    return 'per_m2';
  }
  if (norm === 'perunit' || norm === 'unit' || norm === 'unidade' || norm === 'un') {
    return 'per_unit';
  }
  return 'per_linear_meter';
}

export interface SupplierImportResult<K extends MaterialType> {
  items: MaterialsCatalog[K];
  skipped: number;
  totalRows: number;
}

export function parseSupplierCatalogCsv<K extends MaterialType>(
  rawText: string,
  category: K
): SupplierImportResult<K> {
  const rows = parseCsvRows(rawText);
  if (rows.length === 0) {
    return { items: [] as MaterialsCatalog[K], skipped: 0, totalRows: 0 };
  }

  const normHeaders = rows[0].map(normalizeHeader);
  const nameIdx = findColIndex(normHeaders, [
    'nome',
    'name',
    'material',
    'produto',
    'product',
    'descricao',
    'description',
    'designacao',
    'item',
  ]);
  const priceIdx = findColIndex(normHeaders, [
    'preco',
    'price',
    'custo',
    'cost',
    'valor',
    'pvp',
    'precorolo',
    'precochapa',
  ]);

  const hasHeader = nameIdx !== -1 || priceIdx !== -1;
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const colName = nameIdx !== -1 ? nameIdx : 0;
  const colWidth = findColIndex(normHeaders, ['largura', 'width', 'larguram', 'widthm', 'larg']);
  const colLength = findColIndex(normHeaders, [
    'comprimento',
    'length',
    'altura',
    'height',
    'comprimentom',
    'heightm',
    'comp',
  ]);
  const colThickness = findColIndex(normHeaders, ['espessuramm', 'espessura', 'thicknessmm', 'thickness', 'mm']);
  const colMl = findColIndex(normHeaders, ['ml', 'volume', 'volumeml', 'capacidade', 'capacity']);
  const colQty = findColIndex(normHeaders, ['qtd', 'qty', 'quantidade', 'quantity', 'pack', 'unidades', 'units']);
  const colMode = findColIndex(normHeaders, ['modo', 'mode', 'tipo', 'tipocalculo']);
  const colSpacing = findColIndex(normHeaders, ['espacamentocm', 'espacamento', 'spacingcm', 'spacing', 'passo']);
  const colPrice = priceIdx !== -1 ? priceIdx : category === 'vinil' || category === 'chapas' || category === 'laminacao' ? 3 : 2;
  const colDiscount = findColIndex(normHeaders, ['desconto', 'discount', 'descontopct', 'discountpct']);

  const parsedItems: Array<
    RollMaterial | RigidSheetMaterial | LiquidMaterial | FinishingOption | UnitMaterial
  > = [];
  let skipped = 0;

  for (const row of dataRows) {
    const nome = (row[colName] ?? '').trim();
    const preco = parseLocalizedNumber(row[colPrice]);
    if (!nome || !Number.isFinite(preco) || preco < 0) {
      skipped++;
      continue;
    }

    const rawDiscount = colDiscount !== -1 ? parseLocalizedNumber(row[colDiscount]) : NaN;
    const discount =
      Number.isFinite(rawDiscount) && rawDiscount > 0
        ? Math.min(100, rawDiscount)
        : undefined;

    if (category === 'vinil' || category === 'laminacao') {
      const largura = parseLocalizedNumber(row[colWidth !== -1 ? colWidth : 1]);
      const comprimento = parseLocalizedNumber(row[colLength !== -1 ? colLength : 2]);
      if (!Number.isFinite(largura) || largura <= 0 || !Number.isFinite(comprimento) || comprimento <= 0) {
        skipped++;
        continue;
      }
      parsedItems.push({
        id: createId(category === 'vinil' ? 'vin' : 'lam'),
        nome,
        largura,
        comprimento,
        preco,
        discount,
      } satisfies RollMaterial);
    } else if (category === 'chapas') {
      const largura = parseLocalizedNumber(row[colWidth !== -1 ? colWidth : 1]);
      const comprimento = parseLocalizedNumber(row[colLength !== -1 ? colLength : 2]);
      if (!Number.isFinite(largura) || largura <= 0 || !Number.isFinite(comprimento) || comprimento <= 0) {
        skipped++;
        continue;
      }
      const rawThick = colThickness !== -1 ? parseLocalizedNumber(row[colThickness]) : NaN;
      parsedItems.push({
        id: createId('sht'),
        nome,
        largura,
        comprimento,
        espessuraMm: Number.isFinite(rawThick) && rawThick > 0 ? rawThick : undefined,
        preco,
        discount,
      } satisfies RigidSheetMaterial);
    } else if (category === 'tinta') {
      const ml = parseLocalizedNumber(row[colMl !== -1 ? colMl : 1]);
      if (!Number.isFinite(ml) || ml <= 0) {
        skipped++;
        continue;
      }
      parsedItems.push({
        id: createId('ink'),
        nome,
        ml,
        preco,
        discount,
      } satisfies LiquidMaterial);
    } else if (category === 'acabamentos') {
      const mode = parseFinishingMode(colMode !== -1 ? row[colMode] : row[1]);
      const rawSpacing = colSpacing !== -1 ? parseLocalizedNumber(row[colSpacing]) : NaN;
      const spacingCm =
        mode === 'per_spacing_perimeter'
          ? Number.isFinite(rawSpacing) && rawSpacing > 0
            ? rawSpacing
            : 50
          : undefined;
      parsedItems.push({
        id: createId('fin'),
        nome,
        mode,
        preco,
        spacingCm,
        discount,
      } satisfies FinishingOption);
    } else {
      const hasQtyCol = colQty !== -1 || (!hasHeader && row.length >= 3);
      const rawQty = hasQtyCol
        ? parseLocalizedNumber(row[colQty !== -1 ? colQty : 1])
        : 1;
      const qtd = Math.floor(rawQty);
      if (!Number.isFinite(qtd) || qtd <= 0) {
        skipped++;
        continue;
      }
      parsedItems.push({
        id: createId('ext'),
        nome,
        qtd,
        preco,
        discount,
      } satisfies UnitMaterial);
    }
  }

  return {
    items: parsedItems as MaterialsCatalog[K],
    skipped,
    totalRows: dataRows.length,
  };
}

export function buildSupplierCsvTemplate(category: MaterialType): string {
  let lines: string[];
  switch (category) {
    case 'vinil':
      lines = [
        'nome;largura;comprimento;preco;desconto',
        'Vinil Polimérico Cast 1.37m;1.37;50;295.00;10',
        'Lona Frontlit 510g 1.60m;1.60;50;148.00;0',
      ];
      break;
    case 'chapas':
      lines = [
        'nome;largura;comprimento;espessura_mm;preco;desconto',
        'PVC Forex Branco 5mm;2.44;1.22;5;46.50;5',
        'Alumínio Dibond 3mm;3.05;1.50;3;118.00;0',
      ];
      break;
    case 'laminacao':
      lines = [
        'nome;largura;comprimento;preco;desconto',
        'Laminação Polimérica UV Mate;1.37;50;175.00;0',
      ];
      break;
    case 'tinta':
      lines = [
        'nome;ml;preco;desconto',
        'Tinta Eco-Solvente CMYK 1L;1000;89.00;0',
      ];
      break;
    case 'acabamentos':
      lines = [
        'nome;modo;espacamento_cm;preco;desconto',
        'Ilhoses Aço Inox (50cm);per_spacing_perimeter;50;0.35;0',
        'Bainha Reforçada / Soldada;per_linear_meter;;1.80;0',
      ];
      break;
    case 'extras':
    default:
      lines = [
        'nome;qtd;preco;desconto',
        'Caixa Fitas Dupla Face 3M (10 rolos);10;42.00;0',
      ];
      break;
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function downloadSupplierCsvTemplate(category: MaterialType): void {
  const csv = buildSupplierCsvTemplate(category);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `printcost_template_${category}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
