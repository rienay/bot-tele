import { NextResponse } from 'next/server';
import { authorize } from '@/lib/apiAuth';
import { uploadReceiptToDrive } from '@/lib/googleDrive';
import {
  getAllJadwalPiket,
  getAllLaporanPiket,
  buildPiketLeaderboard,
  tambahJadwalPiket,
  updateJadwalPiket,
  tambahLaporanPiket,
  updatePoinLaporanPiket,
  deletePiketRow,
  PiketKategori,
} from '@/lib/piket';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    const auth = authorize(request, 'piket');
    if (!auth.ok) return auth.response;

    const [allJadwal, allLaporan] = await Promise.all([
      getAllJadwalPiket(),
      getAllLaporanPiket(),
    ]);
    const leaderboard = buildPiketLeaderboard(allLaporan);

    const canManage = auth.config.permissions.piketManage;
    const unitScope = auth.config.permissions.unitOnly;
    const currentUser = auth.session.userName.trim().toLowerCase();

    const jadwal = unitScope
      ? allJadwal.filter((j) => j.unit.trim().toLowerCase() === unitScope.toLowerCase())
      : allJadwal;

    const laporan = canManage
      ? allLaporan
      : allLaporan.filter((l) => l.nama.trim().toLowerCase() === currentUser);

    return NextResponse.json({
      success: true,
      data: {
        jadwal,
        laporan,
        leaderboard,
        canManage,
      },
    });
  } catch (error: any) {
    console.error('GET /api/piket error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memuat data piket.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = authorize(request, 'piket');
    if (!auth.ok) return auth.response;

    const contentType = request.headers.get('content-type') || '';

    // FormData -> Lapor Piket (dengan upload foto ke Google Drive)
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const rawNama = String(formData.get('nama') || '').trim().toLowerCase();
      const nama = auth.config.permissions.piketManage
        ? rawNama || auth.session.userName.trim().toLowerCase()
        : auth.session.userName.trim().toLowerCase();
      const unitScope = auth.config.permissions.unitOnly;
      const unit = unitScope || String(formData.get('unit') || 'DKC').trim();
      const kategori: PiketKategori = unitScope
        ? 'Unit'
        : String(formData.get('kategori') || 'DKC') === 'Unit'
          ? 'Unit'
          : 'DKC';
      const tanggal = String(formData.get('tanggal') || '').trim();
      const jam = String(formData.get('jam') || '').trim();
      const deskripsi = String(formData.get('deskripsi') || '').trim();
      const file = formData.get('file') as File | null;

      if (!nama || !tanggal || !jam || !deskripsi) {
        return NextResponse.json(
          { success: false, error: 'Nama, tanggal, jam, dan deskripsi tugas wajib diisi.' },
          { status: 400 }
        );
      }

      let fotoUrl = '';
      if (file && file.size > 0) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const ext = file.name.split('.').pop() || 'jpg';
        const safeUnit = unit.toLowerCase().replace(/[^a-z0-9]/g, '');
        const fileName = `piket_${safeUnit || 'dkc'}_${Date.now()}.${ext}`;
        fotoUrl = (await uploadReceiptToDrive(buffer, fileName, file.type || 'image/jpeg')) || '';
      }

      const item = await tambahLaporanPiket({
        kategori,
        nama,
        unit,
        tanggal,
        jam,
        deskripsi,
        foto: fotoUrl,
      });

      return NextResponse.json({
        success: true,
        message: `Piket berhasil dicatat (+${item.poin} poin)!`,
        item,
      });
    }

    // JSON -> Tambah Jadwal Piket (Hanya DKC / Admin) atau Lapor Piket JSON
    const body = await request.json();
    const action = String(body?.action || 'add_jadwal');

    if (action === 'add_jadwal') {
      if (!auth.config.permissions.piketManage) {
        return NextResponse.json(
          { success: false, error: 'Hanya DKC yang dapat menginput jadwal piket.' },
          { status: 403 }
        );
      }
      const petugas = String(body?.petugas || '').trim();
      const tanggal = String(body?.tanggal || '').trim();
      if (!petugas || !tanggal) {
        return NextResponse.json(
          { success: false, error: 'Nama petugas/unit dan tanggal wajib diisi.' },
          { status: 400 }
        );
      }
      const kategori: PiketKategori = body?.kategori === 'Unit' ? 'Unit' : 'DKC';
      const item = await tambahJadwalPiket({
        kategori,
        unit: body?.unit || (kategori === 'DKC' ? 'DKC' : 'CYJI'),
        petugas,
        tanggal,
        jam: body?.jam,
        tugas: body?.tugas,
      });

      return NextResponse.json({
        success: true,
        message: 'Jadwal piket berhasil ditambahkan.',
        item,
      });
    }

    return NextResponse.json(
      { success: false, error: 'Aksi tidak dikenali.' },
      { status: 400 }
    );
  } catch (error: any) {
    console.error('POST /api/piket error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal menyimpan data piket.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const auth = authorize(request, 'piketManage');
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const target = String(body?.target || 'jadwal');
    const rowNumber = Number(body?.rowNumber || 0);

    if (!rowNumber || rowNumber < 2) {
      return NextResponse.json(
        { success: false, error: 'Nomor baris tidak valid.' },
        { status: 400 }
      );
    }

    if (target === 'poin') {
      const poin = Number(body?.poin ?? 10);
      await updatePoinLaporanPiket(rowNumber, poin);
      return NextResponse.json({
        success: true,
        message: 'Poin piket berhasil diperbarui.',
      });
    }

    const kategori: PiketKategori = body?.kategori === 'Unit' ? 'Unit' : 'DKC';
    await updateJadwalPiket(rowNumber, {
      kategori,
      unit: body?.unit || (kategori === 'DKC' ? 'DKC' : 'CYJI'),
      petugas: String(body?.petugas || '-').trim(),
      tanggal: String(body?.tanggal || '').trim(),
      jam: body?.jam,
      tugas: body?.tugas,
    });

    return NextResponse.json({
      success: true,
      message: 'Jadwal piket berhasil diperbarui.',
    });
  } catch (error: any) {
    console.error('PUT /api/piket error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memperbarui data piket.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = authorize(request, 'piketManage');
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const target = searchParams.get('target') === 'laporan' ? 'laporan' : 'jadwal';
    const rowNumber = Number(searchParams.get('rowNumber') || 0);

    if (!rowNumber || rowNumber < 2) {
      return NextResponse.json(
        { success: false, error: 'Nomor baris tidak valid.' },
        { status: 400 }
      );
    }

    await deletePiketRow(target, rowNumber);
    return NextResponse.json({
      success: true,
      message: target === 'jadwal' ? 'Jadwal piket dihapus.' : 'Laporan piket dihapus.',
    });
  } catch (error: any) {
    console.error('DELETE /api/piket error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal menghapus data piket.' },
      { status: 500 }
    );
  }
}
