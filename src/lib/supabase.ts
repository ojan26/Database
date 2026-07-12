import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { TabunganAccount, TransaksiTabungan, TargetTabungan, SuratMasuk, SuratKeluar } from '../types';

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
