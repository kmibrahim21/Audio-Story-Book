import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { BookPage } from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import { DesignedPageCanvas } from './DesignedPageCanvas';
import { WoodcutPlateArt } from './WoodcutPlateArt';

interface IllustrationLightboxProps {
  page: BookPage | null;
  activeSegmentId?: string | null;
  onClose: () => void;
}

export const IllustrationLightbox: React.FC<IllustrationLightboxProps> = ({
  page,
  activeSegmentId,
  onClose,
}) => {
  const [zoom, setZoom] = useState(1);
  const [isDraggingPan, setIsDraggingPan] = useState(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const panStateRef = useRef<{
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    setZoom(1);
    setIsDraggingPan(false);
    panStateRef.current = null;
  }, [page?.id]);

  const isDesigned = Boolean(
    page?.pageType === 'designed' &&
      (page.designedImageUrl?.trim() || page.illustration.imageUrl?.trim())
  );
  const maxZoom = 3;

  useEffect(() => {
    if (!page) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(maxZoom, +(z + 0.25).toFixed(2)));
      }
      if (e.key === '-') {
        setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page, maxZoom, onClose]);

  if (!page) return null;

  const activeImageUrl = isDesigned
    ? page.designedImageUrl?.trim() || page.illustration.imageUrl || ''
    : page.illustration.imageUrl;

  const activeSegment =
    (activeSegmentId
      ? page.segments.find((s) => s.id === activeSegmentId)
      : null) ?? null;

  const toggleQuickZoom = () => {
    setZoom((z) => (z > 1.05 ? 1 : 2));
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const vp = viewportRef.current;
    if (!vp) return;
    panStateRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: vp.scrollLeft,
      startScrollTop: vp.scrollTop,
      moved: false,
    };
    if (zoom > 1 && e.pointerType === 'mouse') {
      setIsDraggingPan(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = panStateRef.current;
    const vp = viewportRef.current;
    if (!st || !vp) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.hypot(dx, dy) > 6) {
      st.moved = true;
    }
    if (zoom > 1 && st.pointerType === 'mouse') {
      vp.scrollLeft = st.startScrollLeft - dx;
      vp.scrollTop = st.startScrollTop - dy;
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = panStateRef.current;
    panStateRef.current = null;
    setIsDraggingPan(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    // Single clean tap/click toggles between zoomed (2x) and normal size (1x)
    if (st && !st.moved && e.button === 0) {
      toggleQuickZoom();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        isDesigned
          ? `ডিজাইনড পেজ — পৃষ্ঠা ${toBengaliDigits(page.pageNumber)}`
          : page.illustration.caption
      }
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#0F0D0B]/94 p-3 sm:p-6 backdrop-blur-sm select-none"
      onClick={onClose}
    >
      {/* Top Zoom Toolbar */}
      <div
        className="flex w-full max-w-4xl items-center justify-between gap-3 text-[#FAF6EE]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-xs sm:text-sm truncate">
          <span className="font-semibold text-[#E8C988]">
            {isDesigned ? 'ডিজাইনড পেজ' : page.illustration.plateNumber}
          </span>
          <span className="mx-2 text-white/40">·</span>
          <span className="text-white/80">
            পৃষ্ঠা {toBengaliDigits(page.pageNumber)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))
            }
            disabled={zoom <= 1}
            aria-label="ছোট করুন"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-white/10 text-white hover:bg-white/20 disabled:opacity-35 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleQuickZoom}
            title="দ্রুত ২x জুম করুন / স্বাভাবিক আকারে ফিরুন"
            className="min-w-[48px] h-9 rounded-[4px] bg-white/10 px-2 text-center text-xs tabular-nums text-white/90 hover:bg-white/20 cursor-pointer"
          >
            {toBengaliDigits(Math.round(zoom * 100))}%
          </button>
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.min(maxZoom, +(z + 0.25).toFixed(2)))
            }
            disabled={zoom >= maxZoom}
            aria-label="বড় করুন"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-white/10 text-white hover:bg-white/20 disabled:opacity-35 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          {zoom > 1 && (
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
            className="ml-1 sm:ml-2 inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Interactive Tap-to-Zoom & Drag/Scroll-Pannable Canvas */}
      <div
        ref={viewportRef}
        className="my-2 sm:my-4 flex flex-1 w-full max-w-5xl overflow-auto"
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
          }
          setZoom((z) => {
            const delta = e.deltaY < 0 ? 0.15 : -0.15;
            return Math.max(1, Math.min(maxZoom, +(z + delta).toFixed(2)));
          });
        }}
      >
        <div
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={() => {
            panStateRef.current = null;
            setIsDraggingPan(false);
          }}
          title={
            zoom > 1
              ? 'ড্র্যাগ করে সরান, স্বাভাবিক আকারে ফিরতে ট্যাপ/ক্লিক করুন'
              : 'বড় করতে ট্যাপ/ক্লিক করুন'
          }
          style={
            isDesigned
              ? {
                  width: `calc(min(94vw, 76dvh * 0.75) * ${zoom})`,
                }
              : {
                  width: `calc(min(94vw, 880px) * ${zoom})`,
                  height: `calc(76dvh * ${zoom})`,
                }
          }
          className={`m-auto ${
            isDesigned ? 'aspect-[3/4] shadow-2xl' : ''
          } shrink-0 overflow-hidden rounded-[3px] transition-[width,height] duration-200 ease-out ${
            zoom > 1
              ? isDraggingPan
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-zoom-in'
          }`}
        >
          {isDesigned ? (
            <DesignedPageCanvas
              imageUrl={activeImageUrl || ''}
              alt={`পৃষ্ঠা ${toBengaliDigits(page.pageNumber)} ডিজাইনড পেজ`}
              activeBox={activeSegment?.box}
              sizeMode="fill-box"
              priority
            />
          ) : (
            <WoodcutPlateArt
              imageUrl={activeImageUrl}
              sceneId={page.illustration.woodcutSvgScene}
              alt={page.illustration.alt}
              fit="contain"
              showFrame={false}
              priority
              className="h-full w-full"
            />
          )}
        </div>
      </div>

      {/* Footer (for Designed Pages: live synced caption strip if no box, plus zoom hint) */}
      {isDesigned ? (
        <div
          className="flex w-full max-w-2xl flex-col items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {activeSegment && !activeSegment.box && (
            <div className="w-full rounded-[4px] border border-[#E5B869]/45 bg-[#1B120C]/95 px-3 py-2 text-center text-xs leading-relaxed text-[#FAF0DE]">
              <span className="font-literary">{activeSegment.text}</span>
            </div>
          )}
          <p className="text-center text-xs text-white/65">
            {zoom > 1
              ? 'ড্র্যাগ করে চারপাশ দেখুন · স্বাভাবিক আকারে ফিরতে ট্যাপ/ক্লিক করুন'
              : 'জুম করতে ছবিতে ট্যাপ/ক্লিক করুন'}
          </p>
        </div>
      ) : (
        <p
          className="font-literary max-w-2xl text-center text-sm leading-relaxed text-[#F2EADF]"
          onClick={(e) => e.stopPropagation()}
        >
          {page.illustration.caption}
        </p>
      )}
    </div>
  );
};
