import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { 
  TabunganAccount, 
  TransaksiTabungan, 
  TargetTabungan, 
  SuratMasuk, 
  SuratKeluar, 
  HariLibur,
  Siswa,
  Guru,
  Kehadiran,
  MutasiSiswa,
  AuditLog,
  ProfilSekolah,
  RombelRingkas,
  AppUser
} from '../types';
import { cleanExcelNis, cleanExcelYear, cleanExcelNumericField } from '../utils/excelData';

let supabaseInstance: SupabaseClient | null = null;

// Default credentials from project configuration
export const DEFAULT_SUPABASE_URL = 'https://fzllwcgahiwziurbbfws.supabase.co';
export const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_A_E34qVHZTwPbOO__36Xmg_AO-uylwM';

// Helper to get active Supabase credentials
export function getSupabaseConfig(): { url: string; anonKey: string } {
  const customUrl = typeof window !== 'undefined' ? localStorage.getItem('edumaster_supabase_url') : '';
  const customKey = typeof window !== 'undefined' ? localStorage.getItem('edumaster_supabase_anon_key') : '';
  const envUrl = (import.meta as any).env?.VITE_SUPABASE_URL;
  const envKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY;

  return {
    url: (customUrl && customUrl.trim() !== '') ? customUrl.trim() : (envUrl || DEFAULT_SUPABASE_URL),
    anonKey: (customKey && customKey.trim() !== '') ? customKey.trim() : (envKey || DEFAULT_SUPABASE_ANON_KEY)
  };
}

// Helper to save active Supabase credentials
export function setSupabaseConfig(url: string, anonKey: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('edumaster_supabase_url', url.trim());
    localStorage.setItem('edumaster_supabase_anon_key', anonKey.trim());
  }
  supabaseInstance = null; // Invalidate cached client
}

// Helper to check if Supabase is configured
export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getSupabaseConfig();
  return !!(url && url.trim() !== '' && anonKey && anonKey.trim() !== '');
}

// Reset instance
export function resetSupabaseClient(): void {
  supabaseInstance = null;
}

// Lazy initialization of Supabase Client
export function getSupabaseClient(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance;

  const { url, anonKey } = getSupabaseConfig();

  if (!url || url.trim() === '' || !anonKey || anonKey.trim() === '') {
    console.warn('Supabase URL atau Anon Key belum dikonfigurasi. Aplikasi akan menggunakan penyimpanan lokal (LocalStorage).');
    return null;
  }

  try {
    supabaseInstance = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    });
    return supabaseInstance;
  } catch (error) {
    console.error('Gagal menginisialisasi client Supabase:', error);
    return null;
  }
}

// Test connection to Supabase
export async function testSupabaseConnection(): Promise<{ success: boolean; message: string; latencyMs?: number }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, message: 'URL atau Anon Key Supabase belum terkonfigurasi.' };
  }
  const startTime = Date.now();
  try {
    const { error } = await client.from('siswa').select('nisn').limit(1);
    const latencyMs = Date.now() - startTime;
    if (error) {
      if (error.code === '42P01') {
        return {
          success: true,
          latencyMs,
          message: 'Terhubung ke server Supabase! (Catatan: Tabel belum dibuat di SQL Editor).'
        };
      }
      return { success: false, message: `Respon Supabase: ${error.message} (${error.code})` };
    }
    return { success: true, latencyMs, message: `Koneksi Supabase Aktif & Responsif (${latencyMs}ms)` };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Gagal menghubungi server Supabase.' };
  }
}

/**
 * SKEMA LENGKAP POSTGRESQL / SUPABASE UNTUK SELURUH SISTEM EDUMASTER
 * Meliputi Data Siswa, Guru/PTK, Kehadiran (12 Kolom), Mutasi Siswa, Tabungan, Persuratan, dan Hari Libur.
 */
export const SQL_SUPABASE_FULL_MIGRATION = `-- ==============================================================================
-- SKEMA LENGKAP DATABASE SUPABASE EDUMASTER SDN LOMBANG LAOK I
-- Jalankan script SQL ini di: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================

-- 1. TABEL DATA SISWA (Lengkap 61 Kolom Dapodik)
CREATE TABLE IF NOT EXISTS public.siswa (
    nisn TEXT PRIMARY KEY,
    nis TEXT,
    nama TEXT NOT NULL,
    jenis_kelamin TEXT DEFAULT 'L',
    kelas TEXT DEFAULT '1',
    tempat_lahir TEXT,
    tanggal_lahir TEXT,
    alamat TEXT,
    wali TEXT,
    nik TEXT,
    agama TEXT,
    rt TEXT,
    rw TEXT,
    dusun TEXT,
    kelurahan TEXT,
    kecamatan TEXT,
    kode_pos TEXT,
    jenis_tinggal TEXT,
    alat_transportasi TEXT,
    telepon TEXT,
    hp TEXT,
    email TEXT,
    skhun TEXT,
    penerima_kps TEXT,
    no_kps TEXT,
    nama_ayah TEXT,
    tahun_lahir_ayah TEXT,
    pendidikan_ayah TEXT,
    pekerjaan_ayah TEXT,
    penghasilan_ayah TEXT,
    nik_ayah TEXT,
    nama_ibu TEXT,
    tahun_lahir_ibu TEXT,
    pendidikan_ibu TEXT,
    pekerjaan_ibu TEXT,
    penghasilan_ibu TEXT,
    nik_ibu TEXT,
    nama_wali TEXT,
    tahun_lahir_wali TEXT,
    pendidikan_wali TEXT,
    pekerjaan_wali TEXT,
    penghasilan_wali TEXT,
    nik_wali TEXT,
    rombel_saat_ini TEXT,
    no_peserta_un TEXT,
    no_seri_ijazah TEXT,
    penerima_kip TEXT,
    nomor_kip TEXT,
    nama_di_kip TEXT,
    nomor_kks TEXT,
    no_registrasi_akta_lahir TEXT,
    bank TEXT,
    nomor_rekening_bank TEXT,
    rekening_atas_nama TEXT,
    layak_pip TEXT,
    alasan_layak_pip TEXT,
    kebutuhan_khusus TEXT,
    sekolah_asal TEXT,
    anak_ke TEXT,
    lintang TEXT,
    bujur TEXT,
    no_kk TEXT,
    berat_badan TEXT,
    tinggi_badan TEXT,
    lingkar_kepala TEXT,
    jml_saudara_kandung TEXT,
    jarak_rumah_km TEXT,
    data_lengkap JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Tambahkan kolom jika tabel siswa lama sudah ada
ALTER TABLE public.siswa ADD COLUMN IF NOT EXISTS data_lengkap JSONB;
ALTER TABLE public.siswa ADD COLUMN IF NOT EXISTS nik TEXT;
ALTER TABLE public.siswa ADD COLUMN IF NOT EXISTS agama TEXT;
ALTER TABLE public.siswa ADD COLUMN IF NOT EXISTS rombel_saat_ini TEXT;
ALTER TABLE public.siswa ADD COLUMN IF NOT EXISTS nomor_kip TEXT;
ALTER TABLE public.siswa ADD COLUMN IF NOT EXISTS layak_pip TEXT;
ALTER TABLE public.siswa ADD COLUMN IF NOT EXISTS nama_ayah TEXT;
ALTER TABLE public.siswa ADD COLUMN IF NOT EXISTS nama_ibu TEXT;

-- 2. TABEL DATA GURU & TENAGA KEPENDIDIKAN (PTK)
CREATE TABLE IF NOT EXISTS public.guru (
    nip TEXT PRIMARY KEY,
    nama TEXT NOT NULL,
    jenis_kelamin TEXT DEFAULT 'L',
    jenis_ptk TEXT,
    golongan TEXT,
    telepon TEXT,
    status TEXT,
    tempat_lahir TEXT,
    tanggal_lahir TEXT,
    nuptk TEXT,
    tugas_tambahan TEXT,
    status_keaktifan TEXT DEFAULT 'Aktif',
    tanggal_status TEXT,
    alasan_status TEXT,
    sekolah_tujuan TEXT,
    keterangan_status TEXT,
    sk_status TEXT,
    gelar_depan TEXT,
    gelar_belakang TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS status_keaktifan TEXT DEFAULT 'Aktif';
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS tanggal_status TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS alasan_status TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS sekolah_tujuan TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS keterangan_status TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS sk_status TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS gelar_depan TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS gelar_belakang TEXT;

-- 3. TABEL KEHADIRAN / PRESENSI (SKEMA RESMI 12 KOLOM)
CREATE TABLE IF NOT EXISTS public.kehadiran (
    id_log TEXT PRIMARY KEY,
    npsn TEXT NOT NULL DEFAULT '20530923',
    uid_nisn TEXT NOT NULL,
    nama TEXT NOT NULL,
    kelas TEXT DEFAULT '-',
    waktu_timestamp BIGINT,
    tanggal DATE NOT NULL,
    bulan TEXT NOT NULL,
    tipe TEXT NOT NULL DEFAULT 'MASUK',
    status TEXT NOT NULL DEFAULT 'Hadir',
    sesi TEXT DEFAULT 'Pagi',
    iddevice TEXT DEFAULT 'WEB_APP',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. TABEL MUTASI SISWA (MASUK & KELUAR)
CREATE TABLE IF NOT EXISTS public.mutasi_siswa (
    id TEXT PRIMARY KEY,
    tipe TEXT NOT NULL CHECK (tipe IN ('MASUK', 'KELUAR')),
    tanggal_mutasi DATE NOT NULL,
    nisn TEXT NOT NULL,
    nis TEXT,
    nama_siswa TEXT NOT NULL,
    jenis_kelamin TEXT DEFAULT 'L',
    kelas TEXT DEFAULT '1',
    tempat_lahir TEXT,
    tanggal_lahir TEXT,
    nama_wali TEXT,
    alamat TEXT,
    sekolah_asal TEXT,
    npsn_sekolah_asal TEXT,
    sekolah_tujuan TEXT,
    npsn_sekolah_tujuan TEXT,
    no_surat TEXT,
    alasan TEXT,
    status TEXT DEFAULT 'Selesai',
    keterangan TEXT,
    petugas TEXT DEFAULT 'Admin',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. TABEL TABUNGAN SISWA (AKUN, TRANSAKSI, TARGET IMPIAN)
CREATE TABLE IF NOT EXISTS public.tabungan_accounts (
    nisn TEXT PRIMARY KEY,
    nama_siswa TEXT NOT NULL,
    kelas TEXT,
    saldo NUMERIC DEFAULT 0,
    total_setor NUMERIC DEFAULT 0,
    total_tarik NUMERIC DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.tabungan_transactions (
    id TEXT PRIMARY KEY,
    nisn TEXT REFERENCES public.tabungan_accounts(nisn) ON DELETE CASCADE,
    nama_siswa TEXT NOT NULL,
    tipe TEXT NOT NULL CHECK (tipe IN ('setor', 'tarik')),
    jumlah NUMERIC NOT NULL,
    kategori TEXT NOT NULL,
    keterangan TEXT,
    tanggal TIMESTAMP WITH TIME ZONE NOT NULL,
    petugas TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.tabungan_goals (
    id TEXT PRIMARY KEY,
    nisn TEXT REFERENCES public.tabungan_accounts(nisn) ON DELETE CASCADE,
    nama_target TEXT NOT NULL,
    nominal_target NUMERIC NOT NULL,
    nominal_terkumpul NUMERIC DEFAULT 0,
    tenggat_waktu TEXT,
    status TEXT NOT NULL CHECK (status IN ('aktif', 'tercapai')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 6. TABEL PERSURATAN (SURAT MASUK & SURAT KELUAR)
CREATE TABLE IF NOT EXISTS public.surat_masuk (
    no_agenda TEXT PRIMARY KEY,
    no_surat TEXT,
    tanggal_surat TEXT,
    tanggal_diterima TEXT,
    pengirim TEXT,
    perihal TEXT,
    disposisi TEXT,
    status TEXT,
    arsip_link TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.surat_keluar (
    no_agenda TEXT PRIMARY KEY,
    no_surat TEXT,
    tanggal_surat TEXT,
    tanggal_dikirim TEXT,
    penerima TEXT,
    perihal TEXT,
    pembuat TEXT,
    status TEXT,
    arsip_link TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 7. TABEL HARI LIBUR & CUTI
CREATE TABLE IF NOT EXISTS public.hari_libur (
    id TEXT PRIMARY KEY,
    nama TEXT NOT NULL,
    tanggal DATE NOT NULL,
    npsn TEXT NOT NULL DEFAULT '20530923',
    keterangan TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8. TABEL AUDIT LOG AKTIVITAS
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    user_email TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT,
    ip_address TEXT DEFAULT '-'
);

-- 9. TABEL PENGATURAN & KONFIGURASI CLOUD (Prefix Surat, Hak Akses Menu, Sinkronisasi Lintas Perangkat)
CREATE TABLE IF NOT EXISTS public.app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 10. TABEL PROFIL SEKOLAH & SANITASI DAPODIK
CREATE TABLE IF NOT EXISTS public.profil_sekolah (
    id TEXT PRIMARY KEY DEFAULT '20530923',
    npsn TEXT NOT NULL DEFAULT '20530923',
    nama_sekolah TEXT NOT NULL,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 11. TABEL DAFTAR ROMBONGAN BELAJAR (ROMBEL)
CREATE TABLE IF NOT EXISTS public.rombel (
    id TEXT PRIMARY KEY,
    nama TEXT NOT NULL,
    tingkat TEXT DEFAULT '-',
    wali_kelas TEXT DEFAULT '-',
    kurikulum TEXT DEFAULT '-',
    ruang TEXT DEFAULT '-',
    jumlah_anggota INTEGER DEFAULT 0,
    sumber TEXT DEFAULT 'Manual',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 12. TABEL PENGGUNA & HAK AKSES SISTEM
CREATE TABLE IF NOT EXISTS public.app_users (
    email TEXT PRIMARY KEY,
    id TEXT,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'Guru',
    allowed_menus JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ==============================================================================
-- NONAKTIFKAN ROW-LEVEL SECURITY (RLS) AGAR DAPAT DIAKSES DENGAN KUNCI ANON PUBLIK
-- ==============================================================================
ALTER TABLE public.siswa DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.guru DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.kehadiran DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.mutasi_siswa DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabungan_accounts DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabungan_transactions DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabungan_goals DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.surat_masuk DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.surat_keluar DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.hari_libur DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.profil_sekolah DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.rombel DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users DISABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- INDEKS OPTIMASI QUERY CEPAT
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_kehadiran_tanggal ON public.kehadiran(tanggal);
CREATE INDEX IF NOT EXISTS idx_kehadiran_uid_nisn ON public.kehadiran(uid_nisn);
CREATE INDEX IF NOT EXISTS idx_kehadiran_kelas ON public.kehadiran(kelas);
CREATE INDEX IF NOT EXISTS idx_kehadiran_bulan ON public.kehadiran(bulan);
CREATE INDEX IF NOT EXISTS idx_siswa_kelas ON public.siswa(kelas);
CREATE INDEX IF NOT EXISTS idx_mutasi_nisn ON public.mutasi_siswa(nisn);
CREATE INDEX IF NOT EXISTS idx_hari_libur_tanggal ON public.hari_libur(tanggal);
CREATE INDEX IF NOT EXISTS idx_rombel_nama ON public.rombel(nama);

-- ==============================================================================
-- AKTIFKAN REALTIME REPLICATION SUPABASE UNTUK SINKRONISASI OTOMATIS
-- ==============================================================================
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'kehadiran', 'siswa', 'guru', 'mutasi_siswa',
        'tabungan_accounts', 'tabungan_transactions', 'tabungan_goals',
        'surat_masuk', 'surat_keluar', 'hari_libur',
        'app_settings', 'profil_sekolah', 'rombel', 'app_users'
    ]
    LOOP
        BEGIN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
        EXCEPTION WHEN duplicate_object THEN
            NULL;
        END;
    END LOOP;
END $$;
`;

