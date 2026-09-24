-- Add NEW_VIDEO and ADMIN_BROADCAST notification types
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'NEW_VIDEO';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ADMIN_BROADCAST';

-- Add optional message field to Notification for broadcast messages
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "message" TEXT;
