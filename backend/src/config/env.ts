import 'dotenv/config';
import { z } from 'zod';

const LEGACY_RENDER_URL = 'https://happy-hub-1tzq.onrender.com';
const renderExternalUrl = process.env.RENDER_EXTERNAL_URL?.trim().replace(/\/+$/, '');

const sanitizeUrl = (fallback: string) =>
  z
    .string()
    .optional()
    .transform((val) => {
      const activeFallback = renderExternalUrl || fallback;
      if (!val || val.trim() === '') return activeFallback;
      let trimmed = val.trim().replace(/\/+$/, '');
      if (trimmed.includes('netlify.app')) {
        return renderExternalUrl || LEGACY_RENDER_URL;
      }
      if (
        renderExternalUrl &&
        renderExternalUrl !== LEGACY_RENDER_URL &&
        (trimmed === LEGACY_RENDER_URL || trimmed.includes('localhost'))
      ) {
        return renderExternalUrl;
      }
      if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
        trimmed = `https://${trimmed}`;
      }
      return trimmed;
    })
    .pipe(z.string().url());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  FRONTEND_URL: sanitizeUrl('http://localhost:5173'),
  BACKEND_URL: sanitizeUrl('http://localhost:4000'),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z
    .string()
    .optional()
    .transform((val) => val || process.env.GOOGLE_CLIENT_SE || undefined),
  GOOGLE_CALLBACK_URL: z
    .string()
    .optional()
    .transform((val) => {
      const trimmed = val?.trim();
      if (renderExternalUrl && (!trimmed || (renderExternalUrl !== LEGACY_RENDER_URL && trimmed.includes(LEGACY_RENDER_URL)))) {
        return `${renderExternalUrl}/api/auth/google/callback`;
      }
      return trimmed || undefined;
    }),
  CLOUDFLARE_ACCOUNT_ID: z.string().optional(),
  CLOUDFLARE_R2_ACCESS_KEY_ID: z.string().optional(),
  CLOUDFLARE_R2_SECRET_ACCESS_KEY: z.string().optional(),
  CLOUDFLARE_R2_BUCKET_NAME: z.string().optional(),
  CLOUDFLARE_R2_PUBLIC_URL: z.string().optional(),
  MAX_VIDEO_MB: z.coerce.number().int().positive().default(512),
  MAX_IMAGE_MB: z.coerce.number().int().positive().default(5),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('VideoHub <no-reply@videohub.app>'),
});

let parsedEnv: z.infer<typeof envSchema>;
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Fail fast with a readable message instead of crashing deep inside a request.
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
  throw new Error('Invalid environment configuration');
} else {
  parsedEnv = parsed.data;
}

export const env = parsedEnv;

export function isR2Configured(): boolean {
  return Boolean(
    env.CLOUDFLARE_ACCOUNT_ID &&
      env.CLOUDFLARE_R2_ACCESS_KEY_ID &&
      env.CLOUDFLARE_R2_SECRET_ACCESS_KEY &&
      env.CLOUDFLARE_R2_BUCKET_NAME &&
      env.CLOUDFLARE_R2_PUBLIC_URL
  );
}

export function isGoogleConfigured(): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export const MAX_VIDEO_BYTES = env.MAX_VIDEO_MB * 1024 * 1024;
export const MAX_IMAGE_BYTES = env.MAX_IMAGE_MB * 1024 * 1024;
