import type {
  AudioSegment,
  BengaliNeuralVoice,
  BengaliTtsVoice,
  BookPage,
  Porbo,
  SegmentMood,
  SleepTimerMode,
} from '../types/story';
import { recalculatePageTimestampsForDuration } from '../lib/storyRepository';
import {
  AUDIO_STREAM_HEADER,
  AUDIO_STREAM_HEADER_VALUE,
  createStreamNonce,
  formatCodeToMime,
  transformAudioStreamChunk,
} from '../lib/audioStreamProtection';
import {
  resolveSegmentVoice,
  resolveSentenceProsody,
} from '../utils/storyProsody';

export type { SleepTimerMode };

export interface SleepTimerSnapshot {
  mode: SleepTimerMode;
  remainingSec: number | null;
  isFadingOut: boolean;
}

const SLEEP_FADE_DURATION_SEC = 8;
const SLEEP_TIMER_PRESET_SECONDS: Record<
  Exclude<SleepTimerMode, 'off' | 'end-of-porbo'>,
  number
> = {
  '10m': 10 * 60,
  '20m': 20 * 60,
  '30m': 30 * 60,
};

function hardenAudioElement(el: HTMLAudioElement): void {
  el.preload = 'auto';
  const extended = el as HTMLAudioElement & {
    controlsList?: DOMTokenList;
    disableRemotePlayback?: boolean;
  };
  try {
    extended.controlsList?.add('nodownload', 'noplaybackrate');
  } catch {
    // Ignore unsupported browsers
  }
  try {
    extended.disableRemotePlayback = true;
  } catch {
    // Ignore unsupported browsers
  }
}

export type NarrationMode =
  | 'audio'
  | 'bengali-neural'
  | 'browser-tts'
  | 'unavailable';

export type AudioEngineBadge =
  | 'hd-neural'
  | 'custom-mp3'
  | 'browser-fallback';

export interface VoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  isBengali: boolean;
  localService: boolean;
}

export interface AudioSyncSnapshot {
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  playbackRate: 0.75 | 1 | 1.25 | 1.5;
  volume: number;
  mode: NarrationMode;
  /** Live audio engine status for the player badge */
  engineBadge: AudioEngineBadge;
  /** Exact upstream error detail if /api/bengali-tts failed and fell back */
  backendError: string | null;
  activePageIndex: number;
  activeSegmentId: string | null;
  activeMood: SegmentMood | 'question';
  /** 0..1 progress inside the currently active sentence for word-by-word karaoke highlighting */
  activeSegmentProgress: number;
  isEnded: boolean;
  audioError: string | null;
  /** Selected free Male Bengali storytelling neural voice */
  neuralVoice: BengaliNeuralVoice;
  /** Strict Bengali-only browser voices (populated after voiceschanged) */
  availableVoices: VoiceOption[];
  selectedVoiceURI: string | null;
  activeVoiceName: string | null;
  /** Active bedtime sleep timer state */
  sleepTimer: SleepTimerSnapshot;
}

interface FlattenedSegment {
  index: number;
  pageIndex: number;
  sentenceIndex: number;
  segment: AudioSegment;
}

interface ExactTimingEntry {
  flatIndex: number;
  pageIndex: number;
  start: number;
  end: number;
}

/**
 * O(log N) binary search resolving `audio.currentTime` strictly against sorted
 * `{ start, end }` sentence timing windows.
 *
 * - Before first start: returns index 0, progress 0.
 * - Inside `[start, end]`: returns exact matching sentence + linear progress in [0, 1].
 * - Inside an inter-chunk gap `(entry[i].end, entry[i+1].start)`: holds cleanly on
 *   sentence `i` (progress = 1) until `t >= entry[i+1].start`.
 * - At an exact shared boundary `entry[i].end === entry[i+1].start === t`: advances
 *   immediately to `i + 1` (progress = 0).
 */
export function findSentenceIndexByTime(
  timings: ReadonlyArray<{ start: number; end: number }>,
  t: number
): { index: number; progress: number } {
  const len = timings.length;
  if (len === 0) return { index: 0, progress: 0 };
  if (t <= timings[0].start) return { index: 0, progress: 0 };

  const lastIdx = len - 1;
  if (t >= timings[lastIdx].end) {
    return { index: lastIdx, progress: 1 };
  }

  // Binary search for the rightmost index with timings[mid].start <= t
  let lo = 0;
  let hi = lastIdx;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (timings[mid].start <= t) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  const matched = timings[lo];
  if (t >= matched.end) {
    return { index: lo, progress: 1 };
  }

  const span = Math.max(0.05, matched.end - matched.start);
  const progress = Math.max(0, Math.min(1, (t - matched.start) / span));
  return { index: lo, progress };
}

interface NeuralPageSegmentTiming {
  id: string;
  startSec: number;
  endSec: number;
  mood?: SegmentMood | 'question';
  pauseAfterMs?: number;
}

interface NeuralPageWordTiming {
  segmentId: string;
  text: string;
  startSec: number;
  endSec: number;
}

interface NeuralPageAudioResult {
  audioUrl: string;
  voice: BengaliNeuralVoice;
  engine: 'edge-neural';
  durationSec: number;
  segmentTimings: NeuralPageSegmentTiming[];
  wordTimings: NeuralPageWordTiming[];
}

type SyncListener = (snapshot: AudioSyncSnapshot) => void;

export interface AudioSyncCallbacks {
  onPageCrossed?: (newPageIndex: number) => void;
  onPorboEnded?: (info?: { stoppedBySleepTimer?: boolean }) => void;
  onSleepTimerExpired?: () => void;
}

export const NO_BENGALI_VOICE_MESSAGE =
  'এই মুহূর্তে এই পর্বের অডিও চালু করা যাচ্ছে না। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।';

function isStrictBengaliVoice(v: SpeechSynthesisVoice): boolean {
  const lang = (v.lang || '').toLowerCase().trim();
  const name = (v.name || '').toLowerCase();
  if (lang === 'bn' || lang.startsWith('bn-') || lang.startsWith('bn_')) {
    return true;
  }
  return (
    name.includes('bangla') ||
    name.includes('bengali') ||
    name.includes('বাংলা') ||
    name.includes('pradeep') ||
    name.includes('bashkar') ||
    name.includes('nabanita') ||
    name.includes('tanishaa')
  );
}

function scoreBengaliVoice(v: SpeechSynthesisVoice): number {
  if (!isStrictBengaliVoice(v)) return -1;
  const lang = v.lang.toLowerCase();
  const name = v.name.toLowerCase();
  let score = 500;

  if (lang === 'bn-bd' || lang === 'bn_bd') score += 500;
  else if (lang === 'bn-in' || lang === 'bn_in') score += 380;

  if (name.includes('pradeep')) score += 260;
  if (name.includes('bashkar')) score += 220;
  if (name.includes('male')) score += 140;
  if (name.includes('natural') || name.includes('online')) score += 80;
  if (name.includes('microsoft')) score += 45;
  return score;
}

/**
 * Clean, Direct-Playback Bengali Audio Storybook Synchronization Engine.
 *
 * Plays HD 96kbps MP3 audio directly through standard HTML5 `<audio>` elements
 * with ZERO Web Audio EQ, compressor, pitch warping, or noise distortion:
 * 1. Pre-recorded Porbo/Page MP3/WAV (`porbo.audioUrl` / `page.audioUrl`).
 * 2. Default Free HD Male Bengali Neural TTS (`/api/bengali-tts` via `msedge-tts`):
 *    - `bn-BD-PradeepNeural` (Default Bangladeshi Male)
 *    - `bn-IN-BashkarNeural` (Optional Literary Bengali Male)
 * 3. Strict Bengali-only Browser `speechSynthesis` fallback ONLY if `/api/bengali-tts` fails,
 *    with exact backend error reporting for instant diagnostics.
 */
export class AudioSyncController {
  private bookId: string | null = null;
  private porbo: Porbo | null = null;
  private flatSegments: FlattenedSegment[] = [];
  private hasExactSentenceTimings = false;
  private exactTimings: ExactTimingEntry[] = [];
  private listeners = new Set<SyncListener>();
  private callbacks: AudioSyncCallbacks;

  private porboAudioEl: HTMLAudioElement | null = null;
  private pageAudioEl: HTMLAudioElement | null = null;
  private porboBlobUrl: string | null = null;
  private pageBlobUrl: string | null = null;
  private pageAudioSourceKey: string | null = null;
  private porboFetchAbort: AbortController | null = null;
  private porboAudioLoadPromise: Promise<boolean> | null = null;
  private porboLoadToken = 0;
  private isProtectedLocked = false;

  private neuralPageCache = new Map<string, NeuralPageAudioResult>();
  private neuralPageInFlight = new Map<
    string,
    Promise<{ data: NeuralPageAudioResult | null; error?: string }>
  >();

  private playSessionId = 0;
  private rafId: number | null = null;
  private pauseTimeoutId: number | null = null;

  private activeDriver:
    | 'none'
    | 'porbo-mp3'
    | 'page-mp3'
    | 'bengali-neural'
    | 'browser-tts'
    | 'unavailable' = 'none';

