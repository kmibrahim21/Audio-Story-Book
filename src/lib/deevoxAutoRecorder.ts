import type { User } from 'firebase/auth';
import type {
  BookPage,
  PorboDeeVoxSettings,
  PorboQuizQuestion,
  SentenceTiming,
} from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import { uploadAudioToCloudinary } from './cloudinary';
import { encodeAudioBufferToMp3Blob } from './mediaOptimizer';
import {
  applySentenceTimingsToPages,
  estimateBengaliSentenceSpeechWeight,
  publishPorboToFirestore,
  recalculatePageTimestampsForDuration,
  type PublishPorboInput,
} from './storyRepository';

export type DeeVoxVoice = 'Charon' | 'Kore' | 'Puck' | 'Fenrir' | 'Zephyr';
export type DeeVoxMood =
  | 'Calm'
  | 'Empathetic'
  | 'Professional'
  | 'Excited'
  | 'Casual';

export interface DeeVoxOptions {
  voice: DeeVoxVoice;
  mood: DeeVoxMood;
  accent?: string;
}

export interface DeeVoxProgress {
  currentChunk: number;
  totalChunks: number;
  percent: number;
  stageBn: string;
}

export interface DeeVoxSentenceRef {
  pageIndex: number;
  sentenceIndex: number;
  text: string;
}

export interface DeeVoxSentenceChunk {
  text: string;
  pageIndex: number;
  sentences: DeeVoxSentenceRef[];
}

export interface UpstreamTimingItem {
  start?: number;
  end?: number;
  startSec?: number;
  endSec?: number;
  startTime?: number;
  endTime?: number;
  text?: string;
  word?: string;
}

export interface StitchedDeeVoxResult {
  blob: Blob;
  durationSec: number;
  previewUrl: string;
  sentenceTimings?: SentenceTiming[];
  partDurationsSec?: number[];
}

export const DEEVOX_VOICES: { id: DeeVoxVoice; labelBn: string }[] = [
  { id: 'Charon', labelBn: 'Charon — গম্ভীর' },
  { id: 'Kore', labelBn: 'Kore — স্বাভাবিক' },
  { id: 'Puck', labelBn: 'Puck — তরুণ' },
  { id: 'Fenrir', labelBn: 'Fenrir — বলিষ্ঠ' },
  { id: 'Zephyr', labelBn: 'Zephyr — কোমল' },
];

export const DEEVOX_MOODS: { id: DeeVoxMood; labelBn: string }[] = [
  { id: 'Calm', labelBn: 'শান্ত (Calm)' },
  { id: 'Empathetic', labelBn: 'আবেগময় (Empathetic)' },
  { id: 'Professional', labelBn: 'পেশাদার (Professional)' },
  { id: 'Excited', labelBn: 'উত্তেজনাপূর্ণ (Excited)' },
  { id: 'Casual', labelBn: 'সাবলীল (Casual)' },
];

export const DEFAULT_DEEVOX_OPTIONS: DeeVoxOptions = {
  voice: 'Charon',
  mood: 'Calm',
  accent: 'Bengali',
};

const VALID_VOICES: DeeVoxVoice[] = ['Charon', 'Kore', 'Puck', 'Fenrir', 'Zephyr'];
const VALID_MOODS: DeeVoxMood[] = [
  'Calm',
  'Empathetic',
  'Professional',
  'Excited',
  'Casual',
];

function round3(val: number): number {
  return Number(Math.max(0, val).toFixed(3));
}

/**
 * Resolves valid DeeVoxOptions from persisted `porbo.deevoxSettings` when available,
 * falling back to the admin's currently selected options.
 */
export function resolvePorboDeeVoxOptions(
  stored: PorboDeeVoxSettings | undefined,
  fallback: DeeVoxOptions = DEFAULT_DEEVOX_OPTIONS
): DeeVoxOptions {
  if (!stored) return fallback;
  const voice = VALID_VOICES.includes(stored.voice as DeeVoxVoice)
    ? (stored.voice as DeeVoxVoice)
    : fallback.voice;
  const mood = VALID_MOODS.includes(stored.mood as DeeVoxMood)
    ? (stored.mood as DeeVoxMood)
    : fallback.mood;
  const accent = stored.accent?.trim() || fallback.accent || 'Bengali';
  return { voice, mood, accent };
}

/**
 * Splits long Bengali story text cleanly at sentence boundaries (`।`, `?`, `!`, `\n`)
 * so every chunk stays safely under DeeVox's 1,000-character limit without cutting mid-sentence.
 */
