import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  FileAudio,
  List,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AudioSyncController,
  type AudioSyncSnapshot,
} from './audio/AudioSyncController';
import { SoundEffectsEngine } from './audio/SoundEffectsEngine';
import { AdminCreatorStudio } from './components/AdminCreatorStudio';
import { AudioUploaderModal } from './components/AudioUploaderModal';
import { BookshelfHomeView } from './components/BookshelfHomeView';
import { FloatingAudioBar } from './components/FloatingAudioBar';
import { GlossaryPopover } from './components/GlossaryPopover';
import { IllustrationLightbox } from './components/IllustrationLightbox';
import { OpenBookReader } from './components/OpenBookReader';
import { PorboDrawer } from './components/PorboDrawer';
import { ReaderSettingsPopover } from './components/ReaderSettingsPopover';
import { WoodcutPlateArt } from './components/WoodcutPlateArt';
import { ALL_STORIES, PRIMARY_STORY } from './data/storyData';
import { fetchPublishedFirestoreStories } from './lib/storyRepository';
import type {
  BookPage,
  BookmarkItem,
  CustomPorboAudioOverride,
  GlossaryTerm,
  Porbo,
  ReaderSettings,
  ReadingProgress,
  Story,
} from './types/story';
import { toBengaliDigits } from './utils/bengali';
import {
  loadAllProgress,
  loadBookmarks,
  loadCustomAudioOverrides,
  loadMyShelfIds,
  loadSettings,
  saveBookmarks,
  saveCustomAudioOverrides,
  saveMyShelfIds,
  saveProgress,
  saveSettings,
} from './utils/storage';
import {
  applyCuesToPorbo,
  scalePorboTimingsToDuration,
} from './utils/subtitleParser';

type AppView = 'bookshelf' | 'reader';

