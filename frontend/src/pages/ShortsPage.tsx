import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { CommentSection } from '../components/CommentSection';
import { VipModal } from '../components/VipModal';
import { Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, errMessage } from '../services/api';
import type { Video } from '../types';
import { formatCount } from '../utils/format';

export function ShortsPage() {
  const { user, isVip } = useAuth();
  const { toast } = useToast();

  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [commentsVideoId, setCommentsVideoId] = useState<string | null>(null);
  const [vipModalOpen, setVipModalOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);

  // Fetch shorts
  const fetchShorts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get<{ items: Video[] }>('/videos/shorts', {
        params: { limit: 20 },
      });
      setVideos(res.data.items || []);
    } catch (err) {
      toast(errMessage(err, 'Failed to load shorts feed'), 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchShorts();
  }, [fetchShorts]);

  // Handle intersection observer to accurately detect which short is active
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const scrollPos = container.scrollTop;
      const height = container.clientHeight;
      const index = Math.round(scrollPos / height);
      if (index !== activeIndex && index >= 0 && index < videos.length) {
        setActiveIndex(index);
      }
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [activeIndex, videos.length]);

  // Play active video, pause inactive ones
  useEffect(() => {
    videoRefs.current.forEach((videoEl, idx) => {
      if (!videoEl) return;
      if (idx === activeIndex) {
        videoEl.currentTime = 0;
        const playPromise = videoEl.play();
        if (playPromise) {
          playPromise.catch(() => {
            // Autoplay with sound might be blocked, mute and retry
            videoEl.muted = true;
            setIsMuted(true);
            videoEl.play().catch(() => {});
          });
        }
        // Record view
        const currentVideo = videos[idx];
        if (currentVideo) {
          api.post(`/videos/${currentVideo.id}/view`).catch(() => {});
        }
      } else {
        videoEl.pause();
      }
    });
  }, [activeIndex, videos]);

  // Scroll to index
  const scrollToIndex = (idx: number) => {
    if (!containerRef.current) return;
    const targetIdx = Math.max(0, Math.min(videos.length - 1, idx));
    containerRef.current.scrollTo({
      top: targetIdx * containerRef.current.clientHeight,
      behavior: 'smooth',
    });
    setActiveIndex(targetIdx);
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        const activeVideo = videoRefs.current[activeIndex];
        if (activeVideo) {
          if (activeVideo.paused) activeVideo.play();
          else activeVideo.pause();
        }
      } else if (e.key === 'm') {
        e.preventDefault();
        setIsMuted((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, videos.length]);

  // Sync mute state across all video elements
  useEffect(() => {
    videoRefs.current.forEach((el) => {
      if (el) el.muted = isMuted;
    });
  }, [isMuted]);

  // Toggle Like
  const handleToggleLike = async (video: Video, index: number) => {
    if (!user) return toast('Sign in to like shorts', 'info');
    const isCurrentlyLiked = Boolean(video.likedByMe);
    const newCount = isCurrentlyLiked ? Math.max(0, video.likesCount - 1) : video.likesCount + 1;

    // Optimistic UI update
    setVideos((prev) =>
      prev.map((v, i) => (i === index ? { ...v, likedByMe: !isCurrentlyLiked, likesCount: newCount } : v))
    );

    try {
      if (isCurrentlyLiked) {
        await api.delete(`/videos/${video.id}/like`);
      } else {
        await api.post(`/videos/${video.id}/like`);
      }
    } catch {
      // Revert on error
      setVideos((prev) =>
        prev.map((v, i) => (i === index ? { ...v, likedByMe: isCurrentlyLiked, likesCount: video.likesCount } : v))
      );
      toast('Failed to update like', 'error');
    }
  };

  // Follow creator
  const handleToggleFollow = async (video: Video, index: number) => {
    if (!user) return toast('Sign in to follow creators', 'info');
    if (!video.user) return;

    const isCurrentlyFollowing = Boolean(video.user.isFollowing);

    setVideos((prev) =>
      prev.map((v, i) =>
        i === index && v.user ? { ...v, user: { ...v.user, isFollowing: !isCurrentlyFollowing } } : v
      )
    );

    try {
      if (isCurrentlyFollowing) {
        await api.delete(`/users/${video.user.id}/follow`);
      } else {
        await api.post(`/users/${video.user.id}/follow`);
      }
    } catch {
      setVideos((prev) =>
        prev.map((v, i) =>
          i === index && v.user ? { ...v, user: { ...v.user, isFollowing: isCurrentlyFollowing } } : v
        )
      );
      toast('Failed to update follow', 'error');
    }
  };

  // Share
  const handleShare = async (video: Video) => {
    const url = `${window.location.origin}/watch/${video.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: video.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast('Link copied to clipboard', 'success');
      }
    } catch {
      /* dismiss */
    }
  };

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-4.5rem)] items-center justify-center bg-black">
        <Spinner className="text-amber-400" />
      </div>
    );
  }

  if (videos.length === 0) {
    return (
      <div className="flex flex-col h-[calc(100vh-4.5rem)] items-center justify-center bg-black text-white p-6 text-center">
        <span className="text-5xl mb-4">⚡</span>
        <h2 className="text-xl font-bold">No Shorts Available Yet</h2>
        <p className="text-sm text-neutral-400 mt-2 max-w-sm">
          Be the first to upload exciting vertical short clips or reels to HappyHub!
        </p>
        {user?.role === 'ADMIN' && (
          <Link
            to="/upload"
            className="mt-6 px-6 py-2.5 rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-bold shadow-lg shadow-amber-500/20 hover:scale-105 transition"
          >
            Upload a Short
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full h-[calc(100vh-4.5rem)] bg-black overflow-hidden flex items-center justify-center">
      {/* Scrollable Container with CSS Snap */}
      <div
        ref={containerRef}
        className="w-full h-full max-w-md mx-auto overflow-y-scroll snap-y snap-mandatory scrollbar-none"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {videos.map((vid, idx) => {
          const isActive = idx === activeIndex;
          const isLocked = vid.isVipOnly && !isVip && vid.userId !== user?.id && user?.role !== 'ADMIN';

          return (
            <div
              key={vid.id}
              className="relative w-full h-full snap-start snap-always flex items-center justify-center bg-black overflow-hidden select-none"
            >
              {/* VIP Locked Overlay */}
              {isLocked ? (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center bg-neutral-950/90 backdrop-blur-md">
                  {vid.thumbnailUrl && (
                    <img
                      src={vid.thumbnailUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-25"
                    />
                  )}
                  <div className="relative z-10 space-y-4 max-w-xs">
                    <span className="text-5xl">👑</span>
                    <h3 className="text-lg font-bold text-white">VIP Exclusive Short</h3>
                    <p className="text-xs text-neutral-300">
                      This clip is exclusive to VIP members. Unlock with KHQR to watch unlimited shorts & full videos.
                    </p>
                    <button
                      type="button"
                      onClick={() => setVipModalOpen(true)}
                      className="w-full py-2.5 px-4 rounded-xl font-bold text-black bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 transition shadow-lg shadow-amber-500/30"
                    >
                      👑 Unlock with VIP
                    </button>
                  </div>
                </div>
              ) : (
                /* Video Player */
                <video
                  ref={(el) => {
                    videoRefs.current[idx] = el;
                  }}
                  src={vid.videoUrl}
                  poster={vid.thumbnailUrl ?? undefined}
                  loop
                  playsInline
                  muted={isMuted}
                  className="w-full h-full object-contain cursor-pointer"
                  onClick={() => {
                    const el = videoRefs.current[idx];
                    if (el) {
                      if (el.paused) el.play();
                      else el.pause();
                    }
                  }}
                />
              )}

              {/* Top Navigation Hints (Mobile & Desktop) */}
              <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-black/50 backdrop-blur-md text-white text-xs font-bold flex items-center gap-1.5 border border-white/10">
                  <span className="text-amber-400">⚡</span> Shorts
                </span>
                {vid.isVipOnly && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/90 text-black text-xs font-black shadow-md flex items-center gap-1">
                    👑 VIP
                  </span>
                )}
              </div>

              {/* Sound Toggle (Top-right) */}
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-white flex items-center justify-center hover:bg-black/70 transition"
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? '🔇' : '🔊'}
              </button>

              {/* Right Side Actions Column */}
              <div className="absolute bottom-20 right-3 z-30 flex flex-col items-center gap-5 text-white">
                {/* Creator Avatar with Follow Button */}
                {vid.user && (
                  <div className="relative flex flex-col items-center">
                    <Link to={`/profile/${vid.user.username}`} className="block">
                      <div className="p-0.5 rounded-full ring-2 ring-amber-400 bg-black">
                        <Avatar name={vid.user.name} url={vid.user.avatarUrl} size={44} />
                      </div>
                    </Link>
                    {user?.id !== vid.userId && (
                      <button
                        type="button"
                        onClick={() => handleToggleFollow(vid, idx)}
                        className={`absolute -bottom-2 rounded-full w-5 h-5 flex items-center justify-center text-xs font-black shadow-md transition ${
                          vid.user.isFollowing
                            ? 'bg-neutral-700 text-neutral-300'
                            : 'bg-red-600 text-white hover:scale-110'
                        }`}
                        title={vid.user.isFollowing ? 'Following' : 'Follow'}
                      >
                        {vid.user.isFollowing ? '✓' : '+'}
                      </button>
                    )}
                  </div>
                )}

                {/* Like Button */}
                <button
                  type="button"
                  onClick={() => handleToggleLike(vid, idx)}
                  className="flex flex-col items-center gap-1 group active:scale-125 transition-transform"
                >
                  <div
                    className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-md transition ${
                      vid.likedByMe
                        ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/30'
                        : 'bg-black/50 hover:bg-black/70 text-white border border-white/10'
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="w-6 h-6"
                      fill={vid.likedByMe ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path
                        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                      />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-neutral-200 drop-shadow">
                    {formatCount(vid.likesCount)}
                  </span>
                </button>

                {/* Comment Drawer Button */}
                <button
                  type="button"
                  onClick={() => setCommentsVideoId(vid.id)}
                  className="flex flex-col items-center gap-1 group active:scale-110 transition-transform"
                >
                  <div className="w-11 h-11 rounded-full bg-black/50 hover:bg-black/70 border border-white/10 backdrop-blur-md flex items-center justify-center transition">
                    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2">
                      <path
                        d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
                      />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-neutral-200 drop-shadow">
                    {formatCount(vid.commentsCount)}
                  </span>
                </button>

                {/* Share Button */}
                <button
                  type="button"
                  onClick={() => handleShare(vid)}
                  className="flex flex-col items-center gap-1 group active:scale-110 transition-transform"
                >
                  <div className="w-11 h-11 rounded-full bg-black/50 hover:bg-black/70 border border-white/10 backdrop-blur-md flex items-center justify-center transition">
                    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13m0-13L7 8m5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <span className="text-[11px] font-semibold text-neutral-200 drop-shadow">Share</span>
                </button>

                {/* Full Watch Link */}
                <Link
                  to={`/watch/${vid.id}`}
                  className="flex flex-col items-center gap-1 group"
                  title="Watch on full page"
                >
                  <div className="w-11 h-11 rounded-full bg-black/50 hover:bg-black/70 border border-white/10 backdrop-blur-md flex items-center justify-center transition text-neutral-300 hover:text-white">
                    <span className="text-lg">↗</span>
                  </div>
                  <span className="text-[10px] font-medium text-neutral-400 drop-shadow">Watch</span>
                </Link>
              </div>

              {/* Bottom Information Overlay */}
              <div className="absolute bottom-6 left-4 right-16 z-20 pointer-events-auto space-y-2 text-white">
                {vid.user && (
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/profile/${vid.user.username}`}
                      className="font-bold text-sm hover:underline drop-shadow flex items-center gap-1.5"
                    >
                      <span>@{vid.user.username}</span>
                      {vid.user.isVip && (
                        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-400 border border-amber-500/30">
                          👑 VIP
                        </span>
                      )}
                    </Link>
                  </div>
                )}

                <p className="text-xs text-neutral-100 line-clamp-2 leading-relaxed drop-shadow">
                  {vid.title}
                </p>

                {vid.tags && vid.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {vid.tags.slice(0, 4).map((tag) => (
                      <span key={tag} className="text-[11px] font-medium text-amber-400 drop-shadow">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Slide-up Comments Drawer */}
      {commentsVideoId && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg bg-neutral-900 border border-neutral-800 rounded-t-2xl sm:rounded-2xl max-h-[75vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-neutral-800 flex items-center justify-between">
              <h3 className="font-bold text-white text-sm">Comments</h3>
              <button
                type="button"
                onClick={() => setCommentsVideoId(null)}
                className="p-1 text-neutral-400 hover:text-white rounded-lg"
              >
                ✕
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              <CommentSection videoId={commentsVideoId} />
            </div>
          </div>
        </div>
      )}

      {/* VIP Modal */}
      <VipModal isOpen={vipModalOpen} onClose={() => setVipModalOpen(false)} />
    </div>
  );
}
