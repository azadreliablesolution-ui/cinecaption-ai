import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  increment,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { isOwnerEmail } from '../config/admin';
import { apiFetch } from '../lib/apiClient';
import type { UsageMetricKey, UserProfile, UserUsageStats } from '../types/saas';

function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function sanitizePhotoUrl(url: string | null | undefined): string {
  if (!url) return '';
  return url.startsWith('https://') ? url.slice(0, 1024) : '';
}

function sanitizeDisplayName(name: string | null | undefined, email: string): string {
  const raw = (name && name.trim()) || email.split('@')[0] || 'Creator';
  return raw.slice(0, 120);
}

const DEFAULT_USAGE: UserUsageStats = {
  videosUploaded: 0,
  captionsGenerated: 0,
  translations: 0,
  brollAnalyzed: 0,
  brollImagesGenerated: 0,
  exportsCompleted: 0,
};

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isOwner: boolean;
  isBlocked: boolean;
  authError: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
  trackFeatureUsage: (metric: UsageMetricKey) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const profileUnsubRef = useRef<(() => void) | null>(null);
  const freshLoginRef = useRef(false);

  const cleanupProfileSub = useCallback(() => {
    if (profileUnsubRef.current) {
      profileUnsubRef.current();
      profileUnsubRef.current = null;
    }
  }, []);

  const syncUserProfile = useCallback(async (fbUser: User, isExplicitLogin: boolean) => {
    const uid = fbUser.uid;
    const email = fbUser.email || '';
    const userRef = doc(db, 'users', uid);
    const todayKey = getTodayDateKey();
    const sessionFlagKey = `cinecaption_sess_${uid}`;
    const alreadyCountedThisTab =
      typeof window !== 'undefined' && window.sessionStorage.getItem(sessionFlagKey) === '1';

    let existingSnap;
    try {
      existingSnap = await getDoc(userRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      return;
    }

    if (!existingSnap.exists()) {
      const role = isOwnerEmail(email) && fbUser.emailVerified ? 'owner' : 'user';
      const newProfilePayload = {
        uid,
        email,
        displayName: sanitizeDisplayName(fbUser.displayName, email),
        photoURL: sanitizePhotoUrl(fbUser.photoURL),
        role,
        status: 'active' as const,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        totalSessions: 1,
        signupDateKey: todayKey,
        usage: { ...DEFAULT_USAGE },
      };
      try {
        await setDoc(userRef, newProfilePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
        return;
      }

      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(sessionFlagKey, '1');
      }

      // Record initial day activity (non-blocking if fails)
      const actRef = doc(db, 'users', uid, 'activity', todayKey);
      setDoc(actRef, {
        dateKey: todayKey,
        ownerUid: uid,
        sessions: 1,
        actions: 0,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    } else {
      const existingData = existingSnap.data() as UserProfile;
      // Only update login metadata if account is active and it's a fresh login or new browser session
      if (existingData.status === 'active' && (isExplicitLogin || !alreadyCountedThisTab)) {
        try {
          await updateDoc(userRef, {
            displayName: sanitizeDisplayName(fbUser.displayName, email),
            photoURL: sanitizePhotoUrl(fbUser.photoURL),
            lastLoginAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            totalSessions: increment(1),
          });
        } catch (err) {
          // Do not crash on transient update failure during tab resume
          console.warn('Unable to update session timestamp:', err);
        }

        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem(sessionFlagKey, '1');
        }

        const actRef = doc(db, 'users', uid, 'activity', todayKey);
        getDoc(actRef)
          .then((snap) => {
            if (!snap.exists()) {
              return setDoc(actRef, {
                dateKey: todayKey,
                ownerUid: uid,
                sessions: 1,
                actions: 0,
                updatedAt: serverTimestamp(),
              });
            }
            return updateDoc(actRef, {
              sessions: increment(1),
              updatedAt: serverTimestamp(),
            });
          })
          .catch(() => {});
      }
    }
  }, []);

  const verifyServerSession = useCallback(async (fbUser: User) => {
    try {
      const res = await apiFetch('/api/auth/session');
      if (res.ok) {
        const data = (await res.json()) as { isOwner?: boolean };
        setIsOwner(Boolean(data.isOwner && isOwnerEmail(fbUser.email) && fbUser.emailVerified));
      } else {
        setIsOwner(false);
      }
    } catch {
      setIsOwner(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      cleanupProfileSub();

      if (!fbUser) {
        setUser(null);
        setProfile(null);
        setIsOwner(false);
        setAuthReady(true);
        return;
      }

      if (fbUser.isAnonymous || !fbUser.email || !fbUser.emailVerified) {
        await signOut(auth).catch(() => {});
        setUser(null);
        setProfile(null);
        setIsOwner(false);
        setAuthError('A verified Google account is required to access CineCaption AI.');
        setAuthReady(true);
        return;
      }

      setUser(fbUser);
      const isExplicit = freshLoginRef.current;
      freshLoginRef.current = false;

      try {
        await syncUserProfile(fbUser, isExplicit);
        await verifyServerSession(fbUser);

        // Real-time listener on own profile doc so blocked accounts are locked out immediately
        profileUnsubRef.current = onSnapshot(
          doc(db, 'users', fbUser.uid),
          (snap) => {
            if (snap.exists()) {
              const data = snap.data() as UserProfile;
              setProfile(data);
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
          }
        );
      } catch (err) {
        console.error('Auth profile sync error:', err);
        setAuthError(
          err instanceof Error
            ? err.message.startsWith('{')
              ? 'Unable to load your account profile due to permissions. Please contact support.'
              : err.message
            : 'Unable to finish signing in. Please try again.'
        );
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      cleanupProfileSub();
      unsub();
    };
  }, [cleanupProfileSub, syncUserProfile, verifyServerSession]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    freshLoginRef.current = true;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      freshLoginRef.current = false;
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Your browser blocked the Google Sign-In popup. Please allow popups for this site and try again.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This domain is not yet authorized in Firebase Authentication. Add it under Authentication → Settings → Authorized domains.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    cleanupProfileSub();
    if (uid && typeof window !== 'undefined') {
      window.sessionStorage.removeItem(`cinecaption_sess_${uid}`);
    }
    setAuthError(null);
    await signOut(auth).catch(() => {});
    setUser(null);
    setProfile(null);
    setIsOwner(false);
  }, [cleanupProfileSub]);

  const trackFeatureUsage = useCallback(
    async (metric: UsageMetricKey) => {
      const current = auth.currentUser;
      if (!current || !profile || profile.status === 'blocked') return;
      const uid = current.uid;
      const userRef = doc(db, 'users', uid);
      try {
        await updateDoc(userRef, {
          [`usage.${metric}`]: increment(1),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        // Non-fatal: do not interrupt user's editing workflow if usage telemetry fails
        console.warn('Feature usage update skipped:', err);
      }

      const todayKey = getTodayDateKey();
      const actRef = doc(db, 'users', uid, 'activity', todayKey);
      updateDoc(actRef, {
        actions: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {
        setDoc(actRef, {
          dateKey: todayKey,
          ownerUid: uid,
          sessions: 1,
          actions: 1,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      });
    },
    [profile]
  );

  const isBlocked = Boolean(profile && profile.status === 'blocked');

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        profile,
        isOwner,
        isBlocked,
        authError,
        isSigningIn,
        signInWithGoogle,
        signOutUser,
        clearAuthError: () => setAuthError(null),
        trackFeatureUsage,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
