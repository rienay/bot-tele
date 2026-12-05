import { google } from 'googleapis';
import { getGoogleAuth } from './googleAuth';
import { normalisasiUnit } from './inventaris';

const SHEET_JADWAL = '_Piket_Jadwal';
const SHEET_LAPORAN = '_Piket_Laporan';

const JADWAL_HEADERS = [
  'ID',
  'Kategori',
  'Unit',
  'Petugas',
  'Tanggal / Hari',
  'Jam',
  'Tugas',
  'Waktu Input',
];

const LAPORAN_HEADERS = [
  'ID',
  'Kategori',
  'Nama',
  'Unit',
  'Tanggal',
  'Jam',
  'Deskripsi Tugas',
  'Foto',
  'Poin',
  'Waktu Input',
];

export type PiketKategori = 'DKC' | 'Unit';

export interface PiketJadwalItem {
  rowNumber: number;
  id: string;
  kategori: PiketKategori;
  unit: string;
  petugas: string;
  tanggal: string;
  jam: string;
  tugas: string;
  waktuInput: string;
}

export interface PiketLaporanItem {
  rowNumber: number;
  id: string;
  kategori: PiketKategori;
  nama: string;
  unit: string;
  tanggal: string;
  jam: string;
  deskripsi: string;
  foto: string;
  poin: number;
  waktuInput: string;
}

export interface PiketPointAnggota {
  nama: string;
  unit: string;
  kategori: PiketKategori;
  jumlahPiket: number;
  totalPoin: number;
}

export interface PiketPointUnit {
  unit: string;
  kategori: PiketKategori;
  jumlahPiket: number;
  totalPoin: number;
}

export const DEFAULT_PIKET_POIN = 10;

function getSpreadsheetId(): string {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID || process.env.GOOGLE_SPREADSHEET_ID;
  if (!spreadsheetId) {
    throw new Error('GOOGLE_SHEET_ID belum dikonfigurasi.');
  }
  return spreadsheetId;
}

function normalizeKategori(raw: string, unit?: string): PiketKategori {
  const k = String(raw || '').trim().toLowerCase();
  if (k === 'unit') return 'Unit';
  if (k === 'dkc') return 'DKC';
  return unit && normalisasiUnit(unit) !== 'DKC' ? 'Unit' : 'DKC';
}

async function ensurePiketSheets(): Promise<void> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties.title',
  });
  const titles = new Set((meta.data.sheets || []).map((s) => s.properties?.title));

  const addRequests: Array<{ addSheet: { properties: { title: string } } }> = [];
  if (!titles.has(SHEET_JADWAL)) {
    addRequests.push({ addSheet: { properties: { title: SHEET_JADWAL } } });
  }
  if (!titles.has(SHEET_LAPORAN)) {
    addRequests.push({ addSheet: { properties: { title: SHEET_LAPORAN } } });
  }

  if (addRequests.length > 0) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: addRequests },
    });
  }

  if (!titles.has(SHEET_JADWAL)) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${SHEET_JADWAL}'!A1:H1`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [JADWAL_HEADERS] },
    });
  }

  if (!titles.has(SHEET_LAPORAN)) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${SHEET_LAPORAN}'!A1:J1`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [LAPORAN_HEADERS] },
    });
  }
}

export async function getAllJadwalPiket(): Promise<PiketJadwalItem[]> {
  await ensurePiketSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_JADWAL}'!A2:H`,
  });
  const rows = res.data.values || [];
  const items: PiketJadwalItem[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || (!r[0] && !r[3])) continue;
    const unit = normalisasiUnit(String(r[2] || 'DKC'));
    const kategori = normalizeKategori(String(r[1] || ''), unit);

    items.push({
      rowNumber: i + 2,
      id: String(r[0] || `JDW-${String(i + 1).padStart(4, '0')}`).trim(),
      kategori,
      unit,
      petugas: String(r[3] || '-').trim(),
      tanggal: String(r[4] || '-').trim(),
      jam: String(r[5] || '-').trim(),
      tugas: String(r[6] || '-').trim(),
      waktuInput: String(r[7] || '').trim(),
    });
  }

  return items.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
}

