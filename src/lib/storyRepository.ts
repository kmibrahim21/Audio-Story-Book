import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  MUJIZA_CATEGORY_VALUE,
  SAHABA_CATEGORY_VALUE,
  type AudioSegment,
  type BookPage,
  type BookPageType,
  type CardListBlockItem,
  type ChartBlockNode,
  type ComparisonBlockRow,
  type FlowchartBlockStep,
  type GraphBlockBar,
  type InfographicBlockItem,
  type KnowledgeDomain,
  type MapBlockLegendItem,
  type MapBlockStop,
  type MapLegendSymbol,
  type MindMapBranch,
  type MujizaSubcategory,
  type PageBlock,
  type PageBlockTone,
  type PageDesignStyle,
  type PageVisualType,
  type Porbo,
  type PorboDeeVoxSettings,
  type PorboQuizQuestion,
  type RoutineBlockItem,
  type SahabaSubcategory,
  type SegmentCitation,
  type SegmentCitationType,
  type SentenceHighlightBox,
  type SentenceTiming,
  type Story,
  type StoryCategory,
  type StorySubcategory,
  type TimelineBlockEvent,
  type TimelineEraId,
  type WoodcutSceneId,
} from '../types/story';
import {
  getCategoryLabel,
  KNOWLEDGE_DOMAINS,
  MUJIZA_SUBCATEGORIES,
  normalizeTimelineEraValue,
  SAHABA_SUBCATEGORIES,
} from '../data/storyData';
import { toBengaliDigits } from '../utils/bengali';
import { resolveSentenceProsody } from '../utils/storyProsody';
import { normalizePageDesignStyle } from '../utils/structuredPageStyles';
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from './firebase';

export { normalizePageDesignStyle };

const ALLOWED_CATEGORIES: StoryCategory[] = [
  'অ্যাডভেঞ্চার',
  'রহস্য',
  'ভৌতিক',
  'রূপকথা',
  'ইতিহাস',
  'আমার উপন্যাস',
  SAHABA_CATEGORY_VALUE,
  MUJIZA_CATEGORY_VALUE,
];

const DEFAULT_FALLBACK_SCENES: WoodcutSceneId[] = [
  'compass_chart',
  'lantern_signal',
  'blue_mist_trees',
  'palm_manuscript',
  'golpata_wind',
  'cabin_lantern',
  'luminous_tide',
  'passur_dawn',
];

export interface FirestoreBookDoc {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  illustrator: string;
  category: StoryCategory;
  subcategory?: StorySubcategory;
  coverUrl: string;
  coverFallbackScene?: WoodcutSceneId;
  description: string;
  spineColor: string;
  ribbonColor: string;
  totalPorbos: number;
  published: boolean;
  createdBy: string;
  timelineEra?: TimelineEraId;
  knowledgeDomain?: KnowledgeDomain;
  seriesName?: string;
  sourceRefBn?: string;
  connectedBookIds?: string[];
}

export interface FirestorePorboDoc {
  id: string;
  bookId: string;
  porboNumber: number;
  title: string;
  subtitle: string;
  summary: string;
  audioUrl: string;
  audioDuration: number;
  pages: BookPage[];
  sentenceTimings?: SentenceTiming[];
  deevoxSettings?: PorboDeeVoxSettings;
  takeawayBn?: string;
  quiz?: PorboQuizQuestion[];
  published: boolean;
  createdBy: string;
}

export interface AdminBookRecord extends FirestoreBookDoc {
  porbos: FirestorePorboDoc[];
}

export interface SaveBookInput {
  id?: string;
  title: string;
  subtitle?: string;
  author: string;
  illustrator?: string;
  category: StoryCategory;
  subcategory?: StorySubcategory;
  coverUrl?: string;
  description: string;
  spineColor?: string;
  ribbonColor?: string;
  published?: boolean;
  existingTotalPorbos?: number;
  timelineEra?: TimelineEraId;
  knowledgeDomain?: KnowledgeDomain;
  seriesName?: string;
  sourceRefBn?: string;
  connectedBookIds?: string[];
}

export interface PublishPorboInput {
  id?: string;
  porboNumber: number;
  title: string;
  subtitle?: string;
  summary?: string;
  audioUrl: string;
  audioDuration: number;
  pages: BookPage[];
  sentenceTimings?: SentenceTiming[];
  deevoxSettings?: PorboDeeVoxSettings;
  takeawayBn?: string;
  quiz?: PorboQuizQuestion[];
  published?: boolean;
}

function clampString(val: string | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

/**
 * Allows safe HTTPS URLs (Cloudinary) or relative local illustration paths (`/illustrations/...`).
 * Blocks `javascript:`, `data:`, and other unsafe URL schemes.
 */
function sanitizeAssetUrl(url: string | undefined, maxLen: number): string {
  const trimmed = (url ?? '').trim().slice(0, maxLen);
  if (!trimmed) return '';
  if (trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  return '';
}

function generateSafeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function normalizeCategory(raw: unknown): StoryCategory {
  if (
    typeof raw === 'string' &&
    ALLOWED_CATEGORIES.includes(raw as StoryCategory)
  ) {
    return raw as StoryCategory;
  }
  return 'অ্যাডভেঞ্চার';
}

function normalizeSubcategory(
  category: StoryCategory,
  raw: unknown
): StorySubcategory | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  if (
    category === SAHABA_CATEGORY_VALUE &&
    SAHABA_SUBCATEGORIES.includes(trimmed as SahabaSubcategory)
  ) {
    return trimmed as SahabaSubcategory;
  }
  if (
    category === MUJIZA_CATEGORY_VALUE &&
    MUJIZA_SUBCATEGORIES.includes(trimmed as MujizaSubcategory)
  ) {
    return trimmed as MujizaSubcategory;
  }
  return undefined;
}

const VALID_KNOWLEDGE_DOMAIN_SET = new Set<string>(KNOWLEDGE_DOMAINS);

function normalizeTimelineEra(raw: unknown): TimelineEraId | undefined {
  return normalizeTimelineEraValue(raw);
}

function normalizeKnowledgeDomain(raw: unknown): KnowledgeDomain | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return VALID_KNOWLEDGE_DOMAIN_SET.has(trimmed)
    ? (trimmed as KnowledgeDomain)
    : undefined;
}

function normalizeConnectedBookIds(
  raw: unknown,
  selfBookId?: string
): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const unique: string[] = [];
  const seen = new Set<string>();
  if (selfBookId) seen.add(selfBookId);
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const cleaned = entry.trim().slice(0, 128);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    unique.push(cleaned);
    if (unique.length >= 20) break;
  }
  return unique.length > 0 ? unique : undefined;
}

interface RawFirestoreSegment extends Omit<Partial<AudioSegment>, 'box'> {
  box?: unknown;
}

interface RawFirestorePage {
  id?: string;
  pageNumber?: number;
  isPorboOpener?: boolean;
  chapterMotif?: string;
  sceneLocation?: string;
  pageType?: BookPageType | string;
  designStyle?: PageDesignStyle | string;
  visualType?: PageVisualType | string;
  designedImageUrl?: string;
  blocks?: unknown[];
  sourceLine?: string;
  imageUrl?: string;
  caption?: string;
  plateNumber?: string;
  woodcutSvgScene?: WoodcutSceneId;
  illustration?: Partial<BookPage['illustration']>;
  segments?: RawFirestoreSegment[];
  sentences?: RawFirestoreSegment[];
}

const VALID_VISUAL_TYPES = new Set<PageVisualType>([
  'scene',
  'chart',
  'graph',
  'map',
  'mindMap',
  'timeline',
  'infographic',
  'flowchart',
  'comparison',
  'routine',
]);

const VALID_MAP_SYMBOLS = new Set<MapLegendSymbol>([
  'route',
  'city',
  'battle',
  'fortress',
  'dot',
]);

function normalizeMapSymbol(raw: unknown): MapLegendSymbol | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().toLowerCase() as MapLegendSymbol;
  return VALID_MAP_SYMBOLS.has(cleaned) ? cleaned : undefined;
}

export function normalizePageVisualType(
  raw: unknown
): PageVisualType | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (lower === 'mindmap' || lower === 'mind_map' || lower === 'relationship') {
    return 'mindMap';
  }
  if (lower === 'image') return 'scene';
  if (lower === 'flow' || lower === 'flow_chart') return 'flowchart';
  if (lower === 'compare' || lower === 'vs') return 'comparison';
  if (lower === 'daily' || lower === 'schedule' || lower === 'daily_routine') {
    return 'routine';
  }
  return VALID_VISUAL_TYPES.has(trimmed as PageVisualType)
    ? (trimmed as PageVisualType)
    : undefined;
}

const VALID_BLOCK_TONES = new Set<PageBlockTone>([
  'amber',
  'emerald',
  'sky',
  'rose',
  'violet',
  'slate',
]);

function normalizeBlockTone(raw: unknown): PageBlockTone | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim() as PageBlockTone;
  return VALID_BLOCK_TONES.has(trimmed) ? trimmed : undefined;
}

