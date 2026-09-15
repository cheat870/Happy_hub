import { useState } from 'react';
import { PagedVideoGrid } from '../components/PagedVideoGrid';

const CATEGORIES = [
  { id: 'trending', label: 'Trending', params: { feed: 'trending' } },
  { id: 'most-viewed', label: 'Most Viewed', params: { feed: 'most-viewed' } },
  { id: 'most-liked', label: 'Most Liked', params: { feed: 'liked' } },
  { id: 'new', label: 'New Videos', params: { feed: 'latest' } },
  { id: 'technology', label: 'Technology', params: { feed: 'latest', tag: 'technology' } },
  { id: 'gaming', label: 'Gaming', params: { feed: 'latest', tag: 'gaming' } },
  { id: 'education', label: 'Education', params: { feed: 'latest', tag: 'education' } },
  { id: 'music', label: 'Music', params: { feed: 'latest', tag: 'music' } },
  { id: 'entertainment', label: 'Entertainment', params: { feed: 'latest', tag: 'entertainment' } },
] as const;

export function ExplorePage() {
  const [active, setActive] = useState<string>('trending');
  const category = CATEGORIES.find((c) => c.id === active)!;

  return (
    <div>
      <h1 className="mb-4 text-xl font-bold">Explore</h1>
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setActive(cat.id)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${
              active === cat.id
                ? 'bg-brand-600 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>
      <PagedVideoGrid
        key={category.id}
        path="/videos"
        params={{ ...category.params }}
        emptyTitle="Nothing here yet"
        emptyMessage="No videos match this category right now."
      />
    </div>
  );
}
