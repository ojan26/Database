import { Siswa, Guru, SuratMasuk, SuratKeluar, AuditLog } from '../types';

// Default Spreadsheet ID provided by the user
export const DEFAULT_SPREADSHEET_ID = '1KLIBbnXEhfeXoT0ztp06SY_rMWjumZZjJc7kvjt_chw';

export interface SpreadsheetMetadata {
  title: string;
  sheets: {
    id: number;
    title: string;
  }[];
}

// Helper to standardise search terms for header mapping
function normalizeHeader(header: string): string {
  return header.toString().toLowerCase().trim().replace(/[\s_\-\/]/g, '');
}

/**
 * Test Google Apps Script Connection
 */
export async function testAppsScriptConnection(url: string): Promise<{ success: boolean; title?: string; error?: string }> {
  if (!url) {
    return { success: false, error: 'URL tidak boleh kosong.' };
  }
  if (!url.startsWith('https://script.google.com/')) {
    return { success: false, error: 'Format URL tidak valid. Harus dimulai dengan https://script.google.com/' };
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'getMetadata',
        spreadsheetId: localStorage.getItem('edumaster_spreadsheet_id') || DEFAULT_SPREADSHEET_ID
      }),
    });

    if (!response.ok) {
      return { success: false, error: `HTTP ${response.status}: ${response.statusText}` };
    }

    const result = await response.json();
    if (result.success) {
      return { success: true, title: result.data?.title || 'Google Sheets Terhubung' };
    } else {
      return { success: false, error: result.error || 'Gagal terhubung dengan database.' };
    }
  } catch (err: any) {
    console.error('Test connection error:', err);
    return {
      success: false,
      error: 'Failed to fetch. Hal ini biasanya karena "Who has access" belum diset ke "Anyone", atau Anda belum menyetujui izin otorisasi saat mendeploy Apps Script.'
    };
  }
}

/**
 * Helper to call Google Apps Script Web App
 */
async function callAppsScript(action: string, payload: any = {}): Promise<any> {
  const url = localStorage.getItem('edumaster_apps_script_url') || 'https://script.google.com/macros/s/AKfycbxM_j4HUpdgxUZJ6M6u0dWWUIrNuL79_E5beXy6zl7wUodTiv6jraGE_KueQMG8lt1J/exec';
  if (!url) {
    throw new Error('URL Google Apps Script belum dikonfigurasi di Pengaturan.');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action,
        payload,
        spreadsheetId: localStorage.getItem('edumaster_spreadsheet_id') || DEFAULT_SPREADSHEET_ID
      }),
    });
  } catch (err: any) {
    console.error('Fetch error details:', err);
    throw new Error(
      'Gagal menghubungkan ke Google Apps Script (Failed to fetch).\n' +
      'Hal ini biasanya terjadi karena beberapa kemungkinan berikut:\n' +
      '1. Pengaturan "Who has access" (Yang memiliki akses) di Google Apps Script belum diatur ke "Anyone" (Siapa saja).\n' +
      '2. URL Web App yang Anda masukkan salah, kurang lengkap, atau belum di-Deploy ulang setelah modifikasi.\n' +
      '3. Masalah CORS browser karena otentikasi Google menghalangi request langsung.\n\n' +
      '👉 Solusi Cepat: Di Google Apps Script editor, klik Deploy -> Manage deployments -> Klik tombol Pensil (Edit) -> Pastikan "Who has access" diatur ke "Anyone" -> Klik Deploy ulang, lalu salin URL Web App (/exec) terbaru Anda.'
    );
  }

  if (!response.ok) {
    throw new Error(`Gagal menghubungi Google Apps Script: ${response.statusText}`);
  }

  let result: any;
  try {
    result = await response.json();
  } catch (jsonErr) {
    throw new Error('Gagal memproses respon JSON dari Apps Script. Pastikan URL yang dimasukkan benar-benar URL Web App (berakhiran /exec), bukan URL Editor Apps Script atau tautan Google Sheets.');
  }

  if (!result.success) {
    throw new Error(result.error || 'Terjadi kesalahan tidak diketahui di Google Apps Script.');
  }

  return result.data;
}

/**
 * Fetch spreadsheet metadata to check for sheets and get their IDs.
 */
export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  if (connectionMethod === 'apps_script') {
    return callAppsScript('getMetadata');
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,sheets.properties.sheetId,sheets.properties.title`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gagal mengambil metadata Spreadsheet: ${response.statusText} (${errText})`);
  }

  const data = await response.json();
  return {
    title: data.properties.title,
    sheets: data.sheets.map((s: any) => ({
      id: s.properties.sheetId,
      title: s.properties.title,
    })),
  };
}

/**
 * Ensure both "SISWA", "GURU", "SURAT_MASUK", and "SURAT_KELUAR" sheets exist. If they don't, create them.
 */