// Fetch all accounts from Supabase
export async function fetchAccountsFromSupabase(): Promise<TabunganAccount[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from('tabungan_accounts')
    .select('*');

  if (error) {
    console.error('Error fetching tabungan_accounts:', error);
    throw error;
  }

  return (data || []).map(row => ({
    nisn: row.nisn,
    namaSiswa: row.nama_siswa,
    kelas: row.kelas || '',
    saldo: Number(row.saldo),
    totalSetor: Number(row.total_setor),
    totalTarik: Number(row.total_tarik)
  }));
}

// Fetch all transactions from Supabase
export async function fetchTransactionsFromSupabase(): Promise<TransaksiTabungan[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from('tabungan_transactions')
    .select('*')
    .order('tanggal', { ascending: false });

  if (error) {
    console.error('Error fetching tabungan_transactions:', error);
    throw error;
  }

  return (data || []).map(row => ({
    id: row.id,
    nisn: row.nisn,
    namaSiswa: row.nama_siswa,
    tipe: row.tipe as 'setor' | 'tarik',
    jumlah: Number(row.jumlah),
    kategori: row.kategori,
    keterangan: row.keterangan || '',
    tanggal: row.tanggal,
    petugas: row.petugas
  }));
}

// Fetch all goals from Supabase
export async function fetchGoalsFromSupabase(): Promise<TargetTabungan[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from('tabungan_goals')
    .select('*');

  if (error) {
    console.error('Error fetching tabungan_goals:', error);
    throw error;
  }

  return (data || []).map(row => ({
    id: row.id,
    nisn: row.nisn,
    namaTarget: row.nama_target,
    nominalTarget: Number(row.nominal_target),
    nominalTerkumpul: Number(row.nominal_terkumpul),
    tenggatWaktu: row.tenggat_waktu || '',
    status: row.status as 'aktif' | 'tercapai'
  }));
}

// Save single account to Supabase (Upsert)
export async function upsertAccountToSupabase(acc: TabunganAccount): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('tabungan_accounts')
    .upsert({
      nisn: acc.nisn,
      nama_siswa: acc.namaSiswa,
      kelas: acc.kelas,
      saldo: acc.saldo,
      total_setor: acc.totalSetor,
      total_tarik: acc.totalTarik,
      updated_at: new Date().toISOString()
    });

  if (error) {
    console.error('Error upserting tabungan_accounts:', error);
    throw error;
  }
}

// Save single transaction to Supabase (Upsert for idempotent offline retries)
export async function insertTransactionToSupabase(tx: TransaksiTabungan): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('tabungan_transactions')
    .upsert({
      id: tx.id,
      nisn: tx.nisn,
      nama_siswa: tx.namaSiswa,
      tipe: tx.tipe,
      jumlah: tx.jumlah,
      kategori: tx.kategori,
      keterangan: tx.keterangan,
      tanggal: tx.tanggal,
      petugas: tx.petugas
    }, { onConflict: 'id' });

  if (error) {
    console.error('Error upserting tabungan_transactions:', error);
    throw error;
  }
}

// Save single goal to Supabase (Upsert)
export async function upsertGoalToSupabase(goal: TargetTabungan): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('tabungan_goals')
    .upsert({
      id: goal.id,
      nisn: goal.nisn,
      nama_target: goal.namaTarget,
      nominal_target: goal.nominalTarget,
      nominal_terkumpul: goal.nominalTerkumpul,
      tenggat_waktu: goal.tenggatWaktu,
      status: goal.status
    });

  if (error) {
    console.error('Error upserting tabungan_goals:', error);
    throw error;
  }
}

// Synchronize all offline/local data to Supabase
export async function syncLocalDataToSupabase(
  accounts: TabunganAccount[],
  transactions: TransaksiTabungan[],
  goals: TargetTabungan[]
): Promise<{ success: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, message: 'Supabase tidak dikonfigurasi.' };
  }

  try {
    // 1. Sync Accounts
    if (accounts.length > 0) {
      const formattedAccs = accounts.map(acc => ({
        nisn: acc.nisn,
        nama_siswa: acc.namaSiswa,
        kelas: acc.kelas,
        saldo: acc.saldo,
        total_setor: acc.totalSetor,
        total_tarik: acc.totalTarik,
        updated_at: new Date().toISOString()
      }));

      const { error: accError } = await client
        .from('tabungan_accounts')
        .upsert(formattedAccs);

      if (accError) throw new Error(`Akun sync error: ${accError.message}`);
    }

    // 2. Sync Transactions
    if (transactions.length > 0) {
      const formattedTxs = transactions.map(tx => ({
        id: tx.id,
        nisn: tx.nisn,
        nama_siswa: tx.namaSiswa,
        tipe: tx.tipe,
        jumlah: tx.jumlah,
        kategori: tx.kategori,
        keterangan: tx.keterangan,
        tanggal: tx.tanggal,
        petugas: tx.petugas
      }));

      const { error: txError } = await client
        .from('tabungan_transactions')
        .upsert(formattedTxs); // Using upsert to avoid duplicate keys error if they exist

      if (txError) throw new Error(`Transaksi sync error: ${txError.message}`);
    }

    // 3. Sync Goals
    if (goals.length > 0) {
      const formattedGoals = goals.map(g => ({
        id: g.id,
        nisn: g.nisn,
        nama_target: g.namaTarget,
        nominal_target: g.nominalTarget,
        nominal_terkumpul: g.nominalTerkumpul,
        tenggat_waktu: g.tenggatWaktu,
        status: g.status
      }));

      const { error: goalError } = await client
        .from('tabungan_goals')
        .upsert(formattedGoals);

      if (goalError) throw new Error(`Impian sync error: ${goalError.message}`);
    }

    return { success: true, message: 'Sinkronisasi ke Supabase berhasil!' };
  } catch (error: any) {
    console.error('Sinkronisasi gagal:', error);
    return { success: false, message: error.message || 'Gagal menyinkronkan data.' };
  }
}

