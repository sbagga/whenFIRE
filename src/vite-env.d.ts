/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  /** Optional public reCAPTCHA v3 site key (NOT secret key) for Firebase App Check */
  readonly VITE_FIREBASE_APPCHECK_SITE_KEY?: string;
  /** Dev-only App Check debug token (ignored in production builds) */
  readonly VITE_FIREBASE_APPCHECK_DEBUG_TOKEN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}