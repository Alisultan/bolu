'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Capacitor } from '@capacitor/core';

import { api, apiError, getToken, setToken, setUnauthorizedHandler } from '../lib/api';

export type CurrentUser = {
  id: number;
  name: string;
  email: string;
  currency: string;
};

type AuthContextValue = {
  user: CurrentUser | null;
  signIn: (token: string, user: CurrentUser) => void;
  signOut: () => void;
  setUser: (user: CurrentUser) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// Pages anyone can open without signing in.
const publicPaths = ['/login', '/privacy', '/welcome', '/help'];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname().replace(/\/$/, '') || '/';
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [checked, setChecked] = useState(false);
  const isPublic = publicPaths.includes(pathname);

  const goToLogin = useCallback(() => {
    const next = `${window.location.pathname}${window.location.search}`;

    // On the website, visitors who aren't signed in see the welcome page first.
    if (next === '/' && !Capacitor.isNativePlatform()) {
      router.replace('/welcome');
      return;
    }

    router.replace(
      next && next !== '/' && !next.startsWith('/login')
        ? `/login?next=${encodeURIComponent(next)}`
        : '/login'
    );
  }, [router]);

  const signOut = useCallback(() => {
    setToken(null);
    setUser(null);
    router.replace('/login');
  }, [router, setUser]);

  const signIn = useCallback((token: string, nextUser: CurrentUser) => {
    setToken(token);
    setUser(nextUser);
    setChecked(true);
  }, [setUser, setChecked]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      goToLogin();
    });
    return () => setUnauthorizedHandler(null);
  }, [goToLogin]);

  useEffect(() => {
    if (checked) return;

    if (!getToken()) {
      window.setTimeout(() => setChecked(true), 0);
      return;
    }

    api<CurrentUser>('/auth/me')
      .then((me) => {
        if (!apiError(me)) setUser(me);
      })
      .catch(() => {
        // Offline or server asleep: keep the token and let pages retry.
      })
      .finally(() => setChecked(true));
  }, [checked]);

  useEffect(() => {
    if (checked && !isPublic && !getToken()) goToLogin();
  }, [checked, isPublic, goToLogin, pathname]);

  const value = useMemo(
    () => ({ user, signIn, signOut, setUser }),
    [user, signIn, signOut, setUser]
  );

  // Don't flash private pages before we know whether someone is signed in.
  const ready = isPublic || (checked && getToken() !== null);

  return (
    <AuthContext.Provider value={value}>
      {ready ? children : <div className="min-h-screen" />}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}
