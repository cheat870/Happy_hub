import type { Request, Response } from 'express';
import { z } from 'zod';
import type { ReportStatus } from '@prisma/client';
import { DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { prisma } from '../config/prisma';
import { isR2Configured } from '../config/env';
import { getR2Client, r2Bucket } from '../config/r2';
import { asyncHandler } from '../utils/asyncHandler';
import { toSafeVideo, toSafeUser, parsePageParams } from '../utils/serializers';
import { ApiError } from '../middleware/error';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { removeVideoAsAdmin } from './video.controller';
import { hashPassword } from '../utils/password';

const adminOnly = [requireAuth, requireRole('ADMIN')];

export const stats = [
  ...adminOnly,
  asyncHandler(async (_req: Request, res: Response) => {
    const [users, bannedUsers, videos, comments, viewAgg, sizeAgg] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { banned: true } }),
      prisma.video.count(),
      prisma.comment.count(),
      prisma.video.aggregate({ _sum: { views: true } }),
      prisma.video.aggregate({ _sum: { fileSize: true } }),
    ]);
    res.json({
      totalUsers: users,
      bannedUsers,
      totalVideos: videos,
      totalComments: comments,
      totalViews: viewAgg._sum.views ?? 0,
      storageBytes: Number(sizeAgg._sum.fileSize ?? 0),
    });
  }),
];

export const listUsers = [
  ...adminOnly,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePageParams(req.query);
    const q = String(req.query.q ?? '').trim();
    const where = q
      ? {
          OR: [
            { username: { contains: q, mode: 'insensitive' as const } },
            { email: { contains: q, mode: 'insensitive' as const } },
            { name: { contains: q, mode: 'insensitive' as const } },
          ],
        }
      : {};
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          _count: { select: { videos: true, followers: true, views: true } },
          views: {
            take: 3,
            orderBy: { createdAt: 'desc' },
            include: {
              video: {
                select: { id: true, title: true, thumbnailUrl: true, duration: true },
              },
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);
    res.json({
      items: users.map((u) => ({
        ...toSafeUser(u, { includeEmail: true }),
        banned: u.banned,
        createdAt: u.createdAt,
        videoCount: u._count.videos,
        followersCount: u._count.followers,
        watchedVideosCount: u._count.views,
        watchTimeSeconds: u.watchTimeSeconds ?? 0,
        lastActiveAt: u.lastActiveAt,
        isOnline: Boolean(
          u.lastActiveAt && Date.now() - new Date(u.lastActiveAt).getTime() < 3 * 60 * 1000
        ),
        recentVideosWatched: u.views.map((v) => ({
          id: v.video.id,
          title: v.video.title,
          thumbnailUrl: v.video.thumbnailUrl,
          watchedAt: v.createdAt,
        })),
      })),
      pagination: { page, limit, total, hasMore: skip + users.length < total },
    });
  }),
];

/** Detailed user watch history and activity log for Admin */
export const getUserActivity = [
  ...adminOnly,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = String(req.params.id);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        _count: { select: { videos: true, followers: true, views: true, likes: true, comments: true } },
        views: {
          orderBy: { createdAt: 'desc' },
          take: 30,
          include: {
            video: {
              select: {
                id: true,
                title: true,
                thumbnailUrl: true,
                duration: true,
                views: true,
                user: { select: { username: true, name: true } },
              },
            },
          },
        },
      },
    });

    if (!user) throw new ApiError(404, 'User not found');

    const isOnline = Boolean(
      user.lastActiveAt && Date.now() - new Date(user.lastActiveAt).getTime() < 3 * 60 * 1000
    );

    res.json({
      user: {
        ...toSafeUser(user, { includeEmail: true }),
        banned: user.banned,
        createdAt: user.createdAt,
        lastActiveAt: user.lastActiveAt,
        isOnline,
        watchTimeSeconds: user.watchTimeSeconds,
        watchedVideosCount: user._count.views,
        videoCount: user._count.videos,
        followersCount: user._count.followers,
        likesCount: user._count.likes,
        commentsCount: user._count.comments,
      },
      watchHistory: user.views.map((v) => ({
        id: v.id,
        watchedAt: v.createdAt,
        video: v.video,
      })),
    });
  }),
];

