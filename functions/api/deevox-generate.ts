/**
 * Cloudflare Pages Function: POST /api/deevox-generate & OPTIONS /api/deevox-generate
 * Zero-CORS server-side bridge to https://deevox.deenora.app/api/generate-audio
 * Uses inline TypeScript interfaces so `tsc --noEmit` passes without `@cloudflare/workers-types`.
 */

interface CfPagesContext {
  request: Request;
  env?: Record<string, unknown>;
}

const DEEVOX_ENDPOINT = 'https://deevox.deenora.app/api/generate-audio';

const ALLOWED_VOICES = new Set(['Charon', 'Kore', 'Puck', 'Fenrir', 'Zephyr']);
const ALLOWED_MOODS = new Set([
  'Calm',
  'Empathetic',
  'Professional',
  'Excited',
  'Casual',
]);

function isAllowedOrigin(
  origin: string | null,
  requestUrl?: string
): boolean {
  if (!origin) return true;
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

function buildCorsHeaders(
  origin: string | null,
  requestUrl?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && isAllowedOrigin(origin, requestUrl)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  origin: string | null,
  requestUrl?: string
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...buildCorsHeaders(origin, requestUrl),
    },
  });
}

export async function onRequestOptions(
  context: CfPagesContext
): Promise<Response> {
  const origin = context.request.headers.get('Origin');
  if (origin && !isAllowedOrigin(origin, context.request.url)) {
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
  const origin = context.request.headers.get('Origin');
  const reqUrl = context.request.url;
  if (origin && !isAllowedOrigin(origin, reqUrl)) {
    return jsonResponse({ error: 'Origin not allowed.' }, 403, origin, reqUrl);
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await context.request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse(
      { error: 'Invalid JSON request body.' },
      400,
      origin,
      reqUrl
    );
  }

  const rawText = typeof payload.text === 'string' ? payload.text.trim() : '';
  if (!rawText || rawText.length > 1000) {
    return jsonResponse(
      { error: 'Text must be between 1 and 1000 characters.' },
      400,
      origin,
      reqUrl
    );
  }

  const voice =
    typeof payload.voice === 'string' && ALLOWED_VOICES.has(payload.voice)
      ? payload.voice
      : 'Charon';

  const mood =
    typeof payload.mood === 'string' && ALLOWED_MOODS.has(payload.mood)
      ? payload.mood
      : 'Calm';

  const accent =
    typeof payload.accent === 'string' && payload.accent.trim().length > 0
      ? payload.accent.trim().slice(0, 40)
      : 'Bengali';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);

  try {
    const upstream = await fetch(DEEVOX_ENDPOINT, {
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
      let errMessage = `DeeVox upstream error (HTTP ${upstream.status})`;
      try {
        if (contentType.includes('application/json')) {
          const errJson = (await upstream.json()) as {
            error?: string;
            message?: string;
          };
          errMessage = errJson.error || errJson.message || errMessage;
        } else {
          const errText = (await upstream.text()).trim();
          if (errText) errMessage = errText.slice(0, 220);
        }
      } catch {
        // Keep default status error message
      }
      return jsonResponse({ error: errMessage }, upstream.status, origin, reqUrl);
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
        return jsonResponse(
          { error: 'DeeVox returned an empty audio payload.' },
          502,
          origin,
          reqUrl
        );
      }

      const responsePayload: Record<string, unknown> = { audioData, mimeType };
      if (Array.isArray(data.timestamps)) {
        responsePayload.timestamps = data.timestamps;
      }
      if (Array.isArray(data.wordTimings)) {
        responsePayload.wordTimings = data.wordTimings;
      }
      if (Array.isArray(data.sentenceTimings)) {
        responsePayload.sentenceTimings = data.sentenceTimings;
      }

      return jsonResponse(responsePayload, 200, origin, reqUrl);
    }

    // Fallback if DeeVox returns raw audio bytes directly
    const bytes = new Uint8Array(await upstream.arrayBuffer());
    if (bytes.byteLength === 0) {
      return jsonResponse(
        { error: 'DeeVox returned an empty binary audio response.' },
        502,
        origin,
        reqUrl
      );
    }
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const audioData = btoa(binary);
    const mimeType = contentType.split(';')[0].trim() || 'audio/mpeg';
    return jsonResponse({ audioData, mimeType }, 200, origin, reqUrl);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return jsonResponse(
      {
        error: isAbort
          ? 'DeeVox request timed out after 45 seconds.'
          : err instanceof Error
            ? err.message.slice(0, 200)
            : 'Failed to reach DeeVox service.',
      },
      isAbort ? 504 : 502,
      origin,
      reqUrl
    );
  } finally {
    clearTimeout(timer);
  }
}
