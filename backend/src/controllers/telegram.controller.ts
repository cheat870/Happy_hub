import type { Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { VIP_PLANS } from './vip.controller';
import { sendVipApprovedEmail } from '../services/email.service';

const BOT_TOKEN = process.env.BOT_TOKEN || '8858324543:AAGlSpjfb_WP1FXCFjACY42AacRf3qMHdvA';
const ADMIN_ID = process.env.ADMIN_USER_ID || '1667275809';

/** Helper to call Telegram Bot API safely */
async function callTelegram(method: string, payload: Record<string, any>) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    console.error(`[Telegram API Error: ${method}]`, err);
    return null;
  }
}

/**
 * Handle incoming updates via Telegram Webhook (24/7 on Render)
 */
export async function handleTelegramWebhook(req: Request, res: Response) {
  // Always return 200 OK immediately to Telegram
  res.status(200).json({ ok: true });

  const update = req.body;
  if (!update) return;

  // Handle Callback Query (Inline button click)
  if (update.callback_query) {
    const cb = update.callback_query;
    const data = cb.data as string;
    if (!data) return;

    // Already processed button
    if (data === 'vip_done') {
      await callTelegram('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: 'ℹ️ Order នេះត្រូវបានដំណើរការរួចរាល់ហើយ!',
        show_alert: false,
      });
      return;
    }

    if (!data.startsWith('vip_approve:') && !data.startsWith('vip_reject:')) {
      return;
    }

    const [action, orderId] = data.split(':');
    const isApprove = action === 'vip_approve';
    const fromId = String(cb.from?.id || '');
    const fromUsername = (cb.from?.username || '').toLowerCase();

    // Verify Admin authorization
    const isAuthorizedAdmin =
      fromId === String(ADMIN_ID) ||
      fromUsername === 'cheat182006' ||
      fromUsername === 'sopheapsocheat4';

    if (!isAuthorizedAdmin) {
      await callTelegram('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: `⛔ អ្នកមិនមានសិទ្ធិអនុម័ត VIP ទេ! (Your ID: ${fromId})`,
        show_alert: true,
      });
      return;
    }

    // Stop button loading spinner immediately
    await callTelegram('answerCallbackQuery', {
      callback_query_id: cb.id,
      text: isApprove ? '⏳ កំពុងអនុម័ត VIP...' : '⏳ កំពុងបដិសេធ...',
    });

    try {
      const order = await prisma.vipOrder.findUnique({
        where: { id: orderId },
        include: { user: true },
      });

      if (!order) {
        await callTelegram('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: '⚠️ រកមិនឃើញ Order ID នេះក្នុងប្រព័ន្ធទេ!',
          show_alert: true,
        });
        return;
      }

      const adminName = cb.from?.username ? `@${cb.from.username}` : (cb.from?.first_name || 'Admin');
      const nowStr = new Date().toLocaleString('en-US', { timeZone: 'Asia/Phnom_Penh' });

      if (isApprove) {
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

        // Send email
        sendVipApprovedEmail(updatedUser.email, updatedUser.name || updatedUser.username, planConfig.name).catch(() => undefined);

        // Update inline button to APPROVED
        if (cb.message) {
          await callTelegram('editMessageReplyMarkup', {
            chat_id: cb.message.chat.id,
            message_id: cb.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [{ text: '✅ APPROVED (បានអនុម័តរួច)', callback_data: 'vip_done' }],
              ],
            },
          });

          const approvalNote = `\n\n━━━━━━━━━━━━━━━━\n👑 *APPROVED BY ADMIN (${adminName})*\n🕐 ${nowStr}\n🎉 VIP Member Activated!`;

          if (cb.message.caption) {
            await callTelegram('editMessageCaption', {
              chat_id: cb.message.chat.id,
              message_id: cb.message.message_id,
              caption: cb.message.caption + approvalNote,
              parse_mode: 'Markdown',
            });
          } else if (cb.message.text) {
            await callTelegram('editMessageText', {
              chat_id: cb.message.chat.id,
              message_id: cb.message.message_id,
              text: cb.message.text + approvalNote,
              parse_mode: 'Markdown',
            });
          }
        }

        await callTelegram('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: `✅ បានអនុម័ត VIP ជោគជ័យ! ${updatedUser.name || updatedUser.username} បានឡើង VIP ហើយ។`,
          show_alert: true,
        });

      } else {
        // Reject
        await prisma.vipOrder.update({
          where: { id: order.id },
          data: { status: 'FAILED' },
        });

        if (cb.message) {
          await callTelegram('editMessageReplyMarkup', {
            chat_id: cb.message.chat.id,
            message_id: cb.message.message_id,
            reply_markup: {
              inline_keyboard: [
                [{ text: '❌ REJECTED (បានបដិសេធ)', callback_data: 'vip_done' }],
              ],
            },
          });

          const rejectNote = `\n\n━━━━━━━━━━━━━━━━\n❌ *REJECTED BY ADMIN (${adminName})*\n🕐 ${nowStr}\n⚠️ Order Rejected.`;

          if (cb.message.caption) {
            await callTelegram('editMessageCaption', {
              chat_id: cb.message.chat.id,
              message_id: cb.message.message_id,
              caption: cb.message.caption + rejectNote,
              parse_mode: 'Markdown',
            });
          } else if (cb.message.text) {
            await callTelegram('editMessageText', {
              chat_id: cb.message.chat.id,
              message_id: cb.message.message_id,
              text: cb.message.text + rejectNote,
              parse_mode: 'Markdown',
            });
          }
        }

        await callTelegram('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: '❌ បានបដិសេធ Order VIP នេះរួចរាល់!',
          show_alert: true,
        });
      }
    } catch (err: any) {
      console.error('[Telegram Webhook Order Processing Error]', err);
      await callTelegram('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: `❌ Error: ${err.message || 'Server error'}`,
        show_alert: true,
      });
    }
  }
}

/** Automatically set Telegram Webhook on startup */
export async function registerTelegramWebhook() {
  const webhookUrl = 'https://happy-hub-1tzq.onrender.com/telegram/webhook';
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: webhookUrl,
        allowed_updates: ['callback_query', 'message'],
        drop_pending_updates: false,
      }),
    });
    const data = await res.json();
    console.log('🤖 [Telegram 24/7 Cloud Webhook Registered]:', data);
  } catch (err) {
    console.error('[Telegram Webhook Registration Failed]', err);
  }
}
