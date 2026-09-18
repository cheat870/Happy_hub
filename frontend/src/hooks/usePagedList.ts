import { useCallback, useEffect, useRef, useState } from 'react';
import type { AxiosResponse } from 'axios';
import { api } from '../services/api';
import type { Pagination } from '../types';

interface PagedResponse<T> {
  items: T[];
  pagination?: Pagination;
  [key: string]: unknown;
}

/**
 * Generic infinite-scroll list: pages are fetched through `fetchPage(page)`
 * and appended until the server stops returning more.
 */
export function usePagedList<T>(path: string, params: Record<string, unknown> = {}) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const pageRef = useRef(1);
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const loadPage = useCallback(async (page: number) => {
    const res: AxiosResponse<PagedResponse<T>> = await api.get(path, {
      params: { ...paramsRef.current, page, limit: 12 },
    });
    return res.data;
  }, [path]);

  const reset = useCallback(() => {
    pageRef.current = 1;
    setItems([]);
    setError(null);
    setLoading(true);
    loadPage(1)
      .then((data) => {
        if (data && typeof data === 'object' && Array.isArray(data.items)) {
          setItems(data.items);
          setHasMore(Boolean(data.pagination?.hasMore));
        } else {
          setItems([]);
          setHasMore(false);
        }
      })
      .catch((err) => {
        setError(err.message ?? 'Failed to load');
        setItems([]);
      })
      .finally(() => setLoading(false));
  }, [loadPage]);

  useEffect(() => {
    reset();
  }, [reset]);

  const loadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const next = pageRef.current + 1;
    loadPage(next)
      .then((data) => {
        pageRef.current = next;
        if (data && typeof data === 'object' && Array.isArray(data.items)) {
          setItems((prev) => [...prev, ...data.items]);
          setHasMore(Boolean(data.pagination?.hasMore));
        } else {
          setHasMore(false);
        }
      })
      .catch(() => setHasMore(false))
      .finally(() => setLoadingMore(false));
  }, [loadPage, hasMore, loadingMore]);

  const removeItem = useCallback((predicateOrId: string | ((item: T) => boolean)) => {
    setItems((prev) =>
      typeof predicateOrId === 'string'
        ? prev.filter((item: any) => item.id !== predicateOrId)
        : prev.filter((item) => !predicateOrId(item))
    );
  }, []);

  return { items, loading, loadingMore, error, hasMore, loadMore, reset, removeItem };
}