export async function getAllLaporanPiket(): Promise<PiketLaporanItem[]> {
  await ensurePiketSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_LAPORAN}'!A2:J`,
  });
  const rows = res.data.values || [];
  const items: PiketLaporanItem[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || (!r[0] && !r[2])) continue;
    const unit = normalisasiUnit(String(r[3] || 'DKC'));
    const kategori = normalizeKategori(String(r[1] || ''), unit);
    const poin = Number(String(r[8] ?? DEFAULT_PIKET_POIN).replace(/[^0-9-]/g, '')) || DEFAULT_PIKET_POIN;

    items.push({
      rowNumber: i + 2,
      id: String(r[0] || `PKT-${String(i + 1).padStart(4, '0')}`).trim(),
      kategori,
      nama: String(r[2] || '-').trim(),
      unit,
      tanggal: String(r[4] || '-').trim(),
      jam: String(r[5] || '-').trim(),
      deskripsi: String(r[6] || '-').trim(),
      foto: String(r[7] || '').trim(),
      poin,
      waktuInput: String(r[9] || '').trim(),
    });
  }

  return items.reverse();
}

export function buildPiketLeaderboard(laporan: PiketLaporanItem[]): {
  byAnggota: PiketPointAnggota[];
  byUnit: PiketPointUnit[];
} {
  const anggotaMap = new Map<string, PiketPointAnggota>();
  const unitMap = new Map<string, PiketPointUnit>();

  for (const item of laporan) {
    const keyAnggota = `${item.nama.toLowerCase()}::${item.unit}::${item.kategori}`;
    const prevA = anggotaMap.get(keyAnggota);
    if (prevA) {
      prevA.jumlahPiket += 1;
      prevA.totalPoin += item.poin;
    } else {
      anggotaMap.set(keyAnggota, {
        nama: item.nama,
        unit: item.unit,
        kategori: item.kategori,
        jumlahPiket: 1,
        totalPoin: item.poin,
      });
    }

    const keyUnit = `${item.unit}::${item.kategori}`;
    const prevU = unitMap.get(keyUnit);
    if (prevU) {
      prevU.jumlahPiket += 1;
      prevU.totalPoin += item.poin;
    } else {
      unitMap.set(keyUnit, {
        unit: item.unit,
        kategori: item.kategori,
        jumlahPiket: 1,
        totalPoin: item.poin,
      });
    }
  }

  return {
    byAnggota: Array.from(anggotaMap.values()).sort(
      (a, b) => b.totalPoin - a.totalPoin || b.jumlahPiket - a.jumlahPiket
    ),
    byUnit: Array.from(unitMap.values()).sort(
      (a, b) => b.totalPoin - a.totalPoin || b.jumlahPiket - a.jumlahPiket
    ),
  };
}

export async function tambahJadwalPiket(data: {
  kategori: PiketKategori;
  unit: string;
  petugas: string;
  tanggal: string;
  jam?: string;
  tugas?: string;
}): Promise<PiketJadwalItem> {
  await ensurePiketSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const existing = await getAllJadwalPiket();
  let maxNum = 0;
  for (const it of existing) {
    const m = it.id.match(/^JDW-(\d+)/i);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  const id = `JDW-${String(maxNum + 1).padStart(4, '0')}`;
  const unit = data.kategori === 'DKC' ? 'DKC' : normalisasiUnit(data.unit || 'CYJI');
  const nowJakarta = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date());

  const rowValues = [
    id,
    data.kategori,
    unit,
    data.petugas.trim(),
    data.tanggal.trim(),
    data.jam?.trim() || '08:00 - 16:00',
    data.tugas?.trim() || 'Piket Sanggar',
    nowJakarta,
  ];

  const appendRes = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${SHEET_JADWAL}'!A:H`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [rowValues] },
  });
  const matchRow = (appendRes.data.updates?.updatedRange || '').match(/!A(\d+)/);
  const rowNumber = matchRow ? parseInt(matchRow[1], 10) : existing.length + 2;

  return {
    rowNumber,
    id,
    kategori: data.kategori,
    unit,
    petugas: rowValues[3],
    tanggal: rowValues[4],
    jam: rowValues[5],
    tugas: rowValues[6],
    waktuInput: nowJakarta,
  };
}

