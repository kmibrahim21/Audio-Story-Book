import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  FileJson,
  ImagePlus,
  Loader2,
  Plus,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  buildSegmentsFromParagraphBlocks,
  normalizePageBlocks,
  normalizePageDesignStyle,
  normalizePageVisualType,
} from '../lib/storyRepository';
import type {
  BookPage,
  CardListBlockItem,
  ChartBlockNode,
  ComparisonBlockRow,
  FlowchartBlockStep,
  GraphBlockBar,
  InfographicBlockItem,
  MapBlockStop,
  MindMapBranch,
  PageBlock,
  PageBlockTone,
  PageDesignStyle,
  PageVisualType,
  RoutineBlockItem,
  TimelineBlockEvent,
  WoodcutSceneId,
} from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import {
  DEFAULT_PAGE_DESIGN_STYLE,
  PAGE_DESIGN_STYLE_OPTIONS,
} from '../utils/structuredPageStyles';
import { StructuredBlocksRenderer } from './StructuredBlocksRenderer';

export const VISUAL_TYPE_OPTIONS: Array<{
  value: PageVisualType;
  labelBn: string;
  blockType: PageBlock['type'];
}> = [
  { value: 'chart', labelBn: 'বংশ / সম্পর্ক চার্ট', blockType: 'chart' },
  { value: 'graph', labelBn: 'তুলনামূলক গ্রাফ', blockType: 'graph' },
  { value: 'map', labelBn: 'মানচিত্র / যাত্রাপথ', blockType: 'map' },
  { value: 'mindMap', labelBn: 'মাইন্ড ম্যাপ', blockType: 'mindMap' },
  { value: 'timeline', labelBn: 'সময়রেখা / চক্র', blockType: 'timeline' },
  { value: 'infographic', labelBn: 'ইনফোগ্রাফিক কার্ড', blockType: 'infographic' },
  { value: 'flowchart', labelBn: 'ফ্লোচার্ট', blockType: 'flowchart' },
  { value: 'comparison', labelBn: 'তুলনা চার্ট', blockType: 'comparison' },
  { value: 'routine', labelBn: 'দৈনন্দিন রুটিন', blockType: 'routine' },
  { value: 'scene', labelBn: 'দৃশ্যচিত্র (মানুষবিহীন)', blockType: 'image' },
];

const BLOCK_TYPE_OPTIONS: Array<{
  type: PageBlock['type'];
  labelBn: string;
  spoken: boolean;
}> = [
  { type: 'heading', labelBn: 'হেডিং ব্যানার', spoken: false },
  { type: 'paragraph', labelBn: 'অনুচ্ছেদ (অডিও)', spoken: true },
  { type: 'chart', labelBn: 'বংশ/সম্পর্ক চার্ট', spoken: false },
  { type: 'graph', labelBn: 'তুলনামূলক গ্রাফ', spoken: false },
  { type: 'map', labelBn: 'মানচিত্র / যাত্রাপথ', spoken: false },
  { type: 'mindMap', labelBn: 'মাইন্ড ম্যাপ', spoken: false },
  { type: 'timeline', labelBn: 'সময়রেখা / চক্র', spoken: false },
  { type: 'infographic', labelBn: 'ইনফোগ্রাফিক', spoken: false },
  { type: 'flowchart', labelBn: 'ফ্লোচার্ট', spoken: false },
  { type: 'comparison', labelBn: 'তুলনা চার্ট', spoken: false },
  { type: 'routine', labelBn: 'দৈনন্দিন রুটিন', spoken: false },
  { type: 'infoBox', labelBn: 'তথ্য বক্স', spoken: false },
  { type: 'cardList', labelBn: 'কার্ড তালিকা', spoken: false },
  { type: 'quoteBox', labelBn: 'আয়াত / হাদিস বক্স', spoken: false },
  { type: 'image', labelBn: 'দৃশ্যচিত্র', spoken: false },
  { type: 'sourceLine', labelBn: 'সূত্র লাইন', spoken: false },
];

const BLOCK_TONES: Array<{ value: PageBlockTone; labelBn: string; swatch: string }> = [
  { value: 'amber', labelBn: 'সোনালি', swatch: '#B07621' },
  { value: 'emerald', labelBn: 'সবুজ', swatch: '#1E5646' },
  { value: 'sky', labelBn: 'নীল', swatch: '#1F4B70' },
  { value: 'rose', labelBn: 'মেরুন', swatch: '#8C2F24' },
  { value: 'violet', labelBn: 'বেগুনি', swatch: '#4E3170' },
  { value: 'slate', labelBn: 'ধূসর', swatch: '#5A5046' },
];

const NON_HUMAN_SCENES: Array<{ id: WoodcutSceneId; labelBn: string }> = [
  { id: 'palm_manuscript', labelBn: 'প্রাচীন পাণ্ডুলিপি ও খেজুর পাতা' },
  { id: 'compass_chart', labelBn: 'কম্পাস ও মানচিত্র' },
  { id: 'lantern_signal', labelBn: 'রাতের প্রদীপ' },
  { id: 'golpata_wind', labelBn: 'বাতাস ও বৃক্ষ' },
  { id: 'passur_dawn', labelBn: 'ভোরের নদী' },
  { id: 'blue_mist_trees', labelBn: 'কুয়াশাচ্ছন্ন অরণ্য' },
  { id: 'luminous_tide', labelBn: 'জোৎস্না রাতের ঢেউ' },
];

function makeBlockId(pageIdx: number, suffix: string): string {
  return `p${pageIdx + 1}-${suffix}-${Date.now().toString(36).slice(-4)}${Math.random()
    .toString(36)
    .slice(2, 5)}`;
}

