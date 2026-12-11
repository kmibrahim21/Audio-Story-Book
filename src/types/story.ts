export type ReaderTheme = 'warm' | 'sepia' | 'night';

export const SAHABA_CATEGORY_VALUE = 'sahabider-smritikotha' as const;
export const SAHABA_CATEGORY_LABEL = 'সাহাবিদের স্মৃতিকথা' as const;
export const MUJIZA_CATEGORY_VALUE = 'রাসুলুল্লাহ ﷺ-এর মুজিযা' as const;
export const MUJIZA_CATEGORY_LABEL = 'রাসুলুল্লাহ ﷺ-এর মুজিযা' as const;

export type SahabaSubcategory =
  | 'মুসলমান হওয়ার ঘটনা'
  | 'কষ্ট ও ধৈর্য'
  | 'ত্যাগ ও কুরবানি'
  | 'দোয়া ও কবুল'
  | 'অনুতাপ ও ফিরে আসা'
  | 'ভ্রাতৃত্ব ও দান'
  | 'যুদ্ধের ঘটনা'
  | 'শাহাদাত';

export type MujizaSubcategory =
  | 'চাঁদ ও আকাশের নিদর্শন'
  | 'খাবারের বরকত'
  | 'পানির বরকত'
  | 'আরোগ্য ও দোয়া'
  | 'ভবিষ্যদ্বাণী'
  | 'অন্যান্য নিদর্শন';

export type StorySubcategory = SahabaSubcategory | MujizaSubcategory;

export type BookCategory =
  | 'সব'
  | 'অ্যাডভেঞ্চার'
  | 'রহস্য'
  | 'ভৌতিক'
  | 'রূপকথা'
  | 'ইতিহাস'
  | 'আমার উপন্যাস'
  | typeof SAHABA_CATEGORY_VALUE
  | typeof MUJIZA_CATEGORY_VALUE;

export type StoryCategory = Exclude<BookCategory, 'সব'>;

export type LegacyTimelineEraId =
  | 'creation'
  | 'prophets'
  | 'seerah-sahaba'
  | 'present-earth'
  | 'barzakh-qiyamah'
  | 'akhirah';

export type TimelineEraId =
  | 'season-1-creation'
  | 'season-2-prophets'
  | 'season-3-makkah'
  | 'season-4-madinah'
  | 'season-5-khulafa'
  | 'season-6-golden-age'
  | 'season-7-present'
  | 'season-8-akhirah';

export type KnowledgeDomain =
  | 'ইতিহাস ও সীরাত'
  | 'সৃষ্টিজগৎ ও সৌরজগৎ'
  | 'রাষ্ট্রনীতি ও সমাজ'
  | 'পরিবার ও জীবন'
  | 'ভূগোল ও অভিযান'
  | 'আখিরাত';

export type WoodcutSceneId =
  | 'compass_chart'
  | 'breathing_roots'
  | 'lantern_signal'
  | 'copper_token'
  | 'crocodile_khari'
  | 'honey_hives'
  | 'machan_tower'
  | 'blue_mist_trees'
  | 'palm_manuscript'
  | 'golpata_wind'
  | 'boundary_pillar'
  | 'three_creek_whirl'
  | 'iron_seachest'
  | 'cabin_lantern'
  | 'luminous_tide'
  | 'passur_dawn'
  | 'cover_zamindar'
  | 'cover_night_train'
  | 'cover_storm_letters';

export type SegmentMood =
  | 'narration'
  | 'suspense'
  | 'emotional'
  | 'dramatic'
  | 'dialogue';

export type SegmentSpeakerVoice = 'narrator' | 'female' | 'secondary';

export type SegmentCitationType = 'quran' | 'hadith' | 'tafsir' | 'history';

export interface SegmentCitation {
  id: string;
  /** Bengali numeral marker displayed as pin, e.g. "১", "২" */
  markerBn: string;
  type: SegmentCitationType;
  /** Short source title, e.g. "সূরা আম্বিয়া, আয়াত ৩০" or "সহীহ বুখারী, হাদিস ৩১৯১" */
  referenceBn: string;
  /** Optional Arabic ayah/hadith snippet */
  arabicText?: string;
  /** Simple, easy-to-understand Bengali translation or explanation (2–3 sentences) */
  explanationBn: string;
}

