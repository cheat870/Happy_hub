import nodemailer from 'nodemailer';
import { env } from '../config/env';

const hasSmtp = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
  if (!hasSmtp) {
    // Dev fallback: no mail server configured, surface the link in the server logs.
    console.log(`[email:dev] Password reset link for ${to}: ${resetUrl}`);
    return;
  }
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: 'Reset your VideoHub password',
    text: `We received a request to reset your password. Open this link to continue:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
  });
}

export async function sendVipApprovedEmail(to: string, userName: string, planName: string): Promise<void> {
  if (!hasSmtp) {
    console.log(`[email:dev] VIP Approved email for ${to} (${userName}): Plan ${planName}`);
    return;
  }
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: '🎉 Congratulations! Your HappyHub VIP is Activated 👑',
    html: `
      <div style="font-family: sans-serif; background: #18181b; color: #f4f4f5; padding: 24px; border-radius: 12px; max-width: 600px;">
        <h2 style="color: #fbbf24; margin-top: 0;">👑 HappyHub VIP Activated!</h2>
        <p>សួស្ដី <b>${userName}</b>,</p>
        <p>Admin បានពិនិត្យវិក្កយបត្រ និងអនុម័តកញ្ចប់ <b>${planName}</b> ជូនអ្នករួចរាល់ហើយ!</p>
        <p>ឥឡូវនេះអ្នកអាចទស្សនាវីដេអូកម្រិតច្បាស់ និង Download Full HD 1080p ដោយឥតដែនកំណត់។</p>
        <div style="margin-top: 24px;">
          <a href="https://happy-hub-1tzq.onrender.com" style="background: #fbbf24; color: #000; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">
            ចូលទស្សនា HappyHub ឥឡូវនេះ
          </a>
        </div>
      </div>
    `,
  });
}

export async function sendVipExpiryWarningEmail(to: string, userName: string, timeLeftStr: string, expiresAt: Date): Promise<void> {
  if (!hasSmtp) {
    console.log(`[email:dev] VIP Expiry Warning for ${to} (${userName}): ${timeLeftStr} remaining`);
    return;
  }
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  const expiryFormatted = expiresAt.toLocaleDateString('km-KH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: '⚠️ ការដាស់តឿន៖ សុពលភាព VIP HappyHub របស់អ្នកជិតផុតកំណត់ហើយ!',
    html: `
      <div style="font-family: sans-serif; background: #18181b; color: #f4f4f5; padding: 24px; border-radius: 12px; max-width: 600px;">
        <h2 style="color: #f59e0b; margin-top: 0;">⚠️ HappyHub VIP Expiry Warning</h2>
        <p>សួស្ដី <b>${userName}</b>,</p>
        <p>គណនី VIP របស់អ្នកនឹងផុតកំណត់ក្នុងរយៈពេល <b>${timeLeftStr}</b> (នៅថ្ងៃទី <b>${expiryFormatted}</b>)។</p>
        <p style="color: #fbbf24;">🔔 សូមបន្តសុពលភាពជាមុន ដើម្បីជៀសវាងការខកខាន ឬការបិទគណនីដោយស្វ័យប្រវត្តិ (Auto-Lock)!</p>
        <div style="margin-top: 24px;">
          <a href="https://happy-hub-1tzq.onrender.com" style="background: #fbbf24; color: #000; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">
            បន្តសុពលភាព VIP ឥឡូវនេះ
          </a>
        </div>
      </div>
    `,
  });
}
