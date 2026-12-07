import {
  MUJIZA_CATEGORY_LABEL,
  MUJIZA_CATEGORY_VALUE,
  SAHABA_CATEGORY_LABEL,
  SAHABA_CATEGORY_VALUE,
  type BookCategory,
  type KnowledgeDomain,
  type MujizaSubcategory,
  type Porbo,
  type PorboQuizQuestion,
  type SahabaSubcategory,
  type Story,
  type StoryCategory,
  type TimelineEraId,
} from '../types/story';

export const BOOK_CATEGORIES: BookCategory[] = [
  'সব',
  'অ্যাডভেঞ্চার',
  'রহস্য',
  'ভৌতিক',
  'রূপকথা',
  'ইতিহাস',
  'আমার উপন্যাস',
];

export const ADMIN_CATEGORY_OPTIONS: { value: StoryCategory; label: string }[] = [
  { value: 'অ্যাডভেঞ্চার', label: 'অ্যাডভেঞ্চার' },
  { value: 'রহস্য', label: 'রহস্য' },
  { value: 'ভৌতিক', label: 'ভৌতিক' },
  { value: 'রূপকথা', label: 'রূপকথা' },
  { value: 'ইতিহাস', label: 'ইতিহাস' },
  { value: 'আমার উপন্যাস', label: 'আমার উপন্যাস' },
  { value: SAHABA_CATEGORY_VALUE, label: SAHABA_CATEGORY_LABEL },
  { value: MUJIZA_CATEGORY_VALUE, label: MUJIZA_CATEGORY_LABEL },
];

export const SAHABA_SUBCATEGORIES: SahabaSubcategory[] = [
  'মুসলমান হওয়ার ঘটনা',
  'কষ্ট ও ধৈর্য',
  'ত্যাগ ও কুরবানি',
  'দোয়া ও কবুল',
  'অনুতাপ ও ফিরে আসা',
  'ভ্রাতৃত্ব ও দান',
  'যুদ্ধের ঘটনা',
  'শাহাদাত',
];

export const SAHABA_FILTER_OPTIONS: ('সব' | SahabaSubcategory)[] = [
  'সব',
  ...SAHABA_SUBCATEGORIES,
];

export const MUJIZA_SUBCATEGORIES: MujizaSubcategory[] = [
  'চাঁদ ও আকাশের নিদর্শন',
  'খাবারের বরকত',
  'পানির বরকত',
  'আরোগ্য ও দোয়া',
  'ভবিষ্যদ্বাণী',
  'অন্যান্য নিদর্শন',
];

export const MUJIZA_FILTER_OPTIONS: ('সব' | MujizaSubcategory)[] = [
  'সব',
  ...MUJIZA_SUBCATEGORIES,
];

export interface TimelineEraMeta {
  id: TimelineEraId;
  order: number;
  seasonTagBn: string;
  shortLabelBn: string;
  labelBn: string;
}

