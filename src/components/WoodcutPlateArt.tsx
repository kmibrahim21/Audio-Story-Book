import React, { useEffect, useRef, useState } from 'react';
import type { WoodcutSceneId } from '../types/story';

interface WoodcutPlateArtProps {
  imageUrl?: string;
  sceneId: WoodcutSceneId;
  alt: string;
  className?: string;
  showFrame?: boolean;
  fit?: 'cover' | 'contain';
  /** Optional target width (px) to request a lightweight Cloudinary thumbnail for shelf covers */
  thumbnailWidth?: number;
  /** Load above-the-fold images eagerly; all others lazy-load natively */
  priority?: boolean;
}

const loadedImageCache = new Set<string>();
const inflightPreloads = new Map<string, Promise<void>>();

export function getOptimizedImageUrl(
  url: string,
  thumbnailWidth?: number
): string {
  if (!thumbnailWidth || thumbnailWidth <= 0) return url;
  if (!url.includes('res.cloudinary.com/') || !url.includes('/image/upload/')) {
    return url;
  }
  const marker = '/image/upload/';
  const idx = url.indexOf(marker);
  if (idx === -1) return url;
  const after = url.slice(idx + marker.length);
  // Avoid duplicating transforms if already present
  if (/^(f_auto|q_auto|w_\d+|c_)/.test(after)) {
    return url;
  }
  return `${url.slice(0, idx + marker.length)}f_auto,q_auto,w_${Math.round(thumbnailWidth)},c_limit/${after}`;
}

export function isWoodcutImageCached(
  url?: string,
  thumbnailWidth?: number
): boolean {
  if (!url) return false;
  const resolved = getOptimizedImageUrl(url, thumbnailWidth);
  return Boolean(resolved && loadedImageCache.has(resolved));
}

export function markWoodcutImageLoaded(
  url?: string,
  thumbnailWidth?: number
): void {
  if (!url) return;
  const resolved = getOptimizedImageUrl(url, thumbnailWidth);
  if (resolved) {
    loadedImageCache.add(resolved);
  }
}

export function preloadWoodcutImage(
  url?: string,
  thumbnailWidth?: number
): void {
  if (!url || typeof Image === 'undefined') return;
  const resolved = getOptimizedImageUrl(url, thumbnailWidth);
  if (
    !resolved ||
    loadedImageCache.has(resolved) ||
    inflightPreloads.has(resolved)
  ) {
    return;
  }
  const promise = new Promise<void>((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    const done = () => {
      inflightPreloads.delete(resolved);
      resolve();
    };
    img.onload = () => {
      if (img.naturalWidth > 0) {
        loadedImageCache.add(resolved);
      }
      done();
    };
    img.onerror = done;
    img.src = resolved;
  });
  inflightPreloads.set(resolved, promise);
}

/**
 * Renders either a generated high-res Bengali woodcut/lithograph image (with subtle
 * background skeleton while loading, smooth fade-in, and graceful error-only fallback)
 * or a bespoke hand-crafted archival woodcut SVG engraving plate when no image URL exists.
 */
export const WoodcutPlateArt: React.FC<WoodcutPlateArtProps> = ({
  imageUrl,
  sceneId,
  alt,
  className = '',
  showFrame = true,
  fit = 'cover',
  thumbnailWidth,
  priority = false,
}) => {
  const resolvedSrc = imageUrl
    ? getOptimizedImageUrl(imageUrl, thumbnailWidth)
    : '';
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [status, setStatus] = useState<{
    src: string;
    state: 'loading' | 'loaded' | 'error';
  }>(() => ({
    src: resolvedSrc,
    state:
      resolvedSrc && loadedImageCache.has(resolvedSrc) ? 'loaded' : 'loading',
  }));

  // Derive current state synchronously from resolvedSrc so flipping pages never flashes stale error/image state
  const effectiveState: 'none' | 'loading' | 'loaded' | 'error' = !resolvedSrc
    ? 'none'
    : loadedImageCache.has(resolvedSrc)
      ? 'loaded'
      : status.src === resolvedSrc
        ? status.state
        : 'loading';

  useEffect(() => {
    if (!resolvedSrc) return;
    if (loadedImageCache.has(resolvedSrc)) {
      setStatus({ src: resolvedSrc, state: 'loaded' });
      return;
    }
    const el = imgRef.current;
    if (el && el.complete) {
      if (el.naturalWidth > 0) {
        loadedImageCache.add(resolvedSrc);
        setStatus({ src: resolvedSrc, state: 'loaded' });
      }
      return;
    }
    setStatus((prev) =>
      prev.src === resolvedSrc ? prev : { src: resolvedSrc, state: 'loading' }
    );
  }, [resolvedSrc]);

  if (effectiveState === 'loading' || effectiveState === 'loaded') {
    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        className={`relative overflow-hidden select-none ${
          showFrame
            ? 'border border-[var(--desk-border)] bg-[var(--paper-alt)]'
            : fit === 'contain'
              ? 'bg-transparent'
              : 'bg-black/[0.03]'
        } ${className}`}
      >
        {/* Subtle paper-toned skeleton while image is downloading (never shows fallback SVG) */}
        {effectiveState === 'loading' && (
          <div
            aria-hidden="true"
            data-testid="plate-image-skeleton"
            className="absolute inset-0 animate-pulse bg-[var(--paper-bg)]/70"
          />
        )}

        <img
          key={resolvedSrc}
          ref={imgRef}
          src={resolvedSrc}
          alt={alt}
          draggable={false}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth > 0) {
              loadedImageCache.add(resolvedSrc);
              setStatus({ src: resolvedSrc, state: 'loaded' });
            } else {
              setStatus({ src: resolvedSrc, state: 'error' });
            }
          }}
          onError={() => setStatus({ src: resolvedSrc, state: 'error' })}
          className={`h-full w-full ${
            fit === 'contain' ? 'object-contain' : 'object-cover'
          } block select-none pointer-events-none transition-opacity duration-300 ease-out ${
            effectiveState === 'loaded' ? 'opacity-100' : 'opacity-0'
          }`}
          style={{ filter: 'var(--plate-filter)' }}
        />
      </div>
    );
  }

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={`relative overflow-hidden select-none ${
        showFrame
          ? 'border border-[var(--desk-border)] bg-[#F5EFE2]'
          : fit === 'contain'
            ? 'bg-transparent'
            : ''
      } ${className}`}
      role="img"
      aria-label={alt}
      style={{ filter: 'var(--plate-filter)' }}
    >
      <WoodcutSvgScene sceneId={sceneId} fit={fit} />
    </div>
  );
};

