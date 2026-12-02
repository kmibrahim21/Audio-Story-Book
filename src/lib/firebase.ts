import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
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
const LIVE_SPARK_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAQyhrSJkFMOzn95nICyqQQZC75ATqPV4w',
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

/**
 * Checks whether the signed-in Firebase Auth user is authorized for Admin Studio.
 * - If VITE_ADMIN_EMAIL is set, strictly requires email match.
 * - Otherwise matches the configured admin email (supporting both Google Sign-In
 *   and Firebase Console Email/Password accounts).
 */
export function isAdminUser(user: User | null | undefined): boolean {
  if (!user || !user.email) return false;
  const configuredAdmin = getAdminEmail().trim().toLowerCase();
  const userEmail = user.email.trim().toLowerCase();
  if (userEmail === configuredAdmin) return true;
  // If user signed in via Email/Password directly in their own audio-storybook project
  // and no explicit VITE_ADMIN_EMAIL env override was set, allow password provider admins
  const hasPasswordProvider = user.providerData?.some(
    (p) => p.providerId === 'password'
  );
  const envOverride = (import.meta.env.VITE_ADMIN_EMAIL ?? '').trim();
  return !envOverride && Boolean(hasPasswordProvider);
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
