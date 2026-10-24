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
 * Generate a secure Magic Upload URL with temporary JWT token, pre-filled Title and Tags.
 * Enables 1-click Auto-Upload to HappyHub directly from Telegram.
 */
async function generateMagicUploadUrl(caption?: string, defaultFileName?: string): Promise<{ magicUrl: string; title: string; tags: string[] }> {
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

  let baseUrl = (env.FRONTEND_URL || 'https://happy-hub-1tzq.onrender.com').replace(/\/+$/, '');
  if (baseUrl.includes('netlify.app') || baseUrl.includes('localhost')) {
    baseUrl = 'https://happy-hub-1tzq.onrender.com';
  }
  if (!adminUser) {
    return { magicUrl: `${baseUrl}/upload`, title, tags };
  }

  const token = jwt.sign(
    { userId: adminUser.id, role: adminUser.role },
    env.JWT_SECRET,
    { expiresIn: '2h' }
  );

  const queryParams = new URLSearchParams({
    token,
    title,
    tags: tags.join(','),
    auto: 'true',
  });

  return {
    magicUrl: `${baseUrl}/upload?${queryParams.toString()}`,
    title,
    tags,
  };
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

    // Instant delete message button
    if (data === 'del_self') {
      await callTelegram('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: '🗑️ បានលុបសាររួចរាល់',
      });
      if (cb.message) {
        await callTelegram('deleteMessage', {
          chat_id: cb.message.chat.id,
          message_id: cb.message.message_id,
        });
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

        // Do NOT delete original video or message when > 20MB (not uploaded yet)
        const { magicUrl, title: videoTitle } = await generateMagicUploadUrl(msg.caption, videoObj.file_name);

        await callTelegram('sendMessage', {
          chat_id: chatId,
          parse_mode: 'Markdown',
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: [
              [{ text: '⚡ បើក Auto-Upload លើ Website (HappyHub)', url: magicUrl }],
              [{ text: '🌐 ចូលទំព័រ Upload ផ្ទាល់លើ Website', url: 'https://happy-hub-1tzq.onrender.com/upload' }],
              [{ text: '🗑️ លុបសារនេះចេញ (Delete)', callback_data: 'del_self' }],
            ],
          },
          text: `⚠️ *File វីដេអូនេះមានទំហំធំ (${mb} MB)*\n\n` +
            `Telegram Bot API កំណត់ការទាញយកត្រឹមតែ *20 MB* ចុះក្រោមប៉ុណ្ណោះ ដូច្នេះ Bot មិនទាន់អាច Auto-Upload ដោយផ្ទាល់បានទេ (រក្សាទុក File វីដេអូដើមនៅដដែល មិនលុបឡើយ)។\n\n` +
            `🚀 *ប្រព័ន្ធ Magic Auto-Upload ត្រៀមរួចជាស្រេច:*\n` +
            `• ចំណងជើង: «*${videoTitle}*» (Auto-filled)\n` +
            `• សិទ្ធិ Admin: Auto-Login (មិនបាច់វាយលេខសម្ងាត់)\n` +
            `• គាំទ្រទំហំវីដេអូ: រហូតដល់ *500 MB+* ផ្ទាល់ទៅកាន់ Cloudflare R2!\n\n` +
            `👉 *សូមចុចប៊ូតុងខាងក្រោមដើម្បី Auto-Upload ភ្លាមៗ (សារនេះមិនលុបស្វ័យប្រវត្តិទេ ដើម្បីឱ្យ Admin អាចចុច Upload បានគ្រប់ពេល):*`,
        });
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

            const existingWatchUrl = `https://happy-hub-1tzq.onrender.com/watch/${existingVideo.id}`;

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

        const watchUrl = `https://happy-hub-1tzq.onrender.com/watch/${newVideo.id}`;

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
          const { magicUrl, title: videoTitle } = await generateMagicUploadUrl(msg.caption, videoObj.file_name);

          await callTelegram('sendMessage', {
            chat_id: chatId,
            parse_mode: 'Markdown',
            disable_web_page_preview: true,
            reply_markup: {
              inline_keyboard: [
                [{ text: '⚡ បើក Auto-Upload លើ Website (HappyHub)', url: magicUrl }],
                [{ text: '🌐 ចូលទំព័រ Upload ផ្ទាល់លើ Website', url: 'https://happy-hub-1tzq.onrender.com/upload' }],
                [{ text: '🗑️ លុបសារនេះចេញ (Delete)', callback_data: 'del_self' }],
              ],
            },
            text: `⚠️ *File វីដេអូនេះមានទំហំធំជាង 20 MB*\n\n` +
              `Telegram Bot API មិនអនុញ្ញាតឱ្យ Bot ទាញយក File ធំជាង 20 MB ឡើយ (File ដើមរក្សាទុកដដែល មិនលុបទេ)។\n\n` +
              `🚀 *ប្រព័ន្ធ Magic Auto-Upload ត្រៀមរួចជាស្រេច:*\n` +
              `• ចំណងជើង: «*${videoTitle}*» (Auto-filled)\n` +
              `• Auto-Login ជា Admin ដោយស្វ័យប្រវត្តិ\n` +
              `• គាំទ្រ File ធំៗរហូតដល់ *500 MB+* ផ្ទាល់ទៅកាន់ Cloudflare R2!\n\n` +
              `👉 *ចុចប៊ូតុងខាងក្រោមដើម្បី Auto-Upload ទៅ HappyHub ភ្លាមៗ (សារនេះមិនលុបស្វ័យប្រវត្តិទេ):*`,
          });
        } else {
          const sentErr = await callTelegram('sendMessage', {
            chat_id: chatId,
            reply_markup: {
              inline_keyboard: [
                [{ text: '🗑️ លុបសារនេះចេញ (Delete)', callback_data: 'del_self' }],
              ],
            },
            text: `❌ បរាជ័យក្នុងការ Upload វីដេអូ: ${uploadErr.message || 'Unknown error'}\n\n💡 ព័ត៌មានជំនួយ: Admin អាច Upload វីដេអូធំៗដោយផ្ទាល់នៅលើ HappyHub: https://happy-hub-1tzq.onrender.com/upload`,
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

    // Text message response (Commands like /start, /help, /upload, status)
    if (msg.text && chatId) {
      if (msg.text.startsWith('/upload')) {
        const { magicUrl } = await generateMagicUploadUrl();
        await callTelegram('sendMessage', {
          chat_id: chatId,
          parse_mode: 'Markdown',
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: [
              [{ text: '⚡ បើក Auto-Upload លើ Website (HappyHub)', url: magicUrl }],
              [{ text: '🌐 ចូលទំព័រ Upload ផ្ទាល់លើ Website', url: 'https://happy-hub-1tzq.onrender.com/upload' }],
            ],
          },
          text: `🚀 *ទំព័រ Upload ផ្ទាល់របស់ HappyHub (Admin Auto-Login)*\n\n` +
            `• គាំទ្រ File វីដេអូធំៗរហូតដល់ *500 MB+*\n` +
            `• ផ្ទុកផ្ទាល់ទៅកាន់ Cloudflare R2 លឿនបំផុត\n` +
            `• Login ជា Admin ដោយស្វ័យប្រវត្តិមិនបាច់វាយលេខសម្ងាត់!`,
        });
        return;
      }

      await callTelegram('sendMessage', {
        chat_id: chatId,
        parse_mode: 'Markdown',
        text: `👑 *សួស្តី Admin ${msg.from?.first_name || ''}!* (@${msg.from?.username || 'Admin'})\n\n` +
          `🤖 *របៀប Upload វីដេអូទៅ HappyHub:*\n` +
          `• ផ្ញើ File វីដេអូ (.mp4, .mov) មកកាន់ Bot នេះដោយផ្ទាល់\n` +
          `• អ្នកអាចសរសេរ Caption ភ្ជាប់ដើម្បីដាក់ចំណងជើង និង Tag (ឧទាហរណ៍៖ \`វីដេអូថ្មី #khmer #hd\`)\n` +
          `• បើ File ធំជាង 20MB ប្រព័ន្ធនឹងផ្តល់ Magic Link ដើម្បី Auto-Upload ភ្លាមៗ (ដល់ 500MB+)\n` +
          `• វាយពាក្យ \`/upload\` ដើម្បីបើកទំព័រ Upload ដោយស្វ័យប្រវត្តិ\n\n` +
          `⚡ *ប្រព័ន្ធដំណើរការ 24/7 នៅលើ Render Cloud*`,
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
              url: 'https://happy-hub-1tzq.onrender.com',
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