export function extractBengaliSentences(rawText: string): string[] {
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/\n+/g, ' ')
    .split(/(?<=[।?!])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function extractParagraphSentencesFromBlocks(
  blocks: PageBlock[]
): string[] {
  const sentences: string[] = [];
  for (const block of blocks) {
    if (block.type !== 'paragraph') continue;
    sentences.push(...extractBengaliSentences(block.text));
  }
  return sentences;
}

export function buildSegmentsFromParagraphBlocks(
  blocks: PageBlock[],
  pageIdPrefix: string,
  existingSegments: AudioSegment[] = []
): AudioSegment[] {
  const sentences = extractParagraphSentencesFromBlocks(blocks);
  if (sentences.length === 0) return [];

  let cursor = 0;
  return sentences.map((sentence, sIdx) => {
    const prev = existingSegments[sIdx];
    const estSec = Math.max(
      2.2,
      Number((sentence.length / 11 + 0.4).toFixed(2))
    );
    const hasMatchingPrev = Boolean(prev && prev.text.trim() === sentence);
    const startTime = hasMatchingPrev && prev
      ? prev.startTime
      : Number(cursor.toFixed(2));
    const endTime = hasMatchingPrev && prev
      ? prev.endTime
      : Number((cursor + estSec).toFixed(2));
    cursor = Math.max(cursor + estSec, endTime);

    const detected = resolveSentenceProsody(sentence).mood;
    const mood = detected === 'question' ? 'suspense' : detected;

    return {
      id: prev?.id || `${pageIdPrefix}-s${sIdx + 1}`,
      text: sentence,
      startTime,
      endTime,
      mood: prev?.mood ?? mood,
      ...(prev?.speakerVoice ? { speakerVoice: prev.speakerVoice } : {}),
      ...(prev?.citations && prev.citations.length > 0
        ? { citations: prev.citations }
        : {}),
    };
  });
}

/**
 * Maps page-level `segments` sequentially onto `paragraph` blocks so each
 * paragraph block highlights & seeks its own synchronized AudioSegment slice
 * without ever feeding non-narration blocks (charts/mindMaps/sourceLine) to TTS.
 */
export function splitSegmentsByParagraphBlocks(
  blocks: PageBlock[],
  segments: AudioSegment[]
): Map<string, AudioSegment[]> {
  const result = new Map<string, AudioSegment[]>();
  const paragraphBlocks = blocks.filter(
    (b): b is Extract<PageBlock, { type: 'paragraph' }> =>
      b.type === 'paragraph'
  );
  let cursor = 0;

  paragraphBlocks.forEach((block, idx) => {
    const sentences = extractBengaliSentences(block.text);
    const isLast = idx === paragraphBlocks.length - 1;
    const expectedCount = sentences.length;

    if (cursor < segments.length) {
      const sliceEnd = isLast
        ? segments.length
        : Math.min(segments.length, cursor + Math.max(1, expectedCount));
      const sliced = segments.slice(cursor, sliceEnd);
      cursor = sliceEnd;
      if (sliced.length > 0) {
        result.set(block.id, sliced);
        return;
      }
    }

    // Fallback read-only segments if previewing edited paragraph text before rebuild
    result.set(
      block.id,
      sentences.map((text, sIdx) => ({
        id: `${block.id}-s${sIdx + 1}`,
        text,
        startTime: sIdx * 3,
        endTime: (sIdx + 1) * 3,
        mood: 'narration',
      }))
    );
  });

  return result;
}

function flattenChartTreeItems(
  items: unknown[],
  parentId: string | null,
  out: ChartBlockNode[],
  idPrefix: string
): void {
  for (const item of items) {
    if (out.length >= 32) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const label = clampString(
      typeof rec.label === 'string'
        ? rec.label
        : typeof rec.name === 'string'
          ? rec.name
          : typeof rec.title === 'string'
            ? rec.title
            : '',
      140
    );
    if (!label) continue;
    const nodeId =
      typeof rec.id === 'string' && clampString(rec.id, 64)
        ? clampString(rec.id, 64)
        : `${idPrefix}-n${out.length + 1}`;
    const sublabel = clampString(
      typeof rec.sublabel === 'string'
        ? rec.sublabel
        : typeof rec.subtitle === 'string'
          ? rec.subtitle
          : typeof rec.role === 'string'
            ? rec.role
            : '',
      140
    );
    const badge = clampString(
      typeof rec.badge === 'string' ? rec.badge : '',
      48
    );
    const tone = normalizeBlockTone(rec.tone);
    const explicitParent =
      rec.parentId === null
        ? null
        : typeof rec.parentId === 'string' && clampString(rec.parentId, 64)
          ? clampString(rec.parentId, 64)
          : parentId;

    out.push({
      id: nodeId,
      label,
      ...(sublabel ? { sublabel } : {}),
      parentId: explicitParent,
      ...(badge ? { badge } : {}),
      ...(tone ? { tone } : {}),
    });

    if (Array.isArray(rec.children) && rec.children.length > 0) {
      flattenChartTreeItems(rec.children, nodeId, out, idPrefix);
    }
  }
}

export function normalizePageBlocks(
  rawBlocks: unknown,
  pageIdPrefix: string
): PageBlock[] | undefined {
  if (!Array.isArray(rawBlocks) || rawBlocks.length === 0) return undefined;
  const cleaned: PageBlock[] = [];

  for (let i = 0; i < rawBlocks.length && cleaned.length < 40; i += 1) {
    const raw = rawBlocks[i];
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Record<string, unknown>;
    const rawType = typeof rec.type === 'string' ? rec.type.trim() : '';
    const blockId =
      typeof rec.id === 'string' && clampString(rec.id, 64)
        ? clampString(rec.id, 64)
        : `${pageIdPrefix}-b${cleaned.length + 1}`;
    const tone = normalizeBlockTone(rec.tone);

    if (rawType === 'heading') {
      const title = clampString(
        typeof rec.title === 'string'
          ? rec.title
          : typeof rec.text === 'string'
            ? rec.text
            : '',
        220
      );
      if (!title) continue;
      const subtitle = clampString(
        typeof rec.subtitle === 'string'
          ? rec.subtitle
          : typeof rec.subTitle === 'string'
            ? rec.subTitle
            : '',
        240
      );
      const icon = clampString(
        typeof rec.icon === 'string' ? rec.icon : '',
        32
      );
      cleaned.push({
        id: blockId,
        type: 'heading',
        title,
        ...(subtitle ? { subtitle } : {}),
        ...(icon ? { icon } : {}),
        ...(tone ? { tone } : {}),
      });
    } else if (rawType === 'paragraph') {
      const text = clampString(
        typeof rec.text === 'string'
          ? rec.text
          : typeof rec.content === 'string'
            ? rec.content
            : '',
        6000
      );
      if (!text) continue;
      cleaned.push({
        id: blockId,
        type: 'paragraph',
        text,
        ...(tone ? { tone } : {}),
      });
    } else if (rawType === 'infoBox') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : 'মূল তথ্য',
        200
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const rawItems = Array.isArray(rec.items)
        ? rec.items
        : Array.isArray(rec.points)
          ? rec.points
          : [];
      const items = rawItems
        .filter((it): it is string => typeof it === 'string')
        .map((it) => clampString(it, 500))
        .filter(Boolean)
        .slice(0, 20);
      if (!title && items.length === 0) continue;
      const icon = clampString(
        typeof rec.icon === 'string' ? rec.icon : '',
        32
      );
      cleaned.push({
        id: blockId,
        type: 'infoBox',
        title: title || 'মূল তথ্য',
        ...(description ? { description } : {}),
        ...(icon ? { icon } : {}),
        ...(tone ? { tone } : {}),
        items,
      });
    } else if (rawType === 'chart') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : '',
        200
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const rootLabel = clampString(
        typeof rec.rootLabel === 'string' ? rec.rootLabel : '',
        140
      );
      const nodes: ChartBlockNode[] = [];
      if (Array.isArray(rec.nodes)) {
        flattenChartTreeItems(rec.nodes, null, nodes, blockId);
      } else if (Array.isArray(rec.levels)) {
        let prevParentId: string | null = null;
        for (const lvl of rec.levels) {
          if (!Array.isArray(lvl)) continue;
          let firstOfLevelId: string | null = null;
          for (const entry of lvl) {
            if (nodes.length >= 32) break;
            const label = clampString(
              typeof entry === 'string'
                ? entry
                : entry && typeof entry === 'object' && typeof (entry as Record<string, unknown>).label === 'string'
                  ? String((entry as Record<string, unknown>).label)
                  : '',
              140
            );
            if (!label) continue;
            const nId = `${blockId}-n${nodes.length + 1}`;
            if (!firstOfLevelId) firstOfLevelId = nId;
            nodes.push({ id: nId, label, parentId: prevParentId });
          }
          if (firstOfLevelId) prevParentId = firstOfLevelId;
        }
      }
      if (nodes.length === 0 && !rootLabel) continue;
      cleaned.push({
        id: blockId,
        type: 'chart',
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        ...(tone ? { tone } : {}),
        ...(rootLabel ? { rootLabel } : {}),
        nodes,
      });
    } else if (rawType === 'graph') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : '',
        200
      );
      const subtitle = clampString(
        typeof rec.subtitle === 'string' ? rec.subtitle : '',
        220
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const unit = clampString(
        typeof rec.unit === 'string' ? rec.unit : '',
        48
      );
      const rawBars = Array.isArray(rec.bars)
        ? rec.bars
        : Array.isArray(rec.data)
          ? rec.data
          : Array.isArray(rec.series)
            ? rec.series
            : Array.isArray(rec.items)
              ? rec.items
              : [];
      const bars: GraphBlockBar[] = [];
      for (const bar of rawBars.slice(0, 14)) {
        if (!bar || typeof bar !== 'object') continue;
        const bRec = bar as Record<string, unknown>;
        const label = clampString(
          typeof bRec.label === 'string'
            ? bRec.label
            : typeof bRec.name === 'string'
              ? bRec.name
              : typeof bRec.title === 'string'
                ? bRec.title
                : '',
          120
        );
        const rawVal = Number(bRec.value ?? bRec.count ?? bRec.amount ?? 0);
        const value = Number.isFinite(rawVal) ? Math.max(0, rawVal) : 0;
        if (!label) continue;
        const displayValue = clampString(
          typeof bRec.displayValue === 'string'
            ? bRec.displayValue
            : typeof bRec.display === 'string'
              ? bRec.display
              : '',
          64
        );
        const note = clampString(
          typeof bRec.note === 'string' ? bRec.note : '',
          180
        );
        const bTone = normalizeBlockTone(bRec.tone);
        bars.push({
          id:
            typeof bRec.id === 'string' && clampString(bRec.id, 64)
              ? clampString(bRec.id, 64)
              : `${blockId}-g${bars.length + 1}`,
          label,
          value,
          ...(displayValue ? { displayValue } : {}),
          ...(note ? { note } : {}),
          ...(bTone ? { tone: bTone } : {}),
        });
      }
      if (bars.length === 0) continue;
      cleaned.push({
        id: blockId,
        type: 'graph',
        ...(title ? { title } : {}),
        ...(subtitle ? { subtitle } : {}),
        ...(description ? { description } : {}),
        ...(unit ? { unit } : {}),
        ...(tone ? { tone } : {}),
        bars,
      });
    } else if (rawType === 'map') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : '',
        200
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const regionLabel = clampString(
        typeof rec.regionLabel === 'string'
          ? rec.regionLabel
          : typeof rec.region === 'string'
            ? rec.region
            : '',
        120
      );
      const routeLabel = clampString(
        typeof rec.routeLabel === 'string'
          ? rec.routeLabel
          : typeof rec.subtitle === 'string'
            ? rec.subtitle
            : '',
        180
      );
      const rawLegend = Array.isArray(rec.legend)
        ? rec.legend
        : Array.isArray(rec.keys)
          ? rec.keys
          : [];
      const legend: MapBlockLegendItem[] = [];
      for (const lg of rawLegend.slice(0, 8)) {
        if (typeof lg === 'string') {
          const label = clampString(lg, 90);
          if (label) legend.push({ label });
        } else if (lg && typeof lg === 'object') {
          const lRec = lg as Record<string, unknown>;
          const label = clampString(
            typeof lRec.label === 'string'
              ? lRec.label
              : typeof lRec.name === 'string'
                ? lRec.name
                : '',
            90
          );
          if (!label) continue;
          const color =
            typeof lRec.color === 'string' &&
            /^#[0-9a-fA-F]{3,8}$/.test(lRec.color.trim())
              ? lRec.color.trim()
              : undefined;
          const symbol = normalizeMapSymbol(lRec.symbol);
          legend.push({
            label,
            ...(color ? { color } : {}),
            ...(symbol ? { symbol } : {}),
          });
        }
      }
      const rawStops = Array.isArray(rec.stops)
        ? rec.stops
        : Array.isArray(rec.locations)
          ? rec.locations
          : Array.isArray(rec.points)
            ? rec.points
            : Array.isArray(rec.markers)
              ? rec.markers
              : [];
      const stops: MapBlockStop[] = [];
      for (const st of rawStops.slice(0, 12)) {
        if (typeof st === 'string') {
          const name = clampString(st, 120);
          if (name) stops.push({ id: `${blockId}-st${stops.length + 1}`, name });
        } else if (st && typeof st === 'object') {
          const sRec = st as Record<string, unknown>;
          const name = clampString(
            typeof sRec.name === 'string'
              ? sRec.name
              : typeof sRec.place === 'string'
                ? sRec.place
                : typeof sRec.label === 'string'
                  ? sRec.label
                  : typeof sRec.title === 'string'
                    ? sRec.title
                    : '',
            120
          );
          if (!name) continue;
          const role = clampString(
            typeof sRec.role === 'string' ? sRec.role : '',
            80
          );
          const detail = clampString(
            typeof sRec.detail === 'string'
              ? sRec.detail
              : typeof sRec.note === 'string'
                ? sRec.note
                : typeof sRec.description === 'string'
                  ? sRec.description
                  : '',
            240
          );
          const badge = clampString(
            typeof sRec.badge === 'string'
              ? sRec.badge
              : typeof sRec.year === 'string'
                ? sRec.year
                : '',
            48
          );
          const rx = Number(sRec.x);
          const ry = Number(sRec.y);
          const x =
            typeof sRec.x === 'number' && Number.isFinite(rx)
              ? Math.max(8, Math.min(92, Math.round(rx)))
              : undefined;
          const y =
            typeof sRec.y === 'number' && Number.isFinite(ry)
              ? Math.max(12, Math.min(88, Math.round(ry)))
              : undefined;
          const symbol = normalizeMapSymbol(sRec.symbol);
          const sTone = normalizeBlockTone(sRec.tone);
          stops.push({
            id:
              typeof sRec.id === 'string' && clampString(sRec.id, 64)
                ? clampString(sRec.id, 64)
                : `${blockId}-st${stops.length + 1}`,
            name,
            ...(role ? { role } : {}),
            ...(detail ? { detail } : {}),
            ...(x !== undefined ? { x } : {}),
            ...(y !== undefined ? { y } : {}),
            ...(badge ? { badge } : {}),
            ...(symbol ? { symbol } : {}),
            ...(sTone ? { tone: sTone } : {}),
          });
        }
      }
      if (stops.length === 0) continue;
      cleaned.push({
        id: blockId,
        type: 'map',
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        ...(regionLabel ? { regionLabel } : {}),
        ...(routeLabel ? { routeLabel } : {}),
        ...(legend.length > 0 ? { legend } : {}),
        ...(tone ? { tone } : {}),
        stops,
      });
    } else if (rawType === 'infographic') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : '',
        200
      );
      const subtitle = clampString(
        typeof rec.subtitle === 'string' ? rec.subtitle : '',
        220
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const layout =
        rec.layout === 'diamond' || rec.layout === 'steps'
          ? rec.layout
          : undefined;
      const centerLabel = clampString(
        typeof rec.centerLabel === 'string' ? rec.centerLabel : '',
        100
      );
      const rawItems = Array.isArray(rec.items)
        ? rec.items
        : Array.isArray(rec.steps)
          ? rec.steps
          : Array.isArray(rec.cards)
            ? rec.cards
            : [];
      const items: InfographicBlockItem[] = [];
      for (const it of rawItems.slice(0, 12)) {
        if (typeof it === 'string') {
          const t = clampString(it, 180);
          if (t) {
            items.push({
              id: `${blockId}-inf${items.length + 1}`,
              stepLabel: toBengaliDigits(items.length + 1),
              title: t,
            });
          }
        } else if (it && typeof it === 'object') {
          const iRec = it as Record<string, unknown>;
          const iTitle = clampString(
            typeof iRec.title === 'string'
              ? iRec.title
              : typeof iRec.label === 'string'
                ? iRec.label
                : '',
            180
          );
          const detail = clampString(
            typeof iRec.detail === 'string'
              ? iRec.detail
              : typeof iRec.text === 'string'
                ? iRec.text
                : typeof iRec.description === 'string'
                  ? iRec.description
                  : '',
            320
          );
          if (!iTitle && !detail) continue;
          const stepLabel = clampString(
            typeof iRec.stepLabel === 'string'
              ? iRec.stepLabel
              : typeof iRec.step === 'string'
                ? iRec.step
                : typeof iRec.number === 'string'
                  ? iRec.number
                  : '',
            24
          );
          const icon = clampString(
            typeof iRec.icon === 'string' ? iRec.icon : '',
            32
          );
          const iTone = normalizeBlockTone(iRec.tone);
          items.push({
            id:
              typeof iRec.id === 'string' && clampString(iRec.id, 64)
                ? clampString(iRec.id, 64)
                : `${blockId}-inf${items.length + 1}`,
            ...(stepLabel ? { stepLabel } : {}),
            title: iTitle || detail.slice(0, 80),
            ...(detail ? { detail } : {}),
            ...(icon ? { icon } : {}),
            ...(iTone ? { tone: iTone } : {}),
          });
        }
      }
      if (items.length === 0) continue;
      cleaned.push({
        id: blockId,
        type: 'infographic',
        ...(title ? { title } : {}),
        ...(subtitle ? { subtitle } : {}),
        ...(description ? { description } : {}),
        ...(layout ? { layout } : {}),
        ...(centerLabel ? { centerLabel } : {}),
        ...(tone ? { tone } : {}),
        items,
      });
    } else if (rawType === 'mindMap' || rawType === 'relationship') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : '',
        200
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const centerLabel = clampString(
        typeof rec.centerLabel === 'string'
          ? rec.centerLabel
          : typeof rec.center === 'string'
            ? rec.center
            : '',
        140
      );
      const centerSublabel = clampString(
        typeof rec.centerSublabel === 'string' ? rec.centerSublabel : '',
        140
      );
      const rawBranches = Array.isArray(rec.branches)
        ? rec.branches
        : Array.isArray(rec.nodes)
          ? rec.nodes
          : Array.isArray(rec.items)
            ? rec.items
            : [];
      const branches: MindMapBranch[] = [];
      for (const br of rawBranches.slice(0, 12)) {
        if (typeof br === 'string') {
          const label = clampString(br, 140);
          if (label) branches.push({ id: `${blockId}-br${branches.length + 1}`, label });
        } else if (br && typeof br === 'object') {
          const bRec = br as Record<string, unknown>;
          const label = clampString(
            typeof bRec.label === 'string'
              ? bRec.label
              : typeof bRec.title === 'string'
                ? bRec.title
                : '',
            140
          );
          if (!label) continue;
          const detail = clampString(
            typeof bRec.detail === 'string'
              ? bRec.detail
              : typeof bRec.text === 'string'
                ? bRec.text
                : '',
            220
          );
          const brTone = normalizeBlockTone(bRec.tone);
          branches.push({
            id:
              typeof bRec.id === 'string' && clampString(bRec.id, 64)
                ? clampString(bRec.id, 64)
                : `${blockId}-br${branches.length + 1}`,
            label,
            ...(detail ? { detail } : {}),
            ...(brTone ? { tone: brTone } : {}),
          });
        }
      }
      if (!centerLabel && branches.length === 0) continue;
      cleaned.push({
        id: blockId,
        type: 'mindMap',
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        centerLabel: centerLabel || 'মূল বিষয়',
        ...(centerSublabel ? { centerSublabel } : {}),
        ...(tone ? { tone } : {}),
        branches,
      });
    } else if (rawType === 'timeline') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : '',
        200
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const layout =
        rec.layout === 'circular' || rec.layout === 'vertical'
          ? rec.layout
          : undefined;
      const rawEvents = Array.isArray(rec.events)
        ? rec.events
        : Array.isArray(rec.items)
          ? rec.items
          : Array.isArray(rec.steps)
            ? rec.steps
            : [];
      const events: TimelineBlockEvent[] = [];
      for (const ev of rawEvents.slice(0, 20)) {
        if (!ev || typeof ev !== 'object') continue;
        const eRec = ev as Record<string, unknown>;
        const timeLabel = clampString(
          typeof eRec.timeLabel === 'string'
            ? eRec.timeLabel
            : typeof eRec.time === 'string'
              ? eRec.time
              : typeof eRec.year === 'string'
                ? eRec.year
                : typeof eRec.date === 'string'
                  ? eRec.date
                  : '',
          80
        );
        const evTitle = clampString(
          typeof eRec.title === 'string'
            ? eRec.title
            : typeof eRec.label === 'string'
              ? eRec.label
              : '',
          180
        );
        const evDescription = clampString(
          typeof eRec.description === 'string'
            ? eRec.description
            : typeof eRec.text === 'string'
              ? eRec.text
              : '',
          400
        );
        if (!evTitle && !evDescription) continue;
        const evTone = normalizeBlockTone(eRec.tone);
        events.push({
          id:
            typeof eRec.id === 'string' && clampString(eRec.id, 64)
              ? clampString(eRec.id, 64)
              : `${blockId}-ev${events.length + 1}`,
          timeLabel: timeLabel || toBengaliDigits(events.length + 1),
          title: evTitle || evDescription.slice(0, 80),
          ...(evDescription ? { description: evDescription } : {}),
          ...(evTone ? { tone: evTone } : {}),
        });
      }
      if (events.length === 0) continue;
      cleaned.push({
        id: blockId,
        type: 'timeline',
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        ...(layout ? { layout } : {}),
        ...(tone ? { tone } : {}),
        events,
      });
    } else if (rawType === 'flowchart') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : '',
        200
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const rawSteps = Array.isArray(rec.steps)
        ? rec.steps
        : Array.isArray(rec.nodes)
          ? rec.nodes
          : Array.isArray(rec.items)
            ? rec.items
            : [];
      const steps: FlowchartBlockStep[] = [];
      for (const st of rawSteps.slice(0, 12)) {
        if (typeof st === 'string') {
          const t = clampString(st, 180);
          if (t) {
            steps.push({
              id: `${blockId}-fl${steps.length + 1}`,
              stepLabel: toBengaliDigits(steps.length + 1),
              title: t,
            });
          }
        } else if (st && typeof st === 'object') {
          const sRec = st as Record<string, unknown>;
          const sTitle = clampString(
            typeof sRec.title === 'string'
              ? sRec.title
              : typeof sRec.label === 'string'
                ? sRec.label
                : '',
            180
          );
          const detail = clampString(
            typeof sRec.detail === 'string'
              ? sRec.detail
              : typeof sRec.description === 'string'
                ? sRec.description
                : typeof sRec.text === 'string'
                  ? sRec.text
                  : '',
            320
          );
          if (!sTitle && !detail) continue;
          const stepLabel = clampString(
            typeof sRec.stepLabel === 'string'
              ? sRec.stepLabel
              : typeof sRec.step === 'string'
                ? sRec.step
                : '',
            24
          );
          const sTone = normalizeBlockTone(sRec.tone);
          steps.push({
            id:
              typeof sRec.id === 'string' && clampString(sRec.id, 64)
                ? clampString(sRec.id, 64)
                : `${blockId}-fl${steps.length + 1}`,
            ...(stepLabel ? { stepLabel } : {}),
            title: sTitle || detail.slice(0, 80),
            ...(detail ? { detail } : {}),
            ...(sTone ? { tone: sTone } : {}),
          });
        }
      }
      if (steps.length === 0) continue;
      cleaned.push({
        id: blockId,
        type: 'flowchart',
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        ...(tone ? { tone } : {}),
        steps,
      });
    } else if (rawType === 'comparison') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : '',
        200
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const leftTitle = clampString(
        typeof rec.leftTitle === 'string'
          ? rec.leftTitle
          : typeof rec.columnA === 'string'
            ? rec.columnA
            : 'প্রথম দিক',
        120
      );
      const rightTitle = clampString(
        typeof rec.rightTitle === 'string'
          ? rec.rightTitle
          : typeof rec.columnB === 'string'
            ? rec.columnB
            : 'দ্বিতীয় দিক',
        120
      );
      const rawRows = Array.isArray(rec.rows)
        ? rec.rows
        : Array.isArray(rec.items)
          ? rec.items
          : [];
      const rows: ComparisonBlockRow[] = [];
      for (const r of rawRows.slice(0, 12)) {
        if (!r || typeof r !== 'object') continue;
        const rRec = r as Record<string, unknown>;
        const aspect = clampString(
          typeof rRec.aspect === 'string'
            ? rRec.aspect
            : typeof rRec.label === 'string'
              ? rRec.label
              : typeof rRec.topic === 'string'
                ? rRec.topic
                : '',
          120
        );
        const leftValue = clampString(
          typeof rRec.leftValue === 'string'
            ? rRec.leftValue
            : typeof rRec.left === 'string'
              ? rRec.left
              : typeof rRec.a === 'string'
                ? rRec.a
                : '',
          260
        );
        const rightValue = clampString(
          typeof rRec.rightValue === 'string'
            ? rRec.rightValue
            : typeof rRec.right === 'string'
              ? rRec.right
              : typeof rRec.b === 'string'
                ? rRec.b
                : '',
          260
        );
        if (!aspect && !leftValue && !rightValue) continue;
        rows.push({
          id:
            typeof rRec.id === 'string' && clampString(rRec.id, 64)
              ? clampString(rRec.id, 64)
              : `${blockId}-cmp${rows.length + 1}`,
          aspect: aspect || toBengaliDigits(rows.length + 1),
          leftValue,
          rightValue,
        });
      }
      if (rows.length === 0) continue;
      cleaned.push({
        id: blockId,
        type: 'comparison',
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        leftTitle: leftTitle || 'প্রথম দিক',
        rightTitle: rightTitle || 'দ্বিতীয় দিক',
        ...(tone ? { tone } : {}),
        rows,
      });
    } else if (rawType === 'routine') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : '',
        200
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const rawItems = Array.isArray(rec.items)
        ? rec.items
        : Array.isArray(rec.slots)
          ? rec.slots
          : Array.isArray(rec.schedule)
            ? rec.schedule
            : [];
      const items: RoutineBlockItem[] = [];
      for (const it of rawItems.slice(0, 14)) {
        if (!it || typeof it !== 'object') continue;
        const iRec = it as Record<string, unknown>;
        const timeLabel = clampString(
          typeof iRec.timeLabel === 'string'
            ? iRec.timeLabel
            : typeof iRec.time === 'string'
              ? iRec.time
              : '',
          80
        );
        const activity = clampString(
          typeof iRec.activity === 'string'
            ? iRec.activity
            : typeof iRec.title === 'string'
              ? iRec.title
              : typeof iRec.label === 'string'
                ? iRec.label
                : '',
          200
        );
        const note = clampString(
          typeof iRec.note === 'string'
            ? iRec.note
            : typeof iRec.detail === 'string'
              ? iRec.detail
              : typeof iRec.description === 'string'
                ? iRec.description
                : '',
          260
        );
        if (!activity && !note) continue;
        const icon = clampString(
          typeof iRec.icon === 'string' ? iRec.icon : '',
          32
        );
        const iTone = normalizeBlockTone(iRec.tone);
        items.push({
          id:
            typeof iRec.id === 'string' && clampString(iRec.id, 64)
              ? clampString(iRec.id, 64)
              : `${blockId}-rt${items.length + 1}`,
          timeLabel: timeLabel || toBengaliDigits(items.length + 1),
          activity: activity || note.slice(0, 80),
          ...(note ? { note } : {}),
          ...(icon ? { icon } : {}),
          ...(iTone ? { tone: iTone } : {}),
        });
      }
      if (items.length === 0) continue;
      cleaned.push({
        id: blockId,
        type: 'routine',
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        ...(tone ? { tone } : {}),
        items,
      });
    } else if (rawType === 'cardList') {
      const title = clampString(
        typeof rec.title === 'string' ? rec.title : '',
        200
      );
      const description = clampString(
        typeof rec.description === 'string' ? rec.description : '',
        360
      );
      const rawCards = Array.isArray(rec.cards)
        ? rec.cards
        : Array.isArray(rec.items)
          ? rec.items
          : [];
      const cards: CardListBlockItem[] = [];
      for (const card of rawCards.slice(0, 16)) {
        if (!card || typeof card !== 'object') continue;
        const cRec = card as Record<string, unknown>;
        const cTitle = clampString(
          typeof cRec.title === 'string' ? cRec.title : '',
          160
        );
        const cText = clampString(
          typeof cRec.text === 'string'
            ? cRec.text
            : typeof cRec.description === 'string'
              ? cRec.description
              : '',
          400
        );
        if (!cTitle && !cText) continue;
        const badge = clampString(
          typeof cRec.badge === 'string' ? cRec.badge : '',
          48
        );
        const icon = clampString(
          typeof cRec.icon === 'string' ? cRec.icon : '',
          32
        );
        const cTone = normalizeBlockTone(cRec.tone);
        cards.push({
          id:
            typeof cRec.id === 'string' && clampString(cRec.id, 64)
              ? clampString(cRec.id, 64)
              : `${blockId}-cd${cards.length + 1}`,
          title: cTitle || cText.slice(0, 60),
          text: cText,
          ...(badge ? { badge } : {}),
          ...(icon ? { icon } : {}),
          ...(cTone ? { tone: cTone } : {}),
        });
      }
      if (cards.length === 0) continue;
      cleaned.push({
        id: blockId,
        type: 'cardList',
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        ...(tone ? { tone } : {}),
        cards,
      });
    } else if (rawType === 'quoteBox') {
      const arabicText = clampString(
        typeof rec.arabicText === 'string'
          ? rec.arabicText
          : typeof rec.arabic === 'string'
            ? rec.arabic
            : '',
        1200
      );
      const text = clampString(
        typeof rec.text === 'string'
          ? rec.text
          : typeof rec.translation === 'string'
            ? rec.translation
            : typeof rec.quote === 'string'
              ? rec.quote
              : '',
        1400
      );
      const reference = clampString(
        typeof rec.reference === 'string'
          ? rec.reference
          : typeof rec.source === 'string'
            ? rec.source
            : '',
        220
      );
      if (!text && !arabicText) continue;
      cleaned.push({
        id: blockId,
        type: 'quoteBox',
        ...(arabicText ? { arabicText } : {}),
        text: text || arabicText,
        ...(reference ? { reference } : {}),
        ...(tone ? { tone } : {}),
      });
    } else if (rawType === 'sourceLine') {
      const text = clampString(
        typeof rec.text === 'string'
          ? rec.text
          : typeof rec.source === 'string'
            ? rec.source
            : typeof rec.reference === 'string'
              ? rec.reference
              : '',
        320
      );
      if (!text) continue;
      cleaned.push({
        id: blockId,
        type: 'sourceLine',
        text,
      });
    } else if (rawType === 'image') {
      const imageUrl = sanitizeAssetUrl(
        typeof rec.imageUrl === 'string'
          ? rec.imageUrl
          : typeof rec.url === 'string'
            ? rec.url
            : typeof rec.src === 'string'
              ? rec.src
              : undefined,
        1000
      );
      const woodcutSvgScene =
        typeof rec.woodcutSvgScene === 'string' && rec.woodcutSvgScene.trim()
          ? (rec.woodcutSvgScene.trim() as WoodcutSceneId)
          : undefined;
      const caption = clampString(
        typeof rec.caption === 'string' ? rec.caption : '',
        280
      );
      const alt = clampString(
        typeof rec.alt === 'string' ? rec.alt : caption,
        200
      );
      cleaned.push({
        id: blockId,
        type: 'image',
        ...(imageUrl ? { imageUrl } : {}),
        ...(woodcutSvgScene ? { woodcutSvgScene } : {}),
        ...(caption ? { caption } : {}),
        ...(alt ? { alt } : {}),
      });
    }
  }

  return cleaned.length > 0 ? cleaned : undefined;
}

