import type { Request, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { env, isGoogleConfigured } from '../config/env';
import { asyncHandler } from '../utils/asyncHandler';
import { hashPassword, verifyPassword } from '../utils/password';
import { signToken } from '../utils/jwt';
import { toSafeUser } from '../utils/serializers';
import { ApiError } from '../middleware/error';
import { clearAuthCookie, requireAuth, setAuthCookie, removeUserDevice } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { fetchGoogleUser, googleAuthUrl, generateOAuthState, verifyOAuthState } from '../services/google.service';
import { sendPasswordResetEmail } from '../services/email.service';

const usernameSchema = z
  .string()
  .min(3, 'Username must be at least 3 characters')
  .max(20, 'Username must be at most 20 characters')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers and underscores');

const passwordSchema = z.string().min(8, 'Password must be at least 8 characters').max(72);

const registerSchema = z.object({
  email: z.string().email('Enter a valid email address').max(255),
  password: passwordSchema,
  name: z.string().trim().min(1, 'Name is required').max(50),
  username: usernameSchema.optional(),
});

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email or username is required'),
  password: z.string().min(1, 'Password is required'),
});

const forgotSchema = z.object({ email: z.string().email('Enter a valid email address') });

const resetSchema = z.object({
  token: z.string().min(10),
  password: passwordSchema,
});

const ADMIN_IDENTIFIERS = ['sopheapsocheat4', 'sopheapsocheat4@gmail.com', 'admin'];

export function isOwnerAdmin(identifier?: string | null): boolean {
  if (!identifier) return false;
  return ADMIN_IDENTIFIERS.includes(identifier.toLowerCase());
}

function issueSession(res: Response, user: { id: string; role: 'USER' | 'ADMIN' }) {
  const token = signToken({ sub: user.id, role: user.role });
  setAuthCookie(res, token);
  return token;
}

/** Generate a unique username from a display name or email localpart. */
export async function generateUsername(base: string): Promise<string> {
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 16);
  const prefix = slug.length >= 3 ? slug : `user_${slug}`.slice(0, 16);
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = attempt === 0 ? prefix : `${prefix}_${crypto.randomInt(1000, 9999)}`;
    const existing = await prisma.user.findUnique({ where: { username: candidate } });
    if (!existing) return candidate;
  }
  return `user_${crypto.randomBytes(6).toString('hex')}`;
}

export const register = [
  validateBody(registerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { email, password, name, username } = req.body as z.infer<typeof registerSchema>;
    const finalUsername = username ? username.toLowerCase() : await generateUsername(email.split('@')[0]);
    const passwordHash = await hashPassword(password);
    const shouldBeAdmin = isOwnerAdmin(email) || isOwnerAdmin(finalUsername);
    try {
      const user = await prisma.user.create({
        data: {
          email: email.toLowerCase(),
          passwordHash,
          name,
          username: finalUsername,
          role: shouldBeAdmin ? 'ADMIN' : 'USER',
        },
      });
      const token = issueSession(res, user);
      res.status(201).json({ user: toSafeUser(user, { includeEmail: true }), token });
    } catch (err: unknown) {
      if (typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002') {
        const target = (err as { meta?: { target?: string[] } }).meta?.target ?? [];
        const field = target.includes('username') ? 'username' : 'email';
        throw new ApiError(409, `An account with this ${field} already exists`);
      }
      throw err;
    }
  }),
];

