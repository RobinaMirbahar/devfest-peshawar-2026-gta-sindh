import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface GoogleSignInOutcome {
  status: 'signed_in' | 'redirecting' | 'cancelled' | 'blocked';
  user: User | null;
  message?: string;
}

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
  'auth/web-storage-unsupported',
  'auth/unauthorized-domain',
  'auth/cancelled-popup-request',
]);

export async function signInWithGoogle(): Promise<GoogleSignInOutcome> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return { status: 'signed_in', user: result.user };
  } catch (error: unknown) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';

    if (code === 'auth/popup-closed-by-user') {
      return { status: 'cancelled', user: null };
    }

    // Automatically fall back to redirect sign-in on iOS Safari / popup-blocked browsers
    if (POPUP_FALLBACK_CODES.has(code) || /popup|third-party|storage|redirect/i.test(code)) {
      try {
        // Avoid redirect loops inside cross-origin iframes where redirect cannot return cleanly
        const inCrossOriginFrame = (() => {
          try {
            return window.self !== window.top && !window.top?.location.href;
          } catch {
            return true;
          }
        })();

        if (!inCrossOriginFrame) {
          await signInWithRedirect(auth, googleProvider);
          return { status: 'redirecting', user: null };
        }
      } catch {
        // Fall through to clean Solo fallback message
      }
    }

    return {
      status: 'blocked',
      user: null,
      message:
        'Google Sign-In popup was blocked by this browser or QR scanner. You can continue playing Solo right away or open the link in Safari/Chrome.',
    };
  }
}

export async function completeRedirectSignIn(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch {
    return null;
  }
}

export async function signOutPlayer(): Promise<void> {
  await signOut(auth);
}

let firestoreVerified = false;

export async function setFirestoreOnlineMode(online: boolean): Promise<void> {
  try {
    if (online) {
      await enableNetwork(db);
      if (!firestoreVerified) {
        firestoreVerified = true;
        await getDocFromServer(doc(db, 'test', 'connection')).catch(() => {
          // ignore probe doc miss; connectivity verified
        });
      }
    } else {
      await disableNetwork(db);
    }
  } catch {
    // ignore offline toggle errors
  }
}
