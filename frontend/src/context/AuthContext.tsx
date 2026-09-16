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
  setUser: (user: SafeUser | null) => void;
  login: (email: string, password: string) => Promise<SafeUser>;
  register: (input: { email: string; password: string; name: string; username?: string }) => Promise<SafeUser>;
  logout: () => Promise<void>;
  signInWithGoogle: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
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
    setUser(res.data.user);
    return res.data.user as SafeUser;
  }, []);

  const register = useCallback(
    async (input: { email: string; password: string; name: string; username?: string }) => {
      const res = await api.post('/auth/register', input);
      setUser(res.data.user);
      return res.data.user as SafeUser;
    },
    []
  );

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setUser(null);
  }, []);

  // Full-page redirect so the browser hits the backend OAuth endpoint directly
  // (it sets the httpOnly session cookie and bounces back to the frontend).
  const signInWithGoogle = useCallback(() => {
    const base = (import.meta.env.VITE_API_URL as string | undefined) || 'https://happy-hub-1tzq.onrender.com/api';
    window.location.href = `${base}/auth/google`;
  }, []);

  const value = useMemo(
    () => ({ user, loading, setUser, login, register, logout, signInWithGoogle }),
    [user, loading, login, register, logout, signInWithGoogle]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
