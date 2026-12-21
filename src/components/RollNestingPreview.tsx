import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import type { Language, NestingResult } from '@/types';
import type { TranslatorFn } from '@/i18n';
import { getLocaleForLang } from '@/engine/numbers';

interface RollNestingPreviewProps {
  nesting: NestingResult;
  piecesSold: number;
  materialName: string;
  artworkDataUrl?: string;
  quoteItems?: Array<{ id: string; label: string }>;
  activeItemId?: string;
  onSelectItem?: (id: string) => void;
  lang?: Language;
  t: TranslatorFn;
}

export const RollNestingPreview: React.FC<RollNestingPreviewProps> = ({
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
  const fmtDec = (val: number) =>
    new Intl.NumberFormat(getLocaleForLang(lang), {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(val);
  if (nesting.rollWidthM <= 0) return null;

  if (nesting.exceedsRollWidth) {
    return (
      <div className="mt-3 p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 text-xs flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
        <span className="font-medium leading-relaxed">
          {t('nesting_exceeds_warning', {
            w: nesting.itemAcrossM.toFixed(2),
            h: nesting.itemAlongM.toFixed(2),
            u: nesting.usableWidthM.toFixed(2),
          })}
        </span>
      </div>
    );
  }

  if (!nesting.fitsOnRoll) return null;

  // Render an intuitive horizontal roll schematic (roll width on Y axis, linear length on X axis)
  const MAX_VIS_ROWS = 5;
  const visibleRows = Math.min(nesting.rows, MAX_VIS_ROWS);
  const svgWidth = 440;
  const svgHeight = 178;
  const padLeft = 58;
  const padRight = 14;
  const padTop = 10;
  const padBottom = 28;
  const rollDrawH = svgHeight - padTop - padBottom;
  const scaleY = rollDrawH / nesting.rollWidthM;
  const marginPx = nesting.sideMarginM * scaleY;

  const shownLinearLengthM =
    visibleRows * nesting.itemAlongM + Math.max(0, visibleRows - 1) * nesting.gapM;
  const maxDrawW = svgWidth - padLeft - padRight;
  const scaleX = Math.min(scaleY, maxDrawW / Math.max(shownLinearLengthM, 0.01));
  const rollDrawW = Math.max(80, Math.min(maxDrawW, shownLinearLengthM * scaleX));

  const usedAcrossM =
    nesting.piecesAcross * nesting.itemAcrossM + Math.max(0, nesting.piecesAcross - 1) * nesting.gapM;
  const unusedWidthM = Math.max(0, nesting.usableWidthM - usedAcrossM);
  const usedAcrossPx = usedAcrossM * scaleY;
  const unusedPx = unusedWidthM * scaleY;

  const cells: React.ReactNode[] = [];
  let renderedCount = 0;
  for (let r = 0; r < visibleRows; r++) {
    for (let c = 0; c < nesting.piecesAcross; c++) {
      if (renderedCount >= piecesSold) break;
      const x = padLeft + r * (nesting.itemAlongM + nesting.gapM) * scaleX;
      const y = padTop + marginPx + c * (nesting.itemAcrossM + nesting.gapM) * scaleY;
      const w = Math.max(4, nesting.itemAlongM * scaleX);
      const h = Math.max(4, nesting.itemAcrossM * scaleY);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const iconScale = Math.min(1.2, Math.max(0.55, Math.min(w, h) / 26));
      const clipId = `roll-piece-clip-${r}-${c}`;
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
                stroke="#1d4ed8"
                strokeWidth={1}
              />
            </>
          ) : (
            <>
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={2}
                fill="#3b82f6"
                fillOpacity={0.82}
                stroke="#1d4ed8"
                strokeWidth={1}
              />
              {w >= 14 && h >= 14 && (
                <g
                  transform={`translate(${cx}, ${cy}) rotate(${nesting.rotated ? 90 : 0}) scale(${iconScale})`}
                  pointerEvents="none"
                >
                  <path
                    d="M 0 -7 L 4.5 -2 L 1.6 -2 L 1.6 4.5 L -1.6 4.5 L -1.6 -2 L -4.5 -2 Z"
                    fill="rgba(255,255,255,0.92)"
                  />
                  <line
                    x1={-5}
                    y1={7}
                    x2={5}
                    y2={7}
                    stroke="rgba(255,255,255,0.92)"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                  />
                </g>
              )}
            </>
          )}
        </g>
      );
      renderedCount++;
    }
  }

  const remainingPieces = Math.max(0, piecesSold - renderedCount);

  return (
    <div className="mt-4 p-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-tertiary)]/50 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
          <span>{t('nesting_title')}</span>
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
                : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
            }`}
          >
            {nesting.rotated && <RotateCw className="w-3 h-3" />}
            {nesting.rotated ? t('nesting_rotated_90') : t('nesting_normal_0')}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)] bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-lg px-3 py-1.5">
        <span>
          {t('nesting_roll_label')}{' '}
          <strong className="tabular-nums">{fmtDec(nesting.rollWidthM)} m</strong> →{' '}
          {t('nesting_usable_label')}{' '}
          <strong className="text-[var(--accent-primary)] tabular-nums">
            {fmtDec(nesting.usableWidthM)} m
          </strong>
        </span>
        <span className="text-[var(--text-muted)]">
          {t('nesting_rollers_side', { mm: Math.round(nesting.sideMarginM * 1000) })}
        </span>
      </div>

      <div className="w-full overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-2">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-44"
          role="img"
          aria-label={t('nesting_title')}
        >
          <defs>
            <marker
              id="nesting-arrow"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M 0 0 L 6 3 L 0 6 z" fill="#3b82f6" />
            </marker>
          </defs>

          {/* Roll Width Orientation (Y Axis) */}
          <line
            x1={25}
            y1={padTop}
            x2={25}
            y2={padTop + rollDrawH}
            stroke="#64748b"
            strokeWidth={1}
          />
          <line
            x1={22}
            y1={padTop}
            x2={28}
            y2={padTop}
            stroke="#64748b"
            strokeWidth={1}
          />
          <line
            x1={22}
            y1={padTop + rollDrawH}
            x2={28}
            y2={padTop + rollDrawH}
            stroke="#64748b"
            strokeWidth={1}
          />
          <text
            x={12}
            y={padTop + rollDrawH / 2}
            textAnchor="middle"
            dominantBaseline="middle"
            transform={`rotate(-90 12 ${padTop + rollDrawH / 2})`}
            fontSize="9.5"
            fontWeight="600"
            fill="#64748b"
          >
            {t('nesting_width_m', { w: fmtDec(nesting.rollWidthM) })}
          </text>

          {/* Printer Housing & Printhead Carriage */}
          <rect
            x={padLeft - 22}
            y={padTop - 4}
            width={18}
            height={rollDrawH + 8}
            rx={3}
            fill="#1e293b"
            stroke="#475569"
            strokeWidth={1}
          />
          <line
            x1={padLeft - 6}
            y1={padTop}
            x2={padLeft - 6}
            y2={padTop + rollDrawH}
            stroke="#0f172a"
            strokeWidth={1.5}
          />
          <rect
            x={padLeft - 18}
            y={padTop + rollDrawH * 0.18}
            width={8}
            height={18}
            rx={2}
            fill="#3b82f6"
          />
          <text
            x={padLeft - 13}
            y={padTop + rollDrawH * 0.68}
            textAnchor="middle"
            dominantBaseline="middle"
            transform={`rotate(-90 ${padLeft - 13} ${padTop + rollDrawH * 0.68})`}
            fontSize="7.5"
            fontWeight="700"
            fill="#cbd5e1"
          >
            {t('nesting_printer_label')}
          </text>

          {/* Roll Background */}
          <rect
            x={padLeft}
            y={padTop}
            width={rollDrawW}
            height={rollDrawH}
            rx={4}
            fill="currentColor"
            className="text-slate-200 dark:text-slate-800"
            stroke="#94a3b8"
            strokeDasharray="4 3"
          />
          {/* Usable width roller margins */}
          {marginPx > 0.5 && (
            <>
              <rect
                x={padLeft}
                y={padTop}
                width={rollDrawW}
                height={marginPx}
                fill="#f59e0b"
                fillOpacity={0.28}
              />
              <rect
                x={padLeft}
                y={padTop + rollDrawH - marginPx}
                width={rollDrawW}
                height={marginPx}
                fill="#f59e0b"
                fillOpacity={0.28}
              />
            </>
          )}
          {marginPx > 1 && (
            <>
              <line
                x1={padLeft}
                y1={padTop + marginPx}
                x2={padLeft + rollDrawW}
                y2={padTop + marginPx}
                stroke="#f59e0b"
                strokeWidth={0.9}
                strokeDasharray="3 3"
              />
              <line
                x1={padLeft}
                y1={padTop + rollDrawH - marginPx}
                x2={padLeft + rollDrawW}
                y2={padTop + rollDrawH - marginPx}
                stroke="#f59e0b"
                strokeWidth={0.9}
                strokeDasharray="3 3"
              />
            </>
          )}

          {/* Unused (non-printed) roll width */}
          {unusedWidthM > 0.005 && unusedPx > 3 && (
            <g pointerEvents="none">
              <rect
                x={padLeft}
                y={padTop + marginPx + usedAcrossPx}
                width={rollDrawW}
                height={unusedPx}
                fill="#ef4444"
                fillOpacity={0.12}
                stroke="#ef4444"
                strokeOpacity={0.45}
                strokeWidth={0.8}
                strokeDasharray="3 3"
              />
              {unusedPx >= 13 && (
                <text
                  x={padLeft + rollDrawW / 2}
                  y={padTop + marginPx + usedAcrossPx + unusedPx / 2}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize="8.5"
                  fontWeight="600"
                  fill="#dc2626"
                >
                  {t('nesting_unprinted_m', { w: fmtDec(unusedWidthM) })}
                </text>
              )}
            </g>
          )}
          {cells}

          {/* Roll Feed Direction (X Axis) */}
          <line
            x1={padLeft}
            y1={padTop + rollDrawH + 11}
            x2={padLeft + rollDrawW}
            y2={padTop + rollDrawH + 11}
            stroke="#3b82f6"
            strokeWidth={1.3}
            markerEnd="url(#nesting-arrow)"
          />
          <text
            x={padLeft + rollDrawW / 2}
            y={padTop + rollDrawH + 23}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="600"
            fill="#3b82f6"
          >
            {t('nesting_roll_feed_m', { m: fmtDec(nesting.linearMeters) })}
          </text>
        </svg>
        {(nesting.sideMarginM > 0 || unusedWidthM > 0.005) && (
          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-[var(--text-muted)] mt-1.5 pt-1.5 border-t border-[var(--border-color)]/60">
            {nesting.sideMarginM > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-amber-500/35 border border-amber-500 inline-block" />
                <span>{t('nesting_roller_margin_legend', { mm: Math.round(nesting.sideMarginM * 1000) })}</span>
              </span>
            )}
            {unusedWidthM > 0.005 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-red-500/15 border border-red-500/60 border-dashed inline-block" />
                <span>{t('nesting_unprinted_legend', { w: fmtDec(unusedWidthM) })}</span>
              </span>
            )}
          </div>
        )}
        {remainingPieces > 0 && (
          <div className="text-[11px] text-center text-[var(--text-muted)] font-medium mt-1">
            {remainingPieces === 1
              ? t('nesting_more_piece_singular')
              : t('nesting_more_pieces', { n: remainingPieces })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('nesting_across')}</div>
          <div className="font-bold text-[var(--text-primary)] tabular-nums">
            {nesting.piecesAcross} × {nesting.rows} {t('nesting_rows').toLowerCase()}
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('nesting_linear_meters')}</div>
          <div className="font-bold text-[var(--text-primary)] tabular-nums">{fmtDec(nesting.linearMeters)} m</div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('nesting_efficiency')}</div>
          <div className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {nesting.efficiencyPercent.toLocaleString(getLocaleForLang(lang), {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}%
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('nesting_waste')}</div>
          <div className="font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {nesting.wastePercent.toLocaleString(getLocaleForLang(lang), {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}% ({fmtDec(nesting.wasteAreaM2)} m²)
          </div>
        </div>
      </div>
    </div>
  );
};