const INITIAL_AUDIO_SNAPSHOT: AudioSyncSnapshot = {
  isPlaying: false,
  isBuffering: false,
  currentTime: 0,
  duration: PRIMARY_STORY.porbos[0].totalDurationSec,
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

function applyOverrideToPorbo(
  porbo: Porbo,
  override?: CustomPorboAudioOverride
): Porbo {
  if (!override) return porbo;
  if (override.cues && override.cues.length > 0) {
    return applyCuesToPorbo(
      porbo,
      override.cues,
      override.audioUrl,
      override.totalDurationSec
    );
  }
  if (override.totalDurationSec && override.totalDurationSec > 0) {
    return scalePorboTimingsToDuration(
      porbo,
      override.totalDurationSec,
      override.audioUrl
    );
  }
  return {
    ...porbo,
    audioUrl: override.audioUrl,
  };
}

export default function App() {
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

  const [customAudioOverrides, setCustomAudioOverrides] = useState<
    Record<string, CustomPorboAudioOverride>
  >(() => loadCustomAudioOverrides());

  const [firestoreStories, setFirestoreStories] = useState<Story[]>([]);
  const [creatorStudioOpen, setCreatorStudioOpen] = useState(false);

  const refreshFirestoreCatalog = useCallback(async () => {
    try {
      const live = await fetchPublishedFirestoreStories();
      setFirestoreStories(live);
    } catch (err) {
      // Graceful fallback to demo books if Firestore is unconfigured or offline
      console.warn('[Catalog] Using demo stories fallback:', err);
    }
  }, []);

  useEffect(() => {
    void refreshFirestoreCatalog();
  }, [refreshFirestoreCatalog]);

  const combinedBaseStories = useMemo<Story[]>(() => {
    if (firestoreStories.length === 0) return ALL_STORIES;
    const liveIds = new Set(firestoreStories.map((s) => s.id));
    return [
      ...firestoreStories,
      ...ALL_STORIES.filter((s) => !liveIds.has(s.id)),
    ];
  }, [firestoreStories]);

  const resolvedStories = useMemo<Story[]>(() => {
    const keys = Object.keys(customAudioOverrides);
    if (keys.length === 0) return combinedBaseStories;
    return combinedBaseStories.map((story) => {
      const hasAny = story.porbos.some((p) => Boolean(customAudioOverrides[p.id]));
      if (!hasAny) return story;
      return {
        ...story,
        porbos: story.porbos.map((p) =>
          applyOverrideToPorbo(p, customAudioOverrides[p.id])
        ),
      };
    });
  }, [combinedBaseStories, customAudioOverrides]);

  const [activeStoryId, setActiveStoryId] = useState<string>(PRIMARY_STORY.id);
  const activeStory = useMemo(
    () => resolvedStories.find((s) => s.id === activeStoryId) ?? resolvedStories[0],
    [resolvedStories, activeStoryId]
  );

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    loadBookmarks(PRIMARY_STORY.id)
  );
  const [activePorboId, setActivePorboId] = useState<string>(
    PRIMARY_STORY.porbos[0].id
  );
  const [pageIndex, setPageIndex] = useState<number>(0);

  const [audioState, setAudioState] = useState<AudioSyncSnapshot>(
    INITIAL_AUDIO_SNAPSHOT
  );

  // Smooth 3D zoom-open transition overlay when clicking a book on the shelf
  const [openingStory, setOpeningStory] = useState<Story | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'porbos' | 'bookmarks'>('porbos');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [uploaderOpen, setUploaderOpen] = useState(false);
  const [lightboxPage, setLightboxPage] = useState<BookPage | null>(null);
  const [glossarySelection, setGlossarySelection] = useState<{
    term: GlossaryTerm;
    rect: DOMRect;
  } | null>(null);
  const [autoAdvanceSeconds, setAutoAdvanceSeconds] = useState<number | null>(
    null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const activeStoryProgress = allProgress[activeStory.id] ?? null;

  const activePorboIndex = useMemo(() => {
    const idx = activeStory.porbos.findIndex((p) => p.id === activePorboId);
    return idx >= 0 ? idx : 0;
  }, [activeStory.porbos, activePorboId]);

  const activePorbo = activeStory.porbos[activePorboIndex];
  const nextPorbo =
    activePorboIndex < activeStory.porbos.length - 1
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
    setBookmarks(loadBookmarks(activeStory.id));
  }, [activeStory.id]);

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
          persistProgress(
            activeStoryRef.current.id,
            activePorboRef.current.id,
            newPageIndex,
            snap?.currentTime ?? 0
          );
        }
      },
      onPorboEnded: () => {
        const curStory = activeStoryRef.current;
        const curPorbo = activePorboRef.current;
        persistProgress(
          curStory.id,
          curPorbo.id,
          curPorbo.pages.length - 1,
          curPorbo.totalDurationSec,
          curPorbo.id
        );
        if (nextPorboRef.current) {
          setAutoAdvanceSeconds(5);
        }
      },
    });

    controller.setPlaybackRate(settingsRef.current.playbackRate);
    controller.setVolume(settingsRef.current.volume);
    controller.setNeuralVoice(settingsRef.current.neuralVoice);
    controller.setVoice(settingsRef.current.preferredVoiceURI);
    controller.loadPorbo(activePorboRef.current, 0);

    const unsubscribe = controller.subscribe((snap) => {
      setAudioState(snap);
      if (
        snap.isPlaying &&
        Math.abs(snap.currentTime - lastSavedAudioTsRef.current) >= 2.5
      ) {
        lastSavedAudioTsRef.current = snap.currentTime;
        persistProgress(
          activeStoryRef.current.id,
          activePorboRef.current.id,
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

      audioRef.current?.loadPorbo(targetPorbo, initialTime);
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
  const handleOpenStoryFromShelf = useCallback(
    (
      targetStory: Story,
      options?: { autoPlay?: boolean; resume?: boolean }
    ) => {
      sfxRef.current?.unlock();
      if (settings.flipSoundEnabled) {
        sfxRef.current?.playPageFlip(0.95);
      }

      const saved = options?.resume ? allProgress[targetStory.id] : null;
      const targetPorboId = saved?.porboId ?? targetStory.porbos[0].id;
      const targetPageIndex = saved?.pageIndex ?? 0;
      const targetAudioTime = saved?.audioTime;

      setOpeningStory(targetStory);
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }

      transitionTimerRef.current = window.setTimeout(() => {
        transitionTimerRef.current = null;
        setOpeningStory(null);
        openPorboForStory(
          targetStory,
          targetPorboId,
          targetPageIndex,
          targetAudioTime,
          Boolean(options?.autoPlay)
        );
      }, 480);
    },
    [allProgress, openPorboForStory, settings.flipSoundEnabled]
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
      if (nextPorbo) {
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
    if (snap) {
      persistProgress(activeStory.id, activePorbo.id, pageIndex, snap.currentTime);
    }
    setView('bookshelf');
  }, [activeStory.id, activePorbo.id, pageIndex, persistProgress]);

  const handleGoToPage = useCallback(
    (newPageIndex: number) => {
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
      activeStory.id,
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
    [activeStory.id, activePorbo.id, pageIndex, persistProgress]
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
  const currentPage = activePorbo.pages[pageIndex] ?? activePorbo.pages[0];
  const currentBookmarkId = `${activeStory.id}::${activePorbo.id}::${pageIndex}`;
  const isCurrentPageBookmarked = bookmarks.some(
    (b) => b.id === currentBookmarkId
  );

  const handleToggleBookmark = useCallback(() => {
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
    activeStory.id,
    showToast,
  ]);

  const handleRemoveBookmark = useCallback(
    (bookmarkId: string) => {
      setBookmarks((prev) => {
        const updated = prev.filter((b) => b.id !== bookmarkId);
        saveBookmarks(activeStory.id, updated);
        return updated;
      });
      showToast('বুকমার্ক মুছে ফেলা হয়েছে');
    },
    [activeStory.id, showToast]
  );

  const handleNextPorboClick = useCallback(() => {
    if (!nextPorbo) return;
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

  const handleSaveCustomAudio = useCallback(
    (override: CustomPorboAudioOverride, playImmediately: boolean) => {
      setCustomAudioOverrides((prev) => {
        const existing = prev[override.porboId];
        if (
          existing &&
          existing.isLocalBlob &&
          existing.audioUrl !== override.audioUrl
        ) {
          URL.revokeObjectURL(existing.audioUrl);
        }
        const next = { ...prev, [override.porboId]: override };
        saveCustomAudioOverrides(next);
        return next;
      });

      // Immediately apply to the target Porbo & load into AudioSyncController
      const baseStory =
        ALL_STORIES.find((s) => s.id === activeStory.id) ?? activeStory;
      const basePorbo =
        baseStory.porbos.find((p) => p.id === override.porboId) ?? activePorbo;
      const updatedPorbo = applyOverrideToPorbo(basePorbo, override);

      setAutoAdvanceSeconds(null);
      setActivePorboId(updatedPorbo.id);
      setPageIndex(0);
      audioRef.current?.loadPorbo(updatedPorbo, 0);

      showToast(
        `পর্ব ${toBengaliDigits(updatedPorbo.number)}-এ ফ্রি অডিও যুক্ত হয়েছে`
      );

      if (playImmediately) {
        sfxRef.current?.unlock();
        window.setTimeout(() => {
          audioRef.current?.play();
        }, 120);
      }
    },
    [activeStory, activePorbo, showToast]
  );

  const handleRemoveCustomAudio = useCallback(
    (porboId: string) => {
      setCustomAudioOverrides((prev) => {
        const existing = prev[porboId];
        if (existing?.isLocalBlob) {
          URL.revokeObjectURL(existing.audioUrl);
        }
        const next = { ...prev };
        delete next[porboId];
        saveCustomAudioOverrides(next);
        return next;
      });

      if (porboId === activePorbo.id) {
        const baseStory =
          ALL_STORIES.find((s) => s.id === activeStory.id) ?? activeStory;
        const basePorbo = baseStory.porbos.find((p) => p.id === porboId);
        if (basePorbo) {
          audioRef.current?.loadPorbo(basePorbo, 0);
          setPageIndex(0);
        }
      }
      showToast('কাস্টম অডিও সরানো হয়েছে — বাংলা ব্রাউজার ভয়েস চালু');
    },
    [activePorbo.id, activeStory, showToast]
  );

  const activeCustomOverride = customAudioOverrides[activePorbo.id];

  return (
    <>
      {view === 'bookshelf' ? (
        <BookshelfHomeView
          stories={resolvedStories}
          allProgress={allProgress}
          myShelfIds={myShelfIds}
          onOpenStory={handleOpenStoryFromShelf}
          onToggleMyShelf={handleToggleMyShelf}
          onOpenCreatorStudio={() => setCreatorStudioOpen(true)}
        />
      ) : (
        <div className="flex min-h-screen flex-col bg-[var(--desk-bg)] text-[var(--ink-primary)] transition-colors duration-300">
          {/* Minimal Archival Reader Top Header */}
          <header className="sticky top-0 z-30 border-b border-[var(--chrome-border)] bg-[var(--chrome-bg)] backdrop-blur-md">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-2.5 sm:px-6">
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

              {/* Right: Add Free Audio, Porbo Drawer, Bookmarks, Reader Settings */}
              <div className="relative flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setUploaderOpen(true);
                  }}
                  title="এই পর্বের জন্য ফ্রি MP3 ও .vtt টাইমস্ট্যাম্প যুক্ত করুন"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-[4px] border px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeCustomOverride
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                  }`}
                >
                  <FileAudio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden lg:inline">অডিও যুক্ত করুন</span>
                  <span className="lg:hidden">অডিও</span>
                </button>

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

                <ReaderSettingsPopover
                  isOpen={settingsOpen}
                  settings={settings}
                  onClose={() => setSettingsOpen(false)}
                  onUpdateSettings={updateSettings}
                />
              </div>
            </div>
          </header>

          {/* Main 3D Open-Book Reading Stage */}
          <main className="flex flex-1 flex-col items-center justify-center pt-5 pb-28 sm:pt-7 sm:pb-28">
            <OpenBookReader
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
          </main>

          {/* Floating Bottom Audio Player Bar */}
          <FloatingAudioBar
            porbo={activePorbo}
            audioState={audioState}
            settings={settings}
            customAudioLabel={activeCustomOverride?.audioLabel}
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
            onOpenAudioUploader={() => setUploaderOpen(true)}
            onToggleAutoFlip={() =>
              updateSettings({ autoFlip: !settings.autoFlip })
            }
            onChangeVolume={(volume) => {
              sfxRef.current?.unlock();
              updateSettings({ volume });
            }}
          />
        </div>
      )}

      {/* Smooth 3D Book Zoom-Open Transition Overlay */}
      {openingStory && (
        <div
          aria-hidden="true"
          className="animate-cover-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#120B07]/85 backdrop-blur-sm"
        >
          <div className="animate-cover-zoom-open relative aspect-[3/4] w-64 sm:w-72 overflow-hidden rounded-r-[6px] rounded-l-[2px] border border-[#E5B869]/40 shadow-2xl">
            <WoodcutPlateArt
              imageUrl={openingStory.coverImage}
              sceneId={openingStory.coverFallbackScene}
              alt=""
              showFrame={false}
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

      {/* Creator Free Audio Uploader Modal */}
      <AudioUploaderModal
        isOpen={uploaderOpen}
        story={activeStory}
        activePorboId={activePorbo.id}
        existingOverrides={customAudioOverrides}
        onClose={() => setUploaderOpen(false)}
        onSaveOverride={handleSaveCustomAudio}
        onRemoveOverride={handleRemoveCustomAudio}
      />

      {/* Porbo & Bookmarks Slide-Over Drawer */}
      <PorboDrawer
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

      {/* High-Resolution Illustration Zoom Lightbox */}
      <IllustrationLightbox
        page={lightboxPage}
        onClose={() => setLightboxPage(null)}
      />

      {/* Regional Glossary Tooltip Popover */}
      <GlossaryPopover
        term={glossarySelection?.term ?? null}
        anchorRect={glossarySelection?.rect ?? null}
        onClose={() => setGlossarySelection(null)}
      />

      {/* Admin Creator Studio (Firebase Auth + Firestore + Cloudinary One-Click Publisher) */}
      <AdminCreatorStudio
        isOpen={creatorStudioOpen}
        onClose={() => setCreatorStudioOpen(false)}
        onCatalogUpdated={refreshFirestoreCatalog}
        onOpenPublishedBook={(bookId, porboId) => {
          const found = resolvedStories.find((s) => s.id === bookId);
          if (found) {
            openPorboForStory(
              found,
              porboId ?? found.porbos[0].id,
              0,
              0,
              false
            );
          }
        }}
      />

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
    </>
  );
}
