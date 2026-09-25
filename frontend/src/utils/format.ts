export function timeAgo(iso: string): string {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
  const years = Math.floor(months / 12);
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export function formatDuration(seconds: number | null): string {
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

export function formatBytes(bytes: number | null): string {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(value >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export interface VipCountdownInfo {
  isLifetime: boolean;
  isExpired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
  badgeText: string;
  detailedText: string;
  formattedDate: string;
}

export function getVipRemainingTime(vipExpiresAt?: string | null): VipCountdownInfo {
  if (!vipExpiresAt) {
    return {
      isLifetime: true,
      isExpired: false,
      days: 9999,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalSeconds: Infinity,
      badgeText: 'មួយជីវិត',
      detailedText: 'សមាជិក VIP មួយជីវិត (Lifetime VIP)',
      formattedDate: 'គ្មានថ្ងៃផុតកំណត់ (Lifetime)',
    };
  }

  const expireTime = new Date(vipExpiresAt).getTime();
  const diff = expireTime - Date.now();

  if (isNaN(expireTime) || diff <= 0) {
    return {
      isLifetime: false,
      isExpired: true,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalSeconds: 0,
      badgeText: 'ផុតកំណត់',
      detailedText: 'VIP បានផុតកំណត់ហើយ',
      formattedDate: new Date(expireTime).toLocaleDateString('km-KH'),
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  let badgeText = '';
  let detailedText = '';

  if (days > 0) {
    badgeText = `${days} ថ្ងៃ`;
    detailedText = `នៅសល់ ${days} ថ្ងៃ ${hours} ម៉ោង (${days}d ${hours}h)`;
  } else if (hours > 0) {
    badgeText = `${hours} ម៉ោង`;
    detailedText = `នៅសល់ ${hours} ម៉ោង ${minutes} នាទី (${hours}h ${minutes}m)`;
  } else {
    badgeText = `${minutes} នាទី`;
    detailedText = `នៅសល់ ${minutes} នាទី ${seconds} វិនាទី (${minutes}m ${seconds}s)`;
  }

  const formattedDate = new Date(expireTime).toLocaleDateString('km-KH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return {
    isLifetime: false,
    isExpired: false,
    days,
    hours,
    minutes,
    seconds,
    totalSeconds,
    badgeText,
    detailedText,
    formattedDate,
  };
}

export function formatWatchTime(totalSeconds: number = 0): {
  shortText: string;
  hours: number;
  minutes: number;
  detailedText: string;
} {
  if (!totalSeconds || totalSeconds <= 0) {
    return {
      shortText: '0 នាទី',
      hours: 0,
      minutes: 0,
      detailedText: 'មិនទាន់បានមើល (0 នាទី)',
    };
  }

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    const decHours = (totalSeconds / 3600).toFixed(1);
    return {
      shortText: `${decHours} ម៉ោង`,
      hours,
      minutes,
      detailedText: `${hours} ម៉ោង ${minutes} នាទី (${hours}h ${minutes}m)`,
    };
  }

  if (minutes > 0) {
    return {
      shortText: `${minutes} នាទី`,
      hours: 0,
      minutes,
      detailedText: `${minutes} នាទី (${minutes}m)`,
    };
  }

  return {
    shortText: `${seconds} វិនាទី`,
    hours: 0,
    minutes: 0,
    detailedText: `${seconds} វិនាទី (${seconds}s)`,
  };
}


