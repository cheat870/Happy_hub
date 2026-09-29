import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { ApiError } from '../middleware/error';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { toSafeUser } from '../utils/serializers';
import { generateKhqrPayload } from '../utils/khqr';
import { signToken } from '../utils/jwt';
import { setAuthCookie } from '../middleware/auth';
import { sendTelegramVipAlert } from '../utils/telegram';
import { sendVipApprovedEmail } from '../services/email.service';

export const VIP_PLANS: Record<string, { name: string; amount: number; durationDays: number | null }> = {
  PLAN_15D: { name: 'VIP 20 ថ្ងៃ ($1.00)', amount: 1.0, durationDays: 20 },
  PLAN_1USD: { name: 'VIP 20 ថ្ងៃ ($1.00)', amount: 1.0, durationDays: 20 },
  PLAN_1_5USD: { name: 'VIP 40 ថ្ងៃ ($1.50)', amount: 1.5, durationDays: 40 },
  PLAN_2USD: { name: 'VIP 60 ថ្ងៃ ($2.00)', amount: 2.0, durationDays: 60 },
  PLAN_3USD: { name: 'VIP 80 ថ្ងៃ ($3.00)', amount: 3.0, durationDays: 80 },
  PLAN_5USD: { name: 'VIP គ្មានដែនកំណត់ ($5.00 Unlimited)', amount: 5.0, durationDays: null },
  // Backward compatibility aliases
  PLAN_2M: { name: 'VIP 60 ថ្ងៃ ($2.00)', amount: 2.0, durationDays: 60 },
  PLAN_6M: { name: 'VIP គ្មានដែនកំណត់ ($5.00 Unlimited)', amount: 5.0, durationDays: null },
  MONTHLY: { name: 'VIP 20 ថ្ងៃ ($1.00)', amount: 1.0, durationDays: 20 },
  YEARLY: { name: 'VIP 60 ថ្ងៃ ($2.00)', amount: 2.0, durationDays: 60 },
  LIFETIME: { name: 'VIP គ្មានដែនកំណត់ ($5.00 Unlimited)', amount: 5.0, durationDays: null },
};

const createOrderSchema = z.object({
  plan: z.enum([
    'PLAN_15D',
    'PLAN_1USD',
    'PLAN_1_5USD',
    'PLAN_2USD',
    'PLAN_3USD',
    'PLAN_5USD',
    'PLAN_2M',
    'PLAN_6M',
    'MONTHLY',
    'YEARLY',
    'LIFETIME',
  ]),
});

const MERCHANT_NAME = 'SOPHEAP SOCHEAT';
const BAKONG_ACCOUNT = '126031609261070@aba';
const ACCOUNT_NUMBER = '126 031 609 261 070';
const BANK_NAME = 'ABA Bank';

/** Create a new VIP upgrade order and return KHQR payload */
export const createOrder = [
  requireAuth,
  validateBody(createOrderSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const { plan } = req.body as z.infer<typeof createOrderSchema>;
    const planConfig = VIP_PLANS[plan];

    if (!planConfig) {
      throw new ApiError(400, 'Invalid VIP plan selected');
    }

    const order = await prisma.vipOrder.create({
      data: {
        userId: user.id,
        plan,
        amount: planConfig.amount,
        status: 'PENDING',
      },
    });

    const qrPayload = generateKhqrPayload({
      bakongAccount: BAKONG_ACCOUNT,
      merchantName: MERCHANT_NAME,
      merchantCity: 'Phnom Penh',
      amount: planConfig.amount,
      currency: 'USD',
      billNumber: order.id.slice(0, 16),
    });

    const updatedOrder = await prisma.vipOrder.update({
      where: { id: order.id },
      data: { qrPayload },
    });

    res.status(201).json({
      order: updatedOrder,
      qrPayload,
      merchantName: MERCHANT_NAME,
      bakongAccount: BAKONG_ACCOUNT,
      accountNumber: ACCOUNT_NUMBER,
      bankName: BANK_NAME,
      amount: planConfig.amount,
      currency: 'USD',
      planName: planConfig.name,
    });
  }),
];

/** Submit VIP payment proof (receipt/ref) for Admin approval via Telegram */
export const confirmOrder = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const orderId = req.params.id;

    const order = await prisma.vipOrder.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new ApiError(404, 'VIP order not found');
    }

    if (order.userId !== user.id && user.role !== 'ADMIN') {
      throw new ApiError(403, 'Forbidden');
    }

    const { receiptUrl, transactionId, telegramContact } = (req.body || {}) as {
      receiptUrl?: string;
      transactionId?: string;
      telegramContact?: string;
    };

    // If order was already completed, return success
    if (order.status === 'COMPLETED') {
      return res.json({
        success: true,
        status: 'COMPLETED',
        message: 'VIP membership is already active!',
        order,
      });
    }

    const combinedRef = [
      transactionId ? `Ref: ${transactionId}` : '',
      telegramContact ? `TG: ${telegramContact}` : '',
    ].filter(Boolean).join(' | ');

    const updatedOrder = await prisma.vipOrder.update({
      where: { id: order.id },
      data: {
        status: 'PENDING_APPROVAL',
        receiptUrl: receiptUrl || order.receiptUrl,
        transactionId: combinedRef || transactionId || order.transactionId,
      },
    });

    // Dispatch instant Telegram alert with Approve & Reject buttons to Admin
    const planConfig = VIP_PLANS[order.plan] || VIP_PLANS.PLAN_15D || VIP_PLANS.MONTHLY;
    sendTelegramVipAlert({
      userName: user.name || user.username,
      userEmail: user.email,
      userId: user.id,
      plan: planConfig.name,
      amount: order.amount,
      orderId: order.id,
      transactionId: combinedRef || transactionId,
      receiptUrl,
      telegramContact,
    }).catch((err) => console.error('[VIP Alert Dispatch Error]', err));

    res.json({
      success: true,
      status: 'PENDING_APPROVAL',
      message: 'វិក្កយបត្រត្រូវបានផ្ញើជូន Admin រួចរាល់! សូមរង់ចាំការពិនិត្យ និងអនុម័តពី Admin (ប្រហែល 1-3 នាទី)។',
      order: {
        id: updatedOrder.id,
        status: updatedOrder.status,
        plan: updatedOrder.plan,
        amount: updatedOrder.amount,
      },
    });
  }),
];

