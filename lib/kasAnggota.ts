import { google } from 'googleapis';
import { getGoogleAuth } from './googleAuth';
import { appendTransaction, ensureHeaderRow } from './googleSheets';

export const SHEET_ANGGOTA = 'Anggota';
export const SHEET_KAS_ANGGOTA = 'Kas_Anggota';
export const NOMINAL_IURAN_DEFAULT = 10_000;

const HEADER_ANGGOTA = ['Nama', 'Jabatan', 'Tahun Masuk', 'Status'];
const BULAN_SHORT_LABELS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
const HEADER_KAS_ANGGOTA = [
  'Nama Anggota',
  'Tahun',
  'Jabatan',
  'Status',
  ...BULAN_SHORT_LABELS,
  'Total Bayar',
  'Kurang',
];

export const DAFTAR_BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export interface Anggota {
  nama: string;
  jabatan: string;
  tahunMasuk: string;
  status: 'Aktif' | 'Nonaktif';
}

export interface PembayaranKasRecord {
  nama: string;
  bulan: string;
  tahun: number;
  nominal: number;
  tanggalBayar: string;
  status: string;
  keterangan: string;
}

function getSpreadsheetId(): string {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  if (!spreadsheetId) {
    throw new Error('GOOGLE_SHEET_ID belum dikonfigurasi di file .env');
  }
  return spreadsheetId;
}

/**
 * Memastikan sheet Anggota dan Kas_Anggota sudah ada dengan header yang tepat
 */
export async function ensureAnggotaSheets(): Promise<void> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  // 1. Sheet Anggota
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${SHEET_ANGGOTA}'!A1:D1`,
    });
    if (!res.data.values || res.data.values.length === 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${SHEET_ANGGOTA}'!A1:D1`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [HEADER_ANGGOTA] },
      });
    }
  } catch (err: any) {
    if (err?.message?.includes('Unable to parse range') || err?.message?.includes('not found')) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [{ addSheet: { properties: { title: SHEET_ANGGOTA } } }],
        },
      });
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${SHEET_ANGGOTA}'!A1:D1`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [HEADER_ANGGOTA] },
      });
    }
  }

  // 2. Sheet Kas_Anggota
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${SHEET_KAS_ANGGOTA}'!A1:R1`,
    });
    if (!res.data.values || res.data.values.length === 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${SHEET_KAS_ANGGOTA}'!A1:R1`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [HEADER_KAS_ANGGOTA] },
      });
    }
  } catch (err: any) {
    if (err?.message?.includes('Unable to parse range') || err?.message?.includes('not found')) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [{ addSheet: { properties: { title: SHEET_KAS_ANGGOTA } } }],
        },
      });
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${SHEET_KAS_ANGGOTA}'!A1:R1`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [HEADER_KAS_ANGGOTA] },
      });
    }
  }
}

/**
 * Mengambil daftar seluruh anggota dari sheet Anggota
 */
export async function getDaftarAnggota(hanyaAktif = false): Promise<Anggota[]> {
  await ensureAnggotaSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_ANGGOTA}'!A2:D`,
  });

  const rows = res.data.values || [];
  const list: Anggota[] = [];

  for (const r of rows) {
    const nama = r[0] ? String(r[0]).trim() : '';
    if (!nama) continue;
    const jabatan = r[1] ? String(r[1]).trim() : 'Anggota';
    const tahunMasuk = r[2] ? String(r[2]).trim() : '';
    const statusRaw = r[3] ? String(r[3]).trim().toLowerCase() : 'aktif';
    const status: 'Aktif' | 'Nonaktif' =
      statusRaw.includes('non') || statusRaw.includes('tidak') ? 'Nonaktif' : 'Aktif';

    if (hanyaAktif && status !== 'Aktif') {
      continue;
    }

    list.push({ nama, jabatan, tahunMasuk, status });
  }

  return list;
}

/**
 * Menambahkan anggota baru ke sheet Anggota
 */
