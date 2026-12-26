import { useState, useEffect, useMemo, useRef, type FormEvent } from 'react';
import { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
const logoIcon = "/ICON.png";
import { Siswa, Guru, ValidationError, SuratMasuk, SuratKeluar, AppUser, AuditLog, AppUserRole, MutasiSiswa as MutasiSiswaType, ProfilSekolah, RombelRingkas } from './types';
import {
  initAuth,
  googleSignIn,
  logout,
} from './lib/firebase';
import {
  fetchLl1Logins,
  saveLl1Login,
  deleteLl1Login,
  syncUserOnLogin,
} from './lib/firestore';
import { validateData } from './utils/validation';
import {
  isSupabaseConfigured,
  getSupabaseClient,
  fetchSuratMasukFromSupabase,
  fetchSuratKeluarFromSupabase,
  upsertSuratMasukToSupabase,
  upsertSuratKeluarToSupabase,
  deleteSuratMasukFromSupabase,
  deleteSuratKeluarFromSupabase,
  subscribeSuratMasukRealtime,
  subscribeSuratKeluarRealtime,
  subscribeSiswaRealtime,
  subscribeGuruRealtime,
  subscribeMutasiSiswaRealtime,
  batchUpsertSiswaToSupabase,
  batchUpsertGuruToSupabase,
  fetchSiswaFromSupabase,
  upsertSiswaToSupabase,
  deleteSiswaFromSupabase,
  fetchGuruFromSupabase,
  upsertGuruToSupabase,
  deleteGuruFromSupabase,
  saveGuruLifecycleRecord,
  fetchMutasiSiswaFromSupabase,
  upsertMutasiSiswaToSupabase,
  batchUpsertMutasiSiswaToSupabase,
  deleteMutasiSiswaFromSupabase,
  fetchAuditLogsFromSupabase,
  addAuditLogToSupabase,
  clearAuditLogsInSupabase,
  fetchProfilSekolahFromSupabase,
  upsertProfilSekolahToSupabase,
  subscribeProfilSekolahRealtime,
  fetchRombelFromSupabase,
  upsertRombelListToSupabase,
  subscribeRombelRealtime,
  fetchSuratConfigFromSupabase,
  upsertSuratConfigToSupabase,
  fetchAppUsersFromSupabase,
  upsertAppUsersToSupabase,
  fetchMenuPermissionsFromSupabase,
  upsertMenuPermissionsToSupabase,
  subscribeAppSettingsRealtime,
  fetchAppSettingFromSupabase,
  upsertAppSettingToSupabase,
  fetchHariLiburFromSupabase,
  upsertHariLiburToSupabase,
  getLocalHariLibur,
} from './lib/supabase';
import Dashboard from './components/Dashboard';
import SiswaTable from './components/SiswaTable';
import GuruTable from './components/GuruTable';
import { findMatchingGuruIndex, formatNamaGuru } from './utils/guruUtils';
import SuratMasukTable from './components/SuratMasukTable';
import SuratKeluarTable from './components/SuratKeluarTable';
import SettingsPanel from './components/SettingsPanel';
import NotificationCenter from './components/NotificationCenter';
import TabunganSiswa from './components/TabunganSiswa';
import AbsensiRecap from './components/AbsensiRecap';
import MutasiSiswa from './components/MutasiSiswa';
import DapodikConnectionPanel from './components/DapodikConnectionPanel';
import ProfilSekolahView from './components/ProfilSekolahView';
import DaftarRombelView from './components/DaftarRombelView';
import SuratKeteranganView from './components/SuratKeteranganView';
import OfflineStatusBanner from './components/OfflineStatusBanner';
import DesktopUpdateBanner from './components/DesktopUpdateBanner';
import {
  DapodikRombel,
  DapodikSekolah,
} from './lib/dapodik';
import {
  loadProfilSekolah,
  loadSavedRombel,
  mapDapodikRombelToRingkas,
  mergeDapodikSekolahIntoProfile,
  resolveKabupatenTtd,
  saveProfilSekolah,
  saveRombelList,
} from './utils/schoolProfile';
import {
  AbsensiSheetConfig,
  saveAbsensiSheetConfigLocal,
} from './lib/attendanceSheet';
import { buildMergedRombelRows } from './utils/rombelUtils';
import {
  filterItemsBySemesterPeriod,
  getSemesterPeriod,
} from './utils/semesterUtils';
import { subscribePwaUpdate, forceUpdatePwa } from './lib/pwaRegister';
import {
  loadInitialOfflineState,
  persistAllDataLocally,
  enqueueOfflineAction,
  saveOfflineStore,
  getOfflineStoreSync,
} from './lib/offlineDb';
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
  PiggyBank,
  Mail,
  Send,
  Settings,
  Server,
  Globe,
  ClipboardList,
  ArrowLeftRight,
  Plug,
  Building2,
  Layers,
  FileText,
  Calendar,
  ChevronDown,
  Plus,
} from 'lucide-react';

