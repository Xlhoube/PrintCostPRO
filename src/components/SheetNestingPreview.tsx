import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import type { Language, SheetNestingResult } from '@/types';
import type { TranslatorFn } from '@/i18n';
import { getLocaleForLang } from '@/engine/numbers';

interface SheetNestingPreviewProps {
  nesting: SheetNestingResult;
  piecesSold: number;
  materialName: string;
  artworkDataUrl?: string;
  quoteItems?: Array<{ id: string; label: string }>;
  activeItemId?: string;
  onSelectItem?: (id: string) => void;
  lang?: Language;
  t: TranslatorFn;
}

export const SheetNestingPreview: React.FC<SheetNestingPreviewProps> = ({
  nesting,
  piecesSold,
  materialName,
  artworkDataUrl,
  quoteItems,
  activeItemId,
  onSelectItem,
  lang = 'pt',
  t,
}) => {
  const fmtDec = (val: number, digits = 2) =>
    new Intl.NumberFormat(getLocaleForLang(lang), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(val);
  if (nesting.sheetWidthM <= 0 || nesting.sheetHeightM <= 0) return null;

  if (nesting.exceedsSheetSize) {
    return (
      <div className="mt-3 p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-xs flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
        <span className="font-medium leading-relaxed">
          {t('sheet_exceeds_warning', {
            w: nesting.itemW.toFixed(2),
            h: nesting.itemH.toFixed(2),
            u: nesting.usableWidthM.toFixed(2),
            v: nesting.usableHeightM.toFixed(2),
          })}
        </span>
      </div>
    );
  }

  if (!nesting.fitsOnSheet) return null;

  const svgWidth = 420;
  const svgHeight = 170;
  const pad = 14;
  const availW = svgWidth - pad * 2;
  const availH = svgHeight - pad * 2;
  const scale = Math.min(availW / nesting.sheetWidthM, availH / nesting.sheetHeightM);
  const drawW = Math.max(40, nesting.sheetWidthM * scale);
  const drawH = Math.max(40, nesting.sheetHeightM * scale);
  const offsetX = (svgWidth - drawW) / 2;
  const offsetY = (svgHeight - drawH) / 2;
  const marginPx = nesting.edgeMarginM * scale;

  const firstSheetPieces = Math.min(piecesSold, nesting.piecesPerSheet);
  const cells: React.ReactNode[] = [];
  let count = 0;
  for (let r = 0; r < nesting.rows; r++) {
    for (let c = 0; c < nesting.cols; c++) {
      if (count >= firstSheetPieces) break;
      const x = offsetX + marginPx + c * (nesting.itemW + nesting.gapM) * scale;
      const y = offsetY + marginPx + r * (nesting.itemH + nesting.gapM) * scale;
      const w = Math.max(4, nesting.itemW * scale);
      const h = Math.max(4, nesting.itemH * scale);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const clipId = `sheet-piece-clip-${r}-${c}`;
      const imgW = nesting.rotated ? h : w;
      const imgH = nesting.rotated ? w : h;

      cells.push(
        <g key={`${r}-${c}`}>
          {artworkDataUrl && w >= 10 && h >= 10 ? (
            <>
              <defs>
                <clipPath id={clipId}>
                  <rect x={x} y={y} width={w} height={h} rx={2} />
                </clipPath>
              </defs>
              <rect x={x} y={y} width={w} height={h} rx={2} fill="#ffffff" />
              <image
                href={artworkDataUrl}
                x={cx - imgW / 2}
                y={cy - imgH / 2}
                width={imgW}
                height={imgH}
                preserveAspectRatio="xMidYMid slice"
                transform={nesting.rotated ? `rotate(90 ${cx} ${cy})` : undefined}
                clipPath={`url(#${clipId})`}
              />
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={2}
                fill="none"
                stroke="#6d28d9"
                strokeWidth={1}
              />
            </>
          ) : (
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx={2}
              fill="#8b5cf6"
              fillOpacity={0.82}
              stroke="#6d28d9"
              strokeWidth={1}
            />
          )}
        </g>
      );
      count++;
    }
  }

  return (
    <div className="mt-4 p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-tertiary)]/50 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
          <span>{t('sheet_nesting_title')}</span>
          <span className="font-normal text-[var(--text-muted)]">({materialName})</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {quoteItems && quoteItems.length > 1 && onSelectItem && (
            <select
              value={activeItemId ?? quoteItems[0].id}
              onChange={(e) => onSelectItem(e.target.value)}
              aria-label={t('quote_items_title')}
              className="h-7 pl-2 pr-6 text-xs bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg cursor-pointer max-w-[180px]"
            >
              {quoteItems.map((qi, i) => (
                <option key={qi.id} value={qi.id}>
                  #{i + 1} {qi.label}
                </option>
              ))}
            </select>
          )}
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              nesting.rotated
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-purple-500/15 text-purple-600 dark:text-purple-400'
            }`}
          >
            {nesting.rotated && <RotateCw className="w-3 h-3" />}
            {nesting.rotated ? t('nesting_rotated_90') : t('nesting_normal_0')}
          </span>
        </div>
      </div>

      <div className="w-full overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-2">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-40" role="img" aria-label={t('sheet_nesting_title')}>
          <rect
            x={offsetX}
            y={offsetY}
            width={drawW}
            height={drawH}
            rx={4}
            fill="currentColor"
            className="text-slate-200 dark:text-slate-800"
            stroke="#94a3b8"
            strokeDasharray="4 3"
          />
          {marginPx > 1 && (
            <rect
              x={offsetX + marginPx}
              y={offsetY + marginPx}
              width={Math.max(0, drawW - marginPx * 2)}
              height={Math.max(0, drawH - marginPx * 2)}
              fill="none"
              stroke="#f59e0b"
              strokeWidth={0.8}
              strokeDasharray="3 3"
            />
          )}
          {cells}
        </svg>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('pieces_per_sheet')}</div>
          <div className="font-bold text-[var(--text-primary)] tabular-nums">
            {nesting.piecesPerSheet} ({nesting.cols} × {nesting.rows})
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('sheets_needed')}</div>
          <div className="font-bold text-[var(--text-primary)] tabular-nums">{nesting.sheetsNeeded}</div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('nesting_efficiency')}</div>
          <div className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {fmtDec(nesting.efficiencyPercent, 1)}%
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('nesting_waste')}</div>
          <div className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {fmtDec(nesting.wastePercent, 1)}% ({fmtDec(nesting.wasteAreaM2, 2)} m²)
          </div>
        </div>
      </div>
    </div>
  );
};