export async function updateJadwalPiket(
  rowNumber: number,
  data: {
    kategori: PiketKategori;
    unit: string;
    petugas: string;
    tanggal: string;
    jam?: string;
    tugas?: string;
  }
): Promise<void> {
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error('Nomor baris jadwal tidak valid.');
  }
  await ensurePiketSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const existingRes = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_JADWAL}'!A${rowNumber}:H${rowNumber}`,
  });
  const existing = existingRes.data.values?.[0] || [];
  if (existing.length === 0) throw new Error('Jadwal piket tidak ditemukan.');

  const unit = data.kategori === 'DKC' ? 'DKC' : normalisasiUnit(data.unit || 'CYJI');
  const updatedRow = [
    String(existing[0] || ''),
    data.kategori,
    unit,
    data.petugas.trim(),
    data.tanggal.trim(),
    data.jam?.trim() || '-',
    data.tugas?.trim() || '-',
    String(existing[7] || ''),
  ];

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${SHEET_JADWAL}'!A${rowNumber}:H${rowNumber}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [updatedRow] },
  });
}

export async function tambahLaporanPiket(data: {
  kategori: PiketKategori;
  nama: string;
  unit: string;
  tanggal: string;
  jam: string;
  deskripsi: string;
  foto?: string;
  poin?: number;
}): Promise<PiketLaporanItem> {
  await ensurePiketSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const existing = await getAllLaporanPiket();
  let maxNum = 0;
  for (const it of existing) {
    const m = it.id.match(/^PKT-(\d+)/i);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  const id = `PKT-${String(maxNum + 1).padStart(4, '0')}`;
  const unit = normalisasiUnit(data.unit || (data.kategori === 'DKC' ? 'DKC' : 'CYJI'));
  const poin = typeof data.poin === 'number' && !Number.isNaN(data.poin) ? data.poin : DEFAULT_PIKET_POIN;
  const nowJakarta = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date());

  const rowValues = [
    id,
    data.kategori,
    data.nama.trim(),
    unit,
    data.tanggal.trim(),
    data.jam.trim(),
    data.deskripsi.trim(),
    data.foto?.trim() || '',
    poin,
    nowJakarta,
  ];

  const appendRes = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${SHEET_LAPORAN}'!A:J`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [rowValues] },
  });
  const matchRow = (appendRes.data.updates?.updatedRange || '').match(/!A(\d+)/);
  const rowNumber = matchRow ? parseInt(matchRow[1], 10) : existing.length + 2;

  return {
    rowNumber,
    id,
    kategori: data.kategori,
    nama: rowValues[2] as string,
    unit,
    tanggal: rowValues[4] as string,
    jam: rowValues[5] as string,
    deskripsi: rowValues[6] as string,
    foto: rowValues[7] as string,
    poin,
    waktuInput: nowJakarta,
  };
}

export async function updatePoinLaporanPiket(
  rowNumber: number,
  poin: number
): Promise<void> {
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error('Nomor baris laporan tidak valid.');
  }
  await ensurePiketSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${SHEET_LAPORAN}'!I${rowNumber}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [[poin]] },
  });
}

export async function deletePiketRow(
  target: 'jadwal' | 'laporan',
  rowNumber: number
): Promise<void> {
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error('Nomor baris tidak valid.');
  }
  await ensurePiketSheets();
  const sheetName = target === 'jadwal' ? SHEET_JADWAL : SHEET_LAPORAN;
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title))',
  });
  const found = meta.data.sheets?.find((s) => s.properties?.title === sheetName);
  const sheetId = found?.properties?.sheetId;
  if (sheetId === undefined || sheetId === null) {
    throw new Error(`Sheet "${sheetName}" tidak ditemukan.`);
  }

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: rowNumber - 1,
              endIndex: rowNumber,
            },
          },
        },
      ],
    },
  });
}
