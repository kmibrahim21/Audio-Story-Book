import React, { useEffect, useState } from 'react';
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { BookPage } from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import { WoodcutPlateArt } from './WoodcutPlateArt';

interface IllustrationLightboxProps {
  page: BookPage | null;
  onClose: () => void;
}

export const IllustrationLightbox: React.FC<IllustrationLightboxProps> = ({
  page,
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
      if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(2.5, z + 0.25));
      if (e.key === '-') setZoom((z) => Math.max(1, z - 0.25));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page, onClose]);

  if (!page) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={page.illustration.caption}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#0F0D0B]/92 p-4 sm:p-6 backdrop-blur-sm select-none"
      onClick={onClose}
    >
      {/* Top Zoom Toolbar */}
      <div
        className="flex w-full max-w-4xl items-center justify-between gap-4 text-[#FAF6EE]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-xs sm:text-sm">
          <span className="font-semibold text-[#E8C988]">
            {page.illustration.plateNumber}
          </span>
          <span className="mx-2 text-white/40">·</span>
          <span className="text-white/80">
            পৃষ্ঠা {toBengaliDigits(page.pageNumber)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}
            disabled={zoom <= 1}
            aria-label="ছোট করুন"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-white/10 text-white hover:bg-white/20 disabled:opacity-35 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[46px] text-center text-xs tabular-nums text-white/85">
            {toBengaliDigits(Math.round(zoom * 100))}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
            disabled={zoom >= 2.5}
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
            className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Interactive Zoomable Plate Canvas */}
      <div
        className="my-4 flex flex-1 w-full max-w-4xl items-center justify-center overflow-auto"
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
          }
          setZoom((z) => {
            const delta = e.deltaY < 0 ? 0.15 : -0.15;
            return Math.max(1, Math.min(2.5, +(z + delta).toFixed(2)));
          });
        }}
      >
        <div
          className="transition-transform duration-200 ease-out"
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          <div className="aspect-[3/4] h-[64vh] max-h-[640px] w-auto overflow-hidden rounded-[3px] shadow-2xl">
            <WoodcutPlateArt
              imageUrl={page.illustration.imageUrl}
              sceneId={page.illustration.woodcutSvgScene}
              alt={page.illustration.alt}
              className="h-full w-full"
            />
          </div>
        </div>
      </div>

      {/* Caption Footer */}
      <p
        className="font-literary max-w-2xl text-center text-sm leading-relaxed text-[#F2EADF]"
        onClick={(e) => e.stopPropagation()}
      >
        {page.illustration.caption}
      </p>
    </div>
  );
};
