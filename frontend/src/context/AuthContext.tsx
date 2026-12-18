import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api } from '../services/api';
import type { SafeUser } from '../types';

interface AuthContextValue {
  user: SafeUser | null;
  loading: boolean;
  isVip: boolean;
  setUser: (user: SafeUser | null) => void;
  refreshUser: () => Promise<SafeUser | null>;
  login: (email: string, password: string) => Promise<SafeUser>;
  register: (input: { email: string; password: string; name: string; username?: string }) => Promise<SafeUser>;
  quickLogin: () => Promise<SafeUser>;
  logout: () => Promise<void>;
  signInWithGoogle: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 1. Check if token arrived via URL parameters (e.g. from Google OAuth callback)
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get('token');
    if (urlToken) {
      localStorage.setItem('vh_token', urlToken);
      // Clean query parameter from browser address bar
      const url = new URL(window.location.href);
      url.searchParams.delete('token');
      url.searchParams.delete('signedIn');
      window.history.replaceState({}, document.title, url.pathname + (url.search ? url.search : '') + url.hash);
    }

    // 2. Fetch authenticated profile
    api
      .get('/auth/me')
      .then((res) => {
        if (res.data && typeof res.data === 'object' && 'user' in res.data) {
          setUser(res.data.user);
        } else {
          setUser(null);
        }
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post('/auth/login', { email, password });
    if (res.data?.token) {
      localStorage.setItem('vh_token', res.data.token);
    }
    setUser(res.data.user);
    return res.data.user as SafeUser;
  }, []);

  const register = useCallback(
    async (input: { email: string; password: string; name: string; username?: string }) => {
      const res = await api.post('/auth/register', input);
      if (res.data?.token) {
        localStorage.setItem('vh_token', res.data.token);
      }
      setUser(res.data.user);
      return res.data.user as SafeUser;
    },
    []
  );

  const quickLogin = useCallback(async () => {
    const res = await api.post('/auth/quick-login');
    if (res.data?.token) {
      localStorage.setItem('vh_token', res.data.token);
    }
    setUser(res.data.user);
    return res.data.user as SafeUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      localStorage.removeItem('vh_token');
      setUser(null);
    }
  }, []);

  // Full-page redirect for Google OAuth.
  // In Telegram Mini App, uses Telegram.WebApp.openLink so Google doesn't fail on embedded webview passkeys.
  const signInWithGoogle = useCallback(() => {
    const apiBase = (import.meta.env.VITE_API_URL as string | undefined) || `${window.location.origin}/api`;
    const targetUrl = `${apiBase.replace(/\/+$/, '')}/auth/google?origin=${encodeURIComponent(window.location.origin)}`;

    const tg = (window as any).Telegram?.WebApp;
    if (tg && typeof tg.openLink === 'function') {
      tg.openLink(targetUrl);
      return;
    }

    window.location.href = targetUrl;
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.data && typeof res.data === 'object' && 'user' in res.data) {
        setUser(res.data.user);
        return res.data.user as SafeUser;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const isVip = useMemo(() => {
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    if (!user.isVip) return false;
    if (!user.vipExpiresAt) return true;
    return new Date(user.vipExpiresAt) > new Date();
  }, [user]);

  // Live VIP auto-expiry timer: automatically refreshes and revokes VIP status the instant expiration time passes
  useEffect(() => {
    if (!user || user.role === 'ADMIN' || !user.isVip || !user.vipExpiresAt) return;
    const expireTime = new Date(user.vipExpiresAt).getTime();
    const remaining = expireTime - Date.now();
    if (remaining <= 0) {
      refreshUser();
      return;
    }
    const timeoutDelay = Math.min(remaining + 1000, 24 * 60 * 60 * 1000);
    const timer = setTimeout(() => {
      refreshUser();
    }, timeoutDelay);
    return () => clearTimeout(timer);
  }, [user, refreshUser]);

  const value = useMemo(
    () => ({ user, loading, isVip, setUser, refreshUser, login, register, quickLogin, logout, signInWithGoogle }),
    [user, loading, isVip, refreshUser, login, register, quickLogin, logout, signInWithGoogle]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
