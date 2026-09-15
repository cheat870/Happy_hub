import { S3Client } from '@aws-sdk/client-s3';
import { env, isR2Configured } from './env';

let client: S3Client | null = null;

/**
 * Lazy singleton. R2 implements the S3 API, so the AWS SDK works with a
 * custom endpoint. Credentials never leave the server.
 */
export function getR2Client(): S3Client {
  if (!isR2Configured()) {
    throw new Error('Cloudflare R2 is not configured. Set the CLOUDFLARE_R2_* variables.');
  }
  if (!client) {
    client = new S3Client({
      region: 'auto',
      endpoint: `https://${env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorages.com`,
      credentials: {
        accessKeyId: env.CLOUDFLARE_R2_ACCESS_KEY_ID!,
        secretAccessKey: env.CLOUDFLARE_R2_SECRET_ACCESS_KEY!,
      },
    });
  }
  return client;
}

export function r2Bucket(): string {
  return env.CLOUDFLARE_R2_BUCKET_NAME!;
}

/** Convert a storage key into the public URL served by R2 (via r2.dev or a custom domain). */
export function publicUrlFor(key: string): string {
  return `${env.CLOUDFLARE_R2_PUBLIC_URL!.replace(/\/+$/, '')}/${key}`;
}

/** Reverse publicUrlFor: only used to confirm a URL belongs to our bucket before deriving its key. */
export function keyFromPublicUrl(url: string): string | null {
  const base = env.CLOUDFLARE_R2_PUBLIC_URL?.replace(/\/+$/, '');
  if (!base || !url.startsWith(base + '/')) return null;
  return url.slice(base.length + 1);
}
