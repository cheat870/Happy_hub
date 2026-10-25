import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { Avatar } from './Avatar';
import { VipModal } from './VipModal';
import { isOwnerSocheat } from './ProtectedRoute';
import { getVipRemainingTime } from '../utils/format';
import type { VipPlanKey } from '../types';

function useUnreadCount(enabled: boolean) {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const load = () =>
      api
        .get('/notifications', { params: { limit: 1 } })
        .then((res) => !cancelled && setUnread(res.data.unreadCount))
        .catch(() => undefined);
    load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled]);
  return unread;
}

const TRENDING_TAGS = [
  { label: '🇰🇭 Khmer', q: 'khmer' },
  { label: '🇯🇵 JAV HD', q: 'jav' },
  { label: '🇹🇭 Thai', q: 'thai' },
  { label: '🎥 Amateur', q: 'amateur' },
  { label: '🌸 Asian', q: 'asian' },
  { label: '🎭 Cosplay', q: 'cosplay' },
  { label: '⚡ 1080p', q: '1080p' },
  { label: '👠 MILF', q: 'milf' },
];

function SearchBar() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('hh_recent_searches');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const doSearch = (keyword: string) => {
    const trimmed = keyword.trim();
    if (!trimmed) return;
    try {
      const updated = [trimmed, ...history.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, 8);
      localStorage.setItem('hh_recent_searches', JSON.stringify(updated));
      setHistory(updated);
    } catch {
      // ignore
    }
    setOpen(false);
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    doSearch(q);
  };

  const clearHistory = (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      localStorage.removeItem('hh_recent_searches');
      setHistory([]);
    } catch {
      // ignore
    }
  };

  return (
    <div ref={containerRef} className="relative hidden flex-1 items-center justify-center sm:flex">
      <form onSubmit={submit} className="flex w-full max-w-xl">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setOpen(true)}
          placeholder="Search videos, creators, tags…"
          className="w-full rounded-l-full border border-zinc-300 bg-transparent px-4 py-2 text-sm outline-none focus:border-brand-500 dark:border-zinc-700"
        />
        <button
          type="submit"
          aria-label="Search"
          className="rounded-r-full border border-l-0 border-zinc-300 bg-zinc-100 px-4 hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        </button>
      </form>

      {/* Auto-Suggestion & Trending Tags Dropdown */}
      {open && (
        <div className="absolute top-full left-1/2 -translate-x-1/2 z-50 mt-1.5 w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 animate-in fade-in duration-150">
          {/* Trending Searches */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
              <span>⚡</span>
              <span>ពាក្យគន្លឹះពេញនិយម (Trending Searches)</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TRENDING_TAGS.map((tag) => (
                <button
                  key={tag.q}
                  type="button"
                  onClick={() => {
                    setQ(tag.q);
                    doSearch(tag.q);
                  }}
                  className="rounded-lg bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-amber-100 hover:text-amber-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-amber-950/60 dark:hover:text-amber-300 transition active:scale-95"
                >
                  {tag.label}
                </button>
              ))}
            </div>
          </div>

          {/* Recent Searches */}
          {history.length > 0 && (
            <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800/80">
              <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 mb-2">
                <span className="font-semibold flex items-center gap-1">
                  <span>🕒</span>
                  <span>ការស្វែងរកថ្មីៗ (Recent Searches)</span>
                </span>
                <button
                  type="button"
                  onClick={clearHistory}
                  className="text-[11px] font-medium text-red-500 hover:underline"
                >
                  សម្អាត (Clear)
                </button>
              </div>
              <div className="space-y-1">
                {history.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setQ(item);
                      doSearch(item);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800 text-left transition"
                  >
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                    <span className="truncate">{item}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function UserMenu({ onOpenVipModal }: { onOpenVipModal: () => void }) {
  const { user, isVip, setUser, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const handleUpgradeToAdmin = async () => {
    setUpgrading(true);
    try {
      const res = await api.post('/auth/upgrade-admin');
      if (res.data?.user) {
        setUser(res.data.user);
      }
      if (res.data?.token) {
        localStorage.setItem('vh_token', res.data.token);
      }
      toast('Account upgraded to ADMIN successfully! 👑', 'success');
      setOpen(false);
    } catch (err) {
      toast('Failed to upgrade account', 'error');
    } finally {
      setUpgrading(false);
    }
  };

  if (!user) return null;
  const vipCountdown = getVipRemainingTime(user.vipExpiresAt);

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-label="Account menu" className="relative">
        <Avatar name={user.name} url={user.avatarUrl} size={36} />
        {user.role === 'ADMIN' ? (
          <span
            className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[9px] text-white shadow"
            title="Admin"
          >
            👑
          </span>
        ) : isVip ? (
          <span
            className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[9px] text-black shadow font-bold"
            title={`VIP Member (${vipCountdown.badgeText})`}
          >
            👑
          </span>
        ) : null}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
          <div className="border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold flex items-center gap-1">
                <span>{user.name}</span>
                {isVip && <span className="text-amber-500 text-xs">👑</span>}
              </p>
              {user.role === 'ADMIN' ? (
                <span className="rounded-full border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-400">
                  👑 Admin
                </span>
              ) : isVip ? (
                <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-500">
                  👑 VIP
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenVipModal();
                  }}
                  className="rounded bg-gradient-to-r from-amber-500 to-yellow-400 px-2 py-0.5 text-[10px] font-bold text-black transition hover:scale-105 active:scale-95 shadow"
                  title="Upgrade to VIP"
                >
                  Get VIP 👑
                </button>
              )}
            </div>
            <p className="truncate text-xs text-zinc-500">@{user.username}</p>

            {/* Live VIP Countdown Card inside Profile Dropdown */}
            {isVip && (
              <div className="mt-2.5 rounded-lg border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-yellow-500/10 to-transparent p-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-amber-500 dark:text-amber-400">
                  <span className="flex items-center gap-1">
                    <span>👑</span> VIP Active
                  </span>
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-amber-400">
                    {user.role === 'ADMIN' ? 'Admin' : vipCountdown.badgeText}
                  </span>
                </div>
                <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-200">
                  {user.role === 'ADMIN' ? '👑 Admin VIP គ្មានដែនកំណត់' : `⏳ ${vipCountdown.detailedText}`}
                </p>
                {user.role !== 'ADMIN' && user.vipExpiresAt && (
                  <p className="mt-0.5 text-[10px] text-zinc-400 dark:text-zinc-500">
                    ផុតកំណត់: {vipCountdown.formattedDate}
                  </p>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenVipModal();
            }}
            className="flex w-full items-center justify-between px-4 py-2 text-left text-sm font-bold text-amber-500 hover:bg-amber-500/10 dark:text-amber-400"
          >
            <span className="flex items-center gap-1.5">
              <span>👑</span> VIP Club (KHQR)
            </span>
            <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400">
              {isVip ? (user.role === 'ADMIN' ? 'Active' : vipCountdown.badgeText) : 'Upgrade'}
            </span>
          </button>

          {[
            { to: `/profile/${user.username}`, label: '👤 Your channel' },
            { to: '/library', label: '📚 Library (Favorites & History)' },
            ...(user.role === 'ADMIN' ? [{ to: '/upload', label: '⚡ Upload Video (Batch & Single)' }] : []),
            ...(isOwnerSocheat(user) ? [{ to: '/dashboard', label: '📊 Creator Dashboard' }] : []),
            { to: '/settings', label: '⚙️ Settings' },
            ...(user.role === 'ADMIN' ? [{ to: '/admin', label: '👑 Admin panel' }] : []),
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className="block px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {item.label}
            </Link>
          ))}
          <a
            href="https://t.me/happyhub_vip_bot"
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpen(false)}
            className="flex items-center justify-between px-4 py-2 text-sm font-medium text-sky-600 hover:bg-zinc-100 dark:text-sky-400 dark:hover:bg-zinc-800"
          >
            <span>🤖 Telegram VIP Bot</span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-500 dark:text-sky-400">
              Open
            </span>
          </a>
          {isOwnerSocheat(user) && user.role !== 'ADMIN' && (
            <button
              type="button"
              onClick={handleUpgradeToAdmin}
              disabled={upgrading}
              className="block w-full px-4 py-2 text-left text-sm font-semibold text-rose-500 hover:bg-rose-500/10 dark:text-rose-400"
            >
              👑 {upgrading ? 'Upgrading to Admin...' : 'Upgrade to Admin'}
            </button>
          )}
          <div className="my-1 border-t border-zinc-200 dark:border-zinc-700" />
          <button
            onClick={async () => {
              await logout();
              setOpen(false);
              navigate('/');
            }}
            className="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-zinc-100 dark:text-red-400 dark:hover:bg-zinc-800"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9.5z' },
  { to: '/shorts', label: 'Shorts', badge: 'NEW', icon: 'M13 10V3L4 14h7v7l9-11h-7z' },
  { to: '/explore', label: 'Explore', icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm5 10H7v-2l2-2V9l4-3 4 3v4l2 2v2z' },
  { to: '/library', label: 'Library', icon: 'M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-3.5L5 21V5z' },
  { to: '/pornhub', label: 'Pornhub', badge: '👑 VIP', icon: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z' },
  { to: '/xnxx', label: 'XNXX', badge: '👑 VIP', icon: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  { to: '/upload', label: 'Upload', icon: 'M12 5v10m0-10 4 4m-4-4-4 4M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2' },
  { to: '/notifications', label: 'Alerts', icon: 'M12 3a6 6 0 0 0-6 6v3l-1.5 3h15L18 12V9a6 6 0 0 0-6-6zm-2 15a2 2 0 0 0 4 0' },
];

function navClass({ isActive }: { isActive: boolean }) {
  return `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive
      ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/50 dark:text-brand-300'
      : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
  }`;
}

function SideNav({ className, onOpenVipModal }: { className?: string; onOpenVipModal: () => void }) {
  const { user, isVip } = useAuth();
  const visibleNavItems = NAV_ITEMS.filter((item) => item.to !== '/upload' || user?.role === 'ADMIN');
  return (
    <nav className={`flex flex-col gap-1 ${className}`}>
      {visibleNavItems.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.to === '/'} className={navClass}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d={item.icon} strokeLinejoin="round" />
          </svg>
          {item.label}
          {item.badge && (
            <span
              className={`ml-auto rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider ${
                item.to === '/xnxx'
                  ? 'bg-gradient-to-r from-rose-500 to-red-600 text-white shadow-sm font-extrabold'
                  : item.badge.includes('VIP')
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-400 text-black shadow-sm font-extrabold'
                  : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
              }`}
            >
              {item.badge}
            </span>
          )}
        </NavLink>
      ))}

      {/* VIP Club Sidebar CTA */}
      <button
        type="button"
        onClick={onOpenVipModal}
        className="mt-2 flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-bold bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-transparent border border-amber-500/30 text-amber-500 dark:text-amber-400 hover:from-amber-500/25 transition text-left"
      >
        <span className="text-base">👑</span>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold leading-tight flex items-center justify-between">
            <span>VIP Club</span>
            {isVip && (
              <span className="text-[9px] text-amber-400 font-black uppercase px-1 py-0.5 rounded bg-amber-500/20">
                {user?.role === 'ADMIN' ? 'Admin' : getVipRemainingTime(user?.vipExpiresAt).badgeText}
              </span>
            )}
          </div>
          <div className="text-[10px] opacity-75 font-normal truncate">
            {user?.role !== 'ADMIN' && isVip && user?.vipExpiresAt
              ? getVipRemainingTime(user.vipExpiresAt).detailedText
              : '1080p Downloads & VIP'}
          </div>
        </div>
      </button>

      {/* Popular Categories Menu */}
      <div className="my-2 border-t border-zinc-200 dark:border-zinc-800 pt-2">
        <p className="px-3 pb-1.5 text-[11px] font-black uppercase tracking-wider text-zinc-400 dark:text-zinc-500 flex items-center gap-1">
          <span>🔥</span> Categories & Tags
        </p>
        <div className="grid grid-cols-2 gap-1 px-1">
          {[
            { to: '/search?q=khmer', label: '🇰🇭 Khmer' },
            { to: '/search?q=jav', label: '🇯🇵 JAV HD' },
            { to: '/search?q=thai', label: '🇹🇭 Thai' },
            { to: '/search?q=asian', label: '🌸 Asian' },
            { to: '/search?q=cosplay', label: '🎭 Cosplay' },
            { to: '/search?q=1080p', label: '⚡ 1080p HD' },
            { to: '/search?q=milf', label: '👠 MILF' },
            { to: '/search?q=amateur', label: '🎥 Amateur' },
          ].map((cat) => (
            <Link
              key={cat.to}
              to={cat.to}
              className="flex items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-brand-50 hover:text-brand-600 dark:text-zinc-400 dark:hover:bg-brand-950/40 dark:hover:text-brand-300 transition"
            >
              {cat.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Admin Quick Tools */}
      {user?.role === 'ADMIN' && (
        <div className="my-2 border-t border-zinc-200 dark:border-zinc-800 pt-2">
          <p className="px-3 pb-1.5 text-[11px] font-black uppercase tracking-wider text-rose-500/80 flex items-center gap-1">
            <span>👑</span> Admin Tools
          </p>
          <div className="space-y-0.5">
            <NavLink to="/upload" className={navClass}>
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-rose-500" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M12 5v10m0-10 4 4m-4-4-4 4M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" strokeLinejoin="round" />
              </svg>
              <span>Batch Upload</span>
              <span className="ml-auto rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-black text-rose-400">
                MULTI
              </span>
            </NavLink>
            <NavLink to="/admin" className={navClass}>
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-amber-500" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" strokeLinejoin="round" />
              </svg>
              <span>Admin Panel</span>
            </NavLink>
            <a
              href="https://t.me/happyhub_vip_bot"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sky-500 hover:bg-sky-50 dark:hover:bg-sky-950/40 transition"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z" />
              </svg>
              <span>Telegram VIP Bot</span>
              <span className="ml-auto rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-black text-sky-400">
                BOT
              </span>
            </a>
          </div>
        </div>
      )}

      {user ? (
        <NavLink to={`/profile/${user.username}`} className={navClass}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
          </svg>
          Profile
        </NavLink>
      ) : (
        <NavLink to="/login" className={navClass}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M15 3h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3" />
          </svg>
          Sign in
        </NavLink>
      )}
    </nav>
  );
}

function BottomNav() {
  const { user } = useAuth();
  const unread = useUnreadCount(Boolean(user));
  const visibleNavItems = NAV_ITEMS.filter((item) => item.to !== '/upload' || user?.role === 'ADMIN');
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 flex border-t border-pink-200 bg-pink-50/95 backdrop-blur dark:border-pink-900 dark:bg-pink-950/95 sm:hidden">
      {visibleNavItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) =>
            `relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] ${
              isActive ? 'text-brand-600 dark:text-brand-400' : 'text-zinc-500'
            }`
          }
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d={item.icon} strokeLinejoin="round" />
          </svg>
          {item.label}
          {item.badge?.includes('VIP') && (
            <span
              className={`absolute top-1 right-2 rounded px-1 text-[8px] font-black leading-tight shadow-sm ${
                item.to === '/xnxx'
                  ? 'bg-gradient-to-r from-rose-500 to-red-600 text-white'
                  : 'bg-gradient-to-r from-amber-400 to-yellow-400 text-black'
              }`}
            >
              VIP
            </span>
          )}
          {item.to === '/notifications' && unread > 0 && (
            <span className="absolute right-1/2 top-0.5 h-2 w-2 translate-x-4 rounded-full bg-red-500" />
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppLayout(): ReactNode {
  const { user, isVip, refreshUser, logout } = useAuth();
  const { toast } = useToast();
  const { theme, toggle } = useTheme();
  const location = useLocation();
  const unread = useUnreadCount(Boolean(user));
  const [vipModalOpen, setVipModalOpen] = useState(false);
  const [vipModalPlan, setVipModalPlan] = useState<VipPlanKey>('PLAN_15D');
  const isAuthRoute = ['/login', '/register', '/forgot-password', '/reset-password'].includes(location.pathname);
  const isHomePage = location.pathname === '/';

  // Listen for open-vip-modal event from anywhere in the app
  useEffect(() => {
    const handleOpenVip = (e: Event) => {
      const customEvent = e as CustomEvent<{ plan?: VipPlanKey }>;
      if (customEvent.detail?.plan) {
        setVipModalPlan(customEvent.detail.plan);
      } else {
        setVipModalPlan('PLAN_15D');
      }
      setVipModalOpen(true);
    };
    window.addEventListener('open-vip-modal', handleOpenVip);
    return () => window.removeEventListener('open-vip-modal', handleOpenVip);
  }, []);

  // Background polling to catch live Admin VIP approval while browsing
  useEffect(() => {
    if (!user || user.isVip) return;
    const interval = setInterval(async () => {
      try {
        const res = await api.get<{ isVip: boolean }>('/vip/status');
        if (res.data?.isVip) {
          await refreshUser();
          toast('🎉 អបអរសាទរ! គណនីរបស់អ្នកត្រូវបាន Admin អនុម័តឡើង VIP ជោគជ័យ! 👑', 'success');
        }
      } catch {
        // silent
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [user, refreshUser, toast]);

  // Active user online heartbeat (sent every 60s)
  useEffect(() => {
    if (!user) return;
    api.post('/users/heartbeat').catch(() => undefined);
    const interval = setInterval(() => {
      api.post('/users/heartbeat').catch(() => undefined);
    }, 60000);
    return () => clearInterval(interval);
  }, [user]);

  if (isAuthRoute) {
    return <Outlet />;
  }

  return (
    <div className="min-h-screen bg-pink-50 dark:bg-pink-950">
      <header className="sticky top-0 z-40 border-b border-pink-200 bg-pink-50/95 backdrop-blur dark:border-pink-900 dark:bg-pink-950/95">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <img src="/play.svg" alt="" className="h-8 w-8 rounded-lg" />
            <span className="hidden text-lg font-bold tracking-tight md:inline">HappyHub</span>
          </Link>
          <SearchBar />
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {/* VIP Club Button with Live Countdown & Flash Sale Badge */}
            {(() => {
              const isAdmin = user?.role === 'ADMIN';
              const vipCountdown = isVip && !isAdmin ? getVipRemainingTime(user?.vipExpiresAt) : null;
              return (
                <button
                  type="button"
                  onClick={() => {
                    setVipModalPlan('PLAN_15D');
                    setVipModalOpen(true);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black shadow-md transition ${
                    isVip
                      ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-black hover:scale-105 active:scale-95 ring-2 ring-amber-400/40'
                      : 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-black hover:scale-105 active:scale-95'
                  }`}
                  title={isAdmin ? '👑 HappyHub Admin' : isVip ? `VIP Active: ${vipCountdown?.detailedText}` : 'HappyHub VIP Club'}
                >
                  <span>👑</span>
                  <span>VIP</span>
                  <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white animate-pulse">
                    ⚡ $1
                  </span>
                  {vipCountdown && (
                    <span className="rounded-full bg-black/20 px-1.5 py-0.5 text-[10px] font-black text-black">
                      {vipCountdown.badgeText}
                    </span>
                  )}
                </button>
              );
            })()}

            <button
              onClick={toggle}
              aria-label="Toggle theme"
              className="rounded-full p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {theme === 'dark' ? (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />
                </svg>
              )}
            </button>
            {user ? (
              <>
                {user.role === 'ADMIN' && (
                  <Link
                    to="/upload"
                    className="hidden items-center gap-1.5 rounded-full bg-zinc-100 px-3 py-1.5 text-sm font-medium hover:bg-zinc-200 sm:flex dark:bg-zinc-800 dark:hover:bg-zinc-700"
                  >
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 5v14m-7-7h14" />
                    </svg>
                    Upload
                  </Link>
                )}
                <Link to="/notifications" className="relative rounded-full p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Notifications">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 3a6 6 0 0 0-6 6v3l-1.5 3h15L18 12V9a6 6 0 0 0-6-6zm-2 15a2 2 0 0 0 4 0" />
                  </svg>
                  {unread > 0 && (
                    <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </Link>
                <UserMenu onOpenVipModal={() => setVipModalOpen(true)} />
              </>
            ) : (
              <Link
                to="/login"
                className="rounded-full bg-brand-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1600px]">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 overflow-y-auto p-3 sm:block">
          <SideNav
            onOpenVipModal={() => {
              setVipModalPlan('PLAN_15D');
              setVipModalOpen(true);
            }}
          />
        </aside>
        <main className="min-w-0 flex-1 px-4 pb-24 pt-4 sm:pb-10">
          <Outlet />
        </main>
      </div>

      <BottomNav />

      {/* Global VIP Upgrade Modal */}
      <VipModal isOpen={vipModalOpen} onClose={() => setVipModalOpen(false)} defaultPlan={vipModalPlan} />
    </div>
  );
}