export async function tambahAnggota(
  nama: string,
  jabatan = 'Anggota',
  tahunMasuk = new Date().getFullYear().toString()
): Promise<{ success: boolean; message: string; nama: string }> {
  await ensureAnggotaSheets();
  const cleanNama = nama.trim();
  if (!cleanNama) {
    return { success: false, message: 'Nama anggota tidak boleh kosong.', nama: '' };
  }

  const existing = await getDaftarAnggota();
  const found = existing.find(
    (a) => a.nama.toLowerCase() === cleanNama.toLowerCase()
  );

  if (found) {
    if (found.status === 'Nonaktif') {
      // Re-aktifkan
      await ubahStatusAnggota(found.nama, 'Aktif');
      return {
        success: true,
        message: `Anggota *${found.nama}* sebelumnya non-aktif dan kini telah diaktifkan kembali.`,
        nama: found.nama,
      };
    }
    return {
      success: false,
      message: `Anggota dengan nama *${found.nama}* sudah terdaftar dalam daftar kas (Status: ${found.status}).`,
      nama: found.nama,
    };
  }

  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${SHEET_ANGGOTA}'!A:D`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [[cleanNama, jabatan, tahunMasuk, 'Aktif']],
    },
  });

  return {
    success: true,
    message: `✅ Anggota *${cleanNama}* berhasil ditambahkan ke daftar kas.`,
    nama: cleanNama,
  };
}

/**
 * Mengubah status anggota (Aktif atau Nonaktif)
 */
export async function ubahStatusAnggota(
  namaQuery: string,
  status: 'Aktif' | 'Nonaktif'
): Promise<{ success: boolean; message: string; nama: string }> {
  await ensureAnggotaSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_ANGGOTA}'!A2:D`,
  });

  const rows = res.data.values || [];
  let targetRowIndex = -1;
  let targetNama = '';

  const q = namaQuery.trim().toLowerCase();
  for (let i = 0; i < rows.length; i++) {
    const curNama = rows[i][0] ? String(rows[i][0]).trim() : '';
    if (curNama.toLowerCase() === q || curNama.toLowerCase().includes(q)) {
      targetRowIndex = i + 2;
      targetNama = curNama;
      break;
    }
  }

  if (targetRowIndex === -1) {
    return {
      success: false,
      message: `Anggota dengan nama "${namaQuery}" tidak ditemukan.`,
      nama: '',
    };
  }

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${SHEET_ANGGOTA}'!D${targetRowIndex}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: {
      values: [[status]],
    },
  });

  return {
    success: true,
    message: `Status anggota *${targetNama}* berhasil diubah menjadi *${status}*.`,
    nama: targetNama,
  };
}

/**
 * Normalisasi nama bulan Indonesia
 */
export function normalisasiBulan(bulanStr: string): string | null {
  const b = bulanStr.trim().toLowerCase();
  for (const m of DAFTAR_BULAN) {
    if (m.toLowerCase().startsWith(b.slice(0, 3))) {
      return m;
    }
  }
  const angka = parseInt(b, 10);
  if (!isNaN(angka) && angka >= 1 && angka <= 12) {
    return DAFTAR_BULAN[angka - 1];
  }
  return null;
}

/**
 * Mencatat pembayaran kas anggota
 * 1. Simpan ke sheet Kas_Anggota
 * 2. Catat otomatis ke sheet Kas sebagai Pemasukan kategori Iuran Kas
 */
