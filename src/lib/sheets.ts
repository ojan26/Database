import { Siswa, Guru, SuratMasuk, SuratKeluar, AuditLog, Kehadiran, MutasiSiswa } from '../types';

// Default Spreadsheet ID provided by the user
export const DEFAULT_SPREADSHEET_ID = '1MjNR4lAJf02-jfsoT51OPT-XegchiCruwZyYODdpPP0';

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
        action: 'ping',
        spreadsheetId: localStorage.getItem('edumaster_spreadsheet_id') || DEFAULT_SPREADSHEET_ID
      }),
    });

    if (!response.ok) {
      return { success: false, error: `HTTP ${response.status}: ${response.statusText}` };
    }

    const result = await response.json();
    if (result.success !== false) {
      return { success: true, title: result.spreadsheetTitle || result.data?.title || result.title || 'Google Sheets Terhubung' };
    } else {
      return { success: false, error: result.error || 'Gagal terhubung dengan database.' };
    }
  } catch (err: any) {
    console.warn('[AppsScript] Test connection notice:', err?.message || err);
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
  const url = localStorage.getItem('edumaster_apps_script_url') || 'https://script.google.com/macros/s/AKfycbzdThSaTfZ1HXPMF4vJkDkHjpRnJHoUXSxVW0qHLI26j1U6-3W9eADRoawma4A5qGGu/exec';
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
    console.warn('[AppsScript] Fetch warning:', err?.message || err);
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

  if (result.success === false) {
    throw new Error(result.error || 'Terjadi kesalahan tidak diketahui di Google Apps Script.');
  }

  if (result.data !== undefined) {
    return result.data;
  }

  return result;
}

/**
 * Fetch spreadsheet metadata to check for sheets and get their IDs.
 */
