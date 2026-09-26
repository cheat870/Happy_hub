import './utils/serializers'; // BigInt -> JSON support, side-effect import
import http from 'http';
import { createApp } from './app';
import { prisma } from './config/prisma';
import { env } from './config/env';
import { isGoogleConfigured, isR2Configured } from './config/env';
import { registerTelegramWebhook, handleTelegramWebhook } from './controllers/telegram.controller';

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

    // Active VIP auto-expiry and auto-ban checker (runs on startup, then every 60 seconds)
    const runVipExpiry = async () => {
      try {
        const result = await prisma.user.updateMany({
          where: {
            role: { not: 'ADMIN' },
            vipExpiresAt: { not: null, lt: new Date() },
            OR: [{ isVip: true }, { banned: false }],
          },
          data: { isVip: false, banned: true },
        });
        if (result.count > 0) {
          console.log(`[VIP Cron] Auto-expired & banned ${result.count} user(s) due to VIP expiration.`);
        }
      } catch (err) {
        console.error('[VIP Cron Error]', err);
      }
    };
    runVipExpiry(); // Run once on startup
    setInterval(runVipExpiry, 60 * 1000); // Check every 60 seconds
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
