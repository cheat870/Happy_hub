import type { Request, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import type { Prisma, Visibility } from '@prisma/client';
import { DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { prisma } from '../config/prisma';
import { getR2Client, keyFromPublicUrl, r2Bucket } from '../config/r2';
import { isR2Configured } from '../config/env';
import { asyncHandler } from '../utils/asyncHandler';
import { toSafeVideo, parsePageParams } from '../utils/serializers';
import { ApiError } from '../middleware/error';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const VIDEO_INCLUDE = {
  user: {
    select: {
      id: true,
      username: true,
      name: true,
      avatarUrl: true,
      role: true,
      isVip: true,
      vipExpiresAt: true,
    },
  },
} satisfies Prisma.VideoInclude;

export function isUserVipActive(user?: { role?: string; isVip?: boolean; vipExpiresAt?: Date | null } | null): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  return Boolean(user.isVip) && (!user.vipExpiresAt || new Date(user.vipExpiresAt) > new Date());
}

/** Best-effort deletion of the media objects from R2; DB state is the source of truth. */
async function deleteVideoFiles(video: { storageKey: string; thumbnailUrl: string | null }): Promise<void> {
  if (!isR2Configured()) return;
  try {
    const keys: string[] = [];
    if (!video.storageKey.startsWith('pornhub:') && !video.storageKey.startsWith('http')) {
      keys.push(video.storageKey);
    }
    if (video.thumbnailUrl) {
      const thumbKey = keyFromPublicUrl(video.thumbnailUrl);
      if (thumbKey) keys.push(thumbKey);
    }
    if (keys.length === 0) return;
    const r2 = getR2Client();
    await Promise.all(
      keys.map((key) => r2.send(new DeleteObjectCommand({ Bucket: r2Bucket(), Key: key })))
    );
  } catch (err) {
    console.error('R2 cleanup failed (continuing with DB delete):', err);
  }
}

function canView(video: { visibility: Visibility; userId: string }, user?: Express.Request['user']) {
  if (video.visibility === 'PUBLIC') return true;
  if (user && (user.id === video.userId || user.role === 'ADMIN')) return true;
  return false;
}

export const listVideos = [
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePageParams(req.query);
    const q = req.query as Record<string, string | undefined>;
    const feed = q.feed ?? 'latest';
    const exclude = q.exclude;

    const where: Prisma.VideoWhereInput = { visibility: 'PUBLIC', status: 'READY' };
    if (q.userId) where.userId = q.userId;
    if (exclude) where.id = { not: exclude };
    if (q.tag) where.tags = { hasSome: [q.tag.toLowerCase()] };

    let orderBy: Prisma.VideoOrderByWithRelationInput[] = [{ createdAt: 'desc' }];
    if (feed === 'trending') orderBy = [{ views: 'desc' }, { likesCount: 'desc' }];
    if (feed === 'most-viewed') orderBy = [{ views: 'desc' }];
    if (feed === 'liked') orderBy = [{ likesCount: 'desc' }];
    if (feed === 'oldest') orderBy = [{ createdAt: 'asc' }];
    if (feed === 'following') {
      if (!req.user) throw new ApiError(401, 'Log in to see videos from people you follow');
      const follows = await prisma.follow.findMany({
        where: { followerId: req.user.id },
        select: { followingId: true },
      });
      const followingIds = follows.map((f) => f.followingId);
      where.userId = { in: followingIds.length ? followingIds : ['__none__'] };
    }

    const [videos, total] = await Promise.all([
      prisma.video.findMany({ where, orderBy, skip, take: limit, include: VIDEO_INCLUDE }),
      prisma.video.count({ where }),
    ]);

    let likedIds = new Set<string>();
    if (req.user && videos.length) {
      const likes = await prisma.videoLike.findMany({
        where: { userId: req.user.id, videoId: { in: videos.map((v) => v.id) } },
        select: { videoId: true },
      });
      likedIds = new Set(likes.map((l) => l.videoId));
    }

    const isVipUser = Boolean(
      req.user && (
        req.user.role === 'ADMIN' ||
        isUserVipActive(req.user)
      )
    );

    res.json({
      items: videos.map((v) => {
        const canAccess = Boolean(isVipUser || (req.user && req.user.id === v.userId));
        return {
          ...toSafeVideo({
            ...v,
            videoUrl: canAccess ? v.videoUrl : '',
            likedByMe: likedIds.has(v.id),
          }),
          isLocked: !canAccess,
          previewLimitSeconds: null,
          isVipOnly: true,
        };
      }),
      pagination: { page, limit, total, hasMore: skip + videos.length < total },
    });
  }),
];