/** Normalized 0–1000 bounding box relative to a Designed Page image */
export interface SentenceHighlightBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AudioSegment {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
  /** Optional storytelling emotion cue for expressive narration prosody */
  mood?: SegmentMood;
  /** Optional per-segment voice role for multi-voice radio-drama narration */
  speakerVoice?: SegmentSpeakerVoice;
  /** Optional normalized (0–1000) highlight box inside a Designed Page image */
  box?: SentenceHighlightBox | null;
  /** Optional authentic Dalil / footnote references pinned to this sentence */
  citations?: SegmentCitation[];
}

export interface BookIllustration {
  /** Path to generated or studio artwork image. If omitted, renders woodcutSvgScene. */
  imageUrl?: string;
  /** Archival woodcut SVG engraving scene used when imageUrl is not set or as graceful fallback. */
  woodcutSvgScene: WoodcutSceneId;
  /** Print-style plate label, e.g. "চিত্র ১.১" */
  plateNumber: string;
  /** Literary Bengali caption displayed beneath the illustration */
  caption: string;
  /** Accessible description */
  alt: string;
}

export type BookPageType = 'normal' | 'designed' | 'structured';

export type PageDesignStyle =
  | 'emerald-gold'
  | 'minimal-beige'
  | 'historical'
  | 'modern-islamic';

export type PageVisualType =
  | 'scene'
  | 'chart'
  | 'graph'
  | 'map'
  | 'mindMap'
  | 'timeline'
  | 'infographic'
  | 'flowchart'
  | 'comparison'
  | 'routine';

export type PageBlockTone =
  | 'amber'
  | 'emerald'
  | 'sky'
  | 'rose'
  | 'violet'
  | 'slate';

export interface ChartBlockNode {
  id: string;
  label: string;
  sublabel?: string;
  parentId?: string | null;
  badge?: string;
  tone?: PageBlockTone;
}

export interface MindMapBranch {
  id?: string;
  label: string;
  detail?: string;
  tone?: PageBlockTone;
}

export interface TimelineBlockEvent {
  id?: string;
  timeLabel: string;
  title: string;
  description?: string;
  tone?: PageBlockTone;
}

export interface CardListBlockItem {
  id?: string;
  title: string;
  text: string;
  badge?: string;
  icon?: string;
  tone?: PageBlockTone;
}

export interface GraphBlockBar {
  id?: string;
  label: string;
  value: number;
  displayValue?: string;
  note?: string;
  tone?: PageBlockTone;
}

export type MapLegendSymbol = 'route' | 'city' | 'battle' | 'fortress' | 'dot';

export interface MapBlockLegendItem {
  label: string;
  color?: string;
  symbol?: MapLegendSymbol;
}

export interface MapBlockStop {
  id?: string;
  name: string;
  role?: string;
  detail?: string;
  /** Optional 0–100 horizontal position on vector map canvas */
  x?: number;
  /** Optional 0–100 vertical position on vector map canvas */
  y?: number;
  badge?: string;
  symbol?: MapLegendSymbol;
  tone?: PageBlockTone;
}

export interface InfographicBlockItem {
  id?: string;
  stepLabel?: string;
  title: string;
  detail?: string;
  icon?: string;
  tone?: PageBlockTone;
}

export interface FlowchartBlockStep {
  id?: string;
  stepLabel?: string;
  title: string;
  detail?: string;
  tone?: PageBlockTone;
}

export interface ComparisonBlockRow {
  id?: string;
  aspect: string;
  leftValue: string;
  rightValue: string;
}

export interface RoutineBlockItem {
  id?: string;
  timeLabel: string;
  activity: string;
  note?: string;
  icon?: string;
  tone?: PageBlockTone;
}

