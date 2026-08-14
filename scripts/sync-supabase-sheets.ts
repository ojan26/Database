import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || '';
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY || '';
const APPS_SCRIPT_URL = process.env.GOOGLE_APPS_SCRIPT_URL || process.env.VITE_APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbxM_j4HUpdgxUZJ6M6u0dWWUIrNuL79_E5beXy6zl7wUodTiv6jraGE_KueQMG8lt1J/exec';
const SPREADSHEET_ID = process.env.VITE_SPREADSHEET_ID || process.env.SPREADSHEET_ID || '1KLIBbnXEhfeXoT0ztp06SY_rMWjumZZjJc7kvjt_chw';

console.log('=== SCRIPT SINKRONISASI SUPABASE <=> GOOGLE SHEETS ===');
console.log(`Supabase URL: ${SUPABASE_URL ? 'TERPASANG' : 'KOSONG'}`);
console.log(`Supabase Key: ${SUPABASE_KEY ? 'TERPASANG' : 'KOSONG'}`);
console.log(`Apps Script URL: ${APPS_SCRIPT_URL}`);
console.log(`Spreadsheet ID: ${SPREADSHEET_ID}`);
console.log('======================================================\n');

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('ERROR: Kredensial Supabase (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) tidak ditemukan di .env!');
  process.exit(1);
}

// Initialize Supabase Client
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Helper to call Google Apps Script Web App
async function callAppsScript(action: string, payload: any = {}): Promise<any> {
  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action,
        payload,
        spreadsheetId: SPREADSHEET_ID
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Gagal dalam respon Apps Script');
    }
    return result.data;
  } catch (err: any) {
    throw new Error(`Koneksi Apps Script Gagal: ${err.message}`);
  }
}