export const listShorts = [
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePageParams(req.query);

    const [videos, total] = await Promise.all([
      prisma.video.findMany({
        where: {
          visibility: 'PUBLIC',
          status: 'READY',
        },
        orderBy: [
          { likesCount: 'desc' },
          { views: 'desc' },
          { createdAt: 'desc' },
        ],
        skip,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              username: true,
              name: true,
              avatarUrl: true,
              role: true,
              isVip: true,
              vipExpiresAt: true,
              _count: { select: { followers: true } },
            },
          },
        },
      }),
      prisma.video.count({
        where: { visibility: 'PUBLIC', status: 'READY' },
      }),
    ]);

    let likedIds = new Set<string>();
    let followingIds = new Set<string>();

    if (req.user && videos.length) {
      const [likes, follows] = await Promise.all([
        prisma.videoLike.findMany({
          where: { userId: req.user.id, videoId: { in: videos.map((v) => v.id) } },
          select: { videoId: true },
        }),
        prisma.follow.findMany({
          where: { followerId: req.user.id, followingId: { in: videos.map((v) => v.userId) } },
          select: { followingId: true },
        }),
      ]);
      likedIds = new Set(likes.map((l) => l.videoId));
      followingIds = new Set(follows.map((f) => f.followingId));
    }

    const isVipUser = Boolean(
      req.user && (
        req.user.role === 'ADMIN' ||
        isUserVipActive(req.user)
      )
    );

    res.json({
      items: videos.map((v) => {
        const canAccess = Boolean(isVipUser || (req.user && req.user.id === v.userId));
        return {
          ...toSafeVideo({
            ...v,
            videoUrl: canAccess ? v.videoUrl : '',
            likedByMe: likedIds.has(v.id),
            user: {
              id: v.user.id,
              username: v.user.username,
              name: v.user.name,
              avatarUrl: v.user.avatarUrl,
              isVip: v.user.role === 'ADMIN' || Boolean(v.user.isVip),
              followersCount: v.user._count?.followers ?? 0,
              isFollowing: followingIds.has(v.userId),
            },
          }),
          isLocked: !canAccess,
          isVipOnly: true,
        };
      }),
      pagination: { page, limit, total, hasMore: skip + videos.length < total },
    });
  }),
];

export const getVideo = [
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const video = await prisma.video.findUnique({
      where: { id: String(req.params.id) },
      include: {
        ...VIDEO_INCLUDE,
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            avatarUrl: true,
            bio: true,
            role: true,
            isVip: true,
            vipExpiresAt: true,
            _count: { select: { followers: true } },
          },
        },
      },
    });
    if (!video || !canView(video, req.user)) throw new ApiError(404, 'Video not found');

    let likedByMe = false;
    if (req.user) {
      const like = await prisma.videoLike.findUnique({
        where: { userId_videoId: { userId: req.user.id, videoId: video.id } },
      });
      likedByMe = Boolean(like);
    }
    let isFollowing = false;
    if (req.user && req.user.id !== video.userId) {
      const f = await prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: req.user.id, followingId: video.userId } },
      });
      isFollowing = Boolean(f);
    }

    const isVipUser = Boolean(
      req.user && (
        req.user.role === 'ADMIN' ||
        req.user.id === video.userId ||
        isUserVipActive(req.user)
      )
    );
    const isLocked = !isVipUser;

    const { user, ...rest } = video;
    res.json({
      video: {
        ...toSafeVideo({
          ...rest,
          videoUrl: isVipUser ? rest.videoUrl : '',
          likedByMe,
          user: {
            id: user.id,
            username: user.username,
            name: user.name,
            avatarUrl: user.avatarUrl,
            bio: user.bio,
            isVip: user.role === 'ADMIN' || Boolean(user.isVip),
            followersCount: user._count.followers,
            isFollowing,
          },
        }),
        isLocked,
        previewLimitSeconds: null,
        isVipOnly: true,
      },
    });
  }),
];

const updateVideoSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(100).optional(),
  description: z.string().max(5000).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE', 'UNLISTED']).optional(),
  thumbnailUrl: z.string().url().max(1000).nullable().optional(),
  isVipOnly: z.boolean().optional(),
});

