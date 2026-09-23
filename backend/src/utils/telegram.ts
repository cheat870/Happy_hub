/**
 * Telegram VIP Notification Utility
 * Sends instant payment proof & receipt alerts to Admin Telegram
 */

const BOT_TOKEN = process.env.BOT_TOKEN || '8097831299:AAGPZkq4fzjAjHgRjoHWjfinIXcxqKIsxHc';
const ADMIN_ID = process.env.ADMIN_USER_ID || '1667275809';
const LOG_CHANNEL_ID = process.env.LOG_CHANNEL_ID || '-1003835344190';

export interface TelegramVipAlertParams {
  userName: string;
  userEmail: string;
  userId: string;
  plan: string;
  amount: number;
  orderId: string;
  transactionId?: string;
  receiptUrl?: string;
  telegramContact?: string;
}

export async function sendTelegramVipAlert(params: TelegramVipAlertParams): Promise<boolean> {
  const { userName, userEmail, userId, plan, amount, orderId, transactionId, receiptUrl, telegramContact } = params;

  const caption = [
    '💎 *NEW VIP PAYMENT PROOF RECEIVED!*',
    '━━━━━━━━━━━━━━━━',
    `👤 *User:* ${userName}`,
    `📧 *Email:* \`${userEmail}\``,
    `🆔 *User ID:* \`${userId}\``,
    telegramContact ? `📱 *Telegram:* \`${telegramContact}\`` : '',
    `📦 *Plan:* ${plan} ($${amount.toFixed(2)} USD)`,
    `🧾 *Order ID:* \`${orderId}\``,
    transactionId ? `🔢 *Trans ID / Ref:* \`${transactionId}\`` : '',
    receiptUrl ? `🖼️ *Receipt Slip:* [View Slip](${receiptUrl})` : '',
    '━━━━━━━━━━━━━━━━',
    '⏳ *Status:* PENDING ADMIN APPROVAL (រង់ចាំការពិនិត្យ)',
    '👉 *Action:* សូមចុចប៊ូតុងខាងក្រោមដើម្បីអនុម័ត ឬបដិសេធ',
  ]
    .filter(Boolean)
    .join('\n');

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: '✅ Approve VIP / អនុម័ត', callback_data: `vip_approve:${orderId}` },
        { text: '❌ Reject / បដិសេធ', callback_data: `vip_reject:${orderId}` },
      ],
    ],
  };

  const targets = [ADMIN_ID, LOG_CHANNEL_ID].filter(Boolean);

  for (const chatId of targets) {
    try {
      if (receiptUrl && (receiptUrl.startsWith('http://') || receiptUrl.startsWith('https://'))) {
        const photoRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            photo: receiptUrl,
            caption,
            parse_mode: 'Markdown',
            reply_markup: replyMarkup,
          }),
        });
        const photoData: any = await photoRes.json();
        if (photoData?.ok) continue;
      }

      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: caption,
          parse_mode: 'Markdown',
          reply_markup: replyMarkup,
        }),
      });
    } catch (err) {
      console.error(`[Telegram Alert Error for ${chatId}]`, err);
    }
  }

  return true;
}
