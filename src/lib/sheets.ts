import { Siswa, Guru, SuratMasuk, SuratKeluar } from '../types';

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
 * Fetch spreadsheet metadata to check for sheets and get their IDs.
 */
export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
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
  const hasSiswa = metadata.sheets.some((s) => s.title === 'SISWA');
  const hasGuru = metadata.sheets.some((s) => s.title === 'GURU');
  const hasSuratMasuk = metadata.sheets.some((s) => s.title === 'SURAT_MASUK');
  const hasSuratKeluar = metadata.sheets.some((s) => s.title === 'SURAT_KELUAR');

  if (hasSiswa && hasGuru && hasSuratMasuk && hasSuratKeluar) {
    return metadata;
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
    throw new Error(`Gagal membuat lembar data (sheets) baru: ${errText}`);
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
  sheetName: 'SISWA' | 'GURU' | 'SURAT_MASUK' | 'SURAT_KELUAR'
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

  let headers = siswaHeaders;
  if (sheetName === 'GURU') {
    headers = guruHeaders;
  } else if (sheetName === 'SURAT_MASUK') {
    headers = suratMasukHeaders;
  } else if (sheetName === 'SURAT_KELUAR') {
    headers = suratKeluarHeaders;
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
  const range = 'SISWA!A1:BN1000';
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Gagal mengambil data Siswa: ${response.statusText}`);
  }

  const data = await response.json();
  const rows = data.values as string[][] | undefined;

  if (!rows || rows.length === 0) {
    // Empty sheet, initialize with headers
    await initializeSheetHeaders(accessToken, spreadsheetId, 'SISWA');
    return [];
  }

  const headers = rows[0].map(normalizeHeader);
  const rawHeaders = rows[0];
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
  const range = 'GURU!A1:AZ1000';
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Gagal mengambil data Guru: ${response.statusText}`);
  }

  const data = await response.json();
  const rows = data.values as string[][] | undefined;

  if (!rows || rows.length === 0) {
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
  const idxJk = headers.indexOf('jeniskelamin') !== -1 ? headers.indexOf('jeniskelamin') : (headers.indexOf('jk') !== -1 ? headers.indexOf('jk') : 2); // default Column C
  const idxJenisPtk = headers.indexOf('jenisptk') !== -1 ? headers.indexOf('jenisptk') : (headers.indexOf('jenis_ptk') !== -1 ? headers.indexOf('jenis_ptk') : 8); // default Column I (index 8)
  const idxNuptk = headers.indexOf('nuptk') !== -1 ? headers.indexOf('nuptk') : 9; // Column J
  const idxTugasTambahan = headers.indexOf('tugastambahan') !== -1 ? headers.indexOf('tugastambahan') : 11; // Column L
  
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
  const idxJk = 2; // Column C
  const idxJenisPtk = 8; // Column I
  const idxTelepon = 18; // Column S
  const idxGolongan = 26; // Column AA
  const idxNuptk = 9; // Column J
  const idxTugasTambahan = 11; // Column L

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
  const range = 'SURAT_MASUK!A1:AZ1000';
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Gagal mengambil data Surat Masuk: ${response.statusText}`);
  }

  const data = await response.json();
  const rows = data.values as string[][] | undefined;

  if (!rows || rows.length === 0) {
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
  const range = 'SURAT_KELUAR!A1:AZ1000';
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Gagal mengambil data Surat Keluar: ${response.statusText}`);
  }

  const data = await response.json();
  const rows = data.values as string[][] | undefined;

  if (!rows || rows.length === 0) {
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
