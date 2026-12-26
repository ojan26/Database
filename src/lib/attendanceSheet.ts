import { Guru, Kehadiran, Siswa } from '../types';

export const DEFAULT_ATTENDANCE_SPREADSHEET_ID = '1MjNR4lAJf02-jfsoT51OPT-XegchiCruwZyYODdpPP0';
export const DEFAULT_ATTENDANCE_SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${DEFAULT_ATTENDANCE_SPREADSHEET_ID}/`;
export const DEFAULT_ATTENDANCE_WEB_APP_URL =
  'https://script.google.com/macros/s/AKfycby3vpdeFlhR6KnhMnhoGiKCpe15_o8scuNDSeQcrJm8fbdmclFqXtYrZjaeRVCcfBp92w/exec';
export const DEFAULT_KEHADIRAN_SHEET_NAME = 'Kehadiran';
export const DEFAULT_TOKENS_SHEET_NAME = 'Tokens';
export const ABSENSI_SHEET_CONFIG_STORAGE_KEY = 'edumaster_absensi_sheet_config_v1';

export interface AbsensiSheetConfig {
  webAppUrl: string;
  spreadsheetId: string;
  kehadiranSheetName: string;
  tokensSheetName: string;
  updatedAt?: string;
}

export interface DeviceTokenEntry {
  rowNum?: number;
  token: string;
  deviceId: string;
  namaPerangkat: string;
}

export interface AttendanceFetchResult {
  records: Kehadiran[];
  source: 'apps_script' | 'spreadsheet_gviz';
  fetchedAt: string;
  rawCount: number;
}

export const DEFAULT_ABSENSI_SHEET_CONFIG: AbsensiSheetConfig = {
  webAppUrl: DEFAULT_ATTENDANCE_WEB_APP_URL,
  spreadsheetId: DEFAULT_ATTENDANCE_SPREADSHEET_ID,
  kehadiranSheetName: DEFAULT_KEHADIRAN_SHEET_NAME,
  tokensSheetName: DEFAULT_TOKENS_SHEET_NAME,
};

export function extractSpreadsheetId(input: string): string {
  const trimmed = String(input || '').trim();
  if (!trimmed) return DEFAULT_ATTENDANCE_SPREADSHEET_ID;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

export function isValidAppsScriptUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'script.google.com' || host === 'script.googleusercontent.com';
  } catch {
    return false;
  }
}

export function loadAbsensiSheetConfig(): AbsensiSheetConfig {
  try {
    if (typeof localStorage === 'undefined') {
      return { ...DEFAULT_ABSENSI_SHEET_CONFIG };
    }
    const raw = localStorage.getItem(ABSENSI_SHEET_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ABSENSI_SHEET_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      webAppUrl: String(parsed?.webAppUrl || '').trim() || DEFAULT_ATTENDANCE_WEB_APP_URL,
      spreadsheetId: extractSpreadsheetId(parsed?.spreadsheetId || DEFAULT_ATTENDANCE_SPREADSHEET_ID),
      kehadiranSheetName: String(parsed?.kehadiranSheetName || DEFAULT_KEHADIRAN_SHEET_NAME).trim() || DEFAULT_KEHADIRAN_SHEET_NAME,
      tokensSheetName: String(parsed?.tokensSheetName || DEFAULT_TOKENS_SHEET_NAME).trim() || DEFAULT_TOKENS_SHEET_NAME,
      updatedAt: parsed?.updatedAt ? String(parsed.updatedAt) : undefined,
    };
  } catch {
    return { ...DEFAULT_ABSENSI_SHEET_CONFIG };
  }
}

export function saveAbsensiSheetConfigLocal(partial: Partial<AbsensiSheetConfig>): AbsensiSheetConfig {
  const current = loadAbsensiSheetConfig();
  const nextWebAppUrl =
    partial.webAppUrl !== undefined
      ? (String(partial.webAppUrl).trim() || DEFAULT_ATTENDANCE_WEB_APP_URL)
      : (current.webAppUrl || DEFAULT_ATTENDANCE_WEB_APP_URL);
  const next: AbsensiSheetConfig = {
    webAppUrl: nextWebAppUrl,
    spreadsheetId: partial.spreadsheetId !== undefined
      ? extractSpreadsheetId(partial.spreadsheetId)
      : current.spreadsheetId,
    kehadiranSheetName: partial.kehadiranSheetName !== undefined
      ? (String(partial.kehadiranSheetName).trim() || DEFAULT_KEHADIRAN_SHEET_NAME)
      : current.kehadiranSheetName,
    tokensSheetName: partial.tokensSheetName !== undefined
      ? (String(partial.tokensSheetName).trim() || DEFAULT_TOKENS_SHEET_NAME)
      : current.tokensSheetName,
    updatedAt: partial.updatedAt || new Date().toISOString(),
  };

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ABSENSI_SHEET_CONFIG_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }

  return next;
}

export function buildAppsScriptRequestUrl(webAppUrl: string, sheetName: string): string {
  const cleanBase = String(webAppUrl || '').trim();
  const parsed = new URL(cleanBase);
  parsed.searchParams.set('sheet', sheetName || DEFAULT_KEHADIRAN_SHEET_NAME);
  return parsed.toString();
}

export function buildGvizJsonUrl(spreadsheetId: string, sheetName: string): string {
  const cleanId = extractSpreadsheetId(spreadsheetId);
  const cleanSheet = String(sheetName || DEFAULT_KEHADIRAN_SHEET_NAME).trim() || DEFAULT_KEHADIRAN_SHEET_NAME;
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(cleanId)}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(cleanSheet)}`;
}