  private isPlaying = false;
  private isBuffering = false;
  private currentTime = 0;
  private duration = 0;
  private playbackRate: 0.75 | 1 | 1.25 | 1.5 = 1;
  private volume = 0.85;
  private isEnded = false;
  private audioError: string | null = null;
  private backendError: string | null = null;

  private activeFlatIndex = 0;
  private activeSegmentProgress = 0;
  private activeMood: SegmentMood | 'question' = 'narration';
  private lastEmittedPageIndex = 0;
  /** Target page explicitly chosen by manual navigation until audio settles on it */
  private manualTargetPageIndex: number | null = null;
  private manualSeekSettleUntilMs = 0;

  private neuralVoice: BengaliNeuralVoice = 'bn-BD-PradeepNeural';
  private dualVoiceDialogue = true;

  private bengaliBrowserVoices: SpeechSynthesisVoice[] = [];
  private availableVoices: VoiceOption[] = [];
  private preferredVoiceURI: string | null = null;
  private voicesLoaded = false;

  private sentenceStartPerfMs = 0;
  private sentenceEstDurationMs = 3000;
  private hasBoundaryEvents = false;
  private boundaryTargetProgress = 0;

  // Bedtime Sleep Timer state (never mutates `this.volume`, keeping user preference intact)
  private sleepTimerMode: SleepTimerMode = 'off';
  private sleepTimerRemainingSec: number | null = null;
  private sleepTimerIntervalId: number | null = null;
  private sleepTimerLastTickMs: number | null = null;
  private sleepFadeMultiplier = 1;
  private lastEmittedSleepTimerSec: number | null = null;

