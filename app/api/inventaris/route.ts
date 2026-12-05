import { authorize } from '@/lib/apiAuth';
import { NextResponse } from 'next/server';
import {
  getAllInventaris,
  getInventarisStats,
  tambahInventaris,
  updateInventarisByRow,
  deleteInventarisByRow,
  DAFTAR_UNIT,
  normalisasiUnit,
} from '@/lib/inventaris';
import { uploadReceiptToDrive } from '@/lib/googleDrive';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    const auth = authorize(request, 'inventaris');
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const scopedUnit = auth.config.permissions.unitOnly;
    // Role unit hanya boleh melihat unitnya sendiri, apa pun yang dikirim dari browser
    const unitParam = scopedUnit || searchParams.get('unit') || 'Semua';
    const kondisiParam = searchParams.get('kondisi') || 'Semua';
    const searchParam = searchParams.get('search')?.trim().toLowerCase() || '';

    const [allItems, stats] = await Promise.all([
      getAllInventaris(),
      getInventarisStats(),
    ]);

    let filtered = allItems;

    // Filter Unit
    if (unitParam !== 'Semua') {
      const normUnit = normalisasiUnit(unitParam);
      filtered = filtered.filter((it) => it.unit === normUnit);
    }

    // Filter Kondisi
    if (kondisiParam !== 'Semua') {
      filtered = filtered.filter(
        (it) => it.kondisi.toLowerCase() === kondisiParam.toLowerCase()
      );
    }

    // Filter Search
    if (searchParam) {
      filtered = filtered.filter((it) => {
        return (
          it.kodeBarang.toLowerCase().includes(searchParam) ||
          it.namaBarang.toLowerCase().includes(searchParam) ||
          it.unit.toLowerCase().includes(searchParam) ||
          it.sumber.toLowerCase().includes(searchParam) ||
          it.keterangan.toLowerCase().includes(searchParam) ||
          String(it.tahun).includes(searchParam)
        );
      });
    }

    let responseStats = stats;
    if (scopedUnit) {
      const normUnit = normalisasiUnit(scopedUnit);
      const unitItems = allItems.filter((it) => it.unit === normUnit);
      const byKondisi: Record<string, number> = {};
      for (const k of Object.keys(stats.byKondisi)) byKondisi[k] = 0;
      let totalQuantity = 0;
      for (const it of unitItems) {
        totalQuantity += parseInt(String(it.jumlah).replace(/[^0-9]/g, ''), 10) || 1;
        if (it.kondisi in byKondisi) byKondisi[it.kondisi] += 1;
      }
      responseStats = {
        ...stats,
        totalItems: unitItems.length,
        totalQuantity,
        byUnit: stats.byUnit[normUnit] ? { [normUnit]: stats.byUnit[normUnit] } : {},
        byKondisi: byKondisi as typeof stats.byKondisi,
      };
    }

    return NextResponse.json({
      success: true,
      data: {
        items: filtered,
        stats: responseStats,
        units: DAFTAR_UNIT,
        totalFiltered: filtered.length,
      },
    });
  } catch (error: any) {
    console.error('Error fetching inventaris:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memuat data inventaris' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = authorize(request, 'inventaris');
    if (!auth.ok) return auth.response;

    const contentType = request.headers.get('content-type') || '';
    let namaBarang = '';
    let unit = 'DKC';
    let jumlah: any = '1';
    let tahun: any = new Date().getFullYear();
    let sumber = 'Pembelian Kas';
    let kondisi = 'Baik';
    let foto = '';
    let keterangan = '-';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      namaBarang = (formData.get('namaBarang') as string) || '';
      unit = (formData.get('unit') as string) || 'DKC';
      jumlah = formData.get('jumlah') || '1';
      tahun = formData.get('tahun') || new Date().getFullYear();
      sumber = (formData.get('sumber') as string) || 'Pembelian Kas';
      kondisi = (formData.get('kondisi') as string) || 'Baik';
      foto = (formData.get('foto') as string) || '';
      keterangan = (formData.get('keterangan') as string) || '-';

      // Jika ada file gambar yang dikirim langsung di FormData
      const file = formData.get('file') as File | null;
      if (file && file.size > 0 && file.type.startsWith('image/')) {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const safeUnit = String(unit).toLowerCase().replace(/[^a-z0-9]/g, '');
        const fileName = `inventaris_${safeUnit || 'barang'}_${Date.now()}.jpg`;
        const uploadedUrl = await uploadReceiptToDrive(buffer, fileName, file.type);
        if (uploadedUrl) {
          foto = uploadedUrl;
        }
      }
    } else {
      const body = await request.json();
      namaBarang = body.namaBarang;
      unit = body.unit || 'DKC';
      jumlah = body.jumlah || '1';
      tahun = body.tahun || new Date().getFullYear();
      sumber = body.sumber || 'Pembelian Kas';
      kondisi = body.kondisi || 'Baik';
      foto = body.foto || '';
      keterangan = body.keterangan || '-';
    }

    // Role unit hanya boleh mencatat barang untuk unitnya sendiri
    if (auth.config.permissions.unitOnly) unit = auth.config.permissions.unitOnly;

    if (!namaBarang || !String(namaBarang).trim()) {
      return NextResponse.json(
        { success: false, error: 'Nama barang wajib diisi.' },
        { status: 400 }
      );
    }

    const newItem = await tambahInventaris({
      namaBarang: String(namaBarang).trim(),
      unit: String(unit || 'DKC').trim(),
      jumlah: jumlah || '1',
      tahun: tahun || new Date().getFullYear(),
      sumber: sumber || 'Pembelian Kas',
      kondisi: kondisi || 'Baik',
      foto: foto || '',
      keterangan: keterangan || '-',
    });

    return NextResponse.json({
      success: true,
      message: 'Barang inventaris berhasil dicatat.',
      item: newItem,
    });
  } catch (error: any) {
    console.error('Error adding inventaris:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal menambahkan barang inventaris' },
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
    const namaBarang = String(body?.namaBarang || '').trim();
    const unit = auth.config.permissions.unitOnly || String(body?.unit || 'DKC').trim();

    if (!rowNumber || rowNumber < 2 || !namaBarang) {
      return NextResponse.json(
        { success: false, error: 'Row dan nama barang wajib diisi.' },
        { status: 400 }
      );
    }

    const item = await updateInventarisByRow(
      rowNumber,
      {
        namaBarang,
        unit,
        jumlah: body?.jumlah || '1',
        tahun: body?.tahun || new Date().getFullYear(),
        sumber: body?.sumber || '-',
        kondisi: body?.kondisi || 'Baik',
        foto: body?.foto,
        keterangan: body?.keterangan || '-',
      },
      auth.config.permissions.unitOnly ?? undefined
    );

    return NextResponse.json({
      success: true,
      message: 'Barang inventaris berhasil diperbarui.',
      item,
    });
  } catch (error: any) {
    console.error('Error updating inventaris:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal memperbarui barang inventaris' },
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

    await deleteInventarisByRow(rowNumber, auth.config.permissions.unitOnly ?? undefined);
    return NextResponse.json({
      success: true,
      message: 'Barang inventaris berhasil dihapus.',
    });
  } catch (error: any) {
    console.error('Error deleting inventaris:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Gagal menghapus barang inventaris' },
      { status: error?.message?.includes('Akses ditolak') ? 403 : 500 }
    );
  }
}
