import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';
import { EmptyState, Spinner } from '../components/ui';
import { timeAgo } from '../utils/format';
import type { NotificationItem } from '../types';

function notificationContent(n: NotificationItem): { text: string; link: string; icon?: string } {
  switch (n.type) {
    case 'FOLLOW':
      return { text: 'started following you.', link: `/profile/${n.actor.username}`, icon: '👤' };
    case 'VIDEO_LIKE':
      return {
        text: `liked your video "${n.video?.title ?? ''}".`,
        link: n.video ? `/watch/${n.video.id}` : '/notifications',
        icon: '❤️',
      };
    case 'COMMENT':
      return {
        text: `commented on your video "${n.video?.title ?? ''}".`,
        link: n.video ? `/watch/${n.video.id}` : '/notifications',
        icon: '💬',
      };
    case 'COMMENT_REPLY':
      return {
        text: `replied to your comment on "${n.video?.title ?? ''}".`,
        link: n.video ? `/watch/${n.video.id}` : '/notifications',
        icon: '↩️',
      };
    case 'NEW_VIDEO':
      return {
        text: `uploaded a new video: "${n.video?.title ?? 'New Video'}".`,
        link: n.video ? `/watch/${n.video.id}` : '/',
        icon: '🎬',
      };
    case 'ADMIN_BROADCAST':
      return {
        text: n.message ?? 'Announcement from Admin.',
        link: '/notifications',
        icon: '📢',
      };
    default:
      return { text: 'New notification.', link: '/notifications', icon: '🔔' };
  }
}

export function NotificationsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [onlyUnread, setOnlyUnread] = useState(false);

  // Broadcast state (admin only)
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [broadcastSending, setBroadcastSending] = useState(false);

  const load = () => {
    setLoading(true);
    setError(null);
    api
      .get<{ items: NotificationItem[]; unreadCount: number }>('/notifications', {
        params: { unread: onlyUnread ? '1' : undefined, limit: 48 },
      })
      .then((res) => {
        setItems(res.data.items);
        setUnreadCount(res.data.unreadCount);
      })
      .catch((err) => setError(errMessage(err, 'Failed to load notifications.')))
      .finally(() => setLoading(false));
  };

  useEffect(load, [onlyUnread]);

  const open = async (n: NotificationItem) => {
    if (!n.read) {
      setItems((prev) => prev.map((p) => (p.id === n.id ? { ...p, read: true } : p)));
      setUnreadCount((c) => Math.max(0, c - 1));
      api.post('/notifications/read', { id: n.id }).catch(() => undefined);
    }
  };

  const markAll = async () => {
    try {
      await api.post('/notifications/read-all');
      setItems((prev) => prev.map((p) => ({ ...p, read: true })));
      setUnreadCount(0);
      toast('All notifications marked as read.', 'success');
    } catch (err) {
      toast(errMessage(err, 'Something went wrong.'), 'error');
    }
  };

  const sendBroadcast = async () => {
    if (!broadcastMsg.trim()) return;
    setBroadcastSending(true);
    try {
      const res = await api.post<{ ok: boolean; sent: number }>('/admin/broadcast', {
        message: broadcastMsg.trim(),
      });
      toast(`📢 Broadcast sent to ${res.data.sent} users!`, 'success');
      setBroadcastMsg('');
      setShowBroadcast(false);
    } catch (err) {
      toast(errMessage(err, 'Failed to send broadcast.'), 'error');
    } finally {
      setBroadcastSending(false);
    }
  };

  const isAdmin = user?.role === 'ADMIN';

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-28 md:pb-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">Notifications</h1>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowBroadcast(!showBroadcast)}
              className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
            >
              📢 Broadcast
            </button>
          )}
          <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={onlyUnread}
              onChange={(e) => setOnlyUnread(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 accent-brand-600"
            />
            Unread only
          </label>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAll}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Mark all read
            </button>
          )}
        </div>
      </div>

      {/* Admin Broadcast Panel */}
      {isAdmin && showBroadcast && (
        <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 p-4 dark:border-brand-800 dark:bg-brand-950/30">
          <p className="mb-2 text-sm font-semibold text-brand-700 dark:text-brand-300">
            📢 Send Announcement to ALL Users
          </p>
          <textarea
            value={broadcastMsg}
            onChange={(e) => setBroadcastMsg(e.target.value)}
            placeholder="Type your message here... (e.g. Server maintenance at 10pm, New features added, etc.)"
            maxLength={500}
            rows={3}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-xs text-zinc-400">{broadcastMsg.length}/500</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowBroadcast(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-zinc-500 hover:text-zinc-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={sendBroadcast}
                disabled={broadcastSending || !broadcastMsg.trim()}
                className="rounded-lg bg-brand-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {broadcastSending ? 'Sending...' : 'Send to All Users'}
              </button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-24">
          <Spinner className="h-8 w-8" />
        </div>
      ) : error ? (
        <EmptyState title="Could not load notifications" message={error} />
      ) : items.length === 0 ? (
        <EmptyState
          title={onlyUnread ? 'No unread notifications' : 'No notifications yet'}
          message="When someone follows you or interacts with your videos, you will see it here."
        />
      ) : (
        <ul className="mt-6 divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {items.map((n) => {
            const { text, link, icon } = notificationContent(n);
            const isBroadcast = n.type === 'ADMIN_BROADCAST';
            return (
              <li key={n.id}>
                <Link
                  to={link}
                  onClick={() => open(n)}
                  className={`flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60 ${
                    n.read ? '' : 'bg-brand-50/50 dark:bg-brand-950/20'
                  }`}
                >
                  <div className="relative shrink-0">
                    {isBroadcast ? (
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-xl dark:bg-brand-900">
                        📢
                      </div>
                    ) : (
                      <Avatar name={n.actor.name || n.actor.username} url={n.actor.avatarUrl} size={40} />
                    )}
                    {!n.read && (
                      <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-brand-600 ring-2 ring-white dark:ring-zinc-900" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-zinc-700 dark:text-zinc-200">
                      {isBroadcast ? (
                        <>
                          <span className="font-semibold text-brand-600 dark:text-brand-400">
                            📢 Admin Announcement
                          </span>
                          {': '}
                          {text}
                        </>
                      ) : (
                        <>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-50">
                            {icon} {n.actor.name || n.actor.username}
                          </span>{' '}
                          {text}
                        </>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400 dark:text-zinc-500">
                      {timeAgo(n.createdAt)}
                    </p>
                  </div>
                  {n.video?.thumbnailUrl && (
                    <img
                      src={n.video.thumbnailUrl}
                      alt=""
                      className="h-12 w-20 shrink-0 rounded-md object-cover"
                      loading="lazy"
                    />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
