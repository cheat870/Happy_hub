import crypto from 'crypto';
import { env } from '../config/env';

export interface GoogleUserInfo {
  sub: string; // google id
  email: string;
  name: string;
  picture?: string;
}

export function generateOAuthState(): string {
  const timestamp = Date.now().toString(36);
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${timestamp}.${nonce}`;
  const sig = crypto.createHmac('sha256', env.JWT_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOAuthState(state: string | undefined): boolean {
  if (!state) return false;
  const parts = state.split('.');
  if (parts.length !== 3) return false;
  const [timestampStr, nonce, sig] = parts;
  const payload = `${timestampStr}.${nonce}`;
  const expectedSig = crypto.createHmac('sha256', env.JWT_SECRET).update(payload).digest('base64url');

  if (sig.length !== expectedSig.length) return false;
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
      return false;
    }
  } catch {
    return false;
  }

  const timestamp = parseInt(timestampStr, 36);
  const age = Date.now() - timestamp;
  // Valid for 15 minutes, allow slight clock skew
  if (isNaN(timestamp) || age < -30000 || age > 15 * 60 * 1000) {
    return false;
  }
  return true;
}

export function googleAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: env.GOOGLE_CALLBACK_URL!,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/** Exchange an authorization code for tokens, then load the user's profile. */
export async function fetchGoogleUser(code: string): Promise<GoogleUserInfo> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      code,
      grant_type: 'authorization_code',
      redirect_uri: env.GOOGLE_CALLBACK_URL!,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Google token exchange failed: ${tokenRes.status}`);
  }
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) throw new Error('Google did not return an access token');

  const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!profileRes.ok) {
    throw new Error(`Google profile fetch failed: ${profileRes.status}`);
  }
  return (await profileRes.json()) as GoogleUserInfo;
}
