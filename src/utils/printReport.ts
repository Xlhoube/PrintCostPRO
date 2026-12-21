import type {
  CompanyProfile,
  CurrencyCode,
  Language,
  QuoteCalculationResult,
  QuoteDraft,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import { UNITS } from '@/i18n/constants';
import { formatCurrency, getLocaleForLang } from '@/engine/numbers';
import { APP_VERSION } from '@/data/changelog';
import { buildApprovalActionUrl } from './share';

export type ReportType = 'client' | 'internal' | 'production';

export interface BuildReportHtmlParams {
  reportType: ReportType;
  draft: QuoteDraft;
  result: QuoteCalculationResult;
  companyProfile: CompanyProfile;
  lang: Language;
  currency: CurrencyCode;
  t: TranslatorFn;
  whiteLabelAllowed?: boolean;
  approvalUrl?: string | null;
}

const RASTER_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const INLINE_FALLBACK_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="52" height="52" fill="none">
  <rect width="64" height="64" rx="14" fill="#1E293B"/>
  <rect x="6" y="6" width="52" height="52" rx="10" fill="#2563EB"/>
  <path d="M18 22C18 19.8 19.8 18 22 18H42C44.2 18 46 19.8 46 22V28H18V22Z" fill="#FFFFFF"/>
  <rect x="14" y="26" width="36" height="14" rx="4" fill="#0F172A"/>
  <circle cx="43" cy="33" r="2.2" fill="#34D399"/>
  <rect x="20" y="34" width="24" height="15" rx="2.5" fill="#FFFFFF"/>
  <path d="M24 39H40M24 43H34" stroke="#2563EB" stroke-width="2.5" stroke-linecap="round"/>
</svg>`;

export function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getSafeRasterLogoUrl(rawUrl: string | undefined): string {
  const trimmed = (rawUrl ?? '').trim();
  if (RASTER_DATA_URL_RE.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && !/\.svg($|\?)/i.test(parsed.pathname)) {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function buildReportHtml({
  reportType,
  draft,
  result,
  companyProfile,
  lang,
  currency,
  t,
  whiteLabelAllowed = true,
  approvalUrl,
}: BuildReportHtmlParams): string {
  const isInternal = reportType === 'internal';
  const isProduction = reportType === 'production';
  const locale = getLocaleForLang(lang);
  const fmt = (val: number) => escapeHtml(formatCurrency(val, currency, lang));
  const safeLogo = getSafeRasterLogoUrl(companyProfile.logoDataUrl);
  const trimmedApproval = String(approvalUrl ?? '').trim();
  const safeApprovalUrl =
    reportType === 'client' && /^https?:\/\//i.test(trimmedApproval) ? trimmedApproval : '';

  const companyName = companyProfile.name.trim() || 'PrintCost Pro';
  const issueDate = new Date().toLocaleDateString(locale);
  const validUntilText = draft.validUntil
    ? new Date(`${draft.validUntil}T00:00:00`).toLocaleDateString(locale)
    : '-';

  const companyDetailsParts = isProduction
    ? []
    : [
        companyProfile.taxId ? `${t('company_tax_id_label')}: ${companyProfile.taxId}` : '',
        companyProfile.address,
        companyProfile.email,
        companyProfile.phone,
        companyProfile.iban ? `IBAN: ${companyProfile.iban}` : '',
      ]
        .map((s) => s.trim())
        .filter(Boolean);

  const clientDetailsParts = isProduction
    ? []
    : [
        draft.clientTaxId ? `${t('client_tax_id')}: ${draft.clientTaxId}` : '',
        draft.clientEmail,
        draft.clientPhone,
      ]
        .map((s) => s.trim())
        .filter(Boolean);

  const docBadgeText = isProduction
    ? t('pdf_production_title')
    : isInternal
    ? t('pdf_internal_title')
    : t('pdf_quote_title');

  const badgeBg = isProduction ? '#dcfce7' : isInternal ? '#fef3c7' : '#dbeafe';
  const badgeColor = isProduction ? '#166534' : isInternal ? '#b45309' : '#1d4ed8';

  const clientItemsRowsHtml = !isProduction
    ? result.items
        .map((item, index) => {
          const unitMeta = UNITS[item.unit] ?? UNITS.metric;
          const itemTitle = item.name.trim() || `${t('item_default_name')} #${index + 1}`;
          const dimsText =
            item.width > 0 && item.height > 0
              ? `${item.width} × ${item.height} ${unitMeta.defaultUnit} (${item.printedAreaM2.toFixed(2)} m²)`
              : '-';
          const doubleBadge = item.doubleSided
            ? ` <span class="badge-2sided">${escapeHtml(t('double_sided'))}</span>`
            : '';
          const safeArt = getSafeRasterLogoUrl(draft.items[index]?.artworkDataUrl);
          const thumbHtml = safeArt
            ? `<img src="${escapeHtml(safeArt)}" alt="${escapeHtml(itemTitle)}" style="width:40px;height:40px;object-fit:contain;border-radius:4px;border:1px solid #e2e8f0;background:#fff;flex-shrink:0;" />`
            : '';

          return `<tr>
            <td>
              <div style="display:flex;align-items:center;gap:10px;">
                ${thumbHtml}
                <div class="item-title">${escapeHtml(itemTitle)}${doubleBadge}</div>
              </div>
            </td>
            <td class="text-right muted">${escapeHtml(dimsText)}</td>
            <td class="text-right">${item.piecesSold} ${escapeHtml(t('pieces_short'))}</td>
            <td class="text-right num">${fmt(item.pricing.unitSalePrice)}</td>
            <td class="text-right num strong">${fmt(item.pricing.totalSalePrice)}</td>
          </tr>`;
        })
        .join('')
    : '';

  const productionItemsHtml = isProduction
    ? result.items
        .map((item, index) => {
          const unitMeta = UNITS[item.unit] ?? UNITS.metric;
          const itemTitle = item.name.trim() || `${t('item_default_name')} #${index + 1}`;
          const b = item.costs.breakdown;
          const dimsText =
            item.width > 0 && item.height > 0
              ? `${item.width} × ${item.height} ${unitMeta.defaultUnit} (${item.printedAreaM2.toFixed(2)} m²)`
              : '-';

          const specs: string[] = [];
          if (b.vinil) {
            const nest = b.vinil.nesting?.fitsOnRoll
              ? `${b.vinil.nesting.linearMeters.toFixed(2)} m (${b.vinil.nesting.piecesAcross}×${b.vinil.nesting.rows}, ${
                  b.vinil.nesting.rotated ? t('nesting_rotated_90') : t('nesting_normal_0')
                })`
              : `${b.vinil.billedAreaM2.toFixed(2)} m²`;
            specs.push(`<li><strong>${escapeHtml(t('vinyl'))}:</strong> ${escapeHtml(b.vinil.name)} — ${escapeHtml(nest)}</li>`);
          }
          if (b.sheet) {
            const nest = b.sheet.nesting?.fitsOnSheet
              ? `${b.sheet.nesting.sheetsNeeded} ${t('sheets_short')} (${b.sheet.nesting.piecesPerSheet}/${t('pieces_short')} ${t('sheets_short')}, ${
                  b.sheet.nesting.rotated ? t('nesting_rotated_90') : t('nesting_normal_0')
                })`
              : `${b.sheet.billedAreaM2.toFixed(2)} m²`;
            specs.push(`<li><strong>${escapeHtml(t('rigid_sheet'))}:</strong> ${escapeHtml(b.sheet.name)} — ${escapeHtml(nest)}</li>`);
          }
          if (b.lamination) {
            specs.push(`<li><strong>${escapeHtml(t('lamination'))}:</strong> ${escapeHtml(b.lamination.name)} (${escapeHtml(b.lamination.billedAreaM2.toFixed(2))} m²)</li>`);
          }
          if (b.machine) {
            const totalMin = Math.round(b.machine.totalHours * 60);
            specs.push(`<li><strong>${escapeHtml(t('machine_select'))}:</strong> ${escapeHtml(b.machine.name)} (~${escapeHtml(totalMin)} min)</li>`);
          }
          if (b.cutter) {
            const cutMin = Math.round(b.cutter.totalHours * 60);
            specs.push(`<li><strong>${escapeHtml(t('cutter_select_label'))}:</strong> ${escapeHtml(b.cutter.name)} (~${escapeHtml(cutMin)} min)</li>`);
          }
          if (b.ink) {
            specs.push(`<li><strong>${escapeHtml(t('ink'))}:</strong> ${escapeHtml(b.ink.name)} (~${escapeHtml(b.ink.totalMl.toFixed(1))} ml)</li>`);
          }
          for (const fin of b.finishings) {
            specs.push(
              `<li><strong>${escapeHtml(t('finishing_label'))}:</strong> ${escapeHtml(fin.name)} (${escapeHtml(
                Number(fin.computedUnits.toFixed(2))
              )} ${escapeHtml(fin.unitLabel)})</li>`
            );
          }
          for (const ex of b.extras) {
            specs.push(`<li><strong>${escapeHtml(t('extra'))}:</strong> ${escapeHtml(ex.name)} (${escapeHtml(ex.totalQty)} ${escapeHtml(t('units_short'))})</li>`);
          }
          if (b.packaging) {
            specs.push(`<li><strong>${escapeHtml(t('packaging_label'))}:</strong> ${escapeHtml(b.packaging.name)} (${escapeHtml(b.packaging.totalQty)} ${escapeHtml(t('units_short'))})</li>`);
          }
          if (b.shipping) {
            specs.push(`<li><strong>${escapeHtml(t('shipping_label'))}:</strong> ${escapeHtml(b.shipping.name)}</li>`);
          }

          const safeArt = getSafeRasterLogoUrl(draft.items[index]?.artworkDataUrl);
          const prodThumbHtml = safeArt
            ? `<img src="${escapeHtml(safeArt)}" alt="${escapeHtml(itemTitle)}" style="width:72px;height:72px;object-fit:contain;border-radius:6px;border:1px solid #e2e8f0;background:#fff;flex-shrink:0;" />`
            : '';

          return `<div class="internal-item-card">
            <div class="internal-item-header">
              <span>#${index + 1} ${escapeHtml(itemTitle)} ${
            item.doubleSided ? `• ${escapeHtml(t('double_sided'))}` : ''
          }</span>
              <span>${escapeHtml(dimsText)} • <strong>${item.piecesSold} ${escapeHtml(t('pieces_short'))}</strong></span>
            </div>
            <div style="padding: 10px 14px; display: flex; align-items: flex-start; gap: 14px;">
              ${prodThumbHtml}
              <div style="flex: 1; min-width: 0;">
                ${
                  specs.length > 0
                    ? `<ul style="margin: 0; padding-left: 18px; line-height: 1.65;">${specs.join('')}</ul>`
                    : `<p class="muted small" style="margin: 0;">${escapeHtml(t('add_materials_prompt'))}</p>`
                }
              </div>
            </div>
          </div>`;
        })
        .join('')
    : '';

  const internalBreakdownHtml = isInternal
    ? result.items
        .map((item, index) => {
          const b = item.costs.breakdown;
          const itemTitle = item.name.trim() || `${t('item_default_name')} #${index + 1}`;
          const rows: string[] = [];

          if (b.vinil && item.costs.vinil > 0) {
            const nestingInfo = b.vinil.nesting?.fitsOnRoll
              ? ` • ${b.vinil.nesting.linearMeters.toFixed(2)}m (${t('nesting_waste')}: ${b.vinil.nesting.wastePercent.toFixed(1)}%)`
              : '';
            const disc = b.vinil.discount ? ` <span class="badge-disc">(-${escapeHtml(b.vinil.discount)}%)</span>` : '';
            rows.push(`<tr>
              <td>${escapeHtml(t('vinyl'))}: ${escapeHtml(b.vinil.name)}</td>
              <td class="text-right">${escapeHtml(b.vinil.billedAreaM2.toFixed(2))} m²${escapeHtml(nestingInfo)}</td>
              <td class="text-right num">${fmt(b.vinil.pricePerM2)}/m²</td>
              <td class="text-right num strong">${fmt(item.costs.vinil)}${disc}</td>
            </tr>`);
          }

          if (b.sheet && item.costs.sheet > 0) {
            const nestInfo = b.sheet.nesting?.fitsOnSheet
              ? ` • ${b.sheet.nesting.sheetsNeeded} ${t('sheets_short')} (${t('nesting_waste')}: ${b.sheet.nesting.wastePercent.toFixed(1)}%)`
              : '';
            const disc = b.sheet.discount ? ` <span class="badge-disc">(-${escapeHtml(b.sheet.discount)}%)</span>` : '';
            rows.push(`<tr>
              <td>${escapeHtml(t('rigid_sheet'))}: ${escapeHtml(b.sheet.name)}</td>
              <td class="text-right">${escapeHtml(b.sheet.billedAreaM2.toFixed(2))} m²${escapeHtml(nestInfo)}</td>
              <td class="text-right num">${fmt(b.sheet.pricePerM2)}/m²</td>
              <td class="text-right num strong">${fmt(item.costs.sheet)}${disc}</td>
            </tr>`);
          }

          if (b.lamination && item.costs.lamination > 0) {
            const disc = b.lamination.discount ? ` <span class="badge-disc">(-${escapeHtml(b.lamination.discount)}%)</span>` : '';
            rows.push(`<tr>
              <td>${escapeHtml(t('lamination'))}: ${escapeHtml(b.lamination.name)}</td>
              <td class="text-right">${escapeHtml(b.lamination.billedAreaM2.toFixed(2))} m²</td>
              <td class="text-right num">${fmt(b.lamination.pricePerM2)}/m²</td>
              <td class="text-right num strong">${fmt(item.costs.lamination)}${disc}</td>
            </tr>`);
          }

          if (b.ink && item.costs.ink > 0) {
            const disc = b.ink.discount ? ` <span class="badge-disc">(-${escapeHtml(b.ink.discount)}%)</span>` : '';
            rows.push(`<tr>
              <td>${escapeHtml(t('ink'))}: ${escapeHtml(b.ink.name)}</td>
              <td class="text-right">${escapeHtml(b.ink.totalMl.toFixed(1))} ml</td>
              <td class="text-right num">${fmt(b.ink.pricePerMl)}/ml</td>
              <td class="text-right num strong">${fmt(item.costs.ink)}${disc}</td>
            </tr>`);
          }

          for (const fin of b.finishings) {
            const disc = fin.discount ? ` <span class="badge-disc">(-${escapeHtml(fin.discount)}%)</span>` : '';
            rows.push(`<tr>
              <td>${escapeHtml(t('finishing_label'))}: ${escapeHtml(fin.name)}</td>
              <td class="text-right">${escapeHtml(fin.computedUnits.toFixed(2))} ${escapeHtml(fin.unitLabel)}</td>
              <td class="text-right num">${fmt(fin.unitPrice)}</td>
              <td class="text-right num strong">${fmt(fin.totalCost)}${disc}</td>
            </tr>`);
          }

          for (const extra of b.extras) {
            const disc = extra.discount ? ` <span class="badge-disc">(-${escapeHtml(extra.discount)}%)</span>` : '';
            const modeLabel = extra.mode === 'per_job' ? t('billing_per_job') : t('billing_per_unit');
            rows.push(`<tr>
              <td>${escapeHtml(t('extra'))}: ${escapeHtml(extra.name)}</td>
              <td class="text-right">${escapeHtml(extra.totalQty)} (${escapeHtml(modeLabel)})</td>
              <td class="text-right num">${fmt(extra.pricePerUnit)}</td>
              <td class="text-right num strong">${fmt(extra.totalCost)}${disc}</td>
            </tr>`);
          }

          if (b.machine && b.machine.totalCost > 0) {
            rows.push(`<tr>
              <td>${escapeHtml(t('machine_cost_label'))}: ${escapeHtml(b.machine.name)}</td>
              <td class="text-right">${escapeHtml((b.machine.totalHours * 60).toFixed(0))} min</td>
              <td class="text-right num">${fmt(b.machine.hourlyCost)}/h</td>
              <td class="text-right num strong">${fmt(b.machine.totalCost)}</td>
            </tr>`);
          }

          if (b.cutter && b.cutter.totalCost > 0) {
            rows.push(`<tr>
              <td>${escapeHtml(t('cutter_select_label'))}: ${escapeHtml(b.cutter.name)}</td>
              <td class="text-right">${escapeHtml((b.cutter.totalHours * 60).toFixed(0))} min</td>
              <td class="text-right num">${fmt(b.cutter.hourlyCost)}/h</td>
              <td class="text-right num strong">${fmt(b.cutter.totalCost)}</td>
            </tr>`);
          }

          if (b.labor && item.costs.labor > 0) {
            const modeLabel = b.labor.mode === 'per_job' ? t('billing_per_job') : t('billing_per_unit');
            rows.push(`<tr>
              <td>${escapeHtml(t('labor_label'))}</td>
              <td class="text-right">${escapeHtml(b.labor.totalMinutes)} min (${escapeHtml(modeLabel)})</td>
              <td class="text-right num">${fmt(b.labor.ratePerHour)}/h</td>
              <td class="text-right num strong">${fmt(item.costs.labor)}</td>
            </tr>`);
          }

          if (b.shipping && item.costs.shipping > 0) {
            const modeLabel = b.shipping.mode === 'per_job' ? t('billing_per_job') : t('billing_per_unit');
            rows.push(`<tr>
              <td>${escapeHtml(t('shipping_label'))}: ${escapeHtml(b.shipping.name)}</td>
              <td class="text-right">${escapeHtml(b.shipping.multiplier)}x (${escapeHtml(modeLabel)})</td>
              <td class="text-right num">${fmt(b.shipping.unitPrice)}</td>
              <td class="text-right num strong">${fmt(item.costs.shipping)}</td>
            </tr>`);
          }

          if (b.packaging && item.costs.packaging > 0) {
            const disc = b.packaging.discount ? ` <span class="badge-disc">(-${escapeHtml(b.packaging.discount)}%)</span>` : '';
            const modeLabel = b.packaging.mode === 'per_job' ? t('billing_per_job') : t('billing_per_unit');
            rows.push(`<tr>
              <td>${escapeHtml(t('packaging_label'))}: ${escapeHtml(b.packaging.name)}</td>
              <td class="text-right">${escapeHtml(b.packaging.totalQty)} (${escapeHtml(modeLabel)})</td>
              <td class="text-right num">${fmt(b.packaging.pricePerUnit)}</td>
              <td class="text-right num strong">${fmt(item.costs.packaging)}${disc}</td>
            </tr>`);
          }

          if (item.costs.overhead > 0) {
            rows.push(`<tr>
              <td>${escapeHtml(t('overhead_label'))}</td>
              <td class="text-right">${escapeHtml(b.overheadPercent.toFixed(1))}%</td>
              <td class="text-right num">-</td>
              <td class="text-right num strong">${fmt(item.costs.overhead)}</td>
            </tr>`);
          }

          const profitClass = item.pricing.totalProfit >= 0 ? 'text-profit-pos' : 'text-profit-neg';

          return `<div class="internal-item-card">
            <div class="internal-item-header">
              <span>#${index + 1} ${escapeHtml(itemTitle)} (${item.piecesSold} ${escapeHtml(t('pieces_short'))})</span>
              <span>${escapeHtml(t('cost_label'))}: <strong>${fmt(item.costs.total)}</strong> • ${escapeHtml(t('profit_label'))}: <strong class="${profitClass}">${fmt(item.pricing.totalProfit)}</strong> (${escapeHtml(item.pricing.margin.toFixed(1))}%)</span>
            </div>
            ${
              rows.length > 0
                ? `<table class="subtable">
                    <thead>
                      <tr>
                        <th>${escapeHtml(t('material_column'))}</th>
                        <th class="text-right">${escapeHtml(t('consumption_column'))}</th>
                        <th class="text-right">${escapeHtml(t('pdf_unit_cost_col'))}</th>
                        <th class="text-right">${escapeHtml(t('total_column'))}</th>
                      </tr>
                    </thead>
                    <tbody>${rows.join('')}</tbody>
                  </table>`
                : `<p class="muted small">${escapeHtml(t('add_materials_prompt'))}</p>`
            }
          </div>`;
        })
        .join('')
    : '';

  const totalProfitClass = result.totalProfit >= 0 ? 'text-profit-pos' : 'text-profit-neg';
  const clientTermsCombined = [draft.clientNotes.trim(), companyProfile.defaultTerms.trim()]
    .filter(Boolean)
    .join('\n\n');

  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(docBadgeText)} - ${escapeHtml(draft.quoteNumber)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 13px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      max-width: 182mm;
      margin: 0 auto;
      padding: 6mm 0;
      display: flex;
      flex-direction: column;
      min-height: 268mm;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      border-bottom: 2px solid #2563eb;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .brand { display: flex; align-items: flex-start; gap: 14px; }
    .brand-logo { max-height: 64px; max-width: 180px; object-fit: contain; border-radius: 6px; }
    .company-name { font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 4px 0; }
    .doc-badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: ${badgeColor};
      background: ${badgeBg};
      padding: 3px 8px;
      border-radius: 4px;
      margin-bottom: 6px;
    }
    .company-meta { font-size: 11px; color: #475569; line-height: 1.45; }
    .meta-box { text-align: right; font-size: 12px; min-width: 180px; }
    .meta-box .ref { font-size: 16px; font-weight: 800; color: #0f172a; }
    .client-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      gap: 16px;
    }
    .section-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
      margin-bottom: 4px;
    }
    .client-title { font-size: 16px; font-weight: 700; color: #0f172a; }
    .muted { color: #64748b; }
    .small { font-size: 11px; }
    .strong { font-weight: 700; }
    .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .text-right { text-align: right; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    th {
      background: #f1f5f9;
      color: #334155;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 9px 10px;
      text-align: left;
      border-bottom: 2px solid #cbd5e1;
    }
    td { padding: 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    .item-title { font-weight: 600; color: #0f172a; }
    .badge-2sided {
      display: inline-block;
      font-size: 10px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 4px;
      background: #e0e7ff;
      color: #3730a3;
      margin-left: 6px;
    }
    .internal-section { margin-top: 8px; margin-bottom: 20px; }
    .internal-section h3 {
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #1e293b;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 6px;
      margin: 0 0 12px 0;
    }
    .internal-item-card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      margin-bottom: 12px;
      overflow: hidden;
      page-break-inside: avoid;
    }
    .internal-item-header {
      background: #f8fafc;
      padding: 8px 12px;
      font-size: 12px;
      font-weight: 600;
      display: flex;
      justify-content: space-between;
      border-bottom: 1px solid #e2e8f0;
    }
    .subtable { margin-bottom: 0; font-size: 11.5px; }
    .subtable th { padding: 6px 10px; font-size: 10px; }
    .subtable td { padding: 6px 10px; }
    .badge-disc { color: #059669; font-weight: 700; font-size: 10px; margin-left: 4px; }
    .text-profit-pos { color: #059669; }
    .text-profit-neg { color: #dc2626; }
    .totals-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-top: 8px;
      page-break-inside: avoid;
    }
    .total-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; background: #ffffff; }
    .total-box.highlight { background: #eff6ff; border-color: #93c5fd; }
    .total-box .val { font-size: 18px; font-weight: 800; margin-top: 2px; }
    .internal-profit-bar {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 12px;
      padding: 12px 14px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      page-break-inside: avoid;
    }
    .checklist-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
      margin-top: 10px;
      font-size: 12px;
    }
    .checklist-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #f8fafc;
    }
    .checkbox-box {
      width: 14px;
      height: 14px;
      border: 1.5px solid #475569;
      border-radius: 3px;
      display: inline-block;
    }
    .notes-box {
      margin-top: 16px;
      padding: 12px 14px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      background: #f8fafc;
      white-space: pre-wrap;
      font-size: 12px;
      page-break-inside: avoid;
    }
    .notes-box.internal { background: #fffbeb; border-color: #fde68a; }
    .spacer { flex: 1; }
    .footer {
      margin-top: 24px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
      text-align: center;
      font-size: 11px;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <div class="page">
    <header class="header">
      <div class="brand">
        ${safeLogo ? `<img src="${escapeHtml(safeLogo)}" alt="Logo" class="brand-logo" />` : INLINE_FALLBACK_LOGO_SVG}
        <div>
          <div class="doc-badge">${escapeHtml(docBadgeText)}</div>
          <h1 class="company-name">${escapeHtml(companyName)}</h1>
          ${
            companyDetailsParts.length > 0
              ? `<div class="company-meta">${companyDetailsParts.map(escapeHtml).join(' • ')}</div>`
              : ''
          }
        </div>
      </div>
      <div class="meta-box">
        <div class="section-label">${escapeHtml(t('pdf_quote_ref'))}</div>
        <div class="ref">${escapeHtml(draft.quoteNumber)}</div>
        <div class="small muted" style="margin-top: 6px;">${escapeHtml(t('pdf_issue_date'))}: <strong>${escapeHtml(issueDate)}</strong></div>
        <div class="small muted">${escapeHtml(t('pdf_valid_until'))}: <strong>${escapeHtml(validUntilText)}</strong></div>
      </div>
    </header>

    <section class="client-card">
      <div>
        <div class="section-label">${escapeHtml(t('pdf_billed_to'))}</div>
        <div class="client-title">${escapeHtml(draft.clientName.trim() || '-')}</div>
        ${
          clientDetailsParts.length > 0
            ? `<div class="small muted" style="margin-top: 4px;">${clientDetailsParts.map(escapeHtml).join(' • ')}</div>`
            : ''
        }
      </div>
      <div class="text-right">
        <div class="section-label">${escapeHtml(t('total_printed_area'))}</div>
        <div class="strong">${escapeHtml(result.totalPrintedAreaM2.toFixed(2))} m²</div>
        <div class="small muted">${result.totalPieces} ${escapeHtml(t('pieces_short'))}</div>
      </div>
    </section>

    ${
      isProduction
        ? `<section class="internal-section">
            ${productionItemsHtml}
            <div style="margin-top: 16px;">
              <div class="section-label">${escapeHtml(t('pdf_checklist_title'))}</div>
              <div class="checklist-grid">
                <div class="checklist-item"><span class="checkbox-box"></span><span>${escapeHtml(t('check_print'))}</span></div>
                <div class="checklist-item"><span class="checkbox-box"></span><span>${escapeHtml(t('check_lamination'))}</span></div>
                <div class="checklist-item"><span class="checkbox-box"></span><span>${escapeHtml(t('check_finishing'))}</span></div>
                <div class="checklist-item"><span class="checkbox-box"></span><span>${escapeHtml(t('check_qc'))}</span></div>
                <div class="checklist-item"><span class="checkbox-box"></span><span>${escapeHtml(t('check_shipping'))}</span></div>
              </div>
            </div>
          </section>`
        : `<table>
            <thead>
              <tr>
                <th>${escapeHtml(t('pdf_item_col'))}</th>
                <th class="text-right">${escapeHtml(t('pdf_dims_col'))}</th>
                <th class="text-right">${escapeHtml(t('pdf_qty_col'))}</th>
                <th class="text-right">${escapeHtml(t('pdf_unit_price_col'))}</th>
                <th class="text-right">${escapeHtml(t('pdf_subtotal_col'))}</th>
              </tr>
            </thead>
            <tbody>
              ${clientItemsRowsHtml}
            </tbody>
          </table>`
    }

    ${
      isInternal
        ? `<section class="internal-section">
            <h3>${escapeHtml(t('pdf_technical_breakdown'))}</h3>
            ${internalBreakdownHtml}
          </section>`
        : ''
    }

    <div class="spacer"></div>

    ${
      isInternal
        ? `<section class="internal-profit-bar">
            <div>
              <div class="section-label">${escapeHtml(t('total_cost'))}</div>
              <div class="strong num text-profit-neg" style="font-size: 16px;">-${fmt(result.totalCost)}</div>
            </div>
            <div>
              <div class="section-label">${escapeHtml(t('net_profit'))}</div>
              <div class="strong num ${totalProfitClass}" style="font-size: 16px;">${fmt(result.totalProfit)}</div>
            </div>
            <div class="text-right">
              <div class="section-label">${escapeHtml(t('real_margin'))}</div>
              <div class="strong num ${totalProfitClass}" style="font-size: 16px;">${escapeHtml(result.margin.toFixed(1))}%</div>
            </div>
          </section>`
        : ''
    }

    ${
      !isProduction
        ? `${
            result.clientDiscountAmount > 0
              ? `<div style="text-align: right; font-size: 12px; color: #059669; font-weight: 600; margin-bottom: 6px;">
                  ${escapeHtml(t('gross_subtotal'))}: ${fmt(result.grossSalePrice)} • ${escapeHtml(t('client_discount_applied'))} (-${escapeHtml(result.clientDiscountPct.toFixed(1))}%): -${fmt(result.clientDiscountAmount)}
                </div>`
              : ''
          }
          <section class="totals-grid">
            <div class="total-box">
              <div class="section-label">${escapeHtml(t('subtotal_ex_tax'))}</div>
              <div class="val num">${fmt(result.totalSalePrice)}</div>
            </div>
            <div class="total-box">
              <div class="section-label">${escapeHtml(t('tax_amount'))} (${escapeHtml(result.taxRate.toFixed(1))}%)</div>
              <div class="val num">${fmt(result.taxAmount)}</div>
            </div>
            <div class="total-box highlight">
              <div class="section-label" style="color: #1d4ed8;">${escapeHtml(t('final_price_inc_tax'))}</div>
              <div class="val num" style="color: #1d4ed8;">${fmt(result.totalPriceWithTax)}</div>
            </div>
          </section>`
        : ''
    }

    ${
      !isProduction && clientTermsCombined
        ? `<div class="notes-box">
            <div class="section-label">${escapeHtml(t('pdf_terms_title'))}</div>
            <div>${escapeHtml(clientTermsCombined)}</div>
          </div>`
        : ''
    }

    ${
      safeApprovalUrl
        ? (() => {
            const approveUrl = buildApprovalActionUrl(safeApprovalUrl, 'approve');
            const rejectUrl = buildApprovalActionUrl(safeApprovalUrl, 'reject');
            if (!approveUrl || !rejectUrl) return '';
            return `<div class="notes-box" style="background: #ecfdf5; border: 1px solid #10b981;">
            <div class="section-label" style="color: #047857;">${escapeHtml(t('pdf_online_approval_title'))}</div>
            <div style="margin-bottom: 10px;">${escapeHtml(t('pdf_online_approval_hint'))}</div>
            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
              <a href="${escapeHtml(approveUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 8px 20px; border-radius: 6px; background: #059669; color: #ffffff; font-weight: 700; font-size: 13px; text-decoration: none;">${escapeHtml(t('pdf_approval_btn_approve'))}</a>
              <a href="${escapeHtml(rejectUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 8px 20px; border-radius: 6px; background: #e11d48; color: #ffffff; font-weight: 700; font-size: 13px; text-decoration: none;">${escapeHtml(t('pdf_approval_btn_reject'))}</a>
            </div>
          </div>`;
          })()
        : ''
    }

    ${
      (isInternal || isProduction) && draft.internalNotes.trim()
        ? `<div class="notes-box internal">
            <div class="section-label" style="color: #92400e;">${escapeHtml(t('pdf_internal_notes_title'))}</div>
            <div>${escapeHtml(draft.internalNotes.trim())}</div>
          </div>`
        : ''
    }

    <footer class="footer">
      ${
        !whiteLabelAllowed && reportType === 'client'
          ? escapeHtml(t('pdf_free_watermark'))
          : safeLogo && companyProfile.name.trim()
          ? escapeHtml(companyProfile.name.trim())
          : `${escapeHtml(t('pdf_generated_by'))} v${escapeHtml(APP_VERSION)}`
      }
    </footer>
  </div>
</body>
</html>`;
}

export function openPrintReport(params: BuildReportHtmlParams): { ok: true } | { ok: false; error: 'popup_blocked' } {
  const html = buildReportHtml(params);
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    if (typeof document !== 'undefined' && document.body) {
      try {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.style.opacity = '0';
        iframe.style.pointerEvents = 'none';
        iframe.setAttribute('aria-hidden', 'true');
        document.body.appendChild(iframe);

        const cleanup = () => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        };

        let iframePrinted = false;
        const triggerIframePrint = () => {
          if (iframePrinted) return;
          iframePrinted = true;
          try {
            const win = iframe.contentWindow;
            if (win) {
              win.addEventListener('afterprint', cleanup, { once: true });
              win.focus();
              win.print();
            }
          } catch {
            // ignore print errors on detached iframe
          } finally {
            setTimeout(cleanup, 60_000);
          }
        };

        iframe.onload = () => {
          setTimeout(triggerIframePrint, 120);
        };

        const frameDoc = iframe.contentDocument;
        if (frameDoc) {
          frameDoc.open();
          frameDoc.write(html);
          frameDoc.close();
        } else {
          iframe.srcdoc = html;
        }

        setTimeout(triggerIframePrint, 1000);
        return { ok: true };
      } catch {
        return { ok: false, error: 'popup_blocked' };
      }
    }
    return { ok: false, error: 'popup_blocked' };
  }

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      printWindow.focus();
      printWindow.print();
    } catch {
      // Window may have been closed by user
    }
  };

  printWindow.onload = () => {
    setTimeout(triggerPrint, 120);
  };
  setTimeout(triggerPrint, 1000);

  return { ok: true };
}