interface ScenePalette {
  paper: string;
  washTop: string;
  washMid: string;
  washLow: string;
  ink: string;
  inkSoft: string;
  accent: string;
  glow: string;
}

const PALETTES: Record<string, ScenePalette> = {
  indigo: {
    paper: '#F4EDE0',
    washTop: '#B5C4CE',
    washMid: '#6E8594',
    washLow: '#2E4352',
    ink: '#1A1C1E',
    inkSoft: '#3A434B',
    accent: '#D49A42',
    glow: '#F7DC94',
  },
  forest: {
    paper: '#F3ECE0',
    washTop: '#BAC7BE',
    washMid: '#637C71',
    washLow: '#263B34',
    ink: '#181E1B',
    inkSoft: '#35453E',
    accent: '#C98A3A',
    glow: '#F2D58B',
  },
  sepia: {
    paper: '#F4EBDA',
    washTop: '#D9C7A7',
    washMid: '#A1835E',
    washLow: '#4B3624',
    ink: '#221810',
    inkSoft: '#4E3A28',
    accent: '#B6632E',
    glow: '#F3CC7A',
  },
  dawn: {
    paper: '#F6EEE0',
    washTop: '#E4C49B',
    washMid: '#C08A62',
    washLow: '#454A54',
    ink: '#1E1A18',
    inkSoft: '#4A3F38',
    accent: '#C86D3B',
    glow: '#FAE2A8',
  },
};

function getPaletteForScene(sceneId: WoodcutSceneId): ScenePalette {
  switch (sceneId) {
    case 'compass_chart':
    case 'copper_token':
    case 'palm_manuscript':
    case 'iron_seachest':
    case 'cover_zamindar':
    case 'cover_storm_letters':
      return PALETTES.sepia;
    case 'breathing_roots':
    case 'honey_hives':
    case 'machan_tower':
    case 'golpata_wind':
    case 'boundary_pillar':
      return PALETTES.forest;
    case 'passur_dawn':
      return PALETTES.dawn;
    default:
      return PALETTES.indigo;
  }
}

