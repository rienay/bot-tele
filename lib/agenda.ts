import { google } from 'googleapis';
import { getGoogleAuth } from './googleAuth';

const SHEET_AGENDA = '_Agenda_Rapat';
const HEADERS = [
  'ID',
  'Judul',
  'Tanggal',
  'Waktu',
  'Lokasi',
  'PIC',
  'Status',
  'Notulen',
  'Waktu Input',
  'Berkas',
  'Dokumentasi',
];

export type AgendaStatus = 'Terjadwal' | 'Selesai';

export interface AgendaItem {
  rowNumber: number;
  id: string;
  judul: string;
  tanggal: string;
  waktu: string;
  lokasi: string;
  pic: string;
  status: AgendaStatus;
  notulen: string;
  waktuInput: string;
  berkas?: string;
  dokumentasi?: string;
}

function getSpreadsheetId(): string {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID || process.env.GOOGLE_SPREADSHEET_ID;
  if (!spreadsheetId) {
    throw new Error('GOOGLE_SHEET_ID belum dikonfigurasi.');
  }
  return spreadsheetId;
}

async function ensureAgendaSheet(): Promise<void> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties.title',
  });
  const exists = meta.data.sheets?.some(
    (s) => s.properties?.title === SHEET_AGENDA
  );

  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title: SHEET_AGENDA } } }],
      },
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${SHEET_AGENDA}'!A1:K1`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [HEADERS] },
    });
  }
}

export async function getAllAgenda(): Promise<AgendaItem[]> {
  await ensureAgendaSheet();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_AGENDA}'!A2:K`,
  });
  const rows = res.data.values || [];
  const items: AgendaItem[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || (!r[0] && !r[1])) continue;
    const rawStatus = String(r[6] || 'Terjadwal').trim();
    const status: AgendaStatus = rawStatus === 'Selesai' ? 'Selesai' : 'Terjadwal';

    items.push({
      rowNumber: i + 2,
      id: String(r[0] || `AGD-${String(i + 1).padStart(4, '0')}`).trim(),
      judul: String(r[1] || '-').trim(),
      tanggal: String(r[2] || '-').trim(),
      waktu: String(r[3] || '-').trim(),
      lokasi: String(r[4] || '-').trim(),
      pic: String(r[5] || '-').trim(),
      status,
      notulen: String(r[7] || '').trim(),
      waktuInput: String(r[8] || '').trim(),
      berkas: String(r[9] || '').trim(),
      dokumentasi: String(r[10] || '').trim(),
    });
  }

  return items.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
}

export async function tambahAgenda(data: {
  judul: string;
  tanggal: string;
  waktu?: string;
  lokasi?: string;
  pic?: string;
  status?: AgendaStatus;
  notulen?: string;
  berkas?: string;
  dokumentasi?: string;
}): Promise<AgendaItem> {
  await ensureAgendaSheet();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const existing = await getAllAgenda();
  let maxNum = 0;
  for (const it of existing) {
    const m = it.id.match(/^AGD-(\d+)/i);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  const id = `AGD-${String(maxNum + 1).padStart(4, '0')}`;
  const nowJakarta = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date());

  const rowValues = [
    id,
    data.judul.trim(),
    data.tanggal?.trim() || new Date().toISOString().slice(0, 10),
    data.waktu?.trim() || '-',
    data.lokasi?.trim() || '-',
    data.pic?.trim() || 'DKC Cilacap',
    data.status === 'Selesai' ? 'Selesai' : 'Terjadwal',
    data.notulen?.trim() || '',
    nowJakarta,
    data.berkas?.trim() || '',
    data.dokumentasi?.trim() || '',
  ];

  const appendRes = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${SHEET_AGENDA}'!A:K`,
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
    judul: rowValues[1],
    tanggal: rowValues[2],
    waktu: rowValues[3],
    lokasi: rowValues[4],
    pic: rowValues[5],
    status: rowValues[6] as AgendaStatus,
    notulen: rowValues[7],
    waktuInput: rowValues[8],
    berkas: rowValues[9],
    dokumentasi: rowValues[10],
  };
}

export async function updateAgendaByRow(
  rowNumber: number,
  data: {
    judul?: string;
    tanggal?: string;
    waktu?: string;
    lokasi?: string;
    pic?: string;
    status?: AgendaStatus;
    notulen?: string;
    berkas?: string;
    dokumentasi?: string;
  }
): Promise<AgendaItem> {
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error('Nomor baris agenda tidak valid.');
  }
  await ensureAgendaSheet();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const existingRes = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_AGENDA}'!A${rowNumber}:K${rowNumber}`,
  });
  const existing = existingRes.data.values?.[0] || [];
  if (existing.length === 0) {
    throw new Error('Data agenda tidak ditemukan.');
  }

  const updatedRow = [
    String(existing[0] || ''),
    data.judul !== undefined ? data.judul.trim() : String(existing[1] || '-'),
    data.tanggal !== undefined ? data.tanggal.trim() : String(existing[2] || '-'),
    data.waktu !== undefined ? data.waktu.trim() || '-' : String(existing[3] || '-'),
    data.lokasi !== undefined ? data.lokasi.trim() || '-' : String(existing[4] || '-'),
    data.pic !== undefined ? data.pic.trim() || '-' : String(existing[5] || '-'),
    data.status !== undefined
      ? data.status === 'Selesai'
        ? 'Selesai'
        : 'Terjadwal'
      : String(existing[6] || 'Terjadwal'),
    data.notulen !== undefined ? data.notulen.trim() : String(existing[7] || ''),
    String(existing[8] || ''),
    data.berkas !== undefined ? data.berkas.trim() : String(existing[9] || ''),
    data.dokumentasi !== undefined ? data.dokumentasi.trim() : String(existing[10] || ''),
  ];

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${SHEET_AGENDA}'!A${rowNumber}:K${rowNumber}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [updatedRow] },
  });

  return {
    rowNumber,
    id: updatedRow[0],
    judul: updatedRow[1],
    tanggal: updatedRow[2],
    waktu: updatedRow[3],
    lokasi: updatedRow[4],
    pic: updatedRow[5],
    status: updatedRow[6] === 'Selesai' ? 'Selesai' : 'Terjadwal',
    notulen: updatedRow[7],
    waktuInput: updatedRow[8],
    berkas: updatedRow[9],
    dokumentasi: updatedRow[10],
  };
}

export async function deleteAgendaByRow(rowNumber: number): Promise<void> {
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error('Nomor baris agenda tidak valid.');
  }
  await ensureAgendaSheet();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title))',
  });
  const target = meta.data.sheets?.find((s) => s.properties?.title === SHEET_AGENDA);
  const sheetId = target?.properties?.sheetId;
  if (sheetId === undefined || sheetId === null) {
    throw new Error(`Sheet "${SHEET_AGENDA}" tidak ditemukan.`);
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