export function splitTextForDeeVox(text: string, maxChars = 820): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const limit = Math.max(120, Math.min(950, maxChars));

  // Split by newlines first, then by Bengali/standard sentence endings
  const rawUnits = normalized
    .split(/\n+/)
    .flatMap((line) =>
      line
        .trim()
        .split(/(?<=[।?!])\s+/)
        .map((s) => s.trim())
        .filter(Boolean)
    );

  const chunks: string[] = [];
  let current = '';

  const pushOversizedSentence = (sentence: string) => {
    const words = sentence.split(/\s+/);
    let piece = '';
    for (const w of words) {
      if (piece && piece.length + w.length + 1 > limit) {
        chunks.push(piece.trim());
        piece = w;
      } else {
        piece = piece ? `${piece} ${w}` : w;
      }
    }
    if (piece.trim()) chunks.push(piece.trim());
  };

  for (const unit of rawUnits) {
    if (unit.length > limit) {
      if (current.trim()) {
        chunks.push(current.trim());
        current = '';
      }
      pushOversizedSentence(unit);
      continue;
    }

    if (current && current.length + unit.length + 1 > limit) {
      chunks.push(current.trim());
      current = unit;
    } else {
      current = current ? `${current} ${unit}` : unit;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

/**
 * Groups BookPage sentences into DeeVox API chunks while NEVER crossing a page boundary.
 * This guarantees every page transition lands on an exact decoded AudioBuffer boundary,
 * eliminating cross-page drift and keeping each chunk under DeeVox's character limit.
 */
export function buildDeeVoxChunksFromPages(
  pages: BookPage[],
  maxChars = 760
): DeeVoxSentenceChunk[] {
  const limit = Math.max(160, Math.min(920, maxChars));
  const chunks: DeeVoxSentenceChunk[] = [];

  pages.forEach((page, pageIndex) => {
    let currentText = '';
    let currentSentences: DeeVoxSentenceRef[] = [];

    const flush = () => {
      if (currentText.trim() && currentSentences.length > 0) {
        chunks.push({
          text: currentText.trim(),
          pageIndex,
          sentences: currentSentences,
        });
      }
      currentText = '';
      currentSentences = [];
    };

    page.segments.forEach((seg, sentenceIndex) => {
      const cleaned = seg.text.replace(/\s+/g, ' ').trim();
      if (!cleaned) return;

      const ref: DeeVoxSentenceRef = {
        pageIndex,
        sentenceIndex,
        text: cleaned,
      };

      // Extremely rare single sentence longer than DeeVox limit: split at words but keep same sentence ref
      if (cleaned.length > limit) {
        flush();
        const subParts = splitTextForDeeVox(cleaned, limit);
        for (const sub of subParts) {
          chunks.push({
            text: sub,
            pageIndex,
            sentences: [{ pageIndex, sentenceIndex, text: sub }],
          });
        }
        return;
      }

      if (currentText && currentText.length + cleaned.length + 1 > limit) {
        flush();
      }

      currentText = currentText ? `${currentText} ${cleaned}` : cleaned;
      currentSentences.push(ref);
    });

    flush();
  });

  return chunks;
}

interface SilenceValley {
  start: number;
  end: number;
  dur: number;
  mid: number;
  boundaryTime: number;
  minRms: number;
}

/**
 * Aligns sentences belonging to a single decoded DeeVox chunk directly onto the chunk's
 * real PCM waveform using adaptive RMS silence-valley detection + monotonic dynamic programming.
 *
 * Pure function (accepts Float32Array + sampleRate) so it runs identically in browsers
 * (`AudioBuffer.getChannelData(0)`) and in Node test runners.
 */
export function alignSentencesToPcmSamples(
  samples: Float32Array,
  sampleRate: number,
  sentences: DeeVoxSentenceRef[],
  chunkStartSec: number,
  chunkDurationSec: number
): SentenceTiming[] {
  const count = sentences.length;
  if (count === 0) return [];

  const safeChunkDur = Math.max(0.15, chunkDurationSec);
  const chunkEndSec = round3(chunkStartSec + safeChunkDur);

  if (count === 1) {
    return [
      {
        pageIndex: sentences[0].pageIndex,
        sentenceIndex: sentences[0].sentenceIndex,
        start: round3(chunkStartSec),
        end: Math.max(round3(chunkStartSec + 0.1), chunkEndSec),
      },
    ];
  }

  // 1. Compute 20ms RMS energy envelope
  const frameSize = Math.max(1, Math.round(sampleRate * 0.02));
  const frameSec = frameSize / sampleRate;
  const numFrames = Math.floor(samples.length / frameSize);

  const weights = sentences.map((s) =>
    estimateBengaliSentenceSpeechWeight(s.text)
  );
  const totalWeight = weights.reduce((a, b) => a + b, 0) || count;

  // Fallback helper: weighted proportional inside this chunk's real duration
  const buildWeightedFallback = (): SentenceTiming[] => {
    let cursor = chunkStartSec;
    return sentences.map((s, idx) => {
      const isLast = idx === count - 1;
      const start = round3(cursor);
      const dur = (weights[idx] / totalWeight) * safeChunkDur;
      const end = isLast
        ? chunkEndSec
        : round3(Math.min(chunkEndSec - 0.05 * (count - 1 - idx), cursor + dur));
      cursor = end;
      return {
        pageIndex: s.pageIndex,
        sentenceIndex: s.sentenceIndex,
        start,
        end: Math.max(round3(start + 0.05), end),
      };
    });
  };

  if (numFrames < 10) {
    return buildWeightedFallback();
  }

  const rms = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    let sumSq = 0;
    const base = f * frameSize;
    for (let i = 0; i < frameSize; i++) {
      const v = samples[base + i];
      sumSq += v * v;
    }
    rms[f] = Math.sqrt(sumSq / frameSize);
  }

  // Adaptive threshold based on 90th-percentile voice energy
  const sortedRms = Array.from(rms).sort((a, b) => a - b);
  const p90 = sortedRms[Math.floor(sortedRms.length * 0.9)] || 0.05;
  const threshold = Math.max(0.008, p90 * 0.12);

  // Detect active speech bounds inside the chunk
  let firstSpeechFrame = 0;
  while (firstSpeechFrame < numFrames && rms[firstSpeechFrame] < threshold) {
    firstSpeechFrame++;
  }
  let lastSpeechFrame = numFrames - 1;
  while (lastSpeechFrame > firstSpeechFrame && rms[lastSpeechFrame] < threshold) {
    lastSpeechFrame--;
  }

  const speechStartSec = Math.min(safeChunkDur * 0.25, firstSpeechFrame * frameSec);
  const speechEndSec = Math.max(
    speechStartSec + 0.4,
    Math.min(safeChunkDur, (lastSpeechFrame + 1) * frameSec)
  );
  const activeSpanSec = Math.max(0.4, speechEndSec - speechStartSec);

  // 2. Extract real silence valleys strictly between leading and trailing speech
  const valleys: SilenceValley[] = [];
  let inSilence = false;
  let silStartFrame = 0;
  let minVal = 1;

  for (let f = firstSpeechFrame; f <= lastSpeechFrame; f++) {
    if (rms[f] < threshold) {
      if (!inSilence) {
        inSilence = true;
        silStartFrame = f;
        minVal = rms[f];
      } else if (rms[f] < minVal) {
        minVal = rms[f];
      }
    } else if (inSilence) {
      const start = silStartFrame * frameSec;
      const end = f * frameSec;
      const dur = end - start;
      if (dur >= 0.14 && start > speechStartSec + 0.25 && end < speechEndSec - 0.25) {
        const mid = (start + end) / 2;
        // Place sentence switch right near the end of the pause so the next sentence lights up cleanly on voice onset
        const boundaryTime = Math.max(mid, end - 0.1);
        valleys.push({ start, end, dur, mid, boundaryTime, minRms: minVal });
      }
      inSilence = false;
    }
  }

  if (valleys.length === 0) {
    return buildWeightedFallback();
  }

  // 3. Expected prior timestamps for the (M - 1) internal boundaries
  const numBoundaries = count - 1;
  const expectedTimes: number[] = [];
  const expectedSegDurs: number[] = [];
  let cumW = 0;
  for (let i = 0; i < count; i++) {
    const segDur = (weights[i] / totalWeight) * activeSpanSec;
    expectedSegDurs.push(segDur);
    cumW += weights[i];
    if (i < numBoundaries) {
      expectedTimes.push(speechStartSec + (cumW / totalWeight) * activeSpanSec);
    }
  }

  // 4. Monotonic Dynamic Programming over candidate boundary points (real valleys + virtual prior fallback)
  interface BoundaryCandidate {
    time: number;
    isValley: boolean;
    valleyIdx: number;
    dur: number;
    nodeCost: number;
  }

  const maxSearchWindow = Math.max(3.6, activeSpanSec * 0.28);
  const candidateLayers: BoundaryCandidate[][] = [];

  for (let k = 0; k < numBoundaries; k++) {
    const expT = expectedTimes[k];
    const layer: BoundaryCandidate[] = [];

    for (let vi = 0; vi < valleys.length; vi++) {
      const v = valleys[vi];
      const delta = Math.abs(v.boundaryTime - expT);
      if (delta <= maxSearchWindow) {
        // Real inter-sentence pauses in Bengali narration are typically 0.45s - 1.1s;
        // strongly prefer deeper/longer pauses over tiny 150ms intra-sentence breath dips.
        const posPenalty = Math.pow(delta / Math.max(1.2, activeSpanSec * 0.08), 1.6);
        const pauseReward =
          v.dur >= 0.42
            ? -2.1 - Math.min(0.8, v.dur - 0.42) * 1.4
            : v.dur >= 0.26
              ? -1.15 - (v.dur - 0.26) * 3.0
              : -0.35;
        layer.push({
          time: v.boundaryTime,
          isValley: true,
          valleyIdx: vi,
          dur: v.dur,
          nodeCost: posPenalty + pauseReward,
        });
      }
    }

    // Always include a virtual fallback candidate at the prior position in case a sentence had no silence pause
    layer.push({
      time: expT,
      isValley: false,
      valleyIdx: -1,
      dur: 0,
      nodeCost: 1.85,
    });

    candidateLayers.push(layer);
  }

  const dpCost: number[][] = candidateLayers.map((layer) =>
    new Array(layer.length).fill(Number.POSITIVE_INFINITY)
  );
  const dpPrev: number[][] = candidateLayers.map((layer) =>
    new Array(layer.length).fill(-1)
  );

  // Base layer (k = 0: first sentence duration is [speechStartSec -> c.time])
  for (let j = 0; j < candidateLayers[0].length; j++) {
    const c = candidateLayers[0][j];
    const segDur = c.time - speechStartSec;
    const minAllowed = Math.max(0.35, expectedSegDurs[0] * 0.32);
    if (segDur < minAllowed) continue;
    const durRatioErr =
      Math.abs(segDur - expectedSegDurs[0]) / Math.max(1.0, expectedSegDurs[0]);
    dpCost[0][j] = c.nodeCost + durRatioErr * 1.65;
  }

  // Transitions k = 1 .. numBoundaries - 1
  for (let k = 1; k < numBoundaries; k++) {
    const prevLayer = candidateLayers[k - 1];
    const curLayer = candidateLayers[k];
    const expSeg = expectedSegDurs[k];
    const minSeg = Math.max(0.35, expSeg * 0.32);

    for (let j = 0; j < curLayer.length; j++) {
      const cur = curLayer[j];
      let best = Number.POSITIVE_INFINITY;
      let bestPrev = -1;

      for (let p = 0; p < prevLayer.length; p++) {
        const prevCost = dpCost[k - 1][p];
        if (!Number.isFinite(prevCost)) continue;
        const prev = prevLayer[p];
        if (cur.time <= prev.time + minSeg) continue;
        if (cur.isValley && prev.isValley && cur.valleyIdx === prev.valleyIdx) {
          continue;
        }

        const segDur = cur.time - prev.time;
        const durRatioErr = Math.abs(segDur - expSeg) / Math.max(1.0, expSeg);
        const total = prevCost + cur.nodeCost + durRatioErr * 1.9;
        if (total < best) {
          best = total;
          bestPrev = p;
        }
      }

      dpCost[k][j] = best;
      dpPrev[k][j] = bestPrev;
    }
  }

  // Add terminal segment duration cost for the final sentence [lastBoundary -> speechEndSec]
  const lastK = numBoundaries - 1;
  const lastExpSeg = expectedSegDurs[count - 1];
  const lastMinSeg = Math.max(0.35, lastExpSeg * 0.32);
  let bestFinalIdx = -1;
  let bestFinalCost = Number.POSITIVE_INFINITY;

  for (let j = 0; j < candidateLayers[lastK].length; j++) {
    const baseCost = dpCost[lastK][j];
    if (!Number.isFinite(baseCost)) continue;
    const c = candidateLayers[lastK][j];
    const tailDur = speechEndSec - c.time;
    if (tailDur < lastMinSeg) continue;
    const tailErr = Math.abs(tailDur - lastExpSeg) / Math.max(1.0, lastExpSeg);
    const total = baseCost + tailErr * 1.65;
    if (total < bestFinalCost) {
      bestFinalCost = total;
      bestFinalIdx = j;
    }
  }

  if (bestFinalIdx === -1) {
    return buildWeightedFallback();
  }

  // Backtrack optimal monotonic boundaries
  const localBoundaries = new Array<number>(numBoundaries);
  let curIdx = bestFinalIdx;
  for (let k = lastK; k >= 0; k--) {
    localBoundaries[k] = candidateLayers[k][curIdx].time;
    curIdx = dpPrev[k][curIdx];
    if (k > 0 && curIdx < 0) {
      return buildWeightedFallback();
    }
  }

  // 5. Convert local chunk boundaries into global episode SentenceTiming entries
  const timings: SentenceTiming[] = [];
  for (let i = 0; i < count; i++) {
    const start =
      i === 0 ? round3(chunkStartSec) : round3(chunkStartSec + localBoundaries[i - 1]);
    const end =
      i === count - 1
        ? chunkEndSec
        : round3(chunkStartSec + localBoundaries[i]);
    timings.push({
      pageIndex: sentences[i].pageIndex,
      sentenceIndex: sentences[i].sentenceIndex,
      start,
      end: Math.max(round3(start + 0.05), end),
    });
  }

  return timings;
}

function readUpstreamTimeRange(
  item: UpstreamTimingItem
): { start: number; end: number } | null {
  const s =
    typeof item.start === 'number'
      ? item.start
      : typeof item.startSec === 'number'
        ? item.startSec
        : typeof item.startTime === 'number'
          ? item.startTime
          : NaN;
  const e =
    typeof item.end === 'number'
      ? item.end
      : typeof item.endSec === 'number'
        ? item.endSec
        : typeof item.endTime === 'number'
          ? item.endTime
          : NaN;
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s || s < 0) {
    return null;
  }
  return { start: s, end: e };
}