export async function ensureRequiredSheets(
  accessToken: string,
  spreadsheetId: string,
  metadata: SpreadsheetMetadata
): Promise<SpreadsheetMetadata> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  let currentMeta = metadata;

  if (connectionMethod === 'apps_script') {
    try {
      currentMeta = await callAppsScript('ensureRequiredSheets');
    } catch (err) {
      console.warn('Gagal memanggil ensureRequiredSheets via Apps Script:', err);
    }
  }

  const hasSiswa = currentMeta.sheets.some((s) => s.title === 'SISWA');
  const hasGuru = currentMeta.sheets.some((s) => s.title === 'GURU');
  const hasSuratMasuk = currentMeta.sheets.some((s) => s.title === 'SURAT_MASUK');
  const hasSuratKeluar = currentMeta.sheets.some((s) => s.title === 'SURAT_KELUAR');
  const hasAuditLog = currentMeta.sheets.some((s) => s.title === 'AUDIT_LOG');

  if (hasSiswa && hasGuru && hasSuratMasuk && hasSuratKeluar && hasAuditLog) {
    return currentMeta;
  }

  const requests: any[] = [];
  if (!hasSiswa) {
    requests.push({
      addSheet: {
        properties: { title: 'SISWA' },
      },
    });
  }
  if (!hasGuru) {
    requests.push({
      addSheet: {
        properties: { title: 'GURU' },
      },
    });
  }
  if (!hasSuratMasuk) {
    requests.push({
      addSheet: {
        properties: { title: 'SURAT_MASUK' },
      },
    });
  }
  if (!hasSuratKeluar) {
    requests.push({
      addSheet: {
        properties: { title: 'SURAT_KELUAR' },
      },
    });
  }
  if (!hasAuditLog) {
    requests.push({
      addSheet: {
        properties: { title: 'AUDIT_LOG' },
      },
    });
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ requests }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.warn(`Gagal membuat lembar data (sheets) baru via API fallback: ${errText}`);
  } else {
    // Initialize headers for any newly created sheets
    if (!hasSiswa) await initializeSheetHeaders(accessToken, spreadsheetId, 'SISWA');
    if (!hasGuru) await initializeSheetHeaders(accessToken, spreadsheetId, 'GURU');
    if (!hasSuratMasuk) await initializeSheetHeaders(accessToken, spreadsheetId, 'SURAT_MASUK');
    if (!hasSuratKeluar) await initializeSheetHeaders(accessToken, spreadsheetId, 'SURAT_KELUAR');
    if (!hasAuditLog) await initializeSheetHeaders(accessToken, spreadsheetId, 'AUDIT_LOG');
  }

  // Refresh and return new metadata
  return getSpreadsheetMetadata(accessToken, spreadsheetId);
}

/**
 * Initialize sheets with default headers if they are empty or missing headers.
 */
