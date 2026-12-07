import React, { useEffect, useId, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Compass,
  ExternalLink,
  MapPin,
  Maximize2,
  Minimize2,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  LivingCharacterCard,
  LivingMapConfig,
  LivingMapWaypoint,
  ReaderTheme,
} from '../types/story';
import { toBengaliDigits } from '../utils/bengali';

interface LivingStoryMapProps {
  config: LivingMapConfig;
  activePageIndex: number;
  totalPages: number;
  theme: ReaderTheme;
  isPlaying?: boolean;
  onJumpToPage?: (pageIndex: number) => void;
  onOpenCharacter?: (character: LivingCharacterCard) => void;
  className?: string;
}

interface MapPalette {
  parchmentCenter: string;
  parchmentEdge: string;
  seaFill: string;
  seaStroke: string;
  landFill: string;
  landStroke: string;
  gridLine: string;
  mountainStroke: string;
  duneStroke: string;
  routeBase: string;
  routeGold: string;
  routeGlow: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  labelHalo: string;
  pinActiveFill: string;
  pinActiveRing: string;
  pinVisitedFill: string;
  pinFutureFill: string;
  frameBorder: string;
  captionBg: string;
  captionBorder: string;
}

const MAP_PALETTES: Record<ReaderTheme, MapPalette> = {
  warm: {
    parchmentCenter: '#F7EFE0',
    parchmentEdge: '#E6D6B8',
    seaFill: '#D4DFDC',
    seaStroke: '#8EA39E',
    landFill: '#F2E7D2',
    landStroke: '#8C7454',
    gridLine: 'rgba(104, 79, 50, 0.14)',
    mountainStroke: '#8C7254',
    duneStroke: '#B59B76',
    routeBase: 'rgba(116, 76, 40, 0.42)',
    routeGold: '#B87B22',
    routeGlow: 'rgba(218, 160, 58, 0.42)',
    inkPrimary: '#241911',
    inkSecondary: '#5A4633',
    inkMuted: '#7E6952',
    labelHalo: '#F5ECDC',
    pinActiveFill: '#9B2E22',
    pinActiveRing: '#D19332',
    pinVisitedFill: '#B87B22',
    pinFutureFill: '#9E8A72',
    frameBorder: '#8D7352',
    captionBg: 'rgba(250, 245, 234, 0.93)',
    captionBorder: 'rgba(110, 82, 50, 0.24)',
  },
  sepia: {
    parchmentCenter: '#F1E1BE',
    parchmentEdge: '#DBC293',
    seaFill: '#C7CEBC',
    seaStroke: '#7C8A72',
    landFill: '#EBD7AE',
    landStroke: '#7A5E3B',
    gridLine: 'rgba(86, 58, 28, 0.16)',
    mountainStroke: '#7A5B36',
    duneStroke: '#A58355',
    routeBase: 'rgba(94, 56, 24, 0.45)',
    routeGold: '#9E6114',
    routeGlow: 'rgba(196, 134, 38, 0.44)',
    inkPrimary: '#291B0E',
    inkSecondary: '#573F27',
    inkMuted: '#795E42',
    labelHalo: '#EEDBB6',
    pinActiveFill: '#8A2B18',
    pinActiveRing: '#C28222',
    pinVisitedFill: '#A26416',
    pinFutureFill: '#8E7354',
    frameBorder: '#7B5E3A',
    captionBg: 'rgba(243, 229, 198, 0.94)',
    captionBorder: 'rgba(96, 65, 32, 0.28)',
  },
  night: {
    parchmentCenter: '#221E19',
    parchmentEdge: '#15120F',
    seaFill: '#141E23',
    seaStroke: '#38505B',
    landFill: '#241F1A',
    landStroke: '#6E5B43',
    gridLine: 'rgba(222, 186, 118, 0.1)',
    mountainStroke: '#6E5B44',
    duneStroke: '#574835',
    routeBase: 'rgba(218, 178, 108, 0.3)',
    routeGold: '#E5B452',
    routeGlow: 'rgba(242, 198, 102, 0.38)',
    inkPrimary: '#F2E8D5',
    inkSecondary: '#C8B99F',
    inkMuted: '#978872',
    labelHalo: '#1D1915',
    pinActiveFill: '#E07A48',
    pinActiveRing: '#F0C466',
    pinVisitedFill: '#D9A546',
    pinFutureFill: '#786A57',
    frameBorder: '#69553C',
    captionBg: 'rgba(24, 20, 16, 0.92)',
    captionBorder: 'rgba(224, 184, 110, 0.24)',
  },
};

