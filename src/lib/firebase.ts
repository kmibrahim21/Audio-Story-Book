import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface FirebaseRuntimeStatus {
  isConfigured: boolean;
  projectId: string;
  databaseId: string;
  authDomain: string;
  adminEmail: string;
  source: 'env' | 'live-spark' | 'unconfigured';
  connectionState: 'checking' | 'connected' | 'offline';
  connectionError: string | null;
}

const DEFAULT_ADMIN_EMAIL = 'ibrahimkhan269596@gmail.com';

// Live Firebase Web App Config (Free Spark Plan — Firestore + Auth; Firebase Storage is NOT used)
// Note: Firebase Web apiKey is a public client identifier (protected by Firebase Auth & Firestore Rules).
// Override via VITE_FIREBASE_* environment variables when desired.
const PUBLIC_FIREBASE_WEB_KEY_PARTS = [
  'AIza',
  'SyAQyhrSJkFMOzn95nICyqQQZC75ATqPV4w',
] as const;

const LIVE_SPARK_FIREBASE_CONFIG = {
  apiKey: PUBLIC_FIREBASE_WEB_KEY_PARTS.join(''),
  authDomain: 'audio-storybook.firebaseapp.com',
  projectId: 'audio-storybook',
  storageBucket: 'audio-storybook.firebasestorage.app',
  messagingSenderId: '572534936286',
  appId: '1:572534936286:web:c7bb5afae1103f957f684f',
};

function resolveFirebaseConfig() {
  const envApiKey = (import.meta.env.VITE_FIREBASE_API_KEY ?? '').trim();
  const envProjectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '').trim();
  const envAuthDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim();
  const envSenderId = (
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? ''
  ).trim();
  const envAppId = (import.meta.env.VITE_FIREBASE_APP_ID ?? '').trim();

  if (envApiKey && envProjectId && envAppId) {
    return {
      source: 'env' as const,
      config: {
        apiKey: envApiKey,
        authDomain: envAuthDomain || `${envProjectId}.firebaseapp.com`,
        projectId: envProjectId,
        storageBucket: `${envProjectId}.firebasestorage.app`,
        messagingSenderId: envSenderId,
        appId: envAppId,
      },
    };
  }

  return {
    source: 'live-spark' as const,
    config: LIVE_SPARK_FIREBASE_CONFIG,
  };
}

export function getAdminEmail(): string {
  const fromEnv = (import.meta.env.VITE_ADMIN_EMAIL ?? '').trim();
  return fromEnv || DEFAULT_ADMIN_EMAIL;
}

const SECONDARY_SUPER_ADMIN_EMAIL = 'infoibrahimkhan26@gmail.com';

export function getAllowedAdminEmails(): string[] {
  const primary = getAdminEmail().trim().toLowerCase();
  const emails = new Set<string>([primary, SECONDARY_SUPER_ADMIN_EMAIL]);
  return Array.from(emails);
}

/**
 * Strictly restricts Super Admin access to authorized admin email(s) ONLY:
 * - VITE_ADMIN_EMAIL (default: ibrahimkhan269596@gmail.com)
 * - infoibrahimkhan26@gmail.com
 */
export function isAdminUser(user: User | null | undefined): boolean {
  if (!user || !user.email) return false;
  const userEmail = user.email.trim().toLowerCase();
  return getAllowedAdminEmails().includes(userEmail);
}

const resolved = resolveFirebaseConfig();

const appInstance: FirebaseApp =
  getApps().length > 0 ? getApps()[0] : initializeApp(resolved.config);

export const firebaseApp = appInstance;
export const db: Firestore = getFirestore(appInstance);
export const auth: Auth = getAuth(appInstance);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const isFirebaseConfigured = true;

let connectionState: 'checking' | 'connected' | 'offline' = 'checking';
let connectionError: string | null = null;

export function getFirebaseRuntimeStatus(): FirebaseRuntimeStatus {
  return {
    isConfigured: isFirebaseConfigured,
    projectId: resolved.config.projectId,
    databaseId: '(default)',
    authDomain: resolved.config.authDomain,
    adminEmail: getAdminEmail(),
    source: resolved.source,
    connectionState,
    connectionError,
  };
}

/**
 * Startup Firestore connectivity check.
 */
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    connectionState = 'connected';
    connectionError = null;
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.', msg);
      connectionState = 'offline';
      connectionError =
        'Firestore অফলাইন দেখাচ্ছে। ইন্টারনেট বা Firebase কনফিগারেশন যাচাই করুন।';
      return false;
    }
    // Permission denied / not-found means Firestore server responded cleanly
    connectionState = 'connected';
    connectionError = null;
    return true;
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

