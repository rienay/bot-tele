import { google } from 'googleapis';
import { getGoogleAuth } from './googleAuth';
import { WebRoleKey } from './webAuth';

const SHEET_ACCOUNTS = '_Web_Accounts';
const SHEET_RECOVERY = '_Lupa_Akun';

const ACCOUNT_HEADERS = [
  'RecoveryCode',
  'Nama',
  'Bagian',
  'DeviceId',
  'Status',
  'WaktuDaftar',
];

const RECOVERY_HEADERS = [
  'Kode',
  'DeviceId',
  'Hint',
  'Waktu',
  'Status',
];

export interface WebAccountRecord {
  rowNumber: number;
  recoveryCode: string;
  nama: string;
  bagian: WebRoleKey;
  deviceId: string;
  status: string;
  waktuDaftar: string;
}

export interface RecoveryRequestRecord {
  rowNumber: number;
  kode: string;
  deviceId: string;
  hint: string;
  waktu: string;
  status: string;
}

function getSpreadsheetId(): string {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID || process.env.GOOGLE_SPREADSHEET_ID;
  if (!spreadsheetId) {
    throw new Error('GOOGLE_SHEET_ID belum dikonfigurasi.');
  }
  return spreadsheetId;
}

function generateShortCode(prefix: string): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

async function ensureAccountSheets(): Promise<void> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties.title',
  });
  const titles = new Set((meta.data.sheets || []).map((s) => s.properties?.title));

  const addRequests: Array<{ addSheet: { properties: { title: string } } }> = [];
  if (!titles.has(SHEET_ACCOUNTS)) {
    addRequests.push({ addSheet: { properties: { title: SHEET_ACCOUNTS } } });
  }
  if (!titles.has(SHEET_RECOVERY)) {
    addRequests.push({ addSheet: { properties: { title: SHEET_RECOVERY } } });
  }

  if (addRequests.length > 0) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: addRequests },
    });
  }

  if (!titles.has(SHEET_ACCOUNTS)) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${SHEET_ACCOUNTS}'!A1:F1`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [ACCOUNT_HEADERS] },
    });
  }
  if (!titles.has(SHEET_RECOVERY)) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${SHEET_RECOVERY}'!A1:E1`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [RECOVERY_HEADERS] },
    });
  }
}

export async function getAllWebAccounts(): Promise<WebAccountRecord[]> {
  await ensureAccountSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_ACCOUNTS}'!A2:F`,
  });
  const rows = res.data.values || [];
  const items: WebAccountRecord[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || (!r[0] && !r[1])) continue;
    items.push({
      rowNumber: i + 2,
      recoveryCode: String(r[0] || '').trim().toUpperCase(),
      nama: String(r[1] || '').trim().toLowerCase(),
      bagian: String(r[2] || 'dkc').trim().toLowerCase() as WebRoleKey,
      deviceId: String(r[3] || '').trim(),
      status: String(r[4] || 'Aktif').trim(),
      waktuDaftar: String(r[5] || '').trim(),
    });
  }

  return items;
}

export async function registerOrLoginWebAccount(params: {
  nama: string;
  bagian: WebRoleKey;
  deviceId: string;
}): Promise<
  | { ok: true; account: WebAccountRecord; isNew: boolean }
  | { ok: false; error: string }
> {
  const nama = params.nama.trim().toLowerCase();
  const deviceId = params.deviceId.trim();
  const bagian = params.bagian;

  if (!nama || nama.length < 2) {
    return { ok: false, error: 'Masukkan nama kamu minimal 2 huruf (huruf kecil semua).' };
  }
  if (!deviceId) {
    return { ok: false, error: 'Identitas perangkat tidak terbaca. Muat ulang halaman lalu coba lagi.' };
  }

  const accounts = await getAllWebAccounts();
  const byDevice = accounts.find((a) => a.deviceId === deviceId && a.status === 'Aktif');
  const byName = accounts.find((a) => a.nama === nama && a.status === 'Aktif');

  // Perangkat sudah terikat ke 1 akun -> hanya boleh masuk pakai akun itu
  if (byDevice) {
    if (byDevice.nama === nama && byDevice.bagian === bagian) {
      return { ok: true, account: byDevice, isNew: false };
    }
    return {
      ok: false,
      error:
        'Perangkat ini sudah terdaftar dengan 1 akun lain. Satu orang hanya bisa login 1 akun. Jika lupa nama akunmu, klik "Lupa Akun?".',
    };
  }

  // Nama sudah dipakai perangkat lain
  if (byName) {
    return {
      ok: false,
      error: `Nama "${nama}" sudah terdaftar. Jika itu akunmu di perangkat baru, minta Kode Akun dari Admin melalui menu "Lupa Akun?".`,
    };
  }

  // Daftar akun baru
  const existingCodes = new Set(accounts.map((a) => a.recoveryCode));
  let recoveryCode = generateShortCode('DKC');
  while (existingCodes.has(recoveryCode)) {
    recoveryCode = generateShortCode('DKC');
  }

  const nowJakarta = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date());

  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const rowValues = [recoveryCode, nama, bagian, deviceId, 'Aktif', nowJakarta];
  const appendRes = await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${SHEET_ACCOUNTS}'!A:F`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [rowValues] },
  });

  const matchRow = (appendRes.data.updates?.updatedRange || '').match(/!A(\d+)/);
  const rowNumber = matchRow ? parseInt(matchRow[1], 10) : accounts.length + 2;

  return {
    ok: true,
    isNew: true,
    account: {
      rowNumber,
      recoveryCode,
      nama,
      bagian,
      deviceId,
      status: 'Aktif',
      waktuDaftar: nowJakarta,
    },
  };
}

