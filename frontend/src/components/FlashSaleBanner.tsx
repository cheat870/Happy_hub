import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

interface FlashSaleBannerProps {
  onOpenVipModal: () => void;
}

export function FlashSaleBanner({ onOpenVipModal }: FlashSaleBannerProps) {
  const { user, isVip } = useAuth();
  const [closed, setClosed] = useState(() => {
    return sessionStorage.getItem('hh_flash_sale_dismissed') === 'true';
  });

  // Rolling 24-hour flash sale countdown
  const [timeLeft, setTimeLeft] = useState<{ hours: number; minutes: number; seconds: number }>({
    hours: 2,
    minutes: 45,
    seconds: 30,
  });

  useEffect(() => {
    // Generate or retrieve persistent end time for the flash sale (expires in 2h 45m)
    const storageKey = 'hh_flash_sale_target';
    let target = parseInt(localStorage.getItem(storageKey) || '0', 10);
    const now = Date.now();

    if (!target || target < now) {
      // Set to 2 hours 45 mins from now
      target = now + 2 * 60 * 60 * 1000 + 45 * 60 * 1000;
      localStorage.setItem(storageKey, String(target));
    }

    const updateTimer = () => {
      const remaining = Math.max(0, target - Date.now());
      if (remaining <= 0) {
        // Reset a new flash sale target
        const newTarget = Date.now() + 2 * 60 * 60 * 1000 + 45 * 60 * 1000;
        localStorage.setItem(storageKey, String(newTarget));
        return;
      }
      const totalSeconds = Math.floor(remaining / 1000);
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      setTimeLeft({ hours, minutes, seconds });
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, []);

  const isAdmin = user?.role === 'ADMIN';

  // Do not hide for VIP users (VIP users can extend their plan for $1)
  // Admin should always see it so they can verify the promotion
  if (closed && !isAdmin) return null;

  const pad = (n: number) => String(n).padStart(2, '0');

  const handleDismiss = () => {
    setClosed(true);
    sessionStorage.setItem('hh_flash_sale_dismissed', 'true');
  };

  return (
    <div className="relative z-40 bg-gradient-to-r from-rose-600 via-amber-600 to-red-600 text-white shadow-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-3 py-2 text-xs sm:px-6 sm:py-2.5">
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-sm animate-bounce shrink-0">
            ⚡
          </span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 truncate">
            <span className="font-extrabold uppercase tracking-wide bg-black/30 px-1.5 py-0.5 rounded text-[10px] text-amber-300">
              Flash Sale
            </span>
            <span className="font-bold text-white truncate">
              ប្រូម៉ូសិនចុងសប្ដាហ៍ VIP: $1 = 20 ថ្ងៃ (ថែម 5 ថ្ងៃឥតគិតថ្លៃ!)
            </span>
            <span className="hidden sm:inline text-amber-200 font-medium">•</span>
            <span className="text-amber-100 font-mono font-bold flex items-center gap-1">
              <span>⏳ សល់ពេល:</span>
              <span className="rounded bg-black/40 px-1.5 py-0.5 text-amber-300 font-black">
                {pad(timeLeft.hours)}:{pad(timeLeft.minutes)}:{pad(timeLeft.seconds)}
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-2">
          <button
            type="button"
            onClick={onOpenVipModal}
            className="rounded-lg bg-white px-3 py-1 text-xs font-black text-rose-600 shadow-sm transition hover:bg-amber-100 active:scale-95 whitespace-nowrap"
          >
            {isVip ? '👑 បន្ត VIP ត្រឹម $1' : '👑 ដំឡើងឥឡូវ ($1)'}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close promotion banner"
            className="rounded-md p-1 text-white/70 hover:bg-white/10 hover:text-white transition"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
