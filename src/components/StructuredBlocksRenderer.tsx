import React, { useMemo } from 'react';
import {
  BookOpen,
  Calendar,
  Compass,
  Feather,
  GitBranch,
  Info,
  Layers,
  ListChecks,
  MapPin,
  Quote,
  Sparkles,
  Star,
} from 'lucide-react';
import type {
  AudioSegment,
  BookIllustration,
  ChartBlockNode,
  GlossaryTerm,
  PageBlock,
  PageBlockTone,
  PageVisualType,
  ReaderTheme,
  SegmentCitation,
} from '../types/story';
import { splitSegmentsByParagraphBlocks } from '../lib/storyRepository';
import { toBengaliDigits } from '../utils/bengali';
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
  theme: ReaderTheme = 'warm'
): TonePalette {
  const isNight = theme === 'night';
  switch (tone) {
    case 'emerald':
      return {
        border: isNight ? 'border-emerald-400/35' : 'border-emerald-700/28',
        softBg: isNight ? 'bg-emerald-950/35' : 'bg-emerald-50/75',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-emerald-800/85 to-emerald-950/80'
          : 'bg-gradient-to-r from-[#1E5646] to-[#2B6E5B]',
        ribbonText: 'text-[#FAF6EE]',
        badgeBg: isNight ? 'bg-emerald-400/18' : 'bg-emerald-700/12',
        badgeText: isNight ? 'text-emerald-200' : 'text-emerald-900',
        accentHex: isNight ? '#34d399' : '#1e5646',
        bulletBg: isNight ? 'bg-emerald-400' : 'bg-emerald-700',
      };
    case 'sky':
      return {
        border: isNight ? 'border-sky-400/35' : 'border-sky-700/28',
        softBg: isNight ? 'bg-sky-950/35' : 'bg-sky-50/75',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-sky-800/85 to-sky-950/80'
          : 'bg-gradient-to-r from-[#1F4B70] to-[#2C6491]',
        ribbonText: 'text-[#FAF6EE]',
        badgeBg: isNight ? 'bg-sky-400/18' : 'bg-sky-700/12',
        badgeText: isNight ? 'text-sky-200' : 'text-sky-900',
        accentHex: isNight ? '#38bdf8' : '#1f4b70',
        bulletBg: isNight ? 'bg-sky-400' : 'bg-sky-700',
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
        border: isNight ? 'border-purple-400/35' : 'border-[#6D328A]/28',
        softBg: isNight ? 'bg-purple-950/35' : 'bg-[#F8F3FB]',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-[#582972] to-[#3A1A4C]'
          : 'bg-gradient-to-r from-[#6D328A] to-[#8342A3]',
        ribbonText: 'text-white',
        badgeBg: isNight ? 'bg-purple-400/20' : 'bg-[#6D328A]/12',
        badgeText: isNight ? 'text-purple-200' : 'text-[#5A2474]',
        accentHex: isNight ? '#c084fc' : '#6d328a',
        bulletBg: isNight ? 'bg-purple-400' : 'bg-[#6d328a]',
      };
    case 'slate':
      return {
        border: isNight ? 'border-white/15' : 'border-[#E2DDE8]',
        softBg: isNight ? 'bg-[#211E29]' : 'bg-[#F8F7FA]',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-[#38312A] to-[#26211C]'
          : 'bg-gradient-to-r from-[#4A4035] to-[#635648]',
        ribbonText: 'text-white',
        badgeBg: isNight ? 'bg-white/10' : 'bg-stone-800/10',
        badgeText: isNight ? 'text-[#E7E2EE]' : 'text-[#2D2835]',
        accentHex: isNight ? '#c8b9a6' : '#5a5046',
        bulletBg: isNight ? 'bg-[#B4ACC0]' : 'bg-[#5A5046]',
      };
    case 'amber':
    default:
      return {
        border: isNight ? 'border-amber-400/35' : 'border-[#F3921F]/35',
        softBg: isNight ? 'bg-amber-950/28' : 'bg-[#FFF9EF]',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-[#A56212] to-[#7C470A]'
          : 'bg-gradient-to-r from-[#D97706] to-[#F3921F]',
        ribbonText: 'text-white',
        badgeBg: isNight ? 'bg-amber-400/18' : 'bg-[#F3921F]/16',
        badgeText: isNight ? 'text-amber-200' : 'text-[#9A4E04]',
        accentHex: isNight ? '#f59e0b' : '#e07b10',
        bulletBg: isNight ? 'bg-amber-400' : 'bg-[#e07b10]',
      };
  }
}

const BRANCH_TONE_CYCLE: PageBlockTone[] = [
  'violet',
  'amber',
  'emerald',
  'sky',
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
  if (lower === 'info') return <Info className="h-4 w-4 shrink-0" />;
  if (lower === 'list') return <ListChecks className="h-4 w-4 shrink-0" />;
  if (lower === 'compass' || lower === 'map')
    return <Compass className="h-4 w-4 shrink-0" />;
  if (lower === 'quote') return <Quote className="h-4 w-4 shrink-0" />;
  if (lower === 'feather') return <Feather className="h-4 w-4 shrink-0" />;
  return (
    <span
      className="inline-flex items-center justify-center text-sm leading-none"
      aria-hidden="true"
    >
      {trimmed}
    </span>
  );
}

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
  visited: Set<string>;
}> = ({ node, depth, parentTone, theme, visited }) => {
  if (depth > 6 || visited.has(node.id)) return null;
  const nextVisited = new Set(visited);
  nextVisited.add(node.id);

  const nodeTone = node.tone ?? parentTone;
  const pal = getTonePalette(nodeTone, theme);
  const isNight = theme === 'night';
  const hasChildren = node.children.length > 0;
  const isRoot = depth === 0;

  return (
    <div className="inline-flex flex-col items-center">
      {/* Node Card */}
      <div
        className={`relative min-w-[96px] max-w-[164px] rounded-[5px] border px-2.5 py-1.5 text-center shadow-[0_1px_2px_rgba(20,14,32,0.06)] ${
          isRoot
            ? `${pal.ribbonBg} ${pal.ribbonText} border-transparent`
            : `${pal.softBg} ${pal.border} ${
                isNight ? 'text-[#EFEAF4]' : 'text-[#1E1B24]'
              }`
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
              isRoot
                ? 'text-white/85'
                : isNight
                  ? 'text-[#B8AFC4]'
                  : 'text-[#5C5366]'
            }`}
          >
            {node.sublabel}
          </p>
        )}
      </div>

      {/* Connector Stem + Children */}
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

interface StructuredBlocksRendererProps {
  blocks: PageBlock[];
  segments: AudioSegment[];
  isPorboOpener?: boolean;
  porboTitle?: string;
  porboNumber?: number;
  pageNumber?: number;
  totalPages?: number;
  chapterMotif?: string;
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
  /** True when rendered inside a single book-page column (~400px) so mind maps stay wide and crisp */
  compactWidth?: boolean;
  /** True when parent book page supplies the white curved-paper surface */
  transparentBg?: boolean;
  /** Lock top headline banner and bottom magazine footer in place while only inner content scrolls */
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

  const renderInlineBlock = (block: PageBlock) => {
    const panelCardClass = isNight
      ? 'rounded-[6px] border border-white/12 bg-[#201D28] p-3.5'
      : 'rounded-[6px] border border-[#E6E0EC] bg-[#FAF9FC] p-3.5';

    const titleTextClass = isNight
      ? 'font-ui text-[13px] font-bold text-[#F3EEF8]'
      : 'font-ui text-[13px] font-bold text-[#4A1F63]';

    switch (block.type) {
      case 'chart': {
        const baseTone = block.tone ?? 'violet';
        const pal = getTonePalette(baseTone, theme);
        const roots = buildChartHierarchy(block.nodes, block.rootLabel);
        return (
          <section
            key={block.id}
            aria-label={block.title || 'বংশতালিকা চার্ট'}
            className={panelCardClass}
          >
            {block.title && (
              <div
                className={`mb-3 flex items-center gap-2 border-b pb-2 ${
                  isNight ? 'border-white/10' : 'border-[#EAE4F0]'
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${pal.badgeBg} ${pal.badgeText}`}
                >
                  <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h4 className={titleTextClass}>{block.title}</h4>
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
        const pal = getTonePalette(baseTone, theme);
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
            {(block.title || block.subtitle) && (
              <div
                className={`mb-3 border-b pb-2 ${
                  isNight ? 'border-white/10' : 'border-[#EAE4F0]'
                }`}
              >
                {block.title && (
                  <h4 className={titleTextClass}>{block.title}</h4>
                )}
                {block.subtitle && (
                  <p
                    className={`mt-0.5 text-[11px] ${
                      isNight ? 'text-[#B8AFC4]' : 'text-[#625A6D]'
                    }`}
                  >
                    {block.subtitle}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              {block.bars.map((bar, bIdx) => {
                const barTone =
                  bar.tone ??
                  (bIdx % 2 === 0 ? baseTone : 'violet');
                const barPal = getTonePalette(barTone, theme);
                const pct = Math.max(
                  6,
                  Math.min(100, Math.round((bar.value / maxVal) * 100))
                );
                const valDisplay =
                  bar.displayValue ||
                  `${toBengaliDigits(bar.value)}${block.unit ? ` ${block.unit}` : ''}`;

                return (
                  <div key={bar.id || `${block.id}-bar-${bIdx}`} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span
                        className={`font-ui font-semibold ${
                          isNight ? 'text-[#EFEAF4]' : 'text-[#231E29]'
                        }`}
                      >
                        {bar.label}
                      </span>
                      <span
                        className={`tabular-nums font-ui font-bold shrink-0 ${barPal.badgeText}`}
                      >
                        {valDisplay}
                      </span>
                    </div>
                    <div
                      className={`h-3 w-full overflow-hidden rounded-[3px] ${
                        isNight ? 'bg-white/8' : 'bg-[#EAE5F0]'
                      }`}
                    >
                      <div
                        className="h-full rounded-[3px] transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: barPal.accentHex,
                        }}
                      />
                    </div>
                    {bar.note && (
                      <p
                        className={`text-[10.5px] leading-snug ${
                          isNight ? 'text-[#AFA6BC]' : 'text-[#645C70]'
                        }`}
                      >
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
        const baseTone = block.tone ?? 'amber';
        const hasCoords = block.stops.some(
          (st) => typeof st.x === 'number' && typeof st.y === 'number'
        );
        const coords = block.stops.map((st, idx) => {
          if (typeof st.x === 'number' && typeof st.y === 'number') {
            return { x: st.x, y: st.y };
          }
          const count = Math.max(1, block.stops.length - 1);
          const t = block.stops.length === 1 ? 0.5 : idx / count;
          const x = Math.round(16 + t * 68);
          const y = Math.round(
            52 + Math.sin(idx * 1.45) * 18 - t * 8
          );
          return { x, y };
        });

        const pathD = coords
          .map((pt, i) =>
            i === 0
              ? `M ${pt.x * 3} ${pt.y * 1.65}`
              : `L ${pt.x * 3} ${pt.y * 1.65}`
          )
          .join(' ');

        return (
          <section
            key={block.id}
            aria-label={block.title || 'মানচিত্র ও যাত্রাপথ'}
            className={panelCardClass}
          >
            {(block.title || block.regionLabel) && (
              <div
                className={`mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b pb-2 ${
                  isNight ? 'border-white/10' : 'border-[#EAE4F0]'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <MapPin
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isNight ? 'text-amber-300' : 'text-[#D97706]'
                    }`}
                    aria-hidden="true"
                  />
                  <h4 className={titleTextClass}>
                    {block.title || 'ঐতিহাসিক অবস্থান ও যাত্রাপথ'}
                  </h4>
                </div>
                {block.regionLabel && (
                  <span
                    className={`text-[10.5px] font-medium ${
                      isNight ? 'text-[#C4B8D4]' : 'text-[#6D328A]'
                    }`}
                  >
                    {block.regionLabel}
                  </span>
                )}
              </div>
            )}

            {/* Stylized Crisp Vector Map Silhouette + Route Path (Zero Rasterized Text) */}
            <div
              className={`relative overflow-hidden rounded-[5px] border ${
                isNight
                  ? 'border-white/10 bg-[#17151E]'
                  : 'border-[#E6E1EC] bg-white'
              }`}
            >
              <svg
                viewBox="0 0 300 165"
                className="block h-36 sm:h-40 w-full select-none"
                role="img"
                aria-label={block.routeLabel || block.title || 'ভৌগোলিক রুট'}
              >
                {/* Subtle Latitude / Longitude Cartographic Grid */}
                <g
                  stroke={isNight ? '#2B2736' : '#EFEBF4'}
                  strokeWidth="0.8"
                  strokeDasharray="2 3"
                >
                  <line x1="0" y1="42" x2="300" y2="42" />
                  <line x1="0" y1="84" x2="300" y2="84" />
                  <line x1="0" y1="126" x2="300" y2="126" />
                  <line x1="75" y1="0" x2="75" y2="165" />
                  <line x1="150" y1="0" x2="150" y2="165" />
                  <line x1="225" y1="0" x2="225" y2="165" />
                </g>

                {/* Stylized Clean Regional Landmass Silhouettes */}
                <path
                  d="M12,35 Q58,18 96,42 T168,38 Q228,22 284,48 L292,135 Q235,152 178,128 T82,138 Q32,124 10,94 Z"
                  fill={isNight ? '#272332' : '#EBE8EF'}
                />
                <path
                  d="M46,62 Q92,50 132,74 T214,68 Q248,78 260,104 Q212,118 158,108 T64,104 Z"
                  fill={isNight ? '#302B3D' : '#E0DCE6'}
                />

                {/* Route Polyline */}
                {coords.length > 1 && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={isNight ? '#f59e0b' : '#6D328A'}
                    strokeWidth="2.4"
                    strokeDasharray="5 3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Numbered Pins */}
                {coords.map((pt, idx) => {
                  const isEndpoint = idx === 0 || idx === coords.length - 1;
                  const fillHex = isEndpoint
                    ? '#F3921F'
                    : isNight
                      ? '#8B5CF6'
                      : '#6D328A';
                  return (
                    <g
                      key={block.stops[idx]?.id || idx}
                      transform={`translate(${pt.x * 3}, ${pt.y * 1.65})`}
                    >
                      <circle
                        r="10.5"
                        fill={fillHex}
                        stroke="#FFFFFF"
                        strokeWidth="1.8"
                      />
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

              {block.routeLabel && (
                <div
                  className={`border-t px-2.5 py-1 text-[10.5px] font-medium ${
                    isNight
                      ? 'border-white/10 bg-[#1D1A26] text-[#D7CDE4]'
                      : 'border-[#EAE4F0] bg-[#FAF8FC] text-[#5E3A73]'
                  }`}
                >
                  {block.routeLabel}
                  {hasCoords ? '' : ''}
                </div>
              )}
            </div>

            {/* Real-Text Numbered Place Cards (Crisp at any zoom) */}
            <ol className="mt-2.5 space-y-1.5">
              {block.stops.map((st, idx) => {
                const stPal = getTonePalette(
                  st.tone ?? (idx % 2 === 0 ? baseTone : 'violet'),
                  theme
                );
                return (
                  <li
                    key={st.id || `${block.id}-st-${idx}`}
                    className={`flex items-start gap-2 rounded-[4px] border px-2.5 py-1.5 ${
                      isNight
                        ? 'border-white/10 bg-[#181520]'
                        : 'border-[#E7E2EE] bg-white'
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] text-[10.5px] font-bold text-white tabular-nums`}
                      style={{ backgroundColor: stPal.accentHex }}
                    >
                      {toBengaliDigits(idx + 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span
                          className={`font-ui text-xs font-bold ${
                            isNight ? 'text-[#F3EEF8]' : 'text-[#1E1B24]'
                          }`}
                        >
                          {st.name}
                        </span>
                        {(st.role || st.badge) && (
                          <span
                            className={`text-[10px] font-semibold ${stPal.badgeText}`}
                          >
                            · {st.role || st.badge}
                          </span>
                        )}
                      </div>
                      {st.detail && (
                        <p
                          className={`mt-0.5 text-[11px] leading-snug ${
                            isNight ? 'text-[#B5ACC2]' : 'text-[#5D5468]'
                          }`}
                        >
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
        const baseTone = block.tone ?? 'amber';
        return (
          <section
            key={block.id}
            aria-label={block.title || 'ইনফোগ্রাফিক'}
            className={panelCardClass}
          >
            {(block.title || block.subtitle) && (
              <div
                className={`mb-2.5 border-b pb-2 ${
                  isNight ? 'border-white/10' : 'border-[#EAE4F0]'
                }`}
              >
                {block.title && (
                  <h4 className={titleTextClass}>{block.title}</h4>
                )}
                {block.subtitle && (
                  <p
                    className={`mt-0.5 text-[11px] ${
                      isNight ? 'text-[#B8AFC4]' : 'text-[#625A6D]'
                    }`}
                  >
                    {block.subtitle}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              {block.items.map((item, idx) => {
                const itemTone =
                  item.tone ?? (idx % 2 === 0 ? baseTone : 'violet');
                const pal = getTonePalette(itemTone, theme);
                const stepNum = item.stepLabel || toBengaliDigits(idx + 1);
                return (
                  <div
                    key={item.id || `${block.id}-inf-${idx}`}
                    className={`flex items-stretch overflow-hidden rounded-[5px] border ${
                      isNight
                        ? 'border-white/12 bg-[#181520]'
                        : 'border-[#E6E0EC] bg-white'
                    }`}
                  >
                    <div
                      className="flex w-9 shrink-0 items-center justify-center font-ui text-sm font-bold text-white tabular-nums"
                      style={{ backgroundColor: pal.accentHex }}
                    >
                      {stepNum}
                    </div>
                    <div className="min-w-0 flex-1 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`font-ui text-xs font-bold leading-snug ${
                            isNight ? 'text-[#F3EEF8]' : 'text-[#1E1B24]'
                          }`}
                        >
                          {item.title}
                        </p>
                        {item.icon && (
                          <span className={pal.badgeText}>
                            {renderBlockIcon(item.icon, null)}
                          </span>
                        )}
                      </div>
                      {item.detail && (
                        <p
                          className={`mt-0.5 text-[11px] leading-relaxed ${
                            isNight ? 'text-[#B8AFC4]' : 'text-[#5C5366]'
                          }`}
                        >
                          {item.detail}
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

      case 'mindMap': {
        const baseTone = block.tone ?? 'violet';
        const centerPal = getTonePalette(baseTone, theme);
        const half = Math.ceil(block.branches.length / 2);
        const leftBranches = block.branches.slice(0, half);
        const rightBranches = block.branches.slice(half);

        return (
          <section
            key={block.id}
            aria-label={block.title || block.centerLabel}
            className={panelCardClass}
          >
            {block.title && (
              <div
                className={`mb-3 flex items-center gap-2 border-b pb-2 ${
                  isNight ? 'border-white/10' : 'border-[#EAE4F0]'
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${centerPal.badgeBg} ${centerPal.badgeText}`}
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h4 className={titleTextClass}>{block.title}</h4>
              </div>
            )}

            {/* Inside book-page single column, use crisp Hub-Top + Vector Branch Spine so Bangla text stays wide & readable */}
            {compactWidth ? (
              <div className="flex flex-col items-center">
                <div
                  className={`flex min-h-[82px] min-w-[88px] max-w-[210px] flex-col items-center justify-center rounded-full border-2 border-[#F3921F]/65 ${centerPal.ribbonBg} ${centerPal.ribbonText} px-4 py-2.5 text-center shadow-sm`}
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
                        backgroundColor: centerPal.accentHex,
                        opacity: 0.45,
                      }}
                    />
                    {block.branches.map((br, bIdx) => {
                      const brTone =
                        br.tone ??
                        BRANCH_TONE_CYCLE[bIdx % BRANCH_TONE_CYCLE.length];
                      const brPal = getTonePalette(brTone, theme);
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
                            <p
                              className={`font-ui text-xs font-bold ${
                                isNight ? 'text-[#F3EEF8]' : 'text-[#1E1B24]'
                              }`}
                            >
                              {br.label}
                            </p>
                            {br.detail && (
                              <p
                                className={`mt-0.5 text-[11px] leading-snug ${
                                  isNight ? 'text-[#B8AFC4]' : 'text-[#5C5366]'
                                }`}
                              >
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
                      const brPal = getTonePalette(brTone, theme);
                      return (
                        <div
                          key={br.id || `${block.id}-l-${bIdx}`}
                          className="relative flex items-center justify-end"
                        >
                          <div
                            className={`w-full rounded-[5px] border ${brPal.border} ${brPal.softBg} px-2.5 py-2 text-right`}
                          >
                            <p
                              className={`font-ui text-xs font-bold leading-snug ${
                                isNight ? 'text-[#F3EEF8]' : 'text-[#1E1B24]'
                              }`}
                            >
                              {br.label}
                            </p>
                            {br.detail && (
                              <p
                                className={`mt-0.5 text-[10.5px] leading-snug ${
                                  isNight ? 'text-[#B8AFC4]' : 'text-[#5C5366]'
                                }`}
                              >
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
                      className={`flex h-26 w-26 flex-col items-center justify-center rounded-full border-2 border-[#F3921F]/65 ${centerPal.ribbonBg} ${centerPal.ribbonText} p-3 text-center shadow-sm`}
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
                      const brPal = getTonePalette(brTone, theme);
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
                            <p
                              className={`font-ui text-xs font-bold leading-snug ${
                                isNight ? 'text-[#F3EEF8]' : 'text-[#1E1B24]'
                              }`}
                            >
                              {br.label}
                            </p>
                            {br.detail && (
                              <p
                                className={`mt-0.5 text-[10.5px] leading-snug ${
                                  isNight ? 'text-[#B8AFC4]' : 'text-[#5C5366]'
                                }`}
                              >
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
                    className={`flex min-h-[80px] min-w-[84px] max-w-[200px] flex-col items-center justify-center rounded-full border-2 border-[#F3921F]/65 ${centerPal.ribbonBg} ${centerPal.ribbonText} px-4 py-2.5 text-center shadow-sm`}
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
                          backgroundColor: centerPal.accentHex,
                          opacity: 0.45,
                        }}
                      />
                      {block.branches.map((br, bIdx) => {
                        const brTone =
                          br.tone ??
                          BRANCH_TONE_CYCLE[bIdx % BRANCH_TONE_CYCLE.length];
                        const brPal = getTonePalette(brTone, theme);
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
                              <p
                                className={`font-ui text-xs font-bold ${
                                  isNight ? 'text-[#F3EEF8]' : 'text-[#1E1B24]'
                                }`}
                              >
                                {br.label}
                              </p>
                              {br.detail && (
                                <p
                                  className={`mt-0.5 text-[11px] leading-snug ${
                                    isNight ? 'text-[#B8AFC4]' : 'text-[#5C5366]'
                                  }`}
                                >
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
        const baseTone = block.tone ?? 'violet';
        const pal = getTonePalette(baseTone, theme);
        return (
          <section
            key={block.id}
            aria-label={block.title || 'সময়ক্রম'}
            className={panelCardClass}
          >
            {block.title && (
              <div
                className={`mb-3 flex items-center gap-2 border-b pb-2 ${
                  isNight ? 'border-white/10' : 'border-[#EAE4F0]'
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${pal.badgeBg} ${pal.badgeText}`}
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h4 className={titleTextClass}>{block.title}</h4>
              </div>
            )}

            <ol
              className={`relative ml-2 space-y-3 border-l-2 pl-4 ${
                isNight ? 'border-purple-400/30' : 'border-[#6D328A]/25'
              }`}
            >
              {block.events.map((ev, eIdx) => {
                const evPal = getTonePalette(
                  ev.tone ?? (eIdx % 2 === 0 ? 'amber' : 'violet'),
                  theme
                );
                return (
                  <li
                    key={ev.id || `${block.id}-ev-${eIdx}`}
                    className="relative"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ${
                        isNight ? 'ring-[#201D28]' : 'ring-[#FAF9FC]'
                      } ${evPal.bulletBg}`}
                    />
                    <span
                      className={`inline-block font-ui text-[10.5px] font-bold ${evPal.badgeText}`}
                    >
                      {ev.timeLabel}
                    </span>
                    <p
                      className={`font-ui mt-0.5 text-[12.5px] font-bold leading-snug ${
                        isNight ? 'text-[#F3EEF8]' : 'text-[#1E1B24]'
                      }`}
                    >
                      {ev.title}
                    </p>
                    {ev.description && (
                      <p
                        className={`mt-0.5 text-[11.5px] leading-relaxed ${
                          isNight ? 'text-[#B8AFC4]' : 'text-[#5C5366]'
                        }`}
                      >
                        {ev.description}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      }

      case 'infoBox': {
        const pal = getTonePalette(block.tone ?? 'violet', theme);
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
              <h4
                className={`font-ui text-[13px] font-bold ${
                  isNight ? 'text-[#F3EEF8]' : 'text-[#4A1F63]'
                }`}
              >
                {block.title}
              </h4>
            </div>
            {block.items.length > 0 && (
              <ul className="mt-2.5 space-y-1.5">
                {block.items.map((item, idx) => (
                  <li
                    key={`${block.id}-it-${idx}`}
                    className={`flex items-start gap-2 text-[12.5px] leading-relaxed ${
                      isNight ? 'text-[#EAE4F2]' : 'text-[#231E29]'
                    }`}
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
        const baseTone = block.tone ?? 'violet';
        const pal = getTonePalette(baseTone, theme);
        return (
          <section
            key={block.id}
            aria-label={block.title || 'তালিকা কার্ড'}
            className={panelCardClass}
          >
            {block.title && (
              <div
                className={`mb-2.5 flex items-center gap-2 border-b pb-2 ${
                  isNight ? 'border-white/10' : 'border-[#EAE4F0]'
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${pal.badgeBg} ${pal.badgeText}`}
                >
                  <Star className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h4 className={titleTextClass}>{block.title}</h4>
              </div>
            )}
            <div
              className={`grid grid-cols-1 gap-2 ${
                compactWidth ? '' : 'sm:grid-cols-2'
              }`}
            >
              {block.cards.map((card, cIdx) => {
                const cardPal = getTonePalette(
                  card.tone ??
                    BRANCH_TONE_CYCLE[cIdx % BRANCH_TONE_CYCLE.length],
                  theme
                );
                return (
                  <div
                    key={card.id || `${block.id}-cd-${cIdx}`}
                    className={`rounded-[5px] border ${cardPal.border} ${
                      isNight ? 'bg-[#181520]' : 'bg-white'
                    } p-2.5 flex items-start gap-2.5`}
                  >
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] font-ui font-bold text-[11px] text-white`}
                      style={{ backgroundColor: cardPal.accentHex }}
                    >
                      {renderBlockIcon(
                        card.icon,
                        <span>{toBengaliDigits(cIdx + 1)}</span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <h5
                          className={`font-ui text-xs font-bold leading-snug ${
                            isNight ? 'text-[#F3EEF8]' : 'text-[#1E1B24]'
                          }`}
                        >
                          {card.title}
                        </h5>
                        {card.badge && (
                          <span
                            className={`text-[10px] font-semibold ${cardPal.badgeText}`}
                          >
                            · {card.badge}
                          </span>
                        )}
                      </div>
                      {card.text && (
                        <p
                          className={`mt-0.5 text-[11.5px] leading-relaxed ${
                            isNight ? 'text-[#B8AFC4]' : 'text-[#5C5366]'
                          }`}
                        >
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
            <div className="mx-auto aspect-[4/3] max-h-[250px] w-full overflow-hidden rounded-[4px] border border-black/10">
              <WoodcutPlateArt
                imageUrl={block.imageUrl}
                sceneId={block.woodcutSvgScene ?? 'palm_manuscript'}
                alt={block.alt || block.caption || 'দৃশ্যচিত্র'}
                fit="cover"
                showFrame={false}
                priority={true}
                className="h-full w-full"
              />
            </div>
            {block.caption && (
              <figcaption
                className={`font-literary mt-2 text-center text-[11.5px] leading-snug ${
                  isNight ? 'text-[#C2B8D0]' : 'text-[#5C5366]'
                }`}
              >
                {block.caption}
              </figcaption>
            )}
          </figure>
        );
      }

      case 'quoteBox': {
        const pal = getTonePalette(block.tone ?? 'violet', theme);
        return (
          <blockquote
            key={block.id}
            className={`my-1 rounded-[5px] border-y ${pal.border} ${pal.softBg} px-4 py-3`}
          >
            {block.arabicText && (
              <p
                dir="rtl"
                lang="ar"
                className={`mb-2 text-right text-base sm:text-lg leading-[2] ${
                  isNight ? 'text-[#F3EEF8]' : 'text-[#1E1B24]'
                }`}
                style={{
                  fontFamily:
                    '"Amiri", "Scheherazade New", "Traditional Arabic", "Noto Naskh Arabic", Georgia, serif',
                }}
              >
                {block.arabicText}
              </p>
            )}
            <p
              className={`font-literary text-[13.5px] sm:text-sm italic leading-relaxed ${
                isNight ? 'text-[#ECE6F5]' : 'text-[#2D2438]'
              }`}
            >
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

  const purpleHex = isNight ? '#582972' : '#6D328A';
  const orangeHex = isNight ? '#D98218' : '#F3921F';

  return (
    <article
      className={`flex flex-col overflow-hidden ${
        fixedFrame ? 'h-full min-h-0' : 'min-h-full'
      } ${
        transparentBg
          ? isNight
            ? 'bg-transparent text-[#EFEAF4]'
            : 'bg-transparent text-[#1E1B24]'
          : isNight
            ? 'bg-[#17151D] text-[#EFEAF4]'
            : 'bg-white text-[#1E1B24]'
      }`}
    >
      {/* 1. TOP MAGAZINE HEADLINE BANNER: Purple Banner + Right-Corner Orange Diagonal Cut (Static/Fixed) */}
      <header className="relative w-full shrink-0 overflow-hidden">
        {/* Crisp Vector Geometry Backdrop (Sharp at any zoom) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full pointer-events-none select-none"
        >
          {/* Main Purple Diagonal Banner */}
          <polygon points="0,0 905,0 848,100 0,100" fill={purpleHex} />
          {/* Top-Right Orange Diagonal Cut Shape */}
          <polygon points="922,0 1000,0 1000,34 948,74 880,74" fill={orangeHex} />
        </svg>

        <div className="relative z-10 pr-20 sm:pr-24 pl-4 sm:pl-5 py-2.5 sm:py-3">
          {chapterMotif && (
            <p className="font-ui mb-0.5 text-[10.5px] font-semibold tracking-wide text-amber-200">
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
          className={`shrink-0 border-b px-3.5 py-2 select-none ${
            isNight
              ? 'border-white/10 bg-[#1B1823]'
              : 'border-[#EAE4F0] bg-[#FAF9FC]'
          }`}
        >
          <div className="relative mx-auto h-[108px] sm:h-[128px] w-full overflow-hidden rounded-[4px] border border-black/10">
            {onOpenSceneLightbox ? (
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
                  fit="cover"
                  showFrame={false}
                  priority={true}
                  className="h-full w-full"
                />
              </button>
            ) : (
              <WoodcutPlateArt
                imageUrl={pinnedScene.imageUrl}
                sceneId={pinnedScene.sceneId ?? 'palm_manuscript'}
                alt={pinnedScene.alt}
                fit="cover"
                showFrame={false}
                priority={true}
                className="h-full w-full"
              />
            )}
          </div>
          {pinnedScene.caption && (
            <figcaption
              className={`font-literary mt-1 text-center text-[11px] leading-snug truncate ${
                isNight ? 'text-[#C2B8D0]' : 'text-[#5C5366]'
              }`}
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
          <div
            className={`border-b pb-2.5 ${
              isNight ? 'border-white/10' : 'border-[#EAE4F0]'
            }`}
          >
            <p
              className={`font-literary text-[13px] sm:text-[13.5px] italic font-medium leading-relaxed ${
                isNight ? 'text-[#D8B4FE]' : 'text-[#6D328A]'
              }`}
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
            className={
              isNight
                ? 'rounded-[6px] border border-white/12 bg-[#201D28] p-2.5'
                : 'rounded-[6px] border border-[#E6E0EC] bg-[#FAF9FC] p-2.5'
            }
          >
            <div className="mx-auto aspect-[4/3] max-h-[240px] w-full overflow-hidden rounded-[4px] border border-black/10">
              <WoodcutPlateArt
                imageUrl={fallbackSceneIllustration.imageUrl}
                sceneId={fallbackSceneIllustration.woodcutSvgScene}
                alt={fallbackSceneIllustration.alt || fallbackSceneIllustration.caption || 'দৃশ্যচিত্র'}
                fit="cover"
                showFrame={false}
                priority={true}
                className="h-full w-full"
              />
            </div>
            {fallbackSceneIllustration.caption && (
              <figcaption
                className={`font-literary mt-2 text-center text-[11.5px] leading-snug ${
                  isNight ? 'text-[#C2B8D0]' : 'text-[#5C5366]'
                }`}
              >
                {fallbackSceneIllustration.caption}
              </figcaption>
            )}
          </figure>
        )}

        {/* 3. INLINE PROSE + VISUAL BLOCKS (Charts, Graphs, Maps, Mind Maps, Timelines, Infographics flow naturally with text) */}
        <div className="space-y-3.5">
          {bodyBlocks.map((b) => renderInlineBlock(b))}
          {citationsContent}
          {footerExtraContent}
        </div>

        {/* 4. SOURCE / REFERENCE LINE (Small Font, Never Read in Audio) */}
        {resolvedSourceText && (
          <p
            className={`pt-2 border-t text-[11px] italic leading-snug ${
              isNight
                ? 'border-white/10 text-[#9F96AC]'
                : 'border-[#EAE4F0] text-[#6A6275]'
            }`}
          >
            {resolvedSourceText}
          </p>
        )}
      </div>

      {/* 5. BOTTOM DIAGONAL PURPLE + ORANGE MAGAZINE FOOTER BAND (Static/Fixed) */}
      <footer className="relative mt-auto h-7 shrink-0 w-full overflow-hidden select-none">
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full pointer-events-none"
        >
          {/* Left Purple Wedge */}
          <polygon points="0,38 140,38 104,100 0,100" fill={purpleHex} />
          {/* Main Orange Diagonal Band */}
          <polygon points="158,16 1000,16 1000,100 116,100" fill={orangeHex} />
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
