import type { Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../middleware/error';
import { requireAuth } from '../middleware/auth';
import { notify } from '../services/notification.service';

export const likeVideo = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const video = await prisma.video.findUnique({ where: { id: String(req.params.id) } });
    if (!video) throw new ApiError(404, 'Video not found');

    const data = { userId: req.user!.id, videoId: video.id };
    const existing = await prisma.videoLike.findUnique({ where: { userId_videoId: data } });
    if (!existing) {
      await prisma.videoLike.create({ data });
      const updated = await prisma.video.update({
        where: { id: video.id },
        data: { likesCount: { increment: 1 } },
      });
      notify({ userId: video.userId, actorId: req.user!.id, type: 'VIDEO_LIKE', videoId: video.id });
      return res.json({ liked: true, likesCount: updated.likesCount });
    }
    res.json({ liked: true, likesCount: video.likesCount });
  }),
];

export const unlikeVideo = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const video = await prisma.video.findUnique({ where: { id: String(req.params.id) } });
    if (!video) throw new ApiError(404, 'Video not found');

    const deleted = await prisma.videoLike.deleteMany({
      where: { userId: req.user!.id, videoId: video.id },
    });
    let likesCount = video.likesCount;
    if (deleted.count > 0) {
      const updated = await prisma.video.update({
        where: { id: video.id },
        data: { likesCount: { decrement: 1 } },
      });
      likesCount = updated.likesCount;
    }
    res.json({ liked: false, likesCount });
  }),
];
