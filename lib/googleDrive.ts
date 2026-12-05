import { google } from 'googleapis';
import { Readable } from 'stream';
import sharp from 'sharp';
import { getGoogleAuth } from './googleAuth';

/**
 * Mengoptimalkan buffer foto (resize & kompresi JPEG) agar ukuran file kecil (~150-300KB)
 * dan upload ke Google Apps Script super cepat (< 1.5 detik) tanpa timeout di serverless Vercel.
 */
export async function optimizeReceiptImage(
  buffer: Buffer,
  mimeType: string = 'image/jpeg'
): Promise<{ buffer: Buffer; mimeType: string }> {
  try {
    // Jika bukan file gambar atau buffer sudah sangat kecil (< 150KB), gunakan aslinya
    if (!mimeType.startsWith('image/') || buffer.length < 150 * 1024) {
      return { buffer, mimeType };
    }

    const optimized = await sharp(buffer)
      .rotate() // Auto-orient berdasarkan EXIF orientation kamera HP
      .resize({
        width: 1600,
        height: 1600,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({
        quality: 80,
        progressive: true,
      })
      .toBuffer();

    return {
      buffer: optimized,
      mimeType: 'image/jpeg',
    };
  } catch (err) {
    console.warn('Gagal optimasi gambar dengan sharp, menggunakan buffer asli:', err);
    return { buffer, mimeType };
  }
}

/**
 * Mengekstrak ID folder dari URL atau string mentah
 * Contoh input: 'https://drive.google.com/drive/folders/1y6BDJs8FLWlE8Z0vgIis_8agiNzcRKpy?usp=drive_link'
 * Output: '1y6BDJs8FLWlE8Z0vgIis_8agiNzcRKpy'
 */
export function extractFolderId(rawIdOrUrl?: string): string {
  if (!rawIdOrUrl) return '';
  const trimmed = rawIdOrUrl.trim();
  const match = trimmed.match(/folders\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  return trimmed.split('?')[0].replace(/\/+$/, '');
}

/**
 * Mengunggah foto nota ke Google Drive.
 * Mendukung 2 metode:
 * 1. Webhook Google Apps Script (Sangat direkomendasikan untuk akun Gmail personal gratis agar memakai kuota 15GB pemilik)
 * 2. Service Account API langsung (untuk Google Workspace)
 */
export async function uploadReceiptToDrive(
  rawBuffer: Buffer,
  fileName: string,
  rawMimeType: string = 'image/jpeg'
): Promise<string | null> {
  const { buffer, mimeType } = await optimizeReceiptImage(rawBuffer, rawMimeType);
  const gasWebhookUrl = process.env.GOOGLE_DRIVE_GAS_URL;
  const folderId = extractFolderId(process.env.GOOGLE_DRIVE_FOLDER_ID);

  // Metode 1: Jika ada Google Apps Script Web App URL
  if (gasWebhookUrl && gasWebhookUrl.trim() !== '') {
    try {
      const response = await fetch(gasWebhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folderId: folderId || '',
          fileName,
          mimeType,
          base64: buffer.toString('base64'),
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.url) return data.url;
      }
    } catch (gasErr) {
      console.warn('Gagal upload via Google Apps Script:', gasErr);
    }
  }

  // Metode 2: Coba via Google Service Account Drive API
  try {
    const auth = getGoogleAuth();
    const drive = google.drive({ version: 'v3', auth });

    const stream = new Readable();
    stream.push(buffer);
    stream.push(null);

    const fileMetadata: Record<string, any> = {
      name: fileName,
    };

    if (folderId && folderId.trim() !== '') {
      fileMetadata.parents = [folderId.trim()];
    }

    const res = await drive.files.create({
      supportsAllDrives: true,
      requestBody: fileMetadata,
      media: {
        mimeType,
        body: stream,
      },
      fields: 'id, name, webViewLink, webContentLink',
    });

    const fileId = res.data.id;
    if (fileId) {
      try {
        await drive.permissions.create({
          fileId,
          supportsAllDrives: true,
          requestBody: {
            role: 'reader',
            type: 'anyone',
          },
        });
      } catch (permErr) {
        // Abaikan jika permission tidak bisa dibuat publik
      }
      return res.data.webViewLink || `https://drive.google.com/file/d/${fileId}/view`;
    }
  } catch (err: any) {
    console.warn('Upload via Service Account dilewati (keterbatasan kuota Service Account Gmail personal):', err?.message);
  }

  return null;
}

/**
 * Memeriksa status konfigurasi Google Drive saat ini
 */
export function getDriveConfigStatus() {
  const rawFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  const folderId = extractFolderId(rawFolderId);
  const gasUrl = process.env.GOOGLE_DRIVE_GAS_URL?.trim();

  const folderUrl = folderId
    ? `https://drive.google.com/drive/folders/${folderId}`
    : 'https://drive.google.com';

  return {
    hasFolder: Boolean(folderId),
    folderId,
    folderUrl,
    hasGas: Boolean(gasUrl),
    gasUrl,
    mode: gasUrl ? ('gas' as const) : folderId ? ('service_account' as const) : ('none' as const),
  };
}

/**
 * Menguji koneksi upload ke Google Drive dengan file dummy kecil
 */
export async function testDriveUpload(): Promise<{ success: boolean; message: string; url?: string }> {
  const config = getDriveConfigStatus();

  if (config.mode === 'none') {
    return {
      success: false,
      message: 'Belum ada konfigurasi Google Drive (GOOGLE_DRIVE_FOLDER_ID atau GOOGLE_DRIVE_GAS_URL kosong).',
    };
  }

  const dummyBuffer = Buffer.from(`Test upload bot pada ${new Date().toISOString()}`);
  const fileName = `test_bot_${Date.now()}.txt`;

  try {
    const link = await uploadReceiptToDrive(dummyBuffer, fileName, 'text/plain');
    if (link) {
      return {
        success: true,
        message: 'Koneksi upload Google Drive aktif dan normal! Foto nota dapat tersimpan.',
        url: link,
      };
    } else {
      return {
        success: false,
        message: config.mode === 'gas'
          ? 'Webhook Google Apps Script merespons error atau akses ditolak. Cek kembali hak akses Web App.'
          : 'Service Account tidak memiliki kuota penyimpanan untuk akun Gmail personal. Gunakan Google Apps Script Webhook.',
      };
    }
  } catch (err: any) {
    return {
      success: false,
      message: `Error saat pengujian upload: ${err?.message || err}`,
    };
  }
}

/**
 * Mengekstrak ID file Google Drive dari URL atau string
 */
export function extractDriveFileId(rawUrlOrId?: string): string {
  if (!rawUrlOrId) return '';
  const trimmed = rawUrlOrId.trim();
  const matchD = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD) return matchD[1];
  const matchId = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchId) return matchId[1];
  const matchDirect = trimmed.match(/^([a-zA-Z0-9_-]{20,})$/);
  if (matchDirect) return matchDirect[1];
  return '';
}