export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string = DEFAULT_SPREADSHEET_ID
): Promise<SpreadsheetMetadata> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  if (connectionMethod === 'apps_script') {
    try {
      const res = await callAppsScript('getSpreadsheetMetadata');
      if (res && (res.sheets || res.data?.sheets)) {
        const rawSheets = res.sheets || res.data?.sheets || [];
        return {
          title: res.title || res.data?.title || 'Spreadsheet Database',
          sheets: rawSheets.map((s: any) => ({
            id: s.id ?? s.sheetId ?? 0,
            title: s.title || s.name || ''
          }))
        };
      }
    } catch (e: any) {
      console.warn('getSpreadsheetMetadata fallback to getMetadata:', e);
      try {
        const fallbackRes = await callAppsScript('getMetadata');
        if (fallbackRes && (fallbackRes.sheets || fallbackRes.data?.sheets)) {
          const rawSheets = fallbackRes.sheets || fallbackRes.data?.sheets || [];
          return {
            title: fallbackRes.title || fallbackRes.data?.title || 'Spreadsheet Database',
            sheets: rawSheets.map((s: any) => ({
              id: s.id ?? s.sheetId ?? 0,
              title: s.title || s.name || ''
            }))
          };
        }
      } catch (err2) {
        console.error('Apps Script metadata fetch fallback failed:', err2);
      }
    }

    // Default safe metadata structure to prevent crashing
    return {
      title: 'Spreadsheet Database',
      sheets: [
        { id: 0, title: 'DATA SISWA' },
        { id: 1, title: 'GURU' },
        { id: 2, title: 'SURAT_MASUK' },
        { id: 3, title: 'SURAT_KELUAR' },
        { id: 4, title: 'AUDIT_LOG' },
        { id: 5, title: 'Kehadiran' }
      ]
    };
  }

  // If using Sheets API without valid accessToken, return safe fallback instead of throwing 401
  if (!accessToken) {
    return {
      title: 'Spreadsheet Database',
      sheets: [
        { id: 0, title: 'DATA SISWA' },
        { id: 1, title: 'GURU' },
        { id: 2, title: 'SURAT_MASUK' },
        { id: 3, title: 'SURAT_KELUAR' },
        { id: 4, title: 'AUDIT_LOG' },
        { id: 5, title: 'Kehadiran' }
      ]
    };
  }

  try {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,sheets.properties.sheetId,sheets.properties.title`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      const errText = await response.text();
      console.warn(`Gagal mengambil metadata Spreadsheet: ${response.statusText} (${errText})`);
      return {
        title: 'Spreadsheet Database',
        sheets: [
          { id: 0, title: 'DATA SISWA' },
          { id: 1, title: 'GURU' },
          { id: 2, title: 'SURAT_MASUK' },
          { id: 3, title: 'SURAT_KELUAR' },
          { id: 4, title: 'AUDIT_LOG' },
          { id: 5, title: 'Kehadiran' }
        ]
      };
    }

    const data = await response.json();
    return {
      title: data.properties?.title || 'Spreadsheet Database',
      sheets: (data.sheets || []).map((s: any) => ({
        id: s.properties?.sheetId ?? 0,
        title: s.properties?.title || '',
      })),
    };
  } catch (apiErr) {
    console.warn('API error when getting metadata, falling back to safe metadata:', apiErr);
    return {
      title: 'Spreadsheet Database',
      sheets: [
        { id: 0, title: 'DATA SISWA' },
        { id: 1, title: 'GURU' },
        { id: 2, title: 'SURAT_MASUK' },
        { id: 3, title: 'SURAT_KELUAR' },
        { id: 4, title: 'AUDIT_LOG' },
        { id: 5, title: 'Kehadiran' }
      ]
    };
  }
}

/**
 * Ensure both "DATA SISWA", "GURU", "SURAT_MASUK", and "SURAT_KELUAR" sheets exist. If they don't, create them.
 */
export async function ensureRequiredSheets(
  accessToken: string,
  spreadsheetId: string,
  metadata?: SpreadsheetMetadata
): Promise<SpreadsheetMetadata> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';

  if (connectionMethod === 'apps_script') {
    try {
      await callAppsScript('ensureRequiredSheets');
    } catch (err) {
      console.warn('Gagal memanggil ensureRequiredSheets via Apps Script:', err);
    }
    return getSpreadsheetMetadata(accessToken, spreadsheetId);
  }

  let currentMeta = metadata || await getSpreadsheetMetadata(accessToken, spreadsheetId);
  const sheetsList = Array.isArray(currentMeta?.sheets) ? currentMeta.sheets : [];

  const hasSiswa = sheetsList.some(
    (s) => s.title && (s.title.toUpperCase() === 'DATA SISWA' || s.title.toUpperCase() === 'DATA_SISWA' || s.title.toUpperCase() === 'SISWA')
  );
  const hasGuru = sheetsList.some((s) => s.title && s.title.toUpperCase() === 'GURU');
  const hasSuratMasuk = sheetsList.some((s) => s.title && s.title.toUpperCase() === 'SURAT_MASUK');
  const hasSuratKeluar = sheetsList.some((s) => s.title && s.title.toUpperCase() === 'SURAT_KELUAR');
  const hasAuditLog = sheetsList.some((s) => s.title && s.title.toUpperCase() === 'AUDIT_LOG');
  const hasKehadiran = sheetsList.some((s) => s.title && s.title.toUpperCase() === 'KEHADIRAN');
  const hasMutasi = sheetsList.some((s) => s.title && (s.title.toUpperCase() === 'MUTASI_SISWA' || s.title.toUpperCase() === 'MUTASI'));

  if (hasSiswa && hasGuru && hasSuratMasuk && hasSuratKeluar && hasAuditLog && hasKehadiran && hasMutasi) {
    return currentMeta;
  }

  if (!accessToken) {
    return currentMeta;
  }

  const requests: any[] = [];
  if (!hasSiswa) {
    requests.push({
      addSheet: {
        properties: { title: 'DATA SISWA' },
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
  if (!hasKehadiran) {
    requests.push({
      addSheet: {
        properties: { title: 'Kehadiran' },
      },
    });
  }
  if (!hasMutasi) {
    requests.push({
      addSheet: {
        properties: { title: 'MUTASI_SISWA' },
      },
    });
  }

  try {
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
      if (!hasSiswa) await initializeSheetHeaders(accessToken, spreadsheetId, 'DATA SISWA');
      if (!hasGuru) await initializeSheetHeaders(accessToken, spreadsheetId, 'GURU');
      if (!hasSuratMasuk) await initializeSheetHeaders(accessToken, spreadsheetId, 'SURAT_MASUK');
      if (!hasSuratKeluar) await initializeSheetHeaders(accessToken, spreadsheetId, 'SURAT_KELUAR');
      if (!hasAuditLog) await initializeSheetHeaders(accessToken, spreadsheetId, 'AUDIT_LOG');
      if (!hasKehadiran) await initializeSheetHeaders(accessToken, spreadsheetId, 'Kehadiran');
      if (!hasMutasi) await initializeSheetHeaders(accessToken, spreadsheetId, 'MUTASI_SISWA');
    }
  } catch (batchErr) {
    console.warn('Batch update sheet creation error:', batchErr);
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
  sheetName: 'DATA SISWA' | 'SISWA' | 'GURU' | 'SURAT_MASUK' | 'SURAT_KELUAR' | 'AUDIT_LOG' | 'Kehadiran' | 'KEHADIRAN' | 'MUTASI_SISWA' | 'MUTASI' | string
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

  const kehadiranHeaders = [
    'ID_Log',
    'NPSN',
    'UID_NISN',
    'Nama',
    'Kelas',
    'Waktu_Timestamp',
    'Tanggal',
    'Bulan',
    'Tipe',
    'Status',
    'Sesi',
    'iddevice',
  ];

  const mutasiHeaders = [
    'ID Mutasi',
    'Tipe Mutasi',
    'Tanggal Mutasi',
    'NISN',
    'NIS',
    'Nama Siswa',
    'Jenis Kelamin',
    'Kelas',
    'Tempat Lahir',
    'Tanggal Lahir',
    'Nama Wali',
    'Alamat',
    'Sekolah Asal',
    'NPSN Sekolah Asal',
    'Kabupaten Asal',
    'Provinsi Asal',
    'Sekolah Tujuan',
    'NPSN Sekolah Tujuan',
    'Kabupaten Tujuan',
    'Provinsi Tujuan',
    'No. Surat',
    'Alasan',
    'Status',
    'Keterangan',
    'Petugas',
    'Berkas Lampiran',
    'Waktu Dibuat',
  ];

  let headers = siswaHeaders;
  const upperSheet = sheetName.toUpperCase();
  if (upperSheet === 'GURU') {
    headers = guruHeaders;
  } else if (upperSheet === 'SURAT_MASUK') {
    headers = suratMasukHeaders;
  } else if (upperSheet === 'SURAT_KELUAR') {
    headers = suratKeluarHeaders;
  } else if (upperSheet === 'AUDIT_LOG') {
    headers = auditLogHeaders;
  } else if (upperSheet === 'KEHADIRAN') {
    headers = kehadiranHeaders;
  } else if (upperSheet === 'MUTASI_SISWA' || upperSheet === 'MUTASI') {
    headers = mutasiHeaders;
  }

  const safeRange = sheetName.includes(' ') ? `'${sheetName}'!A1:Z1` : `${sheetName}!A1:Z1`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(safeRange)}?valueInputOption=USER_ENTERED`;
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
 * Helper to determine the student sheet title (prefers 'DATA SISWA', falls back to 'SISWA', 'DATA_SISWA', etc.)
 */
export async function getSiswaSheetTitle(
  accessToken: string,
  spreadsheetId: string
): Promise<string> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  if (connectionMethod === 'apps_script') {
    try {
      const meta = await callAppsScript('ensureRequiredSheets');
      if (meta && meta.sheets) {
        const found = meta.sheets.find(
          (s: any) => s.title.toUpperCase() === 'DATA SISWA' || s.title.toUpperCase() === 'DATA_SISWA'
        );
        if (found) return found.title;
        const foundSiswa = meta.sheets.find((s: any) => s.title.toUpperCase() === 'SISWA');
        if (foundSiswa) return foundSiswa.title;
      }
    } catch (e) {
      // ignore
    }
  } else {
    try {
      const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`;
      const res = await fetch(metaUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.ok) {
        const meta = await res.json();
        const sheets = meta.sheets || [];
        const found = sheets.find(
          (s: any) =>
            s.properties?.title?.toUpperCase() === 'DATA SISWA' ||
            s.properties?.title?.toUpperCase() === 'DATA_SISWA'
        );
        if (found) return found.properties.title;
        const foundSiswa = sheets.find(
          (s: any) => s.properties?.title?.toUpperCase() === 'SISWA'
        );
        if (foundSiswa) return foundSiswa.properties.title;
      }
    } catch (e) {
      // ignore
    }
  }
  return 'DATA SISWA';
}

/**
 * Fetch all students (Siswa) from the spreadsheet and map columns dynamically.
 */
export async function fetchSiswa(
  accessToken: string,
  spreadsheetId: string
): Promise<Siswa[]> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';

  let rows: string[][] | undefined;
  let rawHeaders: string[] = [];

  // Determine the effective student sheet title (prefers 'DATA SISWA', falls back to 'SISWA')
  const sheetTitle = await getSiswaSheetTitle(accessToken, spreadsheetId);
  const sheetRangePrefix = sheetTitle.includes(' ') ? `'${sheetTitle}'!` : `${sheetTitle}!`;

  // 1. Fetch full headers first (A1:BN1)
  try {
    const headerRange = `${sheetRangePrefix}A1:BN1`;
    if (connectionMethod === 'apps_script') {
      const headerData = await callAppsScript('fetchRange', { range: headerRange });
      if (headerData && headerData.values && headerData.values[0]) {
        rawHeaders = headerData.values[0];
      }
    } else {
      const headerUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(headerRange)}`;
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
    console.warn(`Gagal memuat header penuh ${sheetRangePrefix}A1:BN1:`, err);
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

  const rangesToFetch = [`${sheetRangePrefix}A1:I1000`];
  if (waliLetter) rangesToFetch.push(`${sheetRangePrefix}${waliLetter}1:${waliLetter}1000`);
  if (kelasLetter) rangesToFetch.push(`${sheetRangePrefix}${kelasLetter}1:${kelasLetter}1000`);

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
        const idx = rangesToFetch.indexOf(`${sheetRangePrefix}${waliLetter}1:${waliLetter}1000`);
        rowsY = results[idx]?.values || [];
      }
      if (kelasLetter) {
        const idx = rangesToFetch.indexOf(`${sheetRangePrefix}${kelasLetter}1:${kelasLetter}1000`);
        rowsAQ = results[idx]?.values || [];
      }
    } catch (err) {
      console.warn(`Gagal memuat range kolom teroptimasi via Apps Script, mencoba fallback A1:AQ1000...`, err);
      const data = await callAppsScript('fetchRange', { range: `${sheetRangePrefix}A1:AQ1000` });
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
          const idx = rangesToFetch.indexOf(`${sheetRangePrefix}${waliLetter}1:${waliLetter}1000`);
          rowsY = valueRanges[idx]?.values || [];
        }
        if (kelasLetter) {
          const idx = rangesToFetch.indexOf(`${sheetRangePrefix}${kelasLetter}1:${kelasLetter}1000`);
          rowsAQ = valueRanges[idx]?.values || [];
        }
      } else {
        throw new Error(`BatchGet failed: ${response.statusText}`);
      }
    } catch (err) {
      console.warn(`Gagal memuat range kolom teroptimasi via batchGet, mencoba fallback range A1:AQ1000...`, err);
      const range = `${sheetRangePrefix}A1:AQ1000`;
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
    await initializeSheetHeaders(accessToken, spreadsheetId, sheetTitle);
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
  rowNumber: number,
  sheetName?: string
): Promise<string[]> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  const effectiveSheet = sheetName || (await getSiswaSheetTitle(accessToken, spreadsheetId));
  const sheetRangePrefix = effectiveSheet.includes(' ') ? `'${effectiveSheet}'!` : `${effectiveSheet}!`;
  const range = `${sheetRangePrefix}A${rowNumber}:BN${rowNumber}`;
  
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
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';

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
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  const sheetName = await getSiswaSheetTitle(accessToken, spreadsheetId);

  if (connectionMethod === 'apps_script') {
    await callAppsScript('appendRow', {
      sheetName: sheetName,
      values: [buildSiswaRow(student)]
    });
    return;
  }

  const safeRange = sheetName.includes(' ') ? `'${sheetName}'!A1` : `${sheetName}!A1`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(safeRange)}:append?valueInputOption=USER_ENTERED`;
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

  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  const sheetName = await getSiswaSheetTitle(accessToken, spreadsheetId);
  const rowData = buildSiswaRow(student);
  const colLetter = getColumnLetter(rowData.length - 1);
  const safeRange = sheetName.includes(' ')
    ? `'${sheetName}'!A${student.rowNumber}:${colLetter}${student.rowNumber}`
    : `${sheetName}!A${student.rowNumber}:${colLetter}${student.rowNumber}`;

  if (connectionMethod === 'apps_script') {
    await callAppsScript('updateRange', {
      range: safeRange,
      values: [rowData]
    });
    return;
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(safeRange)}?valueInputOption=USER_ENTERED`;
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
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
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

  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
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
 * Delete a row from either SISWA, GURU, or other sheet using batchUpdate or Apps Script.
 */
