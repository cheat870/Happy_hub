import type { NotificationType } from '@prisma/client';
import { prisma } from '../config/prisma';

interface CreateNotificationInput {
  userId: string; // recipient
  actorId: string; // who triggered it
  type: NotificationType;
  videoId?: string;
  commentId?: string;
}

/** Fire-and-forget notification creation; failures must never break the main action. */
export function notify(input: CreateNotificationInput): void {
  if (input.userId === input.actorId) return; // never notify users about their own actions
  prisma.notification
    .create({
      data: {
        userId: input.userId,
        actorId: input.actorId,
        type: input.type,
        videoId: input.videoId,
        commentId: input.commentId,
      },
    })
    .catch((err) => console.error('Failed to create notification:', err));
}
