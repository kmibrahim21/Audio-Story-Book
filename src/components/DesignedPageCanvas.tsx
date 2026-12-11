import React, { useEffect, useRef, useState } from 'react';
import type { SentenceHighlightBox } from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import {
  isWoodcutImageCached,
  markWoodcutImageLoaded,
} from './WoodcutPlateArt';

export interface DesignedPageBoxOverlay {
  index: number;
  box: SentenceHighlightBox;
  active?: boolean;
}

interface DesignedPageCanvasProps {
  imageUrl: string;
  alt: string;
  /** Active sentence highlight box (0-1000 normalized) shown in reader/preview/lightbox */
  activeBox?: SentenceHighlightBox | null;
  /** Optional list of all sentence boxes (used in Admin Box Editor preview) */
  allBoxes?: DesignedPageBoxOverlay[];
  /** Layout sizing behavior:
   * - 'fit-height': centers inside fixed-height desktop book spread
   * - 'fit-width': full-width responsive mobile page
   * - 'fill-box': fills an explicitly sized parent (used by Zoom Lightbox)
   */
  sizeMode?: 'fit-height' | 'fit-width' | 'fill-box';
  /** Optional max height CSS value when sizeMode === 'fit-width' */
  maxHeightCss?: string;
  /** Admin interactive drag-to-draw bounding box callback */
  drawingEnabled?: boolean;
  onDrawBox?: (box: SentenceHighlightBox) => void;
  className?: string;
  priority?: boolean;
}