export async function deleteRow(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowNumber: number,
  sheetName?: string
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  if (connectionMethod === 'apps_script') {
    let resolvedSheet = sheetName || 'DATA SISWA';
    if (!sheetName) {
      if (sheetId === 1 || sheetId === 1045230983) {
        resolvedSheet = 'GURU';
      }
    }
    await callAppsScript('deleteRow', {
      sheetId: sheetId,
      sheetName: resolvedSheet,
      rowNumber: rowNumber,
      rowIndex: rowNumber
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
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';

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
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';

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
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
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

  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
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
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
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

  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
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
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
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
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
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
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';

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

/**
 * Helper to normalize date string to YYYY-MM-DD
 */
function normalizeDateString(dateStr: string): string {
  if (!dateStr) {
    return new Date().toISOString().split('T')[0];
  }
  const clean = dateStr.trim();
  
  // YYYY-MM-DD
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(clean)) {
    const [y, m, d] = clean.split('-');
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  
  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  
  // YYYY/MM/DD
  const ymdMatch = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ymdMatch) {
    const [, y, m, d] = ymdMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Fallback try Date.parse
  const parsed = new Date(clean);
  if (!isNaN(parsed.getTime())) {
    const yyyy = parsed.getFullYear();
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const dd = String(parsed.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  return clean;
}

/**
 * Parse Waktu Absen timestamp (string, number, Date, or Unix epoch in milliseconds) into { tanggal: YYYY-MM-DD, waktu: HH:mm:ss, formatted, timestampMs }
 */
export function parseWaktuAbsen(waktuInput: any): { 
  tanggal: string; 
  waktu: string; 
  formatted: string;
  timestampMs?: number;
} {
  if (waktuInput === null || waktuInput === undefined || waktuInput === '') {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return { 
      tanggal: `${yyyy}-${mm}-${dd}`, 
      waktu: `${hh}:${min}:${ss}`, 
      formatted: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`,
      timestampMs: now.getTime()
    };
  }

  // 1. If already a Date object
  if (waktuInput instanceof Date) {
    if (!isNaN(waktuInput.getTime())) {
      const yyyy = waktuInput.getFullYear();
      const mm = String(waktuInput.getMonth() + 1).padStart(2, '0');
      const dd = String(waktuInput.getDate()).padStart(2, '0');
      const hh = String(waktuInput.getHours()).padStart(2, '0');
      const min = String(waktuInput.getMinutes()).padStart(2, '0');
      const ss = String(waktuInput.getSeconds()).padStart(2, '0');
      return {
        tanggal: `${yyyy}-${mm}-${dd}`,
        waktu: `${hh}:${min}:${ss}`,
        formatted: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`,
        timestampMs: waktuInput.getTime()
      };
    }
  }

  const str = String(waktuInput).trim();

  // 2. Numeric / Exponential String: Unix Epoch Milliseconds / Seconds / Sheets Serial Date
  if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(str)) {
    const num = Number(str);
    if (!isNaN(num)) {
      let dateObj: Date | null = null;
      if (num > 100000000000) {
        // Unix Epoch in Milliseconds (e.g. 1723594800000)
        dateObj = new Date(num);
      } else if (num > 1000000000) {
        // Unix Epoch in Seconds (e.g. 1723594800)
        dateObj = new Date(num * 1000);
      } else if (num > 20000 && num < 100000) {
        // Sheets serial day number (days since 1899-12-30)
        dateObj = new Date(Math.round((num - 25569) * 86400 * 1000));
      }

      if (dateObj && !isNaN(dateObj.getTime())) {
        const yyyy = dateObj.getFullYear();
        const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
        const dd = String(dateObj.getDate()).padStart(2, '0');
        const hh = String(dateObj.getHours()).padStart(2, '0');
        const min = String(dateObj.getMinutes()).padStart(2, '0');
        const ss = String(dateObj.getSeconds()).padStart(2, '0');
        return {
          tanggal: `${yyyy}-${mm}-${dd}`,
          waktu: `${hh}:${min}:${ss}`,
          formatted: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`,
          timestampMs: dateObj.getTime()
        };
      }
    }
  }

  // 3. ISO string with T (e.g., 2026-08-14T07:15:30.000Z or 2026-08-14T07:15:30)
  if (str.includes('T')) {
    const parsedDate = new Date(str);
    if (!isNaN(parsedDate.getTime())) {
      const yyyy = parsedDate.getFullYear();
      const mm = String(parsedDate.getMonth() + 1).padStart(2, '0');
      const dd = String(parsedDate.getDate()).padStart(2, '0');
      const hh = String(parsedDate.getHours()).padStart(2, '0');
      const min = String(parsedDate.getMinutes()).padStart(2, '0');
      const ss = String(parsedDate.getSeconds()).padStart(2, '0');
      return {
        tanggal: `${yyyy}-${mm}-${dd}`,
        waktu: `${hh}:${min}:${ss}`,
        formatted: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`,
        timestampMs: parsedDate.getTime()
      };
    }
    const parts = str.split('T');
    const datePart = normalizeDateString(parts[0]);
    const timePart = parts[1].split('.')[0].replace('Z', '');
    const dateParsed = new Date(`${datePart}T${timePart}`);
    return {
      tanggal: datePart,
      waktu: timePart,
      formatted: `${datePart} ${timePart}`.trim(),
      timestampMs: !isNaN(dateParsed.getTime()) ? dateParsed.getTime() : undefined
    };
  }

  // 4. Standard Date & Time with space: "2026-08-14 07:15:30" or "14/08/2026 07:15:30"
  const spaceParts = str.split(/\s+/);
  if (spaceParts.length >= 2) {
    const datePartRaw = spaceParts[0];
    const timePartRaw = spaceParts.slice(1).join(' ');
    const tanggal = normalizeDateString(datePartRaw);
    const timeClean = timePartRaw.replace(/[^0-9:]/g, '');
    const formatted = `${tanggal} ${timeClean || timePartRaw}`.trim();
    const dateParsed = new Date(`${tanggal}T${timeClean || '00:00:00'}`);
    return {
      tanggal,
      waktu: timeClean || timePartRaw,
      formatted,
      timestampMs: !isNaN(dateParsed.getTime()) ? dateParsed.getTime() : undefined
    };
  }

  // 5. Try parsing using Date constructor directly
  const parsedFallback = new Date(str);
  if (!isNaN(parsedFallback.getTime())) {
    const yyyy = parsedFallback.getFullYear();
    const mm = String(parsedFallback.getMonth() + 1).padStart(2, '0');
    const dd = String(parsedFallback.getDate()).padStart(2, '0');
    const hh = String(parsedFallback.getHours()).padStart(2, '0');
    const min = String(parsedFallback.getMinutes()).padStart(2, '0');
    const ss = String(parsedFallback.getSeconds()).padStart(2, '0');
    return {
      tanggal: `${yyyy}-${mm}-${dd}`,
      waktu: `${hh}:${min}:${ss}`,
      formatted: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`,
      timestampMs: parsedFallback.getTime()
    };
  }

  // 6. Only date string
  const normalized = normalizeDateString(str);
  const dateParsed = new Date(normalized);
  return {
    tanggal: normalized,
    waktu: '',
    formatted: normalized,
    timestampMs: !isNaN(dateParsed.getTime()) ? dateParsed.getTime() : undefined
  };
}

/**
 * Fetch all attendance records (Kehadiran) from the "Kehadiran" sheet in Google Spreadsheet.
 * Schema Columns (12):
 * 1. ID_Log
 * 2. NPSN
 * 3. UID_NISN
 * 4. Nama
 * 5. Kelas
 * 6. Waktu_Timestamp
 * 7. Tanggal
 * 8. Bulan
 * 9. Tipe
 * 10. Status
 * 11. Sesi
 * 12. iddevice
 */
export async function fetchKehadiran(
  accessToken: string,
  spreadsheetId: string
): Promise<Kehadiran[]> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  let rows: string[][] | undefined;

  const targetSheetNames = ['Kehadiran', 'KEHADIRAN', 'kehadiran'];

  if (connectionMethod === 'apps_script') {
    let success = false;
    for (const sName of targetSheetNames) {
      try {
        const data = await callAppsScript('fetchRange', { range: `${sName}!A1:AZ5000` });
        if (data && data.values && data.values.length > 0) {
          rows = data.values;
          success = true;
          break;
        }
      } catch (e) {
        // Try next sheet name variant
      }
    }
  } else {
    for (const sName of targetSheetNames) {
      try {
        const range = `${sName}!A1:AZ5000`;
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });

        if (response.ok) {
          const data = await response.json();
          if (data && data.values && data.values.length > 0) {
            rows = data.values as string[][];
            break;
          }
        }
      } catch (err) {
        console.warn(`Gagal fetch sheet ${sName}:`, err);
      }
    }
  }

  // If no sheet data found, try initializing or loading cached
  if (!rows || rows.length === 0) {
    if (accessToken) {
      try {
        await initializeSheetHeaders(accessToken, spreadsheetId, 'Kehadiran');
      } catch (e) {}
    }
    const cached = localStorage.getItem(`edumaster_kehadiran_sheet_${spreadsheetId}`);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (e) {}
    }
    return [];
  }

  const rawHeaders = rows[0] || [];
  const normalizedHeaders = rawHeaders.map(h => normalizeHeader(h || ''));

  // Fuzzy header lookup
  const findColIndex = (predicates: string[], defaultIdx: number): number => {
    for (let i = 0; i < normalizedHeaders.length; i++) {
      const h = normalizedHeaders[i];
      if (predicates.some(p => h.includes(p) || p.includes(h))) {
        return i;
      }
    }
    return defaultIdx;
  };

  // Schema matching for 12 columns (supporting both new exact headers and legacy formats)
  const idLogIdx = findColIndex(['id_log', 'idlog', 'logid', 'id'], 0);
  const npsnIdx = findColIndex(['npsn', 'npsn_sekolah', 'npsnsekolah'], 1);
  const uidNisnIdx = findColIndex(['uid_nisn', 'uidnisn', 'nisnuid', 'nisn(uid)', 'nisn', 'uid', 'nomorinduk', 'nis'], 2);
  const namaIdx = findColIndex(['nama', 'namasiswa', 'namamurid', 'namalengkap'], 3);
  const kelasIdx = findColIndex(['kelas', 'class', 'rombel'], 4);
  const waktuTimestampIdx = findColIndex(['waktu_timestamp', 'waktutimestamp', 'timestamp', 'waktuabsen', 'epoch'], 5);
  const tanggalIdx = findColIndex(['tanggal', 'tgl', 'date'], 6);
  const bulanIdx = findColIndex(['bulan', 'month', 'periode'], 7);
  const tipeIdx = findColIndex(['tipe', 'type', 'tipemasukpulang', 'tipe(masuk/pulang)', 'masuk/pulang'], 8);
  const statusIdx = findColIndex(['status', 'statushadir', 'statushadirijinsakitalpa', 'status(hadir/ijin/sakit/alpa)', 'kehadiran'], 9);
  const sesiIdx = findColIndex(['sesi', 'session', 'namasesilokasiqr', 'namasesi/lokasiqr', 'namasesi', 'lokasiqr', 'lokasi', 'sesilokasi'], 10);
  const iddeviceIdx = findColIndex(['iddevice', 'id_device', 'deviceid', 'device', 'id_mesin', 'mesin'], 11);

  const records: Kehadiran[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0 || row.every(cell => !cell || !cell.trim())) continue;

    const getValue = (idx: number, fallback = ''): string => {
      if (idx >= 0 && idx < row.length && row[idx] !== undefined && row[idx] !== null) {
        return String(row[idx]).trim();
      }
      return fallback;
    };

    const idLog = getValue(idLogIdx, `LOG-${i}`);
    const npsn = getValue(npsnIdx, '20530923');
    const uidNisn = getValue(uidNisnIdx, '');
    const namaSiswa = getValue(namaIdx, 'Siswa Tanpa Nama');
    const kelas = getValue(kelasIdx, '-');
    const waktuTimestampRaw = getValue(waktuTimestampIdx, '');
    const tanggalRaw = getValue(tanggalIdx, '');
    const bulanRaw = getValue(bulanIdx, '');
    const tipe = getValue(tipeIdx, 'MASUK');
    const statusRaw = getValue(statusIdx, 'Hadir');
    const sesi = getValue(sesiIdx, '-');
    const iddevice = getValue(iddeviceIdx, 'DEV-01');

    // Parse time / timestamp / date
    const parsedTime = parseWaktuAbsen(waktuTimestampRaw || tanggalRaw);
    let finalTanggal = parsedTime.tanggal;
    let finalWaktu = parsedTime.waktu;
    let timestampMs = parsedTime.timestampMs;

    if (tanggalRaw) {
      const normalizedTgl = normalizeDateString(tanggalRaw);
      if (normalizedTgl && normalizedTgl !== 'Invalid Date') {
        finalTanggal = normalizedTgl;
      }
    }

    const finalBulan = bulanRaw || (finalTanggal ? finalTanggal.slice(0, 7) : new Date().toISOString().slice(0, 7));

    // Normalize status format
    let statusFormatted = statusRaw;
    const lowerStatus = statusRaw.toLowerCase();
    if (lowerStatus.includes('terlambat')) {
      statusFormatted = 'Terlambat';
    } else if (lowerStatus.includes('hadir') || lowerStatus.includes('tepat')) {
      statusFormatted = 'Hadir';
    } else if (lowerStatus.includes('ijin') || lowerStatus.includes('izin')) {
      statusFormatted = 'Izin';
    } else if (lowerStatus.includes('sakit')) {
      statusFormatted = 'Sakit';
    } else if (lowerStatus.includes('alpa') || lowerStatus.includes('alfa') || lowerStatus.includes('absen')) {
      statusFormatted = 'Alpa';
    }

    const waktuFormatted = parsedTime.formatted || `${finalTanggal} ${finalWaktu}`.trim();

    records.push({
      id: idLog || `LOG-${timestampMs || i}`,
      idLog: idLog,
      npsn: npsn,
      nisn: uidNisn || idLog,
      uidNisn: uidNisn,
      nama: namaSiswa,
      kelas: kelas || '-',
      waktuTimestamp: waktuTimestampRaw || timestampMs || waktuFormatted,
      waktuAbsen: waktuFormatted,
      timestampMs: timestampMs,
      tanggal: finalTanggal,
      bulan: finalBulan,
      waktu: finalWaktu,
      tipe: tipe || 'MASUK',
      status: statusFormatted,
      sesi: sesi,
      sesiLokasi: sesi,
      iddevice: iddevice,
      idDevice: iddevice,
      namaSekolah: 'SDN Lombang Laok I',
      role: 'Siswa',
      keterangan: `${tipe ? `Tipe: ${tipe}` : ''}${sesi && sesi !== '-' ? ` | Sesi: ${sesi}` : ''}${iddevice ? ` | Dev: ${iddevice}` : ''}`.trim(),
      createdAt: waktuFormatted,
      rowNumber: i + 1,
      rawRow: row,
      studentNisn: uidNisn,
      uid: uidNisn,
    });
  }

  // Cache to localStorage
  try {
    localStorage.setItem(`edumaster_kehadiran_sheet_${spreadsheetId}`, JSON.stringify(records));
  } catch (e) {}

  return records;
}

/**
 * Build correct 12-column array row for Kehadiran sheet:
 * [0: ID_Log, 1: NPSN, 2: UID_NISN, 3: Nama, 4: Kelas, 5: Waktu_Timestamp, 6: Tanggal, 7: Bulan, 8: Tipe, 9: Status, 10: Sesi, 11: iddevice]
 */
function buildKehadiranRow(record: Kehadiran): any[] {
  let row: any[] = [];
  if (record.rawRow && record.rawRow.length >= 12) {
    row = [...record.rawRow];
  } else {
    row = Array(12).fill('');
  }

  // Determine epoch timestamp in milliseconds
  let epochMs: number = Date.now();
  if (record.timestampMs && typeof record.timestampMs === 'number' && record.timestampMs > 0) {
    epochMs = record.timestampMs;
  } else if (record.waktuTimestamp && !isNaN(Number(record.waktuTimestamp))) {
    const num = Number(record.waktuTimestamp);
    epochMs = num < 1e11 ? num * 1000 : num;
  } else if (record.waktuAbsen) {
    const parsed = parseWaktuAbsen(record.waktuAbsen);
    if (parsed.timestampMs) {
      epochMs = parsed.timestampMs;
    }
  } else if (record.tanggal) {
    const combined = `${record.tanggal} ${record.waktu || '00:00:00'}`;
    const p2 = new Date(combined).getTime();
    if (!isNaN(p2)) epochMs = p2;
  }

  const parsedTime = parseWaktuAbsen(String(epochMs));
  const finalTanggal = record.tanggal || parsedTime.tanggal || new Date().toISOString().split('T')[0];
  const finalBulan = record.bulan || (finalTanggal ? finalTanggal.slice(0, 7) : new Date().toISOString().slice(0, 7));

  // 1. ID_Log
  row[0] = record.id || record.idLog || `LOG-${epochMs}`;
  // 2. NPSN
  row[1] = record.npsn || '20530923';
  // 3. UID_NISN
  row[2] = record.nisn || record.uidNisn || (record as any).studentNisn || (record as any).uid || '';
  // 4. Nama
  row[3] = record.nama || '';
  // 5. Kelas
  row[4] = record.kelas || '-';
  // 6. Waktu_Timestamp (epoch unix ms)
  row[5] = epochMs;
  // 7. Tanggal (YYYY-MM-DD)
  row[6] = finalTanggal;
  // 8. Bulan (YYYY-MM)
  row[7] = finalBulan;
  // 9. Tipe (MASUK/PULANG)
  row[8] = record.tipe || 'MASUK';
  // 10. Status (Hadir/Terlambat/Izin/Sakit/Alpa)
  row[9] = record.status || 'Hadir';
  // 11. Sesi (Pagi/Siang/Gerbang Utama)
  row[10] = record.sesi || record.sesiLokasi || 'Pagi';
  // 12. iddevice (DEV-01/ESP32-SCANNER/WEB_APP)
  row[11] = record.iddevice || record.idDevice || 'WEB_APP';

  return row;
}

/**
 * Add a new attendance entry to the Kehadiran sheet.
 */
export async function addKehadiran(
  accessToken: string,
  spreadsheetId: string,
  record: Kehadiran
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  if (connectionMethod === 'apps_script') {
    await callAppsScript('appendRow', {
      sheetName: 'Kehadiran',
      values: [buildKehadiranRow(record)]
    });
    return;
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Kehadiran!A1:append?valueInputOption=USER_ENTERED`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: [buildKehadiranRow(record)],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal menambahkan data kehadiran ke Google Sheet: ${text}`);
  }
}

/**
 * Update an existing attendance record in Kehadiran sheet.
 */
export async function updateKehadiran(
  accessToken: string,
  spreadsheetId: string,
  record: Kehadiran
): Promise<void> {
  if (!record.rowNumber) {
    throw new Error('Gagal memperbarui data kehadiran: nomor baris tidak ditemukan');
  }

  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  const rowData = buildKehadiranRow(record);
  const colLetter = getColumnLetter(rowData.length - 1);
  const range = `Kehadiran!A${record.rowNumber}:${colLetter}${record.rowNumber}`;

  if (connectionMethod === 'apps_script') {
    await callAppsScript('updateRange', {
      range,
      values: [rowData]
    });
    return;
  }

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
    throw new Error(`Gagal memperbarui data kehadiran di Google Sheet: ${text}`);
  }
}

/**
 * Delete an attendance record from Kehadiran sheet.
 */
export async function deleteKehadiran(
  accessToken: string,
  spreadsheetId: string,
  rowNumber: number
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  if (connectionMethod === 'apps_script') {
    await callAppsScript('deleteRow', {
      sheetName: 'Kehadiran',
      rowIndex: rowNumber,
    });
    return;
  }

  // Clear the row A:L (12 columns)
  const range = `Kehadiran!A${rowNumber}:L${rowNumber}`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal menghapus data kehadiran: ${text}`);
  }
}

/**
 * Build correct array row for Mutasi Siswa.
 */
function buildMutasiSiswaRow(mutasi: MutasiSiswa): any[] {
  let row: any[] = [];
  if (mutasi.rawRow && mutasi.rawRow.length > 0) {
    row = [...mutasi.rawRow];
  } else {
    row = Array(27).fill('');
  }

  let lampiranStr = '';
  if (Array.isArray(mutasi.berkasLampiran)) {
    lampiranStr = mutasi.berkasLampiran.join(', ');
  } else if (mutasi.berkasLampiran) {
    lampiranStr = String(mutasi.berkasLampiran);
  }

  row[0] = mutasi.id || `MUT-${mutasi.tipe === 'MASUK' ? 'IN' : 'OUT'}-${Date.now().toString().slice(-6)}`;
  row[1] = mutasi.tipe || 'MASUK';
  row[2] = mutasi.tanggalMutasi || new Date().toISOString().split('T')[0];
  row[3] = mutasi.nisn || '';
  row[4] = mutasi.nis || '';
  row[5] = mutasi.namaSiswa || '';
  row[6] = mutasi.jenisKelamin || 'L';
  row[7] = mutasi.kelas || '';
  row[8] = mutasi.tempatLahir || '';
  row[9] = mutasi.tanggalLahir || '';
  row[10] = mutasi.namaWali || '';
  row[11] = mutasi.alamat || '';
  row[12] = mutasi.sekolahAsal || '';
  row[13] = mutasi.npsnSekolahAsal || '';
  row[14] = mutasi.kabupatenAsal || '';
  row[15] = mutasi.provinsiAsal || '';
  row[16] = mutasi.sekolahTujuan || '';
  row[17] = mutasi.npsnSekolahTujuan || '';
  row[18] = mutasi.kabupatenTujuan || '';
  row[19] = mutasi.provinsiTujuan || '';
  row[20] = mutasi.noSurat || '';
  row[21] = mutasi.alasan || '';
  row[22] = mutasi.status || 'Selesai';
  row[23] = mutasi.keterangan || '';
  row[24] = mutasi.petugas || '';
  row[25] = lampiranStr;
  row[26] = mutasi.createdAt || new Date().toISOString();

  return row;
}

/**
 * Fetch all Mutasi Siswa records from the spreadsheet.
 */
export async function fetchMutasiSiswa(
  accessToken: string,
  spreadsheetId: string
): Promise<MutasiSiswa[]> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';

  let rows: string[][] | undefined;

  if (connectionMethod === 'apps_script') {
    try {
      const data = await callAppsScript('fetchRange', { range: 'MUTASI_SISWA!A1:AA1000' });
      rows = data?.values;
    } catch (e) {
      console.warn('Gagal memuat MUTASI_SISWA via Apps Script, mencoba fallback...', e);
    }
  } else {
    try {
      const range = 'MUTASI_SISWA!A1:AA1000';
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (response.ok) {
        const data = await response.json();
        rows = data.values as string[][] | undefined;
      }
    } catch (err) {
      console.warn('Gagal memuat MUTASI_SISWA via Google Sheets API:', err);
    }
  }

  if (!rows || rows.length === 0) {
    if (connectionMethod === 'apps_script') return [];
    try {
      await initializeSheetHeaders(accessToken, spreadsheetId, 'MUTASI_SISWA');
    } catch (e) {
      // ignore
    }
    return [];
  }

  const rawHeaders = rows[0] || [];
  const headers = rawHeaders.map(normalizeHeader);
  const mutasiList: MutasiSiswa[] = [];

  const idxId = headers.indexOf('idmutasi') !== -1 ? headers.indexOf('idmutasi') : (headers.indexOf('id') !== -1 ? headers.indexOf('id') : 0);
  const idxTipe = headers.indexOf('tipemutasi') !== -1 ? headers.indexOf('tipemutasi') : (headers.indexOf('tipe') !== -1 ? headers.indexOf('tipe') : (headers.indexOf('jenismutasi') !== -1 ? headers.indexOf('jenismutasi') : 1));
  const idxTanggal = headers.indexOf('tanggalmutasi') !== -1 ? headers.indexOf('tanggalmutasi') : (headers.indexOf('tanggal') !== -1 ? headers.indexOf('tanggal') : 2);
  const idxNisn = headers.indexOf('nisn') !== -1 ? headers.indexOf('nisn') : 3;
  const idxNis = headers.indexOf('nis') !== -1 ? headers.indexOf('nis') : 4;
  const idxNama = headers.indexOf('namasiswa') !== -1 ? headers.indexOf('namasiswa') : (headers.indexOf('nama') !== -1 ? headers.indexOf('nama') : 5);
  const idxJk = headers.indexOf('jeniskelamin') !== -1 ? headers.indexOf('jeniskelamin') : (headers.indexOf('jk') !== -1 ? headers.indexOf('jk') : (headers.indexOf('gender') !== -1 ? headers.indexOf('gender') : 6));
  const idxKelas = headers.indexOf('kelas') !== -1 ? headers.indexOf('kelas') : (headers.indexOf('rombel') !== -1 ? headers.indexOf('rombel') : 7);
  const idxTempat = headers.indexOf('tempatlahir') !== -1 ? headers.indexOf('tempatlahir') : 8;
  const idxTanggalLahir = headers.indexOf('tanggallahir') !== -1 ? headers.indexOf('tanggallahir') : 9;
  const idxWali = headers.indexOf('namawali') !== -1 ? headers.indexOf('namawali') : (headers.indexOf('wali') !== -1 ? headers.indexOf('wali') : (headers.indexOf('orangtua') !== -1 ? headers.indexOf('orangtua') : 10));
  const idxAlamat = headers.indexOf('alamat') !== -1 ? headers.indexOf('alamat') : 11;
  const idxSekolahAsal = headers.indexOf('sekolahasal') !== -1 ? headers.indexOf('sekolahasal') : (headers.indexOf('asalsekolah') !== -1 ? headers.indexOf('asalsekolah') : 12);
  const idxNpsnAsal = headers.indexOf('npsnsekolahasal') !== -1 ? headers.indexOf('npsnsekolahasal') : (headers.indexOf('npsnasal') !== -1 ? headers.indexOf('npsnasal') : 13);
  const idxKabAsal = headers.indexOf('kabupatenasal') !== -1 ? headers.indexOf('kabupatenasal') : (headers.indexOf('kabasall') !== -1 ? headers.indexOf('kabasall') : 14);
  const idxProvAsal = headers.indexOf('provinsiasal') !== -1 ? headers.indexOf('provinsiasal') : 15;
  const idxSekolahTujuan = headers.indexOf('sekolahtujuan') !== -1 ? headers.indexOf('sekolahtujuan') : (headers.indexOf('tujuansekolah') !== -1 ? headers.indexOf('tujuansekolah') : 16);
  const idxNpsnTujuan = headers.indexOf('npsnsekolahtujuan') !== -1 ? headers.indexOf('npsnsekolahtujuan') : (headers.indexOf('npsntujuan') !== -1 ? headers.indexOf('npsntujuan') : 17);
  const idxKabTujuan = headers.indexOf('kabupatentujuan') !== -1 ? headers.indexOf('kabupatentujuan') : 18;
  const idxProvTujuan = headers.indexOf('provinsitujuan') !== -1 ? headers.indexOf('provinsitujuan') : 19;
  const idxNoSurat = headers.indexOf('nosurat') !== -1 ? headers.indexOf('nosurat') : (headers.indexOf('nomorsurat') !== -1 ? headers.indexOf('nomorsurat') : 20);
  const idxAlasan = headers.indexOf('alasan') !== -1 ? headers.indexOf('alasan') : 21;
  const idxStatus = headers.indexOf('status') !== -1 ? headers.indexOf('status') : 22;
  const idxKeterangan = headers.indexOf('keterangan') !== -1 ? headers.indexOf('keterangan') : 23;
  const idxPetugas = headers.indexOf('petugas') !== -1 ? headers.indexOf('petugas') : 24;
  const idxLampiran = headers.indexOf('berkaslampiran') !== -1 ? headers.indexOf('berkaslampiran') : (headers.indexOf('lampiran') !== -1 ? headers.indexOf('lampiran') : 25);
  const idxCreatedAt = headers.indexOf('waktudibuat') !== -1 ? headers.indexOf('waktudibuat') : (headers.indexOf('createdat') !== -1 ? headers.indexOf('createdat') : 26);

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const getValue = (idx: number, fallback: string = '') => {
      return idx >= 0 && idx < row.length && row[idx] ? String(row[idx]).trim() : fallback;
    };

    const namaSiswa = getValue(idxNama);
    if (!namaSiswa && !getValue(idxNisn) && !getValue(idxId)) continue;

    // Filter out old dummy sample data if someone imported or had dummy records
    if (
      namaSiswa === 'Muhammad Rizky Pratama' ||
      namaSiswa === 'Aisyah Nur Salsabila' ||
      getValue(idxId) === 'MUT-IN-20260715-001' ||
      getValue(idxId) === 'MUT-OUT-20260810-002'
    ) {
      continue;
    }

    const rawTipe = getValue(idxTipe, 'MASUK').toUpperCase();
    const tipe = rawTipe.includes('KELUAR') || rawTipe.includes('OUT') ? 'KELUAR' : 'MASUK';
    const rawJk = getValue(idxJk, 'L').toUpperCase();
    const jenisKelamin = rawJk.startsWith('P') ? 'P' : 'L';
    const rawStatus = getValue(idxStatus, 'Selesai');
    const status = (['Selesai', 'Proses', 'Diterima', 'Dibatalkan'].includes(rawStatus) ? rawStatus : 'Selesai') as any;

    const lampiranVal = getValue(idxLampiran);
    let berkasLampiran: string[] = [];
    if (lampiranVal) {
      if (lampiranVal.startsWith('[') && lampiranVal.endsWith(']')) {
        try {
          berkasLampiran = JSON.parse(lampiranVal);
        } catch {
          berkasLampiran = lampiranVal.split(',').map((s) => s.trim()).filter(Boolean);
        }
      } else {
        berkasLampiran = lampiranVal.split(',').map((s) => s.trim()).filter(Boolean);
      }
    }

    const id = getValue(idxId) || `MUT-${tipe === 'MASUK' ? 'IN' : 'OUT'}-${i}`;

    mutasiList.push({
      id,
      tipe,
      tanggalMutasi: getValue(idxTanggal, new Date().toISOString().split('T')[0]),
      nisn: getValue(idxNisn),
      nis: getValue(idxNis),
      namaSiswa: namaSiswa || 'Siswa Mutasi',
      jenisKelamin,
      kelas: getValue(idxKelas, 'Kelas I'),
      tempatLahir: getValue(idxTempat),
      tanggalLahir: getValue(idxTanggalLahir),
      namaWali: getValue(idxWali),
      alamat: getValue(idxAlamat),
      sekolahAsal: getValue(idxSekolahAsal),
      npsnSekolahAsal: getValue(idxNpsnAsal),
      kabupatenAsal: getValue(idxKabAsal),
      provinsiAsal: getValue(idxProvAsal),
      sekolahTujuan: getValue(idxSekolahTujuan),
      npsnSekolahTujuan: getValue(idxNpsnTujuan),
      kabupatenTujuan: getValue(idxKabTujuan),
      provinsiTujuan: getValue(idxProvTujuan),
      noSurat: getValue(idxNoSurat),
      alasan: getValue(idxAlasan, 'Pindah Domisili / Ikut Orang Tua'),
      status,
      keterangan: getValue(idxKeterangan),
      petugas: getValue(idxPetugas, 'Petugas TU'),
      berkasLampiran,
      createdAt: getValue(idxCreatedAt, new Date().toISOString()),
      rowNumber: i + 1,
      rawRow: row,
    });
  }

  return mutasiList;
}

/**
 * Add a new Mutasi Siswa record to Google Sheets.
 */
export async function addMutasiSiswa(
  accessToken: string,
  spreadsheetId: string,
  mutasi: MutasiSiswa
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  const row = buildMutasiSiswaRow(mutasi);

  if (connectionMethod === 'apps_script') {
    await callAppsScript('appendRow', {
      sheetName: 'MUTASI_SISWA',
      values: [row]
    });
    return;
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/MUTASI_SISWA!A1:append?valueInputOption=USER_ENTERED`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      values: [row],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal menambahkan data mutasi siswa ke Google Sheet: ${text}`);
  }
}

/**
 * Update an existing Mutasi Siswa record in Google Sheets.
 */
export async function updateMutasiSiswa(
  accessToken: string,
  spreadsheetId: string,
  mutasi: MutasiSiswa
): Promise<void> {
  if (!mutasi.rowNumber) {
    throw new Error('Gagal memperbarui data mutasi: nomor baris tidak ditemukan');
  }

  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  const rowData = buildMutasiSiswaRow(mutasi);
  const colLetter = getColumnLetter(rowData.length - 1);
  const range = `MUTASI_SISWA!A${mutasi.rowNumber}:${colLetter}${mutasi.rowNumber}`;

  if (connectionMethod === 'apps_script') {
    await callAppsScript('updateRange', {
      range,
      values: [rowData]
    });
    return;
  }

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
    throw new Error(`Gagal memperbarui data mutasi di Google Sheet: ${text}`);
  }
}

/**
 * Delete a Mutasi Siswa record from Google Sheets.
 */
export async function deleteMutasiSiswa(
  accessToken: string,
  spreadsheetId: string,
  rowNumber: number
): Promise<void> {
  const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
  if (connectionMethod === 'apps_script') {
    await callAppsScript('deleteRow', {
      sheetName: 'MUTASI_SISWA',
      rowIndex: rowNumber,
    });
    return;
  }

  // Clear the row
  const range = `MUTASI_SISWA!A${rowNumber}:AA${rowNumber}`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gagal menghapus data mutasi: ${text}`);
  }
}



