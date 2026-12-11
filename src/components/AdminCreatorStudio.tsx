import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  BookPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDashed,
  Cloud,
  Edit3,
  ExternalLink,
  FileAudio,
  FileJson,
  FileText,
  Globe,
  HardDrive,
  ImagePlus,
  Loader2,
  Lock,
  LogOut,
  MessageSquarePlus,
  Mic,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserCircle2,
  Volume2,
  X,
} from 'lucide-react';
import { AdminStoryRequestsTab } from './AdminStoryRequestsTab';
import { SuperAdminProfileTab } from './SuperAdminProfileTab';
import {
  AdminJsonImportModal,
  AdminPageCitationsPanel,
  type ImportedPorboJsonPayload,
} from './AdminDalilTools';
import {
  AdminDesignedMobilePreviewModal,
  AdminDesignedPageEditor,
} from './AdminDesignedPageTools';
import {
  AdminPageBlocksEditor,
  AdminStructuredMobilePreviewModal,
  createDefaultPageBlock,
} from './AdminPageBlocksEditor';
import {
  CLOUD_NAME,
  UPLOAD_PRESET,
  clearStoredCloudinaryConfig,
  getActiveCloudinaryConfig,
  saveStoredCloudinaryConfig,
  testCloudinaryConnection,
  uploadAudioToCloudinary,
  uploadImageToCloudinary,
} from '../lib/cloudinary';
import {
  compressAudioFileToMp3IfNeeded,
  compressImageFileForUpload,
  encodeAudioBufferToMp3Blob,
  formatBytesToMb,
} from '../lib/mediaOptimizer';
import {
  autoRecordAndPublishPorbo,
  buildDeeVoxChunksFromPages,
  DEEVOX_MOODS,
  DEEVOX_VOICES,
  DEFAULT_DEEVOX_OPTIONS,
  resyncPorboWithDeeVox,
  type DeeVoxMood,
  type DeeVoxOptions,
  type DeeVoxProgress,
  type DeeVoxVoice,
} from '../lib/deevoxAutoRecorder';
import {
  signInAdminWithEmailPassword,
  signInAdminWithGoogle,
  signOutAdmin,
  subscribeToAuth,
  verifyAdminAccess,
} from '../lib/firebase';
import {
  buildSegmentsFromParagraphBlocks,
  deleteBookFromFirestore,
  deletePorboFromFirestore,
  fetchAdminBooksWithPorbos,
  publishPorboToFirestore,
  recalculatePageTimestampsForDuration,
  saveBookToFirestore,
  setBookPublishedStatus,
  splitBengaliTextIntoPages,
  type AdminBookRecord,
  type FirestorePorboDoc,
} from '../lib/storyRepository';
import {
  ADMIN_CATEGORY_OPTIONS,
  getAdminSampleReflectionTemplate,
  getCategoryLabel,
  KNOWLEDGE_DOMAINS,
  MUJIZA_SUBCATEGORIES,
  normalizeTimelineEraValue,
  SAHABA_SUBCATEGORIES,
  TIMELINE_ERAS,
} from '../data/storyData';
import {
  MUJIZA_CATEGORY_VALUE,
  SAHABA_CATEGORY_VALUE,
  type BookPage,
  type BookPageType,
  type KnowledgeDomain,
  type PageBlock,
  type PageDesignStyle,
  type PageVisualType,
  type PorboQuizQuestion,
  type SegmentCitation,
  type SentenceHighlightBox,
  type StoryCategory,
  type StorySubcategory,
  type TimelineEraId,
} from '../types/story';
import { formatBengaliTime, toBengaliDigits } from '../utils/bengali';

interface AdminCreatorStudioProps {
  onBackToSite: () => void;
  onCatalogUpdated: () => Promise<void> | void;
  onOpenPublishedBook?: (bookId: string, porboId?: string) => void;
}

type StudioTab = 'audio-manager' | 'text-builder' | 'requests' | 'profile';

const SPINE_SWATCHES = [
  '#4B2818',
  '#1F3D36',
  '#2E294E',
  '#5A1F2A',
  '#3A2B1F',
  '#274060',
];

const RIBBON_SWATCHES = [
  '#B5382B',
  '#D49B38',
  '#2B6E63',
  '#8C3B5B',
  '#C25A2C',
  '#4A6FA5',
];

function extractFriendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google লগইন পপআপ বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'এই ডোমেইনটি Firebase Auth Authorized Domains-এ যুক্ত করা নেই।';
  }
  if (raw.includes('permission-denied') || raw.includes('PERMISSION_DENIED')) {
    return 'Firestore লেখার অনুমতি নেই। অনুগ্রহ করে নিশ্চিত করুন যে আপনার সুপার অ্যাডমিন ইমেইল দিয়ে লগইন করা আছে এবং Firestore Rules কনফিগার করা আছে।';
  }
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // ignore JSON parse failure
    }
  }
  return raw || 'একটি অপ্রত্যাশিত ত্রুটি ঘটেছে।';
}

/**
 * Measures audio duration cleanly using an in-memory HTMLAudioElement when Cloudinary omits duration.
 */
function measureLocalAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();
    const cleanup = () => {
      audio.src = '';
      URL.revokeObjectURL(objectUrl);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const dur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? Number(audio.duration.toFixed(2))
          : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = objectUrl;
  });
}

function porboToRawText(porbo: FirestorePorboDoc): string {
  return porbo.pages
    .map((pg) => pg.segments.map((s) => s.text.trim()).filter(Boolean).join(' '))
    .filter(Boolean)
    .join('\n\n---\n\n');
}