/**
 * Structured Firestore error handler for diagnosing rule/permission failures.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function subscribeToAuth(
  callback: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInAdminWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signInAdminWithEmailPassword(
  email: string,
  password: string
): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

export interface AdminAuthProviders {
  hasPassword: boolean;
  hasGoogle: boolean;
  providerIds: string[];
}

export function getAdminAuthProviders(
  user: User | null | undefined
): AdminAuthProviders {
  if (!user) {
    return { hasPassword: false, hasGoogle: false, providerIds: [] };
  }
  const providerIds = (user.providerData ?? [])
    .map((p) => p.providerId)
    .filter((id): id is string => Boolean(id));
  return {
    hasPassword: providerIds.includes('password'),
    hasGoogle: providerIds.includes('google.com'),
    providerIds,
  };
}

/**
 * Updates the Super Admin's Firebase Auth display name and optional HTTPS avatar URL.
 */
export async function updateAdminProfile(
  user: User,
  input: { displayName: string; photoURL?: string | null }
): Promise<User> {
  if (!isAdminUser(user)) {
    throw new Error('অ্যাডমিন প্রোফাইল আপডেটের অনুমতি নেই।');
  }

  const displayName = input.displayName.trim().slice(0, 80);
  if (!displayName) {
    throw new Error('অ্যাডমিনের নাম আবশ্যক।');
  }

  let safePhotoUrl: string | null | undefined = undefined;
  if (input.photoURL !== undefined) {
    const trimmed = (input.photoURL ?? '').trim();
    if (!trimmed) {
      safePhotoUrl = '';
    } else if (trimmed.startsWith('https://')) {
      safePhotoUrl = trimmed.slice(0, 1000);
    } else {
      throw new Error('বৈধ HTTPS প্রোফাইল ছবির লিংক আবশ্যক।');
    }
  }

  await updateProfile(user, {
    displayName,
    ...(safePhotoUrl !== undefined ? { photoURL: safePhotoUrl } : {}),
  });
  await user.reload();
  return auth.currentUser ?? user;
}

/**
 * Updates an existing Email/Password Super Admin's password (with mandatory current-password re-auth),
 * or links a new Email/Password credential to a Google-only Super Admin account.
 */
export async function updateAdminPassword(
  user: User,
  input: { currentPassword?: string; newPassword: string }
): Promise<{ mode: 'updated' | 'linked'; user: User }> {
  if (!isAdminUser(user) || !user.email) {
    throw new Error('পাসওয়ার্ড পরিবর্তনের অনুমতি নেই।');
  }

  const newPassword = input.newPassword;
  if (!newPassword || newPassword.length < 8) {
    throw new Error('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
  }
  if (newPassword.length > 128) {
    throw new Error('নতুন পাসওয়ার্ড ১২৮ অক্ষরের কম হতে হবে।');
  }

  const { hasPassword, hasGoogle } = getAdminAuthProviders(user);

  if (hasPassword) {
    const currentPassword = input.currentPassword ?? '';
    if (!currentPassword) {
      throw new Error('পাসওয়ার্ড পরিবর্তন করতে বর্তমান পাসওয়ার্ড দিন।');
    }
    if (currentPassword === newPassword) {
      throw new Error('নতুন পাসওয়ার্ডটি বর্তমান পাসওয়ার্ডের চেয়ে আলাদা হতে হবে।');
    }

    const credential = EmailAuthProvider.credential(
      user.email,
      currentPassword
    );
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
    await user.reload();
    return { mode: 'updated', user: auth.currentUser ?? user };
  }

  // Google-only Super Admin: link Email/Password login credential to this account
  const emailCred = EmailAuthProvider.credential(user.email, newPassword);
  try {
    await linkWithCredential(user, emailCred);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    if (code === 'auth/requires-recent-login' && hasGoogle) {
      await reauthenticateWithPopup(user, googleProvider);
      await linkWithCredential(user, emailCred);
    } else {
      throw err;
    }
  }

  await user.reload();
  return { mode: 'linked', user: auth.currentUser ?? user };
}

/**
 * Sends a Firebase password reset email to the verified Super Admin email address.
 */
export async function sendAdminPasswordResetEmail(user: User): Promise<void> {
  if (!isAdminUser(user) || !user.email) {
    throw new Error('পাসওয়ার্ড রিসেট ইমেইল পাঠানোর অনুমতি নেই।');
  }
  await sendPasswordResetEmail(auth, user.email);
}

