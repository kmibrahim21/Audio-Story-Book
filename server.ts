import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import type {
  BengaliNeuralVoice,
  BengaliTtsVoice,
  SegmentMood,
} from './src/types/story.ts';
import { resolveSentenceProsody } from './src/utils/storyProsody.ts';
import {
  AUDIO_STREAM_HEADER,
  AUDIO_STREAM_HEADER_VALUE,
  isAllowedCloudinaryAudioUrl,
  mimeToFormatCode,
  toCompactCloudinaryAudioUrl,
  transformAudioStreamChunk,
} from './src/lib/audioStreamProtection.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Allowed free HD Male Bengali storytelling neural voices (default narrator)
const ALLOWED_VOICES = new Set<BengaliNeuralVoice>([
  'bn-BD-PradeepNeural',
  'bn-IN-BashkarNeural',
]);

// Allowed per-segment neural voices for multi-voice radio-drama narration
const ALLOWED_SEGMENT_VOICES = new Set<BengaliTtsVoice>([
  'bn-BD-PradeepNeural',
  'bn-IN-BashkarNeural',
  'bn-BD-NabanitaNeural',
]);

const ALLOWED_MOODS = new Set<SegmentMood>([
  'narration',
  'suspense',
  'emotional',
  'dramatic',
  'dialogue',
]);

interface InputSegment {
  id: string;
  text: string;
  mood?: SegmentMood;
  voice?: BengaliTtsVoice;
}

interface SegmentTiming {
  id: string;
  startSec: number;
  endSec: number;
  mood: SegmentMood | 'question';
  pauseAfterMs: number;
}

interface WordTiming {
  segmentId: string;
  text: string;
  startSec: number;
  endSec: number;
}

interface CachedTtsEntry {
  cacheKey: string;
  voice: BengaliNeuralVoice;
  engine: 'edge-neural';
  durationSec: number;
  segmentTimings: SegmentTiming[];
  wordTimings: WordTiming[];
  audioBuffer: Buffer;
}

// Persistent disk cache + LRU memory cache so replaying uses zero upstream requests
const CACHE_DIR = path.resolve(__dirname, '.cache', 'bengali-tts');
const memoryCache = new Map<string, CachedTtsEntry>();
const inFlightSyntheses = new Map<string, Promise<CachedTtsEntry>>();
const MAX_MEM_ENTRIES = 80;

function ensureCacheDir(): void {
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
  } catch {
    // Fallback to memory cache if filesystem is read-only
  }
}

function resolveSafeCachePath(
  cacheKey: string,
  ext: 'mp3' | 'json'
): string | null {
  if (!/^[a-f0-9]{32,64}$/.test(cacheKey)) return null;
  const resolved = path.resolve(CACHE_DIR, `${cacheKey}.${ext}`);
  if (!resolved.startsWith(CACHE_DIR + path.sep)) return null;
  return resolved;
}

function setMemoryCache(key: string, entry: CachedTtsEntry): void {
  if (memoryCache.size >= MAX_MEM_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest !== undefined) memoryCache.delete(oldest);
  }
  memoryCache.set(key, entry);
}

function readFromCache(cacheKey: string): CachedTtsEntry | null {
  const mem = memoryCache.get(cacheKey);
  if (mem) return mem;

  const mp3Path = resolveSafeCachePath(cacheKey, 'mp3');
  const metaPath = resolveSafeCachePath(cacheKey, 'json');
  if (!mp3Path || !metaPath) return null;

  try {
    if (fs.existsSync(mp3Path) && fs.existsSync(metaPath)) {
      const audioBuffer = fs.readFileSync(mp3Path);
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Omit<
        CachedTtsEntry,
        'audioBuffer'
      >;
      if (audioBuffer.length > 256 && meta.durationSec > 0) {
        const entry: CachedTtsEntry = { ...meta, audioBuffer };
        setMemoryCache(cacheKey, entry);
        return entry;
      }
    }
  } catch {
    // Ignore corrupted cache entries cleanly
  }
  return null;
}

function writeToCache(entry: CachedTtsEntry): void {
  setMemoryCache(entry.cacheKey, entry);
  const mp3Path = resolveSafeCachePath(entry.cacheKey, 'mp3');
  const metaPath = resolveSafeCachePath(entry.cacheKey, 'json');
  if (!mp3Path || !metaPath) return;

  try {
    ensureCacheDir();
    fs.writeFileSync(mp3Path, entry.audioBuffer);
    const { audioBuffer: _ignored, ...meta } = entry;
    fs.writeFileSync(metaPath, JSON.stringify(meta), 'utf8');
  } catch {
    // Ignore disk write issues; memory cache remains active
  }
}