function formatDateWibFromEpoch(epochMs: number): { tanggal: string; timeStr: string; bulan: string } {
  // Format reliably in Asia/Jakarta (UTC+7) regardless of user OS timezone
  const wibMs = epochMs + 7 * 60 * 60 * 1000;
  const d = new Date(wibMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  const sec = String(d.getUTCSeconds()).padStart(2, '0');
  return {
    tanggal: `${yyyy}-${mm}-${dd}`,
    timeStr: `${hh}:${min}:${sec}`,
    bulan: `${yyyy}-${mm}`,
  };
}

function parseGvizDateLiteral(raw: string): { year: number; month: number; day: number; hour?: number; minute?: number; second?: number } | null {
  const m = raw.trim().match(/^Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)$/);
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]) + 1, // GViz Date() month is 0-indexed
    day: Number(m[3]),
    hour: m[4] !== undefined ? Number(m[4]) : undefined,
    minute: m[5] !== undefined ? Number(m[5]) : undefined,
    second: m[6] !== undefined ? Number(m[6]) : undefined,
  };
}

export function normalizeSheetTanggal(rawTanggal: unknown, rawWaktuTimestamp?: unknown): string {
  const candidates = [rawTanggal, rawWaktuTimestamp];

  for (const cand of candidates) {
    if (cand === undefined || cand === null) continue;
    if (typeof cand === 'number' && Number.isFinite(cand) && cand > 1e9) {
      const ms = cand < 1e12 ? cand * 1000 : cand;
      return formatDateWibFromEpoch(ms).tanggal;
    }

    const str = String(cand).trim();
    if (!str || str === '-') continue;

    // 1. YYYY-MM-DD (or YYYY/MM/DD)
    const isoDateOnly = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|[\sT])/);
    if (isoDateOnly && !str.endsWith('Z') && !str.includes('T17:00:00') && !str.includes('T')) {
      return `${isoDateOnly[1]}-${isoDateOnly[2].padStart(2, '0')}-${isoDateOnly[3].padStart(2, '0')}`;
    }

    // Ignore Google Sheets time-only placeholder year 1899-12-30
    if (str.startsWith('1899-12-30') || str.startsWith('Date(1899,11,30')) {
      continue;
    }

    // 2. GViz Date(YYYY,M,D...)
    const gviz = parseGvizDateLiteral(str);
    if (gviz && gviz.year >= 1990) {
      return `${String(gviz.year).padStart(4, '0')}-${String(gviz.month).padStart(2, '0')}-${String(gviz.day).padStart(2, '0')}`;
    }

    // 3. DD/MM/YYYY or DD-MM-YYYY
    const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s|$)/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }

    // 4. Epoch string
    if (/^\d{10,13}$/.test(str)) {
      const num = Number(str);
      const ms = str.length === 10 ? num * 1000 : num;
      return formatDateWibFromEpoch(ms).tanggal;
    }

    // 5. Full ISO / JS Date string (e.g. 2026-12-25T17:00:00.000Z in UTC -> WIB 2026-12-26)
    const parsedMs = Date.parse(str);
    if (!Number.isNaN(parsedMs)) {
      const formatted = formatDateWibFromEpoch(parsedMs).tanggal;
      if (!formatted.startsWith('1899-')) {
        return formatted;
      }
    }
  }

  return '';
}