export async function catatPembayaranKas(
  namaQuery: string,
  bulanQuery: string,
  tahun: number = new Date().getFullYear(),
  nominal: number = NOMINAL_IURAN_DEFAULT,
  keterangan = '-'
): Promise<{
  success: boolean;
  message: string;
  nama: string;
  bulan: string;
  tahun: number;
  nominal: number;
}> {
  await ensureAnggotaSheets();
  const daftar = await getDaftarAnggota();

  const qNama = namaQuery.trim().toLowerCase();
  const foundAnggota = daftar.find(
    (a) => a.nama.toLowerCase() === qNama || a.nama.toLowerCase().includes(qNama)
  );

  if (!foundAnggota) {
    return {
      success: false,
      message: `Anggota dengan nama "${namaQuery}" tidak ditemukan di daftar anggota kas. Ketik /anggota untuk melihat daftar.`,
      nama: namaQuery,
      bulan: bulanQuery,
      tahun,
      nominal,
    };
  }

  const bulan = normalisasiBulan(bulanQuery);
  if (!bulan) {
    return {
      success: false,
      message: `Nama bulan "${bulanQuery}" tidak valid. Contoh yang benar: Januari, Feb, 03, dll.`,
      nama: foundAnggota.nama,
      bulan: bulanQuery,
      tahun,
      nominal,
    };
  }

  // Cek apakah sudah pernah bayar untuk bulan dan tahun ini
  const records = await readKasPaymentRecords();
  const existing = records.find(
    (r) =>
      r.nama.toLowerCase() === foundAnggota.nama.toLowerCase() &&
      r.bulan.toLowerCase() === bulan.toLowerCase() &&
      r.tahun === tahun
  );

  if (existing) {
    return {
      success: false,
      message: `⚠️ *${foundAnggota.nama}* sudah tercatat LUNAS untuk kas bulan *${bulan} ${tahun}*${existing.tgl ? ` (dibayar tgl ${existing.tgl})` : ''}.`,
      nama: foundAnggota.nama,
      bulan,
      tahun,
      nominal,
    };
  }

  const isoToday = new Date().toISOString().slice(0, 10);

  // 1. Catat ke sheet Kas_Anggota (langsung dalam format tabel matrix)
  records.push({
    nama: foundAnggota.nama,
    bulan,
    tahun,
    nominal,
    tgl: isoToday,
  });
  await writeKasMatrixToSheet(records, tahun);

  // 2. Masukkan otomatis sebagai transaksi Pemasukan di tab 'Kas' utama
  try {
    await appendTransaction(
      {
        type: 'Pemasukan',
        category: 'Iuran Kas',
        amount: nominal,
        description: `Iuran Kas Anggota ${foundAnggota.nama} - Bulan ${bulan} ${tahun}`,
        date: isoToday,
      },
      'Kas'
    );
  } catch (err) {
    console.warn('Gagal mencatat transaksi iuran ke tab Kas:', err);
  }

  return {
    success: true,
    message: `✅ Pembayaran kas berhasil dicatat!`,
    nama: foundAnggota.nama,
    bulan,
    tahun,
    nominal,
  };
}

export interface KasStatusBulanItem {
  nama: string;
  jabatan: string;
  bayar: number;
  kurang: number;
  tgl: string;
  isLunas: boolean;
}

/**
 * Mengecek status kas seluruh anggota untuk bulan dan tahun tertentu
 */
export async function cekStatusKasBulan(
  bulanQuery: string,
  tahun: number = new Date().getFullYear()
): Promise<{
  bulan: string;
  tahun: number;
  sudahBayar: KasStatusBulanItem[];
  belumBayar: KasStatusBulanItem[];
  totalTerkumpul: number;
  totalTunggakan: number;
  totalAnggotaAktif: number;
  targetKas: number;
}> {
  await ensureAnggotaSheets();
  const bulan = normalisasiBulan(bulanQuery) || DAFTAR_BULAN[new Date().getMonth()];

  const anggotaAktif = await getDaftarAnggota(true);
  const records = await readKasPaymentRecords();
  const paidMap = new Map<string, { nominal: number; tgl: string }>();

  for (const r of records) {
    if (r.bulan.toLowerCase() === bulan.toLowerCase() && r.tahun === tahun) {
      const key = r.nama.toLowerCase();
      const existing = paidMap.get(key);
      if (existing) {
        paidMap.set(key, {
          nominal: existing.nominal + r.nominal,
          tgl: r.tgl && r.tgl !== '-' ? r.tgl : existing.tgl,
        });
      } else {
        paidMap.set(key, { nominal: r.nominal, tgl: r.tgl || '-' });
      }
    }
  }

  const sudahBayar: KasStatusBulanItem[] = [];
  const belumBayar: KasStatusBulanItem[] = [];

  for (const a of anggotaAktif) {
    const paidInfo = paidMap.get(a.nama.toLowerCase());
    const bayar = paidInfo ? paidInfo.nominal : 0;
    const tgl = paidInfo ? paidInfo.tgl : '-';
    const kurang = Math.max(0, NOMINAL_IURAN_DEFAULT - bayar);
    const isLunas = bayar >= NOMINAL_IURAN_DEFAULT;

    const item: KasStatusBulanItem = {
      nama: a.nama,
      jabatan: a.jabatan,
      bayar,
      kurang,
      tgl,
      isLunas,
    };

    if (isLunas) {
      sudahBayar.push(item);
    } else {
      belumBayar.push(item);
    }
  }

  const totalTerkumpul = sudahBayar.reduce((acc, c) => acc + c.bayar, 0) + belumBayar.reduce((acc, c) => acc + c.bayar, 0);
  const totalTunggakan = belumBayar.reduce((acc, c) => acc + c.kurang, 0);
  const targetKas = anggotaAktif.length * NOMINAL_IURAN_DEFAULT;

  return {
    bulan,
    tahun,
    sudahBayar,
    belumBayar,
    totalTerkumpul,
    totalTunggakan,
    totalAnggotaAktif: anggotaAktif.length,
    targetKas,
  };
}

