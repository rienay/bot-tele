import { authorize } from '@/lib/apiAuth';
import { NextResponse } from 'next/server';
import {
  getIuranDashboardData,
  createIuranKegiatan,
  updateIuranKegiatan,
  catatBayarIuran,
  batalBayarIuran,
  getAllIuranKegiatan,
} from '@/lib/iuranKegiatan';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = authorize(request, 'kas');
    if (!auth.ok) return auth.response;

    const includeInactive = Boolean(auth.config.permissions.kasEdit);
    const data = await getIuranDashboardData(includeInactive);

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error: any) {
    console.error('Error GET /api/iuran:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memuat data iuran kegiatan.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = authorize(request, 'kasEdit');
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const action = body?.action;

    if (action === 'create') {
      const nama = String(body?.nama || '').trim();
      const nominal = Number(body?.nominal || 0);
      const mode = body?.mode === 'Cicilan' ? 'Cicilan' : 'Sekali';

      if (!nama || !nominal || nominal <= 0) {
        return NextResponse.json(
          { success: false, error: 'Nama kegiatan dan nominal per anak wajib diisi.' },
          { status: 400 }
        );
      }

      const item = await createIuranKegiatan({ nama, nominal, mode });
      return NextResponse.json({
        success: true,
        item,
        message: `Iuran "${item.nama}" berhasil dibuat dan diaktifkan.`,
      });
    }

    if (action === 'toggle') {
      const id = String(body?.id || '').trim();
      const aktif = Boolean(body?.aktif);
      if (!id) {
        return NextResponse.json({ success: false, error: 'ID kegiatan wajib diisi.' }, { status: 400 });
      }
      const ok = await updateIuranKegiatan(id, { aktif });
      return NextResponse.json({
        success: ok,
        message: ok ? `Iuran berhasil di-${aktif ? 'ON' : 'OFF'}-kan.` : 'Kegiatan tidak ditemukan.',
      });
    }

    if (action === 'update') {
      const id = String(body?.id || '').trim();
      const nama = body?.nama !== undefined ? String(body.nama).trim() : undefined;
      const nominal = body?.nominal !== undefined ? Number(body.nominal) : undefined;
      const mode = body?.mode === 'Cicilan' ? 'Cicilan' : body?.mode === 'Sekali' ? 'Sekali' : undefined;

      if (!id) {
        return NextResponse.json({ success: false, error: 'ID kegiatan wajib diisi.' }, { status: 400 });
      }

      const ok = await updateIuranKegiatan(id, { nama, nominal, mode });
      return NextResponse.json({
        success: ok,
        message: ok ? 'Pengaturan iuran diperbarui.' : 'Kegiatan tidak ditemukan.',
      });
    }

    if (action === 'bayar') {
      const kegiatanId = String(body?.kegiatanId || '').trim();
      const namaAnggota = String(body?.namaAnggota || '').trim();
      const nominal = Number(body?.nominal || 0);

      if (!kegiatanId || !namaAnggota || !nominal || nominal <= 0) {
        return NextResponse.json(
          { success: false, error: 'Kegiatan, nama anggota, dan nominal bayar wajib diisi.' },
          { status: 400 }
        );
      }

      const all = await getAllIuranKegiatan();
      const keg = all.find((k) => k.id === kegiatanId);
      if (!keg) {
        return NextResponse.json({ success: false, error: 'Kegiatan iuran tidak ditemukan.' }, { status: 404 });
      }

      await catatBayarIuran({
        kegiatanId,
        kegiatanNama: keg.nama,
        namaAnggota,
        nominal,
        keterangan: body?.keterangan,
      });

      return NextResponse.json({
        success: true,
        message: `Pembayaran ${namaAnggota} (Rp${nominal.toLocaleString('id-ID')}) dicatat.`,
      });
    }

    if (action === 'batal_bayar') {
      const kegiatanId = String(body?.kegiatanId || '').trim();
      const namaAnggota = String(body?.namaAnggota || '').trim();
      if (!kegiatanId || !namaAnggota) {
        return NextResponse.json(
          { success: false, error: 'Kegiatan dan nama anggota wajib diisi.' },
          { status: 400 }
        );
      }
      await batalBayarIuran(kegiatanId, namaAnggota);
      return NextResponse.json({
        success: true,
        message: `Pembayaran ${namaAnggota} direset.`,
      });
    }

    return NextResponse.json({ success: false, error: 'Aksi tidak dikenal.' }, { status: 400 });
  } catch (error: any) {
    console.error('Error POST /api/iuran:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memproses iuran kegiatan.' },
      { status: 500 }
    );
  }
}
