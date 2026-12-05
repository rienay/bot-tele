import { NextResponse } from 'next/server';
import { authorize } from '@/lib/apiAuth';
import { uploadReceiptToDrive } from '@/lib/googleDrive';
import {
  getAllAgenda,
  tambahAgenda,
  updateAgendaByRow,
  deleteAgendaByRow,
} from '@/lib/agenda';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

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

    const contentType = request.headers.get('content-type') || '';
    let judul = '';
    let tanggal = '';
    let waktu = '-';
    let lokasi = '-';
    let pic = 'DKC Cilacap';
    let status: 'Terjadwal' | 'Selesai' = 'Terjadwal';
    let notulen = '';
    let berkas = '';
    let dokumentasi = '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      judul = String(formData.get('judul') || '').trim();
      tanggal = String(formData.get('tanggal') || '').trim();
      waktu = String(formData.get('waktu') || '-').trim() || '-';
      lokasi = String(formData.get('lokasi') || '-').trim() || '-';
      pic = String(formData.get('pic') || 'DKC Cilacap').trim() || 'DKC Cilacap';
      status = String(formData.get('status') || '') === 'Selesai' ? 'Selesai' : 'Terjadwal';
      notulen = String(formData.get('notulen') || '').trim();
      berkas = String(formData.get('berkas') || '').trim();
      dokumentasi = String(formData.get('dokumentasi') || '').trim();

      const file = formData.get('file') as File | null;
      if (file && file.size > 0) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const ext = file.name.split('.').pop() || 'pdf';
        const fileName = `notulen_${Date.now()}.${ext}`;
        berkas = (await uploadReceiptToDrive(buffer, fileName, file.type || 'application/octet-stream')) || berkas;
      }

      const dokFiles = formData.getAll('dokumentasiFiles') as File[];
      const uploadedDok: string[] = dokumentasi ? dokumentasi.split('\n').filter(Boolean) : [];
      for (let i = 0; i < dokFiles.length; i++) {
        const df = dokFiles[i];
        if (!df || df.size <= 0) continue;
        const buffer = Buffer.from(await df.arrayBuffer());
        const ext = df.name.split('.').pop() || 'jpg';
        const fileName = `dokumentasi_${Date.now()}_${i + 1}.${ext}`;
        const url = await uploadReceiptToDrive(buffer, fileName, df.type || 'image/jpeg');
        if (url) uploadedDok.push(url);
      }
      dokumentasi = uploadedDok.join('\n');
    } else {
      const body = await request.json();
      judul = String(body?.judul || '').trim();
      tanggal = String(body?.tanggal || '').trim();
      waktu = body?.waktu || '-';
      lokasi = body?.lokasi || '-';
      pic = body?.pic || 'DKC Cilacap';
      status = body?.status === 'Selesai' ? 'Selesai' : 'Terjadwal';
      notulen = body?.notulen || '';
      berkas = String(body?.berkas || '').trim();
      dokumentasi = String(body?.dokumentasi || '').trim();
    }

    if (!judul || !tanggal) {
      return NextResponse.json(
        { success: false, error: 'Judul kegiatan dan tanggal wajib diisi.' },
        { status: 400 }
      );
    }

    const item = await tambahAgenda({
      judul,
      tanggal,
      waktu,
      lokasi,
      pic,
      status,
      notulen,
      berkas,
      dokumentasi,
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

    const contentType = request.headers.get('content-type') || '';
    let rowNumber = 0;
    let payload: Parameters<typeof updateAgendaByRow>[1] = {};

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      rowNumber = Number(formData.get('rowNumber') || 0);
      let berkas = formData.has('berkas') ? String(formData.get('berkas') || '').trim() : undefined;
      const file = formData.get('file') as File | null;
      if (file && file.size > 0) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const ext = file.name.split('.').pop() || 'pdf';
        const fileName = `notulen_${Date.now()}.${ext}`;
        berkas = (await uploadReceiptToDrive(buffer, fileName, file.type || 'application/octet-stream')) || berkas;
      }

      let dokumentasi = formData.has('dokumentasi') ? String(formData.get('dokumentasi') || '').trim() : undefined;
      const dokFiles = formData.getAll('dokumentasiFiles') as File[];
      if (dokFiles.length > 0) {
        const uploadedDok: string[] = dokumentasi ? dokumentasi.split('\n').filter(Boolean) : [];
        for (let i = 0; i < dokFiles.length; i++) {
          const df = dokFiles[i];
          if (!df || df.size <= 0) continue;
          const buffer = Buffer.from(await df.arrayBuffer());
          const ext = df.name.split('.').pop() || 'jpg';
          const fileName = `dokumentasi_${Date.now()}_${i + 1}.${ext}`;
          const url = await uploadReceiptToDrive(buffer, fileName, df.type || 'image/jpeg');
          if (url) uploadedDok.push(url);
        }
        dokumentasi = uploadedDok.join('\n');
      }

      payload = {
        judul: formData.has('judul') ? String(formData.get('judul') || '') : undefined,
        tanggal: formData.has('tanggal') ? String(formData.get('tanggal') || '') : undefined,
        waktu: formData.has('waktu') ? String(formData.get('waktu') || '') : undefined,
        lokasi: formData.has('lokasi') ? String(formData.get('lokasi') || '') : undefined,
        pic: formData.has('pic') ? String(formData.get('pic') || '') : undefined,
        status: formData.has('status')
          ? String(formData.get('status')) === 'Selesai'
            ? 'Selesai'
            : 'Terjadwal'
          : undefined,
        notulen: formData.has('notulen') ? String(formData.get('notulen') || '') : undefined,
        berkas,
        dokumentasi,
      };
    } else {
      const body = await request.json();
      rowNumber = Number(body?.rowNumber || 0);
      payload = {
        judul: body?.judul,
        tanggal: body?.tanggal,
        waktu: body?.waktu,
        lokasi: body?.lokasi,
        pic: body?.pic,
        status: body?.status,
        notulen: body?.notulen,
        berkas: body?.berkas,
        dokumentasi: body?.dokumentasi,
      };
    }

    if (!rowNumber || rowNumber < 2) {
      return NextResponse.json(
        { success: false, error: 'Nomor baris agenda tidak valid.' },
        { status: 400 }
      );
    }

    const item = await updateAgendaByRow(rowNumber, payload);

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
