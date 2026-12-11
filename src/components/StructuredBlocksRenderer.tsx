import React, { useMemo } from 'react';
import {
  ArrowDown,
  BookOpen,
  Calendar,
  Clock,
  Compass,
  Feather,
  GitBranch,
  Info,
  Layers,
  ListChecks,
  MapPin,
  Maximize2,
  Quote,
  Scale,
  Sparkles,
  Star,
  Workflow,
} from 'lucide-react';
import type {
  AudioSegment,
  BookIllustration,
  ChartBlockNode,
  GlossaryTerm,
  MapBlockLegendItem,
  MapLegendSymbol,
  PageBlock,
  PageBlockTone,
  PageDesignStyle,
  PageVisualType,
  ReaderTheme,
  SegmentCitation,
  TimelineBlockEvent,
} from '../types/story';
import { splitSegmentsByParagraphBlocks } from '../lib/storyRepository';
import { toBengaliDigits } from '../utils/bengali';
import {
  getStructuredPageTheme,
  type StructuredPageTheme,
} from '../utils/structuredPageStyles';
import { InteractiveProse } from './InteractiveProse';
import { WoodcutPlateArt } from './WoodcutPlateArt';

interface TonePalette {
  border: string;
  softBg: string;
  ribbonBg: string;
  ribbonText: string;
  badgeBg: string;
  badgeText: string;
  accentHex: string;
  bulletBg: string;
}