  constructor(callbacks: AudioSyncCallbacks = {}) {
    this.callbacks = callbacks;
    if (typeof Audio !== 'undefined') {
      this.pageAudioEl = new Audio();
      hardenAudioElement(this.pageAudioEl);
    }
    this.refreshBengaliVoices();
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this.handleBeforeUnload);
      if ('speechSynthesis' in window) {
        window.speechSynthesis.addEventListener?.(
          'voiceschanged',
          this.handleVoicesChanged
        );
      }
    }
  }

  private handleBeforeUnload = () => {
    this.revokePorboBlobUrl();
    this.revokePageBlobUrl();
  };

  private revokePorboBlobUrl(): void {
    if (this.porboBlobUrl) {
      try {
        URL.revokeObjectURL(this.porboBlobUrl);
      } catch {
        // Ignore
      }
      this.porboBlobUrl = null;
    }
  }

  private revokePageBlobUrl(): void {
    if (this.pageBlobUrl) {
      try {
        URL.revokeObjectURL(this.pageBlobUrl);
      } catch {
        // Ignore
      }
      this.pageBlobUrl = null;
    }
    this.pageAudioSourceKey = null;
  }

  /**
   * Immediately halts playback and purges ephemeral audio blob URLs when
   * inspection/DevTools lockdown activates.
   */
  public lockdownForProtection(): void {
    this.isProtectedLocked = true;
    this.pause();
    this.porboLoadToken += 1;
    if (this.porboFetchAbort) {
      this.porboFetchAbort.abort();
      this.porboFetchAbort = null;
    }
    this.porboAudioLoadPromise = null;
    if (this.porboAudioEl) {
      this.porboAudioEl.pause();
      this.porboAudioEl.removeAttribute('src');
      this.porboAudioEl.load();
    }
    this.revokePorboBlobUrl();
    if (this.pageAudioEl) {
      this.pageAudioEl.pause();
      this.pageAudioEl.removeAttribute('src');
      this.pageAudioEl.load();
    }
    this.revokePageBlobUrl();
    this.emit();
  }

  /**
   * Restores audio playback capability after DevTools lockdown is cleared.
   * The next play() call transparently fetches a fresh protected stream.
   */
  public unlockFromProtection(): void {
    if (!this.isProtectedLocked) return;
    this.isProtectedLocked = false;
    this.audioError = null;
    this.emit();
  }

  private handleVoicesChanged = () => {
    this.voicesLoaded = true;
    this.refreshBengaliVoices();
    this.emit();
  };

  private refreshBengaliVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.bengaliBrowserVoices = [];
      this.availableVoices = [];
      return;
    }

    const voices = window.speechSynthesis.getVoices() ?? [];
    if (voices.length > 0) {
      this.voicesLoaded = true;
    }

    const bengaliOnly = voices
      .filter(isStrictBengaliVoice)
      .sort((a, b) => scoreBengaliVoice(b) - scoreBengaliVoice(a));

    this.bengaliBrowserVoices = bengaliOnly;
    this.availableVoices = bengaliOnly.map((v) => ({
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
      isBengali: true,
      localService: v.localService,
    }));
  }

  private async waitForBengaliVoicesReady(timeoutMs = 1100): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.refreshBengaliVoices();
    if (this.bengaliBrowserVoices.length > 0 || this.voicesLoaded) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.speechSynthesis.removeEventListener?.('voiceschanged', onChanged);
        this.refreshBengaliVoices();
        resolve();
      };
      const onChanged = () => {
        this.voicesLoaded = true;
        done();
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', onChanged);
      window.setTimeout(done, timeoutMs);
    });
  }

  private resolveStrictBengaliBrowserVoice(
    targetVoice?: BengaliTtsVoice
  ): SpeechSynthesisVoice | null {
    this.refreshBengaliVoices();
    if (this.bengaliBrowserVoices.length === 0) return null;

    if (this.preferredVoiceURI && !targetVoice) {
      const match = this.bengaliBrowserVoices.find(
        (v) => v.voiceURI === this.preferredVoiceURI
      );
      if (match) return match;
    }

    const effectiveTarget = targetVoice ?? this.neuralVoice;
    if (effectiveTarget === 'bn-BD-NabanitaNeural') {
      const femaleMatch = this.bengaliBrowserVoices.find((v) => {
        const n = v.name.toLowerCase();
        return (
          n.includes('nabanita') ||
          n.includes('tanishaa') ||
          n.includes('female')
        );
      });
      if (femaleMatch) return femaleMatch;
    }

    const preferBashkar = effectiveTarget === 'bn-IN-BashkarNeural';
    const match = this.bengaliBrowserVoices.find((v) => {
      const n = v.name.toLowerCase();
      return preferBashkar
        ? n.includes('bashkar') || n.includes('pradeep') || n.includes('male')
        : n.includes('pradeep') || n.includes('bashkar') || n.includes('male');
    });

    return match ?? this.bengaliBrowserVoices[0] ?? null;
  }

  private hasPageLevelAudio(pageIndex: number): boolean {
    return Boolean(this.porbo?.pages[pageIndex]?.audioUrl);
  }

  private getMode(): NarrationMode {
    if (this.porbo?.audioUrl) return 'audio';
    const activeItem = this.flatSegments[this.activeFlatIndex];
    if (activeItem && this.hasPageLevelAudio(activeItem.pageIndex)) {
      return 'audio';
    }
    if (this.activeDriver === 'unavailable') return 'unavailable';
    if (this.activeDriver === 'browser-tts') return 'browser-tts';
    return 'bengali-neural';
  }

  private getEngineBadge(): AudioEngineBadge {
    const mode = this.getMode();
    if (mode === 'audio') return 'custom-mp3';
    if (mode === 'browser-tts' || mode === 'unavailable') {
      return 'browser-fallback';
    }
    return 'hd-neural';
  }

  private getActiveVoiceDisplayName(): string {
    if (this.activeDriver === 'browser-tts') {
      const v = this.resolveStrictBengaliBrowserVoice();
      if (v) return v.name;
    }
    return this.neuralVoice === 'bn-IN-BashkarNeural'
      ? 'গল্পকার: ভাস্কর - সাহিত্যিক পুরুষ কণ্ঠ'
      : 'গল্পকার: প্রদীপ - গভীর পুরুষ কণ্ঠ';
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setNeuralVoice(voice: BengaliNeuralVoice): void {
    if (this.neuralVoice === voice) return;
    this.neuralVoice = voice;
    if (
      this.isPlaying &&
      (this.activeDriver === 'bengali-neural' ||
        this.activeDriver === 'browser-tts')
    ) {
      this.play();
      return;
    }
    this.emit();
  }

  public setDualVoiceDialogue(enabled: boolean): void {
    if (this.dualVoiceDialogue === enabled) return;
    this.dualVoiceDialogue = enabled;
    if (
      this.isPlaying &&
      (this.activeDriver === 'bengali-neural' ||
        this.activeDriver === 'browser-tts')
    ) {
      this.play();
      return;
    }
    this.emit();
  }

  public setVoice(voiceURI: string | null): void {
    this.preferredVoiceURI = voiceURI;
    if (this.isPlaying && this.activeDriver === 'browser-tts') {
      const sessionId = ++this.playSessionId;
      this.clearTimers();
      this.cancelBrowserSpeech();
      void this.speakSentenceStrictBengali(this.activeFlatIndex, sessionId);
    }
    this.emit();
  }

  public loadPorbo(porbo: Porbo, initialTime = 0, bookId?: string): void {
    this.pause();
    this.cleanupPorboAudioEl();

    this.bookId = bookId ?? null;
    this.porbo = porbo;
    this.flatSegments = [];
    this.hasExactSentenceTimings = false;
    this.exactTimings = [];

    let idx = 0;
    const flatIndexByCoord = new Map<string, number>();
    porbo.pages.forEach((page, pageIndex) => {
      page.segments.forEach((segment, sentenceIndex) => {
        const flatIdx = idx++;
        this.flatSegments.push({
          index: flatIdx,
          pageIndex,
          sentenceIndex,
          segment: { ...segment },
        });
        flatIndexByCoord.set(`${pageIndex}:${sentenceIndex}`, flatIdx);
      });
    });

    // When explicit per-sentence timings exist (DeeVox exact sync), drive highlighting,
    // seeking, and page auto-turns strictly from `porbo.sentenceTimings`.
    if (Array.isArray(porbo.sentenceTimings) && porbo.sentenceTimings.length > 0) {
      const built: ExactTimingEntry[] = [];
      for (const timing of porbo.sentenceTimings) {
        const flatIdx = flatIndexByCoord.get(
          `${timing.pageIndex}:${timing.sentenceIndex}`
        );
        if (flatIdx === undefined) continue;
        if (
          !Number.isFinite(timing.start) ||
          !Number.isFinite(timing.end) ||
          timing.end <= timing.start
        ) {
          continue;
        }
        const entry: ExactTimingEntry = {
          flatIndex: flatIdx,
          pageIndex: timing.pageIndex,
          start: Math.max(0, timing.start),
          end: timing.end,
        };
        built.push(entry);
        // Keep flattened segment startTime/endTime in lockstep for seekToPage / seekToSegment
        this.flatSegments[flatIdx].segment.startTime = entry.start;
        this.flatSegments[flatIdx].segment.endTime = entry.end;
      }

      if (built.length > 0) {
        built.sort(
          (a, b) => a.start - b.start || a.flatIndex - b.flatIndex
        );
        this.exactTimings = built;
        this.hasExactSentenceTimings = true;
      }
    }

    const lastTimingEnd =
      this.exactTimings.length > 0
        ? this.exactTimings[this.exactTimings.length - 1].end
        : 0;
    const lastSegmentEnd =
      this.flatSegments.length > 0
        ? this.flatSegments[this.flatSegments.length - 1].segment.endTime
        : 0;
    const safeTotalDurationSec = Number.isFinite(porbo.totalDurationSec)
      ? porbo.totalDurationSec
      : 0;
    const safeLastSegmentEnd = Number.isFinite(lastSegmentEnd)
      ? lastSegmentEnd
      : 0;
    this.duration = Math.max(
      1,
      safeTotalDurationSec,
      lastTimingEnd,
      safeLastSegmentEnd
    );
    this.currentTime = Math.max(0, Math.min(this.duration, initialTime));
    this.isEnded = false;
    this.audioError = null;
    this.backendError = null;
    this.activeDriver = 'none';
    this.manualTargetPageIndex = null;
    this.manualSeekSettleUntilMs = 0;

    const resolved = this.resolveTime(this.currentTime);
    this.activeFlatIndex = resolved.flatIndex;
    this.activeSegmentProgress = resolved.progress;
    this.lastEmittedPageIndex = resolved.pageIndex;
    this.activeMood = resolved.segment
      ? resolveSentenceProsody(
          resolved.segment.text,
          resolved.segment.mood,
          this.neuralVoice
        ).mood
      : 'narration';

    if (porbo.audioUrl && typeof Audio !== 'undefined') {
      const audio = new Audio();
      hardenAudioElement(audio);
      audio.playbackRate = this.playbackRate;
      audio.volume = this.getEffectiveAudioVolume();

      audio.addEventListener('loadedmetadata', () => {
        if (this.porboAudioEl !== audio) return;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          const prevDuration = this.duration;
          this.duration = audio.duration;

          // For legacy episodes or manual MP3/WAV uploads without `sentenceTimings`,
          // calibrate per-page fallback windows against the real decoded audio duration.
          if (
            !this.hasExactSentenceTimings &&
            this.porbo &&
            Math.abs(audio.duration - prevDuration) > 0.25
          ) {
            const recalibrated = recalculatePageTimestampsForDuration(
              this.porbo.pages,
              audio.duration
            );
            recalibrated.forEach((pg, pageIndex) => {
              pg.segments.forEach((seg, sentenceIndex) => {
                const fi = flatIndexByCoord.get(`${pageIndex}:${sentenceIndex}`);
                if (fi !== undefined && this.flatSegments[fi]) {
                  this.flatSegments[fi].segment.startTime = seg.startTime;
                  this.flatSegments[fi].segment.endTime = seg.endTime;
                }
              });
            });

            // Keep currentTime aligned with the active page/segment after recalibration
            const activeFlat = this.flatSegments[this.activeFlatIndex];
            if (activeFlat) {
              const segSpan = Math.max(
                0,
                activeFlat.segment.endTime - activeFlat.segment.startTime
              );
              const safeNudge = segSpan > 0.08 ? Math.min(0.03, segSpan * 0.25) : 0;
              this.currentTime = Math.max(
                0,
                Math.min(
                  audio.duration - 0.05,
                  activeFlat.segment.startTime + safeNudge
                )
              );
            }
          }

          if (
            this.currentTime > 0 &&
            Math.abs(audio.currentTime - this.currentTime) > 0.05
          ) {
            audio.currentTime = Math.max(
              0,
              Math.min(audio.duration - 0.05, this.currentTime)
            );
          }

          const updated = this.resolveTime(this.currentTime);
          if (
            this.manualTargetPageIndex === null ||
            updated.pageIndex === this.manualTargetPageIndex
          ) {
            this.activeFlatIndex = updated.flatIndex;
            this.activeSegmentProgress = updated.progress;
          }
          this.emit();
        }
      });
      audio.addEventListener('seeked', () => {
        if (this.porboAudioEl !== audio) return;
        const seekedTime = audio.currentTime;
        const updated = this.resolveTime(seekedTime);
        // Never emit onPageCrossed from 'seeked': MP3 frame rounding (~26ms) can land
        // slightly before a page boundary and snap manual navigation back to the old page.
        if (this.manualTargetPageIndex !== null) {
          if (updated.pageIndex === this.manualTargetPageIndex) {
            this.currentTime = seekedTime;
            this.activeFlatIndex = updated.flatIndex;
            this.activeSegmentProgress = updated.progress;
            this.manualTargetPageIndex = null;
          }
        } else {
          this.currentTime = seekedTime;
          this.activeFlatIndex = updated.flatIndex;
          this.activeSegmentProgress = updated.progress;
        }
        this.emit();
      });
      audio.addEventListener('ended', () => {
        if (this.porboAudioEl !== audio) return;
        this.handlePlaybackEnded();
      });
      audio.addEventListener('error', () => {
        if (this.porboAudioEl !== audio || !audio.getAttribute('src')) return;
        this.audioError =
          'অডিও স্ট্রিমটি লোড করা যায়নি। দয়া করে পুনরায় চেষ্টা করুন।';
        this.emit();
      });
      this.porboAudioEl = audio;

      if (!this.isProtectedLocked) {
        const token = ++this.porboLoadToken;
        this.porboAudioLoadPromise = this.loadProtectedPorboAudio(
          audio,
          this.bookId,
          porbo.id,
          token
        );
      }
    }

    this.emit();
  }

  /**
   * Fetches XOR-obfuscated audio bytes from same-origin `POST /api/audio-stream`,
   * unmasks them in memory, and loads them into the private off-DOM `Audio`
   * instance via an ephemeral `blob:` URL (never exposing the raw storage URL).
   */
  private async loadProtectedPorboAudio(
    audio: HTMLAudioElement,
    bookId: string | null,
    porboId: string,
    loadToken: number
  ): Promise<boolean> {
    if (this.isProtectedLocked || !bookId) {
      if (!bookId) {
        this.audioError = 'অডিও স্ট্রিমের তথ্য পাওয়া যায়নি।';
        this.emit();
      }
      return false;
    }

    if (this.porboFetchAbort) {
      this.porboFetchAbort.abort();
    }
    const controller = new AbortController();
    this.porboFetchAbort = controller;

    try {
      const nonce = createStreamNonce();
      const response = await fetch('/api/audio-stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [AUDIO_STREAM_HEADER]: AUDIO_STREAM_HEADER_VALUE,
        },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ bookId, porboId, nonce }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Protected stream returned HTTP ${response.status}`);
      }

      const formatCode = response.headers.get('X-Stream-Format');
      const rawBuffer = await response.arrayBuffer();

      if (
        loadToken !== this.porboLoadToken ||
        this.porboAudioEl !== audio ||
        this.isProtectedLocked
      ) {
        return false;
      }

      const bytes = new Uint8Array(rawBuffer);
      transformAudioStreamChunk(bytes, nonce, 0, true);
      const mime = formatCodeToMime(formatCode);
      const blob = new Blob([bytes], { type: mime });

      this.revokePorboBlobUrl();
      const blobUrl = URL.createObjectURL(blob);
      this.porboBlobUrl = blobUrl;

      audio.src = blobUrl;
      audio.load();
      return true;
    } catch (err) {
      if (controller.signal.aborted) {
        return false;
      }
      if (loadToken === this.porboLoadToken && this.porboAudioEl === audio) {
        this.audioError =
          'সুরক্ষিত অডিও স্ট্রিম লোড করা যায়নি। দয়া করে পুনরায় চেষ্টা করুন।';
        this.emit();
      }
      console.warn('[AudioSyncController] Protected stream error:', err);
      return false;
    } finally {
      if (this.porboFetchAbort === controller) {
        this.porboFetchAbort = null;
      }
    }
  }

  private async startProtectedPorboPlayback(sessionId: number): Promise<void> {
    const audio = this.porboAudioEl;
    if (!audio || !this.porbo || this.isProtectedLocked) return;

    this.activeDriver = 'porbo-mp3';
    this.backendError = null;
    audio.playbackRate = this.playbackRate;
    audio.volume = this.getEffectiveAudioVolume();

    if (!this.porboBlobUrl) {
      if (!this.porboAudioLoadPromise) {
        const token = ++this.porboLoadToken;
        this.porboAudioLoadPromise = this.loadProtectedPorboAudio(
          audio,
          this.bookId,
          this.porbo.id,
          token
        );
      }
      this.isBuffering = true;
      this.emit();

      const loaded = await this.porboAudioLoadPromise;
      if (
        sessionId !== this.playSessionId ||
        !this.isPlaying ||
        this.isProtectedLocked ||
        this.porboAudioEl !== audio
      ) {
        return;
      }
      if (!loaded || !this.porboBlobUrl) {
        this.isBuffering = false;
        this.isPlaying = false;
        this.emit();
        return;
      }
    }

    if (audio.readyState < 1) {
      this.isBuffering = true;
      this.emit();
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          audio.removeEventListener('loadedmetadata', done);
          audio.removeEventListener('canplay', done);
          audio.removeEventListener('error', done);
          resolve();
        };
        audio.addEventListener('loadedmetadata', done, { once: true });
        audio.addEventListener('canplay', done, { once: true });
        audio.addEventListener('error', done, { once: true });
        window.setTimeout(done, 4000);
      });
      if (
        sessionId !== this.playSessionId ||
        !this.isPlaying ||
        this.isProtectedLocked ||
        this.porboAudioEl !== audio
      ) {
        return;
      }
    }

    audio.playbackRate = this.playbackRate;
    audio.volume = this.getEffectiveAudioVolume();
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      const target = Math.max(
        0,
        Math.min(audio.duration - 0.05, this.currentTime)
      );
      if (Math.abs(audio.currentTime - target) > 0.02) {
        audio.currentTime = target;
      }
    }

    this.isBuffering = audio.readyState < 2;
    this.emit();

    try {
      await audio.play();
      if (
        sessionId !== this.playSessionId ||
        !this.isPlaying ||
        this.isProtectedLocked
      ) {
        audio.pause();
        return;
      }
      this.isBuffering = false;
      this.startPorboAudioLoop(sessionId);
      this.emit();
    } catch {
      if (sessionId !== this.playSessionId) return;
      this.isBuffering = false;
      this.isPlaying = false;
      this.audioError =
        'অডিও চালু করতে আবার প্লে বাটনে ক্লিক করুন বা ইন্টারনেট সংযোগ যাচাই করুন।';
      this.emit();
    }
  }

  /**
   * Unlocks the plain HTMLAudioElement synchronously on user gesture for Safari/iOS/Chrome.
   */
  private unlockPageAudioElement(): void {
    if (!this.pageAudioEl) return;
    try {
      if (!this.pageAudioEl.src) {
        this.pageAudioEl.src =
          'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        const p = this.pageAudioEl.play();
        if (p) {
          void p
            .then(() => {
              this.pageAudioEl?.pause();
            })
            .catch(() => {});
        }
      }
    } catch {
      // Safe no-op
    }
  }

  public play(options?: { fromExplicitSeek?: boolean }): void {
    if (!this.porbo || this.flatSegments.length === 0) return;
    if (this.isProtectedLocked) {
      this.isPlaying = false;
      this.isBuffering = false;
      this.emit();
      return;
    }

    this.unlockPageAudioElement();

    if (
      !options?.fromExplicitSeek &&
      (this.isEnded || this.currentTime >= this.duration - 0.15)
    ) {
      this.currentTime = 0;
      this.activeFlatIndex = 0;
      this.activeSegmentProgress = 0;
      this.isEnded = false;
      this.manualTargetPageIndex = null;
      if (this.porboAudioEl && this.porboAudioEl.readyState >= 1) {
        this.porboAudioEl.currentTime = 0;
      }
    }

    this.isPlaying = true;
    this.audioError = null;
    if (
      this.sleepTimerMode === 'end-of-porbo' &&
      this.duration - this.currentTime > SLEEP_FADE_DURATION_SEC
    ) {
      this.sleepFadeMultiplier = 1;
      this.applyEffectiveVolume();
    }
    this.clearTimers();
    this.stopLoop();
    this.cancelBrowserSpeech();
    if (this.pageAudioEl) {
      this.pageAudioEl.pause();
      this.pageAudioEl.onended = null;
      this.pageAudioEl.onerror = null;
    }

    this.playSessionId += 1;
    const sessionId = this.playSessionId;

    // 1. Primary Mode: Protected off-DOM Audio playback of pre-recorded Porbo audio
    if (this.porboAudioEl && this.porbo.audioUrl) {
      void this.startProtectedPorboPlayback(sessionId);
      return;
    }

    // 1b. Page-level custom MP3/WAV
    const activeItem = this.flatSegments[this.activeFlatIndex];
    if (activeItem && this.hasPageLevelAudio(activeItem.pageIndex)) {
      this.activeDriver = 'page-mp3';
      this.backendError = null;
      void this.playCustomPageAudio(
        activeItem.pageIndex,
        activeItem.segment.id,
        sessionId
      );
      return;
    }

    // 2. Default Mode: Direct HTML5 <audio> playback of HD 96kbps Edge Neural Male MP3
    if (activeItem) {
      this.activeDriver = 'bengali-neural';
      void this.playPageWithNeuralTts(
        activeItem.pageIndex,
        activeItem.segment.id,
        sessionId
      );
      this.emit();
    }
  }

  public pause(): void {
    this.isPlaying = false;
    this.isBuffering = false;
    this.playSessionId += 1;
    this.clearTimers();
    this.stopLoop();

    if (this.porboAudioEl) {
      this.porboAudioEl.pause();
    }
    if (this.pageAudioEl) {
      this.pageAudioEl.pause();
      this.pageAudioEl.onended = null;
      this.pageAudioEl.onerror = null;
    }
    this.cancelBrowserSpeech();
    this.emit();
  }

  public togglePlay(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public seek(timeSec: number, autoPlay?: boolean): void {
    if (!this.porbo || this.flatSegments.length === 0) return;

    const clamped = Math.max(0, Math.min(this.duration, timeSec));
    this.currentTime = clamped;
    this.isEnded = clamped >= this.duration - 0.05;
    this.manualTargetPageIndex = null;
    this.manualSeekSettleUntilMs = 0;

    const resolved = this.resolveTime(clamped);
    this.activeFlatIndex = resolved.flatIndex;
    this.activeSegmentProgress = resolved.progress;
    if (resolved.pageIndex !== this.lastEmittedPageIndex) {
      this.lastEmittedPageIndex = resolved.pageIndex;
      this.callbacks.onPageCrossed?.(resolved.pageIndex);
    }

    if (this.porboAudioEl && this.porboAudioEl.readyState >= 1) {
      this.porboAudioEl.currentTime = clamped;
    }

    const shouldPlay =
      autoPlay === true || (autoPlay === undefined && this.isPlaying);
    if (shouldPlay) {
      this.play({ fromExplicitSeek: true });
      return;
    }

    this.pause();
    this.emit();
  }

  public skip(deltaSec: number): void {
    this.seek(this.currentTime + deltaSec);
  }

  public seekToSegment(segmentId: string, autoPlay = true): void {
    const match = this.flatSegments.find(
      (item) => item.segment.id === segmentId
    );
    if (!match) return;
    const segSpan = Math.max(
      0,
      match.segment.endTime - match.segment.startTime
    );
    const safeOffset = segSpan > 0.08 ? Math.min(0.03, segSpan * 0.25) : 0;
    const targetTime = Math.max(
      0,
      Math.min(Math.max(0, this.duration - 0.05), match.segment.startTime + safeOffset)
    );
    this.activeFlatIndex = match.index;
    this.activeSegmentProgress = 0;
    this.currentTime = targetTime;
    this.isEnded = false;
    this.manualTargetPageIndex = match.pageIndex;
    this.manualSeekSettleUntilMs = Date.now() + 900;
    if (match.pageIndex !== this.lastEmittedPageIndex) {
      this.lastEmittedPageIndex = match.pageIndex;
      this.callbacks.onPageCrossed?.(match.pageIndex);
    }

    if (this.porboAudioEl && this.porboAudioEl.readyState >= 1) {
      this.porboAudioEl.currentTime = targetTime;
    }

    if (autoPlay || this.isPlaying) {
      this.play({ fromExplicitSeek: true });
    } else {
      this.emit();
    }
  }

  public seekToPage(pageIndex: number, keepPlayingState = true): void {
    if (!this.porbo) return;
    const clampedPage = Math.max(
      0,
      Math.min(this.porbo.pages.length - 1, pageIndex)
    );

    // Always lock controller's current page to the user's explicit selection so
    // stale audio ticks or seeked events can never snap the reader back.
    this.lastEmittedPageIndex = clampedPage;
    this.manualTargetPageIndex = clampedPage;
    this.manualSeekSettleUntilMs = Date.now() + 1000;
    this.isEnded = false;

    const match = this.flatSegments.find(
      (item) => item.pageIndex === clampedPage
    );
    if (!match) {
      // Visual-only / segmentless page: stop old page's playback cleanly without bouncing back
      if (this.isPlaying) {
        this.pause();
      } else {
        this.emit();
      }
      return;
    }

    // If exact DeeVox timings exist, verify this page actually has a timing window
    const exactMatch = this.hasExactSentenceTimings
      ? this.exactTimings.find((entry) => entry.pageIndex === clampedPage)
      : undefined;

    if (this.hasExactSentenceTimings && !exactMatch && this.porboAudioEl) {
      this.activeFlatIndex = match.index;
      this.activeSegmentProgress = 0;
      if (this.isPlaying) {
        this.pause();
      } else {
        this.emit();
      }
      return;
    }

    const startSec = exactMatch ? exactMatch.start : match.segment.startTime;
    const endSec = exactMatch ? exactMatch.end : match.segment.endTime;
    const segSpan = Math.max(0, endSec - startSec);
    // Nudge +30ms inside the target page window (> 1 MP3 frame ~26ms) so browser
    // audio frame decoding never lands 1-25ms before the boundary on the previous page.
    const safeOffset = segSpan > 0.08 ? Math.min(0.03, segSpan * 0.25) : 0;
    const maxAudioTime =
      this.porboAudioEl &&
      Number.isFinite(this.porboAudioEl.duration) &&
      this.porboAudioEl.duration > 0
        ? Math.max(0, this.porboAudioEl.duration - 0.05)
        : Math.max(0, this.duration - 0.05);
    const targetTime = Math.max(
      0,
      Math.min(maxAudioTime, startSec + safeOffset)
    );

    this.activeFlatIndex = exactMatch ? exactMatch.flatIndex : match.index;
    this.activeSegmentProgress = 0;
    this.currentTime = targetTime;

    if (this.porboAudioEl && this.porboAudioEl.readyState >= 1) {
      this.porboAudioEl.currentTime = targetTime;
    }

    if (keepPlayingState && this.isPlaying) {
      this.play({ fromExplicitSeek: true });
    } else {
      this.emit();
    }
  }

  public setPlaybackRate(rate: 0.75 | 1 | 1.25 | 1.5): void {
    this.playbackRate = rate;
    if (this.porboAudioEl) {
      this.porboAudioEl.playbackRate = rate;
    }
    if (this.pageAudioEl) {
      this.pageAudioEl.playbackRate = rate;
    }
    if (this.isPlaying && this.activeDriver === 'browser-tts') {
      const sessionId = ++this.playSessionId;
      this.clearTimers();
      this.cancelBrowserSpeech();
      void this.speakSentenceStrictBengali(this.activeFlatIndex, sessionId);
    }
    this.emit();
  }

  private getEffectiveAudioVolume(): number {
    return Math.max(0, Math.min(1, this.volume * this.sleepFadeMultiplier));
  }

  private applyEffectiveVolume(): void {
    const effective = this.getEffectiveAudioVolume();
    if (this.porboAudioEl) {
      this.porboAudioEl.volume = effective;
    }
    if (this.pageAudioEl) {
      this.pageAudioEl.volume = effective;
    }
  }

  private stopSleepTimerInterval(): void {
    if (this.sleepTimerIntervalId !== null) {
      window.clearInterval(this.sleepTimerIntervalId);
      this.sleepTimerIntervalId = null;
    }
    this.sleepTimerLastTickMs = null;
  }

  public setSleepTimer(mode: SleepTimerMode): void {
    this.stopSleepTimerInterval();
    this.sleepTimerMode = mode;
    this.sleepFadeMultiplier = 1;
    this.lastEmittedSleepTimerSec = null;

    if (mode === 'off') {
      this.sleepTimerRemainingSec = null;
      this.applyEffectiveVolume();
      this.emit();
      return;
    }

    if (mode === 'end-of-porbo') {
      this.sleepTimerRemainingSec = null;
      this.applyEffectiveVolume();
      this.emit();
      return;
    }

    const totalSec = SLEEP_TIMER_PRESET_SECONDS[mode];
    this.sleepTimerRemainingSec = totalSec;
    this.lastEmittedSleepTimerSec = totalSec;
    this.sleepTimerLastTickMs = Date.now();
    this.applyEffectiveVolume();

    if (typeof window !== 'undefined') {
      this.sleepTimerIntervalId = window.setInterval(() => {
        this.tickSleepTimer();
      }, 100);
    }

    this.emit();
  }

  private tickSleepTimer(): void {
    if (
      this.sleepTimerMode === 'off' ||
      this.sleepTimerMode === 'end-of-porbo' ||
      this.sleepTimerRemainingSec === null
    ) {
      this.stopSleepTimerInterval();
      return;
    }

    const now = Date.now();
    const prevMs = this.sleepTimerLastTickMs ?? now;
    this.sleepTimerLastTickMs = now;
    const elapsedSec = Math.max(0, (now - prevMs) / 1000);
    const nextRemaining = Math.max(0, this.sleepTimerRemainingSec - elapsedSec);
    this.sleepTimerRemainingSec = nextRemaining;

    if (nextRemaining <= 0) {
      this.completeSleepTimerFadeAndPause();
      return;
    }

    if (nextRemaining <= SLEEP_FADE_DURATION_SEC) {
      // Smooth ease-out volume ramp from 1 -> 0 over the final 8 seconds
      const linear = nextRemaining / SLEEP_FADE_DURATION_SEC;
      this.sleepFadeMultiplier = Math.max(0, Math.min(1, linear * linear));
      this.applyEffectiveVolume();
    } else if (this.sleepFadeMultiplier !== 1) {
      this.sleepFadeMultiplier = 1;
      this.applyEffectiveVolume();
    }

    const wholeSec = Math.ceil(nextRemaining);
    if (wholeSec !== this.lastEmittedSleepTimerSec) {
      this.lastEmittedSleepTimerSec = wholeSec;
      this.emit();
    }
  }

  private updateEndOfPorboFade(): void {
    if (this.sleepTimerMode !== 'end-of-porbo' || !this.isPlaying) return;
    const remainingInPorbo = Math.max(0, this.duration - this.currentTime);
    if (
      this.duration > SLEEP_FADE_DURATION_SEC + 2 &&
      remainingInPorbo <= SLEEP_FADE_DURATION_SEC
    ) {
      const linear = remainingInPorbo / SLEEP_FADE_DURATION_SEC;
      this.sleepFadeMultiplier = Math.max(0, Math.min(1, linear * linear));
      this.applyEffectiveVolume();
    } else if (this.sleepFadeMultiplier !== 1) {
      this.sleepFadeMultiplier = 1;
      this.applyEffectiveVolume();
    }
  }

  private completeSleepTimerFadeAndPause(): void {
    this.stopSleepTimerInterval();
    this.sleepFadeMultiplier = 0;
    this.applyEffectiveVolume();

    // Pause active audio cleanly
    this.pause();

    // Clear timer and immediately restore user's original volume for next playback
    this.sleepTimerMode = 'off';
    this.sleepTimerRemainingSec = null;
    this.lastEmittedSleepTimerSec = null;
    this.sleepFadeMultiplier = 1;
    this.applyEffectiveVolume();
    this.emit();
    this.callbacks.onSleepTimerExpired?.();
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.applyEffectiveVolume();
    if (this.isPlaying && this.activeDriver === 'browser-tts') {
      const sessionId = ++this.playSessionId;
      this.clearTimers();
      this.cancelBrowserSpeech();
      void this.speakSentenceStrictBengali(this.activeFlatIndex, sessionId);
    }
    this.emit();
  }

  public getSnapshot(): AudioSyncSnapshot {
    const activeItem = this.flatSegments[this.activeFlatIndex] ?? null;
    const isFadingOut =
      (this.sleepTimerRemainingSec !== null &&
        this.sleepTimerRemainingSec <= SLEEP_FADE_DURATION_SEC &&
        this.sleepTimerRemainingSec > 0) ||
      (this.sleepTimerMode === 'end-of-porbo' &&
        this.isPlaying &&
        this.sleepFadeMultiplier < 0.99);
    return {
      isPlaying: this.isPlaying,
      isBuffering: this.isBuffering,
      currentTime: this.currentTime,
      duration: this.duration,
      playbackRate: this.playbackRate,
      volume: this.volume,
      mode: this.getMode(),
      engineBadge: this.getEngineBadge(),
      backendError: this.backendError,
      activePageIndex: activeItem?.pageIndex ?? 0,
      activeSegmentId: activeItem?.segment.id ?? null,
      activeMood: this.activeMood,
      activeSegmentProgress: this.activeSegmentProgress,
      isEnded: this.isEnded,
      audioError: this.audioError,
      neuralVoice: this.neuralVoice,
      availableVoices: this.availableVoices,
      selectedVoiceURI: this.preferredVoiceURI,
      activeVoiceName: this.getActiveVoiceDisplayName(),
      sleepTimer: {
        mode: this.sleepTimerMode,
        remainingSec:
          this.sleepTimerRemainingSec !== null
            ? Math.ceil(this.sleepTimerRemainingSec)
            : null,
        isFadingOut,
      },
    };
  }

  private buildNeuralPageCacheKey(
    pageId: string,
    voice: BengaliNeuralVoice,
    dualVoiceDialogue: boolean
  ): string {
    return `${pageId}::${voice}::${dualVoiceDialogue ? 'dual' : 'single'}`;
  }

  private async fetchNeuralPageAudio(
    page: BookPage,
    voice: BengaliNeuralVoice,
    dualVoiceDialogue: boolean = this.dualVoiceDialogue
  ): Promise<{ data: NeuralPageAudioResult | null; error?: string }> {
    const cacheKey = this.buildNeuralPageCacheKey(
      page.id,
      voice,
      dualVoiceDialogue
    );
    const cached = this.neuralPageCache.get(cacheKey);
    if (cached) return { data: cached };

    const existing = this.neuralPageInFlight.get(cacheKey);
    if (existing) return existing;

    const promise = (async () => {
      try {
        const res = await fetch('/api/bengali-tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            voice,
            segments: page.segments.map((s) => ({
              id: s.id,
              text: s.text,
              mood: s.mood,
              voice: resolveSegmentVoice(s, voice, dualVoiceDialogue),
            })),
          }),
        });
        if (!res.ok) {
          let errMsg = `HTTP ${res.status}`;
          try {
            const errJson = (await res.json()) as {
              error?: string;
              details?: string;
            };
            errMsg = errJson.details || errJson.error || errMsg;
          } catch {
            // Keep HTTP status message
          }
          console.warn('[/api/bengali-tts] Fallback activated:', errMsg);
          return { data: null, error: errMsg };
        }
        const data = (await res.json()) as NeuralPageAudioResult;
        if (!data?.audioUrl || !Array.isArray(data.segmentTimings)) {
          const msg = 'Invalid response format from /api/bengali-tts';
          console.warn('[/api/bengali-tts] Fallback activated:', msg);
          return { data: null, error: msg };
        }
        this.neuralPageCache.set(cacheKey, data);
        return { data };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Network error calling /api/bengali-tts';
        console.warn('[/api/bengali-tts] Fallback activated:', msg);
        return { data: null, error: msg };
      } finally {
        this.neuralPageInFlight.delete(cacheKey);
      }
    })();

    this.neuralPageInFlight.set(cacheKey, promise);
    return promise;
  }

  /**
   * Plays a page cleanly and directly through a standard `<audio>` element using
   * HD 96kbps Microsoft Edge Neural MP3 (with multi-voice dialogue routing) +
   * exact WordBoundary timestamps.
   */
  private async playPageWithNeuralTts(
    pageIndex: number,
    startSegmentId: string | null,
    sessionId: number
  ): Promise<void> {
    if (!this.porbo || sessionId !== this.playSessionId || !this.isPlaying) {
      return;
    }

    const page = this.porbo.pages[pageIndex];
    if (!page || page.segments.length === 0) {
      this.handlePlaybackEnded();
      return;
    }

    if (pageIndex !== this.lastEmittedPageIndex) {
      this.lastEmittedPageIndex = pageIndex;
      this.callbacks.onPageCrossed?.(pageIndex);
    }

    const voice = this.neuralVoice;
    const dualVoice = this.dualVoiceDialogue;
    const cacheKey = this.buildNeuralPageCacheKey(page.id, voice, dualVoice);
    const firstFlat =
      this.flatSegments.find(
        (f) =>
          f.pageIndex === pageIndex &&
          (!startSegmentId || f.segment.id === startSegmentId)
      ) ?? this.flatSegments.find((f) => f.pageIndex === pageIndex);

    if (firstFlat) {
      this.activeFlatIndex = firstFlat.index;
      this.activeSegmentProgress = 0;
      this.currentTime = firstFlat.segment.startTime;
      const firstVoice = resolveSegmentVoice(
        firstFlat.segment,
        voice,
        dualVoice
      );
      this.activeMood = resolveSentenceProsody(
        firstFlat.segment.text,
        firstFlat.segment.mood,
        firstVoice
      ).mood;
    }

    this.isBuffering = !this.neuralPageCache.has(cacheKey);
    this.audioError = null;
    this.emit();

    const { data: neuralData, error: fetchError } =
      await this.fetchNeuralPageAudio(page, voice, dualVoice);

    if (sessionId !== this.playSessionId || !this.isPlaying) return;
    this.isBuffering = false;

    if (!neuralData || !this.pageAudioEl) {
      this.backendError = fetchError ? 'audio-unavailable' : null;
      await this.startStrictBengaliBrowserFallback(
        this.activeFlatIndex,
        sessionId
      );
      return;
    }

    this.backendError = null;
    const timings = neuralData.segmentTimings;
    const startTiming =
      (startSegmentId
        ? timings.find((t) => t.id === startSegmentId)
        : timings[0]) ?? timings[0];

    const audio = this.pageAudioEl;
    audio.pause();
    audio.onended = null;
    audio.onerror = null;

    const fullAudioUrl = new URL(
      neuralData.audioUrl,
      window.location.origin
    ).href;
    if (this.pageAudioSourceKey !== fullAudioUrl || !this.pageBlobUrl) {
      try {
        const audioResp = await fetch(fullAudioUrl, {
          headers: {
            [AUDIO_STREAM_HEADER]: AUDIO_STREAM_HEADER_VALUE,
          },
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!audioResp.ok) {
          throw new Error(`HTTP ${audioResp.status}`);
        }
        const audioBytes = await audioResp.arrayBuffer();
        if (
          sessionId !== this.playSessionId ||
          !this.isPlaying ||
          this.isProtectedLocked
        ) {
          return;
        }
        this.revokePageBlobUrl();
        const blobUrl = URL.createObjectURL(
          new Blob([audioBytes], { type: 'audio/mpeg' })
        );
        this.pageBlobUrl = blobUrl;
        this.pageAudioSourceKey = fullAudioUrl;
        audio.src = blobUrl;
      } catch (err) {
        if (sessionId !== this.playSessionId || !this.isPlaying) return;
        this.backendError =
          err instanceof Error ? err.message : 'Neural stream load failed';
        await this.startStrictBengaliBrowserFallback(
          this.activeFlatIndex,
          sessionId
        );
        return;
      }
    }
    audio.volume = this.getEffectiveAudioVolume();
    audio.playbackRate = this.playbackRate;

    const seekStart = () => {
      const targetSec = Math.max(0, startTiming?.startSec ?? 0);
      if (
        targetSec > 0.02 &&
        Number.isFinite(audio.duration) &&
        audio.duration > 0
      ) {
        audio.currentTime = Math.min(
          Math.max(0, audio.duration - 0.15),
          targetSec
        );
      } else {
        audio.currentTime = 0;
      }
    };

    if (audio.readyState >= 1) {
      seekStart();
    } else {
      audio.addEventListener('loadedmetadata', seekStart, { once: true });
    }

    const nextPage = this.porbo.pages[pageIndex + 1];
    let prefetchedNext = false;

    audio.onended = () => {
      if (sessionId !== this.playSessionId || !this.isPlaying || !this.porbo) {
        return;
      }
      this.stopLoop();
      const lastSeg = page.segments[page.segments.length - 1];
      const lastFlat = this.flatSegments.find(
        (f) => f.segment.id === lastSeg.id
      );
      if (lastFlat) {
        this.activeFlatIndex = lastFlat.index;
        this.activeSegmentProgress = 1;
        this.currentTime = lastFlat.segment.endTime;
      }
      this.emit();

      const nextPageIdx = pageIndex + 1;
      if (nextPageIdx >= this.porbo.pages.length) {
        this.handlePlaybackEnded();
      } else {
        this.pauseTimeoutId = window.setTimeout(() => {
          this.pauseTimeoutId = null;
          void this.playPageWithNeuralTts(nextPageIdx, null, sessionId);
        }, 380);
      }
    };

    audio.onerror = () => {
      if (sessionId !== this.playSessionId || !this.isPlaying) return;
      const errMsg = 'Failed to decode MP3 stream from /api/bengali-tts/audio';
      console.warn('[/api/bengali-tts] Fallback activated:', errMsg);
      this.backendError = errMsg;
      void this.startStrictBengaliBrowserFallback(
        this.activeFlatIndex,
        sessionId
      );
    };

    try {
      await audio.play();
    } catch {
      if (sessionId !== this.playSessionId) return;
      this.isPlaying = false;
      this.audioError = 'অডিও চালু করতে আবার প্লে বাটনে ক্লিক করুন।';
      this.emit();
      return;
    }

    const pageStartSec = page.segments[0].startTime;
    const pageEndSec = page.segments[page.segments.length - 1].endTime;
    const pageSpanSec = Math.max(1, pageEndSec - pageStartSec);

    this.stopLoop();
    const tick = () => {
      if (sessionId !== this.playSessionId || !this.isPlaying) return;

      const t = audio.currentTime;
      const clipDur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : Math.max(1, neuralData.durationSec);

      if (!prefetchedNext && nextPage && t > clipDur * 0.4) {
        prefetchedNext = true;
        void this.fetchNeuralPageAudio(nextPage, voice, dualVoice);
      }

      const matched =
        timings.find((segT) => t >= segT.startSec && t <= segT.endSec) ??
        (t < (timings[0]?.startSec ?? 0)
          ? timings[0]
          : timings[timings.length - 1]);

      if (matched) {
        if (matched.mood) {
          this.activeMood = matched.mood;
        }
        const flat = this.flatSegments.find(
          (f) => f.segment.id === matched.id
        );
        if (flat) {
          this.activeFlatIndex = flat.index;
          const pauseSec = (matched.pauseAfterMs ?? 380) / 1000;
          const speechSpan = Math.max(
            0.08,
            matched.endSec - matched.startSec - pauseSec * 0.75
          );
          this.activeSegmentProgress = Math.max(
            0,
            Math.min(1, (t - matched.startSec) / speechSpan)
          );
        }
      }

      const ratio = Math.max(0, Math.min(1, t / clipDur));
      this.currentTime = pageStartSec + ratio * pageSpanSec;
      this.updateEndOfPorboFade();
      this.emit();
      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
    this.emit();
  }

  /**
   * Strict Bengali-only browser fallback (ONLY invoked if `/api/bengali-tts` fails).
   * Never falls back to an English voice.
   */
  private async startStrictBengaliBrowserFallback(
    flatIndex: number,
    sessionId: number
  ): Promise<void> {
    if (sessionId !== this.playSessionId || !this.isPlaying) return;

    await this.waitForBengaliVoicesReady(1100);
    if (sessionId !== this.playSessionId || !this.isPlaying) return;

    const bengaliVoice = this.resolveStrictBengaliBrowserVoice();
    if (!bengaliVoice) {
      this.activeDriver = 'unavailable';
      this.isPlaying = false;
      this.isBuffering = false;
      this.stopLoop();
      this.clearTimers();
      this.cancelBrowserSpeech();
      this.audioError = NO_BENGALI_VOICE_MESSAGE;
      this.emit();
      return;
    }

    this.activeDriver = 'browser-tts';
    this.audioError = null;
    await this.speakSentenceStrictBengali(flatIndex, sessionId);
  }

  private async speakSentenceStrictBengali(
    flatIndex: number,
    sessionId: number
  ): Promise<void> {
    if (
      sessionId !== this.playSessionId ||
      !this.isPlaying ||
      !this.porbo
    ) {
      return;
    }

    if (flatIndex >= this.flatSegments.length) {
      this.handlePlaybackEnded();
      return;
    }

    const item = this.flatSegments[flatIndex];
    const resolvedSegmentVoice = resolveSegmentVoice(
      item.segment,
      this.neuralVoice,
      this.dualVoiceDialogue
    );
    const bengaliVoice =
      this.resolveStrictBengaliBrowserVoice(resolvedSegmentVoice);
    if (!bengaliVoice) {
      this.activeDriver = 'unavailable';
      this.isPlaying = false;
      this.audioError = NO_BENGALI_VOICE_MESSAGE;
      this.emit();
      return;
    }

    const prosody = resolveSentenceProsody(
      item.segment.text,
      item.segment.mood,
      resolvedSegmentVoice
    );

    this.activeFlatIndex = flatIndex;
    this.activeSegmentProgress = 0;
    this.activeMood = prosody.mood;
    this.currentTime = item.segment.startTime;

    if (item.pageIndex !== this.lastEmittedPageIndex) {
      this.lastEmittedPageIndex = item.pageIndex;
      this.callbacks.onPageCrossed?.(item.pageIndex);
    }

    const segSpanSec = Math.max(
      1.2,
      item.segment.endTime - item.segment.startTime
    );
    this.sentenceEstDurationMs = (segSpanSec / this.playbackRate) * 1000;
    this.sentenceStartPerfMs = performance.now();
    this.hasBoundaryEvents = false;
    this.boundaryTargetProgress = 0;

    this.cancelBrowserSpeech();
    this.clearTimers();

    try {
      const utterance = new SpeechSynthesisUtterance(item.segment.text);
      utterance.voice = bengaliVoice;
      utterance.lang = bengaliVoice.lang;
      utterance.rate = Math.max(0.7, Math.min(1.5, this.playbackRate * 0.96));
      utterance.volume = this.getEffectiveAudioVolume();
      utterance.pitch = 1.0;

      const textLen = Math.max(1, item.segment.text.length);

      utterance.onstart = () => {
        if (sessionId !== this.playSessionId || !this.isPlaying) return;
        this.sentenceStartPerfMs = performance.now();
      };

      utterance.onboundary = (event: SpeechSynthesisEvent) => {
        if (sessionId !== this.playSessionId || !this.isPlaying) return;
        this.hasBoundaryEvents = true;
        const charIdx =
          typeof event.charIndex === 'number' ? event.charIndex : 0;
        const charLen =
          typeof event.charLength === 'number' && event.charLength > 0
            ? event.charLength
            : 4;
        const rawProgress = Math.min(
          0.98,
          Math.max(0, (charIdx + charLen) / textLen)
        );
        this.boundaryTargetProgress = Math.max(
          this.boundaryTargetProgress,
          rawProgress
        );
      };

      utterance.onend = () => {
        if (sessionId !== this.playSessionId || !this.isPlaying) return;
        this.stopLoop();
        this.activeSegmentProgress = 1;
        this.currentTime = item.segment.endTime;
        this.emit();

        const nextIdx = flatIndex + 1;
        if (nextIdx >= this.flatSegments.length) {
          this.handlePlaybackEnded();
          return;
        }

        const crossingPage =
          this.flatSegments[nextIdx].pageIndex !== item.pageIndex;
        const breathMs = crossingPage ? 450 : prosody.pauseAfterMs;
        this.pauseTimeoutId = window.setTimeout(() => {
          this.pauseTimeoutId = null;
          void this.speakSentenceStrictBengali(nextIdx, sessionId);
        }, breathMs);
      };

      utterance.onerror = (ev) => {
        if (sessionId !== this.playSessionId || !this.isPlaying) return;
        if (ev.error === 'interrupted' || ev.error === 'canceled') return;
        this.activeDriver = 'unavailable';
        this.isPlaying = false;
        this.audioError = NO_BENGALI_VOICE_MESSAGE;
        this.emit();
      };

      window.speechSynthesis.speak(utterance);
      this.startSentenceHighlightLoop(item.segment, sessionId);
      this.emit();
    } catch {
      this.activeDriver = 'unavailable';
      this.isPlaying = false;
      this.audioError = NO_BENGALI_VOICE_MESSAGE;
      this.emit();
    }
  }

  private startSentenceHighlightLoop(
    segment: AudioSegment,
    sessionId: number
  ): void {
    this.stopLoop();
    const segSpan = Math.max(0.2, segment.endTime - segment.startTime);

    const tick = (now: number) => {
      if (sessionId !== this.playSessionId || !this.isPlaying) return;

      const elapsedMs = Math.max(0, now - this.sentenceStartPerfMs);
      const timeBasedProgress = Math.min(
        0.96,
        elapsedMs / Math.max(400, this.sentenceEstDurationMs)
      );

      if (this.hasBoundaryEvents) {
        const target = Math.max(
          this.boundaryTargetProgress,
          this.activeSegmentProgress
        );
        this.activeSegmentProgress +=
          (target - this.activeSegmentProgress) * 0.25;
      } else {
        this.activeSegmentProgress = timeBasedProgress;
      }

      this.currentTime =
        segment.startTime + this.activeSegmentProgress * segSpan;
      this.emit();
      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private async playCustomPageAudio(
    pageIndex: number,
    startSegmentId: string | null,
    sessionId: number
  ): Promise<void> {
    if (!this.porbo || !this.pageAudioEl || sessionId !== this.playSessionId) {
      return;
    }

    const page: BookPage | undefined = this.porbo.pages[pageIndex];
    if (!page || !page.audioUrl || page.segments.length === 0) {
      this.activeDriver = 'bengali-neural';
      void this.playPageWithNeuralTts(pageIndex, startSegmentId, sessionId);
      return;
    }

    if (pageIndex !== this.lastEmittedPageIndex) {
      this.lastEmittedPageIndex = pageIndex;
      this.callbacks.onPageCrossed?.(pageIndex);
    }

    const weights = page.segments.map((s) => Math.max(8, s.text.length + 6));
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = 0;
    const ratios = page.segments.map((segment, idx) => {
      const startRatio = cursor / totalWeight;
      cursor += weights[idx];
      const endRatio = cursor / totalWeight;
      const flat = this.flatSegments.find((f) => f.segment.id === segment.id);
      return { segment, flatIndex: flat?.index ?? 0, startRatio, endRatio };
    });

    const startEntry =
      ratios.find((r) => r.segment.id === startSegmentId) ?? ratios[0];
    this.activeFlatIndex = startEntry.flatIndex;
    this.activeSegmentProgress = 0;
    this.currentTime = startEntry.segment.startTime;

    const audio = this.pageAudioEl;
    audio.pause();
    audio.onended = null;
    audio.onerror = null;
    if (audio.src !== page.audioUrl) {
      audio.src = page.audioUrl;
    }
    audio.volume = this.getEffectiveAudioVolume();
    audio.playbackRate = this.playbackRate;

    const applySeek = () => {
      if (
        startEntry.startRatio > 0.01 &&
        Number.isFinite(audio.duration) &&
        audio.duration > 0
      ) {
        audio.currentTime = startEntry.startRatio * audio.duration;
      } else {
        audio.currentTime = 0;
      }
    };

    if (audio.readyState >= 1) {
      applySeek();
    } else {
      audio.addEventListener('loadedmetadata', applySeek, { once: true });
    }

    audio.onended = () => {
      if (sessionId !== this.playSessionId || !this.isPlaying || !this.porbo) {
        return;
      }
      this.stopLoop();
      const last = ratios[ratios.length - 1];
      this.activeFlatIndex = last.flatIndex;
      this.activeSegmentProgress = 1;
      this.currentTime = last.segment.endTime;
      this.emit();

      const nextPageIdx = pageIndex + 1;
      if (nextPageIdx >= this.porbo.pages.length) {
        this.handlePlaybackEnded();
      } else {
        this.pauseTimeoutId = window.setTimeout(() => {
          this.pauseTimeoutId = null;
          void this.playCustomPageAudio(nextPageIdx, null, sessionId);
        }, 400);
      }
    };

    audio.onerror = () => {
      if (sessionId !== this.playSessionId || !this.isPlaying) return;
      this.activeDriver = 'bengali-neural';
      void this.playPageWithNeuralTts(pageIndex, startSegmentId, sessionId);
    };

    try {
      await audio.play();
    } catch {
      if (sessionId !== this.playSessionId) return;
      this.isPlaying = false;
      this.audioError = 'অডিও চালু করতে আবার প্লে বাটনে ক্লিক করুন।';
      this.emit();
      return;
    }

    const pageStartSec = page.segments[0].startTime;
    const pageEndSec = page.segments[page.segments.length - 1].endTime;
    const pageSpanSec = Math.max(1, pageEndSec - pageStartSec);

    this.stopLoop();
    const tick = () => {
      if (sessionId !== this.playSessionId || !this.isPlaying) return;
      const clipDur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : pageSpanSec;
      const ratio = Math.max(0, Math.min(0.9999, audio.currentTime / clipDur));
      const matched =
        ratios.find((r) => ratio >= r.startRatio && ratio <= r.endRatio) ??
        ratios[ratios.length - 1];
      const segSpan = Math.max(0.01, matched.endRatio - matched.startRatio);
      this.activeFlatIndex = matched.flatIndex;
      this.activeSegmentProgress = Math.max(
        0,
        Math.min(1, (ratio - matched.startRatio) / segSpan)
      );
      this.currentTime = pageStartSec + ratio * pageSpanSec;
      this.updateEndOfPorboFade();
      this.emit();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
    this.emit();
  }

  private startPorboAudioLoop(sessionId: number): void {
    this.stopLoop();
    const tick = () => {
      if (
        sessionId !== this.playSessionId ||
        !this.isPlaying ||
        !this.porboAudioEl
      ) {
        return;
      }

      // While the browser audio element is mid-seek, do not resolve stale timestamps
      if (this.porboAudioEl.seeking) {
        this.rafId = window.requestAnimationFrame(tick);
        return;
      }

      const audioTime = this.porboAudioEl.currentTime;
      const resolved = this.resolveTime(audioTime);

      // Protect explicit manual page navigation while audio settles onto the target page
      if (this.manualTargetPageIndex !== null) {
        if (resolved.pageIndex === this.manualTargetPageIndex) {
          this.manualTargetPageIndex = null;
        } else if (
          Date.now() < this.manualSeekSettleUntilMs ||
          resolved.pageIndex < this.manualTargetPageIndex
        ) {
          this.rafId = window.requestAnimationFrame(tick);
          return;
        } else {
          // Audio naturally advanced past the manually chosen page -> resume normal auto-flip
          this.manualTargetPageIndex = null;
        }
      }

      this.currentTime = audioTime;
      const changedSegment = resolved.flatIndex !== this.activeFlatIndex;
      this.activeFlatIndex = resolved.flatIndex;
      this.activeSegmentProgress = resolved.progress;
      if (changedSegment && resolved.segment) {
        this.activeMood = resolveSentenceProsody(
          resolved.segment.text,
          resolved.segment.mood,
          this.neuralVoice
        ).mood;
      }
      if (resolved.pageIndex !== this.lastEmittedPageIndex) {
        this.lastEmittedPageIndex = resolved.pageIndex;
        this.callbacks.onPageCrossed?.(resolved.pageIndex);
      }
      this.updateEndOfPorboFade();
      this.emit();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private resolveTime(t: number): {
    flatIndex: number;
    pageIndex: number;
    segment: AudioSegment | null;
    progress: number;
  } {
    if (this.flatSegments.length === 0) {
      return { flatIndex: 0, pageIndex: 0, segment: null, progress: 0 };
    }

    // 1. Primary path: O(log N) binary search strictly against `porbo.sentenceTimings`
    if (this.hasExactSentenceTimings && this.exactTimings.length > 0) {
      const { index, progress } = findSentenceIndexByTime(this.exactTimings, t);
      const matched = this.exactTimings[index];
      const flat = this.flatSegments[matched.flatIndex];
      return {
        flatIndex: matched.flatIndex,
        pageIndex: matched.pageIndex,
        segment: flat?.segment ?? null,
        progress,
      };
    }

    // 2. Fallback path (legacy episodes & manual MP3/WAV uploads): O(log N) binary search
    //    against per-page calibrated segment start/end times
    const fallbackWindows = this.flatSegments.map((item) => ({
      start: item.segment.startTime,
      end: item.segment.endTime,
    }));
    const { index, progress } = findSentenceIndexByTime(fallbackWindows, t);
    const matched = this.flatSegments[index];
    return {
      flatIndex: matched.index,
      pageIndex: matched.pageIndex,
      segment: matched.segment,
      progress,
    };
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private clearTimers(): void {
    if (this.pauseTimeoutId !== null) {
      window.clearTimeout(this.pauseTimeoutId);
      this.pauseTimeoutId = null;
    }
  }

  private handlePlaybackEnded(): void {
    const stoppedBySleepTimer = this.sleepTimerMode === 'end-of-porbo';
    this.isPlaying = false;
    this.isBuffering = false;
    this.isEnded = true;
    this.currentTime = this.duration;
    this.stopLoop();
    this.clearTimers();
    this.cancelBrowserSpeech();
    if (stoppedBySleepTimer) {
      this.sleepTimerMode = 'off';
      this.sleepTimerRemainingSec = null;
      this.lastEmittedSleepTimerSec = null;
      this.sleepFadeMultiplier = 1;
      this.applyEffectiveVolume();
    }
    this.emit();
    this.callbacks.onPorboEnded?.({ stoppedBySleepTimer });
    if (stoppedBySleepTimer) {
      this.callbacks.onSleepTimerExpired?.();
    }
  }

  private cancelBrowserSpeech(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  private cleanupPorboAudioEl(): void {
    this.porboLoadToken += 1;
    if (this.porboFetchAbort) {
      this.porboFetchAbort.abort();
      this.porboFetchAbort = null;
    }
    this.porboAudioLoadPromise = null;
    if (this.porboAudioEl) {
      this.porboAudioEl.pause();
      this.porboAudioEl.removeAttribute('src');
      this.porboAudioEl.load();
      this.porboAudioEl = null;
    }
    this.revokePorboBlobUrl();
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snap));
  }

  public destroy(): void {
    this.stopSleepTimerInterval();
    this.sleepFadeMultiplier = 1;
    this.pause();
    this.cleanupPorboAudioEl();
    if (this.pageAudioEl) {
      this.pageAudioEl.pause();
      this.pageAudioEl.removeAttribute('src');
      this.pageAudioEl.load();
      this.pageAudioEl = null;
    }
    this.revokePageBlobUrl();
    this.neuralPageCache.clear();
    this.listeners.clear();
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.handleBeforeUnload);
      if ('speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.(
          'voiceschanged',
          this.handleVoicesChanged
        );
      }
    }
  }
}
