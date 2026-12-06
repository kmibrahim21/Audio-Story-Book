import { Mp3Encoder } from '@breezystack/lamejs';

const MP3_FRAME_SIZE = 1152;
const FOUR_MB_BYTES = 4 * 1024 * 1024;

/**
 * Mixes an AudioBuffer (mono or multi-channel) cleanly down to mono Int16 PCM
 * and encodes it to a compact MP3 Blob using `@breezystack/lamejs`.
 *
 * At 64 kbps mono (~0.48 MB/min vs ~10.5 MB/min WAV), Bengali voice narration
 * remains crystal-clear while reducing Cloudinary storage usage by ~15-20x.
 */
export function encodeAudioBufferToMp3Blob(
  buffer: AudioBuffer,
  bitrateKbps = 64
): Blob {
  const numChannels = Math.max(1, buffer.numberOfChannels);
  const length = buffer.length;
  const sampleRate = buffer.sampleRate;

  // Mix all channels down to mono Float32Array
  const mono = new Float32Array(length);
  if (numChannels === 1) {
    mono.set(buffer.getChannelData(0));
  } else {
    for (let ch = 0; ch < numChannels; ch++) {
      const chData = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        mono[i] += chData[i];
      }
    }
    const inv = 1 / numChannels;
    for (let i = 0; i < length; i++) {
      mono[i] *= inv;
    }
  }

  // Clamp [-1, 1] and convert to signed 16-bit PCM
  const pcm16 = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const s = Math.max(-1, Math.min(1, mono[i]));
    pcm16[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }

  const encoder = new Mp3Encoder(1, sampleRate, bitrateKbps);
  const mp3Chunks: BlobPart[] = [];

  for (let offset = 0; offset < pcm16.length; offset += MP3_FRAME_SIZE) {
    const slice = pcm16.subarray(
      offset,
      Math.min(offset + MP3_FRAME_SIZE, pcm16.length)
    );
    const encoded = encoder.encodeBuffer(slice);
    if (encoded.length > 0) {
      mp3Chunks.push(new Uint8Array(encoded));
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    mp3Chunks.push(new Uint8Array(flushed));
  }

  if (mp3Chunks.length === 0) {
    throw new Error('MP3 encoder produced empty output.');
  }

  return new Blob(mp3Chunks, { type: 'audio/mpeg' });
}

function replaceFileExtension(fileName: string, nextExt: string): string {
  const cleanExt = nextExt.startsWith('.') ? nextExt : `.${nextExt}`;
  const stripped = fileName.replace(/\.[^./\\]+$/, '');
  return `${stripped || 'media'}${cleanExt}`;
}

/**
 * Compresses heavy audio uploads to 64 kbps mono MP3 in the browser whenever:
 * - the file is a `.wav` (`audio/wav`), OR
 * - the file exceeds 4 MB.
 *
 * Returns a new `.mp3` File only if the encoded result is smaller than the original;
 * otherwise safely falls back to the original File without blocking upload.
 */
export async function compressAudioFileToMp3IfNeeded(
  file: File,
  targetBitrateKbps = 64
): Promise<File> {
  const lowerName = file.name.toLowerCase();
  const lowerType = (file.type || '').toLowerCase();
  const isWav =
    lowerName.endsWith('.wav') ||
    lowerType === 'audio/wav' ||
    lowerType === 'audio/x-wav' ||
    lowerType === 'audio/wave';

  if (!isWav && file.size <= FOUR_MB_BYTES) {
    return file;
  }

  if (typeof window === 'undefined') {
    return file;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    return file;
  }

  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const mp3Blob = encodeAudioBufferToMp3Blob(decoded, targetBitrateKbps);

    if (mp3Blob.size > 0 && mp3Blob.size < file.size) {
      return new File([mp3Blob], replaceFileExtension(file.name, '.mp3'), {
        type: 'audio/mpeg',
        lastModified: Date.now(),
      });
    }
    return file;
  } catch (err) {
    console.warn(
      '[mediaOptimizer] MP3 compression skipped, using original audio:',
      err
    );
    return file;
  } finally {
    void ctx.close().catch(() => {});
  }
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image for compression.'));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Resizes and compresses cover/illustration images on an offscreen `<canvas>`
 * into compact WebP (falling back to JPEG if WebP encoding is unavailable).
 * Typical 2–5 MB uploads shrink to ~100–250 KB with crisp visual quality.
 */
export async function compressImageFileForUpload(
  file: File,
  maxWidth = 1200,
  quality = 0.82
): Promise<File> {
  if (typeof document === 'undefined') {
    return file;
  }
  const lowerType = (file.type || '').toLowerCase();
  if (lowerType === 'image/svg+xml' || lowerType === 'image/gif') {
    return file;
  }

  try {
    const img = await loadImageElement(file);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (srcW <= 0 || srcH <= 0) {
      return file;
    }

    const scale = srcW > maxWidth ? maxWidth / srcW : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    let outBlob = await canvasToBlob(canvas, 'image/webp', quality);
    let outMime = 'image/webp';
    let outExt = '.webp';

    if (!outBlob || outBlob.type !== 'image/webp') {
      outBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
      outMime = 'image/jpeg';
      outExt = '.jpg';
    }

    if (!outBlob || outBlob.size <= 0) {
      return file;
    }

    // Keep compressed version if smaller OR if oversized image was resized down
    if (outBlob.size < file.size || scale < 1) {
      return new File([outBlob], replaceFileExtension(file.name, outExt), {
        type: outMime,
        lastModified: Date.now(),
      });
    }

    return file;
  } catch (err) {
    console.warn(
      '[mediaOptimizer] Image compression skipped, using original image:',
      err
    );
    return file;
  }
}

export function formatBytesToMb(bytes: number): string {
  return (Math.max(0, bytes) / (1024 * 1024)).toFixed(2);
}
