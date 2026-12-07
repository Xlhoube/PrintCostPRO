import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import type { NestingResult } from '@/types';
import type { TranslatorFn } from '@/i18n';

interface RollNestingPreviewProps {
  nesting: NestingResult;
  piecesSold: number;
  materialName: string;
  t: TranslatorFn;
}

export const RollNestingPreview: React.FC<RollNestingPreviewProps> = ({
  nesting,
  piecesSold,
  materialName,
  t,
}) => {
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
  const svgWidth = 420;
  const svgHeight = 156;
  const padX = 12;
  const padY = 12;
  const rollDrawH = svgHeight - padY * 2;
  const scaleY = rollDrawH / nesting.rollWidthM;
  const marginPx = nesting.sideMarginM * scaleY;

  const shownLinearLengthM =
    visibleRows * nesting.itemAlongM + Math.max(0, visibleRows - 1) * nesting.gapM;
  const maxDrawW = svgWidth - padX * 2;
  const scaleX = Math.min(scaleY, maxDrawW / Math.max(shownLinearLengthM, 0.01));
  const rollDrawW = Math.max(80, Math.min(maxDrawW, shownLinearLengthM * scaleX));

  const cells: React.ReactNode[] = [];
  let renderedCount = 0;
  for (let r = 0; r < visibleRows; r++) {
    for (let c = 0; c < nesting.piecesAcross; c++) {
      if (renderedCount >= piecesSold) break;
      const x = padX + r * (nesting.itemAlongM + nesting.gapM) * scaleX;
      const y = padY + marginPx + c * (nesting.itemAcrossM + nesting.gapM) * scaleY;
      const w = Math.max(4, nesting.itemAlongM * scaleX);
      const h = Math.max(4, nesting.itemAcrossM * scaleY);
      cells.push(
        <rect
          key={`${r}-${c}`}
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

      <div className="w-full overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-2">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-36"
          role="img"
          aria-label={t('nesting_title')}
        >
          {/* Roll Background */}
          <rect
            x={padX}
            y={padY}
            width={rollDrawW}
            height={rollDrawH}
            rx={4}
            fill="currentColor"
            className="text-slate-200 dark:text-slate-800"
            stroke="#94a3b8"
            strokeDasharray="4 3"
          />
          {/* Usable width lines */}
          {marginPx > 1 && (
            <>
              <line
                x1={padX}
                y1={padY + marginPx}
                x2={padX + rollDrawW}
                y2={padY + marginPx}
                stroke="#f59e0b"
                strokeWidth={0.9}
                strokeDasharray="3 3"
              />
              <line
                x1={padX}
                y1={padY + rollDrawH - marginPx}
                x2={padX + rollDrawW}
                y2={padY + rollDrawH - marginPx}
                stroke="#f59e0b"
                strokeWidth={0.9}
                strokeDasharray="3 3"
              />
            </>
          )}
          {cells}
        </svg>
        {remainingPieces > 0 && (
          <div className="text-[11px] text-center text-[var(--text-muted)] font-medium mt-1">
            {t('nesting_more_pieces', { n: remainingPieces })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('nesting_across')}</div>
          <div className="font-bold text-[var(--text-primary)]">
            {nesting.piecesAcross} × {nesting.rows} {t('nesting_rows').toLowerCase()}
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('nesting_linear_meters')}</div>
          <div className="font-bold text-[var(--text-primary)]">{nesting.linearMeters.toFixed(2)} m</div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('nesting_efficiency')}</div>
          <div className="font-bold text-emerald-600 dark:text-emerald-400">
            {nesting.efficiencyPercent.toFixed(1)}%
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-color)]">
          <div className="text-[10px] text-[var(--text-muted)] uppercase">{t('nesting_waste')}</div>
          <div className="font-bold text-amber-600 dark:text-amber-400">
            {nesting.wastePercent.toFixed(1)}% ({nesting.wasteAreaM2.toFixed(2)} m²)
          </div>
        </div>
      </div>
    </div>
  );
};