/**
 * Mengecek status kas untuk 1 anggota spesifik sepanjang tahun
 */
export async function cekStatusKasAnggota(
  namaQuery: string,
  tahun: number = new Date().getFullYear()
): Promise<{
  found: boolean;
  nama: string;
  status: string;
  jabatan: string;
  tahun: number;
  bulanLunas: string[];
  bulanBelum: string[];
  totalBayar: number;
  totalKurang: number;
  targetTahun: number;
}> {
  await ensureAnggotaSheets();
  const daftar = await getDaftarAnggota();
  const q = namaQuery.trim().toLowerCase();

  const anggota = daftar.find(
    (a) => a.nama.toLowerCase() === q || a.nama.toLowerCase().includes(q)
  );

  if (!anggota) {
    return {
      found: false,
      nama: namaQuery,
      status: '',
      jabatan: '',
      tahun,
      bulanLunas: [],
      bulanBelum: [],
      totalBayar: 0,
      totalKurang: 0,
      targetTahun: 0,
    };
  }

  const records = await readKasPaymentRecords();
  const lunasBulanSet = new Set<string>();
  let totalBayar = 0;

  for (const r of records) {
    if (r.nama.toLowerCase() === anggota.nama.toLowerCase() && r.tahun === tahun) {
      const bNormal = normalisasiBulan(r.bulan);
      if (bNormal) {
        lunasBulanSet.add(bNormal);
        totalBayar += r.nominal;
      }
    }
  }

  const bulanLunas: string[] = [];
  const bulanBelum: string[] = [];

  for (const b of DAFTAR_BULAN) {
    if (lunasBulanSet.has(b)) {
      bulanLunas.push(b);
    } else {
      bulanBelum.push(b);
    }
  }

  return {
    found: true,
    nama: anggota.nama,
    status: anggota.status,
    jabatan: anggota.jabatan,
    tahun,
    bulanLunas,
    bulanBelum,
    totalBayar,
    totalKurang: bulanBelum.length * NOMINAL_IURAN_DEFAULT,
    targetTahun: 12 * NOMINAL_IURAN_DEFAULT,
  };
}

export interface KasMatrixRow {
  nama: string;
  jabatan: string;
  bulanLunas: Record<string, boolean>;
  totalBayar: number;
  targetTahunan: number;
  kurang: number;
}

/**
 * Mengambil matriks checklist kas 12 bulan untuk seluruh anggota aktif pada tahun tertentu
 */