const WoodcutSvgScene: React.FC<{
  sceneId: WoodcutSceneId;
  fit?: 'cover' | 'contain';
}> = ({ sceneId, fit = 'cover' }) => {
  const p = getPaletteForScene(sceneId);
  const uid = `wc-${sceneId}`;

  return (
    <svg
      viewBox="0 0 360 480"
      className="h-full w-full block"
      preserveAspectRatio={fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice'}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.washTop} stopOpacity="0.88" />
          <stop offset="52%" stopColor={p.washMid} stopOpacity="0.72" />
          <stop offset="100%" stopColor={p.washLow} stopOpacity="0.92" />
        </linearGradient>

        <radialGradient id={`${uid}-glow`} cx="50%" cy="42%" r="48%">
          <stop offset="0%" stopColor={p.glow} stopOpacity="0.95" />
          <stop offset="45%" stopColor={p.accent} stopOpacity="0.35" />
          <stop offset="100%" stopColor={p.accent} stopOpacity="0" />
        </radialGradient>

        {/* Fine diagonal woodcut hatching */}
        <pattern
          id={`${uid}-hatch`}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(35)"
        >
          <line x1="0" y1="0" x2="0" y2="6" stroke={p.ink} strokeWidth="0.7" strokeOpacity="0.22" />
        </pattern>

        {/* Dense cross-hatch for deep woodblock shadows */}
        <pattern id={`${uid}-cross`} width="7" height="7" patternUnits="userSpaceOnUse">
          <path
            d="M 0 7 L 7 0 M -1 1 L 1 -1 M 6 8 L 8 6 M 0 0 L 7 7"
            stroke={p.ink}
            strokeWidth="0.65"
            strokeOpacity="0.26"
          />
        </pattern>

        {/* Horizontal water ripples engraving */}
        <pattern id={`${uid}-water`} width="36" height="8" patternUnits="userSpaceOnUse">
          <path
            d="M 0 4 Q 9 2 18 4 T 36 4"
            fill="none"
            stroke={p.paper}
            strokeWidth="0.85"
            strokeOpacity="0.34"
          />
        </pattern>

        <clipPath id={`${uid}-plate`}>
          <rect x="24" y="24" width="312" height="432" rx="1" />
        </clipPath>
      </defs>

      {/* Archival rag paper margin */}
      <rect width="360" height="480" fill={p.paper} />

      {/* Traditional Bengali print decorative outer hairline & corner florets */}
      <rect
        x="12"
        y="12"
        width="336"
        height="456"
        fill="none"
        stroke={p.ink}
        strokeWidth="1.25"
        strokeOpacity="0.72"
      />
      <rect
        x="17"
        y="17"
        width="326"
        height="446"
        fill="none"
        stroke={p.ink}
        strokeWidth="0.6"
        strokeOpacity="0.45"
      />
      {/* Corner ornaments */}
      {[
        [17, 17],
        [343, 17],
        [17, 463],
        [343, 463],
      ].map(([cx, cy], idx) => (
        <g key={idx} transform={`translate(${cx}, ${cy})`}>
          <circle r="3.2" fill={p.paper} stroke={p.ink} strokeWidth="1" />
          <circle r="1.2" fill={p.ink} />
        </g>
      ))}

      {/* Inner Engraved Plate */}
      <g clipPath={`url(#${uid}-plate)`}>
        <rect x="24" y="24" width="312" height="432" fill={`url(#${uid}-sky)`} />
        <rect x="24" y="24" width="312" height="432" fill={`url(#${uid}-hatch)`} />
        {renderSceneArtwork(sceneId, p, uid)}
        {/* Subtle vintage paper grain overlay */}
        <rect x="24" y="24" width="312" height="432" fill={`url(#${uid}-hatch)`} opacity="0.22" />
      </g>

      {/* Crisp inner woodblock frame border */}
      <rect
        x="24"
        y="24"
        width="312"
        height="432"
        fill="none"
        stroke={p.ink}
        strokeWidth="2.1"
      />
    </svg>
  );
};

function renderSceneArtwork(sceneId: WoodcutSceneId, p: ScenePalette, uid: string) {
  switch (sceneId) {
    case 'compass_chart':
      return (
        <g>
          {/* Antique parchment map grid */}
          <rect x="24" y="24" width="312" height="432" fill="#EADCC2" />
          <g stroke={p.inkSoft} strokeWidth="0.7" strokeOpacity="0.32" fill="none">
            <path d="M24 110 H336 M24 210 H336 M24 310 H336 M24 400 H336" />
            <path d="M100 24 V456 M180 24 V456 M260 24 V456" />
            {/* River delta meandering creeks */}
            <path
              d="M40 440 C95 360 120 320 155 265 C185 215 140 160 190 90 C215 55 260 45 315 35"
              stroke={p.ink}
              strokeWidth="4.5"
              strokeOpacity="0.65"
            />
            <path
              d="M155 265 C205 245 255 255 320 215"
              stroke={p.ink}
              strokeWidth="2.6"
              strokeOpacity="0.6"
            />
            <path
              d="M140 295 C90 270 65 230 35 190"
              stroke={p.ink}
              strokeWidth="2.2"
              strokeOpacity="0.55"
            />
            {/* Red-sepia dashed expedition trail */}
            <path
              d="M72 425 C120 355 150 285 182 248 C218 225 252 228 286 210"
              stroke="#8F2D1E"
              strokeWidth="2.4"
              strokeDasharray="6 5"
            />
          </g>
          {/* X mark at Neel Kuyashar Bank */}
          <g transform="translate(278, 208)" stroke="#8F2D1E" strokeWidth="2.5">
            <circle r="13" fill="none" strokeDasharray="3 2" />
            <path d="M-6 -6 L6 6 M6 -6 L-6 6" />
          </g>
          {/* Brass Compass Rose centerpiece */}
          <g transform="translate(178, 252)">
            <circle r="86" fill={p.paper} stroke={p.ink} strokeWidth="3" />
            <circle r="76" fill="none" stroke={p.ink} strokeWidth="1.2" strokeDasharray="2 4" />
            <circle r="66" fill="#E6D2AC" stroke={p.ink} strokeWidth="1.5" />
            {/* Compass 8-point woodcut star */}
            <polygon points="0,-60 11,-11 60,0 11,11 0,60 -11,11 -60,0 -11,-11" fill={p.ink} />
            <polygon points="0,-54 7,-7 54,0 7,7 0,54 -7,7 -54,0 -7,-7" fill={p.paper} />
            <polygon points="0,-60 0,0 11,-11" fill={p.ink} />
            <polygon points="0,60 0,0 -11,11" fill={p.ink} />
            <polygon points="60,0 0,0 11,11" fill={p.ink} />
            <polygon points="-60,0 0,0 -11,-11" fill={p.ink} />
            {/* Magnetic needle */}
            <polygon points="0,-48 5,0 0,6 -5,0" fill="#8F2D1E" />
            <polygon points="0,48 5,0 0,-6 -5,0" fill={p.ink} />
            <circle r="6" fill={p.accent} stroke={p.ink} strokeWidth="1.8" />
          </g>
          {/* Folded diary edge at bottom */}
          <path d="M24 385 L336 372 L336 456 L24 456 Z" fill={p.washLow} opacity="0.24" />
        </g>
      );

    case 'breathing_roots':
      return (
        <g>
          {/* Pale crescent moon */}
          <circle cx="255" cy="96" r="24" fill={p.glow} opacity="0.88" />
          <circle cx="264" cy="90" r="22" fill={p.washTop} />
          {/* Mist ribbons */}
          <path d="M24 178 Q120 156 200 180 T336 168 L336 220 L24 220 Z" fill={p.paper} opacity="0.34" />
          {/* Gnarled Sundari trunks left & right */}
          <path d="M24 24 L112 24 C104 115 95 190 120 280 L24 280 Z" fill={p.ink} />
          <path d="M268 24 L336 24 L336 270 L248 270 C264 195 276 112 268 24 Z" fill={p.ink} />
          {/* Dark tidal water */}
          <rect x="24" y="258" width="312" height="198" fill={p.washLow} />
          <rect x="24" y="258" width="312" height="198" fill={`url(#${uid}-water)`} />
          {/* Mudbanks */}
          <path d="M24 300 Q120 288 168 355 Q110 400 24 415 Z" fill={p.ink} opacity="0.88" />
          <path d="M336 292 Q245 292 204 362 Q265 405 336 418 Z" fill={p.ink} opacity="0.88" />
          {/* Spear-like Pneumatophores (breathing roots / শ্বাসমূল) */}
          {[42, 58, 72, 86, 98, 114, 130, 145, 224, 240, 256, 270, 286, 302, 318].map(
            (x, idx) => {
              const base = idx < 8 ? 335 + (idx % 3) * 16 : 332 + (idx % 3) * 18;
              const h = 38 + (idx % 4) * 14;
              return (
                <path
                  key={x}
                  d={`M${x - 3} ${base} L${x} ${base - h} L${x + 3} ${base} Z`}
                  fill={p.ink}
                  stroke={p.paper}
                  strokeWidth="0.6"
                  strokeOpacity="0.45"
                />
              );
            }
          )}
          {/* Small boat silhouette slipping down center channel */}
          <path d="M150 284 Q180 296 210 284 L203 292 Q180 300 157 292 Z" fill={p.ink} />
          <circle cx="180" cy="276" r="4" fill={p.glow} />
        </g>
      );

    case 'lantern_signal':
      return (
        <g>
          {/* Distant eerie green-gold three-signal glow */}
          <circle cx="182" cy="202" r="76" fill={`url(#${uid}-glow)`} />
          <circle cx="182" cy="202" r="9" fill={p.glow} />
          <circle cx="182" cy="202" r="24" fill="none" stroke={p.glow} strokeWidth="1" strokeDasharray="4 4" opacity="0.7" />
          <circle cx="182" cy="202" r="42" fill="none" stroke={p.glow} strokeWidth="0.8" strokeDasharray="2 6" opacity="0.45" />
          {/* Misty creek horizon & wall of blue fog */}
          <path d="M24 230 Q180 218 336 232 L336 456 L24 456 Z" fill={p.washLow} />
          <rect x="24" y="232" width="312" height="224" fill={`url(#${uid}-water)`} />
          {/* Shimmering reflection in water */}
          {[246, 260, 276, 294, 315, 340].map((y, idx) => (
            <rect
              key={y}
              x={168 - idx * 3}
              y={y}
              width={28 + idx * 6}
              height="2.5"
              rx="1"
              fill={p.glow}
              opacity={0.78 - idx * 0.1}
            />
          ))}
          {/* Foreground overhanging Golpata fronds */}
          <g fill={p.ink}>
            <path d="M24 456 C38 355 82 285 135 235 C86 270 50 325 24 385 Z" />
            <path d="M24 456 C62 385 104 345 152 318 C100 335 55 370 24 420 Z" />
            <path d="M336 456 C320 345 280 278 228 232 C278 270 312 328 336 392 Z" />
            <path d="M336 456 C296 382 254 342 208 318 C262 338 302 372 336 420 Z" />
          </g>
          {/* Silhouetted trees along misty bank */}
          <path d="M24 232 L24 95 Q75 110 112 162 L134 232 Z" fill={p.ink} opacity="0.88" />
          <path d="M336 232 L336 88 Q282 108 244 166 L225 232 Z" fill={p.ink} opacity="0.88" />
        </g>
      );

    case 'copper_token':
      return (
        <g>
          {/* Weathered wooden mooring post */}
          <rect x="132" y="24" width="96" height="432" fill="#463527" />
          <rect x="132" y="24" width="96" height="432" fill={`url(#${uid}-cross)`} />
          <path d="M148 24 V456 M168 24 V456 M192 24 V456 M212 24 V456" stroke={p.ink} strokeWidth="1.1" opacity="0.45" />
          {/* Jute rope tied around post */}
          <g stroke="#C6A678" strokeWidth="6" fill="none">
            <path d="M126 142 Q180 156 234 140" />
            <path d="M126 156 Q180 170 234 154" />
            <path d="M180 162 L180 205" strokeWidth="4.5" />
          </g>
          {/* Hanging antique copper medallion */}
          <g transform="translate(180, 272)">
            <circle r="76" fill="#7D5A38" stroke={p.ink} strokeWidth="3.5" />
            <circle r="66" fill="#9D764D" stroke={p.ink} strokeWidth="1.4" />
            {/* Verdigris copper patina touches */}
            <path d="M-45 -35 A56 56 0 0 1 32 -45 A48 48 0 0 0 -45 -35 Z" fill="#497A6E" opacity="0.62" />
            <path d="M28 48 A56 56 0 0 1 -46 28 A46 46 0 0 0 28 48 Z" fill="#497A6E" opacity="0.55" />
            {/* Engraved Crescent Moon */}
            <path
              d="M-26 -24 A28 28 0 1 0 12 26 A22 22 0 1 1 -26 -24 Z"
              fill={p.ink}
              stroke={p.paper}
              strokeWidth="0.9"
            />
            {/* Engraved Conch Shell (Shankha) */}
            <path
              d="M12 -22 C30 -18 42 -2 34 18 C27 34 8 36 -2 24 C-8 16 -4 2 8 -2 C18 -5 22 6 16 14"
              fill="none"
              stroke={p.ink}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="0" cy="-62" r="5" fill={p.paper} stroke={p.ink} strokeWidth="2" />
          </g>
        </g>
      );

    case 'crocodile_khari':
      return (
        <g>
          {/* Dark moonlit tidal creek */}
          <rect x="24" y="24" width="312" height="165" fill={p.washMid} opacity="0.45" />
          <rect x="24" y="185" width="312" height="271" fill={p.washLow} />
          <rect x="24" y="185" width="312" height="271" fill={`url(#${uid}-water)`} />
          {/* Mangrove treeline silhouette */}
          <path
            d="M24 188 L24 115 Q58 95 92 132 Q132 104 176 138 Q228 96 276 128 Q308 106 336 120 L336 188 Z"
            fill={p.ink}
          />
          {/* Subtle glowing eyes & ridged crocodile snout breaking surface */}
          <path
            d="M72 318 C118 298 158 296 196 304 C228 310 264 316 292 325 C255 335 198 338 140 335 C104 333 82 327 72 318 Z"
            fill={p.ink}
            stroke={p.paper}
            strokeWidth="0.9"
            strokeOpacity="0.45"
          />
          {/* Back scutes ridges */}
          {[112, 130, 148, 166, 184].map((x) => (
            <path key={x} d={`M${x} 302 L${x + 6} 293 L${x + 12} 302 Z`} fill={p.ink} />
          ))}
          {/* Two steady amber-crimson eyes */}
          <circle cx="212" cy="306" r="4.5" fill="#E36D4B" />
          <circle cx="230" cy="309" r="4.5" fill="#E36D4B" />
          <circle cx="212" cy="306" r="1.8" fill={p.glow} />
          <circle cx="230" cy="309" r="1.8" fill={p.glow} />
          {/* Concentric water ripples */}
          <ellipse cx="184" cy="326" rx="126" ry="18" fill="none" stroke={p.paper} strokeWidth="1" strokeOpacity="0.4" />
          <ellipse cx="184" cy="328" rx="148" ry="26" fill="none" stroke={p.paper} strokeWidth="0.7" strokeOpacity="0.25" />
        </g>
      );

    case 'honey_hives':
      return (
        <g>
          {/* Massive arched Keora tree trunk and boughs */}
          <path
            d="M42 456 C52 330 68 235 94 148 C128 112 208 98 318 118 L312 146 C220 128 148 142 122 178 C104 265 96 355 98 456 Z"
            fill={p.ink}
          />
          {/* Hanging giant wild honeycomb */}
          <g transform="translate(216, 178)">
            <path
              d="M-54 -44 C-58 24 -28 66 0 74 C28 66 58 24 54 -44 Z"
              fill={p.accent}
              stroke={p.ink}
              strokeWidth="2.8"
            />
            <path
              d="M-46 -32 C-48 16 -22 52 0 58 C22 52 48 16 46 -32 Z"
              fill={`url(#${uid}-cross)`}
            />
            <path d="M-40 -10 H40 M-32 14 H32 M-20 36 H20" stroke={p.ink} strokeWidth="1" opacity="0.55" />
          </g>
          {/* Bamboo ladder leaning against trunk */}
          <g stroke="#D8C39E" strokeWidth="3.2">
            <line x1="88" y1="456" x2="146" y2="218" />
            <line x1="112" y1="456" x2="168" y2="222" />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => {
              const t = i / 6;
              const x1 = 92 + t * 52;
              const y1 = 434 - t * 195;
              return <line key={i} x1={x1} y1={y1} x2={x1 + 23} y2={y1 + 4} strokeWidth="2.4" />;
            })}
          </g>
          {/* Tin box tucked in root hollow */}
          <rect x="44" y="388" width="44" height="32" rx="2" fill="#C49A64" stroke={p.ink} strokeWidth="2.2" />
          <line x1="44" y1="398" x2="88" y2="398" stroke={p.ink} strokeWidth="1.8" />
        </g>
      );

    case 'machan_tower':
      return (
        <g>
          {/* Mist backdrop */}
          <circle cx="180" cy="148" r="95" fill={`url(#${uid}-glow)`} opacity="0.55" />
          {/* Tall mangrove support stilts & Machang hut */}
          <g stroke={p.ink} strokeWidth="5.5" strokeLinecap="round">
            <line x1="118" y1="456" x2="132" y2="218" />
            <line x1="242" y1="456" x2="228" y2="218" />
            <line x1="158" y1="456" x2="162" y2="224" strokeWidth="3.5" />
            <line x1="204" y1="456" x2="198" y2="224" strokeWidth="3.5" />
            {/* Cross braces */}
            <line x1="125" y1="340" x2="236" y2="288" strokeWidth="2.8" />
            <line x1="236" y1="340" x2="125" y2="288" strokeWidth="2.8" />
          </g>
          {/* Elevated wooden platform & thatched Golpata roof */}
          <rect x="106" y="212" width="148" height="12" fill={p.ink} />
          <rect x="122" y="146" width="116" height="66" fill="#2A322C" stroke={p.ink} strokeWidth="2.5" />
          <polygon points="94,154 180,96 266,154" fill={p.ink} />
          <path d="M110 148 L180 105 L250 148" fill="none" stroke={p.paper} strokeWidth="1" strokeOpacity="0.4" />
          {/* Hanging brass bell */}
          <line x1="244" y1="224" x2="244" y2="254" stroke={p.ink} strokeWidth="1.8" />
          <path d="M234 270 Q244 246 254 270 Z" fill={p.accent} stroke={p.ink} strokeWidth="1.6" />
          <circle cx="244" cy="273" r="3" fill={p.ink} />
          {/* Sound wave arcs */}
          <path d="M262 258 A12 12 0 0 1 262 274" fill="none" stroke={p.paper} strokeWidth="1.2" opacity="0.65" />
          <path d="M270 252 A18 18 0 0 1 270 280" fill="none" stroke={p.paper} strokeWidth="1" opacity="0.4" />
        </g>
      );

    case 'blue_mist_trees':
      return (
        <g>
          {/* Deep misty Sundari silhouettes receding in layers */}
          {[56, 118, 178, 242, 302].map((x, idx) => (
            <g key={x} opacity={0.4 + (idx % 2) * 0.2}>
              <rect x={x - 7} y="60" width="14" height="396" fill={p.ink} />
              <path d={`M${x} 165 L${x - 36} 112 M${x} 145 L${x + 34} 96`} stroke={p.ink} strokeWidth="4" />
            </g>
          ))}
          {/* Thick luminous blue-silver mist bands */}
          <path d="M24 235 Q120 205 215 240 T336 225 L336 335 Q240 315 145 340 T24 320 Z" fill="#C4DBE6" opacity="0.68" />
          <path d="M24 290 Q140 265 235 298 T336 286 L336 392 L24 392 Z" fill="#8FB5C9" opacity="0.52" />
          {/* Golden lantern halo piercing fog */}
          <circle cx="180" cy="348" r="68" fill={`url(#${uid}-glow)`} />
          <path d="M132 374 Q180 390 228 374 L218 386 Q180 398 142 386 Z" fill={p.ink} />
          <circle cx="180" cy="350" r="6" fill={p.glow} />
          {/* Flock of night birds in upper sky */}
          {[
            [116, 88],
            [144, 72],
            [176, 94],
            [212, 78],
            [244, 96],
          ].map(([bx, by], i) => (
            <path
              key={i}
              d={`M${bx - 10} ${by} Q${bx - 4} ${by - 7} ${bx} ${by - 1} Q${bx + 4} ${by - 7} ${bx + 10} ${by}`}
              fill="none"
              stroke={p.ink}
              strokeWidth="2"
            />
          ))}
        </g>
      );

    case 'palm_manuscript':
      return (
        <g>
          {/* Wooden reading desk & red-ochre cloth (Shalu) */}
          <rect x="24" y="24" width="312" height="432" fill="#442F22" />
          <rect x="24" y="24" width="312" height="432" fill={`url(#${uid}-cross)`} />
          {/* Red cloth fold */}
          <polygon points="36,158 324,142 332,374 28,390" fill="#7D2F24" stroke={p.ink} strokeWidth="2" />
          {/* Horizontal palm-leaf punthi folios */}
          <g transform="translate(54, 198)">
            <rect x="8" y="12" width="248" height="118" rx="4" fill="#D5BC90" stroke={p.ink} strokeWidth="2" />
            <rect x="0" y="0" width="248" height="118" rx="4" fill="#EFE0BE" stroke={p.ink} strokeWidth="2.4" />
            {/* String binding hole */}
            <circle cx="124" cy="59" r="9" fill="#7D2F24" stroke={p.ink} strokeWidth="1.8" />
            {/* Stylized Bengali calligraphic script lines */}
            {[24, 38, 52, 76, 90, 102].map((y) => (
              <g key={y} stroke={p.ink} strokeWidth="1.5" strokeLinecap="round" opacity="0.72">
                <line x1="18" y1={y} x2="104" y2={y} strokeDasharray="18 5 11 4 22 6" />
                <line x1="144" y1={y} x2="230" y2={y} strokeDasharray="14 6 20 4 12 5" />
              </g>
            ))}
          </g>
          {/* Earthen clay oil lamp (Pradip) with warm flame */}
          <circle cx="272" cy="134" r="56" fill={`url(#${uid}-glow)`} />
          <path d="M242 156 Q272 178 302 156 L292 146 L252 146 Z" fill="#9E5632" stroke={p.ink} strokeWidth="2" />
          <path d="M272 110 C282 126 280 144 272 146 C264 144 262 126 272 110 Z" fill={p.glow} stroke={p.accent} strokeWidth="1.4" />
        </g>
      );

    case 'golpata_wind':
      return (
        <g>
          {/* Wind-swept sky diagonal woodcut strokes */}
          {[60, 110, 160, 210, 260].map((y) => (
            <line
              key={y}
              x1="24"
              y1={y}
              x2="336"
              y2={y - 38}
              stroke={p.paper}
              strokeWidth="1.1"
              strokeOpacity="0.32"
            />
          ))}
          {/* Lantern-bearer silhouette emerging through mist */}
          <circle cx="232" cy="284" r="58" fill={`url(#${uid}-glow)`} />
          <g fill={p.ink}>
            <circle cx="196" cy="244" r="14" />
            <path d="M174 378 L182 266 L212 266 L222 378 Z" />
            <path d="M210 278 L234 286" stroke={p.ink} strokeWidth="6" strokeLinecap="round" />
          </g>
          <rect x="228" y="286" width="12" height="18" rx="3" fill={p.glow} stroke={p.ink} strokeWidth="1.6" />
          {/* Arching Golpata palm fronds sweeping right */}
          {[
            'M24 456 C48 310 112 186 218 112',
            'M24 456 C78 338 144 240 258 178',
            'M24 456 C98 378 168 315 288 278',
          ].map((d, idx) => (
            <path key={idx} d={d} fill="none" stroke={p.ink} strokeWidth={5 - idx} />
          ))}
          <rect x="24" y="376" width="312" height="80" fill={p.washLow} />
        </g>
      );

    case 'boundary_pillar':
      return (
        <g>
          {/* Jungle foliage backdrop */}
          <rect x="24" y="330" width="312" height="126" fill={p.washLow} />
          {/* Mossy 19th-century stone survey pillar */}
          <polygon points="122,418 136,126 224,126 238,418" fill="#C9C0AE" stroke={p.ink} strokeWidth="2.8" />
          <polygon points="136,126 180,82 224,126" fill="#B2A894" stroke={p.ink} strokeWidth="2.8" />
          <polygon points="180,82 224,126 238,418 180,418" fill={p.ink} opacity="0.16" />
          {/* Engraved Crescent & Shankha mark on stone */}
          <g transform="translate(180, 224)">
            <circle r="30" fill="none" stroke={p.ink} strokeWidth="1.8" />
            <path d="M-12 -10 A14 14 0 1 0 6 12 A10 10 0 1 1 -12 -10 Z" fill={p.ink} />
            <circle cx="10" cy="4" r="7" fill="none" stroke={p.ink} strokeWidth="2.2" />
          </g>
          {/* Creeping mangrove vines wrapping stone */}
          <path
            d="M114 418 C134 360 228 336 240 278 C248 228 134 202 132 146"
            fill="none"
            stroke={p.ink}
            strokeWidth="4.5"
          />
          <rect x="104" y="414" width="152" height="22" fill="#8C8371" stroke={p.ink} strokeWidth="2.4" />
        </g>
      );

    case 'three_creek_whirl':
      return (
        <g>
          {/* Overhead/elevated woodcut map view of three-creek confluence */}
          <rect x="24" y="24" width="312" height="432" fill={p.washLow} />
          {/* Three forested islands carving the Y-junction */}
          <path d="M24 24 L154 24 C146 135 124 195 24 235 Z" fill={p.ink} />
          <path d="M336 24 L206 24 C214 135 236 195 336 235 Z" fill={p.ink} />
          <path d="M24 456 L24 316 C92 325 128 365 144 456 Z" fill={p.ink} />
          <path d="M336 456 L336 316 C268 325 232 365 216 456 Z" fill={p.ink} />
          {/* Luminous tidal whirlpool in center */}
          <g transform="translate(180, 255)">
            {[86, 66, 48, 32, 18].map((r, i) => (
              <circle
                key={r}
                r={r}
                fill="none"
                stroke={i % 2 === 0 ? '#A8D8EA' : p.paper}
                strokeWidth={2.2 - i * 0.25}
                strokeDasharray={`${16 + i * 4} ${8 + i * 2}`}
                opacity={0.82 - i * 0.08}
              />
            ))}
            <circle r="10" fill="#BFE7F5" opacity="0.6" />
          </g>
          {/* Dinghy navigating the outer current */}
          <g transform="translate(180, 392) rotate(-14)">
            <path d="M-24 0 Q0 -12 24 0 Q0 12 -24 0 Z" fill={p.paper} stroke={p.ink} strokeWidth="2" />
            <circle cx="14" cy="0" r="3.5" fill={p.accent} />
          </g>
        </g>
      );

    case 'iron_seachest':
      return (
        <g>
          {/* Floor planks */}
          <rect x="24" y="24" width="312" height="432" fill="#3B2D22" />
          {[90, 160, 230, 300, 370].map((y) => (
            <line key={y} x1="24" y1={y} x2="336" y2={y} stroke={p.ink} strokeWidth="2" />
          ))}
          {/* Warm glow from open chest */}
          <circle cx="180" cy="236" r="115" fill={`url(#${uid}-glow)`} />
          {/* Heavy iron-bound sea chest */}
          <g transform="translate(64, 174)">
            {/* Open lid */}
            <path d="M12 58 L28 0 L204 0 L220 58 Z" fill="#5D4432" stroke={p.ink} strokeWidth="2.8" />
            {/* Chest body */}
            <rect x="12" y="58" width="208" height="128" fill="#6F5139" stroke={p.ink} strokeWidth="3" />
            {/* Iron straps */}
            <rect x="44" y="58" width="16" height="128" fill="#2A2724" stroke={p.ink} strokeWidth="1.5" />
            <rect x="172" y="58" width="16" height="128" fill="#2A2724" stroke={p.ink} strokeWidth="1.5" />
            {/* Rolled maps & copper seed cylinders peeking out */}
            <rect x="68" y="34" width="42" height="28" rx="4" fill="#DFC9A0" stroke={p.ink} strokeWidth="1.8" />
            <rect x="118" y="28" width="46" height="34" rx="4" fill="#B57B44" stroke={p.ink} strokeWidth="1.8" />
            {/* Lockplate */}
            <rect x="102" y="76" width="28" height="34" rx="3" fill={p.accent} stroke={p.ink} strokeWidth="2" />
            <circle cx="116" cy="92" r="4" fill={p.ink} />
          </g>
        </g>
      );

    case 'cabin_lantern':
      return (
        <g>
          {/* Dark timber ship cabin */}
          <rect x="24" y="24" width="312" height="432" fill="#1C2329" />
          <rect x="24" y="24" width="312" height="432" fill={`url(#${uid}-cross)`} />
          {/* Slanted wooden cabin beams */}
          <line x1="24" y1="88" x2="336" y2="56" stroke={p.ink} strokeWidth="16" />
          <line x1="180" y1="72" x2="180" y2="146" stroke={p.paper} strokeWidth="2" />
          {/* Warm glowing brass ship lantern */}
          <circle cx="180" cy="194" r="108" fill={`url(#${uid}-glow)`} />
          <g transform="translate(180, 188)">
            <path d="M-22 -28 L22 -28 L16 -42 L-16 -42 Z" fill={p.ink} />
            <rect x="-20" y="-28" width="40" height="54" rx="4" fill={p.glow} stroke={p.ink} strokeWidth="2.8" />
            <line x1="-20" y1="-2" x2="20" y2="-2" stroke={p.ink} strokeWidth="2" />
            <line x1="0" y1="-28" x2="0" y2="26" stroke={p.ink} strokeWidth="2" />
            <path d="M-24 26 L24 26 L18 40 L-18 40 Z" fill={p.ink} />
          </g>
          {/* Porthole & apothecary shelves */}
          <circle cx="84" cy="212" r="32" fill="#324B5C" stroke={p.ink} strokeWidth="5" />
          <line x1="52" y1="212" x2="116" y2="212" stroke={p.ink} strokeWidth="2.5" />
          {/* Wooden desk below */}
          <rect x="44" y="340" width="272" height="18" fill="#3D3127" stroke={p.ink} strokeWidth="2.4" />
          <rect x="64" y="358" width="14" height="98" fill={p.ink} />
          <rect x="282" y="358" width="14" height="98" fill={p.ink} />
        </g>
      );

    case 'luminous_tide':
      return (
        <g>
          {/* Pre-dawn sky */}
          <rect x="24" y="218" width="312" height="238" fill="#1C3140" />
          {/* Glowing bioluminescent blue tide trails */}
          {[248, 276, 308, 344, 386, 424].map((y, i) => (
            <path
              key={y}
              d={`M24 ${y} Q110 ${y - 12} 186 ${y + 6} T336 ${y - 4}`}
              fill="none"
              stroke="#9ADCF2"
              strokeWidth={3.2 - i * 0.25}
              strokeDasharray="24 10 8 10"
              opacity={0.78 - i * 0.08}
            />
          ))}
          {/* Returning wooden dinghy with oars dipping */}
          <g transform="translate(182, 316)">
            <path d="M-74 0 Q0 28 74 0 L58 18 Q0 36 -58 18 Z" fill={p.ink} stroke={p.paper} strokeWidth="1" />
            <circle cx="-18" cy="-14" r="9" fill={p.ink} />
            <circle cx="16" cy="-12" r="9" fill={p.ink} />
            <line x1="-42" y1="6" x2="-88" y2="38" stroke={p.paper} strokeWidth="2.6" />
            <circle cx="-88" cy="38" r="12" fill="#9ADCF2" opacity="0.55" />
          </g>
          {/* Starry pre-dawn canopy */}
          <path d="M24 218 L24 128 Q94 148 134 218 Z" fill={p.ink} />
          <path d="M336 218 L336 118 Q272 142 226 218 Z" fill={p.ink} />
        </g>
      );

    case 'passur_dawn':
      return (
        <g>
          {/* Radiant rising Bengal sun over Passur horizon */}
          <circle cx="180" cy="238" r="54" fill={p.glow} stroke={p.accent} strokeWidth="2" />
          {/* Woodcut sunbeams */}
          {Array.from({ length: 11 }).map((_, i) => {
            const angle = (-170 + i * 16) * (Math.PI / 180);
            const x1 = 180 + Math.cos(angle) * 62;
            const y1 = 238 + Math.sin(angle) * 62;
            const x2 = 180 + Math.cos(angle) * 165;
            const y2 = 238 + Math.sin(angle) * 165;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={p.paper}
                strokeWidth="1.4"
                strokeOpacity="0.55"
              />
            );
          })}
          {/* Distant Sundarbans treeline */}
          <path
            d="M24 248 Q68 228 118 242 Q150 236 180 245 Q232 232 284 240 L336 230 L336 258 L24 258 Z"
            fill={p.ink}
          />
          {/* Wide golden Passur river */}
          <rect x="24" y="256" width="312" height="200" fill={p.washLow} />
          <rect x="24" y="256" width="312" height="200" fill={`url(#${uid}-water)`} />
          {/* Golden sunlight path on water */}
          {[272, 290, 310, 334, 362, 396].map((y, idx) => (
            <rect
              key={y}
              x={152 - idx * 8}
              y={y}
              width={56 + idx * 16}
              height="4"
              rx="2"
              fill={p.glow}
              opacity={0.85 - idx * 0.1}
            />
          ))}
          {/* Country boat sailing home */}
          <path d="M120 356 Q180 374 242 356 L228 370 Q180 384 134 370 Z" fill={p.ink} />
          <path d="M178 356 L178 278 Q214 304 206 346 Z" fill={p.paper} stroke={p.ink} strokeWidth="2.2" />
        </g>
      );

    case 'cover_zamindar':
      return (
        <g>
          {/* Monsoon clouds & slanted rain */}
          <path d="M24 128 Q90 88 158 114 Q236 74 336 118 L336 24 L24 24 Z" fill={p.ink} opacity="0.65" />
          {Array.from({ length: 14 }).map((_, i) => (
            <line
              key={i}
              x1={38 + i * 24}
              y1="80"
              x2={14 + i * 24}
              y2="240"
              stroke={p.paper}
              strokeWidth="0.9"
              strokeOpacity="0.4"
            />
          ))}
          {/* Terracotta arched zamindar mansion */}
          <rect x="52" y="208" width="256" height="162" fill="#8C4A32" stroke={p.ink} strokeWidth="2.8" />
          <rect x="44" y="196" width="272" height="14" fill={p.ink} />
          {/* Three arched colonnades */}
          {[82, 152, 222].map((x, idx) => (
            <g key={x}>
              <path
                d={`M${x} 370 V268 A26 26 0 0 1 ${x + 52} 268 V370 Z`}
                fill={idx === 1 ? p.glow : '#281C15'}
                stroke={p.ink}
                strokeWidth="2.4"
              />
            </g>
          ))}
          <circle cx="178" cy="306" r="14" fill={p.accent} opacity="0.7" />
          {/* Courtyard reflections */}
          <rect x="24" y="370" width="312" height="86" fill={p.washLow} />
          <rect x="24" y="370" width="312" height="86" fill={`url(#${uid}-water)`} />
        </g>
      );

    case 'cover_night_train':
      return (
        <g>
          {/* Misty hillside station night */}
          <circle cx="268" cy="108" r="26" fill={p.glow} opacity="0.82" />
          <path d="M24 244 Q115 162 212 208 Q282 152 336 196 L336 290 L24 290 Z" fill={p.ink} opacity="0.72" />
          {/* Steam locomotive & glowing headlamp */}
          <circle cx="164" cy="272" r="78" fill={`url(#${uid}-glow)`} />
          <rect x="92" y="232" width="144" height="88" rx="8" fill={p.ink} />
          <circle cx="164" cy="272" r="16" fill={p.glow} stroke={p.ink} strokeWidth="3" />
          <rect x="148" y="196" width="32" height="40" fill={p.ink} />
          {/* Perspective railway tracks */}
          <path d="M24 456 L138 320 M336 456 L190 320" stroke={p.paper} strokeWidth="2.8" />
          {[336, 358, 384, 414, 446].map((y, idx) => (
            <line
              key={y}
              x1={124 - idx * 24}
              y1={y}
              x2={204 + idx * 24}
              y2={y}
              stroke={p.ink}
              strokeWidth={3 + idx}
            />
          ))}
        </g>
      );

    case 'cover_storm_letters':
    default:
      return (
        <g>
          {/* Vintage Bengal pillar postbox in Kalboishakhi wind */}
          <rect x="24" y="346" width="312" height="110" fill={p.washLow} />
          {/* Swirling letters carried by spring breeze */}
          {[
            [92, 126, -18],
            [246, 152, 22],
            [268, 246, -12],
          ].map(([x, y, rot], idx) => (
            <g key={idx} transform={`translate(${x}, ${y}) rotate(${rot})`}>
              <rect x="-24" y="-15" width="48" height="30" fill={p.paper} stroke={p.ink} strokeWidth="1.8" />
              <path d="M-24 -15 L0 4 L24 -15" fill="none" stroke={p.ink} strokeWidth="1.4" />
            </g>
          ))}
          {/* Cast-iron colonial letterbox */}
          <g transform="translate(132, 168)">
            <rect x="0" y="36" width="96" height="168" rx="6" fill="#8E2D23" stroke={p.ink} strokeWidth="3" />
            <path d="M-8 38 Q48 -14 104 38 Z" fill="#6F221A" stroke={p.ink} strokeWidth="3" />
            <rect x="20" y="68" width="56" height="10" rx="2" fill={p.ink} />
            <rect x="24" y="102" width="48" height="58" fill={p.paper} stroke={p.ink} strokeWidth="2" />
            <line x1="34" y1="122" x2="62" y2="122" stroke={p.ink} strokeWidth="2" />
            <line x1="34" y1="138" x2="56" y2="138" stroke={p.ink} strokeWidth="1.6" />
          </g>
        </g>
      );
  }
}