export async function initializeSheetHeaders(
  accessToken: string,
  spreadsheetId: string,
  sheetName: 'SISWA' | 'GURU' | 'SURAT_MASUK' | 'SURAT_KELUAR' | 'AUDIT_LOG'
): Promise<void> {
  const siswaHeaders = [
    'NISN',
    'NIS',
    'Nama',
    'Jenis Kelamin',
    'Kelas',
    'Tempat Lahir',
    'Tanggal Lahir',
    'Alamat',
    'Wali',
  ];

  const guruHeaders = [
    'NIP',
    'Nama',
    'Jenis Kelamin',
    'Mata Pelajaran',
    'Kelas Ajar',
    'Telepon',
    'Status',
  ];

  const suratMasukHeaders = [
    'No. Agenda',
    'No. Surat',
    'Tanggal Surat',
    'Tanggal Diterima',
    'Pengirim',
    'Perihal',
    'Disposisi',
    'Status',
    'Link Arsip',
  ];

  const suratKeluarHeaders = [
    'No. Agenda',
    'No. Surat',
    'Tanggal Surat',
    'Tanggal Dikirim',
    'Penerima',
    'Perihal',
    'Pembuat',
    'Status',
    'Link Arsip',
  ];

  const auditLogHeaders = [
    'Waktu',
    'Pengguna',
    'Aksi',
    'Kategori',
    'Detail',
  ];

  let headers = siswaHeaders;
  if (sheetName === 'GURU') {
    headers = guruHeaders;
  } else if (sheetName === 'SURAT_MASUK') {
    headers = suratMasukHeaders;
  } else if (sheetName === 'SURAT_KELUAR') {
    headers = suratKeluarHeaders;
  } else if (sheetName === 'AUDIT_LOG') {
    headers = auditLogHeaders;
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${sheetName}!A1:Z1?valueInputOption=USER_ENTERED`;
  await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: [headers] }),
  });
}

/**
 * Fetch all students (Siswa) from the spreadsheet and map columns dynamically.
 */
export async function fetchSiswa(
  accessToken: string,
  spreadsheetId: string
): Promise<Siswa[]> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';

  let rows: string[][] | undefined;
  let rawHeaders: string[] = [];

  // 1. Fetch full headers first (A1:BN1)
  try {
    if (connectionMethod === 'apps_script') {
      const headerData = await callAppsScript('fetchRange', { range: 'SISWA!A1:BN1' });
      if (headerData && headerData.values && headerData.values[0]) {
        rawHeaders = headerData.values[0];
      }
    } else {
      const headerUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SISWA!A1:BN1`;
      const headerResponse = await fetch(headerUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (headerResponse.ok) {
        const headerData = await headerResponse.json();
        if (headerData && headerData.values && headerData.values[0]) {
          rawHeaders = headerData.values[0];
        }
      }
    }
  } catch (err) {
    console.warn('Gagal memuat header penuh SISWA!A1:BN1:', err);
  }

  // Helper function to convert numeric column index to Google Sheets A-Z column letter
  const getColLetter = (index: number): string => {
    let temp = index;
    let letter = '';
    while (temp >= 0) {
      letter = String.fromCharCode((temp % 26) + 65) + letter;
      temp = Math.floor(temp / 26) - 1;
    }
    return letter;
  };

  const headersNormal = rawHeaders.map(normalizeHeader);
  const targetIdxWali = headersNormal.indexOf('orangtua') !== -1 ? headersNormal.indexOf('orangtua') : (headersNormal.indexOf('wali') !== -1 ? headersNormal.indexOf('wali') : 24);
  const targetIdxKelas = headersNormal.indexOf('kelas') !== -1 ? headersNormal.indexOf('kelas') : 42;

  const waliLetter = targetIdxWali > 8 ? getColLetter(targetIdxWali) : null;
  const kelasLetter = targetIdxKelas > 8 ? getColLetter(targetIdxKelas) : null;

  const rangesToFetch = ['SISWA!A1:I1000'];
  if (waliLetter) rangesToFetch.push(`SISWA!${waliLetter}1:${waliLetter}1000`);
  if (kelasLetter) rangesToFetch.push(`SISWA!${kelasLetter}1:${kelasLetter}1000`);

  let rowsA_I: string[][] = [];
  let rowsY: string[][] = [];
  let rowsAQ: string[][] = [];

  // 2. Fetch only the necessary columns (A-I, Wali if index > 8, Kelas if index > 8)
  if (connectionMethod === 'apps_script') {
    try {
      const fetchPromises = rangesToFetch.map(r => callAppsScript('fetchRange', { range: r }));
      const results = await Promise.all(fetchPromises);
      rowsA_I = results[0]?.values || [];
      if (waliLetter) {
        const idx = rangesToFetch.indexOf(`SISWA!${waliLetter}1:${waliLetter}1000`);
        rowsY = results[idx]?.values || [];
      }
      if (kelasLetter) {
        const idx = rangesToFetch.indexOf(`SISWA!${kelasLetter}1:${kelasLetter}1000`);
        rowsAQ = results[idx]?.values || [];
      }
    } catch (err) {
      console.warn('Gagal memuat range kolom teroptimasi via Apps Script, mencba fallback A1:AQ1000...', err);
      const data = await callAppsScript('fetchRange', { range: 'SISWA!A1:AQ1000' });
      rowsA_I = data.values || [];
    }
  } else {
    try {
      const queryParams = rangesToFetch.map(r => `ranges=${encodeURIComponent(r)}`).join('&');
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${queryParams}`;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (response.ok) {
        const data = await response.json();
        const valueRanges = data.valueRanges || [];
        rowsA_I = valueRanges[0]?.values || [];
        if (waliLetter) {
          const idx = rangesToFetch.indexOf(`SISWA!${waliLetter}1:${waliLetter}1000`);
          rowsY = valueRanges[idx]?.values || [];
        }
        if (kelasLetter) {
          const idx = rangesToFetch.indexOf(`SISWA!${kelasLetter}1:${kelasLetter}1000`);
          rowsAQ = valueRanges[idx]?.values || [];
        }
      } else {
        throw new Error(`BatchGet failed: ${response.statusText}`);
      }
    } catch (err) {
      console.warn('Gagal memuat range kolom teroptimasi via batchGet, mencoba fallback range A1:AQ1000...', err);
      const range = 'SISWA!A1:AQ1000';
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!response.ok) {
        throw new Error(`Gagal mengambil data Siswa fallback: ${response.statusText}`);
      }

      const data = await response.json();
      rowsA_I = data.values as string[][] || [];
    }
  }

  // Combine fetched columns into a single virtual row array
  const maxLength = Math.max(
    rowsA_I.length,
    waliLetter ? rowsY.length : 0,
    kelasLetter ? rowsAQ.length : 0
  );

  if (maxLength > 0) {
    const totalCols = Math.max(9, targetIdxWali + 1, targetIdxKelas + 1);
    const combinedRows: string[][] = [];
    
    for (let i = 0; i < maxLength; i++) {
      const rowA_I = rowsA_I[i] || [];
      const rowY = rowsY[i] || [];
      const rowAQ = rowsAQ[i] || [];

      const combined: string[] = new Array(totalCols).fill('');
      
      // Copy columns A-I (indices 0 to 8)
      for (let j = 0; j < 9; j++) {
        if (j < rowA_I.length) {
          combined[j] = rowA_I[j];
        }
      }

      // Merge Wali (Y, index 24)
      if (waliLetter && rowY.length > 0) {
        combined[targetIdxWali] = rowY[0];
      }

      // Merge Kelas (AQ, index 42)
      if (kelasLetter && rowAQ.length > 0) {
        combined[targetIdxKelas] = rowAQ[0];
      }

      combinedRows.push(combined);
    }
    rows = combinedRows;
  }

  if (!rows || rows.length === 0) {
    if (connectionMethod === 'apps_script') return [];
    // Empty sheet, initialize with headers
    await initializeSheetHeaders(accessToken, spreadsheetId, 'SISWA');
    return [];
  }

  // Fallback if rawHeaders is empty for some reason
  if (!rawHeaders || rawHeaders.length === 0) {
    rawHeaders = rows[0];
  }

  const headers = rows[0].map(normalizeHeader);
  const students: Siswa[] = [];

  // Define indexes based on headers with explicit column overrides
  // NIS is in Column C (index 2)
  const idxNis = headers.indexOf('nis') !== -1 ? headers.indexOf('nis') : 2;
  // NISN is in Column E (index 4)
  const idxNisn = headers.indexOf('nisn') !== -1 ? headers.indexOf('nisn') : 4;
  // Orang tua is in Column Y (index 24)
  const idxWali = headers.indexOf('orangtua') !== -1 ? headers.indexOf('orangtua') : (headers.indexOf('wali') !== -1 ? headers.indexOf('wali') : 24);
  // Kelas is in Column AQ (index 42)
  const idxKelas = headers.indexOf('kelas') !== -1 ? headers.indexOf('kelas') : 42;

  // Others can fallback to standard positions if not found by header
  const idxNama = headers.indexOf('nama') !== -1 ? headers.indexOf('nama') : 1; // Column B
  const idxJk = headers.indexOf('jeniskelamin') !== -1 ? headers.indexOf('jeniskelamin') : (headers.indexOf('jk') !== -1 ? headers.indexOf('jk') : 3); // Column D
  const idxTempat = headers.indexOf('tempatlahir') !== -1 ? headers.indexOf('tempatlahir') : 5; // Column F
  const idxTanggal = headers.indexOf('tanggallahir') !== -1 ? headers.indexOf('tanggallahir') : 6; // Column G
  const idxAlamat = headers.indexOf('alamat') !== -1 ? headers.indexOf('alamat') : 7; // Column H

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    // Skip empty rows
    if (!row || row.length === 0 || !row[idxNama && idxNama !== -1 ? idxNama : 1]) continue;

    const getValue = (idx: number, fallback: string = '') => {
      return idx !== -1 && idx < row.length ? row[idx] : fallback;
    };

    students.push({
      nisn: getValue(idxNisn, `S-${i}`),
      nis: getValue(idxNis, `NIS-${i}`),
      nama: getValue(idxNama, `Siswa ${i}`),
      jenisKelamin: (getValue(idxJk, 'L').toUpperCase().startsWith('P') ? 'P' : 'L') as 'L' | 'P',
      kelas: getValue(idxKelas, 'Belum Ditentukan'),
      tempatLahir: getValue(idxTempat, '-'),
      tanggalLahir: getValue(idxTanggal, ''),
      alamat: getValue(idxAlamat, '-'),
      wali: getValue(idxWali, '-'),
      rowNumber: i + 1, // 1-based indexing including header row
      rawRow: row,
      headers: rawHeaders,
    });
  }

  return students;
}

/**
 * Fetch full row (A to BN) for a specific Siswa based on rowNumber.
 */
export async function fetchSiswaDetail(
  accessToken: string,
  spreadsheetId: string,
  rowNumber: number
): Promise<string[]> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  const range = `SISWA!A${rowNumber}:BN${rowNumber}`;
  
  if (connectionMethod === 'apps_script') {
    const data = await callAppsScript('fetchRange', { range });
    if (data && data.values && data.values[0]) {
      return data.values[0];
    }
  } else {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (response.ok) {
      const data = await response.json();
      if (data && data.values && data.values[0]) {
        return data.values[0];
      }
    }
  }
  return [];
}

/**
 * Clean phone number and ensure it starts with +62
 */
export function formatPhoneNumber(phone: string): string {
  if (!phone || phone.trim() === '' || phone === '-') return '-';
  
  let cleaned = phone.trim().replace(/[\s\-\(\)]/g, ''); // strip spaces, hyphens, parentheses
  
  if (cleaned.startsWith('+62')) {
    return cleaned;
  }
  
  if (cleaned.startsWith('62')) {
    return '+' + cleaned;
  }
  
  if (cleaned.startsWith('0')) {
    return '+62' + cleaned.slice(1);
  }
  
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  
  return '+62' + cleaned;
}

/**
 * Helper to convert 0-based column index to Excel/Google Sheets column letter.
 */
export function getColumnLetter(colIndex: number): string {
  let temp = colIndex;
  let letter = '';
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

/**
 * Fetch all teachers (Guru) from the spreadsheet.
 */
export async function fetchGuru(
  accessToken: string,
  spreadsheetId: string
): Promise<Guru[]> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';

  let rows: string[][] | undefined;

  if (connectionMethod === 'apps_script') {
    const data = await callAppsScript('fetchRange', { range: 'GURU!A1:AZ1000' });
    rows = data.values;
  } else {
    const range = 'GURU!A1:AZ1000';
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      throw new Error(`Gagal mengambil data Guru: ${response.statusText}`);
    }

    const data = await response.json();
    rows = data.values as string[][] | undefined;
  }

  if (!rows || rows.length === 0) {
    if (connectionMethod === 'apps_script') return [];
    // Empty sheet, initialize with headers
    await initializeSheetHeaders(accessToken, spreadsheetId, 'GURU');
    return [];
  }

  const headers = rows[0].map(normalizeHeader);
  const rawHeaders = rows[0];
  const teachers: Guru[] = [];

  // Define indexes based on headers with explicit overrides as requested:
  // Nama Guru (kolom B, index 1)
  const idxNama = headers.indexOf('nama') !== -1 ? headers.indexOf('nama') : 1;
  // Tempat Lahir (kolom E, index 4)
  const idxTempat = headers.indexOf('tempatlahir') !== -1 ? headers.indexOf('tempatlahir') : 4;
  // Tanggal Lahir (kolom F, index 5)
  const idxTanggal = headers.indexOf('tanggallahir') !== -1 ? headers.indexOf('tanggallahir') : 5;
  // NIP (kolom G, index 6)
  const idxNip = headers.indexOf('nip') !== -1 ? headers.indexOf('nip') : 6;
  // Status (kolom H, index 7)
  const idxStatus = headers.indexOf('status') !== -1 ? headers.indexOf('status') : 7;

  // Other standard/fallback columns
  const idxJk = headers.indexOf('jeniskelamin') !== -1 ? headers.indexOf('jeniskelamin') : (headers.indexOf('jk') !== -1 ? headers.indexOf('jk') : 3); // default Column D (index 3) because Column C (index 2) is NUPTK
  const idxJenisPtk = headers.indexOf('jenisptk') !== -1 ? headers.indexOf('jenisptk') : (headers.indexOf('jenis_ptk') !== -1 ? headers.indexOf('jenis_ptk') : 8); // default Column I (index 8)
  const idxNuptk = headers.indexOf('nuptk') !== -1 ? headers.indexOf('nuptk') : 2; // Column C (index 2)
  const idxTugasTambahan = headers.indexOf('tugastambahan') !== -1 ? headers.indexOf('tugastambahan') : 20; // Column U (index 20)
  
  // Since the user explicitly specified Column S (18) and Column AA (26), we use these exact indices directly.
  const idxTelepon = 18; 
  const idxGolongan = 26;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0 || !row[idxNama]) continue;

    const getValue = (idx: number, fallback: string = '') => {
      return idx !== -1 && idx < row.length ? row[idx] : fallback;
    };

    teachers.push({
      nip: getValue(idxNip, `G-${i}`),
      nama: getValue(idxNama, `Guru ${i}`),
      jenisKelamin: (getValue(idxJk, 'L').toUpperCase().startsWith('P') ? 'P' : 'L') as 'L' | 'P',
      jenisPtk: getValue(idxJenisPtk, '-'),
      golongan: getValue(idxGolongan, '-'),
      telepon: formatPhoneNumber(getValue(idxTelepon, '-')),
      status: getValue(idxStatus, 'Honorer'),
      tempatLahir: getValue(idxTempat, '-'),
      tanggalLahir: getValue(idxTanggal, ''),
      nuptk: getValue(idxNuptk, '-'),
      tugasTambahan: getValue(idxTugasTambahan, '-'),
      rowNumber: i + 1,
      rawRow: row,
      headers: rawHeaders,
    });
  }

  return teachers;
}

/**
 * Build correct array row to write/update in spreadsheet for Student.
 */
function buildSiswaRow(student: Siswa): any[] {
  let row: any[] = [];
  if (student.rawRow && student.rawRow.length > 0) {
    row = [...student.rawRow];
  } else {
    // Fill up to column AQ (index 42) plus some safety buffer, total 66 columns to BN
    row = Array(66).fill('');
  }

  // Exact indices requested:
  const idxNis = 2; // Column C
  const idxNisn = 4; // Column E
  const idxNama = 1; // Column B
  const idxJk = 3; // Column D
  const idxKelas = 42; // Column AQ
  const idxTempat = 5; // Column F
  const idxTanggal = 6; // Column G
  const idxAlamat = 7; // Column H
  const idxWali = 24; // Column Y

  row[idxNis] = student.nis;
  row[idxNisn] = student.nisn;
  row[idxNama] = student.nama;
  row[idxJk] = student.jenisKelamin;
  row[idxKelas] = student.kelas;
  row[idxTempat] = student.tempatLahir;
  row[idxTanggal] = student.tanggalLahir;
  row[idxAlamat] = student.alamat;
  row[idxWali] = student.wali;

  return row;
}

/**
 * Build correct array row for Teacher.
 */
function buildGuruRow(teacher: Guru): any[] {
  let row: any[] = [];
  if (teacher.rawRow && teacher.rawRow.length > 0) {
    row = [...teacher.rawRow];
  } else {
    row = Array(35).fill('');
  }

  // Exact indices:
  const idxNama = 1; // Column B
  const idxTempat = 4; // Column E
  const idxTanggal = 5; // Column F
  const idxNip = 6; // Column G
  const idxStatus = 7; // Column H
  const idxJk = 3; // Column D (index 3) because Column C is NUPTK
  const idxJenisPtk = 8; // Column I
  const idxTelepon = 18; // Column S
  const idxGolongan = 26; // Column AA
  const idxNuptk = 2; // Column C (index 2)
  const idxTugasTambahan = 20; // Column U (index 20)

  row[idxNama] = teacher.nama;
  row[idxTempat] = teacher.tempatLahir || '-';
  row[idxTanggal] = teacher.tanggalLahir || '';
  row[idxNip] = teacher.nip;
  row[idxStatus] = teacher.status;
  row[idxJk] = teacher.jenisKelamin;
  row[idxJenisPtk] = teacher.jenisPtk;
  row[idxGolongan] = teacher.golongan;
  row[idxTelepon] = formatPhoneNumber(teacher.telepon);
  row[idxNuptk] = teacher.nuptk || '-';
  row[idxTugasTambahan] = teacher.tugasTambahan || '-';

  return row;
}

/**
 * Add a new Student (Siswa).
 */
export async function addSiswa(
  accessToken: string,
  spreadsheetId: string,
  student: Siswa
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  if (connectionMethod === 'apps_script') {
    await callAppsScript('appendRow', {
      sheetName: 'SISWA',
      values: [buildSiswaRow(student)]
    });
    return;
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SISWA!A1:append?valueInputOption=USER_ENTERED`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: [buildSiswaRow(student)],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal menambahkan siswa: ${text}`);
  }
}

/**
 * Update an existing Student.
 */
export async function updateSiswa(
  accessToken: string,
  spreadsheetId: string,
  student: Siswa
): Promise<void> {
  if (!student.rowNumber) {
    throw new Error('Gagal memperbarui siswa: nomor baris (rowNumber) tidak ditemukan');
  }

  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  if (connectionMethod === 'apps_script') {
    const rowData = buildSiswaRow(student);
    const colLetter = getColumnLetter(rowData.length - 1);
    const range = `SISWA!A${student.rowNumber}:${colLetter}${student.rowNumber}`;
    await callAppsScript('updateRange', {
      range,
      values: [rowData]
    });
    return;
  }

  const rowData = buildSiswaRow(student);
  const colLetter = getColumnLetter(rowData.length - 1);
  const range = `SISWA!A${student.rowNumber}:${colLetter}${student.rowNumber}`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: [rowData],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal memperbarui siswa: ${text}`);
  }
}

