import { Link } from 'react-router-dom';
import type { PornhubVideo } from '../types';
import { formatCount } from '../utils/format';

export function PornhubCard({ video }: { video: PornhubVideo }) {
  const thumbSrc =
    video.thumbnailUrl && video.thumbnailUrl.includes('phncdn.com') && !video.thumbnailUrl.includes('proxy-thumb')
      ? `https://happy-hub-1tzq.onrender.com/api/pornhub/proxy-thumb?url=${encodeURIComponent(video.thumbnailUrl)}`
      : video.thumbnailUrl;

  return (
    <Link to={`/pornhub/watch/${video.id}`} className="group block">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-900">
        {thumbSrc ? (
          <img
            src={thumbSrc}
            alt={video.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.currentTarget;
              if (!target.dataset.fallbackTried && video.thumbnailUrl) {
                target.dataset.fallbackTried = 'true';
                target.src = `https://happy-hub-1tzq.onrender.com/api/pornhub/proxy-thumb?url=${encodeURIComponent(
                  video.thumbnailUrl
                )}`;
              }
            }}
            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-zinc-600">
            <span>No Preview</span>
          </div>
        )}

        {/* Pornhub VIP Badge */}
        <span className="absolute left-2 top-2 flex items-center gap-1 rounded bg-black/85 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-400 border border-amber-500/40 shadow-md">
          <span>👑 VIP</span>
          <span className="text-zinc-500">|</span>
          <span className="text-amber-500">PH</span>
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
