import type { SavedQuote } from '@/types';
import type { TranslatorFn } from '@/i18n';

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

function sanitizeFormulaText(value: string): string {
  if (!value) return '';
  return FORMULA_TRIGGER_RE.test(value) ? `'${value}` : value;
}

function escapeCsvCell(value: string): string {
  const escaped = value.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function formatCsvTextCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  return escapeCsvCell(sanitizeFormulaText(str));
}

export function formatCsvNumberCell(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toFixed(decimals);
}

export function buildQuotesCsv(quotes: SavedQuote[], t: TranslatorFn): string {
  const headers = [
    t('quote_number'),
    t('date_col'),
    t('quote_status'),
    t('client_name'),
    t('quote_items_title'),
    t('pieces_qty'),
    t('total_printed_area') + ' (m2)',
    t('ink_consumption') + ' (ml)',
    'Currency',
    t('total_cost'),
    t('subtotal_ex_tax'),
    t('net_profit'),
    t('real_margin') + ' (%)',
    t('tax_amount'),
    t('final_price_inc_tax'),
    t('client_notes'),
    t('internal_notes'),
  ].map((h) => formatCsvTextCell(h));

  const lines = [headers.join(',')];

  for (const quote of quotes) {
    const itemNames = quote.draft.items
      .map((item) => item.name.trim())
      .filter(Boolean)
      .join(' | ');

    const row = [
      formatCsvTextCell(quote.quoteNumber),
      formatCsvTextCell(quote.createdAt),
      formatCsvTextCell(t(`status_${quote.status}`)),
      formatCsvTextCell(quote.draft.clientName || '-'),
      formatCsvTextCell(itemNames || '-'),
      String(quote.snapshot.totalPieces),
      formatCsvNumberCell(quote.snapshot.totalPrintedAreaM2, 3),
      formatCsvNumberCell(quote.snapshot.totalInkMl, 1),
      formatCsvTextCell(quote.currency),
      formatCsvNumberCell(quote.snapshot.totalCost, 2),
      formatCsvNumberCell(quote.snapshot.totalSalePrice, 2),
      formatCsvNumberCell(quote.snapshot.totalProfit, 2),
      formatCsvNumberCell(quote.snapshot.margin, 1),
      formatCsvNumberCell(quote.snapshot.taxAmount, 2),
      formatCsvNumberCell(quote.snapshot.totalPriceWithTax, 2),
      formatCsvTextCell(quote.draft.clientNotes),
      formatCsvTextCell(quote.draft.internalNotes),
    ];

    lines.push(row.join(','));
  }

  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function downloadQuotesCsv(quotes: SavedQuote[], t: TranslatorFn): void {
  const csv = buildQuotesCsv(quotes, t);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `printcost_pro_quotes_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const BILLABLE_STATUSES = new Set(['approved', 'production', 'completed']);

export function buildAccountingInvoiceCsv(quotes: SavedQuote[], t: TranslatorFn): string {
  const billable = quotes.filter((q) => BILLABLE_STATUSES.has(q.status));

  const headers = [
    t('quote_number'),
    t('date_col'),
    t('quote_status'),
    t('client_name'),
    t('client_tax_id'),
    t('item_name'),
    t('pieces_qty'),
    t('unit_price'),
    t('client_discount_label'),
    t('subtotal_ex_tax'),
    t('tax_rate_pct'),
    t('tax_amount'),
    t('final_price_inc_tax'),
    'Currency',
  ].map((h) => formatCsvTextCell(h));

  const lines = [headers.join(',')];

  for (const quote of billable) {
    const discountPct = Number.isFinite(quote.snapshot.clientDiscountPct)
      ? quote.snapshot.clientDiscountPct
      : 0;
    const taxRate = Number.isFinite(quote.snapshot.taxRate) ? quote.snapshot.taxRate : 0;

    quote.snapshot.items.forEach((itemCalc, idx) => {
      const rawItem = quote.draft.items[idx];
      const lineNet = itemCalc.pricing.totalSalePrice * (1 - discountPct / 100);
      const lineTax = lineNet * (taxRate / 100);
      const lineGross = lineNet + lineTax;
      const effectiveUnitNet = itemCalc.piecesSold > 0 ? lineNet / itemCalc.piecesSold : 0;

      const row = [
        formatCsvTextCell(quote.quoteNumber),
        formatCsvTextCell(quote.createdAt),
        formatCsvTextCell(t(`status_${quote.status}`)),
        formatCsvTextCell(quote.draft.clientName || '-'),
        formatCsvTextCell(quote.draft.clientTaxId || '-'),
        formatCsvTextCell(itemCalc.name || rawItem?.name || `${t('item_default_name')} #${idx + 1}`),
        String(itemCalc.piecesSold),
        formatCsvNumberCell(effectiveUnitNet, 2),
        formatCsvNumberCell(discountPct, 1),
        formatCsvNumberCell(lineNet, 2),
        formatCsvNumberCell(taxRate, 1),
        formatCsvNumberCell(lineTax, 2),
        formatCsvNumberCell(lineGross, 2),
        formatCsvTextCell(quote.currency),
      ];

      lines.push(row.join(','));
    });
  }

  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function downloadAccountingInvoiceCsv(quotes: SavedQuote[], t: TranslatorFn): number {
  const billable = quotes.filter((q) => BILLABLE_STATUSES.has(q.status));
  if (billable.length === 0) return 0;

  const csv = buildAccountingInvoiceCsv(billable, t);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `printcost_pro_erp_billing_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return billable.length;
}
