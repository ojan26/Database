import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Siswa, 
  TabunganAccount, 
  TransaksiTabungan, 
  TargetTabungan 
} from '../types';
import {
  isSupabaseConfigured,
  getSupabaseClient,
  fetchAccountsFromSupabase,
  fetchTransactionsFromSupabase,
  fetchGoalsFromSupabase,
  upsertAccountToSupabase,
  insertTransactionToSupabase,
  upsertGoalToSupabase,
  syncLocalDataToSupabase,
  subscribeTabunganRealtime,
  SQL_SUPABASE_FULL_MIGRATION
} from '../lib/supabase';
import { enqueueOfflineAction } from '../lib/offlineDb';
import {
  PiggyBank,
  TrendingUp,
  Coins,
  Award,
  Search,
  PlusCircle,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  BookOpen,
  Target,
  Filter,
  Clock,
  Printer,
  ChevronRight,
  Star,
  CheckCircle2,
  AlertCircle,
  X,
  FileText,
  User,
  HelpCircle,
  TrendingDown,
  Info,
  Database,
  RefreshCw,
  Calendar
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell
} from 'recharts';
import {
  filterItemsBySemesterPeriod,
  parseDateToIso,
  type SemesterPeriod,
} from '../utils/semesterUtils';

interface TabunganSiswaProps {
  siswa: Siswa[];
  currentUserName?: string;
  semesterPeriod?: SemesterPeriod;
  semesterScopeMode?: 'active' | 'all';
  onToggleSemesterScope?: () => void;
}

