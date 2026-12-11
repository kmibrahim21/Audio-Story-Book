import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookMarked,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  MapPin,
  Maximize2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { AudioSyncSnapshot } from '../audio/AudioSyncController';
import type {
  AudioSegment,
  BookPage,
  GlossaryTerm,
  PageBlock,
  Porbo,
  ReaderTheme,
  SegmentCitation,
  Story,
} from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import { getStructuredPageTheme } from '../utils/structuredPageStyles';
import { DesignedPageCanvas } from './DesignedPageCanvas';
import { WoodcutPlateArt, preloadWoodcutImage } from './WoodcutPlateArt';
import { InteractiveProse } from './InteractiveProse';
import { DALIL_TYPE_META, DalilPopover } from './DalilPopover';
import { StructuredBlocksRenderer } from './StructuredBlocksRenderer';
import { StructuredPageZoomModal } from './StructuredPageZoomModal';

interface OpenBookReaderProps {
  story: Story;
  porbo: Porbo;
  nextPorbo: Porbo | null;
  pageIndex: number;
  fontScale: number;
  theme?: ReaderTheme;
  activeSegmentId: string | null;
  activeSegmentProgress: number;
  activeMood?: AudioSyncSnapshot['activeMood'];
  isPlaying: boolean;
  isBookmarked: boolean;
  autoAdvanceSeconds: number | null;
  onCancelAutoAdvance: () => void;
  onGoToPage: (newPageIndex: number, direction?: 'next' | 'prev') => void;
  onNextPorbo: () => void;
  onCompletePorbo?: () => void;
  onBackToShelf: () => void;
  onSeekSegment: (segmentId: string) => void;
  onToggleBookmark: () => void;
  onOpenLightbox: (page: BookPage) => void;
  onSelectGlossary: (term: GlossaryTerm, rect: DOMRect) => void;
}

interface FlipAnimationState {
  direction: 'next' | 'prev';
  fromPage: BookPage;
  toPage: BookPage;
}

interface JourneyStop {
  location: string;
  firstPageIndex: number;
  lastPageIndex: number;
}

type BookAtmosphereMood = 'neutral' | 'suspense' | 'emotional' | 'dramatic';

function resolveBookAtmosphereMood(
  mood?: AudioSyncSnapshot['activeMood']
): BookAtmosphereMood {
  if (mood === 'suspense' || mood === 'question') return 'suspense';
  if (mood === 'emotional') return 'emotional';
  if (mood === 'dramatic') return 'dramatic';
  return 'neutral';
}

function isDesignedPage(page?: BookPage | null): boolean {
  return (
    page?.pageType === 'designed' &&
    Boolean(page.designedImageUrl || page.illustration?.imageUrl)
  );
}

function isStructuredPage(page?: BookPage | null): boolean {
  return Boolean(page?.blocks && page.blocks.length > 0);
}

function getFirstImageBlock(
  page?: BookPage | null
): Extract<PageBlock, { type: 'image' }> | null {
  if (!page?.blocks) return null;
  return (
    page.blocks.find(
      (b): b is Extract<PageBlock, { type: 'image' }> => b.type === 'image'
    ) ?? null
  );
}

function getDesignedImageUrl(page: BookPage): string {
  return page.designedImageUrl || page.illustration.imageUrl || '';
}

function resolvePagePlateInfo(page: BookPage) {
  if (isDesignedPage(page)) {
    return {
      imageUrl: getDesignedImageUrl(page),
      sceneId: page.illustration.woodcutSvgScene,
    };
  }
  const firstImg = isStructuredPage(page) ? getFirstImageBlock(page) : null;
  return {
    imageUrl: firstImg?.imageUrl || page.illustration.imageUrl,
    sceneId:
      firstImg?.woodcutSvgScene ?? page.illustration.woodcutSvgScene,
  };
}

