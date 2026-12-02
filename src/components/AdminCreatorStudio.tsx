import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Edit3,
  FileAudio,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogOut,
  Mic,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  clearStoredCloudinaryConfig,
  getActiveCloudinaryConfig,
  saveStoredCloudinaryConfig,
  testCloudinaryConnection,
  uploadAudioToCloudinary,
  uploadImageToCloudinary,
} from '../lib/cloudinary';
import {
  getAdminEmail,
  getFirebaseRuntimeStatus,
  isAdminUser,
  isFirebaseConfigured,
  signInAdminWithEmailPassword,
  signInAdminWithGoogle,
  signOutAdmin,
  subscribeToAuth,
  testConnection,
} from '../lib/firebase';
import { ALL_STORIES } from '../data/storyData';
import {
  deleteBookFromFirestore,
  deletePorboFromFirestore,
  fetchAdminBooksWithPorbos,
  publishPorboToFirestore,
  recalculatePageTimestampsForDuration,
  saveBookToFirestore,
  seedDemoBooksToFirestore,
  splitBengaliTextIntoPages,
  type AdminBookRecord,
  type FirestorePorboDoc,
} from '../lib/storyRepository';
import type {
  BookPage,
  StoryCategory,
  WoodcutSceneId,
} from '../types/story';
import { formatBengaliTime, toBengaliDigits } from '../utils/bengali';
import { parseSubtitleFile } from '../utils/subtitleParser';

type StudioTab = 'books' | 'publisher' | 'settings';

interface AdminCreatorStudioProps {
  isOpen: boolean;
  onClose: () => void;
  onCatalogUpdated: () => Promise<void>;
  onOpenPublishedBook?: (bookId: string, porboId?: string) => void;
}

const CATEGORY_OPTIONS: StoryCategory[] = [
  'অ্যাডভেঞ্চার',
  'রহস্য',
  'ভৌতিক',
  'রূপকথা',
  'ইতিহাস',
];

const SPINE_SWATCHES = [
  '#4B2818',
  '#1F3A36',
  '#4E1E22',
  '#232E47',
  '#3D2B4C',
  '#5A391A',
];

const RIBBON_SWATCHES = [
  '#B5382B',
  '#C9963B',
  '#2F7B6C',
  '#9A3E52',
  '#D47A2A',
];

const WOODCUT_OPTIONS: { id: WoodcutSceneId; label: string }[] = [
  { id: 'compass_chart', label: 'কম্পাস ও মানচিত্র' },
  { id: 'lantern_signal', label: 'নদীর লণ্ঠন সংকেত' },
  { id: 'blue_mist_trees', label: 'নীল কুয়াশা অরণ্য' },
  { id: 'palm_manuscript', label: 'প্রাচীন তালপাতার পুঁথি' },
  { id: 'golpata_wind', label: 'গোলপাতার ঝড়' },
  { id: 'cabin_lantern', label: 'নৌকার কুপি বাতি' },
  { id: 'luminous_tide', label: 'জোৎস্না ও জোয়ার' },
  { id: 'passur_dawn', label: 'ভোরের নদীঘাট' },
];

async function measureAudioBlobDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'metadata';
    const cleanup = (dur: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(dur) && dur > 0 ? dur : 0);
    };
    audio.onloadedmetadata = () => cleanup(audio.duration);
    audio.onerror = () => cleanup(0);
    audio.src = url;
  });
}

