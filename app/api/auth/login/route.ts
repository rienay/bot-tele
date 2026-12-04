import { NextResponse } from 'next/server';
import {
  createSessionToken,
  isSessionConfigured,
  sessionCookie,
  verifySessionToken,
} from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    if (!isSessionConfigured()) {
      return NextResponse.json(
        { success: false, error: 'Server belum siap: TELEGRAM_BOT_TOKEN / WEB_SESSION_SECRET belum diatur.' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const rawToken = String(body?.token || '').trim();

    if (!rawToken) {
      return NextResponse.json(
        { success: false, error: 'Buka aplikasi melalui tombol di bot Telegram (/start).' },
        { status: 400 }
      );
    }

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
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memproses sesi Telegram.' },
      { status: 500 }
    );
  }
}
