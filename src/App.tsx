import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  Bookmark,
  List,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AudioSyncController,
  type AudioSyncSnapshot,
} from './audio/AudioSyncController';
import { SoundEffectsEngine } from './audio/SoundEffectsEngine';
import { useContentProtection } from './hooks/useContentProtection';
import { BookshelfHomeView } from './components/BookshelfHomeView';
import { WoodcutPlateArt } from './components/WoodcutPlateArt';
import {
  fetchPublishedBooksShelfSummary,
  fetchPublishedPorbosForBook,
  readCachedShelfStories,
} from './lib/storyRepository';
import type {
  BookPage,
  BookmarkItem,
  GlossaryTerm,
  Porbo,
  ReaderSettings,
  ReadingProgress,
  Story,
} from './types/story';

const LazyAdminPortal = lazy(() =>
  import('./components/AdminCreatorStudio').then((m) => ({
    default: m.AdminCreatorStudio,
  }))
);
const LazyOpenBookReader = lazy(() =>
  import('./components/OpenBookReader').then((m) => ({
    default: m.OpenBookReader,
  }))
);
const LazyFloatingAudioBar = lazy(() =>
  import('./components/FloatingAudioBar').then((m) => ({
    default: m.FloatingAudioBar,
  }))
);
const LazyPorboDrawer = lazy(() =>
  import('./components/PorboDrawer').then((m) => ({
    default: m.PorboDrawer,
  }))
);
const LazyIllustrationLightbox = lazy(() =>
  import('./components/IllustrationLightbox').then((m) => ({
    default: m.IllustrationLightbox,
  }))
);
const LazyGlossaryPopover = lazy(() =>
  import('./components/GlossaryPopover').then((m) => ({
    default: m.GlossaryPopover,
  }))
);
const LazyReaderSettingsPopover = lazy(() =>
  import('./components/ReaderSettingsPopover').then((m) => ({
    default: m.ReaderSettingsPopover,
  }))
);
import { toBengaliDigits } from './utils/bengali';
import {
  loadAllProgress,
  loadBookmarks,
  loadMyShelfIds,
  loadSettings,
  saveBookmarks,
  saveMyShelfIds,
  saveProgress,
  saveSettings,
} from './utils/storage';

type AppView = 'bookshelf' | 'reader';

const HIDDEN_ADMIN_HASH = '#/manage-puthighor';

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash.trim().toLowerCase();
  return (
    hash === HIDDEN_ADMIN_HASH || hash.startsWith(`${HIDDEN_ADMIN_HASH}/`)
  );
}