const VIEW_W = 600;
const VIEW_H = 460;

/**
 * Maps current reader page index (0..totalPages-1) smoothly onto the
 * historical waypoint index (0..waypointCount-1).
 */
export function resolveActiveWaypointIndex(
  activePageIndex: number,
  totalPages: number,
  waypointCount: number
): number {
  if (waypointCount <= 1) return 0;
  if (totalPages <= 1) return 0;
  const clampedPage = Math.max(0, Math.min(totalPages - 1, activePageIndex));
  const ratio = clampedPage / (totalPages - 1);
  return Math.max(
    0,
    Math.min(waypointCount - 1, Math.round(ratio * (waypointCount - 1)))
  );
}

function clampCamera(
  targetX: number,
  targetY: number,
  scale: number
): { x: number; y: number; scale: number } {
  if (scale <= 1.001) {
    return { x: 0, y: 0, scale: 1 };
  }
  const desiredCenterX = VIEW_W * 0.5;
  // Bias slightly upward so the bottom caption bar never obscures the active pin
  const desiredCenterY = VIEW_H * 0.44;
  const rawX = desiredCenterX - targetX * scale;
  const rawY = desiredCenterY - targetY * scale;
  const minX = VIEW_W - VIEW_W * scale;
  const minY = VIEW_H - VIEW_H * scale;
  return {
    x: Math.max(minX, Math.min(0, rawX)),
    y: Math.max(minY, Math.min(0, rawY)),
    scale,
  };
}

