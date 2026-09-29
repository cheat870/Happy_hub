import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { toSafeUser, toSafeVideo, parsePageParams } from '../utils/serializers';
import { ApiError } from '../middleware/error';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { notify } from '../services/notification.service';
import { keyFromPublicUrl, publicUrlFor } from '../config/r2';
import { hashPassword } from '../utils/password';

export const getProfile = [
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const username = String(req.params.username).toLowerCase();
    const profile = await prisma.user.findUnique({ where: { username } });
    if (!profile) throw new ApiError(404, 'User not found');

    const viewer = req.user;
    const isOwner = viewer?.id === profile.id;

    const { page, limit, skip } = parsePageParams(req.query);
    const videoWhere = {
      userId: profile.id,
      ...(isOwner ? {} : { visibility: 'PUBLIC' as const, status: 'READY' as const }),
    };
    const [videos, total, videoCount, followersCount, followingCount, followRow] =
      await Promise.all([
        prisma.video.findMany({
          where: videoWhere,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.video.count({ where: videoWhere }),
        prisma.video.count({ where: { userId: profile.id, visibility: 'PUBLIC', status: 'READY' } }),
        prisma.follow.count({ where: { followingId: profile.id } }),
        prisma.follow.count({ where: { followerId: profile.id } }),
        viewer
          ? prisma.follow.findUnique({
              where: { followerId_followingId: { followerId: viewer.id, followingId: profile.id } },
            })
          : Promise.resolve(null),
      ]);

    res.json({
      user: {
        ...toSafeUser(profile),
        followersCount,
        followingCount,
        videoCount,
        isFollowing: Boolean(followRow),
        isOwner,
      },
      items: videos.map(toSafeVideo),
      pagination: { page, limit, total, hasMore: skip + videos.length < total },
    });
  }),
];

const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(50).optional(),
  username: z
    .string()
    .min(3)
    .max(20)
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers and underscores')
    .optional(),
  email: z.string().email('Invalid email address').optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100).optional(),
  bio: z.string().max(300).optional(),
  avatarUrl: z.string().url().max(1000).optional(),
});

export const updateProfile = [
  requireAuth,
  validateBody(updateProfileSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { name, username, email, password, bio, avatarUrl } = req.body as z.infer<typeof updateProfileSchema>;
    const data: Record<string, unknown> = {};
    if (name !== undefined) data.name = name;
    if (bio !== undefined) data.bio = bio;
    if (username !== undefined) {
      const taken = await prisma.user.findUnique({ where: { username: username.toLowerCase() } });
      if (taken && taken.id !== req.user!.id) throw new ApiError(409, 'Username is already taken');
      data.username = username.toLowerCase();
    }
    if (email !== undefined && email.trim() !== '') {
      const normalizedEmail = email.trim().toLowerCase();
      const emailTaken = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (emailTaken && emailTaken.id !== req.user!.id) {
        throw new ApiError(409, 'Email is already used by another account');
      }
      data.email = normalizedEmail;
    }
    if (password !== undefined && password.trim() !== '') {
      data.passwordHash = await hashPassword(password.trim());
    }
    if (avatarUrl !== undefined) {
      // Only accept avatars that were uploaded to our own bucket via the presigned flow.
      const key = keyFromPublicUrl(avatarUrl);
      if (!key || !key.startsWith(`avatars/${req.user!.id}/`)) {
        throw new ApiError(400, 'Avatar must be uploaded through the upload endpoint');
      }
      data.avatarUrl = publicUrlFor(key);
    }
    const user = await prisma.user.update({ where: { id: req.user!.id }, data });
    res.json({ user: toSafeUser(user, { includeEmail: true }) });
  }),
];

export const follow = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const targetId = String(req.params.id);
    if (targetId === req.user!.id) throw new ApiError(400, 'You cannot follow yourself');
    const target = await prisma.user.findUnique({ where: { id: targetId } });
    if (!target) throw new ApiError(404, 'User not found');

    const data = { followerId: req.user!.id, followingId: targetId };
    const existing = await prisma.follow.findUnique({ where: { followerId_followingId: data } });
    if (!existing) {
      await prisma.follow.create({ data });
      notify({ userId: targetId, actorId: req.user!.id, type: 'FOLLOW' });
    }
    const followersCount = await prisma.follow.count({ where: { followingId: targetId } });
    res.json({ following: true, followersCount });
  }),
];

export const unfollow = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const targetId = String(req.params.id);
    await prisma.follow.deleteMany({
      where: { followerId: req.user!.id, followingId: targetId },
    });
    const followersCount = await prisma.follow.count({ where: { followingId: targetId } });
    res.json({ following: false, followersCount });
  }),
];

export const heartbeat = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { lastActiveAt: new Date() },
    });
    res.json({ ok: true, activeAt: new Date() });
  }),
];