export type PageBlock =
  | {
      id: string;
      type: 'heading';
      title: string;
      subtitle?: string;
      icon?: string;
      tone?: PageBlockTone;
    }
  | {
      id: string;
      type: 'paragraph';
      text: string;
      tone?: PageBlockTone;
    }
  | {
      id: string;
      type: 'infoBox';
      title: string;
      description?: string;
      icon?: string;
      tone?: PageBlockTone;
      items: string[];
    }
  | {
      id: string;
      type: 'chart';
      title?: string;
      description?: string;
      tone?: PageBlockTone;
      rootLabel?: string;
      nodes: ChartBlockNode[];
    }
  | {
      id: string;
      type: 'graph';
      title?: string;
      subtitle?: string;
      description?: string;
      unit?: string;
      tone?: PageBlockTone;
      bars: GraphBlockBar[];
    }
  | {
      id: string;
      type: 'map';
      title?: string;
      description?: string;
      regionLabel?: string;
      routeLabel?: string;
      tone?: PageBlockTone;
      legend?: MapBlockLegendItem[];
      stops: MapBlockStop[];
    }
  | {
      id: string;
      type: 'infographic';
      title?: string;
      subtitle?: string;
      description?: string;
      layout?: 'diamond' | 'steps';
      centerLabel?: string;
      tone?: PageBlockTone;
      items: InfographicBlockItem[];
    }
  | {
      id: string;
      type: 'mindMap';
      title?: string;
      description?: string;
      centerLabel: string;
      centerSublabel?: string;
      tone?: PageBlockTone;
      branches: MindMapBranch[];
    }
  | {
      id: string;
      type: 'timeline';
      title?: string;
      description?: string;
      layout?: 'vertical' | 'circular';
      tone?: PageBlockTone;
      events: TimelineBlockEvent[];
    }
  | {
      id: string;
      type: 'flowchart';
      title?: string;
      description?: string;
      tone?: PageBlockTone;
      steps: FlowchartBlockStep[];
    }
  | {
      id: string;
      type: 'comparison';
      title?: string;
      description?: string;
      leftTitle: string;
      rightTitle: string;
      tone?: PageBlockTone;
      rows: ComparisonBlockRow[];
    }
  | {
      id: string;
      type: 'routine';
      title?: string;
      description?: string;
      tone?: PageBlockTone;
      items: RoutineBlockItem[];
    }
  | {
      id: string;
      type: 'cardList';
      title?: string;
      description?: string;
      tone?: PageBlockTone;
      cards: CardListBlockItem[];
    }
  | {
      id: string;
      type: 'quoteBox';
      arabicText?: string;
      text: string;
      reference?: string;
      tone?: PageBlockTone;
    }
  | {
      id: string;
      type: 'sourceLine';
      text: string;
    }
  | {
      id: string;
      type: 'image';
      imageUrl?: string;
      woodcutSvgScene?: WoodcutSceneId;
      caption?: string;
      alt?: string;
    };

export interface BookPage {
  id: string;
  pageNumber: number;
  isPorboOpener?: boolean;
  chapterMotif?: string;
  /** Optional story scene/place name for the Story Journey progress strip (e.g., "মক্কা", "বদরের প্রান্তর") */
  sceneLocation?: string;
  /** Optional page-specific MP3/WAV audio URL */
  audioUrl?: string;
  /** Presentation mode: 'normal', 'designed' (3:4 infographic image), or 'structured' (crisp magazine vector/HTML blocks) */
  pageType?: BookPageType;
  /** Per-page structured editorial design style (emerald-gold, minimal-beige, historical, modern-islamic) */
  designStyle?: PageDesignStyle;
  /** Selected visual mode for structured page */
  visualType?: PageVisualType;
  /** Full-page 3:4 image URL when pageType === 'designed' */
  designedImageUrl?: string;
  /** Crisp structured page blocks when pageType === 'structured' */
  blocks?: PageBlock[];
  /** Optional per-page Source / Reference line shown quietly at bottom (never spoken by TTS) */
  sourceLine?: string;
  illustration: BookIllustration;
  segments: AudioSegment[];
}

export interface CustomPorboAudioOverride {
  porboId: string;
  audioUrl: string;
  audioLabel: string;
  isLocalBlob: boolean;
  subtitleLabel?: string;
  cues?: { startTime: number; endTime: number; text: string }[];
  totalDurationSec?: number;
  updatedAt: number;
}

export interface SentenceTiming {
  pageIndex: number;
  sentenceIndex: number;
  start: number;
  end: number;
}

export interface PorboDeeVoxSettings {
  voice: string;
  mood: string;
  accent?: string;
}

export interface PorboQuizQuestion {
  questionBn: string;
  optionsBn: string[];
  correctIndex: number;
  explanationBn?: string;
}