/**
 * Add a new Teacher (Guru).
 */
export async function addGuru(
  accessToken: string,
  spreadsheetId: string,
  teacher: Guru
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  if (connectionMethod === 'apps_script') {
    await callAppsScript('appendRow', {
      sheetName: 'GURU',
      values: [buildGuruRow(teacher)]
    });
    return;
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/GURU!A1:append?valueInputOption=USER_ENTERED`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: [buildGuruRow(teacher)],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal menambahkan guru: ${text}`);
  }
}

/**
 * Update an existing Teacher.
 */
export async function updateGuru(
  accessToken: string,
  spreadsheetId: string,
  teacher: Guru
): Promise<void> {
  if (!teacher.rowNumber) {
    throw new Error('Gagal memperbarui guru: nomor baris (rowNumber) tidak ditemukan');
  }

  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  if (connectionMethod === 'apps_script') {
    const rowData = buildGuruRow(teacher);
    const colLetter = getColumnLetter(rowData.length - 1);
    const range = `GURU!A${teacher.rowNumber}:${colLetter}${teacher.rowNumber}`;
    await callAppsScript('updateRange', {
      range,
      values: [rowData]
    });
    return;
  }

  const rowData = buildGuruRow(teacher);
  const colLetter = getColumnLetter(rowData.length - 1);
  const range = `GURU!A${teacher.rowNumber}:${colLetter}${teacher.rowNumber}`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: [rowData],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal memperbarui guru: ${text}`);
  }
}

/**
 * Delete a row from either SISWA or GURU sheet using batchUpdate.
 */
export async function deleteRow(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowNumber: number
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  if (connectionMethod === 'apps_script') {
    // Resolve sheetName based on sheetId
    let sheetName = 'SISWA';
    if (sheetId === 1 || sheetId === 1045230983) { // Fallbacks or matches
      sheetName = 'GURU';
    }
    // Better: Retrieve the name from standard spreadsheet metadata if possible,
    // but a simpler option is to pass sheetName or deduce it:
    // Let's pass sheetId and rowNumber to Apps Script and let it deduce sheetName, or specify it.
    // In our callAppsScript, we can pass both sheetId and rowNumber:
    await callAppsScript('deleteRow', {
      sheetId: sheetId,
      rowNumber: rowNumber
    });
    return;
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
  const requestBody = {
    requests: [
      {
        deleteDimension: {
          range: {
            sheetId: sheetId,
            dimension: 'ROWS',
            startIndex: rowNumber - 1, // 0-based index for API
            endIndex: rowNumber,       // exclusive
          },
        },
      },
    ],
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal menghapus baris dari Google Sheet: ${text}`);
  }
}

