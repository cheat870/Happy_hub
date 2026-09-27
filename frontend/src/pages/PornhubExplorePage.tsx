import { useState, useEffect, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { VipModal } from '../components/VipModal';
import type { PornhubVideo } from '../types';
import { PornhubCard } from '../components/PornhubCard';

const COUNTRIES = [
  { id: 'khmer', label: '🇰🇭 Cambodia (ខ្មែរ)', query: 'khmer' },
  { id: 'japanese', label: '🇯🇵 Japan (ជប៉ុន JAV)', query: 'japanese' },
  { id: 'thai', label: '🇹🇭 Thailand (ថៃ)', query: 'thai' },
  { id: 'vietnamese', label: '🇻🇳 Vietnam (វៀតណាម)', query: 'vietnamese' },
  { id: 'pinay', label: '🇵🇭 Philippines (Pinay)', query: 'pinay' },
  { id: 'korean', label: '🇰🇷 Korea (កូរ៉េ)', query: 'korean' },
  { id: 'chinese', label: '🇨🇳 China (ចិន)', query: 'chinese' },
  { id: 'laos', label: '🇱🇦 Laos (ឡាវ)', query: 'laos' },
  { id: 'indonesia', label: '🇮🇩 Indonesia (ឥណ្ឌូនេស៊ី)', query: 'indonesian' },
  { id: 'taiwan', label: '🇹🇼 Taiwan (តៃវ៉ាន់)', query: 'taiwan' },
  { id: 'malaysia', label: '🇲🇾 Malaysia (ម៉ាឡេស៊ី)', query: 'malaysian' },
  { id: 'american', label: '🇺🇸 USA (អាមេរិក)', query: 'american' },
  { id: 'russian', label: '🇷🇺 Russia (រុស្ស៊ី)', query: 'russian' },
  { id: 'british', label: '🇬🇧 UK (អង់គ្លេស)', query: 'british' },
  { id: 'french', label: '🇫🇷 France (បារាំង)', query: 'french' },
  { id: 'german', label: '🇩🇪 Germany (អាល្លឺម៉ង់)', query: 'german' },
  { id: 'italian', label: '🇮🇹 Italy (អ៊ីតាលី)', query: 'italian' },
  { id: 'spanish', label: '🇪🇸 Spain (អេស្ប៉ាញ)', query: 'spanish' },
  { id: 'brazilian', label: '🇧🇷 Brazil (ប្រេស៊ីល)', query: 'brazilian' },
  { id: 'indian', label: '🇮🇳 India (ឥណ្ឌា Desi)', query: 'indian' },
  { id: 'latina', label: '💃 Latina (ឡាទីន)', query: 'latina' },
  { id: 'european', label: '🇪🇺 Europe (អឺរ៉ុប)', query: 'european' },
  { id: 'arab', label: '🇦🇪 Arab (អារ៉ាប់)', query: 'arab' },
  { id: 'asian', label: '🌸 Asian (អាស៊ី)', query: 'asian' },
];

const GENRES = [
  { id: 'trending', label: '🔥 Trending', query: 'trending' },
  { id: 'verified', label: '🌟 Verified Amateurs', query: 'verified amateurs' },
  { id: 'amateur', label: '🎥 Real Amateur', query: 'amateur' },
  { id: 'jav', label: '🎬 JAV Uncensored', query: 'jav uncensored' },
  { id: 'cosplay', label: '🎭 Cosplay', query: 'cosplay' },
  { id: 'blowjob', label: '💋 Blowjob', query: 'blowjob' },
  { id: 'milf', label: '👠 MILF', query: 'milf' },
  { id: 'hentai', label: '🎨 Anime / Hentai', query: 'hentai' },
  { id: 'lesbian', label: '👭 Lesbian', query: 'lesbian' },
  { id: 'threesome', label: '👥 Threesome', query: 'threesome' },
  { id: 'creampie', label: '💦 Creampie', query: 'creampie' },
  { id: 'anal', label: '🍑 Anal', query: 'anal' },
  { id: 'young', label: '🌸 18+ Young', query: '18 teen' },
  { id: 'squirt', label: '🌊 Squirt', query: 'squirt' },
  { id: 'gangbang', label: '💥 Gangbang', query: 'gangbang' },
  { id: 'hardcore', label: '⚡ Hardcore', query: 'hardcore' },
  { id: 'masturbation', label: '✨ Masturbation', query: 'masturbation' },
  { id: 'college', label: '🎓 College', query: 'college' },
  { id: 'romantic', label: '💕 Romantic', query: 'romantic' },
  { id: 'pov', label: '👀 POV', query: 'pov' },
  { id: 'massage', label: '💆 Massage Oil', query: 'massage' },
  { id: 'vr', label: '🥽 VR 360', query: 'vr' },
  { id: 'big-ass', label: '🍑 Big Ass', query: 'big ass' },
  { id: 'big-tits', label: '🍈 Big Tits', query: 'big tits' },
  { id: 'ebony', label: '🍫 Ebony', query: 'ebony' },
  { id: 'vintage', label: '📼 Vintage Retro', query: 'vintage' },
];

const ORDERS = [
  { id: 'mostviewed', label: 'Most Viewed' },
  { id: 'rating', label: 'Top Rated' },
  { id: 'newest', label: 'Newest' },
];

export function PornhubExplorePage() {
  const { user } = useAuth();
  const isVip = Boolean(user && (user.role === 'ADMIN' || user.isVip));
  const [vipModalOpen, setVipModalOpen] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const qParam = searchParams.get('q') || 'trending';
  const pageParam = parseInt(searchParams.get('page') || '1', 10) || 1;
  const orderParam = searchParams.get('ordering') || 'mostviewed';

  const [inputQ, setInputQ] = useState(qParam === 'trending' ? '' : qParam);
  const [videos, setVideos] = useState<PornhubVideo[]>([]);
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
          setHasMore(Boolean(res.data.hasMore));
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

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = loadedPages + 1;
    try {
      const res = await api.get('/pornhub/search', {
        params: {
          q: qParam,
          page: nextPage,
          ordering: orderParam,
        },
      });
      const newItems: PornhubVideo[] = res.data.videos || [];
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
    setSearchParams({ q: query, page: '1', ordering: orderParam });
  };

  const handleSelectQuery = (query: string) => {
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
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-zinc-950 via-zinc-900 to-black p-5 text-white shadow-xl dark:border-amber-500/20 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 rounded bg-gradient-to-r from-amber-400 to-yellow-400 px-2 py-0.5 text-xs font-black uppercase text-black shadow">
              <span>👑</span>
              <span>VIP Pornhub</span>
            </span>
            <span className="text-xs text-amber-400 font-semibold">Exclusive VIP Catalog</span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight flex items-center gap-2">
            <span>Pornhub VIP Hub</span>
            <span className="text-amber-400 text-lg">👑</span>
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            ស្វែងរក និងទស្សនាវីដេអូ Pornhub រាប់លានភ្លាមៗ គ្រប់ប្រទេស សម្រាប់សមាជិក VIP ជាមួយ Embed Stream ល្បឿនលឿន!
          </p>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearchSubmit} className="flex w-full max-w-md items-center">
          <input
            type="text"
            value={inputQ}
            onChange={(e) => setInputQ(e.target.value)}
            placeholder="Search Pornhub (e.g. khmer, japanese, amateur)..."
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

      {/* Non-VIP Upgrade Callout */}
      {!isVip && (
        <div className="mb-6 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/10 border border-amber-500/40 p-4 text-amber-200 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-400 text-xl flex items-center justify-center shrink-0 shadow">
              👑
            </div>
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>Pornhub VIP Streaming</span>
                <span className="rounded bg-gradient-to-r from-amber-400 to-yellow-400 px-1.5 py-0.5 text-[9px] font-black uppercase text-black">
                  VIP ONLY
                </span>
              </div>
              <p className="text-xs text-amber-200/90 mt-0.5">
                ដំឡើងគណនី VIP (ត្រឹមតែ $1.00) ដើម្បីទស្សនាវីដេអូ Pornhub គ្រប់កម្រិត គ្មានពាណិជ្ជកម្ម និង Download ល្បឿនលឿន!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVipModalOpen(true)}
            className="shrink-0 px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-black hover:scale-105 active:scale-95 transition shadow-md shadow-amber-500/30 flex items-center gap-1.5"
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
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-amber-500 text-black shadow-md font-bold scale-[1.02]'
                    : 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Genre / Category Chips (ប្រភេទរឿងពេញនិយម) */}
      <div className="mb-4">
        <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-zinc-600 dark:text-zinc-300">
          <span className="text-sm">🔥</span>
          <span>ប្រភេទពេញនិយម (Popular Categories):</span>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1.5 scrollbar-none">
          {GENRES.map((g) => {
            const isActive = qParam.toLowerCase() === g.query.toLowerCase();
            return (
              <button
                key={g.id}
                onClick={() => handleSelectQuery(g.query)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-amber-500 text-black shadow-md font-bold scale-[1.02]'
                    : 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter / Sort Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-pink-200 pb-3 dark:border-pink-900/40">
        <div className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
          Showing results for: <span className="font-bold text-zinc-900 dark:text-white capitalize">"{qParam}"</span>
          {videos.length > 0 && <span className="ml-2 text-xs text-amber-500 font-semibold">({videos.length} videos)</span>}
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
          {Array.from({ length: 15 }).map((_, i) => (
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
            onClick={() => handleSelectQuery('trending')}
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
            Try selecting a different country or category.
          </p>
          <button
            onClick={() => handleSelectQuery('trending')}
            className="mt-4 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-black hover:bg-amber-400"
          >
            Explore Trending Videos
          </button>
        </div>
      )}

      {/* Load More & Pagination */}
      {!loading && !error && videos.length > 0 && (
        <div className="mt-10 flex flex-col items-center justify-center gap-5">
          {/* Big Load More Button */}
          {hasMore && (
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="flex items-center gap-2.5 px-8 py-3.5 rounded-2xl font-black text-sm text-black bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 active:scale-95 transition shadow-xl shadow-amber-500/25 disabled:opacity-50"
            >
              {loadingMore ? (
                <>
                  <span className="animate-spin text-base">⏳</span>
                  <span>កំពុងទាញយកវីដេអូបន្ថែម... (Loading more...)</span>
                </>
              ) : (
                <>
                  <span className="text-base">📥</span>
                  <span>ផ្ទុកវីដេអូបន្ថែមទៀត (Load More +120 Videos) ⬇️</span>
                </>
              )}
            </button>
          )}

          {/* Page Jumper Navigation */}
          <div className="flex items-center justify-center gap-3">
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
        </div>
      )}

      {/* VIP Modal */}
      <VipModal isOpen={vipModalOpen} onClose={() => setVipModalOpen(false)} />
    </div>
  );
}