export const OpenBookReader: React.FC<OpenBookReaderProps> = ({
  story,
  porbo,
  nextPorbo,
  pageIndex,
  fontScale,
  theme = 'warm',
  activeSegmentId,
  activeSegmentProgress,
  activeMood = 'narration',
  isPlaying,
  isBookmarked,
  autoAdvanceSeconds,
  onCancelAutoAdvance,
  onGoToPage,
  onNextPorbo,
  onCompletePorbo,
  onBackToShelf,
  onSeekSegment,
  onToggleBookmark,
  onOpenLightbox,
  onSelectGlossary,
}) => {
  const totalPages = porbo.pages.length;
  const currentPage = porbo.pages[pageIndex] ?? porbo.pages[0];
  const isFirstPage = pageIndex === 0;
  const isLastPage = pageIndex === totalPages - 1;
  const atmosphereMood = resolveBookAtmosphereMood(activeMood);

  // Build optional Story Journey stops ONLY if at least one page defines `sceneLocation`
  const journeyStops = useMemo<JourneyStop[]>(() => {
    const hasAnyLocation = porbo.pages.some(
      (p) => typeof p.sceneLocation === 'string' && p.sceneLocation.trim().length > 0
    );
    if (!hasAnyLocation) return [];

    const stops: JourneyStop[] = [];
    porbo.pages.forEach((p, idx) => {
      const loc = p.sceneLocation?.trim();
      if (loc) {
        const prev = stops[stops.length - 1];
        if (prev && prev.location === loc) {
          prev.lastPageIndex = idx;
        } else {
          stops.push({
            location: loc,
            firstPageIndex: idx,
            lastPageIndex: idx,
          });
        }
      } else if (stops.length > 0) {
        stops[stops.length - 1].lastPageIndex = idx;
      }
    });
    return stops;
  }, [porbo.pages]);

  const activeJourneyIndex = useMemo(() => {
    if (journeyStops.length === 0) return -1;
    const direct = journeyStops.findIndex(
      (stop) => pageIndex >= stop.firstPageIndex && pageIndex <= stop.lastPageIndex
    );
    if (direct >= 0) return direct;
    return 0;
  }, [journeyStops, pageIndex]);

  const journeyStripRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (activeJourneyIndex < 0 || !journeyStripRef.current) return;
    const activeNode = journeyStripRef.current.querySelector<HTMLElement>(
      '[data-active-journey-stop="true"]'
    );
    if (activeNode) {
      activeNode.scrollIntoView({
        inline: 'center',
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [activeJourneyIndex, porbo.id]);

  const [flipState, setFlipState] = useState<FlipAnimationState | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const rightPageScrollRef = useRef<HTMLDivElement | null>(null);
  const mobileScrollRef = useRef<HTMLDivElement | null>(null);
  const prevPageRef = useRef<{ porboId: string; pageIndex: number }>({
    porboId: porbo.id,
    pageIndex,
  });

  // Gently keep active spoken sentence visible inside ONLY the active page's inner scroll area
  useEffect(() => {
    if (!activeSegmentId) return;
    const scrollIntoScrollArea = (container: HTMLElement | null) => {
      if (!container || container.clientHeight === 0) return;
      const activeEl = container.querySelector<HTMLElement>(
        '[data-active-segment="true"]'
      );
      if (!activeEl) return;
      const containerRect = container.getBoundingClientRect();
      const elRect = activeEl.getBoundingClientRect();
      const topMargin = 14;
      const bottomMargin = 22;
      if (elRect.top < containerRect.top + topMargin) {
        const nextTop = Math.max(
          0,
          container.scrollTop + (elRect.top - (containerRect.top + topMargin))
        );
        if (typeof container.scrollTo === 'function') {
          container.scrollTo({ top: nextTop, behavior: 'smooth' });
        } else {
          container.scrollTop = nextTop;
        }
      } else if (elRect.bottom > containerRect.bottom - bottomMargin) {
        const nextTop =
          container.scrollTop +
          (elRect.bottom - (containerRect.bottom - bottomMargin));
        if (typeof container.scrollTo === 'function') {
          container.scrollTo({ top: nextTop, behavior: 'smooth' });
        } else {
          container.scrollTop = nextTop;
        }
      }
    };

    scrollIntoScrollArea(rightPageScrollRef.current);
    scrollIntoScrollArea(mobileScrollRef.current);
  }, [activeSegmentId, pageIndex]);

  const [activeCitation, setActiveCitation] = useState<SegmentCitation | null>(
    null
  );
  const [pageDalilExpanded, setPageDalilExpanded] = useState<boolean>(false);
  const [zoomedStructuredPage, setZoomedStructuredPage] =
    useState<BookPage | null>(null);

  // Preload current, previous, and upcoming 3 pages' left & designed images so turning pages 1->6+ never flashes placeholders
  useEffect(() => {
    const preloadPageAssets = (pg?: BookPage | null) => {
      if (!pg) return;
      if (isDesignedPage(pg)) {
        preloadWoodcutImage(getDesignedImageUrl(pg));
      }
      if (pg.illustration?.imageUrl) {
        preloadWoodcutImage(pg.illustration.imageUrl);
      }
      if (pg.blocks) {
        pg.blocks.forEach((b) => {
          if (b.type === 'image' && b.imageUrl) {
            preloadWoodcutImage(b.imageUrl);
          }
        });
      }
    };

    const indices = [
      pageIndex,
      pageIndex + 1,
      pageIndex + 2,
      pageIndex + 3,
      pageIndex - 1,
    ];
    indices.forEach((idx) => {
      if (idx >= 0 && idx < porbo.pages.length) {
        preloadPageAssets(porbo.pages[idx]);
      }
    });

    if (pageIndex >= porbo.pages.length - 2 && nextPorbo?.pages[0]) {
      preloadPageAssets(nextPorbo.pages[0]);
    }
  }, [porbo, nextPorbo, pageIndex]);

  // Reset inner scroll positions and collapsible footnote drawer when changing pages
  useEffect(() => {
    if (rightPageScrollRef.current) {
      rightPageScrollRef.current.scrollTop = 0;
    }
    if (mobileScrollRef.current) {
      mobileScrollRef.current.scrollTop = 0;
    }
    setPageDalilExpanded(false);
    setActiveCitation(null);
    setZoomedStructuredPage(null);
  }, [porbo.id, pageIndex]);

  // Live corner-drag / swipe preview state
  const dragOriginRef = useRef<{
    x: number;
    y: number;
    side: 'left' | 'right' | 'swipe';
    pointerId: number;
  } | null>(null);
  const [dragTiltDeg, setDragTiltDeg] = useState<{
    side: 'left' | 'right';
    deg: number;
  } | null>(null);

  // Trigger 3D flip animation whenever pageIndex changes within the same Porbo
  useEffect(() => {
    const prev = prevPageRef.current;
    if (prev.porboId === porbo.id && prev.pageIndex !== pageIndex) {
      const fromPage = porbo.pages[prev.pageIndex];
      const toPage = porbo.pages[pageIndex];
      if (fromPage && toPage) {
        const direction: 'next' | 'prev' =
          pageIndex > prev.pageIndex ? 'next' : 'prev';
        setFlipState({ direction, fromPage, toPage });

        if (flipTimerRef.current !== null) {
          window.clearTimeout(flipTimerRef.current);
        }
        flipTimerRef.current = window.setTimeout(() => {
          setFlipState(null);
          flipTimerRef.current = null;
        }, 620);
      }
    } else if (prev.porboId !== porbo.id) {
      setFlipState(null);
    }

    prevPageRef.current = { porboId: porbo.id, pageIndex };
  }, [porbo, pageIndex]);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
    };
  }, []);

  const turnNext = useCallback(() => {
    if (pageIndex < totalPages - 1) {
      onGoToPage(pageIndex + 1, 'next');
    }
  }, [pageIndex, totalPages, onGoToPage]);

  const turnPrev = useCallback(() => {
    if (pageIndex > 0) {
      onGoToPage(pageIndex - 1, 'prev');
    }
  }, [pageIndex, onGoToPage]);

  // Keyboard arrow navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        turnNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        turnPrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [turnNext, turnPrev]);

  // Pointer drag corner handlers (desktop corners + mobile swipe)
  const handleCornerPointerDown = (
    side: 'left' | 'right',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (side === 'right' && isLastPage) return;
    if (side === 'left' && isFirstPage) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      side,
      pointerId: e.pointerId,
    };
  };

  const handleCornerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    const dx = e.clientX - origin.x;

    if (origin.side === 'right' && dx < 0) {
      const deg = Math.min(44, Math.abs(dx) * 0.24);
      setDragTiltDeg({ side: 'right', deg });
    } else if (origin.side === 'left' && dx > 0) {
      const deg = Math.min(44, Math.abs(dx) * 0.24);
      setDragTiltDeg({ side: 'left', deg });
    } else {
      setDragTiltDeg(null);
    }
  };

  const handleCornerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    const dx = e.clientX - origin.x;
    dragOriginRef.current = null;
    setDragTiltDeg(null);

    // Click (< 10px movement) OR drag beyond threshold turns page cleanly
    if (origin.side === 'right' && (dx < -55 || Math.abs(dx) < 10)) {
      turnNext();
    } else if (origin.side === 'left' && (dx > 55 || Math.abs(dx) < 10)) {
      turnPrev();
    }
  };

  // Touch swipe on mobile single-page card
  const mobileTouchRef = useRef<{ x: number; y: number } | null>(null);
  const handleMobileTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (touch) {
      mobileTouchRef.current = { x: touch.clientX, y: touch.clientY };
    }
  };
  const handleMobileTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = mobileTouchRef.current;
    mobileTouchRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) turnNext();
      else turnPrev();
    }
  };

  // Visual thickness of left vs right paper stacks shifts naturally with progress
  const leftStackWidth = Math.max(5, Math.min(13, 5 + pageIndex * 1.5));
  const rightStackWidth = Math.max(
    5,
    Math.min(13, 5 + (totalPages - 1 - pageIndex) * 1.5)
  );

  // Determine which base pages sit underneath during an active 3D flip
  const displayedLeftPage =
    flipState?.direction === 'next' ? flipState.fromPage : currentPage;
  const displayedRightPage =
    flipState?.direction === 'prev' ? flipState.fromPage : currentPage;

  const hasJourneyStrip = journeyStops.length > 0;

  const displayedRightPageCitations = useMemo<SegmentCitation[]>(() => {
    const list: SegmentCitation[] = [];
    for (const seg of displayedRightPage.segments) {
      if (seg.citations && seg.citations.length > 0) {
        list.push(...seg.citations);
      }
    }
    return list;
  }, [displayedRightPage]);

  const currentPageCitations = useMemo<SegmentCitation[]>(() => {
    const list: SegmentCitation[] = [];
    for (const seg of currentPage.segments) {
      if (seg.citations && seg.citations.length > 0) {
        list.push(...seg.citations);
      }
    }
    return list;
  }, [currentPage]);

  const handleOpenCitation = useCallback((citation: SegmentCitation) => {
    setActiveCitation(citation);
  }, []);

  const renderPageDalilSection = (citations: SegmentCitation[]) => {
    if (citations.length === 0) return null;
    return (
      <div className="mt-4 border-t border-[var(--desk-border)] pt-3">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPageDalilExpanded((prev) => !prev);
          }}
          aria-expanded={pageDalilExpanded}
          className="inline-flex w-full items-center justify-between gap-2 rounded-[4px] border border-[var(--dalil-border)]/75 bg-[var(--dalil-bg)] px-3 py-1.5 text-left text-[11.5px] font-medium text-[var(--dalil-ink)] hover:bg-[var(--dalil-hover-bg)] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <BookMarked className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              এই পৃষ্ঠার দলিলসমূহ ({toBengaliDigits(citations.length)})
            </span>
          </span>
          {pageDalilExpanded ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
        </button>

        {pageDalilExpanded && (
          <div className="mt-2 space-y-2 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)]/85 p-2.5">
            {citations.map((c) => {
              const meta = DALIL_TYPE_META[c.type] ?? DALIL_TYPE_META.history;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveCitation(c);
                  }}
                  className="block w-full rounded-[4px] border border-[var(--desk-border)]/70 bg-[var(--paper-bg)]/90 px-3 py-2 text-left hover:border-[var(--dalil-border)] transition-colors cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center rounded-[3px] border border-[var(--dalil-border)] bg-[var(--dalil-bg)] px-1 py-0.5 text-[10px] font-semibold leading-none text-[var(--dalil-ink)]">
                      [{c.markerBn}]
                    </span>
                    <span className="text-[10px] font-medium text-[var(--ink-muted)]">
                      {meta.labelBn}
                    </span>
                  </div>
                  <p className="font-literary mt-1 text-xs font-semibold text-[var(--ink-primary)]">
                    {c.referenceBn}
                  </p>
                  {c.arabicText && (
                    <p
                      dir="rtl"
                      lang="ar"
                      className="mt-1 text-right text-sm leading-[1.9] text-[var(--ink-primary)] line-clamp-2"
                      style={{
                        fontFamily:
                          '"Amiri", "Scheherazade New", "Traditional Arabic", "Noto Naskh Arabic", Georgia, serif',
                      }}
                    >
                      {c.arabicText}
                    </p>
                  )}
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--ink-secondary)] line-clamp-3">
                    {c.explanationBn}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const isMobileStructured = Boolean(
    isStructuredPage(currentPage) && currentPage.blocks
  );

  const renderDesktopEndOfPorboCard = () => (
    <div className="mt-4 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] p-3.5 text-[var(--ink-primary)]">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <p className="text-[11px] font-medium text-[var(--accent)]">
            পর্ব {toBengaliDigits(porbo.number)} সমাপ্ত
          </p>
          <p className="font-literary mt-0.5 text-xs font-semibold text-[var(--ink-primary)]">
            {nextPorbo
              ? `পরবর্তী: পর্ব ${toBengaliDigits(nextPorbo.number)} — ${nextPorbo.title}`
              : 'অভিনন্দন! আপনি সম্পূর্ণ উপাখ্যানটি পাঠ করেছেন।'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onCompletePorbo && (
            <button
              type="button"
              onClick={onCompletePorbo}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>পর্ব সম্পন্ন</span>
            </button>
          )}
          {nextPorbo ? (
            <button
              type="button"
              onClick={onNextPorbo}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>পরবর্তী পর্ব পড়ুন</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onBackToShelf}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>গ্রন্থাগারে ফিরুন</span>
            </button>
          )}
        </div>
      </div>

      {autoAdvanceSeconds !== null && nextPorbo && (
        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--desk-border)] pt-2 text-[11px] text-[var(--ink-secondary)]">
          <span>
            {toBengaliDigits(autoAdvanceSeconds)} সেকেন্ডের মধ্যে পরবর্তী পর্ব স্বয়ংক্রিয়ভাবে শুরু হবে...
          </span>
          <button
            type="button"
            onClick={onCancelAutoAdvance}
            className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
          >
            বাতিল করুন
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="relative mx-auto flex w-full max-w-[1060px] flex-col items-center px-3 sm:px-5">
      {/* Mood-Reactive Ambient Desk Vignette Layers (smooth 1.2s ease crossfade; never dims paper text contrast) */}
      <div
        aria-hidden="true"
        className={`mood-atmosphere-layer mood-atmosphere-suspense pointer-events-none fixed inset-0 z-0 ${
          atmosphereMood === 'suspense' ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div
        aria-hidden="true"
        className={`mood-atmosphere-layer mood-atmosphere-emotional pointer-events-none fixed inset-0 z-0 ${
          atmosphereMood === 'emotional' ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div
        aria-hidden="true"
        className={`mood-atmosphere-layer mood-atmosphere-dramatic pointer-events-none fixed inset-0 z-0 ${
          atmosphereMood === 'dramatic' ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Optional Minimal Horizontal Story Journey / Scene Location Strip */}
      {hasJourneyStrip && (
        <nav
          aria-label="গল্পের দৃশ্যপট ও স্থানক্রম"
          className="relative z-10 mb-2.5 w-full max-w-[880px] xl:max-w-[920px]"
        >
          <div
            ref={journeyStripRef}
            className="story-journey-scroll flex items-center gap-1 overflow-x-auto rounded-[5px] border border-[var(--desk-border)] bg-[var(--chrome-bg)] px-3 py-1.5 backdrop-blur-xs"
          >
            <MapPin
              className="mr-1 h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
              aria-hidden="true"
            />
            {journeyStops.map((stop, idx) => {
              const isCurrent = idx === activeJourneyIndex;
              const isVisited = idx < activeJourneyIndex;
              return (
                <React.Fragment key={`${stop.location}-${stop.firstPageIndex}`}>
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className={`h-[1.5px] w-4 sm:w-6 shrink-0 rounded-full transition-colors duration-500 ${
                        idx <= activeJourneyIndex
                          ? 'bg-[var(--accent)]/65'
                          : 'bg-[var(--desk-border)]'
                      }`}
                    />
                  )}
                  <button
                    type="button"
                    data-active-journey-stop={isCurrent ? 'true' : undefined}
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() =>
                      onGoToPage(
                        stop.firstPageIndex,
                        stop.firstPageIndex > pageIndex ? 'next' : 'prev'
                      )
                    }
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] transition-all duration-300 cursor-pointer whitespace-nowrap ${
                      isCurrent
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                        : isVisited
                          ? 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full transition-all duration-300 ${
                        isCurrent
                          ? 'bg-[var(--accent)] ring-3 ring-[var(--accent)]/25'
                          : isVisited
                            ? 'bg-[var(--accent)]/55'
                            : 'bg-[var(--ink-muted)]/40'
                      }`}
                    />
                    <span className="font-literary">{stop.location}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </nav>
      )}

      {/* Desktop / Tablet: Realistic 2-Page Hardbound Open Book Spread */}
      <div className="relative z-10 hidden md:flex w-full items-center justify-center gap-3 lg:gap-4">
        {/* Previous Spread Button */}
        <button
          type="button"
          onClick={turnPrev}
          disabled={isFirstPage}
          aria-label="আগের পৃষ্ঠা"
          title="আগের পৃষ্ঠা (←)"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--desk-border)] bg-[var(--paper-bg)]/95 text-[var(--ink-primary)] shadow-sm transition-all hover:border-[var(--accent)] hover:text-[var(--accent)] hover:scale-105 disabled:opacity-25 disabled:pointer-events-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        {/* Physical Hardbound Book Shell */}
        <div className="book-stage-3d relative w-full max-w-[880px] xl:max-w-[920px]">
          <div
            data-book-mood={atmosphereMood}
            className="book-hardcover-board relative rounded-[8px] px-[7px] pt-[7px] pb-[11px] lg:px-[9px] lg:pt-[8px] lg:pb-[12px]"
          >
            {/* Subtle Gold-Foil Debossed Inner Cover Frame */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[3px] rounded-[5px] border border-[#e5b869]/18"
            />

            {/* Woven Cloth Headband (Top Center of Spine) */}
            <div
              aria-hidden="true"
              className="book-headband pointer-events-none absolute top-[2px] left-1/2 z-10 h-[5px] w-14 -translate-x-1/2 rounded-t-[2px]"
            />

            {/* Woven Cloth Tailband (Bottom Center of Spine) */}
            <div
              aria-hidden="true"
              className="book-headband pointer-events-none absolute bottom-[3px] left-1/2 z-10 h-[5px] w-14 -translate-x-1/2 rounded-b-[2px]"
            />

            {/* Silk Bookmark Ribbon Draped From Top Spine */}
            <button
              type="button"
              onClick={onToggleBookmark}
              aria-label={
                isBookmarked ? 'বুকমার্ক সরান' : 'এই পৃষ্ঠা বুকমার্ক করুন'
              }
              title={
                isBookmarked ? 'বুকমার্ক করা আছে (সরাতে ক্লিক করুন)' : 'পৃষ্ঠা বুকমার্ক করুন'
              }
              className={`book-silk-ribbon absolute top-[2px] left-[calc(50%-22px)] z-30 w-[14px] cursor-pointer transition-all duration-300 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                isBookmarked
                  ? 'h-12 opacity-100 hover:h-[52px]'
                  : 'h-6 opacity-55 hover:h-9 hover:opacity-90'
              }`}
            />

            {/* Left Layered Paper Edge Thickness */}
            <div
              aria-hidden="true"
              className="paper-stack-left absolute top-[8px] bottom-[12px] left-[5px] z-10 rounded-l-[2px] border-l border-[var(--desk-border)] transition-all duration-300"
              style={{ width: `${leftStackWidth}px` }}
            />

            {/* Right Layered Paper Edge Thickness */}
            <div
              aria-hidden="true"
              className="paper-stack-right absolute top-[8px] bottom-[12px] right-[5px] z-10 rounded-r-[2px] border-r border-[var(--desk-border)] transition-all duration-300"
              style={{ width: `${rightStackWidth}px` }}
            />

            {/* Bottom Layered Paper Fore-Edge Deck */}
            <div
              aria-hidden="true"
              className="paper-stack-bottom pointer-events-none absolute right-[10px] bottom-[5px] left-[10px] z-10 h-[6px] rounded-b-[2px] border-b border-black/25"
            />

            {/* Two-Page Spread Canvas (Viewport-Fitted for 100% Desktop Zoom) */}
            <div
              className={`relative grid grid-cols-2 rounded-[2px] overflow-hidden shadow-[0_1px_0_rgba(255,255,255,0.35),0_4px_10px_rgba(0,0,0,0.28)] ${
                hasJourneyStrip
                  ? 'h-[clamp(356px,calc(100dvh-222px),520px)]'
                  : 'h-[clamp(380px,calc(100dvh-184px),545px)]'
              }`}
              style={{
                marginLeft: `${Math.max(0, leftStackWidth - 3)}px`,
                marginRight: `${Math.max(0, rightStackWidth - 3)}px`,
              }}
            >
              {/* LEFT PAGE: Related Scene Image Plate (Non-Human) or Full Designed Page */}
              {(() => {
                const isLeftEditorial =
                  isStructuredPage(displayedLeftPage) &&
                  !isDesignedPage(displayedLeftPage);
                const leftStyleTheme = isLeftEditorial
                  ? getStructuredPageTheme(displayedLeftPage.designStyle, theme)
                  : null;
                const leftImageBlock = isStructuredPage(displayedLeftPage)
                  ? getFirstImageBlock(displayedLeftPage)
                  : null;
                const plateImageUrl = leftImageBlock
                  ? leftImageBlock.imageUrl
                  : displayedLeftPage.illustration.imageUrl;
                const plateSceneId =
                  leftImageBlock?.woodcutSvgScene ??
                  displayedLeftPage.illustration.woodcutSvgScene;
                const plateAlt =
                  leftImageBlock?.alt ||
                  leftImageBlock?.caption ||
                  displayedLeftPage.illustration.alt;

                const openLeftSceneLightbox = () => {
                  if (leftImageBlock) {
                    onOpenLightbox({
                      ...displayedLeftPage,
                      illustration: {
                        ...displayedLeftPage.illustration,
                        imageUrl: leftImageBlock.imageUrl,
                        woodcutSvgScene:
                          leftImageBlock.woodcutSvgScene ??
                          displayedLeftPage.illustration.woodcutSvgScene,
                        caption:
                          leftImageBlock.caption ??
                          displayedLeftPage.illustration.caption,
                        alt: plateAlt,
                      },
                    });
                  } else {
                    onOpenLightbox(displayedLeftPage);
                  }
                };

                return (
                  <div
                    style={
                      leftStyleTheme
                        ? { backgroundColor: leftStyleTheme.pageBgHex }
                        : undefined
                    }
                    className={`relative flex min-h-0 flex-col justify-between border-r ${
                      leftStyleTheme
                        ? `book-page-left-editorial px-5 pt-4 pb-5 lg:px-7 lg:pt-5 lg:pb-6 ${leftStyleTheme.leftPageBorderClass}`
                        : `paper-texture book-page-left border-[var(--desk-border)] ${
                            isDesignedPage(displayedLeftPage)
                              ? 'px-3.5 py-3 lg:px-4 lg:py-3.5'
                              : 'px-5 py-4 lg:px-7 lg:py-5'
                          }`
                    }`}
                  >
                    {/* Subtle Islamic Geometric Corner Flourish for Emerald-Gold Left Page */}
                    {leftStyleTheme?.hasIslamicGeometry && (
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 64 64"
                        className="pointer-events-none absolute top-2 left-2 z-0 h-11 w-11 opacity-25 select-none"
                      >
                        <g
                          fill="none"
                          stroke={leftStyleTheme.ornamentHex}
                          strokeWidth="1.2"
                        >
                          <rect x="18" y="18" width="28" height="28" />
                          <rect
                            x="18"
                            y="18"
                            width="28"
                            height="28"
                            transform="rotate(45 32 32)"
                          />
                          <circle cx="32" cy="32" r="6" />
                        </g>
                      </svg>
                    )}

                    {/* Running Header + Bookmark Control */}
                    <div
                      className={`relative z-10 shrink-0 flex items-center justify-between gap-2 pb-1.5 border-b ${
                        leftStyleTheme
                          ? leftStyleTheme.leftHeaderBorderClass
                          : 'border-[var(--desk-border)]'
                      }`}
                    >
                      <span
                        className={`font-literary text-[11px] tracking-wide truncate ${
                          leftStyleTheme
                            ? leftStyleTheme.leftMutedClass
                            : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {story.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isDesignedPage(displayedLeftPage) && (
                          <span className="rounded-[2px] border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)] whitespace-nowrap">
                            ডিজাইনড পেজ
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={onToggleBookmark}
                          aria-label={
                            isBookmarked
                              ? 'বুকমার্ক সরান'
                              : 'এই পৃষ্ঠা বুকমার্ক করুন'
                          }
                          title={
                            isBookmarked
                              ? 'বুকমার্ক সরান'
                              : 'এই পৃষ্ঠা বুকমার্ক করুন'
                          }
                          className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            isBookmarked
                              ? leftStyleTheme
                                ? leftStyleTheme.leftBookmarkActiveClass
                                : 'text-[var(--accent)] bg-[var(--accent-soft)]'
                              : leftStyleTheme
                                ? `${leftStyleTheme.leftMutedClass} hover:opacity-100`
                                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          <Bookmark
                            className={`h-3 w-3 ${isBookmarked ? 'fill-current' : ''}`}
                            aria-hidden="true"
                          />
                          <span>
                            {isBookmarked ? 'বুকমার্ক করা' : 'বুকমার্ক'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Center Plate: Designed Full Page vs Related Scene Image Plate */}
                    {isDesignedPage(displayedLeftPage) ? (
                      (() => {
                        const leftActiveSeg: AudioSegment | null =
                          (activeSegmentId
                            ? displayedLeftPage.segments.find(
                                (s) => s.id === activeSegmentId
                              )
                            : null) ?? null;
                        const leftHasAnyBoxes = displayedLeftPage.segments.some(
                          (s) => Boolean(s.box && s.box.w > 0 && s.box.h > 0)
                        );
                        const showCaptionStrip = Boolean(
                          (leftActiveSeg && !leftActiveSeg.box) ||
                            (!leftActiveSeg &&
                              !leftHasAnyBoxes &&
                              displayedLeftPage.segments[0]?.text)
                        );
                        return (
                          <div
                            onContextMenu={(e) => e.preventDefault()}
                            onDragStart={(e) => e.preventDefault()}
                            className="relative z-10 my-1.5 flex min-h-0 flex-1 flex-col items-center justify-center select-none"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenLightbox(displayedLeftPage)}
                              aria-label="ডিজাইনড পৃষ্ঠাটি বড় করে দেখুন"
                              title="বড় করে দেখতে ক্লিক করুন"
                              className="flex min-h-0 flex-1 w-full items-center justify-center overflow-hidden rounded-[2px] cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                            >
                              <DesignedPageCanvas
                                imageUrl={getDesignedImageUrl(displayedLeftPage)}
                                alt={
                                  displayedLeftPage.illustration.alt ||
                                  `${story.title} — পৃষ্ঠা ${toBengaliDigits(displayedLeftPage.pageNumber)}`
                                }
                                activeBox={leftActiveSeg?.box}
                                sizeMode="fit-height"
                                className="rounded-[2px] border border-[var(--desk-border)] bg-[var(--paper-bg)] shadow-[0_1px_4px_rgba(32,20,10,0.12)]"
                                priority
                              />
                            </button>

                            {/* Caption strip when active sentence has no box (or boxless designed page idle state) */}
                            {showCaptionStrip && (
                              <div className="mt-1.5 w-full shrink-0">
                                {leftActiveSeg ? (
                                  <div className="rounded-[3px] border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-2.5 py-1.5 text-[11.5px] leading-snug text-[var(--ink-primary)] line-clamp-2">
                                    <span className="font-literary font-medium">
                                      {leftActiveSeg.text}
                                    </span>
                                  </div>
                                ) : (
                                  displayedLeftPage.segments[0]?.text && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSeekSegment(
                                          displayedLeftPage.segments[0].id
                                        )
                                      }
                                      className="block w-full rounded-[3px] border border-[var(--desk-border)] bg-[var(--paper-alt)]/90 px-2.5 py-1 text-left text-[11px] leading-snug text-[var(--ink-secondary)] hover:border-[var(--accent)]/45 transition-colors cursor-pointer line-clamp-1"
                                    >
                                      <span className="font-literary">
                                        {displayedLeftPage.segments[0].text}
                                      </span>
                                    </button>
                                  )
                                )}
                              </div>
                            )}

                            {displayedLeftPage.sourceLine && (
                              <p className="mt-1 w-full shrink-0 text-center text-[10.5px] italic text-[var(--ink-muted)] truncate">
                                {displayedLeftPage.sourceLine}
                              </p>
                            )}
                          </div>
                        );
                      })()
                    ) : (
                      <div
                        onContextMenu={(e) => e.preventDefault()}
                        onDragStart={(e) => e.preventDefault()}
                        className="relative z-10 my-2 flex min-h-0 flex-1 flex-col items-center justify-center select-none"
                      >
                        <div className="group relative flex min-h-0 flex-1 w-full items-center justify-center">
                          <div
                            className={`relative h-full max-h-[340px] aspect-[3/4] max-w-full rounded-[2px] border p-1.5 select-none ${
                              isLeftEditorial
                                ? theme === 'night'
                                  ? 'border-white/15 bg-[#201C28] shadow-[0_2px_10px_rgba(0,0,0,0.35)]'
                                  : 'border-[#E2D9EC] bg-[#FAF8FC] shadow-[inset_0_1px_2px_rgba(109,50,138,0.06),0_2px_8px_rgba(24,16,36,0.08)]'
                                : 'border-[var(--desk-border)] bg-[var(--paper-alt)] shadow-[inset_0_1px_3px_rgba(32,20,10,0.12),0_1px_2px_rgba(255,255,255,0.45)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={openLeftSceneLightbox}
                              aria-label="চিত্রটি বড় করে দেখুন"
                              className="block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                            >
                              <WoodcutPlateArt
                                imageUrl={plateImageUrl}
                                sceneId={plateSceneId}
                                alt={plateAlt}
                                priority={true}
                                className="h-full w-full"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={openLeftSceneLightbox}
                              aria-label="বড় করে দেখুন"
                              className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-[3px] bg-[#161310]/80 px-2 py-1 text-[10.5px] font-medium text-[#FAF6EE] opacity-80 transition-opacity group-hover:opacity-100 cursor-pointer"
                            >
                              <Maximize2
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              <span>বড় করে দেখুন</span>
                            </button>
                          </div>
                        </div>

                        {/* Archival Scene Caption */}
                        <p
                          className={`font-literary mt-2 shrink-0 max-w-[320px] text-center text-[11.5px] leading-snug line-clamp-2 ${
                            isLeftEditorial
                              ? theme === 'night'
                                ? 'text-[#C6BDD4]'
                                : 'text-[#4B4456]'
                              : 'text-[var(--ink-secondary)]'
                          }`}
                        >
                          {leftImageBlock?.caption ? (
                            leftImageBlock.caption
                          ) : (
                            <>
                              <span
                                className={`font-semibold ${
                                  isLeftEditorial
                                    ? theme === 'night'
                                      ? 'text-[#EFEAF4]'
                                      : 'text-[#1E1B24]'
                                    : 'text-[var(--ink-primary)]'
                                }`}
                              >
                                {displayedLeftPage.illustration.plateNumber}
                              </span>
                              {' — '}
                              {displayedLeftPage.illustration.caption}
                            </>
                          )}
                        </p>
                      </div>
                    )}

                    {/* Left Classical Folio Footer */}
                    <div
                      className={`relative z-10 shrink-0 flex items-center justify-between pt-1.5 border-t text-[11px] tabular-nums ${
                        isLeftEditorial
                          ? theme === 'night'
                            ? 'border-white/10 text-[#B9AFC7]'
                            : 'border-[#EAE4F0] text-[#665C74]'
                          : 'border-[var(--desk-border)] text-[var(--ink-muted)]'
                      }`}
                    >
                      <span>পর্ব {toBengaliDigits(porbo.number)}</span>
                      <span aria-hidden="true" className="text-[9px] opacity-55">
                        ❖
                      </span>
                      {isDesignedPage(displayedLeftPage) ? (
                        <button
                          type="button"
                          onClick={() => onOpenLightbox(displayedLeftPage)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          <Maximize2 className="h-3 w-3" aria-hidden="true" />
                          <span>বড় করে দেখুন</span>
                        </button>
                      ) : isStructuredPage(displayedRightPage) ? (
                        <button
                          type="button"
                          onClick={() =>
                            setZoomedStructuredPage(displayedRightPage)
                          }
                          className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer ${
                            leftStyleTheme
                              ? leftStyleTheme.leftZoomLinkClass
                              : 'text-[var(--accent)]'
                          }`}
                        >
                          <Maximize2 className="h-3 w-3" aria-hidden="true" />
                          <span>ব্লক ও চার্ট জুম</span>
                        </button>
                      ) : (
                        <span>চিত্রপ্লেট</span>
                      )}
                    </div>

                    {/* Subtle Matching Themed Foot-Edge on Editorial Left Page */}
                    {leftStyleTheme && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[5px] overflow-hidden"
                      >
                        <div
                          className="absolute inset-0"
                          style={{
                            backgroundColor: leftStyleTheme.bannerPrimaryHex,
                          }}
                        />
                        <div
                          className="absolute inset-y-0 right-0 w-[68%]"
                          style={{
                            backgroundColor: leftStyleTheme.bannerAccentHex,
                            clipPath: 'polygon(14px 0, 100% 0, 100% 100%, 0 100%)',
                          }}
                        />
                      </div>
                    )}

                    {/* Soft Inner Gutter Shadow along Right Spine Edge */}
                    <div
                      aria-hidden="true"
                      className="gutter-shadow-left pointer-events-none absolute inset-y-0 right-0 z-20 w-12"
                    />

                    {/* Left Outer Corner Drag/Click Hotzone */}
                    {!isFirstPage && (
                      <div
                        role="button"
                        tabIndex={-1}
                        aria-label="আগের পৃষ্ঠায় যান"
                        onPointerDown={(e) => handleCornerPointerDown('left', e)}
                        onPointerMove={handleCornerPointerMove}
                        onPointerUp={handleCornerPointerUp}
                        className="group/corner absolute bottom-0 left-0 z-20 h-16 w-16 cursor-pointer touch-none"
                        title="আগের পৃষ্ঠা উল্টাতে ক্লিক বা টানুন"
                      >
                        <div className="corner-peel-left absolute bottom-0 left-0 h-5 w-5 opacity-45 group-hover/corner:h-9 group-hover/corner:w-9 group-hover/corner:opacity-90" />
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* RIGHT PAGE: Structured Styled Page (Inside Open Book) OR Classic Archival Prose */}
              {isStructuredPage(displayedRightPage) &&
              displayedRightPage.blocks ? (
                (() => {
                  const rightStyleTheme = getStructuredPageTheme(
                    displayedRightPage.designStyle,
                    theme
                  );
                  return (
                    <div
                      style={{ backgroundColor: rightStyleTheme.pageBgHex }}
                      className={`book-page-right-editorial relative flex min-h-0 flex-col overflow-hidden ${rightStyleTheme.bodyTextClass}`}
                    >
                      {/* Compact Editorial Utility Bar */}
                      <div
                        className={`relative z-10 shrink-0 flex items-center justify-between gap-2 px-4 py-1.5 border-b text-[11px] ${rightStyleTheme.utilityBarClass}`}
                      >
                        <span
                          className={`font-literary font-medium truncate ${rightStyleTheme.utilityTitleClass}`}
                        >
                          পর্ব {toBengaliDigits(porbo.number)} · {porbo.title}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setZoomedStructuredPage(displayedRightPage)
                            }
                            className={`inline-flex items-center gap-1 rounded-[3px] border px-2 py-0.5 text-[10.5px] font-semibold transition-colors cursor-pointer ${rightStyleTheme.zoomBtnClass}`}
                          >
                            <Maximize2 className="h-3 w-3" aria-hidden="true" />
                            <span>বড় জুম</span>
                          </button>
                          <span className="hidden lg:inline text-[10.5px] opacity-75 whitespace-nowrap">
                            বাক্যে ক্লিক করে শুনুন
                          </span>
                        </div>
                      </div>

                      {/* Fixed-Frame Styled Editorial Body (Static Headline & Footer, Scrollable Inner Text) */}
                      <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
                        <StructuredBlocksRenderer
                          blocks={displayedRightPage.blocks}
                          segments={displayedRightPage.segments}
                          isPorboOpener={displayedRightPage.isPorboOpener}
                          porboTitle={porbo.title}
                          porboNumber={porbo.number}
                          pageNumber={displayedRightPage.pageNumber}
                          totalPages={totalPages}
                          chapterMotif={displayedRightPage.chapterMotif}
                          designStyle={displayedRightPage.designStyle}
                          visualType={displayedRightPage.visualType}
                          fallbackSourceLine={displayedRightPage.sourceLine}
                          fontScale={fontScale}
                          theme={theme}
                          activeSegmentId={activeSegmentId}
                          activeSegmentProgress={activeSegmentProgress}
                          isPlaying={isPlaying}
                          glossary={story.glossary}
                          hideFirstImageBlock={true}
                          compactWidth={true}
                          transparentBg={true}
                          fixedFrame={true}
                          bodyScrollRef={rightPageScrollRef}
                          citationsContent={renderPageDalilSection(
                            displayedRightPageCitations
                          )}
                          footerExtraContent={
                            displayedRightPage.pageNumber === totalPages
                              ? renderDesktopEndOfPorboCard()
                              : undefined
                          }
                          onSeekSegment={onSeekSegment}
                          onSelectGlossary={onSelectGlossary}
                          onSelectCitation={handleOpenCitation}
                        />
                      </div>

                      {/* Soft Inner Gutter Shadow along Left Spine Edge */}
                      <div
                        aria-hidden="true"
                        className="gutter-shadow-right pointer-events-none absolute inset-y-0 left-0 z-20 w-12"
                      />

                  {/* Right Outer Corner Drag/Click Hotzone */}
                  {!isLastPage && (
                    <div
                      role="button"
                      tabIndex={-1}
                      aria-label="পরবর্তী পৃষ্ঠায় যান"
                      onPointerDown={(e) => handleCornerPointerDown('right', e)}
                      onPointerMove={handleCornerPointerMove}
                      onPointerUp={handleCornerPointerUp}
                      className="group/corner absolute right-0 bottom-0 z-20 h-16 w-16 cursor-pointer touch-none"
                      title="পরবর্তী পৃষ্ঠা উল্টাতে ক্লিক বা টানুন"
                    >
                      <div className="corner-peel-right absolute right-0 bottom-0 h-5 w-5 opacity-45 group-hover/corner:h-9 group-hover/corner:w-9 group-hover/corner:opacity-90" />
                    </div>
                  )}
                </div>
                  );
                })()
              ) : (
                <div className="paper-texture book-page-right relative flex min-h-0 flex-col justify-between px-5 py-4 lg:px-7 lg:py-5">
                  {/* Running Header */}
                  <div className="relative z-10 shrink-0 flex items-center justify-between gap-2 pb-2 border-b border-[var(--desk-border)]">
                    <span className="font-literary text-[11px] font-medium text-[var(--accent)] truncate">
                      পর্ব {toBengaliDigits(porbo.number)} · {porbo.title}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10.5px] text-[var(--ink-muted)] whitespace-nowrap">
                        {isDesignedPage(displayedRightPage)
                          ? 'অডিও পাঠ · বাক্যে ক্লিক করুন'
                          : 'বাক্যে ক্লিক করে শুনুন'}
                      </span>
                    </div>
                  </div>

                  {/* Story Body (Internally Scrollable if Large Font Overflows) */}
                  <div
                    ref={rightPageScrollRef}
                    className="book-page-scroll relative z-10 my-2.5 flex min-h-0 flex-1 flex-col overflow-y-auto pr-1.5"
                  >
                    <div className="my-auto py-0.5">
                      {displayedRightPage.isPorboOpener && (
                        <div className="mb-3 pb-2 border-b border-[var(--desk-border)]">
                          {displayedRightPage.chapterMotif && (
                            <p className="text-[11px] font-medium text-[var(--accent)]">
                              {displayedRightPage.chapterMotif}
                            </p>
                          )}
                          <h2
                            className="font-literary mt-0.5 text-xl font-bold text-[var(--ink-primary)]"
                            style={{ textWrap: 'balance' }}
                          >
                            {porbo.title}
                          </h2>
                        </div>
                      )}

                      <InteractiveProse
                        segments={displayedRightPage.segments}
                        isPorboOpener={displayedRightPage.isPorboOpener}
                        fontScale={fontScale}
                        activeSegmentId={activeSegmentId}
                        activeSegmentProgress={activeSegmentProgress}
                        isPlaying={isPlaying}
                        glossary={story.glossary}
                        onSeekSegment={onSeekSegment}
                        onSelectGlossary={onSelectGlossary}
                        onSelectCitation={handleOpenCitation}
                      />

                      {/* Collapsible Page Dalil / Footnotes Drawer (only when page has citations) */}
                      {renderPageDalilSection(displayedRightPageCitations)}

                      {/* Per-Page Source / Reference Line */}
                      {!isDesignedPage(displayedRightPage) &&
                        displayedRightPage.sourceLine && (
                          <p className="mt-3 border-t border-[var(--desk-border)]/70 pt-2 text-[11px] italic leading-snug text-[var(--ink-muted)]">
                            {displayedRightPage.sourceLine}
                          </p>
                        )}

                      {/* End-of-Porbo Archival Transition Card */}
                      {displayedRightPage.pageNumber === totalPages &&
                        renderDesktopEndOfPorboCard()}
                    </div>
                  </div>

                  {/* Right Classical Folio Footer */}
                  <div className="relative z-10 shrink-0 flex items-center justify-between pt-2 border-t border-[var(--desk-border)] text-[11px] text-[var(--ink-muted)] tabular-nums">
                    <span>দাগানো শব্দে শব্দার্থ</span>
                    <span className="font-literary font-semibold text-[var(--ink-secondary)]">
                      — {toBengaliDigits(displayedRightPage.pageNumber)} /{' '}
                      {toBengaliDigits(totalPages)} —
                    </span>
                  </div>

                  {/* Soft Inner Gutter Shadow along Left Spine Edge */}
                  <div
                    aria-hidden="true"
                    className="gutter-shadow-right pointer-events-none absolute inset-y-0 left-0 z-20 w-12"
                  />

                  {/* Right Outer Corner Drag/Click Hotzone */}
                  {!isLastPage && (
                    <div
                      role="button"
                      tabIndex={-1}
                      aria-label="পরবর্তী পৃষ্ঠায় যান"
                      onPointerDown={(e) => handleCornerPointerDown('right', e)}
                      onPointerMove={handleCornerPointerMove}
                      onPointerUp={handleCornerPointerUp}
                      className="group/corner absolute right-0 bottom-0 z-20 h-16 w-16 cursor-pointer touch-none"
                      title="পরবর্তী পৃষ্ঠা উল্টাতে ক্লিক বা টানুন"
                    >
                      <div className="corner-peel-right absolute right-0 bottom-0 h-5 w-5 opacity-45 group-hover/corner:h-9 group-hover/corner:w-9 group-hover/corner:opacity-90" />
                    </div>
                  )}
                </div>
              )}

              {/* Center Spine Binding Valley (Always visible for authentic open-book fold) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-[3px] -translate-x-1/2 bg-gradient-to-r from-black/25 via-black/45 to-black/20"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-[calc(50%+2px)] z-20 w-px bg-white/15"
              />

              {/* Live Corner-Drag 3D Preview Tilt */}
              {dragTiltDeg && !flipState && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-0 z-30 w-1/2 paper-texture border border-[var(--desk-border)] shadow-2xl ${
                    dragTiltDeg.side === 'right' ? 'right-0' : 'left-0'
                  }`}
                  style={{
                    transformOrigin:
                      dragTiltDeg.side === 'right'
                        ? 'left center'
                        : 'right center',
                    transform:
                      dragTiltDeg.side === 'right'
                        ? `rotateY(-${dragTiltDeg.deg}deg)`
                        : `rotateY(${dragTiltDeg.deg}deg)`,
                  }}
                />
              )}

              {/* Animated 3D Turning Page Leaf */}
              {flipState && (
                <div
                  aria-hidden="true"
                  className={`book-leaf-3d pointer-events-none absolute inset-y-0 z-30 w-1/2 ${
                    flipState.direction === 'next'
                      ? 'right-0 animate-flip-next'
                      : 'left-0 animate-flip-prev'
                  }`}
                >
                  {/* Front Face of Turning Leaf */}
                  <div className="book-leaf-face paper-texture absolute inset-0 border-x border-[var(--desk-border)] p-6 shadow-xl flex flex-col justify-between overflow-hidden">
                    {flipState.direction === 'next' ? (
                      <>
                        <div className="text-[11px] text-[var(--ink-muted)] border-b border-[var(--desk-border)] pb-2">
                          পর্ব {toBengaliDigits(porbo.number)} · {porbo.title}
                        </div>
                        <div className="font-literary text-sm leading-relaxed text-[var(--ink-secondary)] opacity-75 line-clamp-6">
                          {flipState.fromPage.segments
                            .map((s) => s.text)
                            .join(' ')}
                        </div>
                        <div className="text-right text-xs text-[var(--ink-muted)]">
                          পৃষ্ঠা {toBengaliDigits(flipState.fromPage.pageNumber)}
                        </div>
                      </>
                    ) : (
                      (() => {
                        const fromPlate = resolvePagePlateInfo(flipState.fromPage);
                        return (
                          <div className="flex h-full items-center justify-center p-4">
                            <div className="aspect-[3/4] h-full max-h-[300px] opacity-90">
                              <WoodcutPlateArt
                                imageUrl={fromPlate.imageUrl}
                                sceneId={fromPlate.sceneId}
                                alt=""
                                fit={
                                  isDesignedPage(flipState.fromPage)
                                    ? 'contain'
                                    : 'cover'
                                }
                                showFrame={!isDesignedPage(flipState.fromPage)}
                                priority={true}
                                className="h-full w-full"
                              />
                            </div>
                          </div>
                        );
                      })()
                    )}
                    <div
                      className={
                        flipState.direction === 'next'
                          ? 'gutter-shadow-right absolute inset-y-0 left-0 w-12'
                          : 'gutter-shadow-left absolute inset-y-0 right-0 w-12'
                      }
                    />
                  </div>

                  {/* Back Face of Turning Leaf */}
                  <div className="book-leaf-face book-leaf-back paper-texture absolute inset-0 border-x border-[var(--desk-border)] p-6 shadow-xl flex flex-col justify-between overflow-hidden">
                    {flipState.direction === 'next' ? (
                      (() => {
                        const toPlate = resolvePagePlateInfo(flipState.toPage);
                        return (
                          <div className="flex h-full items-center justify-center p-4">
                            <div className="aspect-[3/4] h-full max-h-[300px] opacity-90">
                              <WoodcutPlateArt
                                imageUrl={toPlate.imageUrl}
                                sceneId={toPlate.sceneId}
                                alt=""
                                fit={
                                  isDesignedPage(flipState.toPage)
                                    ? 'contain'
                                    : 'cover'
                                }
                                showFrame={!isDesignedPage(flipState.toPage)}
                                priority={true}
                                className="h-full w-full"
                              />
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <>
                        <div className="text-[11px] text-[var(--ink-muted)] border-b border-[var(--desk-border)] pb-2">
                          পর্ব {toBengaliDigits(porbo.number)} · {porbo.title}
                        </div>
                        <div className="font-literary text-sm leading-relaxed text-[var(--ink-secondary)] opacity-75 line-clamp-6">
                          {flipState.toPage.segments
                            .map((s) => s.text)
                            .join(' ')}
                        </div>
                        <div className="text-right text-xs text-[var(--ink-muted)]">
                          পৃষ্ঠা {toBengaliDigits(flipState.toPage.pageNumber)}
                        </div>
                      </>
                    )}
                    <div
                      className={
                        flipState.direction === 'next'
                          ? 'gutter-shadow-left absolute inset-y-0 right-0 w-12'
                          : 'gutter-shadow-right absolute inset-y-0 left-0 w-12'
                      }
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Next Spread Button */}
        <button
          type="button"
          onClick={turnNext}
          disabled={isLastPage}
          aria-label="পরবর্তী পৃষ্ঠা"
          title="পরবর্তী পৃষ্ঠা (→)"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--desk-border)] bg-[var(--paper-bg)]/95 text-[var(--ink-primary)] shadow-sm transition-all hover:border-[var(--accent)] hover:text-[var(--accent)] hover:scale-105 disabled:opacity-25 disabled:pointer-events-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Mobile: Single-Page Tactile Book View */}
      <div
        className="book-stage-3d relative z-10 md:hidden w-full max-w-lg"
        onTouchStart={handleMobileTouchStart}
        onTouchEnd={handleMobileTouchEnd}
      >
        <div
          data-book-mood={atmosphereMood}
          className="book-mobile-shell relative rounded-[6px] border border-[#2d2219]/25 bg-[#32261d] p-[4px]"
          style={{
            boxShadow: '0 16px 32px -10px var(--book-shadow)',
          }}
        >
          <div
            className={
              isMobileStructured
                ? `relative flex flex-col rounded-[3px] overflow-hidden ${
                    hasJourneyStrip
                      ? 'h-[clamp(390px,calc(100dvh-235px),590px)]'
                      : 'h-[clamp(410px,calc(100dvh-210px),620px)]'
                  } ${getStructuredPageTheme(currentPage.designStyle, theme).bodyTextClass}`
                : `paper-texture relative rounded-[3px] overflow-hidden ${
                    isDesignedPage(currentPage)
                      ? 'px-2.5 py-3 sm:px-4 sm:py-4'
                      : 'p-4 sm:p-5'
                  }`
            }
            style={
              isMobileStructured
                ? {
                    backgroundColor: getStructuredPageTheme(
                      currentPage.designStyle,
                      theme
                    ).pageBgHex,
                  }
                : undefined
            }
          >
            {/* Mobile Running Header */}
            <div
              className={`shrink-0 flex items-center justify-between gap-2 pb-2.5 border-b ${
                isMobileStructured
                  ? `px-3.5 pt-2.5 ${getStructuredPageTheme(currentPage.designStyle, theme).utilityBarClass}`
                  : 'border-[var(--desk-border)]'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`text-xs font-medium truncate ${
                    isMobileStructured
                      ? getStructuredPageTheme(currentPage.designStyle, theme)
                          .utilityTitleClass
                      : 'text-[var(--accent)]'
                  }`}
                >
                  পর্ব {toBengaliDigits(porbo.number)} · {porbo.title}
                </span>
                {isDesignedPage(currentPage) && (
                  <span className="shrink-0 rounded-[2px] border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                    ডিজাইনড
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {isStructuredPage(currentPage) && (
                  <button
                    type="button"
                    onClick={() => setZoomedStructuredPage(currentPage)}
                    aria-label="চার্ট ও লেখা জুম করুন"
                    className="inline-flex h-8 items-center gap-1 rounded-[3px] border border-[var(--desk-border)] bg-[var(--paper-alt)] px-2 text-[11px] font-medium text-[var(--accent)] cursor-pointer"
                  >
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    <span>জুম</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleBookmark}
                  aria-label={
                    isBookmarked ? 'বুকমার্ক সরান' : 'পৃষ্ঠা বুকমার্ক করুন'
                  }
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] transition-colors cursor-pointer ${
                    isBookmarked
                      ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  <Bookmark
                    className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`}
                  />
                </button>
              </div>
            </div>

            {/* Designed Full Page OR Structured Blocks Page OR Standard Illustration Plate (Mobile) */}
            {isDesignedPage(currentPage) ? (
              (() => {
                const mobileActiveSeg: AudioSegment | null =
                  (activeSegmentId
                    ? currentPage.segments.find(
                        (s) => s.id === activeSegmentId
                      )
                    : null) ?? null;
                const mobileHasAnyBoxes = currentPage.segments.some((s) =>
                  Boolean(s.box && s.box.w > 0 && s.box.h > 0)
                );
                const showMobileCaptionStrip = Boolean(
                  (mobileActiveSeg && !mobileActiveSeg.box) ||
                    (!mobileActiveSeg &&
                      !mobileHasAnyBoxes &&
                      currentPage.segments[0]?.text)
                );
                return (
                  <div
                    onContextMenu={(e) => e.preventDefault()}
                    onDragStart={(e) => e.preventDefault()}
                    className="mt-2.5 select-none"
                  >
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => onOpenLightbox(currentPage)}
                        className="flex w-full items-center justify-center overflow-hidden rounded-[2px] cursor-zoom-in"
                        aria-label="ডিজাইনড পৃষ্ঠাটি বড় করে দেখুন"
                      >
                        <DesignedPageCanvas
                          imageUrl={getDesignedImageUrl(currentPage)}
                          alt={
                            currentPage.illustration.alt ||
                            `${story.title} — পৃষ্ঠা ${toBengaliDigits(currentPage.pageNumber)}`
                          }
                          activeBox={mobileActiveSeg?.box}
                          sizeMode="fit-width"
                          maxHeightCss="74dvh"
                          className="rounded-[2px] border border-[var(--desk-border)] bg-[var(--paper-bg)]"
                          priority
                        />
                      </button>
                    </div>

                    {/* Caption Strip below Designed Page when active sentence has no highlight box */}
                    {showMobileCaptionStrip && (
                      <div className="mt-2">
                        {mobileActiveSeg ? (
                          <div className="rounded-[4px] border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--ink-primary)]">
                            <span className="font-literary font-medium">
                              {mobileActiveSeg.text}
                            </span>
                          </div>
                        ) : (
                          currentPage.segments[0]?.text && (
                            <button
                              type="button"
                              onClick={() =>
                                onSeekSegment(currentPage.segments[0].id)
                              }
                              className="block w-full rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)]/90 px-3 py-1.5 text-left text-[11.5px] leading-snug text-[var(--ink-secondary)] hover:border-[var(--accent)]/45 transition-colors cursor-pointer line-clamp-2"
                            >
                              <span className="font-literary">
                                {currentPage.segments[0].text}
                              </span>
                            </button>
                          )
                        )}
                      </div>
                    )}

                    <div className="mt-2 flex items-center justify-between gap-2 px-0.5 text-[11px] text-[var(--ink-muted)]">
                      <span>ছবিতে ট্যাপ করে জুম করুন</span>
                      <button
                        type="button"
                        onClick={() => onOpenLightbox(currentPage)}
                        aria-label="বড় করে দেখুন"
                        className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--desk-border)] bg-[var(--paper-alt)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)] cursor-pointer"
                      >
                        <Maximize2 className="h-3 w-3" aria-hidden="true" />
                        <span>বড় করে দেখুন</span>
                      </button>
                    </div>

                    {currentPage.sourceLine && (
                      <p className="mt-2 border-t border-[var(--desk-border)]/70 pt-1.5 text-[11px] italic leading-snug text-[var(--ink-muted)]">
                        {currentPage.sourceLine}
                      </p>
                    )}

                    {/* Collapsible Page Dalil / Footnotes Drawer (Mobile Designed Page) */}
                    {renderPageDalilSection(currentPageCitations)}
                  </div>
                );
              })()
            ) : isMobileStructured && currentPage.blocks ? (
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <StructuredBlocksRenderer
                  blocks={currentPage.blocks}
                  segments={currentPage.segments}
                  isPorboOpener={currentPage.isPorboOpener}
                  porboTitle={porbo.title}
                  porboNumber={porbo.number}
                  pageNumber={currentPage.pageNumber}
                  totalPages={totalPages}
                  chapterMotif={currentPage.chapterMotif}
                  designStyle={currentPage.designStyle}
                  visualType={currentPage.visualType}
                  fallbackSourceLine={currentPage.sourceLine}
                  fallbackSceneIllustration={currentPage.illustration}
                  fontScale={fontScale}
                  theme={theme}
                  activeSegmentId={activeSegmentId}
                  activeSegmentProgress={activeSegmentProgress}
                  isPlaying={isPlaying}
                  glossary={story.glossary}
                  hideFirstImageBlock={false}
                  compactWidth={true}
                  transparentBg={true}
                  fixedFrame={true}
                  pinFirstSceneAboveScroll={true}
                  bodyScrollRef={mobileScrollRef}
                  onOpenSceneLightbox={() => {
                    const firstImg = getFirstImageBlock(currentPage);
                    if (firstImg) {
                      onOpenLightbox({
                        ...currentPage,
                        illustration: {
                          ...currentPage.illustration,
                          imageUrl: firstImg.imageUrl,
                          woodcutSvgScene:
                            firstImg.woodcutSvgScene ??
                            currentPage.illustration.woodcutSvgScene,
                          caption:
                            firstImg.caption ??
                            currentPage.illustration.caption,
                          alt:
                            firstImg.alt ||
                            firstImg.caption ||
                            currentPage.illustration.alt,
                        },
                      });
                    } else {
                      onOpenLightbox(currentPage);
                    }
                  }}
                  citationsContent={renderPageDalilSection(currentPageCitations)}
                  footerExtraContent={
                    isLastPage ? (
                      <div className="mt-2 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] p-3.5 text-[var(--ink-primary)]">
                        <p className="text-xs font-medium text-[var(--accent)]">
                          পর্ব {toBengaliDigits(porbo.number)} সমাপ্ত
                        </p>
                        <p className="font-literary mt-1 text-sm font-semibold text-[var(--ink-primary)]">
                          {nextPorbo
                            ? `পরবর্তী: পর্ব ${toBengaliDigits(nextPorbo.number)} — ${nextPorbo.title}`
                            : 'সম্পূর্ণ উপাখ্যানটি সমাপ্ত হয়েছে।'}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {onCompletePorbo && (
                            <button
                              type="button"
                              onClick={onCompletePorbo}
                              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)]"
                            >
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>পর্ব সম্পন্ন</span>
                            </button>
                          )}
                          {nextPorbo ? (
                            <button
                              type="button"
                              onClick={onNextPorbo}
                              className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
                            >
                              <span>পরবর্তী পর্ব পড়ুন</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={onBackToShelf}
                              className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
                            >
                              <span>গ্রন্থাগারে ফিরুন</span>
                            </button>
                          )}
                          {autoAdvanceSeconds !== null && nextPorbo && (
                            <button
                              type="button"
                              onClick={onCancelAutoAdvance}
                              className="text-xs text-[var(--ink-secondary)] underline"
                            >
                              {toBengaliDigits(autoAdvanceSeconds)} সে. (বাতিল)
                            </button>
                          )}
                        </div>
                      </div>
                    ) : undefined
                  }
                  onSeekSegment={onSeekSegment}
                  onSelectGlossary={onSelectGlossary}
                  onSelectCitation={handleOpenCitation}
                />
              </div>
            ) : (
              <>
                <div
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                  className="mt-3.5 select-none"
                >
                  <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-[2px] select-none">
                    <button
                      type="button"
                      onClick={() => onOpenLightbox(currentPage)}
                      className="block h-full w-full cursor-zoom-in"
                      aria-label="চিত্রটি বড় করে দেখুন"
                    >
                      <WoodcutPlateArt
                        imageUrl={currentPage.illustration.imageUrl}
                        sceneId={currentPage.illustration.woodcutSvgScene}
                        alt={currentPage.illustration.alt}
                        priority={true}
                        className="h-full w-full"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenLightbox(currentPage)}
                      aria-label="বড় করে দেখুন"
                      className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-[3px] bg-[#161310]/80 px-2 py-1 text-[11px] text-[#FAF6EE]"
                    >
                      <Maximize2 className="h-3 w-3" />
                      <span>জুম</span>
                    </button>
                  </div>
                  <p className="font-literary mt-2 text-center text-xs text-[var(--ink-secondary)]">
                    <strong className="text-[var(--ink-primary)]">
                      {currentPage.illustration.plateNumber}
                    </strong>
                    {' — '}
                    {currentPage.illustration.caption}
                  </p>
                </div>

                {/* Prose Block (Normal Page) */}
                <div className="mt-4 pt-3.5 border-t border-[var(--desk-border)]">
                  {currentPage.isPorboOpener && (
                    <h2 className="font-literary mb-3 text-xl font-bold text-[var(--ink-primary)]">
                      {porbo.title}
                    </h2>
                  )}
                  <InteractiveProse
                    segments={currentPage.segments}
                    isPorboOpener={currentPage.isPorboOpener}
                    fontScale={fontScale}
                    activeSegmentId={activeSegmentId}
                    activeSegmentProgress={activeSegmentProgress}
                    isPlaying={isPlaying}
                    glossary={story.glossary}
                    onSeekSegment={onSeekSegment}
                    onSelectGlossary={onSelectGlossary}
                    onSelectCitation={handleOpenCitation}
                  />

                  {/* Collapsible Page Dalil / Footnotes Drawer (Mobile) */}
                  {renderPageDalilSection(currentPageCitations)}

                  {/* Per-Page Source / Reference Line */}
                  {currentPage.sourceLine && (
                    <p className="mt-3 border-t border-[var(--desk-border)]/70 pt-2 text-[11px] italic leading-snug text-[var(--ink-muted)]">
                      {currentPage.sourceLine}
                    </p>
                  )}
                </div>
              </>
            )}

            {/* End of Porbo Card (Non-Structured Mobile) & Static Mobile Page Controls */}
            <div
              className={
                isMobileStructured
                  ? `shrink-0 border-t px-3.5 py-2 ${
                      theme === 'night'
                        ? 'border-white/10 bg-[#1C1924]'
                        : 'border-[#EAE4F0] bg-[#FAF9FC]'
                    }`
                  : ''
              }
            >
              {!isMobileStructured && isLastPage && (
                <div className="mt-5 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] p-3.5 text-[var(--ink-primary)]">
                  <p className="text-xs font-medium text-[var(--accent)]">
                    পর্ব {toBengaliDigits(porbo.number)} সমাপ্ত
                  </p>
                  <p className="font-literary mt-1 text-sm font-semibold text-[var(--ink-primary)]">
                    {nextPorbo
                      ? `পরবর্তী: পর্ব ${toBengaliDigits(nextPorbo.number)} — ${nextPorbo.title}`
                      : 'সম্পূর্ণ উপাখ্যানটি সমাপ্ত হয়েছে।'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {onCompletePorbo && (
                      <button
                        type="button"
                        onClick={onCompletePorbo}
                        className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)]"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>পর্ব সম্পন্ন</span>
                      </button>
                    )}
                    {nextPorbo ? (
                      <button
                        type="button"
                        onClick={onNextPorbo}
                        className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
                      >
                        <span>পরবর্তী পর্ব পড়ুন</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onBackToShelf}
                        className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)]"
                      >
                        <span>গ্রন্থাগারে ফিরুন</span>
                      </button>
                    )}
                    {autoAdvanceSeconds !== null && nextPorbo && (
                      <button
                        type="button"
                        onClick={onCancelAutoAdvance}
                        className="text-xs text-[var(--ink-secondary)] underline"
                      >
                        {toBengaliDigits(autoAdvanceSeconds)} সে. (বাতিল)
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Mobile Page Controls */}
              <div
                className={`flex items-center justify-between gap-2 ${
                  isMobileStructured
                    ? ''
                    : 'mt-5 border-t border-[var(--desk-border)] pt-3'
                }`}
              >
                <button
                  type="button"
                  onClick={turnPrev}
                  disabled={isFirstPage}
                  className={`inline-flex items-center gap-1 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] px-3 text-xs font-medium text-[var(--ink-primary)] disabled:opacity-35 ${
                    isMobileStructured ? 'h-9' : 'h-11'
                  }`}
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>আগের</span>
                </button>

                <span
                  className={`text-xs font-medium tabular-nums ${
                    isMobileStructured
                      ? theme === 'night'
                        ? 'text-[#C6BED4]'
                        : 'text-[#5C5366]'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  পৃষ্ঠা {toBengaliDigits(currentPage.pageNumber)} /{' '}
                  {toBengaliDigits(totalPages)}
                </span>

                <button
                  type="button"
                  onClick={turnNext}
                  disabled={isLastPage}
                  className={`inline-flex items-center gap-1 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] px-3 text-xs font-medium text-[var(--ink-primary)] disabled:opacity-35 ${
                    isMobileStructured ? 'h-9' : 'h-11'
                  }`}
                >
                  <span>পরের</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Mobile 3D Flip Overlay */}
            {flipState && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-20 paper-texture border border-[var(--desk-border)] shadow-xl ${
                  flipState.direction === 'next'
                    ? 'animate-mobile-flip-next'
                    : 'animate-mobile-flip-prev'
                }`}
              />
            )}
          </div>
        </div>
      </div>

      {/* Quiet Page Indicator Dots Below Book */}
      <div
        className="relative z-10 mt-2.5 flex items-center justify-center gap-1.5"
        role="tablist"
        aria-label="পৃষ্ঠা নির্বাচন"
      >
        {porbo.pages.map((p, idx) => {
          const active = idx === pageIndex;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`পৃষ্ঠা ${toBengaliDigits(p.pageNumber)}`}
              onClick={() =>
                onGoToPage(idx, idx > pageIndex ? 'next' : 'prev')
              }
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                active
                  ? 'w-6 bg-[var(--accent)]'
                  : 'w-1.5 bg-[var(--ink-muted)]/35 hover:bg-[var(--ink-muted)]/70'
              }`}
            />
          );
        })}
      </div>

      {/* Subtle Authentic Reference Citation (when configured on book) */}
      {story.sourceRefBn && (
        <div className="relative z-10 mt-2 flex items-center justify-center px-4">
          <p className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--desk-border)]/80 bg-[var(--paper-alt)]/75 px-3 py-0.5 text-[11px] text-[var(--ink-secondary)]">
            <BookOpen
              className="h-3 w-3 shrink-0 text-[var(--accent)]"
              aria-hidden="true"
            />
            <span className="truncate">{story.sourceRefBn}</span>
          </p>
        </div>
      )}
      {/* Archival Dalil / Footnote Modal (Desktop) & Bottom Sheet (Mobile) */}
      <DalilPopover
        citation={activeCitation}
        pageCitations={currentPageCitations}
        onSelectCitation={setActiveCitation}
        onClose={() => setActiveCitation(null)}
      />

      {/* Crisp Vector Zoom Modal for Structured Pages */}
      <StructuredPageZoomModal
        page={zoomedStructuredPage}
        porboNumber={porbo.number}
        porboTitle={porbo.title}
        totalPages={totalPages}
        fontScale={fontScale}
        theme={theme}
        activeSegmentId={activeSegmentId}
        activeSegmentProgress={activeSegmentProgress}
        isPlaying={isPlaying}
        glossary={story.glossary}
        onSeekSegment={onSeekSegment}
        onSelectGlossary={onSelectGlossary}
        onSelectCitation={handleOpenCitation}
        onClose={() => setZoomedStructuredPage(null)}
      />
    </div>
  );
};
