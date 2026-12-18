import type { Request, Response } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { prisma } from '../config/prisma';
import { getR2Client, publicUrlFor, r2Bucket } from '../config/r2';
import { env, isR2Configured } from '../config/env';
import { VIP_PLANS } from './vip.controller';
import { sendVipApprovedEmail } from '../services/email.service';

const BOT_TOKEN = process.env.BOT_TOKEN || '8858324543:AAGlSpjfb_WP1FXCFjACY42AacRf3qMHdvA';
const ADMIN_ID = process.env.ADMIN_USER_ID || '1667275809';
const getPublicAppUrl = () => env.FRONTEND_URL.replace(/\/+$/, '');

/** Helper to call Telegram Bot API safely */
async function callTelegram(method: string, payload: Record<string, any>): Promise<any> {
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

const processedUpdates = new Set<string>();

/**
 * Upload a Telegram message's video thumbnail (always tiny, <100KB) to R2
 * so even >20MB videos can show and auto-attach their thumbnail on /upload.
 */
async function uploadTelegramThumbToR2(videoObj: any, adminUserId: string): Promise<string | undefined> {
  const thumbFileId = videoObj?.thumbnail?.file_id || videoObj?.thumb?.file_id;
  if (!thumbFileId || !isR2Configured()) return undefined;
  try {
    const thumbInfo = await callTelegram('getFile', { file_id: thumbFileId });
    const thumbPath = thumbInfo?.result?.file_path;
    if (!thumbPath) return undefined;
    const thumbRes = await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN}/${thumbPath}`);
    if (!thumbRes.ok) return undefined;
    const thumbBuf = Buffer.from(await thumbRes.arrayBuffer());
    const thumbKey = `thumbnails/${adminUserId}/${crypto.randomUUID()}-tg-thumb.jpg`;
    await getR2Client().send(
      new PutObjectCommand({
        Bucket: r2Bucket(),
        Key: thumbKey,
        Body: thumbBuf,
        ContentType: 'image/jpeg',
      })
    );
    return publicUrlFor(thumbKey);
  } catch (err) {
    console.warn('[Telegram Magic Thumb Upload Error]', err);
    return undefined;
  }
}

/**
 * Generate a secure Magic Upload URL with temporary JWT token, pre-filled Title, Tags, and Thumbnail.
 * Enables 1-click Auto-Upload to HappyHub directly from Telegram.
 */
async function generateMagicUploadUrl(
  caption?: string,
  defaultFileName?: string,
  videoObj?: any
): Promise<{ magicUrl: string; manualUrl: string; title: string; tags: string[]; thumbUrl?: string }> {
  let adminUser = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
    orderBy: { createdAt: 'asc' },
  });
  if (!adminUser) {
    adminUser = await prisma.user.findFirst({
      where: { username: { in: ['cheat182006', 'socheat', 'admin'] } },
    });
  }

  const rawCaption = (caption || '').trim();
  let title = rawCaption.split('\n')[0]?.trim();
  if (!title) {
    title = defaultFileName?.replace(/\.[^/.]+$/, '').replace(/_+/g, ' ') || `HappyHub Video ${new Date().toLocaleDateString('km-KH')}`;
  }
  if (title.length > 100) title = title.substring(0, 97) + '...';

  const tags: string[] = [];
  const tagMatches = rawCaption.match(/#(\w+)/g);
  if (tagMatches) {
    tags.push(...tagMatches.map((t: string) => t.replace('#', '').toLowerCase()).slice(0, 10));
  }

  const baseUrl = getPublicAppUrl();
  if (!adminUser) {
    return { magicUrl: `${baseUrl}/upload`, manualUrl: `${baseUrl}/upload`, title, tags };
  }

  const thumbUrl = videoObj ? await uploadTelegramThumbToR2(videoObj, adminUser.id) : undefined;

  const token = jwt.sign(
    { userId: adminUser.id, role: adminUser.role },
    env.JWT_SECRET,
    { expiresIn: '2h' }
  );

  const baseParams = new URLSearchParams({
    token,
    title,
    tags: tags.join(','),
  });
  if (thumbUrl) baseParams.set('thumb', thumbUrl);
  if (videoObj?.file_size) baseParams.set('size', String(videoObj.file_size));
  if (videoObj?.duration) baseParams.set('duration', String(videoObj.duration));
  if (videoObj?.file_name) baseParams.set('fileName', String(videoObj.file_name));

  const autoParams = new URLSearchParams(baseParams);
  autoParams.set('auto', 'true');

  return {
    magicUrl: `${baseUrl}/upload?${autoParams.toString()}`,
    manualUrl: `${baseUrl}/upload?${baseParams.toString()}`,
    title,
    tags,
    thumbUrl,
  };
}

/**
 * Render Rich Interactive Admin Menus inside Telegram
 */
async function renderBotMenu(
  view: 'main' | 'stats' | 'vip' | 'latest' | 'help',
  chatId: number | string,
  messageId?: number,
  adminName: string = 'Admin'
) {
  const { magicUrl } = await generateMagicUploadUrl();

  let text = '';
  let replyMarkup: any = {};

  if (view === 'main') {
    text =
      `👑 *HappyHub VIP & Admin Command Center*\n\n` +
      `សួស្តី *${adminName}*! សូមជ្រើសរើសមុខងារខាងក្រោមដើម្បីគ្រប់គ្រង HappyHub ឬ Upload វីដេអូ៖\n\n` +
      `• ⚡ *Auto-Upload:* បើកទំព័រ Upload ដោយ Auto-Login ជា Admin ភ្លាមៗ\n` +
      `• 📁 *Batch Upload:* Upload វីដេអូច្រើន (5, 10, 20+) ក្នុងពេលតែមួយ\n` +
      `• 📊 *Stats:* ពិនិត្យស្ថិតិចំនួនវីដេអូ, Views, សមាជិក VIP សរុប\n` +
      `• 🎬 *Latest:* មើលបញ្ជីវីដេអូដែលទើបតែបង្ហោះចុងក្រោយ\n\n` +
      `⚡ _ប្រព័ន្ធដំណើរការ 24/7 នៅលើ Render Cloud & Cloudflare R2_`;

    replyMarkup = {
      inline_keyboard: [
        [
          { text: '⚡ Auto-Upload វីដេអូ', url: magicUrl },
          { text: '📁 Batch Upload ច្រើន', url: `${getPublicAppUrl()}/upload` },
        ],
        [
          { text: '📊 ស្ថិតិគេហទំព័រ (Stats)', callback_data: 'menu:stats' },
          { text: '🎬 វីដេអូចុងក្រោយ (Latest)', callback_data: 'menu:latest' },
        ],
        [
          { text: '💡 ជំនួយ & របៀបប្រើ', callback_data: 'menu:help' },
          { text: '🗑️ លុបសារ (Delete)', callback_data: 'del_self' },
        ],
      ],
    };
  } else if (view === 'stats') {
    const [totalVideos, viewsAgg, totalUsers, vipUsers, pendingVip] = await Promise.all([
      prisma.video.count(),
      prisma.video.aggregate({ _sum: { views: true } }),
      prisma.user.count(),
      prisma.user.count({ where: { isVip: true } }),
      prisma.vipOrder.count({ where: { status: 'PENDING' } }),
    ]);
    const totalViews = viewsAgg._sum.views || 0;

    text =
      `📊 *ស្ថិតិគេហទំព័រ HappyHub (Live Analytics)*\n\n` +
      `🎥 *វីដេអូទាំងអស់:* \`${totalVideos.toLocaleString()}\` វីដេអូ\n` +
      `👁️ *ចំនួនទស្សនាសរុប:* \`${totalViews.toLocaleString()}\` ដង\n` +
      `👥 *អ្នកប្រើប្រាស់សរុប:* \`${totalUsers.toLocaleString()}\` នាក់\n` +
      `👑 *សមាជិក VIP សកម្ម:* \`${vipUsers.toLocaleString()}\` នាក់\n` +
      `⏳ *VIP កំពុងរង់ចាំអនុម័ត:* \`${pendingVip}\` orders\n\n` +
      `_ទិន្នន័យផ្ទាល់ពី Neon PostgreSQL Database_`;

    replyMarkup = {
      inline_keyboard: [
        [
          { text: '⚡ Auto-Upload វីដេអូ', url: magicUrl },
          { text: '📁 Batch Upload', url: `${getPublicAppUrl()}/upload` },
        ],
        [
          { text: '🔄 Refresh ស្ថិតិ', callback_data: 'menu:stats' },
          { text: '🔙 ត្រឡប់ទៅ Menu មេ', callback_data: 'menu:main' },
        ],
      ],
    };
  } else if (view === 'vip') {
    const pendingOrders = await prisma.vipOrder.findMany({
      where: { status: 'PENDING' },
      include: { user: true },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    if (pendingOrders.length === 0) {
      text =
        `👑 *ពិនិត្យការស្នើសុំ VIP (Pending Orders)*\n\n` +
        `✅ *គ្មានការស្នើសុំ VIP កំពុងរង់ចាំទេ!* (រាល់ការទូទាត់ទាំងអស់ត្រូវបានអនុម័តរួចរាល់)\n\n` +
        `ពេលមានអ្នកទិញ VIP តាម KHQR ប្រព័ន្ធនឹងផ្ញើសារ Alert មកកាន់ Telegram នេះភ្លាមៗដោយស្វ័យប្រវត្តិ។`;

      replyMarkup = {
        inline_keyboard: [
          [
            { text: '🔄 ពិនិត្យឡើងវិញ', callback_data: 'menu:vip' },
            { text: '🔙 ត្រឡប់ទៅ Menu មេ', callback_data: 'menu:main' },
          ],
        ],
      };
    } else {
      text = `👑 *បញ្ជីការស្នើសុំ VIP កំពុងរង់ចាំ (${pendingOrders.length}):*\n\n`;
      const keyboardRows: any[] = [];

      for (const order of pendingOrders) {
        const username = order.user?.username || order.user?.name || 'Unknown';
        const planName = order.plan;
        const amount = order.amount;
        text += `• Order: \`${order.id.slice(0, 8)}\` | User: @${username} | Plan: *${planName}* ($${amount})\n`;
        keyboardRows.push([
          { text: `✅ Approve @${username}`, callback_data: `vip_approve:${order.id}` },
          { text: `❌ Reject`, callback_data: `vip_reject:${order.id}` },
        ]);
      }

      keyboardRows.push([
        { text: '🔄 Refresh', callback_data: 'menu:vip' },
        { text: '🔙 ត្រឡប់ទៅ Menu មេ', callback_data: 'menu:main' },
      ]);

      replyMarkup = { inline_keyboard: keyboardRows };
    }
  } else if (view === 'latest') {
    const latestVideos = await prisma.video.findMany({
      where: { status: 'READY' },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, title: true, views: true, isVipOnly: true },
    });

    if (latestVideos.length === 0) {
      text = `🎬 *វីដេអូដែលទើបបង្ហោះចុងក្រោយ*\n\nមិនទាន់មានវីដេអូក្នុងប្រព័ន្ធនៅឡើយទេ។`;
      replyMarkup = {
        inline_keyboard: [
          [
            { text: '⚡ Auto-Upload វីដេអូដំបូង', url: magicUrl },
            { text: '🔙 ត្រឡប់ទៅ Menu មេ', callback_data: 'menu:main' },
          ],
        ],
      };
    } else {
      text = `🎬 *វីដេអូដែលទើបបង្ហោះចុងក្រោយ ៥ វីដេអូ:*\n\n`;
      const keyboardRows: any[] = [];
      for (const v of latestVideos) {
        const vipTag = v.isVipOnly ? '👑 VIP' : '🆓 Free';
        text += `• *${v.title.slice(0, 32)}* [${vipTag}] - 👁️ ${v.views} views\n`;
        keyboardRows.push([
          { text: `▶️ ${v.title.slice(0, 24)}...`, url: `${getPublicAppUrl()}/watch/${v.id}` },
        ]);
      }
      keyboardRows.push([
        { text: '⚡ Auto-Upload ថ្មី', url: magicUrl },
        { text: '🔙 ត្រឡប់ទៅ Menu មេ', callback_data: 'menu:main' },
      ]);
      replyMarkup = { inline_keyboard: keyboardRows };
    }
  } else if (view === 'help') {
    text =
      `💡 *ការណែនាំអំពីរបៀបប្រើប្រាស់ Bot & HappyHub:*\n\n` +
      `1️⃣ *Upload វីដេអូក្រោម 20 MB:*\n` +
      `   • ផ្ញើ File វីដេអូ (.mp4, .mov) មកកាន់ Bot នេះផ្ទាល់\n` +
      `   • ដាក់ Caption ដើម្បីបញ្ជាក់ចំណងជើង និង Tag (ឧទាហរណ៍៖ \`Video #khmer #hd\`)\n` +
      `   • Bot នឹង Upload ឡើង Cloudflare R2 ដោយស្វ័យប្រវត្តិ!\n\n` +
      `2️⃣ *Upload វីដេអូធំៗ (ដល់ 500 MB+):*\n` +
      `   • ចុចលើប៊ូតុង «⚡ Auto-Upload វីដេអូ»\n` +
      `   • Website នឹងបើកឡើង ហើយ Auto-Login ជា Admin ភ្លាមៗ\n` +
      `   • ជ្រើសរើស File វីដេអូធំៗ Upload បានលឿនបំផុត\n\n` +
      `3️⃣ *Batch Multi-Upload (Upload ច្រើនក្នុងពេលតែមួយ):*\n` +
      `   • លើទំព័រ Upload បងអាចជ្រើសរើស ឬ Drag & Drop ម្ដង 5, 10, 20+ វីដេអូ ហើយចុច Upload All តែម្ដង!\n\n` +
      `4️⃣ *បញ្ជា Commands លើ Telegram:*\n` +
      `   • \`/menu\` - មេម៉ឺនុយគ្រប់គ្រង\n` +
      `   • \`/upload\` - បើកទំព័រ Upload\n` +
      `   • \`/multiupload\` - Upload ច្រើនក្នុងពេលតែមួយ\n` +
      `   • \`/stats\` - មើលស្ថិតិគេហទំព័រ\n` +
      `   • \`/latest\` - វីដេអូចុងក្រោយ`;

    replyMarkup = {
      inline_keyboard: [
        [
          { text: '⚡ Auto-Upload វីដេអូ', url: magicUrl },
          { text: '🔙 ត្រឡប់ទៅ Menu មេ', callback_data: 'menu:main' },
        ],
      ],
    };
  }

  if (messageId) {
    const editRes = await callTelegram('editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: replyMarkup,
    });
    if (!editRes?.ok) {
      await callTelegram('sendMessage', {
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
        disable_web_page_preview: true,
        reply_markup: replyMarkup,
      });
    }
  } else {
    await callTelegram('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: replyMarkup,
    });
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

  const dedupeKey = `${update.update_id || ''}_${update.message?.message_id || update.callback_query?.id || ''}`;
  if (dedupeKey !== '_' && processedUpdates.has(dedupeKey)) {
    return;
  }
  if (dedupeKey !== '_') {
    processedUpdates.add(dedupeKey);
    if (processedUpdates.size > 1000) {
      const first = processedUpdates.values().next().value;
      if (first) processedUpdates.delete(first);
    }
  }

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

    // Instant delete message button (optionally also deletes original video message)
    if (data === 'del_self' || data.startsWith('del_both:')) {
      await callTelegram('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: data.startsWith('del_both:') ? '🗑️ បានលុបសារ និងវីដេអូដើមរួចរាល់' : '🗑️ បានលុបសាររួចរាល់',
      });
      if (cb.message) {
        await callTelegram('deleteMessage', {
          chat_id: cb.message.chat.id,
          message_id: cb.message.message_id,
        });
        if (data.startsWith('del_both:')) {
          const origId = Number(data.split(':')[1]);
          if (origId) {
            await callTelegram('deleteMessage', {
              chat_id: cb.message.chat.id,
              message_id: origId,
            });
          }
        }
      }
      return;
    }

    // Interactive Menu navigation callback buttons
    if (data.startsWith('menu:')) {
      const view = (data.split(':')[1] || 'main') as any;
      await callTelegram('answerCallbackQuery', {
        callback_query_id: cb.id,
      });
      if (cb.message) {
        const adminName = cb.from?.first_name || cb.from?.username || 'Admin';
        await renderBotMenu(view, cb.message.chat.id, cb.message.message_id, adminName);
      }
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

  // Handle Incoming Telegram Message (Video upload / Admin commands)
  if (update.message) {
    const msg = update.message;
    const fromId = String(msg.from?.id || '');
    const fromUsername = (msg.from?.username || '').toLowerCase();
    const chatId = msg.chat?.id;

    // Verify Admin authorization
    const isAuthorizedAdmin =
      fromId === String(ADMIN_ID) ||
      fromUsername === 'cheat182006' ||
      fromUsername === 'sopheapsocheat4';

    if (!isAuthorizedAdmin) {
      if (chatId) {
        await callTelegram('sendMessage', {
          chat_id: chatId,
          text: `⛔ សួស្តី! Bot នេះដំណើរការសម្រាប់តែ Admin នៃ HappyHub ប៉ុណ្ណោះ។ (Your Telegram ID: ${fromId})`,
        });
      }
      return;
    }

    // Check for Video or Video Document
    const videoObj =
      msg.video ||
      (msg.document && (msg.document.mime_type?.startsWith('video/') || msg.document.file_name?.match(/\.(mp4|mov|mkv|webm|avi)$/i))
        ? msg.document
        : null);

    if (videoObj && chatId) {
      const safeDelete = async (messageId?: number) => {
        if (!messageId || !chatId) return;
        try {
          await callTelegram('deleteMessage', { chat_id: chatId, message_id: messageId });
        } catch {
          // ignore
        }
      };

      const MAX_TELEGRAM_DOWNLOAD_BYTES = 20 * 1024 * 1024; // 20 MB Telegram Bot API limit
      const fileSize = Number(videoObj.file_size || 0);

      // Check if file exceeds Telegram 20MB limit
      if (fileSize > MAX_TELEGRAM_DOWNLOAD_BYTES) {
        const mb = (fileSize / (1024 * 1024)).toFixed(1);

        const { magicUrl, manualUrl, title: videoTitle, thumbUrl } = await generateMagicUploadUrl(msg.caption, videoObj.file_name, videoObj);

        const sentBig = await callTelegram('sendMessage', {
          chat_id: chatId,
          parse_mode: 'Markdown',
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: [
              [{ text: '⚡ បើក Auto-Upload លើ Website (HappyHub)', url: magicUrl }],
              [{ text: '🌐 ចូលទំព័រ Upload ផ្ទាល់លើ Website', url: manualUrl }],
              [{ text: '🗑️ លុបសារ និងវីដេអូចេញ (Delete)', callback_data: `del_both:${msg.message_id}` }],
            ],
          },
          text: `⚠️ *File វីដេអូនេះមានទំហំធំ (${mb} MB)*\n\n` +
            `Telegram Bot API កំណត់ការទាញយកត្រឹមតែ *20 MB* ចុះក្រោមប៉ុណ្ណោះ ដូច្នេះ Bot មិនទាន់អាច Auto-Upload ដោយផ្ទាល់បានទេ។\n\n` +
            `🚀 *ប្រព័ន្ធ Magic Auto-Upload ត្រៀមរួចជាស្រេច:*\n` +
            `• ចំណងជើង: «*${videoTitle}*» (Auto-filled)\n` +
            (thumbUrl ? `• រូបភាព Thumbnail: ✅ ទាញរួចរាល់ (Auto-attached on Website)\n` : '') +
            `• សិទ្ធិ Admin: Auto-Login (មិនបាច់វាយលេខសម្ងាត់)\n` +
            `• គាំទ្រទំហំវីដេអូ: រហូតដល់ *500 MB+* ផ្ទាល់ទៅកាន់ Cloudflare R2!\n\n` +
            `⏳ _សារនេះ និងវីដេអូដើមនឹងត្រូវលុបចេញដោយស្វ័យប្រវត្តិក្នុងរយៈពេល ៦០ វិនាទី (១ នាទី) ឬចុចប៊ូតុងខាងក្រោមដើម្បីលុបភ្លាមៗ_`,
        });

        setTimeout(async () => {
          await safeDelete(msg.message_id);
          await safeDelete(sentBig?.result?.message_id);
        }, 60000);
        return;
      }

      // Notify Admin processing started
      const progressMsg = await callTelegram('sendMessage', {
        chat_id: chatId,
        text: '⏳ កំពុងទទួល និងដំណើរការវីដេអូទៅកាន់ HappyHub... សូមរង់ចាំបន្តិច!',
      });

      try {
        const fileId = videoObj.file_id;
        const fileInfo = await callTelegram('getFile', { file_id: fileId });
        const filePath = fileInfo?.result?.file_path;

        if (!filePath) {
          const desc = fileInfo?.description || 'Could not retrieve video file path from Telegram';
          if (desc.toLowerCase().includes('too big')) {
            throw new Error('FILE_TOO_BIG');
          }
          throw new Error(desc);
        }

        // Fetch direct download stream
        const downloadUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${filePath}`;
        const fileRes = await fetch(downloadUrl);
        if (!fileRes.ok) {
          throw new Error(`Failed to download video from Telegram: ${fileRes.statusText}`);
        }
        const buffer = Buffer.from(await fileRes.arrayBuffer());

        // Locate Admin User in DB
        let adminUser = await prisma.user.findFirst({
          where: { role: 'ADMIN' },
          orderBy: { createdAt: 'asc' },
        });
        if (!adminUser) {
          adminUser = await prisma.user.findFirst({
            where: { username: { in: ['cheat182006', 'socheat', 'admin'] } },
          });
        }
        if (!adminUser) {
          throw new Error('No Admin account found in HappyHub database');
        }

        // Parse Caption: title, tags, description
        const rawCaption = (msg.caption || '').trim();
        let title = rawCaption.split('\n')[0]?.trim();
        if (!title) {
          title = videoObj.file_name?.replace(/\.[^/.]+$/, '').replace(/_+/g, ' ') || `HappyHub Video ${new Date().toLocaleDateString('km-KH')}`;
        }
        if (title.length > 100) title = title.substring(0, 97) + '...';

        // Anti-Duplicate Check: Prevent uploading the exact same video twice
        if (videoObj.file_size) {
          const existingVideo = await prisma.video.findFirst({
            where: {
              userId: adminUser.id,
              fileSize: BigInt(videoObj.file_size),
              ...(videoObj.duration ? { duration: videoObj.duration } : {}),
            },
          });

          if (existingVideo) {
            await safeDelete(msg.message_id);
            await safeDelete(progressMsg?.result?.message_id);

            const existingWatchUrl = `${getPublicAppUrl()}/watch/${existingVideo.id}`;

            const sentDup = await callTelegram('sendMessage', {
              chat_id: chatId,
              parse_mode: 'Markdown',
              disable_web_page_preview: true,
              reply_markup: {
                inline_keyboard: [
                  [{ text: '📺 មើលវីដេអូនៅលើ HappyHub', url: existingWatchUrl }],
                  [{ text: '🗑️ លុបសារនេះចេញ (Delete)', callback_data: 'del_self' }],
                ],
              },
              text: `⚠️ *វីដេអូនេះធ្លាប់បាន Upload រួចហើយនៅលើ HappyHub!* 👑\n\n` +
                `🎬 *ចំណងជើង:* ${existingVideo.title}\n` +
                `⏱️ *រយៈពេល:* ${existingVideo.duration || 0} វិនាទី\n` +
                `ℹ️ ប្រព័ន្ធមិនអនុញ្ញាតឱ្យ Upload វីដេអូដដែលៗស្ទួនគ្នា ២ ដងឡើយ។\n\n` +
                `📺 *តំណភ្ជាប់ទស្សនាដែលមានស្រាប់:* [ចុចមើលវីដេអូនៅលើ HappyHub](${existingWatchUrl})\n` +
                `🔗 \`${existingWatchUrl}\`\n\n` +
                `⏳ _សារនេះនឹងត្រូវលុបចេញដោយស្វ័យប្រវត្តិក្នុ​ងរយៈពេល ៦០ វិនាទី..._`,
            });

            if (sentDup?.result?.message_id) {
              setTimeout(async () => {
                await safeDelete(sentDup.result.message_id);
              }, 60000);
            }
            return;
          }
        }

        const safeName = (videoObj.file_name || 'video.mp4').replace(/[^a-zA-Z0-9._-]+/g, '_');
        const storageKey = `videos/${adminUser.id}/${crypto.randomUUID()}-${safeName}`;
        let videoUrl = downloadUrl;

        // If R2 is configured, persist to Cloudflare R2
        if (isR2Configured()) {
          const r2 = getR2Client();
          await r2.send(
            new PutObjectCommand({
              Bucket: r2Bucket(),
              Key: storageKey,
              Body: buffer,
              ContentType: videoObj.mime_type || 'video/mp4',
            })
          );
          videoUrl = publicUrlFor(storageKey);
        }

        // Handle optional thumbnail
        let thumbnailUrl: string | null = null;
        if (videoObj.thumb?.file_id && isR2Configured()) {
          try {
            const thumbInfo = await callTelegram('getFile', { file_id: videoObj.thumb.file_id });
            const thumbPath = thumbInfo?.result?.file_path;
            if (thumbPath) {
              const thumbRes = await fetch(`https://api.telegram.org/file/bot${BOT_TOKEN}/${thumbPath}`);
              if (thumbRes.ok) {
                const thumbBuf = Buffer.from(await thumbRes.arrayBuffer());
                const thumbKey = `thumbnails/${adminUser.id}/${crypto.randomUUID()}-thumb.jpg`;
                await getR2Client().send(
                  new PutObjectCommand({
                    Bucket: r2Bucket(),
                    Key: thumbKey,
                    Body: thumbBuf,
                    ContentType: 'image/jpeg',
                  })
                );
                thumbnailUrl = publicUrlFor(thumbKey);
              }
            }
          } catch (tErr) {
            console.warn('[Telegram Thumb Upload Error]', tErr);
          }
        }

        const tags: string[] = [];
        const tagMatches = rawCaption.match(/#(\w+)/g);
        if (tagMatches) {
          tags.push(...tagMatches.map((t: string) => t.replace('#', '').toLowerCase()).slice(0, 10));
        }

        const newVideo = await prisma.video.create({
          data: {
            userId: adminUser.id,
            title,
            description: rawCaption || 'Uploaded directly via Telegram Bot @HappyHubBot',
            videoUrl,
            thumbnailUrl,
            storageKey,
            duration: videoObj.duration || null,
            fileSize: videoObj.file_size ? BigInt(videoObj.file_size) : null,
            tags,
            visibility: 'PUBLIC',
            status: 'READY',
            isVipOnly: true,
          },
        });

        const watchUrl = `${getPublicAppUrl()}/watch/${newVideo.id}`;

        // 1. Delete original video message sent by Admin
        await safeDelete(msg.message_id);

        // 2. Delete temporary progress message
        await safeDelete(progressMsg?.result?.message_id);

        const sentSuccess = await callTelegram('sendMessage', {
          chat_id: chatId,
          parse_mode: 'Markdown',
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: [
              [{ text: '📺 មើលវីដេអូនៅលើ HappyHub', url: watchUrl }],
              [{ text: '🗑️ លុបសារនេះចេញ (Delete)', callback_data: 'del_self' }],
            ],
          },
          text: `🎉 *វីដេអូត្រូវបានបង្ហោះជោគជ័យទៅកាន់ HappyHub!* 👑\n\n` +
            `🎬 *ចំណងជើង:* ${title}\n` +
            `⏱️ *រយៈពេល:* ${newVideo.duration || 0} វិនាទី\n` +
            `💎 *ប្រភេទ:* VIP Exclusive 1080p\n` +
            `🔒 *សុវត្ថិភាព:* Link Preview ត្រូវបានបិទ (គ្មានរូបភាព Thumbnail បង្ហាញក្នុង Telegram ទេ)\n\n` +
            `📺 *តំណភ្ជាប់ទស្សនា:* [ចុចមើលវីដេអូនៅលើ HappyHub](${watchUrl})\n` +
            `🔗 \`${watchUrl}\`\n\n` +
            `⏳ _សារនេះនឹងត្រូវលុបចេញដោយស្វ័យប្រវត្តិក្នុងរយៈពេល ៦០ វិនាទី (ឬចុចប៊ូតុងខាងក្រោមដើម្បីលុបភ្លាមៗ)_`,
        });

        if (sentSuccess?.result?.message_id) {
          setTimeout(async () => {
            await safeDelete(sentSuccess.result.message_id);
          }, 60000);
        }
      } catch (uploadErr: any) {
        console.error('[Telegram Video Upload Error]', uploadErr);
        // Only delete temporary progress message, do not delete original video on error
        await safeDelete(progressMsg?.result?.message_id);

        if (uploadErr.message === 'FILE_TOO_BIG' || uploadErr.message?.toLowerCase().includes('too big')) {
          const { magicUrl, manualUrl, title: videoTitle, thumbUrl } = await generateMagicUploadUrl(msg.caption, videoObj.file_name, videoObj);

          const sentBigCatch = await callTelegram('sendMessage', {
            chat_id: chatId,
            parse_mode: 'Markdown',
            disable_web_page_preview: true,
            reply_markup: {
              inline_keyboard: [
                [{ text: '⚡ បើក Auto-Upload លើ Website (HappyHub)', url: magicUrl }],
                [{ text: '🌐 ចូលទំព័រ Upload ផ្ទាល់លើ Website', url: manualUrl }],
                [{ text: '🗑️ លុបសារ និងវីដេអូចេញ (Delete)', callback_data: `del_both:${msg.message_id}` }],
              ],
            },
            text: `⚠️ *File វីដេអូនេះមានទំហំធំជាង 20 MB*\n\n` +
              `Telegram Bot API មិនអនុញ្ញាតឱ្យ Bot ទាញយក File ធំជាង 20 MB ឡើយ។\n\n` +
              `🚀 *ប្រព័ន្ធ Magic Auto-Upload ត្រៀមរួចជាស្រេច:*\n` +
              `• ចំណងជើង: «*${videoTitle}*» (Auto-filled)\n` +
              (thumbUrl ? `• រូបភាព Thumbnail: ✅ ទាញរួចរាល់ (Auto-attached on Website)\n` : '') +
              `• Auto-Login ជា Admin ដោយស្វ័យប្រវត្តិ\n` +
              `• គាំទ្រ File ធំៗរហូតដល់ *500 MB+* ផ្ទាល់ទៅកាន់ Cloudflare R2!\n\n` +
              `⏳ _សារនេះ និងវីដេអូដើមនឹងត្រូវលុបចេញដោយស្វ័យប្រវត្តិក្នុងរយៈពេល ៦០ វិនាទី (១ នាទី) ឬចុចប៊ូតុងខាងក្រោមដើម្បីលុបភ្លាមៗ_`,
          });

          setTimeout(async () => {
            await safeDelete(msg.message_id);
            await safeDelete(sentBigCatch?.result?.message_id);
          }, 60000);
        } else {
          const sentErr = await callTelegram('sendMessage', {
            chat_id: chatId,
            reply_markup: {
              inline_keyboard: [
                [{ text: '🗑️ លុបសារនេះចេញ (Delete)', callback_data: 'del_self' }],
              ],
            },
            text: `❌ បរាជ័យក្នុងការ Upload វីដេអូ: ${uploadErr.message || 'Unknown error'}\n\n💡 ព័ត៌មានជំនួយ: Admin អាច Upload វីដេអូធំៗដោយផ្ទាល់នៅលើ HappyHub: ${getPublicAppUrl()}/upload`,
          });
          if (sentErr?.result?.message_id) {
            setTimeout(async () => {
              await safeDelete(sentErr.result.message_id);
            }, 60000);
          }
        }
      }
      return;
    }

    // Text message response (Commands like /start, /menu, /help, /upload, /multiupload, /stats, /vip, /latest, /web)
    if (msg.text && chatId) {
      const t = msg.text.trim();
      const adminName = msg.from?.first_name || msg.from?.username || 'Admin';

      if (t === '/start' || t === '/menu') {
        await renderBotMenu('main', chatId, undefined, adminName);
        return;
      }

      if (t.startsWith('/upload')) {
        const { magicUrl } = await generateMagicUploadUrl();
        await callTelegram('sendMessage', {
          chat_id: chatId,
          parse_mode: 'Markdown',
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: [
              [{ text: '⚡ បើក Auto-Upload លើ Website (HappyHub)', url: magicUrl }],
              [{ text: '🌐 ចូលទំព័រ Upload ផ្ទាល់លើ Website', url: `${getPublicAppUrl()}/upload` }],
              [{ text: '🔙 ត្រឡប់ទៅ Menu មេ', callback_data: 'menu:main' }],
            ],
          },
          text: `🚀 *ទំព័រ Upload ផ្ទាល់របស់ HappyHub (Admin Auto-Login)*\n\n` +
            `• គាំទ្រ File វីដេអូធំៗរហូតដល់ *500 MB+*\n` +
            `• ផ្ទុកផ្ទាល់ទៅកាន់ Cloudflare R2 លឿនបំផុត\n` +
            `• Login ជា Admin ដោយស្វ័យប្រវត្តិមិនបាច់វាយលេខសម្ងាត់!`,
        });
        return;
      }

      if (t.startsWith('/multiupload') || t.startsWith('/batch')) {
        await callTelegram('sendMessage', {
          chat_id: chatId,
          parse_mode: 'Markdown',
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: [
              [{ text: '📁 បើកទំព័រ Batch Multi-Upload', url: `${getPublicAppUrl()}/upload` }],
              [{ text: '🔙 ត្រឡប់ទៅ Menu មេ', callback_data: 'menu:main' }],
            ],
          },
          text: `📁 *មុខងារ Upload វីដេអូច្រើនក្នុងពេលតែមួយ (Batch Multi-Upload)*\n\n` +
            `• ជ្រើសរើសវីដេអូម្ដង 5, 10, 20+ ក្នុងពេលតែមួយ\n` +
            `• កែចំណងជើង (Title) ដោយឡែកពីគ្នាតាមចិត្ត\n` +
            `• របារភាគរយ Live Progress % លើវីដេអូនីមួយៗ!`,
        });
        return;
      }

      if (t.startsWith('/stats')) {
        await renderBotMenu('stats', chatId, undefined, adminName);
        return;
      }

      if (t.startsWith('/latest')) {
        await renderBotMenu('latest', chatId, undefined, adminName);
        return;
      }

      if (t.startsWith('/help')) {
        await renderBotMenu('help', chatId, undefined, adminName);
        return;
      }

      // Any other text message -> Render Main Menu
      await renderBotMenu('main', chatId, undefined, adminName);
      return;
    }
  }
}