export const updateVideo = [
  requireAuth,
  validateBody(updateVideoSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const video = await prisma.video.findUnique({ where: { id: String(req.params.id) } });
    if (!video) throw new ApiError(404, 'Video not found');
    if (video.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      throw new ApiError(403, 'You can only edit your own videos');
    }
    const { title, description, tags, visibility, thumbnailUrl, isVipOnly } = req.body as z.infer<
      typeof updateVideoSchema
    >;
    const data: Prisma.VideoUpdateInput = {};
    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description;
    if (tags !== undefined) data.tags = tags.map((t) => t.replace(/^#+/, '').toLowerCase());
    if (visibility !== undefined) data.visibility = visibility;
    if (isVipOnly !== undefined) data.isVipOnly = isVipOnly;
    if (thumbnailUrl !== undefined) {
      if (thumbnailUrl === null) {
        data.thumbnailUrl = null;
      } else {
        const key = keyFromPublicUrl(thumbnailUrl);
        if (!key || !key.startsWith(`thumbnails/${video.userId}/`)) {
          throw new ApiError(400, 'Thumbnail must be uploaded through the upload endpoint');
        }
        data.thumbnailUrl = thumbnailUrl;
      }
    }
    const updated = await prisma.video.update({ where: { id: video.id }, data });
    res.json({ video: toSafeVideo(updated) });
  }),
];

export const deleteVideo = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const video = await prisma.video.findUnique({ where: { id: String(req.params.id) } });
    if (!video) throw new ApiError(404, 'Video not found');
    if (req.user!.role !== 'ADMIN') {
      throw new ApiError(403, 'មានតែ Admin ប៉ុណ្ណោះដែលអាចលុបវីដេអូបាន (Only administrators can delete videos)');
    }
    await deleteVideoFiles(video);
    await prisma.video.delete({ where: { id: video.id } });
    res.json({ ok: true });
  }),
];

/** Admin-only helper reused by the admin controller. */
export async function removeVideoAsAdmin(videoId: string): Promise<void> {
  const video = await prisma.video.findUnique({ where: { id: videoId } });
  if (!video) throw new ApiError(404, 'Video not found');
  await deleteVideoFiles(video);
  await prisma.video.delete({ where: { id: video.id } });
}

const IP_HASH_SALT = crypto.randomBytes(16).toString('hex');

export const recordView = [
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const video = await prisma.video.findUnique({ where: { id: String(req.params.id) } });
    if (!video || !canView(video, req.user)) throw new ApiError(404, 'Video not found');

    let ipHash: string | null = null;
    if (!req.user) {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      ipHash = crypto.createHash('sha256').update(`${IP_HASH_SALT}:${ip}`).digest('hex');
      const already = await prisma.videoView.findFirst({ where: { videoId: video.id, ipHash } });
      if (already) return res.json({ views: video.views });
    }

    try {
      await prisma.videoView.create({
        data: { videoId: video.id, userId: req.user?.id ?? null, ipHash },
      });
      const updated = await prisma.video.update({
        where: { id: video.id },
        data: { views: { increment: 1 } },
      });
      return res.json({ views: updated.views });
    } catch (err: unknown) {
      // Unique constraint: this viewer already counted a view for this video.
      if (typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002') {
        return res.json({ views: video.views });
      }
      throw err;
    }
  }),
];

export const recordWatchTime = [
  optionalAuth,
  validateBody(z.object({ seconds: z.number().min(1).max(120) })),
  asyncHandler(async (req: Request, res: Response) => {
    const videoId = String(req.params.id);
    const { seconds } = req.body as { seconds: number };
    const validSecs = Math.min(120, Math.max(1, Math.round(seconds)));

    if (req.user) {
      // 1. Increment user's total watch time and mark active
      await prisma.user.update({
        where: { id: req.user.id },
        data: {
          watchTimeSeconds: { increment: validSecs },
          lastActiveAt: new Date(),
        },
      });

      // 2. Ensure VideoView record exists for this user and video
      try {
        await prisma.videoView.upsert({
          where: {
            videoId_userId: { videoId, userId: req.user.id },
          },
          update: {},
          create: {
            videoId,
            userId: req.user.id,
          },
        });
      } catch {
        // ignore duplicate
      }
    }

    res.json({ ok: true, addedSeconds: validSecs });
  }),
];

export const reportVideo = [
  requireAuth,
  validateBody(
    z.object({
      reason: z.enum(['SPAM', 'HARASSMENT', 'HATE_SPEECH', 'VIOLENCE', 'SEXUAL_CONTENT', 'COPYRIGHT', 'OTHER']),
      details: z.string().max(1000).default(''),
    })
  ),
  asyncHandler(async (req: Request, res: Response) => {
    const video = await prisma.video.findUnique({ where: { id: String(req.params.id) } });
    if (!video) throw new ApiError(404, 'Video not found');
    const { reason, details } = req.body as {
      reason: 'SPAM' | 'HARASSMENT' | 'HATE_SPEECH' | 'VIOLENCE' | 'SEXUAL_CONTENT' | 'COPYRIGHT' | 'OTHER';
      details: string;
    };
    await prisma.report.create({
      data: { videoId: video.id, reporterId: req.user!.id, reason, details },
    });
    res.status(201).json({ ok: true });
  }),
];

/** Verify an object exists in R2 before we create the DB record (used by upload/complete). */
export async function assertObjectExists(storageKey: string): Promise<void> {
  try {
    await getR2Client().send(new HeadObjectCommand({ Bucket: r2Bucket(), Key: storageKey }));
  } catch {
    throw new ApiError(400, 'Upload not found in storage. Finish uploading the file first.');
  }
}
