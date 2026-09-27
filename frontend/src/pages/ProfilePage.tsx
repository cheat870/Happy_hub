import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar } from '../components/Avatar';
import { PagedVideoGrid } from '../components/PagedVideoGrid';
import { EmptyState, Spinner } from '../components/ui';
import { isOwnerSocheat } from '../components/ProtectedRoute';
import { getVipRemainingTime } from '../utils/format';
import type { ProfileUser } from '../types';

interface ProfileResponse {
  user: ProfileUser;
  items?: unknown[];
  pagination?: unknown;
}

export function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user: me } = useAuth();
  const { toast } = useToast();

  const [user, setUser] = useState<ProfileUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setUser(null);
    api
      .get<ProfileResponse>(`/users/${encodeURIComponent(username ?? '')}`)
      .then((res) => {
        if (cancelled) return;
        setUser(res.data.user);
        setIsFollowing(res.data.user.isFollowing ?? false);
      })
      .catch((err) => {
        if (!cancelled) setError(errMessage(err, 'Failed to load profile.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [username]);

  const toggleFollow = async () => {
    if (!user || followBusy) return;
    if (!me) {
      toast('Sign in to follow creators.', 'info');
      return;
    }
    setFollowBusy(true);
    const wasFollowing = isFollowing;
    setIsFollowing(!wasFollowing);
    try {
      if (wasFollowing) {
        await api.delete(`/users/${user.id}/follow`);
      } else {
        await api.post(`/users/${user.id}/follow`);
      }
    } catch (err) {
      setIsFollowing(wasFollowing);
      toast(errMessage(err, 'Something went wrong.'), 'error');
    } finally {
      setFollowBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (error || !user) {
    return (
      <EmptyState
        title={error === 'User not found' ? 'User not found' : 'Failed to load profile'}
        message={
          error === 'User not found'
            ? 'This channel does not exist or was removed.'
            : (error ?? 'Please try again.')
        }
      />
    );
  }

  const isOwner = me?.id === user.id;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-28 md:pb-10">
      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="h-24 bg-gradient-to-r from-brand-600 via-brand-500 to-fuchsia-500 sm:h-32" />
        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-10 flex flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-4">
              <div className="rounded-full ring-4 ring-white dark:ring-zinc-900">
                <Avatar name={user.name || user.username} url={user.avatarUrl} size={80} />
              </div>
              <div className="min-w-0 pb-1">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-xl font-bold text-zinc-900 dark:text-zinc-50">
                    {user.name || user.username}
                  </h1>
                  {user.role === 'ADMIN' ? (
                    <span className="rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-rose-400 shadow-sm">
                      👑 Admin
                    </span>
                  ) : user.isVip ? (
                    <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-amber-500 shadow-sm flex items-center gap-1">
                      👑 VIP
                      {user.vipExpiresAt && (
                        <span className="text-[10px] font-bold text-amber-400">
                          • {getVipRemainingTime(user.vipExpiresAt).badgeText}
                        </span>
                      )}
                    </span>
                  ) : null}
                </div>
                <p className="truncate text-sm text-zinc-500 dark:text-zinc-400">@{user.username}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 pb-1">
              {isOwner ? (
                <>
                  {isOwnerSocheat(me) && user.role !== 'ADMIN' && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.post('/auth/upgrade-admin');
                          if (res.data?.token) localStorage.setItem('vh_token', res.data.token);
                          toast('Account upgraded to ADMIN! 👑', 'success');
                          window.location.reload();
                        } catch {
                          toast('Failed to upgrade account', 'error');
                        }
                      }}
                      className="flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-sm font-semibold text-amber-400 hover:bg-amber-500/25"
                      title="Upgrade account to ADMIN role"
                    >
                      👑 Upgrade to Admin
                    </button>
                  )}
                  {isOwnerSocheat(me) && (
                    <Link
                      to="/dashboard"
                      className="flex items-center gap-1.5 rounded-lg border border-red-300/40 bg-red-600/10 px-3.5 py-2 text-sm font-semibold text-red-400 hover:bg-red-600/20"
                      title="Manage and delete videos"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span>Manage / Delete</span>
                    </Link>
                  )}
                  <Link
                    to="/library"
                    className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-100 px-3.5 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    title="View Favorites & Watch History"
                  >
                    <span>📚 Library</span>
                  </Link>
                  <Link
                    to="/settings"
                    className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    Edit Profile
                  </Link>
                </>
              ) : (
                <button
                  type="button"
                  onClick={toggleFollow}
                  disabled={followBusy}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                    isFollowing
                      ? 'bg-zinc-200 text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600'
                      : 'bg-brand-600 text-white hover:bg-brand-700'
                  }`}
                >
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
          </div>

          {user.bio && (
            <p className="mt-4 whitespace-pre-line text-sm text-zinc-700 dark:text-zinc-300">
              {user.bio}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-zinc-600 dark:text-zinc-300">
            <span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-50">{user.videoCount}</span>{' '}
              videos
            </span>
            <span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-50">{user.followersCount}</span>{' '}
              followers
            </span>
            <span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-50">{user.followingCount}</span>{' '}
              following
            </span>
            <span className="text-zinc-400 dark:text-zinc-500">
              Joined {new Date(user.createdAt).toLocaleDateString()}
            </span>
          </div>

          {/* VIP Membership Status Card */}
          {user.isVip && (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-transparent p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-2xl animate-pulse">👑</span>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-amber-600 dark:text-amber-400 text-sm">
                      {user.role === 'ADMIN' ? '👑 Admin VIP Status' : 'គណនី VIP សកម្ម (Active VIP)'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 font-extrabold">
                      {user.role === 'ADMIN' ? 'Permanent' : getVipRemainingTime(user.vipExpiresAt).badgeText}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5">
                    {user.role === 'ADMIN'
                      ? 'សិទ្ធិ VIP គ្មានដែនកំណត់ (Permanent Unlimited VIP)'
                      : `⏳ ${getVipRemainingTime(user.vipExpiresAt).detailedText} • ផុតកំណត់: ${getVipRemainingTime(user.vipExpiresAt).formattedDate}`}
                  </p>
                </div>
              </div>
              <Link
                to="/pornhub"
                className="self-start sm:self-auto shrink-0 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-400 px-3 py-1.5 text-xs font-bold text-black shadow hover:scale-105 active:scale-95 transition"
              >
                Watch VIP Content &rarr;
              </Link>
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Videos</h2>
        {isOwner && isOwnerSocheat(me) && (
          <Link
            to="/dashboard"
            className="flex items-center gap-1 text-xs font-semibold text-red-400 hover:text-red-300 hover:underline"
          >
            <span>Manage all in Studio &rarr;</span>
          </Link>
        )}
      </div>
      <PagedVideoGrid
        path={`/users/${encodeURIComponent(user.username)}`}
        forceCanDelete={me?.role === 'ADMIN'}
        emptyTitle={isOwner ? 'You have not uploaded any videos yet' : 'No videos yet'}
        emptyMessage={
          isOwner
            ? 'Share your first video with the community.'
            : `${user.name || user.username} has not uploaded any public videos.`
        }
      />
      {isOwner && (
        <div className="mt-6 flex items-center gap-3">
          {me?.role === 'ADMIN' && (
            <Link
              to="/upload"
              className="inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Upload video
            </Link>
          )}
          {isOwnerSocheat(me) && (
            <Link
              to="/dashboard"
              className="inline-block rounded-lg border border-red-300/40 bg-red-600/10 px-4 py-2 text-sm font-semibold text-red-400 hover:bg-red-600/20"
            >
              Manage / Delete Videos
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
