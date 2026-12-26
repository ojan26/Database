import { Guru, Siswa } from '../types';

export type DapodikConnectionMode = 'proxy' | 'direct';

export type DapodikEndpointName =
  | 'getSekolah'
  | 'getRombonganBelajar'
  | 'getPesertaDidik'
  | 'getGtk';

export interface DapodikConfig {
  baseUrl: string;
  npsn: string;
  token: string;
  mode: DapodikConnectionMode;
  lastTestedAt?: string;
  lastSyncAt?: string;
  lastSekolahName?: string;
}

export interface DapodikSekolah {
  sekolah_id?: string;
  nama?: string;
  nss?: string;
  npsn?: string;
  bentuk_pendidikan_id?: number | string;
  bentuk_pendidikan_id_str?: string;
  status_sekolah?: number | string;
  status_sekolah_str?: string;
  alamat_jalan?: string;
  rt?: string | number;
  rw?: string | number;
  nama_dusun?: string;
  desa_kelurahan?: string;
  kecamatan?: string;
  kabupaten_kota?: string;
  provinsi?: string;
  kode_pos?: string;
  email?: string;
  website?: string;
  nomor_telepon?: string;
  nomor_fax?: string;
  lintang?: string | number;
  bujur?: string | number;
  is_sks?: boolean;
  [key: string]: any;
}

export interface DapodikAnggotaRombel {
  anggota_rombel_id?: string;
  peserta_didik_id?: string;
  jenis_pendaftaran_id?: string | number;
  jenis_pendaftaran_id_str?: string;
  [key: string]: any;
}

export interface DapodikRombel {
  rombongan_belajar_id?: string;
  nama?: string;
  tingkat_pendidikan_id?: string | number;
  tingkat_pendidikan_id_str?: string;
  semester_id?: string;
  jenis_rombel?: string | number;
  jenis_rombel_str?: string;
  kurikulum_id?: string | number;
  kurikulum_id_str?: string;
  id_ruang?: string;
  id_ruang_str?: string;
  moving_class?: string;
  ptk_id?: string;
  ptk_id_str?: string;
  anggota_rombel?: DapodikAnggotaRombel[];
  [key: string]: any;
}

export interface DapodikPesertaDidik {
  registrasi_id?: string;
  peserta_didik_id?: string;
  nipd?: string;
  nisn?: string;
  nik?: string;
  nama?: string;
  jenis_kelamin?: string;
  tempat_lahir?: string;
  tanggal_lahir?: string;
  agama_id?: string | number;
  agama_id_str?: string;
  alamat_jalan?: string;
  rt?: string | number;
  rw?: string | number;
  nama_dusun?: string;
  desa_kelurahan?: string;
  kecamatan?: string;
  kode_pos?: string;
  nomor_telepon_rumah?: string;
  nomor_telepon_seluler?: string;
  email?: string;
  nama_ayah?: string;
  tahun_lahir_ayah?: string | number;
  pendidikan_ayah_id_str?: string;
  pekerjaan_ayah_id_str?: string;
  penghasilan_ayah_id_str?: string;
  nik_ayah?: string;
  nama_ibu?: string;
  tahun_lahir_ibu?: string | number;
  pendidikan_ibu_id_str?: string;
  pekerjaan_ibu_id_str?: string;
  penghasilan_ibu_id_str?: string;
  nik_ibu?: string;
  nama_wali?: string;
  tahun_lahir_wali?: string | number;
  pendidikan_wali_id_str?: string;
  pekerjaan_wali_id_str?: string;
  penghasilan_wali_id_str?: string;
  nik_wali?: string;
  rombongan_belajar_id?: string;
  nama_rombel?: string;
  tingkat_pendidikan_id?: string | number;
  tingkat_pendidikan_id_str?: string;
  sekolah_asal?: string;
  anak_keberapa?: string | number;
  tinggi_badan?: string | number;
  berat_badan?: string | number;
  lingkar_kepala?: string | number;
  jumlah_saudara_kandung?: string | number;
  jarak_rumah_ke_sekolah_km?: string | number;
  reg_akta_lahir?: string;
  no_kk?: string;
  penerima_kps?: string | number;
  no_kps?: string;
  penerima_kip?: string | number;
  no_kip?: string;
  nama_kip?: string;
  no_kks?: string;
  layak_pip?: string | number;
  alasan_layak_pip?: string;
  kebutuhan_khusus?: string;
  jenis_tinggal_id_str?: string;
  alat_transportasi_id_str?: string;
  lintang?: string | number;
  bujur?: string | number;
  [key: string]: any;
}

