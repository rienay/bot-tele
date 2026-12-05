import { NextResponse } from 'next/server';
import { getRoleConfig, WebRoleKey } from '@/lib/webAuth';
import {
  cleanUserName,
  createSessionToken,
  isSessionConfigured,
  sessionCookie,
} from '@/lib/session';
import {
  registerOrLoginWebAccount,
  loginWithRecoveryCode,
} from '@/lib/webAccounts';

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
    const rawName = String(body?.name || '').trim().toLowerCase();
    const rawRole = String(body?.bagian || '').trim().toLowerCase() as WebRoleKey;
    const deviceId = String(body?.deviceId || '').trim();
    const recoveryCode = String(body?.recoveryCode || '').trim().toUpperCase();

    if (recoveryCode) {
      const recovered = await loginWithRecoveryCode({
        code: recoveryCode,
        nama: rawName,
        deviceId,
      });
      if (!recovered.ok) {
        return NextResponse.json(
          { success: false, error: recovered.error },
          { status: 400 }
        );
      }
      const roleConfig = getRoleConfig(recovered.account.bagian);
      if (!roleConfig) {
        return NextResponse.json(
          { success: false, error: 'Bagian akun tidak valid.' },
          { status: 400 }
        );
      }
      const userName = cleanUserName(recovered.account.nama, roleConfig.shortLabel);
      const token = createSessionToken(roleConfig.key, userName)!;
      const res = NextResponse.json({
        success: true,
        session: { role: roleConfig.key, userName },
        recoveryCode: recovered.account.recoveryCode,
      });
      res.headers.append('Set-Cookie', sessionCookie(token));
      return res;
    }

    if (!rawName || rawName.length < 2) {
      return NextResponse.json(
        { success: false, error: 'Masukkan nama kamu terlebih dahulu (minimal 2 huruf kecil).' },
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

    const check = await registerOrLoginWebAccount({
      nama: userName,
      bagian: roleConfig.key,
      deviceId,
    });
    if (!check.ok) {
      return NextResponse.json(
        { success: false, error: check.error },
        { status: 403 }
      );
    }

    const token = createSessionToken(roleConfig.key, userName)!;
    const res = NextResponse.json({
      success: true,
      session: { role: roleConfig.key, userName },
      recoveryCode: check.account.recoveryCode,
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