export default function App() {
  // Demo Mode state disabled
  const isDemoMode = false;

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  const [loginError, setLoginError] = useState<string | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Mobile/Android Login states
  const [mobileEmail, setMobileEmail] = useState('');
  const [allowedUsers, setAllowedUsers] = useState<AppUser[]>(() => {
    try {
      const cached = localStorage.getItem('edumaster_users');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [isFetchingAllowedUsers, setIsFetchingAllowedUsers] = useState(false);
  const [showAndroidLogin, setShowAndroidLogin] = useState(false);

  // Core Master Data (Synchronous Instant Offline First, Sorted Alphabetically)
  const [siswa, setSiswa] = useState<Siswa[]>(() => {
    const cached = getOfflineStoreSync<Siswa>('siswa');
    return [...cached].sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' }));
  });
  const [guru, setGuru] = useState<Guru[]>(() => {
    const cached = getOfflineStoreSync<Guru>('guru');
    return [...cached].sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' }));
  });

  // Menghitung hanya Guru dan Kepala Sekolah yang berstatus Aktif (Pensiun, Mutasi, Berhenti tidak terhitung)
  const guruAktifCount = useMemo(() => {
    return guru.filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif').length;
  }, [guru]);

  const [suratMasuk, setSuratMasuk] = useState<SuratMasuk[]>(() => getOfflineStoreSync<SuratMasuk>('surat_masuk'));
  const [suratKeluar, setSuratKeluar] = useState<SuratKeluar[]>(() => getOfflineStoreSync<SuratKeluar>('surat_keluar'));
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => getOfflineStoreSync<AuditLog>('audit_logs'));
  const [mutasi, setMutasi] = useState<MutasiSiswaType[]>(() => getOfflineStoreSync<MutasiSiswaType>('mutasi_siswa'));

  // School Profile & Rombel (Offline-First persisted in localStorage)
  const [profilSekolah, setProfilSekolah] = useState<ProfilSekolah>(() => loadProfilSekolah());
  const [dapodikRombel, setDapodikRombel] = useState<RombelRingkas[]>(() => loadSavedRombel());
  const [academicYears, setAcademicYears] = useState<string[]>(() => {
    const base = ['2024/2025', '2025/2026', '2026/2027'];
    try {
      const saved = localStorage.getItem('edumaster_academic_years_v1');
      const parsed = saved ? JSON.parse(saved) : [];
      const merged = Array.from(
        new Set([
          ...base,
          ...(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : []),
        ])
      );
      return merged.sort((a, b) => a.localeCompare(b));
    } catch {
      return base;
    }
  });
  const [isYearDropdownOpen, setIsYearDropdownOpen] = useState(false);
  const [isAddingAcademicYear, setIsAddingAcademicYear] = useState(false);
  const [newAcademicYearInput, setNewAcademicYearInput] = useState('');
  const semesterBarRef = useRef<HTMLDivElement | null>(null);
  const [semesterScopeMode, setSemesterScopeMode] = useState<'active' | 'all'>(() => {
    try {
      return localStorage.getItem('edumaster_semester_scope_mode') === 'all' ? 'all' : 'active';
    } catch {
      return 'active';
    }
  });
  const semesterToastTimerRef = useRef<number | null>(null);

  const activeSemesterPeriod = useMemo(
    () => getSemesterPeriod(profilSekolah.tahunPelajaran, profilSekolah.semester),
    [profilSekolah.tahunPelajaran, profilSekolah.semester]
  );

  const scopedMutasi = useMemo(
    () =>
      semesterScopeMode === 'active'
        ? filterItemsBySemesterPeriod(mutasi, (m: MutasiSiswaType) => m.tanggalMutasi, activeSemesterPeriod)
        : mutasi,
    [mutasi, semesterScopeMode, activeSemesterPeriod]
  );

  const scopedSuratMasuk = useMemo(
    () =>
      semesterScopeMode === 'active'
        ? filterItemsBySemesterPeriod(
            suratMasuk,
            (s: SuratMasuk) => s.tanggalDiterima || s.tanggalSurat,
            activeSemesterPeriod
          )
        : suratMasuk,
    [suratMasuk, semesterScopeMode, activeSemesterPeriod]
  );

  const scopedSuratKeluar = useMemo(
    () =>
      semesterScopeMode === 'active'
        ? filterItemsBySemesterPeriod(
            suratKeluar,
            (s: SuratKeluar) => s.tanggalSurat || s.tanggalDikirim,
            activeSemesterPeriod
          )
        : suratKeluar,
    [suratKeluar, semesterScopeMode, activeSemesterPeriod]
  );

  // App statuses
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'profil_sekolah' | 'siswa' | 'rombel' | 'guru' | 'mutasi' | 'surat_masuk' | 'surat_keluar' | 'surat_keterangan' | 'tabungan' | 'settings' | 'absensi' | 'dapodik'>('dashboard');
  const [initialAgenda, setInitialAgenda] = useState<string | null>(null);
  const [suratInitialJenis, setSuratInitialJenis] = useState<'pindah' | 'aktif' | 'pernyataan_guru' | 'sk_tugas' | undefined>(undefined);
  const [suratInitialGuruKey, setSuratInitialGuruKey] = useState<string | undefined>(undefined);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Deep link check from QR scan or shared links
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      const agendaParam = params.get('agenda');
      
      if (tabParam === 'surat_keluar' || tabParam === 'surat_masuk') {
        setActiveTab(tabParam);
        if (agendaParam) {
          setInitialAgenda(agendaParam);
        }
      } else if (agendaParam) {
        setInitialAgenda(agendaParam);
        // Deduce tab based on prefix or content of agenda Param
        if (agendaParam.includes('M-') || agendaParam.toLowerCase().includes('masuk')) {
          setActiveTab('surat_masuk');
        } else {
          setActiveTab('surat_keluar');
        }
      }

      // Auto-bypass login for QR scan if no active session
      if (agendaParam) {
        const cachedBypassUser = localStorage.getItem('edumaster_bypass_user');
        if (!cachedBypassUser && !user) {
          console.log("Auto-bypass login triggered for QR scan of agenda:", agendaParam);
          const guestEmail = 'pembaca.qr@lombanglaok1.sch.id';
          const guestName = 'Pembaca QR Publik (Tamu)';
          const emailLower = guestEmail.toLowerCase();
          
          const mockUser = {
            uid: 'bypass-uid-' + emailLower.replace(/[^a-zA-Z0-9]/g, ''),
            email: emailLower,
            displayName: guestName,
            emailVerified: true,
            isAnonymous: false,
            providerData: [],
            providerId: 'google.com',
            phoneNumber: null,
            photoURL: null,
            metadata: {},
            tenantId: null,
            delete: async () => {},
            getIdToken: async () => 'bypass-id-token',
            getIdTokenResult: async () => ({} as any),
            reload: async () => {},
            toJSON: () => ({})
          };

          localStorage.setItem('edumaster_bypass_user', JSON.stringify(mockUser));
          localStorage.setItem('edumaster_bypass_token', 'bypass-access-token');
          setUser(mockUser as any);
          setToken('bypass-access-token');
          setNeedsAuth(false);
          setIsAuthChecking(false);
        }
      }
    } catch (e) {
      console.warn('Failed to parse URL query params:', e);
    }
  }, [user]);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasPwaUpdate, setHasPwaUpdate] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribePwaUpdate(() => {
      setHasPwaUpdate(true);
    });
    return () => unsubscribe();
  }, []);

  // Prefixes for No. Agenda
  const [suratMasukPrefix, setSuratMasukPrefix] = useState<string>(() => {
    return localStorage.getItem('edumaster_surat_masuk_prefix') || 'LL1M-';
  });
  const [suratKeluarPrefix, setSuratKeluarPrefix] = useState<string>(() => {
    return localStorage.getItem('edumaster_surat_keluar_prefix') || 'LL1K-';
  });

  // Users state with pre-seeded data including mohammadilyas69@guru.sd.belajar.id, ahmadfawzanrohman@gmail.com, fazan.syl@gmail.com, and fasen.syl@gmail.com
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
          id: 'mohammad-ilyas-superadmin',
          name: 'Mohammad Ilyas, M.Pd.',
          email: 'mohammadilyas69@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        },
        {
          id: 'admin-m-hodri36',
          name: 'M. Hodri',
          email: 'm.hodri36@admin.sd.belajar.id',
          role: 'Admin',
          createdAt: new Date().toISOString()
        },
        {
          id: 'admin-mohnaufan56',
          name: 'Moh. Naufan',
          email: 'mohnaufan56@guru.sd.belajar.id',
          role: 'Admin',
          createdAt: new Date().toISOString()
        },
        {
          id: 'ahmad-rohman-superadmin',
          name: 'Ahmad Rohman',
          email: 'ahmadrohman66@guru.sd.belajar.id',
          role: 'Superadmin',
          createdAt: new Date().toISOString()
        },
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
        },
        {
          id: 'guru-tayidatulbiroh97',
          name: 'Tayidatul Biroh',
          email: 'tayidatulbiroh97@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        },
        {
          id: 'guru-muhandokokuncoro99',
          name: 'Muhandoko Kuncoro',
          email: 'muhandokokuncoro99@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        },
        {
          id: 'guru-nurmadjid24',
          name: 'Nur Madjid',
          email: 'nurmadjid24@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        },
        {
          id: 'guru-homsiatulfalah10',
          name: 'Homsiatul Falah',
          email: 'homsiatulfalah10@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        },
        {
          id: 'guru-mohammadkurdi711',
          name: 'Mohammad Kurdi',
          email: 'mohammadkurdi711@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        }
      ];
    } else {
      // Ensure mohammadilyas69@guru.sd.belajar.id is in the list as Guru
      const hasIlyas = parsed.some(u => u?.email && u.email.toLowerCase() === 'mohammadilyas69@guru.sd.belajar.id');
      if (!hasIlyas) {
        parsed.unshift({
          id: 'mohammad-ilyas-superadmin',
          name: 'Mohammad Ilyas, M.Pd.',
          email: 'mohammadilyas69@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        });
      } else {
        parsed = parsed.map(u => u?.email && u.email.toLowerCase() === 'mohammadilyas69@guru.sd.belajar.id' ? { ...u, role: 'Guru' as const } : u);
      }

      // Ensure newly requested admins are in the list as Admin
      const requestedAdmins = [
        { email: 'm.hodri36@admin.sd.belajar.id', name: 'M. Hodri' },
        { email: 'mohnaufan56@guru.sd.belajar.id', name: 'Moh. Naufan' }
      ];

      requestedAdmins.forEach(admin => {
        const hasAdmin = parsed.some(u => u?.email && u.email.toLowerCase() === admin.email);
        if (!hasAdmin) {
          parsed.push({
            id: 'admin-' + admin.email.replace(/[^a-zA-Z0-9]/g, ''),
            name: admin.name,
            email: admin.email,
            role: 'Admin',
            createdAt: new Date().toISOString()
          });
        } else {
          parsed = parsed.map(u => u?.email && u.email.toLowerCase() === admin.email ? { ...u, role: 'Admin' as const } : u);
        }
      });

      // Ensure ahmadrohman66@guru.sd.belajar.id is in the list as Superadmin
      const hasAhmadRohman = parsed.some(u => u?.email && u.email.toLowerCase() === 'ahmadrohman66@guru.sd.belajar.id');
      if (!hasAhmadRohman) {
        parsed.unshift({
          id: 'ahmad-rohman-superadmin',
          name: 'Ahmad Rohman',
          email: 'ahmadrohman66@guru.sd.belajar.id',
          role: 'Superadmin',
          createdAt: new Date().toISOString()
        });
      } else {
        // Double check role is Superadmin
        parsed = parsed.map(u => u?.email && u.email.toLowerCase() === 'ahmadrohman66@guru.sd.belajar.id' ? { ...u, role: 'Superadmin' as const } : u);
      }

      // Ensure ahmadfawzanrohman@gmail.com is in the list as Superadmin
      const hasAhmad = parsed.some(u => u?.email && u.email.toLowerCase() === 'ahmadfawzanrohman@gmail.com');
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
        parsed = parsed.map(u => u?.email && u.email.toLowerCase() === 'ahmadfawzanrohman@gmail.com' ? { ...u, role: 'Superadmin' as const } : u);
      }

      // Ensure fasen.syl@gmail.com is also in the list as Superadmin (fixing the typo)
      const hasFasen = parsed.some(u => u?.email && u.email.toLowerCase() === 'fasen.syl@gmail.com');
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
        parsed = parsed.map(u => u?.email && u.email.toLowerCase() === 'fasen.syl@gmail.com' ? { ...u, role: 'Superadmin' as const } : u);
      }

      // Ensure fazan.syl@gmail.com is in the list as Superadmin
      const hasFazan = parsed.some(u => u?.email && u.email.toLowerCase() === 'fazan.syl@gmail.com');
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
        parsed = parsed.map(u => u?.email && u.email.toLowerCase() === 'fazan.syl@gmail.com' ? { ...u, role: 'Superadmin' as const } : u);
      }

      // Ensure newly requested gurus are in the list as Guru
      const requestedGurus = [
        { email: 'mohammadilyas69@guru.sd.belajar.id', name: 'Mohammad Ilyas, M.Pd.' },
        { email: 'tayidatulbiroh97@guru.sd.belajar.id', name: 'Tayidatul Biroh' },
        { email: 'muhandokokuncoro99@guru.sd.belajar.id', name: 'Muhandoko Kuncoro' },
        { email: 'nurmadjid24@guru.sd.belajar.id', name: 'Nur Madjid' },
        { email: 'homsiatulfalah10@guru.sd.belajar.id', name: 'Homsiatul Falah' },
        { email: 'mohammadkurdi711@guru.sd.belajar.id', name: 'Mohammad Kurdi' }
      ];

      requestedGurus.forEach(guru => {
        const hasGuru = parsed.some(u => u?.email && u.email.toLowerCase() === guru.email);
        if (!hasGuru) {
          parsed.push({
            id: 'guru-' + guru.email.replace(/[^a-zA-Z0-9]/g, ''),
            name: guru.name,
            email: guru.email,
            role: 'Guru',
            createdAt: new Date().toISOString()
          });
        } else {
          // Force their role to Guru as requested
          parsed = parsed.map(u => u?.email && u.email.toLowerCase() === guru.email ? { ...u, role: 'Guru' as const } : u);
        }
      });
    }

    localStorage.setItem('edumaster_users', JSON.stringify(parsed));
    return parsed;
  });

  const syncUsersToSupabaseCloud = async (updatedUsers: AppUser[]) => {
    setAllowedUsers(updatedUsers);
    if (!isSupabaseConfigured()) return;
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!isOnline) {
      await enqueueOfflineAction({ type: 'app_settings', action: 'update', payload: { key: 'app_users', value: updatedUsers } }).catch(() => {});
      return;
    }
    try {
      await upsertAppUsersToSupabase(updatedUsers);
    } catch (err) {
      console.warn('[Cloud Supabase] Gagal menyinkronkan users, masuk antrian offline:', err);
      await enqueueOfflineAction({ type: 'app_settings', action: 'update', payload: { key: 'app_users', value: updatedUsers } }).catch(() => {});
    }
  };

  // User management callback handlers
  const handleAddUser = async (newUserData: Omit<AppUser, 'id' | 'createdAt'>) => {
    const emailLower = newUserData.email.trim().toLowerCase();
    const newUser: AppUser = {
      ...newUserData,
      email: emailLower,
      id: emailLower,
      createdAt: new Date().toISOString()
    };
    const updated = [...users, newUser];
    setUsers(updated);
    localStorage.setItem('edumaster_users', JSON.stringify(updated));
    try {
      await saveLl1Login(newUser);
    } catch (err) {
      console.warn('Firestore saveLl1Login warning:', err);
    }
    await syncUsersToSupabaseCloud(updated);
  };

  const handleUpdateUser = async (id: string, updatedFields: Partial<AppUser>) => {
    const updated = users.map(u => u.id === id ? { ...u, ...updatedFields } : u);
    setUsers(updated);
    localStorage.setItem('edumaster_users', JSON.stringify(updated));
    const updatedUser = updated.find(u => u.id === id);
    if (updatedUser) {
      try {
        await saveLl1Login(updatedUser);
      } catch (err) {
        console.warn('Firestore saveLl1Login warning:', err);
      }
    }
    await syncUsersToSupabaseCloud(updated);
  };

  const handleDeleteUser = async (id: string) => {
    const userToDelete = users.find(u => u.id === id);
    const updated = users.filter(u => u.id !== id);
    setUsers(updated);
    localStorage.setItem('edumaster_users', JSON.stringify(updated));
    if (userToDelete) {
      try {
        await deleteLl1Login(userToDelete.email);
      } catch (err) {
        console.warn('Firestore deleteLl1Login warning:', err);
      }
    }
    await syncUsersToSupabaseCloud(updated);
  };

  const handleUpdatePrefixes = async (masuk: string, keluar: string) => {
    setSuratMasukPrefix(masuk);
    setSuratKeluarPrefix(keluar);
    localStorage.setItem('edumaster_surat_masuk_prefix', masuk);
    localStorage.setItem('edumaster_surat_keluar_prefix', keluar);

    const masukStartNum = Math.max(1, parseInt(localStorage.getItem('edumaster_surat_masuk_start_num') || '1', 10) || 1);
    const keluarStartNum = Math.max(1, parseInt(localStorage.getItem('edumaster_surat_keluar_start_num') || '1', 10) || 1);
    const configPayload = {
      masukPrefix: masuk,
      keluarPrefix: keluar,
      masukStartNum,
      keluarStartNum,
      updatedAt: new Date().toISOString(),
    };

    if (!isSupabaseConfigured()) return;
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!isOnline) {
      await enqueueOfflineAction({ type: 'app_settings', action: 'update', payload: { key: 'surat_config', value: configPayload } }).catch(() => {});
      return;
    }
    try {
      await upsertSuratConfigToSupabase(configPayload);
    } catch (err) {
      console.warn('[Cloud Supabase] Gagal menyinkronkan surat_config, masuk antrian offline:', err);
      await enqueueOfflineAction({ type: 'app_settings', action: 'update', payload: { key: 'surat_config', value: configPayload } }).catch(() => {});
    }
  };

  const syncProfilSekolahToCloud = async (profileToSave: ProfilSekolah) => {
    if (!isSupabaseConfigured()) return;
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!isOnline) {
      await enqueueOfflineAction({ type: 'profil_sekolah', action: 'update', payload: profileToSave }).catch(() => {});
      return;
    }
    try {
      await upsertProfilSekolahToSupabase(profileToSave);
    } catch (err) {
      console.warn('[Cloud Supabase] Gagal menyinkronkan profil_sekolah, masuk antrian offline:', err);
      await enqueueOfflineAction({ type: 'profil_sekolah', action: 'update', payload: profileToSave }).catch(() => {});
    }
  };

  const handleSaveProfilSekolah = (updated: ProfilSekolah) => {
    const saved = saveProfilSekolah(updated);
    setProfilSekolah(saved);
    if (saved.tahunPelajaran) {
      setAcademicYears((prev) => {
        if (prev.includes(saved.tahunPelajaran)) return prev;
        const next = [...prev, saved.tahunPelajaran].sort((a, b) => a.localeCompare(b));
        localStorage.setItem('edumaster_academic_years_v1', JSON.stringify(next));
        return next;
      });
    }
    syncProfilSekolahToCloud(saved).catch(() => {});
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (semesterBarRef.current && !semesterBarRef.current.contains(event.target as Node)) {
        setIsYearDropdownOpen(false);
        setIsAddingAcademicYear(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsYearDropdownOpen(false);
        setIsAddingAcademicYear(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const persistAcademicYears = async (nextYears: string[]) => {
    const sorted = Array.from(new Set(nextYears.map((y) => y.trim()).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b)
    );
    setAcademicYears(sorted);
    localStorage.setItem('edumaster_academic_years_v1', JSON.stringify(sorted));
    if (!isSupabaseConfigured()) return;
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!isOnline) {
      await enqueueOfflineAction({
        type: 'app_settings',
        action: 'update',
        payload: { key: 'academic_years', value: sorted },
      }).catch(() => {});
      return;
    }
    try {
      await upsertAppSettingToSupabase('academic_years', sorted);
    } catch {
      await enqueueOfflineAction({
        type: 'app_settings',
        action: 'update',
        payload: { key: 'academic_years', value: sorted },
      }).catch(() => {});
    }
  };

  const showSemesterChangeFeedback = (tahunPelajaran: string, semester: 'Ganjil' | 'Genap') => {
    const period = getSemesterPeriod(tahunPelajaran, semester);
    setSyncMessage(
      `Periode aktif diubah ke TP ${period.tahunPelajaran} Semester ${period.semester} (${period.dateRangeLabel}).`
    );
    if (semesterToastTimerRef.current) {
      window.clearTimeout(semesterToastTimerRef.current);
    }
    semesterToastTimerRef.current = window.setTimeout(() => {
      setSyncMessage((prev) =>
        prev && prev.startsWith('Periode aktif diubah ke') ? null : prev
      );
    }, 4000);
  };

  const handleToggleSemesterScope = () => {
    setSemesterScopeMode((prev) => {
      const next = prev === 'active' ? 'all' : 'active';
      try {
        localStorage.setItem('edumaster_semester_scope_mode', next);
      } catch {
        // ignore storage error
      }
      return next;
    });
  };

  const handleSelectSemester = (semester: 'Ganjil' | 'Genap') => {
    if (currentUserRole === 'Guru') return;
    if (profilSekolah.semester === semester) return;
    handleSaveProfilSekolah({ ...profilSekolah, semester });
    showSemesterChangeFeedback(profilSekolah.tahunPelajaran, semester);
  };

  const handleSelectTahunPelajaran = (tahunPelajaran: string) => {
    if (currentUserRole === 'Guru') return;
    setIsYearDropdownOpen(false);
    if (profilSekolah.tahunPelajaran === tahunPelajaran) return;
    handleSaveProfilSekolah({ ...profilSekolah, tahunPelajaran });
    showSemesterChangeFeedback(tahunPelajaran, profilSekolah.semester);
  };

  const handleAddAcademicYear = (e: FormEvent) => {
    e.preventDefault();
    if (currentUserRole === 'Guru') return;
    const trimmed = newAcademicYearInput.trim();
    if (!trimmed) return;
    const nextYears = Array.from(new Set([...academicYears, trimmed]));
    persistAcademicYears(nextYears).catch(() => {});
    handleSaveProfilSekolah({ ...profilSekolah, tahunPelajaran: trimmed });
    showSemesterChangeFeedback(trimmed, profilSekolah.semester);
    setNewAcademicYearInput('');
    setIsAddingAcademicYear(false);
  };

  const handleSyncProfilFromDapodik = (sekolah: DapodikSekolah) => {
    setProfilSekolah((prev) => {
      const merged = mergeDapodikSekolahIntoProfile(prev, sekolah);
      const saved = saveProfilSekolah(merged);
      syncProfilSekolahToCloud(saved).catch(() => {});
      return saved;
    });
  };

  const handleApplyDapodikSemester = (tahunPelajaran: string, semester: 'Ganjil' | 'Genap') => {
    if (currentUserRole === 'Guru') return;
    const trimmedYear = tahunPelajaran.trim();
    if (!trimmedYear) return;
    if (!academicYears.includes(trimmedYear)) {
      persistAcademicYears([...academicYears, trimmedYear]).catch(() => {});
    }
    handleSaveProfilSekolah({
      ...profilSekolah,
      tahunPelajaran: trimmedYear,
      semester,
    });
    showSemesterChangeFeedback(trimmedYear, semester);
  };

  const syncRombelToCloud = async (rombelToSave: RombelRingkas[]) => {
    if (!isSupabaseConfigured()) return;
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    if (!isOnline) {
      await enqueueOfflineAction({ type: 'rombel', action: 'update', payload: rombelToSave }).catch(() => {});
      return;
    }
    try {
      await upsertRombelListToSupabase(rombelToSave);
    } catch (err) {
      console.warn('[Cloud Supabase] Gagal menyinkronkan rombel, masuk antrian offline:', err);
      await enqueueOfflineAction({ type: 'rombel', action: 'update', payload: rombelToSave }).catch(() => {});
    }
  };

  const handleSyncRombelFromDapodik = (rombelList: DapodikRombel[]) => {
    const mapped = mapDapodikRombelToRingkas(rombelList);
    setDapodikRombel(mapped);
    saveRombelList(mapped);
    syncRombelToCloud(mapped).catch(() => {});
  };

  const handleSaveRombelList = (updated: RombelRingkas[]) => {
    setDapodikRombel(updated);
    saveRombelList(updated);
    syncRombelToCloud(updated).catch(() => {});
  };

  const rombelBadgeCount = useMemo(
    () => buildMergedRombelRows(dapodikRombel, siswa).length,
    [dapodikRombel, siswa]
  );

  // Auto-open modal triggers from Quick Actions
  const [autoOpenAddSuratMasuk, setAutoOpenAddSuratMasuk] = useState(false);
  const [autoOpenAddSuratKeluar, setAutoOpenAddSuratKeluar] = useState(false);
  const [mutasiTargetStudent, setMutasiTargetStudent] = useState<Siswa | null>(null);

  // Sidebar Menu Permission State (mapped by individual email address strings)
  const [menuPermissions, setMenuPermissions] = useState<Record<string, string[]>>(() => {
    const saved = localStorage.getItem('edumaster_menu_permissions_by_email');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error(e);
      }
    }
    return {};
  });

  const handleUpdateMenuPermissions = async (updated: Record<string, string[]>) => {
    setMenuPermissions(updated);
    localStorage.setItem('edumaster_menu_permissions_by_email', JSON.stringify(updated));

    const updatedUsersWithMenus: AppUser[] = users.map((u) => {
      const allowedMenusForUser: string[] = [];
      const menuIds = ['dashboard', 'siswa', 'guru', 'mutasi', 'tabungan', 'surat_masuk', 'surat_keluar'];

      menuIds.forEach((mId) => {
        const allowedList = updated[mId];
        const isSuper = u.role === 'Superadmin';
        const uEmailLower = (u?.email || '').toLowerCase();
        const isDefaultSuperadmin =
          uEmailLower === 'ahmadfawzanrohman@gmail.com' ||
          uEmailLower === 'fasen.syl@gmail.com' ||
          uEmailLower === 'fazan.syl@gmail.com' ||
          uEmailLower === 'ahmadrohman66@guru.sd.belajar.id';

        const allowedListSafe = (allowedList || []).filter((e): e is string => typeof e === 'string' && !!e).map((e) => e.toLowerCase());
        const isAllowedByDefault = !allowedList && mId !== 'tabungan';
        const isGuruCoreMenu = u.role === 'Guru' && (mId === 'siswa' || mId === 'guru');
        if (isSuper || isDefaultSuperadmin || isGuruCoreMenu || isAllowedByDefault || (uEmailLower && allowedListSafe.includes(uEmailLower))) {
          allowedMenusForUser.push(mId);
        }
      });

      return {
        ...u,
        allowedMenus: allowedMenusForUser,
      };
    });

    setUsers(updatedUsersWithMenus);
    localStorage.setItem('edumaster_users', JSON.stringify(updatedUsersWithMenus));

    let supabaseOk = false;
    if (isSupabaseConfigured()) {
      try {
        await Promise.all([
          upsertMenuPermissionsToSupabase(updated),
          upsertAppUsersToSupabase(updatedUsersWithMenus),
        ]);
        supabaseOk = true;
      } catch (supaErr) {
        console.warn('[Cloud Supabase] Gagal menyimpan menu_permissions ke Supabase, masuk antrian offline:', supaErr);
        await enqueueOfflineAction({ type: 'app_settings', action: 'update', payload: { key: 'menu_permissions', value: updated } }).catch(() => {});
        await enqueueOfflineAction({ type: 'app_settings', action: 'update', payload: { key: 'app_users', value: updatedUsersWithMenus } }).catch(() => {});
      }
    }

    try {
      await Promise.all(updatedUsersWithMenus.map((u) => saveLl1Login(u)));
      console.log('Successfully saved menu permissions to Firestore & Supabase.');
    } catch (err) {
      console.warn('Firestore saveLl1Login warning during permissions update:', err);
      if (!supabaseOk) {
        throw err;
      }
    }
  };

  // AI Insight state
  const [aiInsightText, setAiInsightText] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Compute current user role and superadmin status
  const currentUserObj = users.find(u => u?.email && user?.email && u.email.toLowerCase() === user.email.toLowerCase());
  const userEmailLower = user?.email?.toLowerCase() || '';
  const isDefaultSuperadmin = userEmailLower === 'ahmadfawzanrohman@gmail.com' || 
                              userEmailLower === 'fasen.syl@gmail.com' || 
                              userEmailLower === 'fazan.syl@gmail.com' ||
                              userEmailLower === 'ahmadrohman66@guru.sd.belajar.id';
  const currentUserRole = currentUserObj?.role || (isDefaultSuperadmin ? 'Superadmin' : 'Guru');
  const isSuperadmin = currentUserRole === 'Superadmin';

  const isTabVisible = (tab: string) => {
    if (isSuperadmin || isDefaultSuperadmin) return true;
    const userEmail = user?.email?.toLowerCase();
    if (!userEmail) return false;
    const isQrGuest = userEmail === 'pembaca.qr@lombanglaok1.sch.id';
    if (tab === 'profil_sekolah' || tab === 'rombel' || tab === 'surat_keterangan') {
      return !isQrGuest;
    }
    if (tab === 'dapodik') {
      return !isQrGuest && (currentUserRole === 'Admin' || currentUserRole === 'Kepala Sekolah');
    }
    if (!isQrGuest && currentUserRole === 'Guru' && (tab === 'siswa' || tab === 'guru')) {
      return true;
    }
    const allowedEmails = menuPermissions[tab];
    if (tab === 'tabungan') {
      if (!allowedEmails) return false; // Default deny for tabungan
      const allowedEmailsSafe = allowedEmails.filter((e): e is string => typeof e === 'string' && !!e).map(e => e.toLowerCase());
      return allowedEmailsSafe.includes(userEmail);
    }
    if (!allowedEmails) return true; // default to allowed if not set
    const allowedEmailsSafe = allowedEmails.filter((e): e is string => typeof e === 'string' && !!e).map(e => e.toLowerCase());
    return allowedEmailsSafe.includes(userEmail);
  };

  // Redirect to dashboard if user is not a superadmin and settings tab is active, or if they don't have access to active tab
  useEffect(() => {
    if (isAuthChecking || needsAuth) return;

    if (activeTab === 'settings') {
      if (!isSuperadmin) {
        setActiveTab('dashboard');
      }
      return;
    }

    // Check custom menu permissions
    const hasPermission = isTabVisible(activeTab);

    if (!hasPermission) {
      // Find the first tab they do have permission for
      const tabsOrdered = ['dashboard', 'siswa', 'guru', 'tabungan', 'absensi', 'surat_masuk', 'surat_keluar'] as const;
      const fallbackTab = tabsOrdered.find(t => isTabVisible(t));
      if (fallbackTab) {
        setActiveTab(fallbackTab);
      }
    }
  }, [activeTab, isSuperadmin, currentUserRole, user?.email, menuPermissions, isAuthChecking, needsAuth]);

  // 1. Initialize Firebase Auth and handle token cache
  useEffect(() => {
    // Check if there is a cached bypass login
    const cachedBypassUser = localStorage.getItem('edumaster_bypass_user');
    const cachedBypassToken = localStorage.getItem('edumaster_bypass_token');
    if (cachedBypassUser && cachedBypassToken) {
      try {
        const parsedUser = JSON.parse(cachedBypassUser);
        setUser(parsedUser);
        setToken(cachedBypassToken);
        setNeedsAuth(false);
        setIsAuthChecking(false);
        return;
      } catch (e) {
        localStorage.removeItem('edumaster_bypass_user');
        localStorage.removeItem('edumaster_bypass_token');
      }
    }

    const unsubscribe = initAuth(
      async (currentUser, accessToken) => {
        setIsAuthChecking(true);
        try {
          if (currentUser && currentUser.email) {
            // Check if user is registered/allowed in Firestore
            await syncUserOnLogin(currentUser.email, currentUser.displayName || 'User');
            setUser(currentUser);
            setToken(accessToken);
            setNeedsAuth(false);
            setLoginError(null);
          } else {
            setUser(null);
            setToken(null);
            setNeedsAuth(true);
          }
        } catch (err: any) {
          console.error("Auth state validation error:", err);
          await logout();
          setUser(null);
          setToken(null);
          setNeedsAuth(true);
          if (err.message === 'NOT_IN_ALLOWED_LIST') {
            setLoginError('not-allowed');
          } else {
            setLoginError(err.message || String(err));
          }
        } finally {
          setIsAuthChecking(false);
        }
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

  // Load users from Firestore & Cloud Supabase
  const loadUsersFromFirestore = async () => {
    try {
      const [dbUsersResult, supaUsersResult, supaMenuPerms] = await Promise.all([
        fetchLl1Logins().catch(() => null),
        isSupabaseConfigured() ? fetchAppUsersFromSupabase().catch(() => []) : Promise.resolve([]),
        isSupabaseConfigured() ? fetchMenuPermissionsFromSupabase().catch(() => null) : Promise.resolve(null),
      ]);

      const dbUsers: AppUser[] = Array.isArray(dbUsersResult) ? dbUsersResult : [];
      const supaUsers: AppUser[] = Array.isArray(supaUsersResult) ? supaUsersResult : [];

      // Default/pre-seeded users list to ensure they always show up in settings
      const defaultUsers: AppUser[] = [
        {
          id: 'mohammad-ilyas-superadmin',
          name: 'Mohammad Ilyas, M.Pd.',
          email: 'mohammadilyas69@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        },
        {
          id: 'admin-m-hodri36',
          name: 'M. Hodri',
          email: 'm.hodri36@admin.sd.belajar.id',
          role: 'Admin',
          createdAt: new Date().toISOString()
        },
        {
          id: 'admin-mohnaufan56',
          name: 'Moh. Naufan',
          email: 'mohnaufan56@guru.sd.belajar.id',
          role: 'Admin',
          createdAt: new Date().toISOString()
        },
        {
          id: 'ahmad-rohman-superadmin',
          name: 'Ahmad Rohman',
          email: 'ahmadrohman66@guru.sd.belajar.id',
          role: 'Superadmin',
          createdAt: new Date().toISOString()
        },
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
        },
        {
          id: 'guru-tayidatulbiroh97',
          name: 'Tayidatul Biroh',
          email: 'tayidatulbiroh97@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        },
        {
          id: 'guru-muhandokokuncoro99',
          name: 'Muhandoko Kuncoro',
          email: 'muhandokokuncoro99@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        },
        {
          id: 'guru-nurmadjid24',
          name: 'Nur Madjid',
          email: 'nurmadjid24@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        },
        {
          id: 'guru-homsiatulfalah10',
          name: 'Homsiatul Falah',
          email: 'homsiatulfalah10@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        },
        {
          id: 'guru-mohammadkurdi711',
          name: 'Mohammad Kurdi',
          email: 'mohammadkurdi711@guru.sd.belajar.id',
          role: 'Guru',
          createdAt: new Date().toISOString()
        }
      ];

      // Merge: prefer Firestore + Cloud Supabase + defaults
      const mergedByEmail = new Map<string, AppUser>();
      for (const u of [...supaUsers, ...dbUsers]) {
        if (!u?.email) continue;
        mergedByEmail.set(u.email.toLowerCase(), u);
      }
      for (const defUser of defaultUsers) {
        const key = defUser.email.toLowerCase();
        if (!mergedByEmail.has(key)) {
          mergedByEmail.set(key, defUser);
        }
      }
      const mergedUsers = Array.from(mergedByEmail.values());

      if (mergedUsers.length > 0) {
        setUsers(mergedUsers);
        setAllowedUsers(mergedUsers);
        localStorage.setItem('edumaster_users', JSON.stringify(mergedUsers));

        if (isSupabaseConfigured() && supaUsers.length === 0) {
          upsertAppUsersToSupabase(mergedUsers).catch(() => {});
        }

        if (supaMenuPerms && Object.keys(supaMenuPerms).length > 0) {
          setMenuPermissions(supaMenuPerms);
          localStorage.setItem('edumaster_menu_permissions_by_email', JSON.stringify(supaMenuPerms));
        } else {
          // Reconstruct menu permissions from each user's allowedMenus!
          const reconstructedPermissions: Record<string, string[]> = {
            dashboard: [],
            siswa: [],
            guru: [],
            mutasi: [],
            tabungan: [],
            surat_masuk: [],
            surat_keluar: []
          };

          let hasCustomPermission = false;
          mergedUsers.forEach(u => {
            if (u.allowedMenus && u.email) {
              hasCustomPermission = true;
              u.allowedMenus.forEach(menuId => {
                if (reconstructedPermissions[menuId] && !reconstructedPermissions[menuId].some(e => e.toLowerCase() === u.email.toLowerCase())) {
                  reconstructedPermissions[menuId].push(u.email);
                }
              });
            }
          });

          // Only overwrite if at least one user has customized permissions, while preserving default access and Guru access to Siswa & Guru
          if (hasCustomPermission) {
            const defaultMenus = ['dashboard', 'siswa', 'guru', 'mutasi', 'surat_masuk', 'surat_keluar'];
            mergedUsers.forEach(u => {
              if (!u.email) return;
              if (!u.allowedMenus) {
                defaultMenus.forEach(menuId => {
                  if (!reconstructedPermissions[menuId].some(e => e.toLowerCase() === u.email.toLowerCase())) {
                    reconstructedPermissions[menuId].push(u.email);
                  }
                });
              } else if (u.role === 'Guru') {
                ['siswa', 'guru'].forEach(menuId => {
                  if (!reconstructedPermissions[menuId].some(e => e.toLowerCase() === u.email.toLowerCase())) {
                    reconstructedPermissions[menuId].push(u.email);
                  }
                });
              }
            });
            setMenuPermissions(reconstructedPermissions);
            localStorage.setItem('edumaster_menu_permissions_by_email', JSON.stringify(reconstructedPermissions));
          }
        }
      }
    } catch (err: any) {
      // If permission is denied (non-admin), fetch only their own user data
      const isPermissionDenied = err?.message?.includes('permission') || err?.code?.includes('permission') || JSON.stringify(err).includes('permission');
      if (isPermissionDenied && user && user.email) {
        try {
          const myUserObj = await syncUserOnLogin(user.email, user.displayName || 'User');
          setUsers([myUserObj]);
          localStorage.setItem('edumaster_users', JSON.stringify([myUserObj]));
        } catch (subErr) {
          console.warn('Gagal memuat profil pengguna mandiri:', subErr);
        }
      } else {
        console.error('Gagal memuat pengguna dari Firestore/Supabase:', err);
      }
    }
  };

  // Sync logged in user in 'll1login' collection and fetch all users
  useEffect(() => {
    if (user && user.email) {
      syncUserOnLogin(user.email, user.displayName || 'User')
        .catch(() => {})
        .finally(() => {
          loadUsersFromFirestore();
        });
    }
  }, [user]);

  // Auto-load Siswa, Guru, and school data automatically upon authenticated login
  const hasAutoSyncedEmailRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isAuthChecking && !needsAuth && user?.email) {
      const emailKey = user.email.toLowerCase();
      if (hasAutoSyncedEmailRef.current !== emailKey) {
        hasAutoSyncedEmailRef.current = emailKey;
        loadAllData();
      }
    } else if (needsAuth) {
      hasAutoSyncedEmailRef.current = null;
    }
  }, [isAuthChecking, needsAuth, user?.email]);

  // Initialize cached & Cloud Supabase allowed users on login screen
  useEffect(() => {
    try {
      const cached = localStorage.getItem('edumaster_users');
      if (cached) {
        setAllowedUsers(JSON.parse(cached));
      }
    } catch (e) {
      console.warn('Failed to load allowed users from cache:', e);
    }
    if (isSupabaseConfigured() && (typeof navigator === 'undefined' || navigator.onLine)) {
      fetchAppUsersFromSupabase()
        .then((supaUsers) => {
          if (Array.isArray(supaUsers) && supaUsers.length > 0) {
            setAllowedUsers(supaUsers);
            setUsers(supaUsers);
            localStorage.setItem('edumaster_users', JSON.stringify(supaUsers));
          }
        })
        .catch(() => {});
    }
  }, []);

  // 1.5. Load initial persistent offline data immediately on app launch (Offline-First, no auto network fetch)
  useEffect(() => {
    const initOfflineStorage = async () => {
      try {
        const offline = await loadInitialOfflineState();
        if (offline.siswa && offline.siswa.length > 0) setSiswa(offline.siswa);
        if (offline.guru && offline.guru.length > 0) setGuru(offline.guru);
        if (offline.suratMasuk && offline.suratMasuk.length > 0) setSuratMasuk(offline.suratMasuk);
        if (offline.suratKeluar && offline.suratKeluar.length > 0) setSuratKeluar(offline.suratKeluar);
        if (offline.auditLogs && offline.auditLogs.length > 0) setAuditLogs(offline.auditLogs);
        if (offline.mutasiSiswa && offline.mutasiSiswa.length > 0) setMutasi(offline.mutasiSiswa);
      } catch (err) {
        console.warn('[Offline-First] Error loading initial offline state:', err);
      }
    };
    initOfflineStorage();
  }, []);

  // 1.6. Realtime Subscriptions for Master Data & Surat (Supabase Realtime Engine)
  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    const channelMasuk = subscribeSuratMasukRealtime(
      (newSurat) => {
        setSuratMasuk((prev) => {
          const next = prev.some((s) => s.noAgenda === newSurat.noAgenda)
            ? prev.map((s) => (s.noAgenda === newSurat.noAgenda ? newSurat : s))
            : [newSurat, ...prev];
          saveOfflineStore('surat_masuk', next, 'noAgenda').catch(() => {});
          return next;
        });
      },
      (updatedSurat) => {
        setSuratMasuk((prev) => {
          const next = prev.map((s) => (s.noAgenda === updatedSurat.noAgenda ? updatedSurat : s));
          saveOfflineStore('surat_masuk', next, 'noAgenda').catch(() => {});
          return next;
        });
      },
      (deletedNoAgenda) => {
        setSuratMasuk((prev) => {
          const next = prev.filter((s) => s.noAgenda !== deletedNoAgenda);
          saveOfflineStore('surat_masuk', next, 'noAgenda').catch(() => {});
          return next;
        });
      }
    );

    const channelKeluar = subscribeSuratKeluarRealtime(
      (newSurat) => {
        setSuratKeluar((prev) => {
          const next = prev.some((s) => s.noAgenda === newSurat.noAgenda)
            ? prev.map((s) => (s.noAgenda === newSurat.noAgenda ? newSurat : s))
            : [newSurat, ...prev];
          saveOfflineStore('surat_keluar', next, 'noAgenda').catch(() => {});
          return next;
        });
      },
      (updatedSurat) => {
        setSuratKeluar((prev) => {
          const next = prev.map((s) => (s.noAgenda === updatedSurat.noAgenda ? updatedSurat : s));
          saveOfflineStore('surat_keluar', next, 'noAgenda').catch(() => {});
          return next;
        });
      },
      (deletedNoAgenda) => {
        setSuratKeluar((prev) => {
          const next = prev.filter((s) => s.noAgenda !== deletedNoAgenda);
          saveOfflineStore('surat_keluar', next, 'noAgenda').catch(() => {});
          return next;
        });
      }
    );

    const channelSiswa = subscribeSiswaRealtime(
      (newSiswa) => {
        setSiswa((prev) => {
          const exists = prev.some((s) => s.nisn === newSiswa.nisn);
          const next = exists
            ? prev.map((s) => (s.nisn === newSiswa.nisn ? { ...s, ...newSiswa } : s))
            : [...prev, { ...newSiswa, rowNumber: prev.length + 2 }];
          saveOfflineStore('siswa', next, 'nisn').catch(() => {});
          return next;
        });
      },
      (updatedSiswa) => {
        setSiswa((prev) => {
          const exists = prev.some((s) => s.nisn === updatedSiswa.nisn);
          const next = exists
            ? prev.map((s) => (s.nisn === updatedSiswa.nisn ? { ...s, ...updatedSiswa } : s))
            : [...prev, { ...updatedSiswa, rowNumber: prev.length + 2 }];
          saveOfflineStore('siswa', next, 'nisn').catch(() => {});
          return next;
        });
      },
      (deletedNisn) => {
        setSiswa((prev) => {
          const next = prev.filter((s) => s.nisn !== deletedNisn);
          saveOfflineStore('siswa', next, 'nisn').catch(() => {});
          return next;
        });
      }
    );

    const channelGuru = subscribeGuruRealtime(
      (newGuru) => {
        setGuru((prev) => {
          const exists = prev.some((g) => (g.nip && g.nip === newGuru.nip) || (g.nuptk && g.nuptk === newGuru.nuptk));
          const next = exists
            ? prev.map((g) => ((g.nip && g.nip === newGuru.nip) || (g.nuptk && g.nuptk === newGuru.nuptk)) ? { ...g, ...newGuru } : g)
            : [...prev, newGuru];
          saveOfflineStore('guru', next, 'nip').catch(() => {});
          return next;
        });
      },
      (updatedGuru) => {
        setGuru((prev) => {
          const exists = prev.some((g) => (g.nip && g.nip === updatedGuru.nip) || (g.nuptk && g.nuptk === updatedGuru.nuptk));
          const next = exists
            ? prev.map((g) => ((g.nip && g.nip === updatedGuru.nip) || (g.nuptk && g.nuptk === updatedGuru.nuptk)) ? { ...g, ...updatedGuru } : g)
            : [...prev, updatedGuru];
          saveOfflineStore('guru', next, 'nip').catch(() => {});
          return next;
        });
      },
      (deletedNip) => {
        setGuru((prev) => {
          const next = prev.filter((g) => g.nip !== deletedNip && g.nuptk !== deletedNip);
          saveOfflineStore('guru', next, 'nip').catch(() => {});
          return next;
        });
      }
    );

    const channelMutasi = subscribeMutasiSiswaRealtime(
      (newMutasi) => {
        setMutasi((prev) => {
          const exists = prev.some((m) => m.id === newMutasi.id);
          const next = exists
            ? prev.map((m) => (m.id === newMutasi.id ? newMutasi : m))
            : [newMutasi, ...prev];
          saveOfflineStore('mutasi_siswa', next, 'id').catch(() => {});
          return next;
        });
      },
      (updatedMutasi) => {
        setMutasi((prev) => {
          const exists = prev.some((m) => m.id === updatedMutasi.id);
          const next = exists
            ? prev.map((m) => (m.id === updatedMutasi.id ? updatedMutasi : m))
            : [updatedMutasi, ...prev];
          saveOfflineStore('mutasi_siswa', next, 'id').catch(() => {});
          return next;
        });
      },
      (deletedId) => {
        setMutasi((prev) => {
          const next = prev.filter((m) => m.id !== deletedId);
          saveOfflineStore('mutasi_siswa', next, 'id').catch(() => {});
          return next;
        });
      }
    );

    const channelProfil = subscribeProfilSekolahRealtime((remoteProfil) => {
      const saved = saveProfilSekolah(remoteProfil);
      setProfilSekolah(saved);
    });

    const channelRombel = subscribeRombelRealtime(() => {
      fetchRombelFromSupabase()
        .then((remoteList) => {
          if (Array.isArray(remoteList)) {
            setDapodikRombel(remoteList);
            saveRombelList(remoteList);
          }
        })
        .catch(() => {});
    });

    const channelAppSettings = subscribeAppSettingsRealtime((key, value) => {
      if (key === 'profil_sekolah' && value?.namaSekolah) {
        const saved = saveProfilSekolah(value as ProfilSekolah);
        setProfilSekolah(saved);
      } else if (key === 'rombel_list' && Array.isArray(value)) {
        setDapodikRombel(value as RombelRingkas[]);
        saveRombelList(value as RombelRingkas[]);
      } else if (key === 'surat_config' && value) {
        if (value.masukPrefix) {
          setSuratMasukPrefix(String(value.masukPrefix));
          localStorage.setItem('edumaster_surat_masuk_prefix', String(value.masukPrefix));
        }
        if (value.keluarPrefix) {
          setSuratKeluarPrefix(String(value.keluarPrefix));
          localStorage.setItem('edumaster_surat_keluar_prefix', String(value.keluarPrefix));
        }
        if (value.masukStartNum) {
          localStorage.setItem('edumaster_surat_masuk_start_num', String(value.masukStartNum));
        }
        if (value.keluarStartNum) {
          localStorage.setItem('edumaster_surat_keluar_start_num', String(value.keluarStartNum));
        }
      } else if (key === 'app_users' && Array.isArray(value)) {
        setUsers(value as AppUser[]);
        setAllowedUsers(value as AppUser[]);
        localStorage.setItem('edumaster_users', JSON.stringify(value));
      } else if (key === 'menu_permissions' && value && typeof value === 'object') {
        setMenuPermissions(value as Record<string, string[]>);
        localStorage.setItem('edumaster_menu_permissions_by_email', JSON.stringify(value));
      } else if (key === 'academic_years' && Array.isArray(value)) {
        const cleaned = Array.from(new Set(value.map((v) => String(v || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));
        setAcademicYears(cleaned);
        localStorage.setItem('edumaster_academic_years_v1', JSON.stringify(cleaned));
      } else if (key === 'absensi_sheet_config' && value && typeof value === 'object') {
        saveAbsensiSheetConfigLocal(value as AbsensiSheetConfig);
      }
    });

    return () => {
      const client = getSupabaseClient();
      if (client) {
        if (channelMasuk) client.removeChannel(channelMasuk);
        if (channelKeluar) client.removeChannel(channelKeluar);
        if (channelSiswa) client.removeChannel(channelSiswa);
        if (channelGuru) client.removeChannel(channelGuru);
        if (channelMutasi) client.removeChannel(channelMutasi);
        if (channelProfil) client.removeChannel(channelProfil);
        if (channelRombel) client.removeChannel(channelRombel);
        if (channelAppSettings) client.removeChannel(channelAppSettings);
      }
    };
  }, []);

  // Load all master data from Supabase (with Offline Persistence)
  const loadAllData = async () => {
    setIsDataLoading(true);
    setErrorMessage(null);
    setSyncMessage('L O A D I N G . . .');

    try {
      let siswaList: Siswa[] = [];
      let guruList: Guru[] = [];
      let auditLogList: AuditLog[] = [];
      let mutasiList: MutasiSiswaType[] = [];
      let finalSuratMasuk: SuratMasuk[] = [];
      let finalSuratKeluar: SuratKeluar[] = [];

      if (isSupabaseConfigured()) {
        try {
          const [s, g, a, m, sm, sk, remoteProfil, remoteRombel, remoteSuratCfg, remoteUsers, remoteMenuPerms, , remoteAcademicYears, remoteAbsensiSheetCfg] = await Promise.all([
            fetchSiswaFromSupabase(),
            fetchGuruFromSupabase(),
            fetchAuditLogsFromSupabase(),
            fetchMutasiSiswaFromSupabase(),
            fetchSuratMasukFromSupabase(),
            fetchSuratKeluarFromSupabase(),
            fetchProfilSekolahFromSupabase().catch(() => null),
            fetchRombelFromSupabase().catch(() => []),
            fetchSuratConfigFromSupabase().catch(() => null),
            fetchAppUsersFromSupabase().catch(() => []),
            fetchMenuPermissionsFromSupabase().catch(() => null),
            fetchHariLiburFromSupabase().catch(() => []),
            fetchAppSettingFromSupabase<string[]>('academic_years').catch(() => null),
            fetchAppSettingFromSupabase<AbsensiSheetConfig>('absensi_sheet_config').catch(() => null),
          ]);
          if (remoteAbsensiSheetCfg && typeof remoteAbsensiSheetCfg === 'object') {
            saveAbsensiSheetConfigLocal(remoteAbsensiSheetCfg);
          }
          siswaList = s || [];
          guruList = g || [];
          auditLogList = a || [];
          mutasiList = m || [];
          finalSuratMasuk = sm || [];
          finalSuratKeluar = sk || [];

          if (remoteProfil && remoteProfil.namaSekolah) {
            const saved = saveProfilSekolah(remoteProfil);
            setProfilSekolah(saved);
          } else {
            const localProfil = loadProfilSekolah();
            upsertProfilSekolahToSupabase(localProfil).catch(() => {});
          }

          if (Array.isArray(remoteAcademicYears) && remoteAcademicYears.length > 0) {
            const mergedYears = Array.from(
              new Set([
                ...['2024/2025', '2025/2026', '2026/2027'],
                ...remoteAcademicYears.map((y) => String(y || '').trim()).filter(Boolean),
                ...(remoteProfil?.tahunPelajaran ? [remoteProfil.tahunPelajaran] : []),
              ])
            ).sort((a, b) => a.localeCompare(b));
            setAcademicYears(mergedYears);
            localStorage.setItem('edumaster_academic_years_v1', JSON.stringify(mergedYears));
          }

          if (Array.isArray(remoteRombel) && remoteRombel.length > 0) {
            setDapodikRombel(remoteRombel);
            saveRombelList(remoteRombel);
          } else {
            const localRombel = loadSavedRombel();
            if (localRombel.length > 0) {
              upsertRombelListToSupabase(localRombel).catch(() => {});
            }
          }

          if (remoteSuratCfg) {
            if (remoteSuratCfg.masukPrefix) {
              setSuratMasukPrefix(remoteSuratCfg.masukPrefix);
              localStorage.setItem('edumaster_surat_masuk_prefix', remoteSuratCfg.masukPrefix);
            }
            if (remoteSuratCfg.keluarPrefix) {
              setSuratKeluarPrefix(remoteSuratCfg.keluarPrefix);
              localStorage.setItem('edumaster_surat_keluar_prefix', remoteSuratCfg.keluarPrefix);
            }
            if (remoteSuratCfg.masukStartNum) {
              localStorage.setItem('edumaster_surat_masuk_start_num', String(remoteSuratCfg.masukStartNum));
            }
            if (remoteSuratCfg.keluarStartNum) {
              localStorage.setItem('edumaster_surat_keluar_start_num', String(remoteSuratCfg.keluarStartNum));
            }
          } else {
            const currentMasukPrefix = localStorage.getItem('edumaster_surat_masuk_prefix') || suratMasukPrefix;
            const currentKeluarPrefix = localStorage.getItem('edumaster_surat_keluar_prefix') || suratKeluarPrefix;
            const currentMasukStart = Math.max(1, parseInt(localStorage.getItem('edumaster_surat_masuk_start_num') || '1', 10) || 1);
            const currentKeluarStart = Math.max(1, parseInt(localStorage.getItem('edumaster_surat_keluar_start_num') || '1', 10) || 1);
            upsertSuratConfigToSupabase({
              masukPrefix: currentMasukPrefix,
              keluarPrefix: currentKeluarPrefix,
              masukStartNum: currentMasukStart,
              keluarStartNum: currentKeluarStart,
            }).catch(() => {});
          }

          if (Array.isArray(remoteUsers) && remoteUsers.length > 0) {
            setUsers(remoteUsers);
            setAllowedUsers(remoteUsers);
            localStorage.setItem('edumaster_users', JSON.stringify(remoteUsers));
          } else if (users.length > 0) {
            upsertAppUsersToSupabase(users).catch(() => {});
          }

          if (remoteMenuPerms && Object.keys(remoteMenuPerms).length > 0) {
            setMenuPermissions(remoteMenuPerms);
            localStorage.setItem('edumaster_menu_permissions_by_email', JSON.stringify(remoteMenuPerms));
          } else if (Object.keys(menuPermissions).length > 0) {
            upsertMenuPermissionsToSupabase(menuPermissions).catch(() => {});
          }

          // Seed local hari libur to Cloud if Cloud is empty and local exists
          const localHolidays = getLocalHariLibur();
          if (localHolidays.length > 0) {
            fetchHariLiburFromSupabase()
              .then((cloudH) => {
                if (!cloudH || cloudH.length === 0) {
                  Promise.all(localHolidays.map((h) => upsertHariLiburToSupabase(h))).catch(() => {});
                }
              })
              .catch(() => {});
          }
        } catch (supaErr: any) {
          console.warn('Supabase fetch error, will fallback to local cache:', supaErr);
        }
      }

      // If empty from Supabase, load from local offline cache independently
      const offline = await loadInitialOfflineState();
      if (siswaList.length === 0 && offline.siswa && offline.siswa.length > 0) siswaList = offline.siswa;
      if (guruList.length === 0 && offline.guru && offline.guru.length > 0) guruList = offline.guru;
      if (finalSuratMasuk.length === 0 && offline.suratMasuk && offline.suratMasuk.length > 0) finalSuratMasuk = offline.suratMasuk;
      if (finalSuratKeluar.length === 0 && offline.suratKeluar && offline.suratKeluar.length > 0) finalSuratKeluar = offline.suratKeluar;
      if (auditLogList.length === 0 && offline.auditLogs && offline.auditLogs.length > 0) auditLogList = offline.auditLogs;
      if (mutasiList.length === 0 && offline.mutasiSiswa && offline.mutasiSiswa.length > 0) mutasiList = offline.mutasiSiswa;

      // Sort siswa and guru alphabetically by default
      siswaList.sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' }));
      guruList.sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' }));

      setSiswa(siswaList);
      setGuru(guruList);
      setSuratMasuk(finalSuratMasuk);
      setSuratKeluar(finalSuratKeluar);
      setAuditLogs(auditLogList);
      setMutasi(mutasiList);

      // Save to Offline Persistent Storage (IndexedDB + localStorage)
      persistAllDataLocally({
        siswa: siswaList,
        guru: guruList,
        suratMasuk: finalSuratMasuk,
        suratKeluar: finalSuratKeluar,
        auditLogs: auditLogList,
        users: users,
        mutasiSiswa: mutasiList,
      }).catch((e) => console.warn('Background offline cache save:', e));

      setSyncMessage('Data berhasil disinkronkan!');
      setTimeout(() => setSyncMessage(null), 3000);
    } catch (err: any) {
      console.warn('[Offline Fallback] Network sync failed, loading from local offline cache:', err);
      try {
        const offline = await loadInitialOfflineState();
        if (offline.siswa && offline.siswa.length > 0) {
          const sorted = [...offline.siswa].sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' }));
          setSiswa(sorted);
        }
        if (offline.guru && offline.guru.length > 0) {
          const sorted = [...offline.guru].sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' }));
          setGuru(sorted);
        }
        if (offline.suratMasuk && offline.suratMasuk.length > 0) setSuratMasuk(offline.suratMasuk);
        if (offline.suratKeluar && offline.suratKeluar.length > 0) setSuratKeluar(offline.suratKeluar);
        if (offline.auditLogs && offline.auditLogs.length > 0) setAuditLogs(offline.auditLogs);
        if (offline.mutasiSiswa && offline.mutasiSiswa.length > 0) setMutasi(offline.mutasiSiswa);
      } catch (offlineErr) {
        console.error(offlineErr);
      }
      setSyncMessage('Mode Offline: Memuat database tersimpan di perangkat.');
      setTimeout(() => setSyncMessage(null), 3500);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleClearAuditLogs = async () => {
    if (isDemoMode) {
      setAuditLogs([]);
      localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify([]));
      return;
    }

    try {
      await clearAuditLogsInSupabase();
      setAuditLogs([]);
      saveOfflineStore('audit_logs', [], 'timestamp').catch(() => {});
    } catch (err: any) {
      console.error(err);
      throw err;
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

  // 4. CRUD operations for Siswa (Students) - Supabase & Offline-First
  const handleAddSiswa = async (student: Siswa) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data siswa!');
      return;
    }
    
    setIsDataLoading(true);
    const studentWithRow = { ...student, rowNumber: student.rowNumber || siswa.length + 2 };
    const updatedSiswa = [...siswa, studentWithRow];

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (!canExecuteOnline) {
      // Offline fallback: Save locally and queue for sync
      setSiswa(updatedSiswa);
      await saveOfflineStore('siswa', updatedSiswa, 'nisn');
      await enqueueOfflineAction({ type: 'siswa', action: 'create', payload: student });
      
      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'TAMBAH',
        category: 'SISWA',
        details: `[Offline] Menambahkan siswa baru: ${student.nama} (NISN: ${student.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Siswa disimpan di perangkat (Offline). Akan otomatis disinkronkan saat terhubung!');
      setTimeout(() => setSyncMessage(null), 4000);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertSiswaToSupabase(student);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'TAMBAH',
        category: 'SISWA',
        details: `Menambahkan siswa baru: ${student.nama} (NISN: ${student.nisn || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Add Siswa online failed, saving offline:', err);
      setSiswa(updatedSiswa);
      await saveOfflineStore('siswa', updatedSiswa, 'nisn');
      await enqueueOfflineAction({ type: 'siswa', action: 'create', payload: student });
      setSyncMessage('Koneksi terganggu. Siswa disimpan lokal & masuk antrian sinkronisasi.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateSiswa = async (student: Siswa) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data siswa!');
      return;
    }

    setIsDataLoading(true);
    const updatedSiswa = siswa.map(s => s.nisn === student.nisn ? { ...student, rowNumber: s.rowNumber } : s);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (!canExecuteOnline) {
      setSiswa(updatedSiswa);
      await saveOfflineStore('siswa', updatedSiswa, 'nisn');
      await enqueueOfflineAction({ type: 'siswa', action: 'update', payload: student });
      
      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'UBAH',
        category: 'SISWA',
        details: `[Offline] Memperbarui data siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Perubahan siswa disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertSiswaToSupabase(student);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'UBAH',
        category: 'SISWA',
        details: `Memperbarui data siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Update Siswa online failed, saving offline:', err);
      setSiswa(updatedSiswa);
      await saveOfflineStore('siswa', updatedSiswa, 'nisn');
      await enqueueOfflineAction({ type: 'siswa', action: 'update', payload: student });
      setSyncMessage('Perubahan disimpan lokal dan akan disinkronkan saat terhubung kembali.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteSiswa = async (student: Siswa) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data siswa!');
      return;
    }

    setIsDataLoading(true);
    const updatedSiswa = siswa.filter(s => s.nisn !== student.nisn);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (!canExecuteOnline) {
      setSiswa(updatedSiswa);
      await saveOfflineStore('siswa', updatedSiswa, 'nisn');
      await enqueueOfflineAction({ type: 'siswa', action: 'delete', payload: { ...student, sheetName: 'DATA SISWA' } });
      
      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'HAPUS',
        category: 'SISWA',
        details: `[Offline] Menghapus siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Siswa dihapus dari penyimpanan perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await deleteSiswaFromSupabase(student.nisn);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'HAPUS',
        category: 'SISWA',
        details: `Menghapus siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Delete Siswa online failed, saving offline:', err);
      setSiswa(updatedSiswa);
      await saveOfflineStore('siswa', updatedSiswa, 'nisn');
      await enqueueOfflineAction({ type: 'siswa', action: 'delete', payload: { ...student, sheetName: 'DATA SISWA' } });
      setSyncMessage('Penghapusan disimpan secara lokal & akan disinkronkan saat terhubung.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 5. CRUD operations for Guru (Teachers) - Supabase & Offline-First
  const handleAddGuru = async (teacher: Guru) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data guru!');
      return;
    }

    setIsDataLoading(true);
    const teacherWithRow = { ...teacher, rowNumber: teacher.rowNumber || guru.length + 2 };
    const updatedGuru = [...guru, teacherWithRow];
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (!canExecuteOnline) {
      setGuru(updatedGuru);
      await saveOfflineStore('guru', updatedGuru, 'nip');
      await enqueueOfflineAction({ type: 'guru', action: 'create', payload: teacher });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'TAMBAH',
        category: 'GURU',
        details: `[Offline] Menambahkan guru baru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Guru disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertGuruToSupabase(teacher);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'TAMBAH',
        category: 'GURU',
        details: `Menambahkan guru baru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Add Guru online failed, saving offline:', err);
      setGuru(updatedGuru);
      await saveOfflineStore('guru', updatedGuru, 'nip');
      await enqueueOfflineAction({ type: 'guru', action: 'create', payload: teacher });
      setSyncMessage('Guru disimpan lokal dan akan disinkronkan saat terhubung kembali.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateGuru = async (teacher: Guru) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data guru!');
      return;
    }

    setIsDataLoading(true);
    const updatedGuru = guru.map(g => {
      const isMatch = (teacher.rowNumber && g.rowNumber === teacher.rowNumber) ||
        (teacher.nip && teacher.nip !== '-' && g.nip === teacher.nip) ||
        (teacher.nuptk && teacher.nuptk !== '-' && g.nuptk === teacher.nuptk) ||
        (g.nama.toLowerCase() === teacher.nama.toLowerCase());
      return isMatch ? { ...g, ...teacher, rowNumber: g.rowNumber || teacher.rowNumber } : g;
    });

    // Simpan ke state dan storage lokal terlebih dahulu agar status (Pensiun/Mutasi/Aktif) tidak pernah hilang
    setGuru(updatedGuru);
    saveGuruLifecycleRecord(teacher);
    await saveOfflineStore('guru', updatedGuru, 'nip');

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (!canExecuteOnline) {
      await enqueueOfflineAction({ type: 'guru', action: 'update', payload: teacher });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'UBAH',
        category: 'GURU',
        details: `[Offline] Memperbarui status guru: ${teacher.nama} (${teacher.statusKeaktifan || 'Aktif'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Perubahan status guru tersimpan aman di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertGuruToSupabase(teacher);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'UBAH',
        category: 'GURU',
        details: `Memperbarui status guru: ${teacher.nama} (${teacher.statusKeaktifan || 'Aktif'})`,
      });
      await loadAllData();
      setSyncMessage(`Status ${teacher.nama} (${teacher.statusKeaktifan || 'Aktif'}) berhasil disimpan!`);
      setTimeout(() => setSyncMessage(null), 3000);
    } catch (err: any) {
      console.warn('[Offline Fallback] Update Guru online failed, saving offline:', err);
      await enqueueOfflineAction({ type: 'guru', action: 'update', payload: teacher });
      setSyncMessage('Perubahan disimpan lokal dan masuk antrian sinkronisasi.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteGuru = async (teacher: Guru) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data guru!');
      return;
    }

    setIsDataLoading(true);
    const updatedGuru = guru.filter(g => {
      if (teacher.rowNumber && g.rowNumber) {
        return g.rowNumber !== teacher.rowNumber;
      }
      if (teacher.nip && teacher.nip !== '-' && g.nip && g.nip !== '-') {
        return g.nip !== teacher.nip;
      }
      return g.nama.toLowerCase() !== teacher.nama.toLowerCase();
    });
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (!canExecuteOnline) {
      setGuru(updatedGuru);
      await saveOfflineStore('guru', updatedGuru, 'nip');
      await enqueueOfflineAction({ type: 'guru', action: 'delete', payload: { ...teacher, sheetName: 'GURU' } });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'HAPUS',
        category: 'GURU',
        details: `[Offline] Menghapus guru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Data guru dihapus dari penyimpanan perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await deleteGuruFromSupabase(teacher.nip);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'HAPUS',
        category: 'GURU',
        details: `Menghapus guru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Delete Guru online failed, saving offline:', err);
      setGuru(updatedGuru);
      await saveOfflineStore('guru', updatedGuru, 'nip');
      await enqueueOfflineAction({ type: 'guru', action: 'delete', payload: { ...teacher, sheetName: 'GURU' } });
      setSyncMessage('Penghapusan disimpan lokal dan akan disinkronkan saat online.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  // Batch Import operations for Siswa (Students) - Supabase & Offline-First
  const handleBatchImportSiswa = async (importedStudents: Siswa[], mode: 'skip' | 'update') => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data siswa!');
      return;
    }

    setIsDataLoading(true);

    let newSiswaList = [...siswa];
    for (const student of importedStudents) {
      const existingIdx = newSiswaList.findIndex((s) => s.nisn === student.nisn);
      if (existingIdx !== -1) {
        if (mode === 'update') {
          newSiswaList[existingIdx] = {
            ...newSiswaList[existingIdx],
            ...student,
          };
        }
      } else {
        newSiswaList.push({
          ...student,
          rowNumber: newSiswaList.length + 2,
        });
      }
    }

    setSiswa(newSiswaList);
    await saveOfflineStore('siswa', newSiswaList, 'nisn');

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (canExecuteOnline) {
      try {
        await batchUpsertSiswaToSupabase(importedStudents);
        await addAuditLogToSupabase({
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'IMPORT',
          category: 'SISWA',
          details: `[Import Excel] Mengimpor ${importedStudents.length} siswa ke database (Mode: ${mode})`,
        });
        await loadAllData();
      } catch (err: any) {
        console.warn('[Batch Import Siswa] Error uploading to Supabase:', err);
        setSyncMessage('Data disimpan lokal. Akan disinkronkan saat koneksi stabil.');
        setTimeout(() => setSyncMessage(null), 4000);
      }
    } else {
      setSyncMessage('Data siswa disimpan lokal (Offline). Akan disinkronkan saat terhubung kembali.');
      setTimeout(() => setSyncMessage(null), 4000);
    }

    setIsDataLoading(false);
  };

  const handleMarkStudentsKeluar = async (
    items: Array<{
      student: Siswa;
      alasan: 'Lulus' | 'Mutasi Keluar';
      tanggalMutasi: string;
      keterangan?: string;
    }>
  ) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru tidak diizinkan mengubah status mutasi/kelulusan siswa!');
      return;
    }
    if (!items || items.length === 0) return;

    setIsDataLoading(true);
    const officer = user?.email || currentUserObj?.name || 'Petugas';
    const nowIso = new Date().toISOString();
    const dateStamp = nowIso.slice(0, 10).replace(/-/g, '');
    const baseSuffix = Date.now().toString().slice(-6);

    const createdMutasi: MutasiSiswaType[] = items.map(({ student, alasan, tanggalMutasi, keterangan }, idx) => ({
      id: `MUT-OUT-${dateStamp}-${baseSuffix}-${idx + 1}`,
      tipe: 'KELUAR',
      tanggalMutasi: tanggalMutasi || nowIso.slice(0, 10),
      nisn: student.nisn,
      nis: student.nipd || student.nis || '',
      namaSiswa: student.nama,
      jenisKelamin: student.jenisKelamin || 'L',
      kelas: student.rombelSaatIni || student.kelas || '-',
      tempatLahir: student.tempatLahir || '',
      tanggalLahir: student.tanggalLahir || '',
      namaWali: student.wali || student.namaAyah || student.namaIbu || '',
      alamat: student.alamat || '',
      noSurat: '-',
      alasan: alasan === 'Lulus' ? 'Lulus' : 'Mutasi Keluar (Sinkronisasi Dapodik)',
      status: 'Selesai',
      keterangan:
        keterangan ||
        (alasan === 'Lulus'
          ? 'Ditandai lulus berdasarkan sinkronisasi Dapodik terbaru'
          : 'Sudah tidak tercantum aktif pada sinkronisasi Dapodik terbaru'),
      petugas: officer,
      createdAt: nowIso,
      updatedAt: nowIso,
      rowNumber: mutasi.length + idx + 2,
    }));

    const removedNisns = new Set(items.map((item) => item.student.nisn));
    const nextSiswaList = siswa.filter((s) => !removedNisns.has(s.nisn));
    const nextMutasiList = [...createdMutasi, ...mutasi];

    setSiswa(nextSiswaList);
    setMutasi(nextMutasiList);
    await saveOfflineStore('siswa', nextSiswaList, 'nisn');
    await saveOfflineStore('mutasi_siswa', nextMutasiList, 'id');

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (!canExecuteOnline) {
      for (const rec of createdMutasi) {
        await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'create', payload: rec });
      }
      for (const { student } of items) {
        await enqueueOfflineAction({
          type: 'siswa',
          action: 'delete',
          payload: { ...student, sheetName: 'DATA SISWA' },
        });
      }
      setSyncMessage(`${items.length} siswa ditandai Lulus / Keluar secara lokal (Offline).`);
      setTimeout(() => setSyncMessage(null), 4000);
      setIsDataLoading(false);
      return;
    }

    try {
      await batchUpsertMutasiSiswaToSupabase(createdMutasi);
      await Promise.all(
        items
          .map((item) => item.student.nisn)
          .filter(Boolean)
          .map((nisn) => deleteSiswaFromSupabase(nisn))
      );
      await addAuditLogToSupabase({
        timestamp: nowIso,
        userEmail: officer,
        action: 'HAPUS',
        category: 'MUTASI_SISWA',
        details: `[Sinkronisasi Dapodik] Menandai ${items.length} siswa sebagai Lulus / Mutasi Keluar`,
      });
      await loadAllData();
      setSyncMessage(`${items.length} siswa berhasil dipindahkan ke data Lulus / Mutasi Keluar.`);
      setTimeout(() => setSyncMessage(null), 4000);
    } catch (err: any) {
      console.warn('[Dapodik Mutasi Keluar] Online sync failed, queued offline:', err);
      for (const rec of createdMutasi) {
        await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'create', payload: rec });
      }
      for (const { student } of items) {
        await enqueueOfflineAction({
          type: 'siswa',
          action: 'delete',
          payload: { ...student, sheetName: 'DATA SISWA' },
        });
      }
      setSyncMessage('Status Lulus / Keluar disimpan lokal & masuk antrian sinkronisasi.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  // Batch Import operations for Guru (Teachers) - Supabase & Offline-First
  const handleBatchImportGuru = async (importedTeachers: Guru[], mode: 'skip' | 'update') => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data guru!');
      return;
    }

    setIsDataLoading(true);

    let newGuruList = [...guru];
    const recordsToUpsert: Guru[] = [];
    for (const teacher of importedTeachers) {
      const existingIdx = findMatchingGuruIndex(newGuruList, teacher);
      if (existingIdx !== -1) {
        if (mode === 'update') {
          const existing = newGuruList[existingIdx];
          const merged: Guru = {
            ...existing,
            ...teacher,
            nip: teacher.nip && teacher.nip !== '-' ? teacher.nip : existing.nip || '-',
            nuptk: teacher.nuptk && teacher.nuptk !== '-' ? teacher.nuptk : existing.nuptk,
            nik: teacher.nik && teacher.nik !== '-' ? teacher.nik : existing.nik,
            gelarDepan: teacher.gelarDepan || existing.gelarDepan,
            gelarBelakang: teacher.gelarBelakang || existing.gelarBelakang,
            // Preserve local lifecycle status (Pensiun/Mutasi/Berhenti) unless incoming record specifies one
            statusKeaktifan: teacher.statusKeaktifan || existing.statusKeaktifan || 'Aktif',
            tanggalStatus: teacher.tanggalStatus || existing.tanggalStatus,
            alasanStatus: teacher.alasanStatus || existing.alasanStatus,
            sekolahTujuan: teacher.sekolahTujuan || existing.sekolahTujuan,
            keteranganStatus: teacher.keteranganStatus || existing.keteranganStatus,
            skStatus: teacher.skStatus || existing.skStatus,
            arsipSkLink: teacher.arsipSkLink || existing.arsipSkLink,
          };
          newGuruList[existingIdx] = merged;
          recordsToUpsert.push(merged);
        }
      } else {
        const added: Guru = {
          ...teacher,
          statusKeaktifan: teacher.statusKeaktifan || 'Aktif',
          rowNumber: newGuruList.length + 2,
        };
        newGuruList.push(added);
        recordsToUpsert.push(added);
      }
    }

    setGuru(newGuruList);
    await saveOfflineStore('guru', newGuruList, 'nip');

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (canExecuteOnline && recordsToUpsert.length > 0) {
      try {
        await batchUpsertGuruToSupabase(recordsToUpsert);
        await addAuditLogToSupabase({
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'IMPORT',
          category: 'GURU',
          details: `[Sinkronisasi/Import Guru] Menyimpan ${recordsToUpsert.length} guru/PTK ke database (Mode: ${mode})`,
        });
        await loadAllData();
      } catch (err: any) {
        console.warn('[Batch Import Guru] Error uploading to Supabase:', err);
        setSyncMessage('Data guru disimpan lokal. Akan disinkronkan saat koneksi stabil.');
        setTimeout(() => setSyncMessage(null), 4000);
      }
    } else if (!canExecuteOnline) {
      setSyncMessage('Data guru disimpan lokal (Offline). Akan disinkronkan saat terhubung kembali.');
      setTimeout(() => setSyncMessage(null), 4000);
    }

    setIsDataLoading(false);
  };

  // 5.5. CRUD operations for Surat Masuk (Incoming Mail) - Offline-First
  const handleAddSuratMasuk = async (surat: SuratMasuk) => {
    const userEmail = user?.email || 'Sistem';
    const suratWithCreator = { ...surat, createdBy: userEmail };
    const suratWithRow = { ...suratWithCreator, rowNumber: suratWithCreator.rowNumber || suratMasuk.length + 2 };
    const updatedSuratMasuk = [...suratMasuk, suratWithRow];
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    setIsDataLoading(true);

    if (!isOnline || !isSupabaseConfigured()) {
      setSuratMasuk(updatedSuratMasuk);
      await saveOfflineStore('surat_masuk', updatedSuratMasuk, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_masuk', action: 'create', payload: suratWithCreator });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'TAMBAH',
        category: 'SURAT_MASUK',
        details: `[Offline] Menambahkan surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Surat Masuk tersimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertSuratMasukToSupabase(suratWithCreator);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'TAMBAH',
        category: 'SURAT_MASUK',
        details: `Menambahkan surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Add Surat Masuk online failed, saving offline:', err);
      setSuratMasuk(updatedSuratMasuk);
      await saveOfflineStore('surat_masuk', updatedSuratMasuk, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_masuk', action: 'create', payload: suratWithCreator });
      setSyncMessage('Surat Masuk disimpan di perangkat & masuk antrian sinkronisasi.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateSuratMasuk = async (surat: SuratMasuk) => {
    const userEmail = user?.email?.toLowerCase() || '';
    const isGuru = currentUserRole === 'Guru';
    const isOwner = surat.createdBy && surat.createdBy.toLowerCase() === userEmail;
    if (isGuru && surat.createdBy && !isOwner) {
      alert('Anda hanya bisa memperbarui data surat yang Anda buat sendiri!');
      return;
    }

    setIsDataLoading(true);
    const updatedSuratMasuk = suratMasuk.map(s => s.noAgenda === surat.noAgenda ? { ...surat, rowNumber: s.rowNumber } : s);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (!isOnline || !isSupabaseConfigured()) {
      setSuratMasuk(updatedSuratMasuk);
      await saveOfflineStore('surat_masuk', updatedSuratMasuk, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_masuk', action: 'update', payload: surat });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'UBAH',
        category: 'SURAT_MASUK',
        details: `[Offline] Memperbarui data surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Perubahan Surat Masuk disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertSuratMasukToSupabase(surat);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'UBAH',
        category: 'SURAT_MASUK',
        details: `Memperbarui data surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Update Surat Masuk online failed, saving offline:', err);
      setSuratMasuk(updatedSuratMasuk);
      await saveOfflineStore('surat_masuk', updatedSuratMasuk, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_masuk', action: 'update', payload: surat });
      setSyncMessage('Perubahan disimpan lokal dan akan disinkronkan saat terhubung.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteSuratMasuk = async (surat: SuratMasuk) => {
    const userEmail = user?.email?.toLowerCase() || '';
    const isGuru = currentUserRole === 'Guru';
    const isOwner = surat.createdBy && surat.createdBy.toLowerCase() === userEmail;
    if (isGuru && surat.createdBy && !isOwner) {
      alert('Anda hanya bisa menghapus data surat yang Anda buat sendiri!');
      return;
    }

    setIsDataLoading(true);
    const updatedSuratMasuk = suratMasuk.filter(s => s.noAgenda !== surat.noAgenda);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (!isOnline || !isSupabaseConfigured()) {
      setSuratMasuk(updatedSuratMasuk);
      await saveOfflineStore('surat_masuk', updatedSuratMasuk, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_masuk', action: 'delete', payload: surat });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'HAPUS',
        category: 'SURAT_MASUK',
        details: `[Offline] Menghapus surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Surat Masuk dihapus dari penyimpanan perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await deleteSuratMasukFromSupabase(surat.noAgenda);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'HAPUS',
        category: 'SURAT_MASUK',
        details: `Menghapus surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Delete Surat Masuk online failed, saving offline:', err);
      setSuratMasuk(updatedSuratMasuk);
      await saveOfflineStore('surat_masuk', updatedSuratMasuk, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_masuk', action: 'delete', payload: surat });
      setSyncMessage('Penghapusan disimpan lokal dan akan disinkronkan saat terhubung.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 5.6. CRUD operations for Surat Keluar (Outgoing Mail) - Offline-First
  const handleAddSuratKeluar = async (surat: SuratKeluar) => {
    const userEmail = user?.email || 'Sistem';
    const suratWithCreator = { ...surat, createdBy: userEmail };
    const suratWithRow = { ...suratWithCreator, rowNumber: suratWithCreator.rowNumber || suratKeluar.length + 2 };
    const updatedSuratKeluar = [...suratKeluar, suratWithRow];
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    setIsDataLoading(true);

    if (!isOnline || !isSupabaseConfigured()) {
      setSuratKeluar(updatedSuratKeluar);
      await saveOfflineStore('surat_keluar', updatedSuratKeluar, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_keluar', action: 'create', payload: suratWithCreator });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'TAMBAH',
        category: 'SURAT_KELUAR',
        details: `[Offline] Menambahkan surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Surat Keluar tersimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertSuratKeluarToSupabase(suratWithCreator);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'TAMBAH',
        category: 'SURAT_KELUAR',
        details: `Menambahkan surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Add Surat Keluar online failed, saving offline:', err);
      setSuratKeluar(updatedSuratKeluar);
      await saveOfflineStore('surat_keluar', updatedSuratKeluar, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_keluar', action: 'create', payload: suratWithCreator });
      setSyncMessage('Surat Keluar disimpan di perangkat & masuk antrian sinkronisasi.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateSuratKeluar = async (surat: SuratKeluar) => {
    const userEmail = user?.email?.toLowerCase() || '';
    const isGuru = currentUserRole === 'Guru';
    const isOwner = surat.createdBy && surat.createdBy.toLowerCase() === userEmail;
    if (isGuru && surat.createdBy && !isOwner) {
      alert('Anda hanya bisa memperbarui data surat yang Anda buat sendiri!');
      return;
    }

    setIsDataLoading(true);
    const updatedSuratKeluar = suratKeluar.map(s => s.noAgenda === surat.noAgenda ? { ...surat, rowNumber: s.rowNumber } : s);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (!isOnline || !isSupabaseConfigured()) {
      setSuratKeluar(updatedSuratKeluar);
      await saveOfflineStore('surat_keluar', updatedSuratKeluar, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_keluar', action: 'update', payload: surat });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'UBAH',
        category: 'SURAT_KELUAR',
        details: `[Offline] Memperbarui data surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Perubahan Surat Keluar disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertSuratKeluarToSupabase(surat);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'UBAH',
        category: 'SURAT_KELUAR',
        details: `Memperbarui data surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Update Surat Keluar online failed, saving offline:', err);
      setSuratKeluar(updatedSuratKeluar);
      await saveOfflineStore('surat_keluar', updatedSuratKeluar, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_keluar', action: 'update', payload: surat });
      setSyncMessage('Perubahan disimpan lokal dan akan disinkronkan saat terhubung.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteSuratKeluar = async (surat: SuratKeluar) => {
    const userEmail = user?.email?.toLowerCase() || '';
    const isGuru = currentUserRole === 'Guru';
    const isOwner = surat.createdBy && surat.createdBy.toLowerCase() === userEmail;
    if (isGuru && surat.createdBy && !isOwner) {
      alert('Anda hanya bisa menghapus data surat yang Anda buat sendiri!');
      return;
    }

    setIsDataLoading(true);
    const updatedSuratKeluar = suratKeluar.filter(s => s.noAgenda !== surat.noAgenda);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (!isOnline || !isSupabaseConfigured()) {
      setSuratKeluar(updatedSuratKeluar);
      await saveOfflineStore('surat_keluar', updatedSuratKeluar, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_keluar', action: 'delete', payload: surat });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'HAPUS',
        category: 'SURAT_KELUAR',
        details: `[Offline] Menghapus surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Surat Keluar dihapus dari penyimpanan perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await deleteSuratKeluarFromSupabase(surat.noAgenda);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'HAPUS',
        category: 'SURAT_KELUAR',
        details: `Menghapus surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Delete Surat Keluar online failed, saving offline:', err);
      setSuratKeluar(updatedSuratKeluar);
      await saveOfflineStore('surat_keluar', updatedSuratKeluar, 'noAgenda');
      await enqueueOfflineAction({ type: 'surat_keluar', action: 'delete', payload: surat });
      setSyncMessage('Penghapusan disimpan lokal dan akan disinkronkan saat terhubung.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 5.7. CRUD operations for Mutasi Siswa (Student Transfers) - Offline-First & Supabase
  const handleAddMutasi = async (record: MutasiSiswaType) => {
    setIsDataLoading(true);
    const userEmail = user?.email || currentUserObj?.name || 'Petugas';
    const recordWithOfficer = { ...record, petugas: record.petugas || userEmail };
    const recordWithRow = { ...recordWithOfficer, rowNumber: recordWithOfficer.rowNumber || mutasi.length + 2 };
    const updatedMutasi = [recordWithRow, ...mutasi.filter(m => m.id !== record.id)];
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (!canExecuteOnline) {
      setMutasi(updatedMutasi);
      await saveOfflineStore('mutasi_siswa', updatedMutasi, 'id');
      await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'create', payload: recordWithOfficer });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'TAMBAH',
        category: 'MUTASI_SISWA',
        details: `[Offline] Mutasi ${record.tipe}: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Data mutasi disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertMutasiSiswaToSupabase(recordWithOfficer);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'TAMBAH',
        category: 'MUTASI_SISWA',
        details: `Mutasi ${record.tipe}: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
      });
      await loadAllData();
      setSyncMessage('Data mutasi berhasil disimpan!');
      setTimeout(() => setSyncMessage(null), 3000);
    } catch (err: any) {
      console.warn('[Offline Fallback] Add Mutasi online failed, saving offline:', err);
      setMutasi(updatedMutasi);
      await saveOfflineStore('mutasi_siswa', updatedMutasi, 'id');
      await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'create', payload: recordWithOfficer });
      setSyncMessage('Data mutasi disimpan lokal & masuk antrian sinkronisasi.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateMutasi = async (record: MutasiSiswaType) => {
    setIsDataLoading(true);
    const userEmail = user?.email || currentUserObj?.name || 'Petugas';
    const updatedMutasi = mutasi.map(m => m.id === record.id ? { ...record, rowNumber: m.rowNumber } : m);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (!canExecuteOnline) {
      setMutasi(updatedMutasi);
      await saveOfflineStore('mutasi_siswa', updatedMutasi, 'id');
      await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'update', payload: record });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'UBAH',
        category: 'MUTASI_SISWA',
        details: `[Offline] Memperbarui mutasi: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Perubahan mutasi disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertMutasiSiswaToSupabase(record);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'UBAH',
        category: 'MUTASI_SISWA',
        details: `Memperbarui mutasi: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
      });
      await loadAllData();
      setSyncMessage('Perubahan mutasi berhasil diperbarui!');
      setTimeout(() => setSyncMessage(null), 3000);
    } catch (err: any) {
      console.warn('[Offline Fallback] Update Mutasi online failed, saving offline:', err);
      setMutasi(updatedMutasi);
      await saveOfflineStore('mutasi_siswa', updatedMutasi, 'id');
      await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'update', payload: record });
      setSyncMessage('Perubahan disimpan lokal dan akan disinkronkan saat terhubung.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteMutasi = async (record: MutasiSiswaType) => {
    setIsDataLoading(true);
    const userEmail = user?.email || currentUserObj?.name || 'Petugas';
    const updatedMutasi = mutasi.filter(m => m.id !== record.id);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const canExecuteOnline = isOnline && isSupabaseConfigured();

    if (!canExecuteOnline) {
      setMutasi(updatedMutasi);
      await saveOfflineStore('mutasi_siswa', updatedMutasi, 'id');
      await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'delete', payload: record });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'HAPUS',
        category: 'MUTASI_SISWA',
        details: `[Offline] Menghapus riwayat mutasi: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Riwayat mutasi dihapus dari perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await deleteMutasiSiswaFromSupabase(record.id);
      await addAuditLogToSupabase({
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'HAPUS',
        category: 'MUTASI_SISWA',
        details: `Menghapus riwayat mutasi: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
      });
      await loadAllData();
      setSyncMessage('Riwayat mutasi berhasil dihapus!');
      setTimeout(() => setSyncMessage(null), 3000);
    } catch (err: any) {
      console.warn('[Offline Fallback] Delete Mutasi online failed, saving offline:', err);
      setMutasi(updatedMutasi);
      await saveOfflineStore('mutasi_siswa', updatedMutasi, 'id');
      await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'delete', payload: record });
      setSyncMessage('Penghapusan disimpan lokal & akan disinkronkan saat terhubung.');
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 6. AI Insights Generator
  const handleTriggerAiInsight = async () => {
    setIsAiLoading(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const isMobileApp = origin.startsWith('capacitor://') || origin.startsWith('http://localhost') || (typeof window !== 'undefined' && window.location.protocol === 'file:');
      const apiUrl = isMobileApp 
        ? 'https://ais-pre-ftnfatw35wa7n6l5ztmgqf-1064574476023.asia-southeast1.run.app/api/gemini-insight' 
        : '/api/gemini-insight';

      const response = await fetch(apiUrl, {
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
      setLoginError(null);
      const result = await googleSignIn();
      if (result && result.user && result.user.email) {
        setIsAuthChecking(true);
        // Validate user via Firestore collection check
        await syncUserOnLogin(result.user.email, result.user.displayName || 'User');
        setToken(result.accessToken);
        setUser(result.user);
        
        setNeedsAuth(false);
      }
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      if (err?.code === 'auth/cancelled-popup-request' || err?.code === 'auth/popup-closed-by-user' || errMsg.includes('cancelled-popup-request') || errMsg.includes('popup-closed-by-user')) {
        console.warn('Login popup closed or cancelled by user.');
        return;
      }
      console.error(err);
      await logout();
      if (err.message === 'NOT_IN_ALLOWED_LIST') {
        setLoginError('not-allowed');
      } else if (errMsg.includes('auth/unauthorized-domain') || errMsg.includes('unauthorized-domain')) {
        setLoginError('unauthorized-domain');
      } else {
        setLoginError(errMsg);
      }
    } finally {
      setIsAuthChecking(false);
    }
  };

  const handleBypassLogin = async (bypassEmail: string, bypassName: string, bypassRole: string) => {
    try {
      setLoginError(null);
      const emailLower = bypassEmail.trim().toLowerCase();
      
      const mockUser = {
        uid: 'bypass-uid-' + emailLower.replace(/[^a-zA-Z0-9]/g, ''),
        email: emailLower,
        displayName: bypassName,
        emailVerified: true,
        isAnonymous: false,
        providerData: [],
        providerId: 'google.com',
        phoneNumber: null,
        photoURL: null,
        metadata: {},
        tenantId: null,
        delete: async () => {},
        getIdToken: async () => 'bypass-id-token',
        getIdTokenResult: async () => ({} as any),
        reload: async () => {},
        toJSON: () => ({})
      } as unknown as User;

      // Sync and retrieve user record from Firestore
      try {
        const appUser = await syncUserOnLogin(emailLower, bypassName);
        // Ensure local/bypass role is synchronized
        appUser.role = bypassRole as any;
        await saveLl1Login(appUser);
      } catch (dbErr) {
        console.warn('Firestore is not reachable or not provisioned, running locally:', dbErr);
      }

      setToken('bypass-access-token');
      setUser(mockUser);
      
      localStorage.setItem('edumaster_bypass_user', JSON.stringify(mockUser));
      localStorage.setItem('edumaster_bypass_token', 'bypass-access-token');
      
      setNeedsAuth(false);
      try {
        await loadUsersFromFirestore();
      } catch (dbErr) {
        console.warn('Could not load users from Firestore, using offline state:', dbErr);
      }
    } catch (err: any) {
      console.error('Bypass login error:', err);
      if (err.message === 'NOT_IN_ALLOWED_LIST') {
        setLoginError('not-allowed');
      } else {
        setLoginError(`Bypass Login Gagal: ${err.message || err}`);
      }
    }
  };

  const handleAndroidDirectLogin = async (inputEmail: string) => {
    try {
      setLoginError(null);
      const emailLower = inputEmail.trim().toLowerCase();
      if (!emailLower) {
        setLoginError('Silakan masukkan alamat email Anda.');
        return;
      }

      const superadmins = [
        'ahmadrohman66@guru.sd.belajar.id',
        'ahmadfawzanrohman@gmail.com',
        'fasen.syl@gmail.com',
        'fazan.syl@gmail.com'
      ];

      const allowedAdmins = [
        'm.hodri36@admin.sd.belajar.id',
        'mohnaufan56@guru.sd.belajar.id'
      ];

      const allowedGurus = [
        'mohammadilyas69@guru.sd.belajar.id',
        'tayidatulbiroh97@guru.sd.belajar.id',
        'muhandokokuncoro99@guru.sd.belajar.id',
        'nurmadjid24@guru.sd.belajar.id',
        'homsiatulfalah10@guru.sd.belajar.id',
        'mohammadkurdi711@guru.sd.belajar.id'
      ];

      setIsAuthChecking(true);
      let matchedUser: AppUser | null = null;
      
      const foundInList = allowedUsers.find(u => u.email.trim().toLowerCase() === emailLower);
      if (foundInList) {
        matchedUser = foundInList;
      } else {
        try {
          const appUser = await syncUserOnLogin(emailLower, 'User');
          matchedUser = appUser;
        } catch (syncErr) {
          if (superadmins.includes(emailLower)) {
            matchedUser = {
              id: emailLower,
              email: emailLower,
              name: 'Superadmin User',
              role: 'Superadmin',
              createdAt: new Date().toISOString()
            };
          } else if (allowedAdmins.includes(emailLower)) {
            matchedUser = {
              id: emailLower,
              email: emailLower,
              name: 'Admin User',
              role: 'Admin',
              createdAt: new Date().toISOString()
            };
          } else if (allowedGurus.includes(emailLower)) {
            matchedUser = {
              id: emailLower,
              email: emailLower,
              name: 'Guru User',
              role: 'Guru',
              createdAt: new Date().toISOString()
            };
          }
        }
      }

      if (!matchedUser) {
        throw new Error('NOT_IN_ALLOWED_LIST');
      }

      const mockUser = {
        uid: 'bypass-uid-' + emailLower.replace(/[^a-zA-Z0-9]/g, ''),
        email: emailLower,
        displayName: matchedUser.name || 'User',
        emailVerified: true,
        isAnonymous: false,
        providerData: [],
        providerId: 'google.com',
        phoneNumber: null,
        photoURL: null,
        metadata: {},
        tenantId: null,
        delete: async () => {},
        getIdToken: async () => 'bypass-id-token',
        getIdTokenResult: async () => ({} as any),
        reload: async () => {},
        toJSON: () => ({})
      } as unknown as User;

      try {
        await saveLl1Login(matchedUser);
      } catch (dbErr) {
        console.warn('Firestore is not reachable, logging in locally:', dbErr);
      }

      setToken('bypass-access-token');
      setUser(mockUser);
      
      localStorage.setItem('edumaster_bypass_user', JSON.stringify(mockUser));
      localStorage.setItem('edumaster_bypass_token', 'bypass-access-token');
      
      setNeedsAuth(false);
      
      try {
        await loadUsersFromFirestore();
      } catch (dbErr) {
        console.warn('Could not load users from Firestore:', dbErr);
      }
    } catch (err: any) {
      console.error('Android direct login error:', err);
      if (err.message === 'NOT_IN_ALLOWED_LIST') {
        setLoginError('not-allowed');
      } else {
        setLoginError(err.message || String(err));
      }
    } finally {
      setIsAuthChecking(false);
    }
  };

  // Logout handler
  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  const confirmLogout = async () => {
    setShowLogoutConfirm(false);
    await logout();
    localStorage.removeItem('edumaster_bypass_user');
    localStorage.removeItem('edumaster_bypass_token');
    // Clear URL parameters on logout to avoid auto-login loops if logged out from deep links
    try {
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (e) {
      console.warn('Gagal membersihkan parameter URL:', e);
    }
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setSiswa([]);
    setGuru([]);
    setSuratMasuk([]);
    setSuratKeluar([]);
  };

  // If Auth states are still loading
  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-slate-600">
        <p className="text-sm font-semibold">Menginisialisasi sistem Database Sekolah...</p>
      </div>
    );
  }

  // LOGIN SCREEN (X-Degan Royal-Blue Theme)
  if (needsAuth) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0f3275] via-[#17469e] to-[#10357a] flex flex-col items-center justify-center p-6 text-slate-900">
        <div className="max-w-md w-full bg-white border border-white/40 rounded-3xl p-8 shadow-2xl shadow-[#081d47]/40 space-y-6 text-center relative overflow-hidden">
          <div className="space-y-2">
            <div className="inline-flex mb-3 overflow-hidden rounded-2xl p-2 bg-[#f1f6fc] ring-1 ring-[#dce6f5] shadow-sm cursor-pointer" title="Klik 2x untuk Masuk Android/Mobile">
              <img 
                src={logoIcon} 
                className="w-20 h-20 object-cover rounded-xl animate-fade-in" 
                alt="X-Degan EDU Logo" 
                referrerPolicy="no-referrer"
                onDoubleClick={() => {
                  setShowAndroidLogin(prev => !prev);
                }}
              />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#17469e]">X-Degan EDU</h1>
            <p className="text-xs font-semibold text-slate-700">
              UPTD SDN Lombang Laok 1
            </p>
            <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
              Sistem Pengelolaan Database Sekolah Terpadu (Siswa, Guru &amp; Dapodik)
            </p>
          </div>

          {/* Android Mobile / Direct Login Section */}
          {showAndroidLogin && (
            <div className="bg-[#f4f8fe] border border-[#cfe0f7] p-5 rounded-2xl text-left space-y-4 shadow-xs animate-fade-in">
              <h3 className="text-xs font-extrabold uppercase text-[#17469e] tracking-wider flex items-center gap-1.5">
                <span>Masuk Aplikasi Android / Mobile</span>
              </h3>
              <p className="text-[11px] text-slate-600 leading-normal">
                Gunakan masuk cepat dengan email terdaftar Anda tanpa perlu membuka browser luar.
              </p>

              <div className="space-y-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Pilih Email Anda
                  </label>
                  {isFetchingAllowedUsers ? (
                    <div className="text-xs text-[#17469e] py-1.5 flex items-center gap-1.5">
                      Memuat daftar pengguna...
                    </div>
                  ) : allowedUsers.length > 0 ? (
                    <select
                      value={mobileEmail}
                      onChange={(e) => setMobileEmail(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#dce6f5] rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-[#17469e] cursor-pointer"
                    >
                      <option value="">-- Pilih Email Terdaftar --</option>
                      {allowedUsers.map((u) => (
                        <option key={u.id} value={u.email}>
                          {u.name} ({u.email}) - {u.role}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="text-[11px] text-amber-700">
                      Tidak dapat memuat daftar otomatis secara offline. Gunakan input manual di bawah.
                    </div>
                  )}
                </div>

                <div className="relative flex items-center justify-center my-2">
                  <span className="absolute bg-[#f4f8fe] px-2 text-[9px] text-slate-400 font-extrabold uppercase">atau</span>
                  <div className="w-full border-t border-[#dce6f5]" />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Ketik Email Manual
                  </label>
                  <input
                    type="email"
                    value={mobileEmail}
                    placeholder="nama@guru.sd.belajar.id"
                    onChange={(e) => setMobileEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#dce6f5] rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#17469e]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleAndroidDirectLogin(mobileEmail)}
                  className="w-full py-2.5 px-4 bg-[#17469e] hover:bg-[#10357a] text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-sm text-center flex items-center justify-center gap-2"
                >
                  <span>Masuk Sekarang (Masuk Cepat)</span>
                </button>
              </div>
            </div>
          )}

          <div className="pt-2">
            <button
              onClick={handleLogin}
              className="w-full flex items-center justify-center gap-3 py-3 px-5 rounded-xl border border-[#dce6f5] bg-[#f8fbff] hover:bg-[#edf3fc] text-slate-800 font-bold text-sm transition-all shadow-sm cursor-pointer"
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

          {loginError && (
            <div className="bg-rose-50 border border-rose-200 p-4 rounded-2xl text-left space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="w-full">
                  <h4 className="font-bold text-rose-800 text-xs">Kesalahan Masuk (Login Error)</h4>
                  <div className="text-[11px] text-rose-700 mt-1 leading-relaxed space-y-3">
                    {loginError === 'unauthorized-domain' ? (
                      <div className="space-y-3">
                        <span>Domain ini belum terdaftar di daftar <strong>Authorized Domains</strong> di konsol Firebase Anda.</span>
                        <div className="bg-white p-2.5 rounded-xl font-mono text-[10px] text-slate-700 border border-rose-200 space-y-1.5 leading-normal">
                          <p className="font-bold text-[#17469e] uppercase tracking-wide text-[9px]">Cara Mengatasi:</p>
                          <p>1. Buka <strong>Firebase Console</strong> di browser Anda.</p>
                          <p>2. Pilih Project: <strong className="text-[#17469e]">device-streaming-622fe2e9</strong></p>
                          <p>3. Masuk ke <strong>Build &gt; Authentication &gt; Settings &gt; Authorized domains</strong>.</p>
                          <p>4. Tambahkan domain berikut:</p>
                          <div className="bg-[#f4f8fe] px-2 py-1.5 rounded border border-[#dce6f5] font-bold select-all text-[#10357a] whitespace-pre-wrap break-all leading-normal">
                            {"ais-dev-qvffhtnw52xc6mwpiu254u-309076528051.asia-southeast1.run.app\nais-pre-qvffhtnw52xc6mwpiu254u-309076528051.asia-southeast1.run.app"}
                          </div>
                        </div>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => handleBypassLogin('ahmadrohman66@guru.sd.belajar.id', 'Ahmad Fawzan Rohman', 'Superadmin')}
                            className="w-full py-2 px-4 bg-[#ea980c] hover:bg-[#d18508] text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-sm text-center"
                          >
                            Masuk Alternatif (Bypass) &rarr;
                          </button>
                        </div>
                      </div>
                    ) : loginError === 'not-allowed' ? (
                      <div className="space-y-2">
                        <p className="font-extrabold text-amber-700 tracking-wider text-[10px] uppercase">AKSES DITOLAK (ACCESS DENIED)</p>
                        <p className="text-slate-700 font-medium text-xs leading-relaxed">
                          Sistem membatasi masuk pengguna luar. Silakan <strong>Login dengan email yang diberikan oleh Bos Saya Ahmad Fawzan Rohman</strong>.
                        </p>
                      </div>
                    ) : (
                      <span>{loginError}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div
            onClick={() => handleBypassLogin('ahmadrohman66@guru.sd.belajar.id', 'Ahmad Fawzan Rohman', 'Superadmin')}
            className="text-[11px] text-slate-400 font-semibold mt-4 tracking-wide hover:text-[#17469e] transition-colors cursor-pointer select-none"
            title="Masuk Alternatif (Bypass)"
          >
            Ahmad Fawzan Rohman © {new Date().getFullYear()}
          </div>
        </div>
        <OfflineStatusBanner />
        <DesktopUpdateBanner />
      </div>
    );
  }

  // MAIN APPLICATION LAYOUT
  return (
    <div className="min-h-screen bg-[#f1f6fc] flex flex-col md:flex-row font-sans text-slate-900" id="app-container">
      {/* A. MOBILE HEADER (Visible only on mobile/tablet) */}
      <header className="md:hidden h-16 bg-[#17469e] text-white flex items-center justify-between px-4 sticky top-0 z-30 shadow-md print:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 -ml-2 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
            aria-label="Toggle mobile menu"
            id="mobile-menu-toggle"
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
          
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white p-0.5 overflow-hidden flex items-center justify-center shadow-sm shrink-0">
              <img src={logoIcon} className="w-full h-full object-cover rounded-md" alt="EM" referrerPolicy="no-referrer" />
            </div>
            <div className="leading-tight">
              <span className="font-extrabold text-sm tracking-tight text-white block">X-Degan EDU</span>
              <span className="text-[9px] text-blue-100 font-medium block">SDN Lombang Laok 1</span>
            </div>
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
            className={`p-2 rounded-lg bg-white/15 text-white hover:bg-white/25 transition-colors flex items-center gap-1.5 ${
              isDataLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer active:scale-95'
            }`}
            title="Ambil Data Terbaru dari Spreadsheet (Sync Manual)"
          >
            <RefreshCw className={`w-4 h-4 ${isDataLoading ? 'animate-spin text-white' : ''}`} />
          </button>
        </div>
      </header>

      {/* B. MOBILE NAVIGATION SLIDEOVER DRAWER */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex print:hidden">
          {/* Backdrop overlay */}
          <div
            className="fixed inset-0 bg-[#0b2352]/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
          />

          {/* Drawer content */}
          <div className="relative flex-1 flex flex-col max-w-xs w-full bg-gradient-to-b from-[#17469e] via-[#143f91] to-[#0f3275] text-blue-100 h-full p-5 shadow-2xl overflow-y-auto xd-sidebar-scroll">
            <div className="flex items-center justify-between gap-2 pb-4">
              <div className="flex-1 bg-white rounded-2xl p-2.5 shadow-md shadow-black/15 flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl overflow-hidden flex items-center justify-center shrink-0 ring-1 ring-slate-200">
                  <img src={logoIcon} className="w-full h-full object-cover" alt="EM" referrerPolicy="no-referrer" />
                </div>
                <div className="min-w-0">
                  <div className="text-[#17469e] font-extrabold text-[11px] leading-tight truncate">
                    UPTD SDN LOMBANG LAOK 1
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium truncate">
                    Lombang Laok, Sumenep
                  </div>
                </div>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-center pb-4 mb-3 border-b border-white/15">
              <h1 className="text-white font-extrabold text-sm tracking-tight leading-none">X-Degan EDU</h1>
              <span className="text-[10px] text-blue-100/85 font-semibold block mt-1 tracking-wider uppercase">
                Database &amp; Administrasi Sekolah
              </span>
            </div>

            <nav className="flex-1 space-y-1">
              {isTabVisible('dashboard') && (
                <button
                  onClick={() => {
                    setActiveTab('dashboard');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'dashboard'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  Ringkasan &amp; Statistik
                </button>
              )}

              {isTabVisible('profil_sekolah') && (
                <button
                  onClick={() => {
                    setActiveTab('profil_sekolah');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'profil_sekolah'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Building2 className="w-4 h-4 shrink-0" />
                  Profil Sekolah
                </button>
              )}
              
              {isTabVisible('siswa') && (
                <button
                  onClick={() => {
                    setActiveTab('siswa');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'siswa'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <GraduationCap className="w-4 h-4 shrink-0" />
                  Master Data Siswa
                  <span className={`ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${activeTab === 'siswa' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-white'}`}>
                    {siswa.length}
                  </span>
                </button>
              )}

              {isTabVisible('rombel') && (
                <button
                  onClick={() => {
                    setActiveTab('rombel');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'rombel'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Layers className="w-4 h-4 shrink-0" />
                  Daftar Rombel
                  <span className={`ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${activeTab === 'rombel' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-white'}`}>
                    {rombelBadgeCount}
                  </span>
                </button>
              )}

              {isTabVisible('mutasi') && (
                <button
                  onClick={() => {
                    setActiveTab('mutasi');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'mutasi'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <ArrowLeftRight className="w-4 h-4 shrink-0" />
                  Mutasi Masuk &amp; Keluar
                  <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'mutasi' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-blue-50'}`}>
                    PINDAH
                  </span>
                </button>
              )}
              
              {isTabVisible('guru') && (
                <button
                  onClick={() => {
                    setActiveTab('guru');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'guru'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  Daftar Guru / Pendidik
                  <span className={`ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${activeTab === 'guru' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-white'}`} title="Guru & Kepala Sekolah Aktif">
                    {guruAktifCount}
                  </span>
                </button>
              )}

              {isTabVisible('tabungan') && (
                <button
                  onClick={() => {
                    setActiveTab('tabungan');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'tabungan'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <PiggyBank className="w-4 h-4 shrink-0" />
                  Tabungan Siswa Kreatif
                  <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'tabungan' ? 'bg-[#e8f7f0] text-[#0e7a4e]' : 'bg-[#139c64]/35 text-emerald-100'}`}>
                    KIDS
                  </span>
                </button>
              )}

              {isTabVisible('absensi') && (
                <button
                  onClick={() => {
                    setActiveTab('absensi');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'absensi'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <ClipboardList className="w-4 h-4 shrink-0" />
                  Rekap Absensi X-Degan QR
                  <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'absensi' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-blue-50'}`}>
                    LIVE
                  </span>
                </button>
              )}

              {(isTabVisible('surat_masuk') || isTabVisible('surat_keluar')) && (
                <div className="pt-4 pb-1 px-2 text-[10px] font-bold text-blue-200/75 uppercase tracking-wider">Agenda Surat</div>
              )}

              {isTabVisible('surat_masuk') && (
                <button
                  onClick={() => {
                    setActiveTab('surat_masuk');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'surat_masuk'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  Agenda Surat Masuk
                  <span className={`ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${activeTab === 'surat_masuk' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-white'}`}>
                    {suratMasuk.length}
                  </span>
                </button>
              )}

              {isTabVisible('surat_keluar') && (
                <button
                  onClick={() => {
                    setActiveTab('surat_keluar');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'surat_keluar'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Send className="w-4 h-4 shrink-0" />
                  Agenda Surat Keluar
                  <span className={`ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${activeTab === 'surat_keluar' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-white'}`}>
                    {suratKeluar.length}
                  </span>
                </button>
              )}

              {isTabVisible('surat_keterangan') && (
                <button
                  onClick={() => {
                    setActiveTab('surat_keterangan');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'surat_keterangan'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  Surat Keterangan
                  <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'surat_keterangan' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-blue-50'}`}>
                    PDF
                  </span>
                </button>
              )}

              {isTabVisible('dapodik') && (
                <button
                  onClick={() => {
                    setActiveTab('dapodik');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'dapodik'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Plug className="w-4 h-4 shrink-0" />
                  Koneksi Dapodik
                  <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'dapodik' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-blue-50'}`}>
                    WS
                  </span>
                </button>
              )}

              {isSuperadmin && (
                <button
                  onClick={() => {
                    setActiveTab('settings');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    activeTab === 'settings'
                      ? 'bg-white text-[#154192] shadow-sm'
                      : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  Pengaturan X-Degan EDU
                </button>
              )}

              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  handleLogout();
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left bg-white/10 text-white hover:bg-rose-500/90 mt-4"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                Keluar dari Sistem
              </button>
            </nav>

            <div className="pt-4 mt-4 border-t border-white/15 text-[10px] text-blue-200/80 font-medium text-center">
              &copy; X-Degan EDU Terintegrasi
            </div>
          </div>
        </div>
      )}

      {/* C. DESKTOP PERMANENT SIDEBAR (Royal-Blue X-Degan Theme) */}
      <aside className="w-64 bg-gradient-to-b from-[#17469e] via-[#143f91] to-[#0f3275] flex flex-col shrink-0 hidden md:flex h-screen sticky top-0 text-blue-100 shadow-lg shadow-[#0f3275]/15 print:hidden" id="desktop-sidebar">
        {/* White School Identity Card */}
        <div className="p-4 pb-3">
          <div className="bg-white rounded-2xl p-3 shadow-md shadow-black/15 flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center shrink-0 ring-1 ring-slate-200 bg-slate-50">
              <img src={logoIcon} className="w-full h-full object-cover" alt="Logo Sekolah" referrerPolicy="no-referrer" />
            </div>
            <div className="min-w-0">
              <div className="text-[#17469e] font-extrabold text-[11px] tracking-tight leading-tight truncate">
                {profilSekolah.namaSekolah || 'UPTD SDN LOMBANG LAOK 1'}
              </div>
              <div className="text-[10px] text-slate-500 font-medium truncate mt-0.5">
                {profilSekolah.kecamatan || 'Blega'}, {resolveKabupatenTtd(profilSekolah)}
              </div>
            </div>
          </div>

          <div className="text-center pt-3.5 pb-1">
            <h1 className="text-white font-extrabold text-sm tracking-tight leading-none">
              X-Degan EDU
            </h1>
            <span className="text-[10px] text-blue-100/85 font-semibold block mt-1 tracking-wider uppercase">
              Database Sekolah · {new Date().getFullYear()}
            </span>
          </div>
        </div>

        {/* Navigation Menus */}
        <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto xd-sidebar-scroll border-t border-white/10">
          {isTabVisible('dashboard') && (
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Ringkasan &amp; Statistik</span>
            </button>
          )}

          {isTabVisible('profil_sekolah') && (
            <button
              onClick={() => setActiveTab('profil_sekolah')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'profil_sekolah'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              <span>Profil Sekolah</span>
            </button>
          )}

          {isTabVisible('siswa') && (
            <button
              onClick={() => setActiveTab('siswa')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'siswa'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Master Data Siswa</span>
              <span className={`ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${activeTab === 'siswa' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-white'}`}>
                {siswa.length}
              </span>
            </button>
          )}

          {isTabVisible('rombel') && (
            <button
              onClick={() => setActiveTab('rombel')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'rombel'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span>Daftar Rombel</span>
              <span className={`ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${activeTab === 'rombel' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-white'}`}>
                {rombelBadgeCount}
              </span>
            </button>
          )}

          {isTabVisible('mutasi') && (
            <button
              onClick={() => setActiveTab('mutasi')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'mutasi'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span>Mutasi Masuk &amp; Keluar</span>
              <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'mutasi' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-blue-50'}`}>
                PINDAH
              </span>
            </button>
          )}

          {isTabVisible('guru') && (
            <button
              onClick={() => setActiveTab('guru')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'guru'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Daftar Guru / Pendidik</span>
              <span className={`ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${activeTab === 'guru' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-white'}`} title="Guru & Kepala Sekolah Aktif">
                {guruAktifCount}
              </span>
            </button>
          )}

          {isTabVisible('tabungan') && (
            <button
              onClick={() => setActiveTab('tabungan')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'tabungan'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <PiggyBank className="w-4 h-4 shrink-0" />
              <span>Tabungan Siswa Kreatif</span>
              <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'tabungan' ? 'bg-[#e8f7f0] text-[#0e7a4e]' : 'bg-[#139c64]/40 text-emerald-50'}`}>
                KIDS
              </span>
            </button>
          )}

          {isTabVisible('absensi') && (
            <button
              onClick={() => setActiveTab('absensi')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'absensi'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>Rekap Absensi QR</span>
              <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'absensi' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-blue-50'}`}>
                LIVE
              </span>
            </button>
          )}

          {(isTabVisible('surat_masuk') || isTabVisible('surat_keluar')) && (
            <div className="px-3 pt-4 pb-1 text-[10px] font-bold text-blue-200/75 uppercase tracking-wider">Agenda Persuratan</div>
          )}

          {isTabVisible('surat_masuk') && (
            <button
              onClick={() => setActiveTab('surat_masuk')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'surat_masuk'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span>Agenda Surat Masuk</span>
              <span className={`ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${activeTab === 'surat_masuk' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-white'}`}>
                {suratMasuk.length}
              </span>
            </button>
          )}

          {isTabVisible('surat_keluar') && (
            <button
              onClick={() => setActiveTab('surat_keluar')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'surat_keluar'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>Agenda Surat Keluar</span>
              <span className={`ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${activeTab === 'surat_keluar' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-white'}`}>
                {suratKeluar.length}
              </span>
            </button>
          )}

          {isTabVisible('surat_keterangan') && (
            <button
              onClick={() => setActiveTab('surat_keterangan')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'surat_keterangan'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>Surat Keterangan</span>
              <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'surat_keterangan' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-blue-50'}`}>
                PDF
              </span>
            </button>
          )}

          {(isTabVisible('dapodik') || isSuperadmin) && (
            <div className="px-3 pt-4 pb-1 text-[10px] font-bold text-blue-200/75 uppercase tracking-wider">Integrasi &amp; Sistem</div>
          )}

          {isTabVisible('dapodik') && (
            <button
              onClick={() => setActiveTab('dapodik')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'dapodik'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Plug className="w-4 h-4 shrink-0" />
              <span>Koneksi Dapodik</span>
              <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'dapodik' ? 'bg-[#e8f0fe] text-[#154192]' : 'bg-white/15 text-blue-50'}`}>
                WS
              </span>
            </button>
          )}

          {isSuperadmin && (
            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-white text-[#154192] shadow-sm'
                  : 'text-blue-100/90 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Pengaturan Sistem</span>
            </button>
          )}
        </nav>

        {/* Workspace details & User account */}
        <div className="p-4 border-t border-white/15 space-y-3">
          {user && (
            <div className="flex items-center gap-2.5 px-1.5 py-1.5 rounded-xl bg-white/10">
              <img
                src={user.photoURL || 'https://www.gravatar.com/avatar?d=mp'}
                alt={user.displayName || currentUserObj?.name || 'Operator'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full border border-white/25 object-cover bg-white/10 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-white truncate">
                    {user.displayName || currentUserObj?.name || 'Operator'}
                  </span>
                  <span className="text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-wider bg-white/20 text-white shrink-0">
                    {currentUserRole}
                  </span>
                </div>
                <span className="text-[10px] text-blue-100/75 block font-mono truncate">
                  {user.email}
                </span>
              </div>
            </div>
          )}

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold transition-all rounded-xl bg-white/10 hover:bg-rose-500/90 text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar dari Sistem</span>
          </button>
        </div>
      </aside>

      {/* D. MAIN PANEL VIEWPORT CONTAINER */}
      <div className="flex-1 flex flex-col min-h-0 h-screen overflow-y-auto bg-[#f1f6fc] print:h-auto print:overflow-visible print:bg-white" id="main-viewport-container">
        {/* Offline and Sync notification status banner */}
        <OfflineStatusBanner 
          token={token} 
          onSyncRequested={loadAllData} 
          onSyncComplete={loadAllData} 
        />
        <DesktopUpdateBanner />
        
        {/* Top Header Row (Desktop Layout) */}
        <header className="h-16 bg-white border-b border-[#e2ebf7] flex items-center justify-between px-6 shrink-0 sticky top-0 z-20 print:hidden shadow-[0_1px_4px_rgba(21,65,146,0.04)]">
          {/* Breadcrumb / Viewport Title */}
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-base font-extrabold text-slate-900 tracking-tight leading-none whitespace-nowrap">
              {activeTab === 'dashboard' && 'Ringkasan'}
              {activeTab === 'profil_sekolah' && 'Profil Sekolah'}
              {activeTab === 'siswa' && 'Master Data Siswa'}
              {activeTab === 'rombel' && 'Daftar Rombel'}
              {activeTab === 'mutasi' && 'Mutasi Siswa'}
              {activeTab === 'guru' && 'Daftar Guru / GTK'}
              {activeTab === 'tabungan' && 'Tabungan Siswa'}
              {activeTab === 'absensi' && 'Rekap Kehadiran QR'}
              {activeTab === 'surat_masuk' && 'Agenda Surat Masuk'}
              {activeTab === 'surat_keluar' && 'Agenda Surat Keluar'}
              {activeTab === 'surat_keterangan' && 'Surat Keterangan'}
              {activeTab === 'dapodik' && 'Koneksi Dapodik'}
              {activeTab === 'settings' && 'Pengaturan Sistem'}
            </h2>
            <span className="hidden lg:inline-flex items-center px-3 py-1 rounded-full bg-[#17469e] text-white text-[10px] font-bold tracking-wide whitespace-nowrap shrink-0">
              UPTD SDN LOMBANG LAOK 1
            </span>
          </div>

          {/* User Profile & Actions */}
          <div className="flex items-center gap-3 shrink-0">
            
            {/* Integrity Validation Notifier */}
            <NotificationCenter
              errors={validationErrors}
              onSelectEntity={handleSelectEntity}
            />

            {/* Sync Re-load button */}
            <button
              onClick={loadAllData}
              disabled={isDataLoading}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#17469e] hover:bg-[#10357a] text-white font-bold text-xs shadow-sm shadow-[#17469e]/20 transition-all whitespace-nowrap shrink-0 ${
                isDataLoading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer active:scale-95'
              }`}
              title="Ambil / Sinkronkan data terbaru dari Google Spreadsheet"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isDataLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {isDataLoading ? 'Menyinkronkan...' : 'Sync Data'}
              </span>
            </button>

            {/* Semester & Tahun Pelajaran Switcher (menggantikan profil pojok kanan atas) */}
            <div ref={semesterBarRef} className="relative flex items-center gap-2.5 pl-3 border-l border-slate-200">
              {/* Year Dropdown Trigger */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (currentUserRole === 'Guru') return;
                    setIsYearDropdownOpen((v) => !v);
                    setIsAddingAcademicYear(false);
                  }}
                  disabled={currentUserRole === 'Guru'}
                  title={
                    currentUserRole === 'Guru'
                      ? 'Tahun Pelajaran & Semester aktif diatur oleh Admin / Kepala Sekolah'
                      : 'Pilih Tahun Pelajaran aktif'
                  }
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl transition-colors text-left ${
                    currentUserRole === 'Guru'
                      ? 'cursor-default opacity-85'
                      : 'hover:bg-slate-50 cursor-pointer'
                  }`}
                >
                  <Calendar className="w-4 h-4 text-[#17469e] shrink-0" />
                  <div className="leading-tight">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                      SEMESTER · {activeSemesterPeriod.dateRangeLabel}
                    </span>
                    <span className="block text-xs font-extrabold text-slate-800 whitespace-nowrap">
                      TP {profilSekolah.tahunPelajaran || '2026/2027'}
                    </span>
                  </div>
                  {currentUserRole !== 'Guru' && (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </button>

                {isYearDropdownOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-44 bg-white border border-[#dce6f5] rounded-xl shadow-lg py-1.5 z-40">
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Tahun Pelajaran
                    </div>
                    {academicYears.map((yr) => {
                      const active = profilSekolah.tahunPelajaran === yr;
                      return (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => handleSelectTahunPelajaran(yr)}
                          className={`w-full px-3 py-2 text-left text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#e8f0fe] text-[#17469e]'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>TP {yr}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#17469e]" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Segmented Ganjil / Genap / + Tambah Bar */}
              <div className="flex items-center bg-[#f4f7fc] border border-[#dce6f5] rounded-xl p-1 gap-0.5">
                <button
                  type="button"
                  onClick={() => handleSelectSemester('Ganjil')}
                  disabled={currentUserRole === 'Guru'}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    profilSekolah.semester === 'Ganjil'
                      ? 'bg-[#17469e] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white/80'
                  } ${currentUserRole === 'Guru' ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  Ganjil
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectSemester('Genap')}
                  disabled={currentUserRole === 'Guru'}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    profilSekolah.semester === 'Genap'
                      ? 'bg-[#17469e] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white/80'
                  } ${currentUserRole === 'Guru' ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  Genap
                </button>
                {currentUserRole !== 'Guru' && (
                  <button
                    type="button"
                    onClick={() => {
                      const currentParts = (profilSekolah.tahunPelajaran || '2026/2027').split('/');
                      const baseEnd = parseInt(currentParts[1] || '2027', 10);
                      if (!Number.isNaN(baseEnd)) {
                        setNewAcademicYearInput(`${baseEnd}/${baseEnd + 1}`);
                      }
                      setIsAddingAcademicYear((v) => !v);
                      setIsYearDropdownOpen(false);
                    }}
                    className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#17469e] hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                    title="Tambah Tahun Pelajaran Baru"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                )}
              </div>

              {/* Popover Tambah Tahun Pelajaran Baru */}
              {isAddingAcademicYear && (
                <form
                  onSubmit={handleAddAcademicYear}
                  className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-[#dce6f5] rounded-xl shadow-lg p-3 z-40 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-slate-800">
                      Tambah Tahun Pelajaran
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsAddingAcademicYear(false)}
                      className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={newAcademicYearInput}
                    onChange={(e) => setNewAcademicYearInput(e.target.value)}
                    placeholder="Contoh: 2027/2028"
                    autoFocus
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsAddingAcademicYear(false)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 text-[11px] font-bold text-white bg-[#17469e] hover:bg-[#10357a] rounded-lg cursor-pointer"
                    >
                      Simpan
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </header>

        {/* Global Sync Status, PWA Update, or Database Warning Banners */}
        {(hasPwaUpdate || syncMessage || errorMessage || (user && user.email === 'pembaca.qr@lombanglaok1.sch.id')) && (
          <div className="px-6 pt-4 print:hidden shrink-0 space-y-2">
            {hasPwaUpdate && (
              <div className="p-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl text-xs font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md animate-fade-in">
                <div className="flex items-center gap-2.5">
                  <span className="p-1.5 bg-white/20 rounded-lg">
                    <Sparkles className="w-4 h-4 text-white" />
                  </span>
                  <span>Versi pembaruan baru EduMaster telah siap di cache offline!</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => forceUpdatePwa()}
                    className="px-3 py-1.5 bg-white text-indigo-700 hover:bg-indigo-50 rounded-xl text-xs font-black transition-all cursor-pointer shadow-xs"
                  >
                    Muat Ulang Sekarang
                  </button>
                  <button
                    onClick={() => setHasPwaUpdate(false)}
                    className="p-1 text-white/80 hover:text-white rounded-lg cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            {syncMessage && (
              <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                {syncMessage}
              </div>
            )}
            {user && user.email === 'pembaca.qr@lombanglaok1.sch.id' && (
              <div className="p-4 bg-indigo-50 border border-indigo-200 text-indigo-950 rounded-2xl text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
                <div className="flex items-start gap-2.5">
                  <span className="text-lg shrink-0">🔍</span>
                  <div className="space-y-0.5">
                    <span className="font-extrabold text-indigo-950 text-sm block">Mode Validasi QR Aktif (Bypass Login)</span>
                    <span className="text-indigo-800 leading-relaxed block font-medium">Anda masuk secara otomatis sebagai <strong>Tamu / Validator</strong> untuk membaca dan memverifikasi rincian digital surat ini secara resmi.</span>
                  </div>
                </div>
                <button
                  onClick={confirmLogout}
                  className="py-1.5 px-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs transition-all active:scale-95 shrink-0"
                >
                  Keluar & Login Staff
                </button>
              </div>
            )}
            {errorMessage && (
              <div className="space-y-3">
                <div className="p-4 bg-rose-50 text-rose-800 border border-rose-200 rounded-2xl text-xs shadow-xs space-y-4">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <span className="font-extrabold text-sm block text-rose-950">Gagal Sinkronisasi Database</span>
                        <span className="whitespace-pre-line leading-relaxed block font-medium text-rose-800">{errorMessage}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0 self-start md:self-center">
                      <button
                        onClick={loadAllData}
                        className="py-2 px-3.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs transition-all active:scale-95 shadow-sm shadow-rose-500/10 cursor-pointer"
                      >
                        Coba Sinkronisasi Lagi
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Dynamic Inner Tab Viewport */}
        <main className="flex-1 p-6 space-y-6 overflow-y-auto print:p-0 print:overflow-visible">
          <div className={activeTab === 'profil_sekolah' || activeTab === 'rombel' || activeTab === 'surat_keterangan' ? '' : 'print:hidden'}>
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
                    mutasi={scopedMutasi}
                    suratMasuk={scopedSuratMasuk}
                    suratKeluar={scopedSuratKeluar}
                    auditLogs={auditLogs}
                    semesterPeriod={activeSemesterPeriod}
                    semesterScopeMode={semesterScopeMode}
                    onToggleSemesterScope={handleToggleSemesterScope}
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
                    onNavigateToMutasi={() => setActiveTab('mutasi')}
                    onClearAuditLogs={isSuperadmin ? handleClearAuditLogs : undefined}
                    currentUserRole={currentUserRole}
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
                    onBatchImport={handleBatchImportSiswa}
                    onMutasiKeluar={(student) => {
                      setMutasiTargetStudent(student);
                      setActiveTab('mutasi');
                    }}
                    isLoading={isDataLoading}
                    currentUserRole={currentUserRole}
                    accessToken={token}
                    isRealtimeActive={isSupabaseConfigured()}
                  />
                </motion.div>
              )}

              {activeTab === 'mutasi' && (
                <motion.div
                  key="mutasi"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <MutasiSiswa
                    siswaList={siswa}
                    mutasiList={mutasi}
                    semesterPeriod={activeSemesterPeriod}
                    semesterScopeMode={semesterScopeMode}
                    onToggleSemesterScope={handleToggleSemesterScope}
                    onAddMutasi={handleAddMutasi}
                    onUpdateMutasi={handleUpdateMutasi}
                    onDeleteMutasi={handleDeleteMutasi}
                    onRefreshMutasi={loadAllData}
                    onAddSiswaToMaster={handleAddSiswa}
                    onRemoveSiswaFromMaster={handleDeleteSiswa}
                    initialStudentForOut={mutasiTargetStudent}
                    onClearInitialStudentForOut={() => setMutasiTargetStudent(null)}
                    currentUserName={currentUserObj?.name || user?.displayName || user?.email || 'Petugas TU'}
                    currentUserRole={currentUserRole}
                    isLoading={isDataLoading}
                    accessToken={token}
                    isRealtimeActive={isSupabaseConfigured()}
                    onAddAuditLog={(action, detail) => {
                      addAuditLogToSupabase({
                        timestamp: new Date().toISOString(),
                        userEmail: user?.email || 'Petugas',
                        action: action as any,
                        category: 'SISWA',
                        details: detail,
                      }).catch((e) => console.warn('Audit log mutasi error:', e));
                    }}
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
                    onBatchImport={handleBatchImportGuru}
                    onOpenSuratPernyataan={(selectedGuru) => {
                      const key =
                        (selectedGuru.nip && selectedGuru.nip !== '-' ? selectedGuru.nip : '') ||
                        (selectedGuru.nuptk && selectedGuru.nuptk !== '-' ? selectedGuru.nuptk : '') ||
                        selectedGuru.nama;
                      setSuratInitialJenis('pernyataan_guru');
                      setSuratInitialGuruKey(key);
                      setActiveTab('surat_keterangan');
                    }}
                    isLoading={isDataLoading}
                    currentUserRole={currentUserRole}
                    isRealtimeActive={isSupabaseConfigured()}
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
                    semesterPeriod={activeSemesterPeriod}
                    semesterScopeMode={semesterScopeMode}
                    onToggleSemesterScope={handleToggleSemesterScope}
                    onAdd={handleAddSuratMasuk}
                    onUpdate={handleUpdateSuratMasuk}
                    onDelete={handleDeleteSuratMasuk}
                    isLoading={isDataLoading}
                    onRefresh={loadAllData}
                    isRealtimeActive={isSupabaseConfigured()}
                    initialOpenAdd={autoOpenAddSuratMasuk}
                    onResetOpenAdd={() => setAutoOpenAddSuratMasuk(false)}
                    agendaPrefix={suratMasukPrefix}
                    accessToken={token}
                    currentUserEmail={user?.email || ''}
                    currentUserRole={currentUserRole}
                    initialSelectedAgenda={initialAgenda}
                    onResetInitialSelectedAgenda={() => setInitialAgenda(null)}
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
                    semesterPeriod={activeSemesterPeriod}
                    semesterScopeMode={semesterScopeMode}
                    onToggleSemesterScope={handleToggleSemesterScope}
                    onAdd={handleAddSuratKeluar}
                    onUpdate={handleUpdateSuratKeluar}
                    onDelete={handleDeleteSuratKeluar}
                    isLoading={isDataLoading}
                    onRefresh={loadAllData}
                    isRealtimeActive={isSupabaseConfigured()}
                    initialOpenAdd={autoOpenAddSuratKeluar}
                    onResetOpenAdd={() => setAutoOpenAddSuratKeluar(false)}
                    agendaPrefix={suratKeluarPrefix}
                    accessToken={token}
                    currentUserName={currentUserObj?.name || user?.displayName || user?.email || ''}
                    currentUserEmail={user?.email || ''}
                    currentUserRole={currentUserRole}
                    initialSelectedAgenda={initialAgenda}
                    onResetInitialSelectedAgenda={() => setInitialAgenda(null)}
                  />
                </motion.div>
              )}

              {activeTab === 'tabungan' && (
                <motion.div
                  key="tabungan"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <TabunganSiswa
                    siswa={siswa}
                    currentUserName={currentUserObj?.name || user?.displayName || user?.email || 'Guru'}
                    semesterPeriod={activeSemesterPeriod}
                    semesterScopeMode={semesterScopeMode}
                    onToggleSemesterScope={handleToggleSemesterScope}
                  />
                </motion.div>
              )}

              {activeTab === 'absensi' && (
                <motion.div
                  key="absensi"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <AbsensiRecap
                    siswaList={siswa}
                    guruList={guru}
                    userEmail={user?.email || ''}
                    accessToken={token}
                    semesterPeriod={activeSemesterPeriod}
                    semesterScopeMode={semesterScopeMode}
                    onToggleSemesterScope={handleToggleSemesterScope}
                  />
                </motion.div>
              )}

              {activeTab === 'profil_sekolah' && isTabVisible('profil_sekolah') && (
                <motion.div
                  key="profil_sekolah"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <ProfilSekolahView
                    profile={profilSekolah}
                    onSaveProfile={handleSaveProfilSekolah}
                    siswaList={siswa}
                    guruList={guru}
                    rombelList={dapodikRombel}
                    currentUserRole={currentUserRole}
                    onNavigateToDapodik={isTabVisible('dapodik') ? () => setActiveTab('dapodik') : undefined}
                  />
                </motion.div>
              )}

              {activeTab === 'rombel' && isTabVisible('rombel') && (
                <motion.div
                  key="rombel"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <DaftarRombelView
                    profile={profilSekolah}
                    siswaList={siswa}
                    guruList={guru}
                    rombelList={dapodikRombel}
                    onSaveRombelList={handleSaveRombelList}
                    currentUserRole={currentUserRole}
                    onNavigateToDapodik={isTabVisible('dapodik') ? () => setActiveTab('dapodik') : undefined}
                  />
                </motion.div>
              )}

              {activeTab === 'surat_keterangan' && isTabVisible('surat_keterangan') && (
                <motion.div
                  key="surat_keterangan"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <SuratKeteranganView
                    profile={profilSekolah}
                    siswaList={siswa}
                    guruList={guru}
                    rombelList={dapodikRombel}
                    mutasiList={mutasi}
                    suratKeluarCount={suratKeluar.length}
                    currentUserName={currentUserObj?.name || user?.displayName || user?.email || 'Tata Usaha'}
                    currentUserRole={currentUserRole}
                    onUpdateProfile={handleSaveProfilSekolah}
                    onRecordSuratKeluar={handleAddSuratKeluar}
                    initialJenisSurat={suratInitialJenis}
                    initialGuruKey={suratInitialGuruKey}
                  />
                </motion.div>
              )}

              {activeTab === 'dapodik' && isTabVisible('dapodik') && (
                <motion.div
                  key="dapodik"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <DapodikConnectionPanel
                    onImportSiswa={handleBatchImportSiswa}
                    onImportGuru={handleBatchImportGuru}
                    onSyncProfilSekolah={handleSyncProfilFromDapodik}
                    onSyncRombel={handleSyncRombelFromDapodik}
                    onApplyDetectedSemester={handleApplyDapodikSemester}
                    onMarkStudentsKeluar={handleMarkStudentsKeluar}
                    onNavigateToProfil={() => setActiveTab('profil_sekolah')}
                    localSiswaList={siswa}
                    currentTahunPelajaran={profilSekolah.tahunPelajaran}
                    currentSemester={profilSekolah.semester}
                    currentSiswaCount={siswa.length}
                    currentGuruCount={guru.length}
                    currentUserRole={currentUserRole}
                  />
                </motion.div>
              )}

              {activeTab === 'settings' && isSuperadmin && (
                <motion.div
                  key="settings"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeInOut' }}
                >
                  <SettingsPanel
                    suratMasukPrefix={suratMasukPrefix}
                    suratKeluarPrefix={suratKeluarPrefix}
                    onUpdatePrefixes={handleUpdatePrefixes}
                    users={users}
                    onAddUser={handleAddUser}
                    onUpdateUser={handleUpdateUser}
                    onDeleteUser={handleDeleteUser}
                    onRefreshUsers={loadUsersFromFirestore}
                    currentUserEmail={user?.email || null}
                    isDataLoading={isDataLoading}
                    accessToken={token}
                    siswa={siswa}
                    guru={guru}
                    suratMasuk={suratMasuk}
                    suratKeluar={suratKeluar}
                    mutasi={mutasi}
                    profilSekolah={profilSekolah}
                    rombelList={dapodikRombel}
                    menuPermissions={menuPermissions}
                    onUpdateMenuPermissions={handleUpdateMenuPermissions}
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
                        <tr key={`${s.nisn}-${idx}`}>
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
                      <tr key={`${g.nip}-${idx}`}>
                        <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-black p-1.5 font-bold">{formatNamaGuru(g)}</td>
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
                      <th className="border border-black p-2 text-center w-8">No</th>
                      <th className="border border-black p-2 text-center">No. Agenda</th>
                      <th className="border border-black p-2 text-center">Tgl Diterima</th>
                      <th className="border border-black p-2">Asal Surat / Pengirim</th>
                      <th className="border border-black p-2 text-center">Nomor Surat</th>
                      <th className="border border-black p-2 text-center">Tanggal Surat</th>
                      <th className="border border-black p-2">Perihal / Ringkasan</th>
                      <th className="border border-black p-2">Disposisi</th>
                      <th className="border border-black p-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suratMasuk.map((s, idx) => (
                      <tr key={s.noAgenda || idx}>
                        <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-black p-1.5 text-center font-bold">{s.noAgenda}</td>
                        <td className="border border-black p-1.5 text-center whitespace-nowrap">{s.tanggalDiterima}</td>
                        <td className="border border-black p-1.5 font-bold">{s.pengirim}</td>
                        <td className="border border-black p-1.5 text-center font-mono">{s.noSurat}</td>
                        <td className="border border-black p-1.5 text-center whitespace-nowrap">{s.tanggalSurat}</td>
                        <td className="border border-black p-1.5">{s.perihal}</td>
                        <td className="border border-black p-1.5 font-mono">{s.disposisi || '-'}</td>
                        <td className="border border-black p-1.5 text-center font-bold uppercase">{s.status}</td>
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
                      <th className="border border-black p-2 text-center w-8">No</th>
                      <th className="border border-black p-2 text-center">No. Agenda</th>
                      <th className="border border-black p-2 text-center">Tgl Dikirim</th>
                      <th className="border border-black p-2">Tujuan Surat / Penerima</th>
                      <th className="border border-black p-2 text-center">Nomor Surat</th>
                      <th className="border border-black p-2 text-center">Tanggal Surat</th>
                      <th className="border border-black p-2">Perihal / Ringkasan</th>
                      <th className="border border-black p-2">Pengonsep / Pembuat</th>
                      <th className="border border-black p-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suratKeluar.map((s, idx) => (
                      <tr key={s.noAgenda || idx}>
                        <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-black p-1.5 text-center font-bold">{s.noAgenda}</td>
                        <td className="border border-black p-1.5 text-center whitespace-nowrap">{s.tanggalDikirim}</td>
                        <td className="border border-black p-1.5 font-bold">{s.penerima}</td>
                        <td className="border border-black p-1.5 text-center font-mono">{s.noSurat}</td>
                        <td className="border border-black p-1.5 text-center whitespace-nowrap">{s.tanggalSurat}</td>
                        <td className="border border-black p-1.5">{s.perihal}</td>
                        <td className="border border-black p-1.5">{s.pembuat || '-'}</td>
                        <td className="border border-black p-1.5 text-center font-bold uppercase">{s.status}</td>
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
          &copy; 2024-{new Date().getFullYear()} Ahmad Fawzan Rohman - UPTD SDN Lombang Laok 1
        </footer>

        {/* Custom Logout Confirmation Dialog */}
        <AnimatePresence>
          {showLogoutConfirm && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto">
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowLogoutConfirm(false)}
                className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
              />

              {/* Modal Container */}
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 10 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 10 }}
                transition={{ type: 'spring', duration: 0.4 }}
                className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl relative z-10 text-left space-y-5"
              >
                {/* Visual Accent */}
                <div className="flex items-center gap-4">
                  <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-400 shrink-0 border border-rose-500/20">
                    <LogOut size={24} className="stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white uppercase tracking-wider">Konfirmasi Keluar</h3>
                    <p className="text-[10px] text-slate-500 font-bold uppercase mt-0.5 tracking-widest">X-Degan EDU System</p>
                  </div>
                </div>

                <div className="text-xs text-slate-300 leading-relaxed">
                  Apakah Anda yakin ingin keluar dari sistem? Sesi aktif Anda akan segera diakhiri.
                </div>

                {/* Footer Buttons */}
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowLogoutConfirm(false)}
                    className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-xs rounded-xl transition-all cursor-pointer text-center"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={confirmLogout}
                    className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-lg shadow-rose-950/50 text-center"
                  >
                    Ya, Keluar &rarr;
                  </button>
                </div>
              </motion.div>
            </div>
          )}


        </AnimatePresence>
      </div>
    </div>
  );
}
