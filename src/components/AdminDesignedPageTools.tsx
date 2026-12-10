import React, { useState } from 'react';
import {
  AlertCircle,
  Crosshair,
  FileJson,
  ImagePlus,
  Loader2,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { BookPage, SentenceHighlightBox } from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import { DesignedPageCanvas } from './DesignedPageCanvas';

interface AdminDesignedPageEditorProps {
  page: BookPage;
  pageIdx: number;
  designedUrl?: string;
  dimensions?: { width: number; height: number };
  uploading: boolean;
  sentenceBoxes: Record<string, SentenceHighlightBox | null>;
  onUploadImage: (file: File | undefined) => void;
  onRemoveImage: () => void;
  onChangeSentenceBox: (
    pageIdx: number,
    segIdx: number,
    next: SentenceHighlightBox | null
  ) => void;
  onImportPageJson: (
    pageIdx: number,
    payload: {
      imageUrl?: string;
      sourceLine?: string;
      sentences?: Array<{ text: string; box: SentenceHighlightBox | null }>;
    }
  ) => void;
  onOpenMobilePreview: (page: BookPage) => void;
}

export const AdminDesignedPageEditor: React.FC<
  AdminDesignedPageEditorProps
> = ({
  page,
  pageIdx,
  designedUrl,
  dimensions,
  uploading,
  sentenceBoxes,
  onUploadImage,
  onRemoveImage,
  onChangeSentenceBox,
  onImportPageJson,
  onOpenMobilePreview,
}) => {
  const [drawingSegIdx, setDrawingSegIdx] = useState<number | null>(null);
  const [jsonPasteOpen, setJsonPasteOpen] = useState(false);
  const [rawPageJson, setRawPageJson] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const isBelowMinRes = Boolean(
    dimensions &&
      dimensions.width > 0 &&
      (dimensions.width < 1080 || dimensions.height < 1440)
  );
  const isLandscape = Boolean(
    dimensions &&
      dimensions.width > 0 &&
      dimensions.width > dimensions.height
  );

  const allBoxes = page.segments
    .map((seg, sIdx) => {
      const box =
        sentenceBoxes[`${pageIdx}:${sIdx}`] !== undefined
          ? sentenceBoxes[`${pageIdx}:${sIdx}`]
          : (seg.box ?? null);
      if (!box || box.w <= 0 || box.h <= 0) return null;
      return {
        index: sIdx,
        box,
        active: drawingSegIdx === sIdx,
      };
    })
    .filter((item): item is { index: number; box: SentenceHighlightBox; active: boolean } =>
      Boolean(item)
    );

  const handleApplyPageJson = () => {
    setJsonError(null);
    if (!rawPageJson.trim()) {
      setJsonError('JSON পেস্ট করুন।');
      return;
    }
    try {
      const parsed = JSON.parse(rawPageJson) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('বৈধ JSON অবজেক্ট দিন।');
      }
      const rawList = Array.isArray(parsed.sentences)
        ? parsed.sentences
        : Array.isArray(parsed.segments)
          ? parsed.segments
          : null;

      const parsedSentences = rawList
        ? rawList
            .map((item) => {
              if (!item || typeof item !== 'object') return null;
              const rec = item as Record<string, unknown>;
              const text =
                typeof rec.text === 'string' ? rec.text.trim() : '';
              if (!text) return null;
              let box: SentenceHighlightBox | null = null;
              if (rec.box && typeof rec.box === 'object') {
                const b = rec.box as Record<string, unknown>;
                const x = Number(b.x);
                const y = Number(b.y);
                const w = Number(b.w);
                const h = Number(b.h);
                if (
                  Number.isFinite(x) &&
                  Number.isFinite(y) &&
                  Number.isFinite(w) &&
                  Number.isFinite(h) &&
                  w > 0 &&
                  h > 0
                ) {
                  box = {
                    x: Math.max(0, Math.min(999, Math.round(x))),
                    y: Math.max(0, Math.min(999, Math.round(y))),
                    w: Math.max(1, Math.min(1000, Math.round(w))),
                    h: Math.max(1, Math.min(1000, Math.round(h))),
                  };
                }
              }
              return { text, box };
            })
            .filter(
              (
                v
              ): v is { text: string; box: SentenceHighlightBox | null } =>
                Boolean(v)
            )
        : undefined;

      onImportPageJson(pageIdx, {
        imageUrl:
          typeof parsed.imageUrl === 'string'
            ? parsed.imageUrl.trim()
            : typeof parsed.designedImageUrl === 'string'
              ? parsed.designedImageUrl.trim()
              : undefined,
        sourceLine:
          typeof parsed.sourceLine === 'string'
            ? parsed.sourceLine.trim()
            : undefined,
        sentences: parsedSentences,
      });
      setRawPageJson('');
      setJsonPasteOpen(false);
    } catch (err) {
      setJsonError(
        err instanceof Error ? err.message : 'JSON পার্স করা যায়নি।'
      );
    }
  };

  return (
    <div className="space-y-2.5 rounded-[4px] border border-[#E5B869]/25 bg-[#130C08] p-2.5">
      {/* Header & Upload + Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#F5CC7B]">
          পূর্ণ পৃষ্ঠার ডিজাইন (৩:৪ · কমপক্ষে ১০৮০×১৪৪০ WebP/JPG)
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          {designedUrl && (
            <button
              type="button"
              onClick={() => onOpenMobilePreview(page)}
              className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-emerald-500/40 bg-emerald-950/40 px-2 text-[11px] font-medium text-emerald-200 hover:bg-emerald-900/50 cursor-pointer"
            >
              <Smartphone className="h-3 w-3" />
              <span>মোবাইল প্রিভিউ</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setJsonPasteOpen((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/30 bg-[#1F140D] px-2 text-[11px] text-[#E5B869] hover:border-[#E5B869] cursor-pointer"
          >
            <FileJson className="h-3 w-3" />
            <span>JSON</span>
          </button>

          <label className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/40 bg-[#25180F] px-2.5 text-[11px] font-medium text-[#FAF0DE] hover:border-[#E5B869] cursor-pointer">
            {uploading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <ImagePlus className="h-3 w-3 text-[#E5B869]" />
            )}
            <span>
              {designedUrl ? 'ইমেজ বদলান' : 'ডিজাইনড ইমেজ আপলোড'}
            </span>
            <input
              type="file"
              accept="image/webp,image/jpeg,image/png,image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                onUploadImage(file);
              }}
            />
          </label>
        </div>
      </div>

      {/* Optional Single-Page JSON Paste Box */}
      {jsonPasteOpen && (
        <div className="space-y-2 rounded-[4px] border border-[#E5B869]/30 bg-[#0E0906] p-2.5">
          <p className="text-[10.5px] text-[#CBB799]">
            এই পৃষ্ঠার জন্য JSON পেস্ট করুন:{' '}
            <code className="text-[#E5B869]">
              {`{ "pageType": "designed", "imageUrl": "...", "sourceLine": "...", "sentences": [{ "text": "...", "box": { "x": 80, "y": 120, "w": 840, "h": 140 } }] }`}
            </code>
          </p>
          <textarea
            rows={4}
            value={rawPageJson}
            onChange={(e) => setRawPageJson(e.target.value)}
            placeholder='{"pageType":"designed","imageUrl":"...","sourceLine":"...","sentences":[{"text":"...","box":{"x":80,"y":120,"w":840,"h":150}}]}'
            className="w-full rounded-[3px] border border-[#E5B869]/25 bg-[#160E09] p-2 font-mono text-[11px] text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
          />
          {jsonError && (
            <p className="flex items-center gap-1 text-[11px] text-red-300">
              <AlertCircle className="h-3 w-3 shrink-0" />
              <span>{jsonError}</span>
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setJsonPasteOpen(false)}
              className="rounded-[3px] border border-[#E5B869]/25 px-2.5 py-1 text-[11px] text-[#CBB799] cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={handleApplyPageJson}
              className="rounded-[3px] bg-[#E5B869] px-2.5 py-1 text-[11px] font-semibold text-[#1B110B] cursor-pointer"
            >
              পৃষ্ঠায় বসান
            </button>
          </div>
        </div>
      )}

      {/* Designed Page Image Preview + Interactive Drag-to-Draw Box Stage */}
      {designedUrl ? (
        <div className="space-y-1.5">
          {drawingSegIdx !== null && (
            <div className="flex items-center justify-between gap-2 rounded-[3px] border border-emerald-500/40 bg-emerald-950/35 px-2.5 py-1 text-[11px] text-emerald-200">
              <span>
                বাক্য {toBengaliDigits(drawingSegIdx + 1)}-এর জন্য ছবির ওপর ক্লিক করে ড্র্যাগ করুন
              </span>
              <button
                type="button"
                onClick={() => setDrawingSegIdx(null)}
                className="font-semibold text-white underline cursor-pointer"
              >
                সম্পন্ন
              </button>
            </div>
          )}

          <div className="relative mx-auto max-w-[260px] overflow-hidden rounded-[3px] border border-[#E5B869]/25 bg-[#0E0906]">
            <DesignedPageCanvas
              imageUrl={designedUrl}
              alt={
                page.illustration.alt ||
                `পৃষ্ঠা ${toBengaliDigits(page.pageNumber)} ডিজাইনড পেজ`
              }
              allBoxes={allBoxes}
              sizeMode="fit-width"
              drawingEnabled={drawingSegIdx !== null}
              onDrawBox={(nextBox) => {
                if (drawingSegIdx === null) return;
                onChangeSentenceBox(pageIdx, drawingSegIdx, nextBox);
                setDrawingSegIdx(null);
              }}
            />
            <button
              type="button"
              onClick={onRemoveImage}
              aria-label="ডিজাইনড ইমেজ সরান"
              className="absolute top-1.5 right-1.5 z-10 rounded-[3px] bg-black/75 p-1 text-white hover:bg-red-600 cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      ) : (
        <p className="rounded-[3px] border border-dashed border-amber-400/35 bg-amber-950/20 px-2.5 py-3 text-center text-[11px] text-amber-200/90">
          চার্ট, গ্রাফ, টাইমলাইন, মাইন্ড ম্যাপ বা ইনফোগ্রাফিক (৩:৪ অনুপাত, কমপক্ষে ১০৮০×১৪৪০ WebP/JPG) আপলোড করুন।
        </p>
      )}

      {dimensions && dimensions.width > 0 && (
        <p
          className={`text-[10.5px] ${
            isBelowMinRes || isLandscape
              ? 'text-amber-300'
              : 'text-[#B8A286]'
          }`}
        >
          সাইজ: {dimensions.width}×{dimensions.height}px
          {isBelowMinRes
            ? ' — স্পষ্ট পড়ার জন্য কমপক্ষে ১০৮০×১৪৪০ সুপারিশ করা হয়'
            : ''}
          {isLandscape
            ? ' — ৩:৪ পোর্ট্রেট অনুপাত সবচেয়ে ভালো দেখায়'
            : ''}
        </p>
      )}

      {/* Sentence-level Highlight Box Coordinates (0-1000 normalized) */}
      <div className="space-y-1.5 border-t border-[#E5B869]/15 pt-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#D8C5A8]">
            বাক্য অনুযায়ী হাইলাইট বক্স (০–১০০০ স্কেল, ঐচ্ছিক)
          </span>
          <span className="text-[10px] text-[#9A846B]">
            বক্স না থাকলে নিচে ক্যাপশন স্ট্রিপ দেখাবে
          </span>
        </div>

        <div className="space-y-1.5">
          {page.segments.map((seg, sIdx) => {
            const box =
              sentenceBoxes[`${pageIdx}:${sIdx}`] !== undefined
                ? sentenceBoxes[`${pageIdx}:${sIdx}`]
                : (seg.box ?? null);
            const isDrawingThis = drawingSegIdx === sIdx;

            return (
              <div
                key={seg.id}
                className="rounded-[3px] border border-[#E5B869]/15 bg-[#120B07] p-2 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 text-[11px] leading-snug text-[#E7D8C3] line-clamp-2">
                    <span className="mr-1 font-semibold text-[#E5B869]">
                      {toBengaliDigits(sIdx + 1)}.
                    </span>
                    {seg.text}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    {designedUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setDrawingSegIdx((prev) =>
                            prev === sIdx ? null : sIdx
                          )
                        }
                        className={`inline-flex h-6 items-center gap-1 rounded-[3px] border px-1.5 text-[10.5px] cursor-pointer ${
                          isDrawingThis
                            ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                            : 'border-[#E5B869]/35 bg-[#24170E] text-[#F5CC7B] hover:border-[#E5B869]'
                        }`}
                      >
                        <Crosshair className="h-3 w-3" />
                        <span>{isDrawingThis ? 'আঁকা হচ্ছে...' : 'ছবিতে আঁকুন'}</span>
                      </button>
                    )}
                    {box ? (
                      <button
                        type="button"
                        onClick={() => onChangeSentenceBox(pageIdx, sIdx, null)}
                        aria-label="বক্স সরান"
                        className="inline-flex h-6 items-center gap-0.5 rounded-[3px] border border-red-500/35 bg-red-950/35 px-1.5 text-[10.5px] text-red-200 hover:bg-red-900/50 cursor-pointer"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                        <span>সরান</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onChangeSentenceBox(pageIdx, sIdx, {
                            x: 80,
                            y: Math.min(820, 100 + sIdx * 180),
                            w: 840,
                            h: 150,
                          })
                        }
                        className="inline-flex h-6 items-center rounded-[3px] border border-[#E5B869]/25 bg-[#1D130C] px-1.5 text-[10.5px] text-[#CBB799] hover:border-[#E5B869] cursor-pointer"
                      >
                        + বক্স
                      </button>
                    )}
                  </div>
                </div>

                {box && (
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['x', 'y', 'w', 'h'] as const).map((axis) => (
                      <label key={axis} className="block">
                        <span className="block text-[9.5px] uppercase text-[#9A846B]">
                          {axis}
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          value={Math.round(box[axis])}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Math.min(1000, Number(e.target.value) || 0)
                            );
                            onChangeSentenceBox(pageIdx, sIdx, {
                              ...box,
                              [axis]: val,
                            });
                          }}
                          className="h-6 w-full rounded-[2px] border border-[#E5B869]/25 bg-[#1A110B] px-1.5 text-[11px] tabular-nums text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <p className="text-[10.5px] leading-relaxed text-[#A89275]">
        পাঠকে ছবির ওপর কোনো টেক্সট ওভারলে হবে না — বাম পাশের লেখাটি TTS অডিও এবং হাইলাইট বক্স / ক্যাপশন স্ট্রিপ সিঙ্কের জন্য ব্যবহৃত হবে।
      </p>
    </div>
  );
};

interface AdminDesignedMobilePreviewModalProps {
  page: BookPage | null;
  porboNumber: number;
  porboTitle: string;
  onClose: () => void;
}

export const AdminDesignedMobilePreviewModal: React.FC<
  AdminDesignedMobilePreviewModalProps
> = ({ page, porboNumber, porboTitle, onClose }) => {
  const [selectedSegIdx, setSelectedSegIdx] = useState(0);

  if (!page) return null;

  const imageUrl = page.designedImageUrl || page.illustration.imageUrl || '';
  const activeSeg = page.segments[selectedSegIdx] ?? page.segments[0] ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ডিজাইনড পেজ মোবাইল প্রিভিউ"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-[370px] max-h-[92vh] flex flex-col rounded-[16px] border-2 border-[#E5B869]/40 bg-[#1B120C] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E5B869]/20 px-4 py-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F5CC7B]">
            <Smartphone className="h-3.5 w-3.5" />
            <span>মোবাইল প্রিভিউ (পৃষ্ঠা {toBengaliDigits(page.pageNumber)})</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="text-[#CBB799] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Simulated Phone Reader Screen */}
        <div className="overflow-y-auto bg-[#FBF6EC] p-3 text-[#2B2016]">
          <div className="flex items-center justify-between border-b border-[#DFD2BC] pb-1.5 text-[11px]">
            <span className="font-medium text-[#8B5E26] truncate">
              পর্ব {toBengaliDigits(porboNumber)} · {porboTitle || 'শিরোনাম'}
            </span>
            <span className="rounded-[2px] border border-[#8B5E26]/35 bg-[#8B5E26]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#8B5E26]">
              ডিজাইনড
            </span>
          </div>

          <div className="mt-2">
            <DesignedPageCanvas
              imageUrl={imageUrl}
              alt="মোবাইল প্রিভিউ"
              activeBox={activeSeg?.box}
              sizeMode="fit-width"
              maxHeightCss="54vh"
              className="rounded-[2px] border border-[#DFD2BC] bg-white"
              priority
            />
          </div>

          {activeSeg && !activeSeg.box && (
            <div className="mt-2 rounded-[4px] border border-[#8B5E26]/40 bg-[#8B5E26]/12 px-2.5 py-1.5 text-xs leading-relaxed text-[#2B2016]">
              <span className="font-literary font-medium">{activeSeg.text}</span>
            </div>
          )}

          {page.sourceLine && (
            <p className="mt-2 border-t border-[#DFD2BC] pt-1.5 text-[10.5px] italic text-[#6E5C49]">
              {page.sourceLine}
            </p>
          )}
        </div>

        {/* Interactive Sentence Sync Tester */}
        <div className="border-t border-[#E5B869]/20 bg-[#140D08] p-3 space-y-1.5">
          <p className="text-[11px] font-medium text-[#D8C5A8]">
            বাক্য নির্বাচন করে সিঙ্ক পরীক্ষা করুন:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {page.segments.map((seg, sIdx) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => setSelectedSegIdx(sIdx)}
                className={`rounded-[3px] border px-2 py-1 text-[11px] cursor-pointer transition-colors ${
                  selectedSegIdx === sIdx
                    ? 'border-[#E5B869] bg-[#E5B869] text-[#1B110B] font-semibold'
                    : 'border-[#E5B869]/30 bg-[#1F140D] text-[#FAF0DE]'
                }`}
              >
                বাক্য {toBengaliDigits(sIdx + 1)}{' '}
                {seg.box ? '(বক্স)' : '(ক্যাপশন)'}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