// Fetch all incoming letters (Surat Masuk) from Supabase
export async function fetchSuratMasukFromSupabase(): Promise<SuratMasuk[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from('surat_masuk')
    .select('*')
    .order('no_agenda', { ascending: false });

  if (error) {
    if (error.code === '42P01' || error.message?.includes('relation') || error.message?.includes('does not exist')) {
      const dbErr = new Error('TABLE_NOT_FOUND: surat_masuk');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    console.error('Error fetching surat_masuk:', error);
    throw error;
  }

  return (data || []).map(row => ({
    noAgenda: row.no_agenda,
    noSurat: row.no_surat || '',
    tanggalSurat: row.tanggal_surat || '',
    tanggalDiterima: row.tanggal_diterima || '',
    pengirim: row.pengirim || '',
    perihal: row.perihal || '',
    disposisi: row.disposisi || '',
    status: row.status || '',
    arsipLink: row.arsip_link || ''
  }));
}

// Fetch all outgoing letters (Surat Keluar) from Supabase
export async function fetchSuratKeluarFromSupabase(): Promise<SuratKeluar[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from('surat_keluar')
    .select('*')
    .order('no_agenda', { ascending: false });

  if (error) {
    if (error.code === '42P01' || error.message?.includes('relation') || error.message?.includes('does not exist')) {
      const dbErr = new Error('TABLE_NOT_FOUND: surat_keluar');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    console.error('Error fetching surat_keluar:', error);
    throw error;
  }

  return (data || []).map(row => ({
    noAgenda: row.no_agenda,
    noSurat: row.no_surat || '',
    tanggalSurat: row.tanggal_surat || '',
    tanggalDikirim: row.tanggal_dikirim || '',
    penerima: row.penerima || '',
    perihal: row.perihal || '',
    pembuat: row.pembuat || '',
    status: row.status || '',
    arsipLink: row.arsip_link || ''
  }));
}

// Save single incoming letter to Supabase (Upsert)
export async function upsertSuratMasukToSupabase(surat: SuratMasuk): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('surat_masuk')
    .upsert({
      no_agenda: surat.noAgenda,
      no_surat: surat.noSurat,
      tanggal_surat: surat.tanggalSurat,
      tanggal_diterima: surat.tanggalDiterima,
      pengirim: surat.pengirim,
      perihal: surat.perihal,
      disposisi: surat.disposisi,
      status: surat.status,
      arsip_link: surat.arsipLink
    });

  if (error) {
    if (error.code === '42P01' || error.message?.includes('relation') || error.message?.includes('does not exist')) {
      const dbErr = new Error('Tabel surat_masuk belum dibuat di Supabase! Harap jalankan script SQL Setup di menu Tabungan.');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    console.error('Error upserting surat_masuk:', error);
    throw error;
  }
}

// Save single outgoing letter to Supabase (Upsert)
export async function upsertSuratKeluarToSupabase(surat: SuratKeluar): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('surat_keluar')
    .upsert({
      no_agenda: surat.noAgenda,
      no_surat: surat.noSurat,
      tanggal_surat: surat.tanggalSurat,
      tanggal_dikirim: surat.tanggalDikirim,
      penerima: surat.penerima,
      perihal: surat.perihal,
      pembuat: surat.pembuat,
      status: surat.status,
      arsip_link: surat.arsipLink
    });

  if (error) {
    if (error.code === '42P01' || error.message?.includes('relation') || error.message?.includes('does not exist')) {
      const dbErr = new Error('Tabel surat_keluar belum dibuat di Supabase! Harap jalankan script SQL Setup di menu Tabungan.');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    console.error('Error upserting surat_keluar:', error);
    throw error;
  }
}

// Delete incoming letter from Supabase
export async function deleteSuratMasukFromSupabase(noAgenda: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('surat_masuk')
    .delete()
    .eq('no_agenda', noAgenda);

  if (error) {
    if (error.code === '42P01' || error.message?.includes('relation') || error.message?.includes('does not exist')) {
      const dbErr = new Error('Tabel surat_masuk belum dibuat di Supabase! Harap jalankan script SQL Setup di menu Tabungan.');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    console.error('Error deleting surat_masuk:', error);
    throw error;
  }
}

// Delete outgoing letter from Supabase
export async function deleteSuratKeluarFromSupabase(noAgenda: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('surat_keluar')
    .delete()
    .eq('no_agenda', noAgenda);

  if (error) {
    if (error.code === '42P01' || error.message?.includes('relation') || error.message?.includes('does not exist')) {
      const dbErr = new Error('Tabel surat_keluar belum dibuat di Supabase! Harap jalankan script SQL Setup di menu Tabungan.');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    console.error('Error deleting surat_keluar:', error);
    throw error;
  }
}

// Subscribe to real-time changes on surat_masuk
export function subscribeSuratMasukRealtime(
  onInsert: (item: SuratMasuk) => void,
  onUpdate: (item: SuratMasuk) => void,
  onDelete: (noAgenda: string) => void
) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const channel = client
      .channel('realtime:surat_masuk')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'surat_masuk' },
        (payload: any) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const row = payload.new;
            onInsert({
              noAgenda: row.no_agenda,
              noSurat: row.no_surat || '',
              tanggalSurat: row.tanggal_surat || '',
              tanggalDiterima: row.tanggal_diterima || '',
              pengirim: row.pengirim || '',
              perihal: row.perihal || '',
              disposisi: row.disposisi || '',
              status: row.status || '',
              arsipLink: row.arsip_link || ''
            });
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const row = payload.new;
            onUpdate({
              noAgenda: row.no_agenda,
              noSurat: row.no_surat || '',
              tanggalSurat: row.tanggal_surat || '',
              tanggalDiterima: row.tanggal_diterima || '',
              pengirim: row.pengirim || '',
              perihal: row.perihal || '',
              disposisi: row.disposisi || '',
              status: row.status || '',
              arsipLink: row.arsip_link || ''
            });
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const noAgenda = payload.old.no_agenda;
            if (noAgenda) {
              onDelete(noAgenda);
            }
          }
        }
      )
      .subscribe();

    return channel;
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener surat_masuk:', err);
    return null;
  }
}

// Subscribe to real-time changes on surat_keluar
export function subscribeSuratKeluarRealtime(
  onInsert: (item: SuratKeluar) => void,
  onUpdate: (item: SuratKeluar) => void,
  onDelete: (noAgenda: string) => void
) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const channel = client
      .channel('realtime:surat_keluar')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'surat_keluar' },
        (payload: any) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const row = payload.new;
            onInsert({
              noAgenda: row.no_agenda,
              noSurat: row.no_surat || '',
              tanggalSurat: row.tanggal_surat || '',
              tanggalDikirim: row.tanggal_dikirim || '',
              penerima: row.penerima || '',
              perihal: row.perihal || '',
              pembuat: row.pembuat || '',
              status: row.status || '',
              arsipLink: row.arsip_link || ''
            });
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const row = payload.new;
            onUpdate({
              noAgenda: row.no_agenda,
              noSurat: row.no_surat || '',
              tanggalSurat: row.tanggal_surat || '',
              tanggalDikirim: row.tanggal_dikirim || '',
              penerima: row.penerima || '',
              perihal: row.perihal || '',
              pembuat: row.pembuat || '',
              status: row.status || '',
              arsipLink: row.arsip_link || ''
            });
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const noAgenda = payload.old.no_agenda;
            if (noAgenda) {
              onDelete(noAgenda);
            }
          }
        }
      )
      .subscribe();

    return channel;
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener surat_keluar:', err);
    return null;
  }
}

// ==============================================================================
// REALTIME SUBSCRIPTIONS: SISWA, GURU, MUTASI SISWA
// ==============================================================================

/**
 * Subscribe to real-time changes on public.siswa (INSERT, UPDATE, DELETE)
 */
export function subscribeSiswaRealtime(
  onInsert: (item: Siswa) => void,
  onUpdate: (item: Siswa) => void,
  onDelete: (nisn: string) => void
) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const channel = client
      .channel('realtime:siswa')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'siswa' },
        (payload: any) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            onInsert(mapSupabaseRowToSiswa(payload.new));
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            onUpdate(mapSupabaseRowToSiswa(payload.new));
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const nisn = payload.old.nisn;
            if (nisn) {
              onDelete(String(nisn).trim());
            }
          }
        }
      )
      .subscribe();

    return channel;
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener siswa:', err);
    return null;
  }
}

/**
 * Subscribe to real-time changes on public.guru (INSERT, UPDATE, DELETE)
 */
export function subscribeGuruRealtime(
  onInsert: (item: Guru) => void,
  onUpdate: (item: Guru) => void,
  onDelete: (nipOrNuptk: string) => void
) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const channel = client
      .channel('realtime:guru')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'guru' },
        (payload: any) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            onInsert(mapSupabaseRowToGuru(payload.new));
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            onUpdate(mapSupabaseRowToGuru(payload.new));
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const nip = payload.old.nip || payload.old.nuptk;
            if (nip) {
              onDelete(String(nip).trim());
            }
          }
        }
      )
      .subscribe();

    return channel;
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener guru:', err);
    return null;
  }
}

/**
 * Subscribe to real-time changes on public.mutasi_siswa (INSERT, UPDATE, DELETE)
 */
export function subscribeMutasiSiswaRealtime(
  onInsert: (item: MutasiSiswa) => void,
  onUpdate: (item: MutasiSiswa) => void,
  onDelete: (id: string) => void
) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const channel = client
      .channel('realtime:mutasi_siswa')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'mutasi_siswa' },
        (payload: any) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            onInsert(mapSupabaseRowToMutasi(payload.new));
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            onUpdate(mapSupabaseRowToMutasi(payload.new));
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const id = payload.old.id;
            if (id) {
              onDelete(String(id).trim());
            }
          }
        }
      )
      .subscribe();

    return channel;
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener mutasi_siswa:', err);
    return null;
  }
}

// ==========================================
// HARI LIBUR SUPABASE & LOCAL STORAGE ENGINE
// ==========================================

export const SQL_HARI_LIBUR_TABLE_EDITOR = `-- ========================================================
-- SCRIPT TABLE EDITOR SUPABASE: TABEL HARI LIBUR
-- Format ID: ZAN_XXXX (4 Digit Unik, Contoh: ZAN_1024)
-- Default NPSN: 20530923
-- ========================================================

-- 1. Buat Tabel Hari Libur
CREATE TABLE IF NOT EXISTS public.hari_libur (
    id TEXT PRIMARY KEY, -- Format ZAN_XXXX (4 digit angka unik)
    nama TEXT NOT NULL,
    tanggal DATE NOT NULL,
    npsn TEXT NOT NULL DEFAULT '20530923',
    keterangan TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Nonaktifkan Row Level Security (RLS) agar dapat diakses aplikasi
ALTER TABLE public.hari_libur DISABLE ROW LEVEL SECURITY;

-- 3. Buat Index untuk performa query cepat
CREATE INDEX IF NOT EXISTS idx_hari_libur_tanggal ON public.hari_libur(tanggal);
CREATE INDEX IF NOT EXISTS idx_hari_libur_npsn ON public.hari_libur(npsn);

-- 4. Contoh Data Awal (Opsional)
INSERT INTO public.hari_libur (id, nama, tanggal, npsn, keterangan)
VALUES 
    ('ZAN_1001', 'Tahun Baru Masehi', '2026-01-01', '20530923', 'Libur Nasional'),
    ('ZAN_1002', 'Hari Raya Idul Fitri 1447 H', '2026-03-20', '20530923', 'Libur Hari Raya'),
    ('ZAN_1003', 'Hari Kemerdekaan RI Ke-81', '2026-08-17', '20530923', 'Libur Nasional')
ON CONFLICT (id) DO NOTHING;
`;

const LOCAL_HARI_LIBUR_KEY = 'edumaster_hari_libur_data';

// Helper to generate 4-digit unique ID format: ZAN_XXXX
export function generateZanId(existingList: HariLibur[] = []): string {
  const existingIds = new Set(existingList.map(h => h.id));
  let attempts = 0;
  while (attempts < 1000) {
    // Generate 4-digit random number between 1000 and 9999
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const candidateId = `ZAN_${randomNum}`;
    if (!existingIds.has(candidateId)) {
      return candidateId;
    }
    attempts++;
  }
  // Fallback sequential
  return `ZAN_${String(existingList.length + 1).padStart(4, '0')}`;
}

