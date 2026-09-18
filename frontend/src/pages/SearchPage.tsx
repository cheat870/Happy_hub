import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { GridSkeleton } from '../components/ui';
import { VideoCard } from '../components/VideoCard';
import { api, errMessage } from '../services/api';
import type { SearchUserResult, Video } from '../types';
import { formatCount } from '../utils/format';

export function SearchPage() {
  const [params] = useSearchParams();
  const q = params.get('q')?.trim() ?? '';
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [users, setUsers] = useState<SearchUserResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!q) return;
    setVideos(null);
    setError(null);
    api
      .get('/search', { params: { q } })
      .then((res) => {
        setVideos(res.data.videos);
        setUsers(res.data.users);
      })
      .catch((err) => setError(errMessage(err, 'Search failed')));
  }, [q]);

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-5 text-xl font-bold">
        Results for <span className="text-brand-600 dark:text-brand-400">“{q}”</span>
      </h1>
      {!q && <p className="text-sm text-zinc-500">Type a query in the search bar above.</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {q && videos === null && !error && <GridSkeleton />}

      {videos !== null && (
        <>
          {users.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">Creators</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {users.map((u) => (
                  <Link
                    key={u.id}
                    to={`/profile/${u.username}`}
                    className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3 transition hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                  >
                    <Avatar name={u.name} url={u.avatarUrl} size={44} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{u.name}</p>
                      <p className="truncate text-xs text-zinc-500">
                        @{u.username} · {formatCount(u.followersCount)} followers · {u.videoCount} videos
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">Videos</h2>
            {videos.length === 0 && users.length === 0 ? (
              <p className="py-10 text-center text-sm text-zinc-500">No results. Try a different search.</p>
            ) : (
              <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {videos.map((v) => (
                  <VideoCard
                    key={v.id}
                    video={v}
                    onDelete={(id) => setVideos((prev) => (prev ? prev.filter((item) => item.id !== id) : null))}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
