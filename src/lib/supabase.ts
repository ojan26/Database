import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { TabunganAccount, TransaksiTabungan, TargetTabungan, SuratMasuk, SuratKeluar, HariLibur } from '../types';

let supabaseInstance: SupabaseClient | null = null;

// Helper to check if Supabase is configured
export function isSupabaseConfigured(): boolean {
  const url = (import.meta as any).env?.VITE_SUPABASE_URL;
  const anonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY;
  return !!(url && url.trim() !== '' && anonKey && anonKey.trim() !== '');
}

// Lazy initialization of Supabase Client to prevent crashes when keys are not set
export function getSupabaseClient(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance;

  const url = (import.meta as any).env?.VITE_SUPABASE_URL;
  const anonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY;

  if (!url || url.trim() === '' || !anonKey || anonKey.trim() === '') {
    console.warn('Supabase URL atau Anon Key belum dikonfigurasi. Aplikasi akan menggunakan penyimpanan lokal (LocalStorage).');
    return null;
  }

  try {
    supabaseInstance = createClient(url, anonKey);
    return supabaseInstance;
  } catch (error) {
    console.error('Gagal menginisialisasi client Supabase:', error);
    return null;
  }
}

/**
 * SQL Schema script helper for reference
 * If the user wants to set up Supabase tables, they can run this in Supabase SQL Editor:
 * 
 * -- 1. Buat tabel akun tabungan
 * CREATE TABLE IF NOT EXISTS public.tabungan_accounts (
 *     nisn TEXT PRIMARY KEY,
 *     nama_siswa TEXT NOT NULL,
 *     kelas TEXT,
 *     saldo NUMERIC DEFAULT 0,
 *     total_setor NUMERIC DEFAULT 0,
 *     total_tarik NUMERIC DEFAULT 0,
 *     updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
 * );
 * 
 * -- 2. Buat tabel transaksi tabungan
 * CREATE TABLE IF NOT EXISTS public.tabungan_transactions (
 *     id TEXT PRIMARY KEY,
 *     nisn TEXT REFERENCES public.tabungan_accounts(nisn) ON DELETE CASCADE,
 *     nama_siswa TEXT NOT NULL,
 *     tipe TEXT NOT NULL CHECK (tipe IN ('setor', 'tarik')),
 *     jumlah NUMERIC NOT NULL,
 *     kategori TEXT NOT NULL,
 *     keterangan TEXT,
 *     tanggal TIMESTAMP WITH TIME ZONE NOT NULL,
 *     petugas TEXT NOT NULL
 * );
 * 
 * -- 3. Buat tabel target impian tabungan
 * CREATE TABLE IF NOT EXISTS public.tabungan_goals (
 *     id TEXT PRIMARY KEY,
 *     nisn TEXT REFERENCES public.tabungan_accounts(nisn) ON DELETE CASCADE,
 *     nama_target TEXT NOT NULL,
 *     nominal_target NUMERIC NOT NULL,
 *     nominal_terkumpul NUMERIC DEFAULT 0,
 *     tenggat_waktu TEXT,
 *     status TEXT NOT NULL CHECK (status IN ('aktif', 'tercapai')),
 *     created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
 * );
 * 
 * -- 4. Buat tabel surat masuk
 * CREATE TABLE IF NOT EXISTS public.surat_masuk (
 *     no_agenda TEXT PRIMARY KEY,
 *     no_surat TEXT,
 *     tanggal_surat TEXT,
 *     tanggal_diterima TEXT,
 *     pengirim TEXT,
 *     perihal TEXT,
 *     disposisi TEXT,
 *     status TEXT,
 *     arsip_link TEXT,
 *     created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
 * );
 * 
 * -- 5. Buat tabel surat keluar
 * CREATE TABLE IF NOT EXISTS public.surat_keluar (
 *     no_agenda TEXT PRIMARY KEY,
 *     no_surat TEXT,
 *     tanggal_surat TEXT,
 *     tanggal_dikirim TEXT,
 *     penerima TEXT,
 *     perihal TEXT,
 *     pembuat TEXT,
 *     status TEXT,
 *     arsip_link TEXT,
 *     created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
 * );
 * 
 * -- Aktifkan Row-Level Security (RLS) jika dibutuhkan atau izinkan akses publik jika RLS dimatikan
 * ALTER TABLE public.tabungan_accounts DISABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.tabungan_transactions DISABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.tabungan_goals DISABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.surat_masuk DISABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.surat_keluar DISABLE ROW LEVEL SECURITY;
 * 
 * -- Aktifkan Realtime Replication untuk sinkronisasi otomatis antar perangkat
 * ALTER PUBLICATION supabase_realtime ADD TABLE public.surat_masuk;
 * ALTER PUBLICATION supabase_realtime ADD TABLE public.surat_keluar;
 */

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

// Save single transaction to Supabase (Insert)
export async function insertTransactionToSupabase(tx: TransaksiTabungan): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client
    .from('tabungan_transactions')
    .insert({
      id: tx.id,
      nisn: tx.nisn,
      nama_siswa: tx.namaSiswa,
      tipe: tx.tipe,
      jumlah: tx.jumlah,
      kategori: tx.kategori,
      keterangan: tx.keterangan,
      tanggal: tx.tanggal,
      petugas: tx.petugas
    });

  if (error) {
    console.error('Error inserting tabungan_transactions:', error);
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