export interface Porbo {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  summary: string;
  /**
   * Optional real MP3/WAV/M4A audio file URL for pre-recorded narration.
   * When provided, AudioSyncController streams this file synced to timestamps.
   */
  audioUrl?: string;
  totalDurationSec: number;
  pages: BookPage[];
  /** Optional real per-sentence audio timings in seconds captured during DeeVox recording/sync */
  sentenceTimings?: SentenceTiming[];
  /** Optional DeeVox narrator voice/mood settings stored with the episode */
  deevoxSettings?: PorboDeeVoxSettings;
  /** Optional 1–2 sentence Bengali moral/reflection shown on episode completion and shareable card */
  takeawayBn?: string;
  /** Optional 2–3 question Bengali mini-quiz shown on episode completion */
  quiz?: PorboQuizQuestion[];
}

export interface GlossaryTerm {
  term: string;
  phonetic?: string;
  meaning: string;
  context: string;
}

export interface Story {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  illustrator: string;
  genre: string;
  categories: StoryCategory[];
  subcategory?: StorySubcategory;
  editionYear: string;
  synopsis: string;
  coverImage: string;
  coverFallbackScene: WoodcutSceneId;
  spineColor: string;
  ribbonColor: string;
  /** Total episode count stored on the book summary document so the shelf renders without loading subcollections */
  totalPorbos?: number;
  /** True once this book's porbos subcollection has been lazy-loaded */
  porbosLoaded?: boolean;
  porbos: Porbo[];
  glossary: Record<string, GlossaryTerm>;
  /** Optional Grand Timeline of Truth ("সত্যের মহাকাল") metadata */
  timelineEra?: TimelineEraId;
  knowledgeDomain?: KnowledgeDomain;
  seriesName?: string;
  sourceRefBn?: string;
  connectedBookIds?: string[];
}

export interface ReadingProgress {
  storyId: string;
  porboId: string;
  pageIndex: number;
  audioTime: number;
  completedPorboIds: string[];
  updatedAt: number;
}

export interface BookmarkItem {
  id: string;
  storyId: string;
  porboId: string;
  porboNumber: number;
  porboTitle: string;
  pageIndex: number;
  pageNumber: number;
  excerpt: string;
  createdAt: number;
}

export type BengaliNeuralVoice =
  | 'bn-BD-PradeepNeural'
  | 'bn-IN-BashkarNeural';

export type BengaliTtsVoice = BengaliNeuralVoice | 'bn-BD-NabanitaNeural';

export type SleepTimerMode = 'off' | '10m' | '20m' | '30m' | 'end-of-porbo';

export interface ReaderSettings {
  theme: ReaderTheme;
  fontScale: number; // 0 (small), 1 (normal), 2 (large), 3 (xlarge)
  autoFlip: boolean;
  playbackRate: 0.75 | 1 | 1.25 | 1.5;
  volume: number; // 0 to 1
  flipSoundEnabled: boolean;
  /** Selected free male Bengali storytelling neural voice */
  neuralVoice: BengaliNeuralVoice;
  /** Enable contrasting voice for dialogue lines in Neural TTS (Dual-Voice Dialogue Mode) */
  dualVoiceDialogue: boolean;
  /** User-selected Web Speech API Bengali voiceURI (used only if backend TTS is offline) */
  preferredVoiceURI: string | null;
}

export interface ListeningStreakState {
  currentStreak: number;
  longestStreak: number;
  /** Sorted unique YYYY-MM-DD local calendar dates where user listened >= 60s or completed a Porbo */
  activeDates: string[];
  /** Listening seconds accumulated per local YYYY-MM-DD date (pruned to recent 30 days) */
  dailySeconds: Record<string, number>;
  /** Unique `storyId::porboId` completed Porbo keys */
  completedPorboKeys: string[];
  updatedAt: number;
}

export const STORY_REQUEST_CATEGORIES = [
  'সাহাবিদের স্মৃতিকথা',
  'ইতিহাস',
  'রহস্য ও অ্যাডভেঞ্চার',
  'রূপকথা',
  'অন্যান্য',
] as const;

export type StoryRequestCategory = (typeof STORY_REQUEST_CATEGORIES)[number];

export type StoryRequestStatus = 'pending' | 'planned' | 'published';

export interface StoryRequestItem {
  id: string;
  title: string;
  category: StoryRequestCategory;
  note: string;
  votes: number;
  status: StoryRequestStatus;
  createdAtMs: number;
}
