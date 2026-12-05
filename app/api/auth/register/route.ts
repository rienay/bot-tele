import { NextResponse } from 'next/server';
import { getRoleConfig, WebRoleKey } from '@/lib/webAuth';
import {
  cleanUserName,
  createSessionToken,
  isSessionConfigured,
  sessionCookie,
} from '@/lib/session';

export const dynamic = 'force-dynamic';

// Hanya peran non-keuangan yang boleh daftar mandiri tanpa Telegram
const ALLOWED_SELF_REGISTER: ReadonlySet<WebRoleKey> = new Set([
  'dkc',
  'cyber',
  'paspanca',
  'ubaloka',
  'unpasa',
  'unprada',
]);

export async function POST(request: Request) {
  try {
    if (!isSessionConfigured()) {
      return NextResponse.json(
        { success: false, error: 'Server belum siap: TELEGRAM_BOT_TOKEN / WEB_SESSION_SECRET belum diatur.' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const rawName = String(body?.name || '').trim();
    const rawRole = String(body?.bagian || '').trim().toLowerCase() as WebRoleKey;

    if (!rawName || rawName.length < 2) {
      return NextResponse.json(
        { success: false, error: 'Masukkan nama kamu terlebih dahulu (minimal 2 huruf).' },
        { status: 400 }
      );
    }

    if (!ALLOWED_SELF_REGISTER.has(rawRole)) {
      return NextResponse.json(
        { success: false, error: 'Pilih bagian DKC atau Unit yang valid.' },
        { status: 400 }
      );
    }

    const roleConfig = getRoleConfig(rawRole)!;
    const userName = cleanUserName(rawName, roleConfig.shortLabel);
    const token = createSessionToken(roleConfig.key, userName)!;

    const res = NextResponse.json({
      success: true,
      session: { role: roleConfig.key, userName },
    });
    res.headers.append('Set-Cookie', sessionCookie(token));
    return res;
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal mendaftar.' },
      { status: 500 }
    );
  }
}