/** Admin or Telegram Bot: Approve VIP Order */
export const approveOrder = asyncHandler(async (req: Request, res: Response) => {
  const botSecret = req.headers['x-bot-secret'];
  const validSecret = process.env.BOT_SECRET || 'happyhub_telegram_secret_2026';
  const isBot = botSecret === validSecret;
  const isAdminUser = req.user?.role === 'ADMIN';

  if (!isBot && !isAdminUser) {
    throw new ApiError(403, 'Unauthorized: Admin or Bot secret required');
  }

  const orderId = req.params.id;
  const order = await prisma.vipOrder.findUnique({
    where: { id: orderId },
    include: { user: true },
  });

  if (!order) {
    throw new ApiError(404, 'VIP order not found');
  }

  const planConfig = VIP_PLANS[order.plan] || VIP_PLANS.PLAN_15D || VIP_PLANS.MONTHLY;
  let newExpiresAt: Date | null = null;

  // Fetch fresh user from DB to ensure we have the exact current vipExpiresAt
  const freshUser = await prisma.user.findUnique({ where: { id: order.userId } });

  if (planConfig.durationDays !== null) {
    const currentExpiry = freshUser?.vipExpiresAt ? new Date(freshUser.vipExpiresAt) : null;
    // If user currently has active VIP with future expiry, add on top of existing remaining time
    const baseDate =
      currentExpiry && currentExpiry.getTime() > Date.now()
        ? currentExpiry
        : new Date();
    newExpiresAt = new Date(baseDate.getTime() + planConfig.durationDays * 24 * 60 * 60 * 1000);
  } else {
    // Lifetime VIP
    newExpiresAt = null;
  }

  const [updatedOrder, updatedUser] = await prisma.$transaction([
    prisma.vipOrder.update({
      where: { id: order.id },
      data: { status: 'COMPLETED' },
    }),
    prisma.user.update({
      where: { id: order.userId },
      data: {
        isVip: true,
        banned: false,
        vipExpiresAt: newExpiresAt,
      },
    }),
  ]);

  // Dispatch email notification to the user
  sendVipApprovedEmail(updatedUser.email, updatedUser.name || updatedUser.username, planConfig.name).catch((err) =>
    console.error('[VIP Approved Email Error]', err)
  );

  res.json({
    success: true,
    message: `VIP successfully approved for ${updatedUser.name || updatedUser.username}!`,
    order: updatedOrder,
    user: toSafeUser(updatedUser, { includeEmail: true }),
  });
});

/** Admin or Telegram Bot: Reject VIP Order */
export const rejectOrder = asyncHandler(async (req: Request, res: Response) => {
  const botSecret = req.headers['x-bot-secret'];
  const validSecret = process.env.BOT_SECRET || 'happyhub_telegram_secret_2026';
  const isBot = botSecret === validSecret;
  const isAdminUser = req.user?.role === 'ADMIN';

  if (!isBot && !isAdminUser) {
    throw new ApiError(403, 'Unauthorized: Admin or Bot secret required');
  }

  const orderId = req.params.id;
  const order = await prisma.vipOrder.findUnique({
    where: { id: orderId },
  });

  if (!order) {
    throw new ApiError(404, 'VIP order not found');
  }

  const updatedOrder = await prisma.vipOrder.update({
    where: { id: order.id },
    data: { status: 'REJECTED' },
  });

  res.json({
    success: true,
    message: 'VIP order has been rejected',
    order: updatedOrder,
  });
});

/** Get single VIP Order status (for live polling) */
export const getOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  const orderId = req.params.id;
  const order = await prisma.vipOrder.findUnique({
    where: { id: orderId },
    include: {
      user: {
        select: { id: true, isVip: true, vipExpiresAt: true, username: true },
      },
    },
  });

  if (!order) {
    throw new ApiError(404, 'VIP order not found');
  }

  res.json({
    orderId: order.id,
    status: order.status,
    plan: order.plan,
    amount: order.amount,
    isVip: order.user?.isVip || false,
    vipExpiresAt: order.user?.vipExpiresAt || null,
  });
});

/** Get current user's VIP status and active orders */
export const getStatus = [
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user!;
    const isVipActive =
      user.role === 'ADMIN' ||
      (Boolean(user.isVip) && (!user.vipExpiresAt || new Date(user.vipExpiresAt) > new Date()));

    const orders = await prisma.vipOrder.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    res.json({
      isVip: isVipActive,
      isAdmin: user.role === 'ADMIN',
      vipExpiresAt: user.vipExpiresAt,
      isLifetime: user.role === 'ADMIN' || (user.isVip && !user.vipExpiresAt),
      orders,
      plans: VIP_PLANS,
      merchantName: MERCHANT_NAME,
      bakongAccount: BAKONG_ACCOUNT,
      accountNumber: ACCOUNT_NUMBER,
      bankName: BANK_NAME,
    });
  }),
];