/**
 * Fetch all Incoming Letters (Surat Masuk) from the spreadsheet.
 */
export async function fetchSuratMasuk(
  accessToken: string,
  spreadsheetId: string
): Promise<SuratMasuk[]> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';

  let rows: string[][] | undefined;

  if (connectionMethod === 'apps_script') {
    const data = await callAppsScript('fetchRange', { range: 'SURAT_MASUK!A1:AZ1000' });
    rows = data.values;
  } else {
    const range = 'SURAT_MASUK!A1:AZ1000';
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      throw new Error(`Gagal mengambil data Surat Masuk: ${response.statusText}`);
    }

    const data = await response.json();
    rows = data.values as string[][] | undefined;
  }

  if (!rows || rows.length === 0) {
    if (connectionMethod === 'apps_script') return [];
    await initializeSheetHeaders(accessToken, spreadsheetId, 'SURAT_MASUK');
    return [];
  }

  const letters: SuratMasuk[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0 || (!row[0] && !row[1])) continue;

    const getValue = (idx: number, fallback: string = '') => {
      return idx < row.length ? row[idx] : fallback;
    };

    letters.push({
      noAgenda: getValue(0, `A-${i}`),
      noSurat: getValue(1, '-'),
      tanggalSurat: getValue(2, ''),
      tanggalDiterima: getValue(3, ''),
      pengirim: getValue(4, '-'),
      perihal: getValue(5, '-'),
      disposisi: getValue(6, '-'),
      status: getValue(7, 'Proses'),
      arsipLink: getValue(8, '-'),
      rowNumber: i + 1,
      rawRow: row,
    });
  }

  return letters;
}

