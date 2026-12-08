import React, { useEffect } from 'react';
import {
  BookMarked,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Landmark,
  ScrollText,
  X,
} from 'lucide-react';
import type { SegmentCitation, SegmentCitationType } from '../types/story';
import { toBengaliDigits } from '../utils/bengali';

export interface DalilTypeStyle {
  labelBn: string;
  badgeClass: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

export const DALIL_TYPE_META: Record<SegmentCitationType, DalilTypeStyle> = {
  quran: {
    labelBn: 'কুরআনের আয়াত',
    badgeClass:
      'border-emerald-700/35 bg-emerald-700/10 text-emerald-800 [data-reader-theme="night"]_&:border-emerald-400/35 [data-reader-theme="night"]_&:bg-emerald-500/15 [data-reader-theme="night"]_&:text-emerald-300',
    Icon: BookOpen,
  },
  hadith: {
    labelBn: 'সহীহ হাদিস',
    badgeClass:
      'border-[var(--dalil-border)] bg-[var(--dalil-bg)] text-[var(--dalil-ink)]',
    Icon: BookMarked,
  },
  tafsir: {
    labelBn: 'তাফসীর ও ব্যাখ্যা',
    badgeClass:
      'border-sky-700/35 bg-sky-700/10 text-sky-900 [data-reader-theme="night"]_&:border-sky-400/35 [data-reader-theme="night"]_&:bg-sky-500/15 [data-reader-theme="night"]_&:text-sky-300',
    Icon: ScrollText,
  },
  history: {
    labelBn: 'ঐতিহাসিক সূত্র',
    badgeClass:
      'border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent)]',
    Icon: Landmark,
  },
};

export interface DalilPopoverProps {
  citation: SegmentCitation | null;
  /** Optional ordered list of all citations on the current page for smooth prev/next cycling */
  pageCitations?: SegmentCitation[];
  onSelectCitation?: (citation: SegmentCitation) => void;
  onClose: () => void;
}

export const DalilPopover: React.FC<DalilPopoverProps> = ({
  citation,
  pageCitations = [],
  onSelectCitation,
  onClose,
}) => {
  useEffect(() => {
    if (!citation) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [citation, onClose]);

  if (!citation) return null;

  const meta = DALIL_TYPE_META[citation.type] ?? DALIL_TYPE_META.history;
  const TypeIcon = meta.Icon;

  const currentIdx = pageCitations.findIndex((c) => c.id === citation.id);
  const hasMultiple = pageCitations.length > 1 && currentIdx >= 0;
  const prevCitation =
    hasMultiple && currentIdx > 0 ? pageCitations[currentIdx - 1] : null;
  const nextCitation =
    hasMultiple && currentIdx < pageCitations.length - 1
      ? pageCitations[currentIdx + 1]
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`দলিল ও সূত্র: ${citation.referenceBn}`}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="paper-texture relative flex max-h-[84dvh] w-full sm:max-w-[500px] flex-col overflow-hidden rounded-t-[16px] sm:rounded-[8px] border-t sm:border border-[var(--dalil-border)] shadow-2xl"
      >
        {/* Subtle top gold ornamental hairline */}
        <div
          aria-hidden="true"
          className="h-[2.5px] w-full shrink-0 bg-gradient-to-r from-transparent via-[var(--dalil-ink)]/55 to-transparent"
        />

        {/* Mobile bottom-sheet drag indicator */}
        <div
          aria-hidden="true"
          className="flex justify-center pt-2.5 pb-1 sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-[var(--ink-muted)]/30" />
        </div>

        {/* Header: Category Badge + Reference Title + Close */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--desk-border)] px-5 pt-3.5 sm:pt-4 pb-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
              >
                <TypeIcon className="h-3 w-3 shrink-0" aria-hidden={true} />
                <span>{meta.labelBn}</span>
              </span>
              <span className="inline-flex items-center rounded-[3px] border border-[var(--dalil-border)] bg-[var(--dalil-bg)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--dalil-ink)] tabular-nums">
                [{citation.markerBn}]
              </span>
            </div>

            <h3 className="font-literary text-base sm:text-[17px] font-bold leading-snug text-[var(--ink-primary)]">
              {citation.referenceBn}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content: Optional RTL Arabic + Bengali Explanation */}
        <div className="overflow-y-auto px-5 py-4 space-y-3.5">
          {citation.arabicText && citation.arabicText.trim().length > 0 && (
            <div className="rounded-[6px] border border-[var(--dalil-border)]/70 bg-[var(--paper-alt)]/90 px-4 py-3.5 shadow-[inset_0_1px_2px_rgba(32,20,10,0.06)]">
              <p
                dir="rtl"
                lang="ar"
                className="text-right text-[19px] sm:text-[21px] leading-[2.1] text-[var(--ink-primary)]"
                style={{
                  fontFamily:
                    '"Amiri", "Scheherazade New", "Traditional Arabic", "Noto Naskh Arabic", Georgia, serif',
                }}
              >
                {citation.arabicText}
              </p>
            </div>
          )}

          {citation.explanationBn && (
            <p className="font-literary text-[14.5px] sm:text-[15px] leading-[1.85] text-[var(--ink-primary)] whitespace-pre-line">
              {citation.explanationBn}
            </p>
          )}
        </div>

        {/* Footer: Optional Page Footnote Prev/Next + Explicit Close Button */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--desk-border)] bg-[var(--paper-alt)]/70 px-5 py-3">
          {hasMultiple && onSelectCitation ? (
            <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <button
                type="button"
                disabled={!prevCitation}
                onClick={() => prevCitation && onSelectCitation(prevCitation)}
                aria-label="আগের দলিল"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:border-[var(--dalil-border)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="px-1 text-[11px] tabular-nums">
                {toBengaliDigits(currentIdx + 1)} /{' '}
                {toBengaliDigits(pageCitations.length)}
              </span>
              <button
                type="button"
                disabled={!nextCitation}
                onClick={() => nextCitation && onSelectCitation(nextCitation)}
                aria-label="পরের দলিল"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:border-[var(--dalil-border)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <span className="text-[11px] text-[var(--ink-muted)]">
              অডিও পাঠ অবিচ্ছিন্ন থাকবে
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center justify-center rounded-[4px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
          >
            বন্ধ করুন
          </button>
        </div>
      </div>
    </div>
  );
};