export const DesignedPageCanvas: React.FC<DesignedPageCanvasProps> = ({
  imageUrl,
  alt,
  activeBox,
  allBoxes,
  sizeMode = 'fit-width',
  maxHeightCss,
  drawingEnabled = false,
  onDrawBox,
  className = '',
  priority = false,
}) => {
  const [imgRatio, setImgRatio] = useState<number>(0.75);
  const [imgStatus, setImgStatus] = useState<{
    src: string;
    state: 'loading' | 'loaded' | 'error';
  }>(() => ({
    src: imageUrl,
    state: imageUrl && isWoodcutImageCached(imageUrl) ? 'loaded' : 'loading',
  }));
  const imgRef = useRef<HTMLImageElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [draftBox, setDraftBox] = useState<SentenceHighlightBox | null>(null);

  const effectiveState: 'loading' | 'loaded' | 'error' = !imageUrl
    ? 'error'
    : isWoodcutImageCached(imageUrl)
      ? 'loaded'
      : imgStatus.src === imageUrl
        ? imgStatus.state
        : 'loading';

  useEffect(() => {
    if (!imageUrl) return;
    if (isWoodcutImageCached(imageUrl)) {
      setImgStatus({ src: imageUrl, state: 'loaded' });
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      markWoodcutImageLoaded(imageUrl);
      setImgRatio(el.naturalWidth / el.naturalHeight);
      setImgStatus({ src: imageUrl, state: 'loaded' });
      return;
    }
    setImgStatus((prev) =>
      prev.src === imageUrl ? prev : { src: imageUrl, state: 'loading' }
    );
  }, [imageUrl]);

  const toNormalizedCoords = (
    clientX: number,
    clientY: number
  ): { x: number; y: number } | null => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(
      0,
      Math.min(1000, ((clientX - rect.left) / rect.width) * 1000)
    );
    const y = Math.max(
      0,
      Math.min(1000, ((clientY - rect.top) / rect.height) * 1000)
    );
    return { x, y };
  };

  const buildBox = (
    a: { x: number; y: number },
    b: { x: number; y: number }
  ): SentenceHighlightBox => {
    const x = Math.round(Math.min(a.x, b.x));
    const y = Math.round(Math.min(a.y, b.y));
    const w = Math.max(10, Math.round(Math.abs(b.x - a.x)));
    const h = Math.max(10, Math.round(Math.abs(b.y - a.y)));
    return {
      x: Math.min(990, x),
      y: Math.min(990, y),
      w: Math.min(1000 - Math.min(990, x), w),
      h: Math.min(1000 - Math.min(990, y), h),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawingEnabled || !onDrawBox) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = toNormalizedCoords(e.clientX, e.clientY);
    if (!pt) return;
    dragOriginRef.current = pt;
    setDraftBox({ x: Math.round(pt.x), y: Math.round(pt.y), w: 10, h: 10 });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawingEnabled || !dragOriginRef.current) return;
    const pt = toNormalizedCoords(e.clientX, e.clientY);
    if (!pt) return;
    setDraftBox(buildBox(dragOriginRef.current, pt));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawingEnabled || !dragOriginRef.current || !onDrawBox) return;
    const pt = toNormalizedCoords(e.clientX, e.clientY);
    const origin = dragOriginRef.current;
    dragOriginRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (pt) {
      const next = buildBox(origin, pt);
      if (next.w >= 18 && next.h >= 12) {
        onDrawBox(next);
      }
    }
    setDraftBox(null);
  };

  const wrapperSizingClass =
    sizeMode === 'fit-height'
      ? 'h-full max-h-full max-w-full'
      : sizeMode === 'fill-box'
        ? 'h-full w-full'
        : 'w-full max-w-full';

  const wrapperStyle: React.CSSProperties =
    sizeMode === 'fill-box'
      ? {}
      : {
          aspectRatio: String(imgRatio),
          ...(maxHeightCss ? { maxHeight: maxHeightCss } : {}),
        };

  return (
    <div
      ref={stageRef}
      style={wrapperStyle}
      onPointerDown={drawingEnabled ? handlePointerDown : undefined}
      onPointerMove={drawingEnabled ? handlePointerMove : undefined}
      onPointerUp={drawingEnabled ? handlePointerUp : undefined}
      onPointerCancel={() => {
        dragOriginRef.current = null;
        setDraftBox(null);
      }}
      className={`relative mx-auto overflow-hidden select-none ${wrapperSizingClass} ${
        drawingEnabled ? 'cursor-crosshair touch-none' : ''
      } ${className}`}
    >
      {effectiveState !== 'error' && imageUrl ? (
        <>
          {effectiveState === 'loading' && (
            <div
              aria-hidden="true"
              className="absolute inset-0 animate-pulse bg-[var(--paper-bg)]/70"
            />
          )}
          <img
            key={imageUrl}
            ref={imgRef}
            src={imageUrl}
            alt={alt}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            draggable={false}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                markWoodcutImageLoaded(imageUrl);
                setImgRatio(img.naturalWidth / img.naturalHeight);
                setImgStatus({ src: imageUrl, state: 'loaded' });
              } else {
                setImgStatus({ src: imageUrl, state: 'error' });
              }
            }}
            onError={() => setImgStatus({ src: imageUrl, state: 'error' })}
            className={`block h-full w-full object-fill select-none pointer-events-none transition-opacity duration-300 ease-out ${
              effectiveState === 'loaded' ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </>
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[var(--paper-alt)] p-4 text-center text-xs text-[var(--ink-muted)]">
          ডিজাইনড পৃষ্ঠার ছবি লোড করা যায়নি
        </div>
      )}

      {/* Admin: all configured sentence boxes */}
      {allBoxes &&
        allBoxes.map(({ index, box, active }) => (
          <div
            key={`admin-box-${index}`}
            aria-hidden="true"
            style={{
              left: `${box.x / 10}%`,
              top: `${box.y / 10}%`,
              width: `${box.w / 10}%`,
              height: `${box.h / 10}%`,
            }}
            className={`pointer-events-none absolute rounded-[3px] border transition-colors ${
              active
                ? 'border-2 border-[#F3CB7F] bg-[#E5B869]/30 shadow-[0_0_0_2px_rgba(229,184,105,0.28)]'
                : 'border-[#E5B869]/70 bg-[#E5B869]/12'
            }`}
          >
            <span className="absolute -top-2 -left-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-[2px] bg-[#1B110B]/90 px-1 text-[9.5px] font-bold text-[#F3CB7F] border border-[#E5B869]/60 leading-none">
              {toBengaliDigits(index + 1)}
            </span>
          </div>
        ))}

      {/* Reader / Preview: active spoken sentence semi-transparent highlight box */}
      {activeBox && activeBox.w > 0 && activeBox.h > 0 && (
        <div
          aria-hidden="true"
          data-testid="designed-page-highlight-box"
          style={{
            left: `${activeBox.x / 10}%`,
            top: `${activeBox.y / 10}%`,
            width: `${activeBox.w / 10}%`,
            height: `${activeBox.h / 10}%`,
          }}
          className="pointer-events-none absolute rounded-[4px] border-2 border-[#E5B869] bg-[#E5B869]/28 shadow-[0_0_0_3px_rgba(229,184,105,0.22),0_0_16px_rgba(229,184,105,0.38)] transition-all duration-300"
        />
      )}

      {/* Live drag rectangle while drawing */}
      {draftBox && (
        <div
          aria-hidden="true"
          style={{
            left: `${draftBox.x / 10}%`,
            top: `${draftBox.y / 10}%`,
            width: `${draftBox.w / 10}%`,
            height: `${draftBox.h / 10}%`,
          }}
          className="pointer-events-none absolute rounded-[3px] border-2 border-dashed border-emerald-400 bg-emerald-400/20"
        />
      )}
    </div>
  );
};