/**
 * Fetch all Outgoing Letters (Surat Keluar) from the spreadsheet.
 */
export async function fetchSuratKeluar(
  accessToken: string,
  spreadsheetId: string
): Promise<SuratKeluar[]> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';

  let rows: string[][] | undefined;

  if (connectionMethod === 'apps_script') {
    const data = await callAppsScript('fetchRange', { range: 'SURAT_KELUAR!A1:AZ1000' });
    rows = data.values;
  } else {
    const range = 'SURAT_KELUAR!A1:AZ1000';
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      throw new Error(`Gagal mengambil data Surat Keluar: ${response.statusText}`);
    }

    const data = await response.json();
    rows = data.values as string[][] | undefined;
  }

  if (!rows || rows.length === 0) {
    if (connectionMethod === 'apps_script') return [];
    await initializeSheetHeaders(accessToken, spreadsheetId, 'SURAT_KELUAR');
    return [];
  }

  const letters: SuratKeluar[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0 || (!row[0] && !row[1])) continue;

    const getValue = (idx: number, fallback: string = '') => {
      return idx < row.length ? row[idx] : fallback;
    };

    letters.push({
      noAgenda: getValue(0, `K-${i}`),
      noSurat: getValue(1, '-'),
      tanggalSurat: getValue(2, ''),
      tanggalDikirim: getValue(3, ''),
      penerima: getValue(4, '-'),
      perihal: getValue(5, '-'),
      pembuat: getValue(6, '-'),
      status: getValue(7, 'Draft'),
      arsipLink: getValue(8, '-'),
      rowNumber: i + 1,
      rawRow: row,
    });
  }

  return letters;
}

