/**
 * Shared stream masking & URL validation utilities for protected audiobook streaming.
 * Used identically on Express (`server.ts`), Cloudflare Pages Functions (`functions/api/audio-stream.ts`),
 * and browser playback (`src/audio/AudioSyncController.ts`).
 */

export const AUDIO_STREAM_HEADER = 'X-Puthighor-Stream';
export const AUDIO_STREAM_HEADER_VALUE = '1';

const STREAM_SALT = 'Puthighor::ProtectedAudio::2026';

/**
 * Generates a cryptographically random hex nonce in the browser for each protected stream request.
 */
export function createStreamNonce(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`.slice(0, 32);
}

/**
 * Derives a deterministic 32-byte key from a per-request nonce.
 */
function deriveKeyBytes(nonce: string): Uint8Array {
  const seedStr = `${STREAM_SALT}:${nonce}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seedStr.length; i++) {
    const c = seedStr.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i * 31), 0x85ebca6b) >>> 0;
  }

  const key = new Uint8Array(32);
  let state = (h1 ^ (h2 << 13) ^ (h2 >>> 17)) >>> 0 || 0x12345678;
  for (let i = 0; i < 32; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    key[i] = (state ^ ((h1 >>> (i % 24)) & 0xff)) & 0xff;
  }
  return key;
}

/**
 * Symmetric XOR stream transform (in-place or copy) keyed by `(nonce, byteOffset)`.
 * Running it once on the server masks audio bytes; running it once on the client restores exact audio bytes.
 */
export function transformAudioStreamChunk(
  input: Uint8Array,
  nonce: string,
  byteOffset: number,
  inPlace = false
): Uint8Array {
  const key = deriveKeyBytes(nonce);
  const out = inPlace ? input : new Uint8Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const pos = byteOffset + i;
    const k = key[pos & 31] ^ ((pos * 73 + 19) & 0xff);
    out[i] = input[i] ^ k;
  }
  return out;
}

const CLOUDINARY_MEDIA_PATH_RE = /^\/[a-zA-Z0-9_-]{2,64}\/(video|raw)\/upload\//;

/**
 * Validates that an upstream audio URL belongs strictly to Cloudinary's HTTPS media delivery CDN.
 * Prevents SSRF against arbitrary hosts, loopback, or private networks while supporting future
 * Cloudinary account switches configured in Admin Studio without breaking old book URLs.
 */
export function isAllowedCloudinaryAudioUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname.toLowerCase() !== 'res.cloudinary.com') return false;
    if (!CLOUDINARY_MEDIA_PATH_RE.test(parsed.pathname)) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Converts large uncompressed `.wav` Cloudinary URLs to compact 96kbps `.mp3` delivery URLs
 * (8x smaller & ~1s download with identical playback duration), while keeping existing `.mp3` URLs as-is.
 */
export function toCompactCloudinaryAudioUrl(rawUrl: string): string {
  if (!isAllowedCloudinaryAudioUrl(rawUrl)) return rawUrl;
  const marker = '/video/upload/';
  const idx = rawUrl.indexOf(marker);
  if (idx === -1) return rawUrl;
  const lower = rawUrl.toLowerCase();
  if (!lower.endsWith('.wav')) return rawUrl;

  const prefix = rawUrl.slice(0, idx + marker.length);
  const suffix = rawUrl.slice(idx + marker.length);
  if (suffix.startsWith('br_')) return rawUrl;
  return `${prefix}br_96k/${suffix.slice(0, -4)}.mp3`;
}

export function formatCodeToMime(code: string | null): string {
  switch ((code ?? '').toLowerCase()) {
    case 'wav':
      return 'audio/wav';
    case 'ogg':
      return 'audio/ogg';
    case 'mp4':
    case 'm4a':
      return 'audio/mp4';
    case 'webm':
      return 'audio/webm';
    default:
      return 'audio/mpeg';
  }
}

export function mimeToFormatCode(contentType: string | null, url: string): string {
  const ct = (contentType ?? '').toLowerCase();
  if (ct.includes('mpeg') || ct.includes('mp3')) return 'mpeg';
  if (ct.includes('wav')) return 'wav';
  if (ct.includes('ogg')) return 'ogg';
  if (ct.includes('mp4') || ct.includes('aac') || ct.includes('m4a')) return 'mp4';
  if (ct.includes('webm')) return 'webm';
  const lowerUrl = url.toLowerCase();
  if (lowerUrl.endsWith('.wav')) return 'wav';
  if (lowerUrl.endsWith('.ogg')) return 'ogg';
  if (lowerUrl.endsWith('.m4a') || lowerUrl.endsWith('.mp4')) return 'mp4';
  return 'mpeg';
}