export interface DriveFileResult {
  id: string;
  name: string;
  mimeType: string;
  webViewLink: string;
  size?: string | null;
  createdTime?: string | null;
}

/**
 * Daftar ID folder surat & administrasi Google Drive yang terhubung
 */
export const SURAT_FOLDER_IDS = [
  // 4 Folder Utama dari User:
  '1LCwlNDwD922Y0EYsL3hKiz7Zo2nXUHRL', // 01_DKC_Cilacap
  '1NFps3FWK9T6Rd0DHefcN9iTlLqcXjw74', // 02_UNIT_DKC
  '1xm2xrsAN732ntGi2lwuU0yX0ysNf2gFT', // Berkas Persyaratan
  '1_4VqK8zidqkkMyPjFojT4r7eAG4sW678', // komputer dkc

  // Subfolder Surat & Administrasi:
  '1aHMjguyBmnen98jH4lwjcibVNp9ZyzKD', // 07_surat izin dll
  '1l-Vr6Y-qlIB8ahS80YvCcE5mGNuA-PKR', // 05_Surat_Permohonan_dan_Undangan
  '1PEIpv_k5fyNtOb5EjsGaK0IjpePg4caY', // 02_Berkas_SPPD_dan_Surat_Tugas
  '1bjjAlezvV-Zbk1yr8RuGEjt7WQ9d47ke', // 01_Administrasi_dan_SK
  '1h0xyKKc3qcMHaGXs5mrS-s00xNZx8XYU', // 06_SK_Sertifikat_dan_Keperluan_SKP
  '1RefCji9dj03SKO4Sk_NOKnYsUWMpluNg', // 06_bendahara
  '1RfneCTg2HYuWsKS20derdxlmjTksvpar', // 04_Formulir_dan_Respon
  '1P6xNqOQhaZdefmylMR5Yzm2D7bZv3y8u', // 04_Berkas_Proposal_Laporan_dan_LPJ
  '1Kg4JBckf8hmoc-xx9gojCczdlUJKrtdE', // 03_Berkas_Tanda_Terima_dan_Fasilitas
  '1ZeMqpjfo_3j_28b5iARBAHw7hdaEpYBb', // 01_Berkas_Anggaran_dan_RAB
  '1Dy0TGgYu67bjVrorVjGMXchBIPShlqKT', // 19. Keperluan SKP
  '1LNfdPpfcOFGQlMHdp3pQ0P4tfkOIIoPe', // file lain
  '1uuPSijLbH9PR2TgLypeiWWfICIWPnT-E', // 5_UPSK_dan_Unit_Lain
  '1iUgpMl5prOLHCyeypOOZjHKHQkfxGtTl', // 4_Unpasa_SakaPariwisata
  '1sRf8NZHWs-MbiCYljgV7uoYx6mWCajDV', // 3_Ubaloka
  '17F6MJ_iSOoIZi3oihmW5WZc-Ei5Zhq82', // 2_Cyber_CYJI
  '1ppvjNmiBBvnH2mj7DKV5hyg-nF7KPgCO', // 1_Paspanca
];