export async function getKasTahunanMatrix(
  tahun: number = new Date().getFullYear()
): Promise<{
  tahun: number;
  rows: KasMatrixRow[];
  totalTerkumpul: number;
  totalTunggakan: number;
  lunasSemuaCount: number;
}> {
  await ensureAnggotaSheets();
  const daftarAktif = await getDaftarAnggota(true);
  const records = await readKasPaymentRecords();
  const paidMap = new Map<string, { months: Set<string>; total: number }>();

  for (const r of records) {
    if (r.tahun !== tahun) continue;
    const rNama = r.nama.toLowerCase();
    const bNormal = normalisasiBulan(r.bulan);
    if (!bNormal) continue;

    if (!paidMap.has(rNama)) {
      paidMap.set(rNama, { months: new Set(), total: 0 });
    }
    const entry = paidMap.get(rNama)!;
    if (!entry.months.has(bNormal)) {
      entry.months.add(bNormal);
      entry.total += r.nominal;
    }
  }

  const targetTahunan = 12 * NOMINAL_IURAN_DEFAULT;
  let totalTerkumpul = 0;
  let totalTunggakan = 0;
  let lunasSemuaCount = 0;

  const rows: KasMatrixRow[] = daftarAktif.map((a) => {
    const entry = paidMap.get(a.nama.toLowerCase());
    const bulanLunas: Record<string, boolean> = {};
    for (const b of DAFTAR_BULAN) {
      bulanLunas[b] = entry ? entry.months.has(b) : false;
    }
    const totalBayar = entry ? entry.total : 0;
    const kurang = Math.max(0, targetTahunan - totalBayar);
    totalTerkumpul += totalBayar;
    totalTunggakan += kurang;
    if (kurang === 0) lunasSemuaCount++;

    return {
      nama: a.nama,
      jabatan: a.jabatan,
      bulanLunas,
      totalBayar,
      targetTahunan,
      kurang,
    };
  });

  return {
    tahun,
    rows,
    totalTerkumpul,
    totalTunggakan,
    lunasSemuaCount,
  };
}

/**
 * Membatalkan/menghapus catatan pembayaran kas anggota untuk bulan & tahun tertentu
 */
export async function batalPembayaranKas(
  namaQuery: string,
  bulanQuery: string,
  tahun: number = new Date().getFullYear()
): Promise<{ success: boolean; message: string }> {
  await ensureAnggotaSheets();
  const bulan = normalisasiBulan(bulanQuery);
  if (!bulan) {
    return { success: false, message: `Nama bulan "${bulanQuery}" tidak valid.` };
  }

  const records = await readKasPaymentRecords();
  const qNama = namaQuery.trim().toLowerCase();
  const idx = records.findIndex(
    (r) =>
      r.nama.toLowerCase() === qNama &&
      r.bulan.toLowerCase() === bulan.toLowerCase() &&
      r.tahun === tahun
  );

  if (idx < 0) {
    return { success: false, message: 'Data pembayaran kas tidak ditemukan.' };
  }

  records.splice(idx, 1);
  await writeKasMatrixToSheet(records, tahun);

  return {
    success: true,
    message: `Pembayaran kas ${namaQuery} bulan ${bulan} ${tahun} dibatalkan.`,
  };
}

interface KasPaymentRecord {
  nama: string;
  bulan: string;
  tahun: number;
  nominal: number;
  tgl: string;
}

function parseShortTglToIso(cellText: string): string {
  const m = cellText.match(/\((\d{2})\/(\d{2})\/(\d{2,4})\)/);
  if (m) {
    const yyyy = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${yyyy}-${m[2]}-${m[1]}`;
  }
  return '';
}

function formatShortTgl(raw: string): string {
  const m = String(raw || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1].slice(2)}`;
  return String(raw || '').trim();
}

/**
 * Membaca data pembayaran kas dari sheet `Kas_Anggota` (mendukung format matrix baru maupun log lama)
 */
async function readKasPaymentRecords(): Promise<KasPaymentRecord[]> {
  await ensureAnggotaSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_KAS_ANGGOTA}'!A1:R`,
  });
  const rows = res.data.values || [];
  if (rows.length <= 1) return [];

  const header = rows[0] || [];
  const isMatrixHeader =
    String(header[1] || '').trim().toLowerCase() === 'tahun' &&
    String(header[4] || '').trim().toUpperCase() === 'JAN';

  const records: KasPaymentRecord[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    const nama = String(r[0]).trim();
    const col1 = String(r[1] || '').trim();

    if (isMatrixHeader || /^\d{4}$/.test(col1)) {
      const tahun = parseInt(col1, 10) || new Date().getFullYear();
      for (let mIdx = 0; mIdx < DAFTAR_BULAN.length; mIdx++) {
        const cell = String(r[4 + mIdx] || '').trim();
        if (!cell) continue;
        const firstLine = cell.split('\n')[0] || '';
        const nominal = parseFloat(firstLine.replace(/[^0-9]/g, '')) || 0;
        if (nominal <= 0) continue;
        const tgl = parseShortTglToIso(cell);
        records.push({
          nama,
          bulan: DAFTAR_BULAN[mIdx],
          tahun,
          nominal,
          tgl,
        });
      }
    } else {
      const bNormal = normalisasiBulan(col1);
      const tahun = parseInt(String(r[2] || '').trim(), 10) || new Date().getFullYear();
      if (!bNormal) continue;
      const nominal =
        parseFloat(String(r[3] || '').replace(/[^0-9]/g, '')) || NOMINAL_IURAN_DEFAULT;
      const tgl = String(r[4] || '').trim();
      records.push({ nama, bulan: bNormal, tahun, nominal, tgl });
    }
  }

  return records;
}

