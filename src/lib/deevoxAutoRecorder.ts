import type { User } from 'firebase/auth';
import type { BookPage } from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import { uploadAudioToCloudinary } from './cloudinary';
import {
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

export interface StitchedDeeVoxResult {
  blob: Blob;
  durationSec: number;
  previewUrl: string;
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
    // Fallback split at comma/semicolon/word boundary only if a single sentence > limit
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

async function fetchSingleDeeVoxChunk(
  chunkText: string,
  options: DeeVoxOptions,
  signal?: AbortSignal
): Promise<{ audioData: string; mimeType: string }> {
  const attempt = async (): Promise<{ audioData: string; mimeType: string }> => {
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
    };

    if (!resp.ok || !data.audioData) {
      throw new Error(
        data.error || `DeeVox অডিও তৈরি ব্যর্থ হয়েছে (HTTP ${resp.status})`
      );
    }

    return {
      audioData: data.audioData,
      mimeType: data.mimeType || 'audio/mpeg',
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

/**
 * Stitches decoded AudioBuffers smoothly into one continuous AudioBuffer
 * with a natural 250ms silence gap between chunks.
 */
async function stitchDecodedAudioBuffers(
  buffers: AudioBuffer[],
  gapMs = 250
): Promise<AudioBuffer> {
  if (buffers.length === 0) {
    throw new Error('স্ট্রিচ করার জন্য কোনো অডিও পাওয়া যায়নি।');
  }
  if (buffers.length === 1) {
    return buffers[0];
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

    for (let i = 0; i < normalizedBuffers.length; i++) {
      const buf = normalizedBuffers[i];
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
    return out;
  } finally {
    void ctx.close().catch(() => {});
  }
}

/**
 * Generates Bengali narration via `/api/deevox-generate` chunk-by-chunk,
 * decodes and stitches all audio buffers with a 250ms pause between chunks,
 * and encodes a clean 16-bit PCM WAV Blob.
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

  const stitchedBuffer = await stitchDecodedAudioBuffers(decodedBuffers, 250);
  const wavBlob = encodeAudioBufferToWavBlob(stitchedBuffer);
  const durationSec = Number(stitchedBuffer.duration.toFixed(2));
  const previewUrl = URL.createObjectURL(wavBlob);

  return {
    blob: wavBlob,
    durationSec,
    previewUrl,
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
}

/**
 * Full 1-click end-to-end automation:
 * 1. Generate & stitch audio via DeeVox
 * 2. Upload resulting WAV File directly to Cloudinary (`p8motygd` / `audiobook_unsigned`)
 * 3. Recalculate exact page & sentence timestamps from actual audio duration
 * 4. Save & publish Porbo directly to Firestore
 */
export async function autoRecordAndPublishPorbo(
  params: AutoRecordAndPublishParams
): Promise<AutoRecordAndPublishResult> {
  const { bookId, porbo, newTotalPorbos, user, options, onProgress, signal } =
    params;

  const fullText = porbo.pages
    .flatMap((pg) => pg.segments.map((s) => s.text.trim()))
    .filter(Boolean)
    .join(' ');

  if (!fullText) {
    throw new Error('এই পর্বে রেকর্ড করার মতো কোনো বাংলা পাঠ্য নেই।');
  }

  // 1. DeeVox generate & stitch
  const stitched = await generateAndStitchDeeVoxAudio(
    fullText,
    options,
    onProgress,
    signal
  );

  try {
    if (signal?.aborted) {
      throw new Error('অটো-রেকর্ডিং বাতিল করা হয়েছে।');
    }

    // 2. Upload WAV File to Cloudinary
    const fileName = `porbo-${porbo.porboNumber}-deevox-${options.voice.toLowerCase()}.wav`;
    const audioFile = new File([stitched.blob], fileName, {
      type: 'audio/wav',
    });

    onProgress?.({
      currentChunk: 1,
      totalChunks: 1,
      percent: 78,
      stageBn: 'Cloudinary-তে স্থায়ী অডিও আপলোড হচ্ছে...',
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

    // 3. Recalculate exact sentence sync timestamps across all pages
    const syncedPages = recalculatePageTimestampsForDuration(
      porbo.pages,
      actualDurationSec
    );

    // 4. Save & publish directly to Firestore
    onProgress?.({
      currentChunk: 1,
      totalChunks: 1,
      percent: 96,
      stageBn: 'Firestore-এ পর্ব ও সিঙ্ক টাইমস্ট্যাম্প সেভ হচ্ছে...',
    });

    const publishInput: PublishPorboInput = {
      id: porbo.id,
      porboNumber: porbo.porboNumber,
      title: porbo.title,
      subtitle: porbo.subtitle,
      summary: porbo.summary,
      audioUrl: uploaded.secureUrl,
      audioDuration: actualDurationSec,
      pages: syncedPages,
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
      stageBn: 'সম্পন্ন! অডিও স্থায়ীভাবে যুক্ত ও প্রকাশিত হয়েছে।',
    });

    return {
      porboId,
      audioUrl: uploaded.secureUrl,
      audioDuration: actualDurationSec,
      syncedPages,
    };
  } finally {
    URL.revokeObjectURL(stitched.previewUrl);
  }
}