export function normalizeSentenceBox(
  raw: unknown
): SentenceHighlightBox | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const rx = Number(rec.x);
  const ry = Number(rec.y);
  const rw = Number(rec.w);
  const rh = Number(rec.h);
  if (
    !Number.isFinite(rx) ||
    !Number.isFinite(ry) ||
    !Number.isFinite(rw) ||
    !Number.isFinite(rh) ||
    rw <= 0 ||
    rh <= 0
  ) {
    return undefined;
  }
  const x = Math.max(0, Math.min(999, Math.round(rx * 10) / 10));
  const y = Math.max(0, Math.min(999, Math.round(ry * 10) / 10));
  const w = Math.max(1, Math.min(1000 - x, Math.round(rw * 10) / 10));
  const h = Math.max(1, Math.min(1000 - y, Math.round(rh * 10) / 10));
  return { x, y, w, h };
}

const VALID_CITATION_TYPES = new Set<SegmentCitationType>([
  'quran',
  'hadith',
  'tafsir',
  'history',
]);

export function normalizeSegmentCitations(
  raw: unknown,
  fallbackPrefix: string
): SegmentCitation[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const cleaned: SegmentCitation[] = [];
  for (let i = 0; i < raw.length && cleaned.length < 8; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const referenceBn =
      typeof rec.referenceBn === 'string'
        ? clampString(rec.referenceBn, 240)
        : '';
    const explanationBn =
      typeof rec.explanationBn === 'string'
        ? clampString(rec.explanationBn, 1500)
        : '';
    if (!referenceBn && !explanationBn) continue;

    const rawType = typeof rec.type === 'string' ? rec.type.trim() : '';
    const type: SegmentCitationType = VALID_CITATION_TYPES.has(
      rawType as SegmentCitationType
    )
      ? (rawType as SegmentCitationType)
      : 'history';

    const id =
      typeof rec.id === 'string' && clampString(rec.id, 64)
        ? clampString(rec.id, 64)
        : `${fallbackPrefix}-c${cleaned.length + 1}`;

    const rawMarker =
      typeof rec.markerBn === 'string' ? clampString(rec.markerBn, 16) : '';
    const markerBn = rawMarker || toBengaliDigits(cleaned.length + 1);

    const arabicText =
      typeof rec.arabicText === 'string'
        ? clampString(rec.arabicText, 1200)
        : '';

    cleaned.push({
      id,
      markerBn,
      type,
      referenceBn: referenceBn || 'সূত্র',
      ...(arabicText ? { arabicText } : {}),
      explanationBn,
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

export function normalizePages(rawPages: unknown, porboId: string): BookPage[] {
  if (!Array.isArray(rawPages) || rawPages.length === 0) {
    return [
      {
        id: `${porboId}-pg-1`,
        pageNumber: 1,
        isPorboOpener: true,
        illustration: {
          woodcutSvgScene: 'compass_chart',
          plateNumber: 'চিত্র ১',
          caption: 'পুঁথিঘর প্রকাশিত গল্প',
          alt: 'গল্পের চিত্র',
        },
        segments: [
          {
            id: `${porboId}-s-1`,
            text: 'এই পর্বের পাঠ্য শীঘ্রই যুক্ত হবে।',
            startTime: 0,
            endTime: 4,
            mood: 'narration',
          },
        ],
      },
    ];
  }

  return rawPages.slice(0, 80).map((item, idx) => {
    const p = (item ?? {}) as RawFirestorePage;
    const sceneFallback =
      DEFAULT_FALLBACK_SCENES[idx % DEFAULT_FALLBACK_SCENES.length];
    const resolvedImageUrl = sanitizeAssetUrl(
      p.imageUrl ?? p.illustration?.imageUrl,
      1000
    );
    const resolvedScene =
      p.woodcutSvgScene ?? p.illustration?.woodcutSvgScene ?? sceneFallback;
    const resolvedPlate =
      clampString(p.plateNumber ?? p.illustration?.plateNumber, 60) ||
      `চিত্র ${toBengaliDigits(idx + 1)}`;
    const resolvedCaption = clampString(
      p.caption ?? p.illustration?.caption,
      280
    );
    const resolvedAlt =
      clampString(p.illustration?.alt, 200) ||
      `পৃষ্ঠা ${toBengaliDigits(idx + 1)}`;

    const pageId = clampString(p.id, 64) || `${porboId}-pg-${idx + 1}`;
    const normalizedBlocks = Array.isArray(p.blocks)
      ? normalizePageBlocks(p.blocks, pageId)
      : undefined;
    const hasStructuredBlocks = Boolean(
      normalizedBlocks && normalizedBlocks.length > 0
    );

    const resolvedPageType: BookPageType | undefined =
      hasStructuredBlocks || p.pageType === 'structured'
        ? 'structured'
        : p.pageType === 'designed'
          ? 'designed'
          : undefined;
    const resolvedVisualType: PageVisualType | undefined =
      resolvedPageType === 'structured'
        ? normalizePageVisualType(p.visualType)
        : undefined;
    const resolvedDesignStyle: PageDesignStyle | undefined =
      resolvedPageType === 'structured'
        ? normalizePageDesignStyle(p.designStyle)
        : undefined;

    const rawSegmentList =
      Array.isArray(p.segments) && p.segments.length > 0
        ? p.segments
        : Array.isArray(p.sentences) && p.sentences.length > 0
          ? p.sentences
          : null;

    const safeSegments: AudioSegment[] = rawSegmentList
      ? rawSegmentList.map((seg, sIdx) => {
          const rawSpeaker = seg?.speakerVoice;
          const validSpeaker =
            rawSpeaker === 'narrator' ||
            rawSpeaker === 'female' ||
            rawSpeaker === 'secondary'
              ? rawSpeaker
              : undefined;
          const segId =
            clampString(seg?.id, 64) ||
            `${porboId}-p${idx + 1}-s${sIdx + 1}`;
          const citations = normalizeSegmentCitations(
            seg?.citations,
            segId
          );
          const box = normalizeSentenceBox(seg?.box);
          return {
            id: segId,
            text: clampString(seg?.text, 1200) || '...',
            startTime:
              typeof seg?.startTime === 'number' &&
              Number.isFinite(seg.startTime)
                ? Math.max(0, Number(seg.startTime.toFixed(2)))
                : sIdx * 3,
            endTime:
              typeof seg?.endTime === 'number' && Number.isFinite(seg.endTime)
                ? Math.max(0.5, Number(seg.endTime.toFixed(2)))
                : (sIdx + 1) * 3,
            mood: seg?.mood ?? 'narration',
            ...(validSpeaker ? { speakerVoice: validSpeaker } : {}),
            ...(box ? { box } : {}),
            ...(citations ? { citations } : {}),
          };
        })
      : hasStructuredBlocks && normalizedBlocks
        ? buildSegmentsFromParagraphBlocks(normalizedBlocks, pageId)
        : [
            {
              id: `${porboId}-p${idx + 1}-s1`,
              text: '...',
              startTime: 0,
              endTime: 3,
              mood: 'narration',
            },
          ];

    const resolvedSceneLocation = clampString(p.sceneLocation, 80) || undefined;
    const resolvedSourceLine = clampString(p.sourceLine, 280) || undefined;
    const resolvedDesignedImageUrl = sanitizeAssetUrl(
      p.designedImageUrl ??
        (resolvedPageType === 'designed'
          ? p.imageUrl ?? p.illustration?.imageUrl
          : undefined),
      1000
    );

    return {
      id: pageId,
      pageNumber:
        typeof p.pageNumber === 'number' && p.pageNumber > 0
          ? p.pageNumber
          : idx + 1,
      isPorboOpener: idx === 0 || Boolean(p.isPorboOpener),
      chapterMotif: clampString(p.chapterMotif, 120) || undefined,
      ...(resolvedSceneLocation ? { sceneLocation: resolvedSceneLocation } : {}),
      ...(resolvedSourceLine ? { sourceLine: resolvedSourceLine } : {}),
      ...(resolvedPageType === 'designed'
        ? { pageType: 'designed' as const }
        : resolvedPageType === 'structured'
          ? { pageType: 'structured' as const }
          : {}),
      ...(resolvedDesignStyle ? { designStyle: resolvedDesignStyle } : {}),
      ...(resolvedVisualType ? { visualType: resolvedVisualType } : {}),
      ...(resolvedPageType === 'designed' && resolvedDesignedImageUrl
        ? { designedImageUrl: resolvedDesignedImageUrl }
        : {}),
      ...(normalizedBlocks && normalizedBlocks.length > 0
        ? { blocks: normalizedBlocks }
        : {}),
      illustration: {
        imageUrl: resolvedImageUrl || undefined,
        woodcutSvgScene: resolvedScene,
        plateNumber: resolvedPlate,
        caption: resolvedCaption,
        alt: resolvedAlt,
      },
      segments: safeSegments,
    };
  });
}

function serializePageBlocksForFirestore(blocks: PageBlock[]): Record<string, unknown>[] {
  return blocks.map((b) => {
    switch (b.type) {
      case 'heading':
        return {
          id: b.id,
          type: 'heading',
          title: clampString(b.title, 220),
          ...(b.subtitle ? { subtitle: clampString(b.subtitle, 240) } : {}),
          ...(b.icon ? { icon: clampString(b.icon, 32) } : {}),
          ...(b.tone ? { tone: b.tone } : {}),
        };
      case 'paragraph':
        return {
          id: b.id,
          type: 'paragraph',
          text: clampString(b.text, 6000),
          ...(b.tone ? { tone: b.tone } : {}),
        };
      case 'infoBox':
        return {
          id: b.id,
          type: 'infoBox',
          title: clampString(b.title, 200),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          ...(b.icon ? { icon: clampString(b.icon, 32) } : {}),
          ...(b.tone ? { tone: b.tone } : {}),
          items: b.items.map((it) => clampString(it, 500)).filter(Boolean),
        };
      case 'chart':
        return {
          id: b.id,
          type: 'chart',
          ...(b.title ? { title: clampString(b.title, 200) } : {}),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          ...(b.tone ? { tone: b.tone } : {}),
          ...(b.rootLabel ? { rootLabel: clampString(b.rootLabel, 140) } : {}),
          nodes: b.nodes.map((n) => ({
            id: n.id,
            label: clampString(n.label, 140),
            ...(n.sublabel ? { sublabel: clampString(n.sublabel, 140) } : {}),
            ...(n.parentId !== undefined ? { parentId: n.parentId } : {}),
            ...(n.badge ? { badge: clampString(n.badge, 48) } : {}),
            ...(n.tone ? { tone: n.tone } : {}),
          })),
        };
      case 'graph':
        return {
          id: b.id,
          type: 'graph',
          ...(b.title ? { title: clampString(b.title, 200) } : {}),
          ...(b.subtitle ? { subtitle: clampString(b.subtitle, 220) } : {}),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          ...(b.unit ? { unit: clampString(b.unit, 48) } : {}),
          ...(b.tone ? { tone: b.tone } : {}),
          bars: b.bars.map((bar) => ({
            ...(bar.id ? { id: bar.id } : {}),
            label: clampString(bar.label, 120),
            value: Number.isFinite(bar.value) ? Math.max(0, bar.value) : 0,
            ...(bar.displayValue
              ? { displayValue: clampString(bar.displayValue, 64) }
              : {}),
            ...(bar.note ? { note: clampString(bar.note, 180) } : {}),
            ...(bar.tone ? { tone: bar.tone } : {}),
          })),
        };
      case 'map':
        return {
          id: b.id,
          type: 'map',
          ...(b.title ? { title: clampString(b.title, 200) } : {}),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          ...(b.regionLabel
            ? { regionLabel: clampString(b.regionLabel, 120) }
            : {}),
          ...(b.routeLabel
            ? { routeLabel: clampString(b.routeLabel, 180) }
            : {}),
          ...(b.legend && b.legend.length > 0
            ? {
                legend: b.legend.map((lg) => ({
                  label: clampString(lg.label, 90),
                  ...(lg.color ? { color: lg.color } : {}),
                  ...(lg.symbol ? { symbol: lg.symbol } : {}),
                })),
              }
            : {}),
          ...(b.tone ? { tone: b.tone } : {}),
          stops: b.stops.map((st) => ({
            ...(st.id ? { id: st.id } : {}),
            name: clampString(st.name, 120),
            ...(st.role ? { role: clampString(st.role, 80) } : {}),
            ...(st.detail ? { detail: clampString(st.detail, 240) } : {}),
            ...(st.x !== undefined ? { x: st.x } : {}),
            ...(st.y !== undefined ? { y: st.y } : {}),
            ...(st.badge ? { badge: clampString(st.badge, 48) } : {}),
            ...(st.symbol ? { symbol: st.symbol } : {}),
            ...(st.tone ? { tone: st.tone } : {}),
          })),
        };
      case 'infographic':
        return {
          id: b.id,
          type: 'infographic',
          ...(b.title ? { title: clampString(b.title, 200) } : {}),
          ...(b.subtitle ? { subtitle: clampString(b.subtitle, 220) } : {}),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          ...(b.layout ? { layout: b.layout } : {}),
          ...(b.centerLabel
            ? { centerLabel: clampString(b.centerLabel, 100) }
            : {}),
          ...(b.tone ? { tone: b.tone } : {}),
          items: b.items.map((it) => ({
            ...(it.id ? { id: it.id } : {}),
            ...(it.stepLabel ? { stepLabel: clampString(it.stepLabel, 24) } : {}),
            title: clampString(it.title, 180),
            ...(it.detail ? { detail: clampString(it.detail, 320) } : {}),
            ...(it.icon ? { icon: clampString(it.icon, 32) } : {}),
            ...(it.tone ? { tone: it.tone } : {}),
          })),
        };
      case 'mindMap':
        return {
          id: b.id,
          type: 'mindMap',
          ...(b.title ? { title: clampString(b.title, 200) } : {}),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          centerLabel: clampString(b.centerLabel, 140),
          ...(b.centerSublabel
            ? { centerSublabel: clampString(b.centerSublabel, 140) }
            : {}),
          ...(b.tone ? { tone: b.tone } : {}),
          branches: b.branches.map((br) => ({
            ...(br.id ? { id: br.id } : {}),
            label: clampString(br.label, 140),
            ...(br.detail ? { detail: clampString(br.detail, 220) } : {}),
            ...(br.tone ? { tone: br.tone } : {}),
          })),
        };
      case 'timeline':
        return {
          id: b.id,
          type: 'timeline',
          ...(b.title ? { title: clampString(b.title, 200) } : {}),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          ...(b.layout ? { layout: b.layout } : {}),
          ...(b.tone ? { tone: b.tone } : {}),
          events: b.events.map((ev) => ({
            ...(ev.id ? { id: ev.id } : {}),
            timeLabel: clampString(ev.timeLabel, 80),
            title: clampString(ev.title, 180),
            ...(ev.description
              ? { description: clampString(ev.description, 400) }
              : {}),
            ...(ev.tone ? { tone: ev.tone } : {}),
          })),
        };
      case 'flowchart':
        return {
          id: b.id,
          type: 'flowchart',
          ...(b.title ? { title: clampString(b.title, 200) } : {}),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          ...(b.tone ? { tone: b.tone } : {}),
          steps: b.steps.map((st) => ({
            ...(st.id ? { id: st.id } : {}),
            ...(st.stepLabel ? { stepLabel: clampString(st.stepLabel, 24) } : {}),
            title: clampString(st.title, 180),
            ...(st.detail ? { detail: clampString(st.detail, 320) } : {}),
            ...(st.tone ? { tone: st.tone } : {}),
          })),
        };
      case 'comparison':
        return {
          id: b.id,
          type: 'comparison',
          ...(b.title ? { title: clampString(b.title, 200) } : {}),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          leftTitle: clampString(b.leftTitle, 120),
          rightTitle: clampString(b.rightTitle, 120),
          ...(b.tone ? { tone: b.tone } : {}),
          rows: b.rows.map((r) => ({
            ...(r.id ? { id: r.id } : {}),
            aspect: clampString(r.aspect, 120),
            leftValue: clampString(r.leftValue, 260),
            rightValue: clampString(r.rightValue, 260),
          })),
        };
      case 'routine':
        return {
          id: b.id,
          type: 'routine',
          ...(b.title ? { title: clampString(b.title, 200) } : {}),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          ...(b.tone ? { tone: b.tone } : {}),
          items: b.items.map((it) => ({
            ...(it.id ? { id: it.id } : {}),
            timeLabel: clampString(it.timeLabel, 80),
            activity: clampString(it.activity, 200),
            ...(it.note ? { note: clampString(it.note, 260) } : {}),
            ...(it.icon ? { icon: clampString(it.icon, 32) } : {}),
            ...(it.tone ? { tone: it.tone } : {}),
          })),
        };
      case 'cardList':
        return {
          id: b.id,
          type: 'cardList',
          ...(b.title ? { title: clampString(b.title, 200) } : {}),
          ...(b.description
            ? { description: clampString(b.description, 360) }
            : {}),
          ...(b.tone ? { tone: b.tone } : {}),
          cards: b.cards.map((c) => ({
            ...(c.id ? { id: c.id } : {}),
            title: clampString(c.title, 160),
            text: clampString(c.text, 400),
            ...(c.badge ? { badge: clampString(c.badge, 48) } : {}),
            ...(c.icon ? { icon: clampString(c.icon, 32) } : {}),
            ...(c.tone ? { tone: c.tone } : {}),
          })),
        };
      case 'quoteBox':
        return {
          id: b.id,
          type: 'quoteBox',
          ...(b.arabicText
            ? { arabicText: clampString(b.arabicText, 1200) }
            : {}),
          text: clampString(b.text, 1400),
          ...(b.reference ? { reference: clampString(b.reference, 220) } : {}),
          ...(b.tone ? { tone: b.tone } : {}),
        };
      case 'sourceLine':
        return {
          id: b.id,
          type: 'sourceLine',
          text: clampString(b.text, 320),
        };
      case 'image': {
        const cleanUrl = sanitizeAssetUrl(b.imageUrl, 1000);
        return {
          id: b.id,
          type: 'image',
          ...(cleanUrl ? { imageUrl: cleanUrl } : {}),
          ...(b.woodcutSvgScene
            ? { woodcutSvgScene: b.woodcutSvgScene }
            : {}),
          ...(b.caption ? { caption: clampString(b.caption, 280) } : {}),
          ...(b.alt ? { alt: clampString(b.alt, 200) } : {}),
        };
      }
    }
  });
}

function serializePagesForFirestore(pages: BookPage[], porboId: string) {
  return normalizePages(pages, porboId).map((pg) => {
    const cleanSceneLocation = clampString(pg.sceneLocation, 80);
    const cleanSourceLine = clampString(pg.sourceLine, 280);
    const isDesigned = pg.pageType === 'designed';
    const isStructured =
      pg.pageType === 'structured' ||
      Boolean(pg.blocks && pg.blocks.length > 0);
    const cleanDesignedImageUrl = isDesigned
      ? sanitizeAssetUrl(pg.designedImageUrl, 1000)
      : '';
    return {
      id: pg.id,
      pageNumber: pg.pageNumber,
      isPorboOpener: Boolean(pg.isPorboOpener),
      chapterMotif: pg.chapterMotif ?? '',
      ...(cleanSceneLocation ? { sceneLocation: cleanSceneLocation } : {}),
      ...(cleanSourceLine ? { sourceLine: cleanSourceLine } : {}),
      ...(isStructured
        ? { pageType: 'structured' }
        : isDesigned
          ? { pageType: 'designed' }
          : {}),
      ...(isStructured && pg.designStyle
        ? { designStyle: pg.designStyle }
        : {}),
      ...(isStructured && pg.visualType ? { visualType: pg.visualType } : {}),
      ...(isDesigned && cleanDesignedImageUrl
        ? { designedImageUrl: cleanDesignedImageUrl }
        : {}),
      ...(isStructured && pg.blocks && pg.blocks.length > 0
        ? { blocks: serializePageBlocksForFirestore(pg.blocks) }
        : {}),
      imageUrl: sanitizeAssetUrl(pg.illustration.imageUrl, 1000),
      caption: clampString(pg.illustration.caption, 280),
      plateNumber: clampString(pg.illustration.plateNumber, 60),
      woodcutSvgScene: pg.illustration.woodcutSvgScene,
      segments: pg.segments.map((seg) => {
        const cleanBox = normalizeSentenceBox(seg.box);
        return {
          id: seg.id,
          text: clampString(seg.text, 1200),
          startTime: Number(Math.max(0, seg.startTime).toFixed(2)),
          endTime: Number(Math.max(0.2, seg.endTime).toFixed(2)),
          mood: seg.mood ?? 'narration',
          ...(seg.speakerVoice ? { speakerVoice: seg.speakerVoice } : {}),
          ...(cleanBox ? { box: cleanBox } : {}),
          ...(seg.citations && seg.citations.length > 0
            ? {
                citations: seg.citations.map((c) => ({
                  id: c.id,
                  markerBn: c.markerBn,
                  type: c.type,
                  referenceBn: c.referenceBn,
                  ...(c.arabicText ? { arabicText: c.arabicText } : {}),
                  explanationBn: c.explanationBn,
                })),
              }
            : {}),
        };
      }),
    };
  });
}

function normalizeSentenceTimings(raw: unknown): SentenceTiming[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const cleaned: SentenceTiming[] = [];
  for (const item of raw.slice(0, 1000)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const pageIndex =
      typeof rec.pageIndex === 'number' && Number.isInteger(rec.pageIndex)
        ? rec.pageIndex
        : -1;
    const sentenceIndex =
      typeof rec.sentenceIndex === 'number' &&
      Number.isInteger(rec.sentenceIndex)
        ? rec.sentenceIndex
        : -1;
    const start =
      typeof rec.start === 'number' && Number.isFinite(rec.start)
        ? Math.max(0, Number(rec.start.toFixed(3)))
        : -1;
    const end =
      typeof rec.end === 'number' && Number.isFinite(rec.end)
        ? Math.max(0, Number(rec.end.toFixed(3)))
        : -1;
    if (pageIndex < 0 || sentenceIndex < 0 || start < 0 || end <= start) {
      continue;
    }
    cleaned.push({ pageIndex, sentenceIndex, start, end });
  }
  if (cleaned.length === 0) return undefined;
  cleaned.sort((a, b) => a.start - b.start || a.pageIndex - b.pageIndex || a.sentenceIndex - b.sentenceIndex);
  return cleaned;
}

function normalizeDeeVoxSettings(
  raw: unknown
): PorboDeeVoxSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const voice = typeof rec.voice === 'string' ? rec.voice.trim().slice(0, 40) : '';
  const mood = typeof rec.mood === 'string' ? rec.mood.trim().slice(0, 40) : '';
  const accent =
    typeof rec.accent === 'string' ? rec.accent.trim().slice(0, 40) : undefined;
  if (!voice && !mood) return undefined;
  return {
    voice: voice || 'Charon',
    mood: mood || 'Calm',
    accent: accent || 'Bengali',
  };
}

function normalizePorboQuiz(raw: unknown): PorboQuizQuestion[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const cleaned: PorboQuizQuestion[] = [];
  for (const item of raw.slice(0, 5)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const questionBn =
      typeof rec.questionBn === 'string'
        ? rec.questionBn.trim().slice(0, 240)
        : '';
    const rawOptions = Array.isArray(rec.optionsBn) ? rec.optionsBn : [];
    const optionsBn = rawOptions
      .filter((opt): opt is string => typeof opt === 'string')
      .map((opt) => opt.trim().slice(0, 140))
      .filter((opt) => opt.length > 0)
      .slice(0, 4);

    if (!questionBn || optionsBn.length < 2) continue;

    const rawIdx =
      typeof rec.correctIndex === 'number' && Number.isInteger(rec.correctIndex)
        ? rec.correctIndex
        : 0;
    const correctIndex = Math.max(0, Math.min(optionsBn.length - 1, rawIdx));
    const explanationBn =
      typeof rec.explanationBn === 'string'
        ? rec.explanationBn.trim().slice(0, 280)
        : '';

    cleaned.push({
      questionBn,
      optionsBn,
      correctIndex,
      ...(explanationBn ? { explanationBn } : {}),
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Applies exact per-sentence timings onto BookPage segments so page start/end and
 * segment startTime/endTime stay strictly aligned with `sentenceTimings`.
 */
export function applySentenceTimingsToPages(
  pages: BookPage[],
  timings: SentenceTiming[]
): BookPage[] {
  if (!timings.length || !pages.length) return pages;
  const lookup = new Map<string, SentenceTiming>();
  for (const t of timings) {
    lookup.set(`${t.pageIndex}:${t.sentenceIndex}`, t);
  }
  return pages.map((page, pageIndex) => ({
    ...page,
    segments: page.segments.map((seg, sentenceIndex) => {
      const match = lookup.get(`${pageIndex}:${sentenceIndex}`);
      if (!match) return seg;
      return {
        ...seg,
        startTime: match.start,
        endTime: match.end,
      };
    }),
  }));
}

function mapBookAndPorbosToStory(
  book: FirestoreBookDoc,
  porboDocs: FirestorePorboDoc[]
): Story {
  const sortedPorbos = [...porboDocs].sort(
    (a, b) => a.porboNumber - b.porboNumber
  );

  const porbos: Porbo[] =
    sortedPorbos.length > 0
      ? sortedPorbos.map((p) => {
          const normalizedPages = normalizePages(p.pages, p.id);
          const timings = p.sentenceTimings;
          const computedDuration =
            p.audioDuration > 0
              ? p.audioDuration
              : timings && timings.length > 0
                ? timings[timings.length - 1].end
                : Math.max(
                    10,
                    normalizedPages[normalizedPages.length - 1]?.segments[
                      normalizedPages[normalizedPages.length - 1].segments
                        .length - 1
                    ]?.endTime ?? 30
                  );

          const pages =
            timings && timings.length > 0
              ? applySentenceTimingsToPages(normalizedPages, timings)
              : p.audioUrl && computedDuration > 0
                ? recalculatePageTimestampsForDuration(
                    normalizedPages,
                    computedDuration
                  )
                : normalizedPages;

          return {
            id: p.id,
            number: p.porboNumber,
            title: p.title,
            subtitle: p.subtitle || `পর্ব ${toBengaliDigits(p.porboNumber)}`,
            summary: p.summary || book.description,
            audioUrl: p.audioUrl || undefined,
            totalDurationSec: Number(computedDuration.toFixed(2)),
            pages,
            ...(timings && timings.length > 0
              ? { sentenceTimings: timings }
              : {}),
            ...(p.deevoxSettings ? { deevoxSettings: p.deevoxSettings } : {}),
            ...(p.takeawayBn ? { takeawayBn: p.takeawayBn } : {}),
            ...(p.quiz && p.quiz.length > 0 ? { quiz: p.quiz } : {}),
          };
        })
      : [
          {
            id: `${book.id}-porbo-1`,
            number: 1,
            title: 'ভূমিকা ও প্রথম অধ্যায়',
            subtitle: 'পর্ব ১',
            summary: book.description || 'নতুন প্রকাশিত গল্প',
            totalDurationSec: 12,
            pages: normalizePages([], `${book.id}-porbo-1`),
          },
        ];

  const categoryLabel = getCategoryLabel(book.category);

  return {
    id: book.id,
    title: book.title,
    subtitle:
      book.subtitle || book.subcategory || `${categoryLabel} ধারাবাহিক`,
    author: book.author,
    illustrator: book.illustrator || 'পুঁথিঘর স্টুডিও',
    genre: `${categoryLabel} • অডিওবুক`,
    categories: [book.category],
    ...(book.subcategory ? { subcategory: book.subcategory } : {}),
    editionYear: 'লাইভ সংস্করণ',
    synopsis: book.description,
    coverImage: book.coverUrl || '',
    coverFallbackScene: book.coverFallbackScene ?? 'compass_chart',
    spineColor: book.spineColor || '#4B2818',
    ribbonColor: book.ribbonColor || '#B5382B',
    totalPorbos: Math.max(book.totalPorbos || 0, porbos.length),
    porbosLoaded: true,
    porbos,
    glossary: {},
    ...(book.timelineEra ? { timelineEra: book.timelineEra } : {}),
    ...(book.knowledgeDomain ? { knowledgeDomain: book.knowledgeDomain } : {}),
    ...(book.seriesName ? { seriesName: book.seriesName } : {}),
    ...(book.sourceRefBn ? { sourceRefBn: book.sourceRefBn } : {}),
    ...(book.connectedBookIds && book.connectedBookIds.length > 0
      ? { connectedBookIds: book.connectedBookIds }
      : {}),
  };
}

const SHELF_CACHE_KEY = 'puthighor_published_shelf_v1';

function parseBookSnapshot(
  id: string,
  d: Record<string, unknown>
): FirestoreBookDoc {
  const category = normalizeCategory(d.category);
  const subcategory = normalizeSubcategory(category, d.subcategory);
  const timelineEra = normalizeTimelineEra(d.timelineEra);
  const knowledgeDomain = normalizeKnowledgeDomain(d.knowledgeDomain);
  const seriesName =
    typeof d.seriesName === 'string' && d.seriesName.trim()
      ? d.seriesName.trim().slice(0, 120)
      : undefined;
  const sourceRefBn =
    typeof d.sourceRefBn === 'string' && d.sourceRefBn.trim()
      ? d.sourceRefBn.trim().slice(0, 240)
      : undefined;
  const connectedBookIds = normalizeConnectedBookIds(d.connectedBookIds, id);

  return {
    id,
    title: typeof d.title === 'string' ? d.title : 'শিরোনামহীন বই',
    subtitle: typeof d.subtitle === 'string' ? d.subtitle : '',
    author: typeof d.author === 'string' ? d.author : 'অজ্ঞাত লেখক',
    illustrator: typeof d.illustrator === 'string' ? d.illustrator : '',
    category,
    ...(subcategory ? { subcategory } : {}),
    ...(timelineEra ? { timelineEra } : {}),
    ...(knowledgeDomain ? { knowledgeDomain } : {}),
    ...(seriesName ? { seriesName } : {}),
    ...(sourceRefBn ? { sourceRefBn } : {}),
    ...(connectedBookIds ? { connectedBookIds } : {}),
    coverUrl: typeof d.coverUrl === 'string' ? d.coverUrl : '',
    coverFallbackScene:
      typeof d.coverFallbackScene === 'string'
        ? (d.coverFallbackScene as WoodcutSceneId)
        : undefined,
    description: typeof d.description === 'string' ? d.description : '',
    spineColor: typeof d.spineColor === 'string' ? d.spineColor : '#4B2818',
    ribbonColor: typeof d.ribbonColor === 'string' ? d.ribbonColor : '#B5382B',
    totalPorbos: typeof d.totalPorbos === 'number' ? d.totalPorbos : 0,
    published: d.published !== false,
    createdBy: typeof d.createdBy === 'string' ? d.createdBy : '',
  };
}

function mapBookDocToShelfStory(book: FirestoreBookDoc): Story {
  const categoryLabel = getCategoryLabel(book.category);
  return {
    id: book.id,
    title: book.title,
    subtitle:
      book.subtitle || book.subcategory || `${categoryLabel} ধারাবাহিক`,
    author: book.author,
    illustrator: book.illustrator || 'পুঁথিঘর স্টুডিও',
    genre: `${categoryLabel} • অডিওবুক`,
    categories: [book.category],
    ...(book.subcategory ? { subcategory: book.subcategory } : {}),
    ...(book.timelineEra ? { timelineEra: book.timelineEra } : {}),
    ...(book.knowledgeDomain ? { knowledgeDomain: book.knowledgeDomain } : {}),
    ...(book.seriesName ? { seriesName: book.seriesName } : {}),
    ...(book.sourceRefBn ? { sourceRefBn: book.sourceRefBn } : {}),
    ...(book.connectedBookIds && book.connectedBookIds.length > 0
      ? { connectedBookIds: book.connectedBookIds }
      : {}),
    editionYear: 'লাইভ সংস্করণ',
    synopsis: book.description,
    coverImage: book.coverUrl || '',
    coverFallbackScene: book.coverFallbackScene ?? 'compass_chart',
    spineColor: book.spineColor || '#4B2818',
    ribbonColor: book.ribbonColor || '#B5382B',
    totalPorbos: Math.max(1, book.totalPorbos || 0),
    porbosLoaded: false,
    porbos: [],
    glossary: {},
  };
}

function mapPorboDocsToPorbos(
  bookId: string,
  fallbackDescription: string,
  porboDocs: FirestorePorboDoc[]
): Porbo[] {
  const sortedPorbos = [...porboDocs].sort(
    (a, b) => a.porboNumber - b.porboNumber
  );

  if (sortedPorbos.length === 0) {
    return [
      {
        id: `${bookId}-porbo-1`,
        number: 1,
        title: 'ভূমিকা ও প্রথম অধ্যায়',
        subtitle: 'পর্ব ১',
        summary: fallbackDescription || 'নতুন প্রকাশিত গল্প',
        totalDurationSec: 12,
        pages: normalizePages([], `${bookId}-porbo-1`),
      },
    ];
  }

  return sortedPorbos.map((p) => {
    const normalizedPages = normalizePages(p.pages, p.id);
    const timings = p.sentenceTimings;
    const computedDuration =
      p.audioDuration > 0
        ? p.audioDuration
        : timings && timings.length > 0
          ? timings[timings.length - 1].end
          : Math.max(
              10,
              normalizedPages[normalizedPages.length - 1]?.segments[
                normalizedPages[normalizedPages.length - 1].segments.length - 1
              ]?.endTime ?? 30
            );

    const pages =
      timings && timings.length > 0
        ? applySentenceTimingsToPages(normalizedPages, timings)
        : p.audioUrl && computedDuration > 0
          ? recalculatePageTimestampsForDuration(
              normalizedPages,
              computedDuration
            )
          : normalizedPages;

    return {
      id: p.id,
      number: p.porboNumber,
      title: p.title,
      subtitle: p.subtitle || `পর্ব ${toBengaliDigits(p.porboNumber)}`,
      summary: p.summary || fallbackDescription,
      audioUrl: p.audioUrl || undefined,
      totalDurationSec: Number(computedDuration.toFixed(2)),
      pages,
      ...(timings && timings.length > 0 ? { sentenceTimings: timings } : {}),
      ...(p.deevoxSettings ? { deevoxSettings: p.deevoxSettings } : {}),
      ...(p.takeawayBn ? { takeawayBn: p.takeawayBn } : {}),
      ...(p.quiz && p.quiz.length > 0 ? { quiz: p.quiz } : {}),
    };
  });
}

/**
 * Reads the lightweight cached bookshelf summaries from localStorage so returning visitors
 * see the shelf immediately without waiting for network round-trips.
 */
export function readCachedShelfStories(): Story[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SHELF_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Story =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as Story).id === 'string' &&
          typeof (item as Story).title === 'string'
      )
      .map((s) => ({
        ...s,
        porbos: [],
        porbosLoaded: false,
      }));
  } catch {
    return [];
  }
}

export function writeCachedShelfStories(stories: Story[]): void {
  if (typeof window === 'undefined') return;
  try {
    const lightweight = stories.map((s) => ({
      ...s,
      porbos: [],
      porbosLoaded: false,
    }));
    window.localStorage.setItem(SHELF_CACHE_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Fast single-query public bookshelf loader: reads ONLY `/books` summaries (zero subcollection N+1 reads).
 * Episodes (`porbos`) are lazy-loaded per book on demand when a reader opens or hovers a book.
 */
export async function fetchPublishedBooksShelfSummary(): Promise<Story[]> {
  if (!isFirebaseConfigured) return [];

  const booksPath = 'books';
  let bookSnapshots;
  try {
    const publishedBooksQuery = query(
      collection(db, booksPath),
      where('published', '==', true)
    );
    bookSnapshots = await getDocs(publishedBooksQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, booksPath);
  }

  const stories: Story[] = [];
  for (const docSnap of bookSnapshots.docs) {
    const d = docSnap.data() as Record<string, unknown>;
    if (d.published !== true) continue;
    const bookDoc = parseBookSnapshot(docSnap.id, d);
    stories.push(mapBookDocToShelfStory(bookDoc));
  }

  writeCachedShelfStories(stories);
  return stories;
}

/**
 * Lazy-loads published episodes (`porbos`), pages, and exact sentence timings for a single book.
 */
export async function fetchPublishedPorbosForBook(
  bookId: string,
  fallbackDescription = ''
): Promise<Porbo[]> {
  if (!isFirebaseConfigured || !bookId) return [];

  const porbosPath = `books/${bookId}/porbos`;
  let porboSnapshots;
  try {
    porboSnapshots = await getDocs(collection(db, porbosPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, porbosPath);
  }

  const porboDocs: FirestorePorboDoc[] = porboSnapshots.docs
    .filter((pSnap) => pSnap.data().published !== false)
    .map((pSnap) => {
      const pd = pSnap.data();
      return {
        id: pSnap.id,
        bookId,
        porboNumber:
          typeof pd.porboNumber === 'number' ? pd.porboNumber : 1,
        title: typeof pd.title === 'string' ? pd.title : 'পর্ব',
        subtitle: typeof pd.subtitle === 'string' ? pd.subtitle : '',
        summary: typeof pd.summary === 'string' ? pd.summary : '',
        audioUrl:
          typeof pd.audioUrl === 'string' && pd.audioUrl.trim().length > 0
            ? 'protected://stream'
            : '',
        audioDuration:
          typeof pd.audioDuration === 'number' ? pd.audioDuration : 0,
        pages: normalizePages(pd.pages, pSnap.id),
        sentenceTimings: normalizeSentenceTimings(pd.sentenceTimings),
        deevoxSettings: normalizeDeeVoxSettings(pd.deevoxSettings),
        takeawayBn:
          typeof pd.takeawayBn === 'string' && pd.takeawayBn.trim().length > 0
            ? pd.takeawayBn.trim().slice(0, 600)
            : undefined,
        quiz: normalizePorboQuiz(pd.quiz),
        published: pd.published !== false,
        createdBy: typeof pd.createdBy === 'string' ? pd.createdBy : '',
      };
    });

  return mapPorboDocsToPorbos(bookId, fallbackDescription, porboDocs);
}

/**
 * Full catalog loader (kept for backward compatibility; loads subcollections in parallel).
 */
export async function fetchPublishedFirestoreStories(): Promise<Story[]> {
  if (!isFirebaseConfigured) return [];

  const booksPath = 'books';
  let bookSnapshots;
  try {
    const publishedBooksQuery = query(
      collection(db, booksPath),
      where('published', '==', true)
    );
    bookSnapshots = await getDocs(publishedBooksQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, booksPath);
  }

  const validDocs = bookSnapshots.docs.filter(
    (docSnap) => docSnap.data().published === true
  );

  const stories = await Promise.all(
    validDocs.map(async (docSnap) => {
      const bookDoc = parseBookSnapshot(
        docSnap.id,
        docSnap.data() as Record<string, unknown>
      );
      const porbos = await fetchPublishedPorbosForBook(
        docSnap.id,
        bookDoc.description
      );
      return {
        ...mapBookDocToShelfStory(bookDoc),
        totalPorbos: Math.max(bookDoc.totalPorbos || 0, porbos.length),
        porbosLoaded: true,
        porbos,
      };
    })
  );

  return stories;
}

/**
 * Admin loader: fetches all books (published & drafts) and their porbos for Admin Studio.
 */
export async function fetchAdminBooksWithPorbos(): Promise<AdminBookRecord[]> {
  if (!isFirebaseConfigured) return [];

  const booksPath = 'books';
  let bookSnapshots;
  try {
    bookSnapshots = await getDocs(collection(db, booksPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, booksPath);
  }

  const results: AdminBookRecord[] = [];
  for (const docSnap of bookSnapshots.docs) {
    const d = docSnap.data();
    const porbosPath = `books/${docSnap.id}/porbos`;
    let porboSnapshots;
    try {
      porboSnapshots = await getDocs(collection(db, porbosPath));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, porbosPath);
    }

    const porbos: FirestorePorboDoc[] = porboSnapshots.docs
      .map((pSnap) => {
        const pd = pSnap.data();
        return {
          id: pSnap.id,
          bookId: docSnap.id,
          porboNumber:
            typeof pd.porboNumber === 'number' ? pd.porboNumber : 1,
          title: typeof pd.title === 'string' ? pd.title : 'পর্ব',
          subtitle: typeof pd.subtitle === 'string' ? pd.subtitle : '',
          summary: typeof pd.summary === 'string' ? pd.summary : '',
          audioUrl: typeof pd.audioUrl === 'string' ? pd.audioUrl : '',
          audioDuration:
            typeof pd.audioDuration === 'number' ? pd.audioDuration : 0,
          pages: normalizePages(pd.pages, pSnap.id),
          sentenceTimings: normalizeSentenceTimings(pd.sentenceTimings),
          deevoxSettings: normalizeDeeVoxSettings(pd.deevoxSettings),
          takeawayBn:
            typeof pd.takeawayBn === 'string' && pd.takeawayBn.trim().length > 0
              ? pd.takeawayBn.trim().slice(0, 600)
              : undefined,
          quiz: normalizePorboQuiz(pd.quiz),
          published: pd.published !== false,
          createdBy: typeof pd.createdBy === 'string' ? pd.createdBy : '',
        };
      })
      .sort((a, b) => a.porboNumber - b.porboNumber);

    const category = normalizeCategory(d.category);
    const subcategory = normalizeSubcategory(category, d.subcategory);
    const timelineEra = normalizeTimelineEra(d.timelineEra);
    const knowledgeDomain = normalizeKnowledgeDomain(d.knowledgeDomain);
    const seriesName =
      typeof d.seriesName === 'string' && d.seriesName.trim()
        ? d.seriesName.trim().slice(0, 120)
        : undefined;
    const sourceRefBn =
      typeof d.sourceRefBn === 'string' && d.sourceRefBn.trim()
        ? d.sourceRefBn.trim().slice(0, 240)
        : undefined;
    const connectedBookIds = normalizeConnectedBookIds(
      d.connectedBookIds,
      docSnap.id
    );

    results.push({
      id: docSnap.id,
      title: typeof d.title === 'string' ? d.title : '',
      subtitle: typeof d.subtitle === 'string' ? d.subtitle : '',
      author: typeof d.author === 'string' ? d.author : '',
      illustrator: typeof d.illustrator === 'string' ? d.illustrator : '',
      category,
      ...(subcategory ? { subcategory } : {}),
      ...(timelineEra ? { timelineEra } : {}),
      ...(knowledgeDomain ? { knowledgeDomain } : {}),
      ...(seriesName ? { seriesName } : {}),
      ...(sourceRefBn ? { sourceRefBn } : {}),
      ...(connectedBookIds ? { connectedBookIds } : {}),
      coverUrl: typeof d.coverUrl === 'string' ? d.coverUrl : '',
      coverFallbackScene:
        typeof d.coverFallbackScene === 'string'
          ? (d.coverFallbackScene as WoodcutSceneId)
          : undefined,
      description: typeof d.description === 'string' ? d.description : '',
      spineColor: typeof d.spineColor === 'string' ? d.spineColor : '#4B2818',
      ribbonColor: typeof d.ribbonColor === 'string' ? d.ribbonColor : '#B5382B',
      totalPorbos: porbos.length,
      published: d.published !== false,
      createdBy: typeof d.createdBy === 'string' ? d.createdBy : '',
      porbos,
    });
  }

  return results;
}

/**
 * Create or update a Book in Firestore `/books/{bookId}`.
 */
export async function saveBookToFirestore(
  input: SaveBookInput,
  user: User
): Promise<string> {
  const title = clampString(input.title, 200);
  const author = clampString(input.author, 150);
  if (!title) throw new Error('বইয়ের শিরোনাম আবশ্যক।');
  if (!author) throw new Error('লেখকের নাম আবশ্যক।');

  const normalizedCategory = normalizeCategory(input.category);
  const normalizedSubcategory = normalizeSubcategory(
    normalizedCategory,
    input.subcategory
  );
  if (normalizedCategory === SAHABA_CATEGORY_VALUE && !normalizedSubcategory) {
    throw new Error('সাহাবিদের স্মৃতিকথার জন্য সাব-ক্যাটাগরি নির্বাচন করুন।');
  }
  if (normalizedCategory === MUJIZA_CATEGORY_VALUE && !normalizedSubcategory) {
    throw new Error('রাসুলুল্লাহ ﷺ-এর মুজিযা বিভাগের জন্য সাব-ক্যাটাগরি নির্বাচন করুন।');
  }

  const bookId = input.id ? input.id : generateSafeDocId('book');
  const bookPath = `books/${bookId}`;
  const bookRef = doc(db, 'books', bookId);

  const normalizedTimelineEra = normalizeTimelineEra(input.timelineEra);
  const normalizedKnowledgeDomain = normalizeKnowledgeDomain(
    input.knowledgeDomain
  );
  const normalizedSeriesName = clampString(input.seriesName, 120) || undefined;
  const normalizedSourceRefBn =
    clampString(input.sourceRefBn, 240) || undefined;
  const normalizedConnectedBookIds = normalizeConnectedBookIds(
    input.connectedBookIds,
    bookId
  );

  const sharedFields = {
    id: bookId,
    title,
    subtitle: clampString(input.subtitle, 240),
    author,
    illustrator: clampString(input.illustrator, 150) || 'পুঁথিঘর স্টুডিও',
    category: normalizedCategory,
    coverUrl: sanitizeAssetUrl(input.coverUrl, 1000),
    description: clampString(input.description, 2000),
    spineColor: clampString(input.spineColor, 32) || '#4B2818',
    ribbonColor: clampString(input.ribbonColor, 32) || '#B5382B',
    totalPorbos: Math.max(
      0,
      Math.min(500, Math.round(input.existingTotalPorbos ?? 0))
    ),
    published: input.published ?? false,
    updatedAt: serverTimestamp(),
  };

  if (input.id) {
    try {
      await updateDoc(bookRef, {
        ...sharedFields,
        subcategory: normalizedSubcategory ?? deleteField(),
        timelineEra: normalizedTimelineEra ?? deleteField(),
        knowledgeDomain: normalizedKnowledgeDomain ?? deleteField(),
        seriesName: normalizedSeriesName ?? deleteField(),
        sourceRefBn: normalizedSourceRefBn ?? deleteField(),
        connectedBookIds: normalizedConnectedBookIds ?? deleteField(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, bookPath);
    }
  } else {
    try {
      await setDoc(bookRef, {
        ...sharedFields,
        ...(normalizedSubcategory
          ? { subcategory: normalizedSubcategory }
          : {}),
        ...(normalizedTimelineEra
          ? { timelineEra: normalizedTimelineEra }
          : {}),
        ...(normalizedKnowledgeDomain
          ? { knowledgeDomain: normalizedKnowledgeDomain }
          : {}),
        ...(normalizedSeriesName ? { seriesName: normalizedSeriesName } : {}),
        ...(normalizedSourceRefBn ? { sourceRefBn: normalizedSourceRefBn } : {}),
        ...(normalizedConnectedBookIds
          ? { connectedBookIds: normalizedConnectedBookIds }
          : {}),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, bookPath);
    }
  }

  return bookId;
}

/**
 * Publishes a draft book or moves a published book back to Draft in Firestore.
 */
export async function setBookPublishedStatus(
  bookId: string,
  published: boolean
): Promise<void> {
  const bookPath = `books/${bookId}`;
  try {
    await updateDoc(doc(db, 'books', bookId), {
      published: Boolean(published),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, bookPath);
  }
}

/**
 * Delete a Book and all of its sub-collection Porbos.
 */
export async function deleteBookFromFirestore(bookId: string): Promise<void> {
  const porbosPath = `books/${bookId}/porbos`;
  try {
    const porboSnaps = await getDocs(collection(db, porbosPath));
    for (const pDoc of porboSnaps.docs) {
      await deleteDoc(pDoc.ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, porbosPath);
  }

  const bookPath = `books/${bookId}`;
  try {
    await deleteDoc(doc(db, 'books', bookId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, bookPath);
  }
}

/**
 * Atomically publish/update a Porbo in `/books/{bookId}/porbos/{porboId}`
 * and update `totalPorbos` on `/books/{bookId}`.
 */
export async function publishPorboToFirestore(
  bookId: string,
  input: PublishPorboInput,
  newTotalPorbos: number,
  user: User
): Promise<string> {
  const title = clampString(input.title, 200);
  if (!title) throw new Error('পর্বের শিরোনাম আবশ্যক।');
  if (!input.pages || input.pages.length === 0) {
    throw new Error('পর্বে অন্তত একটি পৃষ্ঠা থাকতে হবে।');
  }

  const porboId = input.id
    ? input.id
    : generateSafeDocId(`porbo-${input.porboNumber}`);
  const porboPath = `books/${bookId}/porbos/${porboId}`;
  const porboRef = doc(db, 'books', bookId, 'porbos', porboId);
  const bookRef = doc(db, 'books', bookId);

  const serializedPages = serializePagesForFirestore(input.pages, porboId);
  const safeDuration = Number(
    Math.max(0, Math.min(36000, input.audioDuration || 0)).toFixed(2)
  );
  const safePorboNumber = Math.max(
    1,
    Math.min(500, Math.round(input.porboNumber))
  );

  const serializedTimings = normalizeSentenceTimings(input.sentenceTimings);
  const serializedDeeVoxSettings = normalizeDeeVoxSettings(input.deevoxSettings);
  const cleanedTakeaway =
    input.takeawayBn !== undefined ? clampString(input.takeawayBn, 600) : undefined;
  const serializedQuiz =
    input.quiz !== undefined ? normalizePorboQuiz(input.quiz) : undefined;

  const optionalTimingFields: Record<string, unknown> = {};
  if (serializedTimings && serializedTimings.length > 0) {
    optionalTimingFields.sentenceTimings = serializedTimings;
  }
  if (serializedDeeVoxSettings) {
    optionalTimingFields.deevoxSettings = serializedDeeVoxSettings;
  }

  const optionalReflectionCreateFields: Record<string, unknown> = {};
  if (cleanedTakeaway) {
    optionalReflectionCreateFields.takeawayBn = cleanedTakeaway;
  }
  if (serializedQuiz && serializedQuiz.length > 0) {
    optionalReflectionCreateFields.quiz = serializedQuiz;
  }

  const optionalReflectionUpdateFields: Record<string, unknown> = {};
  if (input.takeawayBn !== undefined) {
    optionalReflectionUpdateFields.takeawayBn = cleanedTakeaway || deleteField();
  }
  if (input.quiz !== undefined) {
    optionalReflectionUpdateFields.quiz =
      serializedQuiz && serializedQuiz.length > 0 ? serializedQuiz : deleteField();
  }

  const batch = writeBatch(db);

  if (input.id) {
    batch.update(porboRef, {
      id: porboId,
      porboNumber: safePorboNumber,
      title,
      subtitle: clampString(input.subtitle, 240),
      summary: clampString(input.summary, 1000),
      audioUrl: sanitizeAssetUrl(input.audioUrl, 1500),
      audioDuration: safeDuration,
      pages: serializedPages,
      ...optionalTimingFields,
      ...optionalReflectionUpdateFields,
      published: input.published ?? true,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(porboRef, {
      id: porboId,
      bookId,
      porboNumber: safePorboNumber,
      title,
      subtitle: clampString(input.subtitle, 240),
      summary: clampString(input.summary, 1000),
      audioUrl: sanitizeAssetUrl(input.audioUrl, 1500),
      audioDuration: safeDuration,
      pages: serializedPages,
      ...optionalTimingFields,
      ...optionalReflectionCreateFields,
      published: input.published ?? true,
      createdBy: user.uid,
      publishedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(bookRef, {
    totalPorbos: Math.max(0, Math.min(500, Math.round(newTotalPorbos))),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      input.id ? OperationType.UPDATE : OperationType.CREATE,
      porboPath
    );
  }

  return porboId;
}

export async function deletePorboFromFirestore(
  bookId: string,
  porboId: string,
  remainingPorbos: number
): Promise<void> {
  const porboPath = `books/${bookId}/porbos/${porboId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'books', bookId, 'porbos', porboId));
  batch.update(doc(db, 'books', bookId), {
    totalPorbos: Math.max(0, Math.min(500, Math.round(remainingPorbos))),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, porboPath);
  }
}

/**
 * Splits raw Bengali story prose into illustrated book pages with clean sentence segments.
 * Supports explicit `---` page markers, blank-line paragraphs, or automatic 4-sentence pages.
 */
export function splitBengaliTextIntoPages(
  rawText: string,
  porboNumber = 1,
  sentencesPerPage = 4
): BookPage[] {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const extractSentences = (block: string): string[] => {
    return block
      .replace(/\n+/g, ' ')
      .split(/(?<=[।?!])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  };

  let pageSentenceGroups: string[][] = [];

  if (cleaned.includes('---')) {
    pageSentenceGroups = cleaned
      .split(/\n?---+\n?/)
      .map((block) => extractSentences(block))
      .filter((arr) => arr.length > 0);
  } else {
    const paragraphs = cleaned
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (paragraphs.length >= 2) {
      let currentGroup: string[] = [];
      for (const para of paragraphs) {
        const sents = extractSentences(para);
        if (
          currentGroup.length > 0 &&
          currentGroup.length + sents.length > Math.max(sentencesPerPage + 1, 5)
        ) {
          pageSentenceGroups.push(currentGroup);
          currentGroup = [...sents];
        } else {
          currentGroup.push(...sents);
        }
      }
      if (currentGroup.length > 0) pageSentenceGroups.push(currentGroup);
    } else {
      const allSentences = extractSentences(cleaned);
      for (let i = 0; i < allSentences.length; i += sentencesPerPage) {
        pageSentenceGroups.push(allSentences.slice(i, i + sentencesPerPage));
      }
    }
  }

  let cursor = 0;
  return pageSentenceGroups.slice(0, 80).map((sentences, pageIdx) => {
    const segments: AudioSegment[] = sentences.map((sentence, sIdx) => {
      const estSec = Math.max(
        2.2,
        Number((sentence.length / 11 + 0.4).toFixed(2))
      );
      const startTime = Number(cursor.toFixed(2));
      const endTime = Number((cursor + estSec).toFixed(2));
      cursor = endTime;

      const detected = resolveSentenceProsody(sentence).mood;
      const mood = detected === 'question' ? 'suspense' : detected;

      return {
        id: `p${porboNumber}-pg${pageIdx + 1}-s${sIdx + 1}`,
        text: sentence,
        startTime,
        endTime,
        mood,
      };
    });

    const scene =
      DEFAULT_FALLBACK_SCENES[pageIdx % DEFAULT_FALLBACK_SCENES.length];

    return {
      id: `p${porboNumber}-pg-${pageIdx + 1}`,
      pageNumber: pageIdx + 1,
      isPorboOpener: pageIdx === 0,
      illustration: {
        woodcutSvgScene: scene,
        plateNumber: `চিত্র ${toBengaliDigits(porboNumber)}.${toBengaliDigits(pageIdx + 1)}`,
        caption:
          sentences[0]?.slice(0, 72) || `পৃষ্ঠা ${toBengaliDigits(pageIdx + 1)}`,
        alt: `পর্ব ${toBengaliDigits(porboNumber)} পৃষ্ঠা ${toBengaliDigits(pageIdx + 1)}`,
      },
      segments,
    };
  });
}

/**
 * Computes a realistic Bengali speech-duration weight (in approximate speaking seconds)
 * for a single sentence, accounting for characters, clauses (`,` / `—` / `;`), and end pauses.
 */
export function estimateBengaliSentenceSpeechWeight(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 1.2;
  // Bengali narration runs ~10.5-12 chars/sec plus breath pauses at punctuation
  const charUnits = Math.max(6, trimmed.replace(/\s+/g, ' ').length);
  const commaCount = (trimmed.match(/[,،;]/g) ?? []).length;
  const dashCount = (trimmed.match(/[—–\-]{1,}|…|\.\.\./g) ?? []).length;
  const quoteCount = (trimmed.match(/[“”"‘’]/g) ?? []).length;
  const endsWithDramatic = /[?!…]$/.test(trimmed);
  const endsWithDanda = /[।.]$/.test(trimmed);

  const spokenSec = charUnits / 11.2;
  const internalPauseSec = commaCount * 0.28 + dashCount * 0.42 + Math.floor(quoteCount / 2) * 0.18;
  const endPauseSec = endsWithDramatic ? 0.72 : endsWithDanda ? 0.62 : 0.35;
  return Number(Math.max(1.1, spokenSec + internalPauseSec + endPauseSec).toFixed(3));
}

/**
 * Fallback timing estimation for legacy episodes or manual MP3/WAV uploads without `sentenceTimings`.
 * Calibrates page start/end windows per page first (accounting for page-turn pauses),
 * then distributes sentence timings strictly inside each page's calibrated [pageStart, pageEnd] window.
 */
export function recalculatePageTimestampsForDuration(
  pages: BookPage[],
  audioDurationSec: number
): BookPage[] {
  if (
    !pages.length ||
    !Number.isFinite(audioDurationSec) ||
    audioDurationSec <= 0
  ) {
    return pages;
  }

  // Step 1: Estimate each page's speaking + page-turn breath weight
  const pageModels = pages.map((page, pageIdx) => {
    const segWeights = page.segments.map((seg) =>
      estimateBengaliSentenceSpeechWeight(seg.text)
    );
    const segSum = segWeights.reduce((acc, w) => acc + w, 0) || 1;
    // Slight natural page-turn/paragraph breath pause between pages
    const pageTurnBreath = pageIdx < pages.length - 1 ? 0.35 : 0;
    return {
      page,
      segWeights,
      segSum,
      pageWeight: segSum + pageTurnBreath,
    };
  });

  const totalPageWeight =
    pageModels.reduce((acc, pm) => acc + pm.pageWeight, 0) || 1;

  // Step 2: Allocate calibrated [pageStart, pageEnd] per page, then distribute inside each page
  let pageCursor = 0;

  return pageModels.map((pm, pageIdx) => {
    const isLastPage = pageIdx === pageModels.length - 1;
    const pageStart = Number(pageCursor.toFixed(3));
    const pageDuration = (pm.pageWeight / totalPageWeight) * audioDurationSec;
    const pageEnd = isLastPage
      ? Number(audioDurationSec.toFixed(3))
      : Number(Math.min(audioDurationSec, pageStart + pageDuration).toFixed(3));
    pageCursor = pageEnd;

    const pageSpan = Math.max(0.25, pageEnd - pageStart);
    let segCursor = pageStart;

    const nextSegments = pm.page.segments.map((seg, segIdx) => {
      const isLastSeg = segIdx === pm.page.segments.length - 1;
      const segWeight = pm.segWeights[segIdx] ?? 1.5;
      const sliceSec = (segWeight / pm.segSum) * pageSpan;
      const startTime = Number(segCursor.toFixed(3));
      const endTime = isLastSeg
        ? pageEnd
        : Number(Math.min(pageEnd, segCursor + sliceSec).toFixed(3));
      segCursor = endTime;

      return {
        ...seg,
        startTime,
        endTime: Math.max(Number((startTime + 0.15).toFixed(3)), endTime),
      };
    });

    return {
      ...pm.page,
      segments: nextSegments,
    };
  });
}
