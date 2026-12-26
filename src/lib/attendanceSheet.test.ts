import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ABSENSI_SHEET_CONFIG,
  DEFAULT_ATTENDANCE_SPREADSHEET_ID,
  DEFAULT_ATTENDANCE_WEB_APP_URL,
  buildAppsScriptRequestUrl,
  buildGvizJsonUrl,
  extractSpreadsheetId,
  inferAttendanceRole,
  isValidAppsScriptUrl,
  normalizeSheetKehadiranRows,
  normalizeSheetTanggal,
  normalizeSheetWaktu,
  parseDeviceTokenRows,
  parseGvizResponse,
} from './attendanceSheet';

test('default config embeds the official Apps Script Web App URL', () => {
  assert.equal(
    DEFAULT_ABSENSI_SHEET_CONFIG.webAppUrl,
    DEFAULT_ATTENDANCE_WEB_APP_URL
  );
  assert.equal(isValidAppsScriptUrl(DEFAULT_ATTENDANCE_WEB_APP_URL), true);
});

test('extractSpreadsheetId extracts ID from full URL and preserves raw ID', () => {
  assert.equal(
    extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1MjNR4lAJf02-jfsoT51OPT-XegchiCruwZyYODdpPP0/edit?gid=0'),
    DEFAULT_ATTENDANCE_SPREADSHEET_ID
  );
  assert.equal(extractSpreadsheetId('  custom_id_123  '), 'custom_id_123');
});

test('isValidAppsScriptUrl allows script.google.com and rejects unsafe hosts', () => {
  assert.equal(
    isValidAppsScriptUrl('https://script.google.com/macros/s/AKfycbx12345/exec'),
    true
  );
  assert.equal(isValidAppsScriptUrl('http://localhost:3000/exec'), false);
  assert.equal(isValidAppsScriptUrl('javascript:alert(1)'), false);
});

test('buildAppsScriptRequestUrl and buildGvizJsonUrl preserve query params properly', () => {
  assert.equal(
    buildAppsScriptRequestUrl('https://script.google.com/macros/s/ABC/exec', 'Kehadiran'),
    'https://script.google.com/macros/s/ABC/exec?sheet=Kehadiran'
  );
  assert.equal(
    buildGvizJsonUrl(DEFAULT_ATTENDANCE_SPREADSHEET_ID, 'Tokens'),
    `https://docs.google.com/spreadsheets/d/${DEFAULT_ATTENDANCE_SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=Tokens`
  );
});

test('normalizeSheetTanggal handles ISO UTC midnight WIB offset, DD/MM/YYYY, GViz Date(), and epoch', () => {
  // 2026-12-25T17:00:00.000Z is 2026-12-26 00:00:00 WIB
  assert.equal(normalizeSheetTanggal('2026-12-25T17:00:00.000Z'), '2026-12-26');
  assert.equal(normalizeSheetTanggal('26/12/2026'), '2026-12-26');
  assert.equal(normalizeSheetTanggal('Date(2026,11,26)'), '2026-12-26');
  assert.equal(normalizeSheetTanggal('', 1766708132000), '2025-12-26');
});

test('normalizeSheetWaktu parses Google Sheets 1899 time-only ISO, HH:mm:ss, and epoch ms', () => {
  // 1899-12-30T00:15:32.000Z -> +7h -> 07:15:32 WIB
  assert.equal(normalizeSheetWaktu('1899-12-30T00:15:32.000Z').timeStr, '07:15:32');
  assert.equal(normalizeSheetWaktu('07:15:32').timeStr, '07:15:32');
  assert.equal(normalizeSheetWaktu('Date(1899,11,30,7,5,9)').timeStr, '07:05:09');
});

test('normalizeSheetKehadiranRows maps Apps Script 11-column response cleanly and infers role', () => {
  const sampleAppsScriptRows = [
    {
      rowNum: 2,
      id: 'LOG-001',
      ID_Log: 'LOG-001',
      npsn: '20530923',
      NPSN: '20530923',
      nisn: '0123456789',
      uid: '0123456789',
      UID_NISN: '0123456789',
      nama: 'Budi Santoso',
      Nama: 'Budi Santoso',
      kelas: '1',
      Kelas: '1',
      waktu: '07:05:10',
      Waktu_Timestamp: '07:05:10',
      tanggal: '2026-12-26',
      Tanggal: '2026-12-26',
      bulan: '2026-12',
      Bulan: '2026-12',
      type: 'MASUK',
      tipe: 'MASUK',
      Tipe: 'MASUK',
      status: 'Hadir',
      Status: 'Hadir',
      sesi_atau_lokasi: 'Gerbang Utama',
      Sesi: 'Gerbang Utama',
    },
    {
      rowNum: 3,
      ID_Log: 'LOG-002',
      UID_NISN: '198506052022211002',
      Nama: 'Moh. Naufan, S.Pd',
      Kelas: 'Guru',
      Waktu_Timestamp: '2026-12-26T00:01:00.000Z',
      Tanggal: '2026-12-26',
      Tipe: 'masuk',
      Status: 'Hadir',
      Sesi: 'Kantor Guru',
    },
  ];

  const normalized = normalizeSheetKehadiranRows(sampleAppsScriptRows);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].idLog, 'LOG-001');
  assert.equal(normalized[0].uidNisn, '0123456789');
  assert.equal(normalized[0].role, 'Siswa');
  assert.equal(normalized[0].iddevice, '-');
  assert.equal(normalized[1].role, 'Guru');
  assert.equal(normalized[1].tipe, 'MASUK');
  assert.equal(normalized[1].waktu, '07:01:00');
});

test('inferAttendanceRole resolves Guru vs Siswa using guruList and siswaList', () => {
  const siswa = [{ nisn: '111', nama: 'Ani', kelas: '1' }] as any[];
  const guru = [{ nip: '999', nama: 'Pak Ahmad' }] as any[];
  assert.equal(inferAttendanceRole('-', 'Pak Ahmad', '999', siswa, guru), 'Guru');
  assert.equal(inferAttendanceRole('1', 'Ani', '111', siswa, guru), 'Siswa');
});

test('parseGvizResponse and parseDeviceTokenRows parse Google Sheets GViz JSON envelope', () => {
  const gvizPayload = `/*O_o*/\ngoogle.visualization.Query.setResponse({"version":"0.6","status":"ok","table":{"cols":[{"id":"A","label":"Token","type":"string"},{"id":"B","label":"Device ID","type":"string"},{"id":"C","label":"Nama Perangkat","type":"string"}],"rows":[{"c":[{"v":"TOK-01"},{"v":"DEV-AA"},{"v":"Scanner Gerbang"}]}]}});`;
  const rows = parseGvizResponse(gvizPayload);
  const tokens = parseDeviceTokenRows(rows);
  assert.equal(tokens.length, 1);
  assert.equal(tokens[0].token, 'TOK-01');
  assert.equal(tokens[0].deviceId, 'DEV-AA');
  assert.equal(tokens[0].namaPerangkat, 'Scanner Gerbang');
});