/**
 * Generates clean silent MPEG-2 Layer 3 frames matching AUDIO_24KHZ_96KBITRATE_MONO_MP3
 * (24kHz, 96kbps, mono: 288 bytes = exact 24ms per frame) for natural inter-sentence pauses.
 */
function createSilent96kMp3Buffer(durationMs: number): {
  buffer: Buffer;
  actualDurationSec: number;
} {
  if (durationMs < 24) {
    return { buffer: Buffer.alloc(0), actualDurationSec: 0 };
  }
  const frameDurationMs = 24; // 576 samples / 24000 Hz = 0.024s
  const frameSize = 288; // (576 / 8) * 96000 / 24000 = 288 bytes
  const frameCount = Math.max(1, Math.round(durationMs / frameDurationMs));

  // Header: 0xFF 0xF3 (MPEG2 Layer3), 0xA4 (96kbps, 24kHz, padding=0), 0xC4 (mono)
  const singleFrame = Buffer.alloc(frameSize);
  singleFrame[0] = 0xff;
  singleFrame[1] = 0xf3;
  singleFrame[2] = 0xa4;
  singleFrame[3] = 0xc4;

  const frames: Buffer[] = [];
  for (let i = 0; i < frameCount; i++) {
    frames.push(singleFrame);
  }
  return {
    buffer: Buffer.concat(frames),
    actualDurationSec: (frameCount * frameDurationMs) / 1000,
  };
}

/**
 * Computes exact MP3 duration in seconds by walking MPEG audio frame headers.
 */
function computeMp3DurationSec(buf: Buffer): number {
  const BITRATES_V1_L3 = [
    0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0,
  ];
  const BITRATES_V2_L3 = [
    0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0,
  ];
  const SAMPLE_RATES: Record<number, number[]> = {
    3: [44100, 48000, 32000],
    2: [22050, 24000, 16000],
    0: [11025, 12000, 8000],
  };

  let offset = 0;
  if (
    buf.length >= 10 &&
    buf[0] === 0x49 &&
    buf[1] === 0x44 &&
    buf[2] === 0x33
  ) {
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    offset = 10 + tagSize;
  }

  let totalSec = 0;
  let frameCount = 0;

  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff || (buf[offset + 1] & 0xe0) !== 0xe0) {
      offset += 1;
      continue;
    }

    const version = (buf[offset + 1] >> 3) & 3;
    const layer = (buf[offset + 1] >> 1) & 3;
    const brIdx = (buf[offset + 2] >> 4) & 15;
    const srIdx = (buf[offset + 2] >> 2) & 3;
    const padding = (buf[offset + 2] >> 1) & 1;

    if (
      version === 1 ||
      layer !== 1 ||
      brIdx === 0 ||
      brIdx === 15 ||
      srIdx === 3
    ) {
      offset += 1;
      continue;
    }

    const bitrateKbps =
      version === 3 ? BITRATES_V1_L3[brIdx] : BITRATES_V2_L3[brIdx];
    const sampleRate = SAMPLE_RATES[version]?.[srIdx] ?? 24000;
    const samplesPerFrame = version === 3 ? 1152 : 576;
    const frameLength = Math.floor(
      ((samplesPerFrame / 8) * bitrateKbps * 1000) / sampleRate + padding
    );

    if (frameLength < 4 || offset + frameLength > buf.length) {
      break;
    }

    totalSec += samplesPerFrame / sampleRate;
    frameCount += 1;
    offset += frameLength;
  }

  if (frameCount > 0 && totalSec > 0) {
    return totalSec;
  }
  // 96kbps CBR = 12000 bytes/sec fallback
  return Math.max(0.5, buf.length / 12000);
}

function stripId3Header(buf: Buffer): Buffer {
  if (
    buf.length >= 10 &&
    buf[0] === 0x49 &&
    buf[1] === 0x44 &&
    buf[2] === 0x33
  ) {
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    if (10 + tagSize < buf.length) {
      return buf.subarray(10 + tagSize);
    }
  }
  return buf;
}

/**
 * Synthesizes a single Bengali sentence via Microsoft Edge HD Neural TTS (`msedge-tts` v2)
 * using 24kHz 96kbps mono MP3 + exact WordBoundary timestamps on the new Edge endpoint.
 */
