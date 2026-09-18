import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Video } from '../types';
import { formatCount, formatDuration, timeAgo } from '../utils/format';
import { Avatar } from './Avatar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, errMessage } from '../services/api';
import { ConfirmDialog } from './ui';

export function VideoCard({ video, onDelete }: { video: Video; onDelete?: (id: string) => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const canDelete = Boolean(
    user && (user.id === video.userId || user.id === video.user?.id || user.role === 'ADMIN')
  );

  const handleDelete = async () => {
    setBusy(true);
    try {
      await api.delete(`/videos/${video.id}`);
      toast('Video deleted successfully', 'success');
      setConfirmOpen(false);
      onDelete?.(video.id);
    } catch (err) {
      toast(errMessage(err, 'Failed to delete video'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="group relative block">
      <Link to={`/watch/${video.id}`} className="block">
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
          {video.thumbnailUrl ? (
            <img
              src={video.thumbnailUrl}
              alt={video.title}
              loading="lazy"
              className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
            />
          ) : (
            <video
              src={`${video.videoUrl}#t=1.0`}
              preload="metadata"
              muted
              playsInline
              className="h-full w-full object-cover"
            />
          )}
          {video.duration != null && video.duration > 0 && (
            <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs font-medium text-white">
              {formatDuration(video.duration)}
            </span>
          )}
        </div>
      </Link>
      <div className="mt-3 flex gap-3">
        {video.user && (
          <Link to={`/profile/${video.user.username}`} className="shrink-0">
            <Avatar name={video.user.name} url={video.user.avatarUrl} size={36} />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <Link to={`/watch/${video.id}`} className="block">
            <h3 className="clamp-2 text-sm font-semibold leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-400">
              {video.title}
            </h3>
          </Link>
          {video.user && (
            <p className="mt-1 truncate text-xs text-zinc-500 dark:text-zinc-400">{video.user.name}</p>
          )}
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {formatCount(video.views)} views · {formatCount(video.likesCount)} likes · {timeAgo(video.createdAt)}
          </p>
        </div>
        {canDelete && (
          <div className="shrink-0 self-start">
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
              title="Delete video"
              aria-label="Delete video"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {canDelete && (
        <ConfirmDialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onConfirm={handleDelete}
          busy={busy}
          title="Delete video?"
          message={`"${video.title}" will be permanently deleted. This action cannot be undone.`}
          confirmLabel="Delete"
        />
      )}
    </div>
  );
}