export function normalizeSheetWaktu(rawWaktu: unknown): { timeStr: string; timestampMs?: number } {
  if (rawWaktu === undefined || rawWaktu === null) {
    return { timeStr: '' };
  }

  if (typeof rawWaktu === 'number' && Number.isFinite(rawWaktu) && rawWaktu > 1e8) {
    const ms = rawWaktu < 1e12 ? rawWaktu * 1000 : rawWaktu;
    return {
      timeStr: formatDateWibFromEpoch(ms).timeStr,
      timestampMs: ms,
    };
  }

  const str = String(rawWaktu).trim();
  if (!str || str === '-') {
    return { timeStr: '' };
  }

  // Epoch number string
  if (/^\d{10,13}$/.test(str)) {
    const num = Number(str);
    const ms = str.length === 10 ? num * 1000 : num;
    return {
      timeStr: formatDateWibFromEpoch(ms).timeStr,
      timestampMs: ms,
    };
  }

  // GViz Date(y,m,d,h,min,sec)
  const gviz = parseGvizDateLiteral(str);
  if (gviz && gviz.hour !== undefined) {
    const hh = String(gviz.hour).padStart(2, '0');
    const min = String(gviz.minute ?? 0).padStart(2, '0');
    const sec = String(gviz.second ?? 0).padStart(2, '0');
    const ts = gviz.year >= 1990
      ? Date.UTC(gviz.year, gviz.month - 1, gviz.day, gviz.hour - 7, gviz.minute ?? 0, gviz.second ?? 0)
      : undefined;
    return { timeStr: `${hh}:${min}:${sec}`, timestampMs: ts };
  }

  // Plain HH:mm or HH:mm:ss or HH.mm.ss
  const plainTime = str.match(/^(?:.*?\s)?(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*WIB)?$/i);
  if (plainTime && !str.includes('T')) {
    const hh = plainTime[1].padStart(2, '0');
    const mm = plainTime[2].padStart(2, '0');
    const ss = (plainTime[3] || '00').padStart(2, '0');
    const parsedFull = Date.parse(str);
    return {
      timeStr: `${hh}:${mm}:${ss}`,
      timestampMs: !Number.isNaN(parsedFull) ? parsedFull : undefined,
    };
  }

  // Google Sheets time-only ISO (e.g. 1899-12-30T00:15:32.000Z or 1899-12-30T00:15:32+07:00)
  // or regular ISO timestamp
  const parsedMs = Date.parse(str);
  if (!Number.isNaN(parsedMs)) {
    return {
      timeStr: formatDateWibFromEpoch(parsedMs).timeStr,
      timestampMs: str.startsWith('1899-') ? undefined : parsedMs,
    };
  }

  return { timeStr: str };
}

function cleanIdentity(val: unknown): string {
  return String(val || '').toLowerCase().replace(/[^a-z0-9]/g, '').trim();
}

export function inferAttendanceRole(
  kelasRaw: string,
  nama: string,
  uidNisn: string,
  siswaList: Siswa[] = [],
  guruList: Guru[] = []
): 'Guru' | 'Siswa' {
  const k = String(kelasRaw || '').trim().toLowerCase();
  if (
    k === 'guru' ||
    k.includes('guru') ||
    k.includes('pendidik') ||
    k.includes('tendik') ||
    k.includes('kepala') ||
    k.includes('ptk') ||
    k.includes('staf') ||
    k.includes('staff') ||
    k.includes('operator')
  ) {
    return 'Guru';
  }

  const cleanUid = String(uidNisn || '').trim();
  const cleanName = cleanIdentity(nama);

  if (cleanUid && siswaList.some((s) => s.nisn === cleanUid)) {
    return 'Siswa';
  }
  if (
    cleanUid &&
    guruList.some((g) => g.nip === cleanUid || g.nuptk === cleanUid)
  ) {
    return 'Guru';
  }

  const matchedSiswa = cleanName ? siswaList.some((s) => cleanIdentity(s.nama) === cleanName) : false;
  const matchedGuru = cleanName ? guruList.some((g) => cleanIdentity(g.nama) === cleanName) : false;
  if (matchedGuru && !matchedSiswa) {
    return 'Guru';
  }

  return 'Siswa';
}

function pickField(row: Record<string, any>, keys: string[]): string {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) {
      const val = String(row[key]).trim();
      if (val !== '') return val;
    }
  }
  // Case-insensitive fallback scan
  const lowerMap = new Map<string, any>();
  for (const [k, v] of Object.entries(row)) {
    lowerMap.set(k.toLowerCase().trim(), v);
  }
  for (const key of keys) {
    const val = lowerMap.get(key.toLowerCase().trim());
    if (val !== undefined && val !== null) {
      const str = String(val).trim();
      if (str !== '') return str;
    }
  }
  return '';
}

