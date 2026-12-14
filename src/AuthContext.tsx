import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  createGoogleAuthProvider,
  firebaseProjectId,
  getFirebaseAuth,
  isFirebaseConfigured,
  missingFirebaseEnvVars,
} from './firebase';
import { formatFirebaseError } from './services/cloudProfiles';
import { trackEvent } from './analytics';

export const ADMIN_EMAIL = 'saaransh@gmail.com';

interface AuthContextValue {
  user: User | null;
  isAdmin: boolean;
  authLoading: boolean;
  signingIn: boolean;
  isConfigured: boolean;
  missingConfigKeys: string[];
  projectId: string;
  authError: string | null;
  signInWithGoogle: (source?: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isAdmin: false,
  authLoading: false,
  signingIn: false,
  isConfigured: isFirebaseConfigured,
  missingConfigKeys: missingFirebaseEnvVars,
  projectId: firebaseProjectId,
  authError: null,
  signInWithGoogle: async () => {},
  signOutUser: async () => {},
  clearAuthError: () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthLoading(false);
      return;
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthLoading(false);
      return;
    }

    // Complete any pending signInWithRedirect flow (e.g. mobile / popup-blocked fallback)
    void getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          trackEvent('auth_google_sign_in', { method: 'redirect' });
        }
      })
      .catch((err) => {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code: unknown }).code)
            : '';
        if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          setAuthError(formatFirebaseError(err));
        }
      });

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async (source = 'header') => {
    if (!isFirebaseConfigured) {
      setAuthError(
        `Firebase web config is missing (${missingFirebaseEnvVars.join(', ')}).`
      );
      return;
    }

    const auth = getFirebaseAuth();
    if (!auth) return;

    setSigningIn(true);
    setAuthError(null);

    try {
      const provider = createGoogleAuthProvider();
      await signInWithPopup(auth, provider);
      trackEvent('auth_google_sign_in', { method: 'popup', source });
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';

      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        // User dismissed the Google chooser; not an error
        return;
      }

      if (code === 'auth/popup-blocked') {
        try {
          const provider = createGoogleAuthProvider();
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          setAuthError(formatFirebaseError(redirectErr));
          return;
        }
      }

      setAuthError(formatFirebaseError(err));
      trackEvent('auth_google_sign_in_error', { error_code: code || 'unknown' });
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    setAuthError(null);
    try {
      await signOut(auth);
      trackEvent('auth_sign_out', {});
    } catch (err) {
      setAuthError(formatFirebaseError(err));
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const isAdmin = Boolean(
    user?.emailVerified &&
      user.email?.trim().toLowerCase() === ADMIN_EMAIL
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin,
        authLoading,
        signingIn,
        isConfigured: isFirebaseConfigured,
        missingConfigKeys: missingFirebaseEnvVars,
        projectId: firebaseProjectId,
        authError,
        signInWithGoogle,
        signOutUser,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
