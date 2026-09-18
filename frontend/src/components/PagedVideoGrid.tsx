import { useEffect, useRef } from 'react';
import type { Video } from '../types';
import { usePagedList } from '../hooks/usePagedList';
import { EmptyState, GridSkeleton, Spinner, VideoCardSkeleton } from './ui';
import { VideoCard } from './VideoCard';

/**
 * Renders a paged video endpoint (e.g. /videos?feed=trending) as an
 * infinite-scrolling responsive grid.
 */
export function PagedVideoGrid({
  path,
  params,
  emptyTitle,
  emptyMessage,
  forceCanDelete,
}: {
  path: string;
  params?: Record<string, unknown>;
  emptyTitle: string;
  emptyMessage?: string;
  forceCanDelete?: boolean;
}) {
  const { items, loading, loadingMore, error, hasMore, loadMore, removeItem } = usePagedList<Video>(path, params);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && loadMore(),
      { rootMargin: '600px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  if (loading) return <GridSkeleton />;
  if (error)
    return <EmptyState title="Could not load videos" message={error} />;
  if (items.length === 0)
    return <EmptyState title={emptyTitle} message={emptyMessage} />;

  return (
    <>
      <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((video) => (
          <VideoCard
            key={video.id}
            video={video}
            onDelete={(id) => removeItem(id)}
            forceCanDelete={forceCanDelete}
          />
        ))}
        {loadingMore &&
          Array.from({ length: 4 }, (_, i) => <VideoCardSkeleton key={`s${i}`} />)}
      </div>
      <div ref={sentinelRef} />
      {loadingMore && <Spinner />}
      {!hasMore && items.length > 12 && (
        <p className="mt-8 text-center text-xs text-zinc-400">You're all caught up</p>
      )}
    </>
  );
}