async function synthesizeSentenceViaMsEdge(
  tts: MsEdgeTTS,
  text: string,
  rate: string,
  pitch: string
): Promise<{
  audio: Buffer;
  durationSec: number;
  words: { text: string; startSec: number; endSec: number }[];
}> {
  const { audioStream, metadataStream } = tts.toStream(text, {
    rate,
    pitch,
  });

  const audioChunks: Buffer[] = [];
  const words: { text: string; startSec: number; endSec: number }[] = [];

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve();
    };

    const timeout = setTimeout(() => {
      finish(new Error('Edge TTS stream timed out after 15s'));
    }, 15000);

    audioStream.on('data', (chunk: Buffer) => {
      audioChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    audioStream.on('end', () => {
      clearTimeout(timeout);
      finish();
    });
    audioStream.on('error', (err: unknown) => {
      clearTimeout(timeout);
      finish(err);
    });

    metadataStream?.on('data', (raw: Buffer) => {
      try {
        const parsed = JSON.parse(raw.toString('utf8')) as {
          Metadata?: {
            Type?: string;
            Data?: {
              Offset?: number;
              Duration?: number;
              text?: { Text?: string };
            };
          }[];
        };
        for (const item of parsed.Metadata ?? []) {
          if (
            item.Type === 'WordBoundary' &&
            typeof item.Data?.Offset === 'number' &&
            typeof item.Data?.Duration === 'number'
          ) {
            words.push({
              text: item.Data.text?.Text ?? '',
              startSec: item.Data.Offset / 1e7,
              endSec: (item.Data.Offset + item.Data.Duration) / 1e7,
            });
          }
        }
      } catch {
        // Ignore non-JSON metadata frames
      }
    });
  });

  const audio = stripId3Header(Buffer.concat(audioChunks));
  if (audio.length < 256) {
    throw new Error('Edge TTS returned an empty audio buffer.');
  }
  const durationSec = computeMp3DurationSec(audio);
  return { audio, durationSec, words };
}

async function synthesizeSegments(
  cacheKey: string,
  voice: BengaliNeuralVoice,
  segments: InputSegment[]
): Promise<CachedTtsEntry> {
  const existing = inFlightSyntheses.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    const uniqueVoices = Array.from(
      new Set<BengaliTtsVoice>([
        voice,
        ...segments.map((seg) => seg.voice ?? voice),
      ])
    );
    const ttsPool = new Map<BengaliTtsVoice, MsEdgeTTS>();

    try {
      // Pre-connect unique voices for this page in parallel so voice switching adds zero extra latency
      await Promise.all(
        uniqueVoices.map(async (targetVoice) => {
          const instance = new MsEdgeTTS();
          try {
            await instance.setMetadata(
              targetVoice,
              OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3,
              { wordBoundaryEnabled: true }
            );
            ttsPool.set(targetVoice, instance);
          } catch (err) {
            try {
              instance.close();
            } catch {
              // Ignore close errors
            }
            if (targetVoice === voice) {
              throw err;
            }
            console.warn(
              `[/api/bengali-tts] Secondary voice ${targetVoice} unavailable, falling back to ${voice}`
            );
          }
        })
      );

      const primaryTts = ttsPool.get(voice);
      if (!primaryTts) {
        throw new Error(`Failed to initialize primary voice ${voice}`);
      }

      const audioParts: Buffer[] = [];
      const segmentTimings: SegmentTiming[] = [];
      const wordTimings: WordTiming[] = [];
      let cursorSec = 0;

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const requestedVoice = seg.voice ?? voice;
        const activeTts = ttsPool.get(requestedVoice) ?? primaryTts;
        const activeVoice: BengaliTtsVoice = ttsPool.has(requestedVoice)
          ? requestedVoice
          : voice;
        const prosody = resolveSentenceProsody(seg.text, seg.mood, activeVoice);
        const segStartSec = cursorSec;

        const res = await synthesizeSentenceViaMsEdge(
          activeTts,
          seg.text,
          prosody.edgeRate,
          prosody.edgePitch
        );

        audioParts.push(res.audio);
        cursorSec += res.durationSec;

        for (const w of res.words) {
          wordTimings.push({
            segmentId: seg.id,
            text: w.text,
            startSec: Number((segStartSec + w.startSec).toFixed(3)),
            endSec: Number((segStartSec + w.endSec).toFixed(3)),
          });
        }

        // Natural 350ms–500ms inter-sentence breath pause (clean matching 96kbps silence)
        const isLast = i === segments.length - 1;
        const pauseMs = isLast
          ? Math.min(260, prosody.pauseAfterMs)
          : prosody.pauseAfterMs;
        const pause = createSilent96kMp3Buffer(pauseMs);
        if (pause.buffer.length > 0) {
          audioParts.push(pause.buffer);
          cursorSec += pause.actualDurationSec;
        }

        segmentTimings.push({
          id: seg.id,
          startSec: Number(segStartSec.toFixed(3)),
          endSec: Number(cursorSec.toFixed(3)),
          mood: prosody.mood,
          pauseAfterMs: prosody.pauseAfterMs,
        });
      }

      const audioBuffer = Buffer.concat(audioParts);
      const entry: CachedTtsEntry = {
        cacheKey,
        voice,
        engine: 'edge-neural',
        durationSec: Number(cursorSec.toFixed(3)),
        segmentTimings,
        wordTimings,
        audioBuffer,
      };

      writeToCache(entry);
      return entry;
    } finally {
      for (const instance of ttsPool.values()) {
        try {
          instance.close();
        } catch {
          // Ignore close errors
        }
      }
    }
  })();

  inFlightSyntheses.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightSyntheses.delete(cacheKey);
  }
}

