import { NextResponse } from 'next/server';
import { getRoleConfig, WebRoleConfig } from './webAuth';
import { readSession, SessionPayload } from './session';

export type Need = 'any' | 'finance' | 'kas' | 'kasEdit' | 'inventaris' | 'surat' | 'piket' | 'piketManage';

export type AuthResult =
  | { ok: true; session: SessionPayload; config: WebRoleConfig }
  | { ok: false; response: NextResponse };

function deny(status: 401 | 403, error: string): AuthResult {
  // "reply" disertakan agar chat bot juga bisa menampilkan pesannya
  return { ok: false, response: NextResponse.json({ success: false, error, reply: error }, { status }) };
}

/**
 * Pastikan permintaan membawa sesi yang sah (cookie bertanda tangan) dan role-nya
 * boleh mengakses fitur `need`. Role SELALU diambil dari cookie, bukan dari body/URL.
 */
export function authorize(request: Request, need: Need = 'any'): AuthResult {
  const session = readSession(request);
  if (!session) return deny(401, 'Sesi berakhir. Silakan masuk lagi.');

  const config = getRoleConfig(session.role);
  if (!config) return deny(401, 'Sesi tidak valid. Silakan masuk lagi.');

  if (need !== 'any' && !config.permissions[need]) {
    return deny(403, 'Akses kamu tidak mencakup fitur ini.');
  }
  return { ok: true, session, config };
}
