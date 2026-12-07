import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Download,
  ExternalLink,
  Flame,
  Headphones,
  Mail,
  MessageCircle,
  Play,
  Search,
  Share,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MUJIZA_CATEGORY_LABEL,
  MUJIZA_CATEGORY_VALUE,
  SAHABA_CATEGORY_LABEL,
  SAHABA_CATEGORY_VALUE,
  type BookCategory,
  type KnowledgeDomain,
  type ListeningStreakState,
  type MujizaSubcategory,
  type ReadingProgress,
  type SahabaSubcategory,
  type Story,
  type TimelineEraId,
} from '../types/story';
import {
  BOOK_CATEGORIES,
  getCategoryLabel,
  getTimelineEraMeta,
  KNOWLEDGE_DOMAINS,
  MUJIZA_FILTER_OPTIONS,
  resolveEffectiveTimelineEra,
  SAHABA_FILTER_OPTIONS,
  TIMELINE_ERAS,
} from '../data/storyData';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { toBengaliDigits } from '../utils/bengali';
import { StoryRequestSection } from './StoryRequestSection';

type ShelfNavTab =
  | 'home'
  | 'mohakal'
  | 'sahabider_smritikotha'
  | 'rasulullah_mujiza'
  | 'my_shelf';
type SahabaFilterOption = 'সব' | SahabaSubcategory;
type MujizaFilterOption = 'সব' | MujizaSubcategory;

const MOHAKAL_ROUTE_HASH = '#/mohakal';
const MY_SHELF_ROUTE_HASH = '#/my-shelf';
const SAHABA_ROUTE_HASH = '#/sahabider-smritikotha';
const MUJIZA_ROUTE_HASH = '#/rasulullah-mujiza';
const INITIAL_VISIBLE_ROWS = 2;
const ROWS_INCREMENT = 2;

function getNormalizedHash(): string {
  if (typeof window === 'undefined') return '';
  return window.location.hash.trim().toLowerCase();
}

function isMohakalRouteHash(): boolean {
  const hash = getNormalizedHash();
  return (
    hash === MOHAKAL_ROUTE_HASH || hash.startsWith(`${MOHAKAL_ROUTE_HASH}/`)
  );
}

function isMyShelfRouteHash(): boolean {
  const hash = getNormalizedHash();
  return (
    hash === MY_SHELF_ROUTE_HASH || hash.startsWith(`${MY_SHELF_ROUTE_HASH}/`)
  );
}

function isSahabaRouteHash(): boolean {
  const hash = getNormalizedHash();
  return (
    hash === SAHABA_ROUTE_HASH || hash.startsWith(`${SAHABA_ROUTE_HASH}/`)
  );
}

function isMujizaRouteHash(): boolean {
  const hash = getNormalizedHash();
  return (
    hash === MUJIZA_ROUTE_HASH || hash.startsWith(`${MUJIZA_ROUTE_HASH}/`)
  );
}

function resolveNavTabFromHash(): ShelfNavTab {
  if (isMohakalRouteHash()) return 'mohakal';
  if (isMyShelfRouteHash()) return 'my_shelf';
  if (isSahabaRouteHash()) return 'sahabider_smritikotha';
  if (isMujizaRouteHash()) return 'rasulullah_mujiza';
  return 'home';
}

function getOptimizedCoverUrl(url: string, thumbnailWidth?: number): string {
  if (!thumbnailWidth || thumbnailWidth <= 0) return url;
  if (!url.includes('res.cloudinary.com/') || !url.includes('/image/upload/')) {
    return url;
  }
  const marker = '/image/upload/';
  const idx = url.indexOf(marker);
  if (idx === -1) return url;
  const after = url.slice(idx + marker.length);
  if (/^(f_auto|q_auto|w_\d+|c_)/.test(after)) {
    return url;
  }
  return `${url.slice(0, idx + marker.length)}f_auto,q_auto,w_${Math.round(thumbnailWidth)},c_limit/${after}`;
}

interface BookshelfHomeViewProps {
  stories: Story[];
  isLoading?: boolean;
  allProgress: Record<string, ReadingProgress>;
  streakState: ListeningStreakState;
  myShelfIds: string[];
  onOpenStory: (story: Story, options?: { autoPlay?: boolean; resume?: boolean }) => void;
  onToggleMyShelf: (storyId: string) => void;
  onPrefetchStory?: (story: Story) => void;
  onSecretAdminTrigger?: () => void;
}

