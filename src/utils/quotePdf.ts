import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  CompanyProfile,
  CurrencyCode,
  Language,
  QuoteCalculationResult,
  QuoteDraft,
} from '@/types';
import type { TranslatorFn } from '@/i18n';
import { formatCurrency, getLocaleForLang } from '@/engine/numbers';
import { UNITS } from '@/i18n/constants';
import { getSafeRasterLogoUrl } from './printReport';
import { buildApprovalActionUrl } from './share';

export interface QuotePdfParams {
  draft: QuoteDraft;
  result: QuoteCalculationResult;
  companyProfile: CompanyProfile;
  lang: Language;
  currency: CurrencyCode;
  whiteLabelAllowed?: boolean;
  approvalUrl?: string | null;
  t: TranslatorFn;
}

interface JsPdfWithAutoTable {
  lastAutoTable?: { finalY?: number };
}

const safeTrim = (v?: string | null): string => String(v ?? '').trim();

/**
 * Normalizes text for jsPDF standard WinAnsi fonts (Helvetica), avoiding
 * garbled glyphs from Intl NBSP/NNBSP separators or unsupported arrows.
 */
export function sanitizePdfText(text: string): string {
  return String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/→/g, '->')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=');
}

export function buildQuotePdfFilename(quoteNumber: string, prefix = 'Orcamento'): string {
  const cleanedPrefix = safeTrim(prefix).replace(/[^\w.-]+/g, '') || 'Orcamento';
  const cleaned = safeTrim(quoteNumber || 'ORC')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${cleanedPrefix}_${cleaned || 'ORC'}.pdf`;
}

async function resolvePdfLogoDataUrl(safeLogo: string): Promise<string> {
  if (!safeLogo) return '';
  if (/^data:image\/(png|jpe?g);base64,/i.test(safeLogo)) {
    return safeLogo;
  }
  if (/^https:\/\//i.test(safeLogo) && typeof fetch === 'function' && typeof FileReader === 'function') {
    try {
      const res = await fetch(safeLogo);
      if (!res.ok) return '';
      const blob = await res.blob();
      const mime = (blob.type || '').toLowerCase();
      if (mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/jpg') {
        return '';
      }
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onerror = () => resolve('');
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.readAsDataURL(blob);
      });
      return /^data:image\/(png|jpe?g);base64,/i.test(dataUrl) ? dataUrl : '';
    } catch {
      return '';
    }
  }
  return '';
}

export async function buildClientQuotePdfBytes(params: QuotePdfParams): Promise<Uint8Array> {
  const { draft, result, companyProfile, lang, currency, whiteLabelAllowed = false, approvalUrl, t } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: false,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const locale = getLocaleForLang(lang);
  const fmt = (val: number) => sanitizePdfText(formatCurrency(val, currency, lang));

  const formatDate = (raw?: string | null): string => {
    const cleaned = safeTrim(raw);
    if (!cleaned) return '-';
    const parsed = new Date(cleaned);
    if (Number.isNaN(parsed.getTime())) return sanitizePdfText(cleaned);
    return sanitizePdfText(parsed.toLocaleDateString(locale));
  };

  const issueDate = sanitizePdfText(new Date().toLocaleDateString(locale));
  const validUntilText = formatDate(draft.validUntil);
  const companyName = sanitizePdfText(safeTrim(companyProfile.name) || 'PrintCost Pro');

  // --- Header Band ---
  let headerLeftX = margin;
  let cursorY = 15;
  const safeLogo = await resolvePdfLogoDataUrl(getSafeRasterLogoUrl(companyProfile.logoDataUrl));
  const rasterMatch = safeLogo.match(/^data:image\/(png|jpe?g);base64,/i);
  if (rasterMatch) {
    try {
      const format = rasterMatch[1].toLowerCase() === 'png' ? 'PNG' : 'JPEG';
      doc.addImage(safeLogo, format, margin, 14, 20, 14, undefined, 'FAST');
      headerLeftX = margin + 24;
    } catch {
      headerLeftX = margin;
    }
  }

  // Right Quote Metadata Card
  const metaCardWidth = 66;
  const metaCardX = pageWidth - margin - metaCardWidth;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(metaCardX, 13, metaCardWidth, 29, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText(t('pdf_quote_title')), metaCardX + 4, 19);

  doc.setFontSize(12);
  doc.setTextColor(37, 99, 235);
  doc.text(sanitizePdfText(safeTrim(draft.quoteNumber) || 'ORC'), metaCardX + 4, 25.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText(`${t('pdf_issue_date')}: ${issueDate}`), metaCardX + 4, 32);
  doc.text(sanitizePdfText(`${t('pdf_valid_until')}: ${validUntilText}`), metaCardX + 4, 37);

  // Left Company Info
  const maxCompanyWidth = metaCardX - headerLeftX - 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  const companyTitleLines = doc.splitTextToSize(companyName, Math.max(40, maxCompanyWidth));
  doc.text(companyTitleLines, headerLeftX, cursorY + 3);
  cursorY += 3 + companyTitleLines.length * 5.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const companyDetails: string[] = [];
  const compTaxId = safeTrim(companyProfile.taxId);
  if (compTaxId) {
    companyDetails.push(`${t('client_tax_id')}: ${compTaxId}`);
  }
  const contactParts = [safeTrim(companyProfile.email), safeTrim(companyProfile.phone)].filter(Boolean);
  if (contactParts.length > 0) {
    companyDetails.push(contactParts.join(' | '));
  }
  const compAddress = safeTrim(companyProfile.address);
  if (compAddress) {
    companyDetails.push(compAddress);
  }
  for (const line of companyDetails) {
    const wrapped = doc.splitTextToSize(sanitizePdfText(line), Math.max(40, maxCompanyWidth));
    doc.text(wrapped, headerLeftX, cursorY);
    cursorY += wrapped.length * 4;
  }

  cursorY = Math.max(cursorY + 4, 47);

  // --- Client Block ---
  const clientLines: string[] = [];
  const clientTaxId = safeTrim(draft.clientTaxId);
  if (clientTaxId) {
    clientLines.push(`${t('client_tax_id')}: ${clientTaxId}`);
  }
  const clientContacts = [safeTrim(draft.clientEmail), safeTrim(draft.clientPhone)].filter(Boolean);
  if (clientContacts.length > 0) {
    clientLines.push(clientContacts.join(' | '));
  }
  const clientBoxHeight = 14 + (clientLines.length > 0 ? clientLines.length * 4.2 : 0);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, cursorY, contentWidth, clientBoxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(sanitizePdfText(t('pdf_billed_to')).toUpperCase(), margin + 4, cursorY + 5);

  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(safeTrim(draft.clientName) || '-'), margin + 4, cursorY + 10.5);

  if (clientLines.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    clientLines.forEach((line, idx) => {
      doc.text(sanitizePdfText(line), margin + 4, cursorY + 15.2 + idx * 4.2);
    });
  }

  cursorY += clientBoxHeight + 7;

  // --- Line Items Table (Customer-facing prices ONLY, no costs/margins/internalNotes) ---
  const itemsList = Array.isArray(result.items) ? result.items : [];
  const draftItemsList = Array.isArray(draft.items) ? draft.items : [];

  const tableRows = itemsList.map((itemCalc, index) => {
    const rawItem = draftItemsList[index];
    const itemTitle =
      safeTrim(rawItem?.name) || safeTrim(itemCalc.name) || `${t('item_default_name')} #${index + 1}`;

    const specParts: string[] = [];
    const substrateName =
      itemCalc.costs?.breakdown?.vinil?.name || itemCalc.costs?.breakdown?.sheet?.name;
    if (safeTrim(substrateName)) {
      specParts.push(safeTrim(substrateName));
    }
    const lamName = itemCalc.costs?.breakdown?.lamination?.name;
    if (safeTrim(lamName)) {
      specParts.push(safeTrim(lamName));
    }
    const finishings = itemCalc.costs?.breakdown?.finishings ?? [];
    if (finishings.length > 0) {
      specParts.push(finishings.map((f) => safeTrim(f.name)).filter(Boolean).join(', '));
    }
    if (itemCalc.doubleSided) {
      specParts.push(t('double_sided'));
    }

    const descriptionCell = specParts.length > 0
      ? sanitizePdfText(`${itemTitle}\n${specParts.join(' | ')}`)
      : sanitizePdfText(itemTitle);

    const unitLabel = UNITS[itemCalc.unit]?.defaultUnit ?? itemCalc.unit;
    const dimsCell = sanitizePdfText(`${itemCalc.width} x ${itemCalc.height} ${unitLabel}`);
    const qtyCell = sanitizePdfText(String(itemCalc.piecesSold));
    const unitPriceCell = fmt(itemCalc.pricing.unitSalePrice);
    const subtotalCell = fmt(itemCalc.pricing.totalSalePrice);

    return [descriptionCell, dimsCell, qtyCell, unitPriceCell, subtotalCell];
  });

  let tableFinalY = cursorY;

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin, bottom: 22 },
    head: [
      [
        sanitizePdfText(t('pdf_item_col')),
        sanitizePdfText(t('pdf_dims_col')),
        sanitizePdfText(t('pdf_qty_col')),
        sanitizePdfText(t('pdf_unit_price_col')),
        sanitizePdfText(t('pdf_subtotal_col')),
      ],
    ],
    body: tableRows,
    theme: 'striped',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 3,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 41, 59],
      cellPadding: 3,
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 'auto', halign: 'left' },
      1: { cellWidth: 28, halign: 'right' },
      2: { cellWidth: 16, halign: 'right' },
      3: { cellWidth: 28, halign: 'right' },
      4: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index >= 1) {
        data.cell.styles.halign = 'right';
      }
    },
    didDrawPage: (data) => {
      if (data.cursor) {
        tableFinalY = data.cursor.y;
      }
    },
  });

  const lastTableY = (doc as unknown as JsPdfWithAutoTable).lastAutoTable?.finalY;
  cursorY = Math.max(tableFinalY, lastTableY ?? cursorY) + 7;

  // --- Totals Summary Card ---
  const summaryRows: Array<{ label: string; value: string; accent?: 'discount' }> = [];
  if (result.clientDiscountAmount > 0) {
    summaryRows.push({
      label: sanitizePdfText(t('gross_subtotal')),
      value: fmt(result.grossSalePrice),
    });
    summaryRows.push({
      label: sanitizePdfText(`${t('client_discount_applied')} (-${result.clientDiscountPct.toFixed(1)}%)`),
      value: `-${fmt(result.clientDiscountAmount)}`,
      accent: 'discount',
    });
  }
  summaryRows.push({
    label: sanitizePdfText(t('subtotal_ex_tax')),
    value: fmt(result.totalSalePrice),
  });
  if (result.taxRate > 0 || result.taxAmount > 0) {
    summaryRows.push({
      label: sanitizePdfText(`${t('tax_amount')} (${result.taxRate.toFixed(1)}%)`),
      value: fmt(result.taxAmount),
    });
  }

  const totalBlockHeight = summaryRows.length * 6.5 + 15;
  if (cursorY + totalBlockHeight > pageHeight - 24) {
    doc.addPage();
    cursorY = 18;
  }

  const totalsWidth = 86;
  const totalsX = pageWidth - margin - totalsWidth;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(totalsX, cursorY, totalsWidth, totalBlockHeight, 2, 2, 'FD');

  let rowY = cursorY + 6;
  for (const row of summaryRows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(row.accent === 'discount' ? 5 : 71, row.accent === 'discount' ? 150 : 85, row.accent === 'discount' ? 105 : 105);
    doc.text(row.label, totalsX + 4, rowY);

    doc.setFont('helvetica', 'bold');
    doc.text(row.value, totalsX + totalsWidth - 4, rowY, { align: 'right' });
    rowY += 6.5;
  }

  const finalBarY = cursorY + summaryRows.length * 6.5 + 2.5;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(totalsX + 2, finalBarY, totalsWidth - 4, 10.5, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizePdfText(t('final_price_inc_tax')), totalsX + 5, finalBarY + 6.8);
  doc.text(fmt(result.totalPriceWithTax), totalsX + totalsWidth - 5, finalBarY + 6.8, { align: 'right' });

  cursorY += totalBlockHeight + 8;

  // --- Client Notes, Terms & IBAN (NEVER draft.internalNotes) ---
  const notesParagraphs: string[] = [];
  const clientNotes = safeTrim(draft.clientNotes);
  if (clientNotes) {
    notesParagraphs.push(sanitizePdfText(clientNotes));
  }
  const defaultTerms = safeTrim(companyProfile.defaultTerms);
  if (defaultTerms) {
    notesParagraphs.push(sanitizePdfText(defaultTerms));
  }
  const iban = safeTrim(companyProfile.iban);
  if (iban) {
    notesParagraphs.push(sanitizePdfText(`IBAN: ${iban}`));
  }

  if (notesParagraphs.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const wrappedParagraphs = notesParagraphs.flatMap((paragraph) =>
      doc.splitTextToSize(paragraph, contentWidth - 8)
    );
    const neededHeight = 12 + wrappedParagraphs.length * 4.2;

    if (cursorY + neededHeight > pageHeight - 22) {
      doc.addPage();
      cursorY = 18;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, cursorY, contentWidth, neededHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(t('pdf_terms_title')).toUpperCase(), margin + 4, cursorY + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(wrappedParagraphs, margin + 4, cursorY + 10.5);
    cursorY += neededHeight + 6;
  }

  // --- Cloud Pro: Online Approval Buttons (no raw URL text printed) ---
  const cleanApprovalUrl = safeTrim(approvalUrl ?? '');
  const approveUrl = buildApprovalActionUrl(cleanApprovalUrl, 'approve');
  const rejectUrl = buildApprovalActionUrl(cleanApprovalUrl, 'reject');
  if (approveUrl && rejectUrl) {
    const boxHeight = 25;

    if (cursorY + boxHeight > pageHeight - 22) {
      doc.addPage();
      cursorY = 18;
    }

    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(16, 185, 129);
    doc.roundedRect(margin, cursorY, contentWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(4, 120, 87);
    doc.text(sanitizePdfText(t('pdf_online_approval_title')).toUpperCase(), margin + 4, cursorY + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(sanitizePdfText(t('pdf_online_approval_hint')), margin + 4, cursorY + 10);

    const btnW = 42;
    const btnH = 8.5;
    const btnGap = 5;
    const btnY = cursorY + 13;
    const approveX = margin + 4;
    const rejectX = approveX + btnW + btnGap;

    const approveLabel = sanitizePdfText(t('pdf_approval_btn_approve'));
    const rejectLabel = sanitizePdfText(t('pdf_approval_btn_reject'));

    // Approve button (emerald)
    doc.setFillColor(5, 150, 105);
    doc.roundedRect(approveX, btnY, btnW, btnH, 1.8, 1.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(approveLabel, approveX + btnW / 2, btnY + 5.6, { align: 'center' });
    doc.link(approveX, btnY, btnW, btnH, { url: approveUrl });

    // Reject button (rose)
    doc.setFillColor(225, 29, 72);
    doc.roundedRect(rejectX, btnY, btnW, btnH, 1.8, 1.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(rejectLabel, rejectX + btnW / 2, btnY + 5.6, { align: 'center' });
    doc.link(rejectX, btnY, btnW, btnH, { url: rejectUrl });

    cursorY += boxHeight + 6;
  }

  // --- Page Footers ---
  const pageCount = doc.getNumberOfPages();
  const footerText = whiteLabelAllowed
    ? sanitizePdfText(safeTrim(companyProfile.name) || t('pdf_generated_by'))
    : sanitizePdfText(t('pdf_free_watermark'));

  for (let p = 1; p <= pageCount; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(footerText, margin, pageHeight - 10);
    doc.text(`${p} / ${pageCount}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
  }

  const arrayBuffer = doc.output('arraybuffer');
  return new Uint8Array(arrayBuffer);
}

export async function generateClientQuotePdfFile(params: QuotePdfParams): Promise<File> {
  const bytes = await buildClientQuotePdfBytes(params);
  const filename = buildQuotePdfFilename(params.draft.quoteNumber);
  const blobPart = new Uint8Array(bytes);
  return new File([blobPart], filename, { type: 'application/pdf' });
}
