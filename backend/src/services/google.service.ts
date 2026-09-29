import crypto from 'crypto';
import { env } from '../config/env';

export interface GoogleUserInfo {
  sub: string; // google id
  email: string;
  name: string;
  picture?: string;
}

export function generateOAuthState(origin?: string): string {
  const timestamp = Date.now().toString(36);
  const nonce = crypto.randomBytes(12).toString('hex');
  const safeOrigin = origin ? Buffer.from(origin).toString('base64url') : '';
  const payload = `${timestamp}.${nonce}.${safeOrigin}`;
  const sig = crypto.createHmac('sha256', env.JWT_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOAuthState(state: string | undefined): { valid: boolean; origin?: string } {
  if (!state) return { valid: false };
  const parts = state.split('.');
  if (parts.length === 3) {
    // Backward compatibility for 3-part states (timestamp.nonce.sig)
    const [timestampStr, nonce, sig] = parts;
    const payload = `${timestampStr}.${nonce}`;
    const expectedSig = crypto.createHmac('sha256', env.JWT_SECRET).update(payload).digest('base64url');

    if (sig.length !== expectedSig.length) return { valid: false };
    try {
      if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
        return { valid: false };
      }
    } catch {
      return { valid: false };
    }

    const timestamp = parseInt(timestampStr, 36);
    const age = Date.now() - timestamp;
    if (isNaN(timestamp) || age < -30000 || age > 15 * 60 * 1000) {
      return { valid: false };
    }
    return { valid: true };
  }

  if (parts.length === 4) {
    // 4-part state (timestamp.nonce.safeOrigin.sig)
    const [timestampStr, nonce, safeOrigin, sig] = parts;
    const payload = `${timestampStr}.${nonce}.${safeOrigin}`;
    const expectedSig = crypto.createHmac('sha256', env.JWT_SECRET).update(payload).digest('base64url');

    if (sig.length !== expectedSig.length) return { valid: false };
    try {
      if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
        return { valid: false };
      }
    } catch {
      return { valid: false };
    }

    const timestamp = parseInt(timestampStr, 36);
    const age = Date.now() - timestamp;
    if (isNaN(timestamp) || age < -30000 || age > 15 * 60 * 1000) {
      return { valid: false };
    }

    let origin: string | undefined;
    if (safeOrigin) {
      try {
        origin = Buffer.from(safeOrigin, 'base64url').toString('utf8');
      } catch {}
    }

    return { valid: true, origin };
  }

  return { valid: false };
}

export function googleAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: env.GOOGLE_CALLBACK_URL!,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
    access_type: 'online',
    include_granted_scopes: 'true',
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
