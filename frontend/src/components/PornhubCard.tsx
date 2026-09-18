import { Link } from 'react-router-dom';
import type { PornhubVideo } from '../types';
import { formatCount } from '../utils/format';

export function PornhubCard({ video }: { video: PornhubVideo }) {
  return (
    <Link to={`/pornhub/watch/${video.id}`} className="group block">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-900">
        {video.thumbnailUrl ? (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-zinc-600">
            <span>No Preview</span>
          </div>
        )}

        {/* Pornhub Badge */}
        <span className="absolute left-2 top-2 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-500 shadow">
          PH
        </span>

        {/* Rating Badge */}
        {video.rating > 0 && (
          <span className="absolute bottom-2 left-2 flex items-center gap-0.5 rounded bg-black/75 px-1.5 py-0.5 text-xs font-semibold text-amber-400">
            ★ {video.rating}%
          </span>
        )}

        {/* Duration Badge */}
        {video.duration && (
          <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white">
            {video.duration}
          </span>
        )}
      </div>

      <div className="mt-2.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-zinc-900 transition group-hover:text-amber-500 dark:text-zinc-100">
          {video.title}
        </h3>
        <p className="mt-1 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span>{formatCount(video.views)} views</span>
          {video.categories.length > 0 && (
            <>
              <span>•</span>
              <span className="capitalize">{video.categories[0]}</span>
            </>
          )}
        </p>
      </div>
    </Link>
  );
}
