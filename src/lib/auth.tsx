import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { ApiError, auth, loadToken, saveToken, setSignedOutHandler, type AccountUser } from './api';
import { signInWithBrowser, type BrowserProvider } from './browserSignIn';
import { clearOffline, loadUser, saveUser } from './offline';
import { unregisterPush } from './push';

type Status = 'loading' | 'signedOut' | 'signedIn';

type AuthValue = {
  status: Status;
  user: AccountUser | null;
  signIn: (email: string, password: string) => Promise<void>;
  /** Apple, Google or any other website sign-in, in a browser window. False if they closed it. */
  signInWithBrowser: (provider?: BrowserProvider) => Promise<boolean>;
  signOut: () => Promise<void>;
  /** Demo personas: swap to another sign-in, clearing what the app had loaded. */
  switchAccount: (token: string) => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<AccountUser | null>(null);
  // Opened with no signal: signed in from what's saved on the phone, and the
  // account is checked again once Fair Central can be reached.
  const [unchecked, setUnchecked] = useState(false);

  const clear = useCallback(async () => {
    await saveToken(null);
    await clearOffline();
    setUser(null);
    setStatus('signedOut');
    setUnchecked(false);
    qc.clear();
  }, [qc]);

  const keep = useCallback((me: AccountUser) => {
    setUser(me);
    saveUser(me).catch(() => null);
  }, []);

  useEffect(() => {
    // A rejected token anywhere (expired, password changed) signs the app out.
    setSignedOutHandler(() => {
      clear();
    });
    (async () => {
      const token = await loadToken();
      if (!token) return setStatus('signedOut');
      try {
        keep(await auth.me());
        setStatus('signedIn');
      } catch (e) {
        // Only Fair Central saying the sign-in is no good signs the phone out.
        // No signal (or a hiccup) keeps them signed in, so their tickets still open.
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return clear();
        setUser(await loadUser());
        setStatus('signedIn');
        setUnchecked(true);
      }
    })();
    return () => setSignedOutHandler(null);
  }, [clear, keep]);

  // Check the account again every 20 seconds and whenever the app comes back,
  // until Fair Central answers.
  useEffect(() => {
    if (!unchecked) return;
    let done = false;
    const check = async () => {
      if (done) return;
      try {
        keep(await auth.me());
        done = true;
        setUnchecked(false);
        qc.invalidateQueries();
      } catch (e) {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
          done = true;
          await clear();
        }
      }
    };
    const timer = setInterval(check, 20_000);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => {
      done = true;
      clearInterval(timer);
      sub.remove();
    };
  }, [unchecked, keep, clear, qc]);

  const finish = useCallback(async (token: string, known?: AccountUser) => {
    await saveToken(token);
    keep(known?.id ? known : await auth.me());
    setStatus('signedIn');
  }, [keep]);

  const value = useMemo<AuthValue>(() => ({
    status,
    user,
    signIn: async (email, password) => {
      const res = await auth.login(email.trim().toLowerCase(), password);
      if (!res?.access_token) throw new Error('Sign-in failed. Check your email and password.');
      await finish(res.access_token, res.user);
    },
    signInWithBrowser: async (provider) => {
      const token = await signInWithBrowser(provider);
      if (!token) return false;
      await finish(token);
      return true;
    },
    switchAccount: async (token) => {
      qc.clear();
      await clearOffline();
      await finish(token);
    },
    signOut: async () => {
      await unregisterPush().catch(() => null);
      await clear();
    },
    refreshUser: async () => {
      keep(await auth.me());
    },
  }), [status, user, finish, clear, keep, qc]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
