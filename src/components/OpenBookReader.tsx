import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  RotateCcw,
} from 'lucide-react';
import type {
  BookPage,
  GlossaryTerm,
  Porbo,
  Story,
} from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import { WoodcutPlateArt } from './WoodcutPlateArt';
import { InteractiveProse } from './InteractiveProse';

interface OpenBookReaderProps {
  story: Story;
  porbo: Porbo;
  nextPorbo: Porbo | null;
  pageIndex: number;
  fontScale: number;
  activeSegmentId: string | null;
  activeSegmentProgress: number;
  isPlaying: boolean;
  isBookmarked: boolean;
  autoAdvanceSeconds: number | null;
  onCancelAutoAdvance: () => void;
  onGoToPage: (newPageIndex: number, direction?: 'next' | 'prev') => void;
  onNextPorbo: () => void;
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

export const OpenBookReader: React.FC<OpenBookReaderProps> = ({
  story,
  porbo,
  nextPorbo,
  pageIndex,
  fontScale,
  activeSegmentId,
  activeSegmentProgress,
  isPlaying,
  isBookmarked,
  autoAdvanceSeconds,
  onCancelAutoAdvance,
  onGoToPage,
  onNextPorbo,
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

  const [flipState, setFlipState] = useState<FlipAnimationState | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const prevPageRef = useRef<{ porboId: string; pageIndex: number }>({
    porboId: porbo.id,
    pageIndex,
  });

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
  const leftStackWidth = Math.max(4, Math.min(14, 4 + pageIndex * 2));
  const rightStackWidth = Math.max(
    4,
    Math.min(14, 4 + (totalPages - 1 - pageIndex) * 2)
  );

  // Determine which base pages sit underneath during an active 3D flip
  const displayedLeftPage =
    flipState?.direction === 'next' ? flipState.fromPage : currentPage;
  const displayedRightPage =
    flipState?.direction === 'prev' ? flipState.fromPage : currentPage;

  return (
    <div className="relative mx-auto flex w-full max-w-[1160px] flex-col items-center px-3 sm:px-6">
      {/* Desktop / Tablet: Realistic 2-Page Open Book Spread */}
      <div className="hidden md:flex w-full items-center justify-center gap-3 lg:gap-5">
        {/* Previous Spread Button */}
        <button
          type="button"
          onClick={turnPrev}
          disabled={isFirstPage}
          aria-label="আগের পৃষ্ঠা"
          title="আগের পৃষ্ঠা (←)"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] shadow-sm transition-all hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-30 disabled:pointer-events-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        {/* Physical Hardbound Book Shell */}
        <div className="book-stage-3d relative w-full max-w-[1000px]">
          <div
            className="relative rounded-[7px] border border-[#2d2219]/30 bg-[#32261d] p-[6px] lg:p-[8px]"
            style={{
              boxShadow:
                '0 24px 52px -14px var(--book-shadow), 0 8px 20px -6px var(--book-shadow)',
            }}
          >
            {/* Left Layered Paper Edge Thickness */}
            <div
              aria-hidden="true"
              className="paper-stack-left absolute top-[8px] bottom-[8px] left-[4px] z-10 rounded-l-[2px] border-l border-[var(--desk-border)] transition-all duration-300"
              style={{ width: `${leftStackWidth}px` }}
            />

            {/* Right Layered Paper Edge Thickness */}
            <div
              aria-hidden="true"
              className="paper-stack-right absolute top-[8px] bottom-[8px] right-[4px] z-10 rounded-r-[2px] border-r border-[var(--desk-border)] transition-all duration-300"
              style={{ width: `${rightStackWidth}px` }}
            />

            {/* Two-Page Spread Canvas */}
            <div
              className="relative grid grid-cols-2 min-h-[590px] lg:min-h-[630px] rounded-[3px] overflow-hidden"
              style={{
                marginLeft: `${Math.max(0, leftStackWidth - 4)}px`,
                marginRight: `${Math.max(0, rightStackWidth - 4)}px`,
              }}
            >
              {/* LEFT PAGE: Archival Illustration Plate */}
              <div className="paper-texture relative flex flex-col justify-between p-6 lg:p-8 border-r border-[var(--desk-border)]">
                {/* Running Header + Bookmark Ribbon */}
                <div className="relative z-10 flex items-center justify-between gap-2 pb-3 border-b border-[var(--desk-border)]">
                  <span className="text-[11px] tracking-wide text-[var(--ink-muted)] truncate">
                    {story.title}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleBookmark}
                    aria-label={
                      isBookmarked ? 'বুকমার্ক সরান' : 'এই পৃষ্ঠা বুকমার্ক করুন'
                    }
                    title={
                      isBookmarked ? 'বুকমার্ক সরান' : 'এই পৃষ্ঠা বুকমার্ক করুন'
                    }
                    className={`inline-flex items-center gap-1.5 rounded-[3px] px-2 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isBookmarked
                        ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isBookmarked ? 'বুকমার্ক করা' : 'বুকমার্ক'}</span>
                  </button>
                </div>

                {/* Plate Artwork + Zoom Affordance */}
                <div className="relative z-10 my-4 flex flex-1 flex-col items-center justify-center">
                  <div className="group relative w-full max-w-[340px] aspect-[3/4]">
                    <button
                      type="button"
                      onClick={() => onOpenLightbox(displayedLeftPage)}
                      aria-label="চিত্রটি বড় করে দেখুন"
                      className="block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      <WoodcutPlateArt
                        imageUrl={displayedLeftPage.illustration.imageUrl}
                        sceneId={displayedLeftPage.illustration.woodcutSvgScene}
                        alt={displayedLeftPage.illustration.alt}
                        className="h-full w-full shadow-xs"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenLightbox(displayedLeftPage)}
                      aria-label="বড় করে দেখুন"
                      className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-[3px] bg-[#161310]/78 px-2.5 py-1.5 text-[11px] font-medium text-[#FAF6EE] opacity-85 transition-opacity group-hover:opacity-100 cursor-pointer"
                    >
                      <Maximize2 className="h-3 w-3" aria-hidden="true" />
                      <span>বড় করে দেখুন</span>
                    </button>
                  </div>

                  {/* Archival Figure Caption */}
                  <p className="font-literary mt-3.5 max-w-[340px] text-center text-xs leading-relaxed text-[var(--ink-secondary)]">
                    <span className="font-semibold text-[var(--ink-primary)]">
                      {displayedLeftPage.illustration.plateNumber}
                    </span>
                    {' — '}
                    {displayedLeftPage.illustration.caption}
                  </p>
                </div>

                {/* Left Footer */}
                <div className="relative z-10 flex items-center justify-between pt-2.5 border-t border-[var(--desk-border)] text-[11px] text-[var(--ink-muted)] tabular-nums">
                  <span>পর্ব {toBengaliDigits(porbo.number)}</span>
                  <span>কাঠখোদাই প্লেট</span>
                </div>

                {/* Soft Inner Gutter Shadow along Right Edge */}
                <div
                  aria-hidden="true"
                  className="gutter-shadow-left pointer-events-none absolute inset-y-0 right-0 w-10"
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
                    className="group/corner absolute bottom-0 left-0 z-20 h-20 w-20 cursor-pointer touch-none"
                    title="আগের পৃষ্ঠা উল্টাতে ক্লিক বা টানুন"
                  >
                    <div className="corner-peel-left absolute bottom-0 left-0 h-5 w-5 opacity-45 group-hover/corner:h-10 group-hover/corner:w-10 group-hover/corner:opacity-90" />
                  </div>
                )}
              </div>

              {/* RIGHT PAGE: Typeset Bengali Story Prose */}
              <div className="paper-texture relative flex flex-col justify-between p-6 lg:p-8">
                {/* Running Header */}
                <div className="relative z-10 flex items-center justify-between gap-3 pb-3 border-b border-[var(--desk-border)]">
                  <span className="text-[11px] font-medium text-[var(--accent)] truncate">
                    পর্ব {toBengaliDigits(porbo.number)} · {porbo.title}
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)] whitespace-nowrap shrink-0">
                    যেকোনো বাক্যে ক্লিক করে শুনুন
                  </span>
                </div>

                {/* Story Body */}
                <div className="relative z-10 my-4 flex-1 flex flex-col justify-center">
                  {displayedRightPage.isPorboOpener && (
                    <div className="mb-4 pb-3 border-b border-[var(--desk-border)]">
                      {displayedRightPage.chapterMotif && (
                        <p className="text-xs font-medium text-[var(--accent)]">
                          {displayedRightPage.chapterMotif}
                        </p>
                      )}
                      <h2
                        className="font-literary mt-1 text-2xl font-bold text-[var(--ink-primary)]"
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
                  />

                  {/* End-of-Porbo Archival Transition Card */}
                  {displayedRightPage.pageNumber === totalPages && (
                    <div className="mt-6 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-[var(--accent)]">
                            পর্ব {toBengaliDigits(porbo.number)} সমাপ্ত
                          </p>
                          <p className="font-literary mt-0.5 text-sm font-semibold text-[var(--ink-primary)]">
                            {nextPorbo
                              ? `পরবর্তী: পর্ব ${toBengaliDigits(nextPorbo.number)} — ${nextPorbo.title}`
                              : 'অভিনন্দন! আপনি সম্পূর্ণ উপাখ্যানটি পাঠ করেছেন।'}
                          </p>
                        </div>

                        {nextPorbo ? (
                          <button
                            type="button"
                            onClick={onNextPorbo}
                            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>পরবর্তী পর্ব পড়ুন</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onBackToShelf}
                            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>গ্রন্থাগারে ফিরুন</span>
                          </button>
                        )}
                      </div>

                      {autoAdvanceSeconds !== null && nextPorbo && (
                        <div className="mt-3 flex items-center justify-between border-t border-[var(--desk-border)] pt-2.5 text-xs text-[var(--ink-secondary)]">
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
                  )}
                </div>

                {/* Right Footer with Bengali Pagination */}
                <div className="relative z-10 flex items-center justify-between pt-2.5 border-t border-[var(--desk-border)] text-xs text-[var(--ink-muted)] tabular-nums">
                  <span>দাগানো শব্দে ক্লিক করে শব্দার্থ জানুন</span>
                  <span className="font-medium text-[var(--ink-secondary)]">
                    পৃষ্ঠা {toBengaliDigits(displayedRightPage.pageNumber)} /{' '}
                    {toBengaliDigits(totalPages)}
                  </span>
                </div>

                {/* Soft Inner Gutter Shadow along Left Spine Edge */}
                <div
                  aria-hidden="true"
                  className="gutter-shadow-right pointer-events-none absolute inset-y-0 left-0 w-10"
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
                    className="group/corner absolute right-0 bottom-0 z-20 h-20 w-20 cursor-pointer touch-none"
                    title="পরবর্তী পৃষ্ঠা উল্টাতে ক্লিক বা টানুন"
                  >
                    <div className="corner-peel-right absolute right-0 bottom-0 h-5 w-5 opacity-45 group-hover/corner:h-10 group-hover/corner:w-10 group-hover/corner:opacity-90" />
                  </div>
                )}
              </div>

              {/* Center Spine Crease Hairline */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-px -translate-x-1/2 bg-black/20"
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
                  <div className="book-leaf-face paper-texture absolute inset-0 border-x border-[var(--desk-border)] p-8 shadow-xl flex flex-col justify-between overflow-hidden">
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
                      <div className="flex h-full items-center justify-center p-4">
                        <div className="aspect-[3/4] w-56 opacity-90">
                          <WoodcutPlateArt
                            imageUrl={flipState.fromPage.illustration.imageUrl}
                            sceneId={
                              flipState.fromPage.illustration.woodcutSvgScene
                            }
                            alt=""
                            className="h-full w-full"
                          />
                        </div>
                      </div>
                    )}
                    <div
                      className={
                        flipState.direction === 'next'
                          ? 'gutter-shadow-right absolute inset-y-0 left-0 w-10'
                          : 'gutter-shadow-left absolute inset-y-0 right-0 w-10'
                      }
                    />
                  </div>

                  {/* Back Face of Turning Leaf */}
                  <div className="book-leaf-face book-leaf-back paper-texture absolute inset-0 border-x border-[var(--desk-border)] p-8 shadow-xl flex flex-col justify-between overflow-hidden">
                    {flipState.direction === 'next' ? (
                      <div className="flex h-full items-center justify-center p-4">
                        <div className="aspect-[3/4] w-56 opacity-90">
                          <WoodcutPlateArt
                            imageUrl={flipState.toPage.illustration.imageUrl}
                            sceneId={
                              flipState.toPage.illustration.woodcutSvgScene
                            }
                            alt=""
                            className="h-full w-full"
                          />
                        </div>
                      </div>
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
                          ? 'gutter-shadow-left absolute inset-y-0 right-0 w-10'
                          : 'gutter-shadow-right absolute inset-y-0 left-0 w-10'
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
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] shadow-sm transition-all hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-30 disabled:pointer-events-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Mobile: Single-Page Tactile Book View */}
      <div
        className="book-stage-3d md:hidden w-full max-w-lg"
        onTouchStart={handleMobileTouchStart}
        onTouchEnd={handleMobileTouchEnd}
      >
        <div
          className="relative rounded-[6px] border border-[#2d2219]/25 bg-[#32261d] p-[4px]"
          style={{
            boxShadow: '0 16px 32px -10px var(--book-shadow)',
          }}
        >
          <div className="paper-texture relative rounded-[3px] p-4 sm:p-5 overflow-hidden">
            {/* Mobile Running Header */}
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--desk-border)]">
              <span className="text-xs font-medium text-[var(--accent)] truncate">
                পর্ব {toBengaliDigits(porbo.number)} · {porbo.title}
              </span>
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

            {/* Illustration Plate */}
            <div className="mt-3.5">
              <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-[2px]">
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

            {/* Prose Block */}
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
              />

              {/* End of Porbo Card (Mobile) */}
              {isLastPage && (
                <div className="mt-5 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] p-3.5">
                  <p className="text-xs font-medium text-[var(--accent)]">
                    পর্ব {toBengaliDigits(porbo.number)} সমাপ্ত
                  </p>
                  <p className="font-literary mt-1 text-sm font-semibold text-[var(--ink-primary)]">
                    {nextPorbo
                      ? `পরবর্তী: পর্ব ${toBengaliDigits(nextPorbo.number)} — ${nextPorbo.title}`
                      : 'সম্পূর্ণ উপাখ্যানটি সমাপ্ত হয়েছে।'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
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
            </div>

            {/* Mobile Page Controls */}
            <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--desk-border)] pt-3">
              <button
                type="button"
                onClick={turnPrev}
                disabled={isFirstPage}
                className="inline-flex h-11 items-center gap-1 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] px-3 text-xs font-medium text-[var(--ink-primary)] disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>আগের</span>
              </button>

              <span className="text-xs font-medium text-[var(--ink-secondary)] tabular-nums">
                পৃষ্ঠা {toBengaliDigits(currentPage.pageNumber)} /{' '}
                {toBengaliDigits(totalPages)}
              </span>

              <button
                type="button"
                onClick={turnNext}
                disabled={isLastPage}
                className="inline-flex h-11 items-center gap-1 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] px-3 text-xs font-medium text-[var(--ink-primary)] disabled:opacity-35"
              >
                <span>পরের</span>
                <ChevronRight className="h-4 w-4" />
              </button>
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
        className="mt-4 flex items-center justify-center gap-2"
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
              className={`h-2 rounded-full transition-all cursor-pointer ${
                active
                  ? 'w-7 bg-[var(--accent)]'
                  : 'w-2 bg-[var(--ink-muted)]/35 hover:bg-[var(--ink-muted)]/70'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};
