import type {
  BookmarkItem,
  CustomPorboAudioOverride,
  ReaderSettings,
  ReadingProgress,
} from '../types/story';

const KEYS = {
  PROGRESS: 'puthighor_progress_v1',
  BOOKMARKS: 'puthighor_bookmarks_v1',
  SETTINGS: 'puthighor_settings_v1',
  MY_SHELF: 'puthighor_my_shelf_v1',
  CUSTOM_AUDIO: 'puthighor_custom_audio_v1',
} as const;

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'warm',
  fontScale: 1,
  autoFlip: true,
  playbackRate: 1,
  volume: 0.85,
  flipSoundEnabled: true,
  neuralVoice: 'bn-BD-PradeepNeural',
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