export const TIMELINE_ERAS: TimelineEraMeta[] = [
  {
    id: 'season-1-creation',
    order: 1,
    seasonTagBn: 'সিজন ১',
    shortLabelBn: 'সৃষ্টির সূচনা ও মহাবিশ্ব',
    labelBn: 'সিজন ১: সৃষ্টির সূচনা ও মহাবিশ্ব',
  },
  {
    id: 'season-2-prophets',
    order: 2,
    seasonTagBn: 'সিজন ২',
    shortLabelBn: 'প্রাচীন নবী ও জাতিসমূহ',
    labelBn: 'সিজন ২: প্রাচীন নবী ও জাতিসমূহ',
  },
  {
    id: 'season-3-makkah',
    order: 3,
    seasonTagBn: 'সিজন ৩',
    shortLabelBn: 'মক্কার অগ্নিপরীক্ষা',
    labelBn: 'সিজন ৩: মক্কার অগ্নিপরীক্ষা',
  },
  {
    id: 'season-4-madinah',
    order: 4,
    seasonTagBn: 'সিজন ৪',
    shortLabelBn: 'মদিনা ও মহাবিজয়',
    labelBn: 'সিজন ৪: মদিনা ও মহাবিজয়',
  },
  {
    id: 'season-5-khulafa',
    order: 5,
    seasonTagBn: 'সিজন ৫',
    shortLabelBn: 'খুলাফায়ে রাশেদীন',
    labelBn: 'সিজন ৫: খুলাফায়ে রাশেদীন',
  },
  {
    id: 'season-6-golden-age',
    order: 6,
    seasonTagBn: 'সিজন ৬',
    shortLabelBn: 'ইসলামের স্বর্ণযুগ ও বিজ্ঞান',
    labelBn: 'সিজন ৬: ইসলামের স্বর্ণযুগ ও বিজ্ঞান',
  },
  {
    id: 'season-7-present',
    order: 7,
    seasonTagBn: 'সিজন ৭',
    shortLabelBn: 'বর্তমান পৃথিবী ও পরীক্ষা',
    labelBn: 'সিজন ৭: বর্তমান পৃথিবী ও পরীক্ষা',
  },
  {
    id: 'season-8-akhirah',
    order: 8,
    seasonTagBn: 'সিজন ৮',
    shortLabelBn: 'বারযাখ, কিয়ামত ও জান্নাত',
    labelBn: 'সিজন ৮: বারযাখ, কিয়ামত ও জান্নাত',
  },
];

export const KNOWLEDGE_DOMAINS: KnowledgeDomain[] = [
  'ইতিহাস ও সীরাত',
  'সৃষ্টিজগৎ ও সৌরজগৎ',
  'রাষ্ট্রনীতি ও সমাজ',
  'পরিবার ও জীবন',
  'ভূগোল ও অভিযান',
  'আখিরাত',
];

const TIMELINE_SEASON_ID_SET = new Set<string>(TIMELINE_ERAS.map((e) => e.id));

const LEGACY_ERA_MAP: Record<string, TimelineEraId> = {
  creation: 'season-1-creation',
  prophets: 'season-2-prophets',
  'seerah-sahaba': 'season-3-makkah',
  'present-earth': 'season-7-present',
  'barzakh-qiyamah': 'season-8-akhirah',
  akhirah: 'season-8-akhirah',
};

/**
 * Normalizes canonical 8-season IDs as well as legacy 6-era IDs or Bengali era labels
 * so older Firestore records remain 100% compatible.
 */
export function normalizeTimelineEraValue(
  raw: unknown
): TimelineEraId | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (TIMELINE_SEASON_ID_SET.has(trimmed)) {
    return trimmed as TimelineEraId;
  }
  const lower = trimmed.toLowerCase();
  if (LEGACY_ERA_MAP[lower]) {
    return LEGACY_ERA_MAP[lower];
  }
  if (trimmed.includes('সৃষ্টির সূচনা') || trimmed.includes('মহাবিশ্ব')) {
    return 'season-1-creation';
  }
  if (trimmed.includes('নবী')) {
    return 'season-2-prophets';
  }
  if (trimmed.includes('মক্কা')) {
    return 'season-3-makkah';
  }
  if (trimmed.includes('মদিনা') || trimmed.includes('মহাবিজয়') || trimmed.includes('মহাবিজয়')) {
    return 'season-4-madinah';
  }
  if (trimmed.includes('খুলাফা')) {
    return 'season-5-khulafa';
  }
  if (trimmed.includes('স্বর্ণযুগ') || trimmed.includes('বিজ্ঞান')) {
    return 'season-6-golden-age';
  }
  if (trimmed.includes('বর্তমান পৃথিবী')) {
    return 'season-7-present';
  }
  if (
    trimmed.includes('বারযাখ') ||
    trimmed.includes('কিয়ামত') ||
    trimmed.includes('কিয়ামত') ||
    trimmed.includes('জান্নাত') ||
    trimmed.includes('আখিরাত')
  ) {
    return 'season-8-akhirah';
  }
  if (trimmed.includes('সীরাত') || trimmed.includes('সাহাবী') || trimmed.includes('সাহাবি')) {
    return 'season-3-makkah';
  }
  return undefined;
}

