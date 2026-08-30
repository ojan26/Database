import React, { useState, useEffect } from 'react';
import { AppUser, AppUserRole } from '../types';
import {
  testAppsScriptConnection,
  fetchSiswa,
  fetchGuru,
  fetchSuratMasuk,
  fetchSuratKeluar,
  addSiswa,
  addGuru,
  addSuratMasuk,
  addSuratKeluar,
  addAuditLog
} from '../lib/sheets';
import { getSupabaseClient } from '../lib/supabase';
import HariLiburManager from './HariLiburManager';
import { clearPwaCache, forceUpdatePwa } from '../lib/pwaRegister';
import { persistAllDataLocally } from '../lib/offlineDb';
import {
  Settings,
  Shield,
  Sliders,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Info,
  Search,
  UserPlus,
  Database,
  Mail,
  Send,
  ExternalLink,
  Lock,
  Star,
  HardDrive,
  Cloud,
  RefreshCw,
  AlertCircle,
  CheckCircle,
  FileText,
  FolderOpen,
  LayoutGrid,
  List,
  Copy,
  CalendarDays,
  Smartphone,
  Cpu
} from 'lucide-react';

interface SettingsPanelProps {
  spreadsheetId: string;
  spreadsheetTitle: string;
  onUpdateSpreadsheetId: (id: string) => Promise<void>;
  suratMasukPrefix: string;
  suratKeluarPrefix: string;
  onUpdatePrefixes: (masuk: string, keluar: string) => void;
  users: AppUser[];
  onAddUser: (user: Omit<AppUser, 'id' | 'createdAt'>) => void;
  onUpdateUser: (id: string, updated: Partial<AppUser>) => void;
  onDeleteUser: (id: string) => void;
  onRefreshUsers?: () => Promise<void>;
  currentUserEmail: string | null;
  isDataLoading: boolean;
  // Google Drive & Backup Integration Props
  accessToken: string | null;
  siswa: any[];
  guru: any[];
  suratMasuk: any[];
  suratKeluar: any[];
  menuPermissions: Record<string, string[]>;
  onUpdateMenuPermissions: (permissions: Record<string, string[]>) => Promise<void> | void;
}

