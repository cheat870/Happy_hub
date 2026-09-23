import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { isOwnerSocheat } from '../components/ProtectedRoute';
import { ConfirmDialog, EmptyState, Spinner } from '../components/ui';
import { timeAgo, formatCount } from '../utils/format';
import type { Video, Visibility } from '../types';

interface Stats {
  totalVideos: number;
  totalViews: number;
  totalLikes: number;
  followers: number;
}

const VISIBILITIES: Visibility[] = ['PUBLIC', 'UNLISTED', 'PRIVATE'];

const statusStyle: Record<string, string> = {
  READY: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300',
  PROCESSING: 'bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300',
  FAILED: 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300',
};

export function DashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [stats, setStats] = useState<Stats | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Video | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [visBusyId, setVisBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      api.get<Stats>('/dashboard/stats'),
      api.get<{ items: Video[] }>('/dashboard/videos', { params: { limit: 48 } }),
    ])
      .then(([s, v]) => {
        setStats(s.data);
        setVideos(v.data.items);
      })
      .catch((err) => setError(errMessage(err, 'Failed to load dashboard.')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const changeVisibility = async (video: Video, visibility: Visibility) => {
    if (visibility === video.visibility) return;
    setVisBusyId(video.id);
    const prev = video.visibility;
    setVideos((vs) => vs.map((v) => (v.id === video.id ? { ...v, visibility } : v)));
    try {
      await api.put(`/videos/${video.id}`, { visibility });
    } catch (err) {
      setVideos((vs) => vs.map((v) => (v.id === video.id ? { ...v, visibility: prev } : v)));
      toast(errMessage(err, 'Could not update visibility.'), 'error');
    } finally {
      setVisBusyId(null);
    }
  };

  const doDelete = async () => {
    if (!pendingDelete || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/videos/${pendingDelete.id}`);
      setVideos((vs) => vs.filter((v) => v.id !== pendingDelete.id));
      setStats((s) => (s ? { ...s, totalVideos: Math.max(0, s.totalVideos - 1) } : s));
      toast('Video deleted.', 'success');
      setPendingDelete(null);
    } catch (err) {
      toast(errMessage(err, 'Could not delete video.'), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (!isOwnerSocheat(user)) {
    return (
      <div className="mx-auto max-w-lg py-24 text-center">
        <div className="text-5xl mb-4">🔒</div>
        <h1 className="text-xl font-bold text-zinc-900 dark:text-white mb-2">Access Denied / គ្មានសិទ្ធិចូលមើលទេ</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-6">
          មានតែគណនី Gmail <strong className="text-amber-500">sopheapsocheat4@gmail.com</strong> ប៉ុណ្ណោះដែលអាចមើល Dashboard បាន។
        </p>
        <Link to="/" className="inline-block rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-amber-400 transition shadow">
          ត្រឡប់ទៅទំព័រដើម (Back Home)
        </Link>
      </div>
    );
  }

  if (error) return <EmptyState title="Could not load dashboard" message={error} />;

  const cards = [
    { label: 'Total Videos', value: stats?.totalVideos ?? 0 },
    { label: 'Total Views', value: formatCount(stats?.totalViews ?? 0) },
    { label: 'Total Likes', value: formatCount(stats?.totalLikes ?? 0) },
    { label: 'Followers', value: formatCount(stats?.followers ?? 0) },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-28 md:pb-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">Dashboard</h1>
        <Link
          to="/upload"
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Upload video
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
              {c.label}
            </p>
            <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">{c.value}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-8 mb-4 text-lg font-semibold text-zinc-900 dark:text-zinc-50">My Videos</h2>
      {videos.length === 0 ? (
        <EmptyState
          title="No videos yet"
          message="Upload your first video to start building your channel."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {videos.map((v) => (
              <li key={v.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <Link to={`/watch/${v.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
                    {v.thumbnailUrl ? (
                      <img src={v.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <video
                        src={`${v.videoUrl}#t=1.0`}
                        preload="metadata"
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      {v.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span>{formatCount(v.views)} views</span>
                      <span>·</span>
                      <span>{formatCount(v.likesCount)} likes</span>
                      <span>·</span>
                      <span>{timeAgo(v.createdAt)}</span>
                    </p>
                    <span
                      className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusStyle[v.status] ?? statusStyle.READY}`}
                    >
                      {v.status}
                    </span>
                  </div>
                </Link>
                <div className="flex shrink-0 items-center gap-2 pl-[7.75rem] sm:pl-0">
                  <select
                    value={v.visibility}
                    disabled={visBusyId === v.id}
                    onChange={(e) => changeVisibility(v, e.target.value as Visibility)}
                    className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs font-medium text-zinc-700 outline-none focus:border-brand-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                    aria-label="Visibility"
                  >
                    {VISIBILITIES.map((vis) => (
                      <option key={vis} value={vis}>
                        {vis.charAt(0) + vis.slice(1).toLowerCase()}
                      </option>
                    ))}
                  </select>
                  <Link
                    to={`/dashboard/videos/${v.id}/edit`}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    Edit
                  </Link>
                  {user?.role === 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() => setPendingDelete(v)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/50"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={doDelete}
        busy={deleteBusy}
        title="Delete video?"
        message={`"${pendingDelete?.title}" will be permanently deleted, including its file in storage. This cannot be undone.`}
      />
    </div>
  );
}