export function getAllSuratFolderIds(): string[] {
  const envVal = process.env.GOOGLE_DRIVE_SURAT_FOLDERS || process.env.GOOGLE_DRIVE_FOLDER_ID || '';
  const extracted = envVal
    .split(',')
    .map((s) => extractFolderId(s))
    .filter(Boolean);

  const combined = new Set([...SURAT_FOLDER_IDS, ...extracted]);
  return Array.from(combined);
}

const DRIVE_INDEX_SHEET = '_Drive_Index';
const MEMORY_INDEX_TTL_MS = 15 * 60 * 1000; // 15 menit
const SHEET_INDEX_TTL_MS = 6 * 60 * 60 * 1000; // 6 jam

let cachedDriveIndex: { files: DriveFileResult[]; timestamp: number } | null = null;
let inflightIndexPromise: Promise<DriveFileResult[]> | null = null;

type CompactDriveTuple = [string, string, string, string]; // [id, name, mimeType, createdTime]

async function readIndexFromSheet(): Promise<{ files: DriveFileResult[]; timestamp: number } | null> {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID || process.env.GOOGLE_SPREADSHEET_ID;
  if (!spreadsheetId) return null;
  try {
    const auth = getGoogleAuth();
    const sheets = google.sheets({ version: 'v4', auth });
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${DRIVE_INDEX_SHEET}'!A2:B50`,
    });
    const rows = res.data.values || [];
    if (rows.length === 0) return null;
    const ts = Number(rows[0]?.[0] || 0);
    if (!ts || Date.now() - ts > SHEET_INDEX_TTL_MS) return null;

    const files: DriveFileResult[] = [];
    for (const r of rows) {
      const chunkStr = String(r?.[1] || '').trim();
      if (!chunkStr) continue;
      const arr = JSON.parse(chunkStr) as CompactDriveTuple[];
      for (const [id, name, mimeType, createdTime] of arr) {
        files.push({
          id,
          name,
          mimeType,
          webViewLink: `https://drive.google.com/file/d/${id}/view`,
          createdTime: createdTime || undefined,
        });
      }
    }
    return files.length > 0 ? { files, timestamp: ts } : null;
  } catch {
    return null;
  }
}

