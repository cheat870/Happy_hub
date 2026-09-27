import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { VipModal } from '../components/VipModal';
import type { XnxxVideo } from '../types';
import { XnxxCard } from '../components/XnxxCard';

export function XnxxWatchPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const isVip = Boolean(user && (user.role === 'ADMIN' || user.isVip));
  const [vipModalOpen, setVipModalOpen] = useState(false);
  const [video, setVideo] = useState<XnxxVideo | null>(null);
  const [loading, setLoading] = useState(true);
  const [playerMode, setPlayerMode] = useState<'clean' | 'embed'>('clean');
  const [streamError, setStreamError] = useState(false);
  const [related, setRelated] = useState<XnxxVideo[]>([]);
  const [importStatus, setImportStatus] = useState<'idle' | 'importing' | 'success' | 'error'>('idle');
  const [importMsg, setImportMsg] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setStreamError(false);
    setImportStatus('idle');

    // Fetch video details by ID
    api
      .get(`/xnxx/videos/${id}`)
      .then((res) => {
        if (!cancelled && res.data.video) {
          const v = res.data.video;
          setVideo(v);
          setLoading(false);

          // If no direct MP4 high stream is present, fallback to embed
          if (!v.videoUrlHigh && !v.hlsUrl) {
            setPlayerMode('embed');
          }

          // Fetch related videos based on first word
          const words = (v.title || '').replace(/[^a-zA-Z0-9 ]/g, '').trim().split(/\s+/);
          const searchTag = words.length > 0 && words[0].length > 2 ? words[0] : 'asian';

          api
            .get('/xnxx/search', { params: { q: searchTag, page: 1 } })
            .then((r) => {
              if (!cancelled) {
                setRelated((r.data.videos || []).filter((item: XnxxVideo) => item.id !== id).slice(0, 10));
              }
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[XNXX Video Detail Error]', err);
          setLoading(false);
          // If detail API failed, allow embed fallback
          setPlayerMode('embed');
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
      const DOWNLOADER_API = 'http://localhost:4000/api';
      const payload = {
        url: video.url || `https://www.xnxx.com/video-${video.id}`,
        title: video.title,
        description: `Imported from XNXX: ${video.title}`,
        tags: ['xnxx', 'vip', 'viral'],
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
      setImportStatus('error');
      setImportMsg('Downloader service is not open locally (port 4000). You can send this link to your Telegram Bot (@HappyHubBot) to auto-post it!');
    }
  };

  if (!id) {
    return (
      <div className="py-20 text-center text-zinc-500">
        <p>No video ID provided.</p>
        <Link to="/xnxx" className="mt-4 inline-block text-sm text-rose-600 underline">
          Back to XNXX Catalog
        </Link>
      </div>
    );
  }

  const directStreamUrl = video?.videoUrlHigh || video?.videoUrlLow || '';
  const embedUrl = `https://www.xnxx.com/embedframe/${id}`;
  const videoTitle = video?.title || `XNXX Video #${id}`;

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-4">
      {/* Back Link */}
      <div className="mb-4 flex items-center justify-between">
        <Link
          to="/xnxx"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 transition hover:text-rose-500 dark:text-zinc-400"
        >
          ← Back to XNXX Hub
        </Link>

        {/* Player Mode Switcher */}
        {isVip && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPlayerMode('clean');
                setStreamError(false);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition flex items-center gap-1.5 ${
                playerMode === 'clean' && !streamError
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'bg-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              <span>⚡ Clean Stream</span>
              <span className="text-[10px] opacity-80">(No Ads)</span>
            </button>
            <button
              type="button"
              onClick={() => setPlayerMode('embed')}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition flex items-center gap-1.5 ${
                playerMode === 'embed' || streamError
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'bg-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              <span>🌐 Embed Player</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left / Main Player Column */}
        <div className="lg:col-span-2">
          {/* 16:9 Responsive Player / VIP Lock */}
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-2xl border border-zinc-800">
            {isVip ? (
              <>
                {playerMode === 'clean' && directStreamUrl && !streamError ? (
                  <video
                    ref={videoRef}
                    src={directStreamUrl}
                    poster={video?.thumbnailUrl}
                    controls
                    autoPlay
                    playsInline
                    onError={() => {
                      console.warn('[Direct Stream Failed, falling back to embed]');
                      setStreamError(true);
                      setPlayerMode('embed');
                    }}
                    className="h-full w-full object-contain bg-black"
                  />
                ) : (
                  <iframe
                    src={embedUrl}
                    title={videoTitle}
                    className="h-full w-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                    allowFullScreen
                    scrolling="no"
                    loading="lazy"
                    sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"
                    referrerPolicy="no-referrer"
                  />
                )}
              </>
            ) : (
              <div className="relative aspect-video w-full rounded-2xl bg-neutral-950 overflow-hidden border border-rose-500/30 flex items-center justify-center text-center p-6 shadow-2xl">
                {video?.thumbnailUrl && (
                  <img
                    src={video.thumbnailUrl}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-25 scale-105"
                  />
                )}
                <div className="relative z-10 max-w-md mx-auto space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-400 text-3xl flex items-center justify-center mx-auto shadow-lg shadow-rose-500/20 animate-pulse">
                    👑
                  </div>
                  <div>
                    <div className="inline-block px-3 py-1 rounded-full text-xs font-black tracking-wide uppercase bg-gradient-to-r from-rose-500 to-red-600 text-white mb-2 shadow">
                      👑 VIP Exclusive Stream
                    </div>
                    <h3 className="text-xl font-bold text-white line-clamp-1">{videoTitle}</h3>
                    <p className="text-xs text-rose-200/90 font-medium mt-1 leading-relaxed">
                      វីដេអូនេះសម្រាប់តែសមាជិក VIP ប៉ុណ្ណោះ!
                    </p>
                    <p className="text-xs text-neutral-300 mt-0.5 leading-relaxed">
                      សូមដំឡើងគណនី VIP ដើម្បីទស្សនាវីដេអូពេញលេញគ្មានដែនកំណត់ គ្មានពាណិជ្ជកម្ម ជាមួយ ABA KHQR។
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVipModalOpen(true)}
                    className="w-full py-3.5 px-6 rounded-xl font-bold text-white bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 hover:from-rose-500 hover:to-red-500 active:scale-[0.98] transition shadow-lg shadow-rose-600/40 flex items-center justify-center gap-2"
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
                  <span className="rounded bg-rose-500/20 px-2 py-0.5 font-bold text-rose-600 dark:text-rose-400">
                    XNXX Stream
                  </span>
                  <span className="font-semibold text-rose-500">HD 720p / 1080p</span>
                  {video?.views && <span>👁 {video.views} views</span>}
                  {video?.duration && <span>Duration: {video.duration}</span>}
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
                      : 'bg-gradient-to-r from-rose-600 to-red-600 text-white hover:opacity-90'
                  }`}
                >
                  {importStatus === 'importing' && <span>⏳ Importing...</span>}
                  {importStatus === 'success' && <span>✅ Imported to HappyHub!</span>}
                  {importStatus === 'idle' && <span>📥 1-Click Import to HappyHub</span>}
                  {importStatus === 'error' && <span>🔄 Try Import Again</span>}
                </button>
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
          </div>
        </div>

        {/* Right Column: Related / Recommendations */}
        <div>
          <h2 className="mb-3 text-base font-bold text-zinc-900 dark:text-white">
            Related & Trending on XNXX
          </h2>

          <div className="flex flex-col gap-3">
            {related.map((rel) => (
              <XnxxCard key={rel.id} video={rel} />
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
