import { google } from 'googleapis';
import { getGoogleAuth } from './googleAuth';
import { getDaftarAnggota } from './kasAnggota';
import { appendTransaction } from './googleSheets';

export const SHEET_IURAN_KEGIATAN = '_Iuran_Kegiatan';
export const SHEET_IURAN_BAYAR = '_Iuran_Bayar';

const HEADER_KEGIATAN = ['ID', 'Nama Kegiatan', 'Nominal', 'Mode', 'Aktif', 'Waktu Dibuat'];
const HEADER_BAYAR = ['ID Kegiatan', 'Nama Anggota', 'Nominal', 'Tanggal', 'Keterangan'];

export type IuranMode = 'Sekali' | 'Cicilan';

export interface IuranKegiatan {
  id: string;
  nama: string;
  nominal: number;
  mode: IuranMode;
  aktif: boolean;
  createdAt: string;
}

export interface IuranMemberRow {
  nama: string;
  jabatan: string;
  totalBayar: number;
  target: number;
  kurang: number;
  isLunas: boolean;
}

export interface IuranDetail {
  kegiatan: IuranKegiatan;
  rows: IuranMemberRow[];
  totalTerkumpul: number;
  totalKurang: number;
  lunasCount: number;
}

function getSpreadsheetId(): string {
  const id = process.env.GOOGLE_SHEET_ID || process.env.GOOGLE_SPREADSHEET_ID;
  if (!id) throw new Error('GOOGLE_SHEET_ID belum dikonfigurasi.');
  return id;
}

async function ensureSheet(title: string, headers: string[]): Promise<void> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${title}'!A1:${String.fromCharCode(64 + headers.length)}1`,
    });
    if (!res.data.values || res.data.values.length === 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${title}'!A1`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [headers] },
      });
    }
  } catch (err: any) {
    if (err?.message?.includes('Unable to parse range') || err?.message?.includes('not found')) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [{ addSheet: { properties: { title } } }],
        },
      });
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${title}'!A1`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [headers] },
      });
    } else {
      throw err;
    }
  }
}

export async function ensureIuranSheets(): Promise<void> {
  await Promise.all([
    ensureSheet(SHEET_IURAN_KEGIATAN, HEADER_KEGIATAN),
    ensureSheet(SHEET_IURAN_BAYAR, HEADER_BAYAR),
  ]);
}

export async function getAllIuranKegiatan(): Promise<IuranKegiatan[]> {
  await ensureIuranSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_IURAN_KEGIATAN}'!A2:F`,
  });

  const rows = res.data.values || [];
  const list: IuranKegiatan[] = [];
  for (const r of rows) {
    if (!r[0] || !r[1]) continue;
    const modeRaw = String(r[3] || 'Sekali').trim().toLowerCase();
    const aktifRaw = String(r[4] || 'ON').trim().toUpperCase();
    list.push({
      id: String(r[0]).trim(),
      nama: String(r[1]).trim(),
      nominal: Number(String(r[2] || '0').replace(/[^0-9]/g, '')) || 0,
      mode: modeRaw === 'cicilan' ? 'Cicilan' : 'Sekali',
      aktif: aktifRaw === 'ON' || aktifRaw === 'TRUE' || aktifRaw === 'AKTIF',
      createdAt: String(r[5] || '').trim(),
    });
  }
  return list.reverse(); // Terbaru di depan
}

export async function createIuranKegiatan(params: {
  nama: string;
  nominal: number;
  mode: IuranMode;
}): Promise<IuranKegiatan> {
  await ensureIuranSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const id = `IUR-${Date.now().toString(36).toUpperCase()}`;
  const createdAt = new Date().toISOString().slice(0, 10);

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${SHEET_IURAN_KEGIATAN}'!A:F`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [[id, params.nama.trim(), params.nominal, params.mode, 'ON', `'${createdAt}`]],
    },
  });

  return {
    id,
    nama: params.nama.trim(),
    nominal: params.nominal,
    mode: params.mode,
    aktif: true,
    createdAt,
  };
}

export async function updateIuranKegiatan(
  id: string,
  updates: { aktif?: boolean; nama?: string; nominal?: number; mode?: IuranMode }
): Promise<boolean> {
  await ensureIuranSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_IURAN_KEGIATAN}'!A2:F`,
  });

  const rows = res.data.values || [];
  let rowIndex = -1;
  let current: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim() === id) {
      rowIndex = i + 2;
      current = rows[i];
      break;
    }
  }
  if (rowIndex < 0) return false;

  const nextNama = updates.nama !== undefined ? updates.nama.trim() : String(current[1] || '');
  const nextNominal = updates.nominal !== undefined ? updates.nominal : Number(current[2] || 0);
  const nextMode = updates.mode !== undefined ? updates.mode : String(current[3] || 'Sekali');
  const nextAktif =
    updates.aktif !== undefined ? (updates.aktif ? 'ON' : 'OFF') : String(current[4] || 'ON');

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${SHEET_IURAN_KEGIATAN}'!B${rowIndex}:E${rowIndex}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: {
      values: [[nextNama, nextNominal, nextMode, nextAktif]],
    },
  });

  return true;
}

