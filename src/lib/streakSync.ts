import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { ListeningStreakState } from '../types/story';
import {
  mergeListeningStreaks,
  saveListeningStreak,
} from '../utils/storage';
import { auth, db, isFirebaseConfigured } from './firebase';

/**
 * Best-effort sync of listening streak stats to `/users/{uid}` when a user is
 * already signed in via Firebase Auth. Never forces sign-in and never throws
 * errors into public reader flows if rules or connectivity block sync.
 */
export async function hydrateListeningStreakFromFirestore(
  localState: ListeningStreakState
): Promise<ListeningStreakState> {
  if (!isFirebaseConfigured) return localState;
  const uid = auth.currentUser?.uid;
  if (!uid) return localState;

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      return localState;
    }
    const remote = snap.data() as Partial<ListeningStreakState>;
    const merged = mergeListeningStreaks(localState, remote);
    saveListeningStreak(merged);
    return merged;
  } catch {
    // Silent graceful fallback to LocalStorage when offline or rules not yet updated
    return localState;
  }
}

export async function pushListeningStreakToFirestore(
  state: ListeningStreakState
): Promise<void> {
  if (!isFirebaseConfigured) return;
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        currentStreak: state.currentStreak,
        longestStreak: state.longestStreak,
        activeDates: state.activeDates.slice(-366),
        dailySeconds: state.dailySeconds,
        completedPorboKeys: state.completedPorboKeys.slice(-1000),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Best-effort sync only — LocalStorage remains authoritative for zero-friction reading
  }
}
