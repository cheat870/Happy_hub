import { Router } from 'express';
import * as auth from '../controllers/auth.controller';
import * as user from '../controllers/user.controller';
import * as video from '../controllers/video.controller';
import * as like from '../controllers/like.controller';
import * as comment from '../controllers/comment.controller';
import * as upload from '../controllers/upload.controller';
import * as search from '../controllers/search.controller';
import * as notification from '../controllers/notification.controller';
import * as dashboard from '../controllers/dashboard.controller';
import * as admin from '../controllers/admin.controller';
import * as pornhub from '../controllers/pornhub.controller';
import * as xnxx from '../controllers/xnxx.controller';
import * as vip from '../controllers/vip.controller';
import * as telegram from '../controllers/telegram.controller';
import { requireAuth } from '../middleware/auth';
import { authLimiter, uploadLimiter } from '../middleware/rateLimiter';

const router = Router();

// ---------- Auth ----------
router.post('/auth/register', authLimiter, auth.register);
router.post('/auth/login', authLimiter, auth.login);
router.post('/auth/quick-login', authLimiter, auth.quickLogin);
router.post('/auth/logout', auth.logout);
router.get('/auth/me', auth.me);
router.get('/auth/google', authLimiter, auth.googleStart);
router.get('/auth/google/callback', authLimiter, auth.googleCallback);
router.post('/auth/forgot-password', authLimiter, auth.forgotPassword);
router.post('/auth/reset-password', authLimiter, auth.resetPassword);
router.post('/auth/upgrade-admin', auth.upgradeAdmin);

// ---------- Users / follows ----------
router.get('/users/:username', user.getProfile);
router.put('/users/profile', user.updateProfile);
router.post('/users/:id/follow', user.follow);
router.delete('/users/:id/follow', user.unfollow);
router.post('/users/heartbeat', user.heartbeat);

// ---------- Videos ----------
router.get('/videos', video.listVideos);
router.get('/videos/shorts', video.listShorts);
router.get('/videos/mine', dashboard.myVideos);
router.get('/dashboard/stats', dashboard.myStats);
router.get('/videos/:id', video.getVideo);
router.post('/videos/:id/view', video.recordView);
router.post('/videos/:id/watch-time', video.recordWatchTime);
router.post('/videos/:id/like', like.likeVideo);
router.delete('/videos/:id/like', like.unlikeVideo);
router.post('/videos', uploadLimiter, upload.completeUpload);
router.put('/videos/:id', video.updateVideo);
router.delete('/videos/:id', video.deleteVideo);
router.post('/videos/:id/report', requireAuth, video.reportVideo);

// ---------- Upload (presigned direct-to-R2 flow) ----------
router.post('/upload/presigned-url', uploadLimiter, upload.createPresignedUrl);
router.post('/upload/complete', uploadLimiter, upload.completeUpload);

// ---------- Comments ----------
router.get('/videos/:id/comments', comment.listComments);
router.post('/videos/:id/comments', comment.createComment);
router.delete('/comments/:id', comment.deleteComment);
router.post('/comments/:id/like', comment.likeComment);
router.delete('/comments/:id/like', comment.unlikeComment);

// ---------- Search ----------
router.get('/search', search.search);

// ---------- Pornhub Integration ----------
router.get('/pornhub/search', pornhub.searchPornhub);
router.get('/pornhub/categories', pornhub.getCategories);
router.get('/pornhub/videos/:id', pornhub.getVideoById);
router.get('/pornhub/proxy-thumb', pornhub.proxyThumbnail);

// ---------- XNXX Integration ----------
router.get('/xnxx/search', xnxx.searchXnxx);
router.get('/xnxx/categories', xnxx.getCategories);
router.get('/xnxx/videos/:id', xnxx.getVideoById);
router.get('/xnxx/proxy-thumb', xnxx.proxyThumbnail);

// ---------- Notifications ----------
router.get('/notifications', notification.listNotifications);
router.post('/notifications/read', notification.markRead);
router.post('/notifications/read-all', notification.markAllRead);

// ---------- VIP Membership & KHQR ----------
router.post('/vip/orders', vip.createOrder);
router.post('/vip/orders/:id/confirm', vip.confirmOrder);
router.post('/vip/orders/:id/approve', vip.approveOrder);
router.post('/vip/orders/:id/reject', vip.rejectOrder);
router.get('/vip/orders/:id/status', vip.getOrderStatus);
router.get('/vip/status', vip.getStatus);

// ---------- Telegram 24/7 Webhook (Admin Approval) ----------
router.post('/telegram/webhook', telegram.handleTelegramWebhook);

// ---------- Admin ----------
router.get('/admin/stats', admin.stats);
router.get('/admin/users', admin.listUsers);
router.get('/admin/users/:id/activity', admin.getUserActivity);
router.post('/admin/users/:id/ban', admin.setBanned);
router.post('/admin/users/:id/vip', admin.toggleUserVip);
router.post('/admin/users/:id/reset-password', admin.resetUserPassword);
router.delete('/admin/users/:id', admin.deleteUser);
router.get('/admin/videos', admin.listVideos);
router.delete('/admin/videos/:id', admin.deleteVideo);
router.get('/admin/comments', admin.listComments);
router.delete('/admin/comments/:id', admin.deleteComment);
router.get('/admin/reports', admin.listReports);
router.post('/admin/reports/:id/resolve', admin.resolveReport);
router.get('/admin/tags', admin.listTags);
router.post('/admin/broadcast', admin.broadcastNotification);
router.get('/admin/revenue', admin.getRevenueStats);

export default router;
