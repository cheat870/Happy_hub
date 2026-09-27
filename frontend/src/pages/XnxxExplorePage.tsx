import { useState, useEffect, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { VipModal } from '../components/VipModal';
import type { XnxxVideo } from '../types';
import { XnxxCard } from '../components/XnxxCard';

const COUNTRIES = [
  { id: 'khmer', label: '🇰🇭 Cambodia (ខ្មែរ)', query: 'khmer' },
  { id: 'japanese', label: '🇯🇵 Japan (ជប៉ុន JAV)', query: 'japanese' },
  { id: 'thai', label: '🇹🇭 Thailand (ថៃ)', query: 'thai' },
  { id: 'vietnamese', label: '🇻🇳 Vietnam (វៀតណាម)', query: 'vietnamese' },
  { id: 'pinay', label: '🇵🇭 Philippines (Pinay)', query: 'pinay' },
  { id: 'korean', label: '🇰🇷 Korea (កូរ៉េ)', query: 'korean' },
  { id: 'chinese', label: '🇨🇳 China (ចិន)', query: 'chinese' },
  { id: 'asian', label: '🌸 Asian (អាស៊ី)', query: 'asian' },
  { id: 'american', label: '🇺🇸 USA (អាមេរិក)', query: 'american' },
  { id: 'russian', label: '🇷🇺 Russia (រុស្ស៊ី)', query: 'russian' },
  { id: 'european', label: '🇪🇺 Europe (អឺរ៉ុប)', query: 'european' },
  { id: 'latina', label: '💃 Latina (ឡាទីន)', query: 'latina' },
  { id: 'indian', label: '🇮🇳 India (ឥណ្ឌា Desi)', query: 'indian' },
];

const GENRES = [
  { id: 'trending', label: '🔥 Trending', query: 'trending' },
  { id: 'amateur', label: '🎥 Real Amateur', query: 'amateur' },
  { id: 'asian', label: '🌸 Asian Babe', query: 'asian' },
  { id: 'milf', label: '👠 MILF', query: 'milf' },
  { id: 'teen', label: '🎀 Young 18+', query: 'teen' },
  { id: 'blowjob', label: '💋 Blowjob', query: 'blowjob' },
  { id: 'creampie', label: '💦 Creampie', query: 'creampie' },
  { id: 'hentai', label: '🎨 Anime / Hentai', query: 'hentai' },
  { id: 'romantic', label: '💕 Romantic', query: 'romantic' },
  { id: 'pov', label: '👀 POV', query: 'pov' },
  { id: 'massage', label: '💆 Massage Oil', query: 'massage' },
  { id: 'big-ass', label: '🍑 Big Ass', query: 'big ass' },
  { id: 'big-tits', label: '🍈 Big Tits', query: 'big tits' },
  { id: 'gangbang', label: '💥 Gangbang', query: 'gangbang' },
  { id: 'threesome', label: '👥 Threesome', query: 'threesome' },
];

export function XnxxExplorePage() {
  const { user } = useAuth();
  const isVip = Boolean(user && (user.role === 'ADMIN' || user.isVip));
  const [vipModalOpen, setVipModalOpen] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const qParam = searchParams.get('q') || 'trending';
  const pageParam = parseInt(searchParams.get('page') || '1', 10) || 1;

  const [inputQ, setInputQ] = useState(qParam === 'trending' ? '' : qParam);
  const [videos, setVideos] = useState<XnxxVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [loadedPages, setLoadedPages] = useState(pageParam);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setLoadedPages(pageParam);

    api
      .get('/xnxx/search', {
        params: {
          q: qParam,
          page: pageParam,
        },
      })
      .then((res) => {
        if (!cancelled) {
          setVideos(res.data.videos || []);
          setHasMore(Boolean(res.data.hasMore));
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[XNXX Explore Error]', err);
          setError('Failed to load videos from XNXX. Please try a different search or reload.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [qParam, pageParam]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = loadedPages + 1;
    try {
      const res = await api.get('/xnxx/search', {
        params: {
          q: qParam,
          page: nextPage,
        },
      });
      const newItems: XnxxVideo[] = res.data.videos || [];
      if (newItems.length === 0) {
        setHasMore(false);
      } else {
        setVideos((prev) => {
          const seen = new Set(prev.map((v) => v.id));
          const filtered = newItems.filter((v) => !seen.has(v.id));
          return [...prev, ...filtered];
        });
        setLoadedPages(nextPage);
        setHasMore(Boolean(res.data.hasMore));
      }
    } catch (err) {
      console.error('[Load More Error]', err);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const query = inputQ.trim() || 'trending';
    setSearchParams({ q: query, page: '1' });
  };

  const handleSelectQuery = (query: string) => {
    setInputQ(query === 'trending' ? '' : query);
    setSearchParams({ q: query, page: '1' });
  };

  const handlePageChange = (newPage: number) => {
    if (newPage < 1) return;
    setSearchParams({ q: qParam, page: String(newPage) });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-4">
      {/* Header Banner */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-rose-500/30 bg-gradient-to-r from-zinc-950 via-zinc-900 to-black p-5 text-white shadow-xl dark:border-rose-500/20 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 rounded bg-gradient-to-r from-rose-500 to-red-600 px-2 py-0.5 text-xs font-black uppercase text-white shadow">
              <span>👑</span>
              <span>VIP XNXX</span>
            </span>
            <span className="text-xs text-rose-400 font-semibold">Unlimited VIP Streaming</span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <span>XNXX VIP Hub</span>
            <span className="text-rose-500 text-lg">🔥</span>
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            ស្វែងរក និងទស្សនាវីដេអូ XNXX ល្បីៗរាប់លាន គ្រប់ប្រទេស សម្រាប់សមាជិក VIP ជាមួយ Embed Stream ល្បឿនលឿន!
          </p>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="flex w-full max-w-md items-center">
          <input
            type="text"
            value={inputQ}
            onChange={(e) => setInputQ(e.target.value)}
            placeholder="Search XNXX (e.g. khmer, asian, amateur)..."
            className="w-full rounded-l-xl border border-zinc-700 bg-zinc-900/90 px-4 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-rose-500"
          />
          <button
            type="submit"
            className="rounded-r-xl bg-gradient-to-r from-rose-600 to-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:from-rose-500 hover:to-red-500 shadow-sm"
          >
            Search
          </button>
        </form>
      </div>

      {/* Non-VIP Upgrade Callout */}
      {!isVip && (
        <div className="mb-6 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-rose-500/20 via-red-500/15 to-rose-500/10 border border-rose-500/40 p-4 text-rose-200 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-400 text-xl flex items-center justify-center shrink-0 shadow">
              👑
            </div>
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>XNXX VIP Streaming</span>
                <span className="rounded bg-gradient-to-r from-rose-500 to-red-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                  VIP ONLY
                </span>
              </div>
              <p className="text-xs text-rose-200/90 mt-0.5">
                ដំឡើងគណនី VIP (ត្រឹមតែ $1.00) ដើម្បីទស្សនាវីដេអូ XNXX គ្រប់កម្រិត គ្មានពាណិជ្ជកម្ម និង Download ល្បឿនលឿន!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVipModalOpen(true)}
            className="shrink-0 px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-rose-500 via-red-500 to-rose-600 text-white hover:scale-105 active:scale-95 transition shadow-md shadow-rose-500/30 flex items-center gap-1.5"
          >
            <span>👑 ដំឡើង VIP ($1.00)</span>
            <span>→</span>
          </button>
        </div>
      )}

      {/* Country Chips (គ្រប់ប្រទេស) */}
      <div className="mb-3">
        <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-zinc-600 dark:text-zinc-300">
          <span className="text-sm">🌍</span>
          <span>ជ្រើសរើសតាមប្រទេស (Countries):</span>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1.5 scrollbar-none">
          {COUNTRIES.map((c) => {
            const isActive = qParam.toLowerCase() === c.query.toLowerCase();
            return (
              <button
                key={c.id}
                onClick={() => handleSelectQuery(c.query)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Genres Filter Bar */}
      <div className="mb-6 flex gap-2 overflow-x-auto pb-2 scrollbar-none">
        {GENRES.map((cat) => {
          const isActive = qParam.toLowerCase() === cat.query.toLowerCase();
          return (
            <button
              key={cat.id}
              onClick={() => handleSelectQuery(cat.query)}
              className={`whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Error state */}
      {error && (
        <div className="my-8 rounded-xl border border-red-500/30 bg-red-50 p-4 text-center text-sm text-red-600 dark:bg-red-950/40 dark:text-red-400">
          <p>{error}</p>
          <button
            onClick={() => handleSelectQuery('trending')}
            className="mt-3 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500"
          >
            Reset to Trending
          </button>
        </div>
      )}

      {/* Loading state skeleton */}
      {loading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-video w-full rounded-xl bg-zinc-200 dark:bg-zinc-800" />
              <div className="mt-2 h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
              <div className="mt-1 h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
            </div>
          ))}
        </div>
      )}

      {/* Videos Grid */}
      {!loading && !error && (
        <>
          {videos.length === 0 ? (
            <div className="py-20 text-center text-zinc-500">
              <p className="text-base font-semibold">No videos found for "{qParam}".</p>
              <p className="mt-1 text-xs">Try a different search term or pick one of the popular categories above.</p>
              <button
                onClick={() => handleSelectQuery('trending')}
                className="mt-4 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-rose-500"
              >
                Go to Trending
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {videos.map((video) => (
                  <XnxxCard key={video.id} video={video} />
                ))}
              </div>

              {/* Load More Button */}
              {hasMore && (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-8 py-3 text-sm font-bold text-white shadow-lg shadow-rose-600/25 transition hover:from-rose-500 hover:to-red-500 active:scale-95 disabled:opacity-50"
                  >
                    {loadingMore ? (
                      <>
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        <span>Loading more videos...</span>
                      </>
                    ) : (
                      <>
                        <span>📥 Load More Videos</span>
                        <span className="text-xs opacity-75">(More XNXX)</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Pagination controls */}
              <div className="mt-8 flex items-center justify-center gap-2">
                <button
                  disabled={pageParam <= 1}
                  onClick={() => handlePageChange(pageParam - 1)}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  ← Previous
                </button>
                <span className="px-3 py-1 text-xs font-bold text-zinc-600 dark:text-zinc-400">
                  Page {pageParam}
                </span>
                <button
                  disabled={!hasMore}
                  onClick={() => handlePageChange(pageParam + 1)}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Next →
                </button>
              </div>
            </>
          )}
        </>
      )}

      <VipModal isOpen={vipModalOpen} onClose={() => setVipModalOpen(false)} />
    </div>
  );
}