function parseAllowedVoice(raw: unknown): BengaliNeuralVoice {
  if (
    typeof raw === 'string' &&
    ALLOWED_VOICES.has(raw as BengaliNeuralVoice)
  ) {
    return raw as BengaliNeuralVoice;
  }
  return 'bn-BD-PradeepNeural';
}

function parseAllowedSegmentVoice(
  raw: unknown,
  fallback: BengaliNeuralVoice
): BengaliTtsVoice {
  if (
    typeof raw === 'string' &&
    ALLOWED_SEGMENT_VOICES.has(raw as BengaliTtsVoice)
  ) {
    return raw as BengaliTtsVoice;
  }
  return fallback;
}

function parseAllowedMood(raw: unknown): SegmentMood | undefined {
  if (typeof raw === 'string' && ALLOWED_MOODS.has(raw as SegmentMood)) {
    return raw as SegmentMood;
  }
  return undefined;
}

function computeCacheKey(
  voice: BengaliNeuralVoice,
  segments: InputSegment[]
): string {
  const payload = JSON.stringify({
    v: 5, // v5: HD 96kbps msedge-tts multi-voice radio-drama narration (Pradeep/Bashkar/Nabanita)
    voice,
    segments: segments.map((s) => ({
      id: s.id,
      text: s.text,
      mood: s.mood ?? null,
      voice: s.voice ?? voice,
    })),
  });
  return crypto
    .createHash('sha256')
    .update(payload, 'utf8')
    .digest('hex')
    .slice(0, 40);
}

