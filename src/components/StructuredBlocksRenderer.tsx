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
  Quote,
  Sparkles,
  Star,
} from 'lucide-react';
import type {
  AudioSegment,
  ChartBlockNode,
  GlossaryTerm,
  PageBlock,
  PageBlockTone,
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
        border: isNight ? 'border-emerald-400/35' : 'border-emerald-700/30',
        softBg: isNight ? 'bg-emerald-950/40' : 'bg-emerald-50/85',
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
        border: isNight ? 'border-sky-400/35' : 'border-sky-700/30',
        softBg: isNight ? 'bg-sky-950/40' : 'bg-sky-50/85',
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
        border: isNight ? 'border-rose-400/35' : 'border-[#8C2F24]/30',
        softBg: isNight ? 'bg-rose-950/35' : 'bg-[#FDF1EE]/90',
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
        border: isNight ? 'border-violet-400/35' : 'border-violet-800/28',
        softBg: isNight ? 'bg-violet-950/38' : 'bg-violet-50/85',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-violet-900/85 to-[#26183D]'
          : 'bg-gradient-to-r from-[#4E3170] to-[#65428E]',
        ribbonText: 'text-[#FAF6EE]',
        badgeBg: isNight ? 'bg-violet-400/18' : 'bg-violet-800/12',
        badgeText: isNight ? 'text-violet-200' : 'text-violet-950',
        accentHex: isNight ? '#a78bfa' : '#4e3170',
        bulletBg: isNight ? 'bg-violet-400' : 'bg-violet-700',
      };
    case 'slate':
      return {
        border: 'border-[var(--desk-border)]',
        softBg: 'bg-[var(--paper-alt)]/90',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-[#38312A] to-[#26211C]'
          : 'bg-gradient-to-r from-[#4A4035] to-[#635648]',
        ribbonText: 'text-[#FAF6EE]',
        badgeBg: isNight ? 'bg-stone-400/15' : 'bg-stone-800/10',
        badgeText: 'text-[var(--ink-primary)]',
        accentHex: isNight ? '#c8b9a6' : '#5a5046',
        bulletBg: 'bg-[var(--ink-secondary)]',
      };
    case 'amber':
    default:
      return {
        border: isNight ? 'border-amber-400/35' : 'border-amber-800/30',
        softBg: isNight ? 'bg-amber-950/32' : 'bg-[#FDF6E4]/92',
        ribbonBg: isNight
          ? 'bg-gradient-to-r from-[#855A18] to-[#56380D]'
          : 'bg-gradient-to-r from-[#8F5D14] to-[#B07621]',
        ribbonText: 'text-[#FAF6EE]',
        badgeBg: isNight ? 'bg-amber-400/18' : 'bg-amber-700/14',
        badgeText: isNight ? 'text-amber-200' : 'text-[#6E4409]',
        accentHex: isNight ? '#e5b869' : '#966114',
        bulletBg: isNight ? 'bg-amber-400' : 'bg-amber-700',
      };
  }
}

const BRANCH_TONE_CYCLE: PageBlockTone[] = [
  'amber',
  'emerald',
  'sky',
  'rose',
  'violet',
  'slate',
];