export function normalizeSheetKehadiranRows(
  rawRows: any[],
  opts?: { defaultNpsn?: string; siswaList?: Siswa[]; guruList?: Guru[] }
): Kehadiran[] {
  if (!Array.isArray(rawRows)) return [];

  const defaultNpsn = opts?.defaultNpsn || '20530923';
  const siswaList = opts?.siswaList || [];
  const guruList = opts?.guruList || [];

  const out: Kehadiran[] = [];

  rawRows.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;

    const idLog = pickField(raw, ['ID_Log', 'id_log', 'id', 'idLog', 'ID']) || `ROW-${raw.rowNum || idx + 2}`;
    const npsn = pickField(raw, ['NPSN', 'npsn', 'npsn sekolah', 'npsn_sekolah', 'school_id']) || defaultNpsn;
    const uidNisn = pickField(raw, ['UID_NISN', 'uid_nisn', 'nisn', 'uid', 'uid / nisn', 'student_id', 'uidNisn']);
    const nama = pickField(raw, ['Nama', 'nama', 'nama siswa', 'name']);
    const kelas = pickField(raw, ['Kelas', 'kelas', 'role', 'role / kategori', 'kelas / peran / jabatan']) || '-';
    const rawWaktu = raw.Waktu_Timestamp ?? raw.waktu_timestamp ?? raw.waktu ?? raw.waktuTimestamp ?? raw.timestamp ?? '';
    const rawTanggal = raw.Tanggal ?? raw.tanggal ?? '';
    const rawBulan = pickField(raw, ['Bulan', 'bulan']);
    const rawTipe = pickField(raw, ['Tipe', 'tipe', 'type']) || 'MASUK';
    const status = pickField(raw, ['Status', 'status', 'keterangan']) || 'Hadir';
    const sesi = pickField(raw, ['Sesi', 'sesi', 'sesi_atau_lokasi', 'sesi / lokasi', 'lokasi', 'sessionName']) || '-';
    const iddevice = pickField(raw, ['iddevice', 'idDevice', 'ID_Device', 'deviceId', 'Device ID', 'device']) || '-';

    if (!nama && !uidNisn && !idLog) return;

    const tanggal = normalizeSheetTanggal(rawTanggal, rawWaktu);
    const { timeStr, timestampMs } = normalizeSheetWaktu(rawWaktu);
    const bulan = rawBulan || (tanggal ? tanggal.slice(0, 7) : '');
    const tipeUpper = rawTipe.toUpperCase() === 'PULANG' ? 'PULANG' : rawTipe.toUpperCase();
    const role = inferAttendanceRole(kelas, nama, uidNisn, siswaList, guruList);
    const waktuAbsen = [tanggal, timeStr].filter(Boolean).join(' ').trim() || String(rawWaktu || '').trim();

    out.push({
      id: idLog,
      idLog,
      npsn,
      nisn: uidNisn,
      uidNisn,
      uid: uidNisn,
      nama: nama || '-',
      kelas,
      role,
      waktuTimestamp: rawWaktu !== undefined && rawWaktu !== null ? String(rawWaktu) : undefined,
      timestampMs,
      waktuAbsen,
      tanggal,
      bulan,
      waktu: timeStr,
      tipe: tipeUpper,
      status,
      sesi,
      sesiLokasi: sesi,
      iddevice,
      idDevice: iddevice,
      rowNumber: typeof raw.rowNum === 'number' ? raw.rowNum : idx + 2,
      createdAt: timestampMs ? new Date(timestampMs).toISOString() : (tanggal ? `${tanggal}T${timeStr || '00:00:00'}` : undefined),
    });
  });

  return out;
}

export function parseDeviceTokenRows(rawRows: any[]): DeviceTokenEntry[] {
  if (!Array.isArray(rawRows)) return [];

  return rawRows
    .filter((r) => r && typeof r === 'object')
    .map((r) => ({
      rowNum: typeof r.rowNum === 'number' ? r.rowNum : undefined,
      token: pickField(r, ['token', 'Token']),
      deviceId: pickField(r, ['deviceId', 'device id', 'device_id', 'Device ID']),
      namaPerangkat: pickField(r, ['namaPerangkat', 'nama perangkat', 'nama_perangkat', 'Nama Perangkat']),
    }))
    .filter((item) => item.token || item.deviceId || item.namaPerangkat);
}

