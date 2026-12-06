import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Headphones,
  Play,
  Search,
  X,
} from 'lucide-react';
import type {
  BookCategory,
  ReadingProgress,
  Story,
} from '../types/story';
import { BOOK_CATEGORIES } from '../data/storyData';
import { toBengaliDigits } from '../utils/bengali';
import { WoodcutPlateArt } from './WoodcutPlateArt';

type ShelfNavTab = 'home' | 'library' | 'my_shelf';

const INITIAL_VISIBLE_ROWS = 2;
const ROWS_INCREMENT = 2;

interface BookshelfHomeViewProps {
  stories: Story[];
  isLoading?: boolean;
  allProgress: Record<string, ReadingProgress>;
  myShelfIds: string[];
  onOpenStory: (story: Story, options?: { autoPlay?: boolean; resume?: boolean }) => void;
  onToggleMyShelf: (storyId: string) => void;
  onPrefetchStory?: (story: Story) => void;
}

function useShelfColumns(): number {
  const [cols, setCols] = useState<number>(() => {
    if (typeof window === 'undefined') return 4;
    if (window.innerWidth >= 1024) return 4;
    if (window.innerWidth >= 640) return 3;
    return 2;
  });

  useEffect(() => {
    const update = () => {
      if (window.innerWidth >= 1024) setCols(4);
      else if (window.innerWidth >= 640) setCols(3);
      else setCols(2);
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return cols;
}

export const BookshelfHomeView: React.FC<BookshelfHomeViewProps> = ({
  stories,
  isLoading = false,
  allProgress,
  myShelfIds,
  onOpenStory,
  onToggleMyShelf,
  onPrefetchStory,
}) => {
  const [navTab, setNavTab] = useState<ShelfNavTab>('home');
  const [activeCategory, setActiveCategory] = useState<BookCategory>('সব');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleRowCount, setVisibleRowCount] = useState<number>(
    INITIAL_VISIBLE_ROWS
  );
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const shelfCols = useShelfColumns();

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

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stories.filter((story) => {
      if (navTab === 'my_shelf') {
        const inShelf =
          myShelfIds.includes(story.id) || Boolean(allProgress[story.id]);
        if (!inShelf) return false;
      }

      if (
        activeCategory !== 'সব' &&
        !story.categories.includes(activeCategory)
      ) {
        return false;
      }

      if (q) {
        const haystack =
          `${story.title} ${story.subtitle} ${story.author} ${story.genre} ${story.categories.join(' ')} ${story.synopsis}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [stories, navTab, activeCategory, searchQuery, myShelfIds, allProgress]);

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
  }, [navTab, activeCategory, searchQuery, shelfCols]);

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
      {/* Warm Dark Walnut Wood Header */}
      <header className="walnut-header-wood sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          {/* Site Branding */}
          <button
            type="button"
            onClick={() => {
              setNavTab('home');
              setActiveCategory('সব');
              setSearchQuery('');
            }}
            className="inline-flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#E5B869]"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] border border-[#E5B869]/35 bg-[#3A2214] text-[#F1C97A] shadow-inner">
              <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="font-literary text-xl sm:text-2xl font-bold tracking-tight text-[#FAF0DE]">
              পুঁথিঘর
            </span>
          </button>

          {/* Navigation Links: হোম, লাইব্রেরি, আমার তাক */}
          <nav
            aria-label="প্রধান নেভিগেশন"
            className="flex items-center gap-5 sm:gap-7 text-sm font-medium"
          >
            {(
              [
                { id: 'home', label: 'হোম' },
                { id: 'library', label: 'লাইব্রেরি' },
                { id: 'my_shelf', label: 'আমার তাক' },
              ] as { id: ShelfNavTab; label: string }[]
            ).map((item) => {
              const active = navTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setNavTab(item.id)}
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
                      className="absolute inset-x-0 -bottom-1 h-[2px] rounded-full bg-[#E6B866]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Search Bar: অনুসন্ধান করুন... */}
          <div className="relative w-full sm:w-64 md:w-72 shrink-0">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#C8AE8A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="অনুসন্ধান করুন..."
              aria-label="বই অনুসন্ধান করুন"
              className="w-full rounded-full border border-[#E5B869]/25 bg-[#170E09]/85 py-2 pr-8 pl-9 text-sm text-[#FAF0DE] placeholder:text-[#A99072] focus:border-[#E5B869]/70 focus:outline-none transition-colors"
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
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-14 sm:px-8">
        {/* Compact Continue Reading Strip (when saved progress exists on Home) */}
        {navTab === 'home' && recentStoryEntry && !searchQuery && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#E5B869]/22 bg-[#25170E]/90 px-4 py-3 shadow-lg">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="h-14 w-10.5 shrink-0 overflow-hidden rounded-[2px] border border-[#E5B869]/30 shadow-sm">
                <WoodcutPlateArt
                  imageUrl={recentStoryEntry.story.coverImage}
                  sceneId={recentStoryEntry.story.coverFallbackScene}
                  alt={recentStoryEntry.story.title}
                  showFrame={false}
                  thumbnailWidth={140}
                  priority
                  className="h-full w-full"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#E6B866]">
                  সর্বশেষ পাঠ চালিয়ে যান
                </p>
                <p className="font-literary text-base font-bold text-[#FAF0DE] truncate">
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
                className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#D49B42] px-4 py-2 text-xs font-semibold text-[#1B110A] hover:bg-[#E3AC54] transition-colors cursor-pointer whitespace-nowrap"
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
                className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#E5B869]/35 bg-[#321F13] px-3.5 py-2 text-xs font-semibold text-[#F4D08A] hover:bg-[#3F2718] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>শুনুন</span>
              </button>
            </div>
          </div>
        )}

        {/* Section Heading + Category Filter Pills */}
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-literary text-2xl sm:text-3xl font-bold text-[#FAF0DE]">
              {navTab === 'my_shelf'
                ? 'আমার ব্যক্তিগত বইয়ের তাক'
                : navTab === 'library'
                  ? 'সম্পূর্ণ বাংলা অডিও গ্রন্থাগার'
                  : 'বাংলা চিত্রিত অডিও বইয়ের তাক'}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#C8B294]">
              যেকোনো বইয়ে মাউস রাখুন বা ক্লিক করে ৩ডি পাতা উল্টে পড়া ও শোনা শুরু করুন ·{' '}
              <span className="text-[#E6B866] tabular-nums">
                {toBengaliDigits(filteredStories.length)}টি বই
              </span>
            </p>
          </div>

          {/* Interactive Category Filter Pills */}
          <div
            role="tablist"
            aria-label="গল্পের বিভাগ নির্বাচন"
            className="flex flex-wrap items-center gap-2"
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
        </div>

        {/* Realistic 3D Wooden Bookcase */}
        <section
          aria-label="৩ডি কাঠের বইয়ের তাক"
          className="bookcase-frame rounded-[10px] overflow-hidden"
        >
          {isLoading && stories.length === 0 ? (
            <div className="relative" aria-busy="true" aria-label="বইয়ের তাক লোড হচ্ছে">
              <div className="wood-shelf-bay px-4 pt-9 pb-0 sm:px-8 sm:pt-11">
                <div
                  className="relative z-10 grid items-end gap-x-5 gap-y-6 sm:gap-x-7 md:gap-x-8"
                  style={{
                    gridTemplateColumns: `repeat(${shelfCols}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: shelfCols }).map((_, idx) => (
                    <div
                      key={idx}
                      className="mx-auto w-full max-w-[228px] pb-[2px]"
                    >
                      <div className="flex aspect-[3/4.25] w-full animate-pulse rounded-r-[5px] rounded-l-[3px] border border-[#E5B869]/15 bg-[#261810]/85 shadow-lg">
                        <div className="w-[13px] shrink-0 rounded-l-[3px] bg-[#362216]" />
                        <div className="flex flex-1 flex-col justify-between p-3">
                          <div className="flex justify-between">
                            <span className="h-4 w-12 rounded-[3px] bg-[#3A2619]" />
                            <span className="h-5 w-5 rounded-full bg-[#3A2619]" />
                          </div>
                          <div className="space-y-2">
                            <span className="block h-2.5 w-1/2 rounded bg-[#3A2619]" />
                            <span className="block h-4 w-4/5 rounded bg-[#462F20]" />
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
                  setNavTab('home');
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
                  <div className="wood-shelf-bay px-4 pt-9 pb-0 sm:px-8 sm:pt-11">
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
                      className="relative z-10 grid items-end gap-x-5 gap-y-6 sm:gap-x-7 md:gap-x-8"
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
      </main>
    </div>
  );
};

interface HardcoverShelfBookProps {
  story: Story;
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

  return (
    <div
      onMouseEnter={onPrefetch}
      className="hardcover-3d-stage group relative mx-auto w-full max-w-[228px] pb-[2px]"
    >
      {/* Contact shadow directly on the wooden deck */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-1.5 inset-x-2 h-3 rounded-full bg-black/75 blur-[6px] transition-opacity duration-300 group-hover:opacity-50"
      />

      {/* Hanging Silk Bookmark Ribbon peeking below the hardcover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-6 -bottom-3.5 z-0 h-6 w-3.5 shadow-md transition-transform duration-300 group-hover:translate-y-[-10px]"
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
          className="relative w-[13px] shrink-0 rounded-l-[3px] border-r border-black/45"
          style={{
            background: `linear-gradient(90deg, rgba(0,0,0,0.45) 0%, ${story.spineColor} 36%, rgba(255,255,255,0.14) 76%, rgba(0,0,0,0.35) 100%)`,
          }}
        >
          {/* Decorative gold foil spine bands */}
          <span className="absolute inset-x-0 top-5 h-[1.5px] bg-[#E8C074]/45" />
          <span className="absolute inset-x-0 top-7 h-[1px] bg-[#E8C074]/30" />
          <span className="absolute inset-x-0 bottom-7 h-[1px] bg-[#E8C074]/30" />
          <span className="absolute inset-x-0 bottom-5 h-[1.5px] bg-[#E8C074]/45" />
        </div>

        {/* Front Cover Plate */}
        <div className="relative flex-1 overflow-hidden rounded-tr-[4px] rounded-br-[2px] bg-[#211812]">
          <WoodcutPlateArt
            imageUrl={story.coverImage}
            sceneId={story.coverFallbackScene}
            alt={story.title}
            showFrame={false}
            thumbnailWidth={420}
            priority={priorityImage}
            className="h-full w-full"
          />

          {/* Subtle Inner Spine Crease & Specular Paper Edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/35 via-white/10 to-transparent"
          />

          {/* Top Bar on Book Cover: Porbo Count + Audio Headphone Badge + Pin */}
          <div className="absolute inset-x-2 top-2 z-20 flex items-center justify-between gap-1">
            <span className="rounded-[3px] border border-[#F3D28B]/35 bg-[#19110B]/82 px-2 py-0.5 text-[10.5px] font-semibold text-[#F6D794] backdrop-blur-xs tabular-nums">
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
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                  isPinned
                    ? 'border-[#F3D28B]/60 bg-[#D49B42] text-[#1A1009]'
                    : 'border-white/20 bg-[#19110B]/75 text-[#E8D5B7] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#2F1E12]'
                }`}
              >
                <Bookmark
                  className={`h-3 w-3 ${isPinned ? 'fill-current' : ''}`}
                />
              </button>

              <span
                title="অডিও বুক উপলব্ধ"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#F3D28B]/40 bg-[#19110B]/82 text-[#F3C978] backdrop-blur-xs"
              >
                <Headphones className="h-3 w-3" aria-hidden="true" />
              </span>
            </div>
          </div>

          {/* Lower Cover Scrim: Bengali Book Title, Author & Hover Quick Actions */}
          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#120C08]/96 via-[#120C08]/78 to-transparent px-3 pt-12 pb-3 text-[#FAF0DE]">
            <p className="text-[10.5px] text-[#E3C89A]/90 truncate">
              {story.author}
            </p>
            <h2 className="font-literary mt-0.5 text-sm sm:text-[15.5px] font-bold leading-snug text-[#FAF2E3] line-clamp-2">
              {story.title}
            </h2>

            {/* Reading Progress Hairline if started */}
            {hasProgress && progressPct > 0 && (
              <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#E5B354]"
                  style={{ width: `${Math.max(8, progressPct)}%` }}
                />
              </div>
            )}

            {/* Quick Hover Actions: বই খুলুন & শুনুন */}
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 opacity-95 sm:opacity-0 sm:translate-y-1.5 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen();
                }}
                className="inline-flex items-center justify-center gap-1 rounded-[3px] bg-[#D8A046] px-2 py-1.5 text-[11px] font-semibold text-[#1A1009] hover:bg-[#E7B158] transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>বই খুলুন</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onListen();
                }}
                className="inline-flex items-center justify-center gap-1 rounded-[3px] border border-[#E5B869]/45 bg-[#24160D]/92 px-2 py-1.5 text-[11px] font-semibold text-[#F5D48E] hover:bg-[#352013] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play
                  className="h-3 w-3 shrink-0 fill-current"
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
          className="hardcover-pages-edge-right my-[3px] w-[7px] shrink-0 rounded-r-[2px] border-y border-r border-[#8A775D]/50"
        />

        {/* Bottom Layered Page Edge */}
        <div
          aria-hidden="true"
          className="hardcover-pages-edge-bottom pointer-events-none absolute right-[5px] -bottom-[4px] left-[12px] h-[4px] rounded-b-[2px] border-x border-b border-[#7B6950]/55"
        />
      </div>
    </div>
  );
};