export const setBanned = [
  ...adminOnly,
  validateBody(z.object({ banned: z.boolean() })),
  asyncHandler(async (req: Request, res: Response) => {
    const { banned } = req.body as { banned: boolean };
    if (req.params.id === req.user!.id) throw new ApiError(400, 'You cannot ban yourself');
    const user = await prisma.user.update({
      where: { id: String(req.params.id) },
      data: { banned },
    });
    res.json({ user: toSafeUser(user, { includeEmail: true }), banned: user.banned });
  }),
];

export const toggleUserVip = [
  ...adminOnly,
  validateBody(
    z.object({
      isVip: z.boolean(),
      days: z.number().int().positive().optional(),
      exactDays: z.boolean().optional(),
    })
  ),
  asyncHandler(async (req: Request, res: Response) => {
    const { isVip, days, exactDays } = req.body as { isVip: boolean; days?: number; exactDays?: boolean };
    const userId = String(req.params.id);
    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) throw new ApiError(404, 'User not found');

    let vipExpiresAt: Date | null = null;
    if (isVip) {
      if (days) {
        const currentExpiry = existing.vipExpiresAt ? new Date(existing.vipExpiresAt) : null;
        // If exactDays is true, set directly from now. Otherwise append to active remaining time.
        const baseDate =
          !exactDays && currentExpiry && currentExpiry.getTime() > Date.now()
            ? currentExpiry
            : new Date();
        vipExpiresAt = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);
      } else {
        vipExpiresAt = null; // Lifetime VIP
      }
    } else {
      vipExpiresAt = null; // Revoke VIP
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data: { isVip, vipExpiresAt, banned: isVip ? false : existing.banned },
    });

    res.json({
      user: toSafeUser(user, { includeEmail: true }),
      isVip: user.isVip,
      vipExpiresAt: user.vipExpiresAt,
    });
  }),
];

export const deleteUser = [
  ...adminOnly,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = String(req.params.id);
    if (userId === req.user!.id) throw new ApiError(400, 'You cannot delete your own account here');
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new ApiError(404, 'User not found');

    // Best-effort cleanup of every media object this user uploaded.
    if (isR2Configured()) {
      try {
        const r2 = getR2Client();
        let continuationToken: string | undefined;
        do {
          const listed = await r2.send(
            new ListObjectsV2Command({
              Bucket: r2Bucket(),
              Prefix: `videos/${userId}/`,
              ContinuationToken: continuationToken,
            })
          );
          await Promise.all(
            (listed.Contents ?? []).map((obj) =>
              r2.send(new DeleteObjectCommand({ Bucket: r2Bucket(), Key: obj.Key! }))
            )
          );
          continuationToken = listed.NextContinuationToken;
        } while (continuationToken);
      } catch (err) {
        console.error('R2 user cleanup failed (continuing with DB delete):', err);
      }
    }
    await prisma.user.delete({ where: { id: userId } });
    res.json({ ok: true });
  }),
];

export const listVideos = [
  ...adminOnly,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePageParams(req.query);
    const q = String(req.query.q ?? '').trim();
    const where = q ? { title: { contains: q, mode: 'insensitive' as const } } : {};
    const [videos, total] = await Promise.all([
      prisma.video.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { user: { select: { id: true, username: true, name: true, avatarUrl: true } } },
      }),
      prisma.video.count({ where }),
    ]);
    res.json({
      items: videos.map(toSafeVideo),
      pagination: { page, limit, total, hasMore: skip + videos.length < total },
    });
  }),
];