async function saveIndexToSheet(files: DriveFileResult[], timestamp: number): Promise<void> {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID || process.env.GOOGLE_SPREADSHEET_ID;
  if (!spreadsheetId) return;
  try {
    const auth = getGoogleAuth();
    const sheets = google.sheets({ version: 'v4', auth });

    const meta = await sheets.spreadsheets.get({
      spreadsheetId,
      fields: 'sheets.properties.title',
    });
    const exists = meta.data.sheets?.some((s) => s.properties?.title === DRIVE_INDEX_SHEET);
    if (!exists) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: { requests: [{ addSheet: { properties: { title: DRIVE_INDEX_SHEET } } }] },
      });
    }

    const chunks: string[] = [];
    let currentBatch: CompactDriveTuple[] = [];
    let currentLen = 2;

    for (const f of files) {
      const tuple: CompactDriveTuple = [
        f.id,
        f.name,
        f.mimeType,
        f.createdTime ? f.createdTime.slice(0, 10) : '',
      ];
      const itemLen = JSON.stringify(tuple).length + 1;
      if (currentLen + itemLen > 42000 && currentBatch.length > 0) {
        chunks.push(JSON.stringify(currentBatch));
        currentBatch = [];
        currentLen = 2;
      }
      currentBatch.push(tuple);
      currentLen += itemLen;
    }
    if (currentBatch.length > 0) {
      chunks.push(JSON.stringify(currentBatch));
    }

    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: `'${DRIVE_INDEX_SHEET}'!A1:B50`,
    });

    const rows: string[][] = [['UpdatedAt', 'Chunk']];
    chunks.forEach((chunk, idx) => {
      rows.push([idx === 0 ? String(timestamp) : '', chunk]);
    });

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${DRIVE_INDEX_SHEET}'!A1:B${rows.length}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: rows },
    });
  } catch (err) {
    console.warn('Gagal menyimpan _Drive_Index:', err);
  }
}

async function buildDriveFileIndex(): Promise<DriveFileResult[]> {
  const auth = getGoogleAuth();
  const drive = google.drive({ version: 'v3', auth });
  const rootIds = getAllSuratFolderIds();

  const queue: string[] = [...rootIds];
  const visitedFolders = new Set<string>();
  const seenFileIds = new Set<string>();
  const files: DriveFileResult[] = [];
  const CONCURRENCY = 25;

  while (queue.length > 0 && visitedFolders.size < 1200) {
    const batch: string[] = [];
    while (queue.length > 0 && batch.length < CONCURRENCY) {
      const fid = queue.shift()!;
      if (!visitedFolders.has(fid)) {
        visitedFolders.add(fid);
        batch.push(fid);
      }
    }
    if (batch.length === 0) break;

    await Promise.all(
      batch.map(async (folderId) => {
        try {
          let pageToken: string | undefined = undefined;
          do {
            const res: any = await drive.files.list({
              q: `'${folderId}' in parents and trashed = false`,
              fields: 'nextPageToken, files(id, name, mimeType, webViewLink, createdTime)',
              pageSize: 500,
              pageToken,
              supportsAllDrives: true,
              includeItemsFromAllDrives: true,
            });
            for (const f of res.data.files || []) {
              if (!f.id) continue;
              if (f.mimeType === 'application/vnd.google-apps.folder') {
                if (!visitedFolders.has(f.id)) queue.push(f.id);
                continue;
              }
              const fname = String(f.name || '');
              const lower = fname.toLowerCase();
              if (
                lower.startsWith('nota_') ||
                lower.startsWith('inventaris_') ||
                lower.startsWith('chat_nota_') ||
                lower.startsWith('chat_inv_') ||
                lower.startsWith('piket_')
              ) {
                continue;
              }
              if (!seenFileIds.has(f.id)) {
                seenFileIds.add(f.id);
                files.push({
                  id: f.id,
                  name: fname || 'Dokumen Surat',
                  mimeType: f.mimeType || 'application/octet-stream',
                  webViewLink: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
                  createdTime: f.createdTime,
                });
              }
            }
            pageToken = res.data.nextPageToken || undefined;
          } while (pageToken);
        } catch {
          // Lewati folder yang tidak bisa diakses
        }
      })
    );
  }

  files.sort((a, b) => (b.createdTime || '').localeCompare(a.createdTime || ''));
  return files;
}

