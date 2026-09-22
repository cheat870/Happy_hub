import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog, EmptyState, Spinner } from '../components/ui';
import { timeAgo, formatCount, formatBytes } from '../utils/format';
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
        await api.post(`/admin/users/${u.id}/vip`, { isVip, days: isVip ? 365 : undefined });
        setUsers((prev) =>
          prev.map((user) => (user.id === u.id ? { ...user, isVip } : user))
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
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-xs text-zinc-500 uppercase dark:border-zinc-800 dark:text-zinc-400">
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">VIP</th>
                    <th className="px-4 py-3">Videos</th>
                    <th className="px-4 py-3">Followers</th>
                    <th className="px-4 py-3">Joined</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {users.map((u) => (
                    <tr key={u.id}>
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
                      <td className="px-4 py-3">
                        {u.role === 'ADMIN' ? (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
                            👑 Admin
                          </span>
                        ) : u.isVip ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-black text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                            👑 VIP
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-400">Regular</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">{u.videoCount}</td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">{u.followersCount}</td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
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
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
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
                            className="rounded-lg border border-zinc-300 px-3 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                          >
                            {u.banned ? 'Unban' : 'Ban'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteUser(u)}
                            disabled={u.id === me?.id}
                            className="rounded-lg border border-red-200 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/50"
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
