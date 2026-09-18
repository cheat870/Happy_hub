import { Link } from 'react-router-dom';
import type { Video } from '../types';
import { formatCount, formatDuration, timeAgo } from '../utils/format';
import { Avatar } from './Avatar';

export function VideoCard({ video }: { video: Video }) {
  return (
    <Link to={`/watch/${video.id}`} className="group block">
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
      <div className="mt-3 flex gap-3">
        {video.user && (
          <Link to={`/profile/${video.user.username}`} onClick={(e) => e.stopPropagation()}>
            <Avatar name={video.user.name} url={video.user.avatarUrl} size={36} />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="clamp-2 text-sm font-semibold leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-400">
            {video.title}
          </h3>
          {video.user && (
            <p className="mt-1 truncate text-xs text-zinc-500 dark:text-zinc-400">{video.user.name}</p>
          )}
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {formatCount(video.views)} views · {formatCount(video.likesCount)} likes · {timeAgo(video.createdAt)}
          </p>
        </div>
      </div>
    </Link>
  );
}