function getTonePalette(
  tone: PageBlockTone | undefined,
  theme: ReaderTheme = 'warm',
  styleTheme?: StructuredPageTheme
): TonePalette {
  const isNight = theme === 'night';
  const resolvedTone: PageBlockTone =
    tone ??
    (styleTheme?.styleId === 'emerald-gold'
      ? 'emerald'
      : styleTheme?.styleId === 'minimal-beige'
        ? 'amber'
        : styleTheme?.styleId === 'historical'
          ? 'sky'
          : 'sky');

  switch (resolvedTone) {
    case 'emerald':
      return {
        border: isNight ? 'border-emerald-400/35' : 'border-[#0F4C3A]/28',
        softBg: isNight ? 'bg-emerald-950/35' : 'bg-[#F0F6F3]',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-[#0F4C3A] to-[#0B362A]'
          : 'bg-gradient-to-r from-[#0F4C3A] to-[#1D6750]',
        ribbonText: 'text-[#FAF8F2]',
        badgeBg: isNight ? 'bg-emerald-400/18' : 'bg-[#0F4C3A]/12',
        badgeText: isNight ? 'text-emerald-200' : 'text-[#0F4C3A]',
        accentHex: isNight ? '#34d399' : '#0f4c3a',
        bulletBg: isNight ? 'bg-emerald-400' : 'bg-[#0f4c3a]',
      };
    case 'sky':
      return {
        border: isNight ? 'border-sky-400/35' : 'border-[#1B4D5C]/28',
        softBg: isNight ? 'bg-sky-950/35' : 'bg-[#F0F6F8]',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-[#184357] to-[#112E3D]'
          : 'bg-gradient-to-r from-[#1B4D5C] to-[#276A7E]',
        ribbonText: 'text-[#FAF8F2]',
        badgeBg: isNight ? 'bg-sky-400/18' : 'bg-[#1B4D5C]/12',
        badgeText: isNight ? 'text-sky-200' : 'text-[#1B4D5C]',
        accentHex: isNight ? '#38bdf8' : '#1b4d5c',
        bulletBg: isNight ? 'bg-sky-400' : 'bg-[#1b4d5c]',
      };
    case 'rose':
      return {
        border: isNight ? 'border-rose-400/35' : 'border-[#8C2F24]/28',
        softBg: isNight ? 'bg-rose-950/32' : 'bg-[#FDF3F1]',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-rose-900/85 to-[#3D1814]'
          : 'bg-gradient-to-r from-[#8C2F24] to-[#A63D30]',
        ribbonText: 'text-[#FAF6EE]',
        badgeBg: isNight ? 'bg-rose-400/18' : 'bg-[#8C2F24]/12',
        badgeText: isNight ? 'text-rose-200' : 'text-[#73251C]',
        accentHex: isNight ? '#fb7185' : '#8c2f24',
        bulletBg: isNight ? 'bg-rose-400' : 'bg-[#8c2f24]',
      };
    case 'violet':
      return {
        border: isNight ? 'border-indigo-400/35' : 'border-[#33447A]/28',
        softBg: isNight ? 'bg-indigo-950/35' : 'bg-[#F3F5FB]',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-[#2A3A6E] to-[#1D284D]'
          : 'bg-gradient-to-r from-[#1E3A5F] to-[#325180]',
        ribbonText: 'text-white',
        badgeBg: isNight ? 'bg-indigo-400/20' : 'bg-[#1E3A5F]/12',
        badgeText: isNight ? 'text-indigo-200' : 'text-[#1E3A5F]',
        accentHex: isNight ? '#818cf8' : '#1e3a5f',
        bulletBg: isNight ? 'bg-indigo-400' : 'bg-[#1e3a5f]',
      };
    case 'slate':
      return {
        border: isNight ? 'border-white/15' : 'border-[#D9D0C3]',
        softBg: isNight ? 'bg-[#221D19]' : 'bg-[#F6F2EA]',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-[#4A3B2E] to-[#33281F]'
          : 'bg-gradient-to-r from-[#6E4F3A] to-[#87654C]',
        ribbonText: 'text-white',
        badgeBg: isNight ? 'bg-white/10' : 'bg-[#6E4F3A]/12',
        badgeText: isNight ? 'text-[#E7DAC9]' : 'text-[#5A3F2D]',
        accentHex: isNight ? '#c8b194' : '#6e4f3a',
        bulletBg: isNight ? 'bg-[#C8B194]' : 'bg-[#6e4f3a]',
      };
    case 'amber':
    default:
      return {
        border: isNight ? 'border-amber-400/35' : 'border-[#C99B3B]/38',
        softBg: isNight ? 'bg-amber-950/28' : 'bg-[#FBF6EA]',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-[#9E7324] to-[#745318]'
          : 'bg-gradient-to-r from-[#B88626] to-[#D49D37]',
        ribbonText: 'text-white',
        badgeBg: isNight ? 'bg-amber-400/18' : 'bg-[#C99B3B]/16',
        badgeText: isNight ? 'text-amber-200' : 'text-[#875D12]',
        accentHex: isNight ? '#eab308' : '#b88626',
        bulletBg: isNight ? 'bg-amber-400' : 'bg-[#b88626]',
      };
  }
}

const BRANCH_TONE_CYCLE: PageBlockTone[] = [
  'emerald',
  'amber',
  'sky',
  'violet',
  'rose',
  'slate',
];

function renderBlockIcon(icon: string | undefined, fallback: React.ReactNode) {
  const trimmed = icon?.trim();
  if (!trimmed) return fallback;
  const lower = trimmed.toLowerCase();
  if (lower === 'book' || lower === 'quran')
    return <BookOpen className="h-4 w-4 shrink-0" />;
  if (lower === 'star' || lower === 'sparkles')
    return <Sparkles className="h-4 w-4 shrink-0" />;
  if (lower === 'tree' || lower === 'chart')
    return <GitBranch className="h-4 w-4 shrink-0" />;
  if (lower === 'calendar' || lower === 'timeline')
    return <Calendar className="h-4 w-4 shrink-0" />;
  if (lower === 'clock' || lower === 'routine')
    return <Clock className="h-4 w-4 shrink-0" />;
  if (lower === 'info') return <Info className="h-4 w-4 shrink-0" />;
  if (lower === 'list') return <ListChecks className="h-4 w-4 shrink-0" />;
  if (lower === 'compass' || lower === 'map')
    return <Compass className="h-4 w-4 shrink-0" />;
  if (lower === 'quote') return <Quote className="h-4 w-4 shrink-0" />;
  if (lower === 'feather') return <Feather className="h-4 w-4 shrink-0" />;
  if (lower === 'scale' || lower === 'compare')
    return <Scale className="h-4 w-4 shrink-0" />;
  if (lower === 'flow' || lower === 'workflow')
    return <Workflow className="h-4 w-4 shrink-0" />;
  return (
    <span
      className="inline-flex items-center justify-center text-sm leading-none"
      aria-hidden="true"
    >
      {trimmed}
    </span>
  );
}

/** Refined Islamic 8-point Rub el Hizb geometric corner ornament for emerald-gold style */
const IslamicGeometricCornerOrnament: React.FC<{
  color: string;
  className?: string;
}> = ({ color, className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 64 64"
    className={`pointer-events-none select-none ${className}`}
  >
    <g fill="none" stroke={color} strokeWidth="1.2" opacity="0.55">
      <rect x="18" y="18" width="28" height="28" />
      <rect x="18" y="18" width="28" height="28" transform="rotate(45 32 32)" />
      <circle cx="32" cy="32" r="7" />
      <circle cx="32" cy="32" r="2.2" fill={color} />
    </g>
  </svg>
);

/** Polar coordinate helper for crisp circular radial timeline segments */
function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number
) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeRingWedge(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string {
  const outerStart = polarToCartesian(cx, cy, outerR, endDeg);
  const outerEnd = polarToCartesian(cx, cy, outerR, startDeg);
  const innerStart = polarToCartesian(cx, cy, innerR, endDeg);
  const innerEnd = polarToCartesian(cx, cy, innerR, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 0 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 1 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/** Circular Radial Ring Timeline inspired by historical Sirah wheel charts (pure crisp SVG + real text) */
const CircularTimelineWheel: React.FC<{
  events: TimelineBlockEvent[];
  styleTheme: StructuredPageTheme;
  title?: string;
}> = ({ events, styleTheme, title }) => {
  const count = events.length;
  const cx = 130;
  const cy = 130;
  const outerR = 104;
  const innerR = 54;
  const labelR = 79;
  const gapDeg = count > 8 ? 2.2 : 3.2;
  const stepDeg = 360 / Math.max(1, count);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative mx-auto w-full max-w-[236px]">
        <svg
          viewBox="0 0 260 260"
          className="block h-auto w-full select-none"
          role="img"
          aria-label={title || 'ঘূর্ণন্ত সময়চক্র'}
          data-circular-timeline="true"
        >
          {/* Subtle outer compass ring */}
          <circle
            cx={cx}
            cy={cy}
            r={outerR + 8}
            fill="none"
            stroke={styleTheme.ornamentHex}
            strokeWidth="0.9"
            strokeDasharray="3 4"
            opacity="0.45"
          />

          {/* Segmented Radial Wedges */}
          {events.map((ev, idx) => {
            const startDeg = idx * stepDeg + gapDeg / 2;
            const endDeg = (idx + 1) * stepDeg - gapDeg / 2;
            const midDeg = (startDeg + endDeg) / 2;
            const fillHex =
              styleTheme.ringPalette[idx % styleTheme.ringPalette.length];
            const numPos = polarToCartesian(cx, cy, labelR, midDeg);
            const tickOuter = polarToCartesian(cx, cy, outerR + 4, midDeg);
            const tickInner = polarToCartesian(cx, cy, outerR, midDeg);
            return (
              <g key={ev.id || idx}>
                <path
                  d={describeRingWedge(cx, cy, innerR, outerR, startDeg, endDeg)}
                  fill={fillHex}
                  stroke={styleTheme.pageBgHex}
                  strokeWidth="1.5"
                />
                <line
                  x1={tickInner.x}
                  y1={tickInner.y}
                  x2={tickOuter.x}
                  y2={tickOuter.y}
                  stroke={fillHex}
                  strokeWidth="1.4"
                  opacity="0.7"
                />
                <text
                  x={numPos.x}
                  y={numPos.y + 3.5}
                  textAnchor="middle"
                  fontSize={count > 10 ? '9.5' : '11'}
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  {toBengaliDigits(idx + 1)}
                </text>
              </g>
            );
          })}

          {/* Inner Center Dial */}
          <circle
            cx={cx}
            cy={cy}
            r={innerR - 4}
            fill={styleTheme.isNight ? '#141C21' : '#FCFBF8'}
            stroke={styleTheme.primaryHex}
            strokeWidth="1.3"
            opacity="0.95"
          />
          <text
            x={cx}
            y={cy - 4}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill={styleTheme.primaryHex}
          >
            সময়চক্র
          </text>
          <text
            x={cx}
            y={cy + 13}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="600"
            fill={styleTheme.accentHex}
          >
            {toBengaliDigits(count)} ধাপ
          </text>
        </svg>
      </div>

      {/* Numbered Year-by-Year Key Cards (Sharp Real Bengali Text) */}
      <ol className="w-full space-y-1.5">
        {events.map((ev, eIdx) => {
          const swatchHex =
            styleTheme.ringPalette[eIdx % styleTheme.ringPalette.length];
          return (
            <li
              key={ev.id || `ring-ev-${eIdx}`}
              className={`flex items-start gap-2.5 rounded-[5px] border px-2.5 py-2 ${styleTheme.innerSurfaceClass}`}
            >
              <span
                className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] font-ui text-[10.5px] font-bold text-white tabular-nums"
                style={{ backgroundColor: swatchHex }}
              >
                {toBengaliDigits(eIdx + 1)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span
                    className="font-ui text-[10.5px] font-bold tabular-nums"
                    style={{ color: swatchHex }}
                  >
                    {ev.timeLabel}
                  </span>
                  <span
                    className={`font-ui text-xs font-bold leading-snug ${styleTheme.bodyTextClass}`}
                  >
                    {ev.title}
                  </span>
                </div>
                {ev.description && (
                  <p
                    className={`mt-0.5 text-[11px] leading-relaxed ${styleTheme.mutedTextClass}`}
                  >
                    {ev.description}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

interface TreeNodeItem extends ChartBlockNode {
  children: TreeNodeItem[];
}

function buildChartHierarchy(
  nodes: ChartBlockNode[],
  rootLabel?: string
): TreeNodeItem[] {
  const nodeMap = new Map<string, TreeNodeItem>();
  nodes.forEach((n) => {
    nodeMap.set(n.id, { ...n, children: [] });
  });

  const roots: TreeNodeItem[] = [];
  nodes.forEach((n) => {
    const item = nodeMap.get(n.id);
    if (!item) return;
    if (n.parentId && n.parentId !== n.id && nodeMap.has(n.parentId)) {
      nodeMap.get(n.parentId)!.children.push(item);
    } else {
      roots.push(item);
    }
  });

  if (rootLabel?.trim()) {
    if (roots.length === 1 && roots[0].label.trim() === rootLabel.trim()) {
      return roots;
    }
    return [
      {
        id: '__chart_root__',
        label: rootLabel.trim(),
        children: roots,
      },
    ];
  }

  return roots;
}

const FamilyTreeBranch: React.FC<{
  node: TreeNodeItem;
  depth: number;
  parentTone: PageBlockTone;
  theme: ReaderTheme;
  styleTheme: StructuredPageTheme;
  visited: Set<string>;
}> = ({ node, depth, parentTone, theme, styleTheme, visited }) => {
  if (depth > 6 || visited.has(node.id)) return null;
  const nextVisited = new Set(visited);
  nextVisited.add(node.id);

  const nodeTone = node.tone ?? parentTone;
  const pal = getTonePalette(nodeTone, theme, styleTheme);
  const hasChildren = node.children.length > 0;
  const isRoot = depth === 0;

  return (
    <div className="inline-flex flex-col items-center">
      <div
        className={`relative min-w-[96px] max-w-[164px] rounded-[5px] border px-2.5 py-1.5 text-center shadow-[0_1px_2px_rgba(20,14,32,0.06)] ${
          isRoot
            ? `${pal.ribbonBg} ${pal.ribbonText} border-transparent`
            : `${pal.softBg} ${pal.border} ${styleTheme.bodyTextClass}`
        }`}
      >
        {node.badge && (
          <p
            className={`mb-0.5 text-[9.5px] font-semibold leading-tight ${
              isRoot ? 'text-amber-200' : pal.badgeText
            }`}
          >
            {node.badge}
          </p>
        )}
        <p className="font-literary text-[12px] sm:text-[12.5px] font-bold leading-snug break-words">
          {node.label}
        </p>
        {node.sublabel && (
          <p
            className={`mt-0.5 text-[10px] leading-snug break-words ${
              isRoot ? 'text-white/85' : styleTheme.mutedTextClass
            }`}
          >
            {node.sublabel}
          </p>
        )}
      </div>

      {hasChildren && (
        <div className="flex flex-col items-center">
          <div
            aria-hidden="true"
            className="h-3.5 w-[2px]"
            style={{ backgroundColor: pal.accentHex, opacity: 0.7 }}
          />
          <div className="flex items-start justify-center">
            {node.children.map((child, cIdx) => {
              const isOnly = node.children.length === 1;
              const isFirst = cIdx === 0;
              const isLast = cIdx === node.children.length - 1;
              return (
                <div
                  key={child.id}
                  className="relative flex flex-col items-center px-1.5 pt-2.5"
                >
                  {!isOnly && (
                    <div
                      aria-hidden="true"
                      className="absolute top-0 h-[2px]"
                      style={{
                        backgroundColor: pal.accentHex,
                        opacity: 0.6,
                        left: isFirst ? '50%' : 0,
                        right: isLast ? '50%' : 0,
                      }}
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 h-2.5 w-[2px] -translate-x-1/2"
                    style={{ backgroundColor: pal.accentHex, opacity: 0.7 }}
                  />
                  <FamilyTreeBranch
                    node={child}
                    depth={depth + 1}
                    parentTone={nodeTone}
                    theme={theme}
                    styleTheme={styleTheme}
                    visited={nextVisited}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

function renderLegendSymbolSvg(
  symbol: MapLegendSymbol | undefined,
  color: string
) {
  if (symbol === 'route') {
    return (
      <svg viewBox="0 0 22 10" className="h-2.5 w-5 shrink-0" aria-hidden="true">
        <line
          x1="1"
          y1="5"
          x2="21"
          y2="5"
          stroke={color}
          strokeWidth="2.2"
          strokeDasharray="4 2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (symbol === 'battle') {
    return (
      <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" aria-hidden="true">
        <path
          d="M2 2 L10 10 M10 2 L2 10"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (symbol === 'fortress') {
    return (
      <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" aria-hidden="true">
        <rect
          x="2"
          y="2"
          width="8"
          height="8"
          rx="1"
          fill={color}
        />
      </svg>
    );
  }
  if (symbol === 'city') {
    return (
      <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" aria-hidden="true">
        <polygon
          points="6,1 7.6,4.2 11,4.7 8.5,7.1 9.1,10.5 6,8.8 2.9,10.5 3.5,7.1 1,4.7 4.4,4.2"
          fill={color}
        />
      </svg>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}

interface StructuredBlocksRendererProps {
  blocks: PageBlock[];
  segments: AudioSegment[];
  isPorboOpener?: boolean;
  porboTitle?: string;
  porboNumber?: number;
  pageNumber?: number;
  totalPages?: number;
  chapterMotif?: string;
  designStyle?: PageDesignStyle;
  visualType?: PageVisualType;
  fallbackSourceLine?: string;
  /** Optional scene illustration shown at top on mobile/zoom if no explicit `image` block exists */
  fallbackSceneIllustration?: BookIllustration;
  fontScale: number;
  theme?: ReaderTheme;
  activeSegmentId: string | null;
  activeSegmentProgress: number;
  isPlaying: boolean;
  glossary: Record<string, GlossaryTerm>;
  /** True on desktop right book page because the scene image sits on the left book page */
  hideFirstImageBlock?: boolean;
  /** True when rendered inside a single book-page column (~400px) so diagrams stay wide and crisp */
  compactWidth?: boolean;
  /** True when parent book page supplies the curved-paper surface */
  transparentBg?: boolean;
  /** Lock top headline banner and bottom footer band in place while only inner content scrolls */
  fixedFrame?: boolean;
  /** Pin the first scene image above the inner scroll area (used on mobile so image stays fixed) */
  pinFirstSceneAboveScroll?: boolean;
  /** Ref attached to the inner scrollable text/blocks container when fixedFrame is enabled */
  bodyScrollRef?: React.RefObject<HTMLDivElement | null>;
  /** Optional click handler to zoom the pinned mobile scene image */
  onOpenSceneLightbox?: () => void;
  /** Optional collapsible Dalil drawer rendered cleanly inside the reading flow */
  citationsContent?: React.ReactNode;
  /** Optional End-of-Porbo transition card rendered inside the reading flow */
  footerExtraContent?: React.ReactNode;
  onSeekSegment: (segmentId: string) => void;
  onSelectGlossary: (term: GlossaryTerm, rect: DOMRect) => void;
  onSelectCitation?: (citation: SegmentCitation) => void;
}

export const StructuredBlocksRenderer: React.FC<
  StructuredBlocksRendererProps
> = ({
  blocks,
  segments,
  isPorboOpener = false,
  porboTitle,
  porboNumber,
  pageNumber,
  totalPages,
  chapterMotif,
  designStyle,
  fallbackSourceLine,
  fallbackSceneIllustration,
  fontScale,
  theme = 'warm',
  activeSegmentId,
  activeSegmentProgress,
  isPlaying,
  glossary,
  hideFirstImageBlock = false,
  compactWidth = false,
  transparentBg = false,
  fixedFrame = false,
  pinFirstSceneAboveScroll = false,
  bodyScrollRef,
  onOpenSceneLightbox,
  citationsContent,
  footerExtraContent,
  onSeekSegment,
  onSelectGlossary,
  onSelectCitation,
}) => {
  const isNight = theme === 'night';
  const styleTheme = useMemo(
    () => getStructuredPageTheme(designStyle, theme),
    [designStyle, theme]
  );

  const segmentMap = useMemo(
    () => splitSegmentsByParagraphBlocks(blocks, segments),
    [blocks, segments]
  );

  const firstParagraphId = useMemo(
    () => blocks.find((b) => b.type === 'paragraph')?.id ?? null,
    [blocks]
  );

  const headingBlock = useMemo(
    () =>
      blocks.find(
        (b): b is Extract<PageBlock, { type: 'heading' }> =>
          b.type === 'heading'
      ) ?? null,
    [blocks]
  );

  const sourceBlock = useMemo(
    () =>
      blocks.find(
        (b): b is Extract<PageBlock, { type: 'sourceLine' }> =>
          b.type === 'sourceLine'
      ) ?? null,
    [blocks]
  );

  const firstImageBlock = useMemo(
    () =>
      blocks.find(
        (b): b is Extract<PageBlock, { type: 'image' }> => b.type === 'image'
      ) ?? null,
    [blocks]
  );
  const firstImageBlockId = firstImageBlock?.id ?? null;

  const pinnedScene = useMemo(() => {
    if (!pinFirstSceneAboveScroll || hideFirstImageBlock) return null;
    if (firstImageBlock) {
      return {
        imageUrl: firstImageBlock.imageUrl,
        sceneId: firstImageBlock.woodcutSvgScene,
        alt: firstImageBlock.alt || firstImageBlock.caption || 'দৃশ্যচিত্র',
        caption: firstImageBlock.caption,
      };
    }
    if (fallbackSceneIllustration?.imageUrl) {
      return {
        imageUrl: fallbackSceneIllustration.imageUrl,
        sceneId: fallbackSceneIllustration.woodcutSvgScene,
        alt:
          fallbackSceneIllustration.alt ||
          fallbackSceneIllustration.caption ||
          'দৃশ্যচিত্র',
        caption: fallbackSceneIllustration.caption,
      };
    }
    return null;
  }, [
    pinFirstSceneAboveScroll,
    hideFirstImageBlock,
    firstImageBlock,
    fallbackSceneIllustration,
  ]);

  const bodyBlocks = useMemo(() => {
    return blocks.filter((b) => {
      if (headingBlock && b.id === headingBlock.id) return false;
      if (sourceBlock && b.id === sourceBlock.id) return false;
      if (
        (hideFirstImageBlock || Boolean(pinnedScene && firstImageBlock)) &&
        firstImageBlockId &&
        b.id === firstImageBlockId
      ) {
        return false;
      }
      return true;
    });
  }, [
    blocks,
    headingBlock,
    sourceBlock,
    hideFirstImageBlock,
    pinnedScene,
    firstImageBlock,
    firstImageBlockId,
  ]);

  const showFallbackTopScene = Boolean(
    !hideFirstImageBlock &&
      !pinnedScene &&
      !firstImageBlockId &&
      fallbackSceneIllustration?.imageUrl
  );

  const resolvedSourceText =
    sourceBlock?.text?.trim() || fallbackSourceLine?.trim() || '';

  const headlineTitle = headingBlock?.title?.trim() || porboTitle?.trim() || '';
  const headlineSubtitle = headingBlock?.subtitle?.trim() || '';

  const renderSectionDescription = (description?: string) => {
    if (!description?.trim()) return null;
    return (
      <p
        className={`mt-1 text-[11.5px] leading-relaxed ${styleTheme.mutedTextClass}`}
      >
        {description}
      </p>
    );
  };

  const renderInlineBlock = (block: PageBlock) => {
    const {
      panelCardClass,
      innerSurfaceClass,
      dividerClass,
      titleTextClass,
      mutedTextClass,
      bodyTextClass,
    } = styleTheme;

    switch (block.type) {
      case 'chart': {
        const baseTone: PageBlockTone =
          block.tone ??
          (styleTheme.styleId === 'emerald-gold'
            ? 'emerald'
            : styleTheme.styleId === 'minimal-beige'
              ? 'slate'
              : 'sky');
        const pal = getTonePalette(baseTone, theme, styleTheme);
        const roots = buildChartHierarchy(block.nodes, block.rootLabel);
        return (
          <section
            key={block.id}
            aria-label={block.title || 'বংশতালিকা চার্ট'}
            className={`relative overflow-hidden ${panelCardClass}`}
          >
            {styleTheme.hasIslamicGeometry && (
              <IslamicGeometricCornerOrnament
                color={styleTheme.ornamentHex}
                className="absolute -top-3 -right-3 h-14 w-14 opacity-50"
              />
            )}
            {(block.title || block.description) && (
              <div className={`mb-3 border-b pb-2 ${dividerClass}`}>
                {block.title && (
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${pal.badgeBg} ${pal.badgeText}`}
                    >
                      <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className={titleTextClass}>{block.title}</h4>
                  </div>
                )}
                {renderSectionDescription(block.description)}
              </div>
            )}

            <div className="overflow-x-auto pb-1">
              <div className="flex min-w-max justify-center gap-3 px-0.5">
                {roots.map((root) => (
                  <FamilyTreeBranch
                    key={root.id}
                    node={root}
                    depth={0}
                    parentTone={baseTone}
                    theme={theme}
                    styleTheme={styleTheme}
                    visited={new Set()}
                  />
                ))}
              </div>
            </div>
          </section>
        );
      }

      case 'graph': {
        const baseTone = block.tone ?? 'amber';
        const maxVal = Math.max(
          1,
          ...block.bars.map((b) => (Number.isFinite(b.value) ? b.value : 0))
        );
        return (
          <section
            key={block.id}
            aria-label={block.title || 'তুলনামূলক গ্রাফ'}
            className={panelCardClass}
          >
            {(block.title || block.subtitle || block.description) && (
              <div className={`mb-3 border-b pb-2 ${dividerClass}`}>
                {block.title && <h4 className={titleTextClass}>{block.title}</h4>}
                {block.subtitle && (
                  <p className={`mt-0.5 text-[11px] font-medium ${styleTheme.subtitleTextClass}`}>
                    {block.subtitle}
                  </p>
                )}
                {renderSectionDescription(block.description)}
              </div>
            )}

            <div className="space-y-2.5">
              {block.bars.map((bar, bIdx) => {
                const barTone =
                  bar.tone ?? (bIdx % 2 === 0 ? baseTone : 'emerald');
                const barPal = getTonePalette(barTone, theme, styleTheme);
                const barHex =
                  bar.tone !== undefined
                    ? barPal.accentHex
                    : styleTheme.ringPalette[bIdx % styleTheme.ringPalette.length];
                const pct = Math.max(
                  6,
                  Math.min(100, Math.round((bar.value / maxVal) * 100))
                );
                const valDisplay =
                  bar.displayValue ||
                  `${toBengaliDigits(bar.value)}${block.unit ? ` ${block.unit}` : ''}`;

                return (
                  <div
                    key={bar.id || `${block.id}-bar-${bIdx}`}
                    className="space-y-1"
                  >
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className={`font-ui font-semibold ${bodyTextClass}`}>
                        {bar.label}
                      </span>
                      <span
                        className="tabular-nums font-ui font-bold shrink-0"
                        style={{ color: barHex }}
                      >
                        {valDisplay}
                      </span>
                    </div>
                    <div
                      className={`h-3 w-full overflow-hidden rounded-[3px] ${
                        isNight ? 'bg-white/8' : 'bg-black/8'
                      }`}
                    >
                      <div
                        className="h-full rounded-[3px] transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: barHex,
                        }}
                      />
                    </div>
                    {bar.note && (
                      <p className={`text-[10.5px] leading-snug ${mutedTextClass}`}>
                        {bar.note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      }

      case 'map': {
        const coords = block.stops.map((st, idx) => {
          if (typeof st.x === 'number' && typeof st.y === 'number') {
            return { x: st.x, y: st.y };
          }
          const count = Math.max(1, block.stops.length - 1);
          const t = block.stops.length === 1 ? 0.5 : idx / count;
          const x = Math.round(16 + t * 68);
          const y = Math.round(52 + Math.sin(idx * 1.45) * 18 - t * 8);
          return { x, y };
        });

        const pathD = coords
          .map((pt, i) =>
            i === 0
              ? `M ${pt.x * 3} ${pt.y * 1.65}`
              : `L ${pt.x * 3} ${pt.y * 1.65}`
          )
          .join(' ');

        const legendItems: MapBlockLegendItem[] =
          block.legend && block.legend.length > 0
            ? block.legend
            : [
                {
                  label: block.routeLabel || 'যাত্রাপথ / অগ্রযাত্রা',
                  symbol: 'route',
                  color: styleTheme.primaryHex,
                },
                {
                  label: 'প্রধান কেন্দ্র / গন্তব্য',
                  symbol: 'city',
                  color: styleTheme.accentHex,
                },
                {
                  label: 'গুরুত্বপূর্ণ স্থান / বিরতি',
                  symbol: 'dot',
                  color: styleTheme.secondaryHex,
                },
              ];

        const mapLandPrimary =
          styleTheme.styleId === 'historical'
            ? isNight
              ? '#243137'
              : '#E5DFCE'
            : isNight
              ? '#242934'
              : '#EAE7DF';
        const mapLandSecondary =
          styleTheme.styleId === 'historical'
            ? isNight
              ? '#2D3E45'
              : '#D6CEB8'
            : isNight
              ? '#2D3340'
              : '#DFDBD0';

        return (
          <section
            key={block.id}
            aria-label={block.title || 'মানচিত্র ও যাত্রাপথ'}
            className={panelCardClass}
            data-historical-map="true"
          >
            {(block.title || block.regionLabel || block.description) && (
              <div className={`mb-2.5 border-b pb-2 ${dividerClass}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MapPin
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: styleTheme.accentHex }}
                      aria-hidden="true"
                    />
                    <h4 className={titleTextClass}>
                      {block.title || 'ঐতিহাসিক অবস্থান ও যাত্রাপথ'}
                    </h4>
                  </div>
                  {block.regionLabel && (
                    <span
                      className="text-[10.5px] font-semibold"
                      style={{ color: styleTheme.primaryHex }}
                    >
                      {block.regionLabel}
                    </span>
                  )}
                </div>
                {renderSectionDescription(block.description)}
              </div>
            )}

            {/* Stylized Crisp Vector Map + Route Path + Distinct Historical Symbols */}
            <div
              className={`relative overflow-hidden rounded-[5px] border ${innerSurfaceClass}`}
            >
              <svg
                viewBox="0 0 300 165"
                className="block h-36 sm:h-42 w-full select-none"
                role="img"
                aria-label={block.routeLabel || block.title || 'ভৌগোলিক রুট'}
              >
                {/* Cartographic Sea Background */}
                <rect
                  x="0"
                  y="0"
                  width="300"
                  height="165"
                  fill={
                    styleTheme.styleId === 'historical'
                      ? isNight
                        ? '#121D24'
                        : '#EEF4F5'
                      : isNight
                        ? '#151922'
                        : '#F7F8FA'
                  }
                />

                {/* Latitude / Longitude Cartographic Grid */}
                <g
                  stroke={isNight ? '#28363E' : '#DCE4E6'}
                  strokeWidth="0.75"
                  strokeDasharray="2 3"
                >
                  <line x1="0" y1="42" x2="300" y2="42" />
                  <line x1="0" y1="84" x2="300" y2="84" />
                  <line x1="0" y1="126" x2="300" y2="126" />
                  <line x1="75" y1="0" x2="75" y2="165" />
                  <line x1="150" y1="0" x2="150" y2="165" />
                  <line x1="225" y1="0" x2="225" y2="165" />
                </g>

                {/* Regional Landmass Silhouettes */}
                <path
                  d="M12,35 Q58,18 96,42 T168,38 Q228,22 284,48 L292,135 Q235,152 178,128 T82,138 Q32,124 10,94 Z"
                  fill={mapLandPrimary}
                  stroke={isNight ? '#3B4D54' : '#C9C0AA'}
                  strokeWidth="0.7"
                />
                <path
                  d="M46,62 Q92,50 132,74 T214,68 Q248,78 260,104 Q212,118 158,108 T64,104 Z"
                  fill={mapLandSecondary}
                />

                {/* Subtle Compass Rose in Top-Right */}
                <g
                  transform="translate(274, 24)"
                  stroke={styleTheme.primaryHex}
                  opacity="0.5"
                >
                  <circle cx="0" cy="0" r="10" fill="none" strokeWidth="0.7" />
                  <line x1="0" y1="-12" x2="0" y2="12" strokeWidth="0.8" />
                  <line x1="-12" y1="0" x2="12" y2="0" strokeWidth="0.8" />
                  <polygon points="0,-11 2.2,-4 -2.2,-4" fill={styleTheme.accentHex} stroke="none" />
                </g>

                {/* Route Polyline */}
                {coords.length > 1 && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={styleTheme.primaryHex}
                    strokeWidth="2.4"
                    strokeDasharray="5 3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Numbered Historical Location Markers */}
                {coords.map((pt, idx) => {
                  const st = block.stops[idx];
                  const isEndpoint = idx === 0 || idx === coords.length - 1;
                  const fillHex =
                    st?.symbol === 'battle'
                      ? '#B84434'
                      : isEndpoint
                        ? styleTheme.accentHex
                        : styleTheme.primaryHex;
                  return (
                    <g
                      key={st?.id || idx}
                      transform={`translate(${pt.x * 3}, ${pt.y * 1.65})`}
                    >
                      {st?.symbol === 'fortress' ? (
                        <rect
                          x="-9.5"
                          y="-9.5"
                          width="19"
                          height="19"
                          rx="3"
                          fill={fillHex}
                          stroke="#FFFFFF"
                          strokeWidth="1.6"
                        />
                      ) : (
                        <circle
                          r="10.5"
                          fill={fillHex}
                          stroke="#FFFFFF"
                          strokeWidth="1.7"
                        />
                      )}
                      <text
                        x="0"
                        y="3.8"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="#FFFFFF"
                      >
                        {toBengaliDigits(idx + 1)}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* KEY / Legend Strip (মানচিত্র নির্দেশিকা) */}
              <div
                className={`border-t px-2.5 py-2 ${dividerClass}`}
                data-map-legend="true"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                  <span
                    className={`font-ui text-[10px] font-bold uppercase tracking-wider ${styleTheme.subtitleTextClass}`}
                  >
                    মানচিত্র নির্দেশিকা (KEY)
                  </span>
                  {block.routeLabel && (
                    <span className={`text-[10.5px] font-medium ${mutedTextClass}`}>
                      {block.routeLabel}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1">
                  {legendItems.map((lg, lIdx) => {
                    const symColor =
                      lg.color ||
                      styleTheme.ringPalette[lIdx % styleTheme.ringPalette.length];
                    return (
                      <div
                        key={`${block.id}-lg-${lIdx}`}
                        className={`inline-flex items-center gap-1.5 text-[10.5px] ${mutedTextClass}`}
                      >
                        {renderLegendSymbolSvg(lg.symbol, symColor)}
                        <span>{lg.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Numbered Historical Place Cards (Crisp Real Text) */}
            <ol className="mt-2.5 space-y-1.5">
              {block.stops.map((st, idx) => {
                const badgeColor =
                  styleTheme.ringPalette[idx % styleTheme.ringPalette.length];
                return (
                  <li
                    key={st.id || `${block.id}-st-${idx}`}
                    className={`flex items-start gap-2 rounded-[4px] border px-2.5 py-1.5 ${innerSurfaceClass}`}
                  >
                    <span
                      className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] text-[10.5px] font-bold text-white tabular-nums"
                      style={{ backgroundColor: badgeColor }}
                    >
                      {toBengaliDigits(idx + 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className={`font-ui text-xs font-bold ${bodyTextClass}`}>
                          {st.name}
                        </span>
                        {(st.role || st.badge) && (
                          <span
                            className="text-[10px] font-semibold"
                            style={{ color: badgeColor }}
                          >
                            · {st.role || st.badge}
                          </span>
                        )}
                      </div>
                      {st.detail && (
                        <p className={`mt-0.5 text-[11px] leading-snug ${mutedTextClass}`}>
                          {st.detail}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      }

      case 'infographic': {
        const useDiamondLayout =
          block.layout === 'diamond' ||
          (block.layout !== 'steps' && styleTheme.prefersDiamondInfographic);

        return (
          <section
            key={block.id}
            aria-label={block.title || 'ইনফোগ্রাফিক'}
            className={`relative overflow-hidden ${panelCardClass}`}
            data-infographic-layout={useDiamondLayout ? 'diamond' : 'steps'}
          >
            {styleTheme.hasIslamicGeometry && (
              <IslamicGeometricCornerOrnament
                color={styleTheme.ornamentHex}
                className="absolute -top-3 -right-3 h-14 w-14 opacity-50"
              />
            )}
            {(block.title || block.subtitle || block.description) && (
              <div className={`mb-3 border-b pb-2 ${dividerClass}`}>
                {block.title && <h4 className={titleTextClass}>{block.title}</h4>}
                {block.subtitle && (
                  <p className={`mt-0.5 text-[11px] font-medium ${styleTheme.subtitleTextClass}`}>
                    {block.subtitle}
                  </p>
                )}
                {renderSectionDescription(block.description)}
              </div>
            )}

            {useDiamondLayout ? (
              /* Diamond / 8-Point Geometric Islamic Infographic inspired by modern-islamic reference */
              <div className="space-y-3">
                {/* Geometric Diamond Centerpiece Emblem */}
                <div className="flex items-center justify-center py-1">
                  <div className="relative flex h-28 w-28 items-center justify-center">
                    <svg
                      viewBox="0 0 120 120"
                      className="absolute inset-0 h-full w-full select-none"
                      aria-hidden="true"
                    >
                      <polygon
                        points="60,4 116,60 60,116 4,60"
                        fill={
                          isNight
                            ? 'rgba(255,255,255,0.03)'
                            : 'rgba(201,155,59,0.08)'
                        }
                        stroke={styleTheme.primaryHex}
                        strokeWidth="2.4"
                      />
                      <rect
                        x="22"
                        y="22"
                        width="76"
                        height="76"
                        fill="none"
                        stroke={styleTheme.accentHex}
                        strokeWidth="1.6"
                      />
                      <polygon
                        points="60,15 105,60 60,105 15,60"
                        fill="none"
                        stroke={styleTheme.ornamentHex}
                        strokeWidth="1.2"
                        opacity="0.75"
                      />
                    </svg>
                    <div className="relative z-10 px-3 text-center">
                      <p
                        className={`font-ui text-[11.5px] font-bold leading-snug break-words ${titleTextClass}`}
                      >
                        {block.centerLabel || block.title || 'মূল সারসংক্ষেপ'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Horizontal Icon Point Rows with Rotated Diamond Icon Badges */}
                <div className="space-y-2">
                  {block.items.map((item, idx) => {
                    const rowColor =
                      styleTheme.ringPalette[idx % styleTheme.ringPalette.length];
                    const stepNum = item.stepLabel || toBengaliDigits(idx + 1);
                    return (
                      <div
                        key={item.id || `${block.id}-dinf-${idx}`}
                        className={`flex items-center gap-3 rounded-[5px] border px-3 py-2 ${innerSurfaceClass}`}
                      >
                        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                          <span
                            aria-hidden="true"
                            className="absolute inset-1 rotate-45 rounded-[2px] border"
                            style={{
                              backgroundColor: rowColor,
                              borderColor: styleTheme.ornamentHex,
                            }}
                          />
                          <span className="relative z-10 text-white font-ui text-xs font-bold tabular-nums">
                            {item.icon
                              ? renderBlockIcon(item.icon, stepNum)
                              : stepNum}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`font-ui text-xs font-bold leading-snug ${bodyTextClass}`}
                          >
                            {item.title}
                          </p>
                          {item.detail && (
                            <p
                              className={`mt-0.5 text-[11px] leading-relaxed ${mutedTextClass}`}
                            >
                              {item.detail}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Clean Editorial Numbered Step Cards */
              <div className="space-y-2">
                {block.items.map((item, idx) => {
                  const rowColor =
                    styleTheme.ringPalette[idx % styleTheme.ringPalette.length];
                  const stepNum = item.stepLabel || toBengaliDigits(idx + 1);
                  return (
                    <div
                      key={item.id || `${block.id}-inf-${idx}`}
                      className={`flex items-stretch overflow-hidden rounded-[5px] border ${innerSurfaceClass}`}
                    >
                      <div
                        className="flex w-9 shrink-0 items-center justify-center font-ui text-sm font-bold text-white tabular-nums"
                        style={{ backgroundColor: rowColor }}
                      >
                        {stepNum}
                      </div>
                      <div className="min-w-0 flex-1 px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`font-ui text-xs font-bold leading-snug ${bodyTextClass}`}
                          >
                            {item.title}
                          </p>
                          {item.icon && (
                            <span style={{ color: rowColor }}>
                              {renderBlockIcon(item.icon, null)}
                            </span>
                          )}
                        </div>
                        {item.detail && (
                          <p
                            className={`mt-0.5 text-[11px] leading-relaxed ${mutedTextClass}`}
                          >
                            {item.detail}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      }

      case 'mindMap': {
        const baseTone = block.tone ?? 'emerald';
        const centerPal = getTonePalette(baseTone, theme, styleTheme);
        const half = Math.ceil(block.branches.length / 2);
        const leftBranches = block.branches.slice(0, half);
        const rightBranches = block.branches.slice(half);

        return (
          <section
            key={block.id}
            aria-label={block.title || block.centerLabel}
            className={panelCardClass}
          >
            {(block.title || block.description) && (
              <div className={`mb-3 border-b pb-2 ${dividerClass}`}>
                {block.title && (
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${centerPal.badgeBg} ${centerPal.badgeText}`}
                    >
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className={titleTextClass}>{block.title}</h4>
                  </div>
                )}
                {renderSectionDescription(block.description)}
              </div>
            )}

            {compactWidth ? (
              <div className="flex flex-col items-center">
                <div
                  className="flex min-h-[78px] min-w-[88px] max-w-[216px] flex-col items-center justify-center rounded-full border-2 px-4 py-2.5 text-center text-white shadow-sm"
                  style={{
                    backgroundColor: styleTheme.bannerPrimaryHex,
                    borderColor: styleTheme.bannerAccentHex,
                  }}
                >
                  <p className="font-ui text-[13px] font-bold leading-snug">
                    {block.centerLabel}
                  </p>
                  {block.centerSublabel && (
                    <p className="mt-0.5 text-[10px] leading-tight text-white/85">
                      {block.centerSublabel}
                    </p>
                  )}
                </div>

                {block.branches.length > 0 && (
                  <div className="relative mt-2.5 w-full pl-5 space-y-2">
                    <div
                      aria-hidden="true"
                      className="absolute top-0 bottom-3 left-2 w-[2px] rounded-full"
                      style={{
                        backgroundColor: styleTheme.primaryHex,
                        opacity: 0.45,
                      }}
                    />
                    {block.branches.map((br, bIdx) => {
                      const brTone =
                        br.tone ??
                        BRANCH_TONE_CYCLE[bIdx % BRANCH_TONE_CYCLE.length];
                      const brPal = getTonePalette(brTone, theme, styleTheme);
                      return (
                        <div
                          key={br.id || `${block.id}-lp-${bIdx}`}
                          className="relative"
                        >
                          <div
                            aria-hidden="true"
                            className="absolute top-1/2 -left-3 h-[2px] w-3 -translate-y-1/2"
                            style={{
                              backgroundColor: brPal.accentHex,
                              opacity: 0.75,
                            }}
                          />
                          <div
                            className={`rounded-[5px] border ${brPal.border} ${brPal.softBg} px-3 py-2`}
                          >
                            <p className={`font-ui text-xs font-bold ${bodyTextClass}`}>
                              {br.label}
                            </p>
                            {br.detail && (
                              <p className={`mt-0.5 text-[11px] leading-snug ${mutedTextClass}`}>
                                {br.detail}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="hidden sm:grid sm:grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div className="flex flex-col gap-2">
                    {leftBranches.map((br, bIdx) => {
                      const brTone =
                        br.tone ??
                        BRANCH_TONE_CYCLE[bIdx % BRANCH_TONE_CYCLE.length];
                      const brPal = getTonePalette(brTone, theme, styleTheme);
                      return (
                        <div
                          key={br.id || `${block.id}-l-${bIdx}`}
                          className="relative flex items-center justify-end"
                        >
                          <div
                            className={`w-full rounded-[5px] border ${brPal.border} ${brPal.softBg} px-2.5 py-2 text-right`}
                          >
                            <p className={`font-ui text-xs font-bold leading-snug ${bodyTextClass}`}>
                              {br.label}
                            </p>
                            {br.detail && (
                              <p className={`mt-0.5 text-[10.5px] leading-snug ${mutedTextClass}`}>
                                {br.detail}
                              </p>
                            )}
                          </div>
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 28 16"
                            className="h-4 w-6 shrink-0 overflow-visible"
                          >
                            <path
                              d="M 0 8 C 12 8, 16 8, 28 8"
                              fill="none"
                              stroke={brPal.accentHex}
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeOpacity="0.65"
                            />
                            <circle cx="2" cy="8" r="2.5" fill={brPal.accentHex} />
                          </svg>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-center px-1">
                    <div
                      className="flex h-26 w-26 flex-col items-center justify-center rounded-full border-2 p-3 text-center text-white shadow-sm"
                      style={{
                        backgroundColor: styleTheme.bannerPrimaryHex,
                        borderColor: styleTheme.bannerAccentHex,
                      }}
                    >
                      <p className="font-ui text-xs font-bold leading-snug break-words">
                        {block.centerLabel}
                      </p>
                      {block.centerSublabel && (
                        <p className="mt-0.5 text-[10px] leading-tight text-white/85 break-words">
                          {block.centerSublabel}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    {rightBranches.map((br, bIdx) => {
                      const brTone =
                        br.tone ??
                        BRANCH_TONE_CYCLE[
                          (half + bIdx) % BRANCH_TONE_CYCLE.length
                        ];
                      const brPal = getTonePalette(brTone, theme, styleTheme);
                      return (
                        <div
                          key={br.id || `${block.id}-r-${bIdx}`}
                          className="relative flex items-center justify-start"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 28 16"
                            className="h-4 w-6 shrink-0 overflow-visible"
                          >
                            <path
                              d="M 0 8 C 12 8, 16 8, 28 8"
                              fill="none"
                              stroke={brPal.accentHex}
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeOpacity="0.65"
                            />
                            <circle cx="26" cy="8" r="2.5" fill={brPal.accentHex} />
                          </svg>
                          <div
                            className={`w-full rounded-[5px] border ${brPal.border} ${brPal.softBg} px-2.5 py-2 text-left`}
                          >
                            <p className={`font-ui text-xs font-bold leading-snug ${bodyTextClass}`}>
                              {br.label}
                            </p>
                            {br.detail && (
                              <p className={`mt-0.5 text-[10.5px] leading-snug ${mutedTextClass}`}>
                                {br.detail}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:hidden flex flex-col items-center">
                  <div
                    className="flex min-h-[78px] min-w-[84px] max-w-[200px] flex-col items-center justify-center rounded-full border-2 px-4 py-2.5 text-center text-white shadow-sm"
                    style={{
                      backgroundColor: styleTheme.bannerPrimaryHex,
                      borderColor: styleTheme.bannerAccentHex,
                    }}
                  >
                    <p className="font-ui text-[13px] font-bold leading-snug">
                      {block.centerLabel}
                    </p>
                    {block.centerSublabel && (
                      <p className="mt-0.5 text-[10px] leading-tight text-white/85">
                        {block.centerSublabel}
                      </p>
                    )}
                  </div>
                  {block.branches.length > 0 && (
                    <div className="relative mt-2 w-full pl-5 space-y-2">
                      <div
                        aria-hidden="true"
                        className="absolute top-0 bottom-3 left-2 w-[2px] rounded-full"
                        style={{
                          backgroundColor: styleTheme.primaryHex,
                          opacity: 0.45,
                        }}
                      />
                      {block.branches.map((br, bIdx) => {
                        const brTone =
                          br.tone ??
                          BRANCH_TONE_CYCLE[bIdx % BRANCH_TONE_CYCLE.length];
                        const brPal = getTonePalette(brTone, theme, styleTheme);
                        return (
                          <div
                            key={br.id || `${block.id}-m-${bIdx}`}
                            className="relative"
                          >
                            <div
                              aria-hidden="true"
                              className="absolute top-1/2 -left-3 h-[2px] w-3 -translate-y-1/2"
                              style={{
                                backgroundColor: brPal.accentHex,
                                opacity: 0.75,
                              }}
                            />
                            <div
                              className={`rounded-[5px] border ${brPal.border} ${brPal.softBg} px-3 py-2`}
                            >
                              <p className={`font-ui text-xs font-bold ${bodyTextClass}`}>
                                {br.label}
                              </p>
                              {br.detail && (
                                <p className={`mt-0.5 text-[11px] leading-snug ${mutedTextClass}`}>
                                  {br.detail}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        );
      }

      case 'timeline': {
        const useCircular =
          block.layout === 'circular' ||
          (block.layout !== 'vertical' &&
            styleTheme.prefersCircularTimeline &&
            block.events.length >= 3);

        return (
          <section
            key={block.id}
            aria-label={block.title || 'সময়ক্রম'}
            className={panelCardClass}
            data-timeline-layout={useCircular ? 'circular' : 'vertical'}
          >
            {(block.title || block.description) && (
              <div className={`mb-3 border-b pb-2 ${dividerClass}`}>
                {block.title && (
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-white"
                      style={{ backgroundColor: styleTheme.bannerPrimaryHex }}
                    >
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className={titleTextClass}>{block.title}</h4>
                  </div>
                )}
                {renderSectionDescription(block.description)}
              </div>
            )}

            {useCircular ? (
              <CircularTimelineWheel
                events={block.events}
                styleTheme={styleTheme}
                title={block.title}
              />
            ) : (
              <ol
                className="relative ml-2 space-y-3 border-l-2 pl-4"
                style={{ borderColor: `${styleTheme.primaryHex}45` }}
              >
                {block.events.map((ev, eIdx) => {
                  const dotHex =
                    styleTheme.ringPalette[eIdx % styleTheme.ringPalette.length];
                  return (
                    <li
                      key={ev.id || `${block.id}-ev-${eIdx}`}
                      className="relative"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full ring-2"
                        style={{
                          backgroundColor: dotHex,
                          ['--tw-ring-color' as string]: styleTheme.pageBgHex,
                        }}
                      />
                      <span
                        className="inline-block font-ui text-[10.5px] font-bold tabular-nums"
                        style={{ color: dotHex }}
                      >
                        {ev.timeLabel}
                      </span>
                      <p
                        className={`font-ui mt-0.5 text-[12.5px] font-bold leading-snug ${bodyTextClass}`}
                      >
                        {ev.title}
                      </p>
                      {ev.description && (
                        <p
                          className={`mt-0.5 text-[11.5px] leading-relaxed ${mutedTextClass}`}
                        >
                          {ev.description}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        );
      }

      case 'flowchart': {
        return (
          <section
            key={block.id}
            aria-label={block.title || 'ফ্লোচার্ট'}
            className={panelCardClass}
            data-block-kind="flowchart"
          >
            {(block.title || block.description) && (
              <div className={`mb-3 border-b pb-2 ${dividerClass}`}>
                {block.title && (
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-white"
                      style={{ backgroundColor: styleTheme.bannerPrimaryHex }}
                    >
                      <Workflow className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className={titleTextClass}>{block.title}</h4>
                  </div>
                )}
                {renderSectionDescription(block.description)}
              </div>
            )}

            <ol className="flex flex-col items-stretch">
              {block.steps.map((st, sIdx) => {
                const stepColor =
                  styleTheme.ringPalette[sIdx % styleTheme.ringPalette.length];
                const isLast = sIdx === block.steps.length - 1;
                return (
                  <li
                    key={st.id || `${block.id}-fl-${sIdx}`}
                    className="flex flex-col items-center"
                  >
                    <div
                      className={`flex w-full items-start gap-2.5 rounded-[5px] border px-3 py-2 ${innerSurfaceClass}`}
                    >
                      <span
                        className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] font-ui text-[11px] font-bold text-white tabular-nums"
                        style={{ backgroundColor: stepColor }}
                      >
                        {st.stepLabel || toBengaliDigits(sIdx + 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`font-ui text-xs font-bold leading-snug ${bodyTextClass}`}>
                          {st.title}
                        </p>
                        {st.detail && (
                          <p className={`mt-0.5 text-[11px] leading-relaxed ${mutedTextClass}`}>
                            {st.detail}
                          </p>
                        )}
                      </div>
                    </div>
                    {!isLast && (
                      <div
                        aria-hidden="true"
                        className="flex flex-col items-center py-0.5"
                        style={{ color: styleTheme.accentHex }}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      }

      case 'comparison': {
        return (
          <section
            key={block.id}
            aria-label={block.title || 'তুলনামূলক চার্ট'}
            className={panelCardClass}
            data-block-kind="comparison"
          >
            {(block.title || block.description) && (
              <div className={`mb-3 border-b pb-2 ${dividerClass}`}>
                {block.title && (
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-white"
                      style={{ backgroundColor: styleTheme.bannerPrimaryHex }}
                    >
                      <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className={titleTextClass}>{block.title}</h4>
                  </div>
                )}
                {renderSectionDescription(block.description)}
              </div>
            )}

            <div className={`overflow-hidden rounded-[5px] border ${dividerClass}`}>
              {/* Column Headers */}
              <div className="grid grid-cols-2 text-center font-ui text-[11.5px] font-bold text-white">
                <div
                  className="px-2.5 py-2"
                  style={{ backgroundColor: styleTheme.bannerPrimaryHex }}
                >
                  {block.leftTitle}
                </div>
                <div
                  className="px-2.5 py-2"
                  style={{ backgroundColor: styleTheme.bannerAccentHex }}
                >
                  {block.rightTitle}
                </div>
              </div>

              {/* Comparison Rows */}
              <div className={`divide-y ${dividerClass}`}>
                {block.rows.map((row, rIdx) => (
                  <div
                    key={row.id || `${block.id}-cmp-${rIdx}`}
                    className={
                      isNight ? 'bg-[#151A1E]/70' : 'bg-white/90'
                    }
                  >
                    <div
                      className={`border-b px-2.5 py-1 text-center font-ui text-[10.5px] font-bold ${dividerClass} ${styleTheme.subtitleTextClass}`}
                    >
                      {row.aspect}
                    </div>
                    <div className={`grid grid-cols-2 divide-x ${dividerClass}`}>
                      <p className={`px-2.5 py-2 text-[11.5px] leading-relaxed ${bodyTextClass}`}>
                        {row.leftValue}
                      </p>
                      <p className={`px-2.5 py-2 text-[11.5px] leading-relaxed ${bodyTextClass}`}>
                        {row.rightValue}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );
      }

      case 'routine': {
        return (
          <section
            key={block.id}
            aria-label={block.title || 'দৈনন্দিন রুটিন চার্ট'}
            className={panelCardClass}
            data-block-kind="routine"
          >
            {(block.title || block.description) && (
              <div className={`mb-3 border-b pb-2 ${dividerClass}`}>
                {block.title && (
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-white"
                      style={{ backgroundColor: styleTheme.bannerPrimaryHex }}
                    >
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className={titleTextClass}>{block.title}</h4>
                  </div>
                )}
                {renderSectionDescription(block.description)}
              </div>
            )}

            <ol className="space-y-1.5">
              {block.items.map((item, rIdx) => {
                const slotColor =
                  styleTheme.ringPalette[rIdx % styleTheme.ringPalette.length];
                return (
                  <li
                    key={item.id || `${block.id}-rt-${rIdx}`}
                    className={`grid grid-cols-[minmax(76px,auto)_1fr] items-stretch overflow-hidden rounded-[5px] border ${innerSurfaceClass}`}
                  >
                    <div
                      className="flex items-center justify-center px-2 py-2 text-center font-ui text-[10.5px] font-bold text-white tabular-nums"
                      style={{ backgroundColor: slotColor }}
                    >
                      {item.timeLabel}
                    </div>
                    <div className="min-w-0 px-2.5 py-2">
                      <p className={`font-ui text-xs font-bold leading-snug ${bodyTextClass}`}>
                        {item.activity}
                      </p>
                      {item.note && (
                        <p className={`mt-0.5 text-[11px] leading-snug ${mutedTextClass}`}>
                          {item.note}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      }

      case 'infoBox': {
        const pal = getTonePalette(block.tone, theme, styleTheme);
        return (
          <section
            key={block.id}
            aria-label={block.title}
            className={`rounded-[6px] border ${pal.border} ${pal.softBg} p-3.5`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${pal.badgeBg} ${pal.badgeText}`}
              >
                {renderBlockIcon(
                  block.icon,
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
              </span>
              <h4 className={titleTextClass}>{block.title}</h4>
            </div>
            {renderSectionDescription(block.description)}
            {block.items.length > 0 && (
              <ul className="mt-2.5 space-y-1.5">
                {block.items.map((item, idx) => (
                  <li
                    key={`${block.id}-it-${idx}`}
                    className={`flex items-start gap-2 text-[12.5px] leading-relaxed ${bodyTextClass}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${pal.bulletBg}`}
                    />
                    <span className="font-literary">{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      }

      case 'cardList': {
        const pal = getTonePalette(block.tone, theme, styleTheme);
        return (
          <section
            key={block.id}
            aria-label={block.title || 'তালিকা কার্ড'}
            className={panelCardClass}
          >
            {(block.title || block.description) && (
              <div className={`mb-2.5 border-b pb-2 ${dividerClass}`}>
                {block.title && (
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${pal.badgeBg} ${pal.badgeText}`}
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className={titleTextClass}>{block.title}</h4>
                  </div>
                )}
                {renderSectionDescription(block.description)}
              </div>
            )}
            <div
              className={`grid grid-cols-1 gap-2 ${
                compactWidth ? '' : 'sm:grid-cols-2'
              }`}
            >
              {block.cards.map((card, cIdx) => {
                const badgeHex =
                  styleTheme.ringPalette[cIdx % styleTheme.ringPalette.length];
                return (
                  <div
                    key={card.id || `${block.id}-cd-${cIdx}`}
                    className={`rounded-[5px] border ${innerSurfaceClass} p-2.5 flex items-start gap-2.5`}
                  >
                    <span
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] font-ui font-bold text-[11px] text-white"
                      style={{ backgroundColor: badgeHex }}
                    >
                      {renderBlockIcon(
                        card.icon,
                        <span>{toBengaliDigits(cIdx + 1)}</span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <h5 className={`font-ui text-xs font-bold leading-snug ${bodyTextClass}`}>
                          {card.title}
                        </h5>
                        {card.badge && (
                          <span
                            className="text-[10px] font-semibold"
                            style={{ color: badgeHex }}
                          >
                            · {card.badge}
                          </span>
                        )}
                      </div>
                      {card.text && (
                        <p className={`mt-0.5 text-[11.5px] leading-relaxed ${mutedTextClass}`}>
                          {card.text}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      }

      case 'image': {
        return (
          <figure
            key={block.id}
            onContextMenu={(e) => e.preventDefault()}
            onDragStart={(e) => e.preventDefault()}
            className={panelCardClass}
          >
            <div
              style={{ backgroundColor: styleTheme.pageBgHex }}
              className="mx-auto h-[220px] sm:h-[260px] w-full overflow-hidden rounded-[4px]"
            >
              <WoodcutPlateArt
                imageUrl={block.imageUrl}
                sceneId={block.woodcutSvgScene ?? 'palm_manuscript'}
                alt={block.alt || block.caption || 'দৃশ্যচিত্র'}
                fit="contain"
                showFrame={false}
                priority={true}
                className="h-full w-full"
              />
            </div>
            {block.caption && (
              <figcaption
                className={`font-literary mt-2 text-center text-[11.5px] leading-snug ${mutedTextClass}`}
              >
                {block.caption}
              </figcaption>
            )}
          </figure>
        );
      }

      case 'quoteBox': {
        const pal = getTonePalette(block.tone, theme, styleTheme);
        return (
          <blockquote
            key={block.id}
            className={`my-1 rounded-[5px] border-y ${pal.border} ${pal.softBg} px-4 py-3`}
          >
            {block.arabicText && (
              <p
                dir="rtl"
                lang="ar"
                className={`mb-2 text-right text-base sm:text-lg leading-[2] ${bodyTextClass}`}
                style={{
                  fontFamily:
                    '"Amiri", "Scheherazade New", "Traditional Arabic", "Noto Naskh Arabic", Georgia, serif',
                }}
              >
                {block.arabicText}
              </p>
            )}
            <p className={`font-literary text-[13.5px] sm:text-sm italic leading-relaxed ${bodyTextClass}`}>
              “{block.text}”
            </p>
            {block.reference && (
              <footer
                className={`mt-1.5 flex items-center gap-1.5 text-[11px] font-medium ${pal.badgeText}`}
              >
                <Quote className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{block.reference}</span>
              </footer>
            )}
          </blockquote>
        );
      }

      case 'paragraph': {
        const blockSegs = segmentMap.get(block.id) ?? [];
        if (blockSegs.length === 0) return null;
        return (
          <div key={block.id} className="py-0.5">
            <InteractiveProse
              segments={blockSegs}
              isPorboOpener={
                Boolean(isPorboOpener) && block.id === firstParagraphId
              }
              fontScale={fontScale}
              activeSegmentId={activeSegmentId}
              activeSegmentProgress={activeSegmentProgress}
              isPlaying={isPlaying}
              glossary={glossary}
              onSeekSegment={onSeekSegment}
              onSelectGlossary={onSelectGlossary}
              onSelectCitation={onSelectCitation}
            />
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <article
      data-design-style={styleTheme.styleId}
      className={`flex flex-col overflow-hidden ${
        fixedFrame ? 'h-full min-h-0' : 'min-h-full'
      } ${styleTheme.bodyTextClass}`}
      style={{
        backgroundColor: transparentBg ? 'transparent' : styleTheme.pageBgHex,
      }}
    >
      {/* 1. TOP HEADLINE BANNER (Fixed/Static Across All 4 Styles, Unique Palette & Geometric Accents) */}
      <header className="relative w-full shrink-0 overflow-hidden">
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full pointer-events-none select-none"
        >
          {styleTheme.isMinimalEditorial ? (
            <>
              <rect
                x="0"
                y="0"
                width="1000"
                height="100"
                fill={styleTheme.bannerPrimaryHex}
              />
              <rect
                x="0"
                y="92"
                width="1000"
                height="8"
                fill={styleTheme.bannerAccentHex}
              />
              <polygon
                points="930,0 1000,0 1000,92 895,92"
                fill={styleTheme.bannerAccentHex}
                opacity="0.28"
              />
            </>
          ) : (
            <>
              <polygon
                points="0,0 905,0 848,100 0,100"
                fill={styleTheme.bannerPrimaryHex}
              />
              <polygon
                points="922,0 1000,0 1000,34 948,74 880,74"
                fill={styleTheme.bannerAccentHex}
              />
              {styleTheme.hasIslamicGeometry && (
                <line
                  x1="0"
                  y1="96"
                  x2="852"
                  y2="96"
                  stroke={styleTheme.ornamentHex}
                  strokeWidth="4"
                  opacity="0.85"
                />
              )}
            </>
          )}
        </svg>

        {/* Emerald-Gold Subtle Islamic Geometric Star Ornament in Banner Corner */}
        {styleTheme.hasIslamicGeometry && (
          <IslamicGeometricCornerOrnament
            color={styleTheme.ornamentHex}
            className="absolute right-3 top-1/2 -translate-y-1/2 h-11 w-11 z-10 opacity-85"
          />
        )}

        <div className="relative z-10 pr-20 sm:pr-24 pl-4 sm:pl-5 py-2.5 sm:py-3">
          {chapterMotif && (
            <p
              className={`font-ui mb-0.5 text-[10.5px] font-semibold tracking-wide ${styleTheme.bannerKickerClass}`}
            >
              {chapterMotif}
            </p>
          )}
          <h2
            className="font-ui text-[16px] sm:text-[18px] font-bold leading-snug text-white"
            style={{ textWrap: 'balance' }}
          >
            {headlineTitle || 'অধ্যায় ও বিশ্লেষণ'}
          </h2>
        </div>
      </header>

      {/* Optional Fixed Mobile Scene Image (Non-Scrolling Above Prose Area) */}
      {pinnedScene && (
        <figure
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
          style={{ backgroundColor: styleTheme.pageBgHex }}
          className={`shrink-0 border-b px-3.5 py-2 select-none ${styleTheme.pinnedSceneBgClass}`}
        >
          <div
            style={{ backgroundColor: styleTheme.pageBgHex }}
            className="relative mx-auto h-[144px] sm:h-[168px] w-full overflow-hidden rounded-[4px]"
          >
            {onOpenSceneLightbox ? (
              <>
                <button
                  type="button"
                  onClick={onOpenSceneLightbox}
                  aria-label="দৃশ্যচিত্রটি বড় করে দেখুন"
                  className="block h-full w-full cursor-zoom-in"
                >
                  <WoodcutPlateArt
                    imageUrl={pinnedScene.imageUrl}
                    sceneId={pinnedScene.sceneId ?? 'palm_manuscript'}
                    alt={pinnedScene.alt}
                    fit="contain"
                    showFrame={false}
                    priority={true}
                    className="h-full w-full"
                  />
                </button>
                <button
                  type="button"
                  onClick={onOpenSceneLightbox}
                  aria-label="বড় করে দেখুন"
                  className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded-[3px] bg-[#161310]/80 px-2 py-0.5 text-[10.5px] font-medium text-[#FAF6EE] cursor-pointer"
                >
                  <Maximize2 className="h-3 w-3" aria-hidden="true" />
                  <span>জুম</span>
                </button>
              </>
            ) : (
              <WoodcutPlateArt
                imageUrl={pinnedScene.imageUrl}
                sceneId={pinnedScene.sceneId ?? 'palm_manuscript'}
                alt={pinnedScene.alt}
                fit="contain"
                showFrame={false}
                priority={true}
                className="h-full w-full"
              />
            )}
          </div>
          {pinnedScene.caption && (
            <figcaption
              className={`font-literary mt-1 text-center text-[11px] leading-snug truncate ${styleTheme.mutedTextClass}`}
            >
              {pinnedScene.caption}
            </figcaption>
          )}
        </figure>
      )}

      {/* 2. CLEAN EDITORIAL BODY: Only This Inner Section Scrolls When fixedFrame Is Enabled */}
      <div
        ref={fixedFrame ? bodyScrollRef : undefined}
        className={`px-4 sm:px-5 pt-3 space-y-3.5 ${
          fixedFrame
            ? 'book-page-scroll min-h-0 flex-1 overflow-y-auto pb-5'
            : 'flex-1 pb-3.5'
        }`}
      >
        {/* Optional Subtitle / Lead Quote under Headline */}
        {headlineSubtitle && (
          <div className={`border-b pb-2.5 ${styleTheme.dividerClass}`}>
            <p
              className={`font-literary text-[13px] sm:text-[13.5px] italic font-medium leading-relaxed ${styleTheme.subtitleTextClass}`}
            >
              {headlineSubtitle}
            </p>
          </div>
        )}

        {/* Fallback Scene Image when not pinned above scroll */}
        {showFallbackTopScene && fallbackSceneIllustration && (
          <figure
            onContextMenu={(e) => e.preventDefault()}
            onDragStart={(e) => e.preventDefault()}
            className={styleTheme.panelCardClass}
          >
            <div
              style={{ backgroundColor: styleTheme.pageBgHex }}
              className="mx-auto h-[220px] sm:h-[260px] w-full overflow-hidden rounded-[4px]"
            >
              <WoodcutPlateArt
                imageUrl={fallbackSceneIllustration.imageUrl}
                sceneId={fallbackSceneIllustration.woodcutSvgScene}
                alt={
                  fallbackSceneIllustration.alt ||
                  fallbackSceneIllustration.caption ||
                  'দৃশ্যচিত্র'
                }
                fit="contain"
                showFrame={false}
                priority={true}
                className="h-full w-full"
              />
            </div>
            {fallbackSceneIllustration.caption && (
              <figcaption
                className={`font-literary mt-2 text-center text-[11.5px] leading-snug ${styleTheme.mutedTextClass}`}
              >
                {fallbackSceneIllustration.caption}
              </figcaption>
            )}
          </figure>
        )}

        {/* 3. INLINE PROSE + VISUAL BLOCKS */}
        <div className="space-y-3.5">
          {bodyBlocks.map((b) => renderInlineBlock(b))}
          {citationsContent}
          {footerExtraContent}
        </div>

        {/* 4. SOURCE / REFERENCE LINE (Small Font, Never Read in Audio) */}
        {resolvedSourceText && (
          <p
            className={`pt-2 border-t text-[11px] italic leading-snug ${styleTheme.dividerClass} ${styleTheme.mutedTextClass}`}
          >
            {resolvedSourceText}
          </p>
        )}
      </div>

      {/* 5. BOTTOM DIAGONAL THEMED FOOTER BAND (Static/Fixed) */}
      <footer className="relative mt-auto h-7 shrink-0 w-full overflow-hidden select-none">
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full pointer-events-none"
        >
          <polygon
            points="0,38 140,38 104,100 0,100"
            fill={styleTheme.bannerPrimaryHex}
          />
          <polygon
            points="158,16 1000,16 1000,100 116,100"
            fill={styleTheme.bannerAccentHex}
          />
        </svg>

        <div className="relative z-10 flex h-full items-end justify-end px-4 sm:px-5 pb-1 text-[10.5px] font-ui font-semibold text-white tabular-nums">
          {(porboNumber !== undefined || pageNumber !== undefined) && (
            <span className="drop-shadow-[0_1px_1px_rgba(0,0,0,0.22)]">
              {porboNumber !== undefined
                ? `পর্ব ${toBengaliDigits(porboNumber)}`
                : ''}
              {porboNumber !== undefined && pageNumber !== undefined ? ' · ' : ''}
              {pageNumber !== undefined
                ? totalPages !== undefined
                  ? `পৃষ্ঠা ${toBengaliDigits(pageNumber)} / ${toBengaliDigits(totalPages)}`
                  : `পৃষ্ঠা ${toBengaliDigits(pageNumber)}`
                : ''}
            </span>
          )}
        </div>
      </footer>
    </article>
  );
};
