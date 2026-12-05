import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AudioSegment,
  BookPage,
  Porbo,
  Story,
  StoryCategory,
  WoodcutSceneId,
} from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import { resolveSentenceProsody } from '../utils/storyProsody';
import {
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from './firebase';

const ALLOWED_CATEGORIES: StoryCategory[] = [
  'অ্যাডভেঞ্চার',
  'রহস্য',
  'ভৌতিক',
  'রূপকথা',
  'ইতিহাস',
];

const DEFAULT_FALLBACK_SCENES: WoodcutSceneId[] = [
  'compass_chart',
  'lantern_signal',
  'blue_mist_trees',
  'palm_manuscript',
  'golpata_wind',
  'cabin_lantern',
  'luminous_tide',
  'passur_dawn',
];

export interface FirestoreBookDoc {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  illustrator: string;
  category: StoryCategory;
  coverUrl: string;
  coverFallbackScene?: WoodcutSceneId;
  description: string;
  spineColor: string;
  ribbonColor: string;
  totalPorbos: number;
  published: boolean;
  createdBy: string;
}

export interface FirestorePorboDoc {
  id: string;
  bookId: string;
  porboNumber: number;
  title: string;
  subtitle: string;
  summary: string;
  audioUrl: string;
  audioDuration: number;
  pages: BookPage[];
  published: boolean;
  createdBy: string;
}

export interface AdminBookRecord extends FirestoreBookDoc {
  porbos: FirestorePorboDoc[];
}

export interface SaveBookInput {
  id?: string;
  title: string;
  subtitle?: string;
  author: string;
  illustrator?: string;
  category: StoryCategory;
  coverUrl?: string;
  description: string;
  spineColor?: string;
  ribbonColor?: string;
  published?: boolean;
  existingTotalPorbos?: number;
}

export interface PublishPorboInput {
  id?: string;
  porboNumber: number;
  title: string;
  subtitle?: string;
  summary?: string;
  audioUrl: string;
  audioDuration: number;
  pages: BookPage[];
  published?: boolean;
}

export interface SeedDemoBooksResult {
  createdBooks: number;
  skippedBooks: number;
  createdPorbos: number;
}

function clampString(val: string | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

/**
 * Allows safe HTTPS URLs (Cloudinary) or relative local illustration paths (`/illustrations/...`).
 * Blocks `javascript:`, `data:`, and other unsafe URL schemes.
 */
function sanitizeAssetUrl(url: string | undefined, maxLen: number): string {
  const trimmed = (url ?? '').trim().slice(0, maxLen);
  if (!trimmed) return '';
  if (trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  return '';
}

function generateSafeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function normalizeCategory(raw: unknown): StoryCategory {
  if (
    typeof raw === 'string' &&
    ALLOWED_CATEGORIES.includes(raw as StoryCategory)
  ) {
    return raw as StoryCategory;
  }
  return 'অ্যাডভেঞ্চার';
}

interface RawFirestorePage {
  id?: string;
  pageNumber?: number;
  isPorboOpener?: boolean;
  chapterMotif?: string;
  imageUrl?: string;
  caption?: string;
  plateNumber?: string;
  woodcutSvgScene?: WoodcutSceneId;
  illustration?: Partial<BookPage['illustration']>;
  segments?: Partial<AudioSegment>[];
}

function normalizePages(rawPages: unknown, porboId: string): BookPage[] {
  if (!Array.isArray(rawPages) || rawPages.length === 0) {
    return [
      {
        id: `${porboId}-pg-1`,
        pageNumber: 1,
        isPorboOpener: true,
        illustration: {
          woodcutSvgScene: 'compass_chart',
          plateNumber: 'চিত্র ১',
          caption: 'পুঁথিঘর প্রকাশিত গল্প',
          alt: 'গল্পের চিত্র',
        },
        segments: [
          {
            id: `${porboId}-s-1`,
            text: 'এই পর্বের পাঠ্য শীঘ্রই যুক্ত হবে।',
            startTime: 0,
            endTime: 4,
            mood: 'narration',
          },
        ],
      },
    ];
  }

  return rawPages.slice(0, 80).map((item, idx) => {
    const p = (item ?? {}) as RawFirestorePage;
    const sceneFallback =
      DEFAULT_FALLBACK_SCENES[idx % DEFAULT_FALLBACK_SCENES.length];
    const resolvedImageUrl = sanitizeAssetUrl(
      p.imageUrl ?? p.illustration?.imageUrl,
      1000
    );
    const resolvedScene =
      p.woodcutSvgScene ?? p.illustration?.woodcutSvgScene ?? sceneFallback;
    const resolvedPlate =
      clampString(p.plateNumber ?? p.illustration?.plateNumber, 60) ||
      `চিত্র ${toBengaliDigits(idx + 1)}`;
    const resolvedCaption = clampString(
      p.caption ?? p.illustration?.caption,
      280
    );
    const resolvedAlt =
      clampString(p.illustration?.alt, 200) ||
      `পৃষ্ঠা ${toBengaliDigits(idx + 1)}`;

    const safeSegments: AudioSegment[] =
      Array.isArray(p.segments) && p.segments.length > 0
        ? p.segments.map((seg, sIdx) => ({
            id:
              clampString(seg?.id, 64) ||
              `${porboId}-p${idx + 1}-s${sIdx + 1}`,
            text: clampString(seg?.text, 1200) || '...',
            startTime:
              typeof seg?.startTime === 'number' &&
              Number.isFinite(seg.startTime)
                ? Math.max(0, Number(seg.startTime.toFixed(2)))
                : 0,
            endTime:
              typeof seg?.endTime === 'number' && Number.isFinite(seg.endTime)
                ? Math.max(0.5, Number(seg.endTime.toFixed(2)))
                : 3,
            mood: seg?.mood ?? 'narration',
          }))
        : [
            {
              id: `${porboId}-p${idx + 1}-s1`,
              text: '...',
              startTime: 0,
              endTime: 3,
              mood: 'narration',
            },
          ];

    return {
      id: clampString(p.id, 64) || `${porboId}-pg-${idx + 1}`,
      pageNumber:
        typeof p.pageNumber === 'number' && p.pageNumber > 0
          ? p.pageNumber
          : idx + 1,
      isPorboOpener: idx === 0 || Boolean(p.isPorboOpener),
      chapterMotif: clampString(p.chapterMotif, 120) || undefined,
      illustration: {
        imageUrl: resolvedImageUrl || undefined,
        woodcutSvgScene: resolvedScene,
        plateNumber: resolvedPlate,
        caption: resolvedCaption,
        alt: resolvedAlt,
      },
      segments: safeSegments,
    };
  });
}

function serializePagesForFirestore(pages: BookPage[], porboId: string) {
  return normalizePages(pages, porboId).map((pg) => ({
    id: pg.id,
    pageNumber: pg.pageNumber,
    isPorboOpener: Boolean(pg.isPorboOpener),
    chapterMotif: pg.chapterMotif ?? '',
    imageUrl: sanitizeAssetUrl(pg.illustration.imageUrl, 1000),
    caption: clampString(pg.illustration.caption, 280),
    plateNumber: clampString(pg.illustration.plateNumber, 60),
    woodcutSvgScene: pg.illustration.woodcutSvgScene,
    segments: pg.segments.map((seg) => ({
      id: seg.id,
      text: clampString(seg.text, 1200),
      startTime: Number(Math.max(0, seg.startTime).toFixed(2)),
      endTime: Number(Math.max(0.2, seg.endTime).toFixed(2)),
      mood: seg.mood ?? 'narration',
    })),
  }));
}

function mapBookAndPorbosToStory(
  book: FirestoreBookDoc,
  porboDocs: FirestorePorboDoc[]
): Story {
  const sortedPorbos = [...porboDocs].sort(
    (a, b) => a.porboNumber - b.porboNumber
  );

  const porbos: Porbo[] =
    sortedPorbos.length > 0
      ? sortedPorbos.map((p) => {
          const pages = normalizePages(p.pages, p.id);
          const lastSeg =
            pages[pages.length - 1]?.segments[
              pages[pages.length - 1].segments.length - 1
            ];
          const computedDuration =
            p.audioDuration > 0
              ? p.audioDuration
              : Math.max(10, lastSeg?.endTime ?? 30);

          return {
            id: p.id,
            number: p.porboNumber,
            title: p.title,
            subtitle: p.subtitle || `পর্ব ${toBengaliDigits(p.porboNumber)}`,
            summary: p.summary || book.description,
            audioUrl: p.audioUrl || undefined,
            totalDurationSec: Number(computedDuration.toFixed(2)),
            pages,
          };
        })
      : [
          {
            id: `${book.id}-porbo-1`,
            number: 1,
            title: 'ভূমিকা ও প্রথম অধ্যায়',
            subtitle: 'পর্ব ১',
            summary: book.description || 'নতুন প্রকাশিত গল্প',
            totalDurationSec: 12,
            pages: normalizePages([], `${book.id}-porbo-1`),
          },
        ];

  return {
    id: book.id,
    title: book.title,
    subtitle: book.subtitle || `${book.category} ধারাবাহিক`,
    author: book.author,
    illustrator: book.illustrator || 'পুঁথিঘর স্টুডিও',
    genre: `${book.category} • অডিওবুক`,
    categories: [book.category],
    editionYear: 'লাইভ সংস্করণ',
    synopsis: book.description,
    coverImage: book.coverUrl || '',
    coverFallbackScene: book.coverFallbackScene ?? 'compass_chart',
    spineColor: book.spineColor || '#4B2818',
    ribbonColor: book.ribbonColor || '#B5382B',
    porbos,
    glossary: {},
  };
}

/**
 * Public catalog loader: reads books and their porbos from Firestore (`books` & `books/{bookId}/porbos`).
 * Works seamlessly whether docs include `published: true` or were created manually in Firebase Console.
 */
export async function fetchPublishedFirestoreStories(): Promise<Story[]> {
  if (!isFirebaseConfigured) return [];

  const booksPath = 'books';
  let bookSnapshots;
  try {
    const publishedBooksQuery = query(
      collection(db, booksPath),
      where('published', '==', true)
    );
    bookSnapshots = await getDocs(publishedBooksQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, booksPath);
  }

  const stories: Story[] = [];

  for (const docSnap of bookSnapshots.docs) {
    const d = docSnap.data();
    // Strictly skip drafts on the public bookshelf
    if (d.published !== true) continue;

    const bookDoc: FirestoreBookDoc = {
      id: docSnap.id,
      title: typeof d.title === 'string' ? d.title : 'শিরোনামহীন বই',
      subtitle: typeof d.subtitle === 'string' ? d.subtitle : '',
      author: typeof d.author === 'string' ? d.author : 'অজ্ঞাত লেখক',
      illustrator: typeof d.illustrator === 'string' ? d.illustrator : '',
      category: normalizeCategory(d.category),
      coverUrl: typeof d.coverUrl === 'string' ? d.coverUrl : '',
      coverFallbackScene:
        typeof d.coverFallbackScene === 'string'
          ? (d.coverFallbackScene as WoodcutSceneId)
          : undefined,
      description: typeof d.description === 'string' ? d.description : '',
      spineColor: typeof d.spineColor === 'string' ? d.spineColor : '#4B2818',
      ribbonColor: typeof d.ribbonColor === 'string' ? d.ribbonColor : '#B5382B',
      totalPorbos: typeof d.totalPorbos === 'number' ? d.totalPorbos : 0,
      published: d.published !== false,
      createdBy: typeof d.createdBy === 'string' ? d.createdBy : '',
    };

    const porbosPath = `books/${docSnap.id}/porbos`;
    let porboSnapshots;
    try {
      porboSnapshots = await getDocs(collection(db, porbosPath));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, porbosPath);
    }

    const porbos: FirestorePorboDoc[] = porboSnapshots.docs
      .filter((pSnap) => pSnap.data().published !== false)
      .map((pSnap) => {
        const pd = pSnap.data();
        return {
          id: pSnap.id,
          bookId: docSnap.id,
          porboNumber:
            typeof pd.porboNumber === 'number' ? pd.porboNumber : 1,
          title: typeof pd.title === 'string' ? pd.title : 'পর্ব',
          subtitle: typeof pd.subtitle === 'string' ? pd.subtitle : '',
          summary: typeof pd.summary === 'string' ? pd.summary : '',
          audioUrl: typeof pd.audioUrl === 'string' ? pd.audioUrl : '',
          audioDuration:
            typeof pd.audioDuration === 'number' ? pd.audioDuration : 0,
          pages: normalizePages(pd.pages, pSnap.id),
          published: pd.published !== false,
          createdBy: typeof pd.createdBy === 'string' ? pd.createdBy : '',
        };
      });

    stories.push(mapBookAndPorbosToStory(bookDoc, porbos));
  }

  return stories;
}

/**
 * Admin loader: fetches all books (published & drafts) and their porbos for Admin Studio.
 */
export async function fetchAdminBooksWithPorbos(): Promise<AdminBookRecord[]> {
  if (!isFirebaseConfigured) return [];

  const booksPath = 'books';
  let bookSnapshots;
  try {
    bookSnapshots = await getDocs(collection(db, booksPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, booksPath);
  }

  const results: AdminBookRecord[] = [];
  for (const docSnap of bookSnapshots.docs) {
    const d = docSnap.data();
    const porbosPath = `books/${docSnap.id}/porbos`;
    let porboSnapshots;
    try {
      porboSnapshots = await getDocs(collection(db, porbosPath));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, porbosPath);
    }

    const porbos: FirestorePorboDoc[] = porboSnapshots.docs
      .map((pSnap) => {
        const pd = pSnap.data();
        return {
          id: pSnap.id,
          bookId: docSnap.id,
          porboNumber:
            typeof pd.porboNumber === 'number' ? pd.porboNumber : 1,
          title: typeof pd.title === 'string' ? pd.title : 'পর্ব',
          subtitle: typeof pd.subtitle === 'string' ? pd.subtitle : '',
          summary: typeof pd.summary === 'string' ? pd.summary : '',
          audioUrl: typeof pd.audioUrl === 'string' ? pd.audioUrl : '',
          audioDuration:
            typeof pd.audioDuration === 'number' ? pd.audioDuration : 0,
          pages: normalizePages(pd.pages, pSnap.id),
          published: pd.published !== false,
          createdBy: typeof pd.createdBy === 'string' ? pd.createdBy : '',
        };
      })
      .sort((a, b) => a.porboNumber - b.porboNumber);

    results.push({
      id: docSnap.id,
      title: typeof d.title === 'string' ? d.title : '',
      subtitle: typeof d.subtitle === 'string' ? d.subtitle : '',
      author: typeof d.author === 'string' ? d.author : '',
      illustrator: typeof d.illustrator === 'string' ? d.illustrator : '',
      category: normalizeCategory(d.category),
      coverUrl: typeof d.coverUrl === 'string' ? d.coverUrl : '',
      coverFallbackScene:
        typeof d.coverFallbackScene === 'string'
          ? (d.coverFallbackScene as WoodcutSceneId)
          : undefined,
      description: typeof d.description === 'string' ? d.description : '',
      spineColor: typeof d.spineColor === 'string' ? d.spineColor : '#4B2818',
      ribbonColor: typeof d.ribbonColor === 'string' ? d.ribbonColor : '#B5382B',
      totalPorbos: porbos.length,
      published: d.published !== false,
      createdBy: typeof d.createdBy === 'string' ? d.createdBy : '',
      porbos,
    });
  }

  return results;
}

/**
 * Create or update a Book in Firestore `/books/{bookId}`.
 */
export async function saveBookToFirestore(
  input: SaveBookInput,
  user: User
): Promise<string> {
  const title = clampString(input.title, 200);
  const author = clampString(input.author, 150);
  if (!title) throw new Error('বইয়ের শিরোনাম আবশ্যক।');
  if (!author) throw new Error('লেখকের নাম আবশ্যক।');

  const bookId = input.id ? input.id : generateSafeDocId('book');
  const bookPath = `books/${bookId}`;
  const bookRef = doc(db, 'books', bookId);

  const sharedFields = {
    id: bookId,
    title,
    subtitle: clampString(input.subtitle, 240),
    author,
    illustrator: clampString(input.illustrator, 150) || 'পুঁথিঘর স্টুডিও',
    category: normalizeCategory(input.category),
    coverUrl: sanitizeAssetUrl(input.coverUrl, 1000),
    description: clampString(input.description, 2000),
    spineColor: clampString(input.spineColor, 32) || '#4B2818',
    ribbonColor: clampString(input.ribbonColor, 32) || '#B5382B',
    totalPorbos: Math.max(
      0,
      Math.min(500, Math.round(input.existingTotalPorbos ?? 0))
    ),
    published: input.published ?? false,
    updatedAt: serverTimestamp(),
  };

  if (input.id) {
    try {
      await updateDoc(bookRef, sharedFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, bookPath);
    }
  } else {
    try {
      await setDoc(bookRef, {
        ...sharedFields,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, bookPath);
    }
  }

  return bookId;
}

/**
 * Publishes a draft book or moves a published book back to Draft in Firestore.
 */
export async function setBookPublishedStatus(
  bookId: string,
  published: boolean
): Promise<void> {
  const bookPath = `books/${bookId}`;
  try {
    await updateDoc(doc(db, 'books', bookId), {
      published: Boolean(published),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, bookPath);
  }
}

/**
 * Delete a Book and all of its sub-collection Porbos.
 */
export async function deleteBookFromFirestore(bookId: string): Promise<void> {
  const porbosPath = `books/${bookId}/porbos`;
  try {
    const porboSnaps = await getDocs(collection(db, porbosPath));
    for (const pDoc of porboSnaps.docs) {
      await deleteDoc(pDoc.ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, porbosPath);
  }

  const bookPath = `books/${bookId}`;
  try {
    await deleteDoc(doc(db, 'books', bookId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, bookPath);
  }
}

/**
 * Atomically publish/update a Porbo in `/books/{bookId}/porbos/{porboId}`
 * and update `totalPorbos` on `/books/{bookId}`.
 */
export async function publishPorboToFirestore(
  bookId: string,
  input: PublishPorboInput,
  newTotalPorbos: number,
  user: User
): Promise<string> {
  const title = clampString(input.title, 200);
  if (!title) throw new Error('পর্বের শিরোনাম আবশ্যক।');
  if (!input.pages || input.pages.length === 0) {
    throw new Error('পর্বে অন্তত একটি পৃষ্ঠা থাকতে হবে।');
  }

  const porboId = input.id
    ? input.id
    : generateSafeDocId(`porbo-${input.porboNumber}`);
  const porboPath = `books/${bookId}/porbos/${porboId}`;
  const porboRef = doc(db, 'books', bookId, 'porbos', porboId);
  const bookRef = doc(db, 'books', bookId);

  const serializedPages = serializePagesForFirestore(input.pages, porboId);
  const safeDuration = Number(
    Math.max(0, Math.min(36000, input.audioDuration || 0)).toFixed(2)
  );
  const safePorboNumber = Math.max(
    1,
    Math.min(500, Math.round(input.porboNumber))
  );

  const batch = writeBatch(db);

  if (input.id) {
    batch.update(porboRef, {
      id: porboId,
      porboNumber: safePorboNumber,
      title,
      subtitle: clampString(input.subtitle, 240),
      summary: clampString(input.summary, 1000),
      audioUrl: sanitizeAssetUrl(input.audioUrl, 1500),
      audioDuration: safeDuration,
      pages: serializedPages,
      published: input.published ?? true,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(porboRef, {
      id: porboId,
      bookId,
      porboNumber: safePorboNumber,
      title,
      subtitle: clampString(input.subtitle, 240),
      summary: clampString(input.summary, 1000),
      audioUrl: sanitizeAssetUrl(input.audioUrl, 1500),
      audioDuration: safeDuration,
      pages: serializedPages,
      published: input.published ?? true,
      createdBy: user.uid,
      publishedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(bookRef, {
    totalPorbos: Math.max(0, Math.min(500, Math.round(newTotalPorbos))),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      input.id ? OperationType.UPDATE : OperationType.CREATE,
      porboPath
    );
  }

  return porboId;
}

export async function deletePorboFromFirestore(
  bookId: string,
  porboId: string,
  remainingPorbos: number
): Promise<void> {
  const porboPath = `books/${bookId}/porbos/${porboId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'books', bookId, 'porbos', porboId));
  batch.update(doc(db, 'books', bookId), {
    totalPorbos: Math.max(0, Math.min(500, Math.round(remainingPorbos))),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, porboPath);
  }
}

/**
 * One-click "Seed Demo Books to Firestore":
 * Populates Firestore with initial Bengali sample books & their Porbos (skips any book ID that already exists).
 */
export async function seedDemoBooksToFirestore(
  demoStories: Story[],
  user: User
): Promise<SeedDemoBooksResult> {
  let existingIds = new Set<string>();
  try {
    const existingSnaps = await getDocs(collection(db, 'books'));
    existingIds = new Set(existingSnaps.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'books');
  }

  let createdBooks = 0;
  let skippedBooks = 0;
  let createdPorbos = 0;

  for (const story of demoStories) {
    const safeBookId = story.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
    if (existingIds.has(safeBookId)) {
      skippedBooks += 1;
      continue;
    }

    const bookPath = `books/${safeBookId}`;
    const bookRef = doc(db, 'books', safeBookId);
    const primaryCat = normalizeCategory(story.categories[0]);

    try {
      await setDoc(bookRef, {
        id: safeBookId,
        title: clampString(story.title, 200),
        subtitle: clampString(story.subtitle, 240),
        author: clampString(story.author, 150),
        illustrator: clampString(story.illustrator, 150),
        category: primaryCat,
        coverUrl: sanitizeAssetUrl(story.coverImage, 1000),
        coverFallbackScene: story.coverFallbackScene,
        description: clampString(story.synopsis, 2000),
        spineColor: clampString(story.spineColor, 32) || '#4B2818',
        ribbonColor: clampString(story.ribbonColor, 32) || '#B5382B',
        totalPorbos: story.porbos.length,
        published: true,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdBooks += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, bookPath);
    }

    const batch = writeBatch(db);
    for (const porbo of story.porbos) {
      const safePorboId = porbo.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
      const porboRef = doc(db, 'books', safeBookId, 'porbos', safePorboId);
      batch.set(porboRef, {
        id: safePorboId,
        bookId: safeBookId,
        porboNumber: porbo.number,
        title: clampString(porbo.title, 200),
        subtitle: clampString(porbo.subtitle, 240),
        summary: clampString(porbo.summary, 1000),
        audioUrl: sanitizeAssetUrl(porbo.audioUrl, 1500),
        audioDuration: Number((porbo.totalDurationSec || 0).toFixed(2)),
        pages: serializePagesForFirestore(porbo.pages, safePorboId),
        published: true,
        createdBy: user.uid,
        publishedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdPorbos += 1;
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${bookPath}/porbos`);
    }
  }

  return { createdBooks, skippedBooks, createdPorbos };
}

/**
 * Splits raw Bengali story prose into illustrated book pages with clean sentence segments.
 * Supports explicit `---` page markers, blank-line paragraphs, or automatic 4-sentence pages.
 */
export function splitBengaliTextIntoPages(
  rawText: string,
  porboNumber = 1,
  sentencesPerPage = 4
): BookPage[] {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const extractSentences = (block: string): string[] => {
    return block
      .replace(/\n+/g, ' ')
      .split(/(?<=[।?!])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  };

  let pageSentenceGroups: string[][] = [];

  if (cleaned.includes('---')) {
    pageSentenceGroups = cleaned
      .split(/\n?---+\n?/)
      .map((block) => extractSentences(block))
      .filter((arr) => arr.length > 0);
  } else {
    const paragraphs = cleaned
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (paragraphs.length >= 2) {
      let currentGroup: string[] = [];
      for (const para of paragraphs) {
        const sents = extractSentences(para);
        if (
          currentGroup.length > 0 &&
          currentGroup.length + sents.length > Math.max(sentencesPerPage + 1, 5)
        ) {
          pageSentenceGroups.push(currentGroup);
          currentGroup = [...sents];
        } else {
          currentGroup.push(...sents);
        }
      }
      if (currentGroup.length > 0) pageSentenceGroups.push(currentGroup);
    } else {
      const allSentences = extractSentences(cleaned);
      for (let i = 0; i < allSentences.length; i += sentencesPerPage) {
        pageSentenceGroups.push(allSentences.slice(i, i + sentencesPerPage));
      }
    }
  }

  let cursor = 0;
  return pageSentenceGroups.slice(0, 80).map((sentences, pageIdx) => {
    const segments: AudioSegment[] = sentences.map((sentence, sIdx) => {
      const estSec = Math.max(
        2.2,
        Number((sentence.length / 11 + 0.4).toFixed(2))
      );
      const startTime = Number(cursor.toFixed(2));
      const endTime = Number((cursor + estSec).toFixed(2));
      cursor = endTime;

      const detected = resolveSentenceProsody(sentence).mood;
      const mood = detected === 'question' ? 'suspense' : detected;

      return {
        id: `p${porboNumber}-pg${pageIdx + 1}-s${sIdx + 1}`,
        text: sentence,
        startTime,
        endTime,
        mood,
      };
    });

    const scene =
      DEFAULT_FALLBACK_SCENES[pageIdx % DEFAULT_FALLBACK_SCENES.length];

    return {
      id: `p${porboNumber}-pg-${pageIdx + 1}`,
      pageNumber: pageIdx + 1,
      isPorboOpener: pageIdx === 0,
      illustration: {
        woodcutSvgScene: scene,
        plateNumber: `চিত্র ${toBengaliDigits(porboNumber)}.${toBengaliDigits(pageIdx + 1)}`,
        caption:
          sentences[0]?.slice(0, 72) || `পৃষ্ঠা ${toBengaliDigits(pageIdx + 1)}`,
        alt: `পর্ব ${toBengaliDigits(porboNumber)} পৃষ্ঠা ${toBengaliDigits(pageIdx + 1)}`,
      },
      segments,
    };
  });
}

/**
 * Proportionally recalculates startTime / endTime for every sentence across all pages
 * to exactly match the real `audioDuration` returned by Cloudinary or decoded audio.
 */
export function recalculatePageTimestampsForDuration(
  pages: BookPage[],
  audioDurationSec: number
): BookPage[] {
  if (
    !pages.length ||
    !Number.isFinite(audioDurationSec) ||
    audioDurationSec <= 0
  ) {
    return pages;
  }

  const allSegments = pages.flatMap((p) => p.segments);
  if (allSegments.length === 0) return pages;

  const weights = allSegments.map((seg) => {
    const chars = Math.max(8, seg.text.trim().length);
    const pauseBonus = /[.।?!…—]$/.test(seg.text.trim()) ? 5 : 2;
    return chars + pauseBonus;
  });
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

  let cursor = 0;
  let segCursor = 0;

  return pages.map((page) => {
    const nextSegments = page.segments.map((seg) => {
      const weight = weights[segCursor] ?? 10;
      const isLast = segCursor === allSegments.length - 1;
      segCursor += 1;

      const sliceSec = (weight / totalWeight) * audioDurationSec;
      const startTime = Number(cursor.toFixed(2));
      const endTime = isLast
        ? Number(audioDurationSec.toFixed(2))
        : Number(Math.min(audioDurationSec, cursor + sliceSec).toFixed(2));
      cursor = endTime;

      return {
        ...seg,
        startTime,
        endTime: Math.max(startTime + 0.25, endTime),
      };
    });

    return {
      ...page,
      segments: nextSegments,
    };
  });
}
