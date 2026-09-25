import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { VipModal } from '../components/VipModal';
import type { PornhubVideo } from '../types';
import { PornhubCard } from '../components/PornhubCard';
import { formatCount } from '../utils/format';

export function PornhubWatchPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const isVip = Boolean(user && (user.role === 'ADMIN' || user.isVip));
  const [vipModalOpen, setVipModalOpen] = useState(false);
  const [video, setVideo] = useState<PornhubVideo | null>(null);
  const [loading, setLoading] = useState(true);
  const [related, setRelated] = useState<PornhubVideo[]>([]);
  const [importStatus, setImportStatus] = useState<'idle' | 'importing' | 'success' | 'error'>('idle');
  const [importMsg, setImportMsg] = useState<string>('');

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setImportStatus('idle');

    // Fetch video details by ID
    api
      .get(`/pornhub/videos/${id}`)
      .then((res) => {
        if (!cancelled && res.data.video) {
          setVideo(res.data.video);
          setLoading(false);

          // Fetch related videos based on primary tag or trending
          const searchTag = res.data.video.tags?.[0] || res.data.video.categories?.[0] || 'trending';
          api
            .get('/pornhub/search', { params: { q: searchTag, page: 1, ordering: 'mostviewed' } })
            .then((r) => {
              if (!cancelled) {
                setRelated((r.data.videos || []).filter((v: PornhubVideo) => v.id !== id).slice(0, 10));
              }
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[Pornhub Video Detail Error]', err);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const handle1ClickImport = async () => {
    if (!video) return;
    setImportStatus('importing');
    setImportMsg('Connecting to Downloader Engine...');

    try {
      // Connect to HappyHub Downloader local backend on port 4000
      const DOWNLOADER_API = 'http://localhost:4000/api';
      const payload = {
        url: video.url,
        title: video.title,
        description: `Imported from Pornhub: ${video.title}. Tags: ${video.tags.join(', ')}`,
        tags: [...video.tags.slice(0, 5), 'pornhub', 'viral'],
      };

      const res = await fetch(`${DOWNLOADER_API}/process`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Downloader error');
      }

      const data = await res.json();
      setImportStatus('success');
      setImportMsg(data.watchUrl ? `Successfully imported! Watch on HappyHub` : 'Import complete!');
    } catch (err: any) {
      console.warn('[1-Click Import Error]', err);
      // Fallback hint if local downloader is not running
      setImportStatus('error');
      setImportMsg('Downloader service is not open locally (port 4000). You can send this link to your Telegram Bot (@HappyHubBot) to auto-post it!');
    }
  };

  if (!id) {
    return (
      <div className="py-20 text-center text-zinc-500">
        <p>No video ID provided.</p>
        <Link to="/pornhub" className="mt-4 inline-block text-sm text-brand-600 underline">
          Back to Pornhub Catalog
        </Link>
      </div>
    );
  }

  const embedUrl = `https://www.pornhub.com/embed/${id}`;
  const videoTitle = video?.title || `Pornhub Video #${id}`;

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-4">
      {/* Back Link */}
      <div className="mb-4">
        <Link
          to="/pornhub"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 transition hover:text-amber-500 dark:text-zinc-400"
        >
          ← Back to Pornhub Hub
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left / Main Player Column */}
        <div className="lg:col-span-2">
          {/* 16:9 Responsive Embed Player / VIP Lock */}
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-2xl">
            {isVip ? (
              <iframe
                src={embedUrl}
                title={videoTitle}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
                scrolling="no"
                loading="lazy"
              />
            ) : (
              <div className="relative aspect-video w-full rounded-2xl bg-neutral-950 overflow-hidden border border-amber-500/30 flex items-center justify-center text-center p-6 shadow-2xl">
                {video?.thumbnailUrl && (
                  <img
                    src={video.thumbnailUrl}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-25 scale-105"
                  />
                )}
                <div className="relative z-10 max-w-md mx-auto space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-400 text-3xl flex items-center justify-center mx-auto shadow-lg shadow-amber-500/20 animate-pulse">
                    👑
                  </div>
                  <div>
                    <div className="inline-block px-3 py-1 rounded-full text-xs font-black tracking-wide uppercase bg-gradient-to-r from-amber-400 to-yellow-400 text-black mb-2 shadow">
                      👑 VIP Exclusive Stream
                    </div>
                    <h3 className="text-xl font-bold text-white line-clamp-1">{videoTitle}</h3>
                    <p className="text-xs text-amber-200/90 font-medium mt-1 leading-relaxed">
                      វីដេអូនេះសម្រាប់តែសមាជិក VIP ប៉ុណ្ណោះ!
                    </p>
                    <p className="text-xs text-neutral-300 mt-0.5 leading-relaxed">
                      សូមដំឡើងគណនី VIP ដើម្បីទស្សនាវីដេអូពេញលេញគ្មានដែនកំណត់ ជាមួយ ABA KHQR។
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVipModalOpen(true)}
                    className="w-full py-3.5 px-6 rounded-xl font-bold text-black bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 active:scale-[0.98] transition shadow-lg shadow-amber-500/40 flex items-center justify-center gap-2"
                  >
                    <span>👑 Upgrade VIP with ABA KHQR / ដំឡើង VIP</span>
                    <span className="text-sm font-black">→</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Video Metadata Header */}
          <div className="mt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <h1 className="text-lg font-bold leading-snug text-zinc-900 dark:text-white sm:text-xl">
                  {videoTitle}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                  {video && <span>{formatCount(video.views)} views</span>}
                  {video && video.rating > 0 && (
                    <span className="font-semibold text-amber-500">★ {video.rating}% rating</span>
                  )}
                  {video && video.duration && <span>Duration: {video.duration}</span>}
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 font-bold text-amber-600 dark:text-amber-400">
                    Pornhub Official Embed
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handle1ClickImport}
                  disabled={importStatus === 'importing'}
                  className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition shadow-sm ${
                    importStatus === 'success'
                      ? 'bg-emerald-600 text-white'
                      : importStatus === 'error'
                      ? 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                      : 'bg-gradient-to-r from-amber-500 to-orange-500 text-black hover:opacity-90'
                  }`}
                >
                  {importStatus === 'importing' && <span>⏳ Importing...</span>}
                  {importStatus === 'success' && <span>✅ Imported to HappyHub!</span>}
                  {importStatus === 'idle' && <span>📥 1-Click Import to HappyHub</span>}
                  {importStatus === 'error' && <span>🔄 Try Import Again</span>}
                </button>

                <a
                  href={`https://www.pornhub.com/view_video.php?viewkey=${id}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Open on Pornhub ↗
                </a>
              </div>
            </div>

            {/* Import Feedback Message */}
            {importMsg && (
              <div
                className={`mt-3 rounded-xl p-3 text-xs font-medium ${
                  importStatus === 'success'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : importStatus === 'error'
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                    : 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200'
                }`}
              >
                {importMsg}
              </div>
            )}

            {/* Tags & Categories */}
            {video && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {video.categories.map((c) => (
                  <Link
                    key={c}
                    to={`/pornhub?q=${encodeURIComponent(c)}`}
                    className="rounded-full bg-pink-100 px-3 py-1 text-xs font-semibold text-pink-700 transition hover:bg-pink-200 dark:bg-pink-950/70 dark:text-pink-300"
                  >
                    #{c}
                  </Link>
                ))}
                {video.tags.slice(0, 8).map((t) => (
                  <Link
                    key={t}
                    to={`/pornhub?q=${encodeURIComponent(t)}`}
                    className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400"
                  >
                    #{t}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Related / Recommendations */}
        <div>
          <h2 className="mb-3 text-base font-bold text-zinc-900 dark:text-white">
            Related & Trending on Pornhub
          </h2>

          <div className="flex flex-col gap-3">
            {related.map((rel) => (
              <PornhubCard key={rel.id} video={rel} />
            ))}

            {related.length === 0 && !loading && (
              <p className="text-xs text-zinc-500">Loading recommendations...</p>
            )}
          </div>
        </div>
      </div>

      <VipModal isOpen={vipModalOpen} onClose={() => setVipModalOpen(false)} />
    </div>
  );
}