export function createDefaultPageBlock(
  type: PageBlock['type'],
  pageIdx: number
): PageBlock {
  const id = makeBlockId(pageIdx, type);
  switch (type) {
    case 'heading':
      return {
        id,
        type: 'heading',
        title: 'অধ্যায়ের মূল শিরোনাম',
        subtitle: 'সংক্ষিপ্ত উপশিরোনাম',
        icon: 'sparkles',
        tone: 'amber',
      };
    case 'paragraph':
      return {
        id,
        type: 'paragraph',
        text: 'এখানে গল্প বা বর্ণনার বাংলা অনুচ্ছেদ লিখুন। এই অনুচ্ছেদের বাক্যগুলো অডিও ও হাইলাইটের সাথে সিঙ্ক হবে।',
      };
    case 'infoBox':
      return {
        id,
        type: 'infoBox',
        title: 'গুরুত্বপূর্ণ তথ্যসমূহ',
        icon: 'info',
        tone: 'sky',
        items: ['প্রথম মূল পয়েন্ট এখানে লিখুন', 'দ্বিতীয় মূল পয়েন্ট এখানে লিখুন'],
      };
    case 'chart':
      return {
        id,
        type: 'chart',
        title: 'বংশ বা সম্পর্ক চার্ট',
        tone: 'emerald',
        rootLabel: 'মূল উৎস',
        nodes: [
          {
            id: `${id}-n1`,
            label: 'প্রথম ধাপ',
            sublabel: 'সংক্ষিপ্ত পরিচয়',
            parentId: null,
          },
          {
            id: `${id}-n2`,
            label: 'পরবর্তী শাখা ১',
            parentId: `${id}-n1`,
          },
          {
            id: `${id}-n3`,
            label: 'পরবর্তী শাখা ২',
            parentId: `${id}-n1`,
          },
        ],
      };
    case 'graph':
      return {
        id,
        type: 'graph',
        title: 'তুলনামূলক পরিসংখ্যান',
        subtitle: 'সংক্ষিপ্ত তুলনা',
        unit: 'বছর',
        tone: 'violet',
        bars: [
          {
            id: `${id}-b1`,
            label: 'মক্কা অধ্যায়',
            value: 53,
            displayValue: '৫৩ বছর',
            note: 'দাওয়াত ও ধৈর্যের যুগ',
            tone: 'violet',
          },
          {
            id: `${id}-b2`,
            label: 'মদিনা অধ্যায়',
            value: 10,
            displayValue: '১০ বছর',
            note: 'ইসলামি সমাজ গঠন',
            tone: 'amber',
          },
        ],
      };
    case 'map':
      return {
        id,
        type: 'map',
        title: 'ঐতিহাসিক যাত্রাপথ',
        regionLabel: 'আরব উপদ্বীপ ও হিজাজ',
        routeLabel: 'মূল সফরপথ',
        tone: 'amber',
        stops: [
          {
            id: `${id}-s1`,
            name: 'মক্কা মুকাররামা',
            role: 'সূচনা স্থান',
            detail: 'সফরের প্রথম কেন্দ্র',
            x: 34,
            y: 70,
          },
          {
            id: `${id}-s2`,
            name: 'গারে সাওর',
            role: 'বিরতি',
            detail: 'তিন রাত অবস্থান',
            x: 47,
            y: 52,
          },
          {
            id: `${id}-s3`,
            name: 'মদিনা মুনাওয়ারা',
            role: 'গন্তব্য',
            detail: 'আলোকিত শহর',
            x: 68,
            y: 26,
          },
        ],
      };
    case 'infographic':
      return {
        id,
        type: 'infographic',
        title: 'মূল শিক্ষা ও নিদর্শন',
        subtitle: 'প্রধান তিন দিক',
        tone: 'amber',
        items: [
          {
            id: `${id}-in1`,
            stepLabel: '১',
            title: 'প্রথম মূল বিষয়',
            detail: 'সংক্ষিপ্ত ও স্পষ্ট ব্যাখ্যা এখানে লিখুন।',
            tone: 'amber',
          },
          {
            id: `${id}-in2`,
            stepLabel: '২',
            title: 'দ্বিতীয় মূল বিষয়',
            detail: 'সংক্ষিপ্ত ও স্পষ্ট ব্যাখ্যা এখানে লিখুন।',
            tone: 'violet',
          },
          {
            id: `${id}-in3`,
            stepLabel: '৩',
            title: 'তৃতীয় মূল বিষয়',
            detail: 'সংক্ষিপ্ত ও স্পষ্ট ব্যাখ্যা এখানে লিখুন।',
            tone: 'emerald',
          },
        ],
      };
    case 'mindMap':
      return {
        id,
        type: 'mindMap',
        title: 'মূল ধারণার মানচিত্র',
        centerLabel: 'মূল বিষয়',
        centerSublabel: 'কেন্দ্রীয় ধারণা',
        tone: 'amber',
        branches: [
          { label: 'প্রথম দিক', detail: 'সংক্ষিপ্ত ব্যাখ্যা', tone: 'emerald' },
          { label: 'দ্বিতীয় দিক', detail: 'সংক্ষিপ্ত ব্যাখ্যা', tone: 'sky' },
          { label: 'তৃতীয় দিক', detail: 'সংক্ষিপ্ত ব্যাখ্যা', tone: 'rose' },
          { label: 'চতুর্থ দিক', detail: 'সংক্ষিপ্ত ব্যাখ্যা', tone: 'violet' },
        ],
      };
    case 'timeline':
      return {
        id,
        type: 'timeline',
        title: 'ঘটনার সময়রেখা',
        description: 'গুরুত্বপূর্ণ ঐতিহাসিক ধারাবাহিকতা',
        tone: 'emerald',
        events: [
          {
            timeLabel: '১ম হিজরি',
            title: 'প্রথম গুরুত্বপূর্ণ ঘটনা',
            description: 'সংক্ষিপ্ত বিবরণ এখানে লিখুন।',
          },
          {
            timeLabel: '২য় হিজরি',
            title: 'দ্বিতীয় গুরুত্বপূর্ণ ঘটনা',
            description: 'সংক্ষিপ্ত বিবরণ এখানে লিখুন।',
          },
        ],
      };
    case 'flowchart':
      return {
        id,
        type: 'flowchart',
        title: 'ধারাবাহিক প্রক্রিয়া (ফ্লোচার্ট)',
        description: 'ধাপে ধাপে ঘটনার অগ্রগতি',
        tone: 'sky',
        steps: [
          {
            id: `${id}-fl1`,
            stepLabel: '১',
            title: 'প্রথম ধাপ',
            detail: 'সূচনা ও প্রেক্ষাপট',
          },
          {
            id: `${id}-fl2`,
            stepLabel: '২',
            title: 'দ্বিতীয় ধাপ',
            detail: 'মূল পদক্ষেপ ও সিদ্ধান্ত',
          },
          {
            id: `${id}-fl3`,
            stepLabel: '৩',
            title: 'তৃতীয় ধাপ',
            detail: 'চূড়ান্ত ফলাফল ও শিক্ষা',
          },
        ],
      };
    case 'comparison':
      return {
        id,
        type: 'comparison',
        title: 'তুলনামূলক বিশ্লেষণ',
        description: 'দুটি অধ্যায়ের প্রধান পার্থক্য',
        leftTitle: 'মক্কী অধ্যায়',
        rightTitle: 'মাদানী অধ্যায়',
        tone: 'emerald',
        rows: [
          {
            id: `${id}-cmp1`,
            aspect: 'সময়কাল',
            leftValue: '১৩ বছর',
            rightValue: '১০ বছর',
          },
          {
            id: `${id}-cmp2`,
            aspect: 'মূল লক্ষ্য',
            leftValue: 'তাওহীদ ও ঈমানের ভিত্তি',
            rightValue: 'ইসলামি সমাজ ও রাষ্ট্র গঠন',
          },
        ],
      };
    case 'routine':
      return {
        id,
        type: 'routine',
        title: 'দৈনন্দিন আমল ও সময়সূচি',
        description: 'সুন্নাহ অনুযায়ী দিনের ভারসাম্যপূর্ণ রুটিন',
        tone: 'amber',
        items: [
          {
            id: `${id}-rt1`,
            timeLabel: 'ফজর',
            activity: 'নামাজ ও কুরআন তিলাওয়াত',
            note: 'সকালের জিকির ও দিনের শুরু',
          },
          {
            id: `${id}-rt2`,
            timeLabel: 'যোহর - আসর',
            activity: 'জ্ঞানার্জন ও জনসেবা',
            note: 'কর্ম ও ইবাদতের ভারসাম্য',
          },
          {
            id: `${id}-rt3`,
            timeLabel: 'মাগরিব - এশা',
            activity: 'পরিবারের সাথে সময় ও বিশ্রাম',
            note: 'রাতের প্রথম ভাগে ঘুম ও তাহাজ্জুদের প্রস্তুতি',
          },
        ],
      };
    case 'cardList':
      return {
        id,
        type: 'cardList',
        title: 'বিশেষ নিদর্শন ও তালিকা',
        tone: 'violet',
        cards: [
          {
            title: 'প্রথম কার্ড',
            text: 'কার্ডের সংক্ষিপ্ত বিবরণ এখানে লিখুন।',
            badge: 'নিদর্শন',
            icon: 'star',
            tone: 'amber',
          },
          {
            title: 'দ্বিতীয় কার্ড',
            text: 'কার্ডের সংক্ষিপ্ত বিবরণ এখানে লিখুন।',
            badge: 'তথ্য',
            icon: 'sparkles',
            tone: 'emerald',
          },
        ],
      };
    case 'quoteBox':
      return {
        id,
        type: 'quoteBox',
        arabicText: '',
        text: 'এখানে প্রাসঙ্গিক কুরআনের আয়াতের অনুবাদ বা সহীহ হাদিসের উদ্ধৃতি লিখুন।',
        reference: 'সূত্র: কুরআন / সহীহ হাদিস',
        tone: 'amber',
      };
    case 'image':
      return {
        id,
        type: 'image',
        woodcutSvgScene: 'palm_manuscript',
        caption: 'ঐতিহাসিক দৃশ্যচিত্র (মানুষের ছবি ছাড়া)',
      };
    case 'sourceLine':
      return {
        id,
        type: 'sourceLine',
        text: 'সূত্র: আর-রাহীকুল মাখতূম',
      };
  }
}

function getBlockTypeMeta(type: PageBlock['type']) {
  return (
    BLOCK_TYPE_OPTIONS.find((opt) => opt.type === type) ?? BLOCK_TYPE_OPTIONS[1]
  );
}

interface AdminPageBlocksEditorProps {
  page: BookPage;
  pageIdx: number;
  blocks: PageBlock[];
  designStyle?: PageDesignStyle;
  visualType?: PageVisualType;
  uploadingBlockId: string | null;
  onChangeBlocks: (pageIdx: number, nextBlocks: PageBlock[]) => void;
  onChangeDesignStyle?: (pageIdx: number, nextStyle: PageDesignStyle) => void;
  onChangeVisualType?: (pageIdx: number, nextVisual: PageVisualType) => void;
  onUploadBlockImage: (
    pageIdx: number,
    blockId: string,
    file: File | undefined
  ) => void;
  onOpenMobilePreview: () => void;
}

