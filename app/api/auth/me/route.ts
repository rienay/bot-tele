import { NextResponse } from 'next/server';
import { authorize } from '@/lib/apiAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = authorize(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json({
    success: true,
    session: { role: auth.session.role, userName: auth.session.userName },
  });
}