// Local cache getter
export function getLocalHariLibur(): HariLibur[] {
  try {
    const raw = localStorage.getItem(LOCAL_HARI_LIBUR_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (err) {
    console.warn('Gagal membaca cache lokal hari libur:', err);
    return [];
  }
}

// Local cache setter
export function saveLocalHariLibur(list: HariLibur[]): void {
  try {
    localStorage.setItem(LOCAL_HARI_LIBUR_KEY, JSON.stringify(list));
  } catch (err) {
    console.warn('Gagal menyimpan cache lokal hari libur:', err);
  }
}

// Fetch all holidays from Supabase (with fallback to local storage)
export async function fetchHariLiburFromSupabase(): Promise<HariLibur[]> {
  const client = getSupabaseClient();
  if (!client) {
    return getLocalHariLibur();
  }

  try {
    const { data, error } = await client
      .from('hari_libur')
      .select('*')
      .order('tanggal', { ascending: true });

    if (error) {
      if (error.code === '42P01' || error.message?.includes('relation') || error.message?.includes('does not exist')) {
        console.warn('Tabel hari_libur belum ada di Supabase, beralih ke cache lokal.');
        return getLocalHariLibur();
      }
      console.error('Error fetching hari_libur from Supabase:', error);
      return getLocalHariLibur();
    }

    const holidays: HariLibur[] = (data || []).map(row => ({
      id: row.id,
      nama: row.nama,
      tanggal: row.tanggal,
      npsn: row.npsn || '20530923',
      keterangan: row.keterangan || '',
      createdAt: row.created_at || ''
    }));

    // Update local cache
    saveLocalHariLibur(holidays);
    return holidays;
  } catch (err) {
    console.error('Gagal mengambil hari libur dari Supabase:', err);
    return getLocalHariLibur();
  }
}

// Upsert single holiday to Supabase & Local Cache
export async function upsertHariLiburToSupabase(holiday: HariLibur): Promise<void> {
  // Always update local cache first
  const currentList = getLocalHariLibur();
  const existingIdx = currentList.findIndex(h => h.id === holiday.id);
  if (existingIdx >= 0) {
    currentList[existingIdx] = holiday;
  } else {
    currentList.push(holiday);
  }
  saveLocalHariLibur(currentList);

  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('hari_libur')
    .upsert({
      id: holiday.id,
      nama: holiday.nama,
      tanggal: holiday.tanggal,
      npsn: holiday.npsn || '20530923',
      keterangan: holiday.keterangan || '',
      created_at: holiday.createdAt || new Date().toISOString()
    });

  if (error) {
    if (error.code === '42P01' || error.message?.includes('relation') || error.message?.includes('does not exist')) {
      const dbErr = new Error('Tabel hari_libur belum dibuat di Supabase! Harap jalankan script Table Editor SQL di panel Hari Libur.');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    console.error('Error upserting hari_libur to Supabase:', error);
    throw error;
  }
}

// Delete holiday from Supabase & Local Cache
export async function deleteHariLiburFromSupabase(id: string): Promise<void> {
  // Update local cache
  const currentList = getLocalHariLibur().filter(h => h.id !== id);
  saveLocalHariLibur(currentList);

  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('hari_libur')
    .delete()
    .eq('id', id);

  if (error) {
    if (error.code === '42P01' || error.message?.includes('relation') || error.message?.includes('does not exist')) {
      console.warn('Tabel hari_libur tidak ditemukan di Supabase saat menghapus.');
      return;
    }
    console.error('Error deleting hari_libur from Supabase:', error);
    throw error;
  }
}

// ==============================================================================
// MODUL SISWA SUPABASE (Mendukung 61 Kolom Dapodik & Metadata)
// ==============================================================================
export function mapSupabaseRowToSiswa(r: any): Siswa {
  const extra = r.data_lengkap || {};
  const rawNis = r.nis || extra.nis || '';
  const cleanNis = cleanExcelNis(rawNis);
  const rawNipd = r.nipd || r.nis || extra.nipd || '';
  const cleanNipd = cleanExcelNis(rawNipd);

  return {
    no: r.no ?? extra.no,
    nisn: r.nisn,
    nis: cleanNis,
    nipd: cleanNipd || cleanNis,
    nama: r.nama,
    jenisKelamin: (r.jenis_kelamin || extra.jenisKelamin || 'L') as 'L' | 'P',
    kelas: r.rombel_saat_ini || r.kelas || extra.kelas || '1',
    rombelSaatIni: r.rombel_saat_ini || r.kelas || extra.rombelSaatIni || '1',
    tempatLahir: r.tempat_lahir || extra.tempatLahir || '',
    tanggalLahir: r.tanggal_lahir || extra.tanggalLahir || '',
    nik: r.nik || extra.nik || '',
    agama: r.agama || extra.agama || '',
    alamat: r.alamat || extra.alamat || '',
    rt: cleanExcelNumericField(r.rt || extra.rt || ''),
    rw: cleanExcelNumericField(r.rw || extra.rw || ''),
    dusun: r.dusun || extra.dusun || '',
    kelurahan: r.kelurahan || extra.kelurahan || '',
    kecamatan: r.kecamatan || extra.kecamatan || '',
    kodePos: cleanExcelNumericField(r.kode_pos || extra.kodePos || ''),
    jenisTinggal: r.jenis_tinggal || extra.jenisTinggal || '',
    alatTransportasi: r.alat_transportasi || extra.alatTransportasi || '',
    telepon: r.telepon || extra.telepon || '',
    hp: r.hp || extra.hp || '',
    email: r.email || extra.email || '',
    skhun: r.skhun || extra.skhun || '',
    penerimaKps: r.penerima_kps || extra.penerimaKps || '',
    noKps: r.no_kps || extra.noKps || '',
    namaAyah: r.nama_ayah || extra.namaAyah || '',
    tahunLahirAyah: cleanExcelYear(r.tahun_lahir_ayah || extra.tahunLahirAyah || ''),
    pendidikanAyah: r.pendidikan_ayah || extra.pendidikanAyah || '',
    pekerjaanAyah: r.pekerjaan_ayah || extra.pekerjaanAyah || '',
    penghasilanAyah: r.penghasilan_ayah || extra.penghasilanAyah || '',
    nikAyah: r.nik_ayah || extra.nikAyah || '',
    namaIbu: r.nama_ibu || extra.namaIbu || '',
    tahunLahirIbu: cleanExcelYear(r.tahun_lahir_ibu || extra.tahunLahirIbu || ''),
    pendidikanIbu: r.pendidikan_ibu || extra.pendidikanIbu || '',
    pekerjaanIbu: r.pekerjaan_ibu || extra.pekerjaanIbu || '',
    penghasilanIbu: r.penghasilan_ibu || extra.penghasilanIbu || '',
    nikIbu: r.nik_ibu || extra.nikIbu || '',
    wali: r.nama_wali || r.wali || extra.wali || '',
    namaWali: r.nama_wali || r.wali || extra.namaWali || '',
    tahunLahirWali: cleanExcelYear(r.tahun_lahir_wali || extra.tahunLahirWali || ''),
    pendidikanWali: r.pendidikan_wali || extra.pendidikanWali || '',
    pekerjaanWali: r.pekerjaan_wali || extra.pekerjaanWali || '',
    penghasilanWali: r.penghasilan_wali || extra.penghasilanWali || '',
    nikWali: r.nik_wali || extra.nikWali || '',
    noPesertaUn: r.no_peserta_un || extra.noPesertaUn || '',
    noSeriIjazah: r.no_seri_ijazah || extra.noSeriIjazah || '',
    penerimaKip: r.penerima_kip || extra.penerimaKip || '',
    nomorKip: r.nomor_kip || extra.nomorKip || '',
    namaDiKip: r.nama_di_kip || extra.namaDiKip || '',
    nomorKks: r.nomor_kks || extra.nomorKks || '',
    noRegistrasiAktaLahir: r.no_registrasi_akta_lahir || extra.noRegistrasiAktaLahir || '',
    bank: r.bank || extra.bank || '',
    nomorRekeningBank: r.nomor_rekening_bank || extra.nomorRekeningBank || '',
    rekeningAtasNama: r.rekening_atas_nama || extra.rekeningAtasNama || '',
    layakPip: r.layak_pip || extra.layakPip || '',
    alasanLayakPip: r.alasan_layak_pip || extra.alasanLayakPip || '',
    kebutuhanKhusus: r.kebutuhan_khusus || extra.kebutuhanKhusus || '',
    sekolahAsal: r.sekolah_asal || extra.sekolahAsal || '',
    anakKe: cleanExcelNumericField(r.anak_ke || extra.anakKe || ''),
    lintang: r.lintang || extra.lintang || '',
    bujur: r.bujur || extra.bujur || '',
    noKk: r.no_kk || extra.noKk || '',
    beratBadan: cleanExcelNumericField(r.berat_badan || extra.beratBadan || ''),
    tinggiBadan: cleanExcelNumericField(r.tinggi_badan || extra.tinggiBadan || ''),
    lingkarKepala: cleanExcelNumericField(r.lingkar_kepala || extra.lingkarKepala || ''),
    jmlSaudaraKandung: cleanExcelNumericField(r.jml_saudara_kandung || extra.jmlSaudaraKandung || ''),
    jarakRumahKm: cleanExcelNumericField(r.jarak_rumah_km || extra.jarakRumahKm || ''),
    rawRow: extra.rawRow || r.raw_row,
  };
}

export async function fetchSiswaFromSupabase(): Promise<Siswa[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from('siswa')
    .select('*')
    .order('kelas', { ascending: true })
    .order('nama', { ascending: true });

  if (error) {
    if (error.code === '42P01') {
      const dbErr = new Error('Tabel siswa belum dibuat di Supabase.');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    throw error;
  }

  return (data || []).map(mapSupabaseRowToSiswa);
}

function buildSupabaseSiswaPayload(siswa: Siswa, includeAdvanced = true): Record<string, any> {
  const cleanNis = cleanExcelNis(siswa.nipd || siswa.nis || '');
  const base: Record<string, any> = {
    nisn: siswa.nisn,
    nis: cleanNis,
    nama: siswa.nama,
    jenis_kelamin: siswa.jenisKelamin || 'L',
    kelas: siswa.rombelSaatIni || siswa.kelas || '1',
    tempat_lahir: siswa.tempatLahir || '',
    tanggal_lahir: siswa.tanggalLahir || '',
    alamat: siswa.alamat || '',
    wali: siswa.namaWali || siswa.wali || siswa.namaAyah || siswa.namaIbu || ''
  };

  if (includeAdvanced) {
    base.nik = siswa.nik || '';
    base.agama = siswa.agama || '';
    base.rt = cleanExcelNumericField(siswa.rt || '');
    base.rw = cleanExcelNumericField(siswa.rw || '');
    base.dusun = siswa.dusun || '';
    base.kelurahan = siswa.kelurahan || '';
    base.kecamatan = siswa.kecamatan || '';
    base.kode_pos = cleanExcelNumericField(siswa.kodePos || '');
    base.jenis_tinggal = siswa.jenisTinggal || '';
    base.alat_transportasi = siswa.alatTransportasi || '';
    base.telepon = siswa.telepon || '';
    base.hp = siswa.hp || '';
    base.email = siswa.email || '';
    base.skhun = siswa.skhun || '';
    base.penerima_kps = siswa.penerimaKps || '';
    base.no_kps = siswa.noKps || '';
    base.nama_ayah = siswa.namaAyah || '';
    base.tahun_lahir_ayah = cleanExcelYear(siswa.tahunLahirAyah || '');
    base.pendidikan_ayah = siswa.pendidikanAyah || '';
    base.pekerjaan_ayah = siswa.pekerjaanAyah || '';
    base.penghasilan_ayah = siswa.penghasilanAyah || '';
    base.nik_ayah = siswa.nikAyah || '';
    base.nama_ibu = siswa.namaIbu || '';
    base.tahun_lahir_ibu = cleanExcelYear(siswa.tahunLahirIbu || '');
    base.pendidikan_ibu = siswa.pendidikanIbu || '';
    base.pekerjaan_ibu = siswa.pekerjaanIbu || '';
    base.penghasilan_ibu = siswa.penghasilanIbu || '';
    base.nik_ibu = siswa.nikIbu || '';
    base.nama_wali = siswa.namaWali || siswa.wali || '';
    base.tahun_lahir_wali = cleanExcelYear(siswa.tahunLahirWali || '');
    base.pendidikan_wali = siswa.pendidikanWali || '';
    base.pekerjaan_wali = siswa.pekerjaanWali || '';
    base.penghasilan_wali = siswa.penghasilanWali || '';
    base.nik_wali = siswa.nikWali || '';
    base.rombel_saat_ini = siswa.rombelSaatIni || siswa.kelas || '1';
    base.no_peserta_un = siswa.noPesertaUn || '';
    base.no_seri_ijazah = siswa.noSeriIjazah || '';
    base.penerima_kip = siswa.penerimaKip || '';
    base.nomor_kip = siswa.nomorKip || '';
    base.nama_di_kip = siswa.namaDiKip || '';
    base.nomor_kks = siswa.nomorKks || '';
    base.no_registrasi_akta_lahir = siswa.noRegistrasiAktaLahir || '';
    base.bank = siswa.bank || '';
    base.nomor_rekening_bank = siswa.nomorRekeningBank || '';
    base.rekening_atas_nama = siswa.rekeningAtasNama || '';
    base.layak_pip = siswa.layakPip || '';
    base.alasan_layak_pip = siswa.alasanLayakPip || '';
    base.kebutuhan_khusus = siswa.kebutuhanKhusus || '';
    base.sekolah_asal = siswa.sekolahAsal || '';
    base.anak_ke = cleanExcelNumericField(siswa.anakKe || '');
    base.lintang = siswa.lintang || '';
    base.bujur = siswa.bujur || '';
    base.no_kk = siswa.noKk || '';
    base.berat_badan = cleanExcelNumericField(siswa.beratBadan || '');
    base.tinggi_badan = cleanExcelNumericField(siswa.tinggiBadan || '');
    base.lingkar_kepala = cleanExcelNumericField(siswa.lingkarKepala || '');
    base.jml_saudara_kandung = cleanExcelNumericField(siswa.jmlSaudaraKandung || '');
    base.jarak_rumah_km = cleanExcelNumericField(siswa.jarakRumahKm || '');
    base.data_lengkap = siswa;
  }

  return base;
}

export async function upsertSiswaToSupabase(siswa: Siswa): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  try {
    const fullPayload = buildSupabaseSiswaPayload(siswa, true);
    const { error } = await client.from('siswa').upsert(fullPayload, { onConflict: 'nisn' });
    if (error) throw error;
  } catch (err: any) {
    // Fallback to base columns if columns don't exist yet on remote table
    if (err?.code === '42703' || err?.message?.includes('column')) {
      const basicPayload = buildSupabaseSiswaPayload(siswa, false);
      const { error: fallbackErr } = await client.from('siswa').upsert(basicPayload, { onConflict: 'nisn' });
      if (fallbackErr) throw fallbackErr;
    } else {
      throw err;
    }
  }
}

export async function batchUpsertSiswaToSupabase(siswaList: Siswa[]): Promise<number> {
  const client = getSupabaseClient();
  if (!client || siswaList.length === 0) return 0;

  const chunkSize = 200;
  for (let i = 0; i < siswaList.length; i += chunkSize) {
    const chunk = siswaList.slice(i, i + chunkSize);
    try {
      const fullRows = chunk.map(s => buildSupabaseSiswaPayload(s, true));
      const { error } = await client.from('siswa').upsert(fullRows, { onConflict: 'nisn' });
      if (error) throw error;
    } catch (err: any) {
      if (err?.code === '42703' || err?.message?.includes('column')) {
        const basicRows = chunk.map(s => buildSupabaseSiswaPayload(s, false));
        const { error: fallbackErr } = await client.from('siswa').upsert(basicRows, { onConflict: 'nisn' });
        if (fallbackErr) throw fallbackErr;
      } else {
        throw err;
      }
    }
  }
  return siswaList.length;
}

export async function deleteSiswaFromSupabase(nisn: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !nisn) return;
  const { error } = await client.from('siswa').delete().eq('nisn', nisn);
  if (error) throw error;
}

// ==============================================================================
// MODUL GURU & PTK SUPABASE
// ==============================================================================

export const SQL_GURU_STATUS_COLUMNS = `-- ==============================================================================
-- SCRIPT UPDATE TABEL GURU DI SUPABASE: KOLOM STATUS KEAKTIFAN & MUTASI/PENSIUN
-- Jalankan query ini di: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================

-- 1. Tambahkan 6 kolom status keaktifan ke tabel guru yang sudah ada
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS status_keaktifan TEXT DEFAULT 'Aktif';
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS tanggal_status TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS alasan_status TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS sekolah_tujuan TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS keterangan_status TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS sk_status TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS gelar_depan TEXT;
ALTER TABLE public.guru ADD COLUMN IF NOT EXISTS gelar_belakang TEXT;

-- 2. Nonaktifkan Row Level Security (RLS) agar dapat diakses aplikasi
ALTER TABLE public.guru DISABLE ROW LEVEL SECURITY;
`;

const GURU_LIFECYCLE_STORAGE_KEY = 'edumaster_guru_lifecycle_status_v1';

export interface GuruLifecycleRecord {
  statusKeaktifan: string;
  tanggalStatus?: string;
  alasanStatus?: string;
  sekolahTujuan?: string;
  keteranganStatus?: string;
  skStatus?: string;
  gelarDepan?: string;
  gelarBelakang?: string;
  nik?: string;
  updatedAt: string;
}

export function getLocalGuruLifecycleMap(): Record<string, GuruLifecycleRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(GURU_LIFECYCLE_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function saveGuruLifecycleMapToLocal(map: Record<string, GuruLifecycleRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(GURU_LIFECYCLE_STORAGE_KEY, JSON.stringify(map));
  } catch (err) {
    console.warn('Gagal menyimpan lifecycle map lokal:', err);
  }
}

export function buildGuruLifecycleRecord(guru: Guru): GuruLifecycleRecord {
  return {
    statusKeaktifan: guru.statusKeaktifan || 'Aktif',
    tanggalStatus: guru.tanggalStatus || '',
    alasanStatus: guru.alasanStatus || '',
    sekolahTujuan: guru.sekolahTujuan || '',
    keteranganStatus: guru.keteranganStatus || '',
    skStatus: guru.skStatus || '',
    gelarDepan: guru.gelarDepan || '',
    gelarBelakang: guru.gelarBelakang || '',
    nik: guru.nik || '',
    updatedAt: new Date().toISOString()
  };
}

export function mergeGuruLifecycleEntries(
  baseMap: Record<string, GuruLifecycleRecord>,
  guruList: Guru[]
): Record<string, GuruLifecycleRecord> {
  const map: Record<string, GuruLifecycleRecord> = { ...baseMap };
  for (const guru of guruList) {
    const record = buildGuruLifecycleRecord(guru);
    if (guru.nip && guru.nip !== '-') {
      map[`nip_${guru.nip.trim()}`] = record;
    }
    if (guru.nuptk && guru.nuptk !== '-') {
      map[`nuptk_${guru.nuptk.trim()}`] = record;
    }
    if (guru.nik && guru.nik !== '-') {
      map[`nik_${guru.nik.trim()}`] = record;
    }
    if (guru.nama) {
      map[`nama_${guru.nama.trim().toLowerCase()}`] = record;
    }
  }
  return map;
}

export function saveGuruLifecycleRecord(guru: Guru): Record<string, GuruLifecycleRecord> {
  const nextMap = mergeGuruLifecycleEntries(getLocalGuruLifecycleMap(), [guru]);
  saveGuruLifecycleMapToLocal(nextMap);
  return nextMap;
}

export function buildGuruPayloadTiers(guru: Guru) {
  const basic = {
    nip: guru.nip,
    nama: guru.nama,
    jenis_kelamin: guru.jenisKelamin || 'L',
    jenis_ptk: guru.jenisPtk || '',
    golongan: guru.golongan || '',
    telepon: guru.telepon || '',
    status: guru.status || '',
    tempat_lahir: guru.tempatLahir || '',
    tanggal_lahir: guru.tanggalLahir || '',
    nuptk: guru.nuptk || '',
    tugas_tambahan: guru.tugasTambahan || ''
  };

  const withLifecycle = {
    ...basic,
    status_keaktifan: guru.statusKeaktifan || 'Aktif',
    tanggal_status: guru.tanggalStatus || '',
    alasan_status: guru.alasanStatus || '',
    sekolah_tujuan: guru.sekolahTujuan || '',
    keterangan_status: guru.keteranganStatus || '',
    sk_status: guru.skStatus || ''
  };

  const full = {
    ...withLifecycle,
    gelar_depan: guru.gelarDepan || '',
    gelar_belakang: guru.gelarBelakang || ''
  };

  return { full, withLifecycle, basic };
}

export function mapSupabaseRowToGuru(
  r: any,
  overrideLifecycleMap?: Record<string, GuruLifecycleRecord>
): Guru {
  const lifecycleMap = overrideLifecycleMap || getLocalGuruLifecycleMap();
  const keyNip = r.nip && r.nip !== '-' ? `nip_${String(r.nip).trim()}` : '';
  const keyNuptk = r.nuptk && r.nuptk !== '-' ? `nuptk_${String(r.nuptk).trim()}` : '';
  const keyNik = r.nik && r.nik !== '-' ? `nik_${String(r.nik).trim()}` : '';
  const keyNama = r.nama ? `nama_${String(r.nama).trim().toLowerCase()}` : '';

  const localRecord = (keyNip && lifecycleMap[keyNip]) || 
                      (keyNuptk && lifecycleMap[keyNuptk]) || 
                      (keyNik && lifecycleMap[keyNik]) ||
                      (keyNama && lifecycleMap[keyNama]);

  // Check if remote has explicit column value
  const hasRemoteStatus = r.status_keaktifan !== undefined && r.status_keaktifan !== null && r.status_keaktifan !== '';
  const statusKeaktifan = hasRemoteStatus 
    ? r.status_keaktifan 
    : (localRecord?.statusKeaktifan || 'Aktif');

  const tanggalStatus = hasRemoteStatus 
    ? (r.tanggal_status || '') 
    : (localRecord?.tanggalStatus || '');

  const alasanStatus = hasRemoteStatus 
    ? (r.alasan_status || '') 
    : (localRecord?.alasanStatus || '');

  const sekolahTujuan = hasRemoteStatus 
    ? (r.sekolah_tujuan || '') 
    : (localRecord?.sekolahTujuan || '');

  const keteranganStatus = hasRemoteStatus 
    ? (r.keterangan_status || '') 
    : (localRecord?.keteranganStatus || '');

  const skStatus = hasRemoteStatus 
    ? (r.sk_status || '') 
    : (localRecord?.skStatus || '');

  const hasRemoteGelarDepan = Object.prototype.hasOwnProperty.call(r, 'gelar_depan') && r.gelar_depan !== undefined && r.gelar_depan !== null;
  const hasRemoteGelarBelakang = Object.prototype.hasOwnProperty.call(r, 'gelar_belakang') && r.gelar_belakang !== undefined && r.gelar_belakang !== null;
  const gelarDepan = hasRemoteGelarDepan ? String(r.gelar_depan) : (localRecord?.gelarDepan || '');
  const gelarBelakang = hasRemoteGelarBelakang ? String(r.gelar_belakang) : (localRecord?.gelarBelakang || '');
  const nik = (r.nik && String(r.nik).trim()) || localRecord?.nik || '';

  return {
    nip: r.nip,
    nama: r.nama,
    gelarDepan,
    gelarBelakang,
    nik,
    jenisKelamin: (r.jenis_kelamin || 'L') as 'L' | 'P',
    jenisPtk: r.jenis_ptk || '',
    golongan: r.golongan || '',
    telepon: r.telepon || '',
    status: r.status || '',
    tempatLahir: r.tempat_lahir || '',
    tanggalLahir: r.tanggal_lahir || '',
    nuptk: r.nuptk || '',
    tugasTambahan: r.tugas_tambahan || '',
    statusKeaktifan,
    tanggalStatus,
    alasanStatus,
    sekolahTujuan,
    keteranganStatus,
    skStatus
  };
}

export async function fetchGuruFromSupabase(): Promise<Guru[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const [{ data, error }, remoteExtras] = await Promise.all([
    client.from('guru').select('*').order('nama', { ascending: true }),
    fetchAppSettingFromSupabase<Record<string, GuruLifecycleRecord>>('guru_lifecycle_map').catch(() => null),
  ]);

  if (error) {
    if (error.code === '42P01') {
      const dbErr = new Error('Tabel guru belum dibuat di Supabase.');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    throw error;
  }

  const mergedLifecycleMap = {
    ...getLocalGuruLifecycleMap(),
    ...(remoteExtras && typeof remoteExtras === 'object' ? remoteExtras : {}),
  };
  if (Object.keys(mergedLifecycleMap).length > 0) {
    saveGuruLifecycleMapToLocal(mergedLifecycleMap);
  }

  return (data || []).map((row) => mapSupabaseRowToGuru(row, mergedLifecycleMap));
}

function isMissingColumnError(error: any): boolean {
  return Boolean(
    error &&
    (error.code === '42703' ||
      error.code === 'PGRST204' ||
      error.message?.includes('status_keaktifan') ||
      error.message?.includes('gelar_') ||
      error.message?.includes('column'))
  );
}

export async function upsertGuruToSupabase(guru: Guru): Promise<void> {
  // Always persist lifecycle status & gelar locally first so it can never be lost
  const nextLifecycleMap = saveGuruLifecycleRecord(guru);

  const client = getSupabaseClient();
  if (!client) return;

  const { full, withLifecycle, basic } = buildGuruPayloadTiers(guru);

  let { error } = await client.from('guru').upsert(full, { onConflict: 'nip' });

  if (error && isMissingColumnError(error)) {
    // Tier 2: Keep status_keaktifan..sk_status columns (already in live DB), strip only gelar_depan/gelar_belakang
    const tier2 = await client.from('guru').upsert(withLifecycle, { onConflict: 'nip' });
    error = tier2.error;
  }

  if (error && isMissingColumnError(error)) {
    // Tier 3: Minimal legacy schema fallback
    console.warn('Tabel guru di Supabase memakai skema minimal. Status/gelar tetap diamankan di cloud app_settings & lokal.', error.message);
    const tier3 = await client.from('guru').upsert(basic, { onConflict: 'nip' });
    error = tier3.error;
  }

  if (error) throw error;

  // Mirror gelar & lifecycle extras to Cloud app_settings so all devices share them even before ALTER TABLE
  upsertAppSettingToSupabase('guru_lifecycle_map', nextLifecycleMap).catch((e) =>
    console.warn('Gagal mirror guru_lifecycle_map ke app_settings:', e)
  );
}

export async function batchUpsertGuruToSupabase(guruList: Guru[]): Promise<number> {
  const client = getSupabaseClient();
  if (!client || guruList.length === 0) return 0;

  // Persist lifecycle & gelar locally first
  const nextLifecycleMap = mergeGuruLifecycleEntries(getLocalGuruLifecycleMap(), guruList);
  saveGuruLifecycleMapToLocal(nextLifecycleMap);

  const tiers = guruList.map(buildGuruPayloadTiers);
  const fullRows = tiers.map((t) => t.full);
  const lifecycleRows = tiers.map((t) => t.withLifecycle);
  const basicRows = tiers.map((t) => t.basic);

  const chunkSize = 200;
  for (let i = 0; i < fullRows.length; i += chunkSize) {
    const end = i + chunkSize;
    let { error } = await client.from('guru').upsert(fullRows.slice(i, end), { onConflict: 'nip' });

    if (error && isMissingColumnError(error)) {
      const tier2 = await client.from('guru').upsert(lifecycleRows.slice(i, end), { onConflict: 'nip' });
      error = tier2.error;
    }

    if (error && isMissingColumnError(error)) {
      const tier3 = await client.from('guru').upsert(basicRows.slice(i, end), { onConflict: 'nip' });
      error = tier3.error;
    }

    if (error) throw error;
  }

  // Mirror gelar & lifecycle extras to Cloud app_settings
  upsertAppSettingToSupabase('guru_lifecycle_map', nextLifecycleMap).catch((e) =>
    console.warn('Gagal mirror batch guru_lifecycle_map ke app_settings:', e)
  );

  return fullRows.length;
}

export async function deleteGuruFromSupabase(identifier: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !identifier) return;
  const { error } = await client.from('guru').delete().or(`nip.eq.${identifier},nuptk.eq.${identifier}`);
  if (error) throw error;
}

// ==============================================================================
// MODUL KEHADIRAN / PRESENSI SUPABASE (12 KOLOM)
// ==============================================================================
export async function fetchKehadiranFromSupabase(filterTanggal?: string): Promise<Kehadiran[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  let query = client.from('kehadiran').select('*').order('waktu_timestamp', { ascending: false });
  if (filterTanggal) {
    query = query.eq('tanggal', filterTanggal);
  }

  const { data, error } = await query;
  if (error) {
    if (error.code === '42P01') {
      const dbErr = new Error('Tabel kehadiran belum dibuat di Supabase.');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    throw error;
  }

  return (data || []).map(r => ({
    id: r.id_log,
    idLog: r.id_log,
    npsn: r.npsn || '20530923',
    nisn: r.uid_nisn,
    uidNisn: r.uid_nisn,
    nama: r.nama,
    kelas: r.kelas || '-',
    waktuTimestamp: r.waktu_timestamp,
    timestampMs: Number(r.waktu_timestamp),
    tanggal: r.tanggal,
    bulan: r.bulan,
    waktuAbsen: r.waktu_timestamp ? new Date(Number(r.waktu_timestamp)).toLocaleTimeString('id-ID') : '',
    tipe: r.tipe as 'MASUK' | 'PULANG',
    status: r.status,
    sesi: r.sesi,
    sesiLokasi: r.sesi,
    iddevice: r.iddevice,
    idDevice: r.iddevice,
    createdAt: r.created_at
  }));
}

export async function upsertKehadiranToSupabase(record: Kehadiran): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const epochMs = record.waktuTimestamp || record.timestampMs || Date.now();
  const tanggal = record.tanggal || new Date().toISOString().split('T')[0];
  const bulan = record.bulan || tanggal.substring(0, 7);

  const { error } = await client.from('kehadiran').upsert({
    id_log: record.idLog || record.id || `LOG-${epochMs}`,
    npsn: record.npsn || '20530923',
    uid_nisn: record.uidNisn || record.nisn || '',
    nama: record.nama,
    kelas: record.kelas || '-',
    waktu_timestamp: Number(epochMs),
    tanggal: tanggal,
    bulan: bulan,
    tipe: record.tipe || 'MASUK',
    status: record.status || 'Hadir',
    sesi: record.sesi || record.sesiLokasi || 'Pagi',
    iddevice: record.iddevice || record.idDevice || 'WEB_APP',
    created_at: new Date().toISOString()
  }, { onConflict: 'id_log' });

  if (error) throw error;
}

export async function batchUpsertKehadiranToSupabase(records: Kehadiran[]): Promise<number> {
  const client = getSupabaseClient();
  if (!client || records.length === 0) return 0;

  const formattedRows = records.map((r, idx) => {
    const epochMs = r.waktuTimestamp || r.timestampMs || (Date.now() + idx);
    const tanggal = r.tanggal || new Date().toISOString().split('T')[0];
    const bulan = r.bulan || tanggal.substring(0, 7);

    return {
      id_log: r.idLog || r.id || `LOG-${epochMs}`,
      npsn: r.npsn || '20530923',
      uid_nisn: r.uidNisn || r.nisn || '',
      nama: r.nama || '-',
      kelas: r.kelas || '-',
      waktu_timestamp: Number(epochMs),
      tanggal: tanggal,
      bulan: bulan,
      tipe: r.tipe || 'MASUK',
      status: r.status || 'Hadir',
      sesi: r.sesi || r.sesiLokasi || 'Pagi',
      iddevice: r.iddevice || r.idDevice || 'WEB_APP',
      created_at: new Date().toISOString()
    };
  });

  const chunkSize = 200;
  for (let i = 0; i < formattedRows.length; i += chunkSize) {
    const chunk = formattedRows.slice(i, i + chunkSize);
    const { error } = await client.from('kehadiran').upsert(chunk, { onConflict: 'id_log' });
    if (error) throw error;
  }

  return formattedRows.length;
}

export async function deleteKehadiranFromSupabase(idLog: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !idLog) return;
  const { error } = await client.from('kehadiran').delete().eq('id_log', idLog);
  if (error) throw error;
}

// ==============================================================================
// MODUL MUTASI SISWA SUPABASE
// ==============================================================================
export function mapSupabaseRowToMutasi(r: any): MutasiSiswa {
  return {
    id: r.id,
    tipe: r.tipe,
    tanggalMutasi: r.tanggal_mutasi,
    nisn: r.nisn,
    nis: r.nis || '',
    namaSiswa: r.nama_siswa,
    jenisKelamin: (r.jenis_kelamin || 'L') as 'L' | 'P',
    kelas: r.kelas || '1',
    tempatLahir: r.tempat_lahir || '',
    tanggalLahir: r.tanggal_lahir || '',
    namaWali: r.nama_wali || '',
    alamat: r.alamat || '',
    sekolahAsal: r.sekolah_asal || '',
    npsnSekolahAsal: r.npsn_sekolah_asal || '',
    sekolahTujuan: r.sekolah_tujuan || '',
    npsnSekolahTujuan: r.npsn_sekolah_tujuan || '',
    noSurat: r.no_surat || '',
    alasan: r.alasan || '',
    status: r.status || 'Selesai',
    keterangan: r.keterangan || '',
    petugas: r.petugas || 'Admin',
    createdAt: r.created_at || ''
  };
}

export async function fetchMutasiSiswaFromSupabase(): Promise<MutasiSiswa[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from('mutasi_siswa')
    .select('*')
    .order('tanggal_mutasi', { ascending: false });

  if (error) {
    if (error.code === '42P01') {
      const dbErr = new Error('Tabel mutasi_siswa belum dibuat di Supabase.');
      (dbErr as any).code = 'TABLE_NOT_FOUND';
      throw dbErr;
    }
    throw error;
  }

  return (data || []).map(mapSupabaseRowToMutasi);
}

export async function upsertMutasiSiswaToSupabase(mutasi: MutasiSiswa): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client.from('mutasi_siswa').upsert({
    id: mutasi.id,
    tipe: mutasi.tipe,
    tanggal_mutasi: mutasi.tanggalMutasi,
    nisn: mutasi.nisn,
    nis: mutasi.nis || '',
    nama_siswa: mutasi.namaSiswa,
    jenis_kelamin: mutasi.jenisKelamin || 'L',
    kelas: mutasi.kelas || '1',
    tempat_lahir: mutasi.tempatLahir || '',
    tanggal_lahir: mutasi.tanggalLahir || '',
    nama_wali: mutasi.namaWali || '',
    alamat: mutasi.alamat || '',
    sekolah_asal: mutasi.sekolahAsal || '',
    npsn_sekolah_asal: mutasi.npsnSekolahAsal || '',
    sekolah_tujuan: mutasi.sekolahTujuan || '',
    npsn_sekolah_tujuan: mutasi.npsnSekolahTujuan || '',
    no_surat: mutasi.noSurat || '',
    alasan: mutasi.alasan || '',
    status: mutasi.status || 'Selesai',
    keterangan: mutasi.keterangan || '',
    petugas: mutasi.petugas || 'Admin',
    created_at: mutasi.createdAt || new Date().toISOString()
  }, { onConflict: 'id' });

  if (error) throw error;
}

