import type { Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { toSafeVideo } from '../utils/serializers';
import { ApiError } from '../middleware/error';

export const search = asyncHandler(async (req: Request, res: Response) => {
  const rawQ = String(req.query.q ?? '').trim();
  if (!rawQ) throw new ApiError(400, 'Missing search query');
  if (rawQ.length > 100) throw new ApiError(400, 'Search query is too long');
  const q = rawQ.toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean).slice(0, 10);

  const [videos, users] = await Promise.all([
    prisma.video.findMany({
      where: {
        visibility: 'PUBLIC',
        status: 'READY',
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { tags: { hasSome: tokens } },
        ],
      },
      orderBy: { views: 'desc' },
      take: 24,
      include: { user: { select: { id: true, username: true, name: true, avatarUrl: true } } },
    }),
    prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: q, mode: 'insensitive' } },
          { name: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        username: true,
        name: true,
        avatarUrl: true,
        bio: true,
        _count: { select: { followers: true, videos: true } },
      },
      take: 12,
    }),
  ]);

  res.json({
    videos: videos.map(toSafeVideo),
    users: users.map((u) => ({
      id: u.id,
      username: u.username,
      name: u.name,
      avatarUrl: u.avatarUrl,
      bio: u.bio,
      followersCount: u._count.followers,
      videoCount: u._count.videos,
    })),
  });
});
