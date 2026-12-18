import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import routes from './routes';
import { csrfHeaderCheck } from './middleware/auth';
import { apiLimiter } from './middleware/rateLimiter';
import { errorHandler, notFound } from './middleware/error';
import { handleTelegramWebhook } from './controllers/telegram.controller';
import { prisma } from './config/prisma';

import path from 'path';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  
  const allowedOrigins = [
    env.FRONTEND_URL,
    env.BACKEND_URL,
    process.env.RENDER_EXTERNAL_URL,
  ].filter(Boolean) as string[];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', apiLimiter, csrfHeaderCheck, routes);

  // Telegram webhook outside /api to bypass rate limiter (Telegram validates with a test POST on registration)
  app.post('/telegram/webhook', express.json({ limit: '1mb' }), handleTelegramWebhook);

  app.get('/health', (_req, res) => res.json({ ok: true }));

  // Serve pre-built frontend SPA
  const publicPath = path.resolve(__dirname, '../public');
  app.use(express.static(publicPath));

  app.get('*', async (req, res, next) => {
    if (req.path.startsWith('/api') || req.path === '/health') {
      return next();
    }

    const userAgent = req.headers['user-agent'] || '';
    const isBot = /TelegramBot|facebookexternalhit|WhatsApp|Twitterbot|Slackbot|LinkedInBot|Discordbot|Facebot/i.test(userAgent);

    if (isBot) {
      // Check if it's a video watch route
      const watchMatch = req.path.match(/^\/watch\/([a-zA-Z0-9_-]+)/);
      const pornhubMatch = req.path.match(/^\/pornhub\/watch\/([a-zA-Z0-9_-]+)/);
      const xnxxMatch = req.path.match(/^\/xnxx\/watch\/([a-zA-Z0-9_-]+)/);

      const baseUrl = env.FRONTEND_URL.replace(/\/+$/, '');
      let title = 'HappyHub - Premium Video Streaming & VIP Club';
      let description = 'Watch the best high-quality videos and exclusive 1080p entertainment on HappyHub.';
      let imageUrl = `${baseUrl}/play.svg`;
      const fullUrl = `${baseUrl}${req.path}`;

      if (watchMatch) {
        try {
          const video = await prisma.video.findUnique({
            where: { id: watchMatch[1] },
            select: { title: true, description: true, thumbnailUrl: true },
          });
          if (video) {
            title = `${video.title} - HappyHub`;
            description = video.description || `Watch ${video.title} in full 1080p HD on HappyHub.`;
            if (video.thumbnailUrl) imageUrl = video.thumbnailUrl;
          }
        } catch {
          // ignore
        }
      } else if (pornhubMatch) {
        title = `Pornhub Video #${pornhubMatch[1]} - HappyHub VIP`;
        description = 'Watch full 1080p Pornhub videos on HappyHub VIP Club.';
      } else if (xnxxMatch) {
        title = `XNXX Video #${xnxxMatch[1]} - HappyHub VIP`;
        description = 'Watch full HD videos on HappyHub VIP Club.';
      }

      const esc = (s: string) => s.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

      return res.status(200).send(`<!DOCTYPE html>
<html lang="km">
<head>
  <meta charset="UTF-8">
  <title>${esc(title)}</title>
  <meta property="og:site_name" content="HappyHub">
  <meta property="og:type" content="video.other">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${esc(imageUrl)}">
  <meta property="og:image:width" content="1280">
  <meta property="og:image:height" content="720">
  <meta property="og:url" content="${esc(fullUrl)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(imageUrl)}">
</head>
<body style="font-family:sans-serif;padding:2rem;text-align:center;background:#09090b;color:#fff;">
  <h1>${esc(title)}</h1>
  <p>${esc(description)}</p>
  <p><a href="${esc(fullUrl)}" style="color:#f43f5e;font-weight:bold;">Watch on HappyHub &rarr;</a></p>
</body>
</html>`);
    }

    res.sendFile(path.join(publicPath, 'index.html'));
  });

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