/**
 * Build correct array row for Surat Masuk.
 */
function buildSuratMasukRow(surat: SuratMasuk): any[] {
  let row: any[] = [];
  if (surat.rawRow && surat.rawRow.length > 0) {
    row = [...surat.rawRow];
  } else {
    row = Array(15).fill('');
  }
  row[0] = surat.noAgenda;
  row[1] = surat.noSurat;
  row[2] = surat.tanggalSurat;
  row[3] = surat.tanggalDiterima;
  row[4] = surat.pengirim;
  row[5] = surat.perihal;
  row[6] = surat.disposisi;
  row[7] = surat.status;
  row[8] = surat.arsipLink;
  return row;
}

/**
 * Build correct array row for Surat Keluar.
 */
function buildSuratKeluarRow(surat: SuratKeluar): any[] {
  let row: any[] = [];
  if (surat.rawRow && surat.rawRow.length > 0) {
    row = [...surat.rawRow];
  } else {
    row = Array(15).fill('');
  }
  row[0] = surat.noAgenda;
  row[1] = surat.noSurat;
  row[2] = surat.tanggalSurat;
  row[3] = surat.tanggalDikirim;
  row[4] = surat.penerima;
  row[5] = surat.perihal;
  row[6] = surat.pembuat;
  row[7] = surat.status;
  row[8] = surat.arsipLink;
  return row;
}

/**
 * Add a new Surat Masuk.
 */
export async function addSuratMasuk(
  accessToken: string,
  spreadsheetId: string,
  surat: SuratMasuk
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  if (connectionMethod === 'apps_script') {
    await callAppsScript('appendRow', {
      sheetName: 'SURAT_MASUK',
      values: [buildSuratMasukRow(surat)]
    });
    return;
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SURAT_MASUK!A1:append?valueInputOption=USER_ENTERED`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: [buildSuratMasukRow(surat)],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal menambahkan surat masuk: ${text}`);
  }
}

/**
 * Update an existing Surat Masuk.
 */
export async function updateSuratMasuk(
  accessToken: string,
  spreadsheetId: string,
  surat: SuratMasuk
): Promise<void> {
  if (!surat.rowNumber) {
    throw new Error('Gagal memperbarui surat masuk: nomor baris tidak ditemukan');
  }

  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  if (connectionMethod === 'apps_script') {
    const rowData = buildSuratMasukRow(surat);
    const colLetter = getColumnLetter(rowData.length - 1);
    const range = `SURAT_MASUK!A${surat.rowNumber}:${colLetter}${surat.rowNumber}`;
    await callAppsScript('updateRange', {
      range,
      values: [rowData]
    });
    return;
  }

  const rowData = buildSuratMasukRow(surat);
  const colLetter = getColumnLetter(rowData.length - 1);
  const range = `SURAT_MASUK!A${surat.rowNumber}:${colLetter}${surat.rowNumber}`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: [rowData],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal memperbarui surat masuk: ${text}`);
  }
}

/**
 * Add a new Surat Keluar.
 */
export async function addSuratKeluar(
  accessToken: string,
  spreadsheetId: string,
  surat: SuratKeluar
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  if (connectionMethod === 'apps_script') {
    await callAppsScript('appendRow', {
      sheetName: 'SURAT_KELUAR',
      values: [buildSuratKeluarRow(surat)]
    });
    return;
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/SURAT_KELUAR!A1:append?valueInputOption=USER_ENTERED`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: [buildSuratKeluarRow(surat)],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal menambahkan surat keluar: ${text}`);
  }
}

/**
 * Update an existing Surat Keluar.
 */
export async function updateSuratKeluar(
  accessToken: string,
  spreadsheetId: string,
  surat: SuratKeluar
): Promise<void> {
  if (!surat.rowNumber) {
    throw new Error('Gagal memperbarui surat keluar: nomor baris tidak ditemukan');
  }

  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  if (connectionMethod === 'apps_script') {
    const rowData = buildSuratKeluarRow(surat);
    const colLetter = getColumnLetter(rowData.length - 1);
    const range = `SURAT_KELUAR!A${surat.rowNumber}:${colLetter}${surat.rowNumber}`;
    await callAppsScript('updateRange', {
      range,
      values: [rowData]
    });
    return;
  }

  const rowData = buildSuratKeluarRow(surat);
  const colLetter = getColumnLetter(rowData.length - 1);
  const range = `SURAT_KELUAR!A${surat.rowNumber}:${colLetter}${surat.rowNumber}`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: [rowData],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal memperbarui surat keluar: ${text}`);
  }
}

/**
 * Add a new Audit Log entry to Google Sheets
 */