export function parseGvizResponse(rawText: string): Record<string, any>[] {
  const text = String(rawText || '').trim();
  if (!text) return [];

  if (text.startsWith('<') || /accounts\.google\.com|ServiceLogin/i.test(text)) {
    throw new Error(
      'Spreadsheet tidak dapat diakses publik. Atur izin berbagi Spreadsheet ke "Anyone with the link (Viewer)" atau tempelkan URL Web App Google Apps Script di Setelan.'
    );
  }

  const startIdx = text.indexOf('{');
  const endIdx = text.lastIndexOf('}');
  if (startIdx === -1 || endIdx <= startIdx) {
    throw new Error('Respons Google Spreadsheet bukan format JSON GViz yang valid.');
  }

  const jsonPayload = JSON.parse(text.slice(startIdx, endIdx + 1));
  if (jsonPayload?.status === 'error') {
    const firstErr = jsonPayload?.errors?.[0]?.detailed_message || jsonPayload?.errors?.[0]?.message;
    throw new Error(firstErr || 'Google Spreadsheet mengembalikan error saat membaca sheet.');
  }

  const cols: Array<{ id?: string; label?: string; type?: string }> = jsonPayload?.table?.cols || [];
  const rows: Array<{ c?: Array<{ v?: any; f?: string } | null> }> = jsonPayload?.table?.rows || [];
  if (cols.length === 0 || rows.length === 0) return [];

  // Sometimes GViz treats first row as column labels, or puts headers in rows[0] if columns have empty labels
  let headers = cols.map((c, idx) => String(c.label || c.id || `col_${idx}`).trim());
  let dataStartIndex = 0;

  const hasReadableLabels = cols.some((c) => Boolean(c.label && c.label.trim()));
  if (!hasReadableLabels && rows[0]?.c) {
    headers = rows[0].c.map((cell, idx) => String(cell?.f ?? cell?.v ?? `col_${idx}`).trim());
    dataStartIndex = 1;
  }

  const out: Record<string, any>[] = [];
  for (let i = dataStartIndex; i < rows.length; i++) {
    const cells = rows[i]?.c || [];
    const obj: Record<string, any> = {
      rowNum: i + 1 + (hasReadableLabels ? 1 : 0),
    };
    let hasValue = false;

    headers.forEach((header, colIdx) => {
      const cell = cells[colIdx];
      if (!cell) {
        obj[header] = '';
        return;
      }
      // Prefer formatted value for human dates/times unless raw value is Date(...) or epoch
      const rawVal = cell.v;
      const formattedVal = cell.f;
      let chosen: any = '';
      if (rawVal !== undefined && rawVal !== null) {
        if (typeof rawVal === 'string' && rawVal.startsWith('Date(')) {
          chosen = rawVal;
        } else if (formattedVal !== undefined && formattedVal !== null && String(formattedVal).trim() !== '') {
          chosen = formattedVal;
        } else {
          chosen = rawVal;
        }
      } else if (formattedVal !== undefined && formattedVal !== null) {
        chosen = formattedVal;
      }
      if (String(chosen).trim() !== '') hasValue = true;
      obj[header] = chosen;
    });

    if (hasValue) {
      out.push(obj);
    }
  }

  return out;
}

function canUseLocalServerProxy(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location?.protocol || '';
  return proto === 'http:' || proto === 'https:';
}

async function fetchTextWithOptionalProxy(targetUrl: string): Promise<string> {
  // 1. Try direct fetch first (works in Electron file://, Capacitor, and CORS-enabled Apps Script / GViz)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      });
      if (res.ok) {
        return await res.text();
      }
      throw new Error(`HTTP ${res.status}`);
    } finally {
      clearTimeout(timer);
    }
  } catch (directErr: any) {
    // 2. Fallback to same-origin Express proxy when running via HTTP/HTTPS web server
    if (!canUseLocalServerProxy()) {
      throw directErr;
    }

    const proxyRes = await fetch('/api/absensi/sheet-proxy', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'X-Degan-EDU',
      },
      body: JSON.stringify({ url: targetUrl }),
    });

    const proxyJson = await proxyRes.json().catch(() => null);
    if (!proxyRes.ok || !proxyJson?.ok) {
      throw new Error(proxyJson?.error || directErr?.message || 'Gagal mengambil data dari Google Spreadsheet.');
    }
    return String(proxyJson.text || '');
  }
}

