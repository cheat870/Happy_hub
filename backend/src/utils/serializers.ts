import type { User, Video } from '@prisma/client';

// Prisma returns BigInt for fileSize; JSON cannot serialize it natively.
if (typeof (BigInt.prototype as unknown as { toJSON?: unknown }).toJSON !== 'function') {
  (BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
    return Number(this);
  };
}

type UserRow = Pick<
  User,
  'id' | 'username' | 'name' | 'avatarUrl' | 'bio' | 'role' | 'createdAt'
> &
  Partial<Pick<User, 'email' | 'banned' | 'isVip' | 'vipExpiresAt'>>;

/** Strip secrets and internal fields before sending a user to the client. */
export function toSafeUser(user: UserRow, opts?: { includeEmail?: boolean }) {
  const isVipActive =
    user.role === 'ADMIN' ||
    (Boolean(user.isVip) && (!user.vipExpiresAt || new Date(user.vipExpiresAt) > new Date()));

  return {
    id: user.id,
    username: user.username,
    name: user.name,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    role: user.role,
    isVip: isVipActive,
    vipExpiresAt: user.vipExpiresAt ?? null,
    banned: Boolean(user.banned),
    createdAt: user.createdAt,
    ...(opts?.includeEmail && user.email !== undefined ? { email: user.email } : {}),
  };
}

type VideoRow = Video & {
  user?: (Partial<User> & { followersCount?: number; isFollowing?: boolean; isVip?: boolean }) | null;
  likedByMe?: boolean;
};

export function toSafeVideo(video: VideoRow) {
  const { user, likedByMe, ...rest } = video;
  return {
    ...rest,
    user: user
      ? {
          id: user.id,
          username: user.username,
          name: user.name,
          avatarUrl: user.avatarUrl,
          isVip: user.role === 'ADMIN' || Boolean(user.isVip),
          ...(user.bio ? { bio: user.bio } : {}),
          ...(user.followersCount !== undefined ? { followersCount: user.followersCount } : {}),
          ...(user.isFollowing !== undefined ? { isFollowing: user.isFollowing } : {}),
        }
      : undefined,
    likedByMe,
  };
}

export function parsePageParams(query: unknown): { page: number; limit: number; skip: number } {
  const q = (query ?? {}) as Record<string, string | undefined>;
  const page = Math.max(1, parseInt(q.page ?? '1', 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(q.limit ?? '12', 10) || 12));
  return { page, limit, skip: (page - 1) * limit };
}
