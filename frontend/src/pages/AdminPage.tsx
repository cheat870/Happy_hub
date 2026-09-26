import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog, EmptyState, Spinner } from '../components/ui';
import { timeAgo, formatCount, formatBytes, formatWatchTime, getVipRemainingTime } from '../utils/format';
import type { AdminUser, ReportItem, Video } from '../types';

type Tab = 'users' | 'videos' | 'comments' | 'reports' | 'tags';

interface Stats {
  totalUsers: number;
  bannedUsers: number;
  totalVideos: number;
  totalComments: number;
  totalViews: number;
  storageBytes: number;
}

interface AdminComment {
  id: string;
  content: string;
  createdAt: string;
  user: { id: string; username: string; name: string };
  video: { id: string; title: string };
}

interface TagRow {
  tag: string;
  count: number;
}

const TABS: { id: Tab; label: string }[] = [
  { id: 'users', label: 'Users' },
  { id: 'videos', label: 'Videos' },
  { id: 'comments', label: 'Comments' },
  { id: 'reports', label: 'Reports' },
  { id: 'tags', label: 'Tags' },
];

export function AdminPage() {
  const { user: me } = useAuth();
  const { toast } = useToast();

  const [stats, setStats] = useState<Stats | null>(null);
  const [tab, setTab] = useState<Tab>('users');
  const [q, setQ] = useState('');

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [comments, setComments] = useState<AdminComment[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [reportStatus, setReportStatus] = useState<'OPEN' | 'RESOLVED' | 'DISMISSED'>('OPEN');
  const [tags, setTags] = useState<TagRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    message: string;
    action: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // User Watch Activity Modal State
  const [activityUser, setActivityUser] = useState<AdminUser | null>(null);
  const [activityDetails, setActivityDetails] = useState<{
    watchHistory: {
      id: string;
      watchedAt: string;
      video: { id: string; title: string; thumbnailUrl: string | null; duration: number | null; views: number };
    }[];
  } | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);

  const openUserActivity = async (u: AdminUser) => {
    setActivityUser(u);
    setActivityLoading(true);
    setActivityDetails(null);
    try {
      const res = await api.get<{ watchHistory: any[] }>(`/admin/users/${u.id}/activity`);
      setActivityDetails(res.data);
    } catch {
      // fallback to user recentVideosWatched if endpoint is unreachable
      setActivityDetails({
        watchHistory: (u.recentVideosWatched || []).map((v) => ({
          id: v.id,
          watchedAt: v.watchedAt,
          video: { id: v.id, title: v.title, thumbnailUrl: v.thumbnailUrl, duration: null, views: 0 },
        })),
      });
    } finally {
      setActivityLoading(false);
    }
  };

  useEffect(() => {
    api
      .get<Stats>('/admin/stats')
      .then((res) => setStats(res.data))
      .catch(() => undefined);
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    const path =
      tab === 'users'
        ? '/admin/users'
        : tab === 'videos'
          ? '/admin/videos'
          : tab === 'comments'
            ? '/admin/comments'
            : tab === 'reports'
              ? '/admin/reports'
              : '/admin/tags';
    const params: Record<string, unknown> =
      tab === 'reports' ? { status: reportStatus } : q.trim() ? { q: q.trim() } : {};
    api
      .get<{ items: unknown[] }>(path, { params: { ...params, limit: 48 } })
      .then((res) => {
        if (tab === 'users') setUsers(res.data.items as unknown as AdminUser[]);
        else if (tab === 'videos') setVideos(res.data.items as unknown as Video[]);
        else if (tab === 'comments') setComments(res.data.items as unknown as AdminComment[]);
        else if (tab === 'reports') setReports(res.data.items as unknown as ReportItem[]);
        else setTags(res.data.items as unknown as TagRow[]);
      })
      .catch((err) => setError(errMessage(err, 'Failed to load.')))
      .finally(() => setLoading(false));
  }, [tab, q, reportStatus]);

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load]);

  const runConfirmed = async () => {
    if (!confirm || confirmBusy) return;
    setConfirmBusy(true);
    try {
      await confirm.action();
      setConfirm(null);
      load();
    } catch (err) {
      toast(errMessage(err, 'Action failed.'), 'error');
    } finally {
      setConfirmBusy(false);
    }
  };

  const toggleVip = (u: AdminUser) => {
    const isVip = !u.isVip;
    setConfirm({
      title: isVip ? `Grant VIP to @${u.username}?` : `Revoke VIP from @${u.username}?`,
      message: isVip
        ? 'User will gain VIP badges, direct 1080p downloads, and access to VIP exclusive content.'
        : 'User VIP access will be removed.',
      action: async () => {
        const res = await api.post<{ user: any; isVip: boolean; vipExpiresAt: string | null }>(
          `/admin/users/${u.id}/vip`,
          { isVip, days: isVip ? 365 : undefined }
        );
        setUsers((prev) =>
          prev.map((user) =>
            user.id === u.id
              ? { ...user, isVip: res.data.isVip, vipExpiresAt: res.data.vipExpiresAt }
              : user
          )
        );
        toast(isVip ? 'VIP granted successfully! 👑' : 'VIP revoked.', 'success');
      },
    });
  };

  const toggleBan = (u: AdminUser) => {
    if (u.id === me?.id) return;
    const banned = !u.banned;
    setConfirm({
      title: banned ? `Ban @${u.username}?` : `Unban @${u.username}?`,
      message: banned
        ? 'They will immediately lose access and their token will stop working.'
        : 'They will regain normal access to the platform.',
      action: async () => {
        await api.post(`/admin/users/${u.id}/ban`, { banned });
        toast(banned ? 'User banned.' : 'User unbanned.', 'success');
      },
    });
  };

  const deleteUser = (u: AdminUser) => {
    if (u.id === me?.id) return;
    setConfirm({
      title: `Delete @${u.username}?`,
      message:
        'Their account, videos, comments, and uploaded files will be permanently deleted. This cannot be undone.',
      action: async () => {
        await api.delete(`/admin/users/${u.id}`);
        toast('User deleted.', 'success');
      },
    });
  };

  const deleteVideo = (v: Video) => {
    setConfirm({
      title: 'Delete video?',
      message: `"${v.title}" will be permanently deleted, including its file in storage.`,
      action: async () => {
        await api.delete(`/admin/videos/${v.id}`);
        toast('Video deleted.', 'success');
      },
    });
  };

  const deleteComment = (c: AdminComment) => {
    setConfirm({
      title: 'Delete comment?',
      message: `“${c.content.slice(0, 80)}${c.content.length > 80 ? '…' : ''}” will be permanently deleted.`,
      action: async () => {
        await api.delete(`/admin/comments/${c.id}`);
        toast('Comment deleted.', 'success');
      },
    });
  };

  const resolveReport = (r: ReportItem, action: 'RESOLVED' | 'DISMISSED') => {
    setConfirm({
      title: action === 'RESOLVED' ? 'Mark resolved?' : 'Dismiss report?',
      message:
        action === 'RESOLVED'
          ? 'Use this after you have taken action on the reported content.'
          : 'The report will be closed without action.',
      action: async () => {
        await api.post(`/admin/reports/${r.id}/resolve`, { action });
        toast(action === 'RESOLVED' ? 'Report resolved.' : 'Report dismissed.', 'success');
      },
    });
  };

  const statCards = stats
    ? [
        { label: 'Total Users', value: formatCount(stats.totalUsers) },
        { label: 'Banned Users', value: formatCount(stats.bannedUsers) },
        { label: 'Total Videos', value: formatCount(stats.totalVideos) },
        { label: 'Total Comments', value: formatCount(stats.totalComments) },
        { label: 'Total Views', value: formatCount(stats.totalViews) },
        { label: 'Storage Used', value: formatBytes(stats.storageBytes) },
      ]
    : [];

  const showSearch = tab === 'users' || tab === 'videos';

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-28 md:pb-10">
      <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">Admin Dashboard</h1>

      {statCards.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {statCards.map((c) => (
            <div
              key={c.label}
              className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                {c.label}
              </p>
              <p className="mt-1 text-xl font-bold text-zinc-900 dark:text-zinc-50">{c.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <nav className="flex flex-wrap gap-1 rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === t.id
                  ? 'bg-brand-600 text-white'
                  : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        {showSearch && (
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tab === 'users' ? 'Search users…' : 'Search videos…'}
            className="w-56 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-brand-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
          />
        )}
        {tab === 'reports' && (
          <select
            value={reportStatus}
            onChange={(e) => setReportStatus(e.target.value as typeof reportStatus)}
            className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-700 outline-none focus:border-brand-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            <option value="OPEN">Open</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DISMISSED">Dismissed</option>
          </select>
        )}
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="flex justify-center py-24">
            <Spinner className="h-8 w-8" />
          </div>
        ) : error ? (
          <EmptyState title="Could not load" message={error} />
        ) : tab === 'users' ? (
          users.length === 0 ? (
            <EmptyState title="No users found" />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs text-zinc-500 uppercase dark:border-zinc-800 dark:text-zinc-400">
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">VIP / ផុតកំណត់</th>
                    <th className="px-4 py-3">Online</th>
                    <th className="px-4 py-3">Watch Time</th>
                    <th className="px-4 py-3">Watched</th>
                    <th className="px-4 py-3">Videos</th>
                    <th className="px-4 py-3">Followers</th>
                    <th className="px-4 py-3">Joined</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={u.name || u.username} url={u.avatarUrl} size={32} />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-zinc-900 dark:text-zinc-50">
                              {u.name || u.username}
                            </p>
                            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                              @{u.username}
                              {u.email ? ` · ${u.email}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {u.role === 'ADMIN' ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-900/50 dark:text-rose-300 w-fit">
                              👑 Admin
                            </span>
                            <span className="text-[11px] text-zinc-400">
                              ♾️ អចិន្ត្រៃយ៍ (Lifetime)
                            </span>
                          </div>
                        ) : u.isVip ? (
                          (() => {
                            const vip = getVipRemainingTime(u.vipExpiresAt);
                            return (
                              <div className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-black text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 w-fit">
                                    👑 VIP
                                  </span>
                                  {vip.isLifetime ? (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 font-bold">
                                      Lifetime
                                    </span>
                                  ) : (
                                    <span className="text-xs font-black text-amber-500 dark:text-amber-400">
                                      {vip.badgeText}
                                    </span>
                                  )}
                                </div>
                                <span
                                  className="text-[11px] text-zinc-400 flex items-center gap-1 font-mono"
                                  title={u.vipExpiresAt ? new Date(u.vipExpiresAt).toLocaleString('en-US') : ''}
                                >
                                  {vip.isLifetime ? (
                                    'គ្មានថ្ងៃផុតកំណត់'
                                  ) : vip.isExpired ? (
                                    <span className="text-rose-400 font-medium">⚠️ ផុតកំណត់ហើយ</span>
                                  ) : (
                                    <span>
                                      ផុត: {new Date(u.vipExpiresAt!).toLocaleDateString('km-KH', {
                                        year: 'numeric',
                                        month: 'short',
                                        day: 'numeric',
                                      })}
                                    </span>
                                  )}
                                </span>
                              </div>
                            );
                          })()
                        ) : u.vipExpiresAt ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-xs text-zinc-400">Regular</span>
                            <span className="text-[10px] text-zinc-500 font-mono">
                              ផុត: {new Date(u.vipExpiresAt).toLocaleDateString('km-KH', { month: 'short', day: 'numeric', year: 'numeric' })}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-zinc-400">Regular</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {u.isOnline ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-black text-emerald-600 dark:text-emerald-400">
                            <span className="relative flex h-2 w-2">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                            </span>
                            <span>Online</span>
                          </span>
                        ) : (
                          <div className="flex flex-col">
                            <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
                              <span>Offline</span>
                            </span>
                            {u.lastActiveAt && (
                              <span className="text-[10px] text-zinc-500 mt-0.5">
                                {timeAgo(u.lastActiveAt)}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 flex items-center gap-1">
                          <span>⏱️</span>
                          <span>{formatWatchTime(u.watchTimeSeconds || 0).shortText}</span>
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {(u.watchTimeSeconds || 0) > 0
                            ? `${Math.round((u.watchTimeSeconds || 0) / 60)} នាទីសរុប`
                            : 'មិនទាន់បានមើល'}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openUserActivity(u)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:text-brand-500 dark:text-brand-400 hover:underline"
                          title="Click to view watch history"
                        >
                          <span>🎬</span>
                          <span>{u.watchedVideosCount || 0} វីដេអូ</span>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">{u.videoCount}</td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">{u.followersCount}</td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {u.banned ? (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-900/50 dark:text-red-300">
                            Banned
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openUserActivity(u)}
                            className="rounded-lg border border-brand-300 bg-brand-50/50 px-2 py-1 text-xs font-semibold text-brand-600 hover:bg-brand-100 dark:border-brand-800 dark:bg-brand-950/30 dark:text-brand-400 transition"
                            title="View detailed user watch activity"
                          >
                            📊 Activity
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleVip(u)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                              u.isVip
                                ? 'border-amber-400 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20'
                                : 'border-zinc-300 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200'
                            }`}
                            title={u.isVip ? 'Revoke VIP' : 'Grant VIP'}
                          >
                            {u.isVip ? '👑 VIP' : '+ VIP'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleBan(u)}
                            disabled={u.id === me?.id}
                            className="rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                          >
                            {u.banned ? 'Unban' : 'Ban'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteUser(u)}
                            disabled={u.id === me?.id}
                            className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'videos' ? (
          videos.length === 0 ? (
            <EmptyState title="No videos found" />
          ) : (
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {videos.map((v) => (
                  <li key={v.id} className="flex items-center gap-3 p-4">
                    <Link to={`/watch/${v.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="h-14 w-24 shrink-0 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
                        {v.thumbnailUrl && (
                          <img src={v.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                          {v.title}
                        </p>
                        <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                          {v.user?.name || v.user?.username} · {formatCount(v.views)} views ·{' '}
                          {timeAgo(v.createdAt)}
                        </p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => deleteVideo(v)}
                      className="shrink-0 rounded-lg border border-red-200 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/50"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : tab === 'comments' ? (
          comments.length === 0 ? (
            <EmptyState title="No comments" />
          ) : (
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {comments.map((c) => (
                  <li key={c.id} className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="text-sm text-zinc-700 dark:text-zinc-200">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-50">
                          {c.user.name || c.user.username}
                        </span>{' '}
                        on{' '}
                        <Link to={`/watch/${c.video.id}`} className="text-brand-600 hover:underline dark:text-brand-400">
                          {c.video.title}
                        </Link>
                      </p>
                      <p className="mt-1 line-clamp-2 text-sm text-zinc-600 dark:text-zinc-300">
                        {c.content}
                      </p>
                      <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">{timeAgo(c.createdAt)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteComment(c)}
                      className="shrink-0 rounded-lg border border-red-200 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/50"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : tab === 'reports' ? (
          reports.length === 0 ? (
            <EmptyState
              title={reportStatus === 'OPEN' ? 'No open reports' : `No ${reportStatus.toLowerCase()} reports`}
              message="Reported content will appear here for review."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {reports.map((r) => (
                  <li key={r.id} className="p-4">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-50">
                        {r.reporter.name || r.reporter.username}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400">reported</span>
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {r.reason.replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs text-zinc-400 dark:text-zinc-500">
                        {timeAgo(r.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm">
                      <Link to={`/watch/${r.video.id}`} className="font-medium text-brand-600 hover:underline dark:text-brand-400">
                        {r.video.title}
                      </Link>{' '}
                      <span className="text-xs text-zinc-400 dark:text-zinc-500">
                        by {r.video.user.name || r.video.user.username}
                      </span>
                    </p>
                    {r.details && (
                      <p className="mt-1.5 rounded-lg bg-zinc-50 px-3 py-2 text-sm text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {r.details}
                      </p>
                    )}
                    {r.status === 'OPEN' && (
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => resolveReport(r, 'RESOLVED')}
                          className="rounded-lg bg-brand-600 px-3 py-1 text-xs font-semibold text-white hover:bg-brand-700"
                        >
                          Mark resolved
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveReport(r, 'DISMISSED')}
                          className="rounded-lg border border-zinc-300 px-3 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : tags.length === 0 ? (
          <EmptyState title="No tags yet" />
        ) : (
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap gap-2">
              {tags.map((t) => (
                <span
                  key={t.tag}
                  className="rounded-full bg-brand-100 px-3 py-1 text-xs font-medium text-brand-700 dark:bg-brand-900/60 dark:text-brand-300"
                >
                  #{t.tag} · {formatCount(t.count)}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* User Activity & Watch History Modal */}
      {activityUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-800/50">
              <div className="flex items-center gap-3">
                <Avatar name={activityUser.name || activityUser.username} url={activityUser.avatarUrl} size={42} />
                <div>
                  <h3 className="font-bold text-base text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                    <span>{activityUser.name || activityUser.username}</span>
                    {activityUser.role === 'ADMIN' ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 font-bold">
                        👑 Admin (Lifetime)
                      </span>
                    ) : activityUser.isVip ? (
                      (() => {
                        const vip = getVipRemainingTime(activityUser.vipExpiresAt);
                        return (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-bold flex items-center gap-1">
                            <span>👑 VIP</span>
                            <span>•</span>
                            <span>{vip.detailedText || vip.badgeText}</span>
                          </span>
                        );
                      })()
                    ) : null}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    @{activityUser.username} {activityUser.email ? `• ${activityUser.email}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivityUser(null)}
                className="p-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                ✕
              </button>
            </div>

            {/* Quick Stats Grid */}
            <div className="p-6 border-b border-zinc-200 dark:border-zinc-800 grid grid-cols-2 sm:grid-cols-5 gap-3 bg-zinc-50/30 dark:bg-zinc-900/50">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-800/60 p-3 text-center">
                <div className="text-xs text-zinc-500 mb-1">ស្ថានភាព Online</div>
                {activityUser.isOnline ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-500">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
                    <span>🟢 Online</span>
                  </span>
                ) : (
                  <div className="text-xs font-semibold text-zinc-400">
                    <span>⚪ Offline</span>
                    {activityUser.lastActiveAt && (
                      <div className="text-[10px] font-normal text-zinc-500">
                        {timeAgo(activityUser.lastActiveAt)}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-800/60 p-3 text-center">
                <div className="text-xs text-zinc-500 mb-1">សុពលភាព VIP</div>
                {activityUser.role === 'ADMIN' ? (
                  <div>
                    <div className="text-xs font-black text-rose-500">👑 Admin</div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">អចិន្ត្រៃយ៍</div>
                  </div>
                ) : activityUser.isVip ? (
                  (() => {
                    const vip = getVipRemainingTime(activityUser.vipExpiresAt);
                    return (
                      <div>
                        <div className="text-sm font-black text-amber-500 font-mono">
                          {vip.isLifetime ? 'មួយជីវិត' : vip.badgeText}
                        </div>
                        <div className="text-[10px] text-zinc-400 mt-0.5 truncate" title={activityUser.vipExpiresAt ? new Date(activityUser.vipExpiresAt).toLocaleString() : ''}>
                          {vip.isLifetime
                            ? 'គ្មានថ្ងៃផុតកំណត់'
                            : `ផុត: ${new Date(activityUser.vipExpiresAt!).toLocaleDateString('km-KH', { month: 'short', day: 'numeric', year: 'numeric' })}`}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div>
                    <div className="text-xs font-semibold text-zinc-400">Regular</div>
                    {activityUser.vipExpiresAt ? (
                      <div className="text-[10px] text-rose-400 mt-0.5">
                        ផុត: {new Date(activityUser.vipExpiresAt).toLocaleDateString()}
                      </div>
                    ) : (
                      <div className="text-[10px] text-zinc-500 mt-0.5">គ្មាន VIP</div>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-800/60 p-3 text-center">
                <div className="text-xs text-zinc-500 mb-1">ម៉ោងមើលសរុប</div>
                <div className="text-sm font-black text-amber-500 font-mono">
                  ⏱️ {formatWatchTime(activityUser.watchTimeSeconds || 0).shortText}
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">
                  {(activityUser.watchTimeSeconds || 0) > 0
                    ? `${Math.round((activityUser.watchTimeSeconds || 0) / 60)} នាទី`
                    : '0 នាទី'}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-800/60 p-3 text-center">
                <div className="text-xs text-zinc-500 mb-1">វីដេអូបានមើល</div>
                <div className="text-sm font-black text-brand-600 dark:text-brand-400">
                  🎬 {activityUser.watchedVideosCount || 0}
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">វីដេអូផ្សេងគ្នា</div>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-800/60 p-3 text-center">
                <div className="text-xs text-zinc-500 mb-1">ថ្ងៃចូលរួម</div>
                <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  {new Date(activityUser.createdAt).toLocaleDateString()}
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5">{timeAgo(activityUser.createdAt)}</div>
              </div>
            </div>

            {/* Watch History List */}
            <div className="p-6 overflow-y-auto flex-1">
              <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 mb-3 flex items-center gap-2">
                <span>🎬 ប្រវត្តិវីដេអូដែលបានមើល (Watch History)</span>
              </h4>

              {activityLoading ? (
                <div className="flex justify-center py-12">
                  <Spinner className="h-6 w-6" />
                </div>
              ) : !activityDetails?.watchHistory || activityDetails.watchHistory.length === 0 ? (
                <div className="py-12 text-center text-sm text-zinc-400">
                  ❌ User នេះមិនទាន់បានមើលវីដេអូណាមួយនៅឡើយទេ
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                  {activityDetails.watchHistory.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {item.video.thumbnailUrl ? (
                          <img
                            src={item.video.thumbnailUrl}
                            alt=""
                            className="w-16 h-10 rounded-md object-cover bg-zinc-800 shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-10 rounded-md bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center text-xs text-zinc-400 shrink-0">
                            🎬
                          </div>
                        )}
                        <div className="min-w-0">
                          <Link
                            to={`/watch/${item.video.id}`}
                            target="_blank"
                            className="font-medium text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 hover:text-brand-600 dark:hover:text-brand-400 truncate block"
                          >
                            {item.video.title}
                          </Link>
                          <span className="text-[10px] text-zinc-400">
                            មើលកាលពី: {timeAgo(item.watchedAt)}
                          </span>
                        </div>
                      </div>
                      <Link
                        to={`/watch/${item.video.id}`}
                        target="_blank"
                        className="shrink-0 text-xs px-2.5 py-1 rounded bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 font-semibold"
                      >
                        Open &rarr;
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 flex justify-end bg-zinc-50/50 dark:bg-zinc-800/50">
              <button
                type="button"
                onClick={() => setActivityUser(null)}
                className="px-4 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-zinc-600 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirmed}
        busy={confirmBusy}
        title={confirm?.title ?? ''}
        message={confirm?.message ?? ''}
      />
    </div>
  );
}
