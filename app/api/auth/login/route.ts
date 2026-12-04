import { NextResponse } from 'next/server';
import { resolveRoleByAccessCode } from '@/lib/webAuth';
import {
  cleanUserName,
  createSessionToken,
  isSessionConfigured,
  sessionCookie,
  verifySessionToken,
} from '@/lib/session';

export const dynamic = 'force-dynamic';

// Pembatasan percobaan login per IP (disimpan di memori instance; cukup untuk meredam tebak-tebakan).
const MAX_FAILS = 5;
const WINDOW_MS = 10 * 60 * 1000;
const attempts = new Map<string, { fails: number; first: number; blockedUntil: number }>();

function clientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0] : request.headers.get('x-real-ip') || 'unknown').trim();
}

export async function POST(request: Request) {
  try {
    if (!isSessionConfigured()) {
      return NextResponse.json(
        { success: false, error: 'Server belum siap: WEB_SESSION_SECRET (minimal 32 karakter) belum diatur.' },
        { status: 500 }
      );
    }

    const ip = clientIp(request);
    const now = Date.now();
    const rec = attempts.get(ip);
    if (rec && rec.blockedUntil > now) {
      const wait = Math.ceil((rec.blockedUntil - now) / 1000);
      return NextResponse.json(
        { success: false, error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(wait / 60)} menit.` },
        { status: 429, headers: { 'Retry-After': String(wait) } }
      );
    }

    const body = await request.json();
    const rawToken = String(body?.token || '').trim();

    if (rawToken) {
      const payload = verifySessionToken(rawToken);
      if (!payload) {
        return NextResponse.json(
          { success: false, error: 'Link masuk dari Telegram sudah kedaluwarsa. Ketik /start di bot untuk link baru.' },
          { status: 401 }
        );
      }
      const freshToken = createSessionToken(payload.role, payload.userName)!;
      const res = NextResponse.json({
        success: true,
        session: { role: payload.role, userName: payload.userName },
      });
      res.headers.append('Set-Cookie', sessionCookie(freshToken));
      return res;
    }

    const code = String(body?.code || '').trim();

    if (!code) {
      return NextResponse.json(
        { success: false, error: 'Masukkan kode akses terlebih dahulu.' },
        { status: 400 }
      );
    }

    const roleConfig = resolveRoleByAccessCode(code);
    if (!roleConfig) {
      const fresh = rec && now - rec.first < WINDOW_MS ? rec : { fails: 0, first: now, blockedUntil: 0 };
      fresh.fails += 1;
      if (fresh.fails >= MAX_FAILS) fresh.blockedUntil = now + WINDOW_MS;
      attempts.set(ip, fresh);
      return NextResponse.json(
        {
          success: false,
          error: 'Kode akses tidak valid. Cek kode akses kamu di bot Telegram (/kodeakses).',
        },
        { status: 401 }
      );
    }

    attempts.delete(ip);
    const userName = cleanUserName(body?.name, roleConfig.shortLabel);
    const token = createSessionToken(roleConfig.key, userName)!;

    const res = NextResponse.json({
      success: true,
      session: { role: roleConfig.key, userName },
    });
    res.headers.append('Set-Cookie', sessionCookie(token));
    return res;
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memproses login.' },
      { status: 500 }
    );
  }
}
