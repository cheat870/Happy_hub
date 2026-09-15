import type { Request, Response } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { parsePageParams } from '../utils/serializers';
import { ApiError } from '../middleware/error';
import { optionalAuth, requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { notify } from '../services/notification.service';

const COMMENT_USER_SELECT = { id: true, username: true, name: true, avatarUrl: true } as const;

type CommentWithUser = Prisma.CommentGetPayload<{
  include: { user: { select: typeof COMMENT_USER_SELECT } };
}>;

function shapeComment(
  comment: CommentWithUser,
  likedIds: Set<string>,
  repliesByParent: Map<string, CommentWithUser[]>
) {
  return {
    id: comment.id,
    content: comment.content,
    createdAt: comment.createdAt,
    likesCount: comment.likesCount,
    likedByMe: likedIds.has(comment.id),
    user: comment.user,
    replies: (repliesByParent.get(comment.id) ?? []).map((r) => ({
      id: r.id,
      content: r.content,
      createdAt: r.createdAt,
      likesCount: r.likesCount,
      likedByMe: likedIds.has(r.id),
      user: r.user,
    })),
  };
}

export const listComments = [
  optionalAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const videoId = String(req.params.id);
    const video = await prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new ApiError(404, 'Video not found');

    const { page, limit, skip } = parsePageParams(req.query);
    const [comments, total] = await Promise.all([
      prisma.comment.findMany({
        where: { videoId, parentId: null },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { user: { select: COMMENT_USER_SELECT } },
      }),
      prisma.comment.count({ where: { videoId, parentId: null } }),
    ]);

    // Fetch the first replies for the comments on this page in one query.
    const parentIds = comments.map((c) => c.id);
    const replies = parentIds.length
      ? await prisma.comment.findMany({
          where: { parentId: { in: parentIds } },
          orderBy: { createdAt: 'asc' },
          take: 200,
          include: { user: { select: COMMENT_USER_SELECT } },
        })
      : [];

    const allIds = [...parentIds, ...replies.map((r) => r.id)];
    let likedIds = new Set<string>();
    if (req.user && allIds.length) {
      const likes = await prisma.commentLike.findMany({
        where: { userId: req.user.id, commentId: { in: allIds } },
        select: { commentId: true },
      });
      likedIds = new Set(likes.map((l) => l.commentId));
    }

    const repliesByParent = new Map<string, CommentWithUser[]>();
    for (const reply of replies) {
      const list = repliesByParent.get(reply.parentId!) ?? [];
      list.push(reply);
      repliesByParent.set(reply.parentId!, list);
    }

    res.json({
      items: comments.map((c) => shapeComment(c, likedIds, repliesByParent)),
      pagination: { page, limit, total, hasMore: skip + comments.length < total },
    });
  }),
];

const createCommentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty').max(1000),
  parentId: z.string().optional(),
});

export const createComment = [
  requireAuth,
  validateBody(createCommentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const videoId = String(req.params.id);
    const { content, parentId } = req.body as z.infer<typeof createCommentSchema>;
    const video = await prisma.video.findUnique({ where: { id: videoId } });
    if (!video) throw new ApiError(404, 'Video not found');

    if (parentId) {
      const parent = await prisma.comment.findUnique({ where: { id: parentId } });
      if (!parent || parent.videoId !== videoId) throw new ApiError(404, 'Parent comment not found');
    }

    const comment = await prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: { userId: req.user!.id, videoId, content, parentId: parentId ?? null },
        include: { user: { select: COMMENT_USER_SELECT } },
      });
      await tx.video.update({
        where: { id: videoId },
        data: { commentsCount: { increment: 1 } },
      });
      return created;
    });

    if (parentId) {
      const parent = await prisma.comment.findUnique({ where: { id: parentId } });
      if (parent) {
        notify({
          userId: parent.userId,
          actorId: req.user!.id,
          type: 'COMMENT_REPLY',
          videoId,
          commentId: parentId,
        });
      }
    } else {
      notify({ userId: video.userId, actorId: req.user!.id, type: 'COMMENT', videoId, commentId: comment.id });
    }

    res.status(201).json({
      comment: {
        id: comment.id,
        content: comment.content,
        createdAt: comment.createdAt,
        likesCount: 0,
        likedByMe: true,
        user: comment.user,
        replies: [],
      },
    });
  }),
];

export const deleteComment = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const comment = await prisma.comment.findUnique({
      where: { id: String(req.params.id) },
      include: { replies: { select: { id: true } } },
    });
    if (!comment) throw new ApiError(404, 'Comment not found');
    if (comment.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      throw new ApiError(403, 'You can only delete your own comments');
    }
    // Deleting a top-level comment also removes its replies (onDelete: Cascade).
    const removed = 1 + (comment.parentId === null ? comment.replies.length : 0);
    await prisma.$transaction([
      prisma.comment.delete({ where: { id: comment.id } }),
      prisma.video.update({
        where: { id: comment.videoId },
        data: { commentsCount: { decrement: removed } },
      }),
    ]);
    res.json({ ok: true });
  }),
];

export const likeComment = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const comment = await prisma.comment.findUnique({ where: { id: String(req.params.id) } });
    if (!comment) throw new ApiError(404, 'Comment not found');
    const data = { userId: req.user!.id, commentId: comment.id };
    const existing = await prisma.commentLike.findUnique({ where: { userId_commentId: data } });
    if (!existing) {
      await prisma.commentLike.create({ data });
      const updated = await prisma.comment.update({
        where: { id: comment.id },
        data: { likesCount: { increment: 1 } },
      });
      return res.json({ liked: true, likesCount: updated.likesCount });
    }
    res.json({ liked: true, likesCount: comment.likesCount });
  }),
];

export const unlikeComment = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const comment = await prisma.comment.findUnique({ where: { id: String(req.params.id) } });
    if (!comment) throw new ApiError(404, 'Comment not found');
    const deleted = await prisma.commentLike.deleteMany({
      where: { userId: req.user!.id, commentId: comment.id },
    });
    let likesCount = comment.likesCount;
    if (deleted.count > 0) {
      const updated = await prisma.comment.update({
        where: { id: comment.id },
        data: { likesCount: { decrement: 1 } },
      });
      likesCount = updated.likesCount;
    }
    res.json({ liked: false, likesCount });
  }),
];