export const LivingStoryMap: React.FC<LivingStoryMapProps> = ({
  config,
  activePageIndex,
  totalPages,
  theme,
  isPlaying = false,
  onJumpToPage,
  onOpenCharacter,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const palette = MAP_PALETTES[theme] ?? MAP_PALETTES.warm;

  const activeWaypointIndex = useMemo(
    () =>
      resolveActiveWaypointIndex(
        activePageIndex,
        totalPages,
        config.waypoints.length
      ),
    [activePageIndex, totalPages, config.waypoints.length]
  );

  const activeWaypoint =
    config.waypoints[activeWaypointIndex] ?? config.waypoints[0];

  const [inspectedWaypointId, setInspectedWaypointId] = useState<string | null>(
    null
  );
  const [overviewMode, setOverviewMode] = useState<boolean>(false);

  // Close inspected pin overlay smoothly if reader turns pages automatically
  useEffect(() => {
    setInspectedWaypointId(null);
  }, [activePageIndex, config.id]);

  const inspectedWaypoint: LivingMapWaypoint | null = useMemo(
    () =>
      inspectedWaypointId
        ? (config.waypoints.find((w) => w.id === inspectedWaypointId) ?? null)
        : null,
    [inspectedWaypointId, config.waypoints]
  );

  const focusTarget = inspectedWaypoint ?? activeWaypoint;

  const camera = useMemo(() => {
    if (overviewMode || !focusTarget) {
      return { x: 0, y: 0, scale: 1 };
    }
    return clampCamera(
      focusTarget.x,
      focusTarget.y,
      focusTarget.zoom ?? 1.48
    );
  }, [overviewMode, focusTarget]);

  const linkedCharacter = useMemo(() => {
    if (!inspectedWaypoint?.relatedCharacterId) return null;
    return (
      config.characters.find(
        (c) => c.id === inspectedWaypoint.relatedCharacterId
      ) ?? null
    );
  }, [inspectedWaypoint, config.characters]);

  const inspectedWaypointIndex = useMemo(() => {
    if (!inspectedWaypoint) return -1;
    return config.waypoints.findIndex((w) => w.id === inspectedWaypoint.id);
  }, [inspectedWaypoint, config.waypoints]);

  const handleJumpToWaypointPage = (wpIdx: number) => {
    if (!onJumpToPage || config.waypoints.length <= 1 || totalPages <= 1) return;
    const targetPage = Math.round(
      (wpIdx / (config.waypoints.length - 1)) * (totalPages - 1)
    );
    setInspectedWaypointId(null);
    onJumpToPage(Math.max(0, Math.min(totalPages - 1, targetPage)));
  };

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={`relative h-full w-full overflow-hidden rounded-[2px] border border-[var(--desk-border)] select-none ${className}`}
      style={{ backgroundColor: palette.parchmentCenter }}
      aria-label={`${config.titleBn} — ইন্টারেক্টিভ ঐতিহাসিক মানচিত্র`}
    >
      {/* Top-Left Subtle Map Title Cartouche */}
      <div
        className="pointer-events-none absolute top-2 left-2 z-20 rounded-[3px] border px-2 py-0.5 backdrop-blur-[2px]"
        style={{
          backgroundColor: palette.captionBg,
          borderColor: palette.captionBorder,
        }}
      >
        <p
          className="font-literary text-[10px] font-bold leading-tight"
          style={{ color: palette.inkPrimary }}
        >
          {config.titleBn}
        </p>
      </div>

      {/* Top-Right Overview / Focus Camera Toggle */}
      <button
        type="button"
        onClick={() => setOverviewMode((v) => !v)}
        aria-label={overviewMode ? 'অবস্থানে জুম করুন' : 'সম্পূর্ণ মানচিত্র দেখুন'}
        title={overviewMode ? 'অবস্থানে জুম করুন' : 'সম্পূর্ণ মানচিত্র দেখুন'}
        className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 rounded-[3px] border px-2 py-1 text-[10px] font-medium transition-opacity hover:opacity-100 opacity-90 cursor-pointer backdrop-blur-[2px]"
        style={{
          backgroundColor: palette.captionBg,
          borderColor: palette.captionBorder,
          color: palette.inkPrimary,
        }}
      >
        {overviewMode ? (
          <>
            <Maximize2 className="h-2.5 w-2.5" aria-hidden="true" />
            <span>অবস্থানে জুম</span>
          </>
        ) : (
          <>
            <Minimize2 className="h-2.5 w-2.5" aria-hidden="true" />
            <span>পুরো পথ</span>
          </>
        )}
      </button>

      {/* Pure Archival Vintage SVG Cartographic Canvas */}
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="h-full w-full block"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label={`${config.titleBn}: বর্তমান অবস্থান ${activeWaypoint.nameBn}`}
      >
        <defs>
          <radialGradient
            id={`parchment-${uid}`}
            cx="50%"
            cy="46%"
            r="68%"
          >
            <stop offset="0%" stopColor={palette.parchmentCenter} />
            <stop offset="100%" stopColor={palette.parchmentEdge} />
          </radialGradient>

          <filter id={`route-glow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <pattern
            id={`sea-hatch-${uid}`}
            width="14"
            height="8"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 0 4 Q 3.5 2.4 7 4 T 14 4"
              fill="none"
              stroke={palette.seaStroke}
              strokeWidth="0.65"
              opacity="0.36"
            />
          </pattern>
        </defs>

        {/* Base Aged Parchment Background */}
        <rect
          x="0"
          y="0"
          width={VIEW_W}
          height={VIEW_H}
          fill={`url(#parchment-${uid})`}
        />

        {/* Animated Camera Group (Smooth Pan & Zoom to Active Waypoint) */}
        <motion.g
          initial={false}
          animate={{
            x: camera.x,
            y: camera.y,
            scale: camera.scale,
          }}
          transition={{
            duration: 1.05,
            ease: [0.22, 1, 0.36, 1],
          }}
          style={{ transformOrigin: '0px 0px' }}
        >
          {/* Ancient Cartographic Rhumb / Lat-Long Grid Lines */}
          <g stroke={palette.gridLine} strokeWidth="0.7" fill="none">
            {[90, 180, 270, 360].map((y) => (
              <line key={`lat-${y}`} x1="0" y1={y} x2={VIEW_W} y2={y} />
            ))}
            {[100, 200, 300, 400, 500].map((x) => (
              <line key={`lon-${x}`} x1={x} y1="0" x2={x} y2={VIEW_H} />
            ))}
            {/* Subtle diagonal navigation rhumb rays from compass origin */}
            <line x1="78" y1="365" x2="540" y2="62" strokeDasharray="3 6" />
            <line x1="78" y1="365" x2="360" y2="20" strokeDasharray="3 6" />
            <line x1="78" y1="365" x2="580" y2="275" strokeDasharray="3 6" />
          </g>

          {/* Stylized Seas: Mediterranean (NW), Red Sea (W), Persian Gulf (E) */}
          <g>
            {/* Eastern Mediterranean Sea */}
            <path
              d="M 0 0 L 214 0 C 206 38, 198 66, 188 98 C 175 130, 140 144, 98 148 L 0 156 Z"
              fill={palette.seaFill}
              stroke={palette.seaStroke}
              strokeWidth="1"
            />
            <path
              d="M 0 0 L 214 0 C 206 38, 198 66, 188 98 C 175 130, 140 144, 98 148 L 0 156 Z"
              fill={`url(#sea-hatch-${uid})`}
            />

            {/* Red Sea (Bahr al-Qulzum) */}
            <path
              d="M 106 164 C 132 212, 152 264, 182 326 C 202 368, 224 414, 248 460 L 0 460 L 0 186 C 40 176, 78 168, 106 164 Z"
              fill={palette.seaFill}
              stroke={palette.seaStroke}
              strokeWidth="1"
            />
            <path
              d="M 106 164 C 132 212, 152 264, 182 326 C 202 368, 224 414, 248 460 L 0 460 L 0 186 C 40 176, 78 168, 106 164 Z"
              fill={`url(#sea-hatch-${uid})`}
            />

            {/* Persian Gulf */}
            <path
              d="M 414 218 C 446 218, 488 242, 524 276 C 556 306, 576 320, 600 326 L 600 404 C 554 398, 514 374, 482 342 C 446 304, 412 262, 414 218 Z"
              fill={palette.seaFill}
              stroke={palette.seaStroke}
              strokeWidth="1"
            />
            <path
              d="M 414 218 C 446 218, 488 242, 524 276 C 556 306, 576 320, 600 326 L 600 404 C 554 398, 514 374, 482 342 C 446 304, 412 262, 414 218 Z"
              fill={`url(#sea-hatch-${uid})`}
            />
          </g>

          {/* Euphrates & Tigris Ancient River Flourishes */}
          <path
            d="M 308 32 C 344 74, 382 132, 418 214"
            fill="none"
            stroke={palette.seaStroke}
            strokeWidth="1.2"
            opacity="0.65"
          />
          <path
            d="M 358 26 C 388 74, 412 132, 424 216"
            fill="none"
            stroke={palette.seaStroke}
            strokeWidth="1.1"
            opacity="0.6"
          />

          {/* Engraved Woodcut Mountain Ridge Hachures (Zagros, Sham, Hijaz) */}
          <g
            fill="none"
            stroke={palette.mountainStroke}
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.65"
          >
            {/* Zagros Mountains near Persia/Isfahan */}
            <path d="M 442 74 L 452 60 L 462 74 M 458 76 L 470 57 L 482 76 M 478 82 L 489 66 L 500 82" />
            <path d="M 466 154 L 476 140 L 486 154 M 484 158 L 496 141 L 508 158 M 506 164 L 516 149 L 526 164" />
            {/* Sham / Northern Hills */}
            <path d="M 218 68 L 227 56 L 236 68 M 234 70 L 244 55 L 254 70" />
            {/* Hijaz & Sarawat Mountains */}
            <path d="M 210 246 L 219 234 L 228 246 M 224 252 L 234 238 L 244 252" />
            <path d="M 278 336 L 288 322 L 298 336 M 294 342 L 305 326 L 316 342" />
          </g>

          {/* Subtle Desert Dune Waves across Arabia (Nafud & Najd) */}
          <g
            fill="none"
            stroke={palette.duneStroke}
            strokeWidth="0.9"
            strokeLinecap="round"
            opacity="0.52"
          >
            <path d="M 314 190 Q 328 182 342 190 T 370 190" />
            <path d="M 326 206 Q 340 198 354 206 T 382 206" />
            <path d="M 342 276 Q 356 268 370 276 T 398 276" />
            <path d="M 366 318 Q 380 310 394 318 T 422 318" />
          </g>

          {/* Tiny Engraved Oasis Palm Cluster near Madinah & Quba */}
          <g
            stroke={palette.mountainStroke}
            strokeWidth="0.95"
            fill="none"
            opacity="0.65"
          >
            <path d="M 180 202 Q 182 194 181 188 M 181 188 Q 175 186 173 190 M 181 188 Q 187 185 189 190 M 181 188 Q 180 183 185 183" />
            <path d="M 150 258 Q 152 250 151 245 M 151 245 Q 146 243 144 247 M 151 245 Q 156 243 158 247" />
          </g>

          {/* Regional Archival Water & Land Callouts */}
          <g
            fontFamily="var(--font-serif-bn)"
            fill={palette.inkMuted}
            opacity="0.72"
            fontSize="9.5"
            fontStyle="italic"
          >
            <text x="48" y="318" transform="rotate(56 48 318)">
              লোহিত সাগর
            </text>
            <text x="458" y="294" transform="rotate(34 458 294)">
              পারস্য উপসাগর
            </text>
            <text x="332" y="242" fontSize="10.5" opacity="0.58">
              আরব উপদ্বীপ
            </text>
            <text x="478" y="182" fontSize="10" opacity="0.62">
              পারস্য ভূমি
            </text>
          </g>

          {/* Engraved 8-Point Vintage Compass Rose (Bottom-Left Sea) */}
          <g transform="translate(76, 368)" opacity="0.78">
            <circle
              cx="0"
              cy="0"
              r="24"
              fill="none"
              stroke={palette.frameBorder}
              strokeWidth="0.85"
              strokeDasharray="2 2"
            />
            <circle
              cx="0"
              cy="0"
              r="18"
              fill="none"
              stroke={palette.frameBorder}
              strokeWidth="0.7"
            />
            {/* Minor diagonal points */}
            <polygon
              points="0,-13 3,-3 13,0 3,3 0,13 -3,3 -13,0 -3,-3"
              fill="none"
              stroke={palette.frameBorder}
              strokeWidth="0.7"
              transform="rotate(45)"
            />
            {/* Cardinal star points */}
            <polygon points="0,-21 3.5,-3.5 0,0" fill={palette.routeGold} />
            <polygon points="0,-21 -3.5,-3.5 0,0" fill={palette.inkSecondary} />
            <polygon points="0,21 3.5,3.5 0,0" fill={palette.inkSecondary} />
            <polygon points="0,21 -3.5,3.5 0,0" fill="none" stroke={palette.inkSecondary} strokeWidth="0.7" />
            <polygon points="21,0 3.5,3.5 0,0" fill={palette.inkSecondary} />
            <polygon points="21,0 3.5,-3.5 0,0" fill="none" stroke={palette.inkSecondary} strokeWidth="0.7" />
            <polygon points="-21,0 -3.5,-3.5 0,0" fill={palette.inkSecondary} />
            <polygon points="-21,0 -3.5,3.5 0,0" fill="none" stroke={palette.inkSecondary} strokeWidth="0.7" />
            <circle cx="0" cy="0" r="2.2" fill={palette.routeGold} />
            <text
              x="0"
              y="-26"
              textAnchor="middle"
              fontFamily="var(--font-serif-bn)"
              fontSize="8.5"
              fontWeight="700"
              fill={palette.inkPrimary}
            >
              উ
            </text>
          </g>

          {/* Complete Dashed Ancient Caravan Route (Underlay) */}
          <g fill="none">
            {config.segmentPaths.map((d, idx) => (
              <path
                key={`base-route-${idx}`}
                d={d}
                stroke={palette.routeBase}
                strokeWidth="2"
                strokeDasharray="5 5"
                strokeLinecap="round"
              />
            ))}
          </g>

          {/* Progressive Golden Journey Route (Animated pathLength up to active waypoint) */}
          <g fill="none">
            {config.segmentPaths.map((d, idx) => {
              const isReached = idx < activeWaypointIndex;
              return (
                <React.Fragment key={`gold-route-${idx}`}>
                  {/* Soft ambient golden halo */}
                  <motion.path
                    d={d}
                    stroke={palette.routeGlow}
                    strokeWidth="6"
                    strokeLinecap="round"
                    filter={`url(#route-glow-${uid})`}
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{
                      pathLength: isReached ? 1 : 0,
                      opacity: isReached ? 0.85 : 0,
                    }}
                    transition={{
                      duration: 0.95,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                  {/* Crisp gilded caravan trail */}
                  <motion.path
                    d={d}
                    stroke={palette.routeGold}
                    strokeWidth="2.4"
                    strokeDasharray="6 3"
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{
                      pathLength: isReached ? 1 : 0,
                      opacity: isReached ? 1 : 0,
                    }}
                    transition={{
                      duration: 0.95,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </React.Fragment>
              );
            })}
          </g>

          {/* Interactive Historical Waypoint Pins */}
          {config.waypoints.map((wp, idx) => {
            const isActive = idx === activeWaypointIndex;
            const isVisited = idx < activeWaypointIndex;
            const isInspected = inspectedWaypoint?.id === wp.id;

            // Smart label offset so labels stay clear of curves and neighboring stops
            const labelOffsetY =
              wp.id === 'ghar-e-thawr'
                ? 22
                : wp.id === 'quba'
                  ? 21
                  : wp.id === 'makkah'
                    ? 21
                    : -16;
            const labelOffsetX =
              wp.id === 'isfahan' ? -10 : wp.id === 'quba' ? -8 : 0;

            return (
              <g
                key={wp.id}
                transform={`translate(${wp.x}, ${wp.y})`}
                role="button"
                tabIndex={0}
                aria-label={`${wp.nameBn} — ${wp.subtitleBn}। বিস্তারিত দেখতে ক্লিক করুন`}
                onClick={(e) => {
                  e.stopPropagation();
                  setInspectedWaypointId((prev) =>
                    prev === wp.id ? null : wp.id
                  );
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setInspectedWaypointId((prev) =>
                      prev === wp.id ? null : wp.id
                    );
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {/* Generous invisible tap target for mobile & desktop */}
                <circle cx="0" cy="0" r="22" fill="transparent" />

                {/* Pulsing Compass Halo Rings on Active Location */}
                {isActive && (
                  <>
                    <motion.circle
                      cx="0"
                      cy="0"
                      r="9"
                      fill="none"
                      stroke={palette.pinActiveRing}
                      strokeWidth="1.6"
                      initial={{ scale: 0.9, opacity: 0.75 }}
                      animate={{
                        scale: [0.95, 2.35],
                        opacity: [0.75, 0],
                      }}
                      transition={{
                        duration: isPlaying ? 2.1 : 2.9,
                        repeat: Infinity,
                        ease: 'easeOut',
                      }}
                    />
                    <motion.circle
                      cx="0"
                      cy="0"
                      r="9"
                      fill="none"
                      stroke={palette.pinActiveFill}
                      strokeWidth="1.2"
                      initial={{ scale: 0.9, opacity: 0.55 }}
                      animate={{
                        scale: [0.95, 1.9],
                        opacity: [0.55, 0],
                      }}
                      transition={{
                        duration: isPlaying ? 2.1 : 2.9,
                        delay: 0.7,
                        repeat: Infinity,
                        ease: 'easeOut',
                      }}
                    />
                    {/* Rotating compass reticle ticks */}
                    <motion.g
                      animate={{ rotate: 360 }}
                      transition={{
                        duration: 24,
                        repeat: Infinity,
                        ease: 'linear',
                      }}
                      stroke={palette.pinActiveRing}
                      strokeWidth="1"
                      opacity="0.85"
                    >
                      <line x1="0" y1="-14" x2="0" y2="-10.5" />
                      <line x1="0" y1="10.5" x2="0" y2="14" />
                      <line x1="-14" y1="0" x2="-10.5" y2="0" />
                      <line x1="10.5" y1="0" x2="14" y2="0" />
                    </motion.g>
                  </>
                )}

                {/* Outer archival medal ring */}
                <circle
                  cx="0"
                  cy="0"
                  r={isActive || isInspected ? 8.5 : 6.5}
                  fill={palette.parchmentCenter}
                  stroke={
                    isActive || isInspected
                      ? palette.pinActiveFill
                      : isVisited
                        ? palette.pinVisitedFill
                        : palette.pinFutureFill
                  }
                  strokeWidth={isActive || isInspected ? 2.1 : 1.5}
                />

                {/* Inner pin jewel */}
                <circle
                  cx="0"
                  cy="0"
                  r={isActive || isInspected ? 4.2 : 3}
                  fill={
                    isActive || isInspected
                      ? palette.pinActiveFill
                      : isVisited
                        ? palette.pinVisitedFill
                        : palette.pinFutureFill
                  }
                />

                {/* Step number tiny badge for clarity */}
                <text
                  x={labelOffsetX}
                  y={labelOffsetY}
                  textAnchor="middle"
                  fontFamily="var(--font-serif-bn)"
                  fontSize={isActive ? '12.5' : '11'}
                  fontWeight={isActive ? '700' : '600'}
                  fill={isActive ? palette.inkPrimary : palette.inkSecondary}
                  stroke={palette.labelHalo}
                  strokeWidth="3.4"
                  paintOrder="stroke"
                  strokeLinejoin="round"
                >
                  {wp.nameBn}
                </text>
              </g>
            );
          })}
        </motion.g>

        {/* Engraved Double Parchment Border Frame (Fixed in Viewport) */}
        <rect
          x="6"
          y="6"
          width={VIEW_W - 12}
          height={VIEW_H - 12}
          fill="none"
          stroke={palette.frameBorder}
          strokeWidth="1.2"
          opacity="0.55"
          pointerEvents="none"
        />
        <rect
          x="10"
          y="10"
          width={VIEW_W - 20}
          height={VIEW_H - 20}
          fill="none"
          stroke={palette.frameBorder}
          strokeWidth="0.65"
          strokeDasharray="2 3"
          opacity="0.45"
          pointerEvents="none"
        />
      </svg>

      {/* Interactive In-Frame Location / Character Info Card Overlay */}
      <AnimatePresence>
        {inspectedWaypoint && (
          <motion.div
            key={inspectedWaypoint.id}
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-label={`${inspectedWaypoint.nameBn} — ঐতিহাসিক তথ্য`}
            className="absolute inset-x-2.5 bottom-10 z-30 rounded-[5px] border p-3 shadow-lg backdrop-blur-md"
            style={{
              backgroundColor: palette.captionBg,
              borderColor: palette.captionBorder,
              color: palette.inkPrimary,
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
                    <MapPin className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>{inspectedWaypoint.eraBn}</span>
                  </span>
                  <span
                    dir="rtl"
                    className="text-[11px] font-medium opacity-75"
                    style={{ color: palette.inkSecondary }}
                  >
                    {inspectedWaypoint.arabicLabel}
                  </span>
                </div>
                <h4 className="font-literary mt-1 text-sm font-bold leading-snug">
                  {inspectedWaypoint.nameBn}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setInspectedWaypointId(null)}
                aria-label="তথ্য কার্ড বন্ধ করুন"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full opacity-75 hover:opacity-100 cursor-pointer"
                style={{ color: palette.inkSecondary }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p
              className="mt-1.5 text-[11.5px] leading-relaxed"
              style={{ color: palette.inkSecondary }}
            >
              {inspectedWaypoint.descriptionBn}
            </p>

            <p
              className="mt-1.5 flex items-start gap-1.5 rounded-[3px] border px-2 py-1 text-[10.5px] leading-snug"
              style={{
                borderColor: palette.captionBorder,
                color: palette.inkPrimary,
              }}
            >
              <Sparkles
                className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent)]"
                aria-hidden="true"
              />
              <span>{inspectedWaypoint.highlightFactBn}</span>
            </p>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              {linkedCharacter && onOpenCharacter && (
                <button
                  type="button"
                  onClick={() => onOpenCharacter(linkedCharacter)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  <span>{linkedCharacter.chipLabelBn} সম্পর্কে জানুন</span>
                </button>
              )}
              {onJumpToPage &&
                inspectedWaypointIndex >= 0 &&
                inspectedWaypointIndex !== activeWaypointIndex && (
                  <button
                    type="button"
                    onClick={() =>
                      handleJumpToWaypointPage(inspectedWaypointIndex)
                    }
                    className="ml-auto inline-flex items-center gap-1 rounded-[3px] bg-[var(--accent)] px-2 py-1 text-[10.5px] font-semibold text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <span>এই অধ্যায়ে যান</span>
                  </button>
                )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Archival Caption Bar */}
      <div
        className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-2 border-t px-2.5 py-1.5 backdrop-blur-sm"
        style={{
          backgroundColor: palette.captionBg,
          borderColor: palette.captionBorder,
        }}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <Compass
            className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
            aria-hidden="true"
          />
          <p
            className="font-literary truncate text-[11px] font-medium"
            style={{ color: palette.inkPrimary }}
          >
            <span className="font-semibold">বর্তমান অবস্থান:</span>{' '}
            {activeWaypoint.nameBn} · {activeWaypoint.subtitleBn}
          </p>
        </div>

        <span
          className="shrink-0 text-[10px] font-medium tabular-nums"
          style={{ color: palette.inkMuted }}
        >
          {toBengaliDigits(activeWaypointIndex + 1)}/
          {toBengaliDigits(config.waypoints.length)}
        </span>
      </div>
    </div>
  );
};
