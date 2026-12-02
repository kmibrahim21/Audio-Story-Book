import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { GlossaryTerm } from '../types/story';

interface GlossaryPopoverProps {
  term: GlossaryTerm | null;
  anchorRect: DOMRect | null;
  onClose: () => void;
}

export const GlossaryPopover: React.FC<GlossaryPopoverProps> = ({
  term,
  anchorRect,
  onClose,
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!term) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [term, onClose]);

  if (!term || !anchorRect) return null;

  const popoverWidth = 292;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;

  const idealLeft = anchorRect.left + anchorRect.width / 2 - popoverWidth / 2;
  const clampedLeft = Math.max(12, Math.min(vw - popoverWidth - 12, idealLeft));
  const placeAbove = anchorRect.bottom + 170 > vh;
  const topPos = placeAbove
    ? Math.max(16, anchorRect.top - 156)
    : anchorRect.bottom + 8;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`শব্দার্থ: ${term.term}`}
      style={{ left: `${clampedLeft}px`, top: `${topPos}px`, width: `${popoverWidth}px` }}
      className="fixed z-50 rounded-[5px] border border-[var(--desk-border)] bg-[var(--paper-bg)] p-3.5 text-[var(--ink-primary)] shadow-xl"
    >
      <div className="flex items-start justify-between gap-2 border-b border-[var(--desk-border)] pb-2">
        <div>
          <span className="text-[10px] font-medium text-[var(--accent)]">
            সুন্দরবনের আঞ্চলিক শব্দকোষ
          </span>
          <div className="flex items-baseline gap-2">
            <h3 className="font-literary text-base font-bold text-[var(--ink-primary)]">
              {term.term}
            </h3>
            {term.phonetic && (
              <span className="text-xs text-[var(--ink-muted)]">
                ({term.phonetic})
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="inline-flex h-6 w-6 items-center justify-center rounded-[3px] text-[var(--ink-muted)] hover:bg-[var(--paper-alt)] hover:text-[var(--ink-primary)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-[var(--ink-primary)]">
        {term.meaning}
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--ink-muted)]">
        {term.context}
      </p>
    </div>
  );
};
