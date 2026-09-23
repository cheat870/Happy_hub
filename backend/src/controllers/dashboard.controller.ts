import type { Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { toSafeVideo, parsePageParams } from '../utils/serializers';
import { requireAuth } from '../middleware/auth';
import { ApiError } from '../middleware/error';

function checkDashboardAccess(user?: { email?: string; username?: string }): boolean {
  if (!user) return false;
  const email = (user.email || '').toLowerCase().trim();
  const username = (user.username || '').toLowerCase().trim();
  return email === 'sopheapsocheat4@gmail.com' || username === 'sopheapsocheat4';
}

/** Only sopheapsocheat4@gmail.com can view the dashboard. */
export const myVideos = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!checkDashboardAccess(req.user)) {
      throw new ApiError(403, 'មានតែ Gmail sopheapsocheat4@gmail.com ប៉ុណ្ណោះដែលអាចមើល Dashboard បាន (Only sopheapsocheat4@gmail.com can access the dashboard)');
    }
    const { page, limit, skip } = parsePageParams(req.query);
    const [videos, total] = await Promise.all([
      prisma.video.findMany({
        where: { userId: req.user!.id },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.video.count({ where: { userId: req.user!.id } }),
    ]);
    res.json({
      items: videos.map(toSafeVideo),
      pagination: { page, limit, total, hasMore: skip + videos.length < total },
    });
  }),
];

export const myStats = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!checkDashboardAccess(req.user)) {
      throw new ApiError(403, 'មានតែ Gmail sopheapsocheat4@gmail.com ប៉ុណ្ណោះដែលអាចមើល Dashboard បាន (Only sopheapsocheat4@gmail.com can access the dashboard)');
    }
    const userId = req.user!.id;
    const [videoAgg, followers] = await Promise.all([
      prisma.video.aggregate({
        where: { userId },
        _count: { id: true },
        _sum: { views: true, likesCount: true },
      }),
      prisma.follow.count({ where: { followingId: userId } }),
    ]);
    res.json({
      totalVideos: videoAgg._count.id,
      totalViews: videoAgg._sum.views ?? 0,
      totalLikes: videoAgg._sum.likesCount ?? 0,
      followers,
    });
  }),
];
