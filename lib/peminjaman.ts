import { google } from 'googleapis';
import { getGoogleAuth } from './googleAuth';
import { normalisasiUnit } from './inventaris';

const SHEET_PEMINJAMAN = '_Peminjaman_Inventaris';
const HEADERS = [
  'ID',
  'Nama Barang',
  'Unit',
  'Jumlah',
  'Peminjam',
  'Tgl Pinjam',
  'Rencana Kembali',
  'Status',
  'Keterangan',
];

export interface PeminjamanItem {
  rowNumber: number;
  id: string;
  namaBarang: string;
  unit: string;
  jumlah: string;
  peminjam: string;
  tglPinjam: string;
  rencanaKembali: string;
  status: 'Dipinjam' | 'Dikembalikan';
  keterangan: string;
}

function getSpreadsheetId(): string {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID || process.env.GOOGLE_SPREADSHEET_ID;
  if (!spreadsheetId) {
    throw new Error('GOOGLE_SHEET_ID belum dikonfigurasi.');
  }
  return spreadsheetId;
}

async function ensurePeminjamanSheet(): Promise<void> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties.title',
  });
  const exists = meta.data.sheets?.some(
    (s) => s.properties?.title === SHEET_PEMINJAMAN
  );

  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title: SHEET_PEMINJAMAN } } }],
      },
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${SHEET_PEMINJAMAN}'!A1:I1`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [HEADERS] },
    });
  }
}

export async function getAllPeminjaman(unitFilter?: string): Promise<PeminjamanItem[]> {
  await ensurePeminjamanSheet();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_PEMINJAMAN}'!A2:I`,
  });
  const rows = res.data.values || [];
  const items: PeminjamanItem[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || (!r[0] && !r[1])) continue;
    const unit = normalisasiUnit(String(r[2] || 'DKC'));
    if (unitFilter && unitFilter !== 'Semua' && normalisasiUnit(unitFilter) !== unit) {
      continue;
    }
    const rawStatus = String(r[7] || 'Dipinjam').trim();
    const status = rawStatus === 'Dikembalikan' ? 'Dikembalikan' : 'Dipinjam';

    items.push({
      rowNumber: i + 2,
      id: String(r[0] || `PJM-${String(i + 1).padStart(4, '0')}`).trim(),
      namaBarang: String(r[1] || '-').trim(),
      unit,
      jumlah: String(r[3] || '1').trim(),
      peminjam: String(r[4] || '-').trim(),
      tglPinjam: String(r[5] || '-').trim(),
      rencanaKembali: String(r[6] || '-').trim(),
      status,
      keterangan: String(r[8] || '-').trim(),
    });
  }

  return items.reverse();
}

export async function tambahPeminjaman(data: {
  namaBarang: string;
  unit: string;
  jumlah: string | number;
  peminjam: string;
  tglPinjam: string;
  rencanaKembali?: string;
  keterangan?: string;
}): Promise<PeminjamanItem> {
  await ensurePeminjamanSheet();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const existing = await getAllPeminjaman();
  let maxNum = 0;
  for (const it of existing) {
    const m = it.id.match(/^PJM-(\d+)/i);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  const id = `PJM-${String(maxNum + 1).padStart(4, '0')}`;
  const finalUnit = normalisasiUnit(data.unit || 'DKC');
  const today = new Date().toISOString().slice(0, 10);

  const rowValues = [
    id,
    data.namaBarang.trim(),
    finalUnit,
    String(data.jumlah || '1').trim(),
    data.peminjam.trim(),
    data.tglPinjam?.trim() || today,
    data.rencanaKembali?.trim() || '-',
    'Dipinjam',
    data.keterangan?.trim() || '-',
  ];

  const appendRes = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${SHEET_PEMINJAMAN}'!A:I`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [rowValues] },
  });

  const updatedRange = appendRes.data.updates?.updatedRange || '';
  const matchRow = updatedRange.match(/!A(\d+)/);
  const rowNumber = matchRow ? parseInt(matchRow[1], 10) : existing.length + 2;

  return {
    rowNumber,
    id,
    namaBarang: rowValues[1],
    unit: finalUnit,
    jumlah: rowValues[3],
    peminjam: rowValues[4],
    tglPinjam: rowValues[5],
    rencanaKembali: rowValues[6],
    status: 'Dipinjam',
    keterangan: rowValues[8],
  };
}

export async function kembalikanPeminjaman(
  rowNumber: number,
  unitScope?: string
): Promise<void> {
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error('Nomor baris tidak valid.');
  }
  await ensurePeminjamanSheet();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const existingRes = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_PEMINJAMAN}'!A${rowNumber}:I${rowNumber}`,
  });
  const row = existingRes.data.values?.[0] || [];
  if (row.length === 0) throw new Error('Data peminjaman tidak ditemukan.');

  const rowUnit = normalisasiUnit(String(row[2] || 'DKC'));
  if (unitScope && normalisasiUnit(unitScope) !== rowUnit) {
    throw new Error('Akses ditolak: peminjaman ini milik unit lain.');
  }

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${SHEET_PEMINJAMAN}'!H${rowNumber}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [['Dikembalikan']] },
  });
}

export async function hapusPeminjaman(
  rowNumber: number,
  unitScope?: string
): Promise<void> {
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error('Nomor baris tidak valid.');
  }
  await ensurePeminjamanSheet();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  if (unitScope) {
    const existingRes = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${SHEET_PEMINJAMAN}'!A${rowNumber}:C${rowNumber}`,
    });
    const row = existingRes.data.values?.[0] || [];
    if (row.length === 0) throw new Error('Data peminjaman tidak ditemukan.');
    if (normalisasiUnit(unitScope) !== normalisasiUnit(String(row[2] || 'DKC'))) {
      throw new Error('Akses ditolak: peminjaman ini milik unit lain.');
    }
  }

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title))',
  });
  const target = meta.data.sheets?.find((s) => s.properties?.title === SHEET_PEMINJAMAN);
  const sheetId = target?.properties?.sheetId;
  if (sheetId === undefined || sheetId === null) {
    throw new Error(`Sheet "${SHEET_PEMINJAMAN}" tidak ditemukan.`);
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