export const deleteVideo = [
  ...adminOnly,
  asyncHandler(async (req: Request, res: Response) => {
    await removeVideoAsAdmin(String(req.params.id));
    res.json({ ok: true });
  }),
];

export const listComments = [
  ...adminOnly,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePageParams(req.query);
    const [comments, total] = await Promise.all([
      prisma.comment.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          user: { select: { id: true, username: true, name: true } },
          video: { select: { id: true, title: true } },
        },
      }),
      prisma.comment.count(),
    ]);
    res.json({
      items: comments,
      pagination: { page, limit, total, hasMore: skip + comments.length < total },
    });
  }),
];

export const deleteComment = [
  ...adminOnly,
  asyncHandler(async (req: Request, res: Response) => {
    const comment = await prisma.comment.findUnique({ where: { id: String(req.params.id) } });
    if (!comment) throw new ApiError(404, 'Comment not found');
    await prisma.$transaction([
      prisma.comment.delete({ where: { id: comment.id } }),
      prisma.video.update({
        where: { id: comment.videoId },
        data: { commentsCount: { decrement: 1 } },
      }),
    ]);
    res.json({ ok: true });
  }),
];

export const listReports = [
  ...adminOnly,
  asyncHandler(async (req: Request, res: Response) => {
    const status = (req.query.status as ReportStatus | undefined) ?? 'OPEN';
    const reports = await prisma.report.findMany({
      where: { status },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        reporter: { select: { id: true, username: true, name: true } },
        video: {
          select: {
            id: true,
            title: true,
            thumbnailUrl: true,
            user: { select: { id: true, username: true, name: true } },
          },
        },
      },
    });
    res.json({ items: reports });
  }),
];

export const resolveReport = [
  ...adminOnly,
  validateBody(z.object({ action: z.enum(['RESOLVED', 'DISMISSED']) })),
  asyncHandler(async (req: Request, res: Response) => {
    const { action } = req.body as { action: 'RESOLVED' | 'DISMISSED' };
    const report = await prisma.report.update({
      where: { id: String(req.params.id) },
      data: { status: action },
    });
    res.json({ report });
  }),
];

export const listTags = [
  ...adminOnly,
  asyncHandler(async (_req: Request, res: Response) => {
    const rows = await prisma.$queryRaw<{ tag: string; count: bigint }[]>`
      SELECT tag, COUNT(*) AS count
      FROM "Video", unnest("tags") AS tag
      GROUP BY tag
      ORDER BY count DESC
      LIMIT 100
    `;
    res.json({ items: rows.map((r) => ({ tag: r.tag, count: Number(r.count) })) });
  }),
];

/** Admin Broadcast: send a notification/message to ALL users */
export const broadcastNotification = [
  ...adminOnly,
  validateBody(z.object({
    message: z.string().min(1).max(500),
  })),
  asyncHandler(async (req: Request, res: Response) => {
    const { message } = req.body as { message: string };
    const adminId = req.user!.id;

    // Get all user IDs except admin
    const users = await prisma.user.findMany({
      select: { id: true },
      where: { id: { not: adminId } },
    });

    if (users.length === 0) {
      return res.json({ ok: true, sent: 0 });
    }

    const result = await prisma.notification.createMany({
      data: users.map((u) => ({
        userId: u.id,
        actorId: adminId,
        type: 'ADMIN_BROADCAST' as const,
        message,
      })),
      skipDuplicates: true,
    });

    res.json({ ok: true, sent: result.count });
  }),
];

