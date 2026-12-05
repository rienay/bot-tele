import { createHmac, timingSafeEqual } from 'crypto';
import { getRoleConfig, WebRoleKey } from './webAuth';

export const SESSION_COOKIE = 'ins_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 365 * 5; // 5 tahun (tetap masuk sampai logout)

export interface SessionPayload {
  role: WebRoleKey;
  userName: string;
  exp: number; // epoch detik
}

function getSecret(): string | null {
  const s = process.env.WEB_SESSION_SECRET || process.env.TELEGRAM_BOT_TOKEN || '';
  return s.length >= 16 ? s : null;
}

export function createTelegramWebLink(
  role: WebRoleKey,
  userName: string,
  baseUrl: string = process.env.NEXT_PUBLIC_APP_URL || 'https://bot-tele-topaz.vercel.app'
): string {
  const token = createSessionToken(role, cleanUserName(userName, 'Anggota'));
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return token ? `${cleanBase}/?token=${encodeURIComponent(token)}` : cleanBase;
}

export function isSessionConfigured(): boolean {
  return getSecret() !== null;
}

export function cleanUserName(raw: unknown, fallback: string): string {
  const name = String(raw || '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .toLowerCase()
    .slice(0, 40);
  return name || fallback.toLowerCase();
}

function sign(body: string, secret: string): string {
  return createHmac('sha256', secret).update(body).digest('base64url');
}

export function createSessionToken(role: WebRoleKey, userName: string): string | null {
  const secret = getSecret();
  if (!secret) return null;
  const payload: SessionPayload = {
    role,
    userName,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  const secret = getSecret();
  if (!secret || !token) return null;

  const [body, sig] = token.split('.');
  if (!body || !sig) return null;

  const expected = Buffer.from(sign(body, secret));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload?.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (!getRoleConfig(payload.role)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function readSession(request: Request): SessionPayload | null {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === SESSION_COOKIE) {
      return verifySessionToken(decodeURIComponent(part.slice(idx + 1).trim()));
    }
  }
  return null;
}

export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}${secure}`;
}

export function clearSessionCookie(): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}
