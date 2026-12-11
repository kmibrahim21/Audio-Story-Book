import React, { useEffect, useState } from 'react';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  BookPage,
  GlossaryTerm,
  ReaderTheme,
  SegmentCitation,
} from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import { getStructuredPageTheme } from '../utils/structuredPageStyles';
import { StructuredBlocksRenderer } from './StructuredBlocksRenderer';

interface StructuredPageZoomModalProps {
  page: BookPage | null;
  porboNumber: number;
  porboTitle: string;
  totalPages?: number;
  fontScale: number;
  theme?: ReaderTheme;
  activeSegmentId: string | null;
  activeSegmentProgress: number;
  isPlaying: boolean;
  glossary: Record<string, GlossaryTerm>;
  onSeekSegment: (segmentId: string) => void;
  onSelectGlossary: (term: GlossaryTerm, rect: DOMRect) => void;
  onSelectCitation?: (citation: SegmentCitation) => void;
  onClose: () => void;
}

export const StructuredPageZoomModal: React.FC<
  StructuredPageZoomModalProps
> = ({
  page,
  porboNumber,
  porboTitle,
  totalPages,
  fontScale,
  theme = 'warm',
  activeSegmentId,
  activeSegmentProgress,
  isPlaying,
  glossary,
  onSeekSegment,
  onSelectGlossary,
  onSelectCitation,
  onClose,
}) => {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
  }, [page?.id]);

  useEffect(() => {
    if (!page) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(2)));
      }
      if (e.key === '-') {
        setZoom((z) => Math.max(0.85, +(z - 0.2).toFixed(2)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page, onClose]);

  if (!page || !page.blocks || page.blocks.length === 0) return null;

  const styleTheme = getStructuredPageTheme(page.designStyle, theme);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`স্ট্রাকচার্ড পেজ জুম — পৃষ্ঠা ${toBengaliDigits(page.pageNumber)}`}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-50 flex flex-col bg-[#0F0D0B]/92 backdrop-blur-sm"
      onClick={onClose}
    >
      {/* Top Crisp Zoom Toolbar */}
      <div
        className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 py-3 text-[#FAF6EE]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 text-xs sm:text-sm truncate">
          <span className="font-semibold text-[#E8C988]">
            পর্ব {toBengaliDigits(porboNumber)} · {porboTitle}
          </span>
          <span className="mx-2 text-white/40">·</span>
          <span className="text-white/80">
            পৃষ্ঠা {toBengaliDigits(page.pageNumber)} (শার্প টেক্সট জুম)
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.max(0.85, +(z - 0.2).toFixed(2)))
            }
            disabled={zoom <= 0.85}
            aria-label="ছোট করুন"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-white/10 text-white hover:bg-white/20 disabled:opacity-35 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => (z > 1.15 ? 1 : 1.5))}
            title="দ্রুত জুম পরিবর্তন করুন"
            className="h-9 min-w-[52px] rounded-[4px] bg-white/10 px-2 text-center text-xs tabular-nums text-white/95 hover:bg-white/20 cursor-pointer"
          >
            {toBengaliDigits(Math.round(zoom * 100))}%
          </button>
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(2)))
            }
            disabled={zoom >= 2.2}
            aria-label="বড় করুন"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-white/10 text-white hover:bg-white/20 disabled:opacity-35 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          {zoom !== 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="স্বাভাবিক আকার"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Vector Zoom Sheet */}
      <div
        className="flex-1 overflow-auto px-3 pb-6 sm:px-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`mx-auto w-full max-w-[780px] overflow-hidden rounded-[6px] border shadow-2xl transition-[zoom] duration-150 ${styleTheme.dividerClass}`}
          style={{ zoom, backgroundColor: styleTheme.pageBgHex }}
        >
          <StructuredBlocksRenderer
            blocks={page.blocks}
            segments={page.segments}
            isPorboOpener={page.isPorboOpener}
            porboTitle={porboTitle}
            porboNumber={porboNumber}
            pageNumber={page.pageNumber}
            totalPages={totalPages}
            chapterMotif={page.chapterMotif}
            designStyle={page.designStyle}
            visualType={page.visualType}
            fallbackSourceLine={page.sourceLine}
            fallbackSceneIllustration={page.illustration}
            fontScale={fontScale}
            theme={theme}
            activeSegmentId={activeSegmentId}
            activeSegmentProgress={activeSegmentProgress}
            isPlaying={isPlaying}
            glossary={glossary}
            hideFirstImageBlock={false}
            compactWidth={false}
            onSeekSegment={onSeekSegment}
            onSelectGlossary={onSelectGlossary}
            onSelectCitation={onSelectCitation}
          />
        </div>
      </div>
    </div>
  );
};
