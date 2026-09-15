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