/** Admin: Revenue Analytics & Completed VIP Orders */
export const getRevenueStats = [
  ...adminOnly,
  asyncHandler(async (_req: Request, res: Response) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      allCompletedOrders,
      todayCompletedOrders,
      monthCompletedOrders,
      pendingOrdersCount,
      recentOrders,
    ] = await Promise.all([
      // Total approved/completed orders
      prisma.vipOrder.findMany({
        where: { status: 'COMPLETED' },
        select: { amount: true, plan: true },
      }),
      // Today completed orders
      prisma.vipOrder.findMany({
        where: {
          status: 'COMPLETED',
          createdAt: { gte: startOfToday },
        },
        select: { amount: true },
      }),
      // This month completed orders
      prisma.vipOrder.findMany({
        where: {
          status: 'COMPLETED',
          createdAt: { gte: startOfMonth },
        },
        select: { amount: true },
      }),
      // Pending orders awaiting admin review
      prisma.vipOrder.count({
        where: { status: { in: ['PENDING_APPROVAL', 'PENDING'] } },
      }),
      // Recent orders (both completed and pending for monitoring)
      prisma.vipOrder.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          user: {
            select: {
              id: true,
              username: true,
              name: true,
              email: true,
              avatarUrl: true,
              role: true,
            },
          },
        },
      }),
    ]);

    const totalRevenue = allCompletedOrders.reduce((acc, o) => acc + (o.amount || 0), 0);
    const todayRevenue = todayCompletedOrders.reduce((acc, o) => acc + (o.amount || 0), 0);
    const monthRevenue = monthCompletedOrders.reduce((acc, o) => acc + (o.amount || 0), 0);

    // Plan breakdown
    const planBreakdown: Record<string, { count: number; total: number; name: string }> = {
      PLAN_1USD: { count: 0, total: 0, name: 'VIP 20 ថ្ងៃ ($1.00)' },
      PLAN_1_5USD: { count: 0, total: 0, name: 'VIP 40 ថ្ងៃ ($1.50)' },
      PLAN_2USD: { count: 0, total: 0, name: 'VIP 60 ថ្ងៃ ($2.00)' },
      PLAN_3USD: { count: 0, total: 0, name: 'VIP 80 ថ្ងៃ ($3.00)' },
      PLAN_5USD: { count: 0, total: 0, name: 'VIP គ្មានដែនកំណត់ ($5.00)' },
      OTHER: { count: 0, total: 0, name: 'Other Plans' },
    };

    for (const order of allCompletedOrders) {
      let planKey = 'OTHER';
      if (order.plan === 'PLAN_1USD' || order.plan === 'PLAN_15D' || order.plan === 'MONTHLY') {
        planKey = 'PLAN_1USD';
      } else if (order.plan === 'PLAN_1_5USD') {
        planKey = 'PLAN_1_5USD';
      } else if (order.plan === 'PLAN_2USD' || order.plan === 'PLAN_2M' || order.plan === 'YEARLY') {
        planKey = 'PLAN_2USD';
      } else if (order.plan === 'PLAN_3USD') {
        planKey = 'PLAN_3USD';
      } else if (order.plan === 'PLAN_5USD' || order.plan === 'PLAN_6M' || order.plan === 'LIFETIME') {
        planKey = 'PLAN_5USD';
      }
      if (planBreakdown[planKey]) {
        planBreakdown[planKey].count += 1;
        planBreakdown[planKey].total += order.amount || 0;
      }
    }

    res.json({
      totalRevenue,
      todayRevenue,
      monthRevenue,
      totalCompletedOrders: allCompletedOrders.length,
      pendingOrdersCount,
      planBreakdown,
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        plan: o.plan,
        amount: o.amount,
        status: o.status,
        receiptUrl: o.receiptUrl,
        transactionId: o.transactionId,
        createdAt: o.createdAt,
        user: o.user,
      })),
    });
  }),
];

export const resetUserPassword = [
  ...adminOnly,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = String(req.params.id);
    const { newPassword } = req.body as { newPassword?: string };
    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new ApiError(404, 'User not found');
    const pw = newPassword && newPassword.trim().length >= 6 ? newPassword.trim() : '12345678';
    const passwordHash = await hashPassword(pw);
    await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    res.json({
      ok: true,
      message: `Password សម្រាប់ @${target.username} ត្រូវបានកំណត់ជា: ${pw}`,
      newPassword: pw,
    });
  }),
];

