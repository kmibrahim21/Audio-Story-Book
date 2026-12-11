import React, { useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  ChevronDown,
  ChevronUp,
  FileJson,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BookPage,
  PorboQuizQuestion,
  SegmentCitation,
  SegmentCitationType,
} from '../types/story';
import { normalizePages } from '../lib/storyRepository';
import { toBengaliDigits } from '../utils/bengali';

const CITATION_TYPE_OPTIONS: { value: SegmentCitationType; labelBn: string }[] = [
  { value: 'quran', labelBn: 'কুরআনের আয়াত' },
  { value: 'hadith', labelBn: 'সহীহ হাদিস' },
  { value: 'tafsir', labelBn: 'তাফসীর ও ব্যাখ্যা' },
  { value: 'history', labelBn: 'ঐতিহাসিক সূত্র' },
];

export interface AdminPageCitationsPanelProps {
  page: BookPage;
  pageIdx: number;
  citationsMap: Record<string, SegmentCitation[]>;
  onChangeSegmentCitations: (
    pageIdx: number,
    segIdx: number,
    next: SegmentCitation[]
  ) => void;
}

export const AdminPageCitationsPanel: React.FC<AdminPageCitationsPanelProps> = ({
  page,
  pageIdx,
  citationsMap,
  onChangeSegmentCitations,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [editingSegIdx, setEditingSegIdx] = useState<number | null>(null);

  const totalPageCitations = page.segments.reduce((acc, _seg, sIdx) => {
    const list = citationsMap[`${pageIdx}:${sIdx}`] ?? [];
    return acc + list.length;
  }, 0);

  const handleAddCitation = (segIdx: number) => {
    const key = `${pageIdx}:${segIdx}`;
    const current = citationsMap[key] ?? [];
    const nextMarker = toBengaliDigits(totalPageCitations + 1);
    const newCitation: SegmentCitation = {
      id: `p${page.pageNumber}-s${segIdx + 1}-c${Date.now().toString(36)}`,
      markerBn: nextMarker,
      type: 'quran',
      referenceBn: '',
      arabicText: '',
      explanationBn: '',
    };
    onChangeSegmentCitations(pageIdx, segIdx, [...current, newCitation]);
    setExpanded(true);
    setEditingSegIdx(segIdx);
  };

  const handleUpdateCitation = (
    segIdx: number,
    citIdx: number,
    patch: Partial<SegmentCitation>
  ) => {
    const key = `${pageIdx}:${segIdx}`;
    const current = citationsMap[key] ?? [];
    const updated = current.map((item, idx) =>
      idx === citIdx ? { ...item, ...patch } : item
    );
    onChangeSegmentCitations(pageIdx, segIdx, updated);
  };

  const handleRemoveCitation = (segIdx: number, citIdx: number) => {
    const key = `${pageIdx}:${segIdx}`;
    const current = citationsMap[key] ?? [];
    const updated = current.filter((_, idx) => idx !== citIdx);
    onChangeSegmentCitations(pageIdx, segIdx, updated);
  };

  return (
    <div className="border-t border-[#E5B869]/15 pt-2">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2.5 py-1.5 text-[11px] font-medium text-[#E5B869] hover:border-[#E5B869]/45 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          <BookMarked className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            দলিল / ফুটনোট পিন ({toBengaliDigits(totalPageCitations)})
          </span>
        </span>
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div className="mt-2 space-y-2">
          {page.segments.map((seg, sIdx) => {
            const segCitations = citationsMap[`${pageIdx}:${sIdx}`] ?? [];
            const isSegOpen = editingSegIdx === sIdx;

            return (
              <div
                key={seg.id}
                className="rounded-[4px] border border-[#E5B869]/15 bg-[#120B07] p-2 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSegIdx((prev) => (prev === sIdx ? null : sIdx))
                    }
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-[#CBB799]">
                        বাক্য {toBengaliDigits(sIdx + 1)}
                      </span>
                      {segCitations.map((c) => (
                        <span
                          key={c.id}
                          className="rounded-[3px] border border-[#E5B869]/35 bg-[#E5B869]/15 px-1 py-0.5 text-[10px] font-semibold leading-none text-[#F3CB7F]"
                        >
                          [{c.markerBn || '১'}]
                        </span>
                      ))}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#D8C5A8] line-clamp-2">
                      {seg.text}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAddCitation(sIdx)}
                    className="inline-flex h-6 shrink-0 items-center gap-1 rounded-[3px] border border-[#E5B869]/35 bg-[#261910] px-2 text-[10.5px] font-medium text-[#F5CC7B] hover:border-[#E5B869] hover:bg-[#342114] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>দলিল</span>
                  </button>
                </div>

                {(isSegOpen || segCitations.length > 0) &&
                  segCitations.length > 0 && (
                    <div className="space-y-2 border-t border-[#E5B869]/15 pt-2">
                      {segCitations.map((cit, cIdx) => (
                        <div
                          key={cit.id}
                          className="rounded-[4px] border border-[#E5B869]/20 bg-[#1B120B] p-2 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-1">
                              <input
                                type="text"
                                maxLength={8}
                                value={cit.markerBn}
                                onChange={(e) =>
                                  handleUpdateCitation(sIdx, cIdx, {
                                    markerBn: e.target.value,
                                  })
                                }
                                title="সুপারস্ক্রিপ্ট নম্বর (যেমন: ১, ২)"
                                placeholder="১"
                                className="h-7 w-12 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-1.5 text-center text-[11px] font-semibold text-[#F5CC7B] focus:border-[#E5B869] focus:outline-none"
                              />
                              <select
                                value={cit.type}
                                onChange={(e) =>
                                  handleUpdateCitation(sIdx, cIdx, {
                                    type: e.target.value as SegmentCitationType,
                                  })
                                }
                                className="h-7 flex-1 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                              >
                                {CITATION_TYPE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.labelBn}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveCitation(sIdx, cIdx)}
                              aria-label="দলিল মুছুন"
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] border border-red-500/30 bg-red-950/35 text-red-300 hover:bg-red-900/55 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>

                          <input
                            type="text"
                            maxLength={240}
                            value={cit.referenceBn}
                            onChange={(e) =>
                              handleUpdateCitation(sIdx, cIdx, {
                                referenceBn: e.target.value,
                              })
                            }
                            placeholder="সূত্রের শিরোনাম (যেমন: সূরা আম্বিয়া, আয়াত ৩০ / সহীহ বুখারী ৩১৯১)"
                            className="h-8 w-full rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-[11.5px] text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                          />

                          <textarea
                            rows={2}
                            dir="rtl"
                            lang="ar"
                            maxLength={1200}
                            value={cit.arabicText ?? ''}
                            onChange={(e) =>
                              handleUpdateCitation(sIdx, cIdx, {
                                arabicText: e.target.value,
                              })
                            }
                            placeholder="আরবি আয়াত বা হাদিসের অংশ (ঐচ্ছিক)..."
                            className="w-full rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] p-2 text-right text-xs text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                          />

                          <textarea
                            rows={2}
                            maxLength={1500}
                            value={cit.explanationBn}
                            onChange={(e) =>
                              handleUpdateCitation(sIdx, cIdx, {
                                explanationBn: e.target.value,
                              })
                            }
                            placeholder="সহজ বাংলা অনুবাদ বা সংক্ষিপ্ত ব্যাখ্যা (২–৩ বাক্য)..."
                            className="w-full rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] p-2 text-[11.5px] leading-relaxed text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export interface ImportedPorboJsonPayload {
  porboNumber?: number;
  title?: string;
  subtitle?: string;
  summary?: string;
  takeawayBn?: string;
  quiz?: PorboQuizQuestion[];
  pages: BookPage[];
  citationsCount: number;
}

const SAMPLE_PORBO_JSON = JSON.stringify(
  {
    porboNumber: 1,
    title: 'আকাশ ও পৃথিবীর সূচনা',
    subtitle: 'সৃষ্টির প্রথম অধ্যায়',
    pages: [
      {
        pageNumber: 1,
        sceneLocation: 'মহাবিশ্বের সূচনা',
        caption: 'আসমান ও জমিনের সৃষ্টির মহিমা',
        segments: [
          {
            text: 'একসময় আকাশমণ্ডলী ও পৃথিবী ছিল একসাথে মিশে থাকা এক অখণ্ড সত্তা, অতঃপর মহান আল্লাহ সেগুলোকে পৃথক করে দিলেন।',
            citations: [
              {
                id: 'c-1',
                markerBn: '১',
                type: 'quran',
                referenceBn: 'সূরা আম্বিয়া, আয়াত ৩০',
                arabicText:
                  'أَوَلَمْ يَرَ الَّذِينَ كَفَرُوا أَنَّ السَّمَاوَاتِ وَالْأَرْضَ كَانَتَا رَتْقًا فَفَتَقْنَاهُمَا',
                explanationBn:
                  'মহান আল্লাহ জানিয়ে দিয়েছেন যে আকাশমণ্ডলী ও পৃথিবী শুরুতে ওতপ্রোতভাবে মিশে ছিল, পরে তিনিই সেগুলোকে পৃথক করে সুশৃঙ্খল করেছেন এবং পানি থেকে সকল প্রাণ সৃষ্টি করেছেন।',
              },
            ],
          },
          {
            text: 'মহান আল্লাহর আরশ ছিল পানির ওপর স্থাপিত, আর তাঁরই নির্দেশে কলম লিপিবদ্ধ করল সমস্ত তাকদীর।',
            citations: [
              {
                id: 'c-2',
                markerBn: '২',
                type: 'hadith',
                referenceBn: 'সহীহ বুখারী, হাদিস ৩১৯১',
                explanationBn:
                  'ইমরান ইবনে হুসাইন (রা.) বর্ণিত সহীহ হাদিসে রাসুলুল্লাহ ﷺ জানিয়েছেন—সবকিছুর পূর্বে কেবল আল্লাহ ছিলেন এবং তাঁর আরশ ছিল পানির ওপর।',
              },
            ],
          },
        ],
      },
    ],
  },
  null,
  2
);

const SAMPLE_DESIGNED_PAGE_JSON = JSON.stringify(
  {
    porboNumber: 1,
    title: 'মক্কা থেকে মদিনা হিজরতের মানচিত্র',
    pages: [
      {
        pageNumber: 1,
        pageType: 'designed',
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/sirat-chart.webp',
        sourceLine: 'সূত্র: আর-রাহীকুল মাখতূম, হিজরত অধ্যায়',
        sentences: [
          {
            text: 'রাসুলুল্লাহ ﷺ ও আবু বকর (রা.) রাতের আঁধারে ছওর পর্বতের গুহায় আশ্রয় নেন।',
            box: { x: 75, y: 110, w: 850, h: 155 },
          },
          {
            text: 'তিন রাত পর তাঁরা উপকূলীয় পথ ধরে মদিনার দিকে রওনা হন।',
            box: { x: 75, y: 310, w: 850, h: 155 },
          },
          {
            text: 'অবশেষে কুবা পল্লীতে পৌঁছে মুসলিম উম্মাহর প্রথম মসজিদের ভিত্তি স্থাপন করেন।',
            box: null,
          },
        ],
      },
    ],
  },
  null,
  2
);

const SAMPLE_STRUCTURED_PAGE_JSON = JSON.stringify(
  {
    porboNumber: 1,
    title: 'কুরাইশ বংশের পবিত্র ধারা ও মহানবী ﷺ-এর শৈশব',
    pages: [
      {
        pageNumber: 1,
        pageType: 'structured',
        designStyle: 'emerald-gold',
        visualType: 'chart',
        blocks: [
          {
            id: 'b-head',
            type: 'heading',
            title: 'রাসুলুল্লাহ ﷺ-এর বরকতময় বংশধারা ও শৈশব',
            subtitle: 'কুরাইশ গোত্রের শ্রেষ্ঠ পরিবারে আলোর সূচনা',
            tone: 'violet',
          },
          {
            id: 'b-chart',
            type: 'chart',
            title: 'পবিত্র বংশলতিকা (নসবনামা)',
            tone: 'violet',
            rootLabel: 'কুরাইশ (ফিহর)',
            nodes: [
              { id: 'c1', label: 'আবদুল মুত্তালিব', sublabel: 'কাবার তত্ত্বাবধায়ক', parentId: null },
              { id: 'c2', label: 'আবদুল্লাহ (রা.)', sublabel: 'পিতা', badge: 'বনু হাশিম', parentId: 'c1' },
              { id: 'c3', label: 'আবু তালিব', sublabel: 'চাচা ও অভিভাবক', parentId: 'c1' },
              { id: 'c4', label: 'মুহাম্মদ ﷺ', sublabel: 'সর্বশেষ নবী', badge: 'নবুয়ত', parentId: 'c2', tone: 'amber' },
            ],
          },
          {
            id: 'b-p1',
            type: 'paragraph',
            text: 'মক্কার সম্ভ্রান্ত কুরাইশ গোত্রের বনু হাশিম শাখায় জন্মগ্রহণ করেন মানবতার মুক্তির দূত মুহাম্মদ ﷺ। তাঁর পবিত্র বংশধারা পিতা আবদুল্লাহ ও দাদা আবদুল মুত্তালিবের মাধ্যমে সরাসরি ইবরাহিম (আ.)-এর সাথে মিলিত হয়েছে।',
          },
          {
            id: 'b-mind',
            type: 'mindMap',
            title: 'শৈশবের চারটি উজ্জ্বল গুণ',
            centerLabel: 'আল-আমীন ﷺ',
            centerSublabel: 'মক্কার আস্থার প্রতীক',
            tone: 'amber',
            branches: [
              { label: 'সত্যবাদিতা', detail: 'কখনো একটি মিথ্যাও বলেননি', tone: 'emerald' },
              { label: 'আমানতদারিতা', detail: 'সবার মূল্যবান সম্পদ সুরক্ষিত রাখতেন', tone: 'amber' },
              { label: 'দয়া ও ন্যায়', detail: 'অসহায় ও ইয়াতিমদের পাশে দাঁড়াতেন', tone: 'rose' },
              { label: 'বিনয় ও গাম্ভীর্য', detail: 'অহংকারহীন শান্ত স্বভাব', tone: 'violet' },
            ],
          },
          {
            id: 'b-src',
            type: 'sourceLine',
            text: 'সূত্র: আর-রাহীকুল মাখতূম, বংশপরিচয় ও জন্ম অধ্যায়',
          },
        ],
      },
    ],
  },
  null,
  2
);

function parseImportedPorboJson(
  rawText: string,
  fallbackPorboNumber: number
): ImportedPorboJsonPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('JSON ফরম্যাট সঠিক নয়। অনুগ্রহ করে বৈধ JSON দিন।');
  }

  let targetPorboObj: Record<string, unknown> | null = null;
  let rawPages: unknown = null;

  if (Array.isArray(parsed)) {
    rawPages = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const rec = parsed as Record<string, unknown>;
    if (Array.isArray(rec.pages)) {
      targetPorboObj = rec;
      rawPages = rec.pages;
    } else if (Array.isArray(rec.porbos) && rec.porbos.length > 0) {
      const first = rec.porbos[0];
      if (first && typeof first === 'object') {
        targetPorboObj = first as Record<string, unknown>;
        rawPages = targetPorboObj.pages;
      }
    } else if (
      rec.pageType === 'designed' ||
      rec.pageType === 'structured' ||
      Array.isArray(rec.blocks) ||
      Array.isArray(rec.sentences) ||
      Array.isArray(rec.segments)
    ) {
      // Single-page JSON import (Designed Page or Structured Blocks Page)
      rawPages = [rec];
    }
  }

  if (!Array.isArray(rawPages) || rawPages.length === 0) {
    throw new Error(
      'JSON-এ বৈধ `pages` তালিকা, `blocks` অথবা Designed Page অবজেক্ট পাওয়া যায়নি। প্রতিটি পৃষ্ঠায় `blocks`, `segments` অথবা `sentences` থাকতে হবে।'
    );
  }

  const porboNumber =
    typeof targetPorboObj?.porboNumber === 'number' &&
    targetPorboObj.porboNumber > 0
      ? Math.round(targetPorboObj.porboNumber)
      : typeof targetPorboObj?.number === 'number' && targetPorboObj.number > 0
        ? Math.round(targetPorboObj.number)
        : fallbackPorboNumber;

  const normalizedPages = normalizePages(rawPages, `imported-p${porboNumber}`);
  const citationsCount = normalizedPages.reduce(
    (sum, pg) =>
      sum +
      pg.segments.reduce((sAcc, seg) => sAcc + (seg.citations?.length ?? 0), 0),
    0
  );

  const rawQuiz = Array.isArray(targetPorboObj?.quiz)
    ? (targetPorboObj?.quiz as PorboQuizQuestion[])
    : undefined;

  return {
    porboNumber,
    title:
      typeof targetPorboObj?.title === 'string'
        ? targetPorboObj.title.trim()
        : undefined,
    subtitle:
      typeof targetPorboObj?.subtitle === 'string'
        ? targetPorboObj.subtitle.trim()
        : undefined,
    summary:
      typeof targetPorboObj?.summary === 'string'
        ? targetPorboObj.summary.trim()
        : undefined,
    takeawayBn:
      typeof targetPorboObj?.takeawayBn === 'string'
        ? targetPorboObj.takeawayBn.trim()
        : undefined,
    quiz: rawQuiz,
    pages: normalizedPages,
    citationsCount,
  };
}

interface AdminJsonImportModalProps {
  isOpen: boolean;
  defaultPorboNumber: number;
  onClose: () => void;
  onImport: (payload: ImportedPorboJsonPayload) => void;
}

export const AdminJsonImportModal: React.FC<AdminJsonImportModalProps> = ({
  isOpen,
  defaultPorboNumber,
  onClose,
  onImport,
}) => {
  const [rawJson, setRawJson] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setRawJson(content);
    };
    reader.onerror = () => {
      setErrorMsg('JSON ফাইল পড়া যায়নি।');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleApply = () => {
    setErrorMsg(null);
    if (!rawJson.trim()) {
      setErrorMsg('অনুগ্রহ করে JSON পেস্ট করুন অথবা .json ফাইল নির্বাচন করুন।');
      return;
    }
    try {
      const payload = parseImportedPorboJson(rawJson, defaultPorboNumber);
      onImport(payload);
      setRawJson('');
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'JSON পার্স করতে সমস্যা হয়েছে।'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="গল্প ও দলিল JSON ইম্পোর্ট"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-[6px] border border-[#E5B869]/30 bg-[#1F140D] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-[#E5B869]/15 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FileJson className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
            <h2 className="font-literary text-base font-bold text-[#FAF0DE]">
              গল্প ও দলিল (JSON) ইম্পোর্ট করুন
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="text-[#CBB799] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-3">
          <p className="text-xs leading-relaxed text-[#CBB799]">
            পর্বের <code className="text-[#E5B869]">pages</code>,{' '}
            <code className="text-[#E5B869]">visualType</code> (chart, graph, map, mindMap, timeline, infographic, scene), স্ট্রাকচার্ড{' '}
            <code className="text-[#E5B869]">blocks[]</code> ও প্রতিটি বাক্যের{' '}
            <code className="text-[#E5B869]">citations[]</code> সহ JSON সরাসরি ইম্পোর্ট করুন। অডিও সিঙ্ক ও পাঠ্য সম্পূর্ণ অক্ষুণ্ণ থাকবে।
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/35 bg-[#2A1B12] px-3 text-xs font-medium text-[#FAF0DE] hover:border-[#E5B869] cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-[#E5B869]" />
              <span>.json ফাইল বাছাই করুন</span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  handleFileChange(file);
                }}
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setRawJson(SAMPLE_PORBO_JSON);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-xs text-[#E5B869] hover:border-[#E5B869]/60 cursor-pointer"
            >
              <span>নমুনা JSON লোড করুন</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setRawJson(SAMPLE_DESIGNED_PAGE_JSON);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-xs text-[#F5CC7B] hover:border-[#E5B869]/60 cursor-pointer"
            >
              <span>ডিজাইনড পেজ JSON নমুনা</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setRawJson(SAMPLE_STRUCTURED_PAGE_JSON);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-emerald-400/35 bg-emerald-950/35 px-3 text-xs font-medium text-emerald-200 hover:border-emerald-400 cursor-pointer"
            >
              <span>স্ট্রাকচার্ড ব্লক JSON নমুনা</span>
            </button>
          </div>

          <textarea
            rows={12}
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            placeholder='{"title": "...", "pages": [{ "pageType": "designed", "imageUrl": "...", "sourceLine": "...", "sentences": [{ "text": "...", "box": { "x": 80, "y": 120, "w": 840, "h": 140 } }] }]}'
            className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#120B07] p-3 font-mono text-xs leading-relaxed text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
          />

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-[4px] border border-red-500/40 bg-red-950/45 px-3 py-2 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E5B869]/15 bg-[#170F0A] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-[4px] border border-[#E5B869]/25 px-4 text-xs text-[#D8C5A8] hover:text-white cursor-pointer"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="h-9 rounded-[4px] bg-[#E5B869] px-4 text-xs font-bold text-[#1B110B] hover:bg-[#F3CB7F] cursor-pointer"
          >
            বিল্ডারে লোড করুন
          </button>
        </div>
      </div>
    </div>
  );
};