export async function batchUpsertMutasiSiswaToSupabase(mutasiList: MutasiSiswa[]): Promise<number> {
  const client = getSupabaseClient();
  if (!client || mutasiList.length === 0) return 0;

  const rows = mutasiList.map(m => ({
    id: m.id,
    tipe: m.tipe,
    tanggal_mutasi: m.tanggalMutasi,
    nisn: m.nisn,
    nis: m.nis || '',
    nama_siswa: m.namaSiswa,
    jenis_kelamin: m.jenisKelamin || 'L',
    kelas: m.kelas || '1',
    tempat_lahir: m.tempatLahir || '',
    tanggal_lahir: m.tanggalLahir || '',
    nama_wali: m.namaWali || '',
    alamat: m.alamat || '',
    sekolah_asal: m.sekolahAsal || '',
    npsn_sekolah_asal: m.npsnSekolahAsal || '',
    sekolah_tujuan: m.sekolahTujuan || '',
    npsn_sekolah_tujuan: m.npsnSekolahTujuan || '',
    no_surat: m.noSurat || '',
    alasan: m.alasan || '',
    status: m.status || 'Selesai',
    keterangan: m.keterangan || '',
    petugas: m.petugas || 'Admin',
    created_at: m.createdAt || new Date().toISOString()
  }));

  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await client.from('mutasi_siswa').upsert(chunk, { onConflict: 'id' });
    if (error) throw error;
  }
  return rows.length;
}