export interface DapodikGtk {
  ptk_id?: string;
  ptk_terdaftar_id?: string;
  tahun_ajaran_id?: string;
  nama?: string;
  gelar_depan?: string;
  gelar_belakang?: string;
  nuptk?: string;
  nip?: string;
  nik?: string;
  no_kk?: string;
  jenis_kelamin?: string;
  tempat_lahir?: string;
  tanggal_lahir?: string;
  agama_id?: string | number;
  agama_id_str?: string;
  status_kepegawaian_id?: string | number;
  status_kepegawaian_id_str?: string;
  jenis_ptk_id?: string | number;
  jenis_ptk_id_str?: string;
  jabatan_ptk_id?: string | number;
  jabatan_ptk_id_str?: string;
  ptk_induk?: string | number;
  tugas_tambahan?: string | any[];
  sk_cpns?: string;
  tanggal_cpns?: string;
  sk_pengangkatan?: string;
  tmt_pengangkatan?: string;
  lembaga_pengangkatan_id_str?: string;
  pangkat_golongan_id_str?: string;
  sumber_gaji_id_str?: string;
  tmt_pns?: string;
  alamat_jalan?: string;
  rt?: string | number;
  rw?: string | number;
  nama_dusun?: string;
  desa_kelurahan?: string;
  kecamatan?: string;
  kode_pos?: string;
  nomor_telepon_rumah?: string;
  telepon?: string;
  no_hp?: string;
  nomor_hp?: string;
  hp?: string;
  email?: string;
  lintang?: string | number;
  bujur?: string | number;
  nama_ibu_kandung?: string;
  status_perkawinan?: string;
  nama_suami_istri?: string;
  nip_suami_istri?: string;
  pekerjaan_suami_istri_id_str?: string;
  sudah_lisensi_kepala_sekolah?: string | number;
  pernah_diklat_kepengawasan?: string | number;
  keahlian_braille?: string | number;
  keahlian_bahasa_isyarat?: string | number;
  npwp?: string;
  nama_wajib_pajak?: string;
  kewarganegaraan?: string;
  bank?: string;
  nomor_rekening_bank?: string;
  rekening_atas_nama?: string;
  karpeg?: string;
  karis_karsu?: string;
  nuks?: string;
  jenis_keluar_id?: string | number;
  jenis_keluar_id_str?: string;
  tgl_ptk_keluar?: string;
  [key: string]: any;
}

export interface DapodikFetchResult<T = any> {
  ok: boolean;
  endpoint: DapodikEndpointName;
  mode: DapodikConnectionMode;
  status?: number;
  latencyMs: number;
  fetchedAt: string;
  targetUrl: string;
  rows: T[];
  totalResults: number;
  raw?: any;
  error?: string;
}

export interface DapodikRombelLookup {
  byRombelId: Map<string, DapodikRombel>;
  byPesertaDidikId: Map<string, DapodikRombel>;
  regularByPesertaDidikId: Map<string, DapodikRombel>;
  ekskulRombelNames: Set<string>;
}

export interface DapodikDetectedSemester {
  semesterId: string;
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
  sourceCount: number;
}

const STORAGE_KEY = 'edumaster_dapodik_config';
const TOKEN_SESSION_KEY = 'edumaster_dapodik_token';

export const DEFAULT_DAPODIK_CONFIG: DapodikConfig = {
  baseUrl: 'http://localhost:5774',
  npsn: '20530923',
  token: '',
  mode: 'proxy',
};

export function sanitizeDapodikToken(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/^bearer\s+/i, '')
    .replace(/[\r\n\x00-\x1f\x7f]/g, '')
    .trim();
}

export function normalizeDapodikBaseUrl(raw: string): string {
  let clean = (raw || '').trim();
  if (!clean) return DEFAULT_DAPODIK_CONFIG.baseUrl;

  // Strip trailing /WebService/... if operator pasted full endpoint URL
  clean = clean.replace(/\/WebService.*$/i, '').replace(/\/+$/, '');

  if (!/^https?:\/\//i.test(clean)) {
    clean = `http://${clean}`;
  }

  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Keep sanitized string for inline validation error display
  }
  return clean;
}

export function isValidDapodikUrl(raw: string): boolean {
  const normalized = normalizeDapodikBaseUrl(raw);
  try {
    const parsed = new URL(normalized);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      !parsed.username &&
      !parsed.password &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function isValidNpsn(npsn: string): boolean {
  return /^\d{8}$/.test((npsn || '').trim());
}

export function loadDapodikConfig(): DapodikConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const savedToken =
      sessionStorage.getItem(TOKEN_SESSION_KEY) ||
      localStorage.getItem(TOKEN_SESSION_KEY) ||
      '';
    if (!raw) {
      return {
        ...DEFAULT_DAPODIK_CONFIG,
        token: sanitizeDapodikToken(savedToken),
      };
    }
    const parsed = JSON.parse(raw);
    return {
      baseUrl: parsed.baseUrl || DEFAULT_DAPODIK_CONFIG.baseUrl,
      npsn: parsed.npsn || DEFAULT_DAPODIK_CONFIG.npsn,
      mode: parsed.mode === 'direct' ? 'direct' : 'proxy',
      token: sanitizeDapodikToken(savedToken || parsed.token || ''),
      lastTestedAt: parsed.lastTestedAt,
      lastSyncAt: parsed.lastSyncAt,
      lastSekolahName: parsed.lastSekolahName,
    };
  } catch {
    return { ...DEFAULT_DAPODIK_CONFIG };
  }
}

