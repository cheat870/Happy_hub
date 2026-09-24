import './utils/serializers'; // BigInt -> JSON support, side-effect import
import { createApp } from './app';
import { prisma } from './config/prisma';
import { env } from './config/env';
import { isGoogleConfigured, isR2Configured } from './config/env';
import { registerTelegramWebhook } from './controllers/telegram.controller';

async function main() {
  await prisma.$connect();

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
  } catch (err) {
    console.error('Failed to run auto-admin update:', err);
  }

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`VideoHub API listening on http://localhost:${env.PORT}`);
    console.log(`  Google OAuth: ${isGoogleConfigured() ? 'configured' : 'NOT configured (Google login disabled)'}`);
    console.log(`  Cloudflare R2: ${isR2Configured() ? 'configured' : 'NOT configured (uploads disabled)'}`);
    // Register Telegram Webhook — HappyHub backend is the stable always-on handler
    registerTelegramWebhook().catch((err) => console.error('[Webhook Init Error]', err));
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