/** Automatically set Telegram Webhook on startup */
export async function registerTelegramWebhook() {
  const appUrl = getPublicAppUrl();
  const webhookUrl = `${appUrl}/telegram/webhook`;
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

    // Register native Telegram Bot Command Menu
    try {
      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setMyCommands`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commands: [
            { command: 'menu', description: '📱 បើកមេម៉ឺនុយគ្រប់គ្រង (Admin Menu)' },
            { command: 'upload', description: '⚡ បើកទំព័រ Upload វីដេអូ (Auto-Login)' },
            { command: 'multiupload', description: '📁 Upload វីដេអូច្រើនក្នុងពេលតែមួយ' },
            { command: 'stats', description: '📊 ស្ថិតិគេហទំព័រ (Stats & Analytics)' },
            { command: 'latest', description: '🎬 មើលវីដេអូដែលទើបបង្ហោះចុងក្រោយ' },
            { command: 'help', description: '💡 ជំនួយ និងរបៀបប្រើប្រាស់' },
          ],
        }),
      });
      console.log('🤖 [Telegram Bot Command List Registered]');
    } catch {
      // ignore
    }

    // Update default Telegram Chat Menu Button to open HappyHub WebApp directly
    try {
      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setChatMenuButton`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          menu_button: {
            type: 'web_app',
            text: '⚡ HappyHub Web',
            web_app: {
              url: appUrl,
            },
          },
        }),
      });
      console.log('🤖 [Telegram WebApp Menu Button Configured to Render]');
    } catch {
      // ignore
    }
  } catch (err) {
    console.error('[Telegram Webhook Registration Failed]', err);
  }
}
