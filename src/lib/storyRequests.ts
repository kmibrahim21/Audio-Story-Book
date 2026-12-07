import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  STORY_REQUEST_CATEGORIES,
  type StoryRequestCategory,
  type StoryRequestItem,
  type StoryRequestStatus,
} from '../types/story';

const STORY_REQUESTS_COLLECTION = 'story_requests';

export const STORY_REQUEST_MAX_TITLE_LEN = 100;
export const STORY_REQUEST_MAX_NOTE_LEN = 240;

const VALID_CATEGORY_SET = new Set<string>(STORY_REQUEST_CATEGORIES);
const VALID_STATUS_SET = new Set<StoryRequestStatus>([
  'pending',
  'planned',
  'published',
]);

function extractTimestampMs(value: unknown): number {
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return Date.now();
}

function mapDocToStoryRequest(
  snap: QueryDocumentSnapshot<DocumentData>
): StoryRequestItem {
  const data = snap.data() as Record<string, unknown>;
  const rawCategory = typeof data.category === 'string' ? data.category : '';
  const category: StoryRequestCategory = VALID_CATEGORY_SET.has(rawCategory)
    ? (rawCategory as StoryRequestCategory)
    : 'অন্যান্য';

  const rawStatus = typeof data.status === 'string' ? data.status : 'pending';
  const status: StoryRequestStatus = VALID_STATUS_SET.has(
    rawStatus as StoryRequestStatus
  )
    ? (rawStatus as StoryRequestStatus)
    : 'pending';

  const votes =
    typeof data.votes === 'number' && Number.isFinite(data.votes)
      ? Math.max(1, Math.floor(data.votes))
      : 1;

  return {
    id: snap.id,
    title: typeof data.title === 'string' ? data.title.trim() : '',
    category,
    note: typeof data.note === 'string' ? data.note.trim() : '',
    votes,
    status,
    createdAtMs: extractTimestampMs(data.createdAt),
  };
}

/**
 * Fetches the top community story requests sorted by votes descending.
 */
export async function fetchTopStoryRequests(
  maxCount = 5
): Promise<StoryRequestItem[]> {
  try {
    const q = query(
      collection(db, STORY_REQUESTS_COLLECTION),
      orderBy('votes', 'desc'),
      limit(Math.max(1, Math.min(maxCount, 50)))
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map(mapDocToStoryRequest)
      .filter((item) => item.title.length > 0);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, STORY_REQUESTS_COLLECTION);
  }
}

/**
 * Fetches community story requests for Admin moderation, ordered by votes descending.
 */
export async function fetchAllStoryRequestsForAdmin(
  maxCount = 100
): Promise<StoryRequestItem[]> {
  try {
    const q = query(
      collection(db, STORY_REQUESTS_COLLECTION),
      orderBy('votes', 'desc'),
      limit(Math.max(1, Math.min(maxCount, 200)))
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(mapDocToStoryRequest);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, STORY_REQUESTS_COLLECTION);
  }
}

export interface SubmitStoryRequestInput {
  title: string;
  category: StoryRequestCategory;
  note?: string;
}

/**
 * Creates a new community story request with strict length clamping and initial vote = 1.
 */
export async function submitStoryRequest(
  input: SubmitStoryRequestInput
): Promise<StoryRequestItem> {
  const title = input.title.trim().slice(0, STORY_REQUEST_MAX_TITLE_LEN);
  if (!title) {
    throw new Error('অনুগ্রহ করে গল্প বা সাহাবির নাম লিখুন।');
  }
  const category: StoryRequestCategory = VALID_CATEGORY_SET.has(input.category)
    ? input.category
    : 'অন্যান্য';
  const note = (input.note ?? '').trim().slice(0, STORY_REQUEST_MAX_NOTE_LEN);

  try {
    const docRef = await addDoc(collection(db, STORY_REQUESTS_COLLECTION), {
      title,
      category,
      note,
      votes: 1,
      status: 'pending' as StoryRequestStatus,
      createdAt: serverTimestamp(),
    });
    return {
      id: docRef.id,
      title,
      category,
      note,
      votes: 1,
      status: 'pending',
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      STORY_REQUESTS_COLLECTION
    );
  }
}

/**
 * Atomically increments a story request's vote count by +1.
 */
export async function upvoteStoryRequest(requestId: string): Promise<void> {
  const trimmedId = requestId.trim();
  if (!trimmedId) return;
  try {
    await updateDoc(doc(db, STORY_REQUESTS_COLLECTION, trimmedId), {
      votes: increment(1),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${STORY_REQUESTS_COLLECTION}/${trimmedId}`
    );
  }
}

/**
 * Admin-only: updates the moderation/production status of a story request.
 */
export async function updateStoryRequestStatus(
  requestId: string,
  status: StoryRequestStatus
): Promise<void> {
  const trimmedId = requestId.trim();
  if (!trimmedId || !VALID_STATUS_SET.has(status)) return;
  try {
    await updateDoc(doc(db, STORY_REQUESTS_COLLECTION, trimmedId), {
      status,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${STORY_REQUESTS_COLLECTION}/${trimmedId}`
    );
  }
}

/**
 * Admin-only: deletes a spam or duplicate story request.
 */
export async function deleteStoryRequest(requestId: string): Promise<void> {
  const trimmedId = requestId.trim();
  if (!trimmedId) return;
  try {
    await deleteDoc(doc(db, STORY_REQUESTS_COLLECTION, trimmedId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${STORY_REQUESTS_COLLECTION}/${trimmedId}`
    );
  }
}
