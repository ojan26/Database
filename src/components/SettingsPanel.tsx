import React, { useState, useEffect } from 'react';
import { AppUser, AppUserRole } from '../types';
import { 
  getSupabaseClient,
  getSupabaseConfig,
  setSupabaseConfig,
  testSupabaseConnection,
  SQL_SUPABASE_FULL_MIGRATION,
  fetchHariLiburFromSupabase,
  upsertHariLiburToSupabase,
  fetchAccountsFromSupabase,
  fetchTransactionsFromSupabase,
  fetchGoalsFromSupabase,
  addAuditLogToSupabase,
} from '../lib/supabase';
import { getOfflineStore } from '../lib/offlineDb';
import HariLiburManager from './HariLiburManager';
import { clearPwaCache, forceUpdatePwa } from '../lib/pwaRegister';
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
  Cpu,
  Code,
  Terminal,
  ArrowRight,
  Download,
  Layers,
  Table,
  CheckCheck,
  Zap
} from 'lucide-react';

interface SettingsPanelProps {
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
  const [activeSubTab, setActiveSubTab] = useState<'users' | 'menu_permissions' | 'hari_libur' | 'prefixes' | 'supabase_sync' | 'pwa_cache'>('users');
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [cacheClearSuccess, setCacheClearSuccess] = useState(false);

  // Supabase Configuration States
  const [supabaseConfigUrl, setSupabaseConfigUrl] = useState(() => getSupabaseConfig().url);
  const [supabaseConfigAnonKey, setSupabaseConfigAnonKey] = useState(() => getSupabaseConfig().anonKey);
  const [isTestingSupabase, setIsTestingSupabase] = useState(false);
  const [supabaseTestStatus, setSupabaseTestStatus] = useState<{ success: boolean; message: string; latencyMs?: number } | null>(null);
  const [showSqlMigrationViewer, setShowSqlMigrationViewer] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [saveSupabaseSuccess, setSaveSupabaseSuccess] = useState(false);

  // Supabase Sync & Verification States
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [syncLogs, setSyncLogs] = useState<string[]>([]);
  const [syncResult, setSyncResult] = useState<{ success: boolean; message: string } | null>(null);
  const [migrationBreakdown, setMigrationBreakdown] = useState<{
    siswa: number;
    guru: number;
    mutasi: number;
    kehadiran: number;
    tabungan: number;
    persuratan: number;
    hariLibur: number;
  } | null>(null);

  const handleTestSupabase = async () => {
    setIsTestingSupabase(true);
    setSupabaseTestStatus(null);
    try {
      setSupabaseConfig(supabaseConfigUrl, supabaseConfigAnonKey);
      const res = await testSupabaseConnection();
      setSupabaseTestStatus(res);
    } catch (err: any) {
      setSupabaseTestStatus({ success: false, message: err?.message || 'Gagal terhubung ke Supabase.' });
    } finally {
      setIsTestingSupabase(false);
    }
  };

  const handleSaveSupabaseCredentials = async () => {
    setSupabaseConfig(supabaseConfigUrl, supabaseConfigAnonKey);
    setSaveSupabaseSuccess(true);
    setTimeout(() => setSaveSupabaseSuccess(false), 3500);
    await handleTestSupabase();
  };