function useShelfColumns(compact: boolean): number {
  const compute = () => {
    if (typeof window === 'undefined') return compact ? 6 : 4;
    if (compact) {
      if (window.innerWidth >= 1024) return 6;
      if (window.innerWidth >= 640) return 4;
      return 3;
    }
    if (window.innerWidth >= 1024) return 4;
    if (window.innerWidth >= 640) return 3;
    return 2;
  };

  const [cols, setCols] = useState<number>(compute);

  useEffect(() => {
    const update = () => setCols(compute());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [compact]);

  return cols;
}

export const BookshelfHomeView: React.FC<BookshelfHomeViewProps> = ({
  stories,
  isLoading = false,
  allProgress,
  streakState,
  myShelfIds,
  onOpenStory,
  onToggleMyShelf,
  onPrefetchStory,
  onSecretAdminTrigger,
}) => {
  const [navTab, setNavTab] = useState<ShelfNavTab>(() =>
    resolveNavTabFromHash()
  );
  const [activeCategory, setActiveCategory] = useState<BookCategory>('সব');
  const [activeSubcategory, setActiveSubcategory] =
    useState<SahabaFilterOption>('সব');
  const [activeMujizaSubcategory, setActiveMujizaSubcategory] =
    useState<MujizaFilterOption>('সব');
  const [activeTimelineEra, setActiveTimelineEra] =
    useState<TimelineEraId | null>(null);
  const [activeKnowledgeDomain, setActiveKnowledgeDomain] = useState<
    'সব' | KnowledgeDomain
  >('সব');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [visibleRowCount, setVisibleRowCount] = useState<number>(
    INITIAL_VISIBLE_ROWS
  );
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const logoTapTimestampsRef = useRef<number[]>([]);
  const isMohakalTab = navTab === 'mohakal';
  const isSahabaTab = navTab === 'sahabider_smritikotha';
  const isMujizaTab = navTab === 'rasulullah_mujiza';
  const isCompactShelf = isSahabaTab || isMujizaTab;
  const shelfCols = useShelfColumns(isCompactShelf);
  const pwaInstall = usePwaInstall();
  const [iosInstallModalOpen, setIosInstallModalOpen] = useState(false);

  const handlePwaInstallClick = async () => {
    if (pwaInstall.canInstall) {
      await pwaInstall.triggerInstall();
      return;
    }
    setIosInstallModalOpen(true);
  };

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  // Keep navTab synchronized with URL hashes (#/, #/mohakal, #/sahabider-smritikotha, #/rasulullah-mujiza, #/my-shelf)
  useEffect(() => {
    const syncFromHash = () => {
      const nextTab = resolveNavTabFromHash();
      setNavTab(nextTab);
      if (nextTab !== 'mohakal') {
        setActiveTimelineEra(null);
        setActiveKnowledgeDomain('সব');
      }
    };
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
    };
  }, []);

  const selectNavTab = (tab: ShelfNavTab) => {
    setNavTab(tab);
    setActiveTimelineEra(null);
    setActiveKnowledgeDomain('সব');
    if (tab === 'mohakal') {
      if (typeof window !== 'undefined' && !isMohakalRouteHash()) {
        window.location.hash = MOHAKAL_ROUTE_HASH;
      }
    } else if (tab === 'my_shelf') {
      if (typeof window !== 'undefined' && !isMyShelfRouteHash()) {
        window.location.hash = MY_SHELF_ROUTE_HASH;
      }
    } else if (tab === 'sahabider_smritikotha') {
      setActiveSubcategory('সব');
      if (typeof window !== 'undefined' && !isSahabaRouteHash()) {
        window.location.hash = SAHABA_ROUTE_HASH;
      }
    } else if (tab === 'rasulullah_mujiza') {
      setActiveMujizaSubcategory('সব');
      if (typeof window !== 'undefined' && !isMujizaRouteHash()) {
        window.location.hash = MUJIZA_ROUTE_HASH;
      }
    } else if (typeof window !== 'undefined') {
      if (
        isMohakalRouteHash() ||
        isMyShelfRouteHash() ||
        isSahabaRouteHash() ||
        isMujizaRouteHash()
      ) {
        window.location.hash = '#/';
      }
    }
  };

  const handleLogoTap = () => {
    selectNavTab('home');
    setActiveCategory('সব');
    setActiveSubcategory('সব');
    setActiveMujizaSubcategory('সব');
    setActiveTimelineEra(null);
    setActiveKnowledgeDomain('সব');
    setSearchQuery('');
    setMobileSearchOpen(false);

    if (!onSecretAdminTrigger) return;
    const now = Date.now();
    const recent = logoTapTimestampsRef.current.filter((t) => now - t < 2200);
    recent.push(now);
    if (recent.length >= 5) {
      logoTapTimestampsRef.current = [];
      onSecretAdminTrigger();
    } else {
      logoTapTimestampsRef.current = recent;
    }
  };

  // Most recently read story for quick Resume bar on Home
  const recentStoryEntry = useMemo(() => {
    const entries = Object.values(allProgress).sort(
      (a, b) => b.updatedAt - a.updatedAt
    );
    for (const prog of entries) {
      const found = stories.find((s) => s.id === prog.storyId);
      if (found) {
        const porbo =
          found.porbos.find((p) => p.id === prog.porboId) ??
          found.porbos[0] ??
          null;
        return { story: found, progress: prog, porbo };
      }
    }
    return null;
  }, [allProgress, stories]);

  const sahabaStoriesCount = useMemo(
    () =>
      stories.filter((s) => s.categories.includes(SAHABA_CATEGORY_VALUE))
        .length,
    [stories]
  );

  const mujizaStoriesCount = useMemo(
    () =>
      stories.filter((s) => s.categories.includes(MUJIZA_CATEGORY_VALUE))
        .length,
    [stories]
  );

  const eraBookCounts = useMemo(() => {
    const counts: Record<TimelineEraId, number> = {
      'season-1-creation': 0,
      'season-2-prophets': 0,
      'season-3-makkah': 0,
      'season-4-madinah': 0,
      'season-5-khulafa': 0,
      'season-6-golden-age': 0,
      'season-7-present': 0,
      'season-8-akhirah': 0,
    };
    for (const story of stories) {
      const effectiveEra = resolveEffectiveTimelineEra(story);
      if (effectiveEra) {
        counts[effectiveEra] += 1;
      }
    }
    return counts;
  }, [stories]);

  const activeEraMeta = useMemo(
    () => getTimelineEraMeta(activeTimelineEra ?? undefined),
    [activeTimelineEra]
  );

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = stories.filter((story) => {
      const isSahabaBook = story.categories.includes(SAHABA_CATEGORY_VALUE);
      const isMujizaBook = story.categories.includes(MUJIZA_CATEGORY_VALUE);

      if (navTab === 'mohakal') {
        const effectiveEra = resolveEffectiveTimelineEra(story);
        if (activeTimelineEra) {
          if (effectiveEra !== activeTimelineEra) return false;
        } else if (!effectiveEra) {
          return false;
        }
        if (
          activeKnowledgeDomain !== 'সব' &&
          story.knowledgeDomain !== activeKnowledgeDomain
        ) {
          return false;
        }
      } else if (navTab === 'sahabider_smritikotha') {
        if (!isSahabaBook) return false;
        if (
          activeSubcategory !== 'সব' &&
          story.subcategory !== activeSubcategory
        ) {
          return false;
        }
      } else if (navTab === 'rasulullah_mujiza') {
        if (!isMujizaBook) return false;
        if (
          activeMujizaSubcategory !== 'সব' &&
          story.subcategory !== activeMujizaSubcategory
        ) {
          return false;
        }
      } else if (navTab === 'my_shelf') {
        const inShelf =
          myShelfIds.includes(story.id) || Boolean(allProgress[story.id]);
        if (!inShelf) return false;
        if (
          activeCategory !== 'সব' &&
          !story.categories.includes(activeCategory)
        ) {
          return false;
        }
      } else {
        if (isSahabaBook || isMujizaBook) return false;
        if (
          activeCategory !== 'সব' &&
          !story.categories.includes(activeCategory)
        ) {
          return false;
        }
      }

      if (q) {
        const haystack =
          `${story.title} ${story.subtitle} ${story.author} ${story.genre} ${story.subcategory ?? ''} ${story.seriesName ?? ''} ${story.knowledgeDomain ?? ''} ${story.sourceRefBn ?? ''} ${story.categories.join(' ')} ${story.synopsis}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    if (navTab === 'mohakal') {
      return [...matched].sort((a, b) => {
        const orderA =
          getTimelineEraMeta(resolveEffectiveTimelineEra(a))?.order ?? 99;
        const orderB =
          getTimelineEraMeta(resolveEffectiveTimelineEra(b))?.order ?? 99;
        return orderA - orderB;
      });
    }

    return matched;
  }, [
    stories,
    navTab,
    activeCategory,
    activeSubcategory,
    activeMujizaSubcategory,
    activeTimelineEra,
    activeKnowledgeDomain,
    searchQuery,
    myShelfIds,
    allProgress,
  ]);

  // Chunk stories neatly into realistic horizontal wooden shelves
  const shelfRows = useMemo(() => {
    const rows: Story[][] = [];
    for (let i = 0; i < filteredStories.length; i += shelfCols) {
      rows.push(filteredStories.slice(i, i + shelfCols));
    }
    return rows;
  }, [filteredStories, shelfCols]);

  // Reset visible rows when filter/search/tab changes so rendering stays lightweight
  useEffect(() => {
    setVisibleRowCount(INITIAL_VISIBLE_ROWS);
  }, [
    navTab,
    activeCategory,
    activeSubcategory,
    activeMujizaSubcategory,
    activeTimelineEra,
    activeKnowledgeDomain,
    searchQuery,
    shelfCols,
  ]);

  const hasMoreRows = visibleRowCount < shelfRows.length;
  const renderedShelfRows = useMemo(
    () => shelfRows.slice(0, visibleRowCount),
    [shelfRows, visibleRowCount]
  );

  // Lazy-mount remaining wooden shelf rows smoothly as the visitor scrolls down
  useEffect(() => {
    if (!hasMoreRows) return;
    const node = loadMoreSentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleRowCount((prev) =>
            Math.min(shelfRows.length, prev + ROWS_INCREMENT)
          );
        }
      },
      { rootMargin: '280px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreRows, shelfRows.length]);

  return (
    <div className="walnut-room-bg min-h-screen text-[#F5EAD8] flex flex-col">
      {/* Warm Dark Walnut Wood Header (strictly single-row on desktop; scrollable nav + search toggle on mobile) */}
      <header className="walnut-header-wood sticky top-0 z-30">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex flex-nowrap items-center justify-between gap-3 md:gap-4">
            {/* Site Branding */}
            <button
              type="button"
              onClick={handleLogoTap}
              className="inline-flex items-center gap-2 text-left cursor-pointer whitespace-nowrap shrink-0 select-none focus-visible:outline-2 focus-visible:outline-[#E5B869]"
            >
              <span className="inline-flex h-8.5 w-8.5 sm:h-9 sm:w-9 items-center justify-center rounded-[4px] border border-[#E5B869]/35 bg-[#3A2214] text-[#F1C97A] shadow-inner">
                <BookOpen className="h-4 w-4 sm:h-4.5 sm:w-4.5" aria-hidden="true" />
              </span>
              <span className="font-literary text-lg sm:text-xl lg:text-2xl font-bold tracking-tight text-[#FAF0DE]">
                পুঁথিঘর
              </span>
            </button>

            {/* Primary Navigation Links: strictly single horizontal row, scrollable on narrow viewports */}
            <nav
              aria-label="প্রধান নেভিগেশন"
              className="no-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-x-4 md:justify-center md:gap-x-4 lg:gap-x-6 overflow-x-auto whitespace-nowrap py-1 text-[13px] lg:text-sm font-medium"
            >
              {(
                [
                  { id: 'home', label: 'হোম' },
                  { id: 'mohakal', label: 'সত্যের মহাকাল' },
                  {
                    id: 'sahabider_smritikotha',
                    label: SAHABA_CATEGORY_LABEL,
                  },
                  {
                    id: 'rasulullah_mujiza',
                    label: 'মুজিযা',
                    title: MUJIZA_CATEGORY_LABEL,
                  },
                  { id: 'my_shelf', label: 'আমার তাক' },
                ] as { id: ShelfNavTab; label: string; title?: string }[]
              ).map((item) => {
                const active = navTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.title ?? item.label}
                    aria-label={item.title ?? item.label}
                    onClick={() => selectNavTab(item.id)}
                    className={`relative py-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-[#F3C978] font-semibold'
                        : 'text-[#D6C2A5] hover:text-[#FAF0DE]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#E6B866]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Desktop Compact Search Box (never wraps onto second row) */}
            <div className="relative hidden md:block w-44 lg:w-56 shrink-0">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#C8AE8A]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="অনুসন্ধান করুন..."
                aria-label="বই অনুসন্ধান করুন"
                className="w-full rounded-full border border-[#E5B869]/25 bg-[#170E09]/85 py-1.5 pr-7 pl-8.5 text-xs lg:text-sm text-[#FAF0DE] placeholder:text-[#A99072] focus:border-[#E5B869]/70 focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="অনুসন্ধান মুছুন"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#C8AE8A] hover:text-[#FAF0DE] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Mobile Search Toggle Icon (< 768px) */}
            <button
              type="button"
              onClick={() => setMobileSearchOpen((prev) => !prev)}
              aria-label={mobileSearchOpen ? 'অনুসন্ধান বন্ধ করুন' : 'অনুসন্ধান করুন'}
              aria-expanded={mobileSearchOpen}
              className={`md:hidden inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                mobileSearchOpen || searchQuery
                  ? 'border-[#E5B869]/70 bg-[#321E12] text-[#F5D083]'
                  : 'border-[#E5B869]/25 bg-[#170E09]/85 text-[#D6C2A5] hover:border-[#E5B869]/55 hover:text-[#FAF0DE]'
              }`}
            >
              {mobileSearchOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Mobile Expandable Search Input Row */}
          {(mobileSearchOpen || Boolean(searchQuery)) && (
            <div className="mt-2.5 md:hidden">
              <div className="relative w-full">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#C8AE8A]"
                  aria-hidden="true"
                />
                <input
                  ref={mobileSearchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="অনুসন্ধান করুন..."
                  aria-label="বই অনুসন্ধান করুন"
                  className="w-full rounded-full border border-[#E5B869]/30 bg-[#170E09]/92 py-2 pr-9 pl-9 text-sm text-[#FAF0DE] placeholder:text-[#A99072] focus:border-[#E5B869]/70 focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="অনুসন্ধান মুছুন"
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-[#C8AE8A] hover:text-[#FAF0DE] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-14 sm:px-6 lg:px-8">
        {/* Subtle Archival PWA Install Pill (Android/Chrome/Edge + iOS Safari) */}
        {pwaInstall.shouldShowPrompt && (
          <div className="mb-3.5 flex items-center justify-end">
            <div className="inline-flex items-center gap-1 rounded-full border border-[#E5B869]/32 bg-[#24160D]/92 p-1 pl-1.5 shadow-md">
              <button
                type="button"
                onClick={() => void handlePwaInstallClick()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#362113] px-3 py-1.5 text-xs font-semibold text-[#F5D083] hover:bg-[#462B19] hover:text-[#FFE3A6] transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>ফোনে অ্যাপ হিসেবে সেভ করুন</span>
              </button>
              <button
                type="button"
                onClick={pwaInstall.dismissPrompt}
                aria-label="অ্যাপ ইনস্টল বার্তা বন্ধ করুন"
                title="বন্ধ করুন"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#BDA78A] hover:bg-[#352114] hover:text-[#FAF0DE] transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Compact Continue Reading Strip (when saved progress exists on Home) */}
        {navTab === 'home' && recentStoryEntry && !searchQuery && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3.5 rounded-[8px] border border-[#E5B869]/22 bg-[#25170E]/90 px-4 py-2.5 shadow-lg">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-12 w-9 shrink-0 overflow-hidden rounded-[2px] border border-[#E5B869]/30 shadow-sm">
                <MiniCoverThumb story={recentStoryEntry.story} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#E6B866]">
                  সর্বশেষ পাঠ চালিয়ে যান
                </p>
                <p className="font-literary text-sm sm:text-base font-bold text-[#FAF0DE] truncate">
                  {recentStoryEntry.story.title}
                </p>
                <p className="text-xs text-[#C7B194] truncate">
                  {recentStoryEntry.porbo ? (
                    <>
                      পর্ব {toBengaliDigits(recentStoryEntry.porbo.number)}:{' '}
                      {recentStoryEntry.porbo.title} · পৃষ্ঠা{' '}
                      {toBengaliDigits(recentStoryEntry.progress.pageIndex + 1)}
                    </>
                  ) : (
                    <>
                      পৃষ্ঠা{' '}
                      {toBengaliDigits(recentStoryEntry.progress.pageIndex + 1)}{' '}
                      থেকে পড়া চালিয়ে যান
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onOpenStory(recentStoryEntry.story, { resume: true })
                }
                className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#D49B42] px-3.5 py-1.5 text-xs font-semibold text-[#1B110A] hover:bg-[#E3AC54] transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>বই খুলুন</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenStory(recentStoryEntry.story, {
                    resume: true,
                    autoPlay: true,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#E5B869]/35 bg-[#321F13] px-3 py-1.5 text-xs font-semibold text-[#F4D08A] hover:bg-[#3F2718] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>শুনুন</span>
              </button>
            </div>
          </div>
        )}

        {/* Home: Sleek 1-Line Archival Callout Strip pointing to #/mohakal (keeps 3D bookshelf immediately above the fold) */}
        {navTab === 'home' && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-[7px] border border-[#E5B869]/24 bg-gradient-to-r from-[#23150C]/92 via-[#1E120B]/92 to-[#25170E]/92 px-3.5 py-2 shadow-sm">
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E5B869]"
              />
              <p className="font-literary text-xs sm:text-[13.5px] font-semibold text-[#F5DCAB] truncate">
                সত্যের মহাকাল — সৃষ্টির সূচনা থেকে চিরস্থায়ী ঠিকানা (৮ সিজন)
              </p>
            </div>
            <button
              type="button"
              onClick={() => selectNavTab('mohakal')}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E5B869]/40 bg-[#321E12] px-3 py-1 text-[11.5px] font-semibold text-[#F5D083] hover:border-[#E5B869] hover:bg-[#412817] hover:text-[#FFE3A6] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>মহাকাল দেখুন</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Dedicated #/mohakal Full 8-Season Grand Timeline Panel */}
        {isMohakalTab && (
          <section
            aria-label="সত্যের মহাকাল — ৮ সিজনের কালানুক্রম"
            className="mb-6 rounded-[8px] border border-[#E5B869]/24 bg-gradient-to-b from-[#23150C]/94 to-[#180F09]/94 p-4 sm:p-5 shadow-md"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E5B869]"
                  />
                  <h2 className="font-literary text-sm sm:text-base font-bold text-[#F5DCAB]">
                    সত্যের মহাকাল — সৃষ্টির সূচনা থেকে চিরস্থায়ী ঠিকানা (৮ সিজন)
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-[#BDA78A]">
                  যেকোনো সিজন নির্বাচন করে প্রামাণ্য ইতিহাস, সীরাত, সৃষ্টিজগৎ ও আখিরাতের অডিও গ্রন্থ অন্বেষণ করুন
                </p>
              </div>

              {activeTimelineEra && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTimelineEra(null);
                    setActiveKnowledgeDomain('সব');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E5B869]/35 bg-[#2C1B11] px-3 py-1 text-[11.5px] font-medium text-[#F2CA7B] hover:border-[#E5B869] hover:text-[#FFE3A6] transition-colors cursor-pointer shrink-0"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                  <span>সব সিজন দেখুন</span>
                </button>
              )}
            </div>

            <div
              role="tablist"
              aria-label="সত্যের মহাকালের সিজন নির্বাচন"
              className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
            >
              {TIMELINE_ERAS.map((era) => {
                const selected = activeTimelineEra === era.id;
                const count = eraBookCounts[era.id];
                return (
                  <button
                    key={era.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      if (selected) {
                        setActiveTimelineEra(null);
                      } else {
                        setActiveTimelineEra(era.id);
                      }
                      setActiveKnowledgeDomain('সব');
                    }}
                    className={`flex items-start gap-2.5 rounded-[6px] border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#E5B869] bg-[#362214] text-[#FAF0DE] shadow-sm'
                        : 'border-[#E5B869]/18 bg-[#160E09]/85 text-[#D8C3A5] hover:border-[#E5B869]/50 hover:bg-[#24160D]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                        selected
                          ? 'bg-[#E5B869] text-[#1A1009]'
                          : 'border border-[#E5B869]/35 bg-[#24160D] text-[#E5B869]'
                      }`}
                    >
                      {toBengaliDigits(era.order)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10.5px] font-semibold text-[#E5B869]">
                        {era.seasonTagBn}
                      </span>
                      <span className="block font-literary text-xs sm:text-[13px] font-semibold leading-snug text-current">
                        {era.shortLabelBn}
                      </span>
                      <span className="mt-0.5 block text-[10.5px] text-[#B39B7C] tabular-nums">
                        {count > 0
                          ? `${toBengaliDigits(count)}টি বই`
                          : 'শীঘ্রই আসছে'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Knowledge Domain Sub-Filter Strip */}
            <div
              role="tablist"
              aria-label="জ্ঞানক্ষেত্র অনুযায়ী ফিল্টার"
              className="no-scrollbar mt-3 flex flex-nowrap items-center gap-1.5 overflow-x-auto border-t border-[#E5B869]/14 pt-3 pb-0.5"
            >
              <span className="mr-1 shrink-0 text-[11px] font-medium text-[#B89F7E]">
                বিষয়:
              </span>
              {(['সব', ...KNOWLEDGE_DOMAINS] as const).map((domain) => {
                const active = activeKnowledgeDomain === domain;
                return (
                  <button
                    key={domain}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveKnowledgeDomain(domain)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D9A148] text-[#1A1009] font-semibold'
                        : 'border border-[#E5B869]/20 bg-[#1B110B] text-[#D7C3A5] hover:border-[#E5B869]/50 hover:text-[#FAF0DE]'
                    }`}
                  >
                    {domain === 'সব' ? 'সব বিষয়' : domain}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Section Heading + Single-Row Scrollable Category / Subcategory Filter Pills */}
        <div className="mb-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-literary text-xl sm:text-2xl lg:text-[28px] font-bold text-[#FAF0DE]">
                  {isSahabaTab
                    ? SAHABA_CATEGORY_LABEL
                    : isMujizaTab
                      ? MUJIZA_CATEGORY_LABEL
                      : isMohakalTab
                        ? activeEraMeta
                          ? activeEraMeta.labelBn
                          : 'সত্যের মহাকাল — সব সিজন'
                        : navTab === 'my_shelf'
                          ? 'আমার ব্যক্তিগত বইয়ের তাক'
                          : 'বাংলা চিত্রিত অডিও বইয়ের তাক'}
                </h1>

                {streakState.currentStreak > 0 ||
                streakState.completedPorboKeys.length > 0 ? (
                  <div
                    title={
                      streakState.longestStreak > 0
                        ? `সর্বোচ্চ ধারাবাহিকতা: ${toBengaliDigits(streakState.longestStreak)} দিন`
                        : 'দৈনিক শ্রবণ ধারাবাহিকতা'
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E5B869]/32 bg-gradient-to-r from-[#2D1A0E]/95 to-[#22140B]/95 px-3 py-1 text-[11.5px] font-medium text-[#F5D38C] shadow-sm tabular-nums"
                  >
                    <Flame
                      className="h-3.5 w-3.5 shrink-0 text-[#F29D38]"
                      aria-hidden="true"
                    />
                    <span>
                      {streakState.currentStreak > 0 ? (
                        <>
                          {toBengaliDigits(streakState.currentStreak)} দিনের
                          ধারাবাহিকতা
                          {streakState.completedPorboKeys.length > 0 && (
                            <span className="text-[#D8C09B]">
                              {' '}
                              •{' '}
                              {toBengaliDigits(
                                streakState.completedPorboKeys.length
                              )}
                              টি পর্ব সম্পন্ন
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          {toBengaliDigits(
                            streakState.completedPorboKeys.length
                          )}
                          টি পর্ব সম্পন্ন
                        </>
                      )}
                    </span>
                  </div>
                ) : (
                  <div
                    title="প্রতিদিন অন্তত ১ মিনিট গল্প শুনলে বা ১টি পর্ব সম্পন্ন করলে আপনার ধারাবাহিকতা যুক্ত হবে"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E5B869]/25 bg-[#26170E]/85 px-3 py-1 text-[11.5px] font-medium text-[#E8CFA1] shadow-sm"
                  >
                    <Sparkles
                      className="h-3.5 w-3.5 shrink-0 text-[#E6B866]"
                      aria-hidden="true"
                    />
                    <span>আজ ১টি গল্প শুনে আপনার ধারাবাহিকতা শুরু করুন</span>
                  </div>
                )}
              </div>
              <p className="mt-1 text-xs sm:text-sm text-[#C8B294]">
                {isSahabaTab
                  ? 'সাহাবিদের ঈমানদীপ্ত জীবনঘটনা ও স্মৃতিগাথা — যেকোনো বইয়ে ক্লিক করে পড়া ও শোনা শুরু করুন · '
                  : isMujizaTab
                    ? 'রাসুলুল্লাহ ﷺ-এর বিস্ময়কর মুজিযা ও নবুওয়াতের সত্য নিদর্শন — প্রতিটি বইয়ে একটি করে মুজিযার ঘটনা · '
                    : isMohakalTab
                      ? 'সত্যের মহাকাল সংগ্রহশালা — ৮ সিজনে ইতিহাস, সীরাত, সৃষ্টিতত্ত্ব ও আখিরাতের প্রামাণ্য অডিও অধ্যায় · '
                      : 'যেকোনো বইয়ে মাউস রাখুন বা ক্লিক করে ৩ডি পাতা উল্টে পড়া ও শোনা শুরু করুন · '}
                <span className="text-[#E6B866] tabular-nums">
                  {toBengaliDigits(filteredStories.length)}টি বই
                </span>
              </p>
            </div>
          </div>

          {/* Interactive Category or Subcategory Filter Pills (strictly single scrollable row) */}
          {isSahabaTab ? (
            <div
              role="tablist"
              aria-label="সাহাবিদের স্মৃতিকথার সাব-ক্যাটাগরি নির্বাচন"
              className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5"
            >
              {SAHABA_FILTER_OPTIONS.map((sub) => {
                const active = activeSubcategory === sub;
                return (
                  <button
                    key={sub}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveSubcategory(sub)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D9A148] text-[#1A1009] font-semibold shadow-sm'
                        : 'border border-[#E5B869]/22 bg-[#26170E]/85 text-[#DFCCB1] hover:border-[#E5B869]/55 hover:text-[#FAF0DE]'
                    }`}
                  >
                    {sub}
                  </button>
                );
              })}
            </div>
          ) : isMujizaTab ? (
            <div
              role="tablist"
              aria-label="রাসুলুল্লাহ ﷺ-এর মুজিযার সাব-ক্যাটাগরি নির্বাচন"
              className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5"
            >
              {MUJIZA_FILTER_OPTIONS.map((sub) => {
                const active = activeMujizaSubcategory === sub;
                return (
                  <button
                    key={sub}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveMujizaSubcategory(sub)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D9A148] text-[#1A1009] font-semibold shadow-sm'
                        : 'border border-[#E5B869]/22 bg-[#26170E]/85 text-[#DFCCB1] hover:border-[#E5B869]/55 hover:text-[#FAF0DE]'
                    }`}
                  >
                    {sub}
                  </button>
                );
              })}
            </div>
          ) : isMohakalTab ? null : (
            <div
              role="tablist"
              aria-label="গল্পের বিভাগ নির্বাচন"
              className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5"
            >
              {BOOK_CATEGORIES.map((category) => {
                const active = activeCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(category)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D9A148] text-[#1A1009] font-semibold shadow-sm'
                        : 'border border-[#E5B869]/22 bg-[#26170E]/85 text-[#DFCCB1] hover:border-[#E5B869]/55 hover:text-[#FAF0DE]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Realistic 3D Wooden Bookcase */}
        <section
          aria-label="৩ডি কাঠের বইয়ের তাক"
          className="bookcase-frame rounded-[10px] overflow-hidden"
        >
          {isLoading && stories.length === 0 ? (
            <div className="relative" aria-busy="true" aria-label="বইয়ের তাক লোড হচ্ছে">
              <div
                className={`wood-shelf-bay pb-0 ${
                  isCompactShelf
                    ? 'px-3 pt-7 sm:px-6 sm:pt-9'
                    : 'px-4 pt-9 sm:px-8 sm:pt-11'
                }`}
              >
                <div
                  className={`relative z-10 grid items-end ${
                    isCompactShelf
                      ? 'gap-x-3 gap-y-5 sm:gap-x-4 md:gap-x-5'
                      : 'gap-x-5 gap-y-6 sm:gap-x-7 md:gap-x-8'
                  }`}
                  style={{
                    gridTemplateColumns: `repeat(${shelfCols}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: shelfCols }).map((_, idx) => (
                    <div
                      key={idx}
                      className={`mx-auto w-full pb-[2px] ${
                        isCompactShelf ? 'max-w-[148px]' : 'max-w-[228px]'
                      }`}
                    >
                      <div className="flex aspect-[3/4.25] w-full animate-pulse rounded-r-[5px] rounded-l-[3px] border border-[#E5B869]/15 bg-[#261810]/85 shadow-lg">
                        <div
                          className={`shrink-0 rounded-l-[3px] bg-[#362216] ${
                            isCompactShelf ? 'w-[9px]' : 'w-[13px]'
                          }`}
                        />
                        <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-3">
                          <div className="flex justify-between">
                            <span className="h-3.5 w-10 rounded-[3px] bg-[#3A2619]" />
                            <span className="h-4 w-4 rounded-full bg-[#3A2619]" />
                          </div>
                          <div className="space-y-1.5">
                            <span className="block h-2 w-1/2 rounded bg-[#3A2619]" />
                            <span className="block h-3.5 w-4/5 rounded bg-[#462F20]" />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div aria-hidden="true" className="relative z-20">
                <div className="wood-shelf-deck" />
                <div className="wood-shelf-lip" />
              </div>
            </div>
          ) : isSahabaTab && shelfRows.length === 0 ? (
            <div className="wood-shelf-bay flex flex-col items-center justify-center px-6 py-20 text-center">
              <BookOpen
                className="h-9 w-9 text-[#C8A46B]/65"
                aria-hidden="true"
              />
              <p className="font-literary mt-3 text-xl font-semibold text-[#F5EAD8]">
                শীঘ্রই আসছে ইনশাআল্লাহ
              </p>
              <p className="mt-1.5 max-w-md text-xs sm:text-sm text-[#C7B194]">
                {sahabaStoriesCount > 0
                  ? 'এই সাব-ক্যাটাগরি বা অনুসন্ধানে এখনো কোনো বই যুক্ত হয়নি।'
                  : 'সাহাবিদের স্মৃতিকথার নতুন চিত্রিত অডিও বই খুব শীঘ্রই এই তাকে যুক্ত হবে।'}
              </p>
              {sahabaStoriesCount > 0 &&
                (activeSubcategory !== 'সব' || Boolean(searchQuery.trim())) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSubcategory('সব');
                      setSearchQuery('');
                    }}
                    className="mt-5 rounded-[5px] bg-[#D49B42] px-4 py-2 text-xs font-semibold text-[#1B110A] hover:bg-[#E3AC54] transition-colors cursor-pointer"
                  >
                    সব স্মৃতিকথা দেখুন
                  </button>
                )}
            </div>
          ) : isMujizaTab && shelfRows.length === 0 ? (
            <div className="wood-shelf-bay flex flex-col items-center justify-center px-6 py-20 text-center">
              <BookOpen
                className="h-9 w-9 text-[#C8A46B]/65"
                aria-hidden="true"
              />
              <p className="font-literary mt-3 text-xl font-semibold text-[#F5EAD8]">
                এখনো কোনো বই যোগ করা হয়নি।
              </p>
              {mujizaStoriesCount > 0 &&
                (activeMujizaSubcategory !== 'সব' ||
                  Boolean(searchQuery.trim())) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMujizaSubcategory('সব');
                      setSearchQuery('');
                    }}
                    className="mt-5 rounded-[5px] bg-[#D49B42] px-4 py-2 text-xs font-semibold text-[#1B110A] hover:bg-[#E3AC54] transition-colors cursor-pointer"
                  >
                    সব মুজিযা দেখুন
                  </button>
                )}
            </div>
          ) : isMohakalTab && shelfRows.length === 0 ? (
            <div className="wood-shelf-bay flex flex-col items-center justify-center px-6 py-20 text-center">
              <div className="max-w-md rounded-[8px] border border-[#E5B869]/24 bg-[#1B110A]/90 px-6 py-7 shadow-lg">
                <BookOpen
                  className="mx-auto h-8 w-8 text-[#E5B869]/75"
                  aria-hidden="true"
                />
                {activeEraMeta && (
                  <p className="mt-2.5 text-[11px] font-semibold tracking-wide text-[#E5B869]">
                    {activeEraMeta.labelBn}
                  </p>
                )}
                <p className="font-literary mt-2 text-lg sm:text-xl font-semibold text-[#FAF0DE]">
                  এই অধ্যায়ের কাজ চলছে — শীঘ্রই আসছে
                </p>
                <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-[#C7B194]">
                  প্রামাণ্য তথ্যসূত্রসহ এই সিজনের চিত্রিত অডিও গ্রন্থ প্রস্তুত
                  হচ্ছে। এই অধ্যায়ে কোন ঘটনাটি আগে শুনতে চান তা আমাদের জানাতে
                  পারেন।
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const target = document.getElementById(
                        'story-request-section'
                      );
                      target?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }}
                    className="rounded-[5px] bg-[#D9A148] px-4 py-2 text-xs font-semibold text-[#1B110A] hover:bg-[#E7B45C] transition-colors cursor-pointer"
                  >
                    গল্পের অনুরোধ জানান
                  </button>
                  {activeKnowledgeDomain !== 'সব' ? (
                    <button
                      type="button"
                      onClick={() => setActiveKnowledgeDomain('সব')}
                      className="rounded-[5px] border border-[#E5B869]/30 bg-[#2A1A10] px-3.5 py-2 text-xs font-medium text-[#E8D5B8] hover:border-[#E5B869] cursor-pointer"
                    >
                      এই সিজনের সব বিষয় দেখুন
                    </button>
                  ) : activeTimelineEra ? (
                    <button
                      type="button"
                      onClick={() => setActiveTimelineEra(null)}
                      className="rounded-[5px] border border-[#E5B869]/30 bg-[#2A1A10] px-3.5 py-2 text-xs font-medium text-[#E8D5B8] hover:border-[#E5B869] cursor-pointer"
                    >
                      সব সিজন দেখুন
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => selectNavTab('home')}
                      className="rounded-[5px] border border-[#E5B869]/30 bg-[#2A1A10] px-3.5 py-2 text-xs font-medium text-[#E8D5B8] hover:border-[#E5B869] cursor-pointer"
                    >
                      সব বই দেখুন
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : stories.length === 0 ? (
            <div className="wood-shelf-bay flex flex-col items-center justify-center px-6 py-24 text-center">
              <BookOpen
                className="h-9 w-9 text-[#C8A46B]/60"
                aria-hidden="true"
              />
              <p className="font-literary mt-3 text-lg font-semibold text-[#F5EAD8]">
                এখনো কোনো বই প্রকাশিত হয়নি
              </p>
              <p className="mt-1 text-xs text-[#C7B194]">
                নতুন বাংলা অডিও বই শীঘ্রই যুক্ত করা হবে।
              </p>
            </div>
          ) : shelfRows.length === 0 ? (
            <div className="wood-shelf-bay flex flex-col items-center justify-center px-6 py-20 text-center">
              <BookOpen
                className="h-9 w-9 text-[#C8A46B]/60"
                aria-hidden="true"
              />
              <p className="font-literary mt-3 text-lg font-semibold text-[#F5EAD8]">
                এই বিভাগে বা অনুসন্ধানে কোনো বই পাওয়া যায়নি
              </p>
              <p className="mt-1 text-xs text-[#C7B194]">
                অন্য বিভাগ বেছে নিন অথবা সব বই দেখতে ফিল্টার রিসেট করুন।
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('সব');
                  setSearchQuery('');
                  selectNavTab('home');
                }}
                className="mt-5 rounded-[5px] bg-[#D49B42] px-4 py-2 text-xs font-semibold text-[#1B110A] hover:bg-[#E3AC54] transition-colors cursor-pointer"
              >
                সব বই দেখুন
              </button>
            </div>
          ) : (
            <>
              {renderedShelfRows.map((rowStories, rowIdx) => (
                <div key={rowIdx} className="relative">
                  {/* Recessed Walnut Cubby Bay with Top Warm Spotlights */}
                  <div
                    className={`wood-shelf-bay pb-0 ${
                      isCompactShelf
                        ? 'px-3 pt-7 sm:px-6 sm:pt-9'
                        : 'px-4 pt-9 sm:px-8 sm:pt-11'
                    }`}
                  >
                    {/* Recessed Ceiling Spotlight Lamps */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-10 top-0 flex items-start justify-around"
                    >
                      {Array.from({ length: Math.min(4, shelfCols) }).map(
                        (_, lampIdx) => (
                          <div
                            key={lampIdx}
                            className="flex flex-col items-center"
                          >
                            <span className="h-[5px] w-12 rounded-b-full bg-gradient-to-b from-[#FFE6B3] to-[#D49B42]/70 shadow-[0_4px_20px_6px_rgba(255,212,135,0.42)]" />
                          </div>
                        )
                      )}
                    </div>

                    {/* Row of 3D Hardcover Books Standing Directly on Shelf */}
                    <div
                      className={`relative z-10 grid items-end ${
                        isCompactShelf
                          ? 'gap-x-3 gap-y-5 sm:gap-x-4 md:gap-x-5'
                          : 'gap-x-5 gap-y-6 sm:gap-x-7 md:gap-x-8'
                      }`}
                      style={{
                        gridTemplateColumns: `repeat(${shelfCols}, minmax(0, 1fr))`,
                      }}
                    >
                      {rowStories.map((story) => {
                        const prog = allProgress[story.id];
                        const isPinned = myShelfIds.includes(story.id);
                        const totalPorbosCount = Math.max(
                          1,
                          story.totalPorbos ?? story.porbos.length
                        );
                        const activeProgPorbo = prog
                          ? (story.porbos.find((p) => p.id === prog.porboId) ??
                            story.porbos[0])
                          : undefined;
                        const estimatedPages = Math.max(
                          1,
                          activeProgPorbo?.pages.length ?? 6
                        );
                        const completedPct = prog
                          ? Math.min(
                              100,
                              Math.round(
                                (((prog.completedPorboIds.length || 0) +
                                  Math.min(
                                    1,
                                    (prog.pageIndex + 1) / estimatedPages
                                  )) /
                                  totalPorbosCount) *
                                  100
                              )
                            )
                          : 0;

                        return (
                          <HardcoverShelfBook
                            key={story.id}
                            story={story}
                            compact={isCompactShelf}
                            isPinned={isPinned}
                            progressPct={completedPct}
                            hasProgress={Boolean(prog)}
                            priorityImage={rowIdx === 0}
                            onPrefetch={() => onPrefetchStory?.(story)}
                            onOpen={() =>
                              onOpenStory(story, { resume: Boolean(prog) })
                            }
                            onListen={() =>
                              onOpenStory(story, {
                                resume: Boolean(prog),
                                autoPlay: true,
                              })
                            }
                            onTogglePin={() => onToggleMyShelf(story.id)}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Realistic 3D Oak/Walnut Shelf Plank (Top Deck + Front Beveled Lip) */}
                  <div aria-hidden="true" className="relative z-20">
                    <div className="wood-shelf-deck" />
                    <div className="wood-shelf-lip" />
                  </div>
                </div>
              ))}

              {/* IntersectionObserver sentinel for lazy-loading additional shelf rows */}
              {hasMoreRows && (
                <div
                  ref={loadMoreSentinelRef}
                  className="wood-shelf-bay flex items-center justify-center py-6"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleRowCount((prev) =>
                        Math.min(shelfRows.length, prev + ROWS_INCREMENT)
                      )
                    }
                    className="rounded-full border border-[#E5B869]/35 bg-[#2A1A10]/90 px-5 py-2 text-xs font-medium text-[#F3C978] hover:border-[#E5B869] hover:bg-[#382315] transition-colors cursor-pointer"
                  >
                    আরো বই দেখুন (
                    {toBengaliDigits(
                      filteredStories.length -
                        renderedShelfRows.reduce(
                          (acc, row) => acc + row.length,
                          0
                        )
                    )}
                    টি বাকি)
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Community Story Request & Upvote Box */}
        <StoryRequestSection />
      </main>

      {/* Archival Walnut & Gold Footer: Hadith Intention, Correction Contact & Powered By */}
      <footer className="mt-auto border-t border-[#E5B869]/22 bg-[#140C07]/95">
        <div className="mx-auto w-full max-w-6xl px-4 py-9 sm:px-8 sm:py-11">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Card: Hadith on Intention (Sahih Bukhari: 1) */}
            <div className="lg:col-span-6 relative overflow-hidden rounded-[6px] border border-[#E5B869]/22 border-l-[3px] border-l-[#E5B869] bg-gradient-to-br from-[#23150C]/95 via-[#1C110A]/95 to-[#170E08]/95 p-5 sm:p-6 shadow-lg">
              <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold tracking-wide text-[#E6B866]">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>সওয়াবের নিয়তে আমাদের এই ক্ষুদ্র প্রয়াস</span>
              </div>

              <blockquote className="font-literary text-base sm:text-[17.5px] font-medium leading-[1.85] text-[#FAF0DE]">
                “নিশ্চয়ই সকল আমল নিয়তের ওপর নির্ভরশীল, আর প্রত্যেক ব্যক্তি তা-ই
                পাবে যা সে নিয়ত করেছে।”
              </blockquote>

              <div className="mt-4 flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="h-px w-8 bg-[#E5B869]/55"
                />
                <cite className="not-italic text-xs font-semibold text-[#E5B869]">
                  সহীহ বুখারী: ১
                </cite>
              </div>
            </div>

            {/* Right Card: Correction Notice & Direct Contact Links */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-4 rounded-[6px] border border-[#E5B869]/22 bg-gradient-to-br from-[#23150C]/95 via-[#1C110A]/95 to-[#170E08]/95 p-5 sm:p-6 shadow-lg">
              <div>
                <div className="mb-2.5 flex items-center gap-2 text-[11px] font-semibold tracking-wide text-[#E6B866]">
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>ভুল সংশোধনে আপনার সহযোগিতা</span>
                </div>
                <p className="text-xs sm:text-[13.5px] leading-[1.8] text-[#DFCCB1]">
                  মানুষ মাত্রই ভুলের ঊর্ধ্বে নয়। কোনো বই, তথ্য বা অডিওতে
                  অনিচ্ছাকৃত কোনো ভুল আপনার নজরে এলে অনুগ্রহ করে আমাদের
                  জানান—আমরা তা যাচাই করে ইনশাআল্লাহ দ্রুত সংশোধন করে নেব।
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <a
                  href="https://wa.me/8801629780297"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-2 rounded-[4px] border border-[#E5B869]/25 bg-[#2A1A10] px-3 text-xs font-medium text-[#F5EAD8] hover:border-emerald-400/55 hover:bg-[#192920] hover:text-emerald-200 transition-colors"
                >
                  <MessageCircle
                    className="h-3.5 w-3.5 text-emerald-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">01629780297</span>
                </a>

                <a
                  href="mailto:deenoratech@gmail.com"
                  className="inline-flex h-9 items-center gap-2 rounded-[4px] border border-[#E5B869]/25 bg-[#2A1A10] px-3 text-xs font-medium text-[#F5EAD8] hover:border-[#E5B869]/70 hover:bg-[#352114] hover:text-[#F5CC7B] transition-colors"
                >
                  <Mail
                    className="h-3.5 w-3.5 text-[#E5B869] shrink-0"
                    aria-hidden="true"
                  />
                  <span>deenoratech@gmail.com</span>
                </a>

                <a
                  href="https://www.facebook.com/deenoratech"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-2 rounded-[4px] border border-[#E5B869]/25 bg-[#2A1A10] px-3 text-xs font-medium text-[#F5EAD8] hover:border-sky-400/55 hover:bg-[#182330] hover:text-sky-200 transition-colors"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3.5 w-3.5 fill-current text-sky-400 shrink-0"
                    aria-hidden="true"
                  >
                    <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.6c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.7V22h3.3z" />
                  </svg>
                  <span>Facebook</span>
                </a>
              </div>
            </div>
          </div>

          {/* Bottom Bar: Brand, Always-Available App Install Option & Powered by tech.deenora.app */}
          <div className="mt-7 flex flex-col items-center justify-between gap-3.5 border-t border-[#E5B869]/15 pt-5 text-xs text-[#BDA78A] sm:flex-row">
            <p className="flex items-center gap-2 text-center sm:text-left">
              <BookOpen
                className="h-3.5 w-3.5 text-[#E5B869]/80 shrink-0"
                aria-hidden="true"
              />
              <span>পুঁথিঘর · বাংলা চিত্রিত অডিও গ্রন্থাগার</span>
            </p>

            {!pwaInstall.isInstalled && (
              <button
                type="button"
                onClick={() => void handlePwaInstallClick()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5B869]/32 bg-[#25170E] px-3.5 py-1.5 text-xs font-semibold text-[#F4CE80] hover:border-[#E5B869] hover:bg-[#352113] hover:text-[#FFE3A6] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>অ্যাপ ডাউনলোড / ফোনে সেভ করুন</span>
              </button>
            )}

            <p className="flex items-center gap-1.5">
              <span>Powered by</span>
              <a
                href="https://tech.deenora.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#F1C97A] underline-offset-4 hover:text-[#FFE09E] hover:underline transition-colors"
              >
                <span>tech.deenora.app</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            </p>
          </div>
        </div>
      </footer>

      {/* iOS Safari Add to Home Screen Guide Modal */}
      {iosInstallModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setIosInstallModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-[8px] border border-[#E5B869]/35 bg-[#1E130C] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#E5B869]/18 pb-2.5">
              <h3
                id="ios-install-modal-title"
                className="flex items-center gap-2 font-literary text-base font-bold text-[#FAF0DE]"
              >
                <Download className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
                <span>ফোনে অ্যাপ হিসেবে সেভ করুন</span>
              </h3>
              <button
                type="button"
                onClick={() => setIosInstallModalOpen(false)}
                aria-label="বন্ধ করুন"
                className="rounded-full p-1 text-[#CBB799] hover:bg-[#2F1E13] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 text-sm leading-relaxed text-[#E5D4BA]">
              {pwaInstall.isIos ? (
                <p>
                  Safari-এর নিচের{' '}
                  <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5B869]/35 bg-[#2B1B11] px-1.5 py-0.5 text-xs font-semibold text-[#F4CC7C] align-middle">
                    <Share className="h-3 w-3" aria-hidden="true" />
                    <span>Share</span>
                  </span>{' '}
                  আইকনে ট্যাপ করে{' '}
                  <strong className="text-[#FAF0DE]">“Add to Home Screen”</strong>{' '}
                  সিলেক্ট করুন।
                </p>
              ) : (
                <p>
                  আপনার ব্রাউজারের উপরের মেনু{' '}
                  <span className="inline-flex items-center rounded-[4px] border border-[#E5B869]/35 bg-[#2B1B11] px-1.5 py-0.5 text-xs font-semibold text-[#F4CC7C] align-middle">
                    ⋮
                  </span>{' '}
                  থেকে{' '}
                  <strong className="text-[#FAF0DE]">
                    “Install app” বা “Add to Home screen”
                  </strong>{' '}
                  সিলেক্ট করুন।
                </p>
              )}
              <p className="text-xs text-[#BDA78A]">
                এরপর ফোনের হোম স্ক্রিন থেকেই এক ট্যাপে পুঁথিঘর খুলতে পারবেন।
              </p>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              {!pwaInstall.isDismissed && (
                <button
                  type="button"
                  onClick={() => {
                    setIosInstallModalOpen(false);
                    pwaInstall.dismissPrompt();
                  }}
                  className="rounded-[4px] border border-[#E5B869]/25 bg-[#2A1A10] px-3 py-1.5 text-xs font-medium text-[#D5BFA0] hover:text-white cursor-pointer"
                >
                  উপরের বার্তা বন্ধ রাখুন
                </button>
              )}
              <button
                type="button"
                onClick={() => setIosInstallModalOpen(false)}
                className="rounded-[4px] bg-[#E5B869] px-4 py-1.5 text-xs font-semibold text-[#1B110B] hover:bg-[#F3CB7A] cursor-pointer"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Dignified gold-embossed vintage book cover rendered whenever a book lacks a cover URL
 * or the cover image fails to load, ensuring no book on the shelf ever looks empty/broken.
 */
const VintageBookCoverFallback: React.FC<{
  story: Story;
  compact?: boolean;
}> = ({ story, compact = false }) => {
  const categoryBadge =
    story.subcategory ||
    (story.categories[0] ? getCategoryLabel(story.categories[0]) : 'পুঁথিঘর');

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden text-center select-none"
      style={{
        background: `radial-gradient(ellipse at 50% 24%, rgba(229,184,105,0.16) 0%, transparent 62%), linear-gradient(155deg, ${story.spineColor || '#4B2818'} 0%, #26160D 52%, #160D08 100%)`,
      }}
    >
      {/* Subtle archival cloth cross-grain */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(135deg, rgba(243,210,139,0.22) 0px, rgba(243,210,139,0.22) 1px, transparent 1px, transparent 6px)',
        }}
      />

      {/* Double Gold-Foil Embossed Archival Frame */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute rounded-[2px] border border-[#E5B869]/42 ${
          compact ? 'inset-1.5' : 'inset-2.5'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute rounded-[1px] border border-[#E5B869]/20 ${
          compact ? 'inset-2.5' : 'inset-3.5'
        }`}
      />

      {/* Corner Gold Floret Dots */}
      {!compact && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 h-1.5 w-1.5 rounded-full bg-[#E5B869]/65"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 h-1.5 w-1.5 rounded-full bg-[#E5B869]/65"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 left-3 h-1.5 w-1.5 rounded-full bg-[#E5B869]/65"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 right-3 h-1.5 w-1.5 rounded-full bg-[#E5B869]/65"
          />
        </>
      )}

      {/* Center Embossed Content */}
      <div
        className={`relative z-10 flex w-full flex-col items-center justify-center ${
          compact ? 'px-2.5 pt-5 pb-6' : 'px-4 pt-6 pb-8'
        }`}
      >
        {/* Subtle Vintage Medallion Motif */}
        <svg
          viewBox="0 0 40 20"
          aria-hidden="true"
          className={`text-[#E5B869]/75 ${compact ? 'mb-1 h-2.5 w-6' : 'mb-2 h-3.5 w-8'}`}
        >
          <path
            d="M2 10 H13 M27 10 H38 M20 3 L25 10 L20 17 L15 10 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <circle cx="20" cy="10" r="1.8" fill="currentColor" />
        </svg>

        <p
          className={`max-w-full truncate font-medium tracking-wide text-[#E5B869]/90 ${
            compact ? 'text-[8.5px]' : 'text-[10.5px]'
          }`}
        >
          {categoryBadge}
        </p>

        <h2
          className={`font-literary mt-1 font-bold leading-snug text-[#F9E4B8] line-clamp-3 ${
            compact
              ? 'text-[11.5px] sm:text-[12.5px]'
              : 'text-[15px] sm:text-[17px]'
          }`}
          style={{
            textShadow: '0 1px 4px rgba(0,0,0,0.65)',
          }}
        >
          {story.title}
        </h2>

        <span
          aria-hidden="true"
          className={`block bg-gradient-to-r from-transparent via-[#E5B869]/60 to-transparent ${
            compact ? 'my-1.5 h-px w-8' : 'my-2.5 h-px w-14'
          }`}
        />

        <p
          className={`max-w-full truncate text-[#D9C39F] ${
            compact ? 'text-[8.5px]' : 'text-[11px]'
          }`}
        >
          {story.author}
        </p>
      </div>
    </div>
  );
};

const MiniCoverThumb: React.FC<{ story: Story }> = ({ story }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [story.coverImage]);

  const trimmed = story.coverImage?.trim() ?? '';
  if (trimmed && !failed) {
    return (
      <img
        src={getOptimizedCoverUrl(trimmed, 140)}
        alt={story.title}
        draggable={false}
        referrerPolicy="no-referrer"
        onLoad={(e) => {
          if (e.currentTarget.naturalWidth === 0) setFailed(true);
        }}
        onError={() => setFailed(true)}
        className="h-full w-full object-cover block select-none pointer-events-none"
      />
    );
  }

  return (
    <div
      className="flex h-full w-full items-center justify-center border border-[#E5B869]/35 p-1 text-center"
      style={{
        background: `linear-gradient(155deg, ${story.spineColor || '#4B2818'} 0%, #190F09 100%)`,
      }}
    >
      <BookOpen className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
    </div>
  );
};

interface HardcoverShelfBookProps {
  story: Story;
  compact?: boolean;
  isPinned: boolean;
  progressPct: number;
  hasProgress: boolean;
  priorityImage?: boolean;
  onPrefetch?: () => void;
  onOpen: () => void;
  onListen: () => void;
  onTogglePin: () => void;
}

const HardcoverShelfBook: React.FC<HardcoverShelfBookProps> = ({
  story,
  compact = false,
  isPinned,
  progressPct,
  hasProgress,
  priorityImage = false,
  onPrefetch,
  onOpen,
  onListen,
  onTogglePin,
}) => {
  const porboCount = story.totalPorbos ?? story.porbos.length;
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
  }, [story.coverImage]);

  const trimmedCoverUrl = story.coverImage?.trim() ?? '';
  const showCoverImage = Boolean(trimmedCoverUrl) && !coverFailed;

  return (
    <div
      onMouseEnter={onPrefetch}
      className={`hardcover-3d-stage group relative mx-auto w-full pb-[2px] ${
        compact ? 'max-w-[148px]' : 'max-w-[228px]'
      }`}
    >
      {/* Contact shadow directly on the wooden deck */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-1.5 inset-x-2 h-3 rounded-full bg-black/75 blur-[6px] transition-opacity duration-300 group-hover:opacity-50"
      />

      {/* Hanging Silk Bookmark Ribbon peeking below the hardcover */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute z-0 shadow-md transition-transform duration-300 group-hover:translate-y-[-10px] ${
          compact
            ? 'right-4 -bottom-2.5 h-4 w-2.5'
            : 'right-6 -bottom-3.5 h-6 w-3.5'
        }`}
        style={{
          backgroundColor: story.ribbonColor,
          clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%)',
        }}
      />

      {/* 3D Hardcover Book Shell */}
      <div
        role="button"
        tabIndex={0}
        onFocus={onPrefetch}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen();
          }
        }}
        aria-label={`${story.title} — ${toBengaliDigits(porboCount)} পর্বের অডিও বই খুলুন`}
        className="hardcover-3d-book relative z-10 flex aspect-[3/4.25] w-full cursor-pointer rounded-r-[5px] rounded-l-[3px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5B869]"
      >
        {/* Left 3D Hardcover Cloth/Leather Spine */}
        <div
          aria-hidden="true"
          className={`relative shrink-0 rounded-l-[3px] border-r border-black/45 ${
            compact ? 'w-[9px]' : 'w-[13px]'
          }`}
          style={{
            background: `linear-gradient(90deg, rgba(0,0,0,0.45) 0%, ${story.spineColor} 36%, rgba(255,255,255,0.14) 76%, rgba(0,0,0,0.35) 100%)`,
          }}
        >
          {/* Decorative gold foil spine bands */}
          <span
            className={`absolute inset-x-0 h-[1.5px] bg-[#E8C074]/45 ${
              compact ? 'top-3.5' : 'top-5'
            }`}
          />
          <span
            className={`absolute inset-x-0 h-[1px] bg-[#E8C074]/30 ${
              compact ? 'top-5' : 'top-7'
            }`}
          />
          <span
            className={`absolute inset-x-0 h-[1px] bg-[#E8C074]/30 ${
              compact ? 'bottom-5' : 'bottom-7'
            }`}
          />
          <span
            className={`absolute inset-x-0 h-[1.5px] bg-[#E8C074]/45 ${
              compact ? 'bottom-3.5' : 'bottom-5'
            }`}
          />
        </div>

        {/* Front Cover Plate */}
        <div
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
          className="relative flex-1 overflow-hidden rounded-tr-[4px] rounded-br-[2px] bg-[#211812] select-none"
        >
          {showCoverImage ? (
            <img
              src={getOptimizedCoverUrl(trimmedCoverUrl, compact ? 280 : 420)}
              alt={story.title}
              draggable={false}
              referrerPolicy="no-referrer"
              loading={priorityImage ? 'eager' : 'lazy'}
              decoding="async"
              onContextMenu={(e) => e.preventDefault()}
              onDragStart={(e) => e.preventDefault()}
              onLoad={(e) => {
                if (e.currentTarget.naturalWidth === 0) {
                  setCoverFailed(true);
                }
              }}
              onError={() => setCoverFailed(true)}
              className="h-full w-full object-cover block select-none pointer-events-none"
              style={{ filter: 'var(--plate-filter)' }}
            />
          ) : (
            <VintageBookCoverFallback story={story} compact={compact} />
          )}

          {/* Subtle Inner Spine Crease & Specular Paper Edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/35 via-white/10 to-transparent"
          />

          {/* Top Bar on Book Cover: Porbo Count + Audio Headphone Badge + Pin */}
          <div
            className={`absolute z-20 flex items-center justify-between gap-1 ${
              compact ? 'inset-x-1.5 top-1.5' : 'inset-x-2 top-2'
            }`}
          >
            <span
              className={`rounded-[3px] border border-[#F3D28B]/35 bg-[#19110B]/82 font-semibold text-[#F6D794] backdrop-blur-xs tabular-nums ${
                compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10.5px]'
              }`}
            >
              {toBengaliDigits(porboCount)} পর্ব
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePin();
                }}
                aria-label={
                  isPinned ? 'আমার তাক থেকে সরান' : 'আমার তাকে সংরক্ষণ করুন'
                }
                title={
                  isPinned ? 'আমার তাক থেকে সরান' : 'আমার তাকে সংরক্ষণ করুন'
                }
                className={`inline-flex items-center justify-center rounded-full border transition-colors cursor-pointer ${
                  compact ? 'h-5 w-5' : 'h-6 w-6'
                } ${
                  isPinned
                    ? 'border-[#F3D28B]/60 bg-[#D49B42] text-[#1A1009]'
                    : 'border-white/20 bg-[#19110B]/75 text-[#E8D5B7] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#2F1E12]'
                }`}
              >
                <Bookmark
                  className={`${compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} ${
                    isPinned ? 'fill-current' : ''
                  }`}
                />
              </button>

              <span
                title="অডিও বুক উপলব্ধ"
                className={`inline-flex items-center justify-center rounded-full border border-[#F3D28B]/40 bg-[#19110B]/82 text-[#F3C978] backdrop-blur-xs ${
                  compact ? 'h-5 w-5' : 'h-6 w-6'
                }`}
              >
                <Headphones
                  className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'}
                  aria-hidden="true"
                />
              </span>
            </div>
          </div>

          {/* Lower Cover Scrim: Title/Author (for artwork covers) + Progress + Hover Quick Actions */}
          <div
            className={`absolute inset-x-0 bottom-0 z-20 text-[#FAF0DE] ${
              showCoverImage
                ? `bg-gradient-to-t from-[#120C08]/96 via-[#120C08]/82 to-transparent ${
                    compact ? 'px-2 pt-8 pb-2' : 'px-3 pt-12 pb-3'
                  }`
                : `bg-gradient-to-t from-[#120C08]/90 via-[#120C08]/35 to-transparent ${
                    compact ? 'px-2 pt-4 pb-2' : 'px-3 pt-6 pb-3'
                  }`
            }`}
          >
            {showCoverImage && (
              <>
                {compact && story.subcategory ? (
                  <p className="text-[9px] font-medium text-[#E6B866] truncate">
                    {story.subcategory}
                  </p>
                ) : (
                  <p
                    className={`text-[#E3C89A]/90 truncate ${
                      compact ? 'text-[9px]' : 'text-[10.5px]'
                    }`}
                  >
                    {story.author}
                  </p>
                )}
                <h2
                  className={`font-literary mt-0.5 font-bold leading-snug text-[#FAF2E3] line-clamp-2 ${
                    compact
                      ? 'text-[11.5px] sm:text-xs'
                      : 'text-sm sm:text-[15.5px]'
                  }`}
                >
                  {story.title}
                </h2>
              </>
            )}

            {/* Reading Progress Hairline if started */}
            {hasProgress && progressPct > 0 && (
              <div
                className={`w-full overflow-hidden rounded-full bg-white/15 ${
                  compact ? 'mt-1.5 h-[2.5px]' : 'mt-2 h-[3px]'
                }`}
              >
                <div
                  className="h-full rounded-full bg-[#E5B354]"
                  style={{ width: `${Math.max(8, progressPct)}%` }}
                />
              </div>
            )}

            {/* Quick Hover Actions: বই খুলুন / পড়ুন & শুনুন */}
            <div
              className={`grid grid-cols-2 opacity-95 sm:opacity-0 sm:translate-y-1.5 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 ${
                compact ? 'mt-1.5 gap-1' : 'mt-2.5 gap-1.5'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen();
                }}
                className={`inline-flex items-center justify-center rounded-[3px] bg-[#D8A046] font-semibold text-[#1A1009] hover:bg-[#E7B158] transition-colors cursor-pointer whitespace-nowrap ${
                  compact
                    ? 'gap-0.5 px-1.5 py-1 text-[9.5px]'
                    : 'gap-1 px-2 py-1.5 text-[11px]'
                }`}
              >
                <BookOpen
                  className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'}
                  aria-hidden="true"
                />
                <span>{compact ? 'পড়ুন' : 'বই খুলুন'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onListen();
                }}
                className={`inline-flex items-center justify-center rounded-[3px] border border-[#E5B869]/45 bg-[#24160D]/92 font-semibold text-[#F5D48E] hover:bg-[#352013] transition-colors cursor-pointer whitespace-nowrap ${
                  compact
                    ? 'gap-0.5 px-1.5 py-1 text-[9.5px]'
                    : 'gap-1 px-2 py-1.5 text-[11px]'
                }`}
              >
                <Play
                  className={`shrink-0 fill-current ${
                    compact ? 'h-2.5 w-2.5' : 'h-3 w-3'
                  }`}
                  aria-hidden="true"
                />
                <span>শুনুন</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Layered Cream Page Block Thickness */}
        <div
          aria-hidden="true"
          className={`hardcover-pages-edge-right my-[3px] shrink-0 rounded-r-[2px] border-y border-r border-[#8A775D]/50 ${
            compact ? 'w-[5px]' : 'w-[7px]'
          }`}
        />

        {/* Bottom Layered Page Edge */}
        <div
          aria-hidden="true"
          className={`hardcover-pages-edge-bottom pointer-events-none absolute -bottom-[4px] h-[4px] rounded-b-[2px] border-x border-b border-[#7B6950]/55 ${
            compact ? 'right-[4px] left-[8px]' : 'right-[5px] left-[12px]'
          }`}
        />
      </div>
    </div>
  );
};