/**
 * If DeeVox ever returns explicit sentence-level or word-level timestamps,
 * map them directly into `SentenceTiming[]` offset by `chunkStartSec`.
 */
function mapUpstreamTimingsToChunk(
  sentences: DeeVoxSentenceRef[],
  chunkStartSec: number,
  chunkDurationSec: number,
  upstream: {
    sentenceTimings?: UpstreamTimingItem[];
    wordTimings?: UpstreamTimingItem[];
    timestamps?: UpstreamTimingItem[];
  }
): SentenceTiming[] | null {
  const count = sentences.length;
  if (count === 0) return null;

  // Case A: Exact 1-to-1 sentence timings returned by DeeVox
  if (
    Array.isArray(upstream.sentenceTimings) &&
    upstream.sentenceTimings.length === count
  ) {
    const mapped: SentenceTiming[] = [];
    for (let i = 0; i < count; i++) {
      const rng = readUpstreamTimeRange(upstream.sentenceTimings[i]);
      if (!rng) return null;
      mapped.push({
        pageIndex: sentences[i].pageIndex,
        sentenceIndex: sentences[i].sentenceIndex,
        start: round3(chunkStartSec + Math.min(chunkDurationSec, rng.start)),
        end: round3(chunkStartSec + Math.min(chunkDurationSec, rng.end)),
      });
    }
    return mapped;
  }

  // Case B: Word-level timestamps returned by DeeVox (`wordTimings` or `timestamps`)
  const rawWords =
    Array.isArray(upstream.wordTimings) && upstream.wordTimings.length > 0
      ? upstream.wordTimings
      : Array.isArray(upstream.timestamps) && upstream.timestamps.length > 0
        ? upstream.timestamps
        : null;

  if (!rawWords) return null;

  const validWords = rawWords
    .map((w) => readUpstreamTimeRange(w))
    .filter((w): w is { start: number; end: number } => w !== null);

  if (validWords.length < count) return null;

  const sentenceWordCounts = sentences.map((s) =>
    Math.max(1, s.text.trim().split(/\s+/).filter(Boolean).length)
  );
  const totalWords = sentenceWordCounts.reduce((a, b) => a + b, 0) || 1;

  const mapped: SentenceTiming[] = [];
  let wordCursor = 0;
  for (let i = 0; i < count; i++) {
    const isLast = i === count - 1;
    const share = Math.max(
      1,
      Math.round((sentenceWordCounts[i] / totalWords) * validWords.length)
    );
    const startIdx = Math.min(validWords.length - 1, wordCursor);
    const endIdx = isLast
      ? validWords.length - 1
      : Math.min(validWords.length - 1, Math.max(startIdx, wordCursor + share - 1));
    wordCursor = Math.min(validWords.length - 1, endIdx + 1);

    const start =
      i === 0
        ? round3(chunkStartSec)
        : round3(chunkStartSec + validWords[startIdx].start);
    const end = isLast
      ? round3(chunkStartSec + chunkDurationSec)
      : round3(chunkStartSec + validWords[endIdx].end);

    mapped.push({
      pageIndex: sentences[i].pageIndex,
      sentenceIndex: sentences[i].sentenceIndex,
      start,
      end: Math.max(round3(start + 0.05), end),
    });
  }

  return mapped;
}

