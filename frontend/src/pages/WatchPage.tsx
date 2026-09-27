import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { CommentSection } from '../components/CommentSection';
import { VideoCard } from '../components/VideoCard';
import { CustomPlayer } from '../components/CustomPlayer';
import { VipModal } from '../components/VipModal';
import { ConfirmDialog, EmptyState, Spinner, TagChip } from '../components/ui';
import { api, errMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLibrary } from '../hooks/useLibrary';
import type { Video } from '../types';
import { formatBytes, formatCount, timeAgo } from '../utils/format';

export function WatchPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isVip } = useAuth();
  const { toast } = useToast();
  const { isFavorite, toggleFavorite, addToHistory } = useLibrary();
  const [video, setVideo] = useState<Video | null>(null);
  const [upNext, setUpNext] = useState<Video[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [descOpen, setDescOpen] = useState(false);
  const [vipModalOpen, setVipModalOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const viewRecorded = useRef(false);

  useEffect(() => {
    setVideo(null);
    setError(null);
    viewRecorded.current = false;
    api
      .get(`/videos/${id}`)
      .then((res) => {
        setVideo(res.data.video);
        setLiked(Boolean(res.data.video.likedByMe));
        setLikesCount(res.data.video.likesCount);
        setFollowing(Boolean(res.data.video.user?.isFollowing));
      })
      .catch((err) => setError(errMessage(err, 'Could not load this video')));

    api
      .get('/videos', { params: { exclude: id, limit: 8 } })
      .then((res) => setUpNext(res.data.items))
      .catch(() => setUpNext([]));
  }, [id]);

  const recordView = () => {
    if (viewRecorded.current) return;
    viewRecorded.current = true;
    api.post(`/videos/${id}/view`).catch(() => undefined);
  };

  useEffect(() => {
    if (video) {
      addToHistory({
        id: video.id,
        title: video.title,
        thumbnailUrl: video.thumbnailUrl,
        duration: video.duration ? `${Math.floor(video.duration / 60)}:${String(video.duration % 60).padStart(2, '0')}` : null,
        platform: 'happyhub',
        views: video.views,
        url: `/watch/${video.id}`,
      });
    }
  }, [video, addToHistory]);

  const toggleLike = async () => {
    if (!user) return toast('Sign in to like videos', 'info');
    try {
      if (liked) {
        const res = await api.delete(`/videos/${id}/like`);
        setLiked(false);
        setLikesCount(res.data.likesCount);
      } else {
        const res = await api.post(`/videos/${id}/like`);
        setLiked(true);
        setLikesCount(res.data.likesCount);
      }
    } catch (err) {
      toast(errMessage(err, 'Could not update like'), 'error');
    }
  };

  const toggleFollow = async () => {
    if (!user) return toast('Sign in to follow creators', 'info');
    if (!video?.user) return;
    setFollowBusy(true);
    try {
      if (following) {
        await api.delete(`/users/${video.user.id}/follow`);
        setFollowing(false);
      } else {
        await api.post(`/users/${video.user.id}/follow`);
        setFollowing(true);
      }
    } catch (err) {
      toast(errMessage(err, 'Could not update follow'), 'error');
    } finally {
      setFollowBusy(false);
    }
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: video?.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast('Link copied to clipboard', 'success');
      }
    } catch {
      /* user dismissed the share sheet */
    }
  };

  if (error) return <EmptyState title="Video unavailable" message={error} />;
  if (!video) return <Spinner className="min-h-[50vh]" />;

  const isOwner = user?.id === video.userId;
  const canDelete = Boolean(user && user.role === 'ADMIN');

  const handleDeleteVideo = async () => {
    if (!video) return;
    setDeleteBusy(true);
    try {
      await api.delete(`/videos/${video.id}`);
      toast('Video deleted successfully', 'success');
      setDeleteConfirmOpen(false);
      navigate('/', { replace: true });
    } catch (err) {
      toast(errMessage(err, 'Failed to delete video'), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleDownload = () => {
    if (!video) return;
    if (video.isLocked || !isVip) {
      toast('VIP membership is required for 1080p downloads', 'info');
      setVipModalOpen(true);
      return;
    }
    const link = document.createElement('a');
    link.href = video.videoUrl;
    link.download = `${video.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.mp4`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast('Starting high-speed 1080p download...', 'success');
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 lg:flex-row">
      <div className="min-w-0 flex-1">
        <CustomPlayer
          key={video.id}
          videoId={video.id}
          src={video.videoUrl}
          poster={video.thumbnailUrl ?? undefined}
          title={video.title}
          isVipOnly={true}
          isLocked={Boolean(video.isLocked || (!isVip && !isOwner))}
          previewLimitSeconds={video.previewLimitSeconds ?? 90}
          user={user}
          onPlay={recordView}
          onOpenVipModal={() => setVipModalOpen(true)}
        />

        <h1 className="mt-4 text-lg font-bold sm:text-xl flex items-center gap-2">
          <span>{video.title}</span>
          {video.isVipOnly && (
            <span className="px-2 py-0.5 rounded-full text-xs font-black bg-gradient-to-r from-amber-500 to-yellow-400 text-black shadow">
              👑 VIP
            </span>
          )}
        </h1>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          {video.user && (
            <div className="flex min-w-0 items-center gap-3">
              <Link to={`/profile/${video.user.username}`}>
                <Avatar name={video.user.name} url={video.user.avatarUrl} size={44} />
              </Link>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Link to={`/profile/${video.user.username}`} className="block truncate text-sm font-semibold hover:underline">
                    {video.user.name}
                  </Link>
                  {video.user.isVip && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      👑 VIP
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-500">
                  {formatCount(video.user.followersCount ?? 0)} followers
                </p>
              </div>
              {!isOwner && (
                <button
                  onClick={toggleFollow}
                  disabled={followBusy}
                  className={`ml-2 shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                    following
                      ? 'bg-zinc-200 text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100'
                      : 'bg-brand-600 text-white hover:bg-brand-700'
                  }`}
                >
                  {following ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
          )}

          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => {
                if (!video) return;
                const added = toggleFavorite({
                  id: video.id,
                  title: video.title,
                  thumbnailUrl: video.thumbnailUrl,
                  duration: video.duration ? `${Math.floor(video.duration / 60)}:${String(video.duration % 60).padStart(2, '0')}` : null,
                  platform: 'happyhub',
                  views: video.views,
                  url: `/watch/${video.id}`,
                });
                toast(added ? '❤️ បានរក្សាទុកក្នុងសំណព្វចិត្ត' : 'បានដកចេញពីសំណព្វចិត្ត', 'info');
              }}
              className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                video && isFavorite(video.id)
                  ? 'bg-rose-500 text-white shadow-md'
                  : 'bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-700 dark:hover:bg-zinc-600'
              }`}
              title={video && isFavorite(video.id) ? 'ដកចេញពីសំណព្វចិត្ត' : 'រក្សាទុកក្នុងសំណព្វចិត្ត (Save)'}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill={video && isFavorite(video.id) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
                <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
              <span>{video && isFavorite(video.id) ? 'Saved' : 'Save'}</span>
            </button>

            <button
              onClick={toggleLike}
              className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                liked
                  ? 'bg-brand-600 text-white'
                  : 'bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-700 dark:hover:bg-zinc-600'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
                <path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3zm0 0 4.2-7.1A1.6 1.6 0 0 1 12.7 2c.8 0 1.4.7 1.4 1.6V8h4.6a2 2 0 0 1 2 2.4l-1.3 6.5a2 2 0 0 1-2 1.6H7" strokeLinejoin="round" />
              </svg>
              {formatCount(likesCount)}
            </button>
            <button
              onClick={share}
              className="flex items-center gap-1.5 rounded-full bg-zinc-200 px-4 py-1.5 text-sm font-semibold hover:bg-zinc-300 dark:bg-zinc-700 dark:hover:bg-zinc-600"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13m0-13L7 8m5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Share
            </button>
            <button
              onClick={handleDownload}
              className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                isVip
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-black hover:from-amber-400 hover:to-yellow-300 shadow-md shadow-amber-500/20'
                  : 'bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-700 dark:hover:bg-zinc-600'
              }`}
              title={isVip ? 'Direct High-Speed 1080p Download' : 'VIP Membership Required for Download'}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>1080p</span>
              {!isVip && <span className="text-amber-500 font-bold ml-0.5 text-xs">👑 VIP</span>}
            </button>
            {canDelete && (
              <button
                onClick={() => setDeleteConfirmOpen(true)}
                className="flex items-center gap-1.5 rounded-full bg-rose-50 px-3.5 py-1.5 text-sm font-semibold text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-400 dark:hover:bg-rose-900/60"
                title="Delete video"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Delete
              </button>
            )}
            {user && !isOwner && (
              <button
                onClick={() => setReportOpen(true)}
                className="rounded-full bg-zinc-200 px-3 py-1.5 text-sm font-medium hover:bg-zinc-300 dark:bg-zinc-700 dark:hover:bg-zinc-600"
                title="Report"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 21V4m0 0h13l-2.5 4L17 12H4" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-zinc-100 p-4 text-sm dark:bg-zinc-900">
          <p className="font-medium">
            {formatCount(video.views)} views · {timeAgo(video.createdAt)}
            {video.fileSize ? ` · ${formatBytes(video.fileSize)}` : ''}
          </p>
          {video.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {video.tags.map((tag) => (
                <TagChip key={tag} tag={tag} onClick={(t) => (window.location.href = `/search?q=${encodeURIComponent('#' + t)}`)} />
              ))}
            </div>
          )}
          {video.description && (
            <>
              <button
                onClick={() => setDescOpen((o) => !o)}
                className="mt-2 text-xs font-semibold text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
              >
                {descOpen ? 'Show less' : 'Show more'}
              </button>
              {descOpen && (
                <p className="mt-2 whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">{video.description}</p>
              )}
            </>
          )}
        </div>

        <CommentSection videoId={video.id} />
      </div>

      <aside className="w-full shrink-0 lg:w-[380px]">
        <h2 className="mb-3 text-base font-bold">Up next</h2>
        <div className="flex flex-col gap-4">
          {upNext.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
          {upNext.length === 0 && <p className="text-sm text-zinc-500">No other videos yet.</p>}
        </div>
      </aside>

      <ReportDialog
        videoId={video.id}
        open={reportOpen}
        onClose={() => setReportOpen(false)}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDeleteVideo}
        busy={deleteBusy}
        title="Delete video?"
        message={`"${video.title}" will be permanently deleted. This action cannot be undone.`}
        confirmLabel="Delete"
      />

      <VipModal
        isOpen={vipModalOpen}
        onClose={() => setVipModalOpen(false)}
      />
    </div>
  );
}

function ReportDialog({ videoId, open, onClose }: { videoId: string; open: boolean; onClose: () => void }) {
  const { toast } = useToast();
  const [reason, setReason] = useState('SPAM');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await api.post(`/videos/${videoId}/report`, { reason, details });
      toast('Report submitted. Thank you.', 'success');
      onClose();
    } catch (err) {
      toast(errMessage(err, 'Could not submit report'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose} role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl dark:bg-zinc-900" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-4 text-lg font-semibold">Report video</h2>
        <select
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mb-3 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-zinc-700"
        >
          <option value="SPAM">Spam or misleading</option>
          <option value="HARASSMENT">Harassment or bullying</option>
          <option value="HATE_SPEECH">Hate speech</option>
          <option value="VIOLENCE">Violent content</option>
          <option value="SEXUAL_CONTENT">Sexual content</option>
          <option value="COPYRIGHT">Copyright violation</option>
          <option value="OTHER">Other</option>
        </select>
        <textarea
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Tell us more (optional)"
          rows={3}
          className="mb-4 w-full resize-none rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-zinc-700"
        />
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={busy}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            {busy ? 'Submitting…' : 'Report'}
          </button>
        </div>
      </div>
    </div>
  );
}
