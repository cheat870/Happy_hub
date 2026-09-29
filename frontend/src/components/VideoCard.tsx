import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { Video } from '../types';
import { formatCount, formatDuration, timeAgo } from '../utils/format';
import { Avatar } from './Avatar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, errMessage } from '../services/api';
import { ConfirmDialog } from './ui';

export function VideoCard({
  video,
  onDelete,
  forceCanDelete,
}: {
  video: Video;
  onDelete?: (id: string) => void;
  forceCanDelete?: boolean;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const hoverTimeoutRef = useRef<any>(null);

  const canDelete = Boolean(user && user.role === 'ADMIN');

  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setIsHovered(true);
    }, 350);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setIsHovered(false);
  };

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
    <div
      className="group relative block"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
        <Link to={`/watch/${video.id}`} className="block h-full w-full">
          {isHovered && video.videoUrl && !video.isLocked ? (
            <video
              src={video.videoUrl}
              autoPlay
              muted
              loop
              playsInline
              className="h-full w-full object-cover transition-opacity duration-300"
            />
          ) : video.thumbnailUrl ? (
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
        </Link>

        {/* VIP / Locked Badge on Thumbnail */}
        {video.isLocked ? (
          <span className="pointer-events-none absolute top-2 left-2 z-10 flex items-center gap-1 rounded-full bg-black/85 backdrop-blur-sm border border-amber-400/40 text-amber-300 text-[10px] font-black px-2 py-0.5 shadow-lg">
            <span>🔒</span>
            <span>VIP Locked</span>
          </span>
        ) : video.isVipOnly ? (
          <span className="pointer-events-none absolute top-2 left-2 z-10 flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-black text-[10px] font-black px-2 py-0.5 shadow-lg shadow-amber-500/30">
            <span>👑</span>
            <span>VIP</span>
          </span>
        ) : null}

        {video.duration != null && video.duration > 0 && (
          <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs font-medium text-white">
            {formatDuration(video.duration)}
          </span>
        )}
        {canDelete && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setConfirmOpen(true);
            }}
            className="absolute top-2 right-2 z-20 flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white shadow-xl backdrop-blur transition hover:bg-red-700 active:scale-95"
            title="Delete video"
            aria-label="Delete video"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Delete</span>
          </button>
        )}
      </div>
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
            <div className="mt-1 flex items-center gap-1.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
              <Link to={`/profile/${video.user.username}`} className="hover:underline truncate">
                {video.user.name}
              </Link>
              {video.user.isVip && (
                <span className="shrink-0 px-1 py-0.2 rounded text-[9px] font-black bg-amber-500/20 text-amber-500 border border-amber-500/30">
                  👑 VIP
                </span>
              )}
            </div>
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
              className="flex h-8 w-8 items-center justify-center rounded-full bg-red-500/15 text-red-500 transition hover:bg-red-500 hover:text-white dark:bg-red-500/20 dark:text-red-400"
              title="Delete video"
              aria-label="Delete video"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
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