export async function deleteMutasiSiswaFromSupabase(id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !id) return;
  const { error } = await client.from('mutasi_siswa').delete().eq('id', id);
  if (error) throw error;
}

// ==============================================================================
// ORKESTRATOR MIGRASI PENUH DATABASE KE SUPABASE
// ==============================================================================
export interface MigrationSummary {
  siswaCount: number;
  guruCount: number;
  mutasiCount: number;
  kehadiranCount: number;
  tabunganAccountCount: number;
  tabunganTxCount: number;
  tabunganGoalCount: number;
  suratMasukCount: number;
  suratKeluarCount: number;
  hariLiburCount: number;
  profilSekolahSynced: boolean;
  rombelCount: number;
  appUsersCount: number;
  configSynced: boolean;
  success: boolean;
  errors: string[];
}

export async function migrateFullDatabaseToSupabase(
  data: {
    siswaList?: Siswa[];
    guruList?: Guru[];
    mutasiList?: MutasiSiswa[];
    kehadiranList?: Kehadiran[];
    tabunganAccounts?: TabunganAccount[];
    tabunganTransactions?: TransaksiTabungan[];
    tabunganGoals?: TargetTabungan[];
    suratMasukList?: SuratMasuk[];
    suratKeluarList?: SuratKeluar[];
    hariLiburList?: HariLibur[];
    profilSekolah?: ProfilSekolah | null;
    rombelList?: RombelRingkas[];
    appUsers?: AppUser[];
    menuPermissions?: Record<string, string[]>;
    suratConfig?: SuratCloudConfig | null;
  },
  onProgress?: (step: number, total: number, message: string, detail?: string) => void
): Promise<MigrationSummary> {
  const summary: MigrationSummary = {
    siswaCount: 0,
    guruCount: 0,
    mutasiCount: 0,
    kehadiranCount: 0,
    tabunganAccountCount: 0,
    tabunganTxCount: 0,
    tabunganGoalCount: 0,
    suratMasukCount: 0,
    suratKeluarCount: 0,
    hariLiburCount: 0,
    profilSekolahSynced: false,
    rombelCount: 0,
    appUsersCount: 0,
    configSynced: false,
    success: true,
    errors: []
  };

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Klien Supabase belum terkonfigurasi. Periksa URL dan Anon Key.');
  }

  const totalSteps = 10;

  // STEP 1: SISWA
  try {
    onProgress?.(1, totalSteps, 'Memigrasikan Data Siswa (66 Kolom Dapodik) ke Supabase...', `Jumlah: ${data.siswaList?.length || 0}`);
    if (data.siswaList && data.siswaList.length > 0) {
      summary.siswaCount = await batchUpsertSiswaToSupabase(data.siswaList);
    } else {
      const { count } = await client.from('siswa').select('*', { count: 'exact', head: true });
      summary.siswaCount = count || 0;
    }
  } catch (err: any) {
    summary.errors.push(`Tabel Siswa: ${err?.message}`);
  }

  // STEP 2: GURU
  try {
    onProgress?.(2, totalSteps, 'Memigrasikan Data Guru & PTK + Status ke Supabase...', `Jumlah: ${data.guruList?.length || 0}`);
    if (data.guruList && data.guruList.length > 0) {
      summary.guruCount = await batchUpsertGuruToSupabase(data.guruList);
    } else {
      const { count } = await client.from('guru').select('*', { count: 'exact', head: true });
      summary.guruCount = count || 0;
    }
  } catch (err: any) {
    summary.errors.push(`Tabel Guru: ${err?.message}`);
  }

  // STEP 3: MUTASI SISWA
  try {
    onProgress?.(3, totalSteps, 'Memigrasikan Data Mutasi Siswa (Masuk & Keluar)...', `Jumlah: ${data.mutasiList?.length || 0}`);
    if (data.mutasiList && data.mutasiList.length > 0) {
      summary.mutasiCount = await batchUpsertMutasiSiswaToSupabase(data.mutasiList);
    } else {
      const { count } = await client.from('mutasi_siswa').select('*', { count: 'exact', head: true });
      summary.mutasiCount = count || 0;
    }
  } catch (err: any) {
    summary.errors.push(`Tabel Mutasi: ${err?.message}`);
  }

  // STEP 4: KEHADIRAN
  try {
    onProgress?.(4, totalSteps, 'Memigrasikan Log Kehadiran 12 Kolom ke Supabase...', `Jumlah: ${data.kehadiranList?.length || 0}`);
    if (data.kehadiranList && data.kehadiranList.length > 0) {
      summary.kehadiranCount = await batchUpsertKehadiranToSupabase(data.kehadiranList);
    } else {
      const { count } = await client.from('kehadiran').select('*', { count: 'exact', head: true });
      summary.kehadiranCount = count || 0;
    }
  } catch (err: any) {
    summary.errors.push(`Tabel Kehadiran: ${err?.message}`);
  }

  // STEP 5: TABUNGAN
  try {
    onProgress?.(5, totalSteps, 'Memigrasikan Tabungan (Akun, Transaksi, Target)...', '');
    const accs = data.tabunganAccounts || [];
    const txs = data.tabunganTransactions || [];
    const goals = data.tabunganGoals || [];

    if (accs.length > 0 || txs.length > 0 || goals.length > 0) {
      const res = await syncLocalDataToSupabase(accs, txs, goals);
      if (!res.success) throw new Error(res.message);
      summary.tabunganAccountCount = accs.length;
      summary.tabunganTxCount = txs.length;
      summary.tabunganGoalCount = goals.length;
    } else {
      const [remoteAccs, remoteTxs, remoteGoals] = await Promise.all([
        fetchAccountsFromSupabase().catch(() => []),
        fetchTransactionsFromSupabase().catch(() => []),
        fetchGoalsFromSupabase().catch(() => [])
      ]);
      summary.tabunganAccountCount = remoteAccs.length;
      summary.tabunganTxCount = remoteTxs.length;
      summary.tabunganGoalCount = remoteGoals.length;
    }
  } catch (err: any) {
    summary.errors.push(`Tabungan: ${err?.message}`);
  }

  // STEP 6: SURAT MASUK & KELUAR
  try {
    onProgress?.(6, totalSteps, 'Memigrasikan Arsip Persuratan (Surat Masuk & Keluar)...', '');
    if (data.suratMasukList && data.suratMasukList.length > 0) {
      const chunkSize = 200;
      for (let i = 0; i < data.suratMasukList.length; i += chunkSize) {
        const chunk = data.suratMasukList.slice(i, i + chunkSize).map(m => ({
          no_agenda: m.noAgenda,
          no_surat: m.noSurat,
          tanggal_surat: m.tanggalSurat,
          tanggal_diterima: m.tanggalDiterima,
          pengirim: m.pengirim,
          perihal: m.perihal,
          disposisi: m.disposisi,
          status: m.status,
          arsip_link: m.arsipLink
        }));
        const { error } = await client.from('surat_masuk').upsert(chunk, { onConflict: 'no_agenda' });
        if (error) throw error;
      }
      summary.suratMasukCount = data.suratMasukList.length;
    } else {
      const { count } = await client.from('surat_masuk').select('*', { count: 'exact', head: true });
      summary.suratMasukCount = count || 0;
    }

    if (data.suratKeluarList && data.suratKeluarList.length > 0) {
      const chunkSize = 200;
      for (let i = 0; i < data.suratKeluarList.length; i += chunkSize) {
        const chunk = data.suratKeluarList.slice(i, i + chunkSize).map(k => ({
          no_agenda: k.noAgenda,
          no_surat: k.noSurat,
          tanggal_surat: k.tanggalSurat,
          tanggal_dikirim: k.tanggalDikirim,
          penerima: k.penerima,
          perihal: k.perihal,
          pembuat: k.pembuat,
          status: k.status,
          arsip_link: k.arsipLink
        }));
        const { error } = await client.from('surat_keluar').upsert(chunk, { onConflict: 'no_agenda' });
        if (error) throw error;
      }
      summary.suratKeluarCount = data.suratKeluarList.length;
    } else {
      const { count } = await client.from('surat_keluar').select('*', { count: 'exact', head: true });
      summary.suratKeluarCount = count || 0;
    }
  } catch (err: any) {
    summary.errors.push(`Persuratan: ${err?.message}`);
  }

  // STEP 7: HARI LIBUR
  try {
    onProgress?.(7, totalSteps, 'Memigrasikan Hari Libur Nasional & Sekolah...', `Jumlah: ${data.hariLiburList?.length || 0}`);
    if (data.hariLiburList && data.hariLiburList.length > 0) {
      for (const h of data.hariLiburList) {
        await upsertHariLiburToSupabase(h);
      }
      summary.hariLiburCount = data.hariLiburList.length;
    } else {
      const remoteHolidays = await fetchHariLiburFromSupabase().catch(() => []);
      summary.hariLiburCount = remoteHolidays.length;
    }
  } catch (err: any) {
    summary.errors.push(`Hari Libur: ${err?.message}`);
  }

  // STEP 8: PROFIL SEKOLAH
  try {
    onProgress?.(8, totalSteps, 'Menyinkronkan Profil Sekolah & Sanitasi ke Cloud Supabase...', '');
    if (data.profilSekolah) {
      await upsertProfilSekolahToSupabase(data.profilSekolah);
      summary.profilSekolahSynced = true;
    } else {
      const existingProfile = await fetchProfilSekolahFromSupabase();
      summary.profilSekolahSynced = Boolean(existingProfile);
    }
  } catch (err: any) {
    summary.errors.push(`Profil Sekolah: ${err?.message}`);
  }

  // STEP 9: DAFTAR ROMBEL
  try {
    onProgress?.(9, totalSteps, 'Menyinkronkan Daftar Rombongan Belajar (Rombel) ke Cloud Supabase...', `Jumlah: ${data.rombelList?.length || 0}`);
    if (data.rombelList && data.rombelList.length > 0) {
      await upsertRombelListToSupabase(data.rombelList);
      summary.rombelCount = data.rombelList.length;
    } else {
      const remoteRombel = await fetchRombelFromSupabase().catch(() => []);
      summary.rombelCount = remoteRombel.length;
    }
  } catch (err: any) {
    summary.errors.push(`Daftar Rombel: ${err?.message}`);
  }

  // STEP 10: PENGGUNA, HAK AKSES & KONFIGURASI PERSURATAN
  try {
    onProgress?.(10, totalSteps, 'Menyinkronkan Pengguna, Hak Akses & Konfigurasi Agenda ke Cloud Supabase...', '');
    if (data.appUsers && data.appUsers.length > 0) {
      await upsertAppUsersToSupabase(data.appUsers);
      summary.appUsersCount = data.appUsers.length;
    } else {
      const remoteUsers = await fetchAppUsersFromSupabase().catch(() => []);
      summary.appUsersCount = remoteUsers.length;
    }
    if (data.menuPermissions) {
      await upsertMenuPermissionsToSupabase(data.menuPermissions);
    }
    if (data.suratConfig) {
      await upsertSuratConfigToSupabase(data.suratConfig);
    }
    summary.configSynced = true;
  } catch (err: any) {
    summary.errors.push(`Pengguna & Konfigurasi: ${err?.message}`);
  }

  summary.success = summary.errors.length === 0;
  return summary;
}

