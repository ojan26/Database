import { useState, useEffect, useMemo } from 'react';
import { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
const logoIcon = "/ICON.webp";
import { Siswa, Guru, ValidationError, SuratMasuk, SuratKeluar, AppUser } from './types';
import {
  initAuth,
  googleSignIn,
  logout,
} from './lib/firebase';
import {
  DEFAULT_SPREADSHEET_ID,
  getSpreadsheetMetadata,
  ensureRequiredSheets,
  fetchSiswa,
  fetchGuru,
  fetchSuratMasuk,
  fetchSuratKeluar,
  addSiswa,
  updateSiswa,
  addGuru,
  updateGuru,
  addSuratMasuk,
  updateSuratMasuk,
  addSuratKeluar,
  updateSuratKeluar,
  deleteRow,
} from './lib/sheets';
import { validateData } from './utils/validation';
import Dashboard from './components/Dashboard';
import SiswaTable from './components/SiswaTable';
import GuruTable from './components/GuruTable';
import SuratMasukTable from './components/SuratMasukTable';
import SuratKeluarTable from './components/SuratKeluarTable';
import SettingsPanel from './components/SettingsPanel';
import NotificationCenter from './components/NotificationCenter';
import {
  Database,
  GraduationCap,
  Users,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Sparkles,
  ExternalLink,
  Edit3,
  Check,
  AlertTriangle,
  Menu,
  X,
  Mail,
  Send,
  Settings,
} from 'lucide-react';

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  // Spreadsheet state
  const [spreadsheetId, setSpreadsheetId] = useState(DEFAULT_SPREADSHEET_ID);
  const [isEditingSheetId, setIsEditingSheetId] = useState(false);
  const [tempSheetId, setTempSheetId] = useState(DEFAULT_SPREADSHEET_ID);
  const [spreadsheetTitle, setSpreadsheetTitle] = useState('Memuat Spreadsheet...');
  const [sheetMetadata, setSheetMetadata] = useState<any>(null);

  // Core Master Data
  const [siswa, setSiswa] = useState<Siswa[]>([]);
  const [guru, setGuru] = useState<Guru[]>([]);
  const [suratMasuk, setSuratMasuk] = useState<SuratMasuk[]>([]);
  const [suratKeluar, setSuratKeluar] = useState<SuratKeluar[]>([]);

  // App statuses
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'siswa' | 'guru' | 'surat_masuk' | 'surat_keluar' | 'settings'>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Prefixes for No. Agenda
  const [suratMasukPrefix, setSuratMasukPrefix] = useState<string>(() => {
    return localStorage.getItem('edumaster_surat_masuk_prefix') || 'LL1M-';
  });
  const [suratKeluarPrefix, setSuratKeluarPrefix] = useState<string>(() => {
    return localStorage.getItem('edumaster_surat_keluar_prefix') || 'LL1K-';
  });

  // Users state with pre-seeded data including ahmadfawzanrohman@gmail.com, fazan.syl@gmail.com, and fasen.syl@gmail.com
  const [users, setUsers] = useState<AppUser[]>(() => {
    const saved = localStorage.getItem('edumaster_users');
    let parsed: AppUser[] = [];
    let hasSaved = false;

    if (saved) {
      try {
        parsed = JSON.parse(saved) as AppUser[];
        hasSaved = true;
      } catch (e) {
        console.error('Error parsing saved users, using defaults', e);
      }
    }

    if (!hasSaved || parsed.length === 0) {
      parsed = [
        {
          id: 'ahmad-superadmin',
          name: 'Ahmad Fawzan Rohman',
          email: 'ahmadfawzanrohman@gmail.com',
          role: 'Superadmin',
          createdAt: new Date().toISOString()
        },
        {
          id: 'fasen-superadmin',
          name: 'Fasen SYL (Superadmin)',
          email: 'fasen.syl@gmail.com',
          role: 'Superadmin',
          createdAt: new Date().toISOString()
        },
        {
          id: 'fazan-superadmin',
          name: 'Fazan SYL (Superadmin)',
          email: 'fazan.syl@gmail.com',
          role: 'Superadmin',
          createdAt: new Date().toISOString()
        },
        {
          id: 'default-ks',
          name: 'Drs. H. Mulyadi (Kepala Sekolah)',
          email: 'mulyadi@sekolah.sch.id',
          role: 'Kepala Sekolah',
          createdAt: new Date().toISOString()
        },
        {
          id: 'default-admin',
          name: 'Siti Aminah, S.Pd. (Admin TU)',
          email: 'siti.tu@sekolah.sch.id',
          role: 'Admin',
          createdAt: new Date().toISOString()
        },
        {
          id: 'default-guru',
          name: 'Budi Hartono, S.Kom.',
          email: 'budi.guru@sekolah.sch.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        }
      ];
    } else {
      // Ensure ahmadfawzanrohman@gmail.com is in the list as Superadmin
      const hasAhmad = parsed.some(u => u.email.toLowerCase() === 'ahmadfawzanrohman@gmail.com');
      if (!hasAhmad) {
        parsed.unshift({
          id: 'ahmad-superadmin',
          name: 'Ahmad Fawzan Rohman',
          email: 'ahmadfawzanrohman@gmail.com',
          role: 'Superadmin',
          createdAt: new Date().toISOString()
        });
      } else {
        // Double check role is Superadmin
        parsed = parsed.map(u => u.email.toLowerCase() === 'ahmadfawzanrohman@gmail.com' ? { ...u, role: 'Superadmin' as const } : u);
      }

      // Ensure fasen.syl@gmail.com is also in the list as Superadmin (fixing the typo)
      const hasFasen = parsed.some(u => u.email.toLowerCase() === 'fasen.syl@gmail.com');
      if (!hasFasen) {
        parsed.unshift({
          id: 'fasen-superadmin',
          name: 'Fasen SYL',
          email: 'fasen.syl@gmail.com',
          role: 'Superadmin',
          createdAt: new Date().toISOString()
        });
      } else {
        // Double check role is Superadmin
        parsed = parsed.map(u => u.email.toLowerCase() === 'fasen.syl@gmail.com' ? { ...u, role: 'Superadmin' as const } : u);
      }

      // Ensure fazan.syl@gmail.com is in the list as Superadmin
      const hasFazan = parsed.some(u => u.email.toLowerCase() === 'fazan.syl@gmail.com');
      if (!hasFazan) {
        parsed.unshift({
          id: 'fazan-superadmin',
          name: 'Fazan SYL',
          email: 'fazan.syl@gmail.com',
          role: 'Superadmin',
          createdAt: new Date().toISOString()
        });
      } else {
        // Double check role is Superadmin
        parsed = parsed.map(u => u.email.toLowerCase() === 'fazan.syl@gmail.com' ? { ...u, role: 'Superadmin' as const } : u);
      }
    }

    localStorage.setItem('edumaster_users', JSON.stringify(parsed));
    return parsed;
  });

  // User management callback handlers
  const handleAddUser = (newUserData: Omit<AppUser, 'id' | 'createdAt'>) => {
    const newUser: AppUser = {
      ...newUserData,
      id: 'user-' + Date.now(),
      createdAt: new Date().toISOString()
    };
    const updated = [...users, newUser];
    setUsers(updated);
    localStorage.setItem('edumaster_users', JSON.stringify(updated));
  };

  const handleUpdateUser = (id: string, updatedFields: Partial<AppUser>) => {
    const updated = users.map(u => u.id === id ? { ...u, ...updatedFields } : u);
    setUsers(updated);
    localStorage.setItem('edumaster_users', JSON.stringify(updated));
  };

  const handleDeleteUser = (id: string) => {
    const updated = users.filter(u => u.id !== id);
    setUsers(updated);
    localStorage.setItem('edumaster_users', JSON.stringify(updated));
  };

  const handleUpdatePrefixes = (masuk: string, keluar: string) => {
    setSuratMasukPrefix(masuk);
    setSuratKeluarPrefix(keluar);
    localStorage.setItem('edumaster_surat_masuk_prefix', masuk);
    localStorage.setItem('edumaster_surat_keluar_prefix', keluar);
  };

  // Auto-open modal triggers from Quick Actions
  const [autoOpenAddSuratMasuk, setAutoOpenAddSuratMasuk] = useState(false);
  const [autoOpenAddSuratKeluar, setAutoOpenAddSuratKeluar] = useState(false);

  // AI Insight state
  const [aiInsightText, setAiInsightText] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  // 1. Initialize Firebase Auth and handle token cache
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, accessToken) => {
        setUser(currentUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsAuthChecking(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsAuthChecking(false);
      }
    );
    return () => unsubscribe();
  }, []);

  // 2. Fetch and sync data when token or spreadsheetId changes
  useEffect(() => {
    if (token && spreadsheetId) {
      loadAllData();
    }
  }, [token, spreadsheetId]);

  // Load all master data from Google Sheets
  const loadAllData = async () => {
    if (!token) return;
    setIsDataLoading(true);
    setErrorMessage(null);
    setSyncMessage('Sinkronisasi data Google Sheets...');

    try {
      // Step A: Fetch & Validate Spreadsheet Metadata
      let meta = await getSpreadsheetMetadata(token, spreadsheetId);
      setSpreadsheetTitle(meta.title);

      // Step B: Ensure the "SISWA", "GURU", "SURAT_MASUK", and "SURAT_KELUAR" sheets exist
      meta = await ensureRequiredSheets(token, spreadsheetId, meta);
      setSheetMetadata(meta);

      // Step C: Fetch rows and map them
      const [siswaList, guruList, suratMasukList, suratKeluarList] = await Promise.all([
        fetchSiswa(token, spreadsheetId),
        fetchGuru(token, spreadsheetId),
        fetchSuratMasuk(token, spreadsheetId),
        fetchSuratKeluar(token, spreadsheetId),
      ]);

      setSiswa(siswaList);
      setGuru(guruList);
      setSuratMasuk(suratMasukList);
      setSuratKeluar(suratKeluarList);
      setSyncMessage('Data berhasil disinkronkan!');
      setTimeout(() => setSyncMessage(null), 3000);
    } catch (err: any) {
      console.error(err);
      setErrorMessage(`Gagal sinkronisasi Google Sheet: ${err.message || err}`);
      setSpreadsheetTitle('Koneksi Gagal');
    } finally {
      setIsDataLoading(false);
    }
  };

  // 3. Automated Validation Scanner
  const validationErrors = useMemo(() => {
    return validateData(siswa, guru);
  }, [siswa, guru]);

  // Redirect to respective tab when selecting an entity from warning center
  const handleSelectEntity = (type: 'siswa' | 'guru' | 'surat_masuk' | 'surat_keluar', id: string) => {
    if (type === 'siswa') {
      setActiveTab('siswa');
    } else if (type === 'guru') {
      setActiveTab('guru');
    } else if (type === 'surat_masuk') {
      setActiveTab('surat_masuk');
    } else if (type === 'surat_keluar') {
      setActiveTab('surat_keluar');
    }
  };

  // 4. CRUD operations for Siswa (Students)
  const handleAddSiswa = async (student: Siswa) => {
    if (!token) return;
    setIsDataLoading(true);
    try {
      await addSiswa(token, spreadsheetId, student);
      await loadAllData(); // Refresh list to get accurate row numbers
    } catch (err: any) {
      alert(`Gagal menambahkan siswa: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateSiswa = async (student: Siswa) => {
    if (!token) return;
    setIsDataLoading(true);
    try {
      await updateSiswa(token, spreadsheetId, student);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal memperbarui siswa: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteSiswa = async (student: Siswa) => {
    if (!token || !sheetMetadata) return;
    if (!student.rowNumber) return;

    const siswaSheet = sheetMetadata.sheets.find((s: any) => s.title === 'SISWA');
    if (!siswaSheet) return;

    setIsDataLoading(true);
    try {
      await deleteRow(token, spreadsheetId, siswaSheet.id, student.rowNumber);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menghapus siswa: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 5. CRUD operations for Guru (Teachers)
  const handleAddGuru = async (teacher: Guru) => {
    if (!token) return;
    setIsDataLoading(true);
    try {
      await addGuru(token, spreadsheetId, teacher);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menambahkan guru: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateGuru = async (teacher: Guru) => {
    if (!token) return;
    setIsDataLoading(true);
    try {
      await updateGuru(token, spreadsheetId, teacher);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal memperbarui guru: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteGuru = async (teacher: Guru) => {
    if (!token || !sheetMetadata) return;
    if (!teacher.rowNumber) return;

    const guruSheet = sheetMetadata.sheets.find((s: any) => s.title === 'GURU');
    if (!guruSheet) return;

    setIsDataLoading(true);
    try {
      await deleteRow(token, spreadsheetId, guruSheet.id, teacher.rowNumber);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menghapus guru: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 5.5. CRUD operations for Surat Masuk (Incoming Mail)
  const handleAddSuratMasuk = async (surat: SuratMasuk) => {
    if (!token) return;
    setIsDataLoading(true);
    try {
      await addSuratMasuk(token, spreadsheetId, surat);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menambahkan surat masuk: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateSuratMasuk = async (surat: SuratMasuk) => {
    if (!token) return;
    setIsDataLoading(true);
    try {
      await updateSuratMasuk(token, spreadsheetId, surat);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal memperbarui surat masuk: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteSuratMasuk = async (surat: SuratMasuk) => {
    if (!token || !sheetMetadata) return;
    if (!surat.rowNumber) return;

    const smSheet = sheetMetadata.sheets.find((s: any) => s.title === 'SURAT_MASUK');
    if (!smSheet) return;

    setIsDataLoading(true);
    try {
      await deleteRow(token, spreadsheetId, smSheet.id, surat.rowNumber);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menghapus surat masuk: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 5.6. CRUD operations for Surat Keluar (Outgoing Mail)
  const handleAddSuratKeluar = async (surat: SuratKeluar) => {
    if (!token) return;
    setIsDataLoading(true);
    try {
      await addSuratKeluar(token, spreadsheetId, surat);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menambahkan surat keluar: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateSuratKeluar = async (surat: SuratKeluar) => {
    if (!token) return;
    setIsDataLoading(true);
    try {
      await updateSuratKeluar(token, spreadsheetId, surat);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal memperbarui surat keluar: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteSuratKeluar = async (surat: SuratKeluar) => {
    if (!token || !sheetMetadata) return;
    if (!surat.rowNumber) return;

    const skSheet = sheetMetadata.sheets.find((s: any) => s.title === 'SURAT_KELUAR');
    if (!skSheet) return;

    setIsDataLoading(true);
    try {
      await deleteRow(token, spreadsheetId, skSheet.id, surat.rowNumber);
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menghapus surat keluar: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 6. AI Insights Generator
  const handleTriggerAiInsight = async () => {
    setIsAiLoading(true);
    try {
      const response = await fetch('/api/gemini-insight', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ siswa, guru }),
      });

      if (!response.ok) {
        throw new Error('Gagal berkomunikasi dengan server analisis AI.');
      }

      const result = await response.json();
      setAiInsightText(JSON.stringify(result));
    } catch (err: any) {
      console.error(err);
      alert(`Gagal memuat insight AI: ${err.message}`);
    } finally {
      setIsAiLoading(false);
    }
  };

  // Login handler
  const handleLogin = async () => {
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err: any) {
      console.error(err);
      alert(`Gagal masuk menggunakan Google Account: ${err.message || err}`);
    }
  };

  // Logout handler
  const handleLogout = async () => {
    const isConfirmed = window.confirm('Apakah Anda yakin ingin keluar dari sistem?');
    if (isConfirmed) {
      await logout();
      setUser(null);
      setToken(null);
      setNeedsAuth(true);
      setSiswa([]);
      setGuru([]);
      setSuratMasuk([]);
      setSuratKeluar([]);
    }
  };

  // Custom Spreadsheet ID switch submit
  const handleSaveSheetId = () => {
    if (tempSheetId.trim() === '') return;
    setSpreadsheetId(tempSheetId.trim());
    setIsEditingSheetId(false);
  };

  // If Auth states are still loading
  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-slate-600">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-3"></div>
        <p className="text-sm font-semibold">Menginisialisasi sistem Database Sekolah...</p>
      </div>
    );
  }

  // LOGIN SCREEN (Premium Google Button)
  if (needsAuth) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex flex-col items-center justify-center p-6 text-white">
        <div className="max-w-md w-full bg-slate-900/40 border border-slate-800 rounded-3xl p-8 shadow-2xl backdrop-blur-md space-y-6 text-center">
          <div className="space-y-2">
            <div className="inline-flex mb-4 overflow-hidden rounded-full shadow-2xl shadow-indigo-950/60 ring-4 ring-slate-800/50">
              <img src={logoIcon} className="w-24 h-24 object-cover rounded-full animate-fade-in" alt="X-Degan EDU Logo" referrerPolicy="no-referrer" />
            </div>
            <h1 className="text-2xl font-black tracking-tight uppercase">X-Degan EDU</h1>
            <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
              Sistem Pengelolaan Database Sekolah Terpadu (Siswa & Guru) terintegrasi penuh dengan Google Sheets dan Analisis Statistik AI.
            </p>
          </div>

          <div className="p-4 bg-slate-800/50 rounded-2xl border border-slate-700/50 text-left space-y-2 text-[11px] text-slate-300">
            <div className="font-bold text-indigo-400 uppercase tracking-wider text-[10px]">Fitur Keamanan Terjamin:</div>
            <p>1. Autentikasi aman melalui akun Google Anda.</p>
            <p>2. Akses terbatas khusus lembar kerja (spreadsheets) yang Anda pilih.</p>
            <p>3. Token akses disimpan di memori dan tidak disimpan permanen di browser.</p>
          </div>

          <div className="pt-2">
            <button
              onClick={handleLogin}
              className="w-full flex items-center justify-center gap-3 py-3 px-5 rounded-2xl border border-gray-100 bg-white hover:bg-gray-50 text-gray-800 font-bold text-sm transition-all shadow-lg shadow-indigo-950/20 cursor-pointer"
              id="google-signin-btn"
            >
              <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-5 h-5 shrink-0">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
              </svg>
              Masuk dengan Akun Google
            </button>
          </div>

          <div className="text-[10px] text-slate-500">
            Aplikasi ini memerlukan izin Google Sheets API untuk sinkronisasi data yang aman.
          </div>
        </div>
      </div>
    );
  }

  // MAIN APPLICATION LAYOUT
  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col md:flex-row font-sans text-slate-900" id="app-container">
      
      {/* A. MOBILE HEADER (Visible only on mobile/tablet) */}
      <header className="md:hidden h-16 bg-slate-900 text-white flex items-center justify-between px-4 sticky top-0 z-30 shadow-md print:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 -ml-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            aria-label="Toggle mobile menu"
            id="mobile-menu-toggle"
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
          
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center shadow-md shrink-0 ring-1 ring-slate-800/60">
              <img src={logoIcon} className="w-full h-full object-cover rounded-full" alt="EM" referrerPolicy="no-referrer" />
            </div>
            <span className="font-extrabold text-sm tracking-tight uppercase">X-Degan EDU</span>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {/* Integrity notification in mobile header */}
          <NotificationCenter
            errors={validationErrors}
            onSelectEntity={handleSelectEntity}
          />
          <button
            onClick={loadAllData}
            disabled={isDataLoading}
            className={`p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white transition-colors ${
              isDataLoading ? 'animate-spin' : ''
            }`}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* B. MOBILE NAVIGATION SLIDEOVER DRAWER */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex print:hidden">
          {/* Backdrop overlay */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
          />

          {/* Drawer content */}
          <div className="relative flex-1 flex flex-col max-w-xs w-full bg-slate-900 text-slate-300 h-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-6 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center shadow-md shrink-0 ring-1 ring-slate-850/60">
                  <img src={logoIcon} className="w-full h-full object-cover rounded-full" alt="EM" referrerPolicy="no-referrer" />
                </div>
                <div>
                  <h1 className="text-white font-bold text-sm tracking-tight leading-none uppercase">X-Degan EDU</h1>
                  <span className="text-[9px] text-slate-500 font-bold block mt-1 tracking-wider uppercase">Database Sekolah</span>
                </div>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="mt-6 flex-1 space-y-1.5">
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Navigasi Utama</div>
              <button
                onClick={() => {
                  setActiveTab('dashboard');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                  activeTab === 'dashboard'
                    ? 'bg-blue-600 text-white font-semibold shadow-md shadow-blue-600/10'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                Dashboard & Statistik
              </button>
              
              <button
                onClick={() => {
                  setActiveTab('siswa');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                  activeTab === 'siswa'
                    ? 'bg-blue-600 text-white font-semibold shadow-md shadow-blue-600/10'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                Master Data Siswa
                <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'siswa' ? 'bg-blue-900/50 text-blue-200' : 'bg-slate-800 text-slate-500'}`}>
                  {siswa.length}
                </span>
              </button>
              
              <button
                onClick={() => {
                  setActiveTab('guru');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                  activeTab === 'guru'
                    ? 'bg-blue-600 text-white font-semibold shadow-md shadow-blue-600/10'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                Daftar Guru / Pendidik
                <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'guru' ? 'bg-blue-900/50 text-blue-200' : 'bg-slate-800 text-slate-500'}`}>
                  {guru.length}
                </span>
              </button>

              <div className="pt-4 pb-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Agenda Surat</div>

              <button
                onClick={() => {
                  setActiveTab('surat_masuk');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                  activeTab === 'surat_masuk'
                    ? 'bg-blue-600 text-white font-semibold shadow-md shadow-blue-600/10'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <Mail className="w-4 h-4 shrink-0" />
                Agenda Surat Masuk
                <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'surat_masuk' ? 'bg-blue-900/50 text-blue-200' : 'bg-slate-800 text-slate-500'}`}>
                  {suratMasuk.length}
                </span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('surat_keluar');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                  activeTab === 'surat_keluar'
                    ? 'bg-blue-600 text-white font-semibold shadow-md shadow-blue-600/10'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <Send className="w-4 h-4 shrink-0" />
                Agenda Surat Keluar
                <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'surat_keluar' ? 'bg-blue-900/50 text-blue-200' : 'bg-slate-800 text-slate-500'}`}>
                  {suratKeluar.length}
                </span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('settings');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                  activeTab === 'settings'
                    ? 'bg-blue-600 text-white font-semibold shadow-md shadow-blue-600/10'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <Settings className="w-4 h-4 shrink-0 text-slate-400" />
                Pengaturan X-Degan EDU
              </button>

              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  handleLogout();
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left text-rose-400 hover:bg-rose-950/40 hover:text-rose-200 mt-2"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                Keluar dari Sistem
              </button>

              <div className="pt-6 border-t border-slate-800 mt-6"></div>
            </nav>

            <div className="pt-6 border-t border-slate-800 text-[10px] text-slate-600 font-bold">
              &copy; X-Degan EDU Terintegrasi
            </div>
          </div>
        </div>
      )}

      {/* C. DESKTOP PERMANENT SIDEBAR */}
      <aside className="w-64 bg-slate-900 flex flex-col border-r border-slate-800 shrink-0 hidden md:flex h-screen sticky top-0 text-slate-300 print:hidden" id="desktop-sidebar">
        {/* Brand Header */}
        <div className="p-6 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center shadow-md shrink-0 ring-1 ring-slate-850/60">
              <img src={logoIcon} className="w-full h-full object-cover rounded-full" alt="EM" referrerPolicy="no-referrer" />
            </div>
            <div>
              <h1 className="text-white font-bold text-sm tracking-tight leading-none uppercase">X-Degan EDU</h1>
              <span className="text-[9px] text-slate-500 font-bold block mt-1 tracking-wider uppercase">Database Sekolah</span>
            </div>
          </div>
        </div>

        {/* Navigation Menus */}
        <nav className="flex-1 py-6 space-y-1.5 overflow-y-auto">
          <div className="px-6 mb-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Navigasi Utama</div>
          
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
              activeTab === 'dashboard'
                ? 'bg-blue-600/10 text-blue-400 border-blue-500 font-semibold'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200 border-transparent'
            }`}
          >
            <LayoutDashboard className="w-4.5 h-4.5 shrink-0" />
            Dashboard & Statistik
          </button>

          <button
            onClick={() => setActiveTab('siswa')}
            className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
              activeTab === 'siswa'
                ? 'bg-blue-600/10 text-blue-400 border-blue-500 font-semibold'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200 border-transparent'
            }`}
          >
            <GraduationCap className="w-4.5 h-4.5 shrink-0" />
            Master Data Siswa
            <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'siswa' ? 'bg-blue-900/40 text-blue-300' : 'bg-slate-800 text-slate-500'}`}>
              {siswa.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('guru')}
            className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
              activeTab === 'guru'
                ? 'bg-blue-600/10 text-blue-400 border-blue-500 font-semibold'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200 border-transparent'
            }`}
          >
            <Users className="w-4.5 h-4.5 shrink-0" />
            Daftar Guru / Pendidik
            <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'guru' ? 'bg-blue-900/40 text-blue-300' : 'bg-slate-800 text-slate-500'}`}>
              {guru.length}
            </span>
          </button>

          <div className="px-6 pt-4 mb-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">Agenda Persuratan</div>

          <button
            onClick={() => setActiveTab('surat_masuk')}
            className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
              activeTab === 'surat_masuk'
                ? 'bg-blue-600/10 text-blue-400 border-blue-500 font-semibold'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200 border-transparent'
            }`}
          >
            <Mail className="w-4.5 h-4.5 shrink-0" />
            Agenda Surat Masuk
            <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'surat_masuk' ? 'bg-blue-900/40 text-blue-300' : 'bg-slate-800 text-slate-500'}`}>
              {suratMasuk.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('surat_keluar')}
            className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
              activeTab === 'surat_keluar'
                ? 'bg-blue-600/10 text-blue-400 border-blue-500 font-semibold'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200 border-transparent'
            }`}
          >
            <Send className="w-4.5 h-4.5 shrink-0" />
            Agenda Surat Keluar
            <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'surat_keluar' ? 'bg-blue-900/40 text-blue-300' : 'bg-slate-800 text-slate-500'}`}>
              {suratKeluar.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
              activeTab === 'settings'
                ? 'bg-blue-600/10 text-blue-400 border-blue-500 font-semibold'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200 border-transparent'
            }`}
          >
            <Settings className="w-4.5 h-4.5 shrink-0" />
            Pengaturan X-Degan EDU
          </button>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 border-transparent text-rose-400 hover:bg-rose-950/20 hover:text-rose-300"
          >
            <LogOut className="w-4.5 h-4.5 shrink-0" />
            Keluar dari Sistem
          </button>
        </nav>

        {/* Workspace details */}
        <div className="p-6 border-t border-slate-800 text-[10px] text-slate-500 space-y-1">
          <div className="font-bold uppercase tracking-wider text-[9px]">Sistem Keamanan Aktif</div>
          <div>AHMAD FAWZAN ROHMAN</div>
          <div className="text-slate-600 mt-2">v5.2.1 2026</div>
        </div>
      </aside>

      {/* D. MAIN PANEL VIEWPORT CONTAINER */}
      <div className="flex-1 flex flex-col min-h-0 h-screen overflow-y-auto" id="main-viewport-container">
        
        {/* Top Header Row (Desktop Layout) */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0 sticky top-0 z-20 print:hidden shadow-xs">
          {/* Breadcrumb / Viewport Title */}
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Aplikasi Database Sekolah</div>
            <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none mt-1">
              {activeTab === 'dashboard' && 'Statistik & Visualisasi Sekolah'}
              {activeTab === 'siswa' && 'Manajemen Master Data Siswa'}
              {activeTab === 'guru' && 'Manajemen Pendidik & Guru'}
              {activeTab === 'surat_masuk' && 'Agenda Surat Masuk Sekolah'}
              {activeTab === 'surat_keluar' && 'Agenda Surat Keluar Sekolah'}
              {activeTab === 'settings' && 'Pengaturan & Hak Akses Sistem'}
            </h2>
          </div>

          {/* User Profile & Actions */}
          <div className="flex items-center gap-4">
            
            {/* Integrity Validation Notifier */}
            <NotificationCenter
              errors={validationErrors}
              onSelectEntity={handleSelectEntity}
            />

            {/* Sync Re-load button */}
            <button
              onClick={loadAllData}
              disabled={isDataLoading}
              className={`p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-all ${
                isDataLoading ? 'animate-spin cursor-not-allowed' : 'cursor-pointer active:scale-95'
              }`}
              title="Sinkronisasi Ulang Google Sheets"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* User Account avatar */}
            {user && (() => {
              const currentUserObj = users.find(u => u.email.toLowerCase() === user.email?.toLowerCase());
              const isDefaultSuperadmin = user.email?.toLowerCase() === 'ahmadfawzanrohman@gmail.com' || 
                                          user.email?.toLowerCase() === 'fasen.syl@gmail.com' || 
                                          user.email?.toLowerCase() === 'fazan.syl@gmail.com';
              const currentUserRole = currentUserObj?.role || (isDefaultSuperadmin ? 'Superadmin' : 'Guru');
              return (
                <div className="flex items-center gap-3 pl-4 border-l border-slate-200">
                  <img
                    src={user.photoURL || 'https://www.gravatar.com/avatar?d=mp'}
                    alt={user.displayName || 'Pendidik'}
                    referrerPolicy="no-referrer"
                    className="w-8.5 h-8.5 rounded-full border border-slate-200 object-cover bg-slate-50 shadow-xs"
                  />
                  <div className="hidden lg:block text-left">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-slate-800 block leading-tight">
                        {user.displayName}
                      </span>
                      <span className="text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-100">
                        {currentUserRole}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 block font-mono leading-none mt-0.5">
                      {user.email}
                    </span>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    title="Log Out dari Sistem"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              );
            })()}
          </div>
        </header>

        {/* Global Sync Status or Database Warning Banners */}
        {(syncMessage || errorMessage) && (
          <div className="px-6 pt-4 print:hidden shrink-0">
            {syncMessage && (
              <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                {syncMessage}
              </div>
            )}
            {errorMessage && (
              <div className="p-3 bg-rose-50 text-rose-800 border border-rose-100 rounded-xl text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  onClick={loadAllData}
                  className="py-1 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold shrink-0 text-[10px] transition-colors"
                >
                  Coba Sinkronisasi Lagi
                </button>
              </div>
            )}
          </div>
        )}

        {/* Dynamic Inner Tab Viewport */}
        <main className="flex-1 p-6 space-y-6 overflow-y-auto print:p-0">
          <div className="print:hidden">
            <AnimatePresence mode="wait">
              {activeTab === 'dashboard' && (
                <motion.div
                  key="dashboard"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <Dashboard
                    siswa={siswa}
                    guru={guru}
                    onTriggerAiInsight={handleTriggerAiInsight}
                    isAiLoading={isAiLoading}
                    aiInsightText={aiInsightText}
                    onQuickAddSuratKeluar={() => {
                      setActiveTab('surat_keluar');
                      setAutoOpenAddSuratKeluar(true);
                    }}
                    onQuickAddSuratMasuk={() => {
                      setActiveTab('surat_masuk');
                      setAutoOpenAddSuratMasuk(true);
                    }}
                    onQuickAddSiswa={() => setActiveTab('siswa')}
                    onQuickAddGuru={() => setActiveTab('guru')}
                  />
                </motion.div>
              )}

              {activeTab === 'siswa' && (
                <motion.div
                  key="siswa"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <SiswaTable
                    siswa={siswa}
                    onAdd={handleAddSiswa}
                    onUpdate={handleUpdateSiswa}
                    onDelete={handleDeleteSiswa}
                    isLoading={isDataLoading}
                  />
                </motion.div>
              )}

              {activeTab === 'guru' && (
                <motion.div
                  key="guru"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <GuruTable
                    guru={guru}
                    onAdd={handleAddGuru}
                    onUpdate={handleUpdateGuru}
                    onDelete={handleDeleteGuru}
                    isLoading={isDataLoading}
                  />
                </motion.div>
              )}

              {activeTab === 'surat_masuk' && (
                <motion.div
                  key="surat_masuk"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <SuratMasukTable
                    suratList={suratMasuk}
                    onAdd={handleAddSuratMasuk}
                    onUpdate={handleUpdateSuratMasuk}
                    onDelete={handleDeleteSuratMasuk}
                    isLoading={isDataLoading}
                    initialOpenAdd={autoOpenAddSuratMasuk}
                    onResetOpenAdd={() => setAutoOpenAddSuratMasuk(false)}
                    agendaPrefix={suratMasukPrefix}
                    accessToken={token}
                  />
                </motion.div>
              )}

              {activeTab === 'surat_keluar' && (
                <motion.div
                  key="surat_keluar"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <SuratKeluarTable
                    suratList={suratKeluar}
                    onAdd={handleAddSuratKeluar}
                    onUpdate={handleUpdateSuratKeluar}
                    onDelete={handleDeleteSuratKeluar}
                    isLoading={isDataLoading}
                    initialOpenAdd={autoOpenAddSuratKeluar}
                    onResetOpenAdd={() => setAutoOpenAddSuratKeluar(false)}
                    agendaPrefix={suratKeluarPrefix}
                    accessToken={token}
                  />
                </motion.div>
              )}

              {activeTab === 'settings' && (
                <motion.div
                  key="settings"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <SettingsPanel
                    spreadsheetId={spreadsheetId}
                    spreadsheetTitle={spreadsheetTitle}
                    onUpdateSpreadsheetId={async (id) => {
                      setSpreadsheetId(id);
                      setTempSheetId(id);
                      localStorage.setItem('edumaster_spreadsheet_id', id);
                    }}
                    suratMasukPrefix={suratMasukPrefix}
                    suratKeluarPrefix={suratKeluarPrefix}
                    onUpdatePrefixes={handleUpdatePrefixes}
                    users={users}
                    onAddUser={handleAddUser}
                    onUpdateUser={handleUpdateUser}
                    onDeleteUser={handleDeleteUser}
                    currentUserEmail={user?.email || null}
                    isDataLoading={isDataLoading}
                    accessToken={token}
                    siswa={siswa}
                    guru={guru}
                    suratMasuk={suratMasuk}
                    suratKeluar={suratKeluar}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* PRINT ONLY VIEWPORTS - ACCORDING TO CURRENT TAB */}
          <div className="hidden print:block">
            {activeTab === 'siswa' && (
              <div id="print-siswa-section">
                <div className="text-center space-y-2 pb-6 border-b-2 border-double border-black">
                  <h1 className="text-xl font-extrabold uppercase">DATABASE SISWA AKTIF</h1>
                  <h2 className="text-sm font-semibold tracking-wide">LAPORAN DATA SISWA & BIODATA SEKOLAH</h2>
                  <p className="text-xs text-gray-500">Dicetak pada tanggal: {new Date().toLocaleDateString('id-ID')}</p>
                </div>
                <div className="py-4 space-y-1">
                  <p className="text-xs">Total Siswa Terlampir: <strong className="font-bold">{siswa.length} siswa</strong></p>
                </div>
                <table className="w-full border-collapse border border-black text-[10px]">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border border-black p-2 text-center">No</th>
                      <th className="border border-black p-2">Nama Siswa</th>
                      <th className="border border-black p-2 text-center">NISN</th>
                      <th className="border border-black p-2 text-center">NIS</th>
                      <th className="border border-black p-2 text-center">Kelas</th>
                      <th className="border border-black p-2 text-center">JK</th>
                      <th className="border border-black p-2">Orang Tua / Wali</th>
                      <th className="border border-black p-2 text-center">Rerata Nilai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {siswa.map((s, idx) => {
                      const grades = [
                        s.nilaiMatematika,
                        s.nilaiBahasaIndonesia,
                        s.nilaiBahasaInggris,
                        s.nilaiIPA,
                        s.nilaiIPS,
                      ].filter((g): g is number => g !== null);

                      const avg =
                        grades.length > 0
                          ? (grades.reduce((a, b) => a + b, 0) / grades.length).toFixed(1)
                          : '-';

                      return (
                        <tr key={s.nisn}>
                          <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                          <td className="border border-black p-1.5 font-bold">{s.nama}</td>
                          <td className="border border-black p-1.5 text-center">{s.nisn}</td>
                          <td className="border border-black p-1.5 text-center">{s.nis}</td>
                          <td className="border border-black p-1.5 text-center">{s.kelas}</td>
                          <td className="border border-black p-1.5 text-center">{s.jenisKelamin}</td>
                          <td className="border border-black p-1.5">{s.wali || '-'}</td>
                          <td className="border border-black p-1.5 text-center font-bold">{avg}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'guru' && (
              <div id="print-guru-section">
                <div className="text-center space-y-2 pb-6 border-b-2 border-double border-black">
                  <h1 className="text-xl font-extrabold uppercase">DAFTAR GURU & TENAGA KEPENDIDIKAN</h1>
                  <h2 className="text-sm font-semibold tracking-wide">LAPORAN MANAJEMEN STAF SEKOLAH</h2>
                  <p className="text-xs text-gray-500">Dicetak pada tanggal: {new Date().toLocaleDateString('id-ID')}</p>
                </div>
                <div className="py-4 space-y-1">
                  <p className="text-xs">Total Guru Terdaftar: <strong className="font-bold">{guru.length} orang</strong></p>
                </div>
                <table className="w-full border-collapse border border-black text-[10px]">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border border-black p-2 text-center">No</th>
                      <th className="border border-black p-2">Nama Lengkap & Gelar</th>
                      <th className="border border-black p-2 text-center">NIP</th>
                      <th className="border border-black p-2 text-center">JK</th>
                      <th className="border border-black p-2">Mata Pelajaran</th>
                      <th className="border border-black p-2">Kelas Diajar</th>
                      <th className="border border-black p-2">No. HP</th>
                      <th className="border border-black p-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {guru.map((g, idx) => (
                      <tr key={g.nip}>
                        <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-black p-1.5 font-bold">{g.nama}</td>
                        <td className="border border-black p-1.5 text-center">{g.nip}</td>
                        <td className="border border-black p-1.5 text-center">{g.jenisKelamin}</td>
                        <td className="border border-black p-1.5">{g.mataPelajaran}</td>
                        <td className="border border-black p-1.5">{g.kelasAjar}</td>
                        <td className="border border-black p-1.5">{g.telepon}</td>
                        <td className="border border-black p-1.5 text-center font-bold">{g.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'surat_masuk' && (
              <div id="print-surat-masuk-section">
                <div className="text-center space-y-2 pb-6 border-b-2 border-double border-black">
                  <h1 className="text-xl font-extrabold uppercase">AGENDA PERSURATAN - SURAT MASUK</h1>
                  <h2 className="text-sm font-semibold tracking-wide">LAPORAN ARSIP MASUK SEKOLAH</h2>
                  <p className="text-xs text-gray-500">Dicetak pada tanggal: {new Date().toLocaleDateString('id-ID')}</p>
                </div>
                <div className="py-4 space-y-1">
                  <p className="text-xs">Total Surat Masuk Terlampir: <strong className="font-bold">{suratMasuk.length} surat</strong></p>
                </div>
                <table className="w-full border-collapse border border-black text-[10px]">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border border-black p-2 text-center">No</th>
                      <th className="border border-black p-2 text-center">No. Agenda</th>
                      <th className="border border-black p-2 text-center">Tgl Penerimaan</th>
                      <th className="border border-black p-2">Asal Surat</th>
                      <th className="border border-black p-2 text-center">Nomor Surat</th>
                      <th className="border border-black p-2 text-center">Tanggal Surat</th>
                      <th className="border border-black p-2">Perihal / Ringkasan</th>
                      <th className="border border-black p-2">Disposisi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suratMasuk.map((s, idx) => (
                      <tr key={s.nomorAgenda || idx}>
                        <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-black p-1.5 text-center font-bold">{s.nomorAgenda}</td>
                        <td className="border border-black p-1.5 text-center">{s.tanggalPenerimaan}</td>
                        <td className="border border-black p-1.5">{s.asalSurat}</td>
                        <td className="border border-black p-1.5 text-center">{s.nomorSurat}</td>
                        <td className="border border-black p-1.5 text-center">{s.tanggalSurat}</td>
                        <td className="border border-black p-1.5">{s.perihal}</td>
                        <td className="border border-black p-1.5">{s.penerimaDisposisi || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'surat_keluar' && (
              <div id="print-surat-keluar-section">
                <div className="text-center space-y-2 pb-6 border-b-2 border-double border-black">
                  <h1 className="text-xl font-extrabold uppercase">AGENDA PERSURATAN - SURAT KELUAR</h1>
                  <h2 className="text-sm font-semibold tracking-wide">LAPORAN ARSIP KELUAR SEKOLAH</h2>
                  <p className="text-xs text-gray-500">Dicetak pada tanggal: {new Date().toLocaleDateString('id-ID')}</p>
                </div>
                <div className="py-4 space-y-1">
                  <p className="text-xs">Total Surat Keluar Terlampir: <strong className="font-bold">{suratKeluar.length} surat</strong></p>
                </div>
                <table className="w-full border-collapse border border-black text-[10px]">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border border-black p-2 text-center">No</th>
                      <th className="border border-black p-2 text-center">No. Agenda</th>
                      <th className="border border-black p-2 text-center">Tgl Pengiriman</th>
                      <th className="border border-black p-2">Tujuan Surat</th>
                      <th className="border border-black p-2 text-center">Nomor Surat</th>
                      <th className="border border-black p-2 text-center">Tanggal Surat</th>
                      <th className="border border-black p-2">Perihal / Ringkasan</th>
                      <th className="border border-black p-2">Penandatangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suratKeluar.map((s, idx) => (
                      <tr key={s.nomorAgenda || idx}>
                        <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-black p-1.5 text-center font-bold">{s.nomorAgenda}</td>
                        <td className="border border-black p-1.5 text-center">{s.tanggalPengiriman}</td>
                        <td className="border border-black p-1.5">{s.tujuanSurat}</td>
                        <td className="border border-black p-1.5 text-center">{s.nomorSurat}</td>
                        <td className="border border-black p-1.5 text-center">{s.tanggalSurat}</td>
                        <td className="border border-black p-1.5">{s.perihal}</td>
                        <td className="border border-black p-1.5">{s.penandatangan || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'dashboard' && (
              <div className="p-8 text-center text-sm">
                <p className="font-bold">Silakan pilih salah satu tab data di panel samping sebelum mencetak laporan PDF.</p>
                <p className="text-xs text-slate-500 mt-2">Tab saat ini (Dashboard) tidak dioptimalkan untuk bentuk laporan cetak kertas.</p>
              </div>
            )}
          </div>
        </main>

        {/* Footer info line */}
        <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-400 print:hidden mt-auto">
          &copy; {new Date().getFullYear()} AHMAD FAWZAN ROHMAN - UPTD SDN LOMBANG LAOK 1
        </footer>
      </div>
    </div>
  );
}
