import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { XnxxVideo } from '../types';

export function XnxxCard({ video }: { video: XnxxVideo }) {
  const [isHovered, setIsHovered] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const handleMouseEnter = () => {
    setIsHovered(true);
    if (videoRef.current && video.previewVideoUrl) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
    }
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (videoRef.current) {
      videoRef.current.pause();
    }
  };

  return (
    <Link
      to={`/xnxx/watch/${video.id}`}
      className="group block"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-900">
        {video.thumbnailUrl ? (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.currentTarget;
              if (!target.dataset.fallbackTried && video.thumbnailUrl) {
                target.dataset.fallbackTried = 'true';
                target.src = `https://happy-hub-1tzq.onrender.com/api/xnxx/proxy-thumb?url=${encodeURIComponent(
                  video.thumbnailUrl
                )}`;
              }
            }}
            className={`h-full w-full object-cover transition duration-200 group-hover:scale-[1.03] ${
              isHovered && video.previewVideoUrl ? 'opacity-0' : 'opacity-100'
            }`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-zinc-600">
            <span>No Preview</span>
          </div>
        )}

        {/* Hover preview video */}
        {video.previewVideoUrl && (
          <video
            ref={videoRef}
            src={video.previewVideoUrl}
            muted
            loop
            playsInline
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 pointer-events-none ${
              isHovered ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* XNXX VIP Badge */}
        <span className="absolute left-2 top-2 flex items-center gap-1 rounded bg-black/85 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-400 border border-rose-500/40 shadow-md">
          <span>👑 VIP</span>
          <span className="text-zinc-500">|</span>
          <span className="text-rose-500">XNXX</span>
        </span>

        {/* Duration Badge */}
        {video.duration && (
          <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white">
            {video.duration}
          </span>
        )}

        {/* Views Badge */}
        {video.views && (
          <span className="absolute bottom-2 left-2 flex items-center gap-0.5 rounded bg-black/75 px-1.5 py-0.5 text-xs font-semibold text-rose-300">
            👁 {video.views}
          </span>
        )}
      </div>

      <div className="mt-2.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-zinc-900 transition group-hover:text-rose-500 dark:text-zinc-100">
          {video.title}
        </h3>
        <p className="mt-1 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span>{video.views ? `${video.views} views` : 'XNXX'}</span>
          <span>•</span>
          <span className="text-rose-500/80 font-medium">Free VIP Stream</span>
        </p>
      </div>
    </Link>
  );
}