export function resolveEffectiveTimelineEra(
  story: Pick<Story, 'timelineEra' | 'categories' | 'subcategory' | 'seriesName'>
): TimelineEraId | undefined {
  const normalized = normalizeTimelineEraValue(story.timelineEra);
  if (normalized) return normalized;

  if (story.seriesName && story.seriesName.includes('খুলাফা')) {
    return 'season-5-khulafa';
  }
  if (story.categories.includes(SAHABA_CATEGORY_VALUE)) {
    if (
      story.subcategory === 'যুদ্ধের ঘটনা' ||
      story.subcategory === 'ভ্রাতৃত্ব ও দান' ||
      story.subcategory === 'শাহাদাত'
    ) {
      return 'season-4-madinah';
    }
    return 'season-3-makkah';
  }
  if (story.categories.includes(MUJIZA_CATEGORY_VALUE)) {
    return 'season-4-madinah';
  }
  return undefined;
}

export function getTimelineEraMeta(
  eraId?: TimelineEraId | string
): TimelineEraMeta | undefined {
  const normalized = normalizeTimelineEraValue(eraId);
  if (!normalized) return undefined;
  return TIMELINE_ERAS.find((era) => era.id === normalized);
}

/**
 * Resolves related stories in the same Grand Timeline universe:
 * 1) explicit connectedBookIds, 2) shared seriesName, 3) shared effective timelineEra.
 */
export function findConnectedStories(
  currentStory: Story,
  allStories: Story[],
  maxItems = 3
): Story[] {
  const result: Story[] = [];
  const seen = new Set<string>([currentStory.id]);
  const byId = new Map<string, Story>();
  for (const s of allStories) {
    byId.set(s.id, s);
  }

  const pushUnique = (candidate?: Story) => {
    if (!candidate || seen.has(candidate.id) || result.length >= maxItems) {
      return;
    }
    seen.add(candidate.id);
    result.push(candidate);
  };

  // 1. Explicit connectedBookIds
  if (Array.isArray(currentStory.connectedBookIds)) {
    for (const id of currentStory.connectedBookIds) {
      pushUnique(byId.get(id));
    }
  }

  // 2. Same seriesName
  const normalizedSeries = currentStory.seriesName?.trim().toLowerCase();
  if (normalizedSeries && result.length < maxItems) {
    for (const s of allStories) {
      if (s.seriesName?.trim().toLowerCase() === normalizedSeries) {
        pushUnique(s);
      }
    }
  }

  // 3. Same effective timelineEra
  const effectiveEra = resolveEffectiveTimelineEra(currentStory);
  if (effectiveEra && result.length < maxItems) {
    for (const s of allStories) {
      if (resolveEffectiveTimelineEra(s) === effectiveEra) {
        pushUnique(s);
      }
    }
  }

  return result;
}

export interface SamplePorboReflection {
  takeawayBn: string;
  quiz: PorboQuizQuestion[];
}

/**
 * Sample Bengali takeaways and 2-question mini-quizzes for demo stories and
 * category-based templates in Admin Studio. Real Firestore Porbo fields
 * (`porbo.takeawayBn` / `porbo.quiz`) always take priority over these defaults.
 */
export const SAMPLE_DEMO_PORBO_REFLECTIONS: Record<
  string,
  SamplePorboReflection
