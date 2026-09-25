import React, { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../services/api';

interface CustomPlayerProps {
  videoId?: string;
  src: string;
  poster?: string;
  title?: string;
  isVipOnly?: boolean;
  isLocked?: boolean;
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
  onPlay,
  onOpenVipModal,
}: CustomPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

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
  const [isPiPAvailable, setIsPiPAvailable] = useState(false);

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
    setCurrentTime(videoRef.current.currentTime);

    if (videoRef.current.buffered.length > 0) {
      const buffEnd = videoRef.current.buffered.end(videoRef.current.buffered.length - 1);
      setBuffered(buffEnd);
    }
  };

  const handleLoadedMetadata = () => {
    if (!videoRef.current) return;
    setDuration(videoRef.current.duration);
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play();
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
    const target = Math.max(0, Math.min(duration, videoRef.current.currentTime + delta));
    videoRef.current.currentTime = target;
    setCurrentTime(target);
    resetControlsTimeout();
  };

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    if (!videoRef.current) return;
    videoRef.current.currentTime = val;
    setCurrentTime(val);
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
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      /* Fullscreen error */
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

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

  // VIP Locked Screen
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
            👑
          </div>
          <div>
            <div className="inline-block px-3 py-1 rounded-full text-xs font-black tracking-wide uppercase bg-gradient-to-r from-amber-400 to-yellow-400 text-black mb-2 shadow">
              👑 VIP Exclusive Video
            </div>
            <h3 className="text-xl font-bold text-white line-clamp-1">{title || 'VIP Premium Content'}</h3>
            <p className="text-xs text-amber-200/90 font-medium mt-1 leading-relaxed">
              វីដេអូនេះសម្រាប់តែសមាជិក VIP ប៉ុណ្ណោះ!
            </p>
            <p className="text-xs text-neutral-300 mt-0.5 leading-relaxed">
              សូមដំឡើងគណនី VIP ដើម្បីទស្សនាវីដេអូកម្រិតច្បាស់ 1080p និងដោនឡូតបានដោយសេរី។
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVipModal}
            className="w-full py-3.5 px-6 rounded-xl font-bold text-black bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-400 active:scale-[0.98] transition shadow-lg shadow-amber-500/40 flex items-center justify-center gap-2"
          >
            <span>👑 Upgrade VIP with ABA KHQR / ដំឡើង VIP</span>
            <span className="text-sm font-black">→</span>
          </button>
        </div>
      </div>
    );
  }

  const progressPercent = duration ? (currentTime / duration) * 100 : 0;
  const bufferedPercent = duration ? (buffered / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={resetControlsTimeout}
      onMouseEnter={() => setShowControls(true)}
      className="relative aspect-video w-full rounded-2xl bg-black overflow-hidden group select-none shadow-2xl"
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onPlay={() => {
          setIsPlaying(true);
          onPlay?.();
        }}
        onPause={() => setIsPlaying(false)}
        className="w-full h-full object-contain cursor-pointer"
        onClick={togglePlay}
      />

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
        <div className="p-4 flex items-center justify-between text-white drop-shadow">
          <div className="text-sm font-semibold truncate max-w-[70%]">{title}</div>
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
              max={duration || 100}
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
                <span>{formatTime(duration)}</span>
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

              {/* Fullscreen Toggle — always visible, SVG icon */}
              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-9 h-9 flex items-center justify-center hover:text-amber-400 transition rounded-lg hover:bg-white/10 active:scale-95"
                aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              >
                {isFullscreen ? (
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
