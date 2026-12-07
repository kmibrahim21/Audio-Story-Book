import type {
  BookmarkItem,
  CustomPorboAudioOverride,
  ListeningStreakState,
  ReaderSettings,
  ReadingProgress,
} from '../types/story';

const KEYS = {
  PROGRESS: 'puthighor_progress_v1',
  BOOKMARKS: 'puthighor_bookmarks_v1',
  SETTINGS: 'puthighor_settings_v1',
  MY_SHELF: 'puthighor_my_shelf_v1',
  CUSTOM_AUDIO: 'puthighor_custom_audio_v1',
  STREAK: 'puthighor_listening_streak_v1',
} as const;

export const DAILY_STREAK_MIN_SECONDS = 60;

export const DEFAULT_LISTENING_STREAK: ListeningStreakState = {
  currentStreak: 0,
  longestStreak: 0,
  activeDates: [],
  dailySeconds: {},
  completedPorboKeys: [],
  updatedAt: 0,
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'warm',
  fontScale: 1,
  autoFlip: true,
  playbackRate: 1,
  volume: 0.85,
  flipSoundEnabled: true,
  neuralVoice: 'bn-BD-PradeepNeural',
  dualVoiceDialogue: true,
  preferredVoiceURI: null,
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadAllProgress(): Record<string, ReadingProgress> {
  try {
    return safeParse<Record<string, ReadingProgress>>(
      window.localStorage.getItem(KEYS.PROGRESS),
      {}
    );
  } catch {
    return {};
  }
}

export function loadProgress(storyId: string): ReadingProgress | null {
  const all = loadAllProgress();
  return all[storyId] ?? null;
}

export function saveProgress(progress: ReadingProgress): void {
  try {
    const all = loadAllProgress();
    all[progress.storyId] = progress;
    window.localStorage.setItem(KEYS.PROGRESS, JSON.stringify(all));
  } catch {
    // Ignore storage quota or private-mode failures cleanly
  }
}

export function loadAllBookmarks(): BookmarkItem[] {
  try {
    return safeParse<BookmarkItem[]>(
      window.localStorage.getItem(KEYS.BOOKMARKS),
      []
    ).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function loadBookmarks(storyId: string): BookmarkItem[] {
  return loadAllBookmarks().filter((b) => b.storyId === storyId);
}

export function saveBookmarks(storyId: string, storyBookmarks: BookmarkItem[]): void {
  try {
    const all = loadAllBookmarks();
    const others = all.filter((b) => b.storyId !== storyId);
    window.localStorage.setItem(
      KEYS.BOOKMARKS,
      JSON.stringify([...others, ...storyBookmarks])
    );
  } catch {
    // Ignore storage failures cleanly
  }
}

export function loadMyShelfIds(): string[] {
  try {
    return safeParse<string[]>(
      window.localStorage.getItem(KEYS.MY_SHELF),
      ['sundarbans-neel-kuyasha']
    );
  } catch {
    return ['sundarbans-neel-kuyasha'];
  }
}

export function saveMyShelfIds(ids: string[]): void {
  try {
    window.localStorage.setItem(KEYS.MY_SHELF, JSON.stringify(ids));
  } catch {
    // Ignore storage failures cleanly
  }
}

export function loadSettings(): ReaderSettings {
  try {
    const stored = safeParse<
      Partial<ReaderSettings> & { neuralVoice?: string }
    >(window.localStorage.getItem(KEYS.SETTINGS), {});

    const validNeuralVoice =
      stored.neuralVoice === 'bn-BD-PradeepNeural' ||
      stored.neuralVoice === 'bn-IN-BashkarNeural'
        ? stored.neuralVoice
        : DEFAULT_READER_SETTINGS.neuralVoice;

    return {
      ...DEFAULT_READER_SETTINGS,
      ...stored,
      neuralVoice: validNeuralVoice,
      dualVoiceDialogue:
        typeof stored.dualVoiceDialogue === 'boolean'
          ? stored.dualVoiceDialogue
          : DEFAULT_READER_SETTINGS.dualVoiceDialogue,
    };
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export function saveSettings(settings: ReaderSettings): void {
  try {
    window.localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore storage failures cleanly
  }
}

/**
 * Loads persisted hosted (non-blob) custom Porbo audio overrides.
 * Local blob: URLs are session-only and filtered out on reload.
 */
export function loadCustomAudioOverrides(): Record<string, CustomPorboAudioOverride> {
  try {
    const raw = safeParse<Record<string, CustomPorboAudioOverride>>(
      window.localStorage.getItem(KEYS.CUSTOM_AUDIO),
      {}
    );
    const persisted: Record<string, CustomPorboAudioOverride> = {};
    Object.entries(raw).forEach(([key, val]) => {
      if (val && !val.isLocalBlob && val.audioUrl) {
        persisted[key] = val;
      }
    });
    return persisted;
  } catch {
    return {};
  }
}

export function saveCustomAudioOverrides(
  overrides: Record<string, CustomPorboAudioOverride>
): void {
  try {
    const persistable: Record<string, CustomPorboAudioOverride> = {};
    Object.entries(overrides).forEach(([key, val]) => {
      if (val && !val.isLocalBlob && val.audioUrl) {
        persistable[key] = val;
      }
    });
    window.localStorage.setItem(KEYS.CUSTOM_AUDIO, JSON.stringify(persistable));
  } catch {
    // Ignore storage quota errors
  }
}

// --- Daily Listening Streak & Progress Tracker ---

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return getLocalDateKey(dt);
}

export function computeStreaksFromDates(
  activeDates: string[],
  referenceDate: Date = new Date()
): { currentStreak: number; longestStreak: number } {
  const validUnique = Array.from(
    new Set(activeDates.filter((d) => DATE_KEY_PATTERN.test(d)))
  ).sort();

  if (validUnique.length === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  const dateSet = new Set(validUnique);
  const todayKey = getLocalDateKey(referenceDate);
  const yesterdayKey = shiftDateKey(todayKey, -1);

  // Current streak counts consecutive active days ending today or yesterday
  let currentStreak = 0;
  let cursor = dateSet.has(todayKey)
    ? todayKey
    : dateSet.has(yesterdayKey)
      ? yesterdayKey
      : '';
  while (cursor && dateSet.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  // All-time longest consecutive streak
  let longestStreak = 0;
  let run = 0;
  let prevKey = '';
  for (const key of validUnique) {
    if (prevKey && shiftDateKey(prevKey, 1) === key) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevKey = key;
  }

  return { currentStreak, longestStreak };
}

function pruneDailySeconds(
  dailySeconds: Record<string, number>,
  maxDays = 30
): Record<string, number> {
  const entries = Object.entries(dailySeconds)
    .filter(
      ([k, v]) =>
        DATE_KEY_PATTERN.test(k) &&
        typeof v === 'number' &&
        Number.isFinite(v) &&
        v > 0
    )
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, maxDays);

  const pruned: Record<string, number> = {};
  for (const [k, v] of entries) {
    pruned[k] = Math.min(86400, Math.round(v));
  }
  return pruned;
}

export function normalizeListeningStreak(
  raw: Partial<ListeningStreakState> | null | undefined,
  existingProgress?: Record<string, ReadingProgress>
): ListeningStreakState {
  const baseDates = Array.isArray(raw?.activeDates)
    ? raw.activeDates.filter(
        (d): d is string => typeof d === 'string' && DATE_KEY_PATTERN.test(d)
      )
    : [];

  const dailySeconds = pruneDailySeconds(
    raw?.dailySeconds && typeof raw.dailySeconds === 'object'
      ? raw.dailySeconds
      : {}
  );

  // Ensure any date with >= 60s listening is counted in activeDates
  const dateSet = new Set<string>(baseDates);
  for (const [dKey, secs] of Object.entries(dailySeconds)) {
    if (secs >= DAILY_STREAK_MIN_SECONDS) {
      dateSet.add(dKey);
    }
  }

  // Seed completedPorboKeys from existing local ReadingProgress if available
  const completedSet = new Set<string>(
    Array.isArray(raw?.completedPorboKeys)
      ? raw.completedPorboKeys.filter(
          (k): k is string => typeof k === 'string' && k.trim().length > 0
        )
      : []
  );
  if (existingProgress) {
    for (const prog of Object.values(existingProgress)) {
      if (prog && Array.isArray(prog.completedPorboIds)) {
        for (const porboId of prog.completedPorboIds) {
          if (prog.storyId && porboId) {
            completedSet.add(`${prog.storyId}::${porboId}`);
          }
        }
      }
    }
  }

  const activeDates = Array.from(dateSet).sort().slice(-366);
  const completedPorboKeys = Array.from(completedSet).slice(-1000);
  const { currentStreak, longestStreak } = computeStreaksFromDates(activeDates);

  return {
    currentStreak,
    longestStreak: Math.max(
      longestStreak,
      typeof raw?.longestStreak === 'number' && Number.isFinite(raw.longestStreak)
        ? Math.max(0, Math.round(raw.longestStreak))
        : 0
    ),
    activeDates,
    dailySeconds,
    completedPorboKeys,
    updatedAt:
      typeof raw?.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : 0,
  };
}

export function loadListeningStreak(): ListeningStreakState {
  try {
    const raw = safeParse<Partial<ListeningStreakState> | null>(
      window.localStorage.getItem(KEYS.STREAK),
      null
    );
    const existingProgress = loadAllProgress();
    return normalizeListeningStreak(raw, existingProgress);
  } catch {
    return DEFAULT_LISTENING_STREAK;
  }
}

export function saveListeningStreak(state: ListeningStreakState): void {
  try {
    window.localStorage.setItem(KEYS.STREAK, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function recordListeningSeconds(
  prev: ListeningStreakState,
  deltaSec: number,
  now: Date = new Date()
): { next: ListeningStreakState; crossedDailyGoal: boolean } {
  if (!Number.isFinite(deltaSec) || deltaSec <= 0) {
    return { next: prev, crossedDailyGoal: false };
  }

  const todayKey = getLocalDateKey(now);
  const prevTodaySec = prev.dailySeconds[todayKey] ?? 0;
  const nextTodaySec = Math.min(86400, prevTodaySec + Math.round(deltaSec));
  const wasActiveToday = prev.activeDates.includes(todayKey);
  const nowActiveToday =
    wasActiveToday || nextTodaySec >= DAILY_STREAK_MIN_SECONDS;

  const nextActiveDates = nowActiveToday
    ? Array.from(new Set([...prev.activeDates, todayKey])).sort().slice(-366)
    : prev.activeDates;

  const { currentStreak, longestStreak } = computeStreaksFromDates(
    nextActiveDates,
    now
  );

  const next: ListeningStreakState = {
    currentStreak,
    longestStreak: Math.max(prev.longestStreak, longestStreak),
    activeDates: nextActiveDates,
    dailySeconds: pruneDailySeconds({
      ...prev.dailySeconds,
      [todayKey]: nextTodaySec,
    }),
    completedPorboKeys: prev.completedPorboKeys,
    updatedAt: now.getTime(),
  };

  saveListeningStreak(next);
  return {
    next,
    crossedDailyGoal: !wasActiveToday && nowActiveToday,
  };
}

export function recordPorboCompleted(
  prev: ListeningStreakState,
  storyId: string,
  porboId: string,
  now: Date = new Date()
): { next: ListeningStreakState; isNewlyCompleted: boolean } {
  const key = `${storyId}::${porboId}`;
  const todayKey = getLocalDateKey(now);
  const isNewlyCompleted = !prev.completedPorboKeys.includes(key);

  const nextCompletedKeys = isNewlyCompleted
    ? [...prev.completedPorboKeys, key].slice(-1000)
    : prev.completedPorboKeys;

  const nextActiveDates = Array.from(
    new Set([...prev.activeDates, todayKey])
  )
    .sort()
    .slice(-366);

  const { currentStreak, longestStreak } = computeStreaksFromDates(
    nextActiveDates,
    now
  );

  const next: ListeningStreakState = {
    currentStreak,
    longestStreak: Math.max(prev.longestStreak, longestStreak),
    activeDates: nextActiveDates,
    dailySeconds: prev.dailySeconds,
    completedPorboKeys: nextCompletedKeys,
    updatedAt: now.getTime(),
  };

  saveListeningStreak(next);
  return { next, isNewlyCompleted };
}

export function mergeListeningStreaks(
  local: ListeningStreakState,
  remote: Partial<ListeningStreakState> | null | undefined
): ListeningStreakState {
  if (!remote) return local;

  const mergedDailySeconds: Record<string, number> = { ...local.dailySeconds };
  if (remote.dailySeconds && typeof remote.dailySeconds === 'object') {
    for (const [k, v] of Object.entries(remote.dailySeconds)) {
      if (DATE_KEY_PATTERN.test(k) && typeof v === 'number' && Number.isFinite(v)) {
        mergedDailySeconds[k] = Math.max(mergedDailySeconds[k] ?? 0, Math.round(v));
      }
    }
  }

  const mergedActiveDates = Array.from(
    new Set([
      ...local.activeDates,
      ...(Array.isArray(remote.activeDates) ? remote.activeDates : []),
    ])
  );

  const mergedCompleted = Array.from(
    new Set([
      ...local.completedPorboKeys,
      ...(Array.isArray(remote.completedPorboKeys) ? remote.completedPorboKeys : []),
    ])
  );

  return normalizeListeningStreak({
    activeDates: mergedActiveDates,
    dailySeconds: mergedDailySeconds,
    completedPorboKeys: mergedCompleted,
    longestStreak: Math.max(
      local.longestStreak,
      typeof remote.longestStreak === 'number' ? remote.longestStreak : 0
    ),
    updatedAt: Math.max(local.updatedAt, Date.now()),
  });
}
