import { useState, useEffect, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import type { PornhubVideo } from '../types';
import { PornhubCard } from '../components/PornhubCard';

const CATEGORIES = [
  { id: 'trending', label: 'Trending 🔥', query: 'trending' },
  { id: 'japanese', label: 'Japanese 🇯🇵', query: 'japanese' },
  { id: 'asian', label: 'Asian 🌸', query: 'asian' },
  { id: 'amateur', label: 'Amateur 🎥', query: 'amateur' },
  { id: 'verified', label: 'Verified Amateurs 🌟', query: 'verified amateurs' },
  { id: 'cosplay', label: 'Cosplay 🎭', query: 'cosplay' },
  { id: 'blowjob', label: 'Blowjob 💋', query: 'blowjob' },
  { id: 'milf', label: 'MILF 👠', query: 'milf' },
  { id: 'hentai', label: 'Anime / Hentai 🎨', query: 'hentai' },
  { id: 'romantic', label: 'Romantic 💕', query: 'romantic' },
  { id: 'college', label: 'College 🎓', query: 'college' },
  { id: 'pov', label: 'POV 👀', query: 'pov' },
  { id: 'vr', label: 'VR 360 🥽', query: 'vr' },
];

const ORDERS = [
  { id: 'mostviewed', label: 'Most Viewed' },
  { id: 'rating', label: 'Top Rated' },
  { id: 'newest', label: 'Newest' },
];

export function PornhubExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const qParam = searchParams.get('q') || 'trending';
  const pageParam = parseInt(searchParams.get('page') || '1', 10) || 1;
  const orderParam = searchParams.get('ordering') || 'mostviewed';

  const [inputQ, setInputQ] = useState(qParam === 'trending' ? '' : qParam);
  const [videos, setVideos] = useState<PornhubVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .get('/pornhub/search', {
        params: {
          q: qParam,
          page: pageParam,
          ordering: orderParam,
        },
      })
      .then((res) => {
        if (!cancelled) {
          setVideos(res.data.videos || []);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[Pornhub Explore Error]', err);
          setError('Failed to load videos from Pornhub API. Please try a different search or reload.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [qParam, pageParam, orderParam]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const query = inputQ.trim() || 'trending';
    setSearchParams({ q: query, page: '1', ordering: orderParam });
  };

  const handleCategoryClick = (query: string) => {
    setInputQ(query === 'trending' ? '' : query);
    setSearchParams({ q: query, page: '1', ordering: orderParam });
  };

  const handleOrderChange = (newOrder: string) => {
    setSearchParams({ q: qParam, page: '1', ordering: newOrder });
  };

  const handlePageChange = (newPage: number) => {
    if (newPage < 1) return;
    setSearchParams({ q: qParam, page: String(newPage), ordering: orderParam });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-4">
      {/* Header Banner */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-pink-200 bg-gradient-to-r from-zinc-950 via-zinc-900 to-black p-5 text-white shadow-xl dark:border-pink-900/50 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-amber-500 px-2 py-0.5 text-xs font-black uppercase text-black">
              Pornhub
            </span>
            <span className="text-xs text-zinc-400">Live API Catalog & Stream</span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
            Pornhub Live Hub
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            ស្វែងរក និងទស្សនាវីដេអូរាប់លានភ្លាមៗ គ្មានដែនកំណត់ ជាមួយ Embed Stream ល្បឿនលឿន!
          </p>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="flex w-full max-w-md items-center">
          <input
            type="text"
            value={inputQ}
            onChange={(e) => setInputQ(e.target.value)}
            placeholder="Search Pornhub (e.g. japanese, amateur)..."
            className="w-full rounded-l-xl border border-zinc-700 bg-zinc-900/90 px-4 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            className="rounded-r-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-black transition hover:bg-amber-400"
          >
            Search
          </button>
        </form>
      </div>

      {/* Category Chips Carousel */}
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        {CATEGORIES.map((cat) => {
          const isActive = qParam.toLowerCase() === cat.query.toLowerCase();
          return (
            <button
              key={cat.id}
              onClick={() => handleCategoryClick(cat.query)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-amber-500 text-black shadow-md'
                  : 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Filter / Sort Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-pink-200 pb-3 dark:border-pink-900/40">
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
          Showing results for: <span className="font-bold text-zinc-900 dark:text-white capitalize">"{qParam}"</span>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-zinc-500">Sort by:</span>
          {ORDERS.map((ord) => (
            <button
              key={ord.id}
              onClick={() => handleOrderChange(ord.id)}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                orderParam === ord.id
                  ? 'bg-brand-600 text-white dark:bg-amber-500 dark:text-black font-bold'
                  : 'text-zinc-600 hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-zinc-800'
              }`}
            >
              {ord.label}
            </button>
          ))}
        </div>
      </div>

      {/* Loading Skeletons */}
      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-video w-full rounded-xl bg-zinc-300 dark:bg-zinc-800" />
              <div className="mt-2 h-4 w-3/4 rounded bg-zinc-300 dark:bg-zinc-800" />
              <div className="mt-1 h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="my-12 text-center">
          <p className="text-sm text-red-500">{error}</p>
          <button
            onClick={() => handleCategoryClick('trending')}
            className="mt-4 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-black hover:bg-amber-400"
          >
            Reset to Trending
          </button>
        </div>
      )}

      {/* Video Grid */}
      {!loading && !error && videos.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {videos.map((video) => (
            <PornhubCard key={video.id} video={video} />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && videos.length === 0 && (
        <div className="my-16 text-center">
          <p className="text-base font-semibold text-zinc-700 dark:text-zinc-300">
            No videos found for "{qParam}"
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Try searching a different category or broad keyword.
          </p>
          <button
            onClick={() => handleCategoryClick('trending')}
            className="mt-4 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-black hover:bg-amber-400"
          >
            Explore Trending Videos
          </button>
        </div>
      )}

      {/* Pagination */}
      {!loading && !error && videos.length > 0 && (
        <div className="mt-10 flex items-center justify-center gap-3">
          <button
            disabled={pageParam <= 1}
            onClick={() => handlePageChange(pageParam - 1)}
            className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            ← Previous
          </button>
          <span className="px-3 text-sm font-bold text-zinc-700 dark:text-zinc-300">
            Page {pageParam}
          </span>
          <button
            onClick={() => handlePageChange(pageParam + 1)}
            className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
