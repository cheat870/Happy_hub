import { useState, useEffect, useCallback } from 'react';

export interface LibraryItem {
  id: string;
  title: string;
  thumbnailUrl?: string | null;
  duration?: string | number | null;
  platform?: 'happyhub' | 'pornhub' | 'xnxx';
  watchedAt?: number;
  savedAt?: number;
  views?: string | number;
  url?: string;
}

const FAVORITES_KEY = 'hh_favorites_list';
const HISTORY_KEY = 'hh_watch_history_list';

function safeGet(key: string): LibraryItem[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeSet(key: string, items: LibraryItem[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new Event('hh_library_changed'));
  } catch {
    // quota exceeded or private browsing
  }
}

export function useLibrary() {
  const [favorites, setFavorites] = useState<LibraryItem[]>(() => safeGet(FAVORITES_KEY));
  const [history, setHistory] = useState<LibraryItem[]>(() => safeGet(HISTORY_KEY));

  const refresh = useCallback(() => {
    setFavorites(safeGet(FAVORITES_KEY));
    setHistory(safeGet(HISTORY_KEY));
  }, []);

  useEffect(() => {
    window.addEventListener('hh_library_changed', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('hh_library_changed', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [refresh]);

  const isFavorite = useCallback(
    (id: string) => {
      return favorites.some((f) => f.id === id);
    },
    [favorites]
  );

  const toggleFavorite = useCallback(
    (item: Omit<LibraryItem, 'savedAt'>) => {
      const current = safeGet(FAVORITES_KEY);
      const exists = current.some((f) => f.id === item.id);
      let updated: LibraryItem[];
      if (exists) {
        updated = current.filter((f) => f.id !== item.id);
      } else {
        updated = [{ ...item, savedAt: Date.now() }, ...current].slice(0, 200);
      }
      safeSet(FAVORITES_KEY, updated);
      setFavorites(updated);
      return !exists;
    },
    []
  );

  const removeFavorite = useCallback((id: string) => {
    const current = safeGet(FAVORITES_KEY);
    const updated = current.filter((f) => f.id !== id);
    safeSet(FAVORITES_KEY, updated);
    setFavorites(updated);
  }, []);

  const addToHistory = useCallback((item: Omit<LibraryItem, 'watchedAt'>) => {
    const current = safeGet(HISTORY_KEY);
    const filtered = current.filter((h) => h.id !== item.id);
    const updated = [{ ...item, watchedAt: Date.now() }, ...filtered].slice(0, 100);
    safeSet(HISTORY_KEY, updated);
    setHistory(updated);
  }, []);

  const removeFromHistory = useCallback((id: string) => {
    const current = safeGet(HISTORY_KEY);
    const updated = current.filter((h) => h.id !== id);
    safeSet(HISTORY_KEY, updated);
    setHistory(updated);
  }, []);

  const clearHistory = useCallback(() => {
    safeSet(HISTORY_KEY, []);
    setHistory([]);
  }, []);

  const clearFavorites = useCallback(() => {
    safeSet(FAVORITES_KEY, []);
    setFavorites([]);
  }, []);

  return {
    favorites,
    history,
    isFavorite,
    toggleFavorite,
    removeFavorite,
    clearFavorites,
    addToHistory,
    removeFromHistory,
    clearHistory,
    refresh,
  };
}