// ==============================================================================
// MODUL CLOUD SETTINGS BRIDGE (app_settings), PROFIL SEKOLAH, ROMBEL, USERS
// ==============================================================================
export interface SuratCloudConfig {
  masukPrefix: string;
  keluarPrefix: string;
  masukStartNum: number;
  keluarStartNum: number;
  updatedAt?: string;
}

export function isTableMissingError(error: any): boolean {
  if (!error) return false;
  return Boolean(
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    error.message?.includes('Could not find the table') ||
    error.message?.includes('does not exist')
  );
}

export async function fetchAppSettingFromSupabase<T = any>(key: string): Promise<T | null> {
  const client = getSupabaseClient();
  if (!client || !key) return null;

  const { data, error } = await client
    .from('app_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();

  if (error) {
    if (isTableMissingError(error)) return null;
    throw error;
  }

  return (data?.value as T) ?? null;
}

export async function upsertAppSettingToSupabase<T = any>(key: string, value: T): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !key) return;

  const { error } = await client
    .from('app_settings')
    .upsert({
      key,
      value,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'key' });

  if (error) throw error;
}

export async function fetchAllAppSettingsFromSupabase(): Promise<Record<string, any>> {
  const client = getSupabaseClient();
  if (!client) return {};

  const { data, error } = await client.from('app_settings').select('key, value');
  if (error) {
    if (isTableMissingError(error)) return {};
    throw error;
  }

  const out: Record<string, any> = {};
  for (const row of data || []) {
    if (row?.key) out[row.key] = row.value;
  }
  return out;
}

export function subscribeAppSettingsRealtime(
  onSettingChange: (key: string, value: any) => void
) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    return client
      .channel('realtime:app_settings')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings' },
        (payload: any) => {
          const row = payload.new;
          if (row?.key && row.value !== undefined) {
            onSettingChange(String(row.key), row.value);
          }
        }
      )
      .subscribe();
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener app_settings:', err);
    return null;
  }
}

// --- PROFIL SEKOLAH ---
export async function fetchProfilSekolahFromSupabase(): Promise<ProfilSekolah | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data, error } = await client
      .from('profil_sekolah')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data) {
      const payload = (data.data && typeof data.data === 'object') ? data.data : {};
      if (payload.namaSekolah) {
        return payload as ProfilSekolah;
      }
    }
    if (error && !isTableMissingError(error)) {
      console.warn('Gagal fetch tabel profil_sekolah, memeriksa app_settings:', error.message);
    }
  } catch (err) {
    console.warn('Fallback fetch profil_sekolah ke app_settings:', err);
  }

  const bridge = await fetchAppSettingFromSupabase<ProfilSekolah>('profil_sekolah');
  return bridge && bridge.namaSekolah ? bridge : null;
}

export async function upsertProfilSekolahToSupabase(profile: ProfilSekolah): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const nowIso = new Date().toISOString();
  const payloadWithTimestamp: ProfilSekolah = {
    ...profile,
    updatedAt: profile.updatedAt || nowIso,
  };

  // Selalu simpan ke cloud app_settings agar sinkron langsung tanpa menunggu DDL tabel baru
  await upsertAppSettingToSupabase('profil_sekolah', payloadWithTimestamp);

  // Jika tabel dedicated public.profil_sekolah sudah tersedia di Supabase, simpan juga ke sana
  const { error } = await client.from('profil_sekolah').upsert({
    id: payloadWithTimestamp.npsn || '20530923',
    npsn: payloadWithTimestamp.npsn || '20530923',
    nama_sekolah: payloadWithTimestamp.namaSekolah,
    data: payloadWithTimestamp,
    updated_at: nowIso,
  }, { onConflict: 'id' });

  if (error && !isTableMissingError(error)) {
    throw error;
  }
}