export function saveDapodikConfig(
  config: DapodikConfig,
  rememberTokenOnDevice: boolean = true
): DapodikConfig {
  const cleaned: DapodikConfig = {
    baseUrl: normalizeDapodikBaseUrl(config.baseUrl),
    npsn: (config.npsn || '').replace(/\D/g, '').slice(0, 8),
    token: sanitizeDapodikToken(config.token),
    mode: config.mode === 'direct' ? 'direct' : 'proxy',
    lastTestedAt: config.lastTestedAt,
    lastSyncAt: config.lastSyncAt,
    lastSekolahName: config.lastSekolahName,
  };

  try {
    const metaOnly = {
      baseUrl: cleaned.baseUrl,
      npsn: cleaned.npsn,
      mode: cleaned.mode,
      lastTestedAt: cleaned.lastTestedAt,
      lastSyncAt: cleaned.lastSyncAt,
      lastSekolahName: cleaned.lastSekolahName,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(metaOnly));

    if (cleaned.token) {
      sessionStorage.setItem(TOKEN_SESSION_KEY, cleaned.token);
      if (rememberTokenOnDevice) {
        localStorage.setItem(TOKEN_SESSION_KEY, cleaned.token);
      } else {
        localStorage.removeItem(TOKEN_SESSION_KEY);
      }
    } else {
      sessionStorage.removeItem(TOKEN_SESSION_KEY);
      localStorage.removeItem(TOKEN_SESSION_KEY);
    }
  } catch (err) {
    console.warn('Gagal menyimpan pengaturan Koneksi Dapodik:', err);
  }

  return cleaned;
}

