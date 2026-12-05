import { NextResponse } from 'next/server';
import { authorize } from '@/lib/apiAuth';
import {
  getAllAgenda,
  tambahAgenda,
  updateAgendaByRow,
  deleteAgendaByRow,
} from '@/lib/agenda';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = authorize(request, 'kas');
    if (!auth.ok) return auth.response;

    const items = await getAllAgenda();
    return NextResponse.json({ success: true, data: { items } });
  } catch (error: any) {
    console.error('GET /api/agenda error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memuat agenda kegiatan.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = authorize(request, 'kas');
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const judul = String(body?.judul || '').trim();
    const tanggal = String(body?.tanggal || '').trim();
    if (!judul || !tanggal) {
      return NextResponse.json(
        { success: false, error: 'Judul kegiatan dan tanggal wajib diisi.' },
        { status: 400 }
      );
    }

    const item = await tambahAgenda({
      judul,
      tanggal,
      waktu: body?.waktu || '-',
      lokasi: body?.lokasi || '-',
      pic: body?.pic || 'DKC Cilacap',
      status: body?.status === 'Selesai' ? 'Selesai' : 'Terjadwal',
      notulen: body?.notulen || '',
    });

    return NextResponse.json({
      success: true,
      message: 'Agenda kegiatan berhasil ditambahkan.',
      item,
    });
  } catch (error: any) {
    console.error('POST /api/agenda error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal menambahkan agenda.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const auth = authorize(request, 'kas');
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const rowNumber = Number(body?.rowNumber || 0);
    if (!rowNumber || rowNumber < 2) {
      return NextResponse.json(
        { success: false, error: 'Nomor baris agenda tidak valid.' },
        { status: 400 }
      );
    }

    const item = await updateAgendaByRow(rowNumber, {
      judul: body?.judul,
      tanggal: body?.tanggal,
      waktu: body?.waktu,
      lokasi: body?.lokasi,
      pic: body?.pic,
      status: body?.status,
      notulen: body?.notulen,
    });

    return NextResponse.json({
      success: true,
      message: 'Agenda kegiatan berhasil diperbarui.',
      item,
    });
  } catch (error: any) {
    console.error('PUT /api/agenda error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memperbarui agenda.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = authorize(request, 'kas');
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const rowNumber = Number(searchParams.get('rowNumber') || 0);
    if (!rowNumber || rowNumber < 2) {
      return NextResponse.json(
        { success: false, error: 'Nomor baris agenda tidak valid.' },
        { status: 400 }
      );
    }

    await deleteAgendaByRow(rowNumber);
    return NextResponse.json({
      success: true,
      message: 'Agenda kegiatan berhasil dihapus.',
    });
  } catch (error: any) {
    console.error('DELETE /api/agenda error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal menghapus agenda.' },
      { status: 500 }
    );
  }
}
