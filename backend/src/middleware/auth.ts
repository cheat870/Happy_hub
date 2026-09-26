import type { NextFunction, Request, Response } from 'express';
import type { Role, User } from '@prisma/client';
import { prisma } from '../config/prisma';
import { verifyToken } from '../utils/jwt';
import { ApiError } from './error';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export const AUTH_COOKIE = 'vh_token';

export function setAuthCookie(res: Response, token: string) {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res: Response) {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(AUTH_COOKIE, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
  });
}

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  const cookieToken = req.cookies?.[AUTH_COOKIE];
  if (typeof cookieToken === 'string') return cookieToken;
  return null;
}

async function resolveUser(req: Request): Promise<User | null> {
  const token = extractToken(req);
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;
  let user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) return null;

  // Auto-expire VIP and ban user if past expiry date
  if (user.role !== 'ADMIN' && user.vipExpiresAt && new Date(user.vipExpiresAt) < new Date()) {
    if (user.isVip || !user.banned) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { isVip: false, banned: true },
      });
      console.log(`[VIP Expired] User ${user.username} VIP has expired, account auto-banned/locked.`);
    }
  }

  // Check banned status
  if (user.banned) {
    const isVipExpiredBan = Boolean(
      user.role !== 'ADMIN' &&
      user.vipExpiresAt &&
      new Date(user.vipExpiresAt) < new Date()
    );

    // If banned by admin (not VIP expiry), block completely
    if (!isVipExpiredBan) return null;

    // If banned due to VIP expiry, ONLY allow VIP renewal endpoints
    const url = req.originalUrl || req.url || '';
    const isAllowedVipRenewalRoute =
      url.includes('/api/vip/') ||
      url.includes('/api/auth/me') ||
      url.includes('/api/auth/logout') ||
      url.includes('/api/upload/presigned-url');

    if (!isAllowedVipRenewalRoute) {
      throw new ApiError(
        403,
        'គណនីរបស់អ្នកត្រូវបានបិទជាបណ្ដោះអាសន្ន ដោយសារផុតកំណត់ VIP! សូមទិញកញ្ចប់ VIP ដើម្បីបើកគណនីឡើងវិញ (Account Locked: VIP Expired. Please renew VIP to unlock.)'
      );
    }
  }

  // Update lastActiveAt periodically (at most once every 60 seconds)
  if (!user.lastActiveAt || Date.now() - new Date(user.lastActiveAt).getTime() > 60_000) {
    prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: new Date() },
    }).catch(() => undefined);
  }

  return user;
}

/** Attach req.user when a valid session exists; never rejects. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    req.user = (await resolveUser(req)) ?? undefined;
    next();
  } catch (err) {
    next(err);
  }
}

/** Require a logged-in, non-banned user. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await resolveUser(req);
    if (!user) throw new ApiError(401, 'You must be logged in');
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/** Require the authenticated user to have the given role (ADMIN by default). */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new ApiError(401, 'You must be logged in'));
    if (!roles.includes(req.user.role)) return next(new ApiError(403, 'Insufficient permissions'));
    next();
  };
}

/**
 * CSRF mitigation for cookie-based sessions: browsers cannot set custom headers
 * on cross-site requests without a CORS preflight, so any state-changing request
 * that relies on the cookie must carry this header. Requests using an
 * Authorization header are immune to CSRF by design.
 */
export function csrfHeaderCheck(req: Request, _res: Response, next: NextFunction) {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  if (safeMethods.has(req.method)) return next();
  if (req.path === '/telegram/webhook' || req.originalUrl?.includes('/telegram/webhook')) return next();
  if (req.headers.authorization) return next();
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return next();
  if (req.headers['x-bot-secret']) return next();
  return next(new ApiError(403, 'Missing CSRF header'));
}
