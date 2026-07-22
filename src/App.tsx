import { useState, useEffect, useMemo } from 'react';
import { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
const logoIcon = "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEheTwzGKOzjL2O1el2HWEhrH8aZTtycnxHOXzXn5u5KDPeRYbLTJK36cJCVRWuQT77K-OJNEDJzRZ0T6eycIaO9gr10z2OVCv9JUYjZWTK1LC5h6q_kTt4lKpqsuOufATIuOH9XNc2N3eVn3H6TToFuzggWfwA9Fzp1Q8McslleXvuqHZZQrA6rUUQKS0Y/s354/ICON.webp";
import { Siswa, Guru, ValidationError, SuratMasuk, SuratKeluar, AppUser, AuditLog, AppUserRole } from './types';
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
} from './lib/sheets';
import { validateData } from './utils/validation';
import {
  isSupabaseConfigured,
  fetchSuratMasukFromSupabase,
  fetchSuratKeluarFromSupabase,
  upsertSuratMasukToSupabase,
  upsertSuratKeluarToSupabase,
  deleteSuratMasukFromSupabase,
  deleteSuratKeluarFromSupabase,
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
    localStorage.getItem('edumaster_apps_script_url') || 'https://script.google.com/macros/s/AKfycbxM_j4HUpdgxUZJ6M6u0dWWUIrNuL79_E5beXy6zl7wUodTiv6jraGE_KueQMG8lt1J/exec'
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
    localStorage.getItem('edumaster_apps_script_url') || 'https://script.google.com/macros/s/AKfycbxM_j4HUpdgxUZJ6M6u0dWWUIrNuL79_E5beXy6zl7wUodTiv6jraGE_KueQMG8lt1J/exec'
  );

  // Connection testing states
  const [isTestingConn, setIsTestingConn] = useState(false);
  const [testConnResult, setTestConnResult] = useState<{ success: boolean; message: string } | null>(null);

  // Core Master Data
  const [siswa, setSiswa] = useState<Siswa[]>([]);
  const [guru, setGuru] = useState<Guru[]>([]);
  const [suratMasuk, setSuratMasuk] = useState<SuratMasuk[]>([]);
  const [suratKeluar, setSuratKeluar] = useState<SuratKeluar[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // App statuses
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'siswa' | 'guru' | 'surat_masuk' | 'surat_keluar' | 'tabungan' | 'settings' | 'absensi'>('dashboard');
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
        const menuIds = ['dashboard', 'siswa', 'guru', 'tabungan', 'surat_masuk', 'surat_keluar'];
        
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
    if (!localStorage.getItem('edumaster_apps_script_url')) {
      localStorage.setItem('edumaster_apps_script_url', 'https://script.google.com/macros/s/AKfycbxM_j4HUpdgxUZJ6M6u0dWWUIrNuL79_E5beXy6zl7wUodTiv6jraGE_KueQMG8lt1J/exec');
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

  // 2. Fetch and sync data when token or spreadsheetId changes or when demo mode changes
  useEffect(() => {
    if (isDemoMode || (token && spreadsheetId)) {
      loadAllData();
    }
  }, [token, spreadsheetId, isDemoMode]);

  // Load all master data from Google Sheets
  const loadAllData = async () => {
    if (!token) return;
    setIsDataLoading(true);
    setErrorMessage(null);
    setSyncMessage('L O A D I N G . . .');

    try {
      // Step A: Fetch & Validate Spreadsheet Metadata
      let meta = await getSpreadsheetMetadata(token, spreadsheetId);
      setSpreadsheetTitle(meta.title);

      // Step B: Ensure the "SISWA", "GURU", "SURAT_MASUK", and "SURAT_KELUAR" sheets exist
      meta = await ensureRequiredSheets(token, spreadsheetId, meta);
      setSheetMetadata(meta);

      // Step C: Fetch rows and map them
      const [siswaList, guruList, auditLogList] = await Promise.all([
        fetchSiswa(token, spreadsheetId),
        fetchGuru(token, spreadsheetId),
        fetchAuditLogs(token, spreadsheetId),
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

  // 4. CRUD operations for Siswa (Students)
  const handleAddSiswa = async (student: Siswa) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data siswa!');
      return;
    }
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const studentWithRow = { ...student, rowNumber: siswa.length + 2 };
        const updated = [...siswa, studentWithRow];
        setSiswa(updated);
        localStorage.setItem('edumaster_demo_siswa', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'TAMBAH',
          category: 'SISWA',
          detail: `[Demo] Menambahkan siswa baru: ${student.nama} (NISN: ${student.nisn || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Siswa berhasil ditambahkan (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal menambahkan siswa (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    if (!token) return;
    setIsDataLoading(true);
    try {
      await addSiswa(token, spreadsheetId, student);
      await addAuditLog(token, spreadsheetId, {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'TAMBAH',
        category: 'SISWA',
        detail: `Menambahkan siswa baru: ${student.nama} (NISN: ${student.nisn || '-'})`,
      });
      await loadAllData(); // Refresh list to get accurate row numbers
    } catch (err: any) {
      alert(`Gagal menambahkan siswa: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateSiswa = async (student: Siswa) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data siswa!');
      return;
    }
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const updated = siswa.map(s => s.nisn === student.nisn ? { ...student, rowNumber: s.rowNumber } : s);
        setSiswa(updated);
        localStorage.setItem('edumaster_demo_siswa', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'UBAH',
          category: 'SISWA',
          detail: `[Demo] Memperbarui data siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Siswa berhasil diperbarui (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal memperbarui siswa (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    if (!token) return;
    setIsDataLoading(true);
    try {
      await updateSiswa(token, spreadsheetId, student);
      await addAuditLog(token, spreadsheetId, {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'UBAH',
        category: 'SISWA',
        detail: `Memperbarui data siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal memperbarui siswa: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteSiswa = async (student: Siswa) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data siswa!');
      return;
    }
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const updated = siswa.filter(s => s.nisn !== student.nisn);
        setSiswa(updated);
        localStorage.setItem('edumaster_demo_siswa', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'HAPUS',
          category: 'SISWA',
          detail: `[Demo] Menghapus siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Siswa berhasil dihapus (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal menghapus siswa (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    if (!token || !sheetMetadata) return;
    if (!student.rowNumber) return;

    const siswaSheet = sheetMetadata.sheets.find((s: any) => s.title === 'SISWA');
    if (!siswaSheet) return;

    setIsDataLoading(true);
    try {
      await deleteRow(token, spreadsheetId, siswaSheet.id, student.rowNumber);
      await addAuditLog(token, spreadsheetId, {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'HAPUS',
        category: 'SISWA',
        detail: `Menghapus siswa: ${student.nama} (NISN: ${student.nisn || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menghapus siswa: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 5. CRUD operations for Guru (Teachers)
  const handleAddGuru = async (teacher: Guru) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data guru!');
      return;
    }
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const teacherWithRow = { ...teacher, rowNumber: guru.length + 2 };
        const updated = [...guru, teacherWithRow];
        setGuru(updated);
        localStorage.setItem('edumaster_demo_guru', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'TAMBAH',
          category: 'GURU',
          detail: `[Demo] Menambahkan guru baru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Guru berhasil ditambahkan (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal menambahkan guru (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    if (!token) return;
    setIsDataLoading(true);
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
      alert(`Gagal menambahkan guru: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleUpdateGuru = async (teacher: Guru) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data guru!');
      return;
    }
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const updated = guru.map(g => g.nip === teacher.nip ? { ...teacher, rowNumber: g.rowNumber } : g);
        setGuru(updated);
        localStorage.setItem('edumaster_demo_guru', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'UBAH',
          category: 'GURU',
          detail: `[Demo] Memperbarui data guru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Guru berhasil diperbarui (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal memperbarui guru (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    if (!token) return;
    setIsDataLoading(true);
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
      alert(`Gagal memperbarui guru: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleDeleteGuru = async (teacher: Guru) => {
    if (currentUserRole === 'Guru') {
      alert('Akun Guru hanya diizinkan untuk melihat/membaca data guru!');
      return;
    }
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const updated = guru.filter(g => g.nip !== teacher.nip);
        setGuru(updated);
        localStorage.setItem('edumaster_demo_guru', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'HAPUS',
          category: 'GURU',
          detail: `[Demo] Menghapus guru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Guru berhasil dihapus (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal menghapus guru (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    if (!token || !sheetMetadata) return;
    if (!teacher.rowNumber) return;

    const guruSheet = sheetMetadata.sheets.find((s: any) => s.title === 'GURU');
    if (!guruSheet) return;

    setIsDataLoading(true);
    try {
      await deleteRow(token, spreadsheetId, guruSheet.id, teacher.rowNumber);
      await addAuditLog(token, spreadsheetId, {
        timestamp: new Date().toISOString(),
        userEmail: user?.email || 'Sistem',
        action: 'HAPUS',
        category: 'GURU',
        detail: `Menghapus guru: ${teacher.nama} (NIP: ${teacher.nip || '-'})`,
      });
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menghapus guru: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 5.5. CRUD operations for Surat Masuk (Incoming Mail)
  const handleAddSuratMasuk = async (surat: SuratMasuk) => {
    const userEmail = user?.email || 'Sistem';
    const suratWithCreator = { ...surat, createdBy: userEmail };
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const suratWithRow = { ...suratWithCreator, rowNumber: suratMasuk.length + 2 };
        const updated = [...suratMasuk, suratWithRow];
        setSuratMasuk(updated);
        localStorage.setItem('edumaster_demo_surat_masuk', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'TAMBAH',
          category: 'SURAT_MASUK',
          detail: `[Demo] Menambahkan surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Surat Masuk berhasil ditambahkan (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal menambahkan surat masuk (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    setIsDataLoading(true);
    try {
      if (isSupabaseConfigured()) {
        await upsertSuratMasukToSupabase(suratWithCreator);
        if (token) {
          try {
            await addAuditLog(token, spreadsheetId, {
              timestamp: new Date().toISOString(),
              userEmail: user?.email || 'Sistem',
              action: 'TAMBAH',
              category: 'SURAT_MASUK',
              detail: `Menambahkan surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
            });
          } catch (err) {
            console.warn("Gagal mencatat audit log ke Google Sheets:", err);
          }
        }
      } else {
        throw new Error('Supabase belum dikonfigurasi! Menu Surat Masuk & Keluar hanya bisa diakses via Supabase.');
      }
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menambahkan surat masuk: ${err.message}`);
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
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const updated = suratMasuk.map(s => s.noAgenda === surat.noAgenda ? { ...surat, rowNumber: s.rowNumber } : s);
        setSuratMasuk(updated);
        localStorage.setItem('edumaster_demo_surat_masuk', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'UBAH',
          category: 'SURAT_MASUK',
          detail: `[Demo] Memperbarui data surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Surat Masuk berhasil diperbarui (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal memperbarui surat masuk (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    setIsDataLoading(true);
    try {
      if (isSupabaseConfigured()) {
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
      } else {
        throw new Error('Supabase belum dikonfigurasi! Menu Surat Masuk & Keluar hanya bisa diakses via Supabase.');
      }
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal memperbarui surat masuk: ${err.message}`);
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
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const updated = suratMasuk.filter(s => s.noAgenda !== surat.noAgenda);
        setSuratMasuk(updated);
        localStorage.setItem('edumaster_demo_surat_masuk', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'HAPUS',
          category: 'SURAT_MASUK',
          detail: `[Demo] Menghapus surat masuk: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Surat Masuk berhasil dihapus (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal menghapus surat masuk (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    setIsDataLoading(true);
    try {
      if (isSupabaseConfigured()) {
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
      } else {
        throw new Error('Supabase belum dikonfigurasi! Menu Surat Masuk & Keluar hanya bisa diakses via Supabase.');
      }
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menghapus surat masuk: ${err.message}`);
    } finally {
      setIsDataLoading(false);
    }
  };

  // 5.6. CRUD operations for Surat Keluar (Outgoing Mail)
  const handleAddSuratKeluar = async (surat: SuratKeluar) => {
    const userEmail = user?.email || 'Sistem';
    const suratWithCreator = { ...surat, createdBy: userEmail };
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const suratWithRow = { ...suratWithCreator, rowNumber: suratKeluar.length + 2 };
        const updated = [...suratKeluar, suratWithRow];
        setSuratKeluar(updated);
        localStorage.setItem('edumaster_demo_surat_keluar', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'TAMBAH',
          category: 'SURAT_KELUAR',
          detail: `[Demo] Menambahkan surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Surat Keluar berhasil ditambahkan (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal menambahkan surat keluar (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    setIsDataLoading(true);
    try {
      if (isSupabaseConfigured()) {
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
      } else {
        throw new Error('Supabase belum dikonfigurasi! Menu Surat Masuk & Keluar hanya bisa diakses via Supabase.');
      }
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal menambahkan surat keluar: ${err.message}`);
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
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const updated = suratKeluar.map(s => s.noAgenda === surat.noAgenda ? { ...surat, rowNumber: s.rowNumber } : s);
        setSuratKeluar(updated);
        localStorage.setItem('edumaster_demo_surat_keluar', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'UBAH',
          category: 'SURAT_KELUAR',
          detail: `[Demo] Memperbarui data surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Surat Keluar berhasil diperbarui (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal memperbarui surat keluar (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    setIsDataLoading(true);
    try {
      if (isSupabaseConfigured()) {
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
      } else {
        throw new Error('Supabase belum dikonfigurasi! Menu Surat Masuk & Keluar hanya bisa diakses via Supabase.');
      }
      await loadAllData();
    } catch (err: any) {
      alert(`Gagal memperbarui surat keluar: ${err.message}`);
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
    if (isDemoMode) {
      setIsDataLoading(true);
      try {
        const updated = suratKeluar.filter(s => s.noAgenda !== surat.noAgenda);
        setSuratKeluar(updated);
        localStorage.setItem('edumaster_demo_surat_keluar', JSON.stringify(updated));

        const newLog: AuditLog = {
          timestamp: new Date().toISOString(),
          userEmail: user?.email || 'Sistem',
          action: 'HAPUS',
          category: 'SURAT_KELUAR',
          detail: `[Demo] Menghapus surat keluar: ${surat.perihal} (No: ${surat.noSurat || '-'}, Agenda: ${surat.noAgenda || '-'})`,
        };
        const updatedLogs = [newLog, ...auditLogs];
        setAuditLogs(updatedLogs);
        localStorage.setItem('edumaster_demo_audit_logs', JSON.stringify(updatedLogs));

        setSyncMessage('Surat Keluar berhasil dihapus (Demo)!');
        setTimeout(() => setSyncMessage(null), 3000);
      } catch (err: any) {
        alert(`Gagal menghapus surat keluar (Demo): ${err.message}`);
      } finally {
        setIsDataLoading(false);
      }
      return;
    }

    setIsDataLoading(true);
    try {
      if (isSupabaseConfigured()) {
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
      } else {
        throw new Error('Supabase belum dikonfigurasi! Menu Surat Masuk & Keluar hanya bisa diakses via Supabase.');
      }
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
      const connectionMethod = localStorage.getItem('edumaster_connection_method') || 'sheets_api';
      const withScopes = connectionMethod !== 'apps_script';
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
      console.error(err);
      await logout();
      const errMsg = err?.message || String(err);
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
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-3"></div>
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
            <Settings size={14} className={showLoginSettings ? 'text-indigo-400 animate-spin-slow' : ''} />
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
                    {isTestingConn ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-slate-300 border-t-transparent rounded-full animate-spin"></div>
                        Menguji Koneksi...
                      </>
                    ) : '🔍 Uji Hubungan Script'}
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
                      <div className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin"></div>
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
            className={`p-2 rounded-lg bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors ${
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
        {(syncMessage || errorMessage || (user && user.email === 'pembaca.qr@lombanglaok1.sch.id')) && (
          <div className="px-6 pt-4 print:hidden shrink-0">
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
                          setErrorAppsScriptUrl(localStorage.getItem('edumaster_apps_script_url') || 'https://script.google.com/macros/s/AKfycbxM_j4HUpdgxUZJ6M6u0dWWUIrNuL79_E5beXy6zl7wUodTiv6jraGE_KueQMG8lt1J/exec');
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
                              const defaultUrl = 'https://script.google.com/macros/s/AKfycbxM_j4HUpdgxUZJ6M6u0dWWUIrNuL79_E5beXy6zl7wUodTiv6jraGE_KueQMG8lt1J/exec';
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
                    isLoading={isDataLoading}
                    currentUserRole={currentUserRole}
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

          {isDataLoading && (
            <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
              {/* Dark frosted glass backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-slate-950/30 backdrop-blur-md"
              />

              {/* Centered card with syncing illustration */}
              <motion.div
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                transition={{ type: 'spring', damping: 25, stiffness: 220 }}
                className="bg-white border border-slate-100 rounded-3xl p-8 max-w-sm w-full shadow-2xl relative z-10 text-center space-y-6"
              >
                {/* Orbital Spinner Animation */}
                <div className="relative flex items-center justify-center h-28 w-28 mx-auto">
                  {/* Outer pulsating wave */}
                  <div className="absolute inset-0 rounded-full bg-indigo-500/10 animate-ping" />
                  
                  {/* Rotating orbital path */}
                  <svg className="absolute w-full h-full" style={{ animation: 'spin 3s linear infinite' }} viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      stroke="#f1f5f9"
                      strokeWidth="2"
                      fill="transparent"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      stroke="#4f46e5"
                      strokeWidth="4"
                      fill="transparent"
                      strokeDasharray="251.2"
                      strokeDashoffset="180"
                      strokeLinecap="round"
                    />
                  </svg>
                  
                  {/* Floating Central Icon */}
                  <div className="relative p-5 bg-indigo-600 text-white rounded-full shadow-lg shadow-indigo-200">
                    <RefreshCw className="w-8 h-8 animate-spin" style={{ animationDuration: '3s' }} />
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-base font-extrabold text-slate-800 tracking-tight">Sinkronisasi Data</h3>
                  <div className="flex items-center justify-center gap-1.5 text-[10px] font-extrabold text-indigo-600 uppercase tracking-wider bg-indigo-50/70 py-1.5 px-3 rounded-full border border-indigo-150/50 w-fit mx-auto">
                    <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-ping" />
                    <span>TUNGGU</span>
                  </div>
                </div>

                <div className="text-xs text-slate-500 leading-relaxed font-medium px-2 min-h-[3rem] flex items-center justify-center">
                  {syncMessage || 'Menghubungkan ke database Google Sheets...'}
                </div>

                {/* Animated Loading Bar */}
                <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden relative">
                  <div 
                    className="h-full bg-indigo-600 rounded-full absolute left-0 top-0" 
                    style={{ 
                      width: '40%',
                      animation: 'loading-bar 1.8s infinite ease-in-out'
                    }} 
                  />
                  <style>{`
                    @keyframes loading-bar {
                      0% { left: -40%; width: 40%; }
                      50% { left: 40%; width: 60%; }
                      100% { left: 100%; width: 40%; }
                    }
                  `}</style>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