/**
 * Menulis dan merapikan sheet `Kas_Anggota` langsung dalam bentuk tabel matrix (tanpa warna)
 */
async function writeKasMatrixToSheet(
  records: KasPaymentRecord[],
  defaultTahun: number = new Date().getFullYear()
): Promise<void> {
  const daftarAnggota = await getDaftarAnggota(false);
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties(sheetId,title)',
  });
  const targetSheet = meta.data.sheets?.find((s) => s.properties?.title === SHEET_KAS_ANGGOTA);
  const sheetId = targetSheet?.properties?.sheetId;

  const yearsSet = new Set<number>([defaultTahun]);
  for (const r of records) {
    if (r.tahun > 2000) yearsSet.add(r.tahun);
  }
  const years = Array.from(yearsSet).sort((a, b) => b - a);

  const bodyRows: Array<Array<string | number>> = [];
  const targetTahunan = 12 * NOMINAL_IURAN_DEFAULT;

  for (const tahun of years) {
    const paidByMember = new Map<string, Map<string, { nominal: number; tgl: string }>>();
    for (const r of records) {
      if (r.tahun !== tahun) continue;
      const key = r.nama.toLowerCase();
      if (!paidByMember.has(key)) paidByMember.set(key, new Map());
      const mMap = paidByMember.get(key)!;
      if (!mMap.has(r.bulan)) mMap.set(r.bulan, { nominal: r.nominal, tgl: r.tgl });
    }

    for (const a of daftarAnggota) {
      const mMap = paidByMember.get(a.nama.toLowerCase());
      let totalBayar = 0;

      const monthCells: number[] = DAFTAR_BULAN.map((bFull) => {
        const info = mMap?.get(bFull);
        if (info && info.nominal > 0) {
          totalBayar += info.nominal;
          return info.nominal;
        }
        return 0;
      });

      const kurang = Math.max(0, targetTahunan - totalBayar);
      bodyRows.push([
        a.nama,
        tahun,
        a.jabatan || 'Anggota',
        a.status || 'Aktif',
        ...monthCells,
        totalBayar,
        kurang,
      ]);
    }
  }

  await sheets.spreadsheets.values.clear({
    spreadsheetId,
    range: `'${SHEET_KAS_ANGGOTA}'!A1:R`,
  });

  const allValues = [HEADER_KAS_ANGGOTA, ...bodyRows];
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${SHEET_KAS_ANGGOTA}'!A1:R${allValues.length}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: allValues },
  });

  if (sheetId !== undefined && sheetId !== null) {
    const totalRows = allValues.length;
    const borderStyle = {
      style: 'SOLID',
      width: 1,
      color: { red: 0.82, green: 0.85, blue: 0.89 },
    };

    const requests: any[] = [
      {
        updateSheetProperties: {
          properties: {
            sheetId,
            gridProperties: { frozenRowCount: 1, frozenColumnCount: 1 },
          },
          fields: 'gridProperties.frozenRowCount,gridProperties.frozenColumnCount',
        },
      },
      { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 1 }, properties: { pixelSize: 190 }, fields: 'pixelSize' } },
      { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 1, endIndex: 2 }, properties: { pixelSize: 80 }, fields: 'pixelSize' } },
      { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 2, endIndex: 3 }, properties: { pixelSize: 150 }, fields: 'pixelSize' } },
      { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 3, endIndex: 4 }, properties: { pixelSize: 80 }, fields: 'pixelSize' } },
      { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 4, endIndex: 16 }, properties: { pixelSize: 100 }, fields: 'pixelSize' } },
      { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 16, endIndex: 18 }, properties: { pixelSize: 115 }, fields: 'pixelSize' } },
      { updateDimensionProperties: { range: { sheetId, dimension: 'ROWS', startIndex: 0, endIndex: 1 }, properties: { pixelSize: 34 }, fields: 'pixelSize' } },
      ...(totalRows > 1
        ? [{ updateDimensionProperties: { range: { sheetId, dimension: 'ROWS', startIndex: 1, endIndex: totalRows }, properties: { pixelSize: 30 }, fields: 'pixelSize' } }]
        : []),
      {
        setBasicFilter: {
          filter: {
            range: {
              sheetId,
              startRowIndex: 0,
              endRowIndex: totalRows,
              startColumnIndex: 0,
              endColumnIndex: 18,
            },
            ...(years.filter((y) => y !== defaultTahun).length > 0
              ? {
                  filterSpecs: [
                    {
                      columnIndex: 1,
                      filterCriteria: {
                        hiddenValues: years
                          .filter((y) => y !== defaultTahun)
                          .map((y) => String(y)),
                      },
                    },
                  ],
                }
              : {}),
          },
        },
      },
      {
        updateBorders: {
          range: { sheetId, startRowIndex: 0, endRowIndex: totalRows, startColumnIndex: 0, endColumnIndex: 18 },
          top: borderStyle,
          bottom: borderStyle,
          left: borderStyle,
          right: borderStyle,
          innerHorizontal: borderStyle,
          innerVertical: borderStyle,
        },
      },
      {
        repeatCell: {
          range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 18 },
          cell: {
            userEnteredFormat: {
              backgroundColor: { red: 0.95, green: 0.96, blue: 0.98 },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
              textFormat: { bold: true, fontSize: 10 },
            },
          },
          fields: 'userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,textFormat)',
        },
      },
      ...(totalRows > 1
        ? [
            {
              repeatCell: {
                range: { sheetId, startRowIndex: 1, endRowIndex: totalRows, startColumnIndex: 0, endColumnIndex: 18 },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: { red: 1, green: 1, blue: 1 },
                    verticalAlignment: 'MIDDLE',
                    wrapStrategy: 'WRAP',
                    textFormat: { bold: false, fontSize: 10 },
                  },
                },
                fields: 'userEnteredFormat(backgroundColor,verticalAlignment,wrapStrategy,textFormat)',
              },
            },
            {
              repeatCell: {
                range: { sheetId, startRowIndex: 1, endRowIndex: totalRows, startColumnIndex: 0, endColumnIndex: 1 },
                cell: {
                  userEnteredFormat: {
                    horizontalAlignment: 'LEFT',
                    textFormat: { bold: true, fontSize: 10 },
                  },
                },
                fields: 'userEnteredFormat(horizontalAlignment,textFormat)',
              },
            },
            {
              repeatCell: {
                range: { sheetId, startRowIndex: 1, endRowIndex: totalRows, startColumnIndex: 4, endColumnIndex: 18 },
                cell: {
                  userEnteredFormat: {
                    numberFormat: { type: 'CURRENCY', pattern: '"Rp"#,##0' },
                  },
                },
                fields: 'userEnteredFormat.numberFormat',
              },
            },
            {
              repeatCell: {
                range: { sheetId, startRowIndex: 1, endRowIndex: totalRows, startColumnIndex: 3, endColumnIndex: 16 },
                cell: {
                  userEnteredFormat: {
                    horizontalAlignment: 'CENTER',
                  },
                },
                fields: 'userEnteredFormat.horizontalAlignment',
              },
            },
            {
              repeatCell: {
                range: { sheetId, startRowIndex: 1, endRowIndex: totalRows, startColumnIndex: 16, endColumnIndex: 18 },
                cell: {
                  userEnteredFormat: {
                    horizontalAlignment: 'RIGHT',
                    textFormat: { bold: true, fontSize: 10 },
                  },
                },
                fields: 'userEnteredFormat(horizontalAlignment,textFormat)',
              },
            },
          ]
        : []),
    ];

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests },
    });
  }
}

export async function syncKasMatrixSheet(
  tahun: number = new Date().getFullYear()
): Promise<void> {
  const records = await readKasPaymentRecords();
  await writeKasMatrixToSheet(records, tahun);
}
