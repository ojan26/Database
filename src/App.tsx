import { useState, useEffect, useMemo } from 'react';
import { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
const logoIcon = "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEheTwzGKOzjL2O1el2HWEhrH8aZTtycnxHOXzXn5u5KDPeRYbLTJK36cJCVRWuQT77K-OJNEDJzRZ0T6eycIaO9gr10z2OVCv9JUYjZWTK1LC5h6q_kTt4lKpqsuOufATIuOH9XNc2N3eVn3H6TToFuzggWfwA9Fzp1Q8McslleXvuqHZZQrA6rUUQKS0Y/s354/ICON.webp";
import { Siswa, Guru, ValidationError, SuratMasuk, SuratKeluar, AppUser, AuditLog, AppUserRole, MutasiSiswa as MutasiSiswaType } from './types';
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
import {
  DEFAULT_SPREADSHEET_ID,
  getSpreadsheetMetadata,
  ensureRequiredSheets,
  testAppsScriptConnection,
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
  addAuditLog,
  fetchAuditLogs,
  clearAuditLogs,
  fetchMutasiSiswa,
  addMutasiSiswa,
  updateMutasiSiswa,
  deleteMutasiSiswa,
} from './lib/sheets';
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
} from './lib/supabase';
import Dashboard from './components/Dashboard';
import SiswaTable from './components/SiswaTable';
import GuruTable from './components/GuruTable';
import SuratMasukTable from './components/SuratMasukTable';
import SuratKeluarTable from './components/SuratKeluarTable';
import SettingsPanel from './components/SettingsPanel';
import NotificationCenter from './components/NotificationCenter';
import TabunganSiswa from './components/TabunganSiswa';
import AbsensiRecap from './components/AbsensiRecap';
import MutasiSiswa from './components/MutasiSiswa';
import OfflineStatusBanner from './components/OfflineStatusBanner';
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
} from 'lucide-react';