async function fetchSheetRawRows(
  config: AbsensiSheetConfig,
  sheetName: string
): Promise<{ rows: any[]; source: 'apps_script' | 'spreadsheet_gviz' }> {
  const cleanWebAppUrl = String(config.webAppUrl || '').trim();
  const cleanSpreadsheetId = extractSpreadsheetId(config.spreadsheetId);

  if (cleanWebAppUrl) {
    if (!isValidAppsScriptUrl(cleanWebAppUrl)) {
      throw new Error(
        'URL Web App Apps Script tidak valid. Gunakan URL berawalan https://script.google.com/macros/s/...'
      );
    }
    const reqUrl = buildAppsScriptRequestUrl(cleanWebAppUrl, sheetName);
    const rawText = await fetchTextWithOptionalProxy(reqUrl);
    if (rawText.trim().startsWith('<') || /accounts\.google\.com|ServiceLogin/i.test(rawText)) {
      throw new Error(
        'Web App Apps Script memerlukan izin publik. Pastikan saat Deploy dipilih Execute as: "Me" dan Who has access: "Anyone".'
      );
    }
    let parsed: any;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error('Respons dari Web App Apps Script bukan JSON yang valid.');
    }
    if (parsed?.error) {
      throw new Error(String(parsed.error));
    }
    const rows = Array.isArray(parsed?.data) ? parsed.data : Array.isArray(parsed) ? parsed : [];
    return { rows, source: 'apps_script' };
  }

  // Fallback: direct read from Google Spreadsheet GViz JSON API
  const gvizUrl = buildGvizJsonUrl(cleanSpreadsheetId, sheetName);
  const gvizText = await fetchTextWithOptionalProxy(gvizUrl);
  const rows = parseGvizResponse(gvizText);
  return { rows, source: 'spreadsheet_gviz' };
}

export async function fetchKehadiranFromSpreadsheet(
  configOverride?: AbsensiSheetConfig,
  opts?: { defaultNpsn?: string; siswaList?: Siswa[]; guruList?: Guru[] }
): Promise<AttendanceFetchResult> {
  const config = configOverride || loadAbsensiSheetConfig();
  const sheetName = config.kehadiranSheetName || DEFAULT_KEHADIRAN_SHEET_NAME;
  const { rows, source } = await fetchSheetRawRows(config, sheetName);
  const records = normalizeSheetKehadiranRows(rows, opts);

  return {
    records,
    source,
    fetchedAt: new Date().toISOString(),
    rawCount: rows.length,
  };
}

export async function fetchTokensFromSpreadsheet(
  configOverride?: AbsensiSheetConfig
): Promise<{ tokens: DeviceTokenEntry[]; source: 'apps_script' | 'spreadsheet_gviz' }> {
  const config = configOverride || loadAbsensiSheetConfig();
  const sheetName = config.tokensSheetName || DEFAULT_TOKENS_SHEET_NAME;
  const { rows, source } = await fetchSheetRawRows(config, sheetName);
  return {
    tokens: parseDeviceTokenRows(rows),
    source,
  };
}

export async function testSpreadsheetConnection(config: AbsensiSheetConfig): Promise<{
  success: boolean;
  source: 'apps_script' | 'spreadsheet_gviz';
  kehadiranCount: number;
  tokensCount: number;
  latencyMs: number;
  message: string;
}> {
  const startedAt = Date.now();
  try {
    const keh = await fetchKehadiranFromSpreadsheet(config);
    let tokensCount = 0;
    try {
      const tok = await fetchTokensFromSpreadsheet(config);
      tokensCount = tok.tokens.length;
    } catch {
      // Tokens sheet might be empty or optional
    }

    const latencyMs = Date.now() - startedAt;
    const sourceLabel = keh.source === 'apps_script' ? 'Web App Apps Script' : 'Google Spreadsheet Langsung';
    return {
      success: true,
      source: keh.source,
      kehadiranCount: keh.records.length,
      tokensCount,
      latencyMs,
      message: `Terhubung ke ${sourceLabel}! Ditemukan ${keh.records.length} baris Kehadiran & ${tokensCount} token perangkat.`,
    };
  } catch (err: any) {
    return {
      success: false,
      source: config.webAppUrl ? 'apps_script' : 'spreadsheet_gviz',
      kehadiranCount: 0,
      tokensCount: 0,
      latencyMs: Date.now() - startedAt,
      message: err?.message || 'Gagal terhubung ke Google Spreadsheet.',
    };
  }
}
