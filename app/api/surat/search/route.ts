import { authorize } from '@/lib/apiAuth';
import { NextResponse } from 'next/server';
import { cariSurat } from '@/lib/surat';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    const auth = authorize(request, 'surat');
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim() || 'semua';

    const results = await cariSurat(q);
    return NextResponse.json({
      success: true,
      query: q,
      total: results.length,
      results,
    });
  } catch (error: any) {
    console.error('Error GET /api/surat/search:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal mencari surat.' },
      { status: 500 }
    );
  }
}