export default function App() {
  // Demo Mode state disabled
  const isDemoMode = false;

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

  // Login Connection Mode States
  const [showLoginSettings, setShowLoginSettings] = useState(false);
  const [loginConnMethod, setLoginConnMethod] = useState<'sheets_api' | 'apps_script'>(
    (localStorage.getItem('edumaster_connection_method') as 'sheets_api' | 'apps_script') || 'apps_script'
  );
  const [loginAppsScriptUrl, setLoginAppsScriptUrl] = useState(
    localStorage.getItem('edumaster_apps_script_url') || 'https://script.google.com/macros/s/AKfycbwP_4dDz5QaliTA_8iMikaxhRNOy3q0dJ_xy2x7Fkp7lZUW09ZJjklxIznEQRBeLfDh/exec'
  );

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

  // Error recovery states
  const [showErrorSettings, setShowErrorSettings] = useState(false);
  const [errorAppsScriptUrl, setErrorAppsScriptUrl] = useState(
    localStorage.getItem('edumaster_apps_script_url') || 'https://script.google.com/macros/s/AKfycbwP_4dDz5QaliTA_8iMikaxhRNOy3q0dJ_xy2x7Fkp7lZUW09ZJjklxIznEQRBeLfDh/exec'
  );

  // Connection testing states
  const [isTestingConn, setIsTestingConn] = useState(false);
  const [testConnResult, setTestConnResult] = useState<{ success: boolean; message: string } | null>(null);

  // Core Master Data (Synchronous Instant Offline First)
  const [siswa, setSiswa] = useState<Siswa[]>(() => getOfflineStoreSync<Siswa>('siswa'));
  const [guru, setGuru] = useState<Guru[]>(() => getOfflineStoreSync<Guru>('guru'));
  const [suratMasuk, setSuratMasuk] = useState<SuratMasuk[]>(() => getOfflineStoreSync<SuratMasuk>('surat_masuk'));
  const [suratKeluar, setSuratKeluar] = useState<SuratKeluar[]>(() => getOfflineStoreSync<SuratKeluar>('surat_keluar'));
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => getOfflineStoreSync<AuditLog>('audit_logs'));
  const [mutasi, setMutasi] = useState<MutasiSiswaType[]>(() => getOfflineStoreSync<MutasiSiswaType>('mutasi_siswa'));

  // App statuses
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'siswa' | 'guru' | 'mutasi' | 'surat_masuk' | 'surat_keluar' | 'tabungan' | 'settings' | 'absensi'>('dashboard');
  const [initialAgenda, setInitialAgenda] = useState<string | null>(null);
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

  // User management callback handlers
  const handleAddUser = async (newUserData: Omit<AppUser, 'id' | 'createdAt'>) => {
    const emailLower = newUserData.email.trim().toLowerCase();
    const newUser: AppUser = {
      ...newUserData,
      email: emailLower,
      id: emailLower,
      createdAt: new Date().toISOString()
    };
    await saveLl1Login(newUser);
    const updated = [...users, newUser];
    setUsers(updated);
    localStorage.setItem('edumaster_users', JSON.stringify(updated));
  };

  const handleUpdateUser = async (id: string, updatedFields: Partial<AppUser>) => {
    const updated = users.map(u => u.id === id ? { ...u, ...updatedFields } : u);
    setUsers(updated);
    localStorage.setItem('edumaster_users', JSON.stringify(updated));
    const updatedUser = updated.find(u => u.id === id);
    if (updatedUser) {
      await saveLl1Login(updatedUser);
    }
  };

  const handleDeleteUser = async (id: string) => {
    const userToDelete = users.find(u => u.id === id);
    if (userToDelete) {
      await deleteLl1Login(userToDelete.email);
    }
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

    try {
      const savePromises = users.map(async (u) => {
        // Calculate allowedMenus for this user
        const allowedMenusForUser: string[] = [];
        const menuIds = ['dashboard', 'siswa', 'guru', 'mutasi', 'tabungan', 'surat_masuk', 'surat_keluar'];
        
        menuIds.forEach(mId => {
          const allowedList = updated[mId];
          const isSuper = u.role === 'Superadmin';
          const uEmailLower = (u?.email || '').toLowerCase();
          const isDefaultSuperadmin = uEmailLower === 'ahmadfawzanrohman@gmail.com' ||
                                      uEmailLower === 'fasen.syl@gmail.com' ||
                                      uEmailLower === 'fazan.syl@gmail.com' ||
                                      uEmailLower === 'ahmadrohman66@guru.sd.belajar.id';
          
          const allowedListSafe = (allowedList || []).filter((e): e is string => typeof e === 'string' && !!e).map(e => e.toLowerCase());
          const isAllowedByDefault = !allowedList && mId !== 'tabungan';
          if (isSuper || isDefaultSuperadmin || isAllowedByDefault || (uEmailLower && allowedListSafe.includes(uEmailLower))) {
            allowedMenusForUser.push(mId);
          }
        });

        // Save to firestore
        await saveLl1Login({
          ...u,
          allowedMenus: allowedMenusForUser
        });
      });

      await Promise.all(savePromises);
      console.log('Successfully saved menu permissions to ll1login in Firestore.');
    } catch (err) {
      console.error('Error saving menu permissions to Firestore:', err);
      throw err;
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
  }, [activeTab, isSuperadmin, user?.email, menuPermissions, isAuthChecking, needsAuth]);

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

  // Load users from Firestore
  const loadUsersFromFirestore = async () => {
    try {
      const dbUsers = await fetchLl1Logins();
      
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

      // Merge: For each default user, if their email is not present in dbUsers (case-insensitive), add them
      const mergedUsers = [...(dbUsers || [])];
      defaultUsers.forEach(defUser => {
        const alreadyExists = mergedUsers.some(u => u?.email && u.email.toLowerCase() === defUser.email.toLowerCase());
        if (!alreadyExists) {
          mergedUsers.push(defUser);
        }
      });

      if (mergedUsers.length > 0) {
        setUsers(mergedUsers);
        localStorage.setItem('edumaster_users', JSON.stringify(mergedUsers));

        // Reconstruct menu permissions from each user's allowedMenus!
        const reconstructedPermissions: Record<string, string[]> = {
          dashboard: [],
          siswa: [],
          guru: [],
          tabungan: [],
          surat_masuk: [],
          surat_keluar: []
        };

        let hasCustomPermission = false;
        mergedUsers.forEach(u => {
          if (u.allowedMenus && u.email) {
            hasCustomPermission = true;
            u.allowedMenus.forEach(menuId => {
              if (reconstructedPermissions[menuId]) {
                reconstructedPermissions[menuId].push(u.email);
              }
            });
          }
        });

        // Only overwrite if at least one user has customized permissions
        if (hasCustomPermission) {
          setMenuPermissions(reconstructedPermissions);
          localStorage.setItem('edumaster_menu_permissions_by_email', JSON.stringify(reconstructedPermissions));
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
        console.error('Gagal memuat pengguna dari Firestore:', err);
      }
    }
  };

  // Sync logged in user in 'll1login' collection and fetch all users
  useEffect(() => {
    if (user && user.email) {
      syncUserOnLogin(user.email, user.displayName || 'User').then(() => {
        // After syncing current user, load all users to get updated roles
        loadUsersFromFirestore();
      });
    }
  }, [user]);

  // Initialize default connection settings
  useEffect(() => {
    if (!localStorage.getItem('edumaster_connection_method')) {
      localStorage.setItem('edumaster_connection_method', 'apps_script');
    }
    // Explicitly update to new Apps Script URL
    const TARGET_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwP_4dDz5QaliTA_8iMikaxhRNOy3q0dJ_xy2x7Fkp7lZUW09ZJjklxIznEQRBeLfDh/exec';
    const currentStoredUrl = localStorage.getItem('edumaster_apps_script_url');
    if (!currentStoredUrl || currentStoredUrl !== TARGET_APPS_SCRIPT_URL) {
      localStorage.setItem('edumaster_apps_script_url', TARGET_APPS_SCRIPT_URL);
      setLoginAppsScriptUrl(TARGET_APPS_SCRIPT_URL);
      setErrorAppsScriptUrl(TARGET_APPS_SCRIPT_URL);
    }

    // Load allowed users from cache if available, don't query Firestore when unauthenticated
    try {
      const cached = localStorage.getItem('edumaster_users');
      if (cached) {
        setAllowedUsers(JSON.parse(cached));
      }
    } catch (e) {
      console.warn('Failed to load allowed users from cache:', e);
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
        
        const savedTitle = localStorage.getItem('edumaster_spreadsheet_title');
        if (savedTitle) {
          setSpreadsheetTitle(savedTitle);
        } else {
          setSpreadsheetTitle('Database Sekolah (Tersimpan)');
        }
      } catch (err) {
        console.warn('[Offline-First] Error loading initial offline state:', err);
      }
    };
    initOfflineStorage();
  }, []);

  // 1.6. Realtime Subscriptions for Surat Masuk & Surat Keluar (Supabase Realtime Engine)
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

    return () => {
      const client = getSupabaseClient();
      if (client) {
        if (channelMasuk) client.removeChannel(channelMasuk);
        if (channelKeluar) client.removeChannel(channelKeluar);
      }
    };
  }, []);

  // Load all master data from Google Sheets manually (with Offline Persistence)
  const loadAllData = async () => {
    if (!token) return;
    setIsDataLoading(true);
    setErrorMessage(null);
    setSyncMessage('L O A D I N G . . .');

    try {
      // Step A: Fetch & Validate Spreadsheet Metadata
      let meta = await getSpreadsheetMetadata(token, spreadsheetId);
      setSpreadsheetTitle(meta.title);
      localStorage.setItem('edumaster_spreadsheet_title', meta.title);

      // Step B: Ensure the "SISWA", "GURU", "SURAT_MASUK", "SURAT_KELUAR", and "MUTASI_SISWA" sheets exist
      meta = await ensureRequiredSheets(token, spreadsheetId, meta);
      setSheetMetadata(meta);

      // Step C: Fetch rows and map them
      const [siswaList, guruList, auditLogList, mutasiList] = await Promise.all([
        fetchSiswa(token, spreadsheetId),
        fetchGuru(token, spreadsheetId),
        fetchAuditLogs(token, spreadsheetId),
        fetchMutasiSiswa(token, spreadsheetId),
      ]);

      let finalSuratMasuk: SuratMasuk[] = [];
      let finalSuratKeluar: SuratKeluar[] = [];

      if (isSupabaseConfigured()) {
        try {
          finalSuratMasuk = await fetchSuratMasukFromSupabase();
          finalSuratKeluar = await fetchSuratKeluarFromSupabase();
        } catch (err: any) {
          if (err?.code === 'TABLE_NOT_FOUND' || err?.message?.includes('TABLE_NOT_FOUND')) {
            console.warn('Tabel surat_masuk atau surat_keluar belum dibuat di Supabase.');
            setErrorMessage('Tabel surat_masuk/surat_keluar belum dibuat di Supabase! Harap jalankan script SQL Setup di menu Tabungan.');
          } else {
            console.error('Failed to load letters from Supabase:', err);
            setErrorMessage(`Gagal memuat agenda surat dari Supabase: ${err.message || err}`);
          }
        }
      } else {
        setErrorMessage('Peringatan: Supabase belum dikonfigurasi. Agenda Surat Masuk & Keluar hanya disimpan ke Supabase.');
      }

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
        if (offline.siswa && offline.siswa.length > 0) setSiswa(offline.siswa);
        if (offline.guru && offline.guru.length > 0) setGuru(offline.guru);
        if (offline.suratMasuk && offline.suratMasuk.length > 0) setSuratMasuk(offline.suratMasuk);
        if (offline.suratKeluar && offline.suratKeluar.length > 0) setSuratKeluar(offline.suratKeluar);
        if (offline.auditLogs && offline.auditLogs.length > 0) setAuditLogs(offline.auditLogs);
        if (offline.mutasiSiswa && offline.mutasiSiswa.length > 0) setMutasi(offline.mutasiSiswa);
      } catch (offlineErr) {
        console.error(offlineErr);
      }
      setSyncMessage('Mode Offline: Memuat database tersimpan di perangkat.');
      setTimeout(() => setSyncMessage(null), 3500);
      setSpreadsheetTitle('Database Lokal (Offline)');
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

    const token = localStorage.getItem('edumaster_oauth_token');
    const spreadsheetId = localStorage.getItem('edumaster_spreadsheet_id');
    if (!token || !spreadsheetId) return;

    try {
      await clearAuditLogs(token, spreadsheetId);
      const updatedLogs = await fetchAuditLogs(token, spreadsheetId);
      setAuditLogs(updatedLogs);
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

  // 4. CRUD operations for Siswa (Students) - Offline-First
  const handleAddSiswa = async (student: Siswa) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data siswa!');
      return;
    }
    
    setIsDataLoading(true);
    const studentWithRow = { ...student, rowNumber: student.rowNumber || siswa.length + 2 };
    const updatedSiswa = [...siswa, studentWithRow];

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
    const canExecuteOnline = isOnline && (token || connectionMethod === 'apps_script');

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
        detail: `[Offline] Menambahkan siswa baru: ${student.nama} (NISN: ${student.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Siswa disimpan di perangkat (Offline). Akan otomatis disinkronkan saat terhubung!');
      setTimeout(() => setSyncMessage(null), 4000);
      setIsDataLoading(false);
      return;
    }

    try {
      await addSiswa(token || '', spreadsheetId, student);
      if (token) {
        await addAuditLog(token, spreadsheetId, {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'TAMBAH',
          category: 'SISWA',
          detail: `Menambahkan siswa baru: ${student.nama} (NISN: ${student.nisn || '-'})`,
        });
      }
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
    const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
    const canExecuteOnline = isOnline && (token || connectionMethod === 'apps_script');

    if (!canExecuteOnline) {
      setSiswa(updatedSiswa);
      await saveOfflineStore('siswa', updatedSiswa, 'nisn');
      await enqueueOfflineAction({ type: 'siswa', action: 'update', payload: student });
      
      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'UBAH',
        category: 'SISWA',
        detail: `[Offline] Memperbarui data siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Perubahan siswa disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await updateSiswa(token || '', spreadsheetId, student);
      if (token) {
        await addAuditLog(token, spreadsheetId, {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'UBAH',
          category: 'SISWA',
          detail: `Memperbarui data siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
        });
      }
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
    const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
    const canExecuteOnline = isOnline && (token || connectionMethod === 'apps_script');

    if (!canExecuteOnline) {
      setSiswa(updatedSiswa);
      await saveOfflineStore('siswa', updatedSiswa, 'nisn');
      await enqueueOfflineAction({ type: 'siswa', action: 'delete', payload: { ...student, sheetName: 'DATA SISWA' } });
      
      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'HAPUS',
        category: 'SISWA',
        detail: `[Offline] Menghapus siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Siswa dihapus dari penyimpanan perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    const siswaSheet = sheetMetadata?.sheets?.find(
      (s: any) =>
        s.title.toUpperCase() === 'DATA SISWA' ||
        s.title.toUpperCase() === 'DATA_SISWA' ||
        s.title.toUpperCase() === 'SISWA'
    );

    try {
      const sheetId = siswaSheet ? siswaSheet.id : 0;
      const sheetTitle = siswaSheet ? siswaSheet.title : 'DATA SISWA';
      let rowNum = student.rowNumber;
      if (!rowNum) {
        const foundIdx = siswa.findIndex(s => (student.nisn && s.nisn === student.nisn) || s.nama.toLowerCase() === student.nama.toLowerCase());
        if (foundIdx !== -1) {
          rowNum = siswa[foundIdx].rowNumber || (foundIdx + 2);
        }
      }

      if (rowNum) {
        await deleteRow(token || '', spreadsheetId, sheetId, rowNum, sheetTitle);
      }
      if (token) {
        await addAuditLog(token, spreadsheetId, {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'HAPUS',
          category: 'SISWA',
          detail: `Menghapus siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
        });
      }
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

  // 5. CRUD operations for Guru (Teachers) - Offline-First
  const handleAddGuru = async (teacher: Guru) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data guru!');
      return;
    }

    setIsDataLoading(true);
    const teacherWithRow = { ...teacher, rowNumber: teacher.rowNumber || guru.length + 2 };
    const updatedGuru = [...guru, teacherWithRow];
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (!isOnline || !token) {
      setGuru(updatedGuru);
      await saveOfflineStore('guru', updatedGuru, 'nip');
      await enqueueOfflineAction({ type: 'guru', action: 'create', payload: teacher });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'TAMBAH',
        category: 'GURU',
        detail: `[Offline] Menambahkan guru baru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Guru disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await addGuru(token, spreadsheetId, teacher);
      await addAuditLog(token, spreadsheetId, {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'TAMBAH',
        category: 'GURU',
        detail: `Menambahkan guru baru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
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
    const updatedGuru = guru.map(g => g.nip === teacher.nip ? { ...teacher, rowNumber: g.rowNumber } : g);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (!isOnline || !token) {
      setGuru(updatedGuru);
      await saveOfflineStore('guru', updatedGuru, 'nip');
      await enqueueOfflineAction({ type: 'guru', action: 'update', payload: teacher });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'UBAH',
        category: 'GURU',
        detail: `[Offline] Memperbarui data guru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Perubahan data guru disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await updateGuru(token, spreadsheetId, teacher);
      await addAuditLog(token, spreadsheetId, {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'UBAH',
        category: 'GURU',
        detail: `Memperbarui data guru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      console.warn('[Offline Fallback] Update Guru online failed, saving offline:', err);
      setGuru(updatedGuru);
      await saveOfflineStore('guru', updatedGuru, 'nip');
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
    const updatedGuru = guru.filter(g => g.nip !== teacher.nip);
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (!isOnline || !token || !sheetMetadata) {
      setGuru(updatedGuru);
      await saveOfflineStore('guru', updatedGuru, 'nip');
      await enqueueOfflineAction({ type: 'guru', action: 'delete', payload: { ...teacher, sheetName: 'GURU' } });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem (Offline)',
        action: 'HAPUS',
        category: 'GURU',
        detail: `[Offline] Menghapus guru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Data guru dihapus dari penyimpanan perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    const guruSheet = sheetMetadata?.sheets?.find((s: any) => s.title === 'GURU');

    try {
      if (guruSheet && teacher.rowNumber) {
        await deleteRow(token, spreadsheetId, guruSheet.id, teacher.rowNumber);
      }
      await addAuditLog(token, spreadsheetId, {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'HAPUS',
        category: 'GURU',
        detail: `Menghapus guru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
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
        detail: `[Offline] Menambahkan surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Surat Masuk tersimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertSuratMasukToSupabase(suratWithCreator);
      if (token) {
        try {
          await addAuditLog(token, spreadsheetId, {
            timestamp: new Date().toISOString(),
            userEmail: userEmail,
            action: 'TAMBAH',
            category: 'SURAT_MASUK',
            detail: `Menambahkan surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
          });
        } catch (err) {
          console.warn("Gagal mencatat audit log ke Google Sheets:", err);
        }
      }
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
        detail: `[Offline] Memperbarui data surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Perubahan Surat Masuk disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertSuratMasukToSupabase(surat);
      if (token) {
        try {
          await addAuditLog(token, spreadsheetId, {
            timestamp: new Date().toISOString(),
            userEmail: user?.email || 'Sistem',
            action: 'UBAH',
            category: 'SURAT_MASUK',
            detail: `Memperbarui data surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
          });
        } catch (err) {
          console.warn("Gagal memperbarui audit log di Google Sheets:", err);
        }
      }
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
        detail: `[Offline] Menghapus surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Surat Masuk dihapus dari penyimpanan perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await deleteSuratMasukFromSupabase(surat.noAgenda);
      if (token) {
        try {
          await addAuditLog(token, spreadsheetId, {
            timestamp: new Date().toISOString(),
            userEmail: user?.email || 'Sistem',
            action: 'HAPUS',
            category: 'SURAT_MASUK',
            detail: `Menghapus surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
          });
        } catch (err) {
          console.warn("Gagal mencatat audit log di Google Sheets:", err);
        }
      }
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
        detail: `[Offline] Menambahkan surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Surat Keluar tersimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertSuratKeluarToSupabase(suratWithCreator);
      if (token) {
        try {
          await addAuditLog(token, spreadsheetId, {
            timestamp: new Date().toISOString(),
            userEmail: user?.email || 'Sistem',
            action: 'TAMBAH',
            category: 'SURAT_KELUAR',
            detail: `Menambahkan surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
          });
        } catch (err) {
          console.warn("Gagal mencatat audit log ke Google Sheets:", err);
        }
      }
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
        detail: `[Offline] Memperbarui data surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Perubahan Surat Keluar disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await upsertSuratKeluarToSupabase(surat);
      if (token) {
        try {
          await addAuditLog(token, spreadsheetId, {
            timestamp: new Date().toISOString(),
            userEmail: user?.email || 'Sistem',
            action: 'UBAH',
            category: 'SURAT_KELUAR',
            detail: `Memperbarui data surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
          });
        } catch (err) {
          console.warn("Gagal memperbarui audit log di Google Sheets:", err);
        }
      }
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
        detail: `[Offline] Menghapus surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Surat Keluar dihapus dari penyimpanan perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await deleteSuratKeluarFromSupabase(surat.noAgenda);
      if (token) {
        try {
          await addAuditLog(token, spreadsheetId, {
            timestamp: new Date().toISOString(),
            userEmail: user?.email || 'Sistem',
            action: 'HAPUS',
            category: 'SURAT_KELUAR',
            detail: `Menghapus surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
          });
        } catch (err) {
          console.warn("Gagal mencatat audit log di Google Sheets:", err);
        }
      }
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

  // 5.7. CRUD operations for Mutasi Siswa (Student Transfers) - Offline-First & Google Sheets
  const handleAddMutasi = async (record: MutasiSiswaType) => {
    setIsDataLoading(true);
    const userEmail = user?.email || currentUserObj?.name || 'Petugas';
    const recordWithOfficer = { ...record, petugas: record.petugas || userEmail };
    const recordWithRow = { ...recordWithOfficer, rowNumber: recordWithOfficer.rowNumber || mutasi.length + 2 };
    const updatedMutasi = [recordWithRow, ...mutasi.filter(m => m.id !== record.id)];
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
    const canExecuteOnline = isOnline && (token || connectionMethod === 'apps_script');

    if (!canExecuteOnline) {
      setMutasi(updatedMutasi);
      await saveOfflineStore('mutasi_siswa', updatedMutasi, 'id');
      await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'create', payload: recordWithOfficer });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'TAMBAH',
        category: 'MUTASI_SISWA',
        detail: `[Offline] Mutasi ${record.tipe}: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Data mutasi disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await addMutasiSiswa(token || '', spreadsheetId, recordWithOfficer);
      if (token) {
        await addAuditLog(token, spreadsheetId, {
          timestamp: new Date().toISOString(),
          userEmail: userEmail,
          action: 'TAMBAH',
          category: 'MUTASI_SISWA',
          detail: `Mutasi ${record.tipe}: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
        });
      }
      await loadAllData();
      setSyncMessage('Data mutasi berhasil disimpan ke Google Sheets!');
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
    const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
    const canExecuteOnline = isOnline && (token || connectionMethod === 'apps_script');

    if (!canExecuteOnline) {
      setMutasi(updatedMutasi);
      await saveOfflineStore('mutasi_siswa', updatedMutasi, 'id');
      await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'update', payload: record });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'UBAH',
        category: 'MUTASI_SISWA',
        detail: `[Offline] Memperbarui mutasi: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Perubahan mutasi disimpan di perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      await updateMutasiSiswa(token || '', spreadsheetId, record);
      if (token) {
        await addAuditLog(token, spreadsheetId, {
          timestamp: new Date().toISOString(),
          userEmail: userEmail,
          action: 'UBAH',
          category: 'MUTASI_SISWA',
          detail: `Memperbarui mutasi: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
        });
      }
      await loadAllData();
      setSyncMessage('Perubahan mutasi berhasil diperbarui di Google Sheets!');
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
    const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
    const canExecuteOnline = isOnline && (token || connectionMethod === 'apps_script');

    if (!canExecuteOnline) {
      setMutasi(updatedMutasi);
      await saveOfflineStore('mutasi_siswa', updatedMutasi, 'id');
      await enqueueOfflineAction({ type: 'mutasi_siswa', action: 'delete', payload: record });

      const newLog: AuditLog = {
        timestamp: new Date().toISOString(),
        userEmail: userEmail,
        action: 'HAPUS',
        category: 'MUTASI_SISWA',
        detail: `[Offline] Menghapus riwayat mutasi: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
      };
      setAuditLogs([newLog, ...auditLogs]);
      setSyncMessage('Riwayat mutasi dihapus dari perangkat (Offline).');
      setTimeout(() => setSyncMessage(null), 3500);
      setIsDataLoading(false);
      return;
    }

    try {
      let rowNum = record.rowNumber;
      if (!rowNum) {
        const foundIdx = mutasi.findIndex(m => m.id === record.id);
        if (foundIdx !== -1) {
          rowNum = mutasi[foundIdx].rowNumber || (foundIdx + 2);
        }
      }

      if (rowNum) {
        await deleteMutasiSiswa(token || '', spreadsheetId, rowNum);
      }
      if (token) {
        await addAuditLog(token, spreadsheetId, {
          timestamp: new Date().toISOString(),
          userEmail: userEmail,
          action: 'HAPUS',
          category: 'MUTASI_SISWA',
          detail: `Menghapus riwayat mutasi: ${record.namaSiswa} (NISN: ${record.nisn || '-'})`,
        });
      }
      await loadAllData();
      setSyncMessage('Riwayat mutasi berhasil dihapus dari Google Sheets!');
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
      const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'apps_script';
      const withScopes = connectionMethod === 'sheets_api';
      const result = await googleSignIn(withScopes);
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

  const handleTestLoginConnection = async () => {
    setIsTestingConn(true);
    setTestConnResult(null);
    try {
      const res = await testAppsScriptConnection(loginAppsScriptUrl);
      if (res.success) {
        setTestConnResult({ success: true, message: `Sukses! Terhubung ke: "${res.title}"` });
      } else {
        setTestConnResult({ success: false, message: res.error || 'Gagal terhubung.' });
      }
    } catch (err: any) {
      setTestConnResult({ success: false, message: err.message || 'Gagal terhubung.' });
    } finally {
      setIsTestingConn(false);
    }
  };

  const handleSaveLoginSettings = () => {
    const trimmedUrl = loginAppsScriptUrl.trim();
    if (loginConnMethod === 'apps_script') {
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
    localStorage.setItem('edumaster_connection_method', loginConnMethod);
    localStorage.setItem('edumaster_apps_script_url', trimmedUrl);
    alert('Pengaturan koneksi berhasil disimpan!');
    setShowLoginSettings(false);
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
        <p className="text-sm font-semibold">Menginisialisasi sistem Database Sekolah...</p>
      </div>
    );
  }

  // LOGIN SCREEN (Premium Google Button)
  if (needsAuth) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex flex-col items-center justify-center p-6 text-white">
        <div className="max-w-md w-full bg-slate-900/40 border border-slate-800/80 rounded-3xl p-8 shadow-2xl backdrop-blur-md space-y-6 text-center relative overflow-hidden">
          {/* Subtle Advanced Connection Settings Trigger */}
          <button
            type="button"
            onClick={() => setShowLoginSettings(!showLoginSettings)}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:text-indigo-400 hover:bg-slate-800/60 transition-all cursor-pointer"
            title="Pengaturan Koneksi"
          >
            <Settings size={14} className={showLoginSettings ? 'text-indigo-400' : ''} />
          </button>

          <div className="space-y-2">
            <div className="inline-flex mb-4 overflow-hidden rounded-full shadow-2xl shadow-indigo-950/60 ring-4 ring-slate-800/50 cursor-pointer" title="Klik 2x untuk Masuk Android/Mobile">
              <img 
                src={logoIcon} 
                className="w-24 h-24 object-cover rounded-full animate-fade-in" 
                alt="X-Degan EDU Logo" 
                referrerPolicy="no-referrer"
                onDoubleClick={() => {
                  setShowAndroidLogin(prev => !prev);
                }}
              />
            </div>
            <h1 className="text-2xl font-black tracking-tight uppercase">X-Degan EDU</h1>
            <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
              Sistem Pengelolaan Database Sekolah Terpadu (Siswa & Guru)
            </p>
          </div>

          {showLoginSettings && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-left space-y-4">
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">Pilih Metode Database</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLoginConnMethod('apps_script')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                      loginConnMethod === 'apps_script'
                        ? 'border-indigo-500 bg-indigo-500/10 text-white'
                        : 'border-slate-800 bg-transparent text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    Apps Script
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoginConnMethod('sheets_api')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                      loginConnMethod === 'sheets_api'
                        ? 'border-indigo-500 bg-indigo-500/10 text-white'
                        : 'border-slate-800 bg-transparent text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    Direct Sheets API
                  </button>
                </div>
              </div>

              {loginConnMethod === 'apps_script' && (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">Google Apps Script Web App URL</label>
                    <input
                      type="text"
                      value={loginAppsScriptUrl}
                      onChange={(e) => setLoginAppsScriptUrl(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                      placeholder="https://script.google.com/macros/s/.../exec"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleTestLoginConnection}
                    disabled={isTestingConn}
                    className="w-full py-1.5 px-3 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-800 text-slate-300 rounded-xl text-[10px] font-extrabold tracking-wider uppercase transition-all cursor-pointer border border-slate-700/50 flex items-center justify-center gap-2"
                  >
                    {isTestingConn ? 'Menguji Koneksi...' : '🔍 Uji Hubungan Script'}
                  </button>

                  {testConnResult && (
                    <div className={`p-3 rounded-xl text-[11px] leading-relaxed border ${
                      testConnResult.success 
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' 
                        : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                    }`}>
                      <div className="font-extrabold uppercase text-[9px] tracking-wider mb-1">
                        {testConnResult.success ? '✓ Koneksi Sukses' : '✗ Koneksi Gagal'}
                      </div>
                      <span className="whitespace-pre-line">{testConnResult.message}</span>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={handleSaveLoginSettings}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Simpan & Pasang Koneksi
              </button>
            </div>
          )}

          {/* Android Mobile / Direct Login Section */}
          {showAndroidLogin && (
            <div className="bg-slate-950/45 border border-indigo-500/20 p-5 rounded-3xl text-left space-y-4 shadow-xl animate-fade-in">
              <h3 className="text-xs font-black uppercase text-indigo-300 tracking-wider flex items-center gap-1.5">
                <span>📱</span> Masuk Aplikasi Android / Mobile
              </h3>
              <p className="text-[10px] text-slate-400 leading-normal">
                Gunakan masuk cepat dengan email terdaftar Anda tanpa perlu membuka browser luar (mencegah error Google Sign-in di Android).
              </p>

              <div className="space-y-3">
                <div>
                  <label className="block text-[9px] font-bold uppercase text-slate-400 mb-1">
                    Pilih Email Anda
                  </label>
                  {isFetchingAllowedUsers ? (
                    <div className="text-xs text-indigo-400 py-1.5 flex items-center gap-1.5">
                      Memuat daftar pengguna...
                    </div>
                  ) : allowedUsers.length > 0 ? (
                    <select
                      value={mobileEmail}
                      onChange={(e) => setMobileEmail(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs font-medium text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                    >
                      <option value="">-- Pilih Email Terdaftar --</option>
                      {allowedUsers.map((u) => (
                        <option key={u.id} value={u.email}>
                          {u.name} ({u.email}) - {u.role}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="text-[10px] text-amber-400">
                      Tidak dapat memuat daftar otomatis secara offline. Gunakan input manual di bawah.
                    </div>
                  )}
                </div>

                <div className="relative flex items-center justify-center my-2">
                  <span className="absolute bg-slate-950 px-2 text-[9px] text-slate-500 font-extrabold uppercase">atau</span>
                  <div className="w-full border-t border-slate-800" />
                </div>

                <div>
                  <label className="block text-[9px] font-bold uppercase text-slate-400 mb-1">
                    Ketik Email Manual
                  </label>
                  <input
                    type="email"
                    value={mobileEmail}
                    placeholder="nama@guru.sd.belajar.id"
                    onChange={(e) => setMobileEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs font-mono text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleAndroidDirectLogin(mobileEmail)}
                  className="w-full py-2.5 px-4 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-lg shadow-indigo-950/40 text-center flex items-center justify-center gap-2"
                >
                  <span>🔑</span> Masuk Sekarang (Masuk Cepat)
                </button>
              </div>
            </div>
          )}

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

          {loginError && (
            <div className="bg-rose-950/40 border border-rose-800/60 p-4 rounded-2xl text-left space-y-3">
              <div className="flex items-start gap-2.5">
                <span className="text-rose-400 mt-0.5 shrink-0 text-sm">⚠️</span>
                <div className="w-full">
                  <h4 className="font-bold text-rose-300 text-xs">Kesalahan Masuk (Login Error)</h4>
                  <div className="text-[11px] text-rose-200 mt-1 leading-relaxed space-y-3">
                    {loginError === 'unauthorized-domain' ? (
                      <div className="space-y-3">
                        <span>Domain ini belum terdaftar di daftar <strong>Authorized Domains</strong> di konsol Firebase Anda.</span>
                        <div className="bg-slate-950/60 p-2.5 rounded-xl font-mono text-[9px] text-slate-300 border border-slate-800/80 space-y-1.5 leading-normal">
                          <p className="font-bold text-indigo-400 uppercase tracking-wide text-[8px]">📋 Cara Mengatasi:</p>
                          <p>1. Buka <strong>Firebase Console</strong> di browser Anda.</p>
                          <p>2. Pilih Project: <strong className="text-indigo-300">device-streaming-622fe2e9</strong></p>
                          <p>3. Masuk ke <strong>Build &gt; Authentication &gt; Settings &gt; Authorized domains</strong>.</p>
                          <p>4. Tambahkan domain berikut:</p>
                          <div className="bg-slate-900 px-2 py-1.5 rounded border border-slate-800 font-bold select-all text-indigo-200 whitespace-pre-wrap break-all leading-normal">
                            {"ais-dev-qvffhtnw52xc6mwpiu254u-309076528051.asia-southeast1.run.app\nais-pre-qvffhtnw52xc6mwpiu254u-309076528051.asia-southeast1.run.app"}
                          </div>
                        </div>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => handleBypassLogin('ahmadrohman66@guru.sd.belajar.id', 'Ahmad Fawzan Rohman', 'Superadmin')}
                            className="w-full py-2 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-lg shadow-amber-950/40 text-center"
                          >
                            Masuk Alternatif (Bypass) &rarr;
                          </button>
                        </div>
                      </div>
                    ) : loginError === 'not-allowed' ? (
                      <div className="space-y-2">
                        <p className="font-extrabold text-amber-400 tracking-wider text-[10px] uppercase">AKSES DITOLAK (ACCESS DENIED)</p>
                        <p className="text-slate-100 font-medium text-xs leading-relaxed">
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
            className="text-[11px] text-slate-500 font-bold mt-4 tracking-wider hover:text-indigo-400 transition-colors cursor-pointer select-none"
            title="Masuk Alternatif (Bypass)"
          >
            Ahmad Fawzan Rohman © 2024
          </div>
        </div>
        <OfflineStatusBanner />
      </div>
    );
  }

  // MAIN APPLICATION LAYOUT
  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col md:flex-row font-sans text-slate-900" id="app-container">
      {/* A. MOBILE HEADER (Visible only on mobile/tablet) */}
      <header className="md:hidden h-16 bg-white border-b border-slate-200 text-slate-800 flex items-center justify-between px-4 sticky top-0 z-30 shadow-sm print:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 -ml-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Toggle mobile menu"
            id="mobile-menu-toggle"
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
          
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center shadow-md shrink-0 ring-1 ring-slate-200">
              <img src={logoIcon} className="w-full h-full object-cover rounded-full" alt="EM" referrerPolicy="no-referrer" />
            </div>
            <span className="font-extrabold text-sm tracking-tight uppercase text-slate-800">X-Degan EDU</span>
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
            className={`p-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors flex items-center gap-1.5 ${
              isDataLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer active:scale-95'
            }`}
            title="Ambil Data Terbaru dari Spreadsheet (Sync Manual)"
          >
            <RefreshCw className={`w-4 h-4 ${isDataLoading ? 'animate-spin text-blue-600' : ''}`} />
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
          <div className="relative flex-1 flex flex-col max-w-xs w-full bg-white text-slate-600 h-full p-6 shadow-2xl border-r border-slate-200/80 overflow-y-auto">
            <div className="flex items-center justify-between pb-6 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center shadow-md shrink-0 ring-1 ring-slate-200/50">
                  <img src={logoIcon} className="w-full h-full object-cover rounded-full" alt="EM" referrerPolicy="no-referrer" />
                </div>
                <div>
                  <h1 className="text-slate-800 font-bold text-sm tracking-tight leading-none uppercase">X-Degan EDU</h1>
                  <span className="text-[9px] text-slate-400 font-bold block mt-1 tracking-wider uppercase">Database Sekolah</span>
                </div>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="mt-6 flex-1 space-y-1.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Navigasi Utama</div>
              
              {isTabVisible('dashboard') && (
                <button
                  onClick={() => {
                    setActiveTab('dashboard');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                    activeTab === 'dashboard'
                      ? 'bg-blue-50 text-blue-600 font-semibold shadow-md shadow-blue-50/10'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  Dashboard & Statistik
                </button>
              )}
              
              {isTabVisible('siswa') && (
                <button
                  onClick={() => {
                    setActiveTab('siswa');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                    activeTab === 'siswa'
                      ? 'bg-blue-50 text-blue-600 font-semibold shadow-md shadow-blue-50/10'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <GraduationCap className="w-4 h-4 shrink-0" />
                  Master Data Siswa
                  <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'siswa' ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                    {siswa.length}
                  </span>
                </button>
              )}

              {isTabVisible('mutasi') && (
                <button
                  onClick={() => {
                    setActiveTab('mutasi');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                    activeTab === 'mutasi'
                      ? 'bg-blue-50 text-blue-600 font-semibold shadow-md shadow-blue-50/10'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <ArrowLeftRight className="w-4 h-4 shrink-0" />
                  Mutasi Masuk &amp; Keluar
                  <span className="ml-auto px-1.5 py-0.5 text-[9px] font-bold bg-indigo-50 text-indigo-600 rounded-full">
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
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                    activeTab === 'guru'
                      ? 'bg-blue-50 text-blue-600 font-semibold shadow-md shadow-blue-50/10'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  Daftar Guru / Pendidik
                  <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'guru' ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                    {guru.length}
                  </span>
                </button>
              )}

              {isTabVisible('tabungan') && (
                <button
                  onClick={() => {
                    setActiveTab('tabungan');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                    activeTab === 'tabungan'
                      ? 'bg-blue-50 text-blue-600 font-semibold shadow-md shadow-blue-50/10'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <PiggyBank className="w-4 h-4 shrink-0" />
                  Tabungan Siswa Kreatif
                  <span className="ml-auto px-1.5 py-0.5 text-[9px] font-bold bg-emerald-50 text-emerald-600 rounded-full">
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
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                    activeTab === 'absensi'
                      ? 'bg-blue-50 text-blue-600 font-semibold shadow-md shadow-blue-50/10'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <ClipboardList className="w-4 h-4 shrink-0" />
                  Rekap Absensi X-Degan QR
                  <span className="ml-auto px-1.5 py-0.5 text-[9px] font-bold bg-indigo-50 text-indigo-600 rounded-full">
                    LIVE
                  </span>
                </button>
              )}

              {(isTabVisible('surat_masuk') || isTabVisible('surat_keluar')) && (
                <div className="pt-4 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Agenda Surat</div>
              )}

              {isTabVisible('surat_masuk') && (
                <button
                  onClick={() => {
                    setActiveTab('surat_masuk');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                    activeTab === 'surat_masuk'
                      ? 'bg-blue-50 text-blue-600 font-semibold shadow-md shadow-blue-50/10'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  Agenda Surat Masuk
                  <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'surat_masuk' ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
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
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                    activeTab === 'surat_keluar'
                      ? 'bg-blue-50 text-blue-600 font-semibold shadow-md shadow-blue-50/10'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Send className="w-4 h-4 shrink-0" />
                  Agenda Surat Keluar
                  <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'surat_keluar' ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                    {suratKeluar.length}
                  </span>
                </button>
              )}

              {isSuperadmin && (
                <button
                  onClick={() => {
                    setActiveTab('settings');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left ${
                    activeTab === 'settings'
                      ? 'bg-blue-50 text-blue-600 font-semibold shadow-md shadow-blue-50/10'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Settings className="w-4 h-4 shrink-0 text-slate-400" />
                  Pengaturan X-Degan EDU
                </button>
              )}

              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  handleLogout();
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-bold transition-all text-left text-rose-600 hover:bg-rose-50 hover:text-rose-700 mt-2"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                Keluar dari Sistem
              </button>

              <div className="pt-6 border-t border-slate-100 mt-6"></div>
            </nav>

            <div className="pt-6 border-t border-slate-100 text-[10px] text-slate-400 font-bold">
              &copy; X-Degan EDU Terintegrasi
            </div>
          </div>
        </div>
      )}

      {/* C. DESKTOP PERMANENT SIDEBAR */}
      <aside className="w-64 bg-white flex flex-col border-r border-slate-200/80 shadow-lg shadow-slate-100/40 shrink-0 hidden md:flex h-screen sticky top-0 text-slate-600 print:hidden" id="desktop-sidebar">
        {/* Brand Header */}
        <div className="p-6 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center shadow-md shrink-0 ring-1 ring-slate-200/50">
              <img src={logoIcon} className="w-full h-full object-cover rounded-full" alt="EM" referrerPolicy="no-referrer" />
            </div>
            <div>
              <h1 className="text-slate-800 font-bold text-sm tracking-tight leading-none uppercase">X-Degan EDU</h1>
              <span className="text-[9px] text-slate-400 font-bold block mt-1 tracking-wider uppercase">Database Sekolah</span>
            </div>
          </div>
        </div>

        {/* Navigation Menus */}
        <nav className="flex-1 py-6 space-y-1.5 overflow-y-auto">
          <div className="px-6 mb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Navigasi Utama</div>
          
          {isTabVisible('dashboard') && (
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
                activeTab === 'dashboard'
                  ? 'bg-blue-50 text-blue-600 border-blue-600 font-semibold'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border-transparent'
              }`}
            >
              <LayoutDashboard className="w-4.5 h-4.5 shrink-0" />
              Dashboard & Statistik
            </button>
          )}

          {isTabVisible('siswa') && (
            <button
              onClick={() => setActiveTab('siswa')}
              className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
                activeTab === 'siswa'
                  ? 'bg-blue-50 text-blue-600 border-blue-600 font-semibold'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border-transparent'
              }`}
            >
              <GraduationCap className="w-4.5 h-4.5 shrink-0" />
              Master Data Siswa
              <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'siswa' ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                {siswa.length}
              </span>
            </button>
          )}

          {isTabVisible('mutasi') && (
            <button
              onClick={() => setActiveTab('mutasi')}
              className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
                activeTab === 'mutasi'
                  ? 'bg-blue-50 text-blue-600 border-blue-600 font-semibold'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border-transparent'
              }`}
            >
              <ArrowLeftRight className="w-4.5 h-4.5 shrink-0" />
              Mutasi Masuk &amp; Keluar
              <span className="ml-auto px-1.5 py-0.5 text-[9px] font-bold bg-indigo-50 text-indigo-600 rounded-full">
                PINDAH
              </span>
            </button>
          )}

          {isTabVisible('guru') && (
            <button
              onClick={() => setActiveTab('guru')}
              className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
                activeTab === 'guru'
                  ? 'bg-blue-50 text-blue-600 border-blue-600 font-semibold'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border-transparent'
              }`}
            >
              <Users className="w-4.5 h-4.5 shrink-0" />
              Daftar Guru / Pendidik
              <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'guru' ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                {guru.length}
              </span>
            </button>
          )}

          {isTabVisible('tabungan') && (
            <button
              onClick={() => setActiveTab('tabungan')}
              className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
                activeTab === 'tabungan'
                  ? 'bg-blue-50 text-blue-600 border-blue-600 font-semibold'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border-transparent'
              }`}
            >
              <PiggyBank className="w-4.5 h-4.5 shrink-0" />
              Tabungan Siswa Kreatif
              <span className="ml-auto px-1.5 py-0.5 text-[9px] font-bold bg-emerald-50 text-emerald-600 rounded-full">
                KIDS
              </span>
            </button>
          )}

          {isTabVisible('absensi') && (
            <button
              onClick={() => setActiveTab('absensi')}
              className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
                activeTab === 'absensi'
                  ? 'bg-blue-50 text-blue-600 border-blue-600 font-semibold'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border-transparent'
              }`}
            >
              <ClipboardList className="w-4.5 h-4.5 shrink-0" />
              Rekap Absensi X-Degan QR
              <span className="ml-auto px-1.5 py-0.5 text-[9px] font-bold bg-indigo-50 text-indigo-600 rounded-full">
                LIVE
              </span>
            </button>
          )}

          {(isTabVisible('surat_masuk') || isTabVisible('surat_keluar')) && (
            <div className="px-6 pt-4 mb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Agenda Persuratan</div>
          )}

          {isTabVisible('surat_masuk') && (
            <button
              onClick={() => setActiveTab('surat_masuk')}
              className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
                activeTab === 'surat_masuk'
                  ? 'bg-blue-50 text-blue-600 border-blue-600 font-semibold'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border-transparent'
              }`}
            >
              <Mail className="w-4.5 h-4.5 shrink-0" />
              Agenda Surat Masuk
              <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'surat_masuk' ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                {suratMasuk.length}
              </span>
            </button>
          )}

          {isTabVisible('surat_keluar') && (
            <button
              onClick={() => setActiveTab('surat_keluar')}
              className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
                activeTab === 'surat_keluar'
                  ? 'bg-blue-50 text-blue-600 border-blue-600 font-semibold'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border-transparent'
              }`}
            >
              <Send className="w-4.5 h-4.5 shrink-0" />
              Agenda Surat Keluar
              <span className={`ml-auto px-1.5 py-0.5 text-[9px] font-bold rounded-full ${activeTab === 'surat_keluar' ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                {suratKeluar.length}
              </span>
            </button>
          )}

          {isSuperadmin && (
            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center gap-3 px-6 py-3 text-xs font-bold transition-all text-left border-l-4 ${
                activeTab === 'settings'
                  ? 'bg-blue-50 text-blue-600 border-blue-600 font-semibold'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border-transparent'
              }`}
            >
              <Settings className="w-4.5 h-4.5 shrink-0" />
              Pengaturan X-Degan EDU
            </button>
          )}

        </nav>

        {/* Workspace details */}
        <div className="p-6 border-t border-slate-100 space-y-4">
          <div className="text-[10px] text-slate-500 space-y-1">
            <div className="font-bold uppercase tracking-wider text-[9px] text-slate-400">Sistem Keamanan Aktif</div>
            {user?.name && <div className="text-slate-600 font-semibold uppercase">{user.name}</div>}
            <div className="text-slate-400">v5.2.1 2026</div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold transition-all text-left rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-700 shadow-sm"
          >
            <LogOut className="w-4.5 h-4.5 shrink-0" />
            Keluar dari Sistem
          </button>
        </div>
      </aside>

      {/* D. MAIN PANEL VIEWPORT CONTAINER */}
      <div className="flex-1 flex flex-col min-h-0 h-screen overflow-y-auto" id="main-viewport-container">
        {/* Offline and Sync notification status banner */}
        <OfflineStatusBanner 
          token={token} 
          spreadsheetId={spreadsheetId} 
          onSyncRequested={loadAllData} 
          onSyncComplete={loadAllData} 
        />
        
        {/* Top Header Row (Desktop Layout) */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0 sticky top-0 z-20 print:hidden shadow-xs">
          {/* Breadcrumb / Viewport Title */}
          <div className="flex items-center gap-4">
            <h2 className="text-base font-bold text-slate-800 tracking-tight leading-none mt-1">
              {activeTab === 'dashboard' && 'Statistik & Visualisasi Sekolah'}
              {activeTab === 'siswa' && 'Manajemen Master Data Siswa'}
              {activeTab === 'guru' && 'Manajemen Pendidik & Guru'}
              {activeTab === 'tabungan' && 'Tabungan Siswa Kreatif'}
              {activeTab === 'absensi' && 'Rekap Kehadiran X-Degan Qr'}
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
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50/80 hover:bg-blue-100 text-blue-700 font-bold text-xs shadow-xs transition-all ${
                isDataLoading ? 'cursor-not-allowed opacity-50' : 'cursor-pointer active:scale-95'
              }`}
              title="Ambil / Sinkronkan data terbaru dari Google Spreadsheet"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isDataLoading ? 'animate-spin text-blue-600' : ''}`} />
              <span className="hidden sm:inline">
                {isDataLoading ? 'Menyinkronkan...' : 'Sync Manual'}
              </span>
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
                <div className="p-4 bg-rose-50 text-rose-800 border border-rose-150 rounded-2xl text-xs shadow-xs space-y-4">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <span className="font-extrabold text-sm block text-rose-950">Gagal Sinkronisasi Google Sheets</span>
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
                      <button
                        onClick={() => {
                          setShowErrorSettings(!showErrorSettings);
                          setErrorAppsScriptUrl(localStorage.getItem('edumaster_apps_script_url') || 'https://script.google.com/macros/s/AKfycbwP_4dDz5QaliTA_8iMikaxhRNOy3q0dJ_xy2x7Fkp7lZUW09ZJjklxIznEQRBeLfDh/exec');
                        }}
                        className="py-2 px-3.5 bg-white border border-rose-200 hover:bg-rose-100 text-rose-800 rounded-xl font-bold text-xs transition-all cursor-pointer"
                      >
                        {showErrorSettings ? 'Tutup Solusi Cepat' : '🛠️ Opsi Perbaikan Cepat'}
                      </button>
                    </div>
                  </div>

                  {/* Quick Fix Options Panel */}
                  {showErrorSettings && (
                    <div className="p-4 bg-white/75 border border-rose-100 rounded-xl space-y-4 text-slate-800">
                      <span className="font-extrabold text-xs text-slate-900 block uppercase tracking-wider">Solusi Mandiri & Perbaikan Koneksi:</span>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl space-y-2">
                          <span className="font-bold text-indigo-950 text-xs block">Opsi A: Bypass Apps Script (Rekomendasi Utama)</span>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Jika Apps Script Anda bermasalah karena konfigurasi Google, Anda bisa langsung beralih ke mode <strong>Direct Sheets API</strong> yang menggunakan OAuth Google langsung dari browser.
                          </p>
                          <button
                            onClick={async () => {
                              localStorage.setItem('edumaster_connection_method', 'sheets_api');
                              setShowErrorSettings(false);
                              await loadAllData();
                            }}
                            className="w-full mt-1 py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-[10px] transition-all cursor-pointer shadow-xs"
                          >
                            Beralih ke Direct Sheets API (OAuth) & Sinkronkan
                          </button>
                        </div>

                        <div className="p-3 bg-emerald-50/50 border border-emerald-100 rounded-xl space-y-2">
                          <span className="font-bold text-emerald-950 text-xs block">Opsi B: Reset ke URL Apps Script Default</span>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Kembalikan konfigurasi Web App Apps Script ke URL default bawaan aplikasi yang sudah teruji aman.
                          </p>
                          <button
                            onClick={async () => {
                              const defaultUrl = 'https://script.google.com/macros/s/AKfycbwP_4dDz5QaliTA_8iMikaxhRNOy3q0dJ_xy2x7Fkp7lZUW09ZJjklxIznEQRBeLfDh/exec';
                              localStorage.setItem('edumaster_connection_method', 'apps_script');
                              localStorage.setItem('edumaster_apps_script_url', defaultUrl);
                              setErrorAppsScriptUrl(defaultUrl);
                              alert('URL berhasil di-reset ke default. Memulai sinkronisasi ulang...');
                              await loadAllData();
                            }}
                            className="w-full mt-1 py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[10px] transition-all cursor-pointer shadow-xs"
                          >
                            Reset ke URL Default & Sinkronkan
                          </button>
                        </div>
                      </div>

                      {/* Inline URL editor */}
                      <div className="pt-2 border-t border-rose-100/60 space-y-2">
                        <label className="block text-[10px] font-black uppercase text-slate-500">Edit URL Apps Script Aktif Saat Ini:</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={errorAppsScriptUrl}
                            onChange={(e) => setErrorAppsScriptUrl(e.target.value)}
                            className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                            placeholder="https://script.google.com/macros/s/.../exec"
                          />
                          <button
                            onClick={async () => {
                              const trimmed = errorAppsScriptUrl.trim();
                              if (!trimmed) {
                                alert('URL tidak boleh kosong.');
                                return;
                              }
                              if (!trimmed.startsWith('https://script.google.com/')) {
                                alert('Format URL tidak valid. Harus dimulai dengan https://script.google.com/');
                                return;
                              }
                              localStorage.setItem('edumaster_connection_method', 'apps_script');
                              localStorage.setItem('edumaster_apps_script_url', trimmed);
                              alert('Pengaturan koneksi berhasil disimpan! Memulai sinkronisasi ulang...');
                              await loadAllData();
                            }}
                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                          >
                            Simpan & Hubungkan
                          </button>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          Pastikan URL yang disalin berakhiran dengan <code className="bg-slate-100 font-mono text-[9px] px-1 py-0.5 rounded text-slate-600">/exec</code>.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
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
                    suratMasuk={suratMasuk}
                    suratKeluar={suratKeluar}
                    auditLogs={auditLogs}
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
                    onClearAuditLogs={isSuperadmin ? handleClearAuditLogs : undefined}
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
                    onMutasiKeluar={(student) => {
                      setMutasiTargetStudent(student);
                      setActiveTab('mutasi');
                    }}
                    isLoading={isDataLoading}
                    currentUserRole={currentUserRole}
                    accessToken={token}
                    spreadsheetId={spreadsheetId}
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
                    spreadsheetId={spreadsheetId}
                    onAddAuditLog={(action, detail) => {
                      if (token) {
                        addAuditLog(token, spreadsheetId, {
                          timestamp: new Date().toISOString(),
                          userEmail: user?.email || 'Petugas',
                          action: action as any,
                          category: 'SISWA',
                          detail,
                        }).catch((e) => console.warn('Audit log mutasi error:', e));
                      }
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
                    isLoading={isDataLoading}
                    currentUserRole={currentUserRole}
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
                    spreadsheetId={spreadsheetId}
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
                    onRefreshUsers={loadUsersFromFirestore}
                    currentUserEmail={user?.email || null}
                    isDataLoading={isDataLoading}
                    accessToken={token}
                    siswa={siswa}
                    guru={guru}
                    suratMasuk={suratMasuk}
                    suratKeluar={suratKeluar}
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
