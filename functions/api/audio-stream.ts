/**
 * Cloudflare Pages Function: POST /api/audio-stream & OPTIONS /api/audio-stream
 *
 * Protected server-side audiobook audio proxy:
 * - Resolves the episode's audioUrl directly from Firestore (so raw Cloudinary links are never requested by the player)
 * - Strictly validates the resolved URL against our Cloudinary account allowlist (anti-SSRF)
 * - Rejects GET/HEAD, direct browser navigation, external origins, and requests without the custom player header
 * - Streams audio bytes through a zero-buffering per-request XOR TransformStream as `application/octet-stream`
 *   with `Cache-Control: no-store` so browser downloaders, IDM, and Network-tab "Save Response" cannot save playable audio.
 */

interface CfPagesContext {
  request: Request;
  env?: Record<string, unknown>;
}

const FIRESTORE_PROJECT_ID = 'audio-storybook';
const STREAM_SALT = 'Puthighor::ProtectedAudio::2026';
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_NONCE_RE = /^[a-f0-9]{16,64}$/i;

function isAllowedOrigin(origin: string | null, requestUrl?: string): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    if (requestUrl) {
      const reqOrigin = new URL(requestUrl).origin;
      if (parsed.origin === reqOrigin) return true;
    }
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
    return false;
  } catch {
    return false;
  }
}

const CLOUDINARY_MEDIA_PATH_RE = /^\/[a-zA-Z0-9_-]{2,64}\/(video|raw)\/upload\//;

function isAllowedCloudinaryUrl(rawUrl: string): boolean {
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

function toCompactCloudinaryUrl(rawUrl: string): string {
  if (!isAllowedCloudinaryUrl(rawUrl)) return rawUrl;
  const marker = '/video/upload/';
  const idx = rawUrl.indexOf(marker);
  if (idx === -1 || !rawUrl.toLowerCase().endsWith('.wav')) return rawUrl;
  const prefix = rawUrl.slice(0, idx + marker.length);
  const suffix = rawUrl.slice(idx + marker.length);
  if (suffix.startsWith('br_')) return rawUrl;
  return `${prefix}br_96k/${suffix.slice(0, -4)}.mp3`;
}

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

function mimeToFormatCode(contentType: string | null, url: string): string {
  const ct = (contentType ?? '').toLowerCase();
  if (ct.includes('mpeg') || ct.includes('mp3')) return 'mpeg';
  if (ct.includes('wav')) return 'wav';
  if (ct.includes('ogg')) return 'ogg';
  if (ct.includes('mp4') || ct.includes('aac') || ct.includes('m4a')) return 'mp4';
  if (ct.includes('webm')) return 'webm';
  return url.toLowerCase().endsWith('.wav') ? 'wav' : 'mpeg';
}

function buildCorsHeaders(
  origin: string | null,
  requestUrl: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Puthighor-Stream',
    'Access-Control-Expose-Headers': 'X-Stream-Format',
    Vary: 'Origin',
  };
  if (origin && isAllowedOrigin(origin, requestUrl)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export async function onRequestGet(): Promise<Response> {
  return new Response('Forbidden', {
    status: 403,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function onRequestOptions(
  context: CfPagesContext
): Promise<Response> {
  const origin = context.request.headers.get('Origin');
  if (!isAllowedOrigin(origin, context.request.url)) {
    return new Response(null, { status: 403 });
  }
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(origin, context.request.url),
  });
}

export async function onRequestPost(
  context: CfPagesContext
): Promise<Response> {
  const req = context.request;
  const reqUrl = req.url;
  const origin = req.headers.get('Origin');
  const referer = req.headers.get('Referer');
  const fetchDest = (req.headers.get('Sec-Fetch-Dest') ?? '').toLowerCase();
  const streamHeader = req.headers.get('X-Puthighor-Stream');

  // Block direct document navigation, download managers, and unauthorized cross-site requests
  if (fetchDest === 'document' || streamHeader !== '1') {
    return new Response('Forbidden', { status: 403 });
  }
  let refererOrigin: string | null = null;
  if (referer) {
    try {
      refererOrigin = new URL(referer).origin;
    } catch {
      refererOrigin = null;
    }
  }
  const effectiveOrigin = origin || refererOrigin;
  if (!isAllowedOrigin(effectiveOrigin, reqUrl)) {
    return new Response('Forbidden', { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return new Response('Bad Request', { status: 400 });
  }

  const bookId = typeof body.bookId === 'string' ? body.bookId.trim() : '';
  const porboId = typeof body.porboId === 'string' ? body.porboId.trim() : '';
  const nonce = typeof body.nonce === 'string' ? body.nonce.trim() : '';

  if (
    !SAFE_ID_RE.test(bookId) ||
    !SAFE_ID_RE.test(porboId) ||
    !SAFE_NONCE_RE.test(nonce)
  ) {
    return new Response('Invalid request parameters', { status: 400 });
  }

  // Resolve the episode's audioUrl server-side from Firestore
  const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents/books/${encodeURIComponent(bookId)}/porbos/${encodeURIComponent(porboId)}`;
  let audioUrl = '';
  try {
    const docResp = await fetch(firestoreUrl, {
      headers: { Accept: 'application/json' },
    });
    if (!docResp.ok) {
      return new Response('Not Found', { status: 404 });
    }
    const docJson = (await docResp.json()) as {
      fields?: {
        audioUrl?: { stringValue?: string };
        published?: { booleanValue?: boolean };
      };
    };
    if (docJson.fields?.published?.booleanValue === false) {
      return new Response('Forbidden', { status: 403 });
    }
    audioUrl = (docJson.fields?.audioUrl?.stringValue ?? '').trim();
  } catch {
    return new Response('Upstream lookup failed', { status: 502 });
  }

  if (!isAllowedCloudinaryUrl(audioUrl)) {
    return new Response('Audio source unavailable', { status: 404 });
  }

  // Prefer compact 96kbps MP3 stream for WAV uploads (8x smaller, identical duration)
  const compactUrl = toCompactCloudinaryUrl(audioUrl);
  let upstream: Response | null = null;
  let resolvedUpstreamUrl = compactUrl;

  try {
    const first = await fetch(compactUrl);
    if (first.ok && first.body) {
      upstream = first;
    } else if (compactUrl !== audioUrl) {
      resolvedUpstreamUrl = audioUrl;
      const fallback = await fetch(audioUrl);
      if (fallback.ok && fallback.body) {
        upstream = fallback;
      }
    }
  } catch {
    if (compactUrl !== audioUrl) {
      try {
        resolvedUpstreamUrl = audioUrl;
        const fallback = await fetch(audioUrl);
        if (fallback.ok && fallback.body) {
          upstream = fallback;
        }
      } catch {
        upstream = null;
      }
    }
  }

  if (!upstream || !upstream.body) {
    return new Response('Audio stream unavailable', { status: 502 });
  }

  const key = deriveKeyBytes(nonce);
  let byteOffset = 0;

  const maskTransform = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      const out = new Uint8Array(chunk.length);
      for (let i = 0; i < chunk.length; i++) {
        const pos = byteOffset + i;
        out[i] = chunk[i] ^ (key[pos & 31] ^ ((pos * 73 + 19) & 0xff));
      }
      byteOffset += chunk.length;
      controller.enqueue(out);
    },
  });

  const formatCode = mimeToFormatCode(
    upstream.headers.get('content-type'),
    resolvedUpstreamUrl
  );

  return new Response(upstream.body.pipeThrough(maskTransform), {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'inline',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'X-Stream-Format': formatCode,
      ...buildCorsHeaders(origin, reqUrl),
    },
  });
}
