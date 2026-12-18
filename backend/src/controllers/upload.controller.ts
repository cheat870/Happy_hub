import type { Request, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { prisma } from '../config/prisma';
import { getR2Client, publicUrlFor, r2Bucket } from '../config/r2';
import { isR2Configured, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from '../config/env';
import { asyncHandler } from '../utils/asyncHandler';
import { toSafeVideo } from '../utils/serializers';
import { ApiError } from '../middleware/error';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { assertObjectExists } from './video.controller';

const KINDS = {
  video: { prefix: 'videos', maxBytes: MAX_VIDEO_BYTES },
  thumbnail: { prefix: 'thumbnails', maxBytes: MAX_IMAGE_BYTES },
  avatar: { prefix: 'avatars', maxBytes: MAX_IMAGE_BYTES },
  receipt: { prefix: 'receipts', maxBytes: MAX_IMAGE_BYTES },
} as const;

type Kind = keyof typeof KINDS;

const MIME_BY_KIND: Record<Kind, string[]> = {
  video: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska', 'video/x-m4v'],
  thumbnail: ['image/jpeg', 'image/png', 'image/webp'],
  avatar: ['image/jpeg', 'image/png', 'image/webp'],
  receipt: ['image/jpeg', 'image/png', 'image/webp'],
};

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/_+/g, '_');
  return cleaned.slice(-80) || 'file';
}

const presignSchema = z.object({
  kind: z.enum(['video', 'thumbnail', 'avatar', 'receipt']),
  fileName: z.string().min(1).max(255),
  fileType: z.string().min(3).max(100),
  fileSize: z.number().int().positive(),
});

/**
 * Step 1 of the upload flow: hand the browser a short-lived presigned URL so the
 * file streams directly to R2 without touching the Express server.
 */
export const createPresignedUrl = [
  requireAuth,
  validateBody(presignSchema),
  asyncHandler(async (req: Request, res: Response) => {
    if (!isR2Configured()) {
      throw new ApiError(503, 'Media storage is not configured on this server');
    }
    const { kind, fileName, fileType, fileSize } = req.body as z.infer<typeof presignSchema>;
    if (kind === 'video' && req.user!.role !== 'ADMIN') {
      throw new ApiError(403, 'មានតែ Admin ប៉ុណ្ណោះដែលអាច Upload វីដេអូបាន (Only Admin is allowed to upload videos)');
    }
    const rules = KINDS[kind];

    if (!MIME_BY_KIND[kind].includes(fileType)) {
      throw new ApiError(400, `Unsupported file type "${fileType}" for ${kind}`);
    }
    if (fileSize > rules.maxBytes) {
      throw new ApiError(400, `File is too large (max ${Math.round(rules.maxBytes / 1024 / 1024)} MB)`);
    }

    const key = `${rules.prefix}/${req.user!.id}/${crypto.randomUUID()}-${sanitizeFileName(fileName)}`;
    const command = new PutObjectCommand({
      Bucket: r2Bucket(),
      Key: key,
      ContentType: fileType,
    });
    const uploadUrl = await getSignedUrl(getR2Client(), command, { expiresIn: 600 });
    res.json({ uploadUrl, storageKey: key, publicUrl: publicUrlFor(key) });
  }),
];

const completeSchema = z.object({
  storageKey: z.string().min(1).max(500),
  title: z.string().trim().min(1, 'Title is required').max(100),
  description: z.string().max(5000).default(''),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  thumbnailUrl: z.string().url().max(1000).optional(),
  duration: z.number().int().positive().max(24 * 60 * 60).optional(),
  fileSize: z.number().int().positive().optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE', 'UNLISTED']).default('PUBLIC'),
  isVipOnly: z.boolean().default(false),
});

/**
 * Step 2 of the upload flow: the browser finished the direct upload, now create
 * the metadata record. Object ownership and size are verified against R2.
 */
export const completeUpload = [
  requireAuth,
  validateBody(completeSchema),
  asyncHandler(async (req: Request, res: Response) => {
    if (req.user!.role !== 'ADMIN') {
      throw new ApiError(403, 'មានតែ Admin ប៉ុណ្ណោះដែលអាច Upload វីដេអូបាន (Only Admin is allowed to upload videos)');
    }
    const body = req.body as z.infer<typeof completeSchema>;
    if (!body.storageKey.startsWith(`videos/${req.user!.id}/`)) {
      throw new ApiError(400, 'Invalid storage key for this user');
    }
    await assertObjectExists(body.storageKey);

    if (body.thumbnailUrl) {
      const base = publicUrlFor('').replace(/\/+$/, '');
      const allowedPrefix = req.user!.role === 'ADMIN' ? `${base}/thumbnails/` : `${base}/thumbnails/${req.user!.id}/`;
      if (!body.thumbnailUrl.startsWith(allowedPrefix)) {
        throw new ApiError(400, 'Thumbnail must be uploaded through the upload endpoint');
      }
    }

    const video = await prisma.video.create({
      data: {
        userId: req.user!.id,
        title: body.title,
        description: body.description,
        tags: body.tags.map((t) => t.replace(/^#+/, '').toLowerCase()),
        videoUrl: publicUrlFor(body.storageKey),
        thumbnailUrl: body.thumbnailUrl ?? null,
        storageKey: body.storageKey,
        duration: body.duration ?? null,
        fileSize: body.fileSize ?? null,
        visibility: body.visibility,
        isVipOnly: body.isVipOnly ?? false,
        status: 'READY',
      },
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
          },
        },
      },
    });
    res.status(201).json({ video: toSafeVideo(video) });

    // Notify all users about new video upload (fire-and-forget)
    if (body.visibility === 'PUBLIC') {
      prisma.user.findMany({ select: { id: true }, where: { id: { not: req.user!.id } } })
        .then((users) => {
          if (users.length === 0) return;
          return prisma.notification.createMany({
            data: users.map((u) => ({
              userId: u.id,
              actorId: req.user!.id,
              type: 'NEW_VIDEO' as const,
              videoId: video.id,
            })),
            skipDuplicates: true,
          });
        })
        .catch((err: unknown) => console.error('[New Video Notify Error]', err));
    }
  }),
];
