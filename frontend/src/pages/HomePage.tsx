import { useState } from 'react';
import { PagedVideoGrid } from '../components/PagedVideoGrid';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { id: 'latest', label: 'Latest' },
  { id: 'trending', label: 'Trending' },
  { id: 'following', label: 'Following' },
] as const;

export function HomePage() {
  const { user, isVip } = useAuth();
  const [feed, setFeed] = useState<string>('latest');

  return (
    <div>
      {/* Featured Weekend Flash Sale Banner */}
      <div className="mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-rose-600 via-pink-600 to-amber-600 p-4 sm:p-5 text-white shadow-xl relative border border-white/10">
        <div className="absolute right-0 top-0 -mr-8 -mt-8 h-40 w-40 rounded-full bg-white/15 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-black/30 px-2.5 py-0.5 text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
                <span>⚡</span> FLASH SALE
              </span>
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-black text-white">
                $1 = 20 ថ្ងៃ (ថែម 5 ថ្ងៃពេញ!)
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white">
              ប្រូម៉ូសិនពិសេស VIP: $1 = 20 ថ្ងៃ (សល់ពេលតែ ០២ ម៉ោងទៀតប៉ុណ្ណោះ!)
            </h2>
            <p className="text-xs sm:text-sm text-pink-100 max-w-xl">
              ដំឡើង ឬបន្តសុពលភាព VIP ដើម្បីទស្សនាវីដេអូ 1080p HD, គ្មានការផ្សាយពាណិជ្ជកម្ម និងទាញយកវីដេអូបានគ្មានដែនកំណត់!
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('open-vip-modal'))}
            className="self-start md:self-center shrink-0 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-5 py-2.5 text-sm font-black text-black shadow-lg transition hover:scale-105 active:scale-95"
          >
            {isVip ? '👑 បន្តសុពលភាព VIP ($1=20ថ្ងៃ)' : '👑 ដំឡើង VIP ឥឡូវនេះ ($1=20ថ្ងៃ)'}
          </button>
        </div>
      </div>

      <div className="mb-5 flex items-center gap-2">
        <h1 className="text-xl font-bold">Your feed</h1>
        <div className="ml-auto flex rounded-full bg-zinc-100 p-1 dark:bg-zinc-800">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFeed(tab.id)}
              className={`rounded-full px-3 py-1 text-sm font-medium transition ${
                feed === tab.id
                  ? 'bg-white shadow dark:bg-zinc-950'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      {feed === 'following' && !user ? (
        <p className="py-16 text-center text-sm text-zinc-500">
          Sign in to see videos from creators you follow.
        </p>
      ) : (
        <PagedVideoGrid
          key={feed}
          path="/videos"
          params={{ feed }}
          emptyTitle="No videos yet"
          emptyMessage={
            feed === 'following'
              ? 'Follow some creators and their latest uploads will show up here.'
              : 'Be the first to upload a video!'
          }
        />
      )}
    </div>
  );
}