> = {
  'sundarbans-neel-kuyasha': {
    takeawayBn:
      'অজানা কুয়াশা আর গভীর অরণ্যের মাঝেও স্থির মনোবল, প্রকৃতির প্রতি শ্রদ্ধা এবং প্রজ্ঞার আলোই মানুষকে সঠিক পথের সন্ধান দেয়।',
    quiz: [
      {
        questionBn: 'সুন্দরবনের গভীর পথে বিপদের মুহূর্তে সবচেয়ে বড় শক্তি কোনটি?',
        optionsBn: [
          'তাড়াহুড়ো করে দৌড়ানো',
          'ধৈর্য, পর্যবেক্ষণ ও স্থির মনোবল',
          'সবকিছু ছেড়ে বসে থাকা',
          'চিৎকার করে সাহায্য ডাকা',
        ],
        correctIndex: 1,
        explanationBn:
          'অরণ্যের প্রতিটি সংকেত মনোযোগ দিয়ে বোঝা এবং স্থির থাকাই সঠিক পথ দেখায়।',
      },
      {
        questionBn: 'এই পর্বের ঘটনা থেকে প্রকৃতির প্রতি আমাদের কী শিক্ষা মেলে?',
        optionsBn: [
          'প্রকৃতিকে অবহেলা করা উচিত',
          'প্রকৃতির ভারসাম্য ও রহস্যকে সম্মান জানানো উচিত',
          'অরণ্যে আলো নিয়ে যাওয়া নিষেধ',
          'নদীর জোয়ার-ভাটার কোনো নিয়ম নেই',
        ],
        correctIndex: 1,
        explanationBn:
          'প্রকৃতির নিয়ম ও ছন্দকে শ্রদ্ধা করলে বিপদসংকুল পথও নিরাপদ হয়ে ওঠে।',
      },
    ],
  },
  [SAHABA_CATEGORY_VALUE]: {
    takeawayBn:
      'সত্য ও ঈমানের পথে অবিচল ধৈর্য এবং নিঃস্বার্থ ত্যাগই একজন মানুষের জীবনকে যুগে যুগে আলোকবর্তিকা করে রাখে।',
    quiz: [
      {
        questionBn: 'সাহাবিদের জীবনের সবচেয়ে বড় অনুপ্রেরণা কোন গুণটি?',
        optionsBn: [
          'অর্থ-সম্পদের প্রাচুর্য',
          'আল্লাহর ওপর অটল ভরসা ও ধৈর্য',
          'খ্যাতি ও প্রশংসার আকাঙ্ক্ষা',
          'আরাম-আয়েশের জীবনযাপন',
        ],
        correctIndex: 1,
        explanationBn:
          'যেকোনো কঠিন পরীক্ষায় আল্লাহর ওপর তাওয়াক্কুল ও ধৈর্যই সাহাবিদের অবিচল রেখেছিল।',
      },
      {
        questionBn: 'সত্যের পথে ত্যাগ ও ভ্রাতৃত্ববোধ কীভাবে সমাজকে বদলে দেয়?',
        optionsBn: [
          'মানুষের মাঝে দূরত্ব তৈরি করে',
          'পরস্পরের প্রতি সহমর্মিতা ও ন্যায়ের বন্ধন দৃঢ় করে',
          'কেবল ব্যক্তিগত লাভ এনে দেয়',
          'কোনো পরিবর্তন আনে না',
        ],
        correctIndex: 1,
        explanationBn:
          'নিঃস্বার্থ ভ্রাতৃত্ব ও ত্যাগ সমাজে ভালোবাসা, আস্থা ও শান্তির ভিত্তি গড়ে তোলে।',
      },
    ],
  },
};