async function getDriveFileIndex(): Promise<DriveFileResult[]> {
  if (cachedDriveIndex && Date.now() - cachedDriveIndex.timestamp < MEMORY_INDEX_TTL_MS) {
    return cachedDriveIndex.files;
  }
  if (inflightIndexPromise) return inflightIndexPromise;

  inflightIndexPromise = (async () => {
    const fromSheet = await readIndexFromSheet();
    if (fromSheet) {
      cachedDriveIndex = { files: fromSheet.files, timestamp: Date.now() };
      return fromSheet.files;
    }

    const freshFiles = await buildDriveFileIndex();
    const now = Date.now();
    cachedDriveIndex = { files: freshFiles, timestamp: now };
    await saveIndexToSheet(freshFiles, now);
    return freshFiles;
  })().finally(() => {
    inflightIndexPromise = null;
  });

  return inflightIndexPromise;
}

/**
 * Mencari berkas langsung di Google Drive berdasarkan kata kunci (di seluruh folder & subfolder yang terhubung)
 */
export async function searchDriveFiles(query: string): Promise<DriveFileResult[]> {
  try {
    const cleanQ = query.toLowerCase().trim();
    const isShowAll =
      cleanQ === 'semua' ||
      cleanQ === 'all' ||
      cleanQ === 'daftar' ||
      cleanQ === 'list' ||
      cleanQ === 'semua surat' ||
      cleanQ === '*';

    const rawWords = cleanQ
      .replace(/['"\\]/g, '')
      .trim()
      .split(/\s+/)
      .filter((w) => w.length >= 2);

    if (!isShowAll && rawWords.length === 0) return [];

    const normalized = rawWords.map((w) => {
      if (w === 'ijin') return 'izin';
      if (w === 'ortu') return 'orang';
      if (w === 'rekom') return 'rekomendasi';
      return w;
    });

    const specificWords = normalized.filter((w) => w !== 'surat');
    const searchWords = specificWords.length > 0 ? specificWords : normalized;

    const allFiles = await getDriveFileIndex();
    if (isShowAll) {
      return allFiles.slice(0, 150);
    }

    const matched = allFiles.filter((f) => {
      const lowerName = f.name.toLowerCase();
      return searchWords.every((w) => lowerName.includes(w));
    });

    return matched.slice(0, 150);
  } catch (err) {
    console.warn('Gagal search drive files:', err);
    return [];
  }
}

/**
 * Mengunduh berkas dari Google Drive menjadi Buffer untuk dikirimkan langsung ke chat Telegram
 */
export async function downloadDriveFile(
  fileIdOrUrl: string
): Promise<{ buffer: Buffer; fileName: string; mimeType: string } | null> {
  const fileId = extractDriveFileId(fileIdOrUrl);
  if (!fileId) return null;

  try {
    const auth = getGoogleAuth();
    const drive = google.drive({ version: 'v3', auth });

    const meta = await drive.files.get({
      fileId,
      fields: 'name, mimeType, size',
      supportsAllDrives: true,
    });

    const fileName = meta.data.name || `dokumen_${fileId}.pdf`;
    const mimeType = meta.data.mimeType || 'application/pdf';

    // Jika ini adalah Google Docs native, export ke PDF
    if (mimeType.includes('vnd.google-apps.document')) {
      const exportRes = await drive.files.export(
        { fileId, mimeType: 'application/pdf' },
        { responseType: 'arraybuffer' }
      );
      const buffer = Buffer.from(exportRes.data as ArrayBuffer);
      return {
        buffer,
        fileName: fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`,
        mimeType: 'application/pdf',
      };
    }

    const res = await drive.files.get(
      { fileId, alt: 'media', supportsAllDrives: true },
      { responseType: 'arraybuffer' }
    );
    const buffer = Buffer.from(res.data as ArrayBuffer);

    return { buffer, fileName, mimeType };
  } catch (err: any) {
    console.warn(`Gagal download file drive (${fileId}):`, err?.message || err);
    return null;
  }
}


