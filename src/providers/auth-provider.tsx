'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { getFirebaseAuth, isFirebaseConfigured } from '@/lib/firebase/client';
import type { Restaurant, UserProfile, UserRole } from '@/types';

interface OperationalAccess {
  allowed: boolean;
  code?: string;
  reason?: string;
}

export interface SessionData {
  user: UserProfile;
  restaurant: Restaurant | null;
  operationalAccess: OperationalAccess;
}

export type GoogleSignInResult =
  | ({ needsRegistration: false } & SessionData)
  | { needsRegistration: true; firebaseUser: FirebaseUser };

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  user: UserProfile | null;
  restaurant: Restaurant | null;
  operationalAccess: OperationalAccess;
  loading: boolean;
  configured: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<SessionData>;
  signInWithGoogle: () => Promise<GoogleSignInResult>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getDefaultRouteForRole(
  role: UserRole,
  operationalAllowed: boolean
): string {
  if (role === 'super_admin') return '/super-admin';
  if (!operationalAllowed) return '/account-status';
  switch (role) {
    case 'restaurant_admin':
      return '/admin';
    case 'cashier':
      return '/pos';
    case 'kitchen_manager':
      return '/kitchen';
    case 'captain':
      return '/captain';
    case 'customer':
      return '/customer';
    default:
      return '/login';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [operationalAccess, setOperationalAccess] = useState<OperationalAccess>({
    allowed: true,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const configured = isFirebaseConfigured();

  const fetchBackendSession = useCallback(
    async (fbUser: FirebaseUser): Promise<SessionData | null> => {
      const token = await fbUser.getIdToken();
      const res = await fetch('/api/auth/session', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 404 && data.code === 'USER_PROFILE_MISSING') {
          setUser(null);
          setRestaurant(null);
          return null;
        }
        throw new Error(data.error || 'Failed to load user session.');
      }
      setUser(data.user as UserProfile);
      setRestaurant((data.restaurant as Restaurant | null) ?? null);
      setOperationalAccess(
        (data.operationalAccess as OperationalAccess) ?? { allowed: true }
      );
      return data as SessionData;
    },
    []
  );

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }

    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setError(null);
      if (!fbUser) {
        setUser(null);
        setRestaurant(null);
        setOperationalAccess({ allowed: true });
        setLoading(false);
        return;
      }
      try {
        await fetchBackendSession(fbUser);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Session error');
        setUser(null);
        setRestaurant(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, [configured, fetchBackendSession]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const auth = getFirebaseAuth();
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const data = await fetchBackendSession(cred.user);
      if (!data) {
        throw new Error('User profile does not exist.');
      }
      if (!data.user.active) {
        await firebaseSignOut(auth);
        throw new Error('Your account has been disabled by your administrator.');
      }
      return data;
    },
    [fetchBackendSession]
  );

  const signInWithGoogle = useCallback(async (): Promise<GoogleSignInResult> => {
    const auth = getFirebaseAuth();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const data = await fetchBackendSession(cred.user);
    if (!data) {
      return { needsRegistration: true, firebaseUser: cred.user };
    }
    if (!data.user.active) {
      await firebaseSignOut(auth);
      throw new Error('Your account has been disabled by your administrator.');
    }
    return { needsRegistration: false, ...data };
  }, [fetchBackendSession]);

  const signOut = useCallback(async () => {
    if (!configured) return;
    const auth = getFirebaseAuth();
    await firebaseSignOut(auth);
    setUser(null);
    setRestaurant(null);
    setOperationalAccess({ allowed: true });
  }, [configured]);

  const refreshSession = useCallback(async () => {
    if (firebaseUser) {
      await fetchBackendSession(firebaseUser);
    }
  }, [firebaseUser, fetchBackendSession]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user,
        restaurant,
        operationalAccess,
        loading,
        configured,
        error,
        signIn,
        signInWithGoogle,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