export async function addAuditLog(
  accessToken: string,
  spreadsheetId: string,
  log: Omit<AuditLog, 'rowNumber'>
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  const rowData = [
    log.timestamp,
    log.userEmail,
    log.action,
    log.category,
    log.detail
  ];

  try {
    if (connectionMethod === 'apps_script') {
      try {
        await callAppsScript('appendRow', {
          sheetName: 'AUDIT_LOG',
          values: [rowData]
        });
      } catch (err: any) {
        const errMsg = err?.message || '';
        if (errMsg.includes('tidak ditemukan') || errMsg.includes('not found')) {
          try {
            console.warn('Sheet AUDIT_LOG tidak ditemukan di Apps Script. Mencoba membuat sheet otomatis...');
            await callAppsScript('ensureRequiredSheets');
            await callAppsScript('appendRow', {
              sheetName: 'AUDIT_LOG',
              values: [rowData]
            });
            return;
          } catch (retryErr) {
            console.warn('Gagal menulis ulang audit log setelah inisialisasi sheet:', retryErr);
          }
        }
        throw err;
      }
      return;
    }

    const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/AUDIT_LOG!A1:append?valueInputOption=USER_ENTERED`;
    let response = await fetch(appendUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [rowData],
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      if (text.includes('not found') || text.includes('tidak ditemukan') || response.status === 400) {
        try {
          console.warn('Sheet AUDIT_LOG tidak ditemukan via Sheets API. Mencoba membuat sheet otomatis...');
          const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
          const createResponse = await fetch(batchUrl, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              requests: [{
                addSheet: {
                  properties: { title: 'AUDIT_LOG' },
                },
              }],
            }),
          });
          if (createResponse.ok) {
            await initializeSheetHeaders(accessToken, spreadsheetId, 'AUDIT_LOG');
            response = await fetch(appendUrl, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                values: [rowData],
              }),
            });
          }
        } catch (createErr) {
          console.warn('Gagal membuat sheet AUDIT_LOG otomatis:', createErr);
        }
      }

      if (!response.ok) {
        const textRetry = await response.text();
        console.warn(`Gagal menambahkan audit log ke sheet: ${textRetry}`);
      }
    }
  } catch (err) {
    console.warn('Audit Log failed to write:', err);
  }
}

/**
 * Fetch all Audit Logs from Google Sheets
 */
export async function fetchAuditLogs(
  accessToken: string,
  spreadsheetId: string
): Promise<AuditLog[]> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
  let rows: string[][] | undefined;

  try {
    if (connectionMethod === 'apps_script') {
      try {
        const data = await callAppsScript('fetchRange', { range: 'AUDIT_LOG!A1:E1000' });
        rows = data.values;
      } catch (err: any) {
        const errMsg = err?.message || '';
        if (errMsg.includes('tidak ditemukan') || errMsg.includes('not found') || errMsg.includes('range') || errMsg.includes('Range')) {
          console.warn('Sheet AUDIT_LOG tidak ditemukan di Apps Script, mencoba membuat otomatis via API...');
          try {
            // Attempt to create sheet via API directly
            const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
            const createResponse = await fetch(batchUrl, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                requests: [{
                  addSheet: {
                    properties: { title: 'AUDIT_LOG' },
                  },
                }],
              }),
            });
            if (createResponse.ok) {
              await initializeSheetHeaders(accessToken, spreadsheetId, 'AUDIT_LOG');
              // Retry fetch
              const data = await callAppsScript('fetchRange', { range: 'AUDIT_LOG!A1:E1000' });
              rows = data.values;
            }
          } catch (createErr) {
            console.warn('Gagal membuat sheet AUDIT_LOG otomatis via API fallback:', createErr);
          }
        } else {
          throw err;
        }
      }
    } else {
      const range = 'AUDIT_LOG!A1:E1000';
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
      let response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!response.ok) {
        if (response.status === 404 || response.status === 400) {
          console.warn('Sheet AUDIT_LOG tidak ditemukan via API, mencoba membuat otomatis...');
          try {
            const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`;
            const createResponse = await fetch(batchUrl, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                requests: [{
                  addSheet: {
                    properties: { title: 'AUDIT_LOG' },
                  },
                }],
              }),
            });
            if (createResponse.ok) {
              await initializeSheetHeaders(accessToken, spreadsheetId, 'AUDIT_LOG');
              response = await fetch(url, {
                headers: { Authorization: `Bearer ${accessToken}` },
              });
            }
          } catch (createErr) {
            console.warn('Gagal membuat sheet AUDIT_LOG otomatis:', createErr);
          }
        }
      }

      if (response.ok) {
        const data = await response.json();
        rows = data.values as string[][] | undefined;
      }
    }

    if (!rows || rows.length <= 1) {
      if (connectionMethod !== 'apps_script' && (!rows || rows.length === 0)) {
        await initializeSheetHeaders(accessToken, spreadsheetId, 'AUDIT_LOG');
      }
      return [];
    }

    const logs: AuditLog[] = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0 || !row[0]) continue;

      const getValue = (idx: number, fallback: string = '') => {
        return idx < row.length ? row[idx] : fallback;
      };

      logs.push({
        timestamp: getValue(0),
        userEmail: getValue(1),
        action: getValue(2),
        category: getValue(3),
        detail: getValue(4),
        rowNumber: i + 1,
      });
    }

    return logs.reverse();
  } catch (err) {
    console.warn('Failed to fetch audit logs, sheet might not exist:', err);
    return [];
  }
}

/**
 * Clear all Audit Logs (except headers) and write a system reset entry
 */
export async function clearAuditLogs(
  accessToken: string,
  spreadsheetId: string
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';

  try {
    if (connectionMethod === 'apps_script') {
      try {
        await callAppsScript('clearAuditLog');
      } catch (err) {
        console.warn('Gagal menghapus log via Apps Script, mencoba via Sheets API...', err);
        // Fallback to Sheets API clear
        const range = 'AUDIT_LOG!A2:E1000';
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`;
        await fetch(url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        });
      }
    } else {
      const range = 'AUDIT_LOG!A2:E1000';
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Gagal menghapus log audit: ${text}`);
      }
    }

    // Write initial recreate/clear log
    await addAuditLog(
      accessToken,
      spreadsheetId,
      {
        timestamp: new Date().toISOString(),
        userEmail: 'Sistem',
        action: 'HAPUS',
        category: 'AUDIT_LOG',
        detail: 'Log audit dibersihkan dan disetel ulang.',
      }
    );
  } catch (err) {
    console.error('Error clearing audit logs:', err);
    throw err;
  }
}