export async function loginWithRecoveryCode(params: {
  code: string;
  nama: string;
  deviceId: string;
}): Promise<
  | { ok: true; account: WebAccountRecord }
  | { ok: false; error: string }
> {
  const code = params.code.trim().toUpperCase();
  const nama = params.nama.trim().toLowerCase();
  const deviceId = params.deviceId.trim();

  if (!code || !nama) {
    return { ok: false, error: 'Masukkan Kode Akun dan nama (huruf kecil).' };
  }

  const accounts = await getAllWebAccounts();
  const match = accounts.find(
    (a) => a.recoveryCode === code && a.nama === nama && a.status === 'Aktif'
  );
  if (!match) {
    return { ok: false, error: 'Kode Akun atau nama tidak cocok.' };
  }

  // Update deviceId ke perangkat saat ini jika berubah
  if (deviceId && match.deviceId !== deviceId) {
    const auth = getGoogleAuth();
    const sheets = google.sheets({ version: 'v4', auth });
    const spreadsheetId = getSpreadsheetId();
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${SHEET_ACCOUNTS}'!D${match.rowNumber}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [[deviceId]] },
    });
    match.deviceId = deviceId;
  }

  return { ok: true, account: match };
}

export async function createRecoveryRequest(params: {
  deviceId: string;
  hint?: string;
}): Promise<{ code: string; hasBoundAccount: boolean }> {
  const deviceId = params.deviceId.trim();
  const hint = String(params.hint || '').trim().toLowerCase();

  const accounts = await getAllWebAccounts();
  const byDevice = deviceId
    ? accounts.find((a) => a.deviceId === deviceId && a.status === 'Aktif')
    : undefined;

  if (byDevice) {
    return { code: byDevice.recoveryCode, hasBoundAccount: true };
  }

  // Jika deviceId belum ketemu (misal ganti HP / hapus cache), buat kode permintaan CEK-XXXX
  await ensureAccountSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();

  const code = generateShortCode('CEK');
  const nowJakarta = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date());

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${SHEET_RECOVERY}'!A:E`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [[code, deviceId || '-', hint || '-', nowJakarta, 'Menunggu']],
    },
  });

  return { code, hasBoundAccount: false };
}

export async function lookupAccountByCodeForAdmin(rawCode: string): Promise<{
  account: WebAccountRecord | null;
  recoveryRequest: RecoveryRequestRecord | null;
  candidates: WebAccountRecord[];
}> {
  const code = rawCode.trim().toUpperCase();
  const accounts = await getAllWebAccounts();

  const direct = accounts.find((a) => a.recoveryCode === code) || null;
  if (direct) {
    return { account: direct, recoveryRequest: null, candidates: [] };
  }

  await ensureAccountSheets();
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${SHEET_RECOVERY}'!A2:E`,
  });
  const rows = res.data.values || [];
  let recoveryRequest: RecoveryRequestRecord | null = null;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (String(r[0] || '').trim().toUpperCase() === code) {
      recoveryRequest = {
        rowNumber: i + 2,
        kode: String(r[0] || '').trim().toUpperCase(),
        deviceId: String(r[1] || '').trim(),
        hint: String(r[2] || '').trim(),
        waktu: String(r[3] || '').trim(),
        status: String(r[4] || '').trim(),
      };
      break;
    }
  }

  const hint = recoveryRequest?.hint && recoveryRequest.hint !== '-' ? recoveryRequest.hint : '';
  const candidates = hint
    ? accounts.filter(
        (a) =>
          a.nama.includes(hint) ||
          a.bagian.includes(hint)
      )
    : accounts.slice(0, 15);

  return { account: null, recoveryRequest, candidates };
}

export async function resetWebAccountByName(rawNama: string): Promise<WebAccountRecord | null> {
  const nama = rawNama.trim().toLowerCase();
  const accounts = await getAllWebAccounts();
  const target = accounts.find((a) => a.nama === nama && a.status === 'Aktif');
  if (!target) return null;

  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: 'v4', auth });
  const spreadsheetId = getSpreadsheetId();
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${SHEET_ACCOUNTS}'!E${target.rowNumber}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [['Nonaktif']] },
  });
  return target;
}