async function startServer() {
  ensureCacheDir();
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      narration: 'hd-msedge-neural-bengali-male',
      defaultVoice: 'bn-BD-PradeepNeural',
      voices: Array.from(ALLOWED_SEGMENT_VOICES),
    });
  });

  /**
   * POST /api/bengali-tts
   * Free HD 96kbps Microsoft Edge Neural Bengali narration (`bn-BD-PradeepNeural` /
   * `bn-IN-BashkarNeural` / `bn-BD-NabanitaNeural`) with per-segment radio-drama voice
   * routing, exact WordBoundary timings, and disk+memory caching.
   */
  app.post('/api/bengali-tts', async (req, res) => {
    const voice = parseAllowedVoice(req.body?.voice);

    let segments: InputSegment[] = [];
    if (Array.isArray(req.body?.segments) && req.body.segments.length > 0) {
      if (req.body.segments.length > 120) {
        res.status(400).json({ error: 'Too many segments in one request.' });
        return;
      }
      for (let i = 0; i < req.body.segments.length; i++) {
        const item = req.body.segments[i] as Record<string, unknown>;
        const text =
          typeof item?.text === 'string' ? item.text.trim() : '';
        const id =
          typeof item?.id === 'string' && item.id.trim().length > 0
            ? item.id.trim().slice(0, 64)
            : `seg-${i}`;
        const mood = parseAllowedMood(item?.mood);
        const segVoice = parseAllowedSegmentVoice(item?.voice, voice);
        if (text) {
          segments.push({ id, text, mood, voice: segVoice });
        }
      }
    } else if (typeof req.body?.text === 'string' && req.body.text.trim()) {
      segments = [
        {
          id: 'single',
          text: req.body.text.trim(),
          mood: parseAllowedMood(req.body?.mood),
          voice: parseAllowedSegmentVoice(req.body?.segmentVoice, voice),
        },
      ];
    }

    const totalChars = segments.reduce((sum, s) => sum + s.text.length, 0);
    if (segments.length === 0 || totalChars > 12000) {
      res
        .status(400)
        .json({ error: 'Invalid or overly long Bengali narration text.' });
      return;
    }

    const cacheKey = computeCacheKey(voice, segments);
    const cached = readFromCache(cacheKey);
    if (cached) {
      res.json({
        audioUrl: `/api/bengali-tts/audio/${cached.cacheKey}.mp3`,
        voice: cached.voice,
        engine: cached.engine,
        durationSec: cached.durationSec,
        segmentTimings: cached.segmentTimings,
        wordTimings: cached.wordTimings,
        cached: true,
      });
      return;
    }

    try {
      const entry = await synthesizeSegments(cacheKey, voice, segments);
      res.json({
        audioUrl: `/api/bengali-tts/audio/${entry.cacheKey}.mp3`,
        voice: entry.voice,
        engine: entry.engine,
        durationSec: entry.durationSec,
        segmentTimings: entry.segmentTimings,
        wordTimings: entry.wordTimings,
        cached: false,
      });
    } catch (err) {
      const detail =
        err instanceof Error ? err.message : 'Unknown Edge-TTS upstream error';
      console.error('[/api/bengali-tts] Edge-TTS synthesis failed:', detail);
      res.status(503).json({
        error: 'HD Edge-TTS synthesis failed.',
        details: detail.slice(0, 200),
      });
    }
  });

  /**
   * GET /api/bengali-tts/audio/:filename
   * Streams clean HD 96kbps audio/mpeg bytes only to same-origin player requests
   * (blocks direct tab navigation / right-click download links).
   */
  app.get('/api/bengali-tts/audio/:filename', (req, res) => {
    const fetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
    const fetchMode = String(req.headers['sec-fetch-mode'] || '').toLowerCase();
    const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    const customStreamHdr = req.headers[AUDIO_STREAM_HEADER.toLowerCase()];

    if (
      fetchDest === 'document' ||
      fetchMode === 'navigate' ||
      (fetchSite && fetchSite !== 'same-origin') ||
      (!customStreamHdr && !req.headers.referer)
    ) {
      res.status(403).send('Forbidden');
      return;
    }

    const filename = String(req.params.filename || '');
    const match = /^([a-f0-9]{32,64})\.mp3$/.exec(filename);
    if (!match) {
      res.status(400).send('Invalid audio key.');
      return;
    }

    const cacheKey = match[1];
    const cached = readFromCache(cacheKey);
    if (!cached) {
      res.status(404).send('Audio not found.');
      return;
    }

    const buf = cached.audioBuffer;
    const range = req.headers.range;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');

    if (range) {
      const rangeMatch = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (rangeMatch) {
        const start = Number(rangeMatch[1]);
        const end = rangeMatch[2]
          ? Math.min(buf.length - 1, Number(rangeMatch[2]))
          : buf.length - 1;
        if (start >= 0 && start <= end && start < buf.length) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${buf.length}`);
          res.setHeader('Content-Length', String(end - start + 1));
          res.send(buf.subarray(start, end + 1));
          return;
        }
      }
    }

    res.setHeader('Content-Length', String(buf.length));
    res.send(buf);
  });

  /**
   * POST /api/gemini-tts
   * Server-side emotional male Bengali audiobook narration using Gemini 3.8 Flash Lite TTS.
   * Used inside the Admin Creator Studio to generate studio audio before uploading permanently to Cloudinary.
   */
  const ALLOWED_GEMINI_VOICES = new Set([
    'Charon',
    'Fenrir',
    'Puck',
    'Kore',
    'Zephyr',
  ]);

  function splitTextForGeminiTts(rawText: string, maxChunkChars = 1100): string[] {
    const sentences = rawText
      .replace(/\s+/g, ' ')
      .trim()
      .split(/(?<=[।?!])\s+/)
      .filter(Boolean);
    const chunks: string[] = [];
    let current = '';
    for (const s of sentences) {
      if (current && current.length + s.length + 1 > maxChunkChars) {
        chunks.push(current.trim());
        current = s;
      } else {
        current = current ? `${current} ${s}` : s;
      }
    }
    if (current.trim()) chunks.push(current.trim());
    return chunks.slice(0, 8);
  }

  function mergeWavClips(wavBuffers: Buffer[]): {
    wav: Buffer;
    durationSec: number;
  } {
    if (wavBuffers.length === 0) {
      return { wav: Buffer.alloc(0), durationSec: 0 };
    }
    const pcmParts: Buffer[] = [];
    let sampleRate = 24000;
    let numChannels = 1;
    let bitsPerSample = 16;

    for (let i = 0; i < wavBuffers.length; i++) {
      const clip = wavBuffers[i];
      if (clip.length > 44 && clip.subarray(0, 4).toString('ascii') === 'RIFF') {
        if (i === 0) {
          numChannels = clip.readUInt16LE(22) || 1;
          sampleRate = clip.readUInt32LE(24) || 24000;
          bitsPerSample = clip.readUInt16LE(34) || 16;
        }
        pcmParts.push(clip.subarray(44));
      } else {
        pcmParts.push(clip);
      }
    }

    const pcmData = Buffer.concat(pcmParts);
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);

    const header = Buffer.alloc(44);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(36 + pcmData.length, 4);
    header.write('WAVE', 8, 'ascii');
    header.write('fmt ', 12, 'ascii');
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20); // PCM
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write('data', 36, 'ascii');
    header.writeUInt32LE(pcmData.length, 40);

    const durationSec = byteRate > 0 ? Number((pcmData.length / byteRate).toFixed(2)) : 0;
    return { wav: Buffer.concat([header, pcmData]), durationSec };
  }

  app.post('/api/gemini-tts', async (req, res) => {
    const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          'GEMINI_API_KEY সার্ভারে কনফিগার করা নেই। AI Studio Settings > Secrets থেকে API key যোগ করুন অথবা ফ্রি Edge Neural MP3 জেনারেটর ব্যবহার করুন।',
      });
      return;
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText || rawText.length > 8000) {
      res.status(400).json({
        error: 'গল্পের পাঠ্য খালি অথবা ৮,০০০ অক্ষরের বেশি হতে পারবে না।',
      });
      return;
    }

    const requestedVoice =
      typeof req.body?.voiceName === 'string' &&
      ALLOWED_GEMINI_VOICES.has(req.body.voiceName)
        ? req.body.voiceName
        : 'Charon';

    const stylePrompt =
      typeof req.body?.style === 'string' && req.body.style.trim().length > 0
        ? req.body.style.trim().slice(0, 260)
        : 'Deep, warm, emotionally expressive Bangladeshi Bengali male radio-drama storyteller with calm pacing and natural breath pauses';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const chunks = splitTextForGeminiTts(rawText);
      const wavClips: Buffer[] = [];

      for (const chunkText of chunks) {
        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: chunkText,
                  speechMetadata: {
                    style: stylePrompt,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: requestedVoice },
              },
            },
          },
        });

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          throw new Error('Gemini TTS returned empty audio payload.');
        }
        wavClips.push(Buffer.from(base64Audio, 'base64'));
      }

      const { wav, durationSec } = mergeWavClips(wavClips);
      if (wav.length <= 44) {
        res.status(502).json({ error: 'Gemini TTS অডিও তৈরি করতে পারেনি।' });
        return;
      }

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(wav.length));
      res.setHeader('X-Audio-Duration', String(durationSec));
      res.setHeader('Cache-Control', 'no-store');
      res.send(wav);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error('[/api/gemini-tts] error:', detail);
      const isQuota =
        detail.includes('429') || detail.includes('RESOURCE_EXHAUSTED');
      res.status(isQuota ? 429 : 502).json({
        error: isQuota
          ? 'Gemini TTS ফ্রি কোটা শেষ হয়েছে (429)। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন অথবা ফ্রি আনলিমিটেড Edge Neural MP3 বাটন ব্যবহার করুন।'
          : `Gemini TTS ব্যর্থ হয়েছে: ${detail.slice(0, 180)}`,
      });
    }
  });

  /**
   * POST & OPTIONS /api/deevox-generate
   * Local/preview mirror of Cloudflare Pages Function `functions/api/deevox-generate.ts`.
   * Zero-CORS server-side bridge to https://deevox.deenora.app/api/generate-audio.
   */
  const DEEVOX_UPSTREAM_URL = 'https://deevox.deenora.app/api/generate-audio';
  const DEEVOX_ALLOWED_VOICES = new Set([
    'Charon',
    'Kore',
    'Puck',
    'Fenrir',
    'Zephyr',
  ]);
  const DEEVOX_ALLOWED_MOODS = new Set([
    'Calm',
    'Empathetic',
    'Professional',
    'Excited',
    'Casual',
  ]);

  function isAllowedDeeVoxOrigin(
    origin: string | undefined,
    reqHost: string | undefined
  ): boolean {
    if (!origin) return true;
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname.toLowerCase();
      if (
        parsed.protocol === 'https:' &&
        (host === 'storybook.deenora.app' ||
          host === 'audio-story-book.pages.dev' ||
          host.endsWith('.audio-story-book.pages.dev'))
      ) {
        return true;
      }
      if (
        parsed.protocol === 'http:' &&
        (host === 'localhost' || host === '127.0.0.1')
      ) {
        return true;
      }
      // Allow same-origin AI Studio Cloud Run preview requests
      if (reqHost && parsed.host.toLowerCase() === reqHost.toLowerCase()) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  function applyDeeVoxCors(
    req: express.Request,
    res: express.Response
  ): boolean {
    const origin = req.headers.origin;
    const reqHost =
      (req.headers['x-forwarded-host'] as string | undefined) ||
      req.headers.host;
    if (origin && !isAllowedDeeVoxOrigin(origin, reqHost)) {
      return false;
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('Vary', 'Origin');
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }
    return true;
  }

  app.options('/api/deevox-generate', (req, res) => {
    if (!applyDeeVoxCors(req, res)) {
      res.status(403).end();
      return;
    }
    res.status(204).end();
  });

  app.post('/api/deevox-generate', async (req, res) => {
    if (!applyDeeVoxCors(req, res)) {
      res.status(403).json({ error: 'Origin not allowed.' });
      return;
    }

    const rawText =
      typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText || rawText.length > 1000) {
      res
        .status(400)
        .json({ error: 'Text must be between 1 and 1000 characters.' });
      return;
    }

    const voice =
      typeof req.body?.voice === 'string' &&
      DEEVOX_ALLOWED_VOICES.has(req.body.voice)
        ? req.body.voice
        : 'Charon';

    const mood =
      typeof req.body?.mood === 'string' &&
      DEEVOX_ALLOWED_MOODS.has(req.body.mood)
        ? req.body.mood
        : 'Calm';

    const accent =
      typeof req.body?.accent === 'string' && req.body.accent.trim().length > 0
        ? req.body.accent.trim().slice(0, 40)
        : 'Bengali';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);

    try {
      const upstream = await fetch(DEEVOX_UPSTREAM_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ text: rawText, voice, mood, accent }),
        signal: controller.signal,
      });

      const contentType = upstream.headers.get('content-type') || '';

      if (!upstream.ok) {
        let errMsg = `DeeVox upstream error (HTTP ${upstream.status})`;
        try {
          if (contentType.includes('application/json')) {
            const errJson = (await upstream.json()) as {
              error?: string;
              message?: string;
            };
            errMsg = errJson.error || errJson.message || errMsg;
          } else {
            const txt = (await upstream.text()).trim();
            if (txt) errMsg = txt.slice(0, 220);
          }
        } catch {
          // Keep default status error
        }
        res.status(upstream.status).json({ error: errMsg });
        return;
      }

      if (contentType.includes('application/json')) {
        const data = (await upstream.json()) as Record<string, unknown>;
        const audioData =
          typeof data.audioData === 'string'
            ? data.audioData
            : typeof data.audio === 'string'
              ? data.audio
              : typeof data.audioBase64 === 'string'
                ? data.audioBase64
                : '';
        const mimeType =
          typeof data.mimeType === 'string' && data.mimeType.trim()
            ? data.mimeType.trim()
            : 'audio/mpeg';

        if (!audioData) {
          res
            .status(502)
            .json({ error: 'DeeVox returned an empty audio payload.' });
          return;
        }
        const responsePayload: Record<string, unknown> = {
          audioData,
          mimeType,
        };
        if (Array.isArray(data.timestamps)) {
          responsePayload.timestamps = data.timestamps;
        }
        if (Array.isArray(data.wordTimings)) {
          responsePayload.wordTimings = data.wordTimings;
        }
        if (Array.isArray(data.sentenceTimings)) {
          responsePayload.sentenceTimings = data.sentenceTimings;
        }
        res.setHeader('Cache-Control', 'no-store');
        res.json(responsePayload);
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length === 0) {
        res
          .status(502)
          .json({ error: 'DeeVox returned an empty binary audio response.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        audioData: buf.toString('base64'),
        mimeType: contentType.split(';')[0].trim() || 'audio/mpeg',
      });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      console.error('[/api/deevox-generate] error:', err);
      res.status(isAbort ? 504 : 502).json({
        error: isAbort
          ? 'DeeVox request timed out after 45 seconds.'
          : err instanceof Error
            ? err.message.slice(0, 200)
            : 'Failed to reach DeeVox service.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  /**
   * POST /api/audio-stream (and 403 block on GET)
   * Protected, SSRF-safe, XOR-masked audiobook audio proxy mirroring `functions/api/audio-stream.ts`.
   * Resolves the episode's audioUrl server-side from Firestore so raw Cloudinary links are hidden
   * and DevTools/IDM/browser sniffers never see downloadable audio streams.
   */
  const SAFE_STREAM_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
  const SAFE_STREAM_NONCE_RE = /^[a-f0-9]{16,64}$/i;
  const FIRESTORE_PROJECT_ID = 'audio-storybook';

  app.get('/api/audio-stream', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).send('Forbidden');
  });

  app.options('/api/audio-stream', (req, res) => {
    const origin = req.headers.origin;
    const reqHost =
      (req.headers['x-forwarded-host'] as string | undefined) ||
      req.headers.host;
    if (!origin || !isAllowedDeeVoxOrigin(origin, reqHost)) {
      res.status(403).end();
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      `Content-Type, ${AUDIO_STREAM_HEADER}`
    );
    res.setHeader('Access-Control-Expose-Headers', 'X-Stream-Format');
    res.setHeader('Vary', 'Origin');
    res.status(204).end();
  });

  app.post('/api/audio-stream', async (req, res) => {
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const reqHost =
      (req.headers['x-forwarded-host'] as string | undefined) ||
      req.headers.host;
    const fetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
    const streamHeader = String(
      req.headers[AUDIO_STREAM_HEADER.toLowerCase()] || ''
    );

    if (
      fetchDest === 'document' ||
      streamHeader !== AUDIO_STREAM_HEADER_VALUE
    ) {
      res.status(403).send('Forbidden');
      return;
    }

    let effectiveOrigin = origin;
    if (!effectiveOrigin && referer) {
      try {
        effectiveOrigin = new URL(referer).origin;
      } catch {
        effectiveOrigin = undefined;
      }
    }
    if (!effectiveOrigin || !isAllowedDeeVoxOrigin(effectiveOrigin, reqHost)) {
      res.status(403).send('Forbidden');
      return;
    }

    const bookId =
      typeof req.body?.bookId === 'string' ? req.body.bookId.trim() : '';
    const porboId =
      typeof req.body?.porboId === 'string' ? req.body.porboId.trim() : '';
    const nonce =
      typeof req.body?.nonce === 'string' ? req.body.nonce.trim() : '';

    if (
      !SAFE_STREAM_ID_RE.test(bookId) ||
      !SAFE_STREAM_ID_RE.test(porboId) ||
      !SAFE_STREAM_NONCE_RE.test(nonce)
    ) {
      res.status(400).send('Invalid request parameters');
      return;
    }

    const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents/books/${encodeURIComponent(bookId)}/porbos/${encodeURIComponent(porboId)}`;
    let audioUrl = '';
    try {
      const docResp = await fetch(firestoreUrl, {
        headers: { Accept: 'application/json' },
      });
      if (!docResp.ok) {
        res.status(404).send('Not Found');
        return;
      }
      const docJson = (await docResp.json()) as {
        fields?: {
          audioUrl?: { stringValue?: string };
          published?: { booleanValue?: boolean };
        };
      };
      if (docJson.fields?.published?.booleanValue === false) {
        res.status(403).send('Forbidden');
        return;
      }
      audioUrl = (docJson.fields?.audioUrl?.stringValue ?? '').trim();
    } catch {
      res.status(502).send('Upstream lookup failed');
      return;
    }

    if (!isAllowedCloudinaryAudioUrl(audioUrl)) {
      res.status(404).send('Audio source unavailable');
      return;
    }

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });

    const compactUrl = toCompactCloudinaryAudioUrl(audioUrl);
    let upstream: Response | null = null;
    let resolvedUpstreamUrl = compactUrl;

    try {
      const first = await fetch(compactUrl, { signal: abortController.signal });
      if (first.ok && first.body) {
        upstream = first;
      } else if (compactUrl !== audioUrl) {
        resolvedUpstreamUrl = audioUrl;
        const fallback = await fetch(audioUrl, {
          signal: abortController.signal,
        });
        if (fallback.ok && fallback.body) {
          upstream = fallback;
        }
      }
    } catch {
      if (!abortController.signal.aborted && compactUrl !== audioUrl) {
        try {
          resolvedUpstreamUrl = audioUrl;
          const fallback = await fetch(audioUrl, {
            signal: abortController.signal,
          });
          if (fallback.ok && fallback.body) {
            upstream = fallback;
          }
        } catch {
          upstream = null;
        }
      }
    }

    if (!upstream || !upstream.body) {
      if (!res.headersSent) {
        res.status(502).send('Audio stream unavailable');
      }
      return;
    }

    const formatCode = mimeToFormatCode(
      upstream.headers.get('content-type'),
      resolvedUpstreamUrl
    );

    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Expose-Headers', 'X-Stream-Format');
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, private'
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Stream-Format', formatCode);

    const reader = upstream.body.getReader();
    let byteOffset = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.length > 0) {
          const masked = transformAudioStreamChunk(value, nonce, byteOffset);
          byteOffset += value.length;
          if (!res.write(Buffer.from(masked.buffer, masked.byteOffset, masked.byteLength))) {
            await new Promise<void>((resolve) => res.once('drain', resolve));
          }
        }
      }
      res.end();
    } catch {
      if (!res.writableEnded) {
        res.end();
      }
    } finally {
      reader.releaseLock();
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Puthighor server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