export function clearSavedDapodikToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_SESSION_KEY);
    localStorage.removeItem(TOKEN_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function extractDapodikRows<T = any>(payload: any): { rows: T[]; totalResults: number } {
  if (!payload) return { rows: [], totalResults: 0 };

  if (Array.isArray(payload)) {
    return { rows: payload as T[], totalResults: payload.length };
  }

  if (Array.isArray(payload.rows)) {
    return {
      rows: payload.rows as T[],
      totalResults: typeof payload.results === 'number' ? payload.results : payload.rows.length,
    };
  }

  // Dapodik getSekolah often returns `rows` as a single object instead of an array
  if (payload.rows && typeof payload.rows === 'object') {
    return { rows: [payload.rows as T], totalResults: 1 };
  }

  if (Array.isArray(payload.data)) {
    return { rows: payload.data as T[], totalResults: payload.data.length };
  }

  if (payload.sekolah_id || payload.npsn) {
    return { rows: [payload as T], totalResults: 1 };
  }

  return { rows: [], totalResults: 0 };
}

export function buildDapodikEndpointUrl(
  baseUrl: string,
  endpoint: DapodikEndpointName,
  npsn: string
): string {
  const normalized = normalizeDapodikBaseUrl(baseUrl);
  const cleanNpsn = (npsn || '').trim();
  return `${normalized}/WebService/${endpoint}?npsn=${encodeURIComponent(cleanNpsn)}`;
}

export async function fetchDapodikEndpoint<T = any>(
  config: DapodikConfig,
  endpoint: DapodikEndpointName
): Promise<DapodikFetchResult<T>> {
  const baseUrl = normalizeDapodikBaseUrl(config.baseUrl);
  const npsn = (config.npsn || '').trim();
  const token = sanitizeDapodikToken(config.token);
  const targetUrl = buildDapodikEndpointUrl(baseUrl, endpoint, npsn);
  const startTime = performance.now();

  if (!isValidDapodikUrl(baseUrl)) {
    return {
      ok: false,
      endpoint,
      mode: config.mode,
      latencyMs: 0,
      fetchedAt: new Date().toISOString(),
      targetUrl,
      rows: [],
      totalResults: 0,
      error: 'URL Host Dapodik tidak valid. Gunakan format seperti http://localhost:5774',
    };
  }

  if (!isValidNpsn(npsn)) {
    return {
      ok: false,
      endpoint,
      mode: config.mode,
      latencyMs: 0,
      fetchedAt: new Date().toISOString(),
      targetUrl,
      rows: [],
      totalResults: 0,
      error: 'NPSN Sekolah harus terdiri dari tepat 8 digit angka.',
    };
  }

  if (!token) {
    return {
      ok: false,
      endpoint,
      mode: config.mode,
      latencyMs: 0,
      fetchedAt: new Date().toISOString(),
      targetUrl,
      rows: [],
      totalResults: 0,
      error: 'Token WebService Dapodik wajib diisi (tempel tokennya saja, tanpa kata Bearer).',
    };
  }

  // MODE 1: Server Bridge PC (Proxy) — avoids CORS issues on operator PC / LAN
  if (config.mode === 'proxy') {
    try {
      const response = await fetch('/api/dapodik/proxy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'X-Degan-EDU',
        },
        body: JSON.stringify({
          baseUrl,
          endpoint,
          npsn,
          token,
        }),
      });

      const latencyMs = Math.round(performance.now() - startTime);
      const json = await response.json().catch(() => null);

      if (!response.ok || !json?.ok) {
        return {
          ok: false,
          endpoint,
          mode: 'proxy',
          status: json?.status || response.status,
          latencyMs: json?.latencyMs ?? latencyMs,
          fetchedAt: new Date().toISOString(),
          targetUrl,
          rows: [],
          totalResults: 0,
          raw: json?.data,
          error:
            json?.error ||
            `Gagal menghubungi proxy /api/dapodik/proxy (HTTP ${response.status}).`,
        };
      }

      const { rows, totalResults } = extractDapodikRows<T>(json.data);
      return {
        ok: true,
        endpoint,
        mode: 'proxy',
        status: json.status || 200,
        latencyMs: json.latencyMs ?? latencyMs,
        fetchedAt: json.fetchedAt || new Date().toISOString(),
        targetUrl: json.targetUrl || targetUrl,
        rows,
        totalResults,
        raw: json.data,
      };
    } catch (err: any) {
      const latencyMs = Math.round(performance.now() - startTime);
      return {
        ok: false,
        endpoint,
        mode: 'proxy',
        latencyMs,
        fetchedAt: new Date().toISOString(),
        targetUrl,
        rows: [],
        totalResults: 0,
        error:
          err?.message ||
          'Gagal menghubungi server lokal aplikasi (/api/dapodik/proxy). Pastikan server aplikasi berjalan.',
      };
    }
  }

  // MODE 2: Browser Langsung (Direct)
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(targetUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });

    const latencyMs = Math.round(performance.now() - startTime);
    const text = await response.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      let friendly = `Dapodik mengembalikan error HTTP ${response.status}.`;
      if (response.status === 401 || response.status === 403) {
        friendly = `Token WebService Dapodik ditolak (HTTP ${response.status}). Periksa token di Pengaturan → Web Service Dapodik.`;
      } else if (response.status === 404) {
        friendly = `Endpoint /WebService/${endpoint} tidak ditemukan di ${baseUrl}.`;
      } else if (parsed?.message) {
        friendly = String(parsed.message);
      }

      return {
        ok: false,
        endpoint,
        mode: 'direct',
        status: response.status,
        latencyMs,
        fetchedAt: new Date().toISOString(),
        targetUrl,
        rows: [],
        totalResults: 0,
        raw: parsed,
        error: friendly,
      };
    }

    if (parsed === null) {
      return {
        ok: false,
        endpoint,
        mode: 'direct',
        status: response.status,
        latencyMs,
        fetchedAt: new Date().toISOString(),
        targetUrl,
        rows: [],
        totalResults: 0,
        error: 'Respons Dapodik bukan JSON valid.',
      };
    }

    const { rows, totalResults } = extractDapodikRows<T>(parsed);
    return {
      ok: true,
      endpoint,
      mode: 'direct',
      status: response.status,
      latencyMs,
      fetchedAt: new Date().toISOString(),
      targetUrl,
      rows,
      totalResults,
      raw: parsed,
    };
  } catch (err: any) {
    const latencyMs = Math.round(performance.now() - startTime);
    const isAbort = err?.name === 'AbortError';
    const isMixedContent =
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      baseUrl.startsWith('http://');

    let message = `Gagal memanggil langsung ${targetUrl}.`;
    if (isAbort) {
      message = `Waktu koneksi habis (timeout > 12 detik) ke ${baseUrl}. Pastikan aplikasi Dapodik aktif.`;
    } else if (isMixedContent) {
      message =
        'Diblokir oleh browser (Mixed Content: halaman HTTPS tidak bisa memanggil HTTP langsung). Gunakan mode "Server Bridge PC (Proxy)" atau buka aplikasi lewat HTTP lokal di PC operator.';
    } else if (err instanceof TypeError) {
      message =
        'Permintaan browser langsung diblokir oleh CORS atau Dapodik belum aktif / tidak terjangkau. Disarankan beralih ke mode "Server Bridge PC (Proxy)".';
    } else if (err?.message) {
      message = err.message;
    }

    return {
      ok: false,
      endpoint,
      mode: 'direct',
      latencyMs,
      fetchedAt: new Date().toISOString(),
      targetUrl,
      rows: [],
      totalResults: 0,
      error: message,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

const NON_REGULAR_JENIS_ROMBEL_PATTERN =
  /ekskul|ekstra|ekstrakurikuler|pilihan|tambahan|lintas\s*minat|praktik|mapel|p5|keterampilan/i;

const REGULAR_JENIS_ROMBEL_PATTERN = /^(kelas|reguler|pembelajaran\s*reguler)$/i;

const EKSKUL_NAME_HEURISTIC_PATTERN =
  /\b(ekskul|ekstrakurikuler|pramuka|pmr|uks|drumband|march?ing\s*band|btq|tahfidz|futsal|tari|silat|karate|paskibra|rohis|qiroah|qiraah|marawis|hadrah)\b/i;

const CLASS_NAME_EXPLICIT_PATTERN = /^(?:kelas|rombel|kls)\s*[0-9ivx]/i;

/**
 * Menentukan apakah sebuah rombel Dapodik adalah rombel reguler (kelas utama)
 * atau bukan (ekstrakurikuler, pilihan, mapel tambahan, dll.).
 */
export function isRegularRombel(rombel?: Partial<DapodikRombel> | null): boolean {
  if (!rombel) return true;

  const jenisStr = asText(rombel.jenis_rombel_str).toLowerCase();
  const jenisCode = asText(rombel.jenis_rombel);
  const nama = asText(rombel.nama);

  if (jenisStr && NON_REGULAR_JENIS_ROMBEL_PATTERN.test(jenisStr)) {
    return false;
  }

  if (jenisCode) {
    // Dapodik standard codes: 1 = Kelas/Reguler, 8 = Terbuka, 51 = Ekstrakurikuler, 9/12/13/14/16 = Non-reguler
    if (jenisCode === '1' || jenisCode === '8') {
      return true;
    }
    return false;
  }

  if (jenisStr && REGULAR_JENIS_ROMBEL_PATTERN.test(jenisStr)) {
    return true;
  }

  if (nama && EKSKUL_NAME_HEURISTIC_PATTERN.test(nama) && !CLASS_NAME_EXPLICIT_PATTERN.test(nama)) {
    return false;
  }

  return true;
}

export function buildRombelLookup(rombelList: DapodikRombel[]): DapodikRombelLookup {
  const byRombelId = new Map<string, DapodikRombel>();
  const byPesertaDidikId = new Map<string, DapodikRombel>();
  const regularByPesertaDidikId = new Map<string, DapodikRombel>();
  const ekskulRombelNames = new Set<string>();

  for (const r of rombelList) {
    const regular = isRegularRombel(r);
    if (r.rombongan_belajar_id) {
      byRombelId.set(String(r.rombongan_belajar_id), r);
    }
    if (!regular && r.nama) {
      ekskulRombelNames.add(asText(r.nama).toLowerCase());
    }
    if (Array.isArray(r.anggota_rombel)) {
      for (const member of r.anggota_rombel) {
        if (member?.peserta_didik_id) {
          const pdId = String(member.peserta_didik_id);
          if (regular) {
            regularByPesertaDidikId.set(pdId, r);
            byPesertaDidikId.set(pdId, r);
          } else if (!regularByPesertaDidikId.has(pdId) && !byPesertaDidikId.has(pdId)) {
            byPesertaDidikId.set(pdId, r);
          }
        }
      }
    }
  }

  return { byRombelId, byPesertaDidikId, regularByPesertaDidikId, ekskulRombelNames };
}

function asText(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function formatYesNo(val: unknown): string {
  if (val === 1 || val === '1' || val === true) return 'Ya';
  if (val === 0 || val === '0' || val === false) return 'Tidak';
  return asText(val);
}

export function resolveRombelName(
  pd: DapodikPesertaDidik,
  lookup: DapodikRombelLookup
): string {
  const pdId = pd.peserta_didik_id ? String(pd.peserta_didik_id) : '';
  const directName = asText(pd.nama_rombel);
  const byRombel = pd.rombongan_belajar_id
    ? lookup.byRombelId.get(String(pd.rombongan_belajar_id))
    : undefined;
  const regularMemberRombel = pdId
    ? (lookup.regularByPesertaDidikId?.get(pdId) ||
        (() => {
          const fallback = lookup.byPesertaDidikId.get(pdId);
          return fallback && isRegularRombel(fallback) ? fallback : undefined;
        })())
    : undefined;

  const isDirectNameEkskul = Boolean(
    directName &&
      (lookup.ekskulRombelNames?.has(directName.toLowerCase()) ||
        (EKSKUL_NAME_HEURISTIC_PATTERN.test(directName) && !CLASS_NAME_EXPLICIT_PATTERN.test(directName)))
  );

  // 1. Direct rombongan_belajar_id pointing to a regular classroom wins
  if (byRombel && isRegularRombel(byRombel) && byRombel.nama) {
    return asText(byRombel.nama);
  }

  // 2. Direct nama_rombel on PD wins if it is NOT an extracurricular rombel name
  if (directName && !isDirectNameEkskul) {
    return directName;
  }

  // 3. Regular rombel found via anggota_rombel overrides any ekskul name/id
  if (regularMemberRombel?.nama) {
    return asText(regularMemberRombel.nama);
  }

  // 4. Fallbacks when no regular classroom could be resolved
  if (directName) return directName;
  if (byRombel?.nama) return asText(byRombel.nama);

  if (pdId) {
    const foundByMember = lookup.byPesertaDidikId.get(pdId);
    if (foundByMember?.nama) return asText(foundByMember.nama);
  }

  const tingkat = asText(pd.tingkat_pendidikan_id_str || pd.tingkat_pendidikan_id);
  if (tingkat) return `Kelas ${tingkat}`;

  return '';
}

/**
 * Mengurai kode semester Dapodik (mis. "20261" -> TP 2026/2027 Ganjil, "20262" -> Genap).
 */
export function parseDapodikSemesterId(
  semesterId?: string | number | null
): Omit<DapodikDetectedSemester, 'sourceCount'> | null {
  const clean = asText(semesterId).replace(/\D/g, '');
  const match = clean.match(/^(\d{4})([12])$/);
  if (!match) return null;

  const startYear = Number(match[1]);
  const code = match[2];
  if (startYear < 2000 || startYear > 2100) return null;

  return {
    semesterId: `${startYear}${code}`,
    tahunPelajaran: `${startYear}/${startYear + 1}`,
    semester: code === '2' ? 'Genap' : 'Ganjil',
  };
}

/**
 * Mendeteksi periode Tahun Pelajaran dan Semester aktif dari daftar rombel Dapodik.
 * Memprioritaskan rombel reguler serta kode semester terbaru (tertinggi).
 */
export function detectSemesterFromRombels(
  rombelList: DapodikRombel[]
): DapodikDetectedSemester | null {
  if (!Array.isArray(rombelList) || rombelList.length === 0) return null;

  const regularRombels = rombelList.filter((r) => isRegularRombel(r));
  const pool = regularRombels.length > 0 ? regularRombels : rombelList;

  const stats = new Map<
    string,
    { parsed: Omit<DapodikDetectedSemester, 'sourceCount'>; count: number }
  >();

  for (const r of pool) {
    const parsed = parseDapodikSemesterId(r.semester_id);
    if (!parsed) continue;
    const existing = stats.get(parsed.semesterId);
    if (existing) {
      existing.count += 1;
    } else {
      stats.set(parsed.semesterId, { parsed, count: 1 });
    }
  }

  if (stats.size === 0) return null;

  const sorted = Array.from(stats.values()).sort((a, b) =>
    b.parsed.semesterId.localeCompare(a.parsed.semesterId)
  );
  const top = sorted[0];

  return {
    ...top.parsed,
    sourceCount: top.count,
  };
}

function normalizeStudentIdentity(val?: string | null): string {
  const clean = asText(val);
  if (!clean || clean === '-' || /^0+$/.test(clean)) return '';
  return clean.replace(/\s+/g, '').toLowerCase();
}

function normalizeStudentNameKey(nama?: string | null): string {
  return asText(nama)
    .toLowerCase()
    .replace(/[.,'"`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Mendeteksi siswa lokal yang sudah tidak tercantum di data aktif Dapodik
 * untuk dikonfirmasi status Lulus / Mutasi Keluar.
 */
export function findStudentsMissingFromDapodik(
  localSiswaList: Siswa[],
  dapodikSiswaList: Siswa[]
): Siswa[] {
  if (!Array.isArray(localSiswaList) || localSiswaList.length === 0) return [];
  if (!Array.isArray(dapodikSiswaList) || dapodikSiswaList.length === 0) return [];

  const nisnSet = new Set<string>();
  const nikSet = new Set<string>();
  const nipdSet = new Set<string>();
  const nameDobSet = new Set<string>();
  const nameSet = new Set<string>();

  for (const s of dapodikSiswaList) {
    const nisn = normalizeStudentIdentity(s.nisn);
    const nik = normalizeStudentIdentity(s.nik);
    const nipd = normalizeStudentIdentity(s.nipd || s.nis);
    const nameKey = normalizeStudentNameKey(s.nama);
    const dob = normalizeStudentIdentity(s.tanggalLahir);

    if (nisn) nisnSet.add(nisn);
    if (nik) nikSet.add(nik);
    if (nipd) nipdSet.add(nipd);
    if (nameKey) {
      nameSet.add(nameKey);
      if (dob) nameDobSet.add(`${nameKey}|${dob}`);
    }
  }

  return localSiswaList
    .filter((local) => {
      const nisn = normalizeStudentIdentity(local.nisn);
      const nik = normalizeStudentIdentity(local.nik);
      const nipd = normalizeStudentIdentity(local.nipd || local.nis);
      const nameKey = normalizeStudentNameKey(local.nama);
      const dob = normalizeStudentIdentity(local.tanggalLahir);

      if (nisn && nisnSet.has(nisn)) return false;
      if (nik && nikSet.has(nik)) return false;
      if (nipd && nipdSet.has(nipd)) return false;
      if (nameKey && dob && nameDobSet.has(`${nameKey}|${dob}`)) return false;
      // Only treat bare name as matched when local student lacks NISN/NIK or Dapodik record shares identical name cleanly
      if (!nisn && !nik && nameKey && nameSet.has(nameKey)) return false;

      return true;
    })
    .sort((a, b) => {
      const kA = asText(a.rombelSaatIni || a.kelas);
      const kB = asText(b.rombelSaatIni || b.kelas);
      const byClass = kA.localeCompare(kB, 'id', { numeric: true, sensitivity: 'base' });
      if (byClass !== 0) return byClass;
      return asText(a.nama).localeCompare(asText(b.nama), 'id', { sensitivity: 'base' });
    });
}

export function mapDapodikPesertaDidikToSiswa(
  pd: DapodikPesertaDidik,
  rombelLookup: DapodikRombelLookup,
  index: number
): Siswa {
  const rombelName = resolveRombelName(pd, rombelLookup);
  const jkRaw = asText(pd.jenis_kelamin).toUpperCase();
  const jenisKelamin: 'L' | 'P' = jkRaw.startsWith('P') ? 'P' : 'L';
  const namaAyah = asText(pd.nama_ayah);
  const namaIbu = asText(pd.nama_ibu);
  const namaWali = asText(pd.nama_wali);
  const nisnClean = asText(pd.nisn) || asText(pd.nipd) || asText(pd.peserta_didik_id);
  const nipdClean = asText(pd.nipd);

  return {
    no: index + 1,
    nama: asText(pd.nama),
    nipd: nipdClean,
    nis: nipdClean,
    jenisKelamin,
    nisn: nisnClean,
    tempatLahir: asText(pd.tempat_lahir),
    tanggalLahir: asText(pd.tanggal_lahir),
    nik: asText(pd.nik),
    agama: asText(pd.agama_id_str),
    alamat: asText(pd.alamat_jalan),
    rt: asText(pd.rt),
    rw: asText(pd.rw),
    dusun: asText(pd.nama_dusun),
    kelurahan: asText(pd.desa_kelurahan),
    kecamatan: asText(pd.kecamatan),
    kodePos: asText(pd.kode_pos),
    jenisTinggal: asText(pd.jenis_tinggal_id_str),
    alatTransportasi: asText(pd.alat_transportasi_id_str),
    lintang: asText(pd.lintang),
    bujur: asText(pd.bujur),
    jarakRumahKm: asText(pd.jarak_rumah_ke_sekolah_km),
    telepon: asText(pd.nomor_telepon_rumah),
    hp: asText(pd.nomor_telepon_seluler),
    email: asText(pd.email),
    penerimaKps: formatYesNo(pd.penerima_kps),
    noKps: asText(pd.no_kps),
    penerimaKip: formatYesNo(pd.penerima_kip),
    nomorKip: asText(pd.no_kip),
    namaDiKip: asText(pd.nama_kip),
    nomorKks: asText(pd.no_kks),
    layakPip: formatYesNo(pd.layak_pip),
    alasanLayakPip: asText(pd.alasan_layak_pip),
    namaAyah,
    tahunLahirAyah: asText(pd.tahun_lahir_ayah),
    pendidikanAyah: asText(pd.pendidikan_ayah_id_str),
    pekerjaanAyah: asText(pd.pekerjaan_ayah_id_str),
    penghasilanAyah: asText(pd.penghasilan_ayah_id_str),
    nikAyah: asText(pd.nik_ayah),
    namaIbu,
    tahunLahirIbu: asText(pd.tahun_lahir_ibu),
    pendidikanIbu: asText(pd.pendidikan_ibu_id_str),
    pekerjaanIbu: asText(pd.pekerjaan_ibu_id_str),
    penghasilanIbu: asText(pd.penghasilan_ibu_id_str),
    nikIbu: asText(pd.nik_ibu),
    namaWali,
    wali: namaWali || namaAyah || namaIbu || '-',
    tahunLahirWali: asText(pd.tahun_lahir_wali),
    pendidikanWali: asText(pd.pendidikan_wali_id_str),
    pekerjaanWali: asText(pd.pekerjaan_wali_id_str),
    penghasilanWali: asText(pd.penghasilan_wali_id_str),
    nikWali: asText(pd.nik_wali),
    kelas: rombelName,
    rombelSaatIni: rombelName,
    sekolahAsal: asText(pd.sekolah_asal),
    noRegistrasiAktaLahir: asText(pd.reg_akta_lahir),
    noKk: asText(pd.no_kk),
    kebutuhanKhusus: asText(pd.kebutuhan_khusus),
    anakKe: asText(pd.anak_keberapa),
    beratBadan: asText(pd.berat_badan),
    tinggiBadan: asText(pd.tinggi_badan),
    lingkarKepala: asText(pd.lingkar_kepala),
    jmlSaudaraKandung: asText(pd.jumlah_saudara_kandung),
  };
}

function resolveTugasTambahan(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') {
          return asText(item.jabatan_ptk_id_str || item.nama || item.tugas_tambahan);
        }
        return '';
      })
      .filter(Boolean)
      .join(', ');
  }
  return '';
}

export function mapDapodikGtkToGuru(gtk: DapodikGtk, index: number): Guru {
  const jkRaw = asText(gtk.jenis_kelamin).toUpperCase();
  const jenisKelamin: 'L' | 'P' = jkRaw.startsWith('P') ? 'P' : 'L';
  const statusKepegawaian = asText(gtk.status_kepegawaian_id_str || gtk.status_kepegawaian);
  const jenisPtk = asText(gtk.jenis_ptk_id_str || gtk.jabatan_ptk_id_str || 'Guru');
  const pangkatGolongan = asText(gtk.pangkat_golongan_id_str || gtk.pangkat_golongan);
  const lembagaPengangkatan = asText(gtk.lembaga_pengangkatan_id_str || gtk.lembaga_pengangkatan);
  const nipClean = asText(gtk.nip) || '-';
  const hpClean = asText(gtk.no_hp || gtk.nomor_hp || gtk.hp);
  const telpClean = asText(gtk.nomor_telepon_rumah || gtk.telepon) || hpClean || '-';
  const alamatJalan = asText(gtk.alamat_jalan);
  const tugasTambahan = resolveTugasTambahan(gtk.tugas_tambahan || gtk.rwy_tugas_tambahan);
  const sudahLisensiKepalaSekolah = formatYesNo(gtk.sudah_lisensi_kepala_sekolah);
  const pernahDiklatKepengawasan = formatYesNo(gtk.pernah_diklat_kepengawasan);

  // Determine lifecycle status only if Dapodik explicitly provides an exit reason
  const jenisKeluarStr = asText(gtk.jenis_keluar_id_str).toLowerCase();
  let statusKeaktifan: string | undefined;
  let tanggalStatus: string | undefined;
  let alasanStatus: string | undefined;
  if (jenisKeluarStr) {
    if (jenisKeluarStr.includes('pensiun')) {
      statusKeaktifan = 'Pensiun';
    } else if (jenisKeluarStr.includes('mutasi') || jenisKeluarStr.includes('pindah')) {
      statusKeaktifan = 'Mutasi';
    } else if (
      jenisKeluarStr.includes('berhenti') ||
      jenisKeluarStr.includes('diberhentikan') ||
      jenisKeluarStr.includes('mengundurkan') ||
      jenisKeluarStr.includes('wafat') ||
      jenisKeluarStr.includes('meninggal')
    ) {
      statusKeaktifan = 'Berhenti';
    }
    if (statusKeaktifan) {
      tanggalStatus = asText(gtk.tgl_ptk_keluar) || undefined;
      alasanStatus = asText(gtk.jenis_keluar_id_str) || undefined;
    }
  }

  return {
    no: index + 1,
    nama: asText(gtk.nama),
    gelarDepan: asText(gtk.gelar_depan),
    gelarBelakang: asText(gtk.gelar_belakang),
    nuptk: asText(gtk.nuptk),
    jenisKelamin,
    jk: jenisKelamin,
    tempatLahir: asText(gtk.tempat_lahir),
    tanggalLahir: asText(gtk.tanggal_lahir),
    agama: asText(gtk.agama_id_str),
    namaIbuKandung: asText(gtk.nama_ibu_kandung),
    kewarganegaraan: asText(gtk.kewarganegaraan),
    nik: asText(gtk.nik),
    noKk: asText(gtk.no_kk),

    nip: nipClean,
    statusKepegawaian,
    status: statusKepegawaian || 'Non-PNS',
    jenisPtk,
    tugasTambahan,
    skCpns: asText(gtk.sk_cpns),
    tanggalCpns: asText(gtk.tanggal_cpns),
    skPengangkatan: asText(gtk.sk_pengangkatan),
    tmtPengangkatan: asText(gtk.tmt_pengangkatan),
    lembagaPengangkatan,
    lembagaPengangkat: lembagaPengangkatan,
    pangkatGolongan,
    golongan: pangkatGolongan || '-',
    sumberGaji: asText(gtk.sumber_gaji_id_str || gtk.sumber_gaji),
    tmtPns: asText(gtk.tmt_pns),
    karpeg: asText(gtk.karpeg),
    karisKarsu: asText(gtk.karis_karsu),

    alamatJalan,
    alamat: alamatJalan,
    rt: asText(gtk.rt),
    rw: asText(gtk.rw),
    namaDusun: asText(gtk.nama_dusun),
    desaKelurahan: asText(gtk.desa_kelurahan),
    kecamatan: asText(gtk.kecamatan),
    kodePos: asText(gtk.kode_pos),
    telepon: telpClean,
    hp: hpClean,
    email: asText(gtk.email),
    lintang: asText(gtk.lintang),
    bujur: asText(gtk.bujur),

    statusPerkawinan: asText(gtk.status_perkawinan),
    namaSuamiIstri: asText(gtk.nama_suami_istri),
    nipSuamiIstri: asText(gtk.nip_suami_istri),
    pekerjaanSuamiIstri: asText(gtk.pekerjaan_suami_istri_id_str),

    sudahLisensiKepalaSekolah,
    lisensiKepsek: sudahLisensiKepalaSekolah,
    pernahDiklatKepengawasan,
    diklatKepengawasan: pernahDiklatKepengawasan,
    keahlianBraille: formatYesNo(gtk.keahlian_braille),
    keahlianBahasaIsyarat: formatYesNo(gtk.keahlian_bahasa_isyarat),
    nuks: asText(gtk.nuks),

    npwp: asText(gtk.npwp),
    namaWajibPajak: asText(gtk.nama_wajib_pajak),
    bank: asText(gtk.bank),
    nomorRekeningBank: asText(gtk.nomor_rekening_bank),
    rekeningAtasNama: asText(gtk.rekening_atas_nama),

    ...(statusKeaktifan ? { statusKeaktifan, tanggalStatus, alasanStatus } : {}),
  };
}