export function AdminCreatorStudio({
  onBackToSite,
  onCatalogUpdated,
  onOpenPublishedBook,
}: AdminCreatorStudioProps) {
  // Auth state (verified strictly via Firebase Auth + Firestore Security Rules)
  const [user, setUser] = useState<User | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [profileRevision, setProfileRevision] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  // Studio navigation & data
  const [activeTab, setActiveTab] = useState<StudioTab>('audio-manager');
  const [books, setBooks] = useState<AdminBookRecord[]>([]);
  const [bookStatusFilter, setBookStatusFilter] = useState<
    'all' | 'draft' | 'published'
  >('all');
  const [togglingPublishId, setTogglingPublishId] = useState<string | null>(
    null
  );
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [selectedBookId, setSelectedBookId] = useState<string>('');
  const [banner, setBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Shared DeeVox narrator preferences
  const [deevoxOptions, setDeevoxOptions] = useState<DeeVoxOptions>(
    DEFAULT_DEEVOX_OPTIONS
  );

  // Book Create/Edit inline modal drawer
  const [bookFormOpen, setBookFormOpen] = useState(false);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bookTitle, setBookTitle] = useState('');
  const [bookSubtitle, setBookSubtitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookCategory, setBookCategory] = useState<StoryCategory>('অ্যাডভেঞ্চার');
  const [bookSubcategory, setBookSubcategory] = useState<
    StorySubcategory | ''
  >('');
  const [bookTimelineEra, setBookTimelineEra] = useState<TimelineEraId | ''>(
    ''
  );
  const [bookKnowledgeDomain, setBookKnowledgeDomain] = useState<
    KnowledgeDomain | ''
  >('');
  const [bookSeriesName, setBookSeriesName] = useState('');
  const [bookSourceRefBn, setBookSourceRefBn] = useState('');
  const [bookConnectedBookIds, setBookConnectedBookIds] = useState<string[]>(
    []
  );
  const [bookDescription, setBookDescription] = useState('');
  const [bookCoverUrl, setBookCoverUrl] = useState('');
  const [bookSpineColor, setBookSpineColor] = useState(SPINE_SWATCHES[0]);
  const [bookRibbonColor, setBookRibbonColor] = useState(RIBBON_SWATCHES[0]);
  const [bookCoverUploadPct, setBookCoverUploadPct] = useState<number | null>(
    null
  );
  const [savingBook, setSavingBook] = useState(false);

  // Inline delete confirmations (never use window.confirm)
  const [confirmDeleteBookId, setConfirmDeleteBookId] = useState<string | null>(
    null
  );
  const [confirmDeletePorboId, setConfirmDeletePorboId] = useState<
    string | null
  >(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Per-Porbo manual audio upload & drag-drop state
  const [dragOverPorboId, setDragOverPorboId] = useState<string | null>(null);
  const [porboUploadProgress, setPorboUploadProgress] = useState<
    Record<string, { percent: number; stageBn: string }>
  >({});

  // Single Porbo DeeVox auto-record state
  const [recordingPorboId, setRecordingPorboId] = useState<string | null>(null);
  const [recordingProgress, setRecordingProgress] =
    useState<DeeVoxProgress | null>(null);
  const singleAbortRef = useRef<AbortController | null>(null);

  // Batch Auto-Record state
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchStatus, setBatchStatus] = useState<{
    currentIndex: number;
    totalCount: number;
    currentPorboTitle: string;
    porboProgress: DeeVoxProgress | null;
  } | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);

  // 1-Click WAV -> 64kbps MP3 converter state
  const [convertingWav, setConvertingWav] = useState(false);
  const [wavConvertStatus, setWavConvertStatus] = useState<{
    currentIndex: number;
    totalCount: number;
    currentTitle: string;
    stageBn: string;
    percent: number;
  } | null>(null);
  const wavConvertAbortRef = useRef<AbortController | null>(null);

  // Collapsible Cloudinary storage switcher state
  const [cloudinaryPanelOpen, setCloudinaryPanelOpen] = useState(false);
  const [activeCloudCfg, setActiveCloudCfg] = useState(() =>
    getActiveCloudinaryConfig()
  );
  const [cloudNameInput, setCloudNameInput] = useState(
    () => getActiveCloudinaryConfig().cloudName
  );
  const [uploadPresetInput, setUploadPresetInput] = useState(
    () => getActiveCloudinaryConfig().uploadPreset
  );
  const [cloudinaryTesting, setCloudinaryTesting] = useState(false);
  const [cloudinaryStatusMsg, setCloudinaryStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Tab 2: Text Builder state
  const [builderBookId, setBuilderBookId] = useState<string>('');
  const [builderEditingPorboId, setBuilderEditingPorboId] = useState<
    string | null
  >(null);
  const [builderPorboNumber, setBuilderPorboNumber] = useState<number>(1);
  const [builderPorboTitle, setBuilderPorboTitle] = useState<string>('');
  const [builderPorboSubtitle, setBuilderPorboSubtitle] = useState<string>('');
  const [builderPorboSummary, setBuilderPorboSummary] = useState<string>('');
  const [builderRawText, setBuilderRawText] = useState<string>('');
  const [builderTakeawayBn, setBuilderTakeawayBn] = useState<string>('');
  const [builderQuiz, setBuilderQuiz] = useState<PorboQuizQuestion[]>([]);
  const [builderReflectionOpen, setBuilderReflectionOpen] =
    useState<boolean>(false);
  const [builderHadInitialReflection, setBuilderHadInitialReflection] =
    useState<{ takeaway: boolean; quiz: boolean }>({
      takeaway: false,
      quiz: false,
    });
  const [builderPageImages, setBuilderPageImages] = useState<
    Record<number, string>
  >({});
  const [builderPageTypes, setBuilderPageTypes] = useState<
    Record<number, BookPageType>
  >({});
  const [builderPageDesignStyles, setBuilderPageDesignStyles] = useState<
    Record<number, PageDesignStyle>
  >({});
  const [builderPageVisualTypes, setBuilderPageVisualTypes] = useState<
    Record<number, PageVisualType>
  >({});
  const [builderPageBlocks, setBuilderPageBlocks] = useState<
    Record<number, PageBlock[]>
  >({});
  const [builderDesignedImages, setBuilderDesignedImages] = useState<
    Record<number, string>
  >({});
  const [builderDesignedDimensions, setBuilderDesignedDimensions] = useState<
    Record<number, { width: number; height: number }>
  >({});
  const [builderPageSources, setBuilderPageSources] = useState<
    Record<number, string>
  >({});
  const [builderSentenceBoxes, setBuilderSentenceBoxes] = useState<
    Record<string, SentenceHighlightBox | null>
  >({});
  const [builderMobilePreviewPageIdx, setBuilderMobilePreviewPageIdx] =
    useState<number | null>(null);
  const [builderSegmentCitations, setBuilderSegmentCitations] = useState<
    Record<string, SegmentCitation[]>
  >({});
  const [builderStructuredPages, setBuilderStructuredPages] = useState<
    BookPage[] | null
  >(null);
  const [jsonImportOpen, setJsonImportOpen] = useState<boolean>(false);
  const [builderPageUploading, setBuilderPageUploading] = useState<
    number | null
  >(null);
  const [builderDesignedUploading, setBuilderDesignedUploading] = useState<
    number | null
  >(null);
  const [builderBlockImgUploading, setBuilderBlockImgUploading] = useState<
    string | null
  >(null);
  const [builderAutoRecord, setBuilderAutoRecord] = useState<boolean>(true);
  const [builderManualFile, setBuilderManualFile] = useState<File | null>(null);
  const [builderExistingAudioUrl, setBuilderExistingAudioUrl] =
    useState<string>('');
  const [builderExistingDuration, setBuilderExistingDuration] =
    useState<number>(0);
  const [builderPublishing, setBuilderPublishing] = useState<boolean>(false);
  const [builderProgress, setBuilderProgress] = useState<DeeVoxProgress | null>(
    null
  );
  const builderAbortRef = useRef<AbortController | null>(null);

  // Subscribe to Firebase Auth and verify admin privileges via Firestore Security Rules
  useEffect(() => {
    let active = true;
    const unsub = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setAuthorized(false);
        setAuthReady(true);
        return;
      }
      setAuthReady(false);
      void verifyAdminAccess(nextUser)
        .then((isAllowed) => {
          if (!active) return;
          setAuthorized(isAllowed);
          setAuthReady(true);
        })
        .catch(() => {
          if (!active) return;
          setAuthorized(false);
          setAuthReady(true);
        });
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Load Firestore books & porbos once authorized
  const loadBooks = useCallback(async () => {
    setLoadingBooks(true);
    try {
      const list = await fetchAdminBooksWithPorbos();
      setBooks(list);
      setSelectedBookId((prev) => {
        if (prev && list.some((b) => b.id === prev)) return prev;
        return list[0]?.id ?? '';
      });
      setBuilderBookId((prev) => {
        if (prev && list.some((b) => b.id === prev)) return prev;
        return list[0]?.id ?? '';
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      setLoadingBooks(false);
    }
  }, []);

  useEffect(() => {
    if (authorized) {
      void loadBooks();
    }
  }, [authorized, loadBooks]);

  // Abort any ongoing DeeVox / WAV conversion requests on unmount
  useEffect(() => {
    return () => {
      singleAbortRef.current?.abort();
      batchAbortRef.current?.abort();
      builderAbortRef.current?.abort();
      wavConvertAbortRef.current?.abort();
    };
  }, []);

  const draftBooksCount = useMemo(
    () => books.filter((b) => !b.published).length,
    [books]
  );

  const publishedBooksCount = useMemo(
    () => books.filter((b) => b.published).length,
    [books]
  );

  const filteredBooks = useMemo(() => {
    if (bookStatusFilter === 'draft') {
      return books.filter((b) => !b.published);
    }
    if (bookStatusFilter === 'published') {
      return books.filter((b) => b.published);
    }
    return books;
  }, [books, bookStatusFilter]);

  const selectedBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) ?? books[0] ?? null,
    [books, selectedBookId]
  );

  const missingAudioPorbos = useMemo(() => {
    if (!selectedBook) return [];
    return selectedBook.porbos.filter((p) => !p.audioUrl?.trim());
  }, [selectedBook]);

  const wavPorbos = useMemo(() => {
    if (!selectedBook) return [];
    return selectedBook.porbos.filter((p) =>
      /\.wav(\?.*)?$/i.test(p.audioUrl?.trim() ?? '')
    );
  }, [selectedBook]);

  // Live page preview in Text Builder
  const builderPreviewPages = useMemo<BookPage[]>(() => {
    const base =
      builderStructuredPages ??
      splitBengaliTextIntoPages(builderRawText, builderPorboNumber, 4);
    return base.map((pg, idx) => {
      const customImg = builderPageImages[idx];
      const resolvedPageType: BookPageType =
        builderPageTypes[idx] ?? pg.pageType ?? 'normal';
      const resolvedDesignedImage =
        builderDesignedImages[idx] ??
        pg.designedImageUrl ??
        (resolvedPageType === 'designed' ? pg.illustration.imageUrl : undefined);
      const resolvedSourceLine =
        builderPageSources[idx] !== undefined
          ? builderPageSources[idx].trim()
          : (pg.sourceLine?.trim() ?? '');
      const resolvedBlocks =
        resolvedPageType === 'structured'
          ? (builderPageBlocks[idx] ?? pg.blocks ?? [])
          : undefined;
      const resolvedDesignStyle: PageDesignStyle | undefined =
        resolvedPageType === 'structured'
          ? (builderPageDesignStyles[idx] ?? pg.designStyle)
          : undefined;
      const resolvedVisualType: PageVisualType | undefined =
        resolvedPageType === 'structured'
          ? (builderPageVisualTypes[idx] ?? pg.visualType)
          : undefined;
      const baseSegments =
        resolvedPageType === 'structured'
          ? buildSegmentsFromParagraphBlocks(
              resolvedBlocks ?? [],
              pg.id,
              pg.segments
            )
          : pg.segments;

      const nextSegments = baseSegments.map((seg, sIdx) => {
        const key = `${idx}:${sIdx}`;
        const boxOverride = builderSentenceBoxes[key];
        const resolvedBox =
          boxOverride !== undefined ? boxOverride : (seg.box ?? null);
        const rawList = builderSegmentCitations[key];
        const validCitations = rawList
          ? rawList
              .filter(
                (c) =>
                  c.referenceBn.trim().length > 0 ||
                  c.explanationBn.trim().length > 0
              )
              .map((c, cIdx) => ({
                ...c,
                markerBn: c.markerBn.trim() || toBengaliDigits(cIdx + 1),
                referenceBn: c.referenceBn.trim() || 'সূত্র',
                explanationBn: c.explanationBn.trim(),
                ...(c.arabicText?.trim()
                  ? { arabicText: c.arabicText.trim() }
                  : { arabicText: undefined }),
              }))
          : null;

        const {
          citations: _dropCit,
          box: _dropBox,
          ...restSeg
        } = seg;

        return {
          ...restSeg,
          ...(resolvedPageType === 'designed' && resolvedBox
            ? { box: resolvedBox }
            : {}),
          ...(validCitations && validCitations.length > 0
            ? { citations: validCitations }
            : {}),
        };
      });
      const {
        pageType: _dropPageType,
        designStyle: _dropDesignStyle,
        visualType: _dropVisualType,
        designedImageUrl: _dropDesignedUrl,
        sourceLine: _dropSourceLine,
        blocks: _dropBlocks,
        ...restPg
      } = pg;
      return {
        ...restPg,
        ...(resolvedSourceLine ? { sourceLine: resolvedSourceLine } : {}),
        ...(resolvedPageType === 'designed'
          ? {
              pageType: 'designed' as const,
              ...(resolvedDesignedImage
                ? { designedImageUrl: resolvedDesignedImage }
                : {}),
            }
          : resolvedPageType === 'structured'
            ? {
                pageType: 'structured' as const,
                ...(resolvedDesignStyle
                  ? { designStyle: resolvedDesignStyle }
                  : {}),
                ...(resolvedVisualType ? { visualType: resolvedVisualType } : {}),
                blocks: resolvedBlocks ?? [],
              }
            : {}),
        illustration: customImg
          ? {
              ...pg.illustration,
              imageUrl: customImg,
            }
          : pg.illustration,
        segments: nextSegments,
      };
    });
  }, [
    builderStructuredPages,
    builderRawText,
    builderPorboNumber,
    builderPageImages,
    builderPageTypes,
    builderPageDesignStyles,
    builderPageVisualTypes,
    builderPageBlocks,
    builderDesignedImages,
    builderPageSources,
    builderSentenceBoxes,
    builderSegmentCitations,
  ]);

  const builderChunkCount = useMemo(() => {
    if (builderPreviewPages.length === 0) return 0;
    return buildDeeVoxChunksFromPages(builderPreviewPages, 760).length;
  }, [builderPreviewPages]);

  const isAnyAudioJobRunning =
    batchRunning ||
    convertingWav ||
    recordingPorboId !== null ||
    builderPublishing;

  // --- Auth handlers ---
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInAdminWithGoogle();
    } catch (err) {
      setAuthError(extractFriendlyError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || !passwordInput) {
      setAuthError('ইমেইল এবং পাসওয়ার্ড দিন।');
      return;
    }
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInAdminWithEmailPassword(emailInput, passwordInput);
    } catch (err) {
      setAuthError(extractFriendlyError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    await signOutAdmin();
    setBooks([]);
  };

  // --- Book Create / Edit / Delete ---
  const openNewBookForm = () => {
    setEditingBookId(null);
    setBookTitle('');
    setBookSubtitle('');
    setBookAuthor('');
    setBookCategory('অ্যাডভেঞ্চার');
    setBookSubcategory('');
    setBookTimelineEra('');
    setBookKnowledgeDomain('');
    setBookSeriesName('');
    setBookSourceRefBn('');
    setBookConnectedBookIds([]);
    setBookDescription('');
    setBookCoverUrl('');
    setBookSpineColor(SPINE_SWATCHES[0]);
    setBookRibbonColor(RIBBON_SWATCHES[0]);
    setBookCoverUploadPct(null);
    setBookFormOpen(true);
  };

  const openEditBookForm = (book: AdminBookRecord) => {
    setEditingBookId(book.id);
    setBookTitle(book.title);
    setBookSubtitle(book.subtitle);
    setBookAuthor(book.author);
    setBookCategory(book.category);
    setBookSubcategory(
      book.category === SAHABA_CATEGORY_VALUE ||
        book.category === MUJIZA_CATEGORY_VALUE
        ? (book.subcategory ?? '')
        : ''
    );
    setBookTimelineEra(normalizeTimelineEraValue(book.timelineEra) ?? '');
    setBookKnowledgeDomain(book.knowledgeDomain ?? '');
    setBookSeriesName(book.seriesName ?? '');
    setBookSourceRefBn(book.sourceRefBn ?? '');
    setBookConnectedBookIds(book.connectedBookIds ?? []);
    setBookDescription(book.description);
    setBookCoverUrl(book.coverUrl);
    setBookSpineColor(book.spineColor || SPINE_SWATCHES[0]);
    setBookRibbonColor(book.ribbonColor || RIBBON_SWATCHES[0]);
    setBookCoverUploadPct(null);
    setBookFormOpen(true);
  };

  const handleBookCoverUpload = async (file: File | undefined) => {
    if (!file) return;
    setBookCoverUploadPct(5);
    try {
      const optimizedFile = await compressImageFileForUpload(file);
      const res = await uploadImageToCloudinary(optimizedFile, {
        folder: 'puthighor/covers',
        onProgress: (pct) => setBookCoverUploadPct(pct),
      });
      setBookCoverUrl(res.secureUrl);
      const savedNote =
        optimizedFile.size < file.size
          ? ` (${formatBytesToMb(file.size)} → ${formatBytesToMb(optimizedFile.size)} অপটিমাইজড)`
          : '';
      setBanner({
        type: 'success',
        text: `বইয়ের কভার ছবি Cloudinary-তে আপলোড হয়েছে${savedNote}।`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      setBookCoverUploadPct(null);
    }
  };

  const handleSaveBook = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !authorized) return;
    if (!bookTitle.trim() || !bookAuthor.trim()) {
      setBanner({
        type: 'error',
        text: 'বইয়ের শিরোনাম এবং লেখকের নাম আবশ্যক।',
      });
      return;
    }
    if (bookCategory === SAHABA_CATEGORY_VALUE && !bookSubcategory) {
      setBanner({
        type: 'error',
        text: 'সাহাবিদের স্মৃতিকথা বিভাগের জন্য একটি সাব-ক্যাটাগরি নির্বাচন করুন।',
      });
      return;
    }
    if (bookCategory === MUJIZA_CATEGORY_VALUE && !bookSubcategory) {
      setBanner({
        type: 'error',
        text: 'রাসুলুল্লাহ ﷺ-এর মুজিযা বিভাগের জন্য একটি সাব-ক্যাটাগরি নির্বাচন করুন।',
      });
      return;
    }

    setSavingBook(true);
    setBanner(null);
    try {
      const existing = editingBookId
        ? books.find((b) => b.id === editingBookId)
        : undefined;
      const isEditing = Boolean(editingBookId);
      const needsSubcategory =
        bookCategory === SAHABA_CATEGORY_VALUE ||
        bookCategory === MUJIZA_CATEGORY_VALUE;
      const savedId = await saveBookToFirestore(
        {
          id: editingBookId ?? undefined,
          title: bookTitle,
          subtitle: bookSubtitle,
          author: bookAuthor,
          category: bookCategory,
          subcategory:
            needsSubcategory && bookSubcategory
              ? bookSubcategory
              : undefined,
          timelineEra: bookTimelineEra || undefined,
          knowledgeDomain: bookKnowledgeDomain || undefined,
          seriesName: bookSeriesName.trim() || undefined,
          sourceRefBn: bookSourceRefBn.trim() || undefined,
          connectedBookIds:
            bookConnectedBookIds.length > 0 ? bookConnectedBookIds : undefined,
          description: bookDescription,
          coverUrl: bookCoverUrl,
          spineColor: bookSpineColor,
          ribbonColor: bookRibbonColor,
          // New books always start in Draft (never published automatically); edits keep current status
          published: isEditing ? (existing?.published ?? false) : false,
          existingTotalPorbos: existing?.porbos.length ?? 0,
        },
        user
      );

      await loadBooks();
      setSelectedBookId(savedId);
      setBuilderBookId(savedId);
      if (!isEditing && bookStatusFilter === 'published') {
        setBookStatusFilter('draft');
      }
      setBookFormOpen(false);
      await onCatalogUpdated();
      setBanner({
        type: 'success',
        text: isEditing
          ? 'বইয়ের তথ্য আপডেট হয়েছে।'
          : 'নতুন বইটি ড্রাফট হিসেবে সংরক্ষিত হয়েছে! পর্ব ও অডিও যুক্ত করার পর ড্রাফট থেকে পাবলিশ করুন।',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      setSavingBook(false);
    }
  };

  const handleToggleBookPublished = async (
    book: AdminBookRecord,
    nextPublished: boolean
  ) => {
    if (!authorized || togglingPublishId) return;
    setTogglingPublishId(book.id);
    setBanner(null);
    try {
      await setBookPublishedStatus(book.id, nextPublished);
      await loadBooks();
      await onCatalogUpdated();
      setBanner({
        type: 'success',
        text: nextPublished
          ? `“${book.title}” সফলভাবে পাবলিশ হয়েছে — এখন মূল ওয়েবসাইটে দেখা যাবে!`
          : `“${book.title}” ড্রাফটে ফিরিয়ে নেওয়া হয়েছে — এটি আর পাবলিক ওয়েবসাইটে দেখা যাবে না।`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      setTogglingPublishId(null);
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    if (!authorized) return;
    setDeletingBusy(true);
    setBanner(null);
    try {
      await deleteBookFromFirestore(bookId);
      setConfirmDeleteBookId(null);
      await loadBooks();
      await onCatalogUpdated();
      setBanner({
        type: 'success',
        text: 'বই এবং এর সমস্ত পর্ব মুছে ফেলা হয়েছে।',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      setDeletingBusy(false);
    }
  };

  // --- Porbo 1-Click Manual Audio Upload (Drag & Drop or Picker) ---
  const handleManualAudioForPorbo = async (
    book: AdminBookRecord,
    porbo: FirestorePorboDoc,
    file: File
  ) => {
    if (!user || !authorized) return;
    const lowerName = file.name.toLowerCase();
    const isValidAudio =
      file.type.startsWith('audio/') ||
      file.type === 'video/mp4' ||
      /\.(mp3|wav|m4a|ogg|aac|flac|webm)$/.test(lowerName);
    if (!isValidAudio) {
      setBanner({
        type: 'error',
        text: 'দয়া করে বৈধ অডিও ফাইল (.mp3, .wav, .m4a) নির্বাচন করুন।',
      });
      return;
    }

    setBanner(null);
    setPorboUploadProgress((prev) => ({
      ...prev,
      [porbo.id]: {
        percent: 5,
        stageBn: 'অডিও MP3-তে অপটিমাইজ হচ্ছে (৬৪ kbps)...',
      },
    }));

    try {
      const optimizedFile = await compressAudioFileToMp3IfNeeded(file, 64);

      setPorboUploadProgress((prev) => ({
        ...prev,
        [porbo.id]: {
          percent: 12,
          stageBn: 'Cloudinary-তে অডিও আপলোড হচ্ছে...',
        },
      }));

      const [uploaded, measuredLocalDuration] = await Promise.all([
        uploadAudioToCloudinary(optimizedFile, {
          folder: 'puthighor/audio',
          fileName: optimizedFile.name,
          onProgress: (pct) => {
            setPorboUploadProgress((prev) => ({
              ...prev,
              [porbo.id]: {
                percent: Math.min(88, Math.max(12, Math.round(pct * 0.88))),
                stageBn: `Cloudinary আপলোড হচ্ছে (${toBengaliDigits(pct)}%)...`,
              },
            }));
          },
        }),
        measureLocalAudioDuration(optimizedFile),
      ]);

      const finalDuration =
        uploaded.duration > 0 ? uploaded.duration : measuredLocalDuration;

      setPorboUploadProgress((prev) => ({
        ...prev,
        [porbo.id]: {
          percent: 94,
          stageBn: 'টাইমস্ট্যাম্প সিঙ্ক ও Firestore-এ সেভ হচ্ছে...',
        },
      }));

      const syncedPages =
        finalDuration > 0
          ? recalculatePageTimestampsForDuration(porbo.pages, finalDuration)
          : porbo.pages;

      await publishPorboToFirestore(
        book.id,
        {
          id: porbo.id,
          porboNumber: porbo.porboNumber,
          title: porbo.title,
          subtitle: porbo.subtitle,
          summary: porbo.summary,
          audioUrl: uploaded.secureUrl,
          audioDuration: finalDuration,
          pages: syncedPages,
          published: porbo.published,
        },
        book.porbos.length,
        user
      );

      await loadBooks();
      await onCatalogUpdated();
      const sizeSavedNote =
        optimizedFile.size < file.size
          ? ` (${formatBytesToMb(file.size)} → ${formatBytesToMb(optimizedFile.size)} MP3)`
          : '';
      setBanner({
        type: 'success',
        text: `পর্ব ${toBengaliDigits(porbo.porboNumber)} (${porbo.title})-এ অডিও সফলভাবে যুক্ত ও সিঙ্ক হয়েছে${sizeSavedNote}!`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      setPorboUploadProgress((prev) => {
        const next = { ...prev };
        delete next[porbo.id];
        return next;
      });
    }
  };

  const handlePorboDrop = (
    e: DragEvent<HTMLDivElement>,
    book: AdminBookRecord,
    porbo: FirestorePorboDoc
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverPorboId(null);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleManualAudioForPorbo(book, porbo, file);
    }
  };

  // --- Porbo 1-Click DeeVox Auto-Record ---
  const handleAutoRecordSinglePorbo = async (
    book: AdminBookRecord,
    porbo: FirestorePorboDoc
  ) => {
    if (!user || !authorized || isAnyAudioJobRunning) return;

    const controller = new AbortController();
    singleAbortRef.current = controller;
    setRecordingPorboId(porbo.id);
    setRecordingProgress({
      currentChunk: 0,
      totalChunks: 1,
      percent: 4,
      stageBn: 'DeeVox অটো-রেকর্ডিং শুরু হচ্ছে...',
    });
    setBanner(null);

    try {
      await autoRecordAndPublishPorbo({
        bookId: book.id,
        porbo: {
          id: porbo.id,
          porboNumber: porbo.porboNumber,
          title: porbo.title,
          subtitle: porbo.subtitle,
          summary: porbo.summary,
          pages: porbo.pages,
          published: porbo.published,
        },
        newTotalPorbos: book.porbos.length,
        user,
        options: deevoxOptions,
        onProgress: (prog) => setRecordingProgress(prog),
        signal: controller.signal,
      });

      await loadBooks();
      await onCatalogUpdated();
      setBanner({
        type: 'success',
        text: `পর্ব ${toBengaliDigits(porbo.porboNumber)} (${porbo.title})-এর DeeVox অডিও রেকর্ড, আপলোড এবং সিঙ্ক সম্পন্ন হয়েছে!`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      singleAbortRef.current = null;
      setRecordingPorboId(null);
      setRecordingProgress(null);
    }
  };

  // --- Porbo 1-Click "Sync ঠিক করুন" (Regenerate exact sentenceTimings via DeeVox without touching text/pages/illustrations) ---
  const handleResyncSinglePorbo = async (
    book: AdminBookRecord,
    porbo: FirestorePorboDoc
  ) => {
    if (!user || !authorized || isAnyAudioJobRunning) return;

    const controller = new AbortController();
    singleAbortRef.current = controller;
    setRecordingPorboId(porbo.id);
    setRecordingProgress({
      currentChunk: 0,
      totalChunks: 1,
      percent: 4,
      stageBn: 'প্রকৃত বাক্য-সিঙ্ক (Sync) পুনর্গঠন শুরু হচ্ছে...',
    });
    setBanner(null);

    try {
      const res = await resyncPorboWithDeeVox({
        bookId: book.id,
        porbo: {
          id: porbo.id,
          porboNumber: porbo.porboNumber,
          title: porbo.title,
          subtitle: porbo.subtitle,
          summary: porbo.summary,
          pages: porbo.pages,
          published: porbo.published,
          deevoxSettings: porbo.deevoxSettings,
        },
        totalPorbos: book.porbos.length,
        user,
        fallbackOptions: deevoxOptions,
        onProgress: (prog) => setRecordingProgress(prog),
        signal: controller.signal,
      });

      await loadBooks();
      await onCatalogUpdated();
      setBanner({
        type: 'success',
        text: `পর্ব ${toBengaliDigits(porbo.porboNumber)} (${porbo.title})-এর Sync ঠিক হয়েছে! মোট ${toBengaliDigits(res.sentenceTimings.length)}টি বাক্যের প্রকৃত টাইমস্ট্যাম্প সংরক্ষিত হয়েছে।`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      singleAbortRef.current = null;
      setRecordingPorboId(null);
      setRecordingProgress(null);
    }
  };

  // --- Batch Auto-Record ALL Missing Porbos in Selected Book ---
  const handleBatchAutoRecordMissing = async () => {
    if (!user || !authorized || !selectedBook || isAnyAudioJobRunning) return;
    const targets = selectedBook.porbos.filter((p) => !p.audioUrl?.trim());
    if (targets.length === 0) {
      setBanner({
        type: 'info',
        text: 'এই বইয়ের প্রতিটি পর্বেই আগে থেকেই অডিও যুক্ত আছে।',
      });
      return;
    }

    const controller = new AbortController();
    batchAbortRef.current = controller;
    setBatchRunning(true);
    setBanner(null);

    let completedCount = 0;
    try {
      for (let i = 0; i < targets.length; i++) {
        if (controller.signal.aborted) {
          throw new Error('ব্যাচ অটো-রেকর্ডিং বাতিল করা হয়েছে।');
        }
        const porbo = targets[i];
        setBatchStatus({
          currentIndex: i + 1,
          totalCount: targets.length,
          currentPorboTitle: `পর্ব ${toBengaliDigits(porbo.porboNumber)}: ${porbo.title}`,
          porboProgress: {
            currentChunk: 0,
            totalChunks: 1,
            percent: 2,
            stageBn: 'প্রস্তুত হচ্ছে...',
          },
        });

        await autoRecordAndPublishPorbo({
          bookId: selectedBook.id,
          porbo: {
            id: porbo.id,
            porboNumber: porbo.porboNumber,
            title: porbo.title,
            subtitle: porbo.subtitle,
            summary: porbo.summary,
            pages: porbo.pages,
            published: porbo.published,
          },
          newTotalPorbos: selectedBook.porbos.length,
          user,
          options: deevoxOptions,
          onProgress: (prog) => {
            setBatchStatus((prev) =>
              prev ? { ...prev, porboProgress: prog } : prev
            );
          },
          signal: controller.signal,
        });

        completedCount += 1;
        await loadBooks();
      }

      await onCatalogUpdated();
      setBanner({
        type: 'success',
        text: `ব্যাচ সম্পন্ন! মোট ${toBengaliDigits(completedCount)}টি পর্বে DeeVox অডিও স্বয়ংক্রিয়ভাবে যুক্ত ও প্রকাশিত হয়েছে।`,
      });
    } catch (err) {
      if (completedCount > 0) {
        await loadBooks();
        await onCatalogUpdated();
      }
      setBanner({
        type: 'error',
        text: `${extractFriendlyError(err)}${completedCount > 0 ? ` (${toBengaliDigits(completedCount)}টি পর্ব ইতিমধ্যেই সেভ হয়েছে)` : ''}`,
      });
    } finally {
      batchAbortRef.current = null;
      setBatchRunning(false);
      setBatchStatus(null);
    }
  };

  // --- 1-Click WAV -> 64 kbps MP3 Converter for Existing Porbos ---
  const handleConvertWavPorbosToMp3 = async () => {
    if (
      !user ||
      !authorized ||
      !selectedBook ||
      wavPorbos.length === 0 ||
      isAnyAudioJobRunning
    ) {
      return;
    }

    const targets = [...wavPorbos];
    const controller = new AbortController();
    wavConvertAbortRef.current = controller;
    setConvertingWav(true);
    setBanner(null);

    let convertedCount = 0;
    let totalOriginalBytes = 0;
    let totalCompressedBytes = 0;

    try {
      for (let i = 0; i < targets.length; i++) {
        if (controller.signal.aborted) {
          throw new Error('WAV থেকে MP3 কনভার্সন বাতিল করা হয়েছে।');
        }
        const porbo = targets[i];
        const titleLabel = `পর্ব ${toBengaliDigits(porbo.porboNumber)}: ${porbo.title}`;

        setWavConvertStatus({
          currentIndex: i + 1,
          totalCount: targets.length,
          currentTitle: titleLabel,
          stageBn: 'পুরোনো WAV অডিও ডাউনলোড হচ্ছে...',
          percent: 12,
        });

        const response = await fetch(porbo.audioUrl, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(
            `${titleLabel}-এর WAV অডিও ডাউনলোড ব্যর্থ হয়েছে (HTTP ${response.status})।`
          );
        }
        const rawBuf = await response.arrayBuffer();
        const originalSize = rawBuf.byteLength;

        if (controller.signal.aborted) {
          throw new Error('WAV থেকে MP3 কনভার্সন বাতিল করা হয়েছে।');
        }

        setWavConvertStatus({
          currentIndex: i + 1,
          totalCount: targets.length,
          currentTitle: titleLabel,
          stageBn: '৬৪ kbps মনো MP3-তে কমপ্রেস হচ্ছে...',
          percent: 40,
        });

        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const audioCtx = new AudioCtxCtor();
        let mp3Blob: Blob;
        try {
          const decoded = await audioCtx.decodeAudioData(rawBuf.slice(0));
          mp3Blob = encodeAudioBufferToMp3Blob(decoded, 64);
        } finally {
          await audioCtx.close().catch(() => undefined);
        }

        if (controller.signal.aborted) {
          throw new Error('WAV থেকে MP3 কনভার্সন বাতিল করা হয়েছে।');
        }

        const mp3FileName = `porbo-${porbo.porboNumber}-compressed.mp3`;
        const mp3File = new File([mp3Blob], mp3FileName, {
          type: 'audio/mpeg',
        });

        setWavConvertStatus({
          currentIndex: i + 1,
          totalCount: targets.length,
          currentTitle: titleLabel,
          stageBn: 'নতুন MP3 অডিও Cloudinary-তে আপলোড হচ্ছে...',
          percent: 62,
        });

        const uploaded = await uploadAudioToCloudinary(mp3File, {
          folder: 'puthighor/audio',
          fileName: mp3FileName,
          onProgress: (pct) => {
            setWavConvertStatus({
              currentIndex: i + 1,
              totalCount: targets.length,
              currentTitle: titleLabel,
              stageBn: `MP3 আপলোড হচ্ছে (${toBengaliDigits(pct)}%)...`,
              percent: Math.min(92, 62 + Math.round(pct * 0.3)),
            });
          },
        });

        setWavConvertStatus({
          currentIndex: i + 1,
          totalCount: targets.length,
          currentTitle: titleLabel,
          stageBn: 'Firestore-এ MP3 লিংক ও টাইমস্ট্যাম্প সংরক্ষণ হচ্ছে...',
          percent: 96,
        });

        await publishPorboToFirestore(
          selectedBook.id,
          {
            id: porbo.id,
            porboNumber: porbo.porboNumber,
            title: porbo.title,
            subtitle: porbo.subtitle,
            summary: porbo.summary,
            audioUrl: uploaded.secureUrl,
            audioDuration:
              porbo.audioDuration > 0 ? porbo.audioDuration : uploaded.duration,
            pages: porbo.pages,
            sentenceTimings: porbo.sentenceTimings,
            deevoxSettings: porbo.deevoxSettings,
            published: porbo.published,
          },
          selectedBook.porbos.length,
          user
        );

        convertedCount += 1;
        totalOriginalBytes += originalSize;
        totalCompressedBytes += mp3Blob.size;
      }

      await loadBooks();
      await onCatalogUpdated();
      const savedBytes = Math.max(0, totalOriginalBytes - totalCompressedBytes);
      setBanner({
        type: 'success',
        text: `সফল! মোট ${toBengaliDigits(convertedCount)}টি পর্বের WAV অডিও ৬৪ kbps MP3-তে কনভার্ট হয়েছে (${formatBytesToMb(totalOriginalBytes)} → ${formatBytesToMb(totalCompressedBytes)}, মোট ${formatBytesToMb(savedBytes)} স্টোরেজ সাশ্রয় হয়েছে)!`,
      });
    } catch (err) {
      if (convertedCount > 0) {
        await loadBooks();
        await onCatalogUpdated();
      }
      setBanner({
        type: 'error',
        text: `${extractFriendlyError(err)}${convertedCount > 0 ? ` (${toBengaliDigits(convertedCount)}টি পর্ব ইতিমধ্যেই MP3-তে আপডেট হয়েছে)` : ''}`,
      });
    } finally {
      wavConvertAbortRef.current = null;
      setConvertingWav(false);
      setWavConvertStatus(null);
    }
  };

  // --- Cloudinary Storage Account Switcher Handlers ---
  const handleSaveCloudinarySettings = () => {
    const trimmedCloud = cloudNameInput.trim();
    const trimmedPreset = uploadPresetInput.trim();
    if (!trimmedCloud || !trimmedPreset) {
      setCloudinaryStatusMsg({
        type: 'error',
        text: 'Cloud Name এবং Unsigned Upload Preset উভয়ই লিখুন।',
      });
      return;
    }
    saveStoredCloudinaryConfig({
      cloudName: trimmedCloud,
      uploadPreset: trimmedPreset,
    });
    const nextCfg = getActiveCloudinaryConfig();
    setActiveCloudCfg(nextCfg);
    setCloudNameInput(nextCfg.cloudName);
    setUploadPresetInput(nextCfg.uploadPreset);
    setCloudinaryStatusMsg({
      type: 'success',
      text: `Cloudinary অ্যাকাউন্ট সংরক্ষিত হয়েছে (${nextCfg.cloudName} / ${nextCfg.uploadPreset})। এখন থেকে নতুন আপলোড এই অ্যাকাউন্টে যাবে।`,
    });
  };

  const handleTestCloudinarySettings = async () => {
    const trimmedCloud = cloudNameInput.trim();
    const trimmedPreset = uploadPresetInput.trim();
    if (!trimmedCloud || !trimmedPreset) {
      setCloudinaryStatusMsg({
        type: 'error',
        text: 'টেস্ট করার আগে Cloud Name এবং Upload Preset দিন।',
      });
      return;
    }
    setCloudinaryTesting(true);
    setCloudinaryStatusMsg(null);
    try {
      await testCloudinaryConnection({
        cloudName: trimmedCloud,
        uploadPreset: trimmedPreset,
      });
      setCloudinaryStatusMsg({
        type: 'success',
        text: `কানেকশন সফল! (${trimmedCloud} / ${trimmedPreset})`,
      });
    } catch (err) {
      setCloudinaryStatusMsg({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      setCloudinaryTesting(false);
    }
  };

  const handleResetCloudinarySettings = () => {
    clearStoredCloudinaryConfig();
    const nextCfg = getActiveCloudinaryConfig();
    setActiveCloudCfg(nextCfg);
    setCloudNameInput(nextCfg.cloudName);
    setUploadPresetInput(nextCfg.uploadPreset);
    setCloudinaryStatusMsg({
      type: 'success',
      text: `ডিফল্ট Cloudinary অ্যাকাউন্টে (${nextCfg.cloudName} / ${nextCfg.uploadPreset}) রিসেট করা হয়েছে।`,
    });
  };

  const handleDeletePorbo = async (book: AdminBookRecord, porboId: string) => {
    if (!authorized) return;
    setDeletingBusy(true);
    setBanner(null);
    try {
      await deletePorboFromFirestore(
        book.id,
        porboId,
        Math.max(0, book.porbos.length - 1)
      );
      setConfirmDeletePorboId(null);
      await loadBooks();
      await onCatalogUpdated();
      setBanner({
        type: 'success',
        text: 'পর্বটি মুছে ফেলা হয়েছে।',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      setDeletingBusy(false);
    }
  };

  // --- Text Builder Helpers ---
  const openTextBuilderForNewPorbo = (book?: AdminBookRecord) => {
    const target = book ?? selectedBook;
    const nextNum = target
      ? Math.max(0, ...target.porbos.map((p) => p.porboNumber)) + 1
      : 1;
    setBuilderBookId(target?.id ?? books[0]?.id ?? '');
    setBuilderEditingPorboId(null);
    setBuilderPorboNumber(nextNum);
    setBuilderPorboTitle('');
    setBuilderPorboSubtitle('');
    setBuilderPorboSummary('');
    setBuilderRawText('');
    setBuilderTakeawayBn('');
    setBuilderQuiz([]);
    setBuilderReflectionOpen(false);
    setBuilderHadInitialReflection({ takeaway: false, quiz: false });
    setBuilderPageImages({});
    setBuilderPageTypes({});
    setBuilderPageDesignStyles({});
    setBuilderPageVisualTypes({});
    setBuilderPageBlocks({});
    setBuilderDesignedImages({});
    setBuilderDesignedDimensions({});
    setBuilderPageSources({});
    setBuilderSentenceBoxes({});
    setBuilderMobilePreviewPageIdx(null);
    setBuilderSegmentCitations({});
    setBuilderStructuredPages(null);
    setBuilderManualFile(null);
    setBuilderExistingAudioUrl('');
    setBuilderExistingDuration(0);
    setBuilderAutoRecord(true);
    setActiveTab('text-builder');
  };

  const openTextBuilderForEdit = (
    book: AdminBookRecord,
    porbo: FirestorePorboDoc
  ) => {
    setBuilderBookId(book.id);
    setBuilderEditingPorboId(porbo.id);
    setBuilderPorboNumber(porbo.porboNumber);
    setBuilderPorboTitle(porbo.title);
    setBuilderPorboSubtitle(porbo.subtitle);
    setBuilderPorboSummary(porbo.summary);
    setBuilderRawText(porboToRawText(porbo));
    const initialTakeaway = porbo.takeawayBn ?? '';
    const initialQuiz = Array.isArray(porbo.quiz)
      ? porbo.quiz.map((q) => ({ ...q, optionsBn: [...q.optionsBn] }))
      : [];
    setBuilderTakeawayBn(initialTakeaway);
    setBuilderQuiz(initialQuiz);
    setBuilderReflectionOpen(
      Boolean(initialTakeaway.trim()) || initialQuiz.length > 0
    );
    setBuilderHadInitialReflection({
      takeaway: Boolean(initialTakeaway.trim()),
      quiz: initialQuiz.length > 0,
    });
    const imgMap: Record<number, string> = {};
    const typeMap: Record<number, BookPageType> = {};
    const styleMap: Record<number, PageDesignStyle> = {};
    const visualMap: Record<number, PageVisualType> = {};
    const blocksMap: Record<number, PageBlock[]> = {};
    const designedMap: Record<number, string> = {};
    const sourceMap: Record<number, string> = {};
    const boxMap: Record<string, SentenceHighlightBox | null> = {};
    const citMap: Record<string, SegmentCitation[]> = {};
    porbo.pages.forEach((pg, idx) => {
      if (pg.illustration.imageUrl) {
        imgMap[idx] = pg.illustration.imageUrl;
      }
      if (pg.sourceLine) {
        sourceMap[idx] = pg.sourceLine;
      }
      if (pg.pageType === 'designed') {
        typeMap[idx] = 'designed';
        const designedUrl = pg.designedImageUrl || pg.illustration.imageUrl;
        if (designedUrl) {
          designedMap[idx] = designedUrl;
        }
      } else if (
        pg.pageType === 'structured' ||
        (Array.isArray(pg.blocks) && pg.blocks.length > 0)
      ) {
        typeMap[idx] = 'structured';
        blocksMap[idx] = pg.blocks ? [...pg.blocks] : [];
        if (pg.designStyle) {
          styleMap[idx] = pg.designStyle;
        }
        if (pg.visualType) {
          visualMap[idx] = pg.visualType;
        }
      }
      pg.segments.forEach((seg, sIdx) => {
        if (seg.box) {
          boxMap[`${idx}:${sIdx}`] = { ...seg.box };
        }
        if (seg.citations && seg.citations.length > 0) {
          citMap[`${idx}:${sIdx}`] = seg.citations.map((c) => ({ ...c }));
        }
      });
    });
    setBuilderPageImages(imgMap);
    setBuilderPageTypes(typeMap);
    setBuilderPageDesignStyles(styleMap);
    setBuilderPageVisualTypes(visualMap);
    setBuilderPageBlocks(blocksMap);
    setBuilderDesignedImages(designedMap);
    setBuilderDesignedDimensions({});
    setBuilderPageSources(sourceMap);
    setBuilderSentenceBoxes(boxMap);
    setBuilderMobilePreviewPageIdx(null);
    setBuilderSegmentCitations(citMap);
    setBuilderStructuredPages(porbo.pages);
    setBuilderManualFile(null);
    setBuilderExistingAudioUrl(porbo.audioUrl || '');
    setBuilderExistingDuration(porbo.audioDuration || 0);
    setBuilderAutoRecord(!porbo.audioUrl);
    setActiveTab('text-builder');
  };

  const handleChangeSegmentCitations = useCallback(
    (pageIdx: number, segIdx: number, next: SegmentCitation[]) => {
      const key = `${pageIdx}:${segIdx}`;
      setBuilderSegmentCitations((prev) => {
        if (next.length === 0) {
          const copy = { ...prev };
          delete copy[key];
          return copy;
        }
        return { ...prev, [key]: next };
      });
    },
    []
  );

  const handleChangeSentenceBox = useCallback(
    (pageIdx: number, segIdx: number, next: SentenceHighlightBox | null) => {
      const key = `${pageIdx}:${segIdx}`;
      setBuilderSentenceBoxes((prev) => ({
        ...prev,
        [key]: next,
      }));
    },
    []
  );

  const handleImportDesignedPageJson = useCallback(
    (
      pageIdx: number,
      payload: {
        imageUrl?: string;
        sourceLine?: string;
        sentences?: Array<{ text: string; box: SentenceHighlightBox | null }>;
      }
    ) => {
      setBuilderPageTypes((prev) => ({ ...prev, [pageIdx]: 'designed' }));
      if (payload.imageUrl) {
        setBuilderDesignedImages((prev) => ({
          ...prev,
          [pageIdx]: payload.imageUrl!,
        }));
      }
      if (payload.sourceLine !== undefined) {
        setBuilderPageSources((prev) => ({
          ...prev,
          [pageIdx]: payload.sourceLine ?? '',
        }));
      }
      if (payload.sentences && payload.sentences.length > 0) {
        const nextStructured = builderPreviewPages.map((pg, idx) => {
          if (idx !== pageIdx) return pg;
          return {
            ...pg,
            pageType: 'designed' as const,
            ...(payload.imageUrl ? { designedImageUrl: payload.imageUrl } : {}),
            ...(payload.sourceLine !== undefined
              ? { sourceLine: payload.sourceLine }
              : {}),
            segments: payload.sentences!.map((s, sIdx) => ({
              id: pg.segments[sIdx]?.id || `p${pg.pageNumber}-s${sIdx + 1}`,
              text: s.text,
              startTime: sIdx * 3,
              endTime: (sIdx + 1) * 3,
              mood: pg.segments[sIdx]?.mood ?? ('narration' as const),
              ...(s.box ? { box: s.box } : {}),
            })),
          };
        });
        setBuilderStructuredPages(nextStructured);
        setBuilderRawText(
          nextStructured
            .map((pg) =>
              pg.segments
                .map((s) => s.text.trim())
                .filter(Boolean)
                .join(' ')
            )
            .filter(Boolean)
            .join('\n\n---\n\n')
        );
        setBuilderSentenceBoxes((prev) => {
          const next = { ...prev };
          Object.keys(next).forEach((k) => {
            if (k.startsWith(`${pageIdx}:`)) delete next[k];
          });
          payload.sentences!.forEach((s, sIdx) => {
            next[`${pageIdx}:${sIdx}`] = s.box ?? null;
          });
          return next;
        });
      }
      setBanner({
        type: 'success',
        text: `পৃষ্ঠা ${toBengaliDigits(pageIdx + 1)}-এর Designed Page JSON বসানো হয়েছে।`,
      });
    },
    [builderPreviewPages]
  );

  const handleImportPorboJson = (payload: ImportedPorboJsonPayload) => {
    if (payload.porboNumber) {
      setBuilderPorboNumber(payload.porboNumber);
    }
    if (payload.title) {
      setBuilderPorboTitle(payload.title);
    }
    if (payload.subtitle !== undefined) {
      setBuilderPorboSubtitle(payload.subtitle);
    }
    if (payload.summary !== undefined) {
      setBuilderPorboSummary(payload.summary);
    }
    if (payload.takeawayBn !== undefined) {
      setBuilderTakeawayBn(payload.takeawayBn);
      if (payload.takeawayBn.trim()) setBuilderReflectionOpen(true);
    }
    if (payload.quiz && payload.quiz.length > 0) {
      setBuilderQuiz(payload.quiz);
      setBuilderReflectionOpen(true);
    }

    const rawText = payload.pages
      .map((pg) => pg.segments.map((s) => s.text.trim()).filter(Boolean).join(' '))
      .filter(Boolean)
      .join('\n\n---\n\n');
    setBuilderRawText(rawText);
    setBuilderStructuredPages(payload.pages);

    const imgMap: Record<number, string> = {};
    const typeMap: Record<number, BookPageType> = {};
    const styleMap: Record<number, PageDesignStyle> = {};
    const visualMap: Record<number, PageVisualType> = {};
    const blocksMap: Record<number, PageBlock[]> = {};
    const designedMap: Record<number, string> = {};
    const sourceMap: Record<number, string> = {};
    const boxMap: Record<string, SentenceHighlightBox | null> = {};
    const citMap: Record<string, SegmentCitation[]> = {};
    payload.pages.forEach((pg, pIdx) => {
      if (pg.illustration.imageUrl) {
        imgMap[pIdx] = pg.illustration.imageUrl;
      }
      if (pg.sourceLine) {
        sourceMap[pIdx] = pg.sourceLine;
      }
      if (pg.pageType === 'designed') {
        typeMap[pIdx] = 'designed';
        const designedUrl = pg.designedImageUrl || pg.illustration.imageUrl;
        if (designedUrl) {
          designedMap[pIdx] = designedUrl;
        }
      } else if (
        pg.pageType === 'structured' ||
        (Array.isArray(pg.blocks) && pg.blocks.length > 0)
      ) {
        typeMap[pIdx] = 'structured';
        blocksMap[pIdx] = pg.blocks ? [...pg.blocks] : [];
        if (pg.designStyle) {
          styleMap[pIdx] = pg.designStyle;
        }
        if (pg.visualType) {
          visualMap[pIdx] = pg.visualType;
        }
      }
      pg.segments.forEach((seg, sIdx) => {
        if (seg.box) {
          boxMap[`${pIdx}:${sIdx}`] = { ...seg.box };
        }
        if (seg.citations && seg.citations.length > 0) {
          citMap[`${pIdx}:${sIdx}`] = seg.citations.map((c) => ({ ...c }));
        }
      });
    });
    setBuilderPageImages(imgMap);
    setBuilderPageTypes(typeMap);
    setBuilderPageDesignStyles(styleMap);
    setBuilderPageVisualTypes(visualMap);
    setBuilderPageBlocks(blocksMap);
    setBuilderDesignedImages(designedMap);
    setBuilderDesignedDimensions({});
    setBuilderPageSources(sourceMap);
    setBuilderSentenceBoxes(boxMap);
    setBuilderMobilePreviewPageIdx(null);
    setBuilderSegmentCitations(citMap);
    setBanner({
      type: 'success',
      text: `JSON ইম্পোর্ট সম্পন্ন! মোট ${toBengaliDigits(payload.pages.length)}টি পৃষ্ঠা ও ${toBengaliDigits(payload.citationsCount)}টি দলিল পিন লোড হয়েছে।`,
    });
  };

  const handleAddBuilderQuizQuestion = () => {
    setBuilderQuiz((prev) => {
      if (prev.length >= 5) return prev;
      return [
        ...prev,
        {
          questionBn: '',
          optionsBn: ['', '', '', ''],
          correctIndex: 0,
          explanationBn: '',
        },
      ];
    });
    setBuilderReflectionOpen(true);
  };

  const handleUpdateBuilderQuizQuestion = (
    idx: number,
    updater: (q: PorboQuizQuestion) => PorboQuizQuestion
  ) => {
    setBuilderQuiz((prev) => prev.map((q, i) => (i === idx ? updater(q) : q)));
  };

  const handleRemoveBuilderQuizQuestion = (idx: number) => {
    setBuilderQuiz((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleFillSampleReflection = () => {
    const targetBook = books.find((b) => b.id === builderBookId);
    const tpl = getAdminSampleReflectionTemplate(targetBook?.category);
    setBuilderTakeawayBn(tpl.takeawayBn);
    setBuilderQuiz(tpl.quiz);
    setBuilderReflectionOpen(true);
  };

  const handleBuilderPageImageUpload = async (
    pageIdx: number,
    file: File | undefined
  ) => {
    if (!file) return;
    setBuilderPageUploading(pageIdx);
    try {
      const optimizedFile = await compressImageFileForUpload(file);
      const res = await uploadImageToCloudinary(optimizedFile, {
        folder: 'puthighor/illustrations',
      });
      setBuilderPageImages((prev) => ({ ...prev, [pageIdx]: res.secureUrl }));
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      setBuilderPageUploading(null);
    }
  };

  const handleBuilderDesignedImageUpload = async (
    pageIdx: number,
    file: File | undefined
  ) => {
    if (!file) return;
    setBuilderDesignedUploading(pageIdx);
    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        const dims = await new Promise<{ width: number; height: number }>(
          (resolve) => {
            const img = new Image();
            img.onload = () =>
              resolve({ width: img.naturalWidth, height: img.naturalHeight });
            img.onerror = () => resolve({ width: 0, height: 0 });
            img.src = objectUrl;
          }
        );
        if (dims.width > 0 && dims.height > 0) {
          setBuilderDesignedDimensions((prev) => ({
            ...prev,
            [pageIdx]: dims,
          }));
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }

      // Keep >= 1080x1440 resolution crisp at quality 0.92 with maxWidth 1600
      const optimizedFile = await compressImageFileForUpload(file, 1600, 0.92);
      const res = await uploadImageToCloudinary(optimizedFile, {
        folder: 'puthighor/designed-pages',
      });
      setBuilderPageTypes((prev) => ({ ...prev, [pageIdx]: 'designed' }));
      setBuilderDesignedImages((prev) => ({
        ...prev,
        [pageIdx]: res.secureUrl,
      }));
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      setBuilderDesignedUploading(null);
    }
  };

  const handleAddDesignedPageToBuilder = () => {
    const starterSentence =
      'এই পৃষ্ঠার চার্ট বা ইনফোগ্রাফিকের অডিও বিবরণ এখানে লিখুন।';
    const nextPageIdx = builderPreviewPages.length;
    if (builderPreviewPages.length === 0) {
      setBuilderStructuredPages(null);
      setBuilderRawText(starterSentence);
      setBuilderPageTypes((prev) => ({ ...prev, 0: 'designed' }));
      return;
    }
    const baseText = builderRawText.includes('---')
      ? builderRawText.trim()
      : builderPreviewPages
          .map((pg) =>
            pg.segments
              .map((s) => s.text.trim())
              .filter(Boolean)
              .join(' ')
          )
          .filter(Boolean)
          .join('\n\n---\n\n');
    setBuilderStructuredPages(null);
    setBuilderRawText(`${baseText}\n\n---\n\n${starterSentence}`);
    setBuilderPageTypes((prev) => ({ ...prev, [nextPageIdx]: 'designed' }));
  };

  const handleSwitchBuilderPageType = useCallback(
    (pageIdx: number, nextType: BookPageType) => {
      setBuilderPageTypes((prev) => ({ ...prev, [pageIdx]: nextType }));
      if (nextType === 'structured') {
        setBuilderPageBlocks((prev) => {
          if (prev[pageIdx] && prev[pageIdx].length > 0) return prev;
          const pg = builderPreviewPages[pageIdx];
          const seeded: PageBlock[] = [];
          if (pg?.blocks && pg.blocks.length > 0) {
            return { ...prev, [pageIdx]: [...pg.blocks] };
          }
          seeded.push(createDefaultPageBlock('heading', pageIdx));
          const existingText = pg?.segments
            .map((s) => s.text.trim())
            .filter(Boolean)
            .join(' ');
          if (existingText) {
            seeded.push({
              id: `p${pageIdx + 1}-para-seed`,
              type: 'paragraph',
              text: existingText,
            });
          } else {
            seeded.push(createDefaultPageBlock('paragraph', pageIdx));
          }
          if (pg?.illustration.imageUrl) {
            seeded.push({
              id: `p${pageIdx + 1}-img-seed`,
              type: 'image',
              imageUrl: pg.illustration.imageUrl,
              woodcutSvgScene: pg.illustration.woodcutSvgScene,
              caption: pg.illustration.caption,
            });
          }
          if (pg?.sourceLine) {
            seeded.push({
              id: `p${pageIdx + 1}-src-seed`,
              type: 'sourceLine',
              text: pg.sourceLine,
            });
          }
          return { ...prev, [pageIdx]: seeded };
        });
      }
    },
    [builderPreviewPages]
  );

  const handleChangePageBlocks = useCallback(
    (pageIdx: number, nextBlocks: PageBlock[]) => {
      setBuilderPageBlocks((prev) => ({ ...prev, [pageIdx]: nextBlocks }));
    },
    []
  );

  const handleChangePageDesignStyle = useCallback(
    (pageIdx: number, nextStyle: PageDesignStyle) => {
      setBuilderPageDesignStyles((prev) => ({ ...prev, [pageIdx]: nextStyle }));
    },
    []
  );

  const handleChangePageVisualType = useCallback(
    (pageIdx: number, nextVisual: PageVisualType) => {
      setBuilderPageVisualTypes((prev) => ({ ...prev, [pageIdx]: nextVisual }));
    },
    []
  );

  const handleBuilderBlockImageUpload = useCallback(
    async (pageIdx: number, blockId: string, file: File | undefined) => {
      if (!file) return;
      setBuilderBlockImgUploading(blockId);
      try {
        const optimizedFile = await compressImageFileForUpload(file);
        const res = await uploadImageToCloudinary(optimizedFile, {
          folder: 'puthighor/structured-blocks',
        });
        setBuilderPageBlocks((prev) => {
          const list = prev[pageIdx] ?? [];
          return {
            ...prev,
            [pageIdx]: list.map((blk) =>
              blk.id === blockId && blk.type === 'image'
                ? { ...blk, imageUrl: res.secureUrl }
                : blk
            ),
          };
        });
      } catch (err) {
        setBanner({
          type: 'error',
          text: extractFriendlyError(err),
        });
      } finally {
        setBuilderBlockImgUploading(null);
      }
    },
    []
  );

  const handleAddStructuredPageToBuilder = () => {
    const starterSentence =
      'এই পৃষ্ঠার মূল বর্ণনা এখানে লিখুন। চার্ট, মানচিত্র ও ইনফোগ্রাফিক অডিও ছাড়াই ঝকঝকে দেখাবে।';
    const nextPageIdx = builderPreviewPages.length;
    const starterBlocks: PageBlock[] = [
      createDefaultPageBlock('heading', nextPageIdx),
      createDefaultPageBlock('infographic', nextPageIdx),
      {
        id: `p${nextPageIdx + 1}-para-starter`,
        type: 'paragraph',
        text: starterSentence,
      },
      createDefaultPageBlock('sourceLine', nextPageIdx),
    ];

    if (builderStructuredPages) {
      const nextPages: BookPage[] = [
        ...builderStructuredPages,
        {
          id: `p${nextPageIdx + 1}`,
          pageNumber: nextPageIdx + 1,
          pageType: 'structured',
          visualType: 'infographic',
          blocks: starterBlocks,
          illustration: {
            woodcutSvgScene: 'palm_manuscript',
            plateNumber: `চিত্র ${toBengaliDigits(builderPorboNumber)}.${toBengaliDigits(nextPageIdx + 1)}`,
            caption: '',
            alt: '',
          },
          segments: buildSegmentsFromParagraphBlocks(
            starterBlocks,
            `p${nextPageIdx + 1}`
          ),
        },
      ];
      setBuilderStructuredPages(nextPages);
    } else if (builderPreviewPages.length === 0) {
      setBuilderRawText(starterSentence);
    } else {
      const baseText = builderRawText.includes('---')
        ? builderRawText.trim()
        : builderPreviewPages
            .map((pg) =>
              pg.segments
                .map((s) => s.text.trim())
                .filter(Boolean)
                .join(' ')
            )
            .filter(Boolean)
            .join('\n\n---\n\n');
      setBuilderRawText(`${baseText}\n\n---\n\n${starterSentence}`);
    }
    setBuilderPageTypes((prev) => ({ ...prev, [nextPageIdx]: 'structured' }));
    setBuilderPageVisualTypes((prev) => ({
      ...prev,
      [nextPageIdx]: 'infographic',
    }));
    setBuilderPageBlocks((prev) => ({ ...prev, [nextPageIdx]: starterBlocks }));
  };

  const handlePublishFromBuilder = async (mode: 'auto-or-manual' | 'text-only') => {
    if (!user || !authorized || isAnyAudioJobRunning) return;

    const targetBook = books.find((b) => b.id === builderBookId);
    if (!targetBook) {
      setBanner({
        type: 'error',
        text: 'অনুগ্রহ করে প্রথমে একটি বই নির্বাচন করুন (অথবা নতুন বই তৈরি করুন)।',
      });
      return;
    }
    if (!builderPorboTitle.trim()) {
      setBanner({
        type: 'error',
        text: 'পর্বের শিরোনাম লিখুন।',
      });
      return;
    }
    if (builderPreviewPages.length === 0) {
      setBanner({
        type: 'error',
        text: 'গল্পের বাংলা পাঠ্য লিখুন বা স্ট্রাকচার্ড ব্লক যোগ করুন।',
      });
      return;
    }
    const missingDesignedPage = builderPreviewPages.find(
      (pg) =>
        pg.pageType === 'designed' &&
        !(pg.designedImageUrl || pg.illustration.imageUrl)
    );
    if (missingDesignedPage) {
      setBanner({
        type: 'error',
        text: `পৃষ্ঠা ${toBengaliDigits(missingDesignedPage.pageNumber)} "Designed Page" হিসেবে নির্বাচিত, কিন্তু পূর্ণ পৃষ্ঠার ছবি আপলোড করা হয়নি। অনুগ্রহ করে ছবি আপলোড করুন অথবা Normal Page-এ ফিরিয়ে নিন।`,
      });
      return;
    }
    const emptyStructuredPage = builderPreviewPages.find(
      (pg) => pg.pageType === 'structured' && (!pg.blocks || pg.blocks.length === 0)
    );
    if (emptyStructuredPage) {
      setBanner({
        type: 'error',
        text: `পৃষ্ঠা ${toBengaliDigits(emptyStructuredPage.pageNumber)} "Structured Blocks" হিসেবে নির্বাচিত, কিন্তু কোনো ব্লক যোগ করা হয়নি। অনুগ্রহ করে অন্তত একটি ব্লক যোগ করুন।`,
      });
      return;
    }

    const isUpdate = Boolean(builderEditingPorboId);
    const nextTotalPorbos = isUpdate
      ? targetBook.porbos.length
      : targetBook.porbos.length + 1;

    const trimmedTakeaway = builderTakeawayBn.trim();
    const cleanedQuiz: PorboQuizQuestion[] = builderQuiz
      .map((q) => {
        const questionBn = q.questionBn.trim();
        const nonEmptyEntries = q.optionsBn
          .map((opt, origIdx) => ({ text: opt.trim(), origIdx }))
          .filter((item) => item.text.length > 0);
        if (!questionBn || nonEmptyEntries.length < 2) return null;
        const mappedCorrectIdx = nonEmptyEntries.findIndex(
          (item) => item.origIdx === q.correctIndex
        );
        const explanationBn = q.explanationBn?.trim();
        return {
          questionBn,
          optionsBn: nonEmptyEntries.map((item) => item.text),
          correctIndex: mappedCorrectIdx >= 0 ? mappedCorrectIdx : 0,
          ...(explanationBn ? { explanationBn } : {}),
        };
      })
      .filter((item): item is PorboQuizQuestion => item !== null)
      .slice(0, 5);

    const reflectionPayload: {
      takeawayBn?: string;
      quiz?: PorboQuizQuestion[];
    } = {};
    if (trimmedTakeaway) {
      reflectionPayload.takeawayBn = trimmedTakeaway;
    } else if (isUpdate && builderHadInitialReflection.takeaway) {
      reflectionPayload.takeawayBn = '';
    }
    if (cleanedQuiz.length > 0) {
      reflectionPayload.quiz = cleanedQuiz;
    } else if (isUpdate && builderHadInitialReflection.quiz) {
      reflectionPayload.quiz = [];
    }

    setBuilderPublishing(true);
    setBanner(null);

    const controller = new AbortController();
    builderAbortRef.current = controller;

    try {
      let publishedPorboId: string;

      if (mode === 'auto-or-manual' && builderManualFile) {
        // Admin attached a manual MP3/WAV file right in Text Builder
        setBuilderProgress({
          currentChunk: 1,
          totalChunks: 1,
          percent: 8,
          stageBn: 'অডিও MP3-তে অপটিমাইজ হচ্ছে (৬৪ kbps)...',
        });

        const optimizedManualFile = await compressAudioFileToMp3IfNeeded(
          builderManualFile,
          64
        );

        setBuilderProgress({
          currentChunk: 1,
          totalChunks: 1,
          percent: 18,
          stageBn: 'আপনার অডিও ফাইল Cloudinary-তে আপলোড হচ্ছে...',
        });

        const [uploaded, localDur] = await Promise.all([
          uploadAudioToCloudinary(optimizedManualFile, {
            folder: 'puthighor/audio',
            fileName: optimizedManualFile.name,
            onProgress: (pct) => {
              setBuilderProgress({
                currentChunk: 1,
                totalChunks: 1,
                percent: Math.min(88, Math.max(18, Math.round(pct * 0.88))),
                stageBn: `Cloudinary আপলোড হচ্ছে (${toBengaliDigits(pct)}%)...`,
              });
            },
          }),
          measureLocalAudioDuration(optimizedManualFile),
        ]);

        const finalDur = uploaded.duration > 0 ? uploaded.duration : localDur;
        const syncedPages =
          finalDur > 0
            ? recalculatePageTimestampsForDuration(builderPreviewPages, finalDur)
            : builderPreviewPages;

        setBuilderProgress({
          currentChunk: 1,
          totalChunks: 1,
          percent: 95,
          stageBn: 'Firestore-এ পর্ব সেভ হচ্ছে...',
        });

        publishedPorboId = await publishPorboToFirestore(
          targetBook.id,
          {
            id: builderEditingPorboId ?? undefined,
            porboNumber: builderPorboNumber,
            title: builderPorboTitle,
            subtitle: builderPorboSubtitle,
            summary: builderPorboSummary,
            audioUrl: uploaded.secureUrl,
            audioDuration: finalDur,
            pages: syncedPages,
            ...reflectionPayload,
            published: true,
          },
          nextTotalPorbos,
          user
        );
      } else if (
        mode === 'auto-or-manual' &&
        builderAutoRecord &&
        builderChunkCount > 0
      ) {
        // Full 1-click DeeVox auto-record + Cloudinary + Timestamp sync + Firestore publish
        setBuilderProgress({
          currentChunk: 0,
          totalChunks: Math.max(1, builderChunkCount),
          percent: 4,
          stageBn: 'DeeVox অটো-রেকর্ডিং শুরু হচ্ছে...',
        });

        const res = await autoRecordAndPublishPorbo({
          bookId: targetBook.id,
          porbo: {
            id: builderEditingPorboId ?? undefined,
            porboNumber: builderPorboNumber,
            title: builderPorboTitle,
            subtitle: builderPorboSubtitle,
            summary: builderPorboSummary,
            pages: builderPreviewPages,
            ...reflectionPayload,
            published: true,
          },
          newTotalPorbos: nextTotalPorbos,
          user,
          options: deevoxOptions,
          onProgress: (prog) => setBuilderProgress(prog),
          signal: controller.signal,
        });
        publishedPorboId = res.porboId;
      } else {
        // Save text only (preserve existing audioUrl if editing)
        setBuilderProgress({
          currentChunk: 1,
          totalChunks: 1,
          percent: 65,
          stageBn: 'Firestore-এ পর্বের পাঠ্য সেভ হচ্ছে...',
        });

        const pagesToSave =
          builderExistingAudioUrl && builderExistingDuration > 0
            ? recalculatePageTimestampsForDuration(
                builderPreviewPages,
                builderExistingDuration
              )
            : builderPreviewPages;

        publishedPorboId = await publishPorboToFirestore(
          targetBook.id,
          {
            id: builderEditingPorboId ?? undefined,
            porboNumber: builderPorboNumber,
            title: builderPorboTitle,
            subtitle: builderPorboSubtitle,
            summary: builderPorboSummary,
            audioUrl: builderExistingAudioUrl,
            audioDuration: builderExistingDuration,
            pages: pagesToSave,
            ...reflectionPayload,
            published: true,
          },
          nextTotalPorbos,
          user
        );
      }

      await loadBooks();
      await onCatalogUpdated();
      setSelectedBookId(targetBook.id);
      setBuilderEditingPorboId(publishedPorboId);
      setBuilderManualFile(null);
      setActiveTab('audio-manager');
      setBanner({
        type: 'success',
        text:
          mode === 'auto-or-manual' && (builderAutoRecord || builderManualFile)
            ? `পর্ব ${toBengaliDigits(builderPorboNumber)} (${builderPorboTitle}) অডিওসহ সফলভাবে পাবলিশ হয়েছে!`
            : `পর্ব ${toBengaliDigits(builderPorboNumber)} (${builderPorboTitle})-এর পাঠ্য সেভ হয়েছে।`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractFriendlyError(err),
      });
    } finally {
      builderAbortRef.current = null;
      setBuilderPublishing(false);
      setBuilderProgress(null);
    }
  };

  // --- Shared Top Portal Header ---
  const renderPortalHeader = () => (
    <header className="sticky top-0 z-30 border-b border-[#E5B869]/20 bg-[#1B110B]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/30 bg-[#2A1B12] px-3 text-xs sm:text-sm font-medium text-[#FAF0DE] hover:border-[#E5B869] hover:text-[#F5CC7B] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>মূল ওয়েবসাইটে ফিরুন</span>
          </button>

          <div className="min-w-0 hidden sm:block">
            <div className="flex items-center gap-2">
              <span className="font-literary text-lg font-bold text-[#FAF0DE] truncate">
                পুঁথিঘর
              </span>
              <span className="rounded-[3px] border border-[#E5B869]/35 bg-[#E5B869]/10 px-2 py-0.5 text-[11px] font-medium text-[#E5B869]">
                সুপার অ্যাডমিন পোর্টাল
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (authorized) setActiveTab('profile');
                }}
                title="সুপার অ্যাডমিন প্রোফাইল ও পাসওয়ার্ড সেটিংস"
                className={`inline-flex h-9 items-center gap-2 rounded-[4px] border px-2.5 text-xs transition-colors ${
                  authorized ? 'cursor-pointer' : 'cursor-default'
                } ${
                  activeTab === 'profile' && authorized
                    ? 'border-[#E5B869] bg-[#312014] text-[#F5CC7B]'
                    : 'border-[#E5B869]/20 bg-[#25170F] text-[#D8C5A8] hover:border-[#E5B869]/50 hover:text-[#FAF0DE]'
                }`}
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Admin'}
                    className="h-5 w-5 rounded-full object-cover border border-[#E5B869]/40"
                  />
                ) : (
                  <UserCircle2 className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
                )}
                <span className="hidden md:inline max-w-[180px] truncate">
                  {user.displayName || user.email}
                </span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/25 bg-[#2A1B12] px-3 text-xs font-medium text-[#FAF0DE] hover:border-red-400/60 hover:text-red-200 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>লগআউট</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );

  // --- Gate 1: Auth loading ---
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#150E09] text-[#FAF0DE]">
        {renderPortalHeader()}
        <main className="flex min-h-[calc(100vh-64px)] items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3 text-[#D8C5A8]">
            <Loader2 className="h-7 w-7 animate-spin text-[#E5B869]" />
            <p className="text-sm">অ্যাডমিন সেশন যাচাই করা হচ্ছে...</p>
          </div>
        </main>
      </div>
    );
  }

  // --- Gate 2: Not signed in — Centered Bangla Super Admin Login Card ---
  if (!user) {
    return (
      <div className="min-h-screen bg-[#150E09] text-[#FAF0DE]">
        {renderPortalHeader()}
        <main className="flex min-h-[calc(100vh-64px)] items-center justify-center px-4 py-10">
          <div className="w-full max-w-md rounded-[6px] border border-[#E5B869]/25 bg-[#1F140D] p-6 sm:p-8 shadow-2xl">
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-[6px] border border-[#E5B869]/35 bg-[#2D1D13] text-[#E5B869]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <h1 className="font-literary text-2xl font-bold text-[#FAF0DE]">
                সুপার অ্যাডমিন লগইন
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-[#CBB799]">
                শুধুমাত্র অনুমোদিত সুপার অ্যাডমিন ইমেইল দিয়েই বই ও অডিও পরিচালনা করা যাবে।
              </p>
            </div>

            {authError && (
              <div className="mb-4 flex items-start gap-2 rounded-[4px] border border-red-400/40 bg-red-950/50 p-3 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={authBusy}
              onClick={handleGoogleSignIn}
              className="flex h-11 w-full items-center justify-center gap-2.5 rounded-[4px] bg-[#E5B869] px-4 text-sm font-semibold text-[#1B110B] hover:bg-[#F1C97D] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {authBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Google দিয়ে অ্যাডমিন লগইন</span>
            </button>

            <div className="mt-5 border-t border-[#E5B869]/15 pt-4 text-center">
              <button
                type="button"
                onClick={() => setShowEmailLogin((v) => !v)}
                className="text-xs font-medium text-[#CBB799] underline-offset-4 hover:text-[#E5B869] hover:underline cursor-pointer"
              >
                {showEmailLogin
                  ? 'ইমেইল ফর্ম লুকান'
                  : 'ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন'}
              </button>
            </div>

            {showEmailLogin && (
              <form onSubmit={handleEmailSignIn} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs text-[#D8C5A8]">
                    অ্যাডমিন ইমেইল
                  </label>
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="admin@example.com"
                    className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#D8C5A8]">
                    পাসওয়ার্ড
                  </label>
                  <input
                    type="password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-[4px] border border-[#E5B869]/40 bg-[#2C1C12] text-sm font-medium text-[#FAF0DE] hover:border-[#E5B869] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>ইমেইল দিয়ে প্রবেশ করুন</span>
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  // --- Gate 3: Signed in with Non-Admin Email ---
  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#150E09] text-[#FAF0DE]">
        {renderPortalHeader()}
        <main className="flex min-h-[calc(100vh-64px)] items-center justify-center px-4 py-10">
          <div className="w-full max-w-md rounded-[6px] border border-red-400/35 bg-[#1F140D] p-7 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[6px] border border-red-400/35 bg-red-950/60 text-red-300">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-literary text-xl font-bold text-[#FAF0DE]">
              দুঃখিত, এই ইমেইলে অ্যাডমিন অ্যাক্সেস নেই।
            </h1>
            <p className="mt-2 text-xs text-[#CBB799]">
              বর্তমান লগইনকৃত ইমেইল:{' '}
              <span className="font-medium text-[#FAF0DE]">
                {user.email || 'অজানা'}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-[#9A846B]">
              অনুমোদিত সুপার অ্যাডমিন অ্যাকাউন্ট দিয়ে পুনরায় লগইন করুন।
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex h-10 items-center gap-2 rounded-[4px] bg-red-600/85 px-4 text-sm font-medium text-white hover:bg-red-600 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>লগআউট</span>
              </button>
              <button
                type="button"
                onClick={onBackToSite}
                className="inline-flex h-10 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/30 bg-[#2A1B12] px-4 text-sm font-medium text-[#FAF0DE] hover:border-[#E5B869] transition-colors cursor-pointer"
              >
                <span>মূল ওয়েবসাইটে ফিরুন</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // --- Authorized Super Admin Workspace ---
  return (
    <div className="min-h-screen bg-[#150E09] text-[#FAF0DE]">
      {renderPortalHeader()}

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Top 2-Tab Navigation Bar */}
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex flex-wrap rounded-[5px] border border-[#E5B869]/25 bg-[#1F140D] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('audio-manager')}
              className={`inline-flex items-center gap-2 rounded-[4px] px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'audio-manager'
                  ? 'bg-[#E5B869] text-[#1B110B]'
                  : 'text-[#D8C5A8] hover:text-[#FAF0DE]'
              }`}
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>বই ও অডিও ম্যানেজার</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('text-builder')}
              className={`inline-flex items-center gap-2 rounded-[4px] px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'text-builder'
                  ? 'bg-[#E5B869] text-[#1B110B]'
                  : 'text-[#D8C5A8] hover:text-[#FAF0DE]'
              }`}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>টেক্সট বিল্ডার (নতুন পর্ব)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className={`inline-flex items-center gap-2 rounded-[4px] px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'requests'
                  ? 'bg-[#E5B869] text-[#1B110B]'
                  : 'text-[#D8C5A8] hover:text-[#FAF0DE]'
              }`}
            >
              <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              <span>পাঠকদের অনুরোধ</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`inline-flex items-center gap-2 rounded-[4px] px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-[#E5B869] text-[#1B110B]'
                  : 'text-[#D8C5A8] hover:text-[#FAF0DE]'
              }`}
            >
              <UserCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>অ্যাডমিন প্রোফাইল</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCloudinaryPanelOpen((prev) => !prev);
                setCloudinaryStatusMsg(null);
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-[4px] border px-3 text-xs font-medium transition-colors cursor-pointer ${
                cloudinaryPanelOpen || activeCloudCfg.source === 'local'
                  ? 'border-[#E5B869] bg-[#2B1B11] text-[#F5CC7B]'
                  : 'border-[#E5B869]/25 bg-[#1F140D] text-[#D8C5A8] hover:border-[#E5B869] hover:text-[#FAF0DE]'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cloudinary স্টোরেজ সেটিংস</span>
              {cloudinaryPanelOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void loadBooks()}
              disabled={loadingBooks}
              className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/25 bg-[#1F140D] px-3 text-xs font-medium text-[#D8C5A8] hover:border-[#E5B869] hover:text-[#FAF0DE] transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingBooks ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>রিফ্রেশ</span>
            </button>
          </div>
        </div>

        {/* Collapsible Cloudinary Storage Settings Panel */}
        {cloudinaryPanelOpen && (
          <div className="mb-5 rounded-[5px] border border-[#E5B869]/30 bg-[#1F140D] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
                <h3 className="text-xs sm:text-sm font-semibold text-[#FAF0DE]">
                  Cloudinary স্টোরেজ অ্যাকাউন্ট সেটিংস
                </h3>
                <span
                  className={`rounded-[3px] border px-2 py-0.5 text-[11px] font-medium ${
                    activeCloudCfg.source === 'local'
                      ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                      : 'border-[#E5B869]/25 bg-[#150E09] text-[#D8C5A8]'
                  }`}
                >
                  {activeCloudCfg.source === 'local'
                    ? `কাস্টম অ্যাকাউন্ট: ${activeCloudCfg.cloudName}`
                    : `ডিফল্ট: ${activeCloudCfg.cloudName}`}
                </span>
              </div>
              <span className="text-[11px] text-[#B8A286]">
                নতুন অডিও স্বয়ংক্রিয়ভাবে ৬৪ kbps MP3 ও ছবি WebP-তে কমপ্রেস হয়
              </span>
            </div>

            <p className="text-[11px] leading-relaxed text-[#CBB799]">
              বর্তমান ফ্রি অ্যাকাউন্ট ({CLOUD_NAME} / {UPLOAD_PRESET}) পূর্ণ হলে নিচে নতুন Cloudinary অ্যাকাউন্টের Cloud Name ও Unsigned Upload Preset সংরক্ষণ করুন। আগে পাবলিশ করা বইগুলোর পুরোনো URL অক্ষুণ্ণ থাকবে।
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-[#CBB799]">
                  Cloud Name
                </label>
                <input
                  type="text"
                  value={cloudNameInput}
                  onChange={(e) => setCloudNameInput(e.target.value)}
                  placeholder={CLOUD_NAME}
                  className="h-9 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-xs sm:text-sm text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#CBB799]">
                  Unsigned Upload Preset
                </label>
                <input
                  type="text"
                  value={uploadPresetInput}
                  onChange={(e) => setUploadPresetInput(e.target.value)}
                  placeholder={UPLOAD_PRESET}
                  className="h-9 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-xs sm:text-sm text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                />
              </div>
            </div>

            {cloudinaryStatusMsg && (
              <div
                className={`flex items-start gap-2 rounded-[4px] border px-3 py-2 text-xs ${
                  cloudinaryStatusMsg.type === 'success'
                    ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-200'
                    : 'border-red-400/40 bg-red-950/45 text-red-200'
                }`}
              >
                {cloudinaryStatusMsg.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" />
                )}
                <span>{cloudinaryStatusMsg.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveCloudinarySettings}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#E5B869] px-3.5 text-xs font-semibold text-[#1B110B] hover:bg-[#F2C97D] transition-colors cursor-pointer"
              >
                <span>সংরক্ষণ করুন</span>
              </button>
              <button
                type="button"
                disabled={cloudinaryTesting}
                onClick={() => void handleTestCloudinarySettings()}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/35 bg-[#2A1B12] px-3 text-xs font-medium text-[#FAF0DE] hover:border-[#E5B869] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {cloudinaryTesting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#E5B869]" />
                )}
                <span>কানেকশন টেস্ট</span>
              </button>
              {activeCloudCfg.source === 'local' && (
                <button
                  type="button"
                  onClick={handleResetCloudinarySettings}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/20 bg-[#160E09] px-3 text-xs font-medium text-[#CBB799] hover:border-[#E5B869]/50 hover:text-[#FAF0DE] transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>ডিফল্ট রিসেট ({CLOUD_NAME})</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Status Feedback Banner */}
        {banner && (
          <div
            role="status"
            className={`mb-5 flex items-start justify-between gap-3 rounded-[5px] border px-4 py-3 text-xs sm:text-sm ${
              banner.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-100'
                : banner.type === 'error'
                  ? 'border-red-400/45 bg-red-950/50 text-red-100'
                  : 'border-[#E5B869]/40 bg-[#2A1C12] text-[#FAF0DE]'
            }`}
          >
            <div className="flex items-start gap-2">
              {banner.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="বার্তা বন্ধ করুন"
              className="text-current/70 hover:text-current cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 1: বই ও অডিও ম্যানেজার (Book-by-Book Audio Manager)       */}
        {/* ============================================================ */}
        {activeTab === 'audio-manager' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column: Book List */}
            <aside className="lg:col-span-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-literary text-base font-bold text-[#FAF0DE]">
                  বইসমূহ ({toBengaliDigits(books.length)})
                </h2>
                <button
                  type="button"
                  onClick={openNewBookForm}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#E5B869] px-3 text-xs font-semibold text-[#1B110B] hover:bg-[#F2C97D] transition-colors cursor-pointer"
                >
                  <BookPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>+ নতুন বই</span>
                </button>
              </div>

              {/* Draft / Published Filter Tabs */}
              {books.length > 0 && (
                <div className="grid grid-cols-3 gap-1 rounded-[4px] border border-[#E5B869]/20 bg-[#1B110B] p-1 text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => setBookStatusFilter('all')}
                    className={`rounded-[3px] py-1.5 transition-colors cursor-pointer ${
                      bookStatusFilter === 'all'
                        ? 'bg-[#E5B869] text-[#1B110B] font-semibold'
                        : 'text-[#CBB799] hover:text-[#FAF0DE]'
                    }`}
                  >
                    সব ({toBengaliDigits(books.length)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookStatusFilter('draft')}
                    className={`rounded-[3px] py-1.5 transition-colors cursor-pointer ${
                      bookStatusFilter === 'draft'
                        ? 'bg-amber-400 text-[#1B110B] font-semibold'
                        : 'text-[#CBB799] hover:text-[#FAF0DE]'
                    }`}
                  >
                    ড্রাফট ({toBengaliDigits(draftBooksCount)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookStatusFilter('published')}
                    className={`rounded-[3px] py-1.5 transition-colors cursor-pointer ${
                      bookStatusFilter === 'published'
                        ? 'bg-emerald-500 text-[#0B1912] font-semibold'
                        : 'text-[#CBB799] hover:text-[#FAF0DE]'
                    }`}
                  >
                    পাবলিশড ({toBengaliDigits(publishedBooksCount)})
                  </button>
                </div>
              )}

              {loadingBooks && books.length === 0 ? (
                <div className="flex items-center justify-center rounded-[5px] border border-[#E5B869]/15 bg-[#1F140D] p-10 text-xs text-[#CBB799]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#E5B869]" />
                  <span>বইয়ের তালিকা লোড হচ্ছে...</span>
                </div>
              ) : books.length === 0 ? (
                <div className="rounded-[5px] border border-dashed border-[#E5B869]/30 bg-[#1F140D] p-6 text-center">
                  <BookOpen className="mx-auto mb-2 h-7 w-7 text-[#E5B869]/70" />
                  <p className="text-sm font-medium text-[#FAF0DE]">
                    Firestore-এ এখনো কোনো বই নেই
                  </p>
                  <p className="mt-1 text-xs text-[#CBB799]">
                    উপরের “+ নতুন বই” বাটনে ক্লিক করে প্রথম বই যুক্ত করুন।
                  </p>
                </div>
              ) : filteredBooks.length === 0 ? (
                <div className="rounded-[5px] border border-dashed border-[#E5B869]/25 bg-[#1F140D] p-6 text-center text-xs text-[#CBB799]">
                  {bookStatusFilter === 'draft'
                    ? 'কোনো ড্রাফট বই নেই।'
                    : 'কোনো পাবলিশড বই নেই।'}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[68vh] overflow-y-auto pr-1">
                  {filteredBooks.map((book) => {
                    const isSelected = selectedBook?.id === book.id;
                    const total = book.porbos.length;
                    const withAudio = book.porbos.filter((p) =>
                      Boolean(p.audioUrl?.trim())
                    ).length;
                    const allDone = total > 0 && withAudio === total;
                    const isToggling = togglingPublishId === book.id;

                    return (
                      <div
                        key={book.id}
                        className={`rounded-[5px] border transition-colors ${
                          isSelected
                            ? 'border-[#E5B869] bg-[#291B11]'
                            : 'border-[#E5B869]/15 bg-[#1E130C] hover:border-[#E5B869]/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBookId(book.id);
                            setConfirmDeleteBookId(null);
                          }}
                          className="flex w-full items-start gap-3 p-3 text-left cursor-pointer"
                        >
                          <div
                            className="h-16 w-12 shrink-0 overflow-hidden rounded-[3px] border border-[#E5B869]/25 bg-[#2E1E14]"
                            style={{ backgroundColor: book.spineColor || '#4B2818' }}
                          >
                            {book.coverUrl ? (
                              <img
                                src={book.coverUrl}
                                alt={book.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#E5B869]/70">
                                <BookOpen className="h-5 w-5" />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="font-literary text-sm font-bold text-[#FAF0DE] truncate">
                                {book.title}
                              </p>
                              <span
                                className={`shrink-0 rounded-[3px] px-1.5 py-0.5 text-[10px] font-semibold ${
                                  book.published
                                    ? 'border border-emerald-500/40 bg-emerald-950/75 text-emerald-300'
                                    : 'border border-amber-400/45 bg-amber-950/75 text-amber-200'
                                }`}
                              >
                                {book.published ? 'পাবলিশড' : 'ড্রাফট'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#B8A286] truncate">
                              {book.author} • {getCategoryLabel(book.category)}
                              {book.subcategory ? ` · ${book.subcategory}` : ''}
                            </p>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[11px] font-medium ${
                                  allDone
                                    ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/35'
                                    : 'bg-[#150E09] text-[#E5B869] border border-[#E5B869]/25'
                                }`}
                              >
                                {toBengaliDigits(withAudio)}/
                                {toBengaliDigits(total)} পর্বে অডিও আছে
                              </span>
                            </div>
                          </div>
                        </button>

                        {/* Quick book row actions */}
                        <div className="flex items-center justify-between border-t border-[#E5B869]/10 px-3 py-1.5 text-[11px]">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => openEditBookForm(book)}
                              className="inline-flex items-center gap-1 text-[#CBB799] hover:text-[#E5B869] cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>সম্পাদনা</span>
                            </button>
                            {!book.published ? (
                              <button
                                type="button"
                                disabled={isToggling}
                                onClick={() =>
                                  void handleToggleBookPublished(book, true)
                                }
                                className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:text-emerald-200 disabled:opacity-50 cursor-pointer"
                              >
                                {isToggling ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Send className="h-3 w-3" />
                                )}
                                <span>পাবলিশ করুন</span>
                              </button>
                            ) : (
                              onOpenPublishedBook && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPublishedBook(book.id)}
                                  className="inline-flex items-center gap-1 text-[#CBB799] hover:text-[#E5B869] cursor-pointer"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>খুলুন</span>
                                </button>
                              )
                            )}
                          </div>

                          {confirmDeleteBookId === book.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingBusy}
                                onClick={() => void handleDeleteBook(book.id)}
                                className="rounded-[3px] bg-red-600 px-2 py-0.5 text-white hover:bg-red-500 cursor-pointer"
                              >
                                নিশ্চিত মুছুন
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBookId(null)}
                                className="text-[#CBB799] hover:text-white cursor-pointer"
                              >
                                বাতিল
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBookId(book.id)}
                              className="inline-flex items-center gap-1 text-[#9A846B] hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>মুছুন</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* Right Column: Selected Book Porbos & DeeVox Controls */}
            <section className="lg:col-span-8 space-y-4">
              {!selectedBook ? (
                <div className="rounded-[5px] border border-[#E5B869]/15 bg-[#1F140D] p-10 text-center text-sm text-[#CBB799]">
                  বাম তালিকা থেকে একটি বই নির্বাচন করুন।
                </div>
              ) : (
                <>
                  {/* Selected Book Summary + Draft/Publish Toggle + Add Porbo */}
                  <div className="rounded-[5px] border border-[#E5B869]/20 bg-[#1F140D] p-4 space-y-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-literary text-lg sm:text-xl font-bold text-[#FAF0DE] truncate">
                            {selectedBook.title}
                          </h2>
                          <span
                            className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[11px] font-semibold ${
                              selectedBook.published
                                ? 'border border-emerald-500/40 bg-emerald-950/70 text-emerald-200'
                                : 'border border-amber-400/45 bg-amber-950/75 text-amber-200'
                            }`}
                          >
                            {selectedBook.published ? (
                              <>
                                <Globe className="h-3 w-3 text-emerald-400" />
                                <span>পাবলিশড</span>
                              </>
                            ) : (
                              <>
                                <CircleDashed className="h-3 w-3 text-amber-300" />
                                <span>ড্রাফট</span>
                              </>
                            )}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#CBB799]">
                          লেখক: {selectedBook.author} • মোট{' '}
                          {toBengaliDigits(selectedBook.porbos.length)}টি পর্ব
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {selectedBook.published ? (
                          <button
                            type="button"
                            disabled={togglingPublishId === selectedBook.id}
                            onClick={() =>
                              void handleToggleBookPublished(
                                selectedBook,
                                false
                              )
                            }
                            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-amber-400/40 bg-amber-950/50 px-3 text-xs font-medium text-amber-200 hover:border-amber-300 hover:bg-amber-950/80 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            {togglingPublishId === selectedBook.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CircleDashed className="h-3.5 w-3.5" />
                            )}
                            <span>ড্রাফটে ফিরিয়ে নিন</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={togglingPublishId === selectedBook.id}
                            onClick={() =>
                              void handleToggleBookPublished(selectedBook, true)
                            }
                            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] bg-emerald-500 px-3.5 text-xs font-bold text-[#091810] hover:bg-emerald-400 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            {togglingPublishId === selectedBook.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            <span>ড্রাফট থেকে পাবলিশ করুন</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openTextBuilderForNewPorbo(selectedBook)}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-[#E5B869]/40 bg-[#2C1C12] px-3.5 text-xs font-semibold text-[#F5CC7B] hover:border-[#E5B869] hover:bg-[#382417] transition-colors cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>+ নতুন পর্ব লিখুন</span>
                        </button>
                      </div>
                    </div>

                    {!selectedBook.published && (
                      <div className="flex items-start gap-2 rounded-[4px] border border-amber-400/30 bg-amber-950/35 px-3 py-2 text-xs text-amber-100">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                        <span>
                          এই বইটি বর্তমানে <strong>ড্রাফট</strong> অবস্থায় আছে এবং পাবলিক ওয়েবসাইটে দেখা যাচ্ছে না। পর্ব ও অডিও যুক্ত করা শেষ হলে উপরের <strong>“ড্রাফট থেকে পাবলিশ করুন”</strong> বাটনে ক্লিক করুন।
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Compact DeeVox Voice & Mood Selector + Batch Auto-Record */}
                  <div className="rounded-[5px] border border-[#E5B869]/25 bg-[#23160E] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Mic
                          className="h-4 w-4 text-[#E5B869]"
                          aria-hidden="true"
                        />
                        <span className="text-xs sm:text-sm font-semibold text-[#FAF0DE]">
                          DeeVox ভয়েস ও মুড সিলেক্টর
                        </span>
                        <span className="rounded-[3px] border border-[#E5B869]/25 bg-[#160E09] px-2 py-0.5 text-[11px] text-[#D8C5A8]">
                          Accent: Bengali
                        </span>
                      </div>

                      {batchRunning ? (
                        <button
                          type="button"
                          onClick={() => batchAbortRef.current?.abort()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-red-600 px-3.5 text-xs font-semibold text-white hover:bg-red-500 transition-colors cursor-pointer"
                        >
                          <Square className="h-3 w-3 fill-current" />
                          <span>বাতিল করুন</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            isAnyAudioJobRunning ||
                            missingAudioPorbos.length === 0
                          }
                          onClick={() => void handleBatchAutoRecordMissing()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#E5B869] px-3.5 text-xs font-semibold text-[#1B110B] hover:bg-[#F3CB7F] disabled:opacity-45 transition-colors cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            সব অডিওবিহীন পর্ব একসাথে অটো-রেকর্ড করুন (
                            {toBengaliDigits(missingAudioPorbos.length)})
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] text-[#CBB799]">
                          ভয়েস (Narrator Voice)
                        </label>
                        <select
                          value={deevoxOptions.voice}
                          disabled={isAnyAudioJobRunning}
                          onChange={(e) =>
                            setDeevoxOptions((prev) => ({
                              ...prev,
                              voice: e.target.value as DeeVoxVoice,
                            }))
                          }
                          className="h-9 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-xs sm:text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                        >
                          {DEEVOX_VOICES.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.labelBn}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] text-[#CBB799]">
                          মুড / আবহ (Storytelling Mood)
                        </label>
                        <select
                          value={deevoxOptions.mood}
                          disabled={isAnyAudioJobRunning}
                          onChange={(e) =>
                            setDeevoxOptions((prev) => ({
                              ...prev,
                              mood: e.target.value as DeeVoxMood,
                            }))
                          }
                          className="h-9 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-xs sm:text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                        >
                          {DEEVOX_MOODS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.labelBn}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Batch Auto-Record Live Progress */}
                    {batchRunning && batchStatus && (
                      <div className="rounded-[4px] border border-[#E5B869]/35 bg-[#160E09] p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#F5CC7B]">
                            ব্যাচ অগ্রগতি: পর্ব{' '}
                            {toBengaliDigits(batchStatus.currentIndex)}/
                            {toBengaliDigits(batchStatus.totalCount)} —{' '}
                            {batchStatus.currentPorboTitle}
                          </span>
                          <span className="tabular-nums text-[#D8C5A8]">
                            {toBengaliDigits(
                              batchStatus.porboProgress?.percent ?? 0
                            )}
                            %
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#2D1D13]">
                          <div
                            className="h-full bg-[#E5B869] transition-all duration-300"
                            style={{
                              width: `${batchStatus.porboProgress?.percent ?? 5}%`,
                            }}
                          />
                        </div>
                        <p className="text-[11px] text-[#CBB799]">
                          {batchStatus.porboProgress?.stageBn}
                        </p>
                      </div>
                    )}

                    {/* 1-Click WAV -> MP3 Storage Optimizer Bar (visible only when book has .wav porbos) */}
                    {(wavPorbos.length > 0 || convertingWav) && (
                      <div className="rounded-[4px] border border-emerald-500/30 bg-emerald-950/25 p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs text-emerald-100">
                            <HardDrive
                              className="h-4 w-4 shrink-0 text-emerald-400"
                              aria-hidden="true"
                            />
                            <span>
                              এই বইয়ে{' '}
                              <strong>{toBengaliDigits(wavPorbos.length)}টি</strong>{' '}
                              পুরোনো WAV অডিও আছে — ৬৪ kbps MP3-তে কনভার্ট করলে প্রায় ১৫ গুণ স্টোরেজ সাশ্রয় হবে।
                            </span>
                          </div>
                          {convertingWav ? (
                            <button
                              type="button"
                              onClick={() => wavConvertAbortRef.current?.abort()}
                              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500 transition-colors cursor-pointer"
                            >
                              <Square className="h-3 w-3 fill-current" />
                              <span>বাতিল করুন</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isAnyAudioJobRunning}
                              onClick={() => void handleConvertWavPorbosToMp3()}
                              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-emerald-500 px-3 text-xs font-bold text-[#091810] hover:bg-emerald-400 disabled:opacity-45 transition-colors cursor-pointer"
                            >
                              <FileAudio className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                পুরোনো WAV অডিও MP3-তে কনভার্ট করুন (
                                {toBengaliDigits(wavPorbos.length)})
                              </span>
                            </button>
                          )}
                        </div>

                        {convertingWav && wavConvertStatus && (
                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-emerald-200">
                                কনভার্ট ({toBengaliDigits(wavConvertStatus.currentIndex)}/
                                {toBengaliDigits(wavConvertStatus.totalCount)}) —{' '}
                                {wavConvertStatus.currentTitle}
                              </span>
                              <span className="tabular-nums text-emerald-300">
                                {toBengaliDigits(wavConvertStatus.percent)}%
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#16281F]">
                              <div
                                className="h-full bg-emerald-400 transition-all duration-300"
                                style={{ width: `${wavConvertStatus.percent}%` }}
                              />
                            </div>
                            <p className="text-[11px] text-emerald-200/80">
                              {wavConvertStatus.stageBn}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Porbo Cards List */}
                  {selectedBook.porbos.length === 0 ? (
                    <div className="rounded-[5px] border border-dashed border-[#E5B869]/25 bg-[#1F140D] p-8 text-center">
                      <p className="text-sm text-[#FAF0DE]">
                        এই বইয়ে এখনো কোনো পর্ব যুক্ত করা হয়নি।
                      </p>
                      <button
                        type="button"
                        onClick={() => openTextBuilderForNewPorbo(selectedBook)}
                        className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#E5B869] px-4 text-xs font-semibold text-[#1B110B] hover:bg-[#F2C97D] cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>প্রথম পর্ব লিখুন</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedBook.porbos.map((porbo) => {
                        const hasAudio = Boolean(porbo.audioUrl?.trim());
                        const hasExactSync =
                          Array.isArray(porbo.sentenceTimings) &&
                          porbo.sentenceTimings.length > 0;
                        const totalSentences = porbo.pages.reduce(
                          (acc, pg) => acc + pg.segments.length,
                          0
                        );
                        const totalCitations = porbo.pages.reduce(
                          (acc, pg) =>
                            acc +
                            pg.segments.reduce(
                              (sAcc, seg) =>
                                sAcc + (seg.citations?.length ?? 0),
                              0
                            ),
                          0
                        );
                        const designedPagesCount = porbo.pages.filter(
                          (pg) => pg.pageType === 'designed'
                        ).length;
                        const structuredPagesCount = porbo.pages.filter(
                          (pg) => pg.pageType === 'structured'
                        ).length;
                        const uploadState = porboUploadProgress[porbo.id];
                        const isRecordingThis = recordingPorboId === porbo.id;
                        const isDragOver = dragOverPorboId === porbo.id;

                        return (
                          <div
                            key={porbo.id}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (!isAnyAudioJobRunning) {
                                setDragOverPorboId(porbo.id);
                              }
                            }}
                            onDragLeave={() => {
                              if (dragOverPorboId === porbo.id) {
                                setDragOverPorboId(null);
                              }
                            }}
                            onDrop={(e) =>
                              handlePorboDrop(e, selectedBook, porbo)
                            }
                            className={`rounded-[5px] border p-4 transition-colors ${
                              isDragOver
                                ? 'border-[#E5B869] bg-[#312014]'
                                : 'border-[#E5B869]/20 bg-[#1F140D]'
                            }`}
                          >
                            {/* Porbo Top Row */}
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-[3px] border border-[#E5B869]/30 bg-[#2C1C12] px-2 py-0.5 text-[11px] font-semibold text-[#E5B869]">
                                    পর্ব {toBengaliDigits(porbo.porboNumber)}
                                  </span>
                                  <h3 className="font-literary text-base font-bold text-[#FAF0DE]">
                                    {porbo.title}
                                  </h3>
                                  {hasAudio ? (
                                    <>
                                      <span className="inline-flex items-center gap-1 rounded-[3px] border border-emerald-500/40 bg-emerald-950/65 px-2 py-0.5 text-[11px] font-medium text-emerald-200">
                                        <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                                        <span>
                                          অডিও যুক্ত
                                          {porbo.audioDuration > 0
                                            ? ` (${formatBengaliTime(porbo.audioDuration)})`
                                            : ''}
                                        </span>
                                      </span>
                                      {hasExactSync ? (
                                        <span
                                          title={`মোট ${toBengaliDigits(porbo.sentenceTimings?.length ?? 0)}টি বাক্যের প্রকৃত টাইমস্ট্যাম্প সংরক্ষিত আছে`}
                                          className="inline-flex items-center gap-1 rounded-[3px] border border-sky-500/40 bg-sky-950/65 px-2 py-0.5 text-[11px] font-medium text-sky-200"
                                        >
                                          <CheckCircle2 className="h-3 w-3 text-sky-400" />
                                          <span>Exact Sync</span>
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 rounded-[3px] border border-amber-400/45 bg-amber-950/65 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                                          <AlertCircle className="h-3 w-3 text-amber-300" />
                                          <span>Sync বাকি</span>
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#150E09] px-2 py-0.5 text-[11px] font-medium text-[#CBB799]">
                                      <CircleDashed className="h-3 w-3" />
                                      <span>অডিও বাকি</span>
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-[11px] text-[#B8A286]">
                                  {toBengaliDigits(porbo.pages.length)}টি পৃষ্ঠা
                                  • {toBengaliDigits(totalSentences)}টি বাক্য
                                  {structuredPagesCount > 0
                                    ? ` • ${toBengaliDigits(structuredPagesCount)}টি ব্লক পেজ`
                                    : ''}
                                  {designedPagesCount > 0
                                    ? ` • ${toBengaliDigits(designedPagesCount)}টি ডিজাইনড পেজ`
                                    : ''}
                                  {totalCitations > 0
                                    ? ` • ${toBengaliDigits(totalCitations)}টি দলিল`
                                    : ''}
                                </p>
                              </div>

                              {/* Sync Fix, Edit & Delete Porbo */}
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                {hasAudio && !hasExactSync && (
                                  <button
                                    type="button"
                                    disabled={
                                      Boolean(uploadState) || isAnyAudioJobRunning
                                    }
                                    title="পাঠ্য, পৃষ্ঠা বা ছবি পরিবর্তন না করে DeeVox পার্ট-ডিউরেশন থেকে প্রকৃত বাক্য-সিঙ্ক টাইমস্ট্যাম্প পুনর্গঠন করুন"
                                    onClick={() =>
                                      void handleResyncSinglePorbo(
                                        selectedBook,
                                        porbo
                                      )
                                    }
                                    className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-amber-400/55 bg-amber-500/15 px-2.5 text-xs font-semibold text-amber-200 hover:border-amber-300 hover:bg-amber-500/25 disabled:opacity-45 transition-colors cursor-pointer"
                                  >
                                    {isRecordingThis ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <RefreshCw
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>Sync ঠিক করুন</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    openTextBuilderForEdit(selectedBook, porbo)
                                  }
                                  className="inline-flex h-8 items-center gap-1 rounded-[4px] border border-[#E5B869]/20 bg-[#271910] px-2.5 text-[#D8C5A8] hover:border-[#E5B869] hover:text-[#FAF0DE] cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  <span>পাঠ্য</span>
                                </button>

                                {confirmDeletePorboId === porbo.id ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={deletingBusy}
                                      onClick={() =>
                                        void handleDeletePorbo(
                                          selectedBook,
                                          porbo.id
                                        )
                                      }
                                      className="h-8 rounded-[4px] bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-500 cursor-pointer"
                                    >
                                      মুছুন
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmDeletePorboId(null)
                                      }
                                      className="h-8 rounded-[4px] border border-[#E5B869]/20 px-2 text-xs text-[#CBB799] cursor-pointer"
                                    >
                                      বাতিল
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmDeletePorboId(porbo.id)
                                    }
                                    aria-label="পর্ব মুছুন"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#E5B869]/20 bg-[#271910] text-[#9A846B] hover:border-red-400/50 hover:text-red-300 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Inline Audio Preview when audio exists */}
                            {hasAudio && (
                              <div className="mt-3 rounded-[4px] border border-[#E5B869]/15 bg-[#150E09] p-2.5">
                                <audio
                                  controls
                                  controlsList="nodownload noplaybackrate"
                                  preload="none"
                                  src={porbo.audioUrl}
                                  onContextMenu={(e) => e.preventDefault()}
                                  className="h-9 w-full"
                                />
                              </div>
                            )}

                            {/* Live Upload or DeeVox Auto-Record Progress */}
                            {uploadState && (
                              <div className="mt-3 rounded-[4px] border border-[#E5B869]/30 bg-[#150E09] p-3 space-y-1.5">
                                <div className="flex items-center justify-between text-xs text-[#F5CC7B]">
                                  <span>{uploadState.stageBn}</span>
                                  <span className="tabular-nums">
                                    {toBengaliDigits(uploadState.percent)}%
                                  </span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#2D1D13]">
                                  <div
                                    className="h-full bg-[#E5B869] transition-all duration-200"
                                    style={{ width: `${uploadState.percent}%` }}
                                  />
                                </div>
                              </div>
                            )}

                            {isRecordingThis && recordingProgress && (
                              <div className="mt-3 rounded-[4px] border border-[#E5B869]/40 bg-[#150E09] p-3 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-medium text-[#F5CC7B]">
                                    {recordingProgress.stageBn}
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="tabular-nums text-[#D8C5A8]">
                                      {toBengaliDigits(
                                        recordingProgress.percent
                                      )}
                                      %
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        singleAbortRef.current?.abort()
                                      }
                                      className="rounded-[3px] bg-red-600/90 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-red-500 cursor-pointer"
                                    >
                                      বাতিল
                                    </button>
                                  </div>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#2D1D13]">
                                  <div
                                    className="h-full bg-[#E5B869] transition-all duration-300"
                                    style={{
                                      width: `${recordingProgress.percent}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            )}

                            {/* 1-Click Actions Row: Manual Drag & Drop / File Picker + DeeVox Auto-Record */}
                            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              {/* 1-Click Manual Audio Drag & Drop / Picker */}
                              <label
                                className={`flex h-10 items-center justify-center gap-2 rounded-[4px] border border-dashed px-3 text-xs font-medium transition-colors ${
                                  uploadState || isAnyAudioJobRunning
                                    ? 'cursor-not-allowed border-[#E5B869]/15 bg-[#19100A] text-[#7D6852]'
                                    : 'cursor-pointer border-[#E5B869]/35 bg-[#18100A] text-[#FAF0DE] hover:border-[#E5B869] hover:bg-[#261910]'
                                }`}
                              >
                                <Upload
                                  className="h-3.5 w-3.5 text-[#E5B869]"
                                  aria-hidden="true"
                                />
                                <span>
                                  {hasAudio
                                    ? 'নতুন MP3/WAV বদলান (ড্র্যাগ বা ক্লিক)'
                                    : 'MP3/WAV আপলোড করুন (ড্র্যাগ বা ক্লিক)'}
                                </span>
                                <input
                                  type="file"
                                  accept="audio/*,.mp3,.wav,.m4a,.ogg"
                                  disabled={
                                    Boolean(uploadState) || isAnyAudioJobRunning
                                  }
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) {
                                      void handleManualAudioForPorbo(
                                        selectedBook,
                                        porbo,
                                        file
                                      );
                                    }
                                  }}
                                />
                              </label>

                              {/* 1-Click DeeVox Auto-Record */}
                              <button
                                type="button"
                                disabled={
                                  Boolean(uploadState) || isAnyAudioJobRunning
                                }
                                onClick={() =>
                                  void handleAutoRecordSinglePorbo(
                                    selectedBook,
                                    porbo
                                  )
                                }
                                className={`flex h-10 items-center justify-center gap-2 rounded-[4px] px-3 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 ${
                                  hasAudio
                                    ? 'border border-[#E5B869]/40 bg-[#2C1C12] text-[#F5CC7B] hover:border-[#E5B869]'
                                    : 'bg-[#E5B869] text-[#1B110B] hover:bg-[#F3CB7F]'
                                }`}
                              >
                                {isRecordingThis ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Mic
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>
                                  {hasAudio
                                    ? 'DeeVox দিয়ে পুনরায় অটো রেকর্ড'
                                    : 'DeeVox অটো রেকর্ড'}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: টেক্সট বিল্ডার (Write Porbo & Auto-Record in 1 Click)  */}
        {/* ============================================================ */}
        {activeTab === 'text-builder' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Form */}
            <div className="lg:col-span-7 space-y-4 rounded-[5px] border border-[#E5B869]/20 bg-[#1F140D] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5B869]/15 pb-3">
                <div>
                  <h2 className="font-literary text-lg font-bold text-[#FAF0DE]">
                    {builderEditingPorboId
                      ? 'বিদ্যমান পর্ব সম্পাদনা করুন'
                      : 'নতুন পর্ব লিখুন ও অটো রেকর্ড করুন'}
                  </h2>
                  <p className="text-xs text-[#CBB799]">
                    বাংলা গল্প পেস্ট করুন — স্বয়ংক্রিয়ভাবে পৃষ্ঠায় ভাগ হয়ে DeeVox দিয়ে অডিও তৈরি ও পাবলিশ হবে।
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setJsonImportOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5B869]/35 bg-[#2A1B12] px-2.5 py-1 text-xs font-medium text-[#F5CC7B] hover:border-[#E5B869] hover:bg-[#342114] cursor-pointer"
                  >
                    <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>JSON ইম্পোর্ট</span>
                  </button>
                  {builderEditingPorboId && (
                    <button
                      type="button"
                      onClick={() => openTextBuilderForNewPorbo()}
                      className="rounded-[4px] border border-[#E5B869]/30 px-2.5 py-1 text-xs text-[#E5B869] hover:bg-[#2C1C12] cursor-pointer"
                    >
                      + নতুন পর্ব ফর্ম
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[#D8C5A8]">
                    বই নির্বাচন করুন
                  </label>
                  <select
                    value={builderBookId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setBuilderBookId(nextId);
                      if (!builderEditingPorboId) {
                        const bk = books.find((b) => b.id === nextId);
                        const nextNum = bk
                          ? Math.max(0, ...bk.porbos.map((p) => p.porboNumber)) +
                            1
                          : 1;
                        setBuilderPorboNumber(nextNum);
                      }
                    }}
                    className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                  >
                    {books.length === 0 ? (
                      <option value="">কোনো বই নেই — আগে নতুন বই তৈরি করুন</option>
                    ) : (
                      books.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({b.published ? 'পাবলিশড' : 'ড্রাফট'} •{' '}
                          {toBengaliDigits(b.porbos.length)} পর্ব)
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#D8C5A8]">
                    পর্ব নম্বর
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={builderPorboNumber}
                    onChange={(e) =>
                      setBuilderPorboNumber(
                        Math.max(1, Number(e.target.value) || 1)
                      )
                    }
                    className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#D8C5A8]">
                    পর্বের শিরোনাম *
                  </label>
                  <input
                    type="text"
                    value={builderPorboTitle}
                    onChange={(e) => setBuilderPorboTitle(e.target.value)}
                    placeholder="যেমন: কুয়াশাচ্ছন্ন নদীর বাঁকে"
                    className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[#D8C5A8]">
                    উপশিরোনাম (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={builderPorboSubtitle}
                    onChange={(e) => setBuilderPorboSubtitle(e.target.value)}
                    placeholder="যেমন: রাতের প্রথম প্রহর"
                    className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="text-[#D8C5A8]">
                    গল্পের বাংলা পাঠ্য / TTS অডিও বিবরণ *
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-[#9A846B]">
                      নতুন পৃষ্ঠা করতে ফাঁকা লাইন বা <code className="text-[#E5B869]">---</code> ব্যবহার করুন
                    </span>
                    <button
                      type="button"
                      onClick={handleAddStructuredPageToBuilder}
                      className="inline-flex items-center gap-1 rounded-[3px] border border-emerald-400/40 bg-emerald-950/35 px-2 py-0.5 text-[11px] font-medium text-emerald-200 hover:border-emerald-400 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>স্ট্রাকচার্ড পেজ যোগ করুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddDesignedPageToBuilder}
                      className="inline-flex items-center gap-1 rounded-[3px] border border-[#E5B869]/35 bg-[#25180F] px-2 py-0.5 text-[11px] font-medium text-[#F5CC7B] hover:border-[#E5B869] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>ডিজাইনড পেজ যোগ করুন</span>
                    </button>
                  </div>
                </div>
                <textarea
                  rows={10}
                  value={builderRawText}
                  onChange={(e) => {
                    setBuilderStructuredPages(null);
                    setBuilderRawText(e.target.value);
                  }}
                  placeholder="এখানে পুরো পর্বের বাংলা গল্প পেস্ট করুন বা লিখুন। দাঁড়ি (।), প্রশ্নবোধক (?) ও বিস্ময়সূচক (!) চিহ্ন অনুযায়ী বাক্যগুলো স্বয়ংক্রিয়ভাবে সিঙ্ক হবে..."
                  className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] p-3 text-sm leading-relaxed text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                />
              </div>

              {/* Optional End-of-Porbo Takeaway & Mini-Quiz Editor */}
              <div className="rounded-[5px] border border-[#E5B869]/25 bg-[#18100A]">
                <button
                  type="button"
                  onClick={() => setBuilderReflectionOpen((o) => !o)}
                  aria-expanded={builderReflectionOpen}
                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="h-4 w-4 text-[#E5B869] shrink-0" />
                    <div className="min-w-0">
                      <span className="text-xs sm:text-sm font-semibold text-[#FAF0DE]">
                        পর্বের শিক্ষা ও মিনি-কুইজ (ঐচ্ছিক)
                      </span>
                      <p className="text-[11px] text-[#A89275] truncate">
                        {builderTakeawayBn.trim() || builderQuiz.length > 0
                          ? `${builderTakeawayBn.trim() ? 'শিক্ষা যুক্ত' : 'শিক্ষা খালি'} · ${toBengaliDigits(builderQuiz.length)}টি কুইজ প্রশ্ন`
                          : 'পর্ব শেষে শেয়ারযোগ্য কার্ড ও ২–৩টি কুইজ প্রশ্ন যুক্ত করুন'}
                      </p>
                    </div>
                  </div>
                  {builderReflectionOpen ? (
                    <ChevronUp className="h-4 w-4 text-[#CBB799] shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#CBB799] shrink-0" />
                  )}
                </button>

                {builderReflectionOpen && (
                  <div className="border-t border-[#E5B869]/18 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-[#B8A286]">
                        পর্ব শেষ হলে পাঠকের সামনে এই শিক্ষা ও কুইজ দেখাবে এবং শেয়ারযোগ্য PNG কার্ড তৈরি হবে।
                      </p>
                      <button
                        type="button"
                        onClick={handleFillSampleReflection}
                        className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5B869]/35 bg-[#25180F] px-2.5 py-1 text-[11px] font-medium text-[#F1C97A] hover:border-[#E5B869] cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>নমুনা টেমপ্লেট বসান</span>
                      </button>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <label className="text-[#D8C5A8]">
                          পর্বের মূল শিক্ষা / ভাবনা (১–২ বাক্য)
                        </label>
                        <span className="text-[11px] text-[#9A846B] tabular-nums">
                          {toBengaliDigits(builderTakeawayBn.length)} / ৬০০
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        maxLength={600}
                        value={builderTakeawayBn}
                        onChange={(e) => setBuilderTakeawayBn(e.target.value)}
                        placeholder="যেমন: সত্য ও ধৈর্যের পথে অবিচল থাকাই কঠিন সময়ে মানুষের সবচেয়ে বড় শক্তি।"
                        className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] p-2.5 text-xs sm:text-sm leading-relaxed text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#D8C5A8]">
                          মিনি-কুইজ প্রশ্ন ({toBengaliDigits(builderQuiz.length)}/৫)
                        </span>
                        <button
                          type="button"
                          disabled={builderQuiz.length >= 5}
                          onClick={handleAddBuilderQuizQuestion}
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5B869]/35 bg-[#25180F] px-2.5 py-1 text-xs font-medium text-[#FAF0DE] hover:border-[#E5B869] disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>প্রশ্ন যোগ করুন</span>
                        </button>
                      </div>

                      {builderQuiz.map((q, qIdx) => (
                        <div
                          key={qIdx}
                          className="rounded-[5px] border border-[#E5B869]/20 bg-[#140D08] p-3 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#E5B869]">
                              প্রশ্ন {toBengaliDigits(qIdx + 1)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveBuilderQuizQuestion(qIdx)}
                              aria-label="প্রশ্ন মুছুন"
                              className="inline-flex items-center gap-1 text-[11px] text-red-300/85 hover:text-red-200 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>মুছুন</span>
                            </button>
                          </div>

                          <input
                            type="text"
                            maxLength={240}
                            value={q.questionBn}
                            onChange={(e) =>
                              handleUpdateBuilderQuizQuestion(qIdx, (prev) => ({
                                ...prev,
                                questionBn: e.target.value,
                              }))
                            }
                            placeholder="বাংলায় প্রশ্ন লিখুন..."
                            className="h-9 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#1B120B] px-2.5 text-xs text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                          />

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {[0, 1, 2, 3].map((optIdx) => {
                              const optVal = q.optionsBn[optIdx] ?? '';
                              const isCorrect = q.correctIndex === optIdx;
                              return (
                                <div
                                  key={optIdx}
                                  className={`flex items-center gap-2 rounded-[4px] border px-2 py-1.5 ${
                                    isCorrect
                                      ? 'border-emerald-500/55 bg-emerald-950/35'
                                      : 'border-[#E5B869]/20 bg-[#1B120B]'
                                  }`}
                                >
                                  <input
                                    type="radio"
                                    name={`builder-quiz-correct-${qIdx}`}
                                    checked={isCorrect}
                                    onChange={() =>
                                      handleUpdateBuilderQuizQuestion(
                                        qIdx,
                                        (prev) => ({
                                          ...prev,
                                          correctIndex: optIdx,
                                        })
                                      )
                                    }
                                    title="সঠিক উত্তর হিসেবে চিহ্নিত করুন"
                                    className="h-3.5 w-3.5 accent-emerald-500 cursor-pointer shrink-0"
                                  />
                                  <input
                                    type="text"
                                    maxLength={140}
                                    value={optVal}
                                    onChange={(e) =>
                                      handleUpdateBuilderQuizQuestion(
                                        qIdx,
                                        (prev) => {
                                          const nextOpts = [
                                            prev.optionsBn[0] ?? '',
                                            prev.optionsBn[1] ?? '',
                                            prev.optionsBn[2] ?? '',
                                            prev.optionsBn[3] ?? '',
                                          ];
                                          nextOpts[optIdx] = e.target.value;
                                          return {
                                            ...prev,
                                            optionsBn: nextOpts,
                                          };
                                        }
                                      )
                                    }
                                    placeholder={`অপশন ${['ক', 'খ', 'গ', 'ঘ'][optIdx]}${optIdx < 2 ? ' *' : ' (ঐচ্ছিক)'}`}
                                    className="w-full bg-transparent text-xs text-[#FAF0DE] placeholder:text-[#7D6852] focus:outline-none"
                                  />
                                </div>
                              );
                            })}
                          </div>

                          <input
                            type="text"
                            maxLength={280}
                            value={q.explanationBn ?? ''}
                            onChange={(e) =>
                              handleUpdateBuilderQuizQuestion(qIdx, (prev) => ({
                                ...prev,
                                explanationBn: e.target.value,
                              }))
                            }
                            placeholder="উত্তরের সংক্ষিপ্ত ব্যাখ্যা (ঐচ্ছিক)..."
                            className="h-8 w-full rounded-[4px] border border-[#E5B869]/20 bg-[#1B120B] px-2.5 text-[11.5px] text-[#DFCCB1] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* DeeVox Auto-Record Toggle & Voice Options */}
              <div className="rounded-[5px] border border-[#E5B869]/25 bg-[#18100A] p-4 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={builderAutoRecord}
                    onChange={(e) => setBuilderAutoRecord(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#E5B869] cursor-pointer"
                  />
                  <div>
                    <span className="text-xs sm:text-sm font-semibold text-[#FAF0DE]">
                      পাবলিশ করার সাথে সাথে DeeVox দিয়ে অটো অডিও রেকর্ড ও যুক্ত করুন
                    </span>
                    <p className="text-[11px] text-[#B8A286]">
                      চালু থাকলে টেক্সট স্বয়ংক্রিয়ভাবে অংশে ভাগ হয়ে DeeVox দিয়ে রেকর্ড, জোড়া, Cloudinary-তে আপলোড এবং বাক্য অনুযায়ী সিঙ্ক হবে।
                    </p>
                  </div>
                </label>

                {builderAutoRecord && !builderManualFile && (
                  <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-[#CBB799]">
                        DeeVox ভয়েস
                      </label>
                      <select
                        value={deevoxOptions.voice}
                        onChange={(e) =>
                          setDeevoxOptions((prev) => ({
                            ...prev,
                            voice: e.target.value as DeeVoxVoice,
                          }))
                        }
                        className="h-9 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-2.5 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                      >
                        {DEEVOX_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.labelBn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#CBB799]">
                        মুড (Mood)
                      </label>
                      <select
                        value={deevoxOptions.mood}
                        onChange={(e) =>
                          setDeevoxOptions((prev) => ({
                            ...prev,
                            mood: e.target.value as DeeVoxMood,
                          }))
                        }
                        className="h-9 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-2.5 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                      >
                        {DEEVOX_MOODS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.labelBn}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* Optional Manual MP3 Attachment */}
                <div className="border-t border-[#E5B869]/15 pt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-[#CBB799]">
                    <FileAudio className="h-3.5 w-3.5 text-[#E5B869]" />
                    <span>
                      {builderManualFile
                        ? `নির্বাচিত ফাইল: ${builderManualFile.name}`
                        : 'অথবা আগে থেকে রেকর্ড করা MP3/WAV ফাইল যুক্ত করুন (ঐচ্ছিক)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {builderManualFile && (
                      <button
                        type="button"
                        onClick={() => setBuilderManualFile(null)}
                        className="text-xs text-red-300 hover:underline cursor-pointer"
                      >
                        সরান
                      </button>
                    )}
                    <label className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/30 bg-[#25180F] px-3 text-xs text-[#FAF0DE] hover:border-[#E5B869] cursor-pointer">
                      <Upload className="h-3 w-3" />
                      <span>ফাইল বাছাই</span>
                      <input
                        type="file"
                        accept="audio/*,.mp3,.wav,.m4a,.ogg"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          e.target.value = '';
                          setBuilderManualFile(file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Builder Live Progress */}
              {builderPublishing && builderProgress && (
                <div className="rounded-[4px] border border-[#E5B869]/40 bg-[#150E09] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#F5CC7B]">
                      {builderProgress.stageBn}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[#D8C5A8]">
                        {toBengaliDigits(builderProgress.percent)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => builderAbortRef.current?.abort()}
                        className="rounded-[3px] bg-red-600/90 px-2 py-0.5 text-[11px] text-white hover:bg-red-500 cursor-pointer"
                      >
                        বাতিল
                      </button>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#2D1D13]">
                    <div
                      className="h-full bg-[#E5B869] transition-all duration-300"
                      style={{ width: `${builderProgress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Primary + Secondary Submit Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={
                    isAnyAudioJobRunning ||
                    !builderBookId ||
                    !builderPorboTitle.trim() ||
                    builderPreviewPages.length === 0
                  }
                  onClick={() => void handlePublishFromBuilder('auto-or-manual')}
                  className="inline-flex h-11 flex-1 min-w-[220px] items-center justify-center gap-2 rounded-[4px] bg-[#E5B869] px-5 text-sm font-bold text-[#1B110B] hover:bg-[#F3CB7F] disabled:opacity-45 transition-colors cursor-pointer"
                >
                  {builderPublishing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {builderManualFile
                      ? 'অডিও আপলোড ও পাবলিশ করুন'
                      : builderAutoRecord
                        ? 'অটো অডিও তৈরি ও পাবলিশ করুন'
                        : 'পর্ব পাবলিশ করুন'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={
                    isAnyAudioJobRunning ||
                    !builderBookId ||
                    !builderPorboTitle.trim() ||
                    builderPreviewPages.length === 0
                  }
                  onClick={() => void handlePublishFromBuilder('text-only')}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-[4px] border border-[#E5B869]/35 bg-[#2A1B12] px-4 text-xs sm:text-sm font-medium text-[#FAF0DE] hover:border-[#E5B869] disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <span>শুধু টেক্সট সেভ করুন</span>
                </button>
              </div>
            </div>

            {/* Right Column: Live Page Preview & Optional Per-Page Illustrations */}
            <div className="lg:col-span-5 space-y-3 rounded-[5px] border border-[#E5B869]/20 bg-[#1F140D] p-4 sm:p-5">
              <div className="flex items-center justify-between border-b border-[#E5B869]/15 pb-3">
                <h3 className="font-literary text-base font-bold text-[#FAF0DE]">
                  লাইভ পৃষ্ঠা প্রিভিউ ({toBengaliDigits(builderPreviewPages.length)}
                  )
                </h3>
                {builderChunkCount > 0 && (
                  <span className="rounded-[3px] border border-[#E5B869]/25 bg-[#150E09] px-2 py-0.5 text-[11px] text-[#E5B869]">
                    DeeVox অংশ: {toBengaliDigits(builderChunkCount)}টি
                  </span>
                )}
              </div>

              {builderPreviewPages.length === 0 ? (
                <div className="rounded-[4px] border border-dashed border-[#E5B869]/20 bg-[#150E09] p-8 text-center text-xs text-[#9A846B]">
                  বাম পাশে বাংলা গল্প লিখলে এখানে পৃষ্ঠা অনুযায়ী বিভাজন ও ইলাস্ট্রেশন আপলোডের অপশন দেখাবে।
                </div>
              ) : (
                <div className="space-y-3 max-h-[68vh] overflow-y-auto pr-1">
                  {builderPreviewPages.map((pg, idx) => {
                    const isDesigned = pg.pageType === 'designed';
                    const isStructured = pg.pageType === 'structured';
                    const designedUrl =
                      pg.designedImageUrl || pg.illustration.imageUrl;
                    const dims = builderDesignedDimensions[idx];
                    return (
                      <div
                        key={pg.id}
                        className={`rounded-[4px] border p-3 space-y-2.5 ${
                          isStructured
                            ? 'border-emerald-400/45 bg-[#131A16]'
                            : isDesigned
                              ? 'border-[#E5B869]/45 bg-[#1B120B]'
                              : 'border-[#E5B869]/15 bg-[#160E09]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#E5B869]">
                            পৃষ্ঠা {toBengaliDigits(pg.pageNumber)} (
                            {toBengaliDigits(pg.segments.length)} বাক্য)
                          </span>

                          {/* 3-Way Page Type Selector: Normal vs Structured Blocks vs Designed Image */}
                          <div
                            role="group"
                            aria-label={`পৃষ্ঠা ${toBengaliDigits(pg.pageNumber)} ধরন`}
                            className="inline-flex rounded-[3px] border border-[#E5B869]/25 bg-[#120B07] p-0.5 text-[11px]"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                handleSwitchBuilderPageType(idx, 'normal')
                              }
                              className={`rounded-[2px] px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                                !isDesigned && !isStructured
                                  ? 'bg-[#E5B869] text-[#1B110B]'
                                  : 'text-[#CBB799] hover:text-[#FAF0DE]'
                              }`}
                            >
                              Normal
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSwitchBuilderPageType(idx, 'structured')
                              }
                              className={`rounded-[2px] px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                                isStructured
                                  ? 'bg-emerald-400 text-[#12100E]'
                                  : 'text-[#CBB799] hover:text-[#FAF0DE]'
                              }`}
                            >
                              Structured
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSwitchBuilderPageType(idx, 'designed')
                              }
                              className={`rounded-[2px] px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                                isDesigned
                                  ? 'bg-[#E5B869] text-[#1B110B]'
                                  : 'text-[#CBB799] hover:text-[#FAF0DE]'
                              }`}
                            >
                              Designed
                            </button>
                          </div>
                        </div>

                        {isStructured ? (
                          <AdminPageBlocksEditor
                            page={pg}
                            pageIdx={idx}
                            blocks={pg.blocks ?? []}
                            designStyle={pg.designStyle}
                            visualType={pg.visualType}
                            uploadingBlockId={builderBlockImgUploading}
                            onChangeBlocks={handleChangePageBlocks}
                            onChangeDesignStyle={handleChangePageDesignStyle}
                            onChangeVisualType={handleChangePageVisualType}
                            onUploadBlockImage={(pIdx, bId, file) =>
                              void handleBuilderBlockImageUpload(pIdx, bId, file)
                            }
                            onOpenMobilePreview={() =>
                              setBuilderMobilePreviewPageIdx(idx)
                            }
                          />
                        ) : isDesigned ? (
                          <AdminDesignedPageEditor
                            page={pg}
                            pageIdx={idx}
                            designedUrl={designedUrl}
                            dimensions={dims}
                            uploading={builderDesignedUploading === idx}
                            sentenceBoxes={builderSentenceBoxes}
                            onUploadImage={(file) =>
                              void handleBuilderDesignedImageUpload(idx, file)
                            }
                            onRemoveImage={() =>
                              setBuilderDesignedImages((prev) => {
                                const next = { ...prev };
                                delete next[idx];
                                return next;
                              })
                            }
                            onChangeSentenceBox={handleChangeSentenceBox}
                            onImportPageJson={handleImportDesignedPageJson}
                            onOpenMobilePreview={() =>
                              setBuilderMobilePreviewPageIdx(idx)
                            }
                          />
                        ) : (
                          <>
                            <div className="flex justify-end">
                              <label className="inline-flex h-7 items-center gap-1 rounded-[3px] border border-[#E5B869]/25 bg-[#25180F] px-2 text-[11px] text-[#D8C5A8] hover:border-[#E5B869] hover:text-[#FAF0DE] cursor-pointer">
                                {builderPageUploading === idx ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <ImagePlus className="h-3 w-3" />
                                )}
                                <span>
                                  {pg.illustration.imageUrl
                                    ? 'ছবি বদলান'
                                    : 'চিত্র যুক্ত করুন'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    void handleBuilderPageImageUpload(
                                      idx,
                                      file
                                    );
                                  }}
                                />
                              </label>
                            </div>

                            {pg.illustration.imageUrl && (
                              <div className="relative h-24 w-full overflow-hidden rounded-[3px] border border-[#E5B869]/20">
                                <img
                                  src={pg.illustration.imageUrl}
                                  alt={pg.illustration.alt}
                                  className="h-full w-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBuilderPageImages((prev) => {
                                      const next = { ...prev };
                                      delete next[idx];
                                      return next;
                                    })
                                  }
                                  aria-label="ছবি সরান"
                                  className="absolute top-1 right-1 rounded-[3px] bg-black/70 p-1 text-white hover:bg-red-600 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            )}

                            <p className="text-xs leading-relaxed text-[#E7D8C3] line-clamp-4">
                              {pg.segments.map((s) => s.text).join(' ')}
                            </p>
                          </>
                        )}

                        {/* Per-Page Source / Reference Input (never spoken by TTS) */}
                        {!isStructured && (
                          <div className="pt-1">
                            <label className="mb-1 block text-[10.5px] text-[#B8A286]">
                              সূত্র / রেফারেন্স{' '}
                              {isDesigned
                                ? '(ঐচ্ছিক — ছবির ভেতর থাকলে খালি রাখুন)'
                                : '(ঐচ্ছিক — শুধু পৃষ্ঠার নিচে দেখাবে, অডিওতে পড়া হবে না)'}
                            </label>
                            <input
                              type="text"
                              maxLength={280}
                              value={
                                builderPageSources[idx] !== undefined
                                  ? builderPageSources[idx]
                                  : (pg.sourceLine ?? '')
                              }
                              onChange={(e) =>
                                setBuilderPageSources((prev) => ({
                                  ...prev,
                                  [idx]: e.target.value,
                                }))
                              }
                              placeholder="যেমন: সূত্র: সহিহ বুখারি, হাদিস নং ৩১৯১"
                              className="h-8 w-full rounded-[3px] border border-[#E5B869]/20 bg-[#120B07] px-2.5 text-[11.5px] text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                            />
                          </div>
                        )}

                        <AdminPageCitationsPanel
                          page={pg}
                          pageIdx={idx}
                          citationsMap={builderSegmentCitations}
                          onChangeSegmentCitations={
                            handleChangeSegmentCitations
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: পাঠকদের অনুরোধ (Community Story Requests)               */}
        {/* ============================================================ */}
        {activeTab === 'requests' && (
          <AdminStoryRequestsTab onNotify={setBanner} />
        )}

        {/* ============================================================ */}
        {/* TAB 4: অ্যাডমিন প্রোফাইল ও পাসওয়ার্ড আপডেট                    */}
        {/* ============================================================ */}
        {activeTab === 'profile' && (
          <SuperAdminProfileTab
            user={user}
            revision={profileRevision}
            onUserRefreshed={(updatedUser) => {
              setUser(updatedUser);
              setProfileRevision((r) => r + 1);
            }}
            onNotify={setBanner}
          />
        )}
      </div>

      {/* ============================================================ */}
      {/* Inline Modal for "+ নতুন বই" / Edit Book                      */}
      {/* ============================================================ */}
      {bookFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[6px] border border-[#E5B869]/30 bg-[#1F140D] p-5 sm:p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#E5B869]/15 pb-3">
              <h2 className="font-literary text-lg font-bold text-[#FAF0DE]">
                {editingBookId ? 'বইয়ের তথ্য সম্পাদনা' : 'নতুন বই তৈরি করুন'}
              </h2>
              <button
                type="button"
                onClick={() => setBookFormOpen(false)}
                aria-label="বন্ধ করুন"
                className="text-[#CBB799] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBook} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs text-[#D8C5A8]">
                  বইয়ের শিরোনাম *
                </label>
                <input
                  type="text"
                  required
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  placeholder="যেমন: সুন্দরবনের নীল কুয়াশা"
                  className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#D8C5A8]">
                    লেখক *
                  </label>
                  <input
                    type="text"
                    required
                    value={bookAuthor}
                    onChange={(e) => setBookAuthor(e.target.value)}
                    placeholder="লেখকের নাম"
                    className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#D8C5A8]">
                    বিভাগ
                  </label>
                  <select
                    value={bookCategory}
                    onChange={(e) => {
                      const nextCat = e.target.value as StoryCategory;
                      setBookCategory(nextCat);
                      if (nextCat === SAHABA_CATEGORY_VALUE) {
                        setBookSubcategory((prev) =>
                          SAHABA_SUBCATEGORIES.includes(
                            prev as (typeof SAHABA_SUBCATEGORIES)[number]
                          )
                            ? prev
                            : SAHABA_SUBCATEGORIES[0]
                        );
                      } else if (nextCat === MUJIZA_CATEGORY_VALUE) {
                        setBookSubcategory((prev) =>
                          MUJIZA_SUBCATEGORIES.includes(
                            prev as (typeof MUJIZA_SUBCATEGORIES)[number]
                          )
                            ? prev
                            : ''
                        );
                      } else {
                        setBookSubcategory('');
                      }
                    }}
                    className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                  >
                    {ADMIN_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(bookCategory === SAHABA_CATEGORY_VALUE ||
                bookCategory === MUJIZA_CATEGORY_VALUE) && (
                <div>
                  <label className="mb-1 block text-xs text-[#D8C5A8]">
                    সাব-ক্যাটাগরি *
                  </label>
                  <select
                    required
                    value={bookSubcategory}
                    onChange={(e) =>
                      setBookSubcategory(e.target.value as StorySubcategory)
                    }
                    className="h-10 w-full rounded-[4px] border border-[#E5B869]/40 bg-[#150E09] px-3 text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                  >
                    <option value="" disabled>
                      সাব-ক্যাটাগরি নির্বাচন করুন
                    </option>
                    {(bookCategory === MUJIZA_CATEGORY_VALUE
                      ? MUJIZA_SUBCATEGORIES
                      : SAHABA_SUBCATEGORIES
                    ).map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs text-[#D8C5A8]">
                  উপশিরোনাম (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={bookSubtitle}
                  onChange={(e) => setBookSubtitle(e.target.value)}
                  placeholder="সংক্ষিপ্ত ট্যাগলাইন"
                  className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#D8C5A8]">
                  সংক্ষিপ্ত পরিচিতি
                </label>
                <textarea
                  rows={3}
                  value={bookDescription}
                  onChange={(e) => setBookDescription(e.target.value)}
                  placeholder="বইটির কাহিনী সংক্ষেপ..."
                  className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] p-3 text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                />
              </div>

              {/* Grand Timeline of Truth ("সত্যের মহাকাল") Optional Metadata */}
              <div className="space-y-3 rounded-[5px] border border-[#E5B869]/20 bg-[#170F0A]/90 p-3.5">
                <p className="text-xs font-semibold text-[#E5B869]">
                  সত্যের মহাকাল মেটাডেটা (ঐচ্ছিক)
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-[#D8C5A8]">
                      মহাকালের সিজন (৮ সিজন)
                    </label>
                    <select
                      value={bookTimelineEra}
                      onChange={(e) =>
                        setBookTimelineEra(e.target.value as TimelineEraId | '')
                      }
                      className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-xs sm:text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                    >
                      <option value="">নির্ধারিত নয় (স্বয়ংক্রিয়)</option>
                      {TIMELINE_ERAS.map((era) => (
                        <option key={era.id} value={era.id}>
                          {era.labelBn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-[#D8C5A8]">
                      জ্ঞানক্ষেত্র (Knowledge Domain)
                    </label>
                    <select
                      value={bookKnowledgeDomain}
                      onChange={(e) =>
                        setBookKnowledgeDomain(
                          e.target.value as KnowledgeDomain | ''
                        )
                      }
                      className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-xs sm:text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                    >
                      <option value="">নির্ধারিত নয়</option>
                      {KNOWLEDGE_DOMAINS.map((domain) => (
                        <option key={domain} value={domain}>
                          {domain}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-[#D8C5A8]">
                      সিরিজের নাম (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={bookSeriesName}
                      onChange={(e) => setBookSeriesName(e.target.value)}
                      placeholder="যেমন: খুলাফায়ে রাশেদীন"
                      className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-xs sm:text-sm text-[#FAF0DE] placeholder:text-[#846D52] focus:border-[#E5B869] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-[#D8C5A8]">
                      তথ্যসূত্র (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={bookSourceRefBn}
                      onChange={(e) => setBookSourceRefBn(e.target.value)}
                      placeholder="যেমন: তথ্যসূত্র: আর-রাহীকুল মাখতুম"
                      className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-xs sm:text-sm text-[#FAF0DE] placeholder:text-[#846D52] focus:border-[#E5B869] focus:outline-none"
                    />
                  </div>
                </div>

                {books.filter((b) => b.id !== editingBookId).length > 0 && (
                  <div>
                    <label className="mb-1 block text-xs text-[#D8C5A8]">
                      সম্পর্কিত বইসমূহ (ঐচ্ছিক)
                    </label>
                    <div className="max-h-28 overflow-y-auto rounded-[4px] border border-[#E5B869]/20 bg-[#150E09] p-2 space-y-1">
                      {books
                        .filter((b) => b.id !== editingBookId)
                        .map((other) => {
                          const checked = bookConnectedBookIds.includes(
                            other.id
                          );
                          return (
                            <label
                              key={other.id}
                              className="flex items-center gap-2 rounded-[3px] px-2 py-1 text-xs text-[#E5D3B8] hover:bg-[#23160E] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setBookConnectedBookIds((prev) =>
                                      prev.includes(other.id)
                                        ? prev
                                        : [...prev, other.id].slice(0, 20)
                                    );
                                  } else {
                                    setBookConnectedBookIds((prev) =>
                                      prev.filter((id) => id !== other.id)
                                    );
                                  }
                                }}
                                className="h-3.5 w-3.5 accent-[#E5B869]"
                              />
                              <span className="truncate">{other.title}</span>
                              {other.seriesName && (
                                <span className="shrink-0 text-[10px] text-[#A99072]">
                                  ({other.seriesName})
                                </span>
                              )}
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              {/* Cover Upload */}
              <div>
                <label className="mb-1 block text-xs text-[#D8C5A8]">
                  কভার ছবি (Cloudinary আপলোড)
                </label>
                <div className="flex items-center gap-3">
                  {bookCoverUrl && (
                    <img
                      src={bookCoverUrl}
                      alt="Cover preview"
                      className="h-16 w-12 rounded-[3px] border border-[#E5B869]/30 object-cover"
                    />
                  )}
                  <label className="inline-flex h-10 items-center gap-2 rounded-[4px] border border-dashed border-[#E5B869]/35 bg-[#150E09] px-3.5 text-xs text-[#FAF0DE] hover:border-[#E5B869] cursor-pointer">
                    {bookCoverUploadPct !== null ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5B869]" />
                        <span>
                          আপলোড হচ্ছে ({toBengaliDigits(bookCoverUploadPct)}%)
                        </span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="h-3.5 w-3.5 text-[#E5B869]" />
                        <span>
                          {bookCoverUrl ? 'কভার বদলান' : 'কভার ছবি আপলোড করুন'}
                        </span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleBookCoverUpload(file);
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Spine & Ribbon Swatches */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="mb-1.5 block text-xs text-[#D8C5A8]">
                    স্পাইন রঙ
                  </span>
                  <div className="flex items-center gap-1.5">
                    {SPINE_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setBookSpineColor(hex)}
                        aria-label={`Spine ${hex}`}
                        className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                          bookSpineColor === hex
                            ? 'border-[#E5B869] scale-110'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <span className="mb-1.5 block text-xs text-[#D8C5A8]">
                    রিবন রঙ
                  </span>
                  <div className="flex items-center gap-1.5">
                    {RIBBON_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setBookRibbonColor(hex)}
                        aria-label={`Ribbon ${hex}`}
                        className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                          bookRibbonColor === hex
                            ? 'border-[#E5B869] scale-110'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {!editingBookId && (
                <div className="flex items-start gap-2 rounded-[4px] border border-amber-400/30 bg-amber-950/35 px-3 py-2 text-xs text-amber-100">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>
                    নতুন বই প্রথমে <strong>ড্রাফট</strong> হিসেবে সংরক্ষিত হবে—সরাসরি পাবলিশ হবে না। পর্ব ও অডিও যুক্ত করার পর ড্রাফট থেকে পাবলিশ করতে পারবেন।
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5B869]/15">
                <button
                  type="button"
                  onClick={() => setBookFormOpen(false)}
                  className="h-10 rounded-[4px] border border-[#E5B869]/25 px-4 text-xs font-medium text-[#D8C5A8] hover:text-white cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingBook || bookCoverUploadPct !== null}
                  className="inline-flex h-10 items-center gap-2 rounded-[4px] bg-[#E5B869] px-5 text-xs sm:text-sm font-bold text-[#1B110B] hover:bg-[#F3CB7F] disabled:opacity-50 cursor-pointer"
                >
                  {savingBook && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {editingBookId ? 'আপডেট করুন' : 'ড্রাফট হিসেবে সংরক্ষণ করুন'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AdminJsonImportModal
        isOpen={jsonImportOpen}
        defaultPorboNumber={builderPorboNumber}
        onClose={() => setJsonImportOpen(false)}
        onImport={handleImportPorboJson}
      />

      <AdminDesignedMobilePreviewModal
        page={
          builderMobilePreviewPageIdx !== null
            ? (builderPreviewPages[builderMobilePreviewPageIdx] ?? null)
            : null
        }
        porboNumber={builderPorboNumber}
        porboTitle={builderPorboTitle}
        onClose={() => setBuilderMobilePreviewPageIdx(null)}
      />

      <AdminStructuredMobilePreviewModal
        page={
          builderMobilePreviewPageIdx !== null
            ? (builderPreviewPages[builderMobilePreviewPageIdx] ?? null)
            : null
        }
        porboNumber={builderPorboNumber}
        porboTitle={builderPorboTitle}
        onClose={() => setBuilderMobilePreviewPageIdx(null)}
      />
    </div>
  );
}

export const AdminPortalPage = AdminCreatorStudio;
