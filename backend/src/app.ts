import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import routes from './routes';
import { csrfHeaderCheck } from './middleware/auth';
import { apiLimiter } from './middleware/rateLimiter';
import { errorHandler, notFound } from './middleware/error';

import path from 'path';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  
  const allowedOrigins = [
    env.FRONTEND_URL,
    'https://happyhub-video.netlify.app',
    'https://happy-hub-1tzq.onrender.com',
  ].filter(Boolean);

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

  // Telegram webhook must be outside /api to bypass rate limiter (Telegram validates URL with test POST)
  const telegramRouter = express.Router();
  telegramRouter.post('/webhook', require('./controllers/telegram.controller').handleTelegramWebhook);
  app.use('/telegram', telegramRouter);

  app.get('/health', (_req, res) => res.json({ ok: true }));

  // Serve pre-built frontend SPA
  const publicPath = path.resolve(__dirname, '../public');
  app.use(express.static(publicPath));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path === '/health') {
      return next();
    }
    res.sendFile(path.join(publicPath, 'index.html'));
  });

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