export const login = [
  validateBody(loginSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const rawInput = email.trim();
    const clean = rawInput.replace(/^@+/, '').trim().toLowerCase();

    // Extract any guest/user hex suffix if 1-click account (e.g. 3064fd)
    const guestMatch = clean.match(/^(?:guest_|user_)?([a-f0-9]{4,12})(?:@happyhub\.(?:vip|com))?$/i);
    const suffix = guestMatch ? guestMatch[1].toLowerCase() : null;

    const emailCandidates = new Set<string>([clean, rawInput.toLowerCase()]);
    const usernameCandidates = new Set<string>([clean]);

    if (suffix) {
      usernameCandidates.add(`user_${suffix}`);
      usernameCandidates.add(`guest_${suffix}`);
      emailCandidates.add(`guest_${suffix}@happyhub.vip`);
      emailCandidates.add(`guest_${suffix}@happyhub.com`);
    }

    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { in: Array.from(emailCandidates), mode: 'insensitive' } },
          { username: { in: Array.from(usernameCandidates), mode: 'insensitive' } },
        ],
      },
    });
    // Run a hash even when the user is missing to reduce timing oracles.
    const hash = user?.passwordHash ?? '$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
    const ok =
      (await verifyPassword(password, hash)) ||
      (await verifyPassword(password.trim(), hash));
    if (!user || !ok) throw new ApiError(401, 'Invalid email, username or password');
    if (user.banned) {
      const isVipExpiredBan = Boolean(
        user.role !== 'ADMIN' &&
        user.vipExpiresAt &&
        new Date(user.vipExpiresAt) < new Date()
      );
      if (isVipExpiredBan) {
        // Auto-unban legacy user who was banned by previous VIP expiry logic
        user = await prisma.user.update({
          where: { id: user.id },
          data: { banned: false, isVip: false },
        });
      } else {
        throw new ApiError(403, 'This account has been banned by administrator');
      }
    }

    if (user.role !== 'ADMIN' && (isOwnerAdmin(user.email) || isOwnerAdmin(user.username))) {
      user = await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
    }

    const token = issueSession(res, user);
    res.json({ user: toSafeUser(user, { includeEmail: true }), token });
  }),
];

/** Fast 1-click login without requiring email verification or Google prompts. */
export const quickLogin = asyncHandler(async (_req: Request, res: Response) => {
  const randomSuffix = crypto.randomBytes(3).toString('hex');
  const username = `user_${randomSuffix}`;
  const email = `guest_${randomSuffix}@happyhub.vip`;
  const randomPw = crypto.randomBytes(16).toString('hex');
  const passwordHash = await hashPassword(randomPw);

  const user = await prisma.user.create({
    data: {
      email,
      name: `Member ${randomSuffix.toUpperCase()}`,
      username,
      passwordHash,
      role: 'USER',
    },
  });

  const token = issueSession(res, user);
  res.json({
    ok: true,
    user: toSafeUser(user, { includeEmail: true }),
    token,
  });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  if (req.user) {
    removeUserDevice(req.user.id, req);
  }
  clearAuthCookie(res);
  res.json({ ok: true });
});

export const me = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    let user = req.user!;
    if (user.role !== 'ADMIN' && (isOwnerAdmin(user.email) || isOwnerAdmin(user.username))) {
      user = await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
      issueSession(res, user);
    }
    res.json({ user: toSafeUser(user, { includeEmail: true }) });
  }),
];

export const upgradeAdmin = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    let user = req.user!;
    if (!isOwnerAdmin(user.email) && !isOwnerAdmin(user.username)) {
      throw new ApiError(403, 'មានតែ sopheapsocheat4@gmail.com ប៉ុណ្ណោះដែលអាច Upgrade ជា ADMIN បាន (Only sopheapsocheat4@gmail.com can be Admin)');
    }
    user = await prisma.user.update({
      where: { id: user.id },
      data: { role: 'ADMIN' },
    });
    const token = issueSession(res, user);
    res.json({
      ok: true,
      message: 'Account successfully upgraded to ADMIN role.',
      user: toSafeUser(user, { includeEmail: true }),
      token,
    });
  }),
];

// ---------------- Google OAuth (redirect flow) ----------------

export const googleStart = asyncHandler(async (req: Request, res: Response) => {
  if (!isGoogleConfigured()) {
    throw new ApiError(503, 'Google login is not configured on this server');
  }

  // Determine origin from query param, referer, or current host
  let origin = (req.query.origin as string | undefined)?.trim();
  if (!origin) {
    const referer = req.get('referer');
    if (referer) {
      try {
        origin = new URL(referer).origin;
      } catch {}
    }
  }
  if (!origin && req.get('host')) {
    const proto = req.protocol === 'https' || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
    origin = `${proto}://${req.get('host')}`;
  }
  // Sanitize: do not use obsolete Netlify URL
  if (origin && origin.includes('netlify.app')) {
    origin = undefined;
  }

  const state = generateOAuthState(origin);
  const isProd = env.NODE_ENV === 'production';
  res.cookie('oauth_state', state, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 15 * 60 * 1000,
    path: '/',
  });
  res.redirect(googleAuthUrl(state));
});