export const AdminPageBlocksEditor: React.FC<AdminPageBlocksEditorProps> = ({
  page,
  pageIdx,
  blocks,
  designStyle,
  visualType,
  uploadingBlockId,
  onChangeBlocks,
  onChangeDesignStyle,
  onChangeVisualType,
  onUploadBlockImage,
  onOpenMobilePreview,
}) => {
  const [expandedBlockIds, setExpandedBlockIds] = useState<
    Record<string, boolean>
  >(() => {
    const initial: Record<string, boolean> = {};
    blocks.slice(0, 2).forEach((b) => {
      initial[b.id] = true;
    });
    return initial;
  });
  const [jsonOpen, setJsonOpen] = useState(false);
  const [rawBlockJson, setRawBlockJson] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const resolvedDesignStyle: PageDesignStyle =
    normalizePageDesignStyle(designStyle ?? page.designStyle) ??
    DEFAULT_PAGE_DESIGN_STYLE;

  const resolvedVisualType: PageVisualType =
    visualType ??
    page.visualType ??
    (blocks.find((b) => b.type === 'chart')
      ? 'chart'
      : blocks.find((b) => b.type === 'graph')
        ? 'graph'
        : blocks.find((b) => b.type === 'map')
          ? 'map'
          : blocks.find((b) => b.type === 'mindMap')
            ? 'mindMap'
            : blocks.find((b) => b.type === 'timeline')
              ? 'timeline'
              : blocks.find((b) => b.type === 'infographic')
                ? 'infographic'
                : blocks.find((b) => b.type === 'flowchart')
                  ? 'flowchart'
                  : blocks.find((b) => b.type === 'comparison')
                    ? 'comparison'
                    : blocks.find((b) => b.type === 'routine')
                      ? 'routine'
                      : 'scene');

  const toggleExpanded = (blockId: string) => {
    setExpandedBlockIds((prev) => ({
      ...prev,
      [blockId]: !(prev[blockId] ?? false),
    }));
  };

  const handleSelectVisualType = (nextVisual: PageVisualType) => {
    onChangeVisualType?.(pageIdx, nextVisual);
    const meta = VISUAL_TYPE_OPTIONS.find((v) => v.value === nextVisual);
    if (meta && !blocks.some((b) => b.type === meta.blockType)) {
      const created = createDefaultPageBlock(meta.blockType, pageIdx);
      onChangeBlocks(pageIdx, [...blocks, created]);
      setExpandedBlockIds((prev) => ({ ...prev, [created.id]: true }));
    }
  };

  const handleAddBlock = (type: PageBlock['type']) => {
    const created = createDefaultPageBlock(type, pageIdx);
    onChangeBlocks(pageIdx, [...blocks, created]);
    setExpandedBlockIds((prev) => ({ ...prev, [created.id]: true }));
  };

  const handleMoveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    onChangeBlocks(pageIdx, copy);
  };

  const handleRemoveBlock = (index: number) => {
    onChangeBlocks(
      pageIdx,
      blocks.filter((_, i) => i !== index)
    );
  };

  const handleUpdateBlock = (
    index: number,
    updater: (prev: PageBlock) => PageBlock
  ) => {
    onChangeBlocks(
      pageIdx,
      blocks.map((blk, i) => (i === index ? updater(blk) : blk))
    );
  };

  const handleExportCurrentJson = () => {
    setJsonError(null);
    setRawBlockJson(
      JSON.stringify(
        {
          pageType: 'structured',
          designStyle: resolvedDesignStyle,
          visualType: resolvedVisualType,
          blocks,
        },
        null,
        2
      )
    );
    setJsonOpen(true);
  };

  const handleApplyJson = () => {
    setJsonError(null);
    if (!rawBlockJson.trim()) {
      setJsonError('JSON পেস্ট করুন।');
      return;
    }
    try {
      const parsed = JSON.parse(rawBlockJson) as unknown;
      let rawArray: unknown = null;
      let parsedVisual: PageVisualType | undefined;
      let parsedDesignStyle: PageDesignStyle | undefined;
      if (Array.isArray(parsed)) {
        rawArray = parsed;
      } else if (parsed && typeof parsed === 'object') {
        const rec = parsed as Record<string, unknown>;
        parsedVisual = normalizePageVisualType(rec.visualType);
        parsedDesignStyle = normalizePageDesignStyle(rec.designStyle);
        if (Array.isArray(rec.blocks)) {
          rawArray = rec.blocks;
        } else if (
          Array.isArray(rec.pages) &&
          rec.pages[0] &&
          typeof rec.pages[0] === 'object'
        ) {
          const firstPg = rec.pages[0] as Record<string, unknown>;
          rawArray = firstPg.blocks;
          parsedVisual =
            normalizePageVisualType(firstPg.visualType) ?? parsedVisual;
          parsedDesignStyle =
            normalizePageDesignStyle(firstPg.designStyle) ?? parsedDesignStyle;
        }
      }
      const normalized = normalizePageBlocks(rawArray, `p${page.pageNumber}`);
      if (!normalized || normalized.length === 0) {
        throw new Error(
          'বৈধ `blocks` অ্যারে পাওয়া যায়নি। কমপক্ষে একটি সঠিক ব্লক দিন।'
        );
      }
      if (parsedDesignStyle) {
        onChangeDesignStyle?.(pageIdx, parsedDesignStyle);
      }
      if (parsedVisual) {
        onChangeVisualType?.(pageIdx, parsedVisual);
      }
      onChangeBlocks(pageIdx, normalized);
      setJsonOpen(false);
    } catch (err) {
      setJsonError(
        err instanceof Error ? err.message : 'JSON পার্স করা যায়নি।'
      );
    }
  };

  const paragraphCount = blocks.filter((b) => b.type === 'paragraph').length;

  return (
    <div className="space-y-2.5 rounded-[4px] border border-emerald-400/30 bg-[#120B07]/90 p-2.5">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-400/15 pb-2">
        <div className="text-[11px] text-[#DFCCB1]">
          মোট <strong className="text-emerald-300">{toBengaliDigits(blocks.length)}</strong>টি ব্লক
          {' · '}
          <span className="text-[#E5B869]">
            {toBengaliDigits(paragraphCount)}টি অডিও অনুচ্ছেদ
          </span>
          {' · '}
          <span>{toBengaliDigits(page.segments.length)} বাক্য</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportCurrentJson}
            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/30 bg-[#1B120B] px-2 text-[10.5px] text-[#E5B869] hover:border-[#E5B869] cursor-pointer"
          >
            <FileJson className="h-3 w-3" />
            <span>{jsonOpen ? 'JSON দেখুন' : 'JSON এডিট/ইম্পোর্ট'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMobilePreview}
            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-emerald-400/45 bg-emerald-950/40 px-2 text-[10.5px] font-medium text-emerald-200 hover:border-emerald-400 cursor-pointer"
          >
            <Smartphone className="h-3 w-3" />
            <span>মোবাইল প্রিভিউ</span>
          </button>
        </div>
      </div>

      {/* 4-Design-Style Per-Page Selector (Exactly 1 Style Active Per Page) */}
      <div className="rounded-[4px] border border-[#E5B869]/30 bg-[#19110B] p-2 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
          <span className="font-semibold text-[#F5CC7B]">
            পৃষ্ঠার ডিজাইন স্টাইল (প্রতি পৃষ্ঠায় ১টি স্টাইল):
          </span>
          <span className="text-[10px] text-[#CBB799]">
            JSON-এ <code className="text-[#E5B869]">"designStyle"</code> দিয়েও সেট করা যাবে
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {PAGE_DESIGN_STYLE_OPTIONS.map((opt) => {
            const active = resolvedDesignStyle === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeDesignStyle?.(pageIdx, opt.value)}
                className={`flex items-start gap-2 rounded-[4px] border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#E5B869] bg-[#281A10] text-[#FFF8EA]'
                    : 'border-[#E5B869]/18 bg-[#120B07] text-[#DFCCB1] hover:border-[#E5B869]/45'
                }`}
              >
                <span className="mt-0.5 flex shrink-0 items-center gap-0.5">
                  <span
                    className="h-3.5 w-3.5 rounded-[2px] border border-white/25"
                    style={{ backgroundColor: opt.primarySwatch }}
                  />
                  <span
                    className="h-3.5 w-2 rounded-[2px] border border-white/20"
                    style={{ backgroundColor: opt.accentSwatch }}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold leading-snug">
                    {opt.labelBn}{' '}
                    <span className="font-mono text-[9.5px] font-normal text-[#CBB799]">
                      ({opt.value})
                    </span>
                  </span>
                  <span className="block text-[9.5px] leading-snug text-[#BFA98C]">
                    {opt.subtitleBn}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Visual Block Selector (Scene Image on Left Book Page; Charts/Graphs Inline with Prose) */}
      <div className="rounded-[4px] border border-emerald-400/20 bg-[#141714] p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <span className="font-semibold text-emerald-200">
            পৃষ্ঠার ভিজ্যুয়াল ব্লক (বাম পাতায় দৃশ্যচিত্র · চার্ট/গ্রাফ মূল লেখার সাথে):
          </span>
          <span className="text-[10px] text-[#CBB799]">
            সকল লেখা তীক্ষ্ণ টেক্সট/SVG হিসেবে দেখাবে
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {VISUAL_TYPE_OPTIONS.map((opt) => {
            const active = resolvedVisualType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSelectVisualType(opt.value)}
                className={`inline-flex h-6.5 items-center rounded-[3px] border px-2 text-[10.5px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-[#C99B3B] bg-[#0F4C3A] text-white'
                    : 'border-emerald-300/20 bg-[#120B07] text-[#DFCCB1] hover:border-emerald-300/50'
                }`}
              >
                {opt.labelBn}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Single-Page JSON Importer / Editor */}
      {jsonOpen && (
        <div className="rounded-[4px] border border-[#E5B869]/35 bg-[#19100A] p-2.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#F5CC7B]">
            <span>
              এই পৃষ্ঠার `designStyle`, `visualType` ও `blocks` JSON পেস্ট বা সম্পাদনা করুন:
            </span>
            <button
              type="button"
              onClick={() => setJsonOpen(false)}
              className="text-[#CBB799] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <textarea
            rows={7}
            value={rawBlockJson}
            onChange={(e) => setRawBlockJson(e.target.value)}
            placeholder='{ "pageType": "structured", "designStyle": "emerald-gold", "visualType": "chart", "blocks": [ { "type": "heading", "title": "..." }, { "type": "paragraph", "text": "..." } ] }'
            className="w-full rounded-[3px] border border-[#E5B869]/25 bg-[#0F0905] p-2 font-mono text-[11px] leading-relaxed text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
          />
          {jsonError && (
            <div className="flex items-start gap-1.5 rounded-[3px] border border-red-500/40 bg-red-950/40 px-2 py-1 text-[11px] text-red-200">
              <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{jsonError}</span>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setJsonOpen(false)}
              className="h-7 rounded-[3px] border border-[#E5B869]/25 px-2.5 text-[11px] text-[#CBB799] cursor-pointer"
            >
              বন্ধ করুন
            </button>
            <button
              type="button"
              onClick={handleApplyJson}
              className="h-7 rounded-[3px] bg-[#E5B869] px-3 text-[11px] font-bold text-[#1B110B] hover:bg-[#F3CB7F] cursor-pointer"
            >
              JSON ব্লকে প্রয়োগ করুন
            </button>
          </div>
        </div>
      )}

      {/* Blocks Stack */}
      {blocks.length === 0 ? (
        <div className="rounded-[4px] border border-dashed border-[#E5B869]/25 bg-[#170F0A] p-4 text-center text-[11px] text-[#9A846B]">
          কোনো ব্লক নেই। নিচের বাটন থেকে যেকোনো ব্লক যোগ করুন অথবা JSON ইম্পোর্ট করুন।
        </div>
      ) : (
        <div className="space-y-2">
          {blocks.map((block, bIdx) => {
            const meta = getBlockTypeMeta(block.type);
            const isExpanded = expandedBlockIds[block.id] ?? false;

            let summaryPreview = '';
            if (block.type === 'heading') summaryPreview = block.title;
            else if (block.type === 'paragraph') summaryPreview = block.text;
            else if (block.type === 'infoBox') summaryPreview = `${block.title} (${toBengaliDigits(block.items.length)} পয়েন্ট)`;
            else if (block.type === 'chart') summaryPreview = `${block.title || block.rootLabel || 'চার্ট'} (${toBengaliDigits(block.nodes.length)} ধাপ)`;
            else if (block.type === 'graph') summaryPreview = `${block.title || 'গ্রাফ'} (${toBengaliDigits(block.bars.length)} বার)`;
            else if (block.type === 'map') summaryPreview = `${block.title || 'মানচিত্র'} (${toBengaliDigits(block.stops.length)} স্থান)`;
            else if (block.type === 'infographic') summaryPreview = `${block.title || 'ইনফোগ্রাফিক'} (${toBengaliDigits(block.items.length)} কার্ড)`;
            else if (block.type === 'mindMap') summaryPreview = `${block.centerLabel} (${toBengaliDigits(block.branches.length)} শাখা)`;
            else if (block.type === 'timeline') summaryPreview = `${block.title || 'সময়রেখা'} (${toBengaliDigits(block.events.length)} ঘটনা)`;
            else if (block.type === 'flowchart') summaryPreview = `${block.title || 'ফ্লোচার্ট'} (${toBengaliDigits(block.steps.length)} ধাপ)`;
            else if (block.type === 'comparison') summaryPreview = `${block.title || 'তুলনা চার্ট'} (${block.leftTitle} বনাম ${block.rightTitle})`;
            else if (block.type === 'routine') summaryPreview = `${block.title || 'দৈনন্দিন রুটিন'} (${toBengaliDigits(block.items.length)} সময়)`;
            else if (block.type === 'cardList') summaryPreview = `${block.title || 'কার্ড তালিকা'} (${toBengaliDigits(block.cards.length)} কার্ড)`;
            else if (block.type === 'quoteBox') summaryPreview = block.text;
            else if (block.type === 'sourceLine') summaryPreview = block.text;
            else if (block.type === 'image') summaryPreview = block.caption || block.woodcutSvgScene || 'দৃশ্যচিত্র';

            return (
              <div
                key={block.id}
                className="rounded-[4px] border border-[#E5B869]/22 bg-[#1B120C] overflow-hidden"
              >
                {/* Block Header Row */}
                <div className="flex items-center justify-between gap-2 bg-[#23170F] px-2.5 py-1.5">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(block.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                  >
                    <span className="rounded-[2px] bg-[#E5B869]/18 px-1.5 py-0.5 text-[10px] font-semibold text-[#F5CC7B] shrink-0">
                      {toBengaliDigits(bIdx + 1)}. {meta.labelBn}
                    </span>
                    {meta.spoken ? (
                      <span
                        title="অডিও ও বাক্য হাইলাইট হবে"
                        className="inline-flex items-center gap-0.5 rounded-[2px] border border-emerald-400/35 bg-emerald-950/50 px-1 py-0.5 text-[9.5px] text-emerald-300 shrink-0"
                      >
                        <Volume2 className="h-2.5 w-2.5" />
                        <span>অডিও</span>
                      </span>
                    ) : (
                      <span
                        title="শুধুমাত্র প্রদর্শন — অডিওতে পড়া হবে না"
                        className="inline-flex items-center gap-0.5 rounded-[2px] border border-[#E5B869]/20 bg-[#150E09] px-1 py-0.5 text-[9.5px] text-[#9A846B] shrink-0"
                      >
                        <VolumeX className="h-2.5 w-2.5" />
                      </span>
                    )}
                    <span className="truncate text-[11px] text-[#DFCCB1]">
                      {summaryPreview}
                    </span>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={bIdx === 0}
                      onClick={() => handleMoveBlock(bIdx, -1)}
                      aria-label="উপরে তুলুন"
                      className="rounded-[2px] p-1 text-[#CBB799] hover:bg-[#312014] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={bIdx === blocks.length - 1}
                      onClick={() => handleMoveBlock(bIdx, 1)}
                      aria-label="নিচে নামান"
                      className="rounded-[2px] p-1 text-[#CBB799] hover:bg-[#312014] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleExpanded(block.id)}
                      aria-label={isExpanded ? 'সংকুচিত করুন' : 'সম্পাদনা করুন'}
                      className="rounded-[2px] p-1 text-[#E5B869] hover:bg-[#312014] cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveBlock(bIdx)}
                      aria-label="ব্লক মুছুন"
                      className="rounded-[2px] p-1 text-red-300/80 hover:bg-red-950/60 hover:text-red-200 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Expanded Block Fields */}
                {isExpanded && (
                  <div className="space-y-2 border-t border-[#E5B869]/12 p-2.5 text-xs">
                    {'tone' in block && block.type !== 'paragraph' && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10.5px] text-[#B8A286] mr-1">
                          রঙ:
                        </span>
                        {BLOCK_TONES.map((t) => {
                          const active = (block.tone ?? 'amber') === t.value;
                          return (
                            <button
                              key={t.value}
                              type="button"
                              onClick={() =>
                                handleUpdateBlock(bIdx, (prev) => ({
                                  ...prev,
                                  tone: t.value,
                                }))
                              }
                              className={`inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[10px] cursor-pointer ${
                                active
                                  ? 'border-[#E5B869] bg-[#E5B869]/20 text-[#FAF0DE]'
                                  : 'border-[#E5B869]/18 bg-[#140D08] text-[#B8A286]'
                              }`}
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: t.swatch }}
                              />
                              <span>{t.labelBn}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {block.type === 'heading' && (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={block.title}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'heading'
                                ? { ...prev, title: e.target.value }
                                : prev
                            )
                          }
                          placeholder="রিবন শিরোনাম..."
                          className="h-8 w-full rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-xs font-semibold text-[#FAF0DE]"
                        />
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                          <input
                            type="text"
                            value={block.subtitle ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'heading'
                                  ? { ...prev, subtitle: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="উপশিরোনাম (ঐচ্ছিক)"
                            className="sm:col-span-2 h-8 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                          />
                          <input
                            type="text"
                            value={block.icon ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'heading'
                                  ? { ...prev, icon: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="আইকন (যেমন: sparkles বা ✨)"
                            className="h-8 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                          />
                        </div>
                      </div>
                    )}

                    {block.type === 'paragraph' && (
                      <div className="space-y-1">
                        <textarea
                          rows={4}
                          value={block.text}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'paragraph'
                                ? { ...prev, text: e.target.value }
                                : prev
                            )
                          }
                          placeholder="গল্পের বাংলা অনুচ্ছেদ লিখুন (দাঁড়ি ।, ? বা ! দিলে বাক্য আলাদা হয়ে অডিওর সাথে সিঙ্ক হবে)..."
                          className="w-full rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] p-2 text-xs leading-relaxed text-[#FAF0DE]"
                        />
                        <p className="text-[10px] text-emerald-300/90">
                          এই অনুচ্ছেদটি DeeVox/MP3 অডিওতে পড়া হবে এবং বাক্য অনুযায়ী হাইলাইট হবে।
                        </p>
                      </div>
                    )}

                    {block.type === 'infoBox' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                          <input
                            type="text"
                            value={block.title}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'infoBox'
                                  ? { ...prev, title: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="বক্স শিরোনাম"
                            className="sm:col-span-2 h-8 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-xs font-semibold text-[#FAF0DE]"
                          />
                          <input
                            type="text"
                            value={block.icon ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'infoBox'
                                  ? { ...prev, icon: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="আইকন (info / star)"
                            className="h-8 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                          />
                        </div>
                        <div className="space-y-1">
                          {block.items.map((item, itIdx) => (
                            <div key={itIdx} className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={item}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'infoBox') return prev;
                                    const nextItems = [...prev.items];
                                    nextItems[itIdx] = e.target.value;
                                    return { ...prev, items: nextItems };
                                  })
                                }
                                placeholder={`পয়েন্ট ${toBengaliDigits(itIdx + 1)}`}
                                className="h-7 flex-1 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateBlock(bIdx, (prev) =>
                                    prev.type === 'infoBox'
                                      ? {
                                          ...prev,
                                          items: prev.items.filter(
                                            (_, k) => k !== itIdx
                                          ),
                                        }
                                      : prev
                                  )
                                }
                                className="p-1 text-red-300/80 hover:text-red-200 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'infoBox'
                                  ? {
                                      ...prev,
                                      items: [...prev.items, 'নতুন তথ্য পয়েন্ট'],
                                    }
                                  : prev
                              )
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#150E09] px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>পয়েন্ট যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {block.type === 'chart' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          <input
                            type="text"
                            value={block.title ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'chart'
                                  ? { ...prev, title: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="চার্টের শিরোনাম (যেমন: পবিত্র বংশলতিকা)"
                            className="h-8 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-xs text-[#FAF0DE]"
                          />
                          <input
                            type="text"
                            value={block.rootLabel ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'chart'
                                  ? { ...prev, rootLabel: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="শীর্ষ মূল শিরোনাম (যেমন: কুরাইশ)"
                            className="h-8 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-xs text-[#FAF0DE]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          {block.nodes.map((node, nIdx) => (
                            <div
                              key={node.id}
                              className="rounded-[3px] border border-[#E5B869]/18 bg-[#120B07] p-2 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold text-[#E5B869]">
                                  বক্স #{toBengaliDigits(nIdx + 1)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateBlock(bIdx, (prev) =>
                                      prev.type === 'chart'
                                        ? {
                                            ...prev,
                                            nodes: prev.nodes.filter(
                                              (n) => n.id !== node.id
                                            ),
                                          }
                                        : prev
                                    )
                                  }
                                  className="text-[10px] text-red-300 hover:underline cursor-pointer"
                                >
                                  মুছুন
                                </button>
                              </div>
                              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                <input
                                  type="text"
                                  value={node.label}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'chart') return prev;
                                      return {
                                        ...prev,
                                        nodes: prev.nodes.map((n) =>
                                          n.id === node.id
                                            ? { ...n, label: e.target.value }
                                            : n
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="নাম / শিরোনাম"
                                  className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#FAF0DE]"
                                />
                                <input
                                  type="text"
                                  value={node.sublabel ?? ''}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'chart') return prev;
                                      return {
                                        ...prev,
                                        nodes: prev.nodes.map((n) =>
                                          n.id === node.id
                                            ? { ...n, sublabel: e.target.value }
                                            : n
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="পরিচয় / উপশিরোনাম"
                                  className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#DFCCB1]"
                                />
                              </div>
                              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                <select
                                  value={node.parentId ?? ''}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'chart') return prev;
                                      return {
                                        ...prev,
                                        nodes: prev.nodes.map((n) =>
                                          n.id === node.id
                                            ? {
                                                ...n,
                                                parentId: e.target.value || null,
                                              }
                                            : n
                                        ),
                                      };
                                    })
                                  }
                                  className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#DFCCB1]"
                                >
                                  <option value="">অভিভাবক: শীর্ষ মূল বক্স</option>
                                  {block.nodes
                                    .filter((other) => other.id !== node.id)
                                    .map((other) => (
                                      <option key={other.id} value={other.id}>
                                        শাখা: {other.label}
                                      </option>
                                    ))}
                                </select>
                                <input
                                  type="text"
                                  value={node.badge ?? ''}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'chart') return prev;
                                      return {
                                        ...prev,
                                        nodes: prev.nodes.map((n) =>
                                          n.id === node.id
                                            ? { ...n, badge: e.target.value }
                                            : n
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="ব্যাজ (ঐচ্ছিক, যেমন: বনু হাশিম)"
                                  className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#DFCCB1]"
                                />
                              </div>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) => {
                                if (prev.type !== 'chart') return prev;
                                const newNode: ChartBlockNode = {
                                  id: `${prev.id}-n${Date.now().toString(36).slice(-4)}`,
                                  label: 'নতুন ধাপ',
                                  parentId: prev.nodes[0]?.id ?? null,
                                };
                                return {
                                  ...prev,
                                  nodes: [...prev.nodes, newNode],
                                };
                              })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#150E09] px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>চার্ট বক্স যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {block.type === 'graph' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                          <input
                            type="text"
                            value={block.title ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'graph'
                                  ? { ...prev, title: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="গ্রাফের শিরোনাম"
                            className="sm:col-span-2 h-8 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-xs text-[#FAF0DE]"
                          />
                          <input
                            type="text"
                            value={block.unit ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'graph'
                                  ? { ...prev, unit: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="একক (যেমন: বছর)"
                            className="h-8 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          {block.bars.map((bar, barIdx) => (
                            <div
                              key={bar.id || barIdx}
                              className="rounded-[3px] border border-[#E5B869]/18 bg-[#120B07] p-2 space-y-1.5"
                            >
                              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-12">
                                <input
                                  type="text"
                                  value={bar.label}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'graph') return prev;
                                      return {
                                        ...prev,
                                        bars: prev.bars.map((item, k) =>
                                          k === barIdx
                                            ? { ...item, label: e.target.value }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="লেবেল"
                                  className="sm:col-span-5 h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] font-semibold text-[#FAF0DE]"
                                />
                                <input
                                  type="number"
                                  value={bar.value}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'graph') return prev;
                                      return {
                                        ...prev,
                                        bars: prev.bars.map((item, k) =>
                                          k === barIdx
                                            ? {
                                                ...item,
                                                value: Number(e.target.value) || 0,
                                              }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="মান"
                                  className="sm:col-span-3 h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#F5CC7B]"
                                />
                                <input
                                  type="text"
                                  value={bar.displayValue ?? ''}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'graph') return prev;
                                      return {
                                        ...prev,
                                        bars: prev.bars.map((item, k) =>
                                          k === barIdx
                                            ? {
                                                ...item,
                                                displayValue: e.target.value,
                                              }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="বাংলা মান (ঐচ্ছিক)"
                                  className="sm:col-span-3 h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#DFCCB1]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateBlock(bIdx, (prev) =>
                                      prev.type === 'graph'
                                        ? {
                                            ...prev,
                                            bars: prev.bars.filter(
                                              (_, k) => k !== barIdx
                                            ),
                                          }
                                        : prev
                                    )
                                  }
                                  className="sm:col-span-1 p-1 text-red-300 hover:text-red-200 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                              <input
                                type="text"
                                value={bar.note ?? ''}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'graph') return prev;
                                    return {
                                      ...prev,
                                      bars: prev.bars.map((item, k) =>
                                        k === barIdx
                                          ? { ...item, note: e.target.value }
                                          : item
                                      ),
                                    };
                                  })
                                }
                                placeholder="সংক্ষিপ্ত টীকা (ঐচ্ছিক)"
                                className="h-7 w-full rounded-[3px] border border-[#E5B869]/18 bg-[#1B120C] px-2 text-[11px] text-[#DFCCB1]"
                              />
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) => {
                                if (prev.type !== 'graph') return prev;
                                const nextBar: GraphBlockBar = {
                                  id: `${prev.id}-bar${prev.bars.length + 1}`,
                                  label: 'নতুন ধাপ',
                                  value: 25,
                                  displayValue: '২৫',
                                };
                                return {
                                  ...prev,
                                  bars: [...prev.bars, nextBar],
                                };
                              })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#150E09] px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>গ্রাফ বার যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {block.type === 'map' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          <input
                            type="text"
                            value={block.title ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'map'
                                  ? { ...prev, title: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="মানচিত্রের শিরোনাম"
                            className="h-8 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-xs text-[#FAF0DE]"
                          />
                          <input
                            type="text"
                            value={block.regionLabel ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'map'
                                  ? { ...prev, regionLabel: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="অঞ্চলের নাম (যেমন: মক্কা-মদিনা)"
                            className="h-8 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-xs text-[#DFCCB1]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          {block.stops.map((stop, sIdx) => (
                            <div
                              key={stop.id || sIdx}
                              className="rounded-[3px] border border-[#E5B869]/18 bg-[#120B07] p-2 space-y-1.5"
                            >
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={stop.name}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'map') return prev;
                                      return {
                                        ...prev,
                                        stops: prev.stops.map((item, k) =>
                                          k === sIdx
                                            ? { ...item, name: e.target.value }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  placeholder={`স্থান ${toBengaliDigits(sIdx + 1)}`}
                                  className="h-7 flex-1 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] font-semibold text-[#FAF0DE]"
                                />
                                <input
                                  type="text"
                                  value={stop.role ?? ''}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'map') return prev;
                                      return {
                                        ...prev,
                                        stops: prev.stops.map((item, k) =>
                                          k === sIdx
                                            ? { ...item, role: e.target.value }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="ভূমিকা (সূচনা/বিরতি)"
                                  className="h-7 w-28 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#F5CC7B]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateBlock(bIdx, (prev) =>
                                      prev.type === 'map'
                                        ? {
                                            ...prev,
                                            stops: prev.stops.filter(
                                              (_, k) => k !== sIdx
                                            ),
                                          }
                                        : prev
                                    )
                                  }
                                  className="p-1 text-red-300 hover:text-red-200 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-12">
                                <input
                                  type="text"
                                  value={stop.detail ?? ''}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'map') return prev;
                                      return {
                                        ...prev,
                                        stops: prev.stops.map((item, k) =>
                                          k === sIdx
                                            ? { ...item, detail: e.target.value }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="বিস্তারিত তথ্য"
                                  className="sm:col-span-8 h-7 rounded-[3px] border border-[#E5B869]/18 bg-[#1B120C] px-2 text-[11px] text-[#DFCCB1]"
                                />
                                <input
                                  type="number"
                                  min={8}
                                  max={92}
                                  value={stop.x ?? 25 + sIdx * 20}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'map') return prev;
                                      return {
                                        ...prev,
                                        stops: prev.stops.map((item, k) =>
                                          k === sIdx
                                            ? {
                                                ...item,
                                                x: Math.min(92, Math.max(8, Number(e.target.value) || 50)),
                                              }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  title="X অবস্থান (৮-৯২)"
                                  className="sm:col-span-2 h-7 rounded-[3px] border border-[#E5B869]/18 bg-[#1B120C] px-1.5 text-[10.5px] text-[#DFCCB1]"
                                />
                                <input
                                  type="number"
                                  min={12}
                                  max={88}
                                  value={stop.y ?? 65 - sIdx * 18}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'map') return prev;
                                      return {
                                        ...prev,
                                        stops: prev.stops.map((item, k) =>
                                          k === sIdx
                                            ? {
                                                ...item,
                                                y: Math.min(88, Math.max(12, Number(e.target.value) || 50)),
                                              }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  title="Y অবস্থান (১২-৮৮)"
                                  className="sm:col-span-2 h-7 rounded-[3px] border border-[#E5B869]/18 bg-[#1B120C] px-1.5 text-[10.5px] text-[#DFCCB1]"
                                />
                              </div>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) => {
                                if (prev.type !== 'map') return prev;
                                const nextStop: MapBlockStop = {
                                  id: `${prev.id}-st${prev.stops.length + 1}`,
                                  name: 'নতুন স্থান',
                                  role: 'গুরুত্বপূর্ণ কেন্দ্র',
                                  detail: 'সংক্ষিপ্ত বিবরণ',
                                  x: Math.min(85, 25 + prev.stops.length * 18),
                                  y: Math.max(20, 72 - prev.stops.length * 16),
                                };
                                return {
                                  ...prev,
                                  stops: [...prev.stops, nextStop],
                                };
                              })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#150E09] px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>মানচিত্রের স্থান যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {block.type === 'infographic' && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={block.title ?? ''}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'infographic'
                                ? { ...prev, title: e.target.value }
                                : prev
                            )
                          }
                          placeholder="ইনফোগ্রাফিক শিরোনাম"
                          className="h-8 w-full rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-xs text-[#FAF0DE]"
                        />
                        <div className="space-y-1.5">
                          {block.items.map((item, iIdx) => (
                            <div
                              key={item.id || iIdx}
                              className="rounded-[3px] border border-[#E5B869]/18 bg-[#120B07] p-2 space-y-1.5"
                            >
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={item.stepLabel ?? toBengaliDigits(iIdx + 1)}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'infographic') return prev;
                                      return {
                                        ...prev,
                                        items: prev.items.map((it, k) =>
                                          k === iIdx
                                            ? { ...it, stepLabel: e.target.value }
                                            : it
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="নম্বর"
                                  className="h-7 w-12 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-1.5 text-center text-[11px] font-bold text-[#F5CC7B]"
                                />
                                <input
                                  type="text"
                                  value={item.title}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'infographic') return prev;
                                      return {
                                        ...prev,
                                        items: prev.items.map((it, k) =>
                                          k === iIdx
                                            ? { ...it, title: e.target.value }
                                            : it
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="মূল শিরোনাম"
                                  className="h-7 flex-1 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] font-semibold text-[#FAF0DE]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateBlock(bIdx, (prev) =>
                                      prev.type === 'infographic'
                                        ? {
                                            ...prev,
                                            items: prev.items.filter(
                                              (_, k) => k !== iIdx
                                            ),
                                          }
                                        : prev
                                    )
                                  }
                                  className="p-1 text-red-300 hover:text-red-200 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                              <input
                                type="text"
                                value={item.detail ?? ''}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'infographic') return prev;
                                    return {
                                      ...prev,
                                      items: prev.items.map((it, k) =>
                                        k === iIdx
                                          ? { ...it, detail: e.target.value }
                                          : it
                                      ),
                                    };
                                  })
                                }
                                placeholder="বিস্তারিত তথ্য"
                                className="h-7 w-full rounded-[3px] border border-[#E5B869]/18 bg-[#1B120C] px-2 text-[11px] text-[#DFCCB1]"
                              />
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) => {
                                if (prev.type !== 'infographic') return prev;
                                const nextItem: InfographicBlockItem = {
                                  id: `${prev.id}-it${prev.items.length + 1}`,
                                  stepLabel: toBengaliDigits(prev.items.length + 1),
                                  title: 'নতুন তথ্য কার্ড',
                                  detail: 'সংক্ষিপ্ত ব্যাখ্যা',
                                };
                                return {
                                  ...prev,
                                  items: [...prev.items, nextItem],
                                };
                              })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#150E09] px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>ইনফোগ্রাফিক কার্ড যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {block.type === 'mindMap' && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={block.title ?? ''}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'mindMap'
                                ? { ...prev, title: e.target.value }
                                : prev
                            )
                          }
                          placeholder="মাইন্ড ম্যাপ শিরোনাম (ঐচ্ছিক)"
                          className="h-8 w-full rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-xs text-[#FAF0DE]"
                        />
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          <input
                            type="text"
                            value={block.centerLabel}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'mindMap'
                                  ? { ...prev, centerLabel: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="মাঝের গোল বৃত্তের লেখা *"
                            className="h-8 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-xs font-semibold text-[#FAF0DE]"
                          />
                          <input
                            type="text"
                            value={block.centerSublabel ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'mindMap'
                                  ? { ...prev, centerSublabel: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="মাঝের উপশিরোনাম (ঐচ্ছিক)"
                            className="h-8 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          {block.branches.map((br, brIdx) => (
                            <div
                              key={br.id || brIdx}
                              className="grid grid-cols-1 gap-1.5 rounded-[3px] border border-[#E5B869]/18 bg-[#120B07] p-2 sm:grid-cols-12"
                            >
                              <input
                                type="text"
                                value={br.label}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'mindMap') return prev;
                                    return {
                                      ...prev,
                                      branches: prev.branches.map((item, k) =>
                                        k === brIdx
                                          ? { ...item, label: e.target.value }
                                          : item
                                      ),
                                    };
                                  })
                                }
                                placeholder={`শাখা ${toBengaliDigits(brIdx + 1)}`}
                                className="sm:col-span-4 h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] font-semibold text-[#FAF0DE]"
                              />
                              <input
                                type="text"
                                value={br.detail ?? ''}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'mindMap') return prev;
                                    return {
                                      ...prev,
                                      branches: prev.branches.map((item, k) =>
                                        k === brIdx
                                          ? { ...item, detail: e.target.value }
                                          : item
                                      ),
                                    };
                                  })
                                }
                                placeholder="ব্যাখ্যা"
                                className="sm:col-span-5 h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#DFCCB1]"
                              />
                              <div className="sm:col-span-3 flex items-center gap-1">
                                <select
                                  value={br.tone ?? ''}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'mindMap') return prev;
                                      return {
                                        ...prev,
                                        branches: prev.branches.map((item, k) =>
                                          k === brIdx
                                            ? {
                                                ...item,
                                                tone:
                                                  (e.target.value as PageBlockTone) ||
                                                  undefined,
                                              }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  className="h-7 flex-1 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-1.5 text-[10.5px] text-[#DFCCB1]"
                                >
                                  <option value="">স্বয়ংক্রিয় রঙ</option>
                                  {BLOCK_TONES.map((t) => (
                                    <option key={t.value} value={t.value}>
                                      {t.labelBn}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateBlock(bIdx, (prev) =>
                                      prev.type === 'mindMap'
                                        ? {
                                            ...prev,
                                            branches: prev.branches.filter(
                                              (_, k) => k !== brIdx
                                            ),
                                          }
                                        : prev
                                    )
                                  }
                                  className="p-1 text-red-300 hover:text-red-200 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) => {
                                if (prev.type !== 'mindMap') return prev;
                                const nextBranch: MindMapBranch = {
                                  id: `${prev.id}-br${prev.branches.length + 1}`,
                                  label: 'নতুন শাখা',
                                  detail: 'সংক্ষিপ্ত ব্যাখ্যা',
                                };
                                return {
                                  ...prev,
                                  branches: [...prev.branches, nextBranch],
                                };
                              })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#150E09] px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>শাখা যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {block.type === 'timeline' && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={block.title ?? ''}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'timeline'
                                ? { ...prev, title: e.target.value }
                                : prev
                            )
                          }
                          placeholder="সময়রেখার শিরোনাম"
                          className="h-8 w-full rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-xs text-[#FAF0DE]"
                        />
                        <div className="space-y-1.5">
                          {block.events.map((ev, eIdx) => (
                            <div
                              key={ev.id || eIdx}
                              className="rounded-[3px] border border-[#E5B869]/18 bg-[#120B07] p-2 space-y-1.5"
                            >
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={ev.timeLabel}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'timeline') return prev;
                                      return {
                                        ...prev,
                                        events: prev.events.map((item, k) =>
                                          k === eIdx
                                            ? { ...item, timeLabel: e.target.value }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="সময় (যেমন: ৬২২ খ্রি.)"
                                  className="h-7 w-28 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#F5CC7B]"
                                />
                                <input
                                  type="text"
                                  value={ev.title}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'timeline') return prev;
                                      return {
                                        ...prev,
                                        events: prev.events.map((item, k) =>
                                          k === eIdx
                                            ? { ...item, title: e.target.value }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="ঘটনার শিরোনাম"
                                  className="h-7 flex-1 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#FAF0DE]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateBlock(bIdx, (prev) =>
                                      prev.type === 'timeline'
                                        ? {
                                            ...prev,
                                            events: prev.events.filter(
                                              (_, k) => k !== eIdx
                                            ),
                                          }
                                        : prev
                                    )
                                  }
                                  className="p-1 text-red-300 hover:text-red-200 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                              <input
                                type="text"
                                value={ev.description ?? ''}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'timeline') return prev;
                                    return {
                                      ...prev,
                                      events: prev.events.map((item, k) =>
                                        k === eIdx
                                          ? { ...item, description: e.target.value }
                                          : item
                                      ),
                                    };
                                  })
                                }
                                placeholder="সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)"
                                className="h-7 w-full rounded-[3px] border border-[#E5B869]/18 bg-[#1B120C] px-2 text-[11px] text-[#DFCCB1]"
                              />
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) => {
                                if (prev.type !== 'timeline') return prev;
                                const nextEv: TimelineBlockEvent = {
                                  id: `${prev.id}-ev${prev.events.length + 1}`,
                                  timeLabel: 'সময়কাল',
                                  title: 'নতুন ঘটনা',
                                  description: '',
                                };
                                return {
                                  ...prev,
                                  events: [...prev.events, nextEv],
                                };
                              })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#150E09] px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>ধাপ যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {block.type === 'cardList' && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={block.title ?? ''}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'cardList'
                                ? { ...prev, title: e.target.value }
                                : prev
                            )
                          }
                          placeholder="কার্ড তালিকার শিরোনাম"
                          className="h-8 w-full rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-xs text-[#FAF0DE]"
                        />
                        <div className="space-y-1.5">
                          {block.cards.map((card, cIdx) => (
                            <div
                              key={card.id || cIdx}
                              className="rounded-[3px] border border-[#E5B869]/18 bg-[#120B07] p-2 space-y-1.5"
                            >
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={card.title}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'cardList') return prev;
                                      return {
                                        ...prev,
                                        cards: prev.cards.map((item, k) =>
                                          k === cIdx
                                            ? { ...item, title: e.target.value }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="কার্ডের শিরোনাম"
                                  className="h-7 flex-1 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] font-semibold text-[#FAF0DE]"
                                />
                                <input
                                  type="text"
                                  value={card.badge ?? ''}
                                  onChange={(e) =>
                                    handleUpdateBlock(bIdx, (prev) => {
                                      if (prev.type !== 'cardList') return prev;
                                      return {
                                        ...prev,
                                        cards: prev.cards.map((item, k) =>
                                          k === cIdx
                                            ? { ...item, badge: e.target.value }
                                            : item
                                        ),
                                      };
                                    })
                                  }
                                  placeholder="ব্যাজ"
                                  className="h-7 w-24 rounded-[3px] border border-[#E5B869]/20 bg-[#1B120C] px-2 text-[11px] text-[#F5CC7B]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateBlock(bIdx, (prev) =>
                                      prev.type === 'cardList'
                                        ? {
                                            ...prev,
                                            cards: prev.cards.filter(
                                              (_, k) => k !== cIdx
                                            ),
                                          }
                                        : prev
                                    )
                                  }
                                  className="p-1 text-red-300 hover:text-red-200 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                              <input
                                type="text"
                                value={card.text}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'cardList') return prev;
                                    return {
                                      ...prev,
                                      cards: prev.cards.map((item, k) =>
                                        k === cIdx
                                          ? { ...item, text: e.target.value }
                                          : item
                                      ),
                                    };
                                  })
                                }
                                placeholder="কার্ডের বর্ণনা"
                                className="h-7 w-full rounded-[3px] border border-[#E5B869]/18 bg-[#1B120C] px-2 text-[11px] text-[#DFCCB1]"
                              />
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) => {
                                if (prev.type !== 'cardList') return prev;
                                const nextCard: CardListBlockItem = {
                                  id: `${prev.id}-cd${prev.cards.length + 1}`,
                                  title: 'নতুন কার্ড',
                                  text: 'সংক্ষিপ্ত তথ্য',
                                  icon: 'star',
                                };
                                return {
                                  ...prev,
                                  cards: [...prev.cards, nextCard],
                                };
                              })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#150E09] px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>কার্ড যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {block.type === 'quoteBox' && (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          dir="rtl"
                          value={block.arabicText ?? ''}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'quoteBox'
                                ? { ...prev, arabicText: e.target.value }
                                : prev
                            )
                          }
                          placeholder="আরবি আয়াত বা হাদিস (ঐচ্ছিক)..."
                          className="h-8 w-full rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-right text-xs text-[#FAF0DE]"
                        />
                        <textarea
                          rows={2}
                          value={block.text}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'quoteBox'
                                ? { ...prev, text: e.target.value }
                                : prev
                            )
                          }
                          placeholder="বাংলা অনুবাদ বা উদ্ধৃতি..."
                          className="w-full rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] p-2 text-xs text-[#FAF0DE]"
                        />
                        <input
                          type="text"
                          value={block.reference ?? ''}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'quoteBox'
                                ? { ...prev, reference: e.target.value }
                                : prev
                            )
                          }
                          placeholder="সূত্র (যেমন: সূরা আল-আম্বিয়া, আয়াত ১০৭)"
                          className="h-8 w-full rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                        />
                      </div>
                    )}

                    {block.type === 'sourceLine' && (
                      <div className="space-y-1">
                        <input
                          type="text"
                          value={block.text}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'sourceLine'
                                ? { ...prev, text: e.target.value }
                                : prev
                            )
                          }
                          placeholder="যেমন: সূত্র: আর-রাহীকুল মাখতূম, পৃষ্ঠা ৪২"
                          className="h-8 w-full rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                        />
                        <p className="text-[10px] text-[#9A846B]">
                          শুধুমাত্র পৃষ্ঠার নিচে ছোট অক্ষরে দেখাবে — অডিওতে পড়া হবে না।
                        </p>
                      </div>
                    )}

                    {block.type === 'image' && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/30 bg-[#25180F] px-2 text-[11px] text-[#FAF0DE] hover:border-[#E5B869] cursor-pointer">
                            {uploadingBlockId === block.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <ImagePlus className="h-3 w-3 text-[#E5B869]" />
                            )}
                            <span>
                              {block.imageUrl ? 'ছবি বদলান' : 'ছবি আপলোড করুন'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                onUploadBlockImage(pageIdx, block.id, file);
                              }}
                            />
                          </label>
                          {block.imageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateBlock(bIdx, (prev) =>
                                  prev.type === 'image'
                                    ? { ...prev, imageUrl: undefined }
                                    : prev
                                )
                              }
                              className="text-[10.5px] text-red-300 hover:underline cursor-pointer"
                            >
                              ছবি সরান
                            </button>
                          )}
                          <select
                            value={block.woodcutSvgScene ?? 'palm_manuscript'}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'image'
                                  ? {
                                      ...prev,
                                      woodcutSvgScene: e.target
                                        .value as WoodcutSceneId,
                                    }
                                  : prev
                              )
                            }
                            className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[10.5px] text-[#DFCCB1]"
                          >
                            {NON_HUMAN_SCENES.map((sc) => (
                              <option key={sc.id} value={sc.id}>
                                দৃশ্য: {sc.labelBn}
                              </option>
                            ))}
                          </select>
                        </div>

                        {block.imageUrl && (
                          <img
                            src={block.imageUrl}
                            alt={block.caption || 'দৃশ্যচিত্র'}
                            className="h-24 w-full rounded-[3px] border border-[#E5B869]/25 object-cover"
                          />
                        )}

                        <input
                          type="text"
                          value={block.caption ?? ''}
                          onChange={(e) =>
                            handleUpdateBlock(bIdx, (prev) =>
                              prev.type === 'image'
                                ? { ...prev, caption: e.target.value }
                                : prev
                            )
                          }
                          placeholder="দৃশ্যচিত্রের ক্যাপশন (মানুষের ছবি ছাড়া)"
                          className="h-8 w-full rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                        />
                      </div>
                    )}

                    {block.type === 'flowchart' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={block.title ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'flowchart'
                                  ? { ...prev, title: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="ফ্লোচার্টের শিরোনাম"
                            className="h-8 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                          />
                          <input
                            type="text"
                            value={block.description ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'flowchart'
                                  ? { ...prev, description: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="সংক্ষিপ্ত ব্যাখ্যা (ঐচ্ছিক)"
                            className="h-8 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                          />
                        </div>
                        <div className="space-y-1.5">
                          {block.steps.map((st, sIdx) => (
                            <div
                              key={st.id || sIdx}
                              className="grid grid-cols-1 sm:grid-cols-[58px_1fr_1fr_auto] gap-1.5 items-center"
                            >
                              <input
                                type="text"
                                value={st.stepLabel ?? ''}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'flowchart') return prev;
                                    const next: FlowchartBlockStep[] = prev.steps.map(
                                      (item, i) =>
                                        i === sIdx
                                          ? { ...item, stepLabel: e.target.value }
                                          : item
                                    );
                                    return { ...prev, steps: next };
                                  })
                                }
                                placeholder="ধাপ"
                                className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                              />
                              <input
                                type="text"
                                value={st.title}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'flowchart') return prev;
                                    const next: FlowchartBlockStep[] = prev.steps.map(
                                      (item, i) =>
                                        i === sIdx
                                          ? { ...item, title: e.target.value }
                                          : item
                                    );
                                    return { ...prev, steps: next };
                                  })
                                }
                                placeholder="ধাপের শিরোনাম"
                                className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                              />
                              <input
                                type="text"
                                value={st.detail ?? ''}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'flowchart') return prev;
                                    const next: FlowchartBlockStep[] = prev.steps.map(
                                      (item, i) =>
                                        i === sIdx
                                          ? { ...item, detail: e.target.value }
                                          : item
                                    );
                                    return { ...prev, steps: next };
                                  })
                                }
                                placeholder="বিবরণ"
                                className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateBlock(bIdx, (prev) =>
                                    prev.type === 'flowchart'
                                      ? {
                                          ...prev,
                                          steps: prev.steps.filter((_, i) => i !== sIdx),
                                        }
                                      : prev
                                  )
                                }
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border border-red-400/25 text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'flowchart'
                                  ? {
                                      ...prev,
                                      steps: [
                                        ...prev.steps,
                                        {
                                          id: `${block.id}-fl${prev.steps.length + 1}`,
                                          stepLabel: toBengaliDigits(
                                            prev.steps.length + 1
                                          ),
                                          title: 'নতুন ধাপ',
                                          detail: '',
                                        },
                                      ],
                                    }
                                  : prev
                              )
                            }
                            className="inline-flex h-6.5 items-center gap-1 rounded-[3px] border border-[#E5B869]/30 px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>ধাপ যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {block.type === 'comparison' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={block.title ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'comparison'
                                  ? { ...prev, title: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="তুলনা চার্টের শিরোনাম"
                            className="h-8 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                          />
                          <input
                            type="text"
                            value={block.description ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'comparison'
                                  ? { ...prev, description: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="সংক্ষিপ্ত ব্যাখ্যা (ঐচ্ছিক)"
                            className="h-8 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                          />
                          <input
                            type="text"
                            value={block.leftTitle}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'comparison'
                                  ? { ...prev, leftTitle: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="বাম কলামের শিরোনাম"
                            className="h-7 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                          />
                          <input
                            type="text"
                            value={block.rightTitle}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'comparison'
                                  ? { ...prev, rightTitle: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="ডান কলামের শিরোনাম"
                            className="h-7 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                          />
                        </div>
                        <div className="space-y-1.5">
                          {block.rows.map((row, rIdx) => (
                            <div
                              key={row.id || rIdx}
                              className="grid grid-cols-1 sm:grid-cols-[110px_1fr_1fr_auto] gap-1.5 items-center"
                            >
                              <input
                                type="text"
                                value={row.aspect}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'comparison') return prev;
                                    const next: ComparisonBlockRow[] = prev.rows.map(
                                      (item, i) =>
                                        i === rIdx
                                          ? { ...item, aspect: e.target.value }
                                          : item
                                    );
                                    return { ...prev, rows: next };
                                  })
                                }
                                placeholder="তুলনার বিষয়"
                                className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#E5B869]"
                              />
                              <input
                                type="text"
                                value={row.leftValue}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'comparison') return prev;
                                    const next: ComparisonBlockRow[] = prev.rows.map(
                                      (item, i) =>
                                        i === rIdx
                                          ? { ...item, leftValue: e.target.value }
                                          : item
                                    );
                                    return { ...prev, rows: next };
                                  })
                                }
                                placeholder="বাম দিকের তথ্য"
                                className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                              />
                              <input
                                type="text"
                                value={row.rightValue}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'comparison') return prev;
                                    const next: ComparisonBlockRow[] = prev.rows.map(
                                      (item, i) =>
                                        i === rIdx
                                          ? { ...item, rightValue: e.target.value }
                                          : item
                                    );
                                    return { ...prev, rows: next };
                                  })
                                }
                                placeholder="ডান দিকের তথ্য"
                                className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateBlock(bIdx, (prev) =>
                                    prev.type === 'comparison'
                                      ? {
                                          ...prev,
                                          rows: prev.rows.filter((_, i) => i !== rIdx),
                                        }
                                      : prev
                                  )
                                }
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border border-red-400/25 text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'comparison'
                                  ? {
                                      ...prev,
                                      rows: [
                                        ...prev.rows,
                                        {
                                          id: `${block.id}-cmp${prev.rows.length + 1}`,
                                          aspect: 'নতুন বিষয়',
                                          leftValue: '',
                                          rightValue: '',
                                        },
                                      ],
                                    }
                                  : prev
                              )
                            }
                            className="inline-flex h-6.5 items-center gap-1 rounded-[3px] border border-[#E5B869]/30 px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>সারি যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {block.type === 'routine' && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={block.title ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'routine'
                                  ? { ...prev, title: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="দৈনন্দিন রুটিনের শিরোনাম"
                            className="h-8 rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                          />
                          <input
                            type="text"
                            value={block.description ?? ''}
                            onChange={(e) =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'routine'
                                  ? { ...prev, description: e.target.value }
                                  : prev
                              )
                            }
                            placeholder="সংক্ষিপ্ত ব্যাখ্যা (ঐচ্ছিক)"
                            className="h-8 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                          />
                        </div>
                        <div className="space-y-1.5">
                          {block.items.map((item, rIdx) => (
                            <div
                              key={item.id || rIdx}
                              className="grid grid-cols-1 sm:grid-cols-[100px_1fr_1fr_auto] gap-1.5 items-center"
                            >
                              <input
                                type="text"
                                value={item.timeLabel}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'routine') return prev;
                                    const next: RoutineBlockItem[] = prev.items.map(
                                      (it, i) =>
                                        i === rIdx
                                          ? { ...it, timeLabel: e.target.value }
                                          : it
                                    );
                                    return { ...prev, items: next };
                                  })
                                }
                                placeholder="সময় (যেমন: ফজর)"
                                className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#E5B869]"
                              />
                              <input
                                type="text"
                                value={item.activity}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'routine') return prev;
                                    const next: RoutineBlockItem[] = prev.items.map(
                                      (it, i) =>
                                        i === rIdx
                                          ? { ...it, activity: e.target.value }
                                          : it
                                    );
                                    return { ...prev, items: next };
                                  })
                                }
                                placeholder="আমল / কাজ"
                                className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#FAF0DE]"
                              />
                              <input
                                type="text"
                                value={item.note ?? ''}
                                onChange={(e) =>
                                  handleUpdateBlock(bIdx, (prev) => {
                                    if (prev.type !== 'routine') return prev;
                                    const next: RoutineBlockItem[] = prev.items.map(
                                      (it, i) =>
                                        i === rIdx
                                          ? { ...it, note: e.target.value }
                                          : it
                                    );
                                    return { ...prev, items: next };
                                  })
                                }
                                placeholder="সংক্ষিপ্ত নোট"
                                className="h-7 rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2 text-[11px] text-[#DFCCB1]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateBlock(bIdx, (prev) =>
                                    prev.type === 'routine'
                                      ? {
                                          ...prev,
                                          items: prev.items.filter((_, i) => i !== rIdx),
                                        }
                                      : prev
                                  )
                                }
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[3px] border border-red-400/25 text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateBlock(bIdx, (prev) =>
                                prev.type === 'routine'
                                  ? {
                                      ...prev,
                                      items: [
                                        ...prev.items,
                                        {
                                          id: `${block.id}-rt${prev.items.length + 1}`,
                                          timeLabel: 'সময়',
                                          activity: 'নতুন আমল',
                                          note: '',
                                        },
                                      ],
                                    }
                                  : prev
                              )
                            }
                            className="inline-flex h-6.5 items-center gap-1 rounded-[3px] border border-[#E5B869]/30 px-2 text-[10.5px] text-[#E5B869] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>সময় যোগ করুন</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Add Block Buttons */}
      <div className="pt-1 border-t border-[#E5B869]/12">
        <p className="mb-1.5 text-[10.5px] font-medium text-[#CBB799]">
          + নতুন ব্লক যোগ করুন:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {BLOCK_TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.type}
              type="button"
              onClick={() => handleAddBlock(opt.type)}
              className="inline-flex h-6.5 items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#1B120B] px-2 text-[10.5px] text-[#FAF0DE] hover:border-[#E5B869] hover:text-[#F5CC7B] cursor-pointer"
            >
              <Plus className="h-2.5 w-2.5 text-[#E5B869]" />
              <span>{opt.labelBn}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