export async function getIuranDashboardData(includeInactive: boolean): Promise<{
  kegiatanList: IuranKegiatan[];
  details: Record<string, IuranDetail>;
}> {
  const [allKegiatan, anggotaAktif] = await Promise.all([
    getAllIuranKegiatan(),
    getDaftarAnggota(true),
  ]);

  const visibleKegiatan = includeInactive ? allKegiatan : allKegiatan.filter((k) => k.aktif);
  const details: Record<string, IuranDetail> = {};

  if (visibleKegiatan.length === 0) {
    return { kegiatanList: visibleKegiatan, details };
  }

  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const resBayar = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_IURAN_BAYAR}'!A2:E`,
  });

  const bayarRows = resBayar.data.values || [];
  const payMap = new Map<string, number>();

  for (const r of bayarRows) {
    const kId = String(r[0] || '').trim();
    const nama = String(r[1] || '').trim().toLowerCase();
    const nom = Number(String(r[2] || '0').replace(/[^0-9.]/g, '')) || 0;
    if (!kId || !nama || nom <= 0) continue;
    const key = `${kId}::${nama}`;
    payMap.set(key, (payMap.get(key) || 0) + nom);
  }

  for (const keg of visibleKegiatan) {
    let totalTerkumpul = 0;
    let totalKurang = 0;
    let lunasCount = 0;

    const rows: IuranMemberRow[] = anggotaAktif.map((a) => {
      const totalBayar = payMap.get(`${keg.id}::${a.nama.toLowerCase()}`) || 0;
      const kurang = Math.max(0, keg.nominal - totalBayar);
      const isLunas = kurang === 0;
      totalTerkumpul += totalBayar;
      totalKurang += kurang;
      if (isLunas) lunasCount++;

      return {
        nama: a.nama,
        jabatan: a.jabatan,
        totalBayar,
        target: keg.nominal,
        kurang,
        isLunas,
      };
    });

    details[keg.id] = {
      kegiatan: keg,
      rows,
      totalTerkumpul,
      totalKurang,
      lunasCount,
    };
  }

  return { kegiatanList: visibleKegiatan, details };
}

export async function catatBayarIuran(params: {
  kegiatanId: string;
  kegiatanNama: string;
  namaAnggota: string;
  nominal: number;
  keterangan?: string;
}): Promise<void> {
  await ensureIuranSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();
  const isoToday = new Date().toISOString().slice(0, 10);

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${SHEET_IURAN_BAYAR}'!A:E`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [
        [
          params.kegiatanId,
          params.namaAnggota,
          params.nominal,
          `'${isoToday}`,
          params.keterangan || `Iuran ${params.kegiatanNama}`,
        ],
      ],
    },
  });

  try {
    await appendTransaction(
      {
        type: 'Pemasukan',
        category: 'Iuran Kas',
        amount: params.nominal,
        description: `Iuran ${params.kegiatanNama} - ${params.namaAnggota}`,
        date: isoToday,
      },
      'Kas'
    );
  } catch (err) {
    console.warn('Gagal mencatat pemasukan iuran ke tab Kas:', err);
  }
}

export async function batalBayarIuran(kegiatanId: string, namaAnggota: string): Promise<void> {
  await ensureIuranSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_IURAN_BAYAR}'!A2:E`,
  });

  const rows = res.data.values || [];
  const targetNama = namaAnggota.trim().toLowerCase();
  const clearRanges: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const rId = String(rows[i][0] || '').trim();
    const rNama = String(rows[i][1] || '').trim().toLowerCase();
    if (rId === kegiatanId && rNama === targetNama) {
      const rowNum = i + 2;
      clearRanges.push(`'${SHEET_IURAN_BAYAR}'!A${rowNum}:E${rowNum}`);
    }
  }

  if (clearRanges.length > 0) {
    await sheets.spreadsheets.values.batchClear({
      spreadsheetId,
      requestBody: { ranges: clearRanges },
    });
  }
}
