import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { parsePageParams } from '../utils/serializers';
import { ApiError } from '../middleware/error';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const ACTOR_SELECT = { id: true, username: true, name: true, avatarUrl: true } as const;

export const listNotifications = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePageParams(req.query);
    const onlyUnread = req.query.unread === '1';
    const where = { userId: req.user!.id, ...(onlyUnread ? { read: false } : {}) };

    const [items, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          actor: { select: ACTOR_SELECT },
          video: { select: { id: true, title: true, thumbnailUrl: true } },
        },
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId: req.user!.id, read: false } }),
    ]);

    res.json({
      items,
      unreadCount,
      pagination: { page, limit, total, hasMore: skip + items.length < total },
    });
  }),
];

export const markRead = [
  requireAuth,
  validateBody(z.object({ id: z.string() })),
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.body as { id: string };
    const notification = await prisma.notification.findUnique({ where: { id } });
    if (!notification || notification.userId !== req.user!.id) {
      throw new ApiError(404, 'Notification not found');
    }
    await prisma.notification.update({ where: { id }, data: { read: true } });
    res.json({ ok: true });
  }),
];

export const markAllRead = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, read: false },
      data: { read: true },
    });
    res.json({ ok: true });
  }),
];