interface AdminStructuredMobilePreviewModalProps {
  page: BookPage | null;
  porboNumber: number;
  porboTitle: string;
  onClose: () => void;
}

export const AdminStructuredMobilePreviewModal: React.FC<
  AdminStructuredMobilePreviewModalProps
> = ({ page, porboNumber, porboTitle, onClose }) => {
  const [activeSegIdx, setActiveSegIdx] = useState<number>(0);

  if (!page || page.pageType !== 'structured' || !page.blocks) return null;

  const syncedSegments =
    page.segments.length > 0
      ? page.segments
      : buildSegmentsFromParagraphBlocks(page.blocks, page.id);
  const activeSegId = syncedSegments[activeSegIdx]?.id ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="স্ট্রাকচার্ড পেজ মোবাইল প্রিভিউ"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-[390px] max-h-[92vh] flex flex-col rounded-[16px] border-2 border-emerald-400/40 bg-[#1B120C] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E5B869]/20 px-4 py-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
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

        <div className="overflow-y-auto bg-white text-[#1E1B24]">
          <StructuredBlocksRenderer
            blocks={page.blocks}
            segments={syncedSegments}
            activeSegmentId={activeSegId}
            activeSegmentProgress={0}
            fontScale={1}
            isPlaying={false}
            theme="warm"
            glossary={{}}
            isPorboOpener={Boolean(page.isPorboOpener)}
            porboTitle={porboTitle}
            porboNumber={porboNumber}
            pageNumber={page.pageNumber}
            chapterMotif={page.chapterMotif}
            designStyle={page.designStyle}
            visualType={page.visualType}
            fallbackSourceLine={page.sourceLine}
            fallbackSceneIllustration={page.illustration}
            hideFirstImageBlock={false}
            compactWidth={true}
            onSeekSegment={(segmentId) => {
              const foundIdx = syncedSegments.findIndex(
                (s) => s.id === segmentId
              );
              if (foundIdx >= 0) setActiveSegIdx(foundIdx);
            }}
            onSelectGlossary={() => {}}
          />
        </div>

        <div className="border-t border-[#E5B869]/20 bg-[#140D08] p-3 space-y-1.5">
          <p className="text-[11px] font-medium text-[#D8C5A8]">
            অডিও সিঙ্ক পরীক্ষা (শুধুমাত্র অনুচ্ছেদ ব্লক):
          </p>
          {syncedSegments.length === 0 ? (
            <p className="text-[10.5px] text-[#9A846B]">
              এই পৃষ্ঠায় কোনো paragraph ব্লক নেই (শুধুমাত্র ভিজ্যুয়াল/চার্ট ব্লক)।
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
              {syncedSegments.map((seg, sIdx) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setActiveSegIdx(sIdx)}
                  className={`rounded-[3px] border px-2 py-0.5 text-[10.5px] cursor-pointer ${
                    activeSegIdx === sIdx
                      ? 'border-emerald-400 bg-emerald-400 text-[#12100E] font-semibold'
                      : 'border-[#E5B869]/30 bg-[#1F140D] text-[#FAF0DE]'
                  }`}
                >
                  বাক্য {toBengaliDigits(sIdx + 1)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