export const AdminCreatorStudio: React.FC<AdminCreatorStudioProps> = ({
  isOpen,
  onClose,
  onCatalogUpdated,
  onOpenPublishedBook,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [activeTab, setActiveTab] = useState<StudioTab>('books');
  const [adminBooks, setAdminBooks] = useState<AdminBookRecord[]>([]);
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [studioNotice, setStudioNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // --- Book Editor State ---
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bookTitle, setBookTitle] = useState('');
  const [bookSubtitle, setBookSubtitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookIllustrator, setBookIllustrator] = useState('পুঁথিঘর স্টুডিও');
  const [bookCategory, setBookCategory] = useState<StoryCategory>('অ্যাডভেঞ্চার');
  const [bookDescription, setBookDescription] = useState('');
  const [bookCoverUrl, setBookCoverUrl] = useState('');
  const [bookSpineColor, setBookSpineColor] = useState('#4B2818');
  const [bookRibbonColor, setBookRibbonColor] = useState('#B5382B');
  const [bookPublished, setBookPublished] = useState(true);
  const [coverUploadPct, setCoverUploadPct] = useState<number | null>(null);
  const [savingBook, setSavingBook] = useState(false);
  const [seedingDemoBooks, setSeedingDemoBooks] = useState(false);
  const [confirmDeleteBookId, setConfirmDeleteBookId] = useState<string | null>(
    null
  );

  // --- One-Click Porbo Publisher State ---
  const [selectedBookId, setSelectedBookId] = useState<string>('');
  const [editingPorboId, setEditingPorboId] = useState<string | null>(null);
  const [porboNumber, setPorboNumber] = useState<number>(1);
  const [porboTitle, setPorboTitle] = useState('');
  const [porboSubtitle, setPorboSubtitle] = useState('');
  const [porboSummary, setPorboSummary] = useState('');
  const [rawStoryText, setRawStoryText] = useState('');
  const [pages, setPages] = useState<BookPage[]>([]);
  const [pageUploadPct, setPageUploadPct] = useState<Record<number, number>>({});
  const [porboAudioUrl, setPorboAudioUrl] = useState('');
  const [porboAudioDuration, setPorboAudioDuration] = useState<number>(0);
  const [audioSourceLabel, setAudioSourceLabel] = useState<string>('');
  const [audioWorkingState, setAudioWorkingState] = useState<string | null>(null);
  const [audioUploadPct, setAudioUploadPct] = useState<number | null>(null);
  const [geminiVoice, setGeminiVoice] = useState<'Charon' | 'Fenrir'>('Charon');
  const [edgeVoice, setEdgeVoice] = useState<
    'bn-BD-PradeepNeural' | 'bn-IN-BashkarNeural'
  >('bn-BD-PradeepNeural');
  const [porboPublished, setPorboPublished] = useState(true);
  const [publishingPorbo, setPublishingPorbo] = useState(false);
  const [confirmDeletePorboId, setConfirmDeletePorboId] = useState<string | null>(
    null
  );

  // --- Cloudinary & Firebase Config State ---
  const [cloudNameInput, setCloudNameInput] = useState('');
  const [uploadPresetInput, setUploadPresetInput] = useState('');
  const [cloudTestLoading, setCloudTestLoading] = useState(false);
  const [cloudTestResult, setCloudTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [fbStatus, setFbStatus] = useState(() => getFirebaseRuntimeStatus());
  const [checkingFb, setCheckingFb] = useState(false);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const subtitleFileInputRef = useRef<HTMLInputElement>(null);

  const adminEmail = getAdminEmail();
  const isAuthorizedAdmin = isAdminUser(user);

  const activeCloudinary = useMemo(
    () => getActiveCloudinaryConfig(),
    // Re-read when config inputs or test result change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cloudNameInput, uploadPresetInput, cloudTestResult, isOpen]
  );

  useEffect(() => {
    const unsub = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const cfg = getActiveCloudinaryConfig();
    setCloudNameInput(cfg.cloudName);
    setUploadPresetInput(cfg.uploadPreset);
    setFbStatus(getFirebaseRuntimeStatus());
    setStudioNotice(null);
  }, [isOpen]);

  const loadAdminCatalog = useCallback(async () => {
    if (!isFirebaseConfigured || !isAuthorizedAdmin) return;
    setLoadingBooks(true);
    try {
      const list = await fetchAdminBooksWithPorbos();
      setAdminBooks(list);
      if (list.length > 0 && !selectedBookId) {
        setSelectedBookId(list[0].id);
        setPorboNumber(list[0].porbos.length + 1);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStudioNotice({
        type: 'error',
        text: `Firestore বই লোড করা যায়নি: ${msg.slice(0, 160)}`,
      });
    } finally {
      setLoadingBooks(false);
    }
  }, [isAuthorizedAdmin, selectedBookId]);

  useEffect(() => {
    if (isOpen && isAuthorizedAdmin) {
      void loadAdminCatalog();
    }
  }, [isOpen, isAuthorizedAdmin, loadAdminCatalog]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const selectedBook = useMemo(
    () => adminBooks.find((b) => b.id === selectedBookId) ?? null,
    [adminBooks, selectedBookId]
  );

  if (!isOpen) return null;

  // --- Auth Handlers ---
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInAdminWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setAuthError(
        msg.includes('popup-closed-by-user')
          ? 'Google সাইন-ইন পপআপ বন্ধ করা হয়েছে। আবার চেষ্টা করুন।'
          : `সাইন-ইন ব্যর্থ হয়েছে: ${msg}`
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInAdminWithEmailPassword(loginEmail, loginPassword);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setAuthError(`ইমেইল সাইন-ইন ব্যর্থ হয়েছে: ${msg}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutAdmin();
    setAdminBooks([]);
    setStudioNotice(null);
  };

  // --- Book CRUD Handlers ---
  const resetBookForm = () => {
    setEditingBookId(null);
    setBookTitle('');
    setBookSubtitle('');
    setBookAuthor('');
    setBookIllustrator('পুঁথিঘর স্টুডিও');
    setBookCategory('অ্যাডভেঞ্চার');
    setBookDescription('');
    setBookCoverUrl('');
    setBookSpineColor('#4B2818');
    setBookRibbonColor('#B5382B');
    setBookPublished(true);
    setCoverUploadPct(null);
  };

  const startEditBook = (book: AdminBookRecord) => {
    setEditingBookId(book.id);
    setBookTitle(book.title);
    setBookSubtitle(book.subtitle);
    setBookAuthor(book.author);
    setBookIllustrator(book.illustrator || 'পুঁথিঘর স্টুডিও');
    setBookCategory(book.category);
    setBookDescription(book.description);
    setBookCoverUrl(book.coverUrl);
    setBookSpineColor(book.spineColor || '#4B2818');
    setBookRibbonColor(book.ribbonColor || '#B5382B');
    setBookPublished(book.published);
    setActiveTab('books');
  };

  const handleCoverFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStudioNotice(null);
    setCoverUploadPct(5);
    try {
      const uploaded = await uploadImageToCloudinary(file, {
        folder: 'puthighor/covers',
        onProgress: (pct) => setCoverUploadPct(pct),
      });
      setBookCoverUrl(uploaded.secureUrl);
      setStudioNotice({
        type: 'success',
        text: 'বইয়ের কভার ছবি Cloudinary-তে স্থায়ীভাবে আপলোড হয়েছে।',
      });
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'কভার আপলোড ব্যর্থ হয়েছে।',
      });
    } finally {
      setCoverUploadPct(null);
    }
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setStudioNotice(null);
    setSavingBook(true);
    try {
      const existing = editingBookId
        ? adminBooks.find((b) => b.id === editingBookId)
        : undefined;
      const savedId = await saveBookToFirestore(
        {
          id: editingBookId ?? undefined,
          title: bookTitle,
          subtitle: bookSubtitle,
          author: bookAuthor,
          illustrator: bookIllustrator,
          category: bookCategory,
          coverUrl: bookCoverUrl,
          description: bookDescription,
          spineColor: bookSpineColor,
          ribbonColor: bookRibbonColor,
          published: bookPublished,
          existingTotalPorbos: existing?.porbos.length ?? 0,
        },
        user
      );

      await loadAdminCatalog();
      await onCatalogUpdated();
      setSelectedBookId(savedId);
      setStudioNotice({
        type: 'success',
        text: editingBookId
          ? 'বইয়ের তথ্য Firestore-এ আপডেট হয়েছে।'
          : 'নতুন বই ৩ডি বুকশেলফে সংরক্ষিত হয়েছে! এখন পর্ব যোগ করুন।',
      });
      resetBookForm();
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message.slice(0, 220)
            : 'বই সংরক্ষণ করা যায়নি।',
      });
    } finally {
      setSavingBook(false);
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    setStudioNotice(null);
    try {
      await deleteBookFromFirestore(bookId);
      setConfirmDeleteBookId(null);
      if (selectedBookId === bookId) setSelectedBookId('');
      await loadAdminCatalog();
      await onCatalogUpdated();
      setStudioNotice({
        type: 'success',
        text: 'বই এবং এর সকল পর্ব Firestore থেকে মুছে ফেলা হয়েছে।',
      });
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'বই মুছা যায়নি।',
      });
    }
  };

  const handleSeedDemoBooks = async () => {
    if (!user) return;
    setStudioNotice(null);
    setSeedingDemoBooks(true);
    try {
      const res = await seedDemoBooksToFirestore(ALL_STORIES, user);
      await loadAdminCatalog();
      await onCatalogUpdated();
      setStudioNotice({
        type: 'success',
        text:
          res.createdBooks > 0
            ? `${toBengaliDigits(res.createdBooks)}টি ডেমো বই ও ${toBengaliDigits(res.createdPorbos)}টি পর্ব সফলভাবে Firestore-এ সিড করা হয়েছে!${
                res.skippedBooks > 0
                  ? ` (${toBengaliDigits(res.skippedBooks)}টি আগেই ছিল)`
                  : ''
              }`
            : `সকল ডেমো বই (${toBengaliDigits(res.skippedBooks)}টি) ইতিমধ্যেই Firestore-এ সংরক্ষিত আছে।`,
      });
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text:
          err instanceof Error
            ? `ডেমো বই সিড করা যায়নি: ${err.message.slice(0, 220)}`
            : 'ডেমো বই সিড করা যায়নি।',
      });
    } finally {
      setSeedingDemoBooks(false);
    }
  };

  // --- Porbo Publisher Handlers ---
  const resetPorboForm = (nextNum?: number) => {
    setEditingPorboId(null);
    setPorboNumber(nextNum ?? (selectedBook?.porbos.length ?? 0) + 1);
    setPorboTitle('');
    setPorboSubtitle('');
    setPorboSummary('');
    setRawStoryText('');
    setPages([]);
    setPorboAudioUrl('');
    setPorboAudioDuration(0);
    setAudioSourceLabel('');
    setPorboPublished(true);
  };

  const startEditPorbo = (p: FirestorePorboDoc) => {
    setEditingPorboId(p.id);
    setPorboNumber(p.porboNumber);
    setPorboTitle(p.title);
    setPorboSubtitle(p.subtitle);
    setPorboSummary(p.summary);
    setPages(p.pages);
    setRawStoryText(
      p.pages
        .map((pg) => pg.segments.map((s) => s.text).join(' '))
        .join('\n\n---\n\n')
    );
    setPorboAudioUrl(p.audioUrl);
    setPorboAudioDuration(p.audioDuration);
    setAudioSourceLabel(p.audioUrl ? 'সংরক্ষিত Cloudinary অডিও' : '');
    setPorboPublished(p.published);
    setActiveTab('publisher');
  };

  const handleAutoSplitPages = () => {
    setStudioNotice(null);
    const generated = splitBengaliTextIntoPages(rawStoryText, porboNumber, 4);
    if (generated.length === 0) {
      setStudioNotice({
        type: 'error',
        text: 'পৃষ্ঠা তৈরির জন্য আগে বাংলা গল্পের পাঠ্য পেস্ট করুন।',
      });
      return;
    }
    const synced =
      porboAudioDuration > 0
        ? recalculatePageTimestampsForDuration(generated, porboAudioDuration)
        : generated;
    setPages(synced);
    setStudioNotice({
      type: 'success',
      text: `গল্পটি স্বয়ংক্রিয়ভাবে ${toBengaliDigits(synced.length)}টি সচিত্র পৃষ্ঠায় বিভক্ত হয়েছে।`,
    });
  };

  const handlePageImageUpload = async (
    pageIndex: number,
    file: File | undefined
  ) => {
    if (!file) return;
    setStudioNotice(null);
    setPageUploadPct((prev) => ({ ...prev, [pageIndex]: 5 }));
    try {
      const uploaded = await uploadImageToCloudinary(file, {
        folder: 'puthighor/pages',
        onProgress: (pct) =>
          setPageUploadPct((prev) => ({ ...prev, [pageIndex]: pct })),
      });
      setPages((prev) =>
        prev.map((pg, idx) =>
          idx === pageIndex
            ? {
                ...pg,
                illustration: {
                  ...pg.illustration,
                  imageUrl: uploaded.secureUrl,
                },
              }
            : pg
        )
      );
      setStudioNotice({
        type: 'success',
        text: `পৃষ্ঠা ${toBengaliDigits(pageIndex + 1)}-এর চিত্র Cloudinary-তে আপলোড হয়েছে।`,
      });
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'পৃষ্ঠার ছবি আপলোড ব্যর্থ হয়েছে।',
      });
    } finally {
      setPageUploadPct((prev) => {
        const copy = { ...prev };
        delete copy[pageIndex];
        return copy;
      });
    }
  };

  const ensurePagesReady = (): BookPage[] => {
    if (pages.length > 0) return pages;
    const auto = splitBengaliTextIntoPages(rawStoryText, porboNumber, 4);
    if (auto.length > 0) {
      setPages(auto);
      return auto;
    }
    return [];
  };

  const applyUploadedAudioAndSync = (
    secureUrl: string,
    durationSec: number,
    label: string,
    basePages: BookPage[]
  ) => {
    const safeDur = Math.max(1, Number(durationSec.toFixed(2)));
    setPorboAudioUrl(secureUrl);
    setPorboAudioDuration(safeDur);
    setAudioSourceLabel(label);
    if (basePages.length > 0) {
      setPages(recalculatePageTimestampsForDuration(basePages, safeDur));
    }
  };

  /** Option A: Upload DeeVox or local MP3/WAV directly to Cloudinary */
  const handleDeeVoxAudioUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const currentPages = ensurePagesReady();
    setStudioNotice(null);
    setAudioWorkingState('DeeVox / MP3 অডিও Cloudinary-তে আপলোড হচ্ছে...');
    setAudioUploadPct(5);
    try {
      const localDur = await measureAudioBlobDuration(file);
      const uploaded = await uploadAudioToCloudinary(file, {
        folder: 'puthighor/audio',
        fileName: file.name,
        onProgress: (pct) => setAudioUploadPct(pct),
      });
      const finalDuration =
        uploaded.duration > 0 ? uploaded.duration : localDur || 30;
      applyUploadedAudioAndSync(
        uploaded.secureUrl,
        finalDuration,
        `DeeVox / MP3: ${file.name}`,
        currentPages
      );
      setStudioNotice({
        type: 'success',
        text: `অডিও Cloudinary-তে স্থায়ীভাবে আপলোড হয়েছে (${formatBengaliTime(finalDuration)}) এবং সকল বাক্যের টাইমস্ট্যাম্প সিঙ্ক করা হয়েছে।`,
      });
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'অডিও আপলোড ব্যর্থ হয়েছে।',
      });
    } finally {
      setAudioWorkingState(null);
      setAudioUploadPct(null);
    }
  };

  /** Optional .vtt / .srt subtitle import to refine timestamps */
  const handleSubtitleImport = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const currentPages = ensurePagesReady();
    if (currentPages.length === 0) {
      setStudioNotice({
        type: 'error',
        text: 'সাবটাইটেল প্রয়োগ করার আগে গল্পের পাঠ্য বিভক্ত করুন।',
      });
      return;
    }
    try {
      const text = await file.text();
      const { cues } = parseSubtitleFile(text, file.name);
      if (cues.length === 0) {
        throw new Error('বৈধ কোনো টাইমস্ট্যাম্প পাওয়া যায়নি।');
      }
      const totalSegs = currentPages.reduce((sum, p) => sum + p.segments.length, 0);
      let cursor = 0;
      const updated = currentPages.map((pg) => ({
        ...pg,
        segments: pg.segments.map((seg) => {
          const cueIdx = Math.min(
            cues.length - 1,
            Math.floor((cursor / Math.max(1, totalSegs)) * cues.length)
          );
          cursor += 1;
          const cue = cues[cueIdx];
          return {
            ...seg,
            startTime: Number(cue.startTime.toFixed(2)),
            endTime: Number(Math.max(cue.startTime + 0.3, cue.endTime).toFixed(2)),
          };
        }),
      }));
      const lastCueEnd = cues[cues.length - 1]?.endTime ?? porboAudioDuration;
      setPages(updated);
      if (lastCueEnd > porboAudioDuration) {
        setPorboAudioDuration(Number(lastCueEnd.toFixed(2)));
      }
      setStudioNotice({
        type: 'success',
        text: `${file.name} থেকে ${toBengaliDigits(cues.length)}টি টাইমস্ট্যাম্প সিঙ্ক করা হয়েছে।`,
      });
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'সাবটাইটেল পড়া যায়নি।',
      });
    }
  };

  /** Option B: Auto-generate emotional male Bengali audio via Gemini TTS -> Cloudinary */
  const handleGenerateGeminiTtsToCloudinary = async () => {
    const currentPages = ensurePagesReady();
    if (currentPages.length === 0) {
      setStudioNotice({
        type: 'error',
        text: 'অডিও তৈরি করার আগে বাংলা গল্পের পাঠ্য লিখুন বা পেস্ট করুন।',
      });
      return;
    }

    const fullText = currentPages
      .flatMap((pg) => pg.segments.map((s) => s.text))
      .join(' ');

    setStudioNotice(null);
    setAudioWorkingState('Gemini TTS দিয়ে আবেগঘন পুরুষ কণ্ঠে অডিও তৈরি হচ্ছে...');
    setAudioUploadPct(null);
    try {
      const resp = await fetch('/api/gemini-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: fullText,
          voiceName: geminiVoice,
          style:
            'Deep, warm, emotionally expressive Bangladeshi Bengali male radio-drama storyteller with calm pacing and natural breath pauses',
        }),
      });

      if (!resp.ok) {
        const errJson = (await resp.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(
          errJson.error || `Gemini TTS ত্রুটি (HTTP ${resp.status})`
        );
      }

      const headerDur = Number(resp.headers.get('X-Audio-Duration') || '0');
      const wavBlob = await resp.blob();
      const measuredDur =
        headerDur > 0 ? headerDur : await measureAudioBlobDuration(wavBlob);

      setAudioWorkingState('তৈরিকৃত Gemini অডিও Cloudinary-তে আপলোড হচ্ছে...');
      setAudioUploadPct(10);

      const uploaded = await uploadAudioToCloudinary(wavBlob, {
        folder: 'puthighor/audio',
        fileName: `porbo-${porboNumber}-gemini-${geminiVoice.toLowerCase()}.wav`,
        onProgress: (pct) => setAudioUploadPct(pct),
      });

      const finalDur =
        uploaded.duration > 0 ? uploaded.duration : measuredDur || 25;
      applyUploadedAudioAndSync(
        uploaded.secureUrl,
        finalDur,
        `Gemini TTS (${geminiVoice}) → Cloudinary`,
        currentPages
      );
      setStudioNotice({
        type: 'success',
        text: `Gemini TTS অডিও তৈরি হয়ে Cloudinary-তে সংরক্ষিত হয়েছে (${formatBengaliTime(finalDur)}) ও টাইমস্ট্যাম্প সিঙ্ক সম্পন্ন!`,
      });
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Gemini TTS অডিও তৈরি ব্যর্থ হয়েছে।',
      });
    } finally {
      setAudioWorkingState(null);
      setAudioUploadPct(null);
    }
  };

  /** Option C: Free Unlimited HD Male Edge Neural MP3 -> Cloudinary */
  const handleGenerateEdgeNeuralToCloudinary = async () => {
    const currentPages = ensurePagesReady();
    if (currentPages.length === 0) {
      setStudioNotice({
        type: 'error',
        text: 'অডিও তৈরি করার আগে বাংলা গল্পের পাঠ্য লিখুন বা পেস্ট করুন।',
      });
      return;
    }

    const segmentsPayload = currentPages.flatMap((pg) =>
      pg.segments.map((seg) => ({
        id: seg.id,
        text: seg.text,
        mood: seg.mood ?? 'narration',
      }))
    );

    setStudioNotice(null);
    setAudioWorkingState(
      `ফ্রি HD পুরুষ কণ্ঠ (${edgeVoice === 'bn-BD-PradeepNeural' ? 'Pradeep' : 'Bashkar'}) MP3 তৈরি হচ্ছে...`
    );
    setAudioUploadPct(null);
    try {
      const ttsRes = await fetch('/api/bengali-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voice: edgeVoice,
          segments: segmentsPayload,
        }),
      });

      if (!ttsRes.ok) {
        const errJson = (await ttsRes.json().catch(() => ({}))) as {
          error?: string;
          details?: string;
        };
        throw new Error(
          errJson.details || errJson.error || `Edge-TTS ত্রুটি (HTTP ${ttsRes.status})`
        );
      }

      const data = (await ttsRes.json()) as {
        audioUrl: string;
        durationSec: number;
        segmentTimings?: { id: string; startSec: number; endSec: number }[];
      };

      const mp3Res = await fetch(data.audioUrl);
      if (!mp3Res.ok) {
        throw new Error('তৈরিকৃত MP3 অডিও ডাউনলোড করা যায়নি।');
      }
      const mp3Blob = await mp3Res.blob();

      setAudioWorkingState('HD 96kbps MP3 Cloudinary-তে স্থায়ীভাবে আপলোড হচ্ছে...');
      setAudioUploadPct(10);

      const uploaded = await uploadAudioToCloudinary(mp3Blob, {
        folder: 'puthighor/audio',
        fileName: `porbo-${porboNumber}-${edgeVoice.toLowerCase()}.mp3`,
        onProgress: (pct) => setAudioUploadPct(pct),
      });

      const finalDur =
        uploaded.duration > 0 ? uploaded.duration : data.durationSec || 25;

      // Apply exact neural segment timings if returned!
      let syncedPages = currentPages;
      if (data.segmentTimings && data.segmentTimings.length > 0) {
        const timingMap = new Map(
          data.segmentTimings.map((t) => [t.id, t] as const)
        );
        syncedPages = currentPages.map((pg) => ({
          ...pg,
          segments: pg.segments.map((seg) => {
            const exact = timingMap.get(seg.id);
            return exact
              ? {
                  ...seg,
                  startTime: Number(exact.startSec.toFixed(2)),
                  endTime: Number(exact.endSec.toFixed(2)),
                }
              : seg;
          }),
        }));
      } else {
        syncedPages = recalculatePageTimestampsForDuration(currentPages, finalDur);
      }

      setPorboAudioUrl(uploaded.secureUrl);
      setPorboAudioDuration(Number(finalDur.toFixed(2)));
      setAudioSourceLabel(
        `HD Neural (${edgeVoice === 'bn-BD-PradeepNeural' ? 'Pradeep' : 'Bashkar'}) → Cloudinary`
      );
      setPages(syncedPages);

      setStudioNotice({
        type: 'success',
        text: `ফ্রি HD MP3 তৈরি হয়ে Cloudinary-তে আপলোড হয়েছে (${formatBengaliTime(finalDur)}) ও নিখুঁত বাক্য-টাইমস্ট্যাম্প সিঙ্ক সম্পন্ন!`,
      });
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'HD Neural MP3 তৈরি বা আপলোড ব্যর্থ হয়েছে।',
      });
    } finally {
      setAudioWorkingState(null);
      setAudioUploadPct(null);
    }
  };

  /** Final One-Click Publish to Firestore */
  const handlePublishPorbo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedBook) {
      setStudioNotice({
        type: 'error',
        text: 'অনুগ্রহ করে প্রথমে একটি বই নির্বাচন বা তৈরি করুন।',
      });
      return;
    }
    const finalPages = ensurePagesReady();
    if (finalPages.length === 0) {
      setStudioNotice({
        type: 'error',
        text: 'পর্বের পাঠ্য পেস্ট করে পৃষ্ঠায় বিভক্ত করুন।',
      });
      return;
    }

    setStudioNotice(null);
    setPublishingPorbo(true);
    try {
      const syncedPages =
        porboAudioDuration > 0
          ? finalPages
          : recalculatePageTimestampsForDuration(
              finalPages,
              finalPages[finalPages.length - 1]?.segments[
                finalPages[finalPages.length - 1].segments.length - 1
              ]?.endTime ?? 30
            );

      const newCount = editingPorboId
        ? selectedBook.porbos.length
        : selectedBook.porbos.length + 1;

      const publishedPorboId = await publishPorboToFirestore(
        selectedBook.id,
        {
          id: editingPorboId ?? undefined,
          porboNumber,
          title: porboTitle || `পর্ব ${toBengaliDigits(porboNumber)}`,
          subtitle: porboSubtitle,
          summary: porboSummary,
          audioUrl: porboAudioUrl,
          audioDuration: porboAudioDuration,
          pages: syncedPages,
          published: porboPublished,
        },
        newCount,
        user
      );

      await loadAdminCatalog();
      await onCatalogUpdated();

      setStudioNotice({
        type: 'success',
        text: `পর্ব ${toBengaliDigits(porboNumber)} সফলভাবে Firestore-এ প্রকাশিত হয়েছে! পাঠকেরা এখন জিরো-কস্ট Cloudinary অডিওসহ পড়তে ও শুনতে পারবেন।`,
      });
      resetPorboForm(newCount + 1);

      if (onOpenPublishedBook && !editingPorboId) {
        // Keep studio open so admin sees confirmation, or let them click open
        void publishedPorboId;
      }
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message.slice(0, 220)
            : 'পর্ব প্রকাশ করা যায়নি।',
      });
    } finally {
      setPublishingPorbo(false);
    }
  };

  const handleDeletePorbo = async (book: AdminBookRecord, porboId: string) => {
    setStudioNotice(null);
    try {
      await deletePorboFromFirestore(
        book.id,
        porboId,
        Math.max(0, book.porbos.length - 1)
      );
      setConfirmDeletePorboId(null);
      await loadAdminCatalog();
      await onCatalogUpdated();
      setStudioNotice({
        type: 'success',
        text: 'পর্বটি Firestore থেকে মুছে ফেলা হয়েছে।',
      });
    } catch (err) {
      setStudioNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'পর্ব মুছা যায়নি।',
      });
    }
  };

  // --- Settings Handlers ---
  const handleSaveCloudinarySettings = (e: React.FormEvent) => {
    e.preventDefault();
    saveStoredCloudinaryConfig({
      cloudName: cloudNameInput,
      uploadPreset: uploadPresetInput,
    });
    setCloudTestResult({
      ok: true,
      message: 'Cloudinary কনফিগারেশন ব্রাউজারে সংরক্ষিত হয়েছে।',
    });
  };

  const handleTestCloudinary = async () => {
    setCloudTestLoading(true);
    setCloudTestResult(null);
    try {
      const res = await testCloudinaryConnection({
        cloudName: cloudNameInput,
        uploadPreset: uploadPresetInput,
      });
      saveStoredCloudinaryConfig({
        cloudName: cloudNameInput,
        uploadPreset: uploadPresetInput,
      });
      setCloudTestResult({
        ok: true,
        message: `Cloudinary সংযোগ সফল! পরীক্ষামূলক আপলোড URL: ${res.secureUrl}`,
      });
    } catch (err) {
      setCloudTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Cloudinary পরীক্ষা ব্যর্থ হয়েছে।',
      });
    } finally {
      setCloudTestLoading(false);
    }
  };

  const handleRetestFirebase = async () => {
    setCheckingFb(true);
    await testConnection();
    setFbStatus(getFirebaseRuntimeStatus());
    setCheckingFb(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="অ্যাডমিন ক্রিয়েটর স্টুডিও"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 sm:p-5 backdrop-blur-sm"
    >
      <div className="flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[8px] border border-[#E5B869]/35 bg-[#1B120C] text-[#FAF0DE] shadow-2xl">
        {/* Studio Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E5B869]/20 bg-[#251810] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-[#E5B869]/40 bg-[#3A2214] text-[#F1C97A]">
              <Wand2 className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-literary text-base sm:text-lg font-bold text-[#FAF0DE] truncate">
                পুঁথিঘর — অ্যাডমিন ক্রিয়েটর স্টুডিও
              </h2>
              <p className="text-[11px] text-[#C8AE8A] truncate">
                Firebase Spark (Firestore + Auth) • Cloudinary জিরো-কস্ট অডিও ও চিত্র হোস্টিং
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user && (
              <div className="hidden sm:flex items-center gap-2 rounded-[4px] border border-[#E5B869]/20 bg-[#1B120C] px-2.5 py-1 text-[11px]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span className="max-w-[160px] truncate text-[#EADBC4]">
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="সাইন আউট"
                  className="text-[#C8AE8A] hover:text-amber-300 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#E5B869]/25 bg-[#1B120C] text-[#D6C2A5] hover:border-[#E5B869] hover:text-[#FAF0DE] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Auth Gate OR Studio Body */}
        {!authReady ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#E5B869]" />
          </div>
        ) : !isFirebaseConfigured ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="max-w-md rounded-[6px] border border-amber-500/35 bg-[#251810] p-6 text-center">
              <AlertCircle className="mx-auto h-9 w-9 text-amber-400" />
              <h3 className="font-literary mt-3 text-lg font-bold">
                Firebase কনফিগারেশন পাওয়া যায়নি
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#D6C2A5]">
                ডেমো বইগুলো স্বয়ংক্রিয়ভাবে চলছে। অ্যাডমিন পাবলিশার ব্যবহার করতে
                `.env` ফাইলে `VITE_FIREBASE_*` কনফিগারেশন যোগ করুন।
              </p>
            </div>
          </div>
        ) : !user ? (
          /* Admin Login Screen */
          <div className="flex flex-1 items-center justify-center overflow-y-auto p-5">
            <div className="w-full max-w-md rounded-[8px] border border-[#E5B869]/25 bg-[#24170F] p-6 shadow-xl">
              <div className="flex items-center gap-2.5 text-[#F1C97A]">
                <Lock className="h-5 w-5" />
                <h3 className="font-literary text-lg font-bold text-[#FAF0DE]">
                  অ্যাডমিন লগইন প্রয়োজন
                </h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#D6C2A5]">
                বই ও পর্ব প্রকাশ করতে আপনার অনুমোদিত অ্যাডমিন অ্যাকাউন্ট (
                <span className="font-semibold text-[#F1C97A]">{adminEmail}</span>)
                দিয়ে সাইন-ইন করুন।
              </p>

              {authError && (
                <div className="mt-4 rounded-[4px] border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={authLoading}
                onClick={handleGoogleSignIn}
                className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-[5px] bg-[#E5B869] px-4 py-2.5 text-sm font-semibold text-[#1B120C] shadow-md hover:bg-[#F1C97A] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {authLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                <span>Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন</span>
              </button>

              <div className="mt-4 border-t border-[#E5B869]/15 pt-4">
                <button
                  type="button"
                  onClick={() => setShowEmailLogin((v) => !v)}
                  className="text-xs font-medium text-[#C8AE8A] hover:text-[#F1C97A] cursor-pointer"
                >
                  {showEmailLogin
                    ? 'ইমেইল/পাসওয়ার্ড লগইন লুকান'
                    : 'অথবা ইমেইল ও পাসওয়ার্ড দিয়ে সাইন-ইন করুন'}
                </button>

                {showEmailLogin && (
                  <form onSubmit={handleEmailSignIn} className="mt-3 space-y-2.5">
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="অ্যাডমিন ইমেইল"
                      className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                    />
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="পাসওয়ার্ড"
                      className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full rounded-[4px] border border-[#E5B869]/40 bg-[#3A2214] py-2 text-xs font-semibold text-[#F1C97A] hover:bg-[#4A2C1B] cursor-pointer"
                    >
                      ইমেইল দিয়ে লগইন করুন
                    </button>
                    <p className="text-[10px] leading-relaxed text-[#A89275]">
                      নোট: Google সাইন-ইন তাৎক্ষণিকভাবে চালু আছে। ইমেইল/পাসওয়ার্ড ব্যবহার
                      করতে Firebase Console → Authentication → Sign-in method থেকে
                      Email/Password চালু থাকতে হবে।
                    </p>
                  </form>
                )}
              </div>
            </div>
          </div>
        ) : !isAuthorizedAdmin ? (
          /* Signed in as non-admin */
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="max-w-md rounded-[8px] border border-amber-500/40 bg-[#251810] p-6 text-center">
              <Lock className="mx-auto h-9 w-9 text-amber-400" />
              <h3 className="font-literary mt-3 text-lg font-bold">
                অ্যাডমিন অনুমতি নেই
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#D6C2A5]">
                আপনি <span className="font-semibold text-[#FAF0DE]">{user.email}</span>{' '}
                দিয়ে সাইন-ইন করেছেন, কিন্তু ক্রিয়েটর স্টুডিও শুধুমাত্র অনুমোদিত অ্যাডমিন
                ইমেইল (<span className="font-semibold text-[#F1C97A]">{adminEmail}</span>)
                এর জন্য সংরক্ষিত।
              </p>
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-4 inline-flex items-center gap-2 rounded-[4px] bg-[#E5B869] px-4 py-2 text-xs font-semibold text-[#1B120C] hover:bg-[#F1C97A] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>অন্য অ্যাকাউন্ট দিয়ে সাইন-ইন করুন</span>
              </button>
            </div>
          </div>
        ) : (
          /* Authorized Admin Creator Studio Workspace */
          <>
            {/* Navigation Tabs & Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5B869]/20 bg-[#20150E] px-4 py-2 sm:px-6">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'books', label: 'বই ব্যবস্থাপনা', icon: BookOpen },
                    { id: 'publisher', label: 'এক-ক্লিক পর্ব পাবলিশার', icon: Sparkles },
                    { id: 'settings', label: 'Cloudinary ও স্ট্যাটাস', icon: Settings },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(t.id);
                        setStudioNotice(null);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#E5B869] text-[#1B120C]'
                          : 'text-[#D6C2A5] hover:bg-[#2F1E14] hover:text-[#FAF0DE]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 rounded-[3px] border px-2 py-0.5 font-medium ${
                    activeCloudinary.isConfigured
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-500/45 bg-amber-500/15 text-amber-300 cursor-pointer'
                  }`}
                  onClick={() => {
                    if (!activeCloudinary.isConfigured) setActiveTab('settings');
                  }}
                >
                  <Cloud className="h-3 w-3" />
                  <span>
                    {activeCloudinary.isConfigured
                      ? `Cloudinary: ${activeCloudinary.cloudName}`
                      : 'Cloudinary সেট করুন'}
                  </span>
                </span>
              </div>
            </div>

            {/* Global Notice Banner */}
            {studioNotice && (
              <div
                className={`flex items-center justify-between gap-2 border-b px-4 py-2 text-xs sm:px-6 ${
                  studioNotice.type === 'success'
                    ? 'border-emerald-500/30 bg-emerald-950/60 text-emerald-200'
                    : 'border-red-500/35 bg-red-950/65 text-red-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {studioNotice.type === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                  )}
                  <span className="break-words">{studioNotice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStudioNotice(null)}
                  className="shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Main Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {/* TAB 1: BOOKS MANAGER */}
              {activeTab === 'books' && (
                <div className="grid gap-6 lg:grid-cols-12">
                  {/* Create / Edit Book Form */}
                  <form
                    onSubmit={handleSaveBook}
                    className="lg:col-span-5 space-y-3.5 rounded-[6px] border border-[#E5B869]/20 bg-[#24170F] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-literary text-base font-bold text-[#F1C97A]">
                        {editingBookId ? 'বই সম্পাদনা করুন' : 'নতুন বই যোগ করুন'}
                      </h3>
                      {editingBookId && (
                        <button
                          type="button"
                          onClick={resetBookForm}
                          className="text-[11px] text-[#C8AE8A] hover:text-[#FAF0DE] cursor-pointer"
                        >
                          বাতিল করুন
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#C8AE8A] mb-1">
                        বইয়ের শিরোনাম *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={bookTitle}
                        onChange={(e) => setBookTitle(e.target.value)}
                        placeholder="যেমন: পদ্মা পাড়ের রহস্যময় পুঁথি"
                        className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-[#C8AE8A] mb-1">
                          লেখক *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={150}
                          value={bookAuthor}
                          onChange={(e) => setBookAuthor(e.target.value)}
                          placeholder="লেখকের নাম"
                          className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#C8AE8A] mb-1">
                          ক্যাটাগরি *
                        </label>
                        <select
                          value={bookCategory}
                          onChange={(e) =>
                            setBookCategory(e.target.value as StoryCategory)
                          }
                          className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-2.5 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                        >
                          {CATEGORY_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-[#C8AE8A] mb-1">
                          উপশিরোনাম
                        </label>
                        <input
                          type="text"
                          maxLength={240}
                          value={bookSubtitle}
                          onChange={(e) => setBookSubtitle(e.target.value)}
                          placeholder="ধারাবাহিক অডিও উপন্যাস"
                          className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#C8AE8A] mb-1">
                          অলংকরণকারী
                        </label>
                        <input
                          type="text"
                          maxLength={150}
                          value={bookIllustrator}
                          onChange={(e) => setBookIllustrator(e.target.value)}
                          className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Cover Image Upload (Cloudinary) */}
                    <div>
                      <label className="block text-[11px] text-[#C8AE8A] mb-1">
                        বইয়ের কভার ছবি (Cloudinary ফ্রি হোস্টিং)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          ref={coverInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleCoverFileSelect}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => coverInputRef.current?.click()}
                          disabled={coverUploadPct !== null}
                          className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5B869]/45 bg-[#3A2214] px-3 py-2 text-xs font-semibold text-[#F1C97A] hover:bg-[#4A2C1B] cursor-pointer shrink-0"
                        >
                          {coverUploadPct !== null ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {coverUploadPct !== null
                              ? `${toBengaliDigits(coverUploadPct)}%`
                              : 'কভার আপলোড'}
                          </span>
                        </button>
                        <input
                          type="url"
                          value={bookCoverUrl}
                          onChange={(e) => setBookCoverUrl(e.target.value)}
                          placeholder="অথবা https://res.cloudinary.com/..."
                          className="flex-1 min-w-0 rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-2.5 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                        />
                      </div>
                      {bookCoverUrl && (
                        <div className="mt-2 flex items-center gap-2.5 rounded-[4px] border border-[#E5B869]/20 bg-[#18100B] p-2">
                          <img
                            src={bookCoverUrl}
                            alt="বইয়ের কভার প্রিভিউ"
                            className="h-14 w-10 rounded-[2px] object-cover border border-[#E5B869]/30"
                          />
                          <span className="text-[11px] text-emerald-300 truncate">
                            কভার প্রস্তুত
                          </span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#C8AE8A] mb-1">
                        সংক্ষিপ্ত বিবরণ
                      </label>
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={bookDescription}
                        onChange={(e) => setBookDescription(e.target.value)}
                        placeholder="বইটির কাহিনি সংক্ষেপ..."
                        className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                      />
                    </div>

                    {/* 3D Spine & Ribbon Colors */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="block text-[11px] text-[#C8AE8A] mb-1">
                          ৩ডি স্পাইন রঙ
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {SPINE_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setBookSpineColor(hex)}
                              style={{ backgroundColor: hex }}
                              className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                                bookSpineColor === hex
                                  ? 'border-[#F1C97A] scale-110'
                                  : 'border-white/20'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <div>
                        <span className="block text-[11px] text-[#C8AE8A] mb-1">
                          ফিতা (রিবন) রঙ
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {RIBBON_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setBookRibbonColor(hex)}
                              style={{ backgroundColor: hex }}
                              className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                                bookRibbonColor === hex
                                  ? 'border-[#F1C97A] scale-110'
                                  : 'border-white/20'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[#EADBC4] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bookPublished}
                        onChange={(e) => setBookPublished(e.target.checked)}
                        className="h-4 w-4 accent-[#E5B869]"
                      />
                      <span>পাবলিক ৩ডি বুকশেলফে প্রকাশ করুন</span>
                    </label>

                    <button
                      type="submit"
                      disabled={savingBook}
                      className="flex w-full items-center justify-center gap-2 rounded-[5px] bg-[#E5B869] py-2.5 text-xs font-bold text-[#1B120C] hover:bg-[#F1C97A] disabled:opacity-50 cursor-pointer"
                    >
                      {savingBook ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      <span>
                        {editingBookId
                          ? 'পরিবর্তন সংরক্ষণ করুন'
                          : 'বই তৈরি করুন (Firestore)'}
                      </span>
                    </button>
                  </form>

                  {/* Live Firestore Books List */}
                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-literary text-base font-bold text-[#FAF0DE]">
                        Firestore প্রকাশিত বইসমূহ ({toBengaliDigits(adminBooks.length)})
                      </h3>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={seedingDemoBooks}
                          onClick={() => void handleSeedDemoBooks()}
                          className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5B869]/45 bg-[#3A2214] px-2.5 py-1 text-[11px] font-semibold text-[#F1C97A] hover:bg-[#4A2C1B] disabled:opacity-50 cursor-pointer"
                        >
                          {seedingDemoBooks ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3" />
                          )}
                          <span>Seed Demo Books to Firestore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void loadAdminCatalog()}
                          className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5B869]/25 px-2.5 py-1 text-[11px] text-[#D6C2A5] hover:border-[#E5B869] cursor-pointer"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${loadingBooks ? 'animate-spin' : ''}`}
                          />
                          <span>রিফ্রেশ</span>
                        </button>
                      </div>
                    </div>

                    {loadingBooks ? (
                      <div className="flex items-center justify-center rounded-[6px] border border-[#E5B869]/15 bg-[#24170F] py-12">
                        <Loader2 className="h-5 w-5 animate-spin text-[#E5B869]" />
                      </div>
                    ) : adminBooks.length === 0 ? (
                      <div className="rounded-[6px] border border-dashed border-[#E5B869]/30 bg-[#24170F]/60 p-8 text-center">
                        <BookOpen className="mx-auto h-8 w-8 text-[#C8AE8A]" />
                        <p className="mt-2 text-sm font-semibold text-[#FAF0DE]">
                          এখনো Firestore-এ কোনো বই যোগ করা হয়নি
                        </p>
                        <p className="mt-1 text-xs text-[#C8AE8A]">
                          বাম পাশের ফর্ম থেকে নতুন বই তৈরি করুন অথবা ১ ক্লিকে প্রাথমিক বাংলা
                          ডেমো বইগুলো Firestore-এ যোগ করুন।
                        </p>
                        <button
                          type="button"
                          disabled={seedingDemoBooks}
                          onClick={() => void handleSeedDemoBooks()}
                          className="mt-4 inline-flex items-center gap-2 rounded-[5px] bg-[#E5B869] px-4 py-2 text-xs font-bold text-[#1B120C] hover:bg-[#F1C97A] disabled:opacity-50 cursor-pointer"
                        >
                          {seedingDemoBooks ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>১-ক্লিকে ডেমো বই Firestore-এ সিড করুন</span>
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {adminBooks.map((book) => (
                          <div
                            key={book.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[6px] border border-[#E5B869]/20 bg-[#24170F] p-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="h-16 w-12 shrink-0 overflow-hidden rounded-[3px] border border-[#E5B869]/30 flex items-center justify-center text-[10px] font-bold"
                                style={{ backgroundColor: book.spineColor }}
                              >
                                {book.coverUrl ? (
                                  <img
                                    src={book.coverUrl}
                                    alt={book.title}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <BookOpen className="h-4 w-4 text-[#F1C97A]" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-literary text-sm font-bold text-[#FAF0DE] truncate">
                                    {book.title}
                                  </p>
                                  <span
                                    className={`rounded-[3px] px-1.5 py-0.5 text-[10px] font-semibold ${
                                      book.published
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : 'bg-amber-500/20 text-amber-300'
                                    }`}
                                  >
                                    {book.published ? 'প্রকাশিত' : 'খসড়া'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#C8AE8A] truncate">
                                  {book.author} • {book.category} •{' '}
                                  {toBengaliDigits(book.porbos.length)} পর্ব
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedBookId(book.id);
                                  resetPorboForm(book.porbos.length + 1);
                                  setActiveTab('publisher');
                                }}
                                className="inline-flex items-center gap-1 rounded-[4px] bg-[#E5B869] px-2.5 py-1.5 text-[11px] font-bold text-[#1B120C] hover:bg-[#F1C97A] cursor-pointer"
                              >
                                <Plus className="h-3 w-3" />
                                <span>পর্ব যোগ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditBook(book)}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5B869]/30 bg-[#1B120C] px-2 py-1.5 text-[11px] text-[#EADBC4] hover:border-[#E5B869] cursor-pointer"
                              >
                                <Edit3 className="h-3 w-3" />
                                <span>সম্পাদনা</span>
                              </button>

                              {confirmDeleteBookId === book.id ? (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteBook(book.id)}
                                  className="rounded-[4px] bg-red-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-red-500 cursor-pointer"
                                >
                                  নিশ্চিত মুছুন?
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteBookId(book.id)}
                                  aria-label="বই মুছুন"
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-red-500/30 bg-red-950/40 text-red-300 hover:bg-red-900/50 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: ONE-CLICK PORBO PUBLISHER */}
              {activeTab === 'publisher' && (
                <div className="space-y-5">
                  {adminBooks.length === 0 ? (
                    <div className="rounded-[6px] border border-dashed border-[#E5B869]/30 bg-[#24170F] p-8 text-center">
                      <BookOpen className="mx-auto h-9 w-9 text-[#E5B869]" />
                      <h3 className="font-literary mt-3 text-base font-bold">
                        প্রথমে একটি বই তৈরি করুন
                      </h3>
                      <p className="mt-1 text-xs text-[#C8AE8A]">
                        পর্ব প্রকাশ করার জন্য Firestore-এ অন্তত একটি বই থাকতে হবে।
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('books')}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-[4px] bg-[#E5B869] px-4 py-2 text-xs font-bold text-[#1B120C] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>বই ব্যবস্থাপনায় যান</span>
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handlePublishPorbo} className="space-y-5">
                      {/* Target Book & Porbo Metadata */}
                      <div className="grid gap-3 rounded-[6px] border border-[#E5B869]/20 bg-[#24170F] p-4 sm:grid-cols-12">
                        <div className="sm:col-span-5">
                          <label className="block text-[11px] text-[#C8AE8A] mb-1">
                            বই নির্বাচন করুন *
                          </label>
                          <select
                            value={selectedBookId}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              setSelectedBookId(nextId);
                              const b = adminBooks.find((x) => x.id === nextId);
                              if (b && !editingPorboId) {
                                setPorboNumber(b.porbos.length + 1);
                              }
                            }}
                            className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                          >
                            {adminBooks.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.title} ({toBengaliDigits(b.porbos.length)} পর্ব)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] text-[#C8AE8A] mb-1">
                            পর্ব নং *
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={500}
                            required
                            value={porboNumber}
                            onChange={(e) =>
                              setPorboNumber(Math.max(1, Number(e.target.value) || 1))
                            }
                            className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-5">
                          <label className="block text-[11px] text-[#C8AE8A] mb-1">
                            পর্বের শিরোনাম *
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={200}
                            value={porboTitle}
                            onChange={(e) => setPorboTitle(e.target.value)}
                            placeholder="যেমন: প্রথম অধ্যায় — কুয়াশার ভেতর সংকেত"
                            className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-6">
                          <label className="block text-[11px] text-[#C8AE8A] mb-1">
                            উপশিরোনাম (ঐচ্ছিক)
                          </label>
                          <input
                            type="text"
                            maxLength={240}
                            value={porboSubtitle}
                            onChange={(e) => setPorboSubtitle(e.target.value)}
                            placeholder="গল্পের অংশবিশেষ বা অধ্যায় পরিচিতি"
                            className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-6">
                          <label className="block text-[11px] text-[#C8AE8A] mb-1">
                            সংক্ষিপ্ত সারসংক্ষেপ (ঐচ্ছিক)
                          </label>
                          <input
                            type="text"
                            maxLength={1000}
                            value={porboSummary}
                            onChange={(e) => setPorboSummary(e.target.value)}
                            placeholder="সূচিপত্রে দেখানোর জন্য এক লাইনের বিবরণ"
                            className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Step 1: Paste Bengali Text & Auto-Split Pages */}
                      <div className="rounded-[6px] border border-[#E5B869]/20 bg-[#24170F] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="font-literary text-sm font-bold text-[#F1C97A]">
                              ধাপ ১: বাংলা গল্পের পাঠ্য ও স্বয়ংক্রিয় পৃষ্ঠা বিভাজন
                            </h4>
                            <p className="text-[11px] text-[#C8AE8A]">
                              পুরো পর্বের বাংলা গল্প পেস্ট করুন (নিজস্ব পৃষ্ঠা ভাগের জন্য{' '}
                              <code className="text-[#F1C97A]">---</code> ব্যবহার করতে পারেন)।
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleAutoSplitPages}
                            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5B869]/45 bg-[#3A2214] px-3 py-1.5 text-xs font-semibold text-[#F1C97A] hover:bg-[#4A2C1B] cursor-pointer"
                          >
                            <Wand2 className="h-3.5 w-3.5" />
                            <span>পৃষ্ঠায় বিভক্ত করুন</span>
                          </button>
                        </div>

                        <textarea
                          rows={6}
                          value={rawStoryText}
                          onChange={(e) => setRawStoryText(e.target.value)}
                          placeholder="এখানে বাংলা গল্পের পাঠ্য পেস্ট করুন... প্রতিটি বাক্য দাড়ি (।), প্রশ্নবোধক (?) বা বিস্ময়সূচক (!) দিয়ে শেষ হলে সিঙ্ক আরও নিখুঁত হবে।"
                          className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] p-3 text-xs leading-relaxed text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                        />

                        {/* Generated Pages & Per-Page Cloudinary Illustration Uploader */}
                        {pages.length > 0 && (
                          <div className="space-y-2.5 pt-2">
                            <p className="text-xs font-semibold text-[#EADBC4]">
                              বিভক্ত পৃষ্ঠাসমূহ ({toBengaliDigits(pages.length)}টি পৃষ্ঠা,{' '}
                              {toBengaliDigits(
                                pages.reduce((sum, p) => sum + p.segments.length, 0)
                              )}
                              টি বাক্য) — প্রতিটি পৃষ্ঠার চিত্র আপলোড করুন:
                            </p>

                            <div className="grid gap-3 md:grid-cols-2">
                              {pages.map((pg, idx) => (
                                <div
                                  key={pg.id}
                                  className="rounded-[5px] border border-[#E5B869]/20 bg-[#1B120C] p-3 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-[#F1C97A]">
                                      পৃষ্ঠা {toBengaliDigits(pg.pageNumber)} (
                                      {toBengaliDigits(pg.segments.length)} বাক্য)
                                    </span>
                                    <span className="text-[10px] text-[#A89275] tabular-nums">
                                      {formatBengaliTime(pg.segments[0]?.startTime ?? 0)} –{' '}
                                      {formatBengaliTime(
                                        pg.segments[pg.segments.length - 1]?.endTime ?? 0
                                      )}
                                    </span>
                                  </div>

                                  <p className="line-clamp-2 text-[11px] leading-relaxed text-[#D6C2A5]">
                                    {pg.segments.map((s) => s.text).join(' ')}
                                  </p>

                                  <div className="flex items-center gap-2">
                                    {pg.illustration.imageUrl ? (
                                      <img
                                        src={pg.illustration.imageUrl}
                                        alt={pg.illustration.alt}
                                        className="h-11 w-11 shrink-0 rounded-[3px] object-cover border border-[#E5B869]/35"
                                      />
                                    ) : (
                                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[3px] border border-[#E5B869]/20 bg-[#251810] text-[#C8AE8A]">
                                        <ImageIcon className="h-4 w-4" />
                                      </div>
                                    )}

                                    <div className="flex-1 min-w-0 space-y-1">
                                      <div className="flex items-center gap-1.5">
                                        <label className="inline-flex items-center gap-1 rounded-[3px] border border-[#E5B869]/35 bg-[#3A2214] px-2 py-1 text-[10px] font-semibold text-[#F1C97A] hover:bg-[#4A2C1B] cursor-pointer">
                                          <Upload className="h-3 w-3" />
                                          <span>
                                            {pageUploadPct[idx] !== undefined
                                              ? `${toBengaliDigits(pageUploadPct[idx])}%`
                                              : 'ছবি (Cloudinary)'}
                                          </span>
                                          <input
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            onChange={(e) => {
                                              const f = e.target.files?.[0];
                                              e.target.value = '';
                                              void handlePageImageUpload(idx, f);
                                            }}
                                            className="hidden"
                                          />
                                        </label>

                                        <select
                                          value={pg.illustration.woodcutSvgScene}
                                          onChange={(e) => {
                                            const scene = e.target
                                              .value as WoodcutSceneId;
                                            setPages((prev) =>
                                              prev.map((item, i) =>
                                                i === idx
                                                  ? {
                                                      ...item,
                                                      illustration: {
                                                        ...item.illustration,
                                                        woodcutSvgScene: scene,
                                                      },
                                                    }
                                                  : item
                                              )
                                            );
                                          }}
                                          className="flex-1 min-w-0 rounded-[3px] border border-[#E5B869]/20 bg-[#24170F] px-1.5 py-1 text-[10px] text-[#D6C2A5]"
                                        >
                                          {WOODCUT_OPTIONS.map((opt) => (
                                            <option key={opt.id} value={opt.id}>
                                              ফলব্যাক: {opt.label}
                                            </option>
                                          ))}
                                        </select>
                                      </div>

                                      <input
                                        type="text"
                                        maxLength={280}
                                        value={pg.illustration.caption}
                                        onChange={(e) => {
                                          const cap = e.target.value;
                                          setPages((prev) =>
                                            prev.map((item, i) =>
                                              i === idx
                                                ? {
                                                    ...item,
                                                    illustration: {
                                                      ...item.illustration,
                                                      caption: cap,
                                                    },
                                                  }
                                                : item
                                            )
                                          );
                                        }}
                                        placeholder="চিত্রের ক্যাপশন"
                                        className="w-full rounded-[3px] border border-[#E5B869]/15 bg-[#24170F] px-2 py-1 text-[10px] text-[#FAF0DE]"
                                      />
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Step 2: Audio Generation / DeeVox Upload -> Cloudinary Permanent Hosting */}
                      <div className="rounded-[6px] border border-[#E5B869]/20 bg-[#24170F] p-4 space-y-3.5">
                        <div>
                          <h4 className="font-literary text-sm font-bold text-[#F1C97A]">
                            ধাপ ২: অডিও যুক্ত / তৈরি করুন → Cloudinary স্থায়ী হোস্টিং
                          </h4>
                          <p className="text-[11px] text-[#C8AE8A]">
                            DeeVox MP3 আপলোড করুন অথবা এক-ক্লিকে Gemini TTS / ফ্রি HD পুরুষ
                            কণ্ঠ তৈরি করুন — স্বয়ংক্রিয়ভাবে Cloudinary-তে আপলোড হয়ে প্রতিটি
                            বাক্যের টাইমস্ট্যাম্প সিঙ্ক হবে।
                          </p>
                        </div>

                        {!activeCloudinary.isConfigured && (
                          <div className="flex items-center justify-between gap-2 rounded-[4px] border border-amber-500/40 bg-amber-950/50 px-3 py-2 text-xs text-amber-200">
                            <span>
                              Cloudinary এখনো সেট করা নেই। অডিও/ছবি আপলোডের আগে Cloud Name
                              ও Unsigned Upload Preset দিন।
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTab('settings')}
                              className="shrink-0 rounded-[3px] bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-[#1B120C] cursor-pointer"
                            >
                              সেট করুন
                            </button>
                          </div>
                        )}

                        <div className="grid gap-3 md:grid-cols-3">
                          {/* Option A: DeeVox / Local MP3 Upload */}
                          <div className="rounded-[5px] border border-[#E5B869]/25 bg-[#1B120C] p-3 flex flex-col justify-between gap-2.5">
                            <div>
                              <div className="flex items-center gap-1.5 text-xs font-bold text-[#FAF0DE]">
                                <FileAudio className="h-4 w-4 text-[#E5B869]" />
                                <span>DeeVox / MP3 আপলোড</span>
                              </div>
                              <p className="mt-1 text-[11px] text-[#A89275]">
                                আপনার স্টুডিও বা DeeVox থেকে তৈরি .mp3 / .wav ফাইল সরাসরি
                                Cloudinary-তে আপলোড করুন।
                              </p>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              <input
                                ref={audioFileInputRef}
                                type="file"
                                accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/ogg,.mp3,.wav,.m4a"
                                onChange={handleDeeVoxAudioUpload}
                                className="hidden"
                              />
                              <button
                                type="button"
                                disabled={Boolean(audioWorkingState)}
                                onClick={() => audioFileInputRef.current?.click()}
                                className="w-full inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#E5B869] py-2 text-xs font-bold text-[#1B120C] hover:bg-[#F1C97A] disabled:opacity-50 cursor-pointer"
                              >
                                <CloudUpload className="h-3.5 w-3.5" />
                                <span>MP3 / WAV আপলোড</span>
                              </button>

                              <input
                                ref={subtitleFileInputRef}
                                type="file"
                                accept=".vtt,.srt,.json"
                                onChange={handleSubtitleImport}
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() => subtitleFileInputRef.current?.click()}
                                className="w-full rounded-[4px] border border-[#E5B869]/25 py-1 text-[10px] text-[#C8AE8A] hover:border-[#E5B869] cursor-pointer"
                              >
                                ঐচ্ছিক .vtt / .srt টাইমস্ট্যাম্প
                              </button>
                            </div>
                          </div>

                          {/* Option B: Gemini TTS Auto-Generator */}
                          <div className="rounded-[5px] border border-[#E5B869]/25 bg-[#1B120C] p-3 flex flex-col justify-between gap-2.5">
                            <div>
                              <div className="flex items-center gap-1.5 text-xs font-bold text-[#FAF0DE]">
                                <Sparkles className="h-4 w-4 text-amber-400" />
                                <span>Gemini TTS (পুরুষ কণ্ঠ)</span>
                              </div>
                              <p className="mt-1 text-[11px] text-[#A89275]">
                                Gemini 3.8 TTS দিয়ে আবেগঘন পুরুষ কণ্ঠ তৈরি করে সরাসরি
                                Cloudinary-তে সংরক্ষণ করুন।
                              </p>
                            </div>
                            <div className="space-y-1.5">
                              <select
                                value={geminiVoice}
                                onChange={(e) =>
                                  setGeminiVoice(e.target.value as 'Charon' | 'Fenrir')
                                }
                                className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#24170F] px-2 py-1.5 text-[11px] text-[#FAF0DE]"
                              >
                                <option value="Charon">Charon — গভীর গল্পকার</option>
                                <option value="Fenrir">Fenrir — নাটকীয় পুরুষ কণ্ঠ</option>
                              </select>
                              <button
                                type="button"
                                disabled={Boolean(audioWorkingState)}
                                onClick={() => void handleGenerateGeminiTtsToCloudinary()}
                                className="w-full inline-flex items-center justify-center gap-1.5 rounded-[4px] border border-[#E5B869]/50 bg-[#3A2214] py-2 text-xs font-bold text-[#F1C97A] hover:bg-[#4A2C1B] disabled:opacity-50 cursor-pointer"
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>Gemini অডিও তৈরি → Cloudinary</span>
                              </button>
                            </div>
                          </div>

                          {/* Option C: Free Unlimited HD Neural (Pradeep / Bashkar) */}
                          <div className="rounded-[5px] border border-emerald-500/30 bg-[#1B120C] p-3 flex flex-col justify-between gap-2.5">
                            <div>
                              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                                <Mic className="h-4 w-4 text-emerald-400" />
                                <span>ফ্রি HD বাংলা (জিরো-কোটা)</span>
                              </div>
                              <p className="mt-1 text-[11px] text-[#A89275]">
                                ১০০% ফ্রি, সীমাহীন বাংলাদেশি প্রদীপ/ভাস্কর HD 96kbps MP3
                                তৈরি করে Cloudinary-তে আপলোড করুন।
                              </p>
                            </div>
                            <div className="space-y-1.5">
                              <select
                                value={edgeVoice}
                                onChange={(e) =>
                                  setEdgeVoice(
                                    e.target.value as
                                      | 'bn-BD-PradeepNeural'
                                      | 'bn-IN-BashkarNeural'
                                  )
                                }
                                className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#24170F] px-2 py-1.5 text-[11px] text-[#FAF0DE]"
                              >
                                <option value="bn-BD-PradeepNeural">
                                  প্রদীপ (bn-BD গভীর পুরুষ কণ্ঠ)
                                </option>
                                <option value="bn-IN-BashkarNeural">
                                  ভাস্কর (bn-IN সাহিত্যিক কণ্ঠ)
                                </option>
                              </select>
                              <button
                                type="button"
                                disabled={Boolean(audioWorkingState)}
                                onClick={() => void handleGenerateEdgeNeuralToCloudinary()}
                                className="w-full inline-flex items-center justify-center gap-1.5 rounded-[4px] border border-emerald-500/45 bg-emerald-950/60 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/60 disabled:opacity-50 cursor-pointer"
                              >
                                <Mic className="h-3.5 w-3.5" />
                                <span>HD MP3 তৈরি → Cloudinary</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Live Audio Processing Progress */}
                        {audioWorkingState && (
                          <div className="flex items-center gap-2.5 rounded-[4px] border border-[#E5B869]/35 bg-[#18100B] px-3 py-2.5 text-xs text-[#F1C97A]">
                            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                            <span className="flex-1">{audioWorkingState}</span>
                            {audioUploadPct !== null && (
                              <span className="font-bold tabular-nums">
                                {toBengaliDigits(audioUploadPct)}%
                              </span>
                            )}
                          </div>
                        )}

                        {/* Permanent Cloudinary Audio URL & Preview */}
                        <div className="grid gap-2.5 sm:grid-cols-12 items-end">
                          <div className="sm:col-span-9">
                            <label className="block text-[11px] text-[#C8AE8A] mb-1">
                              স্থায়ী Cloudinary অডিও URL (https://)
                            </label>
                            <input
                              type="url"
                              value={porboAudioUrl}
                              onChange={(e) => setPorboAudioUrl(e.target.value)}
                              placeholder="https://res.cloudinary.com/.../video/upload/..."
                              className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] text-[#C8AE8A] mb-1">
                              অডিও দৈর্ঘ্য (সেকেন্ড)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={0.1}
                              value={porboAudioDuration}
                              onChange={(e) => {
                                const dur = Math.max(0, Number(e.target.value) || 0);
                                setPorboAudioDuration(dur);
                                if (dur > 0 && pages.length > 0) {
                                  setPages(
                                    recalculatePageTimestampsForDuration(pages, dur)
                                  );
                                }
                              }}
                              className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] tabular-nums"
                            />
                          </div>
                        </div>

                        {porboAudioUrl && (
                          <div className="rounded-[4px] border border-emerald-500/30 bg-[#18100B] p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold text-emerald-300">
                                {audioSourceLabel || 'স্থায়ী Cloudinary অডিও প্রস্তুত'}
                              </span>
                              <span className="text-[#C8AE8A] tabular-nums">
                                দৈর্ঘ্য: {formatBengaliTime(porboAudioDuration)}
                              </span>
                            </div>
                            <audio
                              controls
                              src={porboAudioUrl}
                              className="h-9 w-full"
                            />
                          </div>
                        )}
                      </div>

                      {/* Step 3: Publish Button */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#E5B869]/30 bg-[#24170F] p-4">
                        <label className="flex items-center gap-2 text-xs text-[#EADBC4] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={porboPublished}
                            onChange={(e) => setPorboPublished(e.target.checked)}
                            className="h-4 w-4 accent-[#E5B869]"
                          />
                          <span>সবার জন্য তাৎক্ষণিকভাবে প্রকাশ করুন</span>
                        </label>

                        <div className="flex items-center gap-2">
                          {editingPorboId && (
                            <button
                              type="button"
                              onClick={() => resetPorboForm()}
                              className="rounded-[4px] border border-[#E5B869]/30 px-3 py-2 text-xs text-[#D6C2A5] hover:border-[#E5B869] cursor-pointer"
                            >
                              নতুন পর্ব শুরু
                            </button>
                          )}
                          <button
                            type="submit"
                            disabled={publishingPorbo || Boolean(audioWorkingState)}
                            className="inline-flex items-center gap-2 rounded-[5px] bg-[#E5B869] px-5 py-2.5 text-xs font-bold text-[#1B120C] shadow-md hover:bg-[#F1C97A] disabled:opacity-50 cursor-pointer"
                          >
                            {publishingPorbo ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4" />
                            )}
                            <span>
                              {editingPorboId
                                ? 'পর্ব আপডেট করুন (Firestore)'
                                : 'পর্ব পাবলিশ করুন (Firestore)'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Existing Porbos for Selected Book */}
                      {selectedBook && selectedBook.porbos.length > 0 && (
                        <div className="rounded-[6px] border border-[#E5B869]/20 bg-[#24170F] p-4 space-y-2.5">
                          <h4 className="font-literary text-sm font-bold text-[#FAF0DE]">
                            «{selectedBook.title}»-এর প্রকাশিত পর্বসমূহ (
                            {toBengaliDigits(selectedBook.porbos.length)})
                          </h4>
                          <div className="space-y-2">
                            {selectedBook.porbos.map((p) => (
                              <div
                                key={p.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#E5B869]/15 bg-[#1B120C] px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-[#F1C97A]">
                                    পর্ব {toBengaliDigits(p.porboNumber)}:
                                  </span>{' '}
                                  <span className="text-[#FAF0DE]">{p.title}</span>
                                  <span className="ml-2 text-[10px] text-[#A89275]">
                                    {toBengaliDigits(p.pages.length)} পৃষ্ঠা •{' '}
                                    {p.audioUrl
                                      ? `Cloudinary (${formatBengaliTime(p.audioDuration)})`
                                      : 'অডিও নেই'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {onOpenPublishedBook && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose();
                                        onOpenPublishedBook(selectedBook.id, p.id);
                                      }}
                                      className="rounded-[3px] border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-300 cursor-pointer"
                                    >
                                      পড়ুন
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => startEditPorbo(p)}
                                    className="rounded-[3px] border border-[#E5B869]/30 px-2 py-1 text-[10px] text-[#EADBC4] hover:border-[#E5B869] cursor-pointer"
                                  >
                                    সম্পাদনা
                                  </button>
                                  {confirmDeletePorboId === p.id ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleDeletePorbo(selectedBook, p.id)
                                      }
                                      className="rounded-[3px] bg-red-600 px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
                                    >
                                      মুছুন?
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeletePorboId(p.id)}
                                      className="rounded-[3px] border border-red-500/30 p-1 text-red-300 hover:bg-red-900/40 cursor-pointer"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </form>
                  )}
                </div>
              )}

              {/* TAB 3: CLOUDINARY & FIREBASE SETTINGS */}
              {activeTab === 'settings' && (
                <div className="grid gap-5 lg:grid-cols-2">
                  {/* Cloudinary Free Unsigned Upload Config */}
                  <form
                    onSubmit={handleSaveCloudinarySettings}
                    className="rounded-[6px] border border-[#E5B869]/25 bg-[#24170F] p-5 space-y-4"
                  >
                    <div className="flex items-center gap-2 text-[#F1C97A]">
                      <Cloud className="h-5 w-5" />
                      <h3 className="font-literary text-base font-bold text-[#FAF0DE]">
                        Cloudinary ফ্রি আনসাইনড আপলোড সেটিংস
                      </h3>
                    </div>
                    <p className="text-xs leading-relaxed text-[#C8AE8A]">
                      Firebase Storage-এর বদলে Cloudinary ফ্রি প্ল্যানে (২৫ জিবি/মাস ফ্রি)
                      বইয়ের কভার, পৃষ্ঠার চিত্র ও স্থায়ী MP3 অডিও সংরক্ষণ করা হয়। কোনো
                      সিক্রেট API key প্রয়োজন নেই — শুধু পাবলিক Cloud Name ও Unsigned
                      Upload Preset দিন।
                    </p>

                    <div>
                      <label className="block text-[11px] text-[#C8AE8A] mb-1">
                        Cloudinary Cloud Name (VITE_CLOUDINARY_CLOUD_NAME)
                      </label>
                      <input
                        type="text"
                        value={cloudNameInput}
                        onChange={(e) => setCloudNameInput(e.target.value)}
                        placeholder="যেমন: dxy123abc"
                        className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#C8AE8A] mb-1">
                        Unsigned Upload Preset (VITE_CLOUDINARY_UPLOAD_PRESET)
                      </label>
                      <input
                        type="text"
                        value={uploadPresetInput}
                        onChange={(e) => setUploadPresetInput(e.target.value)}
                        placeholder="যেমন: puthighor_unsigned"
                        className="w-full rounded-[4px] border border-[#E5B869]/25 bg-[#18100B] px-3 py-2 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
                      />
                    </div>

                    {cloudTestResult && (
                      <div
                        className={`rounded-[4px] border p-3 text-xs break-all ${
                          cloudTestResult.ok
                            ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                            : 'border-red-500/40 bg-red-950/50 text-red-200'
                        }`}
                      >
                        {cloudTestResult.message}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        className="rounded-[4px] bg-[#E5B869] px-4 py-2 text-xs font-bold text-[#1B120C] hover:bg-[#F1C97A] cursor-pointer"
                      >
                        সংরক্ষণ করুন
                      </button>
                      <button
                        type="button"
                        disabled={cloudTestLoading}
                        onClick={() => void handleTestCloudinary()}
                        className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5B869]/45 bg-[#3A2214] px-3.5 py-2 text-xs font-semibold text-[#F1C97A] hover:bg-[#4A2C1B] disabled:opacity-50 cursor-pointer"
                      >
                        {cloudTestLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>সংযোগ পরীক্ষা করুন</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearStoredCloudinaryConfig();
                          setCloudNameInput('');
                          setUploadPresetInput('');
                          setCloudTestResult(null);
                        }}
                        className="text-[11px] text-[#A89275] hover:text-red-300 cursor-pointer ml-auto"
                      >
                        রিসেট
                      </button>
                    </div>

                    <div className="rounded-[4px] border border-[#E5B869]/15 bg-[#18100B] p-3 text-[11px] leading-relaxed text-[#C8AE8A] space-y-1">
                      <p className="font-semibold text-[#FAF0DE]">
                        ফ্রি Unsigned Preset তৈরির নিয়ম (১ মিনিট):
                      </p>
                      <p>১. cloudinary.com-এ ফ্রি অ্যাকাউন্ট খুলুন ও Dashboard থেকে Cloud Name কপি করুন।</p>
                      <p>২. Settings → Upload → Upload presets → Add upload preset ক্লিক করুন।</p>
                      <p>৩. Signing Mode হিসেবে <strong>Unsigned</strong> সিলেক্ট করে Save করুন এবং Preset নামটি উপরে বসান।</p>
                    </div>
                  </form>

                  {/* Firebase Runtime Status (Read-Only) */}
                  <div className="rounded-[6px] border border-[#E5B869]/25 bg-[#24170F] p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[#F1C97A]">
                        <ShieldCheck className="h-5 w-5" />
                        <h3 className="font-literary text-base font-bold text-[#FAF0DE]">
                          Firebase Spark ব্যাকএন্ড স্ট্যাটাস
                        </h3>
                      </div>
                      <button
                        type="button"
                        disabled={checkingFb}
                        onClick={() => void handleRetestFirebase()}
                        className="inline-flex items-center gap-1 rounded-[4px] border border-[#E5B869]/30 px-2.5 py-1 text-[11px] text-[#EADBC4] hover:border-[#E5B869] cursor-pointer"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${checkingFb ? 'animate-spin' : ''}`}
                        />
                        <span>যাচাই করুন</span>
                      </button>
                    </div>

                    <div className="space-y-2 rounded-[4px] border border-[#E5B869]/15 bg-[#18100B] p-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#A89275]">সংযোগ অবস্থা:</span>
                        <span
                          className={`font-semibold ${
                            fbStatus.connectionState === 'connected'
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                          }`}
                        >
                          {fbStatus.connectionState === 'connected'
                            ? 'সংযুক্ত (Firestore সক্রিয়)'
                            : fbStatus.connectionState === 'checking'
                              ? 'যাচাই চলছে...'
                              : 'অফলাইন / ডেমো মোড'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A89275]">Project ID:</span>
                        <span className="font-mono text-[11px] text-[#FAF0DE]">
                          {fbStatus.projectId || '—'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A89275]">Firestore DB:</span>
                        <span className="font-mono text-[11px] text-[#FAF0DE] truncate max-w-[200px]">
                          {fbStatus.databaseId}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A89275]">অ্যাডমিন ইমেইল:</span>
                        <span className="font-mono text-[11px] text-[#F1C97A] truncate max-w-[210px]">
                          {fbStatus.adminEmail}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A89275]">কনফিগ উৎস:</span>
                        <span className="text-[11px] text-[#EADBC4]">
                          {fbStatus.source === 'env'
                            ? 'Environment Variables (VITE_FIREBASE_*)'
                            : `Live Spark Project (${fbStatus.projectId})`}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-[4px] border border-emerald-500/25 bg-emerald-950/30 p-3.5 text-[11px] leading-relaxed text-emerald-200 space-y-1">
                      <p className="font-semibold">১০০% জিরো-কস্ট আর্কিটেকচার সক্রিয়:</p>
                      <p>• বই ও পর্বের মেটাডেটা + টাইমস্ট্যাম্প: Firebase Firestore (Free Spark)</p>
                      <p>• অ্যাডমিন নিরাপত্তা: Firebase Auth + কঠোর Firestore Security Rules</p>
                      <p>• স্থায়ী MP3 অডিও ও চিত্র: Cloudinary Free Unsigned Upload (Firebase Storage ব্যবহৃত নয়)</p>
                      <p>• পাঠক প্লেব্যাক: সরাসরি Cloudinary CDN থেকে — জিরো API খরচ, জিরো ৪২৯ ত্রুটি</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
