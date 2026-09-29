import React, { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../services/api';

interface CustomPlayerProps {
  videoId?: string;
  src: string;
  poster?: string;
  title?: string;
  isVipOnly?: boolean;
  isLocked?: boolean;
  previewLimitSeconds?: number | null;
  user?: { id: string; username: string; name?: string; role?: string; isVip?: boolean } | null;
  onPlay?: () => void;
  onOpenVipModal?: () => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function CustomPlayer({
  videoId,
  src,
  poster,
  title,
  isVipOnly,
  isLocked,
  previewLimitSeconds,
  user,
  onPlay,
  onOpenVipModal,
}: CustomPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const previewCap = isLocked ? (previewLimitSeconds || 90) : null;
  const [previewEnded, setPreviewEnded] = useState(false);
  const [resumePrompt, setResumePrompt] = useState<{ time: number } | null>(null);
  const [watermarkPos, setWatermarkPos] = useState({ x: 20, y: 25 });
  const lastSaveTimeRef = useRef(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isCssFullscreen, setIsCssFullscreen] = useState(false);
  const [isPiPAvailable, setIsPiPAvailable] = useState(false);

  // Dynamic Floating Watermark: drifts across screen every 12 seconds
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      const x = Math.floor(Math.random() * 60) + 15;
      const y = Math.floor(Math.random() * 60) + 15;
      setWatermarkPos({ x, y });
    }, 12000);
    return () => clearInterval(interval);
  }, [user]);

  // Periodically report watch time (every 15 seconds) while actively playing
  useEffect(() => {
    if (!isPlaying || !videoId) return;
    const interval = setInterval(() => {
      api.post(`/videos/${videoId}/watch-time`, { seconds: 15 }).catch(() => undefined);
    }, 15000);
    return () => clearInterval(interval);
  }, [isPlaying, videoId]);

  // Double-tap visual ripples
  const [seekRipple, setSeekRipple] = useState<{ side: 'left' | 'right'; id: number } | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);
  const controlsTimeoutRef = useRef<any>(null);

  useEffect(() => {
    setIsPiPAvailable(Boolean(document.pictureInPictureEnabled));
  }, []);

  const resetControlsTimeout = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    if (isPlaying) {
      controlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
        setShowSpeedMenu(false);
      }, 3500);
    }
  }, [isPlaying]);

  useEffect(() => {
    resetControlsTimeout();
    return () => {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [resetControlsTimeout]);

  // Video event handlers
  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const cur = videoRef.current.currentTime;
    setCurrentTime(cur);

    if (videoRef.current.buffered.length > 0) {
      const buffEnd = videoRef.current.buffered.end(videoRef.current.buffered.length - 1);
      setBuffered(buffEnd);
    }

    // VIP Preview Limit Check (e.g. 90s)
    if (previewCap && cur >= previewCap) {
      videoRef.current.pause();
      setIsPlaying(false);
      setPreviewEnded(true);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => undefined);
      }
      setIsFullscreen(false);
      setIsCssFullscreen(false);
      return;
    }

    // Save playback position periodically (every 4 seconds)
    if (videoId && Date.now() - lastSaveTimeRef.current > 4000) {
      lastSaveTimeRef.current = Date.now();
      try {
        localStorage.setItem(`vh_playback_${videoId}`, String(Math.floor(cur)));
      } catch {}
    }
  };

  const handleLoadedMetadata = () => {
    if (!videoRef.current) return;
    const dur = videoRef.current.duration;
    setDuration(dur);

    // Check saved playback position
    if (videoId) {
      try {
        const saved = localStorage.getItem(`vh_playback_${videoId}`);
        if (saved) {
          const t = parseFloat(saved);
          if (t > 5 && (!dur || t < dur - 10)) {
            if (previewCap && t >= previewCap) {
              setPreviewEnded(true);
            } else {
              setResumePrompt({ time: t });
            }
          }
        }
      } catch {}
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    if (videoId) {
      try {
        localStorage.removeItem(`vh_playback_${videoId}`);
      } catch {}
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (previewEnded) {
      onOpenVipModal?.();
      return;
    }
    if (videoRef.current.paused) {
      videoRef.current.play().catch(() => undefined);
      setIsPlaying(true);
      onPlay?.();
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
    resetControlsTimeout();
  };

  const seekRelative = (delta: number) => {
    if (!videoRef.current) return;
    const maxAllowed = previewCap || duration;
    const target = Math.max(0, Math.min(maxAllowed, videoRef.current.currentTime + delta));
    if (previewCap && target >= previewCap) {
      videoRef.current.pause();
      setIsPlaying(false);
      setPreviewEnded(true);
      return;
    }
    videoRef.current.currentTime = target;
    setCurrentTime(target);
    resetControlsTimeout();
  };

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    if (!videoRef.current) return;
    const maxAllowed = previewCap || duration;
    const target = Math.min(val, maxAllowed);
    if (previewCap && val >= previewCap) {
      videoRef.current.pause();
      setIsPlaying(false);
      setPreviewEnded(true);
      return;
    }
    videoRef.current.currentTime = target;
    setCurrentTime(target);
    resetControlsTimeout();
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    if (!videoRef.current) return;
    videoRef.current.volume = val;
    setVolume(val);
    setIsMuted(val === 0);
    resetControlsTimeout();
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    const nextMute = !isMuted;
    videoRef.current.muted = nextMute;
    setIsMuted(nextMute);
    if (!nextMute && volume === 0) {
      videoRef.current.volume = 0.5;
      setVolume(0.5);
    }
    resetControlsTimeout();
  };

  const changeSpeed = (s: number) => {
    if (!videoRef.current) return;
    videoRef.current.playbackRate = s;
    setSpeed(s);
    setShowSpeedMenu(false);
    resetControlsTimeout();
  };

  const togglePiP = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await videoRef.current.requestPictureInPicture();
      }
    } catch {
      /* PiP cancelled or unsupported */
    }
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current as any;
    const video = videoRef.current as any;
    const doc = document as any;

    // 1. If currently in CSS fullscreen mode, exit it
    if (isCssFullscreen) {
      setIsCssFullscreen(false);
      setIsFullscreen(false);
      try {
        if (screen.orientation && (screen.orientation as any).unlock) {
          (screen.orientation as any).unlock();
        }
      } catch {}
      return;
    }

    // 2. If in native standard or webkit fullscreen, exit it
    const activeFs =
      doc.fullscreenElement ||
      doc.webkitFullscreenElement ||
      doc.mozFullScreenElement ||
      doc.msFullscreenElement;

    if (activeFs) {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
        else if (doc.mozCancelFullScreen) await doc.mozCancelFullScreen();
        else if (doc.msExitFullscreen) await doc.msExitFullscreen();
      } catch (err) {
        console.warn('Exit fullscreen error', err);
      }
      setIsFullscreen(false);
      try {
        if (screen.orientation && (screen.orientation as any).unlock) {
          (screen.orientation as any).unlock();
        }
      } catch {}
      return;
    }

    // 3. iPhone / iOS detection:
    // iPhones do NOT support container.requestFullscreen(), they only support video.webkitEnterFullscreen()
    const isIos =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    if (isIos && video && typeof video.webkitEnterFullscreen === 'function' && !container?.requestFullscreen) {
      try {
        video.webkitEnterFullscreen();
        setIsFullscreen(true);
        return;
      } catch (err) {
        console.warn('video.webkitEnterFullscreen error:', err);
      }
    }

    // 4. Try container fullscreen (Desktop, Android Chrome, iPadOS, Samsung Internet)
    if (container) {
      try {
        if (container.requestFullscreen) {
          await container.requestFullscreen();
          setIsFullscreen(true);
          try {
            await (screen.orientation as any)?.lock?.('landscape').catch(() => {});
          } catch {}
          return;
        } else if (container.webkitRequestFullscreen) {
          await container.webkitRequestFullscreen();
          setIsFullscreen(true);
          return;
        } else if (container.mozRequestFullScreen) {
          await container.mozRequestFullScreen();
          setIsFullscreen(true);
          return;
        } else if (container.msRequestFullscreen) {
          await container.msRequestFullscreen();
          setIsFullscreen(true);
          return;
        }
      } catch (err) {
        console.warn('Container requestFullscreen failed, trying video fallback:', err);
      }
    }

    // 5. Try video element fullscreen (Fallback for Safari / mobile browsers)
    if (video && typeof video.webkitEnterFullscreen === 'function') {
      try {
        video.webkitEnterFullscreen();
        setIsFullscreen(true);
        return;
      } catch (err) {
        console.warn('video.webkitEnterFullscreen failed:', err);
      }
    }

    // 6. Universal Fallback: CSS Fullscreen (works 100% in in-app browsers, WebViews, etc.)
    setIsCssFullscreen(true);
    setIsFullscreen(true);
  };

  useEffect(() => {
    const handleFsChange = () => {
      const doc = document as any;
      const fsElem =
        doc.fullscreenElement ||
        doc.webkitFullscreenElement ||
        doc.mozFullScreenElement ||
        doc.msFullscreenElement;
      setIsFullscreen(Boolean(fsElem) || isCssFullscreen);
    };

    const video = videoRef.current as any;
    const handleWebkitBegin = () => setIsFullscreen(true);
    const handleWebkitEnd = () => setIsFullscreen(false);

    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    document.addEventListener('mozfullscreenchange', handleFsChange);
    document.addEventListener('MSFullscreenChange', handleFsChange);

    if (video) {
      video.addEventListener('webkitbeginfullscreen', handleWebkitBegin);
      video.addEventListener('webkitendfullscreen', handleWebkitEnd);
    }

    let originalOverflow = '';
    if (isCssFullscreen) {
      originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
      document.removeEventListener('mozfullscreenchange', handleFsChange);
      document.removeEventListener('MSFullscreenChange', handleFsChange);
      if (video) {
        video.removeEventListener('webkitbeginfullscreen', handleWebkitBegin);
        video.removeEventListener('webkitendfullscreen', handleWebkitEnd);
      }
      if (isCssFullscreen && originalOverflow !== undefined) {
        document.body.style.overflow = originalOverflow;
      }
    };
  }, [isCssFullscreen]);

  // Handle double-tap on touch devices for +-10s seek
  const handleTouchZone = (side: 'left' | 'right') => {
    const now = Date.now();
    if (lastTapRef.current && lastTapRef.current.side === side && now - lastTapRef.current.time < 320) {
      // Double tap recognized!
      const delta = side === 'left' ? -10 : 10;
      seekRelative(delta);
      setSeekRipple({ side, id: now });
      setTimeout(() => setSeekRipple(null), 700);
      lastTapRef.current = null;
    } else {
      lastTapRef.current = { time: now, side };
      // Single tap toggles controls
      setShowControls((prev) => !prev);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if focus is in an input or textarea
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === ' ' || e.key === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft' || e.key === 'j') {
        e.preventDefault();
        seekRelative(-10);
      } else if (e.key === 'ArrowRight' || e.key === 'l') {
        e.preventDefault();
        seekRelative(10);
      } else if (e.key === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (e.key === 'f') {
        e.preventDefault();
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, seekRelative, toggleMute, toggleFullscreen]);

  // VIP Locked Screen when video is locked (non-VIP or expired VIP)
  if (isLocked) {
    return (
      <div className="relative aspect-video w-full rounded-2xl bg-neutral-950 overflow-hidden border border-amber-500/30 flex items-center justify-center text-center p-6 shadow-2xl">
        {poster && (
          <img
            src={poster}
            alt=""
            className="absolute inset-0 w-full h-full object-cover blur-xl opacity-30 scale-105"
          />
        )}
        <div className="relative z-10 max-w-md mx-auto space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-400 text-3xl flex items-center justify-center mx-auto shadow-lg shadow-amber-500/20 animate-pulse">
            🔒
          </div>
          <div>
            <div className="inline-block px-3 py-1 rounded-full text-xs font-black tracking-wide uppercase bg-gradient-to-r from-amber-400 to-yellow-400 text-black mb-2 shadow">
              🔒 VIP Exclusive Video
            </div>
            <h3 className="text-xl font-bold text-white line-clamp-1">{title || 'VIP Premium Content'}</h3>
            <p className="text-xs text-amber-200/90 font-medium mt-1 leading-relaxed">
              វីដេអូនេះត្រូវបានចាក់សោ (Locked) សម្រាប់តែសមាជិក VIP ប៉ុណ្ណោះ!
            </p>
            <p className="text-xs text-neutral-300 mt-0.5 leading-relaxed">
              សូមដំឡើង ឬបន្តសុពលភាព VIP ($1=20ថ្ងៃ) ដើម្បីទស្សនាវីដេអូពេញលេញ និងដោនឡូត 1080p ដោយសេរី។
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVipModal}
            className="w-full py-3.5 px-6 rounded-xl font-bold text-black bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 active:scale-[0.98] transition shadow-lg shadow-amber-500/40 flex items-center justify-center gap-2"
          >
            <span>👑 ដំឡើង ឬបន្តសុពលភាព VIP ($1=20ថ្ងៃ)</span>
            <span className="text-sm font-black">→</span>
          </button>
        </div>
      </div>
    );
  }

  const maxPlayableTime = previewCap || duration;
  const progressPercent = maxPlayableTime ? (currentTime / maxPlayableTime) * 100 : 0;
  const bufferedPercent = maxPlayableTime ? (buffered / maxPlayableTime) * 100 : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={resetControlsTimeout}
      onMouseEnter={() => setShowControls(true)}
      className={`relative w-full bg-black overflow-hidden group select-none shadow-2xl transition-all ${
        isCssFullscreen
          ? 'fixed inset-0 z-[99999] w-screen h-screen rounded-none'
          : 'aspect-video rounded-2xl'
      }`}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        webkit-playsinline="true"
        x5-playsinline="true"
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        onPlay={() => {
          setIsPlaying(true);
          onPlay?.();
        }}
        onPause={() => setIsPlaying(false)}
        className="w-full h-full object-contain cursor-pointer"
        onClick={togglePlay}
      />

      {/* Dynamic Floating Watermark to prevent screen leaks */}
      {user && (
        <div
          className="absolute pointer-events-none z-20 select-none px-2.5 py-1 rounded bg-black/40 backdrop-blur-[2px] border border-white/10 text-[10px] sm:text-xs font-mono text-white/50 tracking-wider shadow transition-all duration-1000 ease-in-out"
          style={{
            top: `${watermarkPos.y}%`,
            left: `${watermarkPos.x}%`,
          }}
        >
          HappyHub • @{user.username} • {user.id ? user.id.slice(0, 6) : ''}
        </div>
      )}

      {/* VIP Free Preview Floating Status Banner */}
      {previewCap && !previewEnded && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500/90 via-yellow-400/90 to-amber-500/90 text-black text-xs font-bold shadow-xl backdrop-blur-md">
          <span>⚡ VIP Free Preview: {formatTime(currentTime)} / {formatTime(previewCap)}</span>
          <button
            type="button"
            onClick={onOpenVipModal}
            className="ml-1 px-2.5 py-0.5 rounded-full bg-black text-amber-300 font-extrabold text-[11px] hover:bg-neutral-900 transition"
          >
            ទិញ VIP 👑
          </button>
        </div>
      )}

      {/* Resume Playback Prompt Banner */}
      {resumePrompt && !previewEnded && (
        <div className="absolute bottom-20 left-4 z-40 flex items-center gap-3 p-3 rounded-xl bg-neutral-900/95 border border-amber-500/40 text-white shadow-2xl backdrop-blur-md pointer-events-auto animate-fade-in">
          <div className="text-xs">
            <div className="font-bold text-amber-400 flex items-center gap-1">
              <span>▶️</span>
              <span>បន្តការទស្សនា (Resume)?</span>
            </div>
            <div className="text-neutral-300 mt-0.5">ពីចំណុច {formatTime(resumePrompt.time)}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (videoRef.current) {
                  videoRef.current.currentTime = resumePrompt.time;
                  setCurrentTime(resumePrompt.time);
                  videoRef.current.play().catch(() => undefined);
                  setIsPlaying(true);
                }
                setResumePrompt(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-400 text-black font-bold text-xs hover:bg-amber-300 transition"
            >
              បន្ត ▶
            </button>
            <button
              type="button"
              onClick={() => setResumePrompt(null)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white text-xs transition"
              title="ចាប់ផ្ដើមពីដើម"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* VIP Locked Overlay when Preview Limit Reached */}
      {previewEnded && (
        <div className="absolute inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-6 text-center pointer-events-auto">
          <div className="relative z-10 max-w-md mx-auto space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-400 text-3xl flex items-center justify-center mx-auto shadow-lg shadow-amber-500/20 animate-pulse">
              👑
            </div>
            <div>
              <div className="inline-block px-3 py-1 rounded-full text-xs font-black tracking-wide uppercase bg-gradient-to-r from-amber-400 to-yellow-400 text-black mb-2 shadow">
                ⏱️ Preview Ended (90s)
              </div>
              <h3 className="text-xl font-bold text-white line-clamp-1">{title || 'VIP Premium Content'}</h3>
              <p className="text-xs text-amber-300 font-semibold mt-1 leading-relaxed">
                សុពលភាពទស្សនាសាកល្បង 90 វិនាទីបានបញ្ចប់!
              </p>
              <p className="text-xs text-neutral-300 mt-1 leading-relaxed">
                សូមដំឡើងគណនី VIP ដើម្បីទស្សនាវីដេអូពេញលេញគ្មានដែនកំណត់ និងដោនឡូតកម្រិត 1080p!
              </p>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={onOpenVipModal}
                className="w-full py-3.5 px-6 rounded-xl font-bold text-black bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 active:scale-[0.98] transition shadow-lg shadow-amber-500/40 flex items-center justify-center gap-2"
              >
                <span>👑 Upgrade VIP with ABA KHQR / ដំឡើង VIP</span>
                <span className="text-sm font-black">→</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (videoRef.current) {
                    videoRef.current.currentTime = 0;
                    setCurrentTime(0);
                    setPreviewEnded(false);
                    videoRef.current.play().catch(() => undefined);
                    setIsPlaying(true);
                  }
                }}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-neutral-400 hover:text-white hover:bg-white/10 transition"
              >
                ↺ ចាប់ផ្ដើមមើលសាកល្បងឡើងវិញ (Replay Preview)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Double Tap Left/Right Zones for Mobile Seeking */}
      <div
        className="absolute inset-y-0 left-0 w-1/3 z-20 cursor-pointer pointer-events-auto"
        onClick={() => handleTouchZone('left')}
      />
      <div
        className="absolute inset-y-0 right-0 w-1/3 z-20 cursor-pointer pointer-events-auto"
        onClick={() => handleTouchZone('right')}
      />

      {/* Seek Ripple Feedback Animation */}
      {seekRipple && (
        <div
          className={`absolute top-1/2 -translate-y-1/2 z-30 pointer-events-none flex flex-col items-center justify-center w-28 h-28 rounded-full bg-white/20 backdrop-blur-md text-white font-bold animate-ping text-sm ${
            seekRipple.side === 'left' ? 'left-12' : 'right-12'
          }`}
        >
          <span className="text-xl">{seekRipple.side === 'left' ? '«' : '»'}</span>
          <span>{seekRipple.side === 'left' ? '-10s' : '+10s'}</span>
        </div>
      )}

      {/* VIP Badge Overlay in corner if video is VIP only */}
      {isVipOnly && (
        <div className="absolute top-4 left-4 z-20 flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/90 text-black text-xs font-black shadow-lg backdrop-blur-md">
          <span>👑</span>
          <span>VIP</span>
        </div>
      )}

      {/* Controls Overlay */}
      <div
        className={`absolute inset-0 z-30 flex flex-col justify-between pointer-events-none transition-opacity duration-300 bg-gradient-to-t from-black/90 via-black/20 to-black/40 ${
          showControls ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Top Bar */}
        <div className="p-3 sm:p-4 flex items-center justify-between text-white drop-shadow">
          <div className="text-sm font-semibold truncate max-w-[70%]">{title}</div>
          {(isFullscreen || isCssFullscreen) && (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-1.5 px-3 rounded-lg bg-black/60 hover:bg-black/80 text-white text-xs font-bold pointer-events-auto flex items-center gap-1.5 border border-white/20 backdrop-blur-md shadow-lg transition active:scale-95"
              title="Exit Fullscreen"
            >
              <span>✕</span>
              <span>បិទ (Exit)</span>
            </button>
          )}
        </div>

        {/* Center Big Play/Pause Button on Pause */}
        {!isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <button
              type="button"
              onClick={togglePlay}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white text-3xl sm:text-4xl flex items-center justify-center shadow-2xl transition hover:scale-110 pointer-events-auto"
            >
              ▶
            </button>
          </div>
        )}

        {/* Bottom Control Bar */}
        <div className="p-3 sm:p-4 space-y-2 pointer-events-auto">
          {/* Progress Timeline Slider */}
          <div className="relative w-full h-2 group/slider cursor-pointer flex items-center">
            {/* Background Track */}
            <div className="absolute inset-0 h-1 my-auto rounded-full bg-white/30" />
            {/* Buffered Track */}
            <div
              className="absolute h-1 my-auto rounded-full bg-white/40 transition-all"
              style={{ width: `${bufferedPercent}%` }}
            />
            {/* Played Track */}
            <div
              className="absolute h-1 my-auto rounded-full bg-gradient-to-r from-red-600 to-amber-500"
              style={{ width: `${progressPercent}%` }}
            />
            {/* Scrub Thumb */}
            <div
              className="absolute w-3.5 h-3.5 -ml-1.5 rounded-full bg-white shadow-md transform transition-transform group-hover/slider:scale-125"
              style={{ left: `${progressPercent}%` }}
            />
            {/* Hidden Input Range */}
            <input
              type="range"
              min={0}
              max={maxPlayableTime || 100}
              step={0.1}
              value={currentTime}
              onChange={handleSeekChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between text-white text-sm">
            {/* Left Controls */}
            <div className="flex items-center gap-3">
              {/* Play / Pause */}
              <button
                type="button"
                onClick={togglePlay}
                className="w-8 h-8 flex items-center justify-center hover:text-amber-400 transition"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <span className="text-lg">⏸</span>
                ) : (
                  <span className="text-lg">▶</span>
                )}
              </button>

              {/* Seek -10s */}
              <button
                type="button"
                onClick={() => seekRelative(-10)}
                className="w-8 h-8 flex items-center justify-center hover:text-amber-400 transition text-xs font-bold"
                title="Rewind 10 seconds"
              >
                ↺10
              </button>

              {/* Seek +10s */}
              <button
                type="button"
                onClick={() => seekRelative(10)}
                className="w-8 h-8 flex items-center justify-center hover:text-amber-400 transition text-xs font-bold"
                title="Forward 10 seconds"
              >
                10↻
              </button>

              {/* Volume Slider & Mute Toggle */}
              <div className="flex items-center gap-2 group/vol">
                <button
                  type="button"
                  onClick={toggleMute}
                  className="w-8 h-8 flex items-center justify-center hover:text-amber-400 transition"
                  aria-label="Toggle mute"
                >
                  {isMuted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊'}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="hidden sm:block w-20 h-1 accent-amber-400 rounded-lg cursor-pointer"
                />
              </div>

              {/* Time display */}
              <div className="text-xs font-mono text-neutral-300">
                <span>{formatTime(currentTime)}</span>
                <span className="mx-1 text-neutral-500">/</span>
                <span>{formatTime(previewCap || duration)}</span>
                {previewCap && (
                  <span className="ml-1 text-[10px] text-amber-400 font-sans font-bold">
                    (Preview)
                  </span>
                )}
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Speed Selector Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowSpeedMenu((prev) => !prev)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold tracking-wide transition flex items-center gap-1"
                >
                  <span>{speed}x</span>
                </button>

                {showSpeedMenu && (
                  <div className="absolute bottom-9 right-0 py-1 w-24 bg-neutral-900 border border-neutral-700 rounded-xl shadow-2xl overflow-hidden z-40">
                    <div className="px-3 py-1 text-[10px] uppercase font-bold text-neutral-400">
                      Speed
                    </div>
                    {SPEED_OPTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => changeSpeed(s)}
                        className={`w-full px-3 py-1.5 text-xs text-left transition flex items-center justify-between ${
                          speed === s
                            ? 'bg-amber-400/20 text-amber-300 font-bold'
                            : 'text-neutral-200 hover:bg-neutral-800'
                        }`}
                      >
                        <span>{s}x</span>
                        {speed === s && <span className="text-[10px]">✓</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Picture-in-Picture Toggle — desktop only */}
              {isPiPAvailable && (
                <button
                  type="button"
                  onClick={togglePiP}
                  className="hidden sm:flex w-8 h-8 items-center justify-center hover:text-amber-400 transition"
                  title="Picture in Picture"
                >
                  <span className="text-base">🗔</span>
                </button>
              )}

              {/* Fullscreen Toggle — always visible, mobile thumb-friendly size */}
              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-10 h-10 min-w-[40px] flex items-center justify-center hover:text-amber-400 transition rounded-lg hover:bg-white/10 active:scale-90"
                aria-label={isFullscreen || isCssFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                title={isFullscreen || isCssFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              >
                {isFullscreen || isCssFullscreen ? (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                    <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/>
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                    <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
