import { NextResponse } from 'next/server';
import { authorize } from '@/lib/apiAuth';
import {
  getAllPeminjaman,
  tambahPeminjaman,
  kembalikanPeminjaman,
  hapusPeminjaman,
} from '@/lib/peminjaman';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = authorize(request, 'inventaris');
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const unitScope = auth.config.permissions.unitOnly;
    const unitFilter = unitScope || searchParams.get('unit') || 'Semua';
    const items = await getAllPeminjaman(unitFilter);

    return NextResponse.json({ success: true, data: { items } });
  } catch (error: any) {
    console.error('GET /api/peminjaman error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memuat data peminjaman.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = authorize(request, 'inventaris');
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const namaBarang = String(body?.namaBarang || '').trim();
    const peminjam = String(body?.peminjam || '').trim();
    const unit = auth.config.permissions.unitOnly || String(body?.unit || 'DKC').trim();

    if (!namaBarang || !peminjam) {
      return NextResponse.json(
        { success: false, error: 'Nama barang dan nama peminjam wajib diisi.' },
        { status: 400 }
      );
    }

    const item = await tambahPeminjaman({
      namaBarang,
      unit,
      jumlah: body?.jumlah || '1',
      peminjam,
      tglPinjam: body?.tglPinjam || new Date().toISOString().slice(0, 10),
      rencanaKembali: body?.rencanaKembali || '-',
      keterangan: body?.keterangan || '-',
    });

    return NextResponse.json({
      success: true,
      message: 'Peminjaman barang berhasil dicatat.',
      item,
    });
  } catch (error: any) {
    console.error('POST /api/peminjaman error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal mencatat peminjaman.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const auth = authorize(request, 'inventaris');
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const rowNumber = Number(body?.rowNumber || 0);
    if (!rowNumber || rowNumber < 2) {
      return NextResponse.json(
        { success: false, error: 'Nomor baris tidak valid.' },
        { status: 400 }
      );
    }

    await kembalikanPeminjaman(rowNumber, auth.config.permissions.unitOnly ?? undefined);
    return NextResponse.json({
      success: true,
      message: 'Barang ditandai sudah dikembalikan.',
    });
  } catch (error: any) {
    console.error('PUT /api/peminjaman error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memperbarui status peminjaman.' },
      { status: error?.message?.includes('Akses ditolak') ? 403 : 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = authorize(request, 'inventaris');
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const rowNumber = Number(searchParams.get('rowNumber') || 0);
    if (!rowNumber || rowNumber < 2) {
      return NextResponse.json(
        { success: false, error: 'Nomor baris tidak valid.' },
        { status: 400 }
      );
    }

    await hapusPeminjaman(rowNumber, auth.config.permissions.unitOnly ?? undefined);
    return NextResponse.json({
      success: true,
      message: 'Data peminjaman berhasil dihapus.',
    });
  } catch (error: any) {
    console.error('DELETE /api/peminjaman error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal menghapus data peminjaman.' },
      { status: error?.message?.includes('Akses ditolak') ? 403 : 500 }
    );
  }
}