export const CATEGORY_FALLBACK_TAKEAWAYS: Record<StoryCategory, string> = {
  অ্যাডভেঞ্চার:
    'প্রতিটি নতুন অভিযাত্রা আমাদের শেখায়—সাহস, কৌতূহল আর স্থির মনোবল থাকলে অজানা পথও আলোকিত হয়।',
  রহস্য:
    'সূক্ষ্ম পর্যবেক্ষণ আর ধীরস্থির চিন্তাই জটিলতম রহস্যের জট খুলে সত্যকে সামনে এনে দেয়।',
  ভৌতিক:
    'ভয়ের অন্ধকার যত গভীরই হোক, সাহস আর বিচক্ষণতার আলোই মনকে অটল রাখে।',
  রূপকথা:
    'সততা, মমতা আর হৃদয়ের উদারতাই শেষ পর্যন্ত প্রতিটি গল্পে আলো হয়ে ফিরে আসে।',
  ইতিহাস:
    'অতীতের সত্য ঘটনা আমাদের বর্তমানকে প্রজ্ঞা দেয় এবং ভবিষ্যতের পথ চিনতে সাহায্য করে।',
  'আমার উপন্যাস':
    'মানুষের অনুভূতি, সংগ্রাম আর সম্পর্কের সূক্ষ্ম টানাপোড়েনই জীবনের প্রকৃত সৌন্দর্যকে তুলে ধরে।',
  [SAHABA_CATEGORY_VALUE]:
    'সাহাবিদের ঈমান, ধৈর্য ও ত্যাগের স্মৃতি আমাদের হৃদয়ে সত্যের পথে অবিচল থাকার প্রেরণা জাগায়।',
  [MUJIZA_CATEGORY_VALUE]:
    'রাসুলুল্লাহ ﷺ-এর মুজিযা আমাদের হৃদয়ে নবুওয়াতের সত্যতা, আল্লাহর অসীম কুদরত ও গভীর ঈমানের আলো জাগিয়ে তোলে।',
};

export function getAdminSampleReflectionTemplate(
  category?: StoryCategory
): SamplePorboReflection {
  if (category === SAHABA_CATEGORY_VALUE) {
    return {
      takeawayBn: SAMPLE_DEMO_PORBO_REFLECTIONS[SAHABA_CATEGORY_VALUE].takeawayBn,
      quiz: SAMPLE_DEMO_PORBO_REFLECTIONS[SAHABA_CATEGORY_VALUE].quiz.map(
        (q) => ({ ...q, optionsBn: [...q.optionsBn] })
      ),
    };
  }
  const base = SAMPLE_DEMO_PORBO_REFLECTIONS['sundarbans-neel-kuyasha'];
  return {
    takeawayBn:
      (category && CATEGORY_FALLBACK_TAKEAWAYS[category]) || base.takeawayBn,
    quiz: base.quiz.map((q) => ({ ...q, optionsBn: [...q.optionsBn] })),
  };
}

export function resolvePorboReflection(
  story: Story,
  porbo: Porbo
): {
  takeawayBn: string;
  quiz: PorboQuizQuestion[];
} {
  const customTakeaway = porbo.takeawayBn?.trim();
  const demoPreset = SAMPLE_DEMO_PORBO_REFLECTIONS[story.id];
  const primaryCategory = story.categories[0];

  const takeawayBn =
    customTakeaway ||
    demoPreset?.takeawayBn ||
    porbo.summary?.trim() ||
    story.synopsis?.trim() ||
    (primaryCategory ? CATEGORY_FALLBACK_TAKEAWAYS[primaryCategory] : '') ||
    'প্রতিটি গল্পই হৃদয়ে নতুন ভাবনা ও প্রজ্ঞার আলো জ্বালিয়ে যায়।';

  const quiz =
    Array.isArray(porbo.quiz) && porbo.quiz.length > 0
      ? porbo.quiz
      : demoPreset?.quiz ?? [];

  return { takeawayBn, quiz };
}

export function getCategoryLabel(category: BookCategory | string): string {
  if (category === SAHABA_CATEGORY_VALUE) return SAHABA_CATEGORY_LABEL;
  if (category === MUJIZA_CATEGORY_VALUE) return MUJIZA_CATEGORY_LABEL;
  return category;
}

export function getTotalStoryDurationSec(story: Story): number {
  return story.porbos.reduce((acc, p) => acc + p.totalDurationSec, 0);
}

export function getTotalStoryPages(story: Story): number {
  return story.porbos.reduce((acc, p) => acc + p.pages.length, 0);
}
