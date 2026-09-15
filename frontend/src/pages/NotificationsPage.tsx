import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/Avatar';
import { EmptyState, Spinner } from '../components/ui';
import { timeAgo } from '../utils/format';
import type { NotificationItem } from '../types';

function notificationText(n: NotificationItem): { text: string; link: string } {
  switch (n.type) {
    case 'FOLLOW':
      return { text: 'started following you.', link: `/profile/${n.actor.username}` };
    case 'VIDEO_LIKE':
      return {
        text: `liked your video "${n.video?.title ?? ''}".`,
        link: n.video ? `/watch/${n.video.id}` : '/notifications',
      };
    case 'COMMENT':
      return {
        text: `commented on your video "${n.video?.title ?? ''}".`,
        link: n.video ? `/watch/${n.video.id}` : '/notifications',
      };
    case 'COMMENT_REPLY':
      return {
        text: `replied to your comment on "${n.video?.title ?? ''}".`,
        link: n.video ? `/watch/${n.video.id}` : '/notifications',
      };
  }
}

export function NotificationsPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [onlyUnread, setOnlyUnread] = useState(false);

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

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-28 md:pb-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">Notifications</h1>
        <div className="flex items-center gap-3">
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
            const { text, link } = notificationText(n);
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
                    <Avatar name={n.actor.name || n.actor.username} url={n.actor.avatarUrl} size={40} />
                    {!n.read && (
                      <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-brand-600 ring-2 ring-white dark:ring-zinc-900" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-zinc-700 dark:text-zinc-200">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-50">
                        {n.actor.name || n.actor.username}
                      </span>{' '}
                      {text}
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