export default function SettingsPanel({
  spreadsheetId,
  spreadsheetTitle,
  onUpdateSpreadsheetId,
  suratMasukPrefix,
  suratKeluarPrefix,
  onUpdatePrefixes,
  users,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onRefreshUsers,
  currentUserEmail,
  isDataLoading,
  accessToken,
  siswa,
  guru,
  suratMasuk,
  suratKeluar,
  menuPermissions,
  onUpdateMenuPermissions,
}: SettingsPanelProps) {
  // Navigation tabs within Settings
  const [activeSubTab, setActiveSubTab] = useState<'users' | 'menu_permissions' | 'hari_libur' | 'prefixes' | 'spreadsheet' | 'supabase_sync' | 'pwa_cache'>('users');
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [cacheClearSuccess, setCacheClearSuccess] = useState(false);
  const [isRestoringLocalCache, setIsRestoringLocalCache] = useState(false);
  const [cacheRestoreSuccess, setCacheRestoreSuccess] = useState(false);
  const [isRefreshingUsersState, setIsRefreshingUsersState] = useState(false);
  const [refreshUsersSuccess, setRefreshUsersSuccess] = useState(false);

  // Supabase Sync States
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [syncLogs, setSyncLogs] = useState<string[]>([]);
  const [syncResult, setSyncResult] = useState<{ success: boolean; message: string } | null>(null);

  // Local state for sidebar menu permissions with Save action
  const [localMenuPermissions, setLocalMenuPermissions] = useState<Record<string, string[]>>(() => menuPermissions);
  const [isSavingPermissions, setIsSavingPermissions] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);

  // Keep local state in sync when prop menuPermissions changes (e.g. on load)
  useEffect(() => {
    setLocalMenuPermissions(menuPermissions);
  }, [menuPermissions]);

  const [connectionMethod, setConnectionMethod] = useState<'sheets_api' | 'apps_script'>(
    (localStorage.getItem('edumaster_connection_method') as 'sheets_api' | 'apps_script') || 'apps_script'
  );
  const [appsScriptUrl, setAppsScriptUrl] = useState(
    localStorage.getItem('edumaster_apps_script_url') || 'https://script.google.com/macros/s/AKfycbwP_4dDz5QaliTA_8iMikaxhRNOy3q0dJ_xy2x7Fkp7lZUW09ZJjklxIznEQRBeLfDh/exec'
  );
  const [tempAppsScriptUrl, setTempAppsScriptUrl] = useState(appsScriptUrl);
  const [copiedScript, setCopiedScript] = useState(false);
  const [connectionSaveSuccess, setConnectionSaveSuccess] = useState(false);

  const [isTestingInPanel, setIsTestingInPanel] = useState(false);
  const [panelTestResult, setPanelTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleTestPanelConnection = async () => {
    setIsTestingInPanel(true);
    setPanelTestResult(null);
    try {
      const res = await testAppsScriptConnection(tempAppsScriptUrl);
      if (res.success) {
        setPanelTestResult({ success: true, message: `Sukses! Terhubung ke: "${res.title}"` });
      } else {
        setPanelTestResult({ success: false, message: res.error || 'Gagal terhubung.' });
      }
    } catch (err: any) {
      setPanelTestResult({ success: false, message: err.message || 'Gagal terhubung.' });
    } finally {
      setIsTestingInPanel(false);
    }
  };

  const handleTriggerSync = async () => {
    setIsSyncing(true);
    setSyncProgress(5);
    setSyncLogs(["[INFO] Memulai proses sinkronisasi database...", `[INFO] Waktu: ${new Date().toLocaleString('id-ID')}`]);
    setSyncResult(null);

    try {
      // 1. Initialize Clients
      const supabaseClient = getSupabaseClient();
      if (!supabaseClient) {
        throw new Error("Client Supabase tidak terkonfigurasi. Periksa kredensial VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.");
      }
      
      const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
      
      setSyncProgress(15);
      setSyncLogs(prev => [...prev, "[OK] Klien Supabase terdeteksi."]);

      // 2. Sync Siswa
      setSyncLogs(prev => [...prev, "[STEP 1/5] Mengambil data siswa dari Google Sheets..."]);
      const currentSiswa = await fetchSiswa(accessToken, spreadsheetId);
      setSyncLogs(prev => [...prev, `[INFO] Ditemukan ${currentSiswa.length} data siswa di Google Sheets.`]);
      setSyncProgress(30);

      if (currentSiswa.length > 0) {
        setSyncLogs(prev => [...prev, "[STEP 1/5] Mengunggah data siswa ke Supabase..."]);
        const formattedSiswa = currentSiswa.map(s => ({
          nisn: s.nisn,
          nis: s.nis || '',
          nama: s.nama,
          jenis_kelamin: s.jenisKelamin,
          kelas: s.kelas,
          tempat_lahir: s.tempatLahir || '',
          tanggal_lahir: s.tanggalLahir || '',
          alamat: s.alamat || '',
          wali: s.wali || ''
        }));

        const { error: siswaErr } = await supabaseClient
          .from('siswa')
          .upsert(formattedSiswa, { onConflict: 'nisn' });

        if (siswaErr) {
          setSyncLogs(prev => [...prev, `[WARNING] Gagal sinkronisasi tabel "siswa" di Supabase: ${siswaErr.message}`]);
        } else {
          setSyncLogs(prev => [...prev, `[OK] Berhasil menyinkronkan ${formattedSiswa.length} siswa ke Supabase.`]);
        }
      }

      // 3. Sync Guru
      setSyncProgress(45);
      setSyncLogs(prev => [...prev, "[STEP 2/5] Mengambil data guru dari Google Sheets..."]);
      const currentGuru = await fetchGuru(accessToken, spreadsheetId);
      setSyncLogs(prev => [...prev, `[INFO] Ditemukan ${currentGuru.length} data guru di Google Sheets.`]);

      if (currentGuru.length > 0) {
        setSyncLogs(prev => [...prev, "[STEP 2/5] Mengunggah data guru ke Supabase..."]);
        const formattedGuru = currentGuru.map(g => ({
          nip: g.nip,
          nama: g.nama,
          jenis_kelamin: g.jenisKelamin,
          jenis_ptk: g.jenisPtk || '',
          golongan: g.golongan || '',
          telepon: g.telepon || '',
          status: g.status || '',
          tempat_lahir: g.tempatLahir || '',
          tanggal_lahir: g.tanggalLahir || '',
          nuptk: g.nuptk || '',
          tugas_tambahan: g.tugasTambahan || ''
        }));

        const { error: guruErr } = await supabaseClient
          .from('guru')
          .upsert(formattedGuru, { onConflict: 'nip' });

        if (guruErr) {
          setSyncLogs(prev => [...prev, `[WARNING] Gagal sinkronisasi tabel "guru" di Supabase: ${guruErr.message}`]);
        } else {
          setSyncLogs(prev => [...prev, `[OK] Berhasil menyinkronkan ${formattedGuru.length} guru ke Supabase.`]);
        }
      }

      // 4. Sync Surat Masuk (2-arah!)
      setSyncProgress(60);
      setSyncLogs(prev => [...prev, "[STEP 3/5] Mengambil data Surat Masuk dari Google Sheets & Supabase..."]);
      const sheetsMasuk = await fetchSuratMasuk(accessToken, spreadsheetId);
      
      const { data: dbMasuk, error: dbMasukErr } = await supabaseClient
        .from('surat_masuk')
        .select('*');

      if (dbMasukErr) {
        setSyncLogs(prev => [...prev, `[WARNING] Gagal mengambil surat_masuk dari Supabase: ${dbMasukErr.message}`]);
      } else {
        setSyncLogs(prev => [...prev, `[INFO] Terbaca ${sheetsMasuk.length} surat di Sheets, ${dbMasuk?.length || 0} surat di Supabase.`]);
        
        // Push Sheets to Supabase
        if (sheetsMasuk.length > 0) {
          const formattedMasuk = sheetsMasuk.map(m => ({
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

          const { error: pushErr } = await supabaseClient
            .from('surat_masuk')
            .upsert(formattedMasuk, { onConflict: 'no_agenda' });
          
          if (pushErr) {
            setSyncLogs(prev => [...prev, `[WARNING] Gagal menyelaraskan Surat Masuk ke Supabase: ${pushErr.message}`]);
          }
        }

        // Append Supabase-only letters to Sheets
        const sheetAgendas = new Set(sheetsMasuk.map(m => m.noAgenda));
        const supabaseOnly = (dbMasuk || []).filter(m => !sheetAgendas.has(m.no_agenda));

        if (supabaseOnly.length > 0) {
          setSyncLogs(prev => [...prev, `[INFO] Menulis ${supabaseOnly.length} surat masuk baru dari Supabase ke Google Sheets...`]);
          for (const m of supabaseOnly) {
            await addSuratMasuk(accessToken, spreadsheetId, {
              noAgenda: m.no_agenda,
              noSurat: m.no_surat || '',
              tanggalSurat: m.tanggal_surat || '',
              tanggalDiterima: m.tanggal_diterima || '',
              pengirim: m.pengirim || '',
              perihal: m.perihal || '',
              disposisi: m.disposisi || '',
              status: m.status || 'Proses',
              arsipLink: m.arsip_link || ''
            });
          }
        }
        setSyncLogs(prev => [...prev, "[OK] Berhasil menyelaraskan Surat Masuk secara bidirectional."]);
      }

      // 5. Sync Surat Keluar (2-arah!)
      setSyncProgress(80);
      setSyncLogs(prev => [...prev, "[STEP 4/5] Mengambil data Surat Keluar dari Google Sheets & Supabase..."]);
      const sheetsKeluar = await fetchSuratKeluar(accessToken, spreadsheetId);
      
      const { data: dbKeluar, error: dbKeluarErr } = await supabaseClient
        .from('surat_keluar')
        .select('*');

      if (dbKeluarErr) {
        setSyncLogs(prev => [...prev, `[WARNING] Gagal mengambil surat_keluar dari Supabase: ${dbKeluarErr.message}`]);
      } else {
        setSyncLogs(prev => [...prev, `[INFO] Terbaca ${sheetsKeluar.length} surat di Sheets, ${dbKeluar?.length || 0} surat di Supabase.`]);
        
        // Push Sheets to Supabase
        if (sheetsKeluar.length > 0) {
          const formattedKeluar = sheetsKeluar.map(k => ({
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

          const { error: pushErr } = await supabaseClient
            .from('surat_keluar')
            .upsert(formattedKeluar, { onConflict: 'no_agenda' });
          
          if (pushErr) {
            setSyncLogs(prev => [...prev, `[WARNING] Gagal menyelaraskan Surat Keluar ke Supabase: ${pushErr.message}`]);
          }
        }

        // Append Supabase-only letters to Sheets
        const sheetAgendas = new Set(sheetsKeluar.map(k => k.noAgenda));
        const supabaseOnly = (dbKeluar || []).filter(k => !sheetAgendas.has(k.no_agenda));

        if (supabaseOnly.length > 0) {
          setSyncLogs(prev => [...prev, `[INFO] Menulis ${supabaseOnly.length} surat keluar baru dari Supabase ke Google Sheets...`]);
          for (const k of supabaseOnly) {
            await addSuratKeluar(accessToken, spreadsheetId, {
              noAgenda: k.no_agenda,
              noSurat: k.no_surat || '',
              tanggalSurat: k.tanggal_surat || '',
              tanggalDikirim: k.tanggal_dikirim || '',
              penerima: k.penerima || '',
              perihal: k.perihal || '',
              pembuat: k.pembuat || '',
              status: k.status || 'Draft',
              arsipLink: k.arsip_link || ''
            });
          }
        }
        setSyncLogs(prev => [...prev, "[OK] Berhasil menyelaraskan Surat Keluar secara bidirectional."]);
      }

      // 6. Audit Log Entry
      setSyncProgress(95);
      setSyncLogs(prev => [...prev, "[STEP 5/5] Mencatat aktivitas ke Google Sheets..."]);
      
      await addAuditLog(accessToken, spreadsheetId, {
        timestamp: new Date().toISOString(),
        userEmail: currentUserEmail || 'system@edumaster.id',
        action: 'TAMBAH',
        category: 'AUDIT_LOG',
        detail: 'Sinkronisasi otomatis Supabase <=> Google Sheets diselaraskan via Dashboard.'
      });

      setSyncProgress(100);
      setSyncLogs(prev => [...prev, "✓ [SUKSES] Seluruh database berhasil disinkronkan secara sempurna!"]);
      setSyncResult({ success: true, message: "Database Supabase dan Google Sheets Anda sekarang sinkron dan ter-update!" });
    } catch (err: any) {
      console.error("Sync error:", err);
      setSyncLogs(prev => [...prev, `[FATAL ERROR] Sinkronisasi Gagal: ${err.message}`]);
      setSyncResult({ success: false, message: err.message || "Gagal melakukan sinkronisasi." });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSavePermissions = async () => {
    setIsSavingPermissions(true);
    setSaveSuccessMessage(null);
    setSaveErrorMessage(null);
    try {
      await onUpdateMenuPermissions(localMenuPermissions);
      setSaveSuccessMessage('Konfigurasi hak akses menu sidebar berhasil disimpan ke Firestore (ll1login).');
      setTimeout(() => setSaveSuccessMessage(null), 5000);
    } catch (err: any) {
      setSaveErrorMessage(err?.message || 'Gagal menyimpan konfigurasi hak akses.');
    } finally {
      setIsSavingPermissions(false);
    }
  };

  const appsScriptCode = `/**
 * Apps Script Web App Database Proxy for X-Degan EDU / EduMaster
 * Paste this code into your Google Sheets Apps Script Editor (Extensions -> Apps Script).
 * Deploy it as a Web App:
 * 1. Click "Deploy" -> "New deployment"
 * 2. Select type: "Web app"
 * 3. Execute as: "Me" (your-email@gmail.com)
 * 4. Who has access: "Anyone"
 * 5. Click "Deploy" and authorize the script.
 * 6. Copy the Web App URL and paste it into the settings page of X-Degan EDU.
 */

function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({ 
    success: true, 
    message: "X-Degan EDU Apps Script Proxy is running! Please use POST requests for data operations." 
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var response = { success: false, data: null, error: null };
  try {
    var requestData = JSON.parse(e.postData.contents);
    var action = requestData.action;
    var payload = requestData.payload || {};
    
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    
    if (action === "ping") {
      response.data = {
        title: ss.getName(),
        message: "Koneksi berhasil!"
      };
      response.success = true;
    }
    else if (action === "getMetadata" || action === "getSpreadsheetMetadata") {
      response.data = {
        title: ss.getName(),
        sheets: ss.getSheets().map(function(s) {
          return { id: s.getSheetId(), sheetId: s.getSheetId(), title: s.getName() };
        })
      };
      response.success = true;
    }
    
    else if (action === "fetchRange") {
      var rangeStr = payload.range;
      var range = ss.getRange(rangeStr);
      var values = range.getDisplayValues();
      
      var trimmedValues = [];
      for (var i = 0; i < values.length; i++) {
        var row = values[i];
        var hasContent = row.some(function(cell) { return cell !== ""; });
        if (hasContent) {
          trimmedValues.push(row);
        } else if (i === 0) {
          trimmedValues.push(row);
        }
      }
      response.data = { values: trimmedValues };
      response.success = true;
    }
    
    else if (action === "appendRow") {
      var sheetName = payload.sheetName;
      var values = payload.values;
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        var headers = {
          "DATA SISWA": ["NISN", "NIS", "Nama", "Jenis Kelamin", "Kelas", "Tempat Lahir", "Tanggal Lahir", "Alamat", "Wali"],
          "SISWA": ["NISN", "NIS", "Nama", "Jenis Kelamin", "Kelas", "Tempat Lahir", "Tanggal Lahir", "Alamat", "Wali"],
          "GURU": ["NIP", "Nama", "Jenis Kelamin", "Mata Pelajaran", "Kelas Ajar", "Telepon", "Status"],
          "SURAT_MASUK": ["No. Agenda", "No. Surat", "Tanggal Surat", "Tanggal Diterima", "Pengirim", "Perihal", "Disposisi", "Status", "Link Arsip"],
          "SURAT_KELUAR": ["No. Agenda", "No. Surat", "Tanggal Surat", "Tanggal Dikirim", "Penerima", "Perihal", "Pembuat", "Status", "Link Arsip"],
          "AUDIT_LOG": ["Waktu", "Pengguna", "Aksi", "Kategori", "Detail"],
          "Kehadiran": ["ID Log", "NISN (UID)", "Nama Siswa", "Kelas", "Waktu Absen", "Tipe (MASUK/PULANG)", "Status (Hadir/Ijin/Sakit/Alpa)", "Nama Sesi / Lokasi QR", "NPSN Sekolah", "Nama Sekolah"]
        };
        if (headers[sheetName]) {
          sheet = ss.insertSheet(sheetName);
          sheet.appendRow(headers[sheetName]);
        } else {
          throw new Error("Sheet '" + sheetName + "' tidak ditemukan.");
        }
      }
      
      sheet.appendRow(values[0]);
      response.success = true;
    }
    
    else if (action === "updateRange") {
      var rangeStr = payload.range;
      var values = payload.values;
      var range = ss.getRange(rangeStr);
      range.setValues(values);
      response.success = true;
    }
    
    else if (action === "deleteRow") {
      var sheetName = payload.sheetName;
      var rowNumber = payload.rowNumber;
      if (payload.sheetId) {
        var sheets = ss.getSheets();
        for (var i = 0; i < sheets.length; i++) {
          if (sheets[i].getSheetId() == payload.sheetId) {
            sheetName = sheets[i].getName();
            break;
          }
        }
      }
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) throw new Error("Sheet '" + sheetName + "' tidak ditemukan.");
      
      sheet.deleteRow(rowNumber);
      response.success = true;
    }
    
    else if (action === "ensureRequiredSheets") {
      var required = ["DATA SISWA", "GURU", "SURAT_MASUK", "SURAT_KELUAR", "AUDIT_LOG", "Kehadiran", "MUTASI_SISWA"];
      var headers = {
        "DATA SISWA": ["NISN", "NIS", "Nama", "Jenis Kelamin", "Kelas", "Tempat Lahir", "Tanggal Lahir", "Alamat", "Wali"],
        "SISWA": ["NISN", "NIS", "Nama", "Jenis Kelamin", "Kelas", "Tempat Lahir", "Tanggal Lahir", "Alamat", "Wali"],
        "GURU": ["NIP", "Nama", "Jenis Kelamin", "Mata Pelajaran", "Kelas Ajar", "Telepon", "Status"],
        "SURAT_MASUK": ["No. Agenda", "No. Surat", "Tanggal Surat", "Tanggal Diterima", "Pengirim", "Perihal", "Disposisi", "Status", "Link Arsip"],
        "SURAT_KELUAR": ["No. Agenda", "No. Surat", "Tanggal Surat", "Tanggal Dikirim", "Penerima", "Perihal", "Pembuat", "Status", "Link Arsip"],
        "AUDIT_LOG": ["Waktu", "Pengguna", "Aksi", "Kategori", "Detail"],
        "Kehadiran": ["ID Log", "NISN (UID)", "Nama Siswa", "Kelas", "Waktu Absen", "Tipe (MASUK/PULANG)", "Status (Hadir/Ijin/Sakit/Alpa)", "Nama Sesi / Lokasi QR", "NPSN Sekolah", "Nama Sekolah"],
        "MUTASI_SISWA": ["ID Mutasi", "Tipe Mutasi", "Tanggal Mutasi", "NISN", "NIS", "Nama Siswa", "Jenis Kelamin", "Kelas", "Tempat Lahir", "Tanggal Lahir", "Nama Wali", "Alamat", "Sekolah Asal", "NPSN Sekolah Asal", "Kabupaten Asal", "Provinsi Asal", "Sekolah Tujuan", "NPSN Sekolah Tujuan", "Kabupaten Tujuan", "Provinsi Tujuan", "No. Surat", "Alasan", "Status", "Keterangan", "Petugas", "Berkas Lampiran", "Waktu Dibuat"]
      };
      
      required.forEach(function(name) {
        if (name === "DATA SISWA" && (ss.getSheetByName("DATA SISWA") || ss.getSheetByName("SISWA"))) {
          return;
        }
        var sheet = ss.getSheetByName(name);
        if (!sheet) {
          sheet = ss.insertSheet(name);
          sheet.appendRow(headers[name]);
        } else if (sheet.getLastRow() === 0) {
          sheet.appendRow(headers[name]);
        }
      });
      
      response.data = {
        title: ss.getName(),
        sheets: ss.getSheets().map(function(s) {
          return { id: s.getSheetId(), title: s.getName() };
        })
      };
      response.success = true;
    }
    
    else if (action === "clearAuditLog") {
      var sheet = ss.getSheetByName("AUDIT_LOG");
      if (sheet) {
        if (sheet.getLastRow() > 1) {
          sheet.deleteRows(2, sheet.getLastRow() - 1);
        }
      } else {
        sheet = ss.insertSheet("AUDIT_LOG");
        sheet.appendRow(["Waktu", "Pengguna", "Aksi", "Kategori", "Detail"]);
      }
      response.success = true;
    }
    
    else {
      throw new Error("Action '" + action + "' tidak dikenal.");
    }
    
  } catch (err) {
    response.success = false;
    response.error = err.toString();
  }
  
  return ContentService.createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}`;

  const handleCopyScript = () => {
    navigator.clipboard.writeText(appsScriptCode);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  const handleSaveConnectionSettings = () => {
    const trimmedUrl = tempAppsScriptUrl.trim();
    if (connectionMethod === 'apps_script') {
      if (!trimmedUrl) {
        alert('URL Google Apps Script tidak boleh kosong jika menggunakan mode Apps Script.');
        return;
      }
      if (!trimmedUrl.startsWith('https://script.google.com/')) {
        alert('Format URL tidak valid. Pastikan URL dimulai dengan https://script.google.com/');
        return;
      }
      if (!trimmedUrl.endsWith('/exec')) {
        const confirmSave = window.confirm(
          'Peringatan: URL Web App Google Apps Script biasanya berakhiran dengan "/exec".\n\n' +
          'Apakah Anda yakin URL ini sudah benar?'
        );
        if (!confirmSave) return;
      }
    }
    localStorage.setItem('edumaster_connection_method', connectionMethod);
    localStorage.setItem('edumaster_apps_script_url', trimmedUrl);
    setAppsScriptUrl(trimmedUrl);
    setConnectionSaveSuccess(true);
    setTimeout(() => {
      setConnectionSaveSuccess(false);
      window.location.reload();
    }, 1500);
  };

  // Spreadsheet ID editing
  const [editingSheetId, setEditingSheetId] = useState(false);
  const [tempSheetId, setTempSheetId] = useState(spreadsheetId);
  const [sheetSaveError, setSheetSaveError] = useState<string | null>(null);
  const [sheetSaveSuccess, setSheetSaveSuccess] = useState(false);

  // Prefixes editing
  const [tempMasukPrefix, setTempMasukPrefix] = useState(suratMasukPrefix);
  const [tempKeluarPrefix, setTempKeluarPrefix] = useState(suratKeluarPrefix);
  const [tempMasukStartNum, setTempMasukStartNum] = useState<number>(() => {
    const val = localStorage.getItem('edumaster_surat_masuk_start_num');
    return val ? parseInt(val, 10) : 1;
  });
  const [tempKeluarStartNum, setTempKeluarStartNum] = useState<number>(() => {
    const val = localStorage.getItem('edumaster_surat_keluar_start_num');
    return val ? parseInt(val, 10) : 1;
  });
  const [prefixSaveSuccess, setPrefixSaveSuccess] = useState(false);

  // User management states
  const [userSearch, setUserSearch] = useState('');
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<AppUserRole>('Guru');
  const [userAddError, setUserAddError] = useState<string | null>(null);

  // Edit user state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserPassword, setEditUserPassword] = useState('');
  const [editUserRole, setEditUserRole] = useState<AppUserRole>('Guru');

  // Custom delete state hooks to replace window.confirm
  const [userToDelete, setUserToDelete] = useState<AppUser | null>(null);

  // Check current user's role
  const currentUserObj = users.find(u => u.email.toLowerCase() === currentUserEmail?.toLowerCase());
  const currentUserRole: AppUserRole = currentUserObj?.role || 'Guru';
  const hasManagePermission = currentUserRole === 'Superadmin' || currentUserRole === 'Admin';

  // Filtered users
  const filteredUsers = users.filter(u =>
    u.name.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.email.toLowerCase().includes(userSearch.toLowerCase())
  );

  // Handle spreadsheet ID save
  const handleSaveSheetId = async () => {
    if (!tempSheetId.trim()) {
      setSheetSaveError('ID Spreadsheet tidak boleh kosong.');
      return;
    }
    setSheetSaveError(null);
    setSheetSaveSuccess(false);
    try {
      await onUpdateSpreadsheetId(tempSheetId.trim());
      setSheetSaveSuccess(true);
      setEditingSheetId(false);
      setTimeout(() => setSheetSaveSuccess(false), 3000);
    } catch (err: any) {
      setSheetSaveError(err.message || 'Gagal menyambungkan ke Google Sheets.');
    }
  };

  // Handle prefixes save
  const handleSavePrefixes = () => {
    if (!tempMasukPrefix.trim() || !tempKeluarPrefix.trim()) {
      return;
    }
    localStorage.setItem('edumaster_surat_masuk_start_num', String(tempMasukStartNum));
    localStorage.setItem('edumaster_surat_keluar_start_num', String(tempKeluarStartNum));
    onUpdatePrefixes(tempMasukPrefix.trim(), tempKeluarPrefix.trim());
    setPrefixSaveSuccess(true);
    setTimeout(() => setPrefixSaveSuccess(false), 3000);
  };

  // Handle add user
  const handleAddUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUserAddError(null);

    const emailTrimmed = newUserEmail.trim().toLowerCase();
    const nameTrimmed = newUserName.trim();
    const passwordTrimmed = newUserPassword.trim();

    if (!nameTrimmed) {
      setUserAddError('Nama pengguna tidak boleh kosong.');
      return;
    }
    if (!emailTrimmed) {
      setUserAddError('Email pengguna tidak boleh kosong.');
      return;
    }
    if (!passwordTrimmed) {
      setUserAddError('Password pengguna tidak boleh kosong.');
      return;
    }
    // Check if email already registered
    if (users.some(u => u.email.toLowerCase() === emailTrimmed)) {
      setUserAddError('Email ini sudah terdaftar sebagai pengguna.');
      return;
    }

    onAddUser({
      name: nameTrimmed,
      email: emailTrimmed,
      role: newUserRole,
      password: passwordTrimmed
    });

    // Reset and close
    setNewUserName('');
    setNewUserEmail('');
    setNewUserPassword('');
    setNewUserRole('Guru');
    setShowAddUserModal(false);
  };

  // Handle start editing user
  const startEditUser = (user: AppUser) => {
    setEditingUserId(user.id);
    setEditUserName(user.name);
    setEditUserPassword(user.password || '');
    setEditUserRole(user.role);
  };

  // Handle save edit user
  const handleSaveUserEdit = (id: string) => {
    if (!editUserName.trim()) return;
    const updateData: Partial<AppUser> = {
      name: editUserName.trim(),
      role: editUserRole
    };
    if (editUserPassword.trim()) {
      updateData.password = editUserPassword.trim();
    }
    onUpdateUser(id, updateData);
    setEditingUserId(null);
  };

  // Helper to render role badge
  const renderRoleBadge = (role: AppUserRole) => {
    switch (role) {
      case 'Superadmin':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 text-[10px] font-black uppercase tracking-wider rounded-full bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-sm">
            <Star className="w-3 h-3 fill-white" />
            Superadmin
          </span>
        );
      case 'Admin':
        return (
          <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
            Admin
          </span>
        );
      case 'Kepala Sekolah':
        return (
          <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
            Kepala Sekolah
          </span>
        );
      case 'Guru':
        return (
          <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full bg-blue-50 text-blue-700 border border-blue-100">
            Guru / Pendidik
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Settings Sub-navigation Bar */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveSubTab('users')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'users'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Shield className="w-4 h-4" />
          Kelola User & Hak Akses
        </button>
        <button
          onClick={() => setActiveSubTab('menu_permissions')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'menu_permissions'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          Hak Akses Menu Sidebar
        </button>
        <button
          onClick={() => setActiveSubTab('hari_libur')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'hari_libur'
              ? 'border-rose-600 text-rose-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          Pengaturan Hari Libur
        </button>
        <button
          onClick={() => setActiveSubTab('prefixes')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'prefixes'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sliders className="w-4 h-4" />
          Set Prefix Agenda
        </button>
        <button
          onClick={() => setActiveSubTab('spreadsheet')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'spreadsheet'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Database className="w-4 h-4" />
          Integrasi Spreadsheet
        </button>
        <button
          onClick={() => setActiveSubTab('supabase_sync')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'supabase_sync'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <RefreshCw className="w-4 h-4" />
          Sinkronisasi Supabase
        </button>
        <button
          onClick={() => setActiveSubTab('pwa_cache')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'pwa_cache'
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          PWA &amp; Cache Service Worker
        </button>
      </div>

      {/* SUB TAB: HARI LIBUR */}
      {activeSubTab === 'hari_libur' && (
        <HariLiburManager currentUserRole={currentUserRole} />
      )}

      {/* SUB TAB: MENU PERMISSIONS */}
      {activeSubTab === 'menu_permissions' && (
        <div className="space-y-6 animate-fade-in">
          <div>
            <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Hak Akses Menu Sidebar</h4>
            <p className="text-xs text-slate-400 mt-1">
              Atur hak akses visibilitas menu di sidebar secara spesifik untuk masing-masing alamat email pengguna.
            </p>
          </div>

          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-xs overflow-x-auto animate-fade-in">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-150 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="pb-4 font-black">Pengguna (Nama / Email)</th>
                  <th className="pb-4 text-center">Dashboard</th>
                  <th className="pb-4 text-center">Siswa</th>
                  <th className="pb-4 text-center">Guru</th>
                  <th className="pb-4 text-center">Tabungan</th>
                  <th className="pb-4 text-center">Srt Masuk</th>
                  <th className="pb-4 text-center">Srt Keluar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 text-xs">
                {users.map((item) => {
                  const isCurrentUser = item.email.toLowerCase() === currentUserEmail?.toLowerCase();
                  const isSuper = item.role === 'Superadmin';
                  const isDefaultSuperadmin = item.email.toLowerCase() === 'ahmadfawzanrohman@gmail.com' ||
                                              item.email.toLowerCase() === 'fasen.syl@gmail.com' ||
                                              item.email.toLowerCase() === 'fazan.syl@gmail.com' ||
                                              item.email.toLowerCase() === 'ahmadrohman66@guru.sd.belajar.id';
                  const isDisabled = isSuper || isDefaultSuperadmin || !hasManagePermission;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-4 pr-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-extrabold text-slate-800 tracking-tight">
                              {item.name}
                            </span>
                            {isCurrentUser && (
                              <span className="bg-indigo-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider">
                                Anda
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 break-all">{item.email}</span>
                          <span className="text-[9px] text-slate-500 font-bold mt-0.5">{item.role}</span>
                        </div>
                      </td>

                      {[
                        { id: 'dashboard', label: 'Dashboard' },
                        { id: 'siswa', label: 'Siswa' },
                        { id: 'guru', label: 'Guru' },
                        { id: 'tabungan', label: 'Tabungan' },
                        { id: 'surat_masuk', label: 'Surat Masuk' },
                        { id: 'surat_keluar', label: 'Surat Keluar' },
                      ].map((menu) => {
                        const allowedEmails = localMenuPermissions[menu.id];
                        // If undefined, all users are allowed by default. If array, check if user's email is in it.
                        const isChecked = isSuper || isDefaultSuperadmin || !allowedEmails || allowedEmails.map(e => e.toLowerCase()).includes(item.email.toLowerCase());

                        return (
                          <td key={menu.id} className="py-4 text-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isDisabled}
                              onChange={(e) => {
                                if (isDisabled) return;

                                let newAllowed: string[];
                                const currentAllowed = allowedEmails || users.map(u => u.email);

                                const emailLower = item.email.toLowerCase();
                                const exists = currentAllowed.map(e => e.toLowerCase()).includes(emailLower);

                                if (exists) {
                                  newAllowed = currentAllowed.filter(e => e.toLowerCase() !== emailLower);
                                } else {
                                  newAllowed = [...currentAllowed, item.email];
                                }

                                const updatedPermissions = {
                                  ...localMenuPermissions,
                                  [menu.id]: newAllowed,
                                };
                                setLocalMenuPermissions(updatedPermissions);
                              }}
                              className="w-4.5 h-4.5 text-indigo-600 bg-slate-50 border-slate-300 rounded focus:ring-indigo-500 focus:ring-offset-0 disabled:opacity-50 cursor-pointer mx-auto"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {hasManagePermission && (
              <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-4 border-t border-slate-100">
                <p className="text-xs text-slate-400">
                  Pastikan Anda mengklik tombol "Simpan Konfigurasi" untuk menerapkan perubahan ke Firestore (ll1login).
                </p>
                <button
                  type="button"
                  onClick={handleSavePermissions}
                  disabled={isSavingPermissions}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-black rounded-xl shadow-xs transition-all cursor-pointer select-none"
                >
                  {isSavingPermissions ? (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      Simpan Konfigurasi
                    </>
                  )}
                </button>
              </div>
            )}

            {saveSuccessMessage && (
              <div className="mt-4 p-3.5 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
                <CheckCircle className="w-4 h-4 shrink-0 text-emerald-500" />
                {saveSuccessMessage}
              </div>
            )}

            {saveErrorMessage && (
              <div className="mt-4 p-3.5 bg-rose-50 border border-rose-100 rounded-xl text-rose-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                {saveErrorMessage}
              </div>
            )}

            {!hasManagePermission && (
              <div className="mt-4 p-3 bg-amber-50 rounded-xl border border-amber-100 flex gap-2 text-amber-800 text-xs font-semibold">
                <Lock className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                Hanya Superadmin atau Admin yang dapat memodifikasi hak akses menu sidebar.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB TAB: USER MANAGEMENT */}
      {activeSubTab === 'users' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Daftar Pengguna X-Degan EDU</h4>
              <p className="text-xs text-slate-400 mt-1">
                Kelola hak akses sistem berdasarkan alamat email Google Workspace.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onRefreshUsers && (
                <button
                  onClick={async () => {
                    setIsRefreshingUsersState(true);
                    setRefreshUsersSuccess(false);
                    try {
                      await onRefreshUsers();
                      setRefreshUsersSuccess(true);
                      setTimeout(() => setRefreshUsersSuccess(false), 3500);
                    } finally {
                      setIsRefreshingUsersState(false);
                    }
                  }}
                  disabled={isRefreshingUsersState}
                  className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 disabled:bg-slate-50 text-slate-700 py-2.5 px-4 rounded-xl text-xs font-bold border border-slate-200 transition-all cursor-pointer active:scale-95 shrink-0"
                  title="Sinkronisasi dari Firestore & Pulihkan Cache Lokal"
                >
                  <RefreshCw id="sync-firestore-btn" className={`w-4 h-4 ${isRefreshingUsersState ? 'animate-spin text-indigo-600' : ''}`} />
                  <span>{isRefreshingUsersState ? 'Menyinkronkan...' : 'Sinkronisasi'}</span>
                </button>
              )}
              {hasManagePermission && (
                <button
                  onClick={() => setShowAddUserModal(true)}
                  className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-500/10 cursor-pointer active:scale-95 shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  Tambah User Baru
                </button>
              )}
            </div>
          </div>

          {/* Sync Success Notification */}
          {refreshUsersSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-150 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              Data pengguna berhasil disinkronkan dan tersimpan di cache lokal (Offline DB).
            </div>
          )}

          {/* Cache Status Badge */}
          <div className="p-3.5 bg-slate-50 border border-slate-100 rounded-xl flex items-center justify-between flex-wrap gap-2 text-xs">
            <span className="font-bold text-slate-600 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              Status Cache Pengguna: <strong className="text-slate-900">{users.length} Akun Tersimpan</strong>
            </span>
            <span className="text-[11px] text-slate-400 font-medium">
              Tersimpan di IndexedDB (app_users) &amp; LocalStorage (edumaster_users)
            </span>
          </div>

          {/* Search box */}
          <div className="relative max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari user berdasarkan nama atau email..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-semibold"
            />
          </div>

          {/* User Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredUsers.map((item) => {
              const isCurrentUser = item.email.toLowerCase() === currentUserEmail?.toLowerCase();
              const isEditing = editingUserId === item.id;
              const isDefaultSuperadmin = item.email.toLowerCase() === 'ahmadfawzanrohman@gmail.com';

              return (
                <div
                  key={item.id}
                  className={`p-5 rounded-2xl border transition-all ${
                    isCurrentUser
                      ? 'bg-indigo-50/40 border-indigo-150 shadow-sm'
                      : 'bg-white border-slate-100 shadow-xs'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ubah Data Pengguna</span>
                        <button
                          onClick={() => setEditingUserId(null)}
                          className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Nama Lengkap</label>
                          <input
                            type="text"
                            value={editUserName}
                            onChange={(e) => setEditUserName(e.target.value)}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Password</label>
                          <input
                            type="text"
                            placeholder="Ketik password baru (opsional)"
                            value={editUserPassword}
                            onChange={(e) => setEditUserPassword(e.target.value)}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Peran / Hak Akses</label>
                          <select
                            value={editUserRole}
                            disabled={isDefaultSuperadmin}
                            onChange={(e) => setEditUserRole(e.target.value as AppUserRole)}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          >
                            <option value="Superadmin">Superadmin</option>
                            <option value="Admin">Admin</option>
                            <option value="Kepala Sekolah">Kepala Sekolah</option>
                            <option value="Guru">Guru / Pendidik</option>
                          </select>
                        </div>
                        <div className="flex gap-2 pt-2">
                          <button
                            onClick={() => handleSaveUserEdit(item.id)}
                            className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            Simpan Perubahan
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex gap-3.5">
                        <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700 border border-slate-200 shrink-0">
                          {item.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-xs text-slate-800 tracking-tight leading-none">
                              {item.name}
                            </span>
                            {isCurrentUser && (
                              <span className="bg-indigo-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider scale-90">
                                Anda
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 block break-all">
                            {item.email}
                          </span>
                          <div className="pt-1.5 flex items-center gap-2 flex-wrap">
                            {renderRoleBadge(item.role)}
                            {item.lastLogin && (
                              <span className="text-[9px] text-slate-400 font-medium">
                                Login: {new Date(item.lastLogin).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {hasManagePermission && (!isDefaultSuperadmin || isCurrentUser) && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => startEditUser(item)}
                            title="Edit User"
                            className="p-2 hover:bg-slate-50 text-slate-400 hover:text-indigo-600 rounded-xl border border-slate-100 cursor-pointer transition-all"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {!isCurrentUser && !isDefaultSuperadmin && (
                            <button
                              onClick={() => setUserToDelete(item)}
                              title="Hapus Akses"
                              className="p-2 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-xl border border-slate-100 cursor-pointer transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredUsers.length === 0 && (
              <div className="col-span-full py-12 text-center text-slate-400 bg-slate-50/50 border border-dashed border-slate-200 rounded-2xl">
                <Search className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600">Tidak ada pengguna yang cocok</p>
                <p className="text-[10px] text-slate-400 mt-1">Coba gunakan kata kunci pencarian lainnya.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB TAB: PREFIX AGENDA */}
      {activeSubTab === 'prefixes' && (
        <div className="space-y-6 max-w-2xl">
          <div>
            <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Kustomisasi ID Agenda</h4>
            <p className="text-xs text-slate-400 mt-1">
              Atur format atau prefiks penomoran otomatis No. Agenda untuk mempermudah klasifikasi pengarsipan sekolah.
            </p>
          </div>

          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-xs space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                    <span className="p-1 bg-blue-50 text-blue-600 rounded">
                      <Mail className="w-3 h-3" />
                    </span>
                    Prefiks Surat Masuk
                  </label>
                  <input
                    type="text"
                    value={tempMasukPrefix}
                    disabled={!hasManagePermission}
                    onChange={(e) => setTempMasukPrefix(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500"
                    placeholder="Contoh: LL1M-"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">
                    Mulai Dari Nomor (Surat Masuk)
                  </label>
                  <input
                    type="number"
                    value={tempMasukStartNum}
                    disabled={!hasManagePermission}
                    onChange={(e) => setTempMasukStartNum(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500"
                    min={1}
                  />
                  <span className="text-[10px] text-slate-400 mt-1.5 block">
                    Saran No. Agenda berikutnya:{' '}
                    <span className="font-mono font-bold text-blue-600">
                      {tempMasukPrefix}{String(tempMasukStartNum).padStart(3, '0')}
                    </span>
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                    <span className="p-1 bg-indigo-50 text-indigo-600 rounded">
                      <Send className="w-3 h-3" />
                    </span>
                    Prefiks Surat Keluar
                  </label>
                  <input
                    type="text"
                    value={tempKeluarPrefix}
                    disabled={!hasManagePermission}
                    onChange={(e) => setTempKeluarPrefix(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                    placeholder="Contoh: LL1K-"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">
                    Mulai Dari Nomor (Surat Keluar)
                  </label>
                  <input
                    type="number"
                    value={tempKeluarStartNum}
                    disabled={!hasManagePermission}
                    onChange={(e) => setTempKeluarStartNum(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                    min={1}
                  />
                  <span className="text-[10px] text-slate-400 mt-1.5 block">
                    Saran No. Agenda berikutnya:{' '}
                    <span className="font-mono font-bold text-indigo-600">
                      {tempKeluarPrefix}{String(tempKeluarStartNum).padStart(3, '0')}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {hasManagePermission ? (
              <div className="flex items-center justify-between pt-4 border-t border-slate-50">
                {prefixSaveSuccess ? (
                  <span className="text-xs font-bold text-emerald-600 flex items-center gap-1.5">
                    <Check className="w-4 h-4" /> Prefiks berhasil disimpan!
                  </span>
                ) : (
                  <span />
                )}
                <button
                  onClick={handleSavePrefixes}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-5 rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-500/10 cursor-pointer active:scale-95"
                >
                  Simpan Format No. Agenda
                </button>
              </div>
            ) : (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-100 flex gap-2 text-amber-800 text-xs font-semibold">
                <Lock className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                Hanya Superadmin atau Admin yang dapat memodifikasi pola penomoran No. Agenda.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB TAB: SPREADSHEET INTEGRATION */}
      {activeSubTab === 'spreadsheet' && (
        <div className="space-y-6 max-w-2xl">
          <div>
            <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Koneksi Basis Data Sekolah</h4>
            <p className="text-xs text-slate-400 mt-1">
              Pilih metode koneksi untuk menyimpan seluruh data kesiswaan, pendidik, dan persuratan langsung ke Google Sheets Anda.
            </p>
          </div>

          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-xs space-y-6">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Metode Koneksi Database</label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setConnectionMethod('apps_script')}
                  className={`p-4 rounded-xl border text-left transition-all flex flex-col justify-between ${
                    connectionMethod === 'apps_script'
                      ? 'border-indigo-600 bg-indigo-50/20 text-slate-800'
                      : 'border-slate-150 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`p-1.5 rounded-lg ${connectionMethod === 'apps_script' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>
                      <Sliders className="w-4 h-4" />
                    </span>
                    <span className="font-bold text-xs text-slate-800">Apps Script (Rekomendasi)</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-normal">
                    Menghubungkan via Web App Apps Script. Solusi instan untuk melewati halaman peringatan <strong>Google hasn't verified this app</strong>!
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setConnectionMethod('sheets_api')}
                  className={`p-4 rounded-xl border text-left transition-all flex flex-col justify-between ${
                    connectionMethod === 'sheets_api'
                      ? 'border-indigo-600 bg-indigo-50/20 text-slate-800'
                      : 'border-slate-150 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`p-1.5 rounded-lg ${connectionMethod === 'sheets_api' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>
                      <Database className="w-4 h-4" />
                    </span>
                    <span className="font-bold text-xs text-slate-800">Direct Sheets API (OAuth)</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-normal">
                    Menggunakan API Google Sheets langsung dari browser. Memerlukan login akun Google dengan otorisasi penuh di layar login.
                  </p>
                </button>
              </div>
            </div>

            {connectionMethod === 'apps_script' ? (
              <div className="space-y-4 pt-2">
                <div className="space-y-2">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">URL Web App Google Apps Script</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={tempAppsScriptUrl}
                      onChange={(e) => setTempAppsScriptUrl(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                      placeholder="https://script.google.com/macros/s/.../exec"
                    />
                    <button
                      type="button"
                      onClick={handleTestPanelConnection}
                      disabled={isTestingInPanel}
                      className="px-4 bg-slate-100 hover:bg-slate-200 disabled:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                    >
                      {isTestingInPanel ? 'Menguji...' : 'Uji Koneksi'}
                    </button>
                  </div>
                  {panelTestResult && (
                    <div className={`p-3 rounded-xl text-xs leading-relaxed border ${
                      panelTestResult.success 
                        ? 'bg-emerald-50 border-emerald-150 text-emerald-800' 
                        : 'bg-rose-50 border-rose-150 text-rose-800'
                    }`}>
                      <div className="font-extrabold uppercase text-[10px] tracking-wider mb-0.5">
                        {panelTestResult.success ? '✓ Koneksi Berhasil' : '✗ Koneksi Gagal'}
                      </div>
                      <span className="whitespace-pre-line leading-relaxed font-medium">{panelTestResult.message}</span>
                    </div>
                  )}
                </div>

                <div className="p-4 bg-indigo-50/30 rounded-xl border border-indigo-100/50 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-indigo-800 uppercase tracking-wide flex items-center gap-1">
                      <Info className="w-4 h-4" /> Panduan Pemasangan Apps Script
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyScript}
                      className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 bg-white px-2.5 py-1 rounded-lg border border-indigo-200 shadow-2xs flex items-center gap-1 transition-all cursor-pointer"
                    >
                      {copiedScript ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-600">Berhasil Disalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Kode Apps Script</span>
                        </>
                      )}
                    </button>
                  </div>

                  <ol className="text-[11px] text-slate-600 space-y-2 pl-4 list-decimal leading-relaxed">
                    <li>Buka Spreadsheet Anda di Google Sheets.</li>
                    <li>Di menu atas, klik <strong>Ekstensi (Extensions)</strong> &rarr; <strong>Apps Script</strong>.</li>
                    <li>Hapus semua kode default di editor, lalu paste kode Apps Script yang baru disalin.</li>
                    <li>Klik tombol <strong>Terapkan (Deploy)</strong> di kanan atas &rarr; pilih <strong>Penerapan baru (New deployment)</strong>.</li>
                    <li>Di jendela popup, klik ikon gerigi di samping 'Pilih jenis', lalu pilih <strong>Aplikasi web (Web app)</strong>.</li>
                    <li>Ubah <strong>Jalankan sebagai (Execute as)</strong> menjadi: <strong>Saya (email Anda)</strong>.</li>
                    <li>Ubah <strong>Yang memiliki akses (Who has access)</strong> menjadi: <strong>Siapa saja (Anyone)</strong>.</li>
                    <li>Klik tombol biru <strong>Terapkan (Deploy)</strong> dan setujui izin akun jika muncul popup otorisasi.</li>
                    <li>Salin <strong>URL Aplikasi Web (Web App URL)</strong> yang berakhiran <code className="bg-slate-100 font-mono text-[10px] px-1 rounded">/exec</code>, tempel di kolom input di atas, lalu klik <strong>Simpan Koneksi & Reload</strong> di bawah!</li>
                  </ol>
                </div>
              </div>
            ) : (
              <div className="space-y-4 pt-2">
                <div className="flex items-center gap-3 bg-slate-50 p-4 rounded-xl border border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Database className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block leading-none">Nama Spreadsheet Aktif</span>
                    <span className="font-extrabold text-xs text-slate-800 mt-1 block truncate">
                      {spreadsheetTitle}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">ID Dokumen Google Spreadsheet</label>
                  {editingSheetId ? (
                    <div className="space-y-3">
                      <input
                        type="text"
                        value={tempSheetId}
                        onChange={(e) => setTempSheetId(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                        placeholder="Masukkan ID Spreadsheet..."
                      />
                      {sheetSaveError && (
                        <p className="text-xs text-rose-600 font-semibold">{sheetSaveError}</p>
                      )}
                      <div className="flex gap-2">
                        <button
                          onClick={handleSaveSheetId}
                          disabled={isDataLoading}
                          className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md shadow-emerald-500/10"
                        >
                          <Check className="w-4 h-4" />
                          {isDataLoading ? 'Memverifikasi...' : 'Hubungkan & Sinkronkan'}
                        </button>
                        <button
                          onClick={() => {
                            setEditingSheetId(false);
                            setTempSheetId(spreadsheetId);
                            setSheetSaveError(null);
                          }}
                          className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-xl text-xs transition-all cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div className="p-3.5 bg-slate-50 border border-slate-100 rounded-xl text-xs font-mono text-slate-600 break-all select-all">
                        {spreadsheetId}
                      </div>
                      {hasManagePermission ? (
                        <div className="flex gap-3 mt-1">
                          <button
                            onClick={() => {
                              setTempSheetId(spreadsheetId);
                              setEditingSheetId(true);
                            }}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Ganti ID Spreadsheet
                          </button>
                          <a
                            href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 ml-auto"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Buka Google Sheets &rarr;
                          </a>
                        </div>
                      ) : (
                        <a
                          href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 mt-1 self-start"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Buka Google Sheets &rarr;
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="p-4 bg-blue-50/50 rounded-xl border border-blue-100/60 text-xs text-slate-600 leading-relaxed space-y-2">
                  <span className="font-extrabold text-slate-800 flex items-center gap-1">
                    <Info className="w-4 h-4 text-blue-500" />
                    Cara Mendapatkan ID Spreadsheet:
                  </span>
                  <p>
                    Buka Spreadsheet Anda, lalu perhatikan tautan (URL) di address bar browser Anda. ID Spreadsheet adalah rangkaian karakter acak panjang di antara <code className="bg-white/80 px-1 border rounded text-slate-700">/d/</code> dan <code className="bg-white/80 px-1 border rounded text-slate-700">/edit</code>.
                  </p>
                  <p className="font-semibold text-slate-500 pt-1">
                    Contoh URL: https://docs.google.com/spreadsheets/d/<span className="text-indigo-600 font-mono font-bold bg-white px-1 border rounded">1KLIBbnXEhfeXoT...</span>/edit
                  </p>
                </div>
              </div>
            )}

            {hasManagePermission && (
              <div className="flex items-center justify-between pt-4 border-t border-slate-50">
                {connectionSaveSuccess ? (
                  <span className="text-xs font-bold text-emerald-600 flex items-center gap-1.5">
                    <Check className="w-4 h-4" /> Pengaturan koneksi berhasil disimpan! Meremut ulang halaman...
                  </span>
                ) : (
                  <span />
                )}
                <button
                  onClick={handleSaveConnectionSettings}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-5 rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-500/10 cursor-pointer active:scale-95"
                >
                  Simpan Koneksi & Reload
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB TAB: SUPABASE SYNCHRONIZATION */}
      {activeSubTab === 'supabase_sync' && (
        <div className="space-y-6 max-w-2xl animate-fade-in">
          <div>
            <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Sinkronisasi Supabase &amp; Google Sheets</h4>
            <p className="text-xs text-slate-400 mt-1">
              Singkronisasikan dan selaraskan seluruh database kesiswaan, guru, persuratan, dan tabungan antara Google Sheets dan Supabase secara instan.
            </p>
          </div>

          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-xs space-y-6">
            {/* Status Card */}
            <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                getSupabaseClient() ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
              }`}>
                <RefreshCw className={`w-5 h-5 ${isSyncing ? 'animate-spin' : ''}`} />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold block leading-none">Status Integrasi Supabase</span>
                <span className="font-extrabold text-xs text-slate-800 mt-1 block">
                  {getSupabaseClient() ? 'Supabase Terhubung & Siap Sinkron' : 'Supabase Belum Terkonfigurasi'}
                </span>
              </div>
            </div>

            {getSupabaseClient() ? (
              <div className="space-y-5">
                <div className="p-4 bg-indigo-50/20 rounded-xl border border-indigo-100/50 text-xs text-slate-600 leading-relaxed space-y-3">
                  <span className="font-extrabold text-indigo-800 flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-indigo-600" />
                    Bagaimana Sinkronisasi Ini Bekerja?
                  </span>
                  <ol className="list-decimal pl-4 space-y-1.5 text-slate-500">
                    <li>Data <strong>Siswa</strong> &amp; <strong>Guru</strong> diunggah (upsert) dari Google Sheets ke Supabase.</li>
                    <li>Data <strong>Surat Masuk</strong> &amp; <strong>Surat Keluar</strong> diselaraskan <strong>2-Arah (Bidirectional)</strong> — data baru dari kedua sisi akan saling mengisi.</li>
                    <li>Sistem mencatat jejak aktivitas ke dalam tabel <strong>Audit Log</strong> Google Sheets secara otomatis setelah sukses.</li>
                  </ol>
                </div>

                {/* Progress Bar & Logs */}
                {(isSyncing || syncLogs.length > 0) && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                        <span>Kemajuan Sinkronisasi</span>
                        <span>{syncProgress}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div 
                          className="bg-indigo-600 h-full transition-all duration-300" 
                          style={{ width: `${syncProgress}%` }}
                        />
                      </div>
                    </div>

                    {/* Console Emulator */}
                    <div className="space-y-1.5">
                      <span className="block text-[10px] font-black uppercase tracking-wider text-slate-500">Log Aktivitas Real-time</span>
                      <div className="bg-slate-900 text-slate-200 p-4 rounded-xl font-mono text-[10px] h-48 overflow-y-auto space-y-1.5 border border-slate-950 shadow-inner">
                        {syncLogs.map((log, idx) => {
                          let color = 'text-slate-300';
                          if (log.startsWith('✓') || log.includes('[OK]')) color = 'text-emerald-400';
                          if (log.includes('[WARNING]')) color = 'text-amber-400';
                          if (log.includes('[FATAL ERROR]')) color = 'text-rose-400';
                          if (log.includes('[STEP')) color = 'text-indigo-300';
                          return (
                            <div key={idx} className={color}>
                              {log}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Outcome Alerts */}
                {syncResult && (
                  <div className={`p-4 rounded-xl border text-xs leading-relaxed space-y-1 ${
                    syncResult.success 
                      ? 'bg-emerald-50 border-emerald-150 text-emerald-800' 
                      : 'bg-rose-50 border-rose-150 text-rose-800'
                  }`}>
                    <div className="font-extrabold uppercase text-[10px] tracking-wider">
                      {syncResult.success ? '✓ Selesai!' : '✗ Sinkronisasi Gagal'}
                    </div>
                    <p className="font-medium">{syncResult.message}</p>
                  </div>
                )}

                {/* Trigger Button */}
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleTriggerSync}
                    disabled={isSyncing}
                    className="w-full md:w-auto bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white py-2.5 px-6 rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-500/10 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                    {isSyncing ? 'Menyinkronkan Data...' : 'Mulai Sinkronisasi Sekarang'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-rose-50/50 rounded-xl border border-rose-100/60 text-xs text-rose-800 space-y-2 leading-relaxed">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  Kredensial Supabase Tidak Ditemukan!
                </p>
                <p className="text-rose-700 font-medium text-[11px]">
                  Harap masukkan variabel <code className="font-mono bg-white/70 px-1 border border-rose-200 rounded">VITE_SUPABASE_URL</code> dan <code className="font-mono bg-white/70 px-1 border border-rose-200 rounded">VITE_SUPABASE_ANON_KEY</code> di panel <strong className="text-rose-900">Settings &rarr; Secrets</strong> di AI Studio Anda terlebih dahulu untuk mengaktifkan integrasi database Supabase.
                </p>
              </div>
            )}

            {/* Offline Script Section */}
            <div className="p-5 bg-slate-50 border border-slate-100 rounded-xl space-y-3">
              <span className="text-[10px] font-black uppercase text-slate-800 tracking-wider block">Script Sinkronisasi Lokal / CLI</span>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Anda juga dapat menjalankan sinkronisasi secara manual dari terminal server/komputer lokal menggunakan script TypeScript terintegrasi dengan perintah berikut:
              </p>
              <div className="p-3 bg-slate-900 text-slate-300 rounded-xl font-mono text-xs border border-slate-950 flex items-center justify-between select-all">
                <span>npm run sync-supabase</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB TAB: PWA & SERVICE WORKER CACHE */}
      {activeSubTab === 'pwa_cache' && (
        <div className="space-y-6 max-w-2xl animate-fade-in">
          <div>
            <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Teknologi PWA &amp; Cache Service Worker</h4>
            <p className="text-xs text-slate-400 mt-1">
              Manajemen cache browser tingkat lanjut untuk performa kilat dan mode offline 100% tanpa jaringan.
            </p>
          </div>

          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-xs space-y-6">
            {/* Status Card */}
            <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Cpu className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold block leading-none">Status Service Worker</span>
                <span className="font-extrabold text-xs text-slate-800 mt-1 block">
                  {'serviceWorker' in navigator ? 'Service Worker Aktif & Multi-Tier Caching Dioptimalkan' : 'Browser Tidak Mendukung Service Worker'}
                </span>
              </div>
            </div>

            {/* Architecture Details */}
            <div className="p-4 bg-blue-50/30 rounded-xl border border-blue-100 text-xs text-slate-600 leading-relaxed space-y-3">
              <span className="font-extrabold text-blue-900 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-blue-600" />
                Arsitektur Cache Service Worker EduMaster
              </span>
              <ul className="space-y-2 text-slate-600">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0"></span>
                  <div>
                    <strong className="text-slate-800">App Shell &amp; Navigasi (Network First &rarr; Cache Fallback):</strong> Dokumen aplikasi selalu dapat dimuat saat offline dengan navigasi instan.
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0"></span>
                  <div>
                    <strong className="text-slate-800">Static Bundles &amp; Script (Cache First + Background Revalidation):</strong> File Javascript, CSS, dan WebAssembly dilayani seketika dari memori cache.
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0"></span>
                  <div>
                    <strong className="text-slate-800">Dynamic Asset Caching &amp; Auto Trim (FIFO):</strong> Ikon dan aset dinamis dibatasi kuotanya secara otomatis agar tidak membebani memori penyimpanan perangkat.
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0"></span>
                  <div>
                    <strong className="text-slate-800">External Fonts &amp; CDN (Stale-While-Revalidate):</strong> Font antarmuka tetap tampil konsisten meskipun jaringan seluler lambat atau mati.
                  </div>
                </li>
              </ul>
            </div>

            {/* Cache Diagnostics Summary */}
            <div className="p-5 bg-slate-50 border border-slate-100 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-slate-800 tracking-wider flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-indigo-600" />
                  Status Penyimpanan Cache Data Offline (IndexedDB + LocalStorage)
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                  Aktif &amp; Terproteksi
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                <div className="p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Data Pengguna</div>
                  <div className="text-base font-extrabold text-indigo-600 mt-0.5">{users.length} Akun</div>
                </div>
                <div className="p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Data Siswa</div>
                  <div className="text-base font-extrabold text-slate-800 mt-0.5">{siswa?.length || 0} Siswa</div>
                </div>
                <div className="p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Data Guru</div>
                  <div className="text-base font-extrabold text-slate-800 mt-0.5">{guru?.length || 0} Guru</div>
                </div>
                <div className="p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Surat Masuk</div>
                  <div className="text-base font-extrabold text-slate-800 mt-0.5">{suratMasuk?.length || 0} Arsip</div>
                </div>
                <div className="p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Surat Keluar</div>
                  <div className="text-base font-extrabold text-slate-800 mt-0.5">{suratKeluar?.length || 0} Arsip</div>
                </div>
                <div className="p-3 bg-white border border-slate-150 rounded-xl shadow-2xs">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Koneksi Cache</div>
                  <div className="text-xs font-bold text-emerald-600 mt-1">Sinkron Offline</div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  disabled={isRestoringLocalCache}
                  onClick={async () => {
                    setIsRestoringLocalCache(true);
                    setCacheRestoreSuccess(false);
                    try {
                      await persistAllDataLocally({
                        siswa: siswa || [],
                        guru: guru || [],
                        suratMasuk: suratMasuk || [],
                        suratKeluar: suratKeluar || [],
                        users: users || []
                      });
                      localStorage.setItem('edumaster_users', JSON.stringify(users));
                      setCacheRestoreSuccess(true);
                      setTimeout(() => setCacheRestoreSuccess(false), 4000);
                    } catch (e) {
                      console.error('Error restoring local cache:', e);
                    } finally {
                      setIsRestoringLocalCache(false);
                    }
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white py-2 px-4 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRestoringLocalCache ? 'animate-spin' : ''}`} />
                  {isRestoringLocalCache ? 'Memperbarui Cache...' : 'Periksa & Segarkan Cache Offline'}
                </button>
              </div>

              {cacheRestoreSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-150 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  Seluruh data kesiswaan, guru, surat, dan pengguna berhasil diverifikasi &amp; disimpan ulang di cache lokal!
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="pt-2 space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    await forceUpdatePwa();
                  }}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Perbarui Cache &amp; Muat Ulang Versi Terbaru
                </button>

                <button
                  type="button"
                  disabled={isClearingCache}
                  onClick={async () => {
                    setIsClearingCache(true);
                    setCacheClearSuccess(false);
                    try {
                      const success = await clearPwaCache();
                      if (success) {
                        setCacheClearSuccess(true);
                        setTimeout(() => setCacheClearSuccess(false), 4000);
                      }
                    } finally {
                      setIsClearingCache(false);
                    }
                  }}
                  className="flex-1 bg-slate-100 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 border border-slate-200 text-slate-700 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4 text-slate-400 group-hover:text-rose-600" />
                  {isClearingCache ? 'Membersihkan Cache...' : 'Bersihkan Cache Service Worker'}
                </button>
              </div>

              {cacheClearSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-150 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  Seluruh ruang penyimpanan cache Service Worker telah berhasil dibersihkan!
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: TAMBAH USER BARU */}
      {showAddUserModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-100 overflow-hidden transform transition-all">
            <form onSubmit={handleAddUserSubmit}>
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-black uppercase text-slate-900 tracking-tight flex items-center gap-2">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                    <UserPlus className="w-4 h-4" />
                  </span>
                  Tambah Hak Akses Pengguna
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="p-1.5 hover:bg-slate-50 text-slate-400 hover:text-slate-600 rounded-xl"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                {userAddError && (
                  <div className="p-3 bg-rose-50 text-rose-600 font-semibold text-xs rounded-xl border border-rose-100">
                    {userAddError}
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Nama Pengguna</label>
                  <input
                    type="text"
                    required
                    placeholder="Nama Lengkap (Contoh: Jane Doe, S.Pd.)"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Email Akun</label>
                  <input
                    type="email"
                    required
                    placeholder="contoh@guru.sd.belajar.id atau email lainnya"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Password Login</label>
                  <input
                    type="text"
                    required
                    placeholder="Ketik password untuk akun ini"
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Peran / Hak Akses</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as AppUserRole)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                  >
                    <option value="Superadmin">Superadmin (Akses Penuh)</option>
                    <option value="Admin">Admin (Akses Kelola Data & Format)</option>
                    <option value="Kepala Sekolah">Kepala Sekolah (Akses Lihat Laporan & Statistik)</option>
                    <option value="Guru">Guru / Pendidik (Akses Baca-Tulis Kelas)</option>
                  </select>
                </div>
              </div>

              <div className="p-6 bg-slate-50 border-t border-slate-100 flex gap-3">
                <button
                  type="submit"
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-xs transition-all shadow-md shadow-indigo-500/15 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Tambah & Izinkan Akses
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold rounded-xl text-xs transition-all cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS USER */}
      {userToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-150 space-y-4 animate-scale-in">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">Hapus Akses Pengguna?</h4>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Apakah Anda yakin ingin menghapus akses untuk pengguna <strong className="text-slate-700">{userToDelete.name}</strong> (<span className="font-mono text-[10px]">{userToDelete.email}</span>)? Mereka tidak akan bisa masuk ke dalam aplikasi ini lagi.
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteUser(userToDelete.id);
                  setUserToDelete(null);
                }}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  );
}