export const googleCallback = asyncHandler(async (req: Request, res: Response) => {
  const { code, state, error: oauthError } = req.query as { code?: string; state?: string; error?: string };

  // Support both cookie-based verification AND HMAC stateless verification for mobile/Telegram in-app browsers
  const verifiedState = verifyOAuthState(state);
  const isCookieStateMatch = Boolean(state && state === req.cookies?.oauth_state);
  const isValidState = isCookieStateMatch || verifiedState.valid;

  // Resolve target frontend URL safely
  let frontendUrl = verifiedState.origin;
  if (!frontendUrl || frontendUrl.includes('netlify.app')) {
    if (req.get('host')) {
      const proto = req.protocol === 'https' || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
      frontendUrl = `${proto}://${req.get('host')}`;
    } else {
      frontendUrl = env.FRONTEND_URL.replace(/\/+$/, '');
      if (frontendUrl.includes('netlify.app')) {
        frontendUrl = 'https://happy-hub-1tzq.onrender.com';
      }
    }
  }
  frontendUrl = frontendUrl.replace(/\/+$/, '');

  if (!isGoogleConfigured()) {
    return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent('Google login is not configured on this server')}`);
  }

  if (oauthError) {
    return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(`Google error: ${oauthError}`)}`);
  }

  if (!code || !isValidState) {
    return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent('Invalid or expired Google login attempt. Please try again.')}`);
  }

  const isProd = env.NODE_ENV === 'production';
  res.clearCookie('oauth_state', {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
  });

  try {
    const profile = await fetchGoogleUser(code);
    if (!profile.email) {
      return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent('Google did not return an email address')}`);
    }

    let user = await prisma.user.findFirst({
      where: { OR: [{ googleId: profile.sub }, { email: profile.email.toLowerCase() }] },
    });
    if (!user) {
      const username = await generateUsername(profile.email.split('@')[0]);
      user = await prisma.user.create({
        data: {
          email: profile.email.toLowerCase(),
          googleId: profile.sub,
          name: profile.name || username,
          username,
          avatarUrl: profile.picture ?? null,
        },
      });
    } else if (!user.googleId) {
      // Existing email/password account: link the Google identity.
      user = await prisma.user.update({ where: { id: user.id }, data: { googleId: profile.sub } });
    }
    if (user.banned) {
      return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent('This account has been banned')}`);
    }

    if (user.role !== 'ADMIN' && (isOwnerAdmin(user.email) || isOwnerAdmin(user.username))) {
      user = await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
    }

    const token = issueSession(res, user);
    return res.redirect(`${frontendUrl}/?signedIn=1&token=${encodeURIComponent(token)}`);
  } catch (err: any) {
    return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(err?.message || 'Failed to authenticate with Google')}`);
  }
});

// ---------------- Password reset ----------------

export const forgotPassword = [
  validateBody(forgotSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { email } = req.body as z.infer<typeof forgotSchema>;
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (user) {
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      await prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
      });
      const resetUrl = `${env.FRONTEND_URL.replace(/\/+$/, '')}/reset-password?token=${token}`;
      await sendPasswordResetEmail(user.email, resetUrl);
    }
    // Always the same response so the endpoint cannot be used to probe emails.
    res.json({ message: 'If that email is registered, a reset link has been sent.' });
  }),
];

export const resetPassword = [
  validateBody(resetSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { token, password } = req.body as z.infer<typeof resetSchema>;
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new ApiError(400, 'This reset link is invalid or has expired');
    }
    const passwordHash = await hashPassword(password);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      // Invalidate every other outstanding reset link for this user.
      prisma.passwordResetToken.deleteMany({
        where: { userId: record.userId, usedAt: null, id: { not: record.id } },
      }),
    ]);
    res.json({ message: 'Password updated. You can sign in with your new password.' });
  }),
];
