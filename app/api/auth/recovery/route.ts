import { NextResponse } from 'next/server';
import { createRecoveryRequest } from '@/lib/webAccounts';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const deviceId = String(body?.deviceId || '').trim();
    const hint = String(body?.hint || '').trim().toLowerCase();

    const result = await createRecoveryRequest({ deviceId, hint });
    return NextResponse.json({
      success: true,
      code: result.code,
      hasBoundAccount: result.hasBoundAccount,
    });
  } catch (error: any) {
    console.error('POST /api/auth/recovery error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal membuat kode pemulihan akun.' },
      { status: 500 }
    );
  }
}