/**
 * Merges duplicate `(pageIndex, sentenceIndex)` entries (which can occur only if an
 * exceptionally long single sentence > 920 chars had to be split across 2 API parts)
 * and sorts cleanly in reading order.
 */
function mergeAndSortSentenceTimings(timings: SentenceTiming[]): SentenceTiming[] {
  const byKey = new Map<string, SentenceTiming>();
  for (const t of timings) {
    const key = `${t.pageIndex}:${t.sentenceIndex}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...t });
    } else {
      existing.start = Math.min(existing.start, t.start);
      existing.end = Math.max(existing.end, t.end);
    }
  }
  return Array.from(byKey.values()).sort(
    (a, b) =>
      a.pageIndex - b.pageIndex ||
      a.sentenceIndex - b.sentenceIndex ||
      a.start - b.start
  );
}

function scaleSentenceTimings(
  timings: SentenceTiming[],
  factor: number
): SentenceTiming[] {
  if (!Number.isFinite(factor) || factor <= 0 || Math.abs(factor - 1) < 0.0005) {
    return timings;
  }
  return timings.map((t) => {
    const start = round3(t.start * factor);
    const end = Math.max(round3(start + 0.05), round3(t.end * factor));
    return {
      pageIndex: t.pageIndex,
      sentenceIndex: t.sentenceIndex,
      start,
      end,
    };
  });
}

function decodeBase64ToArrayBuffer(rawBase64: string): ArrayBuffer {
  const cleaned = rawBase64.includes(',')
    ? rawBase64.slice(rawBase64.indexOf(',') + 1)
    : rawBase64;
  const binary = atob(cleaned.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

interface DeeVoxChunkApiResponse {
  audioData: string;
  mimeType: string;
  timestamps?: UpstreamTimingItem[];
  wordTimings?: UpstreamTimingItem[];
  sentenceTimings?: UpstreamTimingItem[];
}

async function fetchSingleDeeVoxChunk(
  chunkText: string,
  options: DeeVoxOptions,
  signal?: AbortSignal
): Promise<DeeVoxChunkApiResponse> {
  const attempt = async (): Promise<DeeVoxChunkApiResponse> => {
    const resp = await fetch('/api/deevox-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: chunkText,
        voice: options.voice || 'Charon',
        mood: options.mood || 'Calm',
        accent: options.accent || 'Bengali',
      }),
      signal,
    });

    const data = (await resp.json().catch(() => ({}))) as {
      audioData?: string;
      mimeType?: string;
      error?: string;
      timestamps?: UpstreamTimingItem[];
      wordTimings?: UpstreamTimingItem[];
      sentenceTimings?: UpstreamTimingItem[];
    };

    if (!resp.ok || !data.audioData) {
      throw new Error(
        data.error || `DeeVox অডিও তৈরি ব্যর্থ হয়েছে (HTTP ${resp.status})`
      );
    }

    return {
      audioData: data.audioData,
      mimeType: data.mimeType || 'audio/mpeg',
      ...(Array.isArray(data.timestamps) ? { timestamps: data.timestamps } : {}),
      ...(Array.isArray(data.wordTimings) ? { wordTimings: data.wordTimings } : {}),
      ...(Array.isArray(data.sentenceTimings)
        ? { sentenceTimings: data.sentenceTimings }
        : {}),
    };
  };

  try {
    return await attempt();
  } catch (firstErr) {
    if (signal?.aborted) throw firstErr;
    // 1 automatic retry for transient network / upstream hiccups
    await new Promise((r) => window.setTimeout(r, 900));
    if (signal?.aborted) throw firstErr;
    return await attempt();
  }
}

/**
 * Encodes an AudioBuffer (mono or stereo) into a standard 16-bit PCM WAV Blob.
 */
function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = length * blockAlign;

  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, Math.round(int16), true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

interface StitchedBuffersMeta {
  buffer: AudioBuffer;
  normalizedBuffers: AudioBuffer[];
  chunkOffsetsSec: number[];
  chunkDurationsSec: number[];
}

/**
 * Stitches decoded AudioBuffers smoothly into one continuous AudioBuffer
 * with a natural 250ms silence gap between chunks, returning sample-exact
 * start offsets and durations for every part.
 */
async function stitchDecodedAudioBuffersWithMeta(
  buffers: AudioBuffer[],
  gapMs = 250
): Promise<StitchedBuffersMeta> {
  if (buffers.length === 0) {
    throw new Error('স্ট্রিচ করার জন্য কোনো অডিও পাওয়া যায়নি।');
  }
  if (buffers.length === 1) {
    return {
      buffer: buffers[0],
      normalizedBuffers: [buffers[0]],
      chunkOffsetsSec: [0],
      chunkDurationsSec: [buffers[0].length / buffers[0].sampleRate],
    };
  }

  const targetSampleRate = buffers[0].sampleRate;
  const targetChannels = Math.min(
    2,
    Math.max(...buffers.map((b) => b.numberOfChannels))
  );
  const gapFrames = Math.round((gapMs / 1000) * targetSampleRate);

  // Resample any chunk whose sampleRate differs (rare, handled cleanly via OfflineAudioContext)
  const normalizedBuffers: AudioBuffer[] = [];
  for (const buf of buffers) {
    if (buf.sampleRate === targetSampleRate) {
      normalizedBuffers.push(buf);
    } else {
      const offlineLen = Math.ceil(buf.duration * targetSampleRate);
      const offline = new OfflineAudioContext(
        targetChannels,
        Math.max(1, offlineLen),
        targetSampleRate
      );
      const src = offline.createBufferSource();
      src.buffer = buf;
      src.connect(offline.destination);
      src.start(0);
      normalizedBuffers.push(await offline.startRendering());
    }
  }

  const totalFrames = normalizedBuffers.reduce(
    (sum, buf, idx) =>
      sum + buf.length + (idx < normalizedBuffers.length - 1 ? gapFrames : 0),
    0
  );

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate: targetSampleRate });
  try {
    const out = ctx.createBuffer(targetChannels, totalFrames, targetSampleRate);
    let frameOffset = 0;
    const chunkOffsetsSec: number[] = [];
    const chunkDurationsSec: number[] = [];

    for (let i = 0; i < normalizedBuffers.length; i++) {
      const buf = normalizedBuffers[i];
      chunkOffsetsSec.push(frameOffset / targetSampleRate);
      chunkDurationsSec.push(buf.length / targetSampleRate);

      for (let ch = 0; ch < targetChannels; ch++) {
        const srcChannel = buf.getChannelData(
          Math.min(ch, buf.numberOfChannels - 1)
        );
        out.getChannelData(ch).set(srcChannel, frameOffset);
      }
      frameOffset += buf.length;
      if (i < normalizedBuffers.length - 1) {
        frameOffset += gapFrames;
      }
    }
    return {
      buffer: out,
      normalizedBuffers,
      chunkOffsetsSec,
      chunkDurationsSec,
    };
  } finally {
    void ctx.close().catch(() => {});
  }
}

/**
 * Generates Bengali narration via `/api/deevox-generate` page-aligned chunk-by-chunk,
 * captures the real decoded duration (and PCM waveform / upstream timestamps) of every part
 * BEFORE stitching, stitches all audio buffers with an exact 250ms pause between chunks,
 * and builds exact `sentenceTimings` for every sentence.
 */
export async function generateAndStitchDeeVoxAudioForPages(
  pages: BookPage[],
  options: DeeVoxOptions = DEFAULT_DEEVOX_OPTIONS,
  onProgress?: (progress: DeeVoxProgress) => void,
  signal?: AbortSignal
): Promise<StitchedDeeVoxResult> {
  const chunks = buildDeeVoxChunksFromPages(pages, 760);
  if (chunks.length === 0) {
    throw new Error('অডিও রেকর্ড করার জন্য গল্পের বাংলা পাঠ্য আবশ্যক।');
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const decodeCtx = new AudioCtx();
  const decodedBuffers: AudioBuffer[] = [];
  const upstreamTimingsPerChunk: Array<{
    timestamps?: UpstreamTimingItem[];
    wordTimings?: UpstreamTimingItem[];
    sentenceTimings?: UpstreamTimingItem[];
  }> = [];

  try {
    for (let i = 0; i < chunks.length; i++) {
      if (signal?.aborted) {
        throw new Error('অটো-রেকর্ডিং বাতিল করা হয়েছে।');
      }

      onProgress?.({
        currentChunk: i + 1,
        totalChunks: chunks.length,
        percent: Math.round((i / chunks.length) * 65),
        stageBn: `DeeVox অডিও তৈরি হচ্ছে (অংশ ${toBengaliDigits(i + 1)}/${toBengaliDigits(chunks.length)})...`,
      });

      const resp = await fetchSingleDeeVoxChunk(chunks[i].text, options, signal);
      const rawBuf = decodeBase64ToArrayBuffer(resp.audioData);
      const decoded = await decodeCtx.decodeAudioData(rawBuf.slice(0));
      decodedBuffers.push(decoded);
      upstreamTimingsPerChunk.push({
        timestamps: resp.timestamps,
        wordTimings: resp.wordTimings,
        sentenceTimings: resp.sentenceTimings,
      });
    }
  } finally {
    void decodeCtx.close().catch(() => {});
  }

  if (signal?.aborted) {
    throw new Error('অটো-রেকর্ডিং বাতিল করা হয়েছে।');
  }

  onProgress?.({
    currentChunk: chunks.length,
    totalChunks: chunks.length,
    percent: 72,
    stageBn: 'অডিও জোড়া দেওয়া এবং প্রতিটি বাক্যের প্রকৃত সময় (Sync) নির্ণয় হচ্ছে...',
  });

  const stitchedMeta = await stitchDecodedAudioBuffersWithMeta(
    decodedBuffers,
    250
  );

  // Build exact sentenceTimings using real part start offsets & real decoded part durations
  const rawSentenceTimings: SentenceTiming[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const partBuf = stitchedMeta.normalizedBuffers[i];
    const partStartSec = stitchedMeta.chunkOffsetsSec[i];
    const partDurationSec = stitchedMeta.chunkDurationsSec[i];
    const upstream = upstreamTimingsPerChunk[i];

    // 1. Prefer explicit DeeVox upstream timestamps if the API returns them
    const fromUpstream = mapUpstreamTimingsToChunk(
      chunk.sentences,
      partStartSec,
      partDurationSec,
      upstream
    );

    if (fromUpstream && fromUpstream.length > 0) {
      rawSentenceTimings.push(...fromUpstream);
    } else {
      // 2. Otherwise align strictly inside this part's real [partStartSec, partStartSec + partDurationSec]
      //    using its real PCM silence valleys
      const monoSamples = partBuf.getChannelData(0);
      const aligned = alignSentencesToPcmSamples(
        monoSamples,
        partBuf.sampleRate,
        chunk.sentences,
        partStartSec,
        partDurationSec
      );
      rawSentenceTimings.push(...aligned);
    }
  }

  const sentenceTimings = mergeAndSortSentenceTimings(rawSentenceTimings);

  onProgress?.({
    currentChunk: chunks.length,
    totalChunks: chunks.length,
    percent: 75,
    stageBn: 'MP3 অডিও তৈরি হচ্ছে (৬৪ kbps)...',
  });

  let encodedBlob: Blob;
  try {
    encodedBlob = encodeAudioBufferToMp3Blob(stitchedMeta.buffer, 64);
  } catch (err) {
    console.warn(
      '[DeeVox] MP3 encoding failed, falling back to WAV:',
      err
    );
    encodedBlob = encodeAudioBufferToWavBlob(stitchedMeta.buffer);
  }

  const durationSec = Number(stitchedMeta.buffer.duration.toFixed(2));
  const previewUrl = URL.createObjectURL(encodedBlob);

  return {
    blob: encodedBlob,
    durationSec,
    previewUrl,
    sentenceTimings,
    partDurationsSec: stitchedMeta.chunkDurationsSec.map((d) => round3(d)),
  };
}

/**
 * Legacy text-only helper kept for backward compatibility.
 */
export async function generateAndStitchDeeVoxAudio(
  text: string,
  options: DeeVoxOptions = DEFAULT_DEEVOX_OPTIONS,
  onProgress?: (progress: DeeVoxProgress) => void,
  signal?: AbortSignal
): Promise<StitchedDeeVoxResult> {
  const chunks = splitTextForDeeVox(text, 820);
  if (chunks.length === 0) {
    throw new Error('অডিও রেকর্ড করার জন্য গল্পের বাংলা পাঠ্য আবশ্যক।');
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const decodeCtx = new AudioCtx();
  const decodedBuffers: AudioBuffer[] = [];

  try {
    for (let i = 0; i < chunks.length; i++) {
      if (signal?.aborted) {
        throw new Error('অটো-রেকর্ডিং বাতিল করা হয়েছে।');
      }

      onProgress?.({
        currentChunk: i + 1,
        totalChunks: chunks.length,
        percent: Math.round((i / chunks.length) * 65),
        stageBn: `DeeVox অডিও তৈরি হচ্ছে (অংশ ${toBengaliDigits(i + 1)}/${toBengaliDigits(chunks.length)})...`,
      });

      const { audioData } = await fetchSingleDeeVoxChunk(
        chunks[i],
        options,
        signal
      );
      const rawBuf = decodeBase64ToArrayBuffer(audioData);
      const decoded = await decodeCtx.decodeAudioData(rawBuf.slice(0));
      decodedBuffers.push(decoded);
    }
  } finally {
    void decodeCtx.close().catch(() => {});
  }

  if (signal?.aborted) {
    throw new Error('অটো-রেকর্ডিং বাতিল করা হয়েছে।');
  }

  onProgress?.({
    currentChunk: chunks.length,
    totalChunks: chunks.length,
    percent: 72,
    stageBn: 'অডিও ক্লিপগুলো মসৃণভাবে জোড়া দেওয়া হচ্ছে...',
  });

  const stitchedMeta = await stitchDecodedAudioBuffersWithMeta(
    decodedBuffers,
    250
  );

  onProgress?.({
    currentChunk: chunks.length,
    totalChunks: chunks.length,
    percent: 75,
    stageBn: 'MP3 অডিও তৈরি হচ্ছে (৬৪ kbps)...',
  });

  let encodedBlob: Blob;
  try {
    encodedBlob = encodeAudioBufferToMp3Blob(stitchedMeta.buffer, 64);
  } catch (err) {
    console.warn(
      '[DeeVox] MP3 encoding failed, falling back to WAV:',
      err
    );
    encodedBlob = encodeAudioBufferToWavBlob(stitchedMeta.buffer);
  }

  const durationSec = Number(stitchedMeta.buffer.duration.toFixed(2));
  const previewUrl = URL.createObjectURL(encodedBlob);

  return {
    blob: encodedBlob,
    durationSec,
    previewUrl,
    partDurationsSec: stitchedMeta.chunkDurationsSec.map((d) => round3(d)),
  };
}

export interface AutoRecordAndPublishParams {
  bookId: string;
  porbo: {
    id?: string;
    porboNumber: number;
    title: string;
    subtitle?: string;
    summary?: string;
    pages: BookPage[];
    takeawayBn?: string;
    quiz?: PorboQuizQuestion[];
    published?: boolean;
  };
  newTotalPorbos: number;
  user: User;
  options: DeeVoxOptions;
  onProgress?: (progress: DeeVoxProgress) => void;
  signal?: AbortSignal;
}

export interface AutoRecordAndPublishResult {
  porboId: string;
  audioUrl: string;
  audioDuration: number;
  syncedPages: BookPage[];
  sentenceTimings: SentenceTiming[];
}

/**
 * Full 1-click end-to-end automation:
 * 1. Generate & stitch page-aligned audio via DeeVox while capturing real per-part durations + sentence timings
 * 2. Upload resulting WAV File directly to Cloudinary (`p8motygd` / `audiobook_unsigned`)
 * 3. Apply exact per-sentence timestamps onto the episode's pages (never altering text/illustrations)
 * 4. Save `sentenceTimings` + `deevoxSettings` alongside audioUrl/audioDuration in Firestore
 */
export async function autoRecordAndPublishPorbo(
  params: AutoRecordAndPublishParams
): Promise<AutoRecordAndPublishResult> {
  const { bookId, porbo, newTotalPorbos, user, options, onProgress, signal } =
    params;

  const hasText = porbo.pages.some((pg) =>
    pg.segments.some((s) => s.text.trim().length > 0)
  );
  if (!hasText) {
    throw new Error('এই পর্বে রেকর্ড করার মতো কোনো বাংলা পাঠ্য নেই।');
  }

  // 1. DeeVox page-aligned generate & stitch with real part-duration & PCM silence alignment
  const stitched = await generateAndStitchDeeVoxAudioForPages(
    porbo.pages,
    options,
    onProgress,
    signal
  );

  try {
    if (signal?.aborted) {
      throw new Error('অটো-রেকর্ডিং বাতিল করা হয়েছে।');
    }

    // 2. Upload compact 64 kbps MP3 (or WAV fallback) to Cloudinary
    const isMp3 = stitched.blob.type === 'audio/mpeg';
    const fileName = `porbo-${porbo.porboNumber}-deevox-${options.voice.toLowerCase()}.${isMp3 ? 'mp3' : 'wav'}`;
    const audioFile = new File([stitched.blob], fileName, {
      type: isMp3 ? 'audio/mpeg' : 'audio/wav',
    });

    onProgress?.({
      currentChunk: 1,
      totalChunks: 1,
      percent: 78,
      stageBn: 'Cloudinary-তে কমপ্যাক্ট MP3 অডিও আপলোড হচ্ছে...',
    });

    const uploaded = await uploadAudioToCloudinary(audioFile, {
      folder: 'puthighor/audio',
      fileName,
      onProgress: (uploadPct) => {
        onProgress?.({
          currentChunk: 1,
          totalChunks: 1,
          percent: Math.min(94, 78 + Math.round(uploadPct * 0.16)),
          stageBn: `Cloudinary আপলোড হচ্ছে (${toBengaliDigits(uploadPct)}%)...`,
        });
      },
    });

    const actualDurationSec =
      uploaded.duration > 0 ? uploaded.duration : stitched.durationSec;

    // 3. Reconcile exact sentenceTimings with Cloudinary's reported media duration if needed
    let finalTimings = stitched.sentenceTimings ?? [];
    if (
      finalTimings.length > 0 &&
      stitched.durationSec > 0 &&
      actualDurationSec > 0 &&
      Math.abs(actualDurationSec - stitched.durationSec) > 0.05
    ) {
      finalTimings = scaleSentenceTimings(
        finalTimings,
        actualDurationSec / stitched.durationSec
      );
    }

    const syncedPages =
      finalTimings.length > 0
        ? applySentenceTimingsToPages(porbo.pages, finalTimings)
        : recalculatePageTimestampsForDuration(porbo.pages, actualDurationSec);

    // 4. Save & publish directly to Firestore (storing exact sentenceTimings + deevoxSettings)
    onProgress?.({
      currentChunk: 1,
      totalChunks: 1,
      percent: 96,
      stageBn: 'Firestore-এ পর্ব ও প্রকৃত বাক্য-সিঙ্ক টাইমস্ট্যাম্প সেভ হচ্ছে...',
    });

    const deevoxSettings: PorboDeeVoxSettings = {
      voice: options.voice,
      mood: options.mood,
      accent: options.accent || 'Bengali',
    };

    const publishInput: PublishPorboInput = {
      id: porbo.id,
      porboNumber: porbo.porboNumber,
      title: porbo.title,
      subtitle: porbo.subtitle,
      summary: porbo.summary,
      audioUrl: uploaded.secureUrl,
      audioDuration: actualDurationSec,
      pages: syncedPages,
      sentenceTimings: finalTimings.length > 0 ? finalTimings : undefined,
      deevoxSettings,
      ...(porbo.takeawayBn !== undefined ? { takeawayBn: porbo.takeawayBn } : {}),
      ...(porbo.quiz !== undefined ? { quiz: porbo.quiz } : {}),
      published: porbo.published ?? true,
    };

    const porboId = await publishPorboToFirestore(
      bookId,
      publishInput,
      newTotalPorbos,
      user
    );

    onProgress?.({
      currentChunk: 1,
      totalChunks: 1,
      percent: 100,
      stageBn: 'সম্পন্ন! অডিও ও প্রকৃত বাক্য-সিঙ্ক টাইমস্ট্যাম্প সংরক্ষিত হয়েছে।',
    });

    return {
      porboId,
      audioUrl: uploaded.secureUrl,
      audioDuration: actualDurationSec,
      syncedPages,
      sentenceTimings: finalTimings,
    };
  } finally {
    URL.revokeObjectURL(stitched.previewUrl);
  }
}

export interface ResyncPorboParams {
  bookId: string;
  porbo: {
    id: string;
    porboNumber: number;
    title: string;
    subtitle?: string;
    summary?: string;
    pages: BookPage[];
    takeawayBn?: string;
    quiz?: PorboQuizQuestion[];
    published?: boolean;
    deevoxSettings?: PorboDeeVoxSettings;
  };
  totalPorbos: number;
  user: User;
  fallbackOptions: DeeVoxOptions;
  onProgress?: (progress: DeeVoxProgress) => void;
  signal?: AbortSignal;
}

/**
 * Admin "Sync ঠিক করুন" action:
 * Re-runs DeeVox part-duration + acoustic silence alignment for an existing episode
 * that has audio but no `sentenceTimings`, WITHOUT altering any text, pages, or illustrations,
 * and preserves the episode's stored voice/mood settings when present.
 */
export async function resyncPorboWithDeeVox(
  params: ResyncPorboParams
): Promise<AutoRecordAndPublishResult> {
  const effectiveOptions = resolvePorboDeeVoxOptions(
    params.porbo.deevoxSettings,
    params.fallbackOptions
  );

  return autoRecordAndPublishPorbo({
    bookId: params.bookId,
    porbo: {
      id: params.porbo.id,
      porboNumber: params.porbo.porboNumber,
      title: params.porbo.title,
      subtitle: params.porbo.subtitle,
      summary: params.porbo.summary,
      pages: params.porbo.pages,
      ...(params.porbo.takeawayBn !== undefined
        ? { takeawayBn: params.porbo.takeawayBn }
        : {}),
      ...(params.porbo.quiz !== undefined ? { quiz: params.porbo.quiz } : {}),
      published: params.porbo.published,
    },
    newTotalPorbos: params.totalPorbos,
    user: params.user,
    options: effectiveOptions,
    onProgress: params.onProgress,
    signal: params.signal,
  });
}