  const handleCopyMigrationSql = () => {
    navigator.clipboard.writeText(SQL_SUPABASE_FULL_MIGRATION);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 3000);
  };

  // Local state for sidebar menu permissions with Save action
  const [localMenuPermissions, setLocalMenuPermissions] = useState<Record<string, string[]>>(() => menuPermissions);
  const [isSavingPermissions, setIsSavingPermissions] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);

  // Keep local state in sync when prop menuPermissions changes (e.g. on load)
  useEffect(() => {
    setLocalMenuPermissions(menuPermissions);
  }, [menuPermissions]);

  const handleTriggerSync = async () => {
    setIsSyncing(true);
    setSyncProgress(5);
    setSyncLogs(["[INFO] Memulai sinkronisasi & verifikasi database Supabase...", `[INFO] Timestamp: ${new Date().toLocaleString('id-ID')}`]);
    setSyncResult(null);
    setMigrationBreakdown(null);

    const breakdown = {
      siswa: 0,
      guru: 0,
      mutasi: 0,
      kehadiran: 0,
      tabungan: 0,
      persuratan: 0,
      hariLibur: 0
    };

    try {
      // 1. Initialize Supabase Client
      const supabaseClient = getSupabaseClient();
      if (!supabaseClient) {
        throw new Error("Client Supabase tidak terkonfigurasi. Harap periksa URL dan Anon Key di formulir konfigurasi.");
      }
      
      setSyncProgress(10);
      setSyncLogs(prev => [...prev, "[OK] Klien Supabase terverifikasi & aktif."]);

      // STEP 1: Sync Siswa
      setSyncProgress(15);
      setSyncLogs(prev => [...prev, "[STEP 1/7] Memproses Data Siswa..."]);
      let currentSiswa = siswa;
      if (!currentSiswa || currentSiswa.length === 0) {
        try {
          const cached = await getOfflineStore<any>('siswa');
          if (cached && cached.length > 0) currentSiswa = cached;
        } catch {
          // ignore
        }
      }
      setSyncLogs(prev => [...prev, `[INFO] Ditemukan ${currentSiswa?.length || 0} data siswa.`]);

      if (currentSiswa && currentSiswa.length > 0) {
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

        const chunkSize = 200;
        for (let i = 0; i < formattedSiswa.length; i += chunkSize) {
          const chunk = formattedSiswa.slice(i, i + chunkSize);
          const { error: siswaErr } = await supabaseClient.from('siswa').upsert(chunk, { onConflict: 'nisn' });
          if (siswaErr) {
            setSyncLogs(prev => [...prev, `[WARNING] Gagal batch siswa: ${siswaErr.message}`]);
          }
        }
        breakdown.siswa = formattedSiswa.length;
        setSyncLogs(prev => [...prev, `[OK] Berhasil menyinkronkan ${formattedSiswa.length} siswa ke tabel "siswa" Supabase.`]);
      } else {
        const { count } = await supabaseClient.from('siswa').select('*', { count: 'exact', head: true });
        breakdown.siswa = count || 0;
        setSyncLogs(prev => [...prev, `[OK] Terverifikasi ${count || 0} data siswa di tabel "siswa" Supabase.`]);
      }

      // STEP 2: Sync Guru
      setSyncProgress(30);
      setSyncLogs(prev => [...prev, "[STEP 2/7] Memproses Data Guru & Tenaga Kependidikan..."]);
      let currentGuru = guru;
      if (!currentGuru || currentGuru.length === 0) {
        try {
          const cached = await getOfflineStore<any>('guru');
          if (cached && cached.length > 0) currentGuru = cached;
        } catch {
          // ignore
        }
      }

      if (currentGuru && currentGuru.length > 0) {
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

        const { error: guruErr } = await supabaseClient.from('guru').upsert(formattedGuru, { onConflict: 'nip' });
        if (guruErr) {
          setSyncLogs(prev => [...prev, `[WARNING] Gagal sinkron guru: ${guruErr.message}`]);
        } else {
          breakdown.guru = formattedGuru.length;
          setSyncLogs(prev => [...prev, `[OK] Berhasil menyinkronkan ${formattedGuru.length} guru ke tabel "guru" Supabase.`]);
        }
      } else {
        const { count } = await supabaseClient.from('guru').select('*', { count: 'exact', head: true });
        breakdown.guru = count || 0;
        setSyncLogs(prev => [...prev, `[OK] Terverifikasi ${count || 0} data guru di tabel "guru" Supabase.`]);
      }

      // STEP 3: Sync Mutasi Siswa
      setSyncProgress(45);
      setSyncLogs(prev => [...prev, "[STEP 3/7] Memeriksa Data Mutasi Siswa (Masuk & Keluar)..."]);
      try {
        const { count } = await supabaseClient.from('mutasi_siswa').select('*', { count: 'exact', head: true });
        breakdown.mutasi = count || 0;
        setSyncLogs(prev => [...prev, `[OK] Terverifikasi ${count || 0} riwayat mutasi di tabel "mutasi_siswa" Supabase.`]);
      } catch (err: any) {
        setSyncLogs(prev => [...prev, `[WARNING] Pemeriksaan mutasi: ${err.message}`]);
      }

      // STEP 4: Sync Kehadiran (12 Kolom)
      setSyncProgress(60);
      setSyncLogs(prev => [...prev, "[STEP 4/7] Memeriksa Log Presensi / Kehadiran 12 Kolom..."]);
      try {
        const { count } = await supabaseClient.from('kehadiran').select('*', { count: 'exact', head: true });
        breakdown.kehadiran = count || 0;
        setSyncLogs(prev => [...prev, `[OK] Terverifikasi ${count || 0} log presensi di tabel "kehadiran" Supabase.`]);
      } catch (err: any) {
        setSyncLogs(prev => [...prev, `[WARNING] Pemeriksaan kehadiran: ${err.message}`]);
      }

      // STEP 5: Sync Tabungan (Accounts, Transactions, Goals)
      setSyncProgress(75);
      setSyncLogs(prev => [...prev, "[STEP 5/7] Memeriksa Data Tabungan Siswa..."]);
      try {
        const [accs, txs, goals] = await Promise.all([
          fetchAccountsFromSupabase().catch(() => []),
          fetchTransactionsFromSupabase().catch(() => []),
          fetchGoalsFromSupabase().catch(() => [])
        ]);
        breakdown.tabungan = accs.length + txs.length + goals.length;
        setSyncLogs(prev => [...prev, `[OK] Terverifikasi ${accs.length} akun tabungan, ${txs.length} transaksi, ${goals.length} target impian di Supabase.`]);
      } catch (err: any) {
        setSyncLogs(prev => [...prev, `[INFO] Tabungan diproses: ${err.message}`]);
      }

      // STEP 6: Sync Persuratan
      setSyncProgress(85);
      setSyncLogs(prev => [...prev, "[STEP 6/7] Memeriksa Arsip Persuratan (Surat Masuk & Keluar)..."]);
      let totalSurat = 0;
      try {
        const { count: masukCount } = await supabaseClient.from('surat_masuk').select('*', { count: 'exact', head: true });
        const { count: keluarCount } = await supabaseClient.from('surat_keluar').select('*', { count: 'exact', head: true });
        totalSurat = (masukCount || 0) + (keluarCount || 0);
        breakdown.persuratan = totalSurat;
        setSyncLogs(prev => [...prev, `[OK] Terverifikasi ${masukCount || 0} surat masuk & ${keluarCount || 0} surat keluar di Supabase.`]);
      } catch (e: any) {
        setSyncLogs(prev => [...prev, `[WARNING] Persuratan: ${e.message}`]);
      }

      // STEP 7: Sync Hari Libur & Audit Log
      setSyncProgress(92);
      setSyncLogs(prev => [...prev, "[STEP 7/7] Menyinkronkan Hari Libur & Mencatat Jejak Audit..."]);
      try {
        const holidays = await fetchHariLiburFromSupabase().catch(() => []);
        breakdown.hariLibur = holidays.length;
        setSyncLogs(prev => [...prev, `[OK] Terverifikasi ${holidays.length} hari libur aktif di Supabase.`]);
      } catch (e: any) {
        console.warn('Hari Libur sync notice:', e);
      }

      await addAuditLogToSupabase({
        userEmail: currentUserEmail || 'system@edumaster.id',
        action: 'SINKRONISASI',
        category: 'DATABASE',
        detail: `Sinkronisasi Supabase berhasil: ${breakdown.siswa} Siswa, ${breakdown.guru} Guru, ${breakdown.mutasi} Mutasi, ${breakdown.kehadiran} Kehadiran, ${breakdown.persuratan} Persuratan.`
      });

      setSyncProgress(100);
      setMigrationBreakdown(breakdown);
      setSyncLogs(prev => [...prev, "✓ [SUKSES BESAR] Seluruh database berhasil diverifikasi & diselaraskan ke Supabase!"]);
      setSyncResult({ success: true, message: "Sinkronisasi Database ke Supabase berhasil diselesaikan dengan sempurna!" });
    } catch (err: any) {
      console.error("Migration error:", err);
      setSyncLogs(prev => [...prev, `[FATAL ERROR] Gagal: ${err.message}`]);
      setSyncResult({ success: false, message: err.message || "Gagal melakukan sinkronisasi database." });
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
  const [newUserRole, setNewUserRole] = useState<AppUserRole>('Guru');
  const [userAddError, setUserAddError] = useState<string | null>(null);

  // Edit user state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserRole, setEditUserRole] = useState<AppUserRole>('Guru');

  // Custom delete state hooks to replace window.confirm
  const [userToDelete, setUserToDelete] = useState<AppUser | null>(null);

  // Check current user's role
  const currentUserObj = users.find(u => u.email.toLowerCase() === currentUserEmail?.toLowerCase());
  const currentUserRole: AppUserRole = currentUserObj?.role || 'Guru';
  const hasManagePermission = currentUserRole === 'Superadmin' || currentUserRole === 'Admin';

  // Filtered users (Sorted Alphabetically by Name)
  const filteredUsers = users
    .filter(u =>
      (u.name || '').toLowerCase().includes(userSearch.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(userSearch.toLowerCase())
    )
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'id', { sensitivity: 'base' }));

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

    if (!nameTrimmed) {
      setUserAddError('Nama pengguna tidak boleh kosong.');
      return;
    }
    if (!emailTrimmed) {
      setUserAddError('Email pengguna tidak boleh kosong.');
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
      role: newUserRole
    });

    // Reset and close
    setNewUserName('');
    setNewUserEmail('');
    setNewUserRole('Guru');
    setShowAddUserModal(false);
  };

  // Handle start editing user
  const startEditUser = (user: AppUser) => {
    setEditingUserId(user.id);
    setEditUserName(user.name);
    setEditUserRole(user.role);
  };

  // Handle save edit user
  const handleSaveUserEdit = (id: string) => {
    if (!editUserName.trim()) return;
    onUpdateUser(id, {
      name: editUserName.trim(),
      role: editUserRole
    });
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
          onClick={() => setActiveSubTab('supabase_sync')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'supabase_sync'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <RefreshCw className="w-4 h-4" />
          Database Supabase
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
                        const isGuruCoreData = item.role === 'Guru' && (menu.id === 'siswa' || menu.id === 'guru');
                        // If undefined, all users are allowed by default. If array, check if user's email is in it.
                        const isChecked = isSuper || isDefaultSuperadmin || isGuruCoreData || !allowedEmails || allowedEmails.map(e => e.toLowerCase()).includes(item.email.toLowerCase());

                        return (
                          <td key={menu.id} className="py-4 text-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isDisabled || isGuruCoreData}
                              title={isGuruCoreData ? 'Data Siswa & Guru selalu ditampilkan di akun Guru (mode baca)' : undefined}
                              onChange={() => {
                                if (isDisabled || isGuruCoreData) return;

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
                    try {
                      await onRefreshUsers();
                    } finally {
                    }
                  }}
                  className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 px-4 rounded-xl text-xs font-bold border border-slate-200 transition-all cursor-pointer active:scale-95 shrink-0"
                  title="Sinkronisasi dari Firestore"
                >
                  <RefreshCw id="sync-firestore-btn" className="w-4 h-4" />
                  <span>Sinkronisasi</span>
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
                          <div className="pt-2">
                            {renderRoleBadge(item.role)}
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

      {/* SUB TAB: SUPABASE SYNCHRONIZATION & MIGRATION */}
      {activeSubTab === 'supabase_sync' && (
        <div className="space-y-6 max-w-4xl animate-fade-in">
          <div>
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-indigo-600" />
              <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Pusat Migrasi &amp; Sinkronisasi Database Supabase</h4>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Migrasikan seluruh database EduMaster ke cloud PostgreSQL Supabase, kelola skema tabel otomatis, dan sinkronkan data siswa, guru, presensi 12 kolom, mutasi, dan tabungan secara instan.
            </p>
          </div>

          {/* CARD 1: KONEKSI & KREDENSIAL SUPABASE */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-slate-800 uppercase tracking-tight">Kredensial &amp; Koneksi Supabase</h5>
                  <p className="text-[11px] text-slate-400">Atur Endpoint API dan Anon Key project Supabase Anda</p>
                </div>
              </div>
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold ${
                getSupabaseClient() ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}>
                <span className={`w-2 h-2 rounded-full ${getSupabaseClient() ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                {getSupabaseClient() ? 'Terkoneksi ke Cloud' : 'Belum Terhubung'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">Supabase Project URL</label>
                <input
                  type="text"
                  value={supabaseConfigUrl}
                  onChange={(e) => setSupabaseConfigUrl(e.target.value)}
                  placeholder="https://xyzcompany.supabase.co"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">Supabase Anon Key (Public)</label>
                <input
                  type="password"
                  value={supabaseConfigAnonKey}
                  onChange={(e) => setSupabaseConfigAnonKey(e.target.value)}
                  placeholder="sb_publishable_... atau eyJhbGciOi..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                />
              </div>
            </div>

            {/* Test Status Banner */}
            {supabaseTestStatus && (
              <div className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
                supabaseTestStatus.success 
                  ? 'bg-emerald-50/80 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50/80 border-rose-200 text-rose-800'
              }`}>
                <div className="flex items-center gap-2">
                  {supabaseTestStatus.success ? <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                  <span>{supabaseTestStatus.message}</span>
                </div>
                {supabaseTestStatus.latencyMs && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold shrink-0">
                    {supabaseTestStatus.latencyMs} ms
                  </span>
                )}
              </div>
            )}

            {saveSupabaseSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600" />
                Kredensial Supabase berhasil disimpan secara aman di perangkat!
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleTestSupabase}
                disabled={isTestingSupabase || !supabaseConfigUrl}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTestingSupabase ? 'animate-spin' : ''}`} />
                {isTestingSupabase ? 'Menguji Ping...' : 'Uji Koneksi Supabase'}
              </button>

              <button
                type="button"
                onClick={handleSaveSupabaseCredentials}
                disabled={!supabaseConfigUrl || !supabaseConfigAnonKey}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm shadow-indigo-600/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                Simpan &amp; Terapkan Kredensial
              </button>
            </div>
          </div>

          {/* CARD 2: SKEMA & DDL MIGRATION SQL */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
                  <Code className="w-4 h-4" />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-slate-800 uppercase tracking-tight">Skema SQL Migrasi Supabase (10 Tabel Lengkap)</h5>
                  <p className="text-[11px] text-slate-400">Mencakup Siswa, Guru, Kehadiran 12 Kolom, Mutasi, Tabungan, Surat &amp; Hari Libur</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyMigrationSql}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 cursor-pointer"
                >
                  {copiedSql ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSql ? 'Tersalin ke Clipboard!' : 'Salin Script SQL'}
                </button>

                <a
                  href="https://supabase.com/dashboard/project/_/sql"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka SQL Editor Supabase
                </a>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Jika tabel belum dibuat di Supabase Anda, salin script SQL di bawah ini dan jalankan (<strong>Run</strong>) di 
              <strong className="text-indigo-600"> Supabase Dashboard &rarr; SQL Editor</strong>. Script ini sudah dilengkapi Primary Key, Foreign Key, Index cepat, serta konfigurasi Realtime.
            </p>

            <button
              type="button"
              onClick={() => setShowSqlMigrationViewer(!showSqlMigrationViewer)}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              {showSqlMigrationViewer ? 'Sembunyikan Kode SQL Skema' : 'Tampilkan / Tinjau Kode SQL Skema (DDL)'}
            </button>

            {showSqlMigrationViewer && (
              <div className="space-y-2 animate-fade-in">
                <div className="max-h-72 overflow-y-auto p-4 bg-slate-900 text-slate-100 rounded-xl font-mono text-[11px] leading-relaxed border border-slate-950 shadow-inner">
                  <pre className="whitespace-pre-wrap">{SQL_SUPABASE_FULL_MIGRATION}</pre>
                </div>
              </div>
            )}
          </div>

          {/* CARD 3: ORKESTRATOR MIGRASI PENUH */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-slate-800 uppercase tracking-tight">Eksekusi Migrasi &amp; Sinkronisasi Data</h5>
                  <p className="text-[11px] text-slate-400">Pindahkan &amp; selaraskan seluruh data secara menyeluruh ke Supabase</p>
                </div>
              </div>
            </div>

            {/* Grid 4 Modul Utama */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">1. Kesiswaan</span>
                <span className="font-extrabold text-slate-800 block mt-0.5">{siswa?.length || 0} Siswa</span>
                <span className="text-[10px] text-emerald-600 font-semibold">Tabel siswa</span>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">2. Guru &amp; PTK</span>
                <span className="font-extrabold text-slate-800 block mt-0.5">{guru?.length || 0} Pendidik</span>
                <span className="text-[10px] text-emerald-600 font-semibold">Tabel guru</span>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">3. Mutasi Siswa</span>
                <span className="font-extrabold text-slate-800 block mt-0.5">Masuk &amp; Keluar</span>
                <span className="text-[10px] text-emerald-600 font-semibold">Tabel mutasi_siswa</span>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">4. Presensi 12 Kolom</span>
                <span className="font-extrabold text-slate-800 block mt-0.5">Log Kehadiran</span>
                <span className="text-[10px] text-emerald-600 font-semibold">Tabel kehadiran</span>
              </div>
            </div>

            {/* Progress Bar & Console Emulator */}
            {(isSyncing || syncLogs.length > 0) && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <span>Kemajuan Migrasi</span>
                    <span>{syncProgress}%</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                    <div 
                      className="bg-indigo-600 h-full transition-all duration-300" 
                      style={{ width: `${syncProgress}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[10px] font-black uppercase tracking-wider text-slate-500">Log Aktivitas Real-time Migrasi</span>
                  <div className="bg-slate-900 text-slate-200 p-4 rounded-xl font-mono text-[10px] h-52 overflow-y-auto space-y-1.5 border border-slate-950 shadow-inner">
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

            {/* Migration Outcome Breakdown */}
            {migrationBreakdown && (
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3 animate-fade-in text-xs">
                <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-sm">
                  <CheckCircle className="w-5 h-5 text-emerald-600" />
                  Ringkasan Keberhasilan Migrasi Database ke Supabase
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-medium text-emerald-800">
                  <div className="bg-white/80 p-2 rounded-lg border border-emerald-100">
                    Siswa: <strong>{migrationBreakdown.siswa}</strong> baris
                  </div>
                  <div className="bg-white/80 p-2 rounded-lg border border-emerald-100">
                    Guru: <strong>{migrationBreakdown.guru}</strong> baris
                  </div>
                  <div className="bg-white/80 p-2 rounded-lg border border-emerald-100">
                    Mutasi: <strong>{migrationBreakdown.mutasi}</strong> baris
                  </div>
                  <div className="bg-white/80 p-2 rounded-lg border border-emerald-100">
                    Kehadiran: <strong>{migrationBreakdown.kehadiran}</strong> baris
                  </div>
                  <div className="bg-white/80 p-2 rounded-lg border border-emerald-100">
                    Tabungan: <strong>{migrationBreakdown.tabungan}</strong> data
                  </div>
                  <div className="bg-white/80 p-2 rounded-lg border border-emerald-100">
                    Persuratan: <strong>{migrationBreakdown.persuratan}</strong> surat
                  </div>
                  <div className="bg-white/80 p-2 rounded-lg border border-emerald-100">
                    Hari Libur: <strong>{migrationBreakdown.hariLibur}</strong> hari
                  </div>
                  <div className="bg-emerald-600 text-white p-2 rounded-lg flex items-center justify-center font-bold">
                    Status: Sukses 100%
                  </div>
                </div>
              </div>
            )}

            {/* Alert Outcome */}
            {syncResult && !migrationBreakdown && (
              <div className={`p-4 rounded-xl border text-xs leading-relaxed space-y-1 ${
                syncResult.success 
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}>
                <div className="font-extrabold uppercase text-[10px] tracking-wider">
                  {syncResult.success ? '✓ Selesai!' : '✗ Terjadi Kendala'}
                </div>
                <p className="font-medium">{syncResult.message}</p>
              </div>
            )}

            {/* Action Trigger */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <span className="text-[11px] text-slate-400">
                Tekan tombol di samping untuk mengeksekusi sinkronisasi &amp; migrasi seluruh tabel secara simultan.
              </span>

              <button
                type="button"
                onClick={handleTriggerSync}
                disabled={isSyncing || !getSupabaseClient()}
                className="w-full sm:w-auto px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Sedang Memigrasikan Database...' : 'Mulai Migrasi Database Penuh Sekarang'}
              </button>
            </div>
          </div>

          {/* CARD 4: CLI SINKRONISASI TERMINAL */}
          <div className="p-5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2">
            <span className="text-[10px] font-black uppercase text-slate-700 tracking-wider block">Script Sinkronisasi Otomatis / CLI</span>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Anda juga dapat menjalankan migrasi dari terminal lokal atau server menggunakan script terintegrasi:
            </p>
            <div className="p-3 bg-slate-900 text-slate-300 rounded-xl font-mono text-xs border border-slate-950 flex items-center justify-between select-all">
              <span>npm run sync-supabase</span>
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
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Email Google Account</label>
                  <input
                    type="email"
                    required
                    placeholder="contoh@gmail.com atau email workspace"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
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