export default function TabunganSiswa({
  siswa,
  currentUserName = 'Guru',
  semesterPeriod,
  semesterScopeMode = 'active',
  onToggleSemesterScope,
}: TabunganSiswaProps) {
  const [activeSubTab, setActiveSubTab] = useState<'ringkasan' | 'rekening' | 'transaksi' | 'impian' | 'saran'>('ringkasan');
  
  // States for database (Synchronous Instant Offline First)
  const [accounts, setAccounts] = useState<TabunganAccount[]>(() => {
    try {
      const saved = localStorage.getItem('edumaster_tabungan_accounts');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });
  const [transactions, setTransactions] = useState<TransaksiTabungan[]>(() => {
    try {
      const saved = localStorage.getItem('edumaster_tabungan_txs');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });
  const [goals, setGoals] = useState<TargetTabungan[]>(() => {
    try {
      const saved = localStorage.getItem('edumaster_tabungan_goals');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });
  
  // Filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState('Semua Kelas');
  const [selectedTxType, setSelectedTxType] = useState<'semua' | 'setor' | 'tarik'>('semua');
  
  // Active/selected student for passbook detail
  const [selectedNisn, setSelectedNisn] = useState<string | null>(null);
  
  // Modal states
  const [showTxModal, setShowTxModal] = useState(false);
  const [txModalType, setTxModalType] = useState<'setor' | 'tarik'>('setor');
  const [targetNisn, setTargetNisn] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Tabungan Utama');
  const [txNote, setTxNote] = useState('');
  
  // Goal Modal states
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalNisn, setGoalNisn] = useState('');
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalDeadline, setGoalDeadline] = useState('');

  // Search/Filter student selection states in Modals
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [isStudentDropdownOpen, setIsStudentDropdownOpen] = useState(false);
  const [goalStudentSearchQuery, setGoalStudentSearchQuery] = useState('');
  const [isGoalStudentDropdownOpen, setIsGoalStudentDropdownOpen] = useState(false);

  // Synchronize student search query when targetNisn changes
  useEffect(() => {
    if (targetNisn) {
      const student = accounts.find(a => a.nisn === targetNisn);
      if (student) {
        setStudentSearchQuery(student.namaSiswa);
      }
    } else {
      setStudentSearchQuery('');
    }
  }, [targetNisn, accounts]);

  // Synchronize goal student search query when goalNisn changes
  useEffect(() => {
    if (goalNisn) {
      const student = accounts.find(a => a.nisn === goalNisn);
      if (student) {
        setGoalStudentSearchQuery(student.namaSiswa);
      }
    } else {
      setGoalStudentSearchQuery('');
    }
  }, [goalNisn, accounts]);

  // Toast notification state
  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: 'success' | 'info' | 'error';
    studentName?: string;
    amount?: number;
  } | null>(null);

  // Supabase specific states
  const [isSupabase, setIsSupabase] = useState(isSupabaseConfigured());
  const [isSyncing, setIsSyncing] = useState(false);
  const [showSqlGuide, setShowSqlGuide] = useState(false);

  // Auto-hide toast after 5 seconds
  useEffect(() => {
    if (toast && toast.show) {
      const timer = setTimeout(() => {
        setToast(prev => prev ? { ...prev, show: false } : null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Load initial data from Supabase (if configured) or local storage
  const loadInitialData = async () => {
    setIsSyncing(true);
    
    const savedAccounts = localStorage.getItem('edumaster_tabungan_accounts');
    const savedTransactions = localStorage.getItem('edumaster_tabungan_txs');
    const savedGoals = localStorage.getItem('edumaster_tabungan_goals');

    let localAccounts: TabunganAccount[] = [];
    let localTxs: TransaksiTabungan[] = [];
    let localGoals: TargetTabungan[] = [];

    // First try to parse LocalStorage
    if (savedAccounts && savedTransactions && savedGoals) {
      try {
        localAccounts = JSON.parse(savedAccounts);
        localTxs = JSON.parse(savedTransactions);
        localGoals = JSON.parse(savedGoals);
      } catch (e) {
        console.error('Failed to parse LocalStorage:', e);
      }
    }

    if (isSupabaseConfigured()) {
      try {
        // Fetch from Supabase
        const sAccounts = await fetchAccountsFromSupabase();
        const sTxs = await fetchTransactionsFromSupabase();
        const sGoals = await fetchGoalsFromSupabase();

        // Map existing students from "siswa" to tabungan accounts so they all have a savings account
        const activeAccounts = [...sAccounts];
        
        for (const s of siswa) {
          const exists = activeAccounts.some(a => a.nisn === s.nisn);
          if (!exists) {
            const newAcc: TabunganAccount = {
              nisn: s.nisn,
              namaSiswa: s.nama,
              kelas: s.kelas || '',
              saldo: 0,
              totalSetor: 0,
              totalTarik: 0
            };
            activeAccounts.push(newAcc);
            
            // Auto-provision this blank account in Supabase
            try {
              await upsertAccountToSupabase(newAcc);
            } catch (err) {
              console.error(`Gagal otomatis membuat akun Supabase untuk siswa ${s.nama}:`, err);
            }
          }
        }

        setAccounts(activeAccounts);
        setTransactions(sTxs);
        setGoals(sGoals);
        
        // Sync to LocalStorage as a local copy/cache, but don't load from it
        localStorage.setItem('edumaster_tabungan_accounts', JSON.stringify(activeAccounts));
        localStorage.setItem('edumaster_tabungan_txs', JSON.stringify(sTxs));
        localStorage.setItem('edumaster_tabungan_goals', JSON.stringify(sGoals));
        
        setIsSyncing(false);
        setIsSupabase(true);
        return; // Exits loadInitialData immediately. DO NOT fall through to default seeds or local storage fallbacks!
      } catch (error: any) {
        console.error('Failed to load from Supabase:', error);
        // If error suggests database table not found, we will guide them
        if (error?.message?.includes('relation') || error?.code === 'PGRST116' || error?.message?.includes('does not exist')) {
          setToast({
            show: true,
            message: 'Tabel database Supabase belum dibuat! Klik "Atur Supabase" di header untuk skrip SQL.',
            type: 'error'
          });
        } else {
          setToast({
            show: true,
            message: 'Koneksi ke Supabase gagal. Menggunakan penyimpanan lokal.',
            type: 'error'
          });
        }
        setIsSupabase(false);
      }
    }

    // Fallback to LocalStorage or Default Seed
    if (localAccounts.length > 0) {
      setAccounts(localAccounts);
      setTransactions(localTxs);
      setGoals(localGoals);
    } else {
      // Map existing students to accounts, fallback to beautiful defaults if empty
      const defaultAccounts: TabunganAccount[] = [];
      const defaultTxs: TransaksiTabungan[] = [];
      const defaultGoals: TargetTabungan[] = [];
      
      const sourceSiswa = siswa.length > 0 ? siswa : [
        { nisn: '1234567891', nama: 'Ahmad Al-Fatih', kelas: 'Kelas 4-A', jenisKelamin: 'L' as const, tempatLahir: 'Sidoarjo', tanggalLahir: '2016-04-12', alamat: 'Sidoarjo', wali: 'Rudi' },
        { nisn: '1234567892', nama: 'Siti Kayla Humaira', kelas: 'Kelas 4-A', jenisKelamin: 'P' as const, tempatLahir: 'Surabaya', tanggalLahir: '2016-08-19', alamat: 'Surabaya', wali: 'Amina' },
        { nisn: '1234567893', nama: 'Bagus Aditama', kelas: 'Kelas 5-B', jenisKelamin: 'L' as const, tempatLahir: 'Gresik', tanggalLahir: '2015-01-05', alamat: 'Gresik', wali: 'Anto' },
        { nisn: '1234567894', nama: 'Rania Ashalina', kelas: 'Kelas 3-C', jenisKelamin: 'P' as const, tempatLahir: 'Malang', tanggalLahir: '2017-11-20', alamat: 'Malang', wali: 'Hendra' },
        { nisn: '1234567895', nama: 'Rizky Pratama', kelas: 'Kelas 6-A', jenisKelamin: 'L' as const, tempatLahir: 'Sidoarjo', tanggalLahir: '2014-06-30', alamat: 'Sidoarjo', wali: 'Yudi' }
      ];

      sourceSiswa.forEach((s, idx) => {
        // Create random accounts with varying realistic starting values
        const baseSeed = (idx + 1) * 350000;
        const totalSetor = baseSeed;
        const totalTarik = Math.round((baseSeed * 0.3) / 10000) * 10000;
        const saldo = totalSetor - totalTarik;

        defaultAccounts.push({
          nisn: s.nisn,
          namaSiswa: s.nama,
          kelas: s.kelas,
          saldo: saldo,
          totalSetor: totalSetor,
          totalTarik: totalTarik
        });

        const d1 = new Date();
        d1.setDate(d1.getDate() - 15);
        const d2 = new Date();
        d2.setDate(d2.getDate() - 5);

        defaultTxs.push({
          id: `tx-seed-${s.nisn}-1`,
          nisn: s.nisn,
          namaSiswa: s.nama,
          tipe: 'setor',
          jumlah: totalSetor,
          kategori: 'Tabungan Utama',
          keterangan: 'Setoran awal pembukaan tabungan sekolah',
          tanggal: d1.toISOString(),
          petugas: currentUserName
        });

        if (totalTarik > 0) {
          defaultTxs.push({
            id: `tx-seed-${s.nisn}-2`,
            nisn: s.nisn,
            namaSiswa: s.nama,
            tipe: 'tarik',
            jumlah: totalTarik,
            kategori: 'Karya Wisata',
            keterangan: 'Penarikan untuk biaya outbound kelas',
            tanggal: d2.toISOString(),
            petugas: currentUserName
          });
        }

        const targets = [
          { name: 'Beli Sepeda Baru', price: 600000 },
          { name: 'Perlengkapan Sekolah & Sepatu', price: 250000 },
          { name: 'Tabungan Kurban Bersama', price: 1500000 }
        ];
        const selectedGoal = targets[idx % targets.length];
        const isReached = saldo >= selectedGoal.price;

        defaultGoals.push({
          id: `goal-seed-${s.nisn}`,
          nisn: s.nisn,
          namaTarget: selectedGoal.name,
          nominalTarget: selectedGoal.price,
          nominalTerkumpul: isReached ? selectedGoal.price : Math.round((saldo * 0.8) / 5000) * 5000,
          tenggatWaktu: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          status: isReached ? 'tercapai' : 'aktif'
        });
      });

      setAccounts(defaultAccounts);
      setTransactions(defaultTxs);
      setGoals(defaultGoals);

      localStorage.setItem('edumaster_tabungan_accounts', JSON.stringify(defaultAccounts));
      localStorage.setItem('edumaster_tabungan_txs', JSON.stringify(defaultTxs));
      localStorage.setItem('edumaster_tabungan_goals', JSON.stringify(defaultGoals));
    }

    setIsSyncing(false);
  };

  useEffect(() => {
    loadInitialData();
  }, [siswa, currentUserName]);

  // Subscribe to realtime tabungan changes across devices
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const channel = subscribeTabunganRealtime(() => {
      loadInitialData();
    });
    return () => {
      const client = getSupabaseClient();
      if (client && channel) {
        client.removeChannel(channel);
      }
    };
  }, []);

  // Sync to local and potentially update isSupabase status dynamically if config changes
  useEffect(() => {
    setIsSupabase(isSupabaseConfigured());
  }, []);

  // Manual trigger full synchronization
  const handleManualSync = async () => {
    if (!isSupabaseConfigured()) {
      setToast({
        show: true,
        message: 'Kunci API Supabase belum dikonfigurasi di file .env / pengaturan!',
        type: 'error'
      });
      setShowSqlGuide(true);
      return;
    }

    setIsSyncing(true);
    try {
      const result = await syncLocalDataToSupabase(accounts, transactions, goals);
      if (result.success) {
        setToast({
          show: true,
          message: 'Data tabungan berhasil disinkronkan sepenuhnya ke database Supabase!',
          type: 'success'
        });
        setIsSupabase(true);
      } else {
        throw new Error(result.message);
      }
    } catch (err: any) {
      console.error('Manual sync failed:', err);
      if (err?.message?.includes('relation') || err?.code === 'PGRST115' || err?.message?.includes('does not exist')) {
        setToast({
          show: true,
          message: 'Tabel database tidak ditemukan di Supabase Anda. Harap jalankan SQL Script setup!',
          type: 'error'
        });
        setShowSqlGuide(true);
      } else {
        setToast({
          show: true,
          message: `Gagal sinkronisasi: ${err.message || 'Error koneksi'}`,
          type: 'error'
        });
      }
    } finally {
      setIsSyncing(false);
    }
  };

  // Save changes helper
  const saveStateToLocalStorage = (newAccounts: TabunganAccount[], newTxs: TransaksiTabungan[], newGoals: TargetTabungan[]) => {
    setAccounts(newAccounts);
    setTransactions(newTxs);
    setGoals(newGoals);
    localStorage.setItem('edumaster_tabungan_accounts', JSON.stringify(newAccounts));
    localStorage.setItem('edumaster_tabungan_txs', JSON.stringify(newTxs));
    localStorage.setItem('edumaster_tabungan_goals', JSON.stringify(newGoals));
  };

  // Extract unique classes for filter
  const classList = useMemo(() => {
    const classes = new Set<string>();
    accounts.forEach(acc => {
      if (acc.kelas) classes.add(acc.kelas);
    });
    return ['Semua Kelas', ...Array.from(classes).sort()];
  }, [accounts]);

  // Format currency IDR
  const formatIDR = (num: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(num);
  };

  // Format Date human-readable
  const formatDate = (isoStr: string) => {
    return new Date(isoStr).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  };

  // Active student object details helper
  const selectedStudentAcc = useMemo(() => {
    if (!selectedNisn) return null;
    return accounts.find(a => a.nisn === selectedNisn) || null;
  }, [selectedNisn, accounts]);

  // Period-scoped transactions when semesterScopeMode === 'active'
  const scopedTransactions = useMemo(() => {
    if (!semesterPeriod || semesterScopeMode !== 'active') return transactions;
    return filterItemsBySemesterPeriod(transactions, (t: TransaksiTabungan) => t.tanggal, semesterPeriod);
  }, [transactions, semesterPeriod, semesterScopeMode]);

  const selectedStudentTxs = useMemo(() => {
    if (!selectedNisn) return [];
    return scopedTransactions
      .filter(t => t.nisn === selectedNisn)
      .sort((a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime());
  }, [selectedNisn, scopedTransactions]);

  const selectedStudentGoals = useMemo(() => {
    if (!selectedNisn) return [];
    return goals.filter(g => g.nisn === selectedNisn);
  }, [selectedNisn, goals]);

  // Compute stats
  const stats = useMemo(() => {
    const totalSavings = accounts.reduce((sum, a) => sum + a.saldo, 0);
    const activeSavers = accounts.filter(a => a.saldo > 10000).length;
    const completedGoals = goals.filter(g => g.status === 'tercapai').length;
    const totalGoals = goals.length;
    const totalSetoranBulanIni =
      semesterScopeMode === 'active' && semesterPeriod
        ? scopedTransactions
            .filter((t) => t.tipe === 'setor')
            .reduce((sum, t) => sum + t.jumlah, 0)
        : transactions
            .filter(t => {
              const txDate = new Date(t.tanggal);
              const now = new Date();
              return t.tipe === 'setor' && txDate.getMonth() === now.getMonth() && txDate.getFullYear() === now.getFullYear();
            })
            .reduce((sum, t) => sum + t.jumlah, 0);

    return {
      totalSavings,
      activeSavers,
      completedGoals,
      totalGoals,
      totalSetoranBulanIni
    };
  }, [accounts, goals, transactions, scopedTransactions, semesterPeriod, semesterScopeMode]);

  // Transaction trend chart data preparation
  const chartDataTrend = useMemo(() => {
    const todayIso = new Date().toISOString().split('T')[0];
    const isTodayInSemester =
      !semesterPeriod ||
      semesterScopeMode !== 'active' ||
      (todayIso >= semesterPeriod.startDate && todayIso <= semesterPeriod.endDate);

    if (!isTodayInSemester && semesterPeriod) {
      // Monthly buckets covering the selected semester (Jul-Des or Jan-Jun)
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      const startMonthNum = semesterPeriod.semester === 'Ganjil' ? 7 : 1;
      const yearNum = semesterPeriod.semester === 'Ganjil' ? semesterPeriod.startYear : semesterPeriod.endYear;
      const buckets: { monthKey: string; displayDate: string; Setoran: number; Penarikan: number }[] = [];
      const map: Record<string, { setoran: number; penarikan: number }> = {};

      for (let offset = 0; offset < 6; offset++) {
        const m = startMonthNum + offset;
        const key = `${yearNum}-${String(m).padStart(2, '0')}`;
        map[key] = { setoran: 0, penarikan: 0 };
        buckets.push({
          monthKey: key,
          displayDate: `${monthNames[m - 1]} ${yearNum}`,
          Setoran: 0,
          Penarikan: 0,
        });
      }

      scopedTransactions.forEach((tx) => {
        const iso = parseDateToIso(tx.tanggal);
        const key = iso ? iso.slice(0, 7) : '';
        if (map[key]) {
          if (tx.tipe === 'setor') map[key].setoran += tx.jumlah;
          else map[key].penarikan += tx.jumlah;
        }
      });

      return buckets.map((b) => ({
        date: b.monthKey,
        displayDate: b.displayDate,
        Setoran: map[b.monthKey].setoran,
        Penarikan: map[b.monthKey].penarikan,
      }));
    }

    const last7Days: { date: string; displayDate: string; Setoran: number; Penarikan: number }[] = [];
    const dateMap: { [key: string]: { setoran: number; penarikan: number } } = {};

    // Get last 7 days keys
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      const display = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
      dateMap[key] = { setoran: 0, penarikan: 0 };
      last7Days.push({ date: key, displayDate: display, Setoran: 0, Penarikan: 0 });
    }

    // Populate data
    scopedTransactions.forEach(tx => {
      const txDay = tx.tanggal.split('T')[0];
      if (dateMap[txDay] !== undefined) {
        if (tx.tipe === 'setor') {
          dateMap[txDay].setoran += tx.jumlah;
        } else {
          dateMap[txDay].penarikan += tx.jumlah;
        }
      }
    });

    return last7Days.map(day => ({
      ...day,
      Setoran: dateMap[day.date].setoran,
      Penarikan: dateMap[day.date].penarikan
    }));
  }, [scopedTransactions, semesterPeriod, semesterScopeMode]);

  // Class distribution for BarChart
  const chartDataClass = useMemo(() => {
    const classSums: { [className: string]: number } = {};
    accounts.forEach(acc => {
      const cls = acc.kelas || 'Lainnya';
      classSums[cls] = (classSums[cls] || 0) + acc.saldo;
    });

    return Object.keys(classSums).map(cls => ({
      name: cls,
      Saldo: classSums[cls]
    })).sort((a, b) => b.Saldo - a.Saldo);
  }, [accounts]);

  // Filter accounts (Sorted Alphabetically by Nama Siswa)
  const filteredAccounts = useMemo(() => {
    return accounts
      .filter(acc => {
        const matchesSearch = acc.namaSiswa.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              acc.nisn.includes(searchTerm) || 
                              acc.kelas.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesClass = selectedClassFilter === 'Semua Kelas' || acc.kelas === selectedClassFilter;
        return matchesSearch && matchesClass;
      })
      .sort((a, b) => (a.namaSiswa || '').localeCompare(b.namaSiswa || '', 'id', { sensitivity: 'base' }));
  }, [accounts, searchTerm, selectedClassFilter]);

  // Filter transactions
  const filteredTransactions = useMemo(() => {
    return scopedTransactions.filter(tx => {
      const matchesSearch = tx.namaSiswa.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            tx.nisn.includes(searchTerm) ||
                            tx.kategori.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            tx.keterangan.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = selectedTxType === 'semua' || tx.tipe === selectedTxType;
      return matchesSearch && matchesType;
    }).sort((a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime());
  }, [scopedTransactions, searchTerm, selectedTxType]);

  // Handle New Transaction Submission
  const handleAddTransactionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(txAmount.replace(/[^0-9]/g, ''));
    if (!targetNisn || isNaN(amountNum) || amountNum <= 0) {
      alert('Masukkan jumlah uang dan pilih siswa dengan benar!');
      return;
    }

    const studentAcc = accounts.find(a => a.nisn === targetNisn);
    if (!studentAcc) {
      alert('Data rekening siswa tidak ditemukan!');
      return;
    }

    if (txModalType === 'tarik' && studentAcc.saldo < amountNum) {
      alert('Gagal! Saldo tabungan siswa tidak mencukupi untuk melakukan penarikan.');
      return;
    }

    const newTx: TransaksiTabungan = {
      id: `tx-user-${Date.now()}`,
      nisn: targetNisn,
      namaSiswa: studentAcc.namaSiswa,
      tipe: txModalType,
      jumlah: amountNum,
      kategori: txCategory,
      keterangan: txNote || (txModalType === 'setor' ? 'Penyetoran tunai siswa' : 'Penarikan tunai siswa'),
      tanggal: new Date().toISOString(),
      petugas: currentUserName
    };

    // Update account balances
    const updatedAccounts = accounts.map(a => {
      if (a.nisn === targetNisn) {
        const delta = txModalType === 'setor' ? amountNum : -amountNum;
        const addSetor = txModalType === 'setor' ? amountNum : 0;
        const addTarik = txModalType === 'tarik' ? amountNum : 0;
        return {
          ...a,
          saldo: a.saldo + delta,
          totalSetor: a.totalSetor + addSetor,
          totalTarik: a.totalTarik + addTarik
        };
      }
      return a;
    });

    // Check if savings goal is now completed!
    const updatedGoals = goals.map(g => {
      if (g.nisn === targetNisn && g.status === 'aktif') {
        const targetAcc = updatedAccounts.find(ua => ua.nisn === targetNisn);
        if (targetAcc && targetAcc.saldo >= g.nominalTarget) {
          return {
            ...g,
            nominalTerkumpul: targetAcc.saldo,
            status: 'tercapai' as const
          };
        } else if (targetAcc) {
          return {
            ...g,
            nominalTerkumpul: Math.min(targetAcc.saldo, g.nominalTarget)
          };
        }
      }
      return g;
    });

    const updatedTxs = [newTx, ...transactions];

    // Save locally first
    saveStateToLocalStorage(updatedAccounts, updatedTxs, updatedGoals);
    setShowTxModal(false);
    resetTxForm();
    
    // Save to Supabase if online & configured, else enqueue offline queue
    const updatedAcc = updatedAccounts.find(a => a.nisn === targetNisn);
    const modifiedGoals = updatedGoals.filter(g => g.nisn === targetNisn);
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

    if (isSupabase && isOnline) {
      try {
        if (updatedAcc) {
          await upsertAccountToSupabase(updatedAcc);
        }
        await insertTransactionToSupabase(newTx);

        for (const g of modifiedGoals) {
          await upsertGoalToSupabase(g);
        }

        setToast({
          show: true,
          message: txModalType === 'setor' 
            ? 'Setoran berhasil dicatat & disinkronkan ke Supabase!' 
            : 'Penarikan berhasil dicatat & disinkronkan ke Supabase!',
          type: 'success',
          studentName: studentAcc.namaSiswa,
          amount: amountNum
        });
      } catch (err: any) {
        console.error('Failed to sync transaction to Supabase:', err);
        if (updatedAcc) {
          await enqueueOfflineAction({ type: 'tabungan_account', action: 'update', payload: updatedAcc }).catch(() => {});
        }
        await enqueueOfflineAction({ type: 'tabungan_tx', action: 'create', payload: newTx }).catch(() => {});
        for (const g of modifiedGoals) {
          await enqueueOfflineAction({ type: 'tabungan_goal', action: 'update', payload: g }).catch(() => {});
        }
        setToast({
          show: true,
          message: `Tercatat lokal & masuk antrian sinkron Supabase: ${err.message || 'Error'}`,
          type: 'error',
          studentName: studentAcc.namaSiswa,
          amount: amountNum
        });
      }
    } else {
      if (isSupabaseConfigured()) {
        if (updatedAcc) {
          await enqueueOfflineAction({ type: 'tabungan_account', action: 'update', payload: updatedAcc }).catch(() => {});
        }
        await enqueueOfflineAction({ type: 'tabungan_tx', action: 'create', payload: newTx }).catch(() => {});
        for (const g of modifiedGoals) {
          await enqueueOfflineAction({ type: 'tabungan_goal', action: 'update', payload: g }).catch(() => {});
        }
      }
      setToast({
        show: true,
        message: txModalType === 'setor' 
          ? 'Setoran tabungan berhasil dicatat (Antrian Sinkron Supabase)!' 
          : 'Penarikan tabungan berhasil dicatat (Antrian Sinkron Supabase)!',
        type: 'success',
        studentName: studentAcc.namaSiswa,
        amount: amountNum
      });
    }
  };

  const resetTxForm = () => {
    setTxAmount('');
    setTxNote('');
    setTxCategory('Tabungan Utama');
  };

  // Handle New Goal Submission
  const handleAddGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = parseFloat(goalTarget.replace(/[^0-9]/g, ''));
    if (!goalNisn || !goalName || isNaN(targetNum) || targetNum <= 0) {
      alert('Semua kolom target impian wajib diisi dengan benar!');
      return;
    }

    const studentAcc = accounts.find(a => a.nisn === goalNisn);
    if (!studentAcc) {
      alert('Siswa tidak ditemukan!');
      return;
    }

    const isReached = studentAcc.saldo >= targetNum;
    const newGoal: TargetTabungan = {
      id: `goal-user-${Date.now()}`,
      nisn: goalNisn,
      namaTarget: goalName,
      nominalTarget: targetNum,
      nominalTerkumpul: isReached ? targetNum : studentAcc.saldo,
      tenggatWaktu: goalDeadline || new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      status: isReached ? 'tercapai' : 'aktif'
    };

    const updatedGoals = [newGoal, ...goals];
    
    // Save locally first
    saveStateToLocalStorage(accounts, transactions, updatedGoals);
    setShowGoalModal(false);
    setGoalName('');
    setGoalTarget('');
    setGoalDeadline('');
    
    // Save to Supabase if active & online, else enqueue offline queue
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (isSupabase && isOnline) {
      try {
        await upsertGoalToSupabase(newGoal);
        setToast({
          show: true,
          message: `Target impian "${goalName}" berhasil ditambahkan & disinkronkan ke Supabase!`,
          type: 'success',
          studentName: studentAcc.namaSiswa,
          amount: targetNum
        });
      } catch (err: any) {
        console.error('Failed to sync target to Supabase:', err);
        await enqueueOfflineAction({ type: 'tabungan_goal', action: 'create', payload: newGoal }).catch(() => {});
        setToast({
          show: true,
          message: `Disimpan lokal & masuk antrian sinkron Supabase: ${err.message || 'Error'}`,
          type: 'error',
          studentName: studentAcc.namaSiswa,
          amount: targetNum
        });
      }
    } else {
      if (isSupabaseConfigured()) {
        await enqueueOfflineAction({ type: 'tabungan_goal', action: 'create', payload: newGoal }).catch(() => {});
      }
      setToast({
        show: true,
        message: `Target impian "${goalName}" berhasil ditambahkan (Antrian Sinkron Supabase)!`,
        type: 'success',
        studentName: studentAcc.namaSiswa,
        amount: targetNum
      });
    }
  };

  // Unlocking Badges / Awards based on Savings Achievements
  const getStudentBadges = (acc: TabunganAccount) => {
    const studentGoals = goals.filter(g => g.nisn === acc.nisn);
    const completed = studentGoals.filter(g => g.status === 'tercapai').length;
    const badges: { title: string; desc: string; icon: string; color: string }[] = [];

    // Milestone badges
    if (acc.totalSetor >= 50000) {
      badges.push({ 
        title: 'Penabung Pemula', 
        desc: 'Mencapai total setoran tabungan Rp50.000', 
        icon: '🌱', 
        color: 'bg-emerald-50 text-emerald-700 border-emerald-100' 
      });
    }
    if (acc.saldo >= 500000) {
      badges.push({ 
        title: 'Penabung Emas', 
        desc: 'Memiliki saldo tabungan aktif di atas Rp500.000', 
        icon: '👑', 
        color: 'bg-amber-50 text-amber-700 border-amber-100' 
      });
    }
    if (completed > 0) {
      badges.push({ 
        title: 'Pemburu Impian', 
        desc: 'Berhasil mengumpulkan uang untuk mencapai target impian pertama', 
        icon: '🎯', 
        color: 'bg-indigo-50 text-indigo-700 border-indigo-100' 
      });
    }
    if (acc.totalSetor >= 2000000) {
      badges.push({ 
        title: 'Pahlawan Finansial', 
        desc: 'Siswa mandiri dengan total tabungan fantastis Rp2.000.000+', 
        icon: '💎', 
        color: 'bg-cyan-50 text-cyan-700 border-cyan-100' 
      });
    }

    return badges;
  };

  const handlePrintPassbook = () => {
    window.print();
  };

  return (
    <div className="space-y-6 relative">
      
      {/* TOAST SYSTEM */}
      <AnimatePresence>
        {toast && toast.show && (
          <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            className="fixed top-6 right-6 z-50 max-w-sm w-full bg-white rounded-2xl border border-emerald-100 shadow-2xl overflow-hidden pointer-events-auto print:hidden"
          >
            <div className="p-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 animate-pulse" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Tabungan Siswa</p>
                <h4 className="font-extrabold text-xs text-slate-800 mt-0.5 leading-tight">{toast.message}</h4>
                {toast.studentName && (
                  <div className="mt-2 bg-emerald-50/55 rounded-xl p-2.5 border border-emerald-50 text-xs flex justify-between items-center gap-2">
                    <div>
                      <span className="text-[9px] text-slate-400 block font-bold">SISWA</span>
                      <span className="font-bold text-slate-800 block truncate max-w-[120px]">{toast.studentName}</span>
                    </div>
                    {toast.amount !== undefined && (
                      <div className="text-right shrink-0">
                        <span className="text-[9px] text-slate-400 block font-bold">NOMINAL</span>
                        <span className="font-black text-emerald-600 font-mono">{formatIDR(toast.amount)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <button 
                onClick={() => setToast(prev => prev ? { ...prev, show: false } : null)}
                className="text-slate-400 hover:text-slate-600 transition-colors p-1 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* Countdown animated loading bar */}
            <motion.div 
              initial={{ width: "100%" }}
              animate={{ width: "0%" }}
              transition={{ duration: 5, ease: "linear" }}
              className="h-1 bg-emerald-500 w-full"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* HEADER SECTION WITH BRANDING */}
      <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-indigo-50 border border-slate-100 rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 shadow-sm relative overflow-hidden print:hidden">
        {/* Playful background design items */}
        <div className="absolute right-0 top-0 -mt-12 -mr-12 w-48 h-48 rounded-full bg-emerald-400/5 blur-3xl" />
        <div className="absolute left-1/3 bottom-0 -mb-8 w-32 h-32 rounded-full bg-indigo-500/5 blur-2xl" />

        <div className="space-y-3 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-black uppercase tracking-wider">
            <PiggyBank className="w-3.5 h-3.5" />
            <span>EduSave Kidz v1.2</span>
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight leading-none uppercase">Tabungan Siswa Kreatif</h1>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
              Bangun kebiasaan hemat sejak dini! Kelola tabungan sekolah, catat transaksi, dan bantu siswa mencapai target impian mereka.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0 w-full sm:w-auto relative z-10 justify-end">
          {semesterPeriod && onToggleSemesterScope && (
            <button
              type="button"
              onClick={onToggleSemesterScope}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                semesterScopeMode === 'active'
                  ? 'bg-white/95 border-emerald-200 text-emerald-800 hover:bg-white'
                  : 'bg-white/80 border-slate-200 text-slate-700 hover:bg-white'
              }`}
              title="Klik untuk beralih filter transaksi antara Semester Aktif dan Semua Periode"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                {semesterScopeMode === 'active'
                  ? `${semesterPeriod.semester} ${semesterPeriod.tahunPelajaran} (${scopedTransactions.length}/${transactions.length} tx)`
                  : `Semua Periode (${transactions.length} tx)`}
              </span>
            </button>
          )}
          <button
            onClick={() => {
              setTxModalType('setor');
              setShowTxModal(true);
            }}
            className="flex-1 sm:flex-none px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Setor Tunai</span>
          </button>
          <button
            onClick={() => {
              setTxModalType('tarik');
              setShowTxModal(true);
            }}
            className="flex-1 sm:flex-none px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0"
          >
            <ArrowDownRight className="w-4 h-4" />
            <span>Tarik Tunai</span>
          </button>
          <button
            onClick={() => {
              setShowGoalModal(true);
            }}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0"
            title="Tambah Target Baru"
          >
            <Target className="w-4 h-4" />
            <span className="hidden sm:inline">Target Baru</span>
          </button>

          {/* Supabase Config Button */}
          <button
            onClick={() => setShowSqlGuide(true)}
            className={`px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0 ${
              isSupabase 
                ? 'bg-slate-800 hover:bg-slate-900 text-white' 
                : 'bg-amber-55 hover:bg-amber-100 text-amber-800 border border-amber-200'
            }`}
            title="Atur Integrasi Supabase"
          >
            <Database className="w-4 h-4" />
            <span>{isSupabase ? 'Supabase Aktif' : 'Atur Supabase'}</span>
          </button>

          {/* Sync Trigger button */}
          {isSupabase && (
            <button
              onClick={handleManualSync}
              disabled={isSyncing}
              className="px-3 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0"
              title="Sinkronisasi Data"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="hidden sm:inline">Sinkron</span>
            </button>
          )}
        </div>
      </div>

      {/* STATS OVERVIEW BENTO GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 print:hidden">
        {/* Total Tabungan */}
        <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Saldo Terkumpul</h5>
            <h3 className="text-lg font-black text-slate-800 leading-tight mt-1 tabular-nums">{formatIDR(stats.totalSavings)}</h3>
            <span className="text-[10px] text-emerald-600 font-bold block mt-0.5">Seluruh Penabung Aktif</span>
          </div>
        </div>

        {/* Setoran Periode / Bulan Ini */}
        <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              {semesterScopeMode === 'active' && semesterPeriod ? 'Setoran Semester Ini' : 'Setoran Bulan Ini'}
            </h5>
            <h3 className="text-lg font-black text-slate-800 leading-tight mt-1 tabular-nums">{formatIDR(stats.totalSetoranBulanIni)}</h3>
            <span className="text-[10px] text-indigo-600 font-bold block mt-0.5">
              {semesterScopeMode === 'active' && semesterPeriod
                ? `${semesterPeriod.semester} · ${semesterPeriod.dateRangeLabel}`
                : 'Uang Masuk Baru'}
            </span>
          </div>
        </div>

        {/* Jumlah Penabung Aktif */}
        <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <User className="w-6 h-6" />
          </div>
          <div>
            <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400">Penabung Aktif</h5>
            <h3 className="text-lg font-black text-slate-800 leading-tight mt-1">{stats.activeSavers} Siswa</h3>
            <span className="text-[10px] text-slate-400 block mt-0.5">Dari {accounts.length} rekening terdaftar</span>
          </div>
        </div>

        {/* Target Impian Tercapai */}
        <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400">Target Impian Tercapai</h5>
            <h3 className="text-lg font-black text-slate-800 leading-tight mt-1">{stats.completedGoals} / {stats.totalGoals}</h3>
            <span className="text-[10px] text-amber-600 font-bold block mt-0.5">Impian Anak Terwujud!</span>
          </div>
        </div>
      </div>

      {/* NAVIGATION TABS */}
      <div className="flex border-b border-slate-200 gap-1 overflow-x-auto scrollbar-none print:hidden">
        <button
          onClick={() => {
            setActiveSubTab('ringkasan');
            setSelectedNisn(null);
          }}
          className={`px-5 py-3 text-xs font-black uppercase tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSubTab === 'ringkasan' && !selectedNisn
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-400 hover:text-slate-700'
          }`}
        >
          📈 Ringkasan & Tren
        </button>
        <button
          onClick={() => {
            setActiveSubTab('rekening');
            setSelectedNisn(null);
          }}
          className={`px-5 py-3 text-xs font-black uppercase tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSubTab === 'rekening' && !selectedNisn
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-400 hover:text-slate-700'
          }`}
        >
          📂 Buku Tabungan Siswa
        </button>
        <button
          onClick={() => {
            setActiveSubTab('transaksi');
            setSelectedNisn(null);
          }}
          className={`px-5 py-3 text-xs font-black uppercase tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSubTab === 'transaksi' && !selectedNisn
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-400 hover:text-slate-700'
          }`}
        >
          🧾 Riwayat Transaksi
        </button>
        <button
          onClick={() => {
            setActiveSubTab('impian');
            setSelectedNisn(null);
          }}
          className={`px-5 py-3 text-xs font-black uppercase tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSubTab === 'impian' && !selectedNisn
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-slate-400 hover:text-slate-700'
          }`}
        >
          🎯 Target Impian Anak
        </button>
        <button
          onClick={() => {
            setActiveSubTab('saran');
            setSelectedNisn(null);
          }}
          className={`px-5 py-3 text-xs font-black uppercase tracking-tight border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            activeSubTab === 'saran' && !selectedNisn
              ? 'border-indigo-600 text-indigo-600 font-extrabold bg-indigo-50/50 rounded-t-lg'
              : 'border-transparent text-slate-400 hover:text-slate-700'
          }`}
        >
          💡 Rekomendasi Fitur Premium
        </button>
      </div>

      {/* FILTER CONTROLS FOR SUB-TABS */}
      {activeSubTab !== 'saran' && !selectedNisn && (
        <div className="bg-white border border-slate-100 rounded-2xl p-4 flex flex-col sm:flex-row gap-3 shadow-xs print:hidden">
          {/* Search box */}
          <div className="flex-1 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama siswa, NISN, kategori..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-150 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 focus:border-emerald-500"
            />
          </div>

          {/* Tab specific dropdown controls */}
          {activeSubTab === 'rekening' && (
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={selectedClassFilter}
                onChange={(e) => setSelectedClassFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-150 rounded-xl text-xs font-bold text-slate-700 focus:outline-none"
              >
                {classList.map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>
          )}

          {activeSubTab === 'transaksi' && (
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={selectedTxType}
                onChange={(e) => setSelectedTxType(e.target.value as any)}
                className="px-3 py-2 bg-slate-50 border border-slate-150 rounded-xl text-xs font-bold text-slate-700 focus:outline-none"
              >
                <option value="semua">Semua Transaksi</option>
                <option value="setor">Setor Uang (+)</option>
                <option value="tarik">Tarik Uang (-)</option>
              </select>
            </div>
          )}
        </div>
      )}

      {/* VIEWPORTS / SUB TAB PANELS */}
      
      {/* 1. RINGKASAN & TREN */}
      {activeSubTab === 'ringkasan' && !selectedNisn && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 print:hidden">
          {/* Chart area */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4">
              <div>
                <h4 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                  {semesterScopeMode === 'active' && semesterPeriod
                    ? `Tren Setoran vs Penarikan (${semesterPeriod.semester} ${semesterPeriod.tahunPelajaran})`
                    : 'Tren Setoran vs Penarikan (7 Hari Terakhir)'}
                </h4>
                <p className="text-[11px] text-slate-400">Statistik aktivitas perputaran tabungan siswa sekolah.</p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartDataTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorSetor" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.2}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorTarik" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.2}/>
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="displayDate" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip 
                      formatter={(value: any) => [formatIDR(value), '']}
                      contentStyle={{ background: '#1e293b', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '11px' }}
                    />
                    <Area type="monotone" dataKey="Setoran" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#colorSetor)" name="Setoran (+)" />
                    <Area type="monotone" dataKey="Penarikan" stroke="#f59e0b" strokeWidth={2.5} fillOpacity={1} fill="url(#colorTarik)" name="Penarikan (-)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Class sums */}
            <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4">
              <div>
                <h4 className="text-sm font-black text-slate-800 uppercase tracking-tight">Akumulasi Saldo Tabungan per Kelas</h4>
                <p className="text-[11px] text-slate-400">Total simpanan terkumpul dari masing-masing tingkat kelas.</p>
              </div>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartDataClass} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(value: any) => [formatIDR(value), 'Saldo']}
                      contentStyle={{ background: '#1e293b', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '11px' }}
                    />
                    <Bar dataKey="Saldo" fill="#6366f1" radius={[8, 8, 0, 0]} barSize={32}>
                      {chartDataClass.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={index === 0 ? '#059669' : index === 1 ? '#4f46e5' : '#0ea5e9'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Quick Info Rail */}
          <div className="space-y-6">
            <div className="bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-950 text-white rounded-2xl p-5 shadow-md relative overflow-hidden">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400">Program Tabungan</h5>
                    <h4 className="font-extrabold text-xs text-emerald-300 uppercase tracking-tight">Tips Motivasi Anak Hemat</h4>
                  </div>
                </div>

                <div className="space-y-3 pt-2 text-xs">
                  <div className="flex gap-2.5 items-start">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/25 text-emerald-200 flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">1</span>
                    <p className="text-slate-300 leading-relaxed">
                      <strong className="text-white">Target Visual:</strong> Bantu anak memilih impian (sepeda, mainan, buku) agar mereka termotivasi menabung untuk tujuan yang nyata.
                    </p>
                  </div>
                  <div className="flex gap-2.5 items-start">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/25 text-emerald-200 flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">2</span>
                    <p className="text-slate-300 leading-relaxed">
                      <strong className="text-white">Apresiasi Streak:</strong> Berikan badge virtual atau stiker fisik bagi anak yang menabung konsisten setiap minggu berturut-turut.
                    </p>
                  </div>
                  <div className="flex gap-2.5 items-start">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/25 text-emerald-200 flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">3</span>
                    <p className="text-slate-300 leading-relaxed">
                      <strong className="text-white">Rapat Orang Tua:</strong> Libatkan orang tua siswa untuk ikut memonitor dan memberikan hadiah tambahan jika target anak tercapai.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* List top savers */}
            <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4">
              <div>
                <h4 className="text-sm font-black text-slate-800 uppercase tracking-tight">🏆 Penabung Teladan</h4>
                <p className="text-[11px] text-slate-400">Siswa dengan akumulasi saldo tabungan tertinggi bulan ini.</p>
              </div>

              <div className="divide-y divide-slate-100">
                {accounts
                  .slice()
                  .sort((a, b) => b.saldo - a.saldo)
                  .slice(0, 4)
                  .map((acc, idx) => {
                    const colors = [
                      'text-amber-500 bg-amber-50 border-amber-100',
                      'text-slate-400 bg-slate-50 border-slate-100',
                      'text-amber-700 bg-amber-50/50 border-amber-100/50',
                      'text-indigo-500 bg-indigo-50 border-indigo-100'
                    ];
                    return (
                      <div key={`${acc.nisn}-${idx}`} className="py-3 flex items-center justify-between first:pt-0 last:pb-0">
                        <div className="flex items-center gap-3">
                          <span className={`w-6 h-6 rounded-lg flex items-center justify-center border font-black text-[10px] ${colors[idx] || 'text-slate-500 bg-slate-100 border-slate-200'}`}>
                            {idx + 1}
                          </span>
                          <div>
                            <span className="font-bold text-xs text-slate-800 block">{acc.namaSiswa}</span>
                            <span className="text-[9px] font-mono text-slate-400">{acc.kelas}</span>
                          </div>
                        </div>
                        <span className="text-xs font-black text-emerald-600 font-mono">{formatIDR(acc.saldo)}</span>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. DAFTAR REKENING / BUKU TABUNGAN SISWA */}
      {activeSubTab === 'rekening' && !selectedNisn && (
        <div className="bg-white border border-slate-150 rounded-2xl overflow-hidden shadow-xs print:hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-slate-150 bg-slate-50 text-left">
                  <th className="py-3.5 px-5 text-[10px] font-black uppercase text-slate-400 tracking-wider">Nama Siswa / NISN</th>
                  <th className="py-3.5 px-4 text-[10px] font-black uppercase text-slate-400 tracking-wider">Kelas</th>
                  <th className="py-3.5 px-4 text-[10px] font-black uppercase text-slate-400 tracking-wider">Total Setoran</th>
                  <th className="py-3.5 px-4 text-[10px] font-black uppercase text-slate-400 tracking-wider">Total Penarikan</th>
                  <th className="py-3.5 px-4 text-[10px] font-black uppercase text-slate-400 tracking-wider">Saldo Aktif</th>
                  <th className="py-3.5 px-4 text-[10px] font-black uppercase text-slate-400 tracking-wider">Lencana</th>
                  <th className="py-3.5 px-5 text-[10px] font-black uppercase text-slate-400 tracking-wider text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <PiggyBank className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-500">Siswa Tidak Ditemukan</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Coba ubah kata kunci pencarian atau kelas filter Anda.</p>
                    </td>
                  </tr>
                ) : (
                  filteredAccounts.map((acc, idx) => {
                    const badges = getStudentBadges(acc);
                    return (
                      <tr key={`${acc.nisn}-${idx}`} className="hover:bg-slate-50/40 transition-colors">
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-8.5 h-8.5 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                              {acc.namaSiswa.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <span className="font-extrabold text-xs text-slate-800 hover:text-emerald-600 block transition-colors cursor-pointer" onClick={() => setSelectedNisn(acc.nisn)}>
                                {acc.namaSiswa}
                              </span>
                              <span className="text-[9px] font-mono text-slate-400 block mt-0.5">NISN: {acc.nisn}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          <span className="text-xs font-bold text-slate-600">{acc.kelas || 'N/A'}</span>
                        </td>
                        <td className="py-4 px-4 text-xs font-mono font-bold text-slate-500">
                          {formatIDR(acc.totalSetor)}
                        </td>
                        <td className="py-4 px-4 text-xs font-mono font-bold text-slate-400">
                          {formatIDR(acc.totalTarik)}
                        </td>
                        <td className="py-4 px-4">
                          <span className="text-xs font-black font-mono text-emerald-600">{formatIDR(acc.saldo)}</span>
                        </td>
                        <td className="py-4 px-4">
                          <div className="flex gap-1">
                            {badges.length === 0 ? (
                              <span className="text-[10px] text-slate-300 italic font-medium">Belum ada</span>
                            ) : (
                              badges.map(b => (
                                <span 
                                  key={b.title} 
                                  title={`${b.title}: ${b.desc}`} 
                                  className="w-5.5 h-5.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center text-xs shadow-xs cursor-help"
                                >
                                  {b.icon}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-5 text-right">
                          <button
                            onClick={() => setSelectedNisn(acc.nisn)}
                            className="px-3 py-1.5 hover:bg-emerald-50 text-emerald-600 hover:text-emerald-700 rounded-lg border border-slate-100 text-[10px] font-black uppercase transition-all flex items-center gap-1 cursor-pointer inline-flex"
                          >
                            <span>Rincian Buku</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. RIWAYAT TRANSAKSI TABUNGAN */}
      {activeSubTab === 'transaksi' && !selectedNisn && (
        <div className="bg-white border border-slate-150 rounded-2xl overflow-hidden shadow-xs print:hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-slate-150 bg-slate-50 text-left">
                  <th className="py-3.5 px-5 text-[10px] font-black uppercase text-slate-400 tracking-wider">Tanggal</th>
                  <th className="py-3.5 px-4 text-[10px] font-black uppercase text-slate-400 tracking-wider">Siswa</th>
                  <th className="py-3.5 px-4 text-[10px] font-black uppercase text-slate-400 tracking-wider">Jenis</th>
                  <th className="py-3.5 px-4 text-[10px] font-black uppercase text-slate-400 tracking-wider">Kategori</th>
                  <th className="py-3.5 px-4 text-[10px] font-black uppercase text-slate-400 tracking-wider">Jumlah Transaksi</th>
                  <th className="py-3.5 px-4 text-[10px] font-black uppercase text-slate-400 tracking-wider">Keterangan</th>
                  <th className="py-3.5 px-5 text-[10px] font-black uppercase text-slate-400 tracking-wider text-right">Petugas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <Clock className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-500">Tidak Ada Riwayat Transaksi</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {semesterScopeMode === 'active' && semesterPeriod && transactions.length > 0
                          ? `Belum ada transaksi tabungan pada Semester ${semesterPeriod.semester} TP ${semesterPeriod.tahunPelajaran} (${semesterPeriod.dateRangeLabel}).`
                          : 'Belum ada transaksi setoran atau penarikan yang terdaftar.'}
                      </p>
                      {semesterScopeMode === 'active' && onToggleSemesterScope && transactions.length > 0 && (
                        <button
                          type="button"
                          onClick={onToggleSemesterScope}
                          className="mt-3 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Tampilkan Semua Periode ({transactions.length})
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map(tx => (
                    <tr key={tx.id} className="hover:bg-slate-50/30 transition-colors">
                      <td className="py-3 px-5">
                        <span className="text-xs font-semibold text-slate-500 block">{formatDate(tx.tanggal)}</span>
                        <span className="text-[9px] font-mono text-slate-400">{new Date(tx.tanggal).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-6.5 h-6.5 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-[10px]">
                            {tx.namaSiswa.substring(0, 1).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-xs text-slate-800 block leading-tight">{tx.namaSiswa}</span>
                            <span className="text-[8px] text-slate-400 font-mono">NISN: {tx.nisn}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {tx.tipe === 'setor' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md text-[10px] font-black uppercase tracking-wider border border-emerald-100">
                            <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                            <span>Setor</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-700 rounded-md text-[10px] font-black uppercase tracking-wider border border-amber-100">
                            <ArrowDownRight className="w-3 h-3 text-amber-600" />
                            <span>Tarik</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-xs font-semibold text-slate-600">{tx.kategori}</span>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <span className={`text-xs font-black ${tx.tipe === 'setor' ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {tx.tipe === 'setor' ? '+' : '-'} {formatIDR(tx.jumlah)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-xs text-slate-500 line-clamp-1 max-w-[200px]" title={tx.keterangan}>
                          {tx.keterangan}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right">
                        <span className="text-xs font-bold text-slate-500">{tx.petugas}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. TARGET IMPIAN ANAK (GOALS) */}
      {activeSubTab === 'impian' && !selectedNisn && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 print:hidden">
          {goals.map(g => {
            const pct = Math.round((g.nominalTerkumpul / g.nominalTarget) * 100);
            return (
              <div key={g.id} className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <Target className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-sm text-slate-800 tracking-tight leading-snug">{g.namaTarget}</h4>
                        <span className="text-[10px] text-slate-400 block mt-0.5">Pemilik: <strong className="text-slate-600">{g.namaSiswa || accounts.find(a => a.nisn === g.nisn)?.namaSiswa || 'Siswa'}</strong></span>
                      </div>
                    </div>

                    {g.status === 'tercapai' ? (
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-md text-[9px] font-black uppercase tracking-wider">
                        ✨ Tercapai
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-md text-[9px] font-black uppercase tracking-wider">
                        🎯 Aktif
                      </span>
                    )}
                  </div>

                  <p className="text-[10px] text-slate-400 font-medium">Tenggat Waktu: <strong className="text-slate-600">{formatDate(g.tenggatWaktu)}</strong></p>

                  <div className="space-y-1.5 pt-2">
                    <div className="flex justify-between text-xs font-bold text-slate-700">
                      <span>Terkumpul: <span className="text-emerald-600">{formatIDR(g.nominalTerkumpul)}</span></span>
                      <span className="text-slate-400">Target: {formatIDR(g.nominalTarget)}</span>
                    </div>
                    <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden relative border border-slate-200">
                      <div 
                        className={`h-full rounded-full transition-all duration-500 ${g.status === 'tercapai' ? 'bg-emerald-500' : 'bg-indigo-600'}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[9px] font-bold text-slate-400">
                      <span>Progress: {pct}%</span>
                      {g.status !== 'tercapai' && (
                        <span className="text-indigo-600">Sisa: {formatIDR(g.nominalTarget - g.nominalTerkumpul)}</span>
                      )}
                    </div>
                  </div>
                </div>

                {g.status !== 'tercapai' && (
                  <button
                    onClick={() => {
                      setSelectedNisn(g.nisn);
                      setActiveSubTab('rekening');
                    }}
                    className="w-full py-2 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 rounded-xl text-xs font-bold transition-all border border-slate-200 hover:border-emerald-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>Bantu Nabung Siswa</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 5. SUGGESTED PREMIUM FEATURES SECTION */}
      {activeSubTab === 'saran' && !selectedNisn && (
        <div className="space-y-6 print:hidden">
          {/* Main Hero Card for Ideas */}
          <div className="bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-900 border border-slate-800 text-white rounded-2xl p-6 sm:p-8 shadow-md relative overflow-hidden">
            <div className="absolute right-0 top-0 -mt-8 -mr-8 w-44 h-44 rounded-full bg-indigo-500/10 blur-2xl" />
            
            <div className="space-y-4 max-w-2xl relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 rounded-full text-[10px] font-black uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                <span>EduSave Premium Concept</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-100 uppercase tracking-tight">Masa Depan EduSave: Transformasi Digital Finansial Anak</h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Di bawah ini adalah beberapa konsep fitur terintegrasi yang kami rekomendasikan untuk Anda kembangkan di masa depan guna menyulap aplikasi tabungan biasa menjadi ekosistem literasi keuangan anak yang menyenangkan, aman, dan mendidik!
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Suggestion 1 */}
            <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4 hover:border-indigo-200 transition-all">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">1. Portal Akses Orang Tua</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Aplikasi mobile atau Telegram Bot khusus untuk orang tua siswa. Membantu orang tua menerima notifikasi real-time via WhatsApp/Telegram setiap kali anak mereka menyetor atau menarik uang di sekolah.
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">Dampak: Kepercayaan Wali Murid</span>
              </div>
            </div>

            {/* Suggestion 2 */}
            <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4 hover:border-indigo-200 transition-all">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">2. Gamifikasi "Savings Island"</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Modul belajar keuangan interaktif dengan animasi 2D, di mana anak-anak dapat membangun "pulau impian" mereka dengan koin yang mereka kumpulkan dari tabungan sekolah mereka. Hemat menjadi sebuah game seru!
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">Dampak: Motivasi Anak 200%</span>
              </div>
            </div>

            {/* Suggestion 3 */}
            <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4 hover:border-indigo-200 transition-all">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Coins className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">3. Kartu Tabungan Pintar QR</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Cetak kartu tabungan berukuran kartu ATM dengan QR Code unik untuk setiap siswa. Guru cukup memindai QR Code di kartu untuk membuka halaman transaksi tabungan siswa secara instan, menghemat waktu pencarian.
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-100">Dampak: Operasional Kilat</span>
              </div>
            </div>

            {/* Suggestion 4 */}
            <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4 hover:border-indigo-200 transition-all">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">4. Auto-Sinkronisasi Buku Nilai</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Menghubungkan program tabungan dengan rapor atau presensi kelas. Sebagai contoh, memberikan bonus tabungan "Bagi Hasil" otomatis senilai Rp5.000 jika anak mendapatkan nilai 100 atau rajin masuk kelas sebulan penuh.
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">Dampak: Belajar Lebih Giat</span>
              </div>
            </div>

            {/* Suggestion 5 */}
            <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4 hover:border-indigo-200 transition-all">
              <div className="w-10 h-10 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center shrink-0">
                <Info className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">5. AI Mentor Keuangan Anak</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Mengintegrasikan asisten AI (didukung Gemini API) yang memberikan masukan bersahabat khusus untuk anak-anak, seperti "Hai Ahmad, kamu tinggal menabung Rp10.000 lagi lho untuk beli sepeda impianmu! Semangat!"
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold text-pink-600 bg-pink-50 px-2 py-0.5 rounded-md border border-pink-100">Dampak: Edukasi Personal</span>
              </div>
            </div>

            {/* Suggestion 6 */}
            <div className="bg-gradient-to-br from-indigo-50 to-emerald-50 border border-indigo-100 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
              <div className="space-y-2">
                <span className="text-[9px] font-black uppercase text-indigo-700 tracking-widest block">Tertarik Membangun?</span>
                <h4 className="font-extrabold text-xs text-slate-800 leading-tight uppercase">Butuh bantuan mewujudkan ide-ide ini?</h4>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Anda dapat langsung mengobrol dan meminta saya untuk mengimplementasikan salah satu fitur di atas kapan saja! Beritahu saya fitur mana yang ingin Anda prioritaskan berikutnya.
                </p>
              </div>
              <button 
                onClick={() => alert('Fitur konsep ini dapat kami kembangkan bersama. Silakan ketikkan request Anda pada kolom chat asisten!')}
                className="w-full mt-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer text-center"
              >
                Hubungi Pengembang AI
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETAILED STUDENT PASSBOOK VIEW (WHEN Nisn SELECTED) */}
      {selectedNisn && selectedStudentAcc && (
        <div className="space-y-6">
          {/* Breadcrumb / Back button */}
          <div className="flex justify-between items-center print:hidden">
            <button
              onClick={() => setSelectedNisn(null)}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              ← Kembali ke Daftar Rekening
            </button>
            
            <div className="flex gap-2">
              <button
                onClick={handlePrintPassbook}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Buku Tabungan</span>
              </button>
            </div>
          </div>

          {/* Student Passbook Header */}
          <div className="bg-white border border-slate-150 rounded-2xl p-6 shadow-xs grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 flex flex-col sm:flex-row items-center sm:items-start gap-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-2xl border-2 border-emerald-200 shadow-sm shrink-0">
                {selectedStudentAcc.namaSiswa.substring(0, 2).toUpperCase()}
              </div>
              <div className="text-center sm:text-left space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 bg-slate-100 px-2 py-0.5 rounded">Buku Rekening Resmi</span>
                <h2 className="text-xl font-black text-slate-800 leading-snug">{selectedStudentAcc.namaSiswa}</h2>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 text-xs text-slate-500 font-medium">
                  <span>NISN: <strong className="font-bold text-slate-700">{selectedStudentAcc.nisn}</strong></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-300 hidden sm:inline" />
                  <span>Kelas: <strong className="font-bold text-slate-700">{selectedStudentAcc.kelas}</strong></span>
                </div>
              </div>
            </div>

            <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-4 flex flex-col justify-center text-center md:text-right">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800">Saldo Tabungan Saat Ini</span>
              <h2 className="text-2xl font-black text-emerald-600 mt-1 font-mono">{formatIDR(selectedStudentAcc.saldo)}</h2>
              <div className="flex justify-center md:justify-end gap-3 mt-1.5 text-[10px] font-bold text-slate-400">
                <span>Setor: {formatIDR(selectedStudentAcc.totalSetor)}</span>
                <span>Tarik: {formatIDR(selectedStudentAcc.totalTarik)}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left side: Goals and Badges */}
            <div className="space-y-6 md:col-span-1">
              {/* Badges / Awards */}
              <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4">
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight">🏆 Lencana Pencapaian</h4>
                  <p className="text-[10px] text-slate-400">Apresiasi khusus kebiasaan rajin menabung.</p>
                </div>

                <div className="space-y-3">
                  {getStudentBadges(selectedStudentAcc).length === 0 ? (
                    <div className="text-center py-6 text-slate-400">
                      <p className="text-xs font-bold">Belum Ada Lencana</p>
                      <p className="text-[10px] mt-0.5 text-slate-400">Ayo mulai menabung untuk membuka lencana pertamamu!</p>
                    </div>
                  ) : (
                    getStudentBadges(selectedStudentAcc).map(b => (
                      <div key={b.title} className="flex gap-3 p-3 bg-slate-50/50 border border-slate-100 rounded-xl items-start">
                        <span className="text-2xl shrink-0">{b.icon}</span>
                        <div>
                          <h5 className="font-bold text-xs text-slate-800">{b.title}</h5>
                          <p className="text-[10px] text-slate-400 leading-snug mt-0.5">{b.desc}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Goals list */}
              <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex justify-between items-center">
                  <div>
                    <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight">🎯 Target Impian</h4>
                    <p className="text-[10px] text-slate-400">Target tabungan khusus siswa.</p>
                  </div>
                  <button
                    onClick={() => {
                      setGoalNisn(selectedStudentAcc.nisn);
                      setShowGoalModal(true);
                    }}
                    className="p-1.5 hover:bg-emerald-50 text-emerald-600 rounded-lg border border-slate-100 transition-all cursor-pointer"
                    title="Tambah Target Impian"
                  >
                    <PlusCircle className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-4">
                  {selectedStudentGoals.length === 0 ? (
                    <div className="text-center py-6 text-slate-400">
                      <p className="text-xs font-bold">Belum Ada Target</p>
                      <p className="text-[10px] mt-0.5 text-slate-400">Siswa belum mengatur target impian khusus.</p>
                    </div>
                  ) : (
                    selectedStudentGoals.map(g => {
                      const pct = Math.round((g.nominalTerkumpul / g.nominalTarget) * 100);
                      return (
                        <div key={g.id} className="p-3 bg-slate-50/40 border border-slate-100 rounded-xl space-y-2">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-slate-700">{g.namaTarget}</span>
                            {g.status === 'tercapai' ? (
                              <span className="text-[8px] px-1 bg-emerald-100 text-emerald-800 border border-emerald-200 rounded">Selesai</span>
                            ) : (
                              <span className="text-[8px] px-1 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded">Aktif</span>
                            )}
                          </div>
                          
                          <div className="space-y-1">
                            <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                            </div>
                            <div className="flex justify-between text-[9px] text-slate-400 font-bold">
                              <span>Terkumpul: {formatIDR(g.nominalTerkumpul)}</span>
                              <span>Target: {formatIDR(g.nominalTarget)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Right side: Detailed ledger log */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex justify-between items-center">
                  <div>
                    <h4 className="text-sm font-black text-slate-800 uppercase tracking-tight">📜 Riwayat Transaksi Rekening</h4>
                    <p className="text-[11px] text-slate-400">Daftar mutasi setoran & penarikan di buku tabungan ini.</p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setTargetNisn(selectedStudentAcc.nisn);
                        setTxModalType('setor');
                        setShowTxModal(true);
                      }}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer"
                    >
                      Setor
                    </button>
                    <button
                      onClick={() => {
                        setTargetNisn(selectedStudentAcc.nisn);
                        setTxModalType('tarik');
                        setShowTxModal(true);
                      }}
                      className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer"
                    >
                      Tarik
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-left">
                        <th className="py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tanggal</th>
                        <th className="py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Jenis</th>
                        <th className="py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Kategori</th>
                        <th className="py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Jumlah</th>
                        <th className="py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Keterangan</th>
                        <th className="py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-right">Petugas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {selectedStudentTxs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                            Belum ada riwayat mutasi keuangan.
                          </td>
                        </tr>
                      ) : (
                        selectedStudentTxs.map(tx => (
                          <tr key={tx.id} className="hover:bg-slate-50/50">
                            <td className="py-3">
                              <span className="text-xs font-semibold text-slate-600 block">{formatDate(tx.tanggal)}</span>
                              <span className="text-[9px] font-mono text-slate-400">{new Date(tx.tanggal).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                            </td>
                            <td className="py-3">
                              {tx.tipe === 'setor' ? (
                                <span className="text-[10px] font-black text-emerald-600 uppercase tracking-wider">SETOR</span>
                              ) : (
                                <span className="text-[10px] font-black text-amber-600 uppercase tracking-wider">TARIK</span>
                              )}
                            </td>
                            <td className="py-3 text-xs font-semibold text-slate-600">
                              {tx.kategori}
                            </td>
                            <td className="py-3 font-mono text-xs font-black">
                              <span className={tx.tipe === 'setor' ? 'text-emerald-600' : 'text-amber-600'}>
                                {tx.tipe === 'setor' ? '+' : '-'} {formatIDR(tx.jumlah)}
                              </span>
                            </td>
                            <td className="py-3 text-xs text-slate-500 max-w-[150px] truncate" title={tx.keterangan}>
                              {tx.keterangan}
                            </td>
                            <td className="py-3 text-right text-xs text-slate-500 font-bold">
                              {tx.petugas}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* PRINT ONLY LAYOUT FOR THE PASSBOOK */}
          <div className="hidden print:block space-y-6 p-6 bg-white" id="print-passbook-container">
            <div className="text-center space-y-2 pb-6 border-b-2 border-double border-black">
              <h1 className="text-xl font-extrabold uppercase tracking-tight">BUKU TABUNGAN SISWA</h1>
              <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-600">EduSave - X-Degan EDU Terintegrasi</h2>
              <p className="text-[9px] text-slate-400">Dicetak pada: {new Date().toLocaleDateString('id-ID')} - {new Date().toLocaleTimeString('id-ID')}</p>
            </div>

            <div className="grid grid-cols-2 gap-4 text-[10px] py-4 border-b border-slate-200">
              <div>
                <p>Nama Lengkap: <strong className="font-bold">{selectedStudentAcc.namaSiswa}</strong></p>
                <p>NISN: <strong className="font-bold">{selectedStudentAcc.nisn}</strong></p>
                <p>Kelas: <strong className="font-bold">{selectedStudentAcc.kelas}</strong></p>
              </div>
              <div className="text-right">
                <p>Total Deposit: <strong className="font-bold">{formatIDR(selectedStudentAcc.totalSetor)}</strong></p>
                <p>Total Penarikan: <strong className="font-bold">{formatIDR(selectedStudentAcc.totalTarik)}</strong></p>
                <p className="text-emerald-600">Saldo Akhir: <strong className="font-bold">{formatIDR(selectedStudentAcc.saldo)}</strong></p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider mb-2">Daftar Mutasi Transaksi Tabungan</h3>
              <table className="w-full border-collapse border border-black text-[9px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black p-2 text-left">No</th>
                    <th className="border border-black p-2 text-left">Tanggal</th>
                    <th className="border border-black p-2 text-left">Transaksi</th>
                    <th className="border border-black p-2 text-left">Kategori</th>
                    <th className="border border-black p-2 text-left">Jumlah (Rp)</th>
                    <th className="border border-black p-2 text-left">Keterangan</th>
                    <th className="border border-black p-2 text-right">Petugas</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedStudentTxs.map((tx, idx) => (
                    <tr key={tx.id}>
                      <td className="border border-black p-2">{idx + 1}</td>
                      <td className="border border-black p-2">{formatDate(tx.tanggal)}</td>
                      <td className="border border-black p-2 uppercase font-bold">{tx.tipe === 'setor' ? 'SETORAN' : 'PENARIKAN'}</td>
                      <td className="border border-black p-2">{tx.kategori}</td>
                      <td className="border border-black p-2 font-bold font-mono">{tx.tipe === 'setor' ? '+' : '-'} {formatIDR(tx.jumlah)}</td>
                      <td className="border border-black p-2">{tx.keterangan}</td>
                      <td className="border border-black p-2 text-right">{tx.petugas}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-20 grid grid-cols-2 gap-4 text-center text-xs">
              <div>
                <p className="mb-14">Mengetahui Orang Tua / Wali</p>
                <div className="border-t border-slate-300 w-44 mx-auto pt-1 font-bold">.........................................</div>
              </div>
              <div>
                <p className="mb-14">Petugas Administrasi Sekolah</p>
                <div className="border-t border-slate-300 w-44 mx-auto pt-1 font-bold">{currentUserName}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TRANSACTION MODAL (SETOR / TARIK) */}
      {showTxModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-150 space-y-4 animate-scale-in">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <PiggyBank className="w-5 h-5 text-emerald-600" />
                <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">
                  Transaksi {txModalType === 'setor' ? 'Setoran Tunai' : 'Penarikan Tunai'}
                </h4>
              </div>
              <button 
                onClick={() => {
                  setShowTxModal(false);
                  resetTxForm();
                }}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddTransactionSubmit} className="space-y-4">
              {/* Select target student (Searchable) */}
              <div className="space-y-1.5 relative">
                <label className="block text-[10px] font-black uppercase text-slate-400">Pilih Siswa / Rekening</label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Ketik nama siswa..."
                    value={studentSearchQuery}
                    onChange={(e) => {
                      setStudentSearchQuery(e.target.value);
                      setIsStudentDropdownOpen(true);
                      const matched = accounts.find(a => a.namaSiswa.toLowerCase() === e.target.value.toLowerCase());
                      if (matched) {
                        setTargetNisn(matched.nisn);
                      } else {
                        setTargetNisn('');
                      }
                    }}
                    onFocus={() => setIsStudentDropdownOpen(true)}
                    onBlur={() => {
                      setTimeout(() => setIsStudentDropdownOpen(false), 200);
                    }}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-150 rounded-xl text-xs font-bold text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                    required
                  />
                  {targetNisn && (
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md">
                      Terpilih
                    </span>
                  )}
                </div>

                {/* Dropdown with matching student names */}
                {isStudentDropdownOpen && (
                  <div className="absolute left-0 right-0 z-50 mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100">
                    {accounts.filter(a => 
                      a.namaSiswa.toLowerCase().includes(studentSearchQuery.toLowerCase()) ||
                      a.nisn.includes(studentSearchQuery) ||
                      a.kelas.toLowerCase().includes(studentSearchQuery.toLowerCase())
                    ).length === 0 ? (
                      <div className="p-3 text-center text-xs text-slate-400 font-medium">
                        Siswa tidak ditemukan
                      </div>
                    ) : (
                      accounts.filter(a => 
                        a.namaSiswa.toLowerCase().includes(studentSearchQuery.toLowerCase()) ||
                        a.nisn.includes(studentSearchQuery) ||
                        a.kelas.toLowerCase().includes(studentSearchQuery.toLowerCase())
                      ).map((a, idx) => (
                        <div
                          key={`${a.nisn}-${idx}`}
                          onMouseDown={() => {
                            setTargetNisn(a.nisn);
                            setStudentSearchQuery(a.namaSiswa);
                            setIsStudentDropdownOpen(false);
                          }}
                          className={`p-3 text-xs flex justify-between items-center cursor-pointer transition-colors hover:bg-slate-50 ${
                            targetNisn === a.nisn ? 'bg-emerald-50/50' : ''
                          }`}
                        >
                          <div>
                            <span className="font-extrabold text-slate-800 block">{a.namaSiswa}</span>
                            <span className="text-[10px] text-slate-400 block font-semibold">NISN: {a.nisn} | Kelas: {a.kelas}</span>
                          </div>
                          <span className="text-[10px] font-mono font-black text-emerald-600">
                            Rp {a.saldo.toLocaleString('id-ID')}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Amount input */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase text-slate-400">Jumlah Uang (Rp)</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-xs text-slate-400">Rp</span>
                  <input
                    type="text"
                    value={txAmount}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^0-9]/g, '');
                      setTxAmount(digits ? parseInt(digits).toLocaleString('id-ID') : '');
                    }}
                    placeholder="Contoh: 50.000"
                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-150 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                    required
                  />
                </div>
              </div>

              {/* Category */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase text-slate-400">Kategori / Tujuan</label>
                <select
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-150 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                >
                  <option value="Tabungan Utama">Tabungan Utama</option>
                  <option value="Karya Wisata">Karya Wisata (Outbound)</option>
                  <option value="Tabungan Hari Raya">Tabungan Hari Raya</option>
                  <option value="Perlengkapan Sekolah">Perlengkapan Sekolah (Buku/Seragam)</option>
                  <option value="Kurban">Kurban Bersama</option>
                </select>
              </div>

              {/* Note */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase text-slate-400">Keterangan Tambahan</label>
                <textarea
                  value={txNote}
                  onChange={(e) => setTxNote(e.target.value)}
                  placeholder="Keterangan transaksi..."
                  rows={2}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-150 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/15"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowTxModal(false);
                    resetTxForm();
                  }}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  Simpan Transaksi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SAVE GOAL / TARGET IMPIAN MODAL */}
      {showGoalModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-150 space-y-4 animate-scale-in">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-indigo-600" />
                <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">
                  Target Impian Baru Anak
                </h4>
              </div>
              <button 
                onClick={() => {
                  setShowGoalModal(false);
                  setGoalName('');
                  setGoalTarget('');
                  setGoalDeadline('');
                }}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddGoalSubmit} className="space-y-4">
              {/* Select target student (Searchable) */}
              <div className="space-y-1.5 relative">
                <label className="block text-[10px] font-black uppercase text-slate-400">Pilih Siswa</label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Ketik nama siswa..."
                    value={goalStudentSearchQuery}
                    onChange={(e) => {
                      setGoalStudentSearchQuery(e.target.value);
                      setIsGoalStudentDropdownOpen(true);
                      const matched = accounts.find(a => a.namaSiswa.toLowerCase() === e.target.value.toLowerCase());
                      if (matched) {
                        setGoalNisn(matched.nisn);
                      } else {
                        setGoalNisn('');
                      }
                    }}
                    onFocus={() => setIsGoalStudentDropdownOpen(true)}
                    onBlur={() => {
                      setTimeout(() => setIsGoalStudentDropdownOpen(false), 200);
                    }}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-150 rounded-xl text-xs font-bold text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                    required
                  />
                  {goalNisn && (
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[10px] font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                      Terpilih
                    </span>
                  )}
                </div>

                {/* Dropdown with matching student names */}
                {isGoalStudentDropdownOpen && (
                  <div className="absolute left-0 right-0 z-50 mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100">
                    {accounts.filter(a => 
                      a.namaSiswa.toLowerCase().includes(goalStudentSearchQuery.toLowerCase()) ||
                      a.nisn.includes(goalStudentSearchQuery) ||
                      a.kelas.toLowerCase().includes(goalStudentSearchQuery.toLowerCase())
                    ).length === 0 ? (
                      <div className="p-3 text-center text-xs text-slate-400 font-medium">
                        Siswa tidak ditemukan
                      </div>
                    ) : (
                      accounts.filter(a => 
                        a.namaSiswa.toLowerCase().includes(goalStudentSearchQuery.toLowerCase()) ||
                        a.nisn.includes(goalStudentSearchQuery) ||
                        a.kelas.toLowerCase().includes(goalStudentSearchQuery.toLowerCase())
                      ).map((a, idx) => (
                        <div
                          key={`${a.nisn}-${idx}`}
                          onMouseDown={() => {
                            setGoalNisn(a.nisn);
                            setGoalStudentSearchQuery(a.namaSiswa);
                            setIsGoalStudentDropdownOpen(false);
                          }}
                          className={`p-3 text-xs flex justify-between items-center cursor-pointer transition-colors hover:bg-slate-50 ${
                            goalNisn === a.nisn ? 'bg-indigo-50/50' : ''
                          }`}
                        >
                          <div>
                            <span className="font-extrabold text-slate-800 block">{a.namaSiswa}</span>
                            <span className="text-[10px] text-slate-400 block font-semibold">NISN: {a.nisn} | Kelas: {a.kelas}</span>
                          </div>
                          <span className="text-[10px] font-mono font-black text-slate-400">
                            Kelas {a.kelas}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Goal name */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase text-slate-400">Nama Impian (Target)</label>
                <input
                  type="text"
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  placeholder="Contoh: Sepeda Baru, Sepatu Adidas, Kurban Kambing"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-150 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                  required
                />
              </div>

              {/* Goal target value */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase text-slate-400">Biaya / Nominal Target (Rp)</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-xs text-slate-400">Rp</span>
                  <input
                    type="text"
                    value={goalTarget}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^0-9]/g, '');
                      setGoalTarget(digits ? parseInt(digits).toLocaleString('id-ID') : '');
                    }}
                    placeholder="Contoh: 500.000"
                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-150 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                    required
                  />
                </div>
              </div>

              {/* Deadline */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase text-slate-400">Tenggat Waktu</label>
                <input
                  type="date"
                  value={goalDeadline}
                  onChange={(e) => setGoalDeadline(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-150 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                  required
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowGoalModal(false);
                    setGoalName('');
                    setGoalTarget('');
                    setGoalDeadline('');
                  }}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  Buat Target Impian
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUPABASE SQL GUIDE & CONFIG ASSISTANT MODAL */}
      {showSqlGuide && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 print:hidden overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-indigo-600" />
                <h3 className="font-extrabold text-base text-slate-800">Panduan Integrasi Supabase</h3>
              </div>
              <button
                onClick={() => setShowSqlGuide(false)}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs text-slate-600 leading-relaxed">
              {/* Status Section */}
              <div className="p-4 bg-slate-50 border border-slate-150 rounded-2xl space-y-2">
                <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">Status Koneksi</h4>
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${isSupabase ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                  <span className="font-bold text-slate-700">
                    {isSupabase ? 'Terkoneksi ke Supabase' : 'Menggunakan Penyimpanan Lokal (Offline)'}
                  </span>
                </div>
                {!isSupabase && (
                  <p className="text-[11px] text-slate-500 leading-normal">
                    Aplikasi saat ini berjalan offline menggunakan LocalStorage. Untuk menyimpan data ke Supabase, masukkan kredensial Anda di file <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-rose-600">.env</code> atau panel <strong className="text-slate-800">Settings &rarr; Secrets</strong> di AI Studio.
                  </p>
                )}
              </div>

              {/* Step by Step instructions */}
              <div className="space-y-2">
                <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[10px]">Langkah-langkah Integrasi:</h4>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-slate-600 font-medium">
                  <li>Buat project baru di dashboard <a href="https://supabase.com" target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline font-bold">Supabase</a>.</li>
                  <li>Buka <strong className="text-slate-700">Project Settings &rarr; API</strong>, salin <strong className="text-slate-700">Project URL</strong> dan <strong className="text-slate-700">anon public API key</strong>.</li>
                  <li>Masukkan ke variabel lingkungan di AI Studio:
                    <ul className="list-disc list-inside ml-4 mt-1 font-mono text-[10px] bg-slate-50 p-2 rounded-lg border border-slate-150 text-slate-700 space-y-1">
                      <li>VITE_SUPABASE_URL = <span className="text-slate-500">"[URL Supabase Anda]"</span></li>
                      <li>VITE_SUPABASE_ANON_KEY = <span className="text-slate-500">"[Anon Key Supabase Anda]"</span></li>
                    </ul>
                  </li>
                  <li>Buka <strong className="text-slate-700">SQL Editor</strong> di dashboard Supabase, klik <strong className="text-slate-700">New Query</strong>, lalu tempelkan dan jalankan skrip SQL di bawah ini:</li>
                </ol>
              </div>

              {/* SQL Script Box */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="block text-[10px] font-black uppercase text-slate-400">Skrip SQL Setup Database</label>
                  <button 
                    onClick={() => {
                      const code = document.getElementById('supabase-sql-code')?.innerText;
                      if (code) {
                        navigator.clipboard.writeText(code);
                        setToast({
                          show: true,
                          message: 'Skrip SQL disalin ke papan klip!',
                          type: 'success'
                        });
                      }
                    }}
                    className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold bg-indigo-50 px-2 py-1 rounded-md cursor-pointer"
                  >
                    Salin Skrip
                  </button>
                </div>
                <pre 
                  id="supabase-sql-code"
                  className="bg-slate-950 text-slate-100 font-mono text-[10px] p-4 rounded-2xl overflow-x-auto max-h-48 overflow-y-auto whitespace-pre border border-slate-800"
                >{SQL_SUPABASE_FULL_MIGRATION}</pre>
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSqlGuide(false)}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer text-center"
              >
                Saya Mengerti & Tutup
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