export function subscribeProfilSekolahRealtime(onChange: (profile: ProfilSekolah) => void) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    return client
      .channel('realtime:profil_sekolah')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profil_sekolah' },
        (payload: any) => {
          const row = payload.new;
          if (row?.data && row.data.namaSekolah) {
            onChange(row.data as ProfilSekolah);
          }
        }
      )
      .subscribe();
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener profil_sekolah:', err);
    return null;
  }
}

// --- DAFTAR ROMBEL ---
function mapSupabaseRowToRombel(r: any): RombelRingkas {
  return {
    id: String(r.id),
    nama: String(r.nama || ''),
    tingkat: String(r.tingkat || '-'),
    waliKelas: String(r.wali_kelas || '-'),
    kurikulum: String(r.kurikulum || '-'),
    ruang: String(r.ruang || '-'),
    jumlahAnggota: Number(r.jumlah_anggota || 0),
    sumber: (r.sumber || 'Manual') as RombelRingkas['sumber'],
  };
}

export async function fetchRombelFromSupabase(): Promise<RombelRingkas[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client
      .from('rombel')
      .select('*')
      .order('nama', { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      return data.map(mapSupabaseRowToRombel);
    }
    if (error && !isTableMissingError(error)) {
      console.warn('Gagal fetch tabel rombel, memeriksa app_settings:', error.message);
    }
  } catch (err) {
    console.warn('Fallback fetch rombel ke app_settings:', err);
  }

  const bridge = await fetchAppSettingFromSupabase<RombelRingkas[]>('rombel_list');
  return Array.isArray(bridge) ? bridge : [];
}

export async function upsertRombelListToSupabase(rombelList: RombelRingkas[]): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  // Selalu simpan daftar lengkap di cloud app_settings
  await upsertAppSettingToSupabase('rombel_list', rombelList);

  const nowIso = new Date().toISOString();
  const rows = rombelList.map((r) => ({
    id: r.id,
    nama: r.nama,
    tingkat: r.tingkat || '-',
    wali_kelas: r.waliKelas || '-',
    kurikulum: r.kurikulum || '-',
    ruang: r.ruang || '-',
    jumlah_anggota: Number(r.jumlahAnggota || 0),
    sumber: r.sumber || 'Manual',
    updated_at: nowIso,
  }));

  if (rows.length > 0) {
    const { error } = await client.from('rombel').upsert(rows, { onConflict: 'id' });
    if (error && !isTableMissingError(error)) {
      throw error;
    }
    if (!error) {
      // Remove stale rows in dedicated table if user deleted a rombel
      const { data: existingRows } = await client.from('rombel').select('id');
      if (Array.isArray(existingRows)) {
        const keepIds = new Set(rows.map((r) => r.id));
        const staleIds = existingRows.map((x: any) => x.id).filter((id: string) => !keepIds.has(id));
        if (staleIds.length > 0) {
          await client.from('rombel').delete().in('id', staleIds);
        }
      }
    }
  } else {
    const { error } = await client.from('rombel').delete().neq('id', '__never__');
    if (error && !isTableMissingError(error)) {
      throw error;
    }
  }
}

export function subscribeRombelRealtime(onReloadNeeded: () => void) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    return client
      .channel('realtime:rombel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rombel' },
        () => {
          onReloadNeeded();
        }
      )
      .subscribe();
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener rombel:', err);
    return null;
  }
}

// --- KONFIGURASI PERSURATAN, USERS & MENU PERMISSIONS ---
export async function fetchSuratConfigFromSupabase(): Promise<SuratCloudConfig | null> {
  return fetchAppSettingFromSupabase<SuratCloudConfig>('surat_config');
}

export async function upsertSuratConfigToSupabase(config: SuratCloudConfig): Promise<void> {
  await upsertAppSettingToSupabase('surat_config', {
    ...config,
    updatedAt: new Date().toISOString(),
  });
}

export async function fetchAppUsersFromSupabase(): Promise<AppUser[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client
      .from('app_users')
      .select('*')
      .order('name', { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      return data.map((r: any) => ({
        id: r.id || r.email,
        name: r.name,
        email: String(r.email || '').toLowerCase(),
        role: r.role,
        allowedMenus: Array.isArray(r.allowed_menus) ? r.allowed_menus : undefined,
        createdAt: r.created_at || new Date().toISOString(),
      }));
    }
    if (error && !isTableMissingError(error)) {
      console.warn('Gagal fetch tabel app_users, memeriksa app_settings:', error.message);
    }
  } catch (err) {
    console.warn('Fallback fetch app_users ke app_settings:', err);
  }

  const bridge = await fetchAppSettingFromSupabase<AppUser[]>('app_users');
  return Array.isArray(bridge) ? bridge : [];
}

export async function upsertAppUsersToSupabase(users: AppUser[]): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  await upsertAppSettingToSupabase('app_users', users);

  if (users.length === 0) return;

  const nowIso = new Date().toISOString();
  const rows = users
    .filter((u) => u?.email)
    .map((u) => ({
      email: u.email.trim().toLowerCase(),
      id: u.id || u.email.trim().toLowerCase(),
      name: u.name,
      role: u.role,
      allowed_menus: Array.isArray(u.allowedMenus) ? u.allowedMenus : null,
      created_at: u.createdAt || nowIso,
      updated_at: nowIso,
    }));

  const { error } = await client.from('app_users').upsert(rows, { onConflict: 'email' });
  if (error && !isTableMissingError(error)) {
    throw error;
  }
  if (!error) {
    const { data: existingRows } = await client.from('app_users').select('email');
    if (Array.isArray(existingRows)) {
      const keepEmails = new Set(rows.map((r) => r.email));
      const staleEmails = existingRows.map((x: any) => String(x.email).toLowerCase()).filter((em: string) => !keepEmails.has(em));
      if (staleEmails.length > 0) {
        await client.from('app_users').delete().in('email', staleEmails);
      }
    }
  }
}

export async function fetchMenuPermissionsFromSupabase(): Promise<Record<string, string[]> | null> {
  return fetchAppSettingFromSupabase<Record<string, string[]>>('menu_permissions');
}

export async function upsertMenuPermissionsToSupabase(permissions: Record<string, string[]>): Promise<void> {
  await upsertAppSettingToSupabase('menu_permissions', permissions);
}

// --- REALTIME: KEHADIRAN, HARI LIBUR, TABUNGAN ---
export function subscribeKehadiranRealtime(
  onInsertOrUpdate: (record: Kehadiran) => void,
  onDelete: (idLog: string) => void
) {
  const client = getSupabaseClient();
  if (!client) return null;

  const mapRow = (r: any): Kehadiran => ({
    id: r.id_log,
    idLog: r.id_log,
    npsn: r.npsn || '20530923',
    nisn: r.uid_nisn,
    uidNisn: r.uid_nisn,
    nama: r.nama,
    kelas: r.kelas || '-',
    waktuTimestamp: r.waktu_timestamp,
    timestampMs: Number(r.waktu_timestamp),
    tanggal: r.tanggal,
    bulan: r.bulan,
    waktuAbsen: r.waktu_timestamp ? new Date(Number(r.waktu_timestamp)).toLocaleTimeString('id-ID') : '',
    tipe: r.tipe as 'MASUK' | 'PULANG',
    status: r.status,
    sesi: r.sesi,
    sesiLokasi: r.sesi,
    iddevice: r.iddevice,
    idDevice: r.iddevice,
    createdAt: r.created_at
  });

  try {
    return client
      .channel('realtime:kehadiran')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'kehadiran' },
        (payload: any) => {
          if ((payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && payload.new) {
            onInsertOrUpdate(mapRow(payload.new));
          } else if (payload.eventType === 'DELETE' && payload.old?.id_log) {
            onDelete(String(payload.old.id_log));
          }
        }
      )
      .subscribe();
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener kehadiran:', err);
    return null;
  }
}

export function subscribeHariLiburRealtime(onReloadNeeded: () => void) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    return client
      .channel('realtime:hari_libur')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'hari_libur' },
        () => {
          onReloadNeeded();
        }
      )
      .subscribe();
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener hari_libur:', err);
    return null;
  }
}

export function subscribeTabunganRealtime(onReloadNeeded: () => void) {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    return client
      .channel('realtime:tabungan')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tabungan_accounts' }, () => onReloadNeeded())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tabungan_transactions' }, () => onReloadNeeded())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tabungan_goals' }, () => onReloadNeeded())
      .subscribe();
  } catch (err) {
    console.warn('Gagal mengaktifkan realtime listener tabungan:', err);
    return null;
  }
}

// --- AUDIT STATUS KONEKSI SEMUA TABEL CLOUD SUPABASE ---
export interface SupabaseTableHealth {
  name: string;
  label: string;
  exists: boolean;
  rowCount: number;
  cloudBridgeReady?: boolean;
  errorMessage?: string;
}

export async function auditAllSupabaseTables(): Promise<SupabaseTableHealth[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const defs: Array<{ name: string; label: string; bridgeKey?: string }> = [
    { name: 'siswa', label: 'Master Siswa' },
    { name: 'guru', label: 'Data Guru & PTK' },
    { name: 'kehadiran', label: 'Presensi / Kehadiran' },
    { name: 'mutasi_siswa', label: 'Mutasi Siswa' },
    { name: 'tabungan_accounts', label: 'Akun Tabungan' },
    { name: 'tabungan_transactions', label: 'Transaksi Tabungan' },
    { name: 'tabungan_goals', label: 'Target Impian' },
    { name: 'surat_masuk', label: 'Surat Masuk' },
    { name: 'surat_keluar', label: 'Surat Keluar' },
    { name: 'hari_libur', label: 'Hari Libur' },
    { name: 'audit_logs', label: 'Jejak Audit' },
    { name: 'app_settings', label: 'Pengaturan Cloud' },
    { name: 'profil_sekolah', label: 'Profil Sekolah', bridgeKey: 'profil_sekolah' },
    { name: 'rombel', label: 'Daftar Rombel', bridgeKey: 'rombel_list' },
    { name: 'app_users', label: 'Daftar Pengguna', bridgeKey: 'app_users' },
  ];

  const appSettingsAll = await fetchAllAppSettingsFromSupabase().catch(() => ({} as Record<string, any>));

  const results = await Promise.all(
    defs.map(async (d): Promise<SupabaseTableHealth> => {
      try {
        const { count, error } = await client
          .from(d.name)
          .select('*', { count: 'exact', head: true });

        if (error) {
          const missing = isTableMissingError(error);
          const hasBridge = Boolean(d.bridgeKey && appSettingsAll[d.bridgeKey] !== undefined);
          return {
            name: d.name,
            label: d.label,
            exists: false,
            rowCount: 0,
            cloudBridgeReady: hasBridge || Boolean(d.bridgeKey && appSettingsAll !== null),
            errorMessage: missing ? 'Tabel belum dibuat (tersinkron via app_settings)' : error.message,
          };
        }

        return {
          name: d.name,
          label: d.label,
          exists: true,
          rowCount: count || 0,
          cloudBridgeReady: true,
        };
      } catch (err: any) {
        return {
          name: d.name,
          label: d.label,
          exists: false,
          rowCount: 0,
          errorMessage: err?.message || 'Gagal memeriksa tabel',
        };
      }
    })
  );

  return results;
}

// ==============================================================================
// MODUL AUDIT LOG SUPABASE
// ==============================================================================
export type { AuditLog };

export async function fetchAuditLogsFromSupabase(): Promise<AuditLog[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client
      .from('audit_logs')
      .select('*')
      .order('timestamp', { ascending: false })
      .limit(100);

    if (error) {
      if (error.code === '42P01') return [];
      console.warn('Gagal fetch audit logs dari Supabase:', error);
      return [];
    }

    return (data || []).map((r: any) => ({
      id: r.id,
      timestamp: r.timestamp,
      userEmail: r.user_email,
      action: r.action,
      details: r.details,
      detail: r.details,
      ipAddress: r.ip_address,
    }));
  } catch {
    return [];
  }
}

export async function addAuditLogToSupabase(log: AuditLog): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  try {
    await client.from('audit_logs').insert({
      timestamp: log.timestamp || new Date().toISOString(),
      user_email: log.userEmail,
      action: log.action,
      details: log.details || log.detail || '',
      ip_address: log.ipAddress || '-',
    });
  } catch (err) {
    console.warn('Gagal menyimpan audit log ke Supabase:', err);
  }
}

export async function clearAuditLogsInSupabase(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  try {
    await client.from('audit_logs').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  } catch (err) {
    console.warn('Gagal membersihkan audit logs di Supabase:', err);
  }
}