function renderBlockIcon(icon: string | undefined, fallback: React.ReactNode) {
  const trimmed = icon?.trim();
  if (!trimmed) return fallback;
  const lower = trimmed.toLowerCase();
  if (lower === 'book' || lower === 'quran') return <BookOpen className="h-4 w-4 shrink-0" />;
  if (lower === 'star' || lower === 'sparkles') return <Sparkles className="h-4 w-4 shrink-0" />;
  if (lower === 'tree' || lower === 'chart') return <GitBranch className="h-4 w-4 shrink-0" />;
  if (lower === 'calendar' || lower === 'timeline') return <Calendar className="h-4 w-4 shrink-0" />;
  if (lower === 'info') return <Info className="h-4 w-4 shrink-0" />;
  if (lower === 'list') return <ListChecks className="h-4 w-4 shrink-0" />;
  if (lower === 'compass') return <Compass className="h-4 w-4 shrink-0" />;
  if (lower === 'quote') return <Quote className="h-4 w-4 shrink-0" />;
  if (lower === 'feather') return <Feather className="h-4 w-4 shrink-0" />;
  return (
    <span className="inline-flex items-center justify-center text-sm leading-none" aria-hidden="true">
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
    // If single root already matches rootLabel, keep clean; otherwise wrap roots under rootLabel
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
  const hasChildren = node.children.length > 0;
  const isRoot = depth === 0;

  return (
    <div className="inline-flex flex-col items-center">
      {/* Node Box */}
      <div
        className={`relative min-w-[112px] max-w-[190px] rounded-[6px] border px-3 py-2 text-center shadow-[0_1px_3px_rgba(0,0,0,0.08)] ${
          isRoot
            ? `${pal.ribbonBg} ${pal.ribbonText} border-transparent`
            : `${pal.softBg} ${pal.border} text-[var(--ink-primary)]`
        }`}
      >
        {node.badge && (
          <span
            className={`mb-1 inline-block rounded-[3px] px-1.5 py-0.5 text-[9.5px] font-semibold leading-none ${
              isRoot
                ? 'bg-white/20 text-white'
                : `${pal.badgeBg} ${pal.badgeText}`
            }`}
          >
            {node.badge}
          </span>
        )}
        <p className="font-literary text-xs sm:text-[13px] font-bold leading-snug break-words">
          {node.label}
        </p>
        {node.sublabel && (
          <p
            className={`mt-0.5 text-[10.5px] leading-snug break-words ${
              isRoot ? 'text-white/85' : 'text-[var(--ink-secondary)]'
            }`}
          >
            {node.sublabel}
          </p>
        )}
      </div>

      {/* Connector Stem + Children */}
      {hasChildren && (
        <div className="flex flex-col items-center">
          {/* Vertical drop from parent */}
          <div
            aria-hidden="true"
            className="h-4 w-[2px]"
            style={{ backgroundColor: pal.accentHex, opacity: 0.65 }}
          />
          <div className="flex items-start justify-center">
            {node.children.map((child, cIdx) => {
              const isOnly = node.children.length === 1;
              const isFirst = cIdx === 0;
              const isLast = cIdx === node.children.length - 1;
              return (
                <div
                  key={child.id}
                  className="relative flex flex-col items-center px-2 pt-3"
                >
                  {/* Horizontal connector bar across siblings */}
                  {!isOnly && (
                    <div
                      aria-hidden="true"
                      className="absolute top-0 h-[2px]"
                      style={{
                        backgroundColor: pal.accentHex,
                        opacity: 0.55,
                        left: isFirst ? '50%' : 0,
                        right: isLast ? '50%' : 0,
                      }}
                    />
                  )}
                  {/* Vertical drop down to child card */}
                  <div
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 h-3 w-[2px] -translate-x-1/2"
                    style={{ backgroundColor: pal.accentHex, opacity: 0.65 }}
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
  chapterMotif?: string;
  fontScale: number;
  theme?: ReaderTheme;
  activeSegmentId: string | null;
  activeSegmentProgress: number;
  isPlaying: boolean;
  glossary: Record<string, GlossaryTerm>;
  /** When true (Desktop 2-Page spread right page), hides the first `image` block if it's already rendered on the Left Page */
  hideFirstImageBlock?: boolean;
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
  fontScale,
  theme = 'warm',
  activeSegmentId,
  activeSegmentProgress,
  isPlaying,
  glossary,
  hideFirstImageBlock = false,
  onSeekSegment,
  onSelectGlossary,
  onSelectCitation,
}) => {
  const segmentMap = useMemo(
    () => splitSegmentsByParagraphBlocks(blocks, segments),
    [blocks, segments]
  );

  const firstParagraphId = useMemo(
    () => blocks.find((b) => b.type === 'paragraph')?.id ?? null,
    [blocks]
  );

  const firstImageId = useMemo(
    () => blocks.find((b) => b.type === 'image')?.id ?? null,
    [blocks]
  );

  return (
    <div className="space-y-3.5">
      {blocks.map((block) => {
        if (
          hideFirstImageBlock &&
          block.type === 'image' &&
          block.id === firstImageId
        ) {
          return null;
        }

        switch (block.type) {
          case 'heading': {
            const pal = getTonePalette(block.tone ?? 'amber', theme);
            return (
              <div
                key={block.id}
                className={`relative overflow-hidden rounded-[6px] ${pal.ribbonBg} ${pal.ribbonText} px-3.5 py-2.5 shadow-xs`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/18 text-white">
                    {renderBlockIcon(
                      block.icon,
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3
                      className="font-literary text-base sm:text-lg font-bold leading-snug"
                      style={{ textWrap: 'balance' }}
                    >
                      {block.title}
                    </h3>
                    {block.subtitle && (
                      <p className="mt-0.5 text-[11.5px] leading-snug text-white/85">
                        {block.subtitle}
                      </p>
                    )}
                  </div>
                </div>
              </div>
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

          case 'infoBox': {
            const pal = getTonePalette(block.tone ?? 'emerald', theme);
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
                  <h4 className="font-literary text-sm font-bold text-[var(--ink-primary)]">
                    {block.title}
                  </h4>
                </div>
                {block.items.length > 0 && (
                  <ul className="mt-2.5 space-y-1.5">
                    {block.items.map((item, idx) => (
                      <li
                        key={`${block.id}-it-${idx}`}
                        className="flex items-start gap-2 text-[13px] leading-relaxed text-[var(--ink-primary)]"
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

          case 'chart': {
            const baseTone = block.tone ?? 'amber';
            const pal = getTonePalette(baseTone, theme);
            const roots = buildChartHierarchy(block.nodes, block.rootLabel);
            return (
              <section
                key={block.id}
                aria-label={block.title || 'বংশতালিকা চার্ট'}
                className={`rounded-[6px] border ${pal.border} bg-[var(--paper-alt)]/75 p-3.5`}
              >
                {block.title && (
                  <div className="mb-3 flex items-center gap-2 border-b border-[var(--desk-border)] pb-2">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${pal.badgeBg} ${pal.badgeText}`}
                    >
                      <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className="font-literary text-sm font-bold text-[var(--ink-primary)]">
                      {block.title}
                    </h4>
                  </div>
                )}

                <div className="overflow-x-auto pb-1.5">
                  <div className="flex min-w-max justify-center gap-4 px-1">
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

          case 'mindMap': {
            const baseTone = block.tone ?? 'sky';
            const centerPal = getTonePalette(baseTone, theme);
            const half = Math.ceil(block.branches.length / 2);
            const leftBranches = block.branches.slice(0, half);
            const rightBranches = block.branches.slice(half);

            return (
              <section
                key={block.id}
                aria-label={block.title || block.centerLabel}
                className={`rounded-[6px] border ${centerPal.border} bg-[var(--paper-alt)]/75 p-3.5`}
              >
                {block.title && (
                  <div className="mb-3 flex items-center gap-2 border-b border-[var(--desk-border)] pb-2">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${centerPal.badgeBg} ${centerPal.badgeText}`}
                    >
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className="font-literary text-sm font-bold text-[var(--ink-primary)]">
                      {block.title}
                    </h4>
                  </div>
                )}

                {/* Desktop & Tablet: Symmetric Hub-and-Spoke Radial Mind Map with Crisp Vector Connectors */}
                <div className="hidden sm:grid sm:grid-cols-[1fr_auto_1fr] items-center gap-2">
                  {/* Left Wing Branches */}
                  <div className="flex flex-col gap-2.5">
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
                            className={`w-full rounded-[6px] border ${brPal.border} ${brPal.softBg} px-2.5 py-2 text-right shadow-2xs`}
                          >
                            <p className="font-literary text-xs font-bold text-[var(--ink-primary)] leading-snug">
                              {br.label}
                            </p>
                            {br.detail && (
                              <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--ink-secondary)]">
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
                            <circle
                              cx="2"
                              cy="8"
                              r="2.5"
                              fill={brPal.accentHex}
                            />
                          </svg>
                        </div>
                      );
                    })}
                  </div>

                  {/* Center Circular Medallion */}
                  <div className="flex items-center justify-center px-1">
                    <div
                      className={`flex h-28 w-28 flex-col items-center justify-center rounded-full border-2 border-white/25 ${centerPal.ribbonBg} ${centerPal.ribbonText} p-3 text-center shadow-md`}
                    >
                      <p className="font-literary text-xs sm:text-[13px] font-bold leading-snug break-words">
                        {block.centerLabel}
                      </p>
                      {block.centerSublabel && (
                        <p className="mt-0.5 text-[10px] leading-tight text-white/85 break-words">
                          {block.centerSublabel}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right Wing Branches */}
                  <div className="flex flex-col gap-2.5">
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
                            <circle
                              cx="26"
                              cy="8"
                              r="2.5"
                              fill={brPal.accentHex}
                            />
                          </svg>
                          <div
                            className={`w-full rounded-[6px] border ${brPal.border} ${brPal.softBg} px-2.5 py-2 text-left shadow-2xs`}
                          >
                            <p className="font-literary text-xs font-bold text-[var(--ink-primary)] leading-snug">
                              {br.label}
                            </p>
                            {br.detail && (
                              <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--ink-secondary)]">
                                {br.detail}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Mobile (<640px): Hub Medallion + Vector Branch Spine (fits cleanly without squishing text) */}
                <div className="sm:hidden flex flex-col items-center">
                  <div
                    className={`flex min-h-[84px] min-w-[84px] max-w-[200px] flex-col items-center justify-center rounded-full border-2 border-white/25 ${centerPal.ribbonBg} ${centerPal.ribbonText} px-4 py-3 text-center shadow-sm`}
                  >
                    <p className="font-literary text-[13px] font-bold leading-snug">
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
                                opacity: 0.7,
                              }}
                            />
                            <div
                              className={`rounded-[6px] border ${brPal.border} ${brPal.softBg} px-3 py-2`}
                            >
                              <p className="font-literary text-xs font-bold text-[var(--ink-primary)]">
                                {br.label}
                              </p>
                              {br.detail && (
                                <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-secondary)]">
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
              </section>
            );
          }

          case 'timeline': {
            const baseTone = block.tone ?? 'amber';
            const pal = getTonePalette(baseTone, theme);
            return (
              <section
                key={block.id}
                aria-label={block.title || 'সময়ক্রম'}
                className={`rounded-[6px] border ${pal.border} bg-[var(--paper-alt)]/75 p-3.5`}
              >
                {block.title && (
                  <div className="mb-3 flex items-center gap-2 border-b border-[var(--desk-border)] pb-2">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${pal.badgeBg} ${pal.badgeText}`}
                    >
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className="font-literary text-sm font-bold text-[var(--ink-primary)]">
                      {block.title}
                    </h4>
                  </div>
                )}

                <ol className="relative ml-2.5 space-y-3 border-l-2 border-[var(--desk-border)] pl-4">
                  {block.events.map((ev, eIdx) => {
                    const evPal = getTonePalette(ev.tone ?? baseTone, theme);
                    return (
                      <li
                        key={ev.id || `${block.id}-ev-${eIdx}`}
                        className="relative"
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--paper-bg)] ${evPal.bulletBg}`}
                        />
                        <span
                          className={`inline-block rounded-[3px] px-1.5 py-0.5 text-[10.5px] font-semibold ${evPal.badgeBg} ${evPal.badgeText}`}
                        >
                          {ev.timeLabel}
                        </span>
                        <p className="font-literary mt-1 text-[13px] font-bold text-[var(--ink-primary)] leading-snug">
                          {ev.title}
                        </p>
                        {ev.description && (
                          <p className="mt-0.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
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

          case 'cardList': {
            const baseTone = block.tone ?? 'violet';
            const pal = getTonePalette(baseTone, theme);
            return (
              <section
                key={block.id}
                aria-label={block.title || 'তালিকা কার্ড'}
                className="space-y-2.5"
              >
                {block.title && (
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] ${pal.badgeBg} ${pal.badgeText}`}
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <h4 className="font-literary text-sm font-bold text-[var(--ink-primary)]">
                      {block.title}
                    </h4>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {block.cards.map((card, cIdx) => {
                    const cardPal = getTonePalette(
                      card.tone ??
                        BRANCH_TONE_CYCLE[cIdx % BRANCH_TONE_CYCLE.length],
                      theme
                    );
                    return (
                      <div
                        key={card.id || `${block.id}-cd-${cIdx}`}
                        className={`rounded-[6px] border ${cardPal.border} ${cardPal.softBg} p-3 flex items-start gap-2.5`}
                      >
                        <span
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] ${cardPal.badgeBg} ${cardPal.badgeText} font-semibold text-xs`}
                        >
                          {renderBlockIcon(
                            card.icon,
                            <span>{toBengaliDigits(cIdx + 1)}</span>
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h5 className="font-literary text-xs sm:text-[13px] font-bold text-[var(--ink-primary)] leading-snug">
                              {card.title}
                            </h5>
                            {card.badge && (
                              <span
                                className={`rounded-[3px] px-1.5 py-0.5 text-[9.5px] font-semibold ${cardPal.badgeBg} ${cardPal.badgeText}`}
                              >
                                {card.badge}
                              </span>
                            )}
                          </div>
                          {card.text && (
                            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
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

          case 'quoteBox': {
            const pal = getTonePalette(block.tone ?? 'amber', theme);
            return (
              <blockquote
                key={block.id}
                className={`rounded-[6px] border-l-4 border ${pal.border} ${pal.softBg} px-3.5 py-3`}
                style={{ borderLeftColor: pal.accentHex }}
              >
                {block.arabicText && (
                  <p
                    dir="rtl"
                    lang="ar"
                    className="mb-2 text-right text-base sm:text-lg leading-[2] text-[var(--ink-primary)]"
                    style={{
                      fontFamily:
                        '"Amiri", "Scheherazade New", "Traditional Arabic", "Noto Naskh Arabic", Georgia, serif',
                    }}
                  >
                    {block.arabicText}
                  </p>
                )}
                <p className="font-literary text-[13.5px] sm:text-sm leading-relaxed text-[var(--ink-primary)]">
                  “{block.text}”
                </p>
                {block.reference && (
                  <footer className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                    <Quote className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{block.reference}</span>
                  </footer>
                )}
              </blockquote>
            );
          }

          case 'image': {
            return (
              <figure
                key={block.id}
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                className="rounded-[5px] border border-[var(--desk-border)] bg-[var(--paper-alt)]/75 p-2 select-none"
              >
                <div className="mx-auto aspect-[4/3] max-h-[260px] w-full overflow-hidden rounded-[3px]">
                  <WoodcutPlateArt
                    imageUrl={block.imageUrl}
                    sceneId={block.woodcutSvgScene ?? 'palm_manuscript'}
                    alt={block.alt || block.caption || 'দৃশ্যচিত্র'}
                    fit="cover"
                    showFrame={false}
                    className="h-full w-full"
                  />
                </div>
                {block.caption && (
                  <figcaption className="font-literary mt-1.5 text-center text-[11.5px] leading-snug text-[var(--ink-secondary)]">
                    {block.caption}
                  </figcaption>
                )}
              </figure>
            );
          }

          case 'sourceLine': {
            return (
              <p
                key={block.id}
                className="mt-3 border-t border-[var(--desk-border)]/70 pt-2 text-[11px] italic leading-snug text-[var(--ink-muted)]"
              >
                {block.text}
              </p>
            );
          }
        }
      })}
    </div>
  );
};
