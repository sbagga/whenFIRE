import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  AppCheck,
  ReCaptchaV3Provider,
  initializeAppCheck,
} from 'firebase/app-check';
import {
  Auth,
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';

export const DEFAULT_GCP_PROJECT_ID = 'fifth-catcher-455501-p8';

const PLACEHOLDER_PREFIX = 'your-';

function cleanEnvValue(value: string | undefined): string {
  const trimmed = (value || '').trim();
  if (!trimmed || trimmed.toLowerCase().startsWith(PLACEHOLDER_PREFIX)) {
    return '';
  }
  return trimmed;
}

const apiKey = cleanEnvValue(import.meta.env.VITE_FIREBASE_API_KEY);
const projectId =
  cleanEnvValue(import.meta.env.VITE_FIREBASE_PROJECT_ID) ||
  DEFAULT_GCP_PROJECT_ID;
const authDomain =
  cleanEnvValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) ||
  `${projectId}.firebaseapp.com`;
const appId = cleanEnvValue(import.meta.env.VITE_FIREBASE_APP_ID);
const appCheckSiteKey = cleanEnvValue(
  import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY
);
const appCheckDebugToken = cleanEnvValue(
  import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN
);

/**
 * Public Firebase Web App identifiers ONLY (zero secrets).
 * OAuth Client Secrets stay exclusively server-side inside Google/Firebase Auth.
 * Per-user access control is enforced server-side via Firestore Security Rules,
 * plus optional Firebase App Check attestation (reCAPTCHA v3).
 */
const firebaseConfig = {
  apiKey,
  authDomain,
  projectId,
  appId,
};

export const firebaseProjectId = projectId;
export const isAppCheckConfigured = Boolean(appCheckSiteKey);

export const missingFirebaseEnvVars: string[] = [
  ...(!apiKey ? ['VITE_FIREBASE_API_KEY'] : []),
  ...(!appId ? ['VITE_FIREBASE_APP_ID'] : []),
  ...(!authDomain ? ['VITE_FIREBASE_AUTH_DOMAIN'] : []),
  ...(!projectId ? ['VITE_FIREBASE_PROJECT_ID'] : []),
];

export const isFirebaseConfigured = missingFirebaseEnvVars.length === 0;

let cachedApp: FirebaseApp | null = null;
let cachedAppCheck: AppCheck | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

function ensureAppCheck(app: FirebaseApp): AppCheck | null {
  if (cachedAppCheck || !appCheckSiteKey || typeof window === 'undefined') {
    return cachedAppCheck;
  }

  // Only allow App Check debug tokens during local Vite development builds.
  if (import.meta.env.DEV && appCheckDebugToken) {
    (globalThis as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
      appCheckDebugToken === 'true' ? true : appCheckDebugToken;
  }

  try {
    cachedAppCheck = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // Do not break local rendering if App Check fails to initialize
  }
  return cachedAppCheck;
}

function ensureApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null;
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  ensureAppCheck(cachedApp);
  return cachedApp;
}

export function getFirebaseAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  const app = ensureApp();
  if (!app) return null;
  const auth = getAuth(app);
  // Persist login state across browser refreshes in IndexedDB/localStorage
  void setPersistence(auth, browserLocalPersistence).catch(() => {
    // Fallback to default persistence if storage is restricted
  });
  cachedAuth = auth;
  return cachedAuth;
}

export function getFirebaseDb(): Firestore | null {
  if (cachedDb) return cachedDb;
  const app = ensureApp();
  if (!app) return null;
  cachedDb = getFirestore(app);
  return cachedDb;
}

export function createGoogleAuthProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}