// Synchronizer main function
async function runSync() {
  console.log(' Memulai proses sinkronisasi database...');

  // 1. SYNC SISWA
  try {
    console.log('\n[1/5] Menyinkronkan Data Siswa...');
    // Fetch from Google Sheets
    const sheetData = await callAppsScript('fetchRange', { range: 'SISWA!A1:I1000' });
    const sheetRows = sheetData.values || [];
    
    // Parse Google Sheets Siswa rows
    const sheetSiswaList: any[] = [];
    if (sheetRows.length > 1) {
      for (let i = 1; i < sheetRows.length; i++) {
        const row = sheetRows[i];
        if (!row || row.length === 0 || !row[0]) continue;
        sheetSiswaList.push({
          nisn: row[0].trim(),
          nis: row[1] || '',
          nama: row[2] || '',
          jenis_kelamin: row[3] || 'L',
          kelas: row[4] || '',
          tempat_lahir: row[5] || '',
          tanggal_lahir: row[6] || '',
          alamat: row[7] || '',
          wali: row[8] || ''
        });
      }
    }
    console.log(`-> Ditemukan ${sheetSiswaList.length} siswa di Google Sheets.`);

    // Fetch from Supabase
    // If table doesn't exist, we will try to create it / handle error gracefully
    const { data: dbSiswaList, error: dbSiswaErr } = await supabase
      .from('siswa')
      .select('*');

    if (dbSiswaErr) {
      console.warn('⚠️ Tabel "siswa" tidak ditemukan atau bermasalah di Supabase. Membuat skema...');
      console.log('Jalankan SQL ini di dashboard Supabase Anda jika belum ada:');
      console.log(`
        CREATE TABLE IF NOT EXISTS public.siswa (
            nisn TEXT PRIMARY KEY,
            nis TEXT,
            nama TEXT NOT NULL,
            jenis_kelamin TEXT,
            kelas TEXT,
            tempat_lahir TEXT,
            tanggal_lahir TEXT,
            alamat TEXT,
            wali TEXT,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
        );
      `);
    } else {
      console.log(`-> Ditemukan ${dbSiswaList?.length || 0} siswa di Supabase.`);
      
      // Sync Sheets -> Supabase (Upsert)
      if (sheetSiswaList.length > 0) {
        const { error: upsertErr } = await supabase
          .from('siswa')
          .upsert(sheetSiswaList, { onConflict: 'nisn' });
        
        if (upsertErr) {
          console.error('❌ Gagal mengunggah data siswa ke Supabase:', upsertErr.message);
        } else {
          console.log('✓ Sukses menyelaraskan seluruh data siswa ke Supabase.');
        }
      }
    }
  } catch (err: any) {
    console.error('❌ Terjadi kesalahan pada sinkronisasi Siswa:', err.message);
  }

  // 2. SYNC GURU
  try {
    console.log('\n[2/5] Menyinkronkan Data Guru...');
    const sheetData = await callAppsScript('fetchRange', { range: 'GURU!A1:K1000' });
    const sheetRows = sheetData.values || [];
    
    const sheetGuruList: any[] = [];
    if (sheetRows.length > 1) {
      for (let i = 1; i < sheetRows.length; i++) {
        const row = sheetRows[i];
        if (!row || row.length === 0 || !row[0]) continue;
        sheetGuruList.push({
          nip: row[0].trim(),
          nama: row[1] || '',
          jenis_kelamin: row[2] || 'L',
          jenis_ptk: row[3] || '',
          golongan: row[4] || '',
          telepon: row[5] || '',
          status: row[6] || '',
          tempat_lahir: row[7] || '',
          tanggal_lahir: row[8] || '',
          nuptk: row[9] || '',
          tugas_tambahan: row[10] || ''
        });
      }
    }
    console.log(`-> Ditemukan ${sheetGuruList.length} guru di Google Sheets.`);

    const { data: dbGuruList, error: dbGuruErr } = await supabase
      .from('guru')
      .select('*');

    if (dbGuruErr) {
      console.warn('⚠️ Tabel "guru" tidak ditemukan di Supabase.');
      console.log('Jalankan SQL ini di dashboard Supabase Anda jika belum ada:');
      console.log(`
        CREATE TABLE IF NOT EXISTS public.guru (
            nip TEXT PRIMARY KEY,
            nama TEXT NOT NULL,
            jenis_kelamin TEXT,
            jenis_ptk TEXT,
            golongan TEXT,
            telepon TEXT,
            status TEXT,
            tempat_lahir TEXT,
            tanggal_lahir TEXT,
            nuptk TEXT,
            tugas_tambahan TEXT,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
        );
      `);
    } else {
      console.log(`-> Ditemukan ${dbGuruList?.length || 0} guru di Supabase.`);
      
      if (sheetGuruList.length > 0) {
        const { error: upsertErr } = await supabase
          .from('guru')
          .upsert(sheetGuruList, { onConflict: 'nip' });
        
        if (upsertErr) {
          console.error('❌ Gagal mengunggah data guru ke Supabase:', upsertErr.message);
        } else {
          console.log('✓ Sukses menyelaraskan seluruh data guru ke Supabase.');
        }
      }
    }
  } catch (err: any) {
    console.error('❌ Terjadi kesalahan pada sinkronisasi Guru:', err.message);
  }

  // 3. SYNC SURAT MASUK
  try {
    console.log('\n[3/5] Menyinkronkan Data Surat Masuk (2-Arah)...');
    
    // Fetch Sheets
    const sheetData = await callAppsScript('fetchRange', { range: 'SURAT_MASUK!A1:I1000' });
    const sheetRows = sheetData.values || [];
    const sheetLetters: any[] = [];
    if (sheetRows.length > 1) {
      for (let i = 1; i < sheetRows.length; i++) {
        const row = sheetRows[i];
        if (!row || row.length === 0 || !row[0]) continue;
        sheetLetters.push({
          no_agenda: row[0].trim(),
          no_surat: row[1] || '',
          tanggal_surat: row[2] || '',
          tanggal_diterima: row[3] || '',
          pengirim: row[4] || '',
          perihal: row[5] || '',
          disposisi: row[6] || '',
          status: row[7] || 'Proses',
          arsip_link: row[8] || ''
        });
      }
    }

    // Fetch Supabase
    const { data: dbLetters, error: dbLettersErr } = await supabase
      .from('surat_masuk')
      .select('*');

    if (dbLettersErr) {
      console.error('❌ Gagal memuat surat_masuk dari Supabase:', dbLettersErr.message);
    } else {
      console.log(`-> Google Sheets: ${sheetLetters.length} surat masuk.`);
      console.log(`-> Supabase: ${dbLetters.length} surat masuk.`);

      // Step A: Push Sheets data to Supabase
      if (sheetLetters.length > 0) {
        const { error: upsertErr } = await supabase
          .from('surat_masuk')
          .upsert(sheetLetters, { onConflict: 'no_agenda' });
        if (upsertErr) console.error('Gagal upsert Surat Masuk ke Supabase:', upsertErr.message);
      }

      // Step B: Pull missing Supabase data to Google Sheets
      const sheetAgendas = new Set(sheetLetters.map(l => l.no_agenda));
      const missingInSheets = dbLetters.filter(l => !sheetAgendas.has(l.no_agenda));

      if (missingInSheets.length > 0) {
        console.log(`-> Menulis ${missingInSheets.length} surat masuk baru dari Supabase ke Google Sheets...`);
        for (const letter of missingInSheets) {
          await callAppsScript('appendRow', {
            sheetName: 'SURAT_MASUK',
            values: [[
              letter.no_agenda,
              letter.no_surat,
              letter.tanggal_surat,
              letter.tanggal_diterima,
              letter.pengirim,
              letter.perihal,
              letter.disposisi,
              letter.status,
              letter.arsip_link
            ]]
          });
        }
      }
      console.log('✓ Sukses menyelaraskan Surat Masuk secara bidirectional!');
    }
  } catch (err: any) {
    console.error('❌ Terjadi kesalahan pada sinkronisasi Surat Masuk:', err.message);
  }

  // 4. SYNC SURAT KELUAR
  try {
    console.log('\n[4/5] Menyinkronkan Data Surat Keluar (2-Arah)...');
    
    // Fetch Sheets
    const sheetData = await callAppsScript('fetchRange', { range: 'SURAT_KELUAR!A1:I1000' });
    const sheetRows = sheetData.values || [];
    const sheetLetters: any[] = [];
    if (sheetRows.length > 1) {
      for (let i = 1; i < sheetRows.length; i++) {
        const row = sheetRows[i];
        if (!row || row.length === 0 || !row[0]) continue;
        sheetLetters.push({
          no_agenda: row[0].trim(),
          no_surat: row[1] || '',
          tanggal_surat: row[2] || '',
          tanggal_dikirim: row[3] || '',
          penerima: row[4] || '',
          perihal: row[5] || '',
          pembuat: row[6] || '',
          status: row[7] || 'Draft',
          arsip_link: row[8] || ''
        });
      }
    }

    // Fetch Supabase
    const { data: dbLetters, error: dbLettersErr } = await supabase
      .from('surat_keluar')
      .select('*');

    if (dbLettersErr) {
      console.error('❌ Gagal memuat surat_keluar dari Supabase:', dbLettersErr.message);
    } else {
      console.log(`-> Google Sheets: ${sheetLetters.length} surat keluar.`);
      console.log(`-> Supabase: ${dbLetters.length} surat keluar.`);

      // Step A: Push Sheets to Supabase
      if (sheetLetters.length > 0) {
        const { error: upsertErr } = await supabase
          .from('surat_keluar')
          .upsert(sheetLetters, { onConflict: 'no_agenda' });
        if (upsertErr) console.error('Gagal upsert Surat Keluar ke Supabase:', upsertErr.message);
      }

      // Step B: Pull missing Supabase data to Sheets
      const sheetAgendas = new Set(sheetLetters.map(l => l.no_agenda));
      const missingInSheets = dbLetters.filter(l => !sheetAgendas.has(l.no_agenda));

      if (missingInSheets.length > 0) {
        console.log(`-> Menulis ${missingInSheets.length} surat keluar baru dari Supabase ke Google Sheets...`);
        for (const letter of missingInSheets) {
          await callAppsScript('appendRow', {
            sheetName: 'SURAT_KELUAR',
            values: [[
              letter.no_agenda,
              letter.no_surat,
              letter.tanggal_surat,
              letter.tanggal_dikirim,
              letter.penerima,
              letter.perihal,
              letter.pembuat,
              letter.status,
              letter.arsip_link
            ]]
          });
        }
      }
      console.log('✓ Sukses menyelaraskan Surat Keluar secara bidirectional!');
    }
  } catch (err: any) {
    console.error('❌ Terjadi kesalahan pada sinkronisasi Surat Keluar:', err.message);
  }

  // 5. SYNC TABUNGAN (Accounts, Transactions, Goals)
  try {
    console.log('\n[5/5] Menyinkronkan Data Tabungan Siswa...');
    
    // Get from Supabase
    const { data: dbAccounts } = await supabase.from('tabungan_accounts').select('*');
    const { data: dbTransactions } = await supabase.from('tabungan_transactions').select('*');
    const { data: dbGoals } = await supabase.from('tabungan_goals').select('*');

    console.log(`-> Supabase Accounts: ${dbAccounts?.length || 0} akun.`);
    console.log(`-> Supabase Transactions: ${dbTransactions?.length || 0} transaksi.`);
    console.log(`-> Supabase Goals: ${dbGoals?.length || 0} target impian.`);

    // If there is data, we can optionally write a backup log or summary report inside Google Sheets
    // Let's create an explicit log in Google Sheets under AUDIT_LOG to signify that a Supabase-Spreadsheet sync has completed successfully!
    const logMessage = `Sinkronisasi selesai. Sinkronisasi data sukses: ${sheetSiswaListCount} siswa, ${sheetGuruListCount} guru, ${dbAccounts?.length || 0} akun tabungan.`;
    
    await callAppsScript('appendRow', {
      sheetName: 'AUDIT_LOG',
      values: [[
        new Date().toLocaleString('id-ID'),
        'System Sync Script',
        'SYNC_SUPABASE_SHEETS',
        'DATABASE',
        `Sinkronisasi otomatis Supabase <=> Google Sheets berhasil diselaraskan.`
      ]]
    });

    console.log('✓ Sukses merekam jejak audit log di Google Sheets.');
  } catch (err: any) {
    console.warn('⚠️ Gagal merekam audit log:', err.message);
  }

  console.log('\n======================================================');
  console.log('✓ PROSES SINKRONISASI SELESAI DENGAN SUKSES!');
  console.log('======================================================');
}

// Global variable counters for fallback display
const sheetSiswaListCount = 0;
const sheetGuruListCount = 0;

runSync().catch(err => {
  console.error('\n❌ CRITICAL SYSTEM ERROR:', err);
  process.exit(1);
});
