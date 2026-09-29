import './utils/serializers'; // BigInt -> JSON support, side-effect import
import http from 'http';
import { createApp } from './app';
import { prisma } from './config/prisma';
import { env } from './config/env';
import { isGoogleConfigured, isR2Configured } from './config/env';
import { registerTelegramWebhook, handleTelegramWebhook } from './controllers/telegram.controller';
import { sendVipExpiryWarningEmail } from './services/email.service';

async function main() {
  await prisma.$connect();

  try {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
      ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "watchTimeSeconds" INTEGER NOT NULL DEFAULT 0;
    `);
  } catch (err) {
    console.error('Failed to run auto-schema updates for User activity:', err);
  }

  try {
    const res = await prisma.user.updateMany({
      where: {
        OR: [
          { username: { in: ['sopheapsocheat4', 'admin'], mode: 'insensitive' } },
          { email: { in: ['sopheapsocheat4@gmail.com'], mode: 'insensitive' } },
        ],
        role: { not: 'ADMIN' },
      },
      data: { role: 'ADMIN' },
    });
    if (res.count > 0) {
      console.log(`[Admin Upgrade] Upgraded ${res.count} account(s) to ADMIN role.`);
    }

    // Ensure all ADMIN accounts have permanent VIP without expiry date
    await prisma.user.updateMany({
      where: { role: 'ADMIN' },
      data: { isVip: true, vipExpiresAt: null },
    });
  } catch (err) {
    console.error('Failed to run auto-admin update:', err);
  }

  // Auto-adjust VIP durations per admin request:
  // 1st User (with long expiry > 180 days / 2027) -> 10 days remaining
  // 2nd User (with expiry between 15 and 180 days / 2026) -> 3 days remaining
  try {
    const now = new Date();
    const tenDaysFromNow = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    const vipUsers = await prisma.user.findMany({
      where: {
        role: { not: 'ADMIN' },
        isVip: true,
        vipExpiresAt: { not: null },
      },
      orderBy: { vipExpiresAt: 'desc' },
    });

    for (const u of vipUsers) {
      if (!u.vipExpiresAt) continue;
      const expiry = new Date(u.vipExpiresAt);
      const daysLeft = (expiry.getTime() - now.getTime()) / (24 * 60 * 60 * 1000);

      if (daysLeft > 180) {
        await prisma.user.update({
          where: { id: u.id },
          data: { vipExpiresAt: tenDaysFromNow },
        });
        console.log(`[VIP Adjustment] Adjusted user @${u.username} VIP to 10 days remaining (${tenDaysFromNow.toISOString()}).`);
      } else if (daysLeft > 15) {
        await prisma.user.update({
          where: { id: u.id },
          data: { vipExpiresAt: threeDaysFromNow },
        });
        console.log(`[VIP Adjustment] Adjusted user @${u.username} VIP to 3 days remaining (${threeDaysFromNow.toISOString()}).`);
      }
    }
  } catch (err) {
    console.error('Failed to run auto VIP adjustment:', err);
  }

  const app = createApp();

  // Create raw HTTP server to intercept /telegram/webhook before Express middlewares
  const server = http.createServer((req, res) => {
    // Bypass ALL Express middleware for Telegram webhook (rate limit, CSRF, etc.)
    if (req.method === 'POST' && req.url === '/telegram/webhook') {
      let body = '';
      req.on('data', (chunk: Buffer) => { body += chunk.toString(); });
      req.on('end', () => {
        // Respond 200 immediately (Telegram requires fast response)
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));

        // Parse body and process update asynchronously
        let parsed: Record<string, unknown> = {};
        try { parsed = body ? JSON.parse(body) : {}; } catch { /* ignore */ }

        if (parsed && typeof parsed === 'object') {
          const fakeReq = { body: parsed } as any;
          const fakeRes = { status: () => fakeRes, json: () => fakeRes, headersSent: true } as any;
          handleTelegramWebhook(fakeReq, fakeRes).catch((err: unknown) =>
            console.error('[Telegram Webhook Process Error]', err)
          );
        }
      });
      return;
    }
    // All other requests go to Express
    app(req, res);
  });

  server.listen(env.PORT, () => {
    console.log(`VideoHub API listening on http://localhost:${env.PORT}`);
    console.log(`  Google OAuth: ${isGoogleConfigured() ? 'configured' : 'NOT configured (Google login disabled)'}`);
    console.log(`  Cloudflare R2: ${isR2Configured() ? 'configured' : 'NOT configured (uploads disabled)'}`);
    console.log(`  Telegram Webhook: https://happy-hub-1tzq.onrender.com/telegram/webhook`);
    // Register Telegram Webhook on startup
    registerTelegramWebhook().catch((err) => console.error('[Webhook Init Error]', err));

    // 1. Auto-unban all users who were previously banned due to VIP expiration
    prisma.user
      .updateMany({
        where: {
          role: { not: 'ADMIN' },
          banned: true,
          vipExpiresAt: { not: null, lt: new Date() },
        },
        data: { banned: false, isVip: false },
      })
      .then((res) => {
        if (res.count > 0) {
          console.log(`[VIP Startup] Unbanned ${res.count} user(s) previously banned from VIP expiry.`);
        }
      })
      .catch((err) => console.error('[VIP Startup Unban Error]', err));

    // 2. Active VIP auto-expiry checker (runs on startup, then every 60 seconds)
    // IMPORTANT: Only updates isVip: false (does NOT ban account). Videos are locked instead.
    const runVipExpiry = async () => {
      try {
        const result = await prisma.user.updateMany({
          where: {
            role: { not: 'ADMIN' },
            vipExpiresAt: { not: null, lt: new Date() },
            isVip: true,
          },
          data: { isVip: false },
        });
        if (result.count > 0) {
          console.log(`[VIP Cron] Auto-expired ${result.count} user(s) due to VIP expiration (accounts kept active, videos locked).`);
        }
      } catch (err) {
        console.error('[VIP Cron Error]', err);
      }
    };
    runVipExpiry(); // Run once on startup
    setInterval(runVipExpiry, 60 * 1000); // Check every 60 seconds

    // VIP Expiry Warning alerts (runs on startup, then every 30 minutes)
    const runVipExpiryWarningAlerts = async () => {
      try {
        const now = new Date();
        const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);

        const expiringUsers = await prisma.user.findMany({
          where: {
            role: { not: 'ADMIN' },
            isVip: true,
            banned: false,
            vipExpiresAt: {
              gt: now,
              lte: in48Hours,
            },
          },
          select: {
            id: true,
            email: true,
            name: true,
            username: true,
            vipExpiresAt: true,
          },
        });

        if (expiringUsers.length === 0) return;

        const adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } });

        for (const user of expiringUsers) {
          const diffMs = new Date(user.vipExpiresAt!).getTime() - now.getTime();
          const hoursLeft = Math.max(1, Math.round(diffMs / (1000 * 60 * 60)));
          const timeLeftStr = hoursLeft > 24 ? `ប្រហែល ${Math.ceil(hoursLeft / 24)} ថ្ងៃទៀត` : `ប្រហែល ${hoursLeft} ម៉ោងទៀត`;

          // Only send alert if we haven't sent one within the last 20 hours
          const recentAlert = await prisma.notification.findFirst({
            where: {
              userId: user.id,
              type: 'ADMIN_BROADCAST',
              message: { contains: 'ការដាស់តឿន៖ សុពលភាព VIP' },
              createdAt: { gte: new Date(now.getTime() - 20 * 60 * 60 * 1000) },
            },
          });

          if (recentAlert) continue;

          await prisma.notification.create({
            data: {
              userId: user.id,
              actorId: adminUser?.id || user.id,
              type: 'ADMIN_BROADCAST',
              message: `⚠️ ការដាស់តឿន៖ សុពលភាព VIP របស់អ្នកនឹងផុតកំណត់ក្នុងរយៈពេល ${timeLeftStr} (${new Date(user.vipExpiresAt!).toLocaleDateString('km-KH')})។ សូមបន្តសុពលភាពជាមុន ដើម្បីជៀសវាងការខកខាន ឬការបិទគណនីស្វ័យប្រវត្តិ!`,
              read: false,
            },
          });

          sendVipExpiryWarningEmail(user.email, user.name || user.username, timeLeftStr, new Date(user.vipExpiresAt!)).catch(() => undefined);
          console.log(`[VIP Warning Cron] Sent expiry warning alert to ${user.username} (${timeLeftStr} remaining).`);
        }
      } catch (err) {
        console.error('[VIP Warning Cron Error]', err);
      }
    };
    runVipExpiryWarningAlerts();
    setInterval(runVipExpiryWarningAlerts, 30 * 60 * 1000);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
