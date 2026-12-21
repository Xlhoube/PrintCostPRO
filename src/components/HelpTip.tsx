import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, Info, X } from 'lucide-react';

interface HelpTipProps {
  text: string;
  title?: string;
  ariaLabel?: string;
  closeLabel?: string;
}

export const HelpTip: React.FC<HelpTipProps> = ({ text, title, ariaLabel, closeLabel = 'Close' }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const popWidth = Math.min(288, window.innerWidth - 24);
    const popHeight = popRef.current?.offsetHeight ?? 140;

    let left = rect.left + rect.width / 2 - popWidth / 2;
    left = Math.max(12, Math.min(left, window.innerWidth - popWidth - 12));

    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popHeight + 12 || spaceBelow >= rect.top
        ? Math.min(rect.bottom + 8, window.innerHeight - popHeight - 12)
        : Math.max(12, rect.top - popHeight - 8);

    setCoords({ top, left });
  }, [open, text, title]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (btnRef.current?.contains(target) || popRef.current?.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handleScroll = () => setOpen(false);

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel || title || text}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[var(--text-muted)] hover:text-[var(--accent-primary)] hover:bg-blue-500/10 transition-colors align-middle shrink-0"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popRef}
            role="tooltip"
            style={{ top: coords.top, left: coords.left }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[80] w-72 max-w-[calc(100vw-24px)] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                {title && (
                  <div className="font-bold text-slate-900 dark:text-white text-xs">
                    {title}
                  </div>
                )}
                <p>{text}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={closeLabel}
                className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export const InfoBanner: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-blue-500/5 border border-blue-500/20 text-xs text-[var(--text-secondary)] leading-relaxed">
    <Info className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-0.5" />
    <span>{children}</span>
  </div>
);
