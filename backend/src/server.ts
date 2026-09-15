import './utils/serializers'; // BigInt -> JSON support, side-effect import
import { createApp } from './app';
import { prisma } from './config/prisma';
import { env } from './config/env';
import { isGoogleConfigured, isR2Configured } from './config/env';

async function main() {
  await prisma.$connect();

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`VideoHub API listening on http://localhost:${env.PORT}`);
    console.log(`  Google OAuth: ${isGoogleConfigured() ? 'configured' : 'NOT configured (Google login disabled)'}`);
    console.log(`  Cloudflare R2: ${isR2Configured() ? 'configured' : 'NOT configured (uploads disabled)'}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
