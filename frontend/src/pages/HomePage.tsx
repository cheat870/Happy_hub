import { useState } from 'react';
import { PagedVideoGrid } from '../components/PagedVideoGrid';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { id: 'latest', label: 'Latest' },
  { id: 'trending', label: 'Trending' },
  { id: 'following', label: 'Following' },
] as const;

export function HomePage() {
  const { user } = useAuth();
  const [feed, setFeed] = useState<string>('latest');

  return (
    <div>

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