const INITIAL_AUDIO_SNAPSHOT: AudioSyncSnapshot = {
  isPlaying: false,
  isBuffering: false,
  currentTime: 0,
  duration: 0,
  playbackRate: 1,
  volume: 0.85,
  mode: 'bengali-neural',
  engineBadge: 'hd-neural',
  backendError: null,
  activePageIndex: 0,
  activeSegmentId: null,
  activeMood: 'narration',
  activeSegmentProgress: 0,
  isEnded: false,
  audioError: null,
  neuralVoice: 'bn-BD-PradeepNeural',
  availableVoices: [],
  selectedVoiceURI: null,
  activeVoiceName: 'গল্পকার: প্রদীপ - গভীর পুরুষ কণ্ঠ',
};

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    isAdminPath()
  );
  const [view, setView] = useState<AppView>('bookshelf');
  const [settings, setSettings] = useState<ReaderSettings>(() =>
    loadSettings()
  );
  const [allProgress, setAllProgress] = useState<
    Record<string, ReadingProgress>
  >(() => loadAllProgress());
  const [myShelfIds, setMyShelfIds] = useState<string[]>(() =>
    loadMyShelfIds()
  );

  const [firestoreStories, setFirestoreStories] = useState<Story[]>(() =>
    readCachedShelfStories()
  );
  const [catalogLoading, setCatalogLoading] = useState<boolean>(
    () => readCachedShelfStories().length === 0
  );
  const porbosCacheRef = useRef<Map<string, Porbo[]>>(new Map());
  const porbosInFlightRef = useRef<Map<string, Promise<Porbo[]>>>(new Map());
  const openRequestSeqRef = useRef<number>(0);

  const openSecretAdminStudio = useCallback(() => {
    if (typeof window !== 'undefined') {
      if (!isAdminPath()) {
        window.location.hash = HIDDEN_ADMIN_HASH;
      }
    }
    setIsAdminRoute(true);
  }, []);

  useEffect(() => {
    const syncAdminRoute = () => {
      const admin = isAdminPath();
      setIsAdminRoute(admin);
      if (!admin && viewRef.current === 'reader') {
        audioRef.current?.pause();
        setView('bookshelf');
      }
    };
    const handleSecretShortcut = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 'l'
      ) {
        e.preventDefault();
        openSecretAdminStudio();
      }
    };
    window.addEventListener('hashchange', syncAdminRoute);
    window.addEventListener('popstate', syncAdminRoute);
    window.addEventListener('keydown', handleSecretShortcut);
    return () => {
      window.removeEventListener('hashchange', syncAdminRoute);
      window.removeEventListener('popstate', syncAdminRoute);
      window.removeEventListener('keydown', handleSecretShortcut);
    };
  }, [openSecretAdminStudio]);

  const refreshFirestoreCatalog = useCallback(
    async (options?: { clearPorboCache?: boolean }) => {
      if (options?.clearPorboCache) {
        porbosCacheRef.current.clear();
        porbosInFlightRef.current.clear();
      }
      try {
        const summaries = await fetchPublishedBooksShelfSummary();
        setFirestoreStories(
          summaries.map((story) => {
            const cachedPorbos = porbosCacheRef.current.get(story.id);
            if (cachedPorbos) {
              return {
                ...story,
                porbos: cachedPorbos,
                totalPorbos: Math.max(
                  story.totalPorbos ?? 0,
                  cachedPorbos.length
                ),
                porbosLoaded: true,
              };
            }
            return story;
          })
        );
      } catch (err) {
        console.warn('[Catalog] Failed to load published books:', err);
      } finally {
        setCatalogLoading(false);
      }
    },
    []
  );

  // Only fetch the public shelf on non-admin routes
  useEffect(() => {
    if (!isAdminRoute) {
      void refreshFirestoreCatalog();
    }
  }, [isAdminRoute, refreshFirestoreCatalog]);

  const ensureStoryPorbosLoaded = useCallback(
    async (targetStory: Story): Promise<Story> => {
      if (targetStory.porbosLoaded && targetStory.porbos.length > 0) {
        return targetStory;
      }

      const cached = porbosCacheRef.current.get(targetStory.id);
      if (cached && cached.length > 0) {
        return {
          ...targetStory,
          porbos: cached,
          totalPorbos: Math.max(targetStory.totalPorbos ?? 0, cached.length),
          porbosLoaded: true,
        };
      }

      let pending = porbosInFlightRef.current.get(targetStory.id);
      if (!pending) {
        pending = fetchPublishedPorbosForBook(
          targetStory.id,
          targetStory.synopsis
        )
          .then((porbos) => {
            porbosCacheRef.current.set(targetStory.id, porbos);
            porbosInFlightRef.current.delete(targetStory.id);
            setFirestoreStories((prev) =>
              prev.map((s) =>
                s.id === targetStory.id
                  ? {
                      ...s,
                      porbos,
                      totalPorbos: Math.max(s.totalPorbos ?? 0, porbos.length),
                      porbosLoaded: true,
                    }
                  : s
              )
            );
            return porbos;
          })
          .catch((err) => {
            porbosInFlightRef.current.delete(targetStory.id);
            throw err;
          });
        porbosInFlightRef.current.set(targetStory.id, pending);
      }

      const porbos = await pending;
      return {
        ...targetStory,
        porbos,
        totalPorbos: Math.max(targetStory.totalPorbos ?? 0, porbos.length),
        porbosLoaded: true,
      };
    },
    []
  );

  const handlePrefetchStory = useCallback(
    (story: Story) => {
      if (story.porbosLoaded || porbosCacheRef.current.has(story.id)) return;
      void ensureStoryPorbosLoaded(story).catch(() => {
        // Silent background prefetch failure — will retry on explicit click
      });
    },
    [ensureStoryPorbosLoaded]
  );

  const resolvedStories = firestoreStories;

  const [activeStoryId, setActiveStoryId] = useState<string>('');
  const activeStory = useMemo<Story | null>(
    () =>
      resolvedStories.find((s) => s.id === activeStoryId) ??
      resolvedStories[0] ??
      null,
    [resolvedStories, activeStoryId]
  );

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [activePorboId, setActivePorboId] = useState<string>('');
  const [pageIndex, setPageIndex] = useState<number>(0);

  const [audioState, setAudioState] = useState<AudioSyncSnapshot>(
    INITIAL_AUDIO_SNAPSHOT
  );

  // Smooth 3D zoom-open transition overlay when clicking a book on the shelf
  const [openingStory, setOpeningStory] = useState<Story | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'porbos' | 'bookmarks'>('porbos');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lightboxPage, setLightboxPage] = useState<BookPage | null>(null);
  const [glossarySelection, setGlossarySelection] = useState<{
    term: GlossaryTerm;
    rect: DOMRect;
  } | null>(null);
  const [autoAdvanceSeconds, setAutoAdvanceSeconds] = useState<number | null>(
    null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const activeStoryProgress = activeStory
    ? (allProgress[activeStory.id] ?? null)
    : null;

  const activePorboIndex = useMemo(() => {
    if (!activeStory) return 0;
    const idx = activeStory.porbos.findIndex((p) => p.id === activePorboId);
    return idx >= 0 ? idx : 0;
  }, [activeStory, activePorboId]);

  const activePorbo = activeStory
    ? (activeStory.porbos[activePorboIndex] ?? activeStory.porbos[0] ?? null)
    : null;
  const nextPorbo =
    activeStory && activePorboIndex < activeStory.porbos.length - 1
      ? activeStory.porbos[activePorboIndex + 1]
      : null;

  // Keep fresh refs for audio engine callbacks
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const activeStoryRef = useRef(activeStory);
  activeStoryRef.current = activeStory;
  const activePorboRef = useRef(activePorbo);
  activePorboRef.current = activePorbo;
  const nextPorboRef = useRef(nextPorbo);
  nextPorboRef.current = nextPorbo;
  const viewRef = useRef(view);
  viewRef.current = view;

  const sfxRef = useRef<SoundEffectsEngine | null>(null);
  const audioRef = useRef<AudioSyncController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const lastSavedAudioTsRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  const persistProgress = useCallback(
    (
      storyId: string,
      porboId: string,
      newPageIndex: number,
      audioTime: number,
      markCompletedId?: string
    ) => {
      setAllProgress((prevMap) => {
        const existing = prevMap[storyId];
        const existingCompleted = existing?.completedPorboIds ?? [];
        const completedPorboIds =
          markCompletedId && !existingCompleted.includes(markCompletedId)
            ? [...existingCompleted, markCompletedId]
            : existingCompleted;
        const next: ReadingProgress = {
          storyId,
          porboId,
          pageIndex: newPageIndex,
          audioTime,
          completedPorboIds,
          updatedAt: Date.now(),
        };
        saveProgress(next);
        return { ...prevMap, [storyId]: next };
      });
    },
    []
  );

  // Sync reader theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-reader-theme', settings.theme);
    saveSettings(settings);
  }, [settings]);

  // Reload per-story bookmarks when switching books
  useEffect(() => {
    setBookmarks(activeStory ? loadBookmarks(activeStory.id) : []);
  }, [activeStory?.id]);

  // Initialize SoundEffectsEngine and AudioSyncController once
  useEffect(() => {
    const sfx = new SoundEffectsEngine();
    sfx.setVolume(settingsRef.current.volume);
    sfxRef.current = sfx;

    const controller = new AudioSyncController({
      onPageCrossed: (newPageIndex) => {
        if (settingsRef.current.autoFlip && viewRef.current === 'reader') {
          setPageIndex(newPageIndex);
          if (settingsRef.current.flipSoundEnabled) {
            sfxRef.current?.playPageFlip();
          }
          const snap = audioRef.current?.getSnapshot();
          const curStory = activeStoryRef.current;
          const curPorbo = activePorboRef.current;
          if (curStory && curPorbo) {
            persistProgress(
              curStory.id,
              curPorbo.id,
              newPageIndex,
              snap?.currentTime ?? 0
            );
          }
        }
      },
      onPorboEnded: () => {
        const curStory = activeStoryRef.current;
        const curPorbo = activePorboRef.current;
        if (curStory && curPorbo) {
          persistProgress(
            curStory.id,
            curPorbo.id,
            curPorbo.pages.length - 1,
            curPorbo.totalDurationSec,
            curPorbo.id
          );
        }
        if (nextPorboRef.current) {
          setAutoAdvanceSeconds(5);
        }
      },
    });

    controller.setPlaybackRate(settingsRef.current.playbackRate);
    controller.setVolume(settingsRef.current.volume);
    controller.setNeuralVoice(settingsRef.current.neuralVoice);
    controller.setVoice(settingsRef.current.preferredVoiceURI);
    if (activePorboRef.current && activeStoryRef.current) {
      controller.loadPorbo(
        activePorboRef.current,
        0,
        activeStoryRef.current.id
      );
    }

    const unsubscribe = controller.subscribe((snap) => {
      setAudioState(snap);
      const curStory = activeStoryRef.current;
      const curPorbo = activePorboRef.current;
      if (
        curStory &&
        curPorbo &&
        snap.isPlaying &&
        Math.abs(snap.currentTime - lastSavedAudioTsRef.current) >= 2.5
      ) {
        lastSavedAudioTsRef.current = snap.currentTime;
        persistProgress(
          curStory.id,
          curPorbo.id,
          snap.activePageIndex,
          snap.currentTime
        );
      }
    });

    audioRef.current = controller;

    return () => {
      unsubscribe();
      controller.destroy();
      sfx.dispose();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, [persistProgress]);

  // Keep audio settings synchronized
  useEffect(() => {
    audioRef.current?.setPlaybackRate(settings.playbackRate);
    audioRef.current?.setVolume(settings.volume);
    audioRef.current?.setNeuralVoice(settings.neuralVoice);
    audioRef.current?.setVoice(settings.preferredVoiceURI);
    sfxRef.current?.setVolume(settings.volume);
  }, [
    settings.playbackRate,
    settings.volume,
    settings.neuralVoice,
    settings.preferredVoiceURI,
  ]);

  const openPorboForStory = useCallback(
    (
      targetStory: Story,
      targetPorboId: string,
      targetPageIndex = 0,
      targetAudioTime?: number,
      autoPlay = false
    ) => {
      const targetPorbo =
        targetStory.porbos.find((p) => p.id === targetPorboId) ??
        targetStory.porbos[0];
      const clampedPage = Math.max(
        0,
        Math.min(targetPorbo.pages.length - 1, targetPageIndex)
      );
      const initialTime =
        targetAudioTime !== undefined
          ? targetAudioTime
          : targetPorbo.pages[clampedPage]?.segments[0]?.startTime ?? 0;

      setAutoAdvanceSeconds(null);
      setGlossarySelection(null);
      setActiveStoryId(targetStory.id);
      setActivePorboId(targetPorbo.id);
      setPageIndex(clampedPage);
      setView('reader');

      audioRef.current?.loadPorbo(targetPorbo, initialTime, targetStory.id);
      lastSavedAudioTsRef.current = initialTime;
      persistProgress(targetStory.id, targetPorbo.id, clampedPage, initialTime);

      if (autoPlay) {
        window.setTimeout(() => {
          audioRef.current?.play();
        }, 140);
      }
    },
    [persistProgress]
  );

  // Smooth zoom/open transition from 3D wooden bookshelf into the Open-Book Reader
  // Lazy-loads the clicked book's porbos in parallel with the 480ms cover animation!
  const handleOpenStoryFromShelf = useCallback(
    (
      targetStory: Story,
      options?: { autoPlay?: boolean; resume?: boolean }
    ) => {
      sfxRef.current?.unlock();
      if (settings.flipSoundEnabled) {
        sfxRef.current?.playPageFlip(0.95);
      }

      const reqSeq = ++openRequestSeqRef.current;
      setOpeningStory(targetStory);
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }

      const minAnimationDelay = new Promise<void>((resolve) => {
        transitionTimerRef.current = window.setTimeout(() => {
          transitionTimerRef.current = null;
          resolve();
        }, 420);
      });

      void Promise.all([
        minAnimationDelay,
        ensureStoryPorbosLoaded(targetStory),
      ])
        .then(([, hydratedStory]) => {
          if (openRequestSeqRef.current !== reqSeq) return;
          setOpeningStory(null);
          const firstPorbo = hydratedStory.porbos[0];
          if (!firstPorbo) {
            showToast('এই বইয়ের পর্বগুলো এখনো যুক্ত করা হয়নি।');
            return;
          }
          const saved = options?.resume ? allProgress[hydratedStory.id] : null;
          const targetPorboId = saved?.porboId ?? firstPorbo.id;
          const targetPageIndex = saved?.pageIndex ?? 0;
          const targetAudioTime = saved?.audioTime;

          openPorboForStory(
            hydratedStory,
            targetPorboId,
            targetPageIndex,
            targetAudioTime,
            Boolean(options?.autoPlay)
          );
        })
        .catch((err) => {
          if (openRequestSeqRef.current !== reqSeq) return;
          console.warn('[Reader] Failed to lazy-load book porbos:', err);
          setOpeningStory(null);
          showToast('বইয়ের পর্ব লোড করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
        });
    },
    [
      allProgress,
      ensureStoryPorbosLoaded,
      openPorboForStory,
      settings.flipSoundEnabled,
      showToast,
    ]
  );

  const handleToggleMyShelf = useCallback(
    (storyId: string) => {
      setMyShelfIds((prev) => {
        const exists = prev.includes(storyId);
        const updated = exists
          ? prev.filter((id) => id !== storyId)
          : [storyId, ...prev];
        saveMyShelfIds(updated);
        showToast(
          exists
            ? 'বইটি আমার তাক থেকে সরানো হয়েছে'
            : 'বইটি আপনার তাকে সংরক্ষণ করা হয়েছে'
        );
        return updated;
      });
    },
    [showToast]
  );

  // 5-second auto-advance countdown at end of Porbo
  useEffect(() => {
    if (autoAdvanceSeconds === null) return;
    if (autoAdvanceSeconds <= 0) {
      setAutoAdvanceSeconds(null);
      if (activeStory && nextPorbo) {
        showToast(
          `পর্ব ${toBengaliDigits(nextPorbo.number)} শুরু হচ্ছে: ${nextPorbo.title}`
        );
        openPorboForStory(activeStory, nextPorbo.id, 0, 0, true);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setAutoAdvanceSeconds((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoAdvanceSeconds, nextPorbo, activeStory, openPorboForStory, showToast]);

  const handleBackToBookshelf = useCallback(() => {
    const snap = audioRef.current?.getSnapshot();
    audioRef.current?.pause();
    setAutoAdvanceSeconds(null);
    setGlossarySelection(null);
    setSettingsOpen(false);
    setDrawerOpen(false);
    if (snap && activeStory && activePorbo) {
      persistProgress(activeStory.id, activePorbo.id, pageIndex, snap.currentTime);
    }
    setView('bookshelf');
  }, [activeStory, activePorbo, pageIndex, persistProgress]);

  const handleGoToPage = useCallback(
    (newPageIndex: number) => {
      if (!activeStory || !activePorbo) return;
      sfxRef.current?.unlock();
      const clamped = Math.max(
        0,
        Math.min(activePorbo.pages.length - 1, newPageIndex)
      );
      if (clamped === pageIndex) return;

      setAutoAdvanceSeconds(null);
      setGlossarySelection(null);
      setPageIndex(clamped);

      if (settings.flipSoundEnabled) {
        sfxRef.current?.playPageFlip();
      }

      audioRef.current?.seekToPage(clamped, true);
      const startTime =
        activePorbo.pages[clamped]?.segments[0]?.startTime ?? 0;
      lastSavedAudioTsRef.current = startTime;
      persistProgress(activeStory.id, activePorbo.id, clamped, startTime);
    },
    [
      activeStory,
      activePorbo,
      pageIndex,
      settings.flipSoundEnabled,
      persistProgress,
    ]
  );

  const handleSeekSegment = useCallback((segmentId: string) => {
    sfxRef.current?.unlock();
    setAutoAdvanceSeconds(null);
    setGlossarySelection(null);
    audioRef.current?.seekToSegment(segmentId, true);
  }, []);

  const handleScrubAudio = useCallback(
    (timeSec: number) => {
      if (!activeStory || !activePorbo) return;
      setAutoAdvanceSeconds(null);
      audioRef.current?.seek(timeSec);
      const snap = audioRef.current?.getSnapshot();
      if (snap && snap.activePageIndex !== pageIndex) {
        setPageIndex(snap.activePageIndex);
      }
      persistProgress(
        activeStory.id,
        activePorbo.id,
        snap?.activePageIndex ?? pageIndex,
        timeSec
      );
    },
    [activeStory, activePorbo, pageIndex, persistProgress]
  );

  const handleSkipAudio = useCallback(
    (deltaSec: number) => {
      setAutoAdvanceSeconds(null);
      audioRef.current?.skip(deltaSec);
      const snap = audioRef.current?.getSnapshot();
      if (snap && snap.activePageIndex !== pageIndex) {
        setPageIndex(snap.activePageIndex);
      }
    },
    [pageIndex]
  );

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    if (patch.flipSoundEnabled) {
      sfxRef.current?.unlock();
    }
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  // Bookmarking current page
  const currentPage = activePorbo
    ? (activePorbo.pages[pageIndex] ?? activePorbo.pages[0] ?? null)
    : null;
  const currentBookmarkId =
    activeStory && activePorbo
      ? `${activeStory.id}::${activePorbo.id}::${pageIndex}`
      : '';
  const isCurrentPageBookmarked = Boolean(
    currentBookmarkId && bookmarks.some((b) => b.id === currentBookmarkId)
  );

  const handleToggleBookmark = useCallback(() => {
    if (!activeStory || !activePorbo || !currentPage) return;
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.id === currentBookmarkId);
      let updated: BookmarkItem[];
      if (exists) {
        updated = prev.filter((b) => b.id !== currentBookmarkId);
        showToast('বুকমার্ক সরানো হয়েছে');
      } else {
        const excerpt = currentPage.segments[0]?.text ?? activePorbo.title;
        const item: BookmarkItem = {
          id: currentBookmarkId,
          storyId: activeStory.id,
          porboId: activePorbo.id,
          porboNumber: activePorbo.number,
          porboTitle: activePorbo.title,
          pageIndex,
          pageNumber: currentPage.pageNumber,
          excerpt,
          createdAt: Date.now(),
        };
        updated = [item, ...prev];
        showToast(
          `পর্ব ${toBengaliDigits(activePorbo.number)}, পৃষ্ঠা ${toBengaliDigits(currentPage.pageNumber)} বুকমার্ক করা হয়েছে`
        );
      }
      saveBookmarks(activeStory.id, updated);
      return updated;
    });
  }, [
    currentBookmarkId,
    currentPage,
    activePorbo,
    pageIndex,
    activeStory,
    showToast,
  ]);

  const handleRemoveBookmark = useCallback(
    (bookmarkId: string) => {
      if (!activeStory) return;
      setBookmarks((prev) => {
        const updated = prev.filter((b) => b.id !== bookmarkId);
        saveBookmarks(activeStory.id, updated);
        return updated;
      });
      showToast('বুকমার্ক মুছে ফেলা হয়েছে');
    },
    [activeStory, showToast]
  );

  const handleNextPorboClick = useCallback(() => {
    if (!activeStory || !activePorbo || !nextPorbo) return;
    persistProgress(
      activeStory.id,
      activePorbo.id,
      activePorbo.pages.length - 1,
      activePorbo.totalDurationSec,
      activePorbo.id
    );
    openPorboForStory(activeStory, nextPorbo.id, 0, 0, false);
    showToast(`পর্ব ${toBengaliDigits(nextPorbo.number)}: ${nextPorbo.title}`);
  }, [
    nextPorbo,
    activeStory,
    activePorbo,
    persistProgress,
    openPorboForStory,
    showToast,
  ]);

  const handleExitAdmin = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }
    setIsAdminRoute(false);
    setView('bookshelf');
    void refreshFirestoreCatalog({ clearPorboCache: true });
  }, [refreshFirestoreCatalog]);

  const handleOpenPublishedBookFromAdmin = useCallback(
    (bookId: string, porboId?: string) => {
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/');
      }
      setIsAdminRoute(false);
      porbosCacheRef.current.delete(bookId);
      const found = resolvedStories.find((s) => s.id === bookId);
      if (found) {
        setOpeningStory(found);
        void ensureStoryPorbosLoaded({ ...found, porbosLoaded: false, porbos: [] })
          .then((hydrated) => {
            setOpeningStory(null);
            const firstPorbo = hydrated.porbos[0];
            if (firstPorbo) {
              openPorboForStory(
                hydrated,
                porboId ?? firstPorbo.id,
                0,
                0,
                false
              );
            } else {
              setView('bookshelf');
            }
          })
          .catch(() => {
            setOpeningStory(null);
            setView('bookshelf');
          });
      } else {
        setView('bookshelf');
        void refreshFirestoreCatalog({ clearPorboCache: true });
      }
    },
    [
      resolvedStories,
      ensureStoryPorbosLoaded,
      openPorboForStory,
      refreshFirestoreCatalog,
    ]
  );

  const handleDevToolsChange = useCallback((isOpen: boolean) => {
    if (isOpen) {
      audioRef.current?.lockdownForProtection();
    } else {
      audioRef.current?.unlockFromProtection();
    }
  }, []);

  const { devToolsBlocked } = useContentProtection({
    enabled: !isAdminRoute,
    onDevToolsChange: handleDevToolsChange,
  });

  // Pause reader narration if navigated to /admin
  useEffect(() => {
    if (isAdminRoute) {
      audioRef.current?.pause();
    }
  }, [isAdminRoute]);

  // Dedicated full-page Super Admin Portal at `/admin` (never shown on public routes)
  if (isAdminRoute) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#150E09] text-sm text-[#E5B869]">
            সুপার অ্যাডমিন পোর্টাল লোড হচ্ছে...
          </div>
        }
      >
        <LazyAdminPortal
          onBackToSite={handleExitAdmin}
          onCatalogUpdated={() =>
            refreshFirestoreCatalog({ clearPorboCache: true })
          }
          onOpenPublishedBook={handleOpenPublishedBookFromAdmin}
        />
      </Suspense>
    );
  }

  return (
    <div
      className="protected-content-root"
      onCopy={(e) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
        }
      }}
      onCut={(e) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
        }
      }}
      onContextMenu={(e) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
        }
      }}
    >
      {view === 'bookshelf' || !activeStory || !activePorbo ? (
        <BookshelfHomeView
          stories={resolvedStories}
          isLoading={catalogLoading}
          allProgress={allProgress}
          myShelfIds={myShelfIds}
          onOpenStory={handleOpenStoryFromShelf}
          onToggleMyShelf={handleToggleMyShelf}
          onPrefetchStory={handlePrefetchStory}
          onSecretAdminTrigger={openSecretAdminStudio}
        />
      ) : (
        <div className="flex min-h-screen md:h-dvh md:overflow-hidden flex-col reader-desk-surface text-[var(--ink-primary)] transition-colors duration-300">
          {/* Minimal Archival Reader Top Header */}
          <header className="sticky top-0 z-30 shrink-0 border-b border-[var(--chrome-border)] bg-[var(--chrome-bg)] backdrop-blur-md">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-2 sm:px-6">
              {/* Left: Back to 3D Bookshelf */}
              <button
                type="button"
                onClick={handleBackToBookshelf}
                className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-bg)] px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>তাক-এ ফিরে যান</span>
              </button>

              {/* Center: Book & Current Porbo Title */}
              <div className="min-w-0 text-center">
                <p className="font-literary text-sm sm:text-base font-bold text-[var(--ink-primary)] truncate">
                  {activeStory.title}
                </p>
                <p className="hidden sm:block text-[11px] text-[var(--ink-muted)] truncate">
                  পর্ব {toBengaliDigits(activePorbo.number)}:{' '}
                  {activePorbo.title}
                </p>
              </div>

              {/* Right: Porbo Drawer, Bookmarks, Reader Settings */}
              <div className="relative flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setDrawerTab('porbos');
                    setDrawerOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-bg)] px-2.5 sm:px-3 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">সূচিপত্র ও পর্বসমূহ</span>
                  <span className="sm:hidden">পর্ব</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setDrawerTab('bookmarks');
                    setDrawerOpen(true);
                  }}
                  aria-label="বুকমার্ক তালিকা"
                  title="সংরক্ষিত বুকমার্ক"
                  className="hidden sm:inline-flex h-9 items-center gap-1 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-bg)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="tabular-nums">
                    {toBengaliDigits(bookmarks.length)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsOpen((o) => !o)}
                  aria-expanded={settingsOpen}
                  aria-label="পাঠের সেটিংস"
                  title="অক্ষর ও থিম সেটিংস"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-[4px] border px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    settingsOpen
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:border-[var(--accent)]'
                  }`}
                >
                  <SlidersHorizontal
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  />
                  <span className="hidden md:inline">সেটিংস</span>
                </button>

                {settingsOpen && (
                  <Suspense fallback={null}>
                    <LazyReaderSettingsPopover
                      isOpen={settingsOpen}
                      settings={settings}
                      onClose={() => setSettingsOpen(false)}
                      onUpdateSettings={updateSettings}
                    />
                  </Suspense>
                )}
              </div>
            </div>
          </header>

          {/* Main 3D Open-Book Reading Stage */}
          <main className="flex flex-1 min-h-0 flex-col items-center justify-center pt-4 pb-24 sm:pt-5 sm:pb-24 md:pt-2 md:pb-[78px]">
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-20 text-sm text-[var(--ink-muted)]">
                  বই খোলা হচ্ছে...
                </div>
              }
            >
              <LazyOpenBookReader
                story={activeStory}
                porbo={activePorbo}
                nextPorbo={nextPorbo}
                pageIndex={pageIndex}
                fontScale={settings.fontScale}
                activeSegmentId={audioState.activeSegmentId}
                activeSegmentProgress={audioState.activeSegmentProgress}
                isPlaying={audioState.isPlaying}
                isBookmarked={isCurrentPageBookmarked}
                autoAdvanceSeconds={autoAdvanceSeconds}
                onCancelAutoAdvance={() => setAutoAdvanceSeconds(null)}
                onGoToPage={handleGoToPage}
                onNextPorbo={handleNextPorboClick}
                onBackToShelf={handleBackToBookshelf}
                onSeekSegment={handleSeekSegment}
                onToggleBookmark={handleToggleBookmark}
                onOpenLightbox={(page) => setLightboxPage(page)}
                onSelectGlossary={(term, rect) =>
                  setGlossarySelection({ term, rect })
                }
              />
            </Suspense>
          </main>

          {/* Floating Bottom Audio Player Bar */}
          <Suspense fallback={null}>
            <LazyFloatingAudioBar
              porbo={activePorbo}
              audioState={audioState}
              settings={settings}
              onTogglePlay={() => {
                sfxRef.current?.unlock();
                setAutoAdvanceSeconds(null);
                audioRef.current?.togglePlay();
              }}
              onSkip={handleSkipAudio}
              onSeek={handleScrubAudio}
              onChangeRate={(rate) => updateSettings({ playbackRate: rate })}
              onChangeNeuralVoice={(neuralVoice) => {
                updateSettings({ neuralVoice });
                showToast(
                  neuralVoice === 'bn-IN-BashkarNeural'
                    ? 'গল্পকার: ভাস্কর - সাহিত্যিক পুরুষ কণ্ঠ চালু'
                    : 'গল্পকার: প্রদীপ - গভীর পুরুষ কণ্ঠ চালু'
                );
              }}
              onToggleAutoFlip={() =>
                updateSettings({ autoFlip: !settings.autoFlip })
              }
              onChangeVolume={(volume) => {
                sfxRef.current?.unlock();
                updateSettings({ volume });
              }}
            />
          </Suspense>
        </div>
      )}

      {/* Smooth 3D Book Zoom-Open Transition Overlay */}
      {openingStory && (
        <div
          aria-hidden="true"
          onContextMenu={(e) => e.preventDefault()}
          className="animate-cover-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#120B07]/85 backdrop-blur-sm select-none"
        >
          <div className="animate-cover-zoom-open relative aspect-[3/4] w-64 sm:w-72 overflow-hidden rounded-r-[6px] rounded-l-[2px] border border-[#E5B869]/40 shadow-2xl">
            <WoodcutPlateArt
              imageUrl={openingStory.coverImage}
              sceneId={openingStory.coverFallbackScene}
              alt=""
              showFrame={false}
              thumbnailWidth={480}
              priority
              className="h-full w-full"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#120C08]/95 via-[#120C08]/65 to-transparent p-5 text-[#FAF0DE]">
              <p className="text-xs text-[#E6B866]">{openingStory.author}</p>
              <p className="font-literary mt-0.5 text-xl font-bold">
                {openingStory.title}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Porbo & Bookmarks Slide-Over Drawer */}
      {drawerOpen && activeStory && activePorbo && (
        <Suspense fallback={null}>
          <LazyPorboDrawer
            isOpen={drawerOpen}
            initialTab={drawerTab}
            story={activeStory}
            activePorboId={activePorbo.id}
            progress={activeStoryProgress}
            bookmarks={bookmarks}
            onClose={() => setDrawerOpen(false)}
            onSelectPorbo={(pId, pIdx = 0) =>
              openPorboForStory(activeStory, pId, pIdx)
            }
            onRemoveBookmark={handleRemoveBookmark}
          />
        </Suspense>
      )}

      {/* High-Resolution Illustration Zoom Lightbox */}
      {lightboxPage && (
        <Suspense fallback={null}>
          <LazyIllustrationLightbox
            page={lightboxPage}
            onClose={() => setLightboxPage(null)}
          />
        </Suspense>
      )}

      {/* Regional Glossary Tooltip Popover */}
      {glossarySelection && (
        <Suspense fallback={null}>
          <LazyGlossaryPopover
            term={glossarySelection.term}
            anchorRect={glossarySelection.rect}
            onClose={() => setGlossarySelection(null)}
          />
        </Suspense>
      )}

      {/* Subtle Bengali Micro-Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-[4px] border border-[#E5B869]/30 bg-[#1B120C] px-4 py-2 text-xs font-medium text-[#FAF0DE] shadow-lg whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}

      {/* Full-Screen Security Shield if Browser Inspect / DevTools is Opened */}
      {devToolsBlocked && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="কনটেন্ট সুরক্ষা সতর্কতা"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0E0805]/95 p-6 backdrop-blur-md"
        >
          <div className="max-w-md rounded-[6px] border border-[#E5B869]/35 bg-[#1B120C] p-6 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#E5B869]/35 bg-[#2A1B12] text-[#E5B869]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="font-literary text-lg font-bold text-[#FAF0DE]">
              অডিও ও পাঠ্য সুরক্ষিত
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#D8C5A8]">
              অননুমোদিত ডাউনলোড ও কপি প্রতিরোধে ব্রাউজারের Inspect / Developer
              Tools চালু থাকা অবস্থায় অডিও এবং গল্পের পাঠ্য সাময়িকভাবে স্থগিত
              রাখা হয়েছে।
            </p>
            <p className="mt-3 text-xs text-[#E5B869]">
              অনুগ্রহ করে Inspect / DevTools বন্ধ করুন — পাতা স্বয়ংক্রিয়ভাবে
              আবার চালু হয়ে যাবে।
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
