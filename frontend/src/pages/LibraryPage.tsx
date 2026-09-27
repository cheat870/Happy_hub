import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLibrary, type LibraryItem } from '../hooks/useLibrary';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/ui';

export function LibraryPage() {
  const {
    favorites,
    history,
    removeFavorite,
    removeFromHistory,
    clearHistory,
    clearFavorites,
  } = useLibrary();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'favorites' | 'history'>('favorites');

  const items = activeTab === 'favorites' ? favorites : history;

  const handleClear = () => {
    if (activeTab === 'favorites') {
      if (window.confirm('តើអ្នកពិតជាចង់លុបបញ្ជីសំណព្វចិត្តទាំងអស់មែនទេ?')) {
        clearFavorites();
        toast('បានសម្អាតបញ្ជីសំណព្វចិត្តជោគជ័យ', 'success');
      }
    } else {
      if (window.confirm('តើអ្នកពិតជាចង់សម្អាតប្រវត្តិទស្សនាទាំងអស់មែនទេ?')) {
        clearHistory();
        toast('បានសម្អាតប្រវត្តិទស្សនាជោគជ័យ', 'success');
      }
    }
  };

  const getWatchUrl = (item: LibraryItem) => {
    if (item.url) return item.url;
    if (item.platform === 'pornhub') return `/pornhub/watch/${item.id}`;
    if (item.platform === 'xnxx') return `/xnxx/watch/${item.id}`;
    return `/watch/${item.id}`;
  };

  const formatTimeAgo = (timestamp?: number) => {
    if (!timestamp) return '';
    const diff = Date.now() - timestamp;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'ទើបតែមុននេះ';
    if (mins < 60) return `${mins} នាទីមុន`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} ម៉ោងមុន`;
    const days = Math.floor(hours / 24);
    return `${days} ថ្ងៃមុន`;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-5 dark:border-zinc-800">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-zinc-900 dark:text-white flex items-center gap-2">
            <span>📚</span>
            <span>បណ្ណាល័យ (Library)</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            គ្រប់គ្រងវីដេអូដែលអ្នកពេញចិត្ត និងតាមដានប្រវត្តិទស្សនាឡើងវិញបានគ្រប់ពេល
          </p>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="self-start sm:self-auto rounded-lg border border-red-300/40 bg-red-500/10 px-3.5 py-1.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/20 transition flex items-center gap-1.5"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{activeTab === 'favorites' ? 'សម្អាតសំណព្វចិត្ត' : 'សម្អាតប្រវត្តិទស្សនា'}</span>
          </button>
        )}
      </div>

      {/* Tabs Switcher */}
      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('favorites')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black transition ${
            activeTab === 'favorites'
              ? 'bg-brand-600 text-white shadow-md'
              : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          <span>❤️ សំណព្វចិត្ត (Favorites)</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
            activeTab === 'favorites' ? 'bg-white/20 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
          }`}>
            {favorites.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black transition ${
            activeTab === 'history'
              ? 'bg-brand-600 text-white shadow-md'
              : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          <span>🕒 ប្រវត្តិទស្សនា (History)</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
            activeTab === 'history' ? 'bg-white/20 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
          }`}>
            {history.length}
          </span>
        </button>
      </div>

      {/* Items Grid */}
      {items.length === 0 ? (
        <div className="mt-12">
          <EmptyState
            title={activeTab === 'favorites' ? 'មិនទាន់មានវីដេអូសំណព្វចិត្តនៅឡើយទេ' : 'មិនទាន់មានប្រវត្តិទស្សនានៅឡើយទេ'}
            message={
              activeTab === 'favorites'
                ? 'ចុចប៊ូតុង ❤️ Save នៅលើវីដេអូដែលអ្នកចូលចិត្ត ដើម្បីរក្សាទុកមើលពេលក្រោយ។'
                : 'វីដេអូដែលអ្នកបានចុចទស្សនានឹងត្រូវបានបង្ហាញនៅទីនេះដោយស្វ័យប្រវត្តិ។'
            }
          />
          <div className="mt-4 flex justify-center gap-3">
            <Link
              to="/"
              className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-brand-700 transition"
            >
              ស្វែងរកវីដេអូមើលឥឡូវ &rarr;
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => {
            const watchUrl = getWatchUrl(item);
            const timeAgo = formatTimeAgo(activeTab === 'favorites' ? item.savedAt : item.watchedAt);
            const isPornhub = item.platform === 'pornhub';
            const isXnxx = item.platform === 'xnxx';

            return (
              <div
                key={item.id}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"
              >
                {/* Thumbnail Container */}
                <Link to={watchUrl} className="relative aspect-video w-full overflow-hidden bg-zinc-900 block">
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-3xl text-zinc-600">
                      🎬
                    </div>
                  )}

                  {/* Duration Badge */}
                  {item.duration && (
                    <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                      {item.duration}
                    </span>
                  )}

                  {/* Platform Badge */}
                  <span
                    className={`absolute top-2 left-2 rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase shadow ${
                      isPornhub
                        ? 'bg-amber-400 text-black'
                        : isXnxx
                        ? 'bg-rose-600 text-white'
                        : 'bg-brand-600 text-white'
                    }`}
                  >
                    {isPornhub ? 'Pornhub' : isXnxx ? 'XNXX' : 'HappyHub'}
                  </span>
                </Link>

                {/* Content */}
                <div className="flex flex-1 flex-col p-3">
                  <Link
                    to={watchUrl}
                    className="line-clamp-2 text-sm font-bold text-zinc-900 hover:text-brand-600 dark:text-zinc-100 dark:hover:text-brand-400 transition"
                    title={item.title}
                  >
                    {item.title}
                  </Link>

                  <div className="mt-auto pt-3 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="text-[11px]">{timeAgo}</span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        if (activeTab === 'favorites') {
                          removeFavorite(item.id);
                          toast('បានដកចេញពីសំណព្វចិត្ត', 'info');
                        } else {
                          removeFromHistory(item.id);
                          toast('បានលុបចេញពីប្រវត្តិទស្សនា', 'info');
                        }
                      }}
                      className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-500 dark:hover:bg-zinc-800 transition"
                      title={activeTab === 'favorites' ? 'ដកចេញពីសំណព្វចិត្ត' : 'លុបចេញពីប្រវត្តិ'}
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
