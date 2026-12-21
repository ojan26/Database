import React, { useState, useEffect, useMemo } from 'react';
import { HariLibur } from '../types';
import {
  isSupabaseConfigured,
  getSupabaseClient,
  fetchHariLiburFromSupabase,
  upsertHariLiburToSupabase,
  deleteHariLiburFromSupabase,
  generateZanId,
  subscribeHariLiburRealtime,
  SQL_HARI_LIBUR_TABLE_EDITOR
} from '../lib/supabase';
import { enqueueOfflineAction } from '../lib/offlineDb';
import {
  Calendar as CalendarIcon,
  CalendarDays,
  Plus,
  Trash2,
  Edit,
  Check,
  X,
  Copy,
  Search,
  ChevronLeft,
  ChevronRight,
  Database,
  Info,
  AlertCircle,
  CheckCircle,
  RefreshCw,
  Sparkles,
  Table as TableIcon,
  Clock,
  CalendarRange,
  Bookmark,
  CheckCircle2,
  CalendarCheck2
} from 'lucide-react';

interface HariLiburManagerProps {
  currentUserRole?: string;
}

export default function HariLiburManager({ currentUserRole = 'Admin' }: HariLiburManagerProps) {
  const DEFAULT_NPSN = '20530923';

  // Data states
  const [holidays, setHolidays] = useState<HariLibur[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // View state: 'calendar' | 'table' | 'sql_script'
  const [activeTab, setActiveTab] = useState<'calendar' | 'table' | 'sql_script'>('calendar');

  // Calendar navigation state
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  });

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterYear, setFilterYear] = useState<string>(() => String(new Date().getFullYear()));

  // Modal Add / Edit state
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<HariLibur>({
    id: '',
    nama: '',
    tanggal: '',
    npsn: DEFAULT_NPSN,
    keterangan: ''
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Delete modal state
  const [holidayToDelete, setHolidayToDelete] = useState<HariLibur | null>(null);

  // SQL Script copied state
  const [copiedSql, setCopiedSql] = useState(false);

  // Quick holiday templates
  const QUICK_TEMPLATES = [
    { nama: 'Tahun Baru Masehi', ket: 'Libur Nasional' },
    { nama: 'Hari Raya Idul Fitri', ket: 'Libur Hari Raya Keagamaan' },
    { nama: 'Cuti Bersama Hari Raya', ket: 'Cuti Bersama Pemerintah' },
    { nama: 'Hari Raya Idul Adha', ket: 'Libur Hari Raya Keagamaan' },
    { nama: 'Hari Kemerdekaan RI (17 Agustus)', ket: 'Libur Nasional' },
    { nama: 'Tahun Baru Islam (1 Muharram)', ket: 'Libur Nasional' },
    { nama: 'Maulid Nabi Muhammad SAW', ket: 'Libur Nasional' },
    { nama: 'Isra Mi\'raj Nabi Muhammad SAW', ket: 'Libur Nasional' },
    { nama: 'Libur Akhir Semester Ganjil', ket: 'Agenda Kalender Pendidikan' },
    { nama: 'Libur Akhir Semester Genap', ket: 'Agenda Kalender Pendidikan' },
    { nama: 'Libur Awal Ramadhan', ket: 'Agenda Sekolah' }
  ];

  // Load holidays from Supabase
  const loadHolidays = async () => {
    setIsLoading(true);
    try {
      const data = await fetchHariLiburFromSupabase();
      setHolidays(data);
    } catch (err: any) {
      console.error('Error loading hari libur:', err);
      setNotification({ type: 'error', message: 'Gagal memuat data hari libur dari Supabase.' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadHolidays();
    if (!isSupabaseConfigured()) return;
    const channel = subscribeHariLiburRealtime(() => {
      loadHolidays();
    });
    return () => {
      const client = getSupabaseClient();
      if (client && channel) {
        client.removeChannel(channel);
      }
    };
  }, []);

  // Show temporary notification
  const showToast = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  // Open add modal with new ID and optional preselected date
  const openAddModal = (initialDate?: string) => {
    const targetDate = initialDate || selectedDateStr || (() => {
      const d = new Date();
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    })();

    const newId = generateZanId(holidays);
    setFormData({
      id: newId,
      nama: '',
      tanggal: targetDate,
      npsn: DEFAULT_NPSN,
      keterangan: ''
    });
    setIsEditing(false);
    setFormError(null);
    setShowModal(true);
  };

  // Open edit modal
  const openEditModal = (item: HariLibur) => {
    setFormData({ ...item });
    setIsEditing(true);
    setFormError(null);
    setShowModal(true);
  };

  // Handle form submit (Save or Update)
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Validation
    const idTrimmed = formData.id.trim().toUpperCase();
    const namaTrimmed = formData.nama.trim();
    const tanggalTrimmed = formData.tanggal.trim();
    const npsnTrimmed = (formData.npsn || DEFAULT_NPSN).trim();

    if (!idTrimmed) {
      setFormError('ID Hari Libur (ZAN_XXXX) wajib diisi.');
      return;
    }

    // Ensure format is ZAN_XXXX with 4 digits or text
    if (!idTrimmed.startsWith('ZAN_')) {
      setFormError('Format ID harus diawali dengan "ZAN_" diikuti 4 digit angka unik (Contoh: ZAN_1024).');
      return;
    }

    if (!namaTrimmed) {
      setFormError('Nama Hari Libur wajib diisi.');
      return;
    }

    if (!tanggalTrimmed) {
      setFormError('Tanggal libur wajib dipilih.');
      return;
    }

    setIsSaving(true);
    const payload: HariLibur = {
      id: idTrimmed,
      nama: namaTrimmed,
      tanggal: tanggalTrimmed,
      npsn: npsnTrimmed || DEFAULT_NPSN,
      keterangan: formData.keterangan.trim(),
      createdAt: new Date().toISOString()
    };

    try {
      await upsertHariLiburToSupabase(payload);
      await loadHolidays();

      setShowModal(false);
      setSelectedDateStr(tanggalTrimmed);
      showToast('success', isEditing ? 'Hari libur berhasil diperbarui di Supabase!' : 'Hari libur baru berhasil disimpan ke Supabase!');
    } catch (err: any) {
      console.error('Save error:', err);
      if (err?.code !== 'TABLE_NOT_FOUND') {
        await enqueueOfflineAction({ type: 'hari_libur', action: isEditing ? 'update' : 'create', payload }).catch(() => {});
        setShowModal(false);
        setSelectedDateStr(tanggalTrimmed);
        showToast('success', 'Disimpan lokal & masuk antrian sinkron ke Cloud Supabase.');
      } else {
        setFormError(err.message || 'Gagal menyimpan ke Supabase.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Handle delete
  const handleDeleteConfirm = async () => {
    if (!holidayToDelete) return;
    const target = holidayToDelete;
    setIsSaving(true);
    try {
      await deleteHariLiburFromSupabase(target.id);
      await loadHolidays();
      setHolidayToDelete(null);
      showToast('success', `Hari libur "${target.nama}" berhasil dihapus.`);
    } catch (err: any) {
      console.error('Delete error:', err);
      if (err?.code !== 'TABLE_NOT_FOUND') {
        await enqueueOfflineAction({ type: 'hari_libur', action: 'delete', payload: target }).catch(() => {});
        setHolidays((prev) => prev.filter((h) => h.id !== target.id));
        setHolidayToDelete(null);
        showToast('success', `Dihapus lokal & masuk antrian sinkron hapus ke Cloud Supabase.`);
      } else {
        showToast('error', err.message || 'Gagal menghapus data dari Supabase.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Copy SQL script
  const handleCopySql = () => {
    navigator.clipboard.writeText(SQL_HARI_LIBUR_TABLE_EDITOR);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  // Calendar Calculations
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth(); // 0-indexed (0: Jan, 11: Dec)

  const monthNamesIndo = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const daysOfWeek = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

  // Fast map lookup for holidays by date
  const holidayMap = useMemo(() => {
    const map = new Map<string, HariLibur[]>();
    holidays.forEach(h => {
      if (h.tanggal) {
        const existing = map.get(h.tanggal) || [];
        existing.push(h);
        map.set(h.tanggal, existing);
      }
    });
    return map;
  }, [holidays]);

  // Days in month calculation
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);
    const numDays = lastDayOfMonth.getDate();

    // In JS, getDay() returns 0 for Sunday, 1 for Monday ... 6 for Saturday
    // We want Monday as index 0, Sunday as index 6
    let startingDayOfWeek = firstDayOfMonth.getDay() - 1;
    if (startingDayOfWeek === -1) startingDayOfWeek = 6; // Sunday becomes 6

    const days: {
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isSunday: boolean;
      isSaturday: boolean;
      holidays: HariLibur[];
    }[] = [];

    // Previous month padding days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const pDay = prevMonthLastDay - i;
      const prevDate = new Date(year, month - 1, pDay);
      const yyyy = prevDate.getFullYear();
      const mm = String(prevDate.getMonth() + 1).padStart(2, '0');
      const dd = String(pDay).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;
      const isSun = prevDate.getDay() === 0;
      const isSat = prevDate.getDay() === 6;

      days.push({
        dateStr,
        dayNumber: pDay,
        isCurrentMonth: false,
        isToday: false,
        isSunday: isSun,
        isSaturday: isSat,
        holidays: holidayMap.get(dateStr) || []
      });
    }

    // Current month days
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    for (let d = 1; d <= numDays; d++) {
      const yyyy = year;
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;
      const dayDate = new Date(year, month, d);
      const isSun = dayDate.getDay() === 0;
      const isSat = dayDate.getDay() === 6;

      days.push({
        dateStr,
        dayNumber: d,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        isSunday: isSun,
        isSaturday: isSat,
        holidays: holidayMap.get(dateStr) || []
      });
    }

    // Next month padding days to complete 35 or 42 grid slots
    const totalSlots = days.length <= 35 ? 35 : 42;
    const remaining = totalSlots - days.length;
    for (let n = 1; n <= remaining; n++) {
      const nextDate = new Date(year, month + 1, n);
      const yyyy = nextDate.getFullYear();
      const mm = String(nextDate.getMonth() + 1).padStart(2, '0');
      const dd = String(n).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;
      const isSun = nextDate.getDay() === 0;
      const isSat = nextDate.getDay() === 6;

      days.push({
        dateStr,
        dayNumber: n,
        isCurrentMonth: false,
        isToday: false,
        isSunday: isSun,
        isSaturday: isSat,
        holidays: holidayMap.get(dateStr) || []
      });
    }

    return days;
  }, [year, month, holidayMap]);

  // Filtered holidays for Table View
  const filteredHolidays = useMemo(() => {
    return holidays.filter(h => {
      const matchSearch = !searchTerm || 
        h.nama.toLowerCase().includes(searchTerm.toLowerCase()) ||
        h.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (h.keterangan && h.keterangan.toLowerCase().includes(searchTerm.toLowerCase()));
      
      const matchYear = !filterYear || filterYear === 'Semua' || h.tanggal.startsWith(filterYear);
      return matchSearch && matchYear;
    }).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  }, [holidays, searchTerm, filterYear]);

  // Unique years from holiday list
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    const currentYr = new Date().getFullYear();
    years.add(String(currentYr - 1));
    years.add(String(currentYr));
    years.add(String(currentYr + 1));
    years.add(String(currentYr + 2));
    holidays.forEach(h => {
      if (h.tanggal) {
        const y = h.tanggal.substring(0, 4);
        if (y) years.add(y);
      }
    });
    return Array.from(years).sort();
  }, [holidays]);

  // Holidays in current displayed calendar month
  const currentMonthHolidays = useMemo(() => {
    const mm = String(month + 1).padStart(2, '0');
    const prefix = `${year}-${mm}`;
    return holidays
      .filter(h => h.tanggal.startsWith(prefix))
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  }, [holidays, year, month]);

  // Holidays for the selected date
  const selectedDateHolidays = useMemo(() => {
    if (!selectedDateStr) return [];
    return holidayMap.get(selectedDateStr) || [];
  }, [selectedDateStr, holidayMap]);

  // Formatted date string for selected date
  const selectedDateFormatted = useMemo(() => {
    if (!selectedDateStr) return '';
    const d = new Date(selectedDateStr);
    if (isNaN(d.getTime())) return selectedDateStr;
    return d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }, [selectedDateStr]);

  return (
    <div id="hari-libur-manager" className="space-y-6 animate-fade-in">
      {/* Top Header Card */}
      <div className="bg-white p-5 md:p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start md:items-center gap-4">
          <div className="p-3 bg-gradient-to-br from-rose-50 to-rose-100/60 rounded-2xl text-rose-600 border border-rose-200/80 shadow-xs shrink-0">
            <CalendarDays className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg font-black text-slate-900 tracking-tight">
                Pengaturan Kalender Hari Libur
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200">
                NPSN {DEFAULT_NPSN || '20530923'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Supabase Connected
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-1">
              Atur hari libur nasional, keagamaan, dan cuti bersama. Presensi QR X-Degan otomatis membaca data ini agar tidak membuat status Alpa.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={loadHolidays}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold border border-slate-200 transition-all cursor-pointer disabled:opacity-50"
            title="Segarkan data dari Supabase"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>

          <button
            onClick={() => openAddModal(selectedDateStr)}
            className="flex items-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm shadow-rose-500/25 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Hari Libur</span>
          </button>
        </div>
      </div>

      {/* Notification Toast */}
      {notification && (
        <div
          className={`p-4 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 animate-fade-in ${
            notification.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-2">
        <div className="flex gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200/80 w-fit">
          <button
            onClick={() => setActiveTab('calendar')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'calendar'
                ? 'bg-white text-rose-700 shadow-xs border border-slate-200/60'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarIcon className="w-4 h-4 text-rose-600" />
            <span>Tampilan Kalender Interaktif</span>
          </button>

          <button
            onClick={() => setActiveTab('table')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'table'
                ? 'bg-white text-rose-700 shadow-xs border border-slate-200/60'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TableIcon className="w-4 h-4 text-slate-600" />
            <span>Tabel & Daftar Libur ({holidays.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('sql_script')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'sql_script'
                ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/60'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-4 h-4 text-indigo-600" />
            <span>Script SQL Table Editor</span>
          </button>
        </div>

        {/* Holiday count pill */}
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
          <span className="bg-rose-50 text-rose-700 px-3 py-1.5 rounded-xl border border-rose-200/70 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500"></span>
            Total Terdaftar: {holidays.length} Hari Libur
          </span>
        </div>
      </div>

      {/* TAB 1: CALENDAR VIEW */}
      {activeTab === 'calendar' && (
        <div className="space-y-5">
          {/* Calendar Control Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Month & Year Selectors */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1 bg-slate-100/80 border border-slate-200 rounded-xl p-1">
                <button
                  onClick={() => setCurrentDate(new Date(year, month - 1, 1))}
                  className="p-2 rounded-lg hover:bg-white text-slate-700 hover:shadow-xs transition-all cursor-pointer"
                  title="Bulan Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    const today = new Date();
                    setCurrentDate(today);
                    const yyyy = today.getFullYear();
                    const mm = String(today.getMonth() + 1).padStart(2, '0');
                    const dd = String(today.getDate()).padStart(2, '0');
                    setSelectedDateStr(`${yyyy}-${mm}-${dd}`);
                  }}
                  className="px-3 py-1 text-xs font-bold text-slate-700 hover:bg-white rounded-lg transition-all cursor-pointer"
                >
                  Hari Ini
                </button>
                <button
                  onClick={() => setCurrentDate(new Date(year, month + 1, 1))}
                  className="p-2 rounded-lg hover:bg-white text-slate-700 hover:shadow-xs transition-all cursor-pointer"
                  title="Bulan Berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Month Dropdown */}
              <select
                value={month}
                onChange={(e) => setCurrentDate(new Date(year, parseInt(e.target.value), 1))}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-black text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
              >
                {monthNamesIndo.map((name, idx) => (
                  <option key={name} value={idx}>{name}</option>
                ))}
              </select>

              {/* Year Dropdown */}
              <select
                value={year}
                onChange={(e) => setCurrentDate(new Date(parseInt(e.target.value), month, 1))}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-black text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
              >
                {availableYears.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            {/* Quick Month Stat & Legend */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200/70">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                  <span className="text-slate-700 font-bold">Hari Libur</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                  <span className="text-slate-700 font-bold">Hari Ini</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-200"></span>
                  <span className="text-slate-700 font-bold">Minggu</span>
                </span>
              </div>

              <span className="text-xs font-black text-rose-700 bg-rose-50 px-3.5 py-2 rounded-xl border border-rose-200 flex items-center gap-1.5">
                <CalendarRange className="w-4 h-4 text-rose-600" />
                {currentMonthHolidays.length} Libur di {monthNamesIndo[month]}
              </span>
            </div>
          </div>

          {/* Split Screen Layout: Calendar Grid (Left) + Detail Inspector (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT: CALENDAR GRID (8 cols on lg) */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              {/* Month Header Banner */}
              <div className="bg-slate-50/90 px-5 py-3 border-b border-slate-200/80 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                  <h3 className="text-sm font-black text-slate-800 tracking-tight">
                    {monthNamesIndo[month]} {year}
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400 font-medium hidden sm:inline-block">
                  Klik tanggal untuk memilih atau menambahkan hari libur
                </span>
              </div>

              {/* Days of Week Header */}
              <div className="grid grid-cols-7 border-b border-slate-200/80 bg-slate-100/50 text-center text-xs font-black uppercase tracking-wider py-3">
                {daysOfWeek.map((day, idx) => (
                  <div
                    key={day}
                    className={idx === 6 ? 'text-rose-600' : idx === 5 ? 'text-amber-600' : 'text-slate-600'}
                  >
                    <span className="hidden sm:inline">{day}</span>
                    <span className="sm:hidden">{day.slice(0, 3)}</span>
                  </div>
                ))}
              </div>

              {/* Calendar Grid 7 columns */}
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 bg-slate-100/30">
                {calendarDays.map((item, idx) => {
                  const hasHoliday = item.holidays.length > 0;
                  const isSelected = item.dateStr === selectedDateStr;

                  return (
                    <div
                      key={`${item.dateStr}-${idx}`}
                      onClick={() => setSelectedDateStr(item.dateStr)}
                      onDoubleClick={() => {
                        setSelectedDateStr(item.dateStr);
                        if (hasHoliday) {
                          openEditModal(item.holidays[0]);
                        } else {
                          openAddModal(item.dateStr);
                        }
                      }}
                      className={`min-h-[110px] p-2 transition-all cursor-pointer relative group flex flex-col justify-between ${
                        !item.isCurrentMonth
                          ? 'bg-slate-50/50 text-slate-300'
                          : hasHoliday
                          ? 'bg-rose-50/60 hover:bg-rose-100/70 text-slate-800'
                          : item.isSunday
                          ? 'bg-rose-50/20 hover:bg-rose-50/40 text-rose-700'
                          : 'bg-white hover:bg-slate-50/80 text-slate-700'
                      } ${
                        isSelected
                          ? 'ring-2 ring-rose-500 ring-inset z-20 shadow-xs'
                          : ''
                      } ${
                        item.isToday && !isSelected
                          ? 'ring-1.5 ring-indigo-500/80 ring-inset z-10'
                          : ''
                      }`}
                    >
                      {/* Top Bar of Cell: Day Number & Indicators */}
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-xs font-black w-6 h-6 flex items-center justify-center rounded-full transition-transform ${
                            isSelected
                              ? 'bg-rose-600 text-white shadow-xs scale-105'
                              : item.isToday
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : hasHoliday
                              ? 'bg-rose-200/90 text-rose-900 font-black'
                              : item.isSunday
                              ? 'text-rose-600'
                              : item.isCurrentMonth
                              ? 'text-slate-800'
                              : 'text-slate-300'
                          }`}
                        >
                          {item.dayNumber}
                        </span>

                        {item.isToday && (
                          <span className="text-[8px] font-black text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded uppercase tracking-wider">
                            Hari Ini
                          </span>
                        )}

                        {/* Quick add icon when hovering empty day */}
                        {!hasHoliday && item.isCurrentMonth && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDateStr(item.dateStr);
                              openAddModal(item.dateStr);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-all"
                            title="Tambah Hari Libur di tanggal ini"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Holiday Pills Inside Cell */}
                      <div className="space-y-1 my-1.5 overflow-y-auto max-h-[58px] pr-0.5">
                        {item.holidays.map(h => (
                          <div
                            key={h.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDateStr(item.dateStr);
                              openEditModal(h);
                            }}
                            className="bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-1.5 py-1 text-[10px] font-black leading-snug shadow-2xs transition-all cursor-pointer"
                            title={`[${h.id}] ${h.nama} - ${h.keterangan || 'Hari Libur Resmi'}`}
                          >
                            <div className="flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0"></span>
                              <span className="truncate">{h.nama}</span>
                            </div>
                            <span className="text-[8px] font-mono text-rose-200/90 block truncate">{h.id}</span>
                          </div>
                        ))}
                      </div>

                      {/* Bottom Status / Cell Footer */}
                      <div className="text-[9px] font-bold text-right">
                        {hasHoliday ? (
                          <span className="text-[9px] font-black text-rose-700 bg-rose-100/90 px-1.5 py-0.5 rounded-md">
                            LIBUR
                          </span>
                        ) : item.isSunday && item.isCurrentMonth ? (
                          <span className="text-[8px] font-semibold text-rose-400">
                            Ahad
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT: DETAIL INSPECTOR & MONTHLY LIST (4 cols on lg) */}
            <div className="lg:col-span-4 space-y-4">
              {/* Selected Date Inspector Card */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                      <CalendarCheck2 className="w-3.5 h-3.5" />
                      Detail Tanggal Terpilih
                    </span>
                    <span className="text-[11px] font-mono text-slate-300">
                      {selectedDateStr}
                    </span>
                  </div>
                  <h4 className="text-sm font-black mt-1.5 text-white">
                    {selectedDateFormatted || 'Pilih salah satu tanggal'}
                  </h4>
                </div>

                <div className="p-4 space-y-3">
                  {selectedDateHolidays.length > 0 ? (
                    <div className="space-y-3">
                      {selectedDateHolidays.map(h => (
                        <div key={h.id} className="p-3.5 bg-rose-50/80 border border-rose-200 rounded-xl space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-mono text-[10px] font-black bg-rose-200/80 text-rose-900 px-2 py-0.5 rounded border border-rose-300/80">
                                {h.id}
                              </span>
                              <h5 className="font-black text-xs text-rose-950 mt-1.5 leading-snug">
                                {h.nama}
                              </h5>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => openEditModal(h)}
                                className="p-1.5 bg-white hover:bg-rose-100 text-rose-700 rounded-lg border border-rose-200 transition-colors cursor-pointer"
                                title="Ubah Hari Libur"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setHolidayToDelete(h)}
                                className="p-1.5 bg-white hover:bg-rose-100 text-rose-700 rounded-lg border border-rose-200 transition-colors cursor-pointer"
                                title="Hapus Hari Libur"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="text-[11px] text-slate-600 space-y-1 pt-1 border-t border-rose-150">
                            <div><strong>NPSN:</strong> <span className="font-mono">{h.npsn || DEFAULT_NPSN}</span></div>
                            {h.keterangan && (
                              <div><strong>Keterangan:</strong> {h.keterangan}</div>
                            )}
                          </div>
                        </div>
                      ))}

                      <button
                        onClick={() => openAddModal(selectedDateStr)}
                        className="w-full py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5 text-rose-600" />
                        <span>Tambah Libur Lain di Tanggal Ini</span>
                      </button>
                    </div>
                  ) : (
                    <div className="text-center py-4 space-y-2.5">
                      <div className="w-10 h-10 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mx-auto">
                        <CalendarIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-700">Tidak ada hari libur di tanggal ini</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Tanggal ini dihitung sebagai hari sekolah / efektif normal.
                        </p>
                      </div>
                      <button
                        onClick={() => openAddModal(selectedDateStr)}
                        className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Jadikan Hari Libur</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Monthly Summary List Card */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-150 flex items-center justify-between bg-slate-50/80">
                  <h4 className="text-xs font-black uppercase text-slate-800 tracking-tight flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5 text-rose-600" />
                    Hari Libur {monthNamesIndo[month]} ({currentMonthHolidays.length})
                  </h4>
                  <span className="text-[10px] font-mono text-slate-400 font-bold">{year}</span>
                </div>

                <div className="p-3 max-h-[320px] overflow-y-auto divide-y divide-slate-100">
                  {currentMonthHolidays.length === 0 ? (
                    <div className="text-center py-6 text-slate-400 text-xs">
                      Tidak ada hari libur terdaftar di bulan {monthNamesIndo[month]} {year}.
                    </div>
                  ) : (
                    currentMonthHolidays.map(h => {
                      const d = new Date(h.tanggal);
                      const dayName = !isNaN(d.getTime())
                        ? d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })
                        : h.tanggal;

                      return (
                        <div
                          key={h.id}
                          onClick={() => setSelectedDateStr(h.tanggal)}
                          className={`py-2.5 px-2 rounded-xl transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            selectedDateStr === h.tanggal ? 'bg-rose-50/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] font-black text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200/60">
                                {dayName}
                              </span>
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {h.nama}
                              </p>
                            </div>
                            <span className="text-[10px] font-mono text-slate-400 block ml-0.5 mt-0.5">{h.id}</span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModal(h);
                              }}
                              className="p-1 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
                              title="Ubah"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setHolidayToDelete(h);
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TABLE & LIST VIEW */}
      {activeTab === 'table' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Cari ID ZAN_XXXX, nama hari libur, atau keterangan..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500 font-semibold"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-500">Tahun:</label>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500"
              >
                <option value="Semua">Semua Tahun</option>
                {availableYears.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            {filteredHolidays.length === 0 ? (
              <div className="py-16 text-center">
                <div className="w-12 h-12 bg-rose-50 text-rose-400 rounded-full flex items-center justify-center mx-auto mb-3">
                  <CalendarDays className="w-6 h-6" />
                </div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">Belum Ada Data Hari Libur</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  Belum ada data hari libur yang terdaftar untuk filter ini. Klik tombol Tambah untuk membuat entri baru.
                </p>
                <button
                  onClick={() => openAddModal()}
                  className="mt-4 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Hari Libur Sekarang
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-4 w-12 text-center">No</th>
                      <th className="py-3.5 px-4">ID Unik (ZAN)</th>
                      <th className="py-3.5 px-4">Tanggal Libur</th>
                      <th className="py-3.5 px-4">Nama Hari Libur</th>
                      <th className="py-3.5 px-4">NPSN Sekolah</th>
                      <th className="py-3.5 px-4">Keterangan</th>
                      <th className="py-3.5 px-4 text-center w-28">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredHolidays.map((item, index) => {
                      const d = new Date(item.tanggal);
                      const formattedDateIndo = !isNaN(d.getTime())
                        ? d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
                        : item.tanggal;

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4 text-center font-bold text-slate-400">{index + 1}</td>
                          
                          {/* ID UNIK */}
                          <td className="py-3.5 px-4 font-mono font-black text-rose-700 whitespace-nowrap">
                            <span className="bg-rose-50 border border-rose-200/80 px-2 py-0.5 rounded text-[11px]">
                              {item.id}
                            </span>
                          </td>

                          {/* TANGGAL */}
                          <td className="py-3.5 px-4 font-bold text-slate-800 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
                              <span>{formattedDateIndo}</span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-400 ml-5 block">{item.tanggal}</span>
                          </td>

                          {/* NAMA LIBUR */}
                          <td className="py-3.5 px-4 font-extrabold text-slate-900">
                            {item.nama}
                          </td>

                          {/* NPSN */}
                          <td className="py-3.5 px-4 font-mono text-slate-600 font-semibold">
                            {item.npsn || DEFAULT_NPSN}
                          </td>

                          {/* KETERANGAN */}
                          <td className="py-3.5 px-4 text-slate-500 font-medium">
                            {item.keterangan || '-'}
                          </td>

                          {/* AKSI */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => openEditModal(item)}
                                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors cursor-pointer"
                                title="Ubah Data Libur"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setHolidayToDelete(item)}
                                className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition-colors cursor-pointer"
                                title="Hapus Data Libur"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SQL SCRIPT TABLE EDITOR */}
      {activeTab === 'sql_script' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight flex items-center gap-2">
                <Database className="w-4 h-4 text-indigo-600" />
                Script SQL Table Editor Supabase (Tabel: <code className="font-mono text-indigo-600">hari_libur</code>)
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                Jalankan script SQL ini di menu <strong>SQL Editor</strong> pada dashboard Supabase project Anda untuk membuat tabel hari libur lengkap dengan index dan format kolom resmi.
              </p>
            </div>

            <button
              onClick={handleCopySql}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all shadow-sm shadow-indigo-500/20 cursor-pointer shrink-0"
            >
              {copiedSql ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Script Berhasil Disalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Salin Script SQL</span>
                </>
              )}
            </button>
          </div>

          {/* SQL Code Box */}
          <div className="relative">
            <pre className="bg-slate-900 text-emerald-400 p-5 rounded-2xl font-mono text-xs overflow-x-auto leading-relaxed border border-slate-950 shadow-inner max-h-[420px]">
              <code>{SQL_HARI_LIBUR_TABLE_EDITOR}</code>
            </pre>
          </div>

          {/* Guide Steps */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-150">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
              <span className="text-xs font-black text-indigo-600">Langkah 1</span>
              <p className="text-xs font-bold text-slate-800">Buka Dashboard Supabase</p>
              <p className="text-[11px] text-slate-500">
                Masuk ke project Supabase Anda, lalu pilih tab <strong>SQL Editor</strong> di bilah navigasi sebelah kiri.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
              <span className="text-xs font-black text-indigo-600">Langkah 2</span>
              <p className="text-xs font-bold text-slate-800">Tempelkan Script SQL</p>
              <p className="text-[11px] text-slate-500">
                Klik <strong>New query</strong>, tempelkan (Paste) seluruh script SQL di atas ke dalam editor query.
              </p>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
              <span className="text-xs font-black text-indigo-600">Langkah 3</span>
              <p className="text-xs font-bold text-slate-800">Klik Tombol Run</p>
              <p className="text-[11px] text-slate-500">
                Klik tombol hijau <strong>Run</strong>. Tabel <code className="font-mono font-bold text-slate-700">hari_libur</code> akan langsung aktif dan terhubung ke aplikasi!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT HARI LIBUR */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 overflow-hidden transform transition-all">
            <form onSubmit={handleFormSubmit}>
              {/* Modal Header */}
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-black uppercase text-slate-900 tracking-tight flex items-center gap-2">
                  <span className="p-1.5 bg-rose-50 text-rose-600 rounded-lg">
                    <CalendarDays className="w-4 h-4" />
                  </span>
                  {isEditing ? 'Ubah Data Hari Libur' : 'Tambah Hari Libur Baru'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="p-1.5 hover:bg-slate-50 text-slate-400 hover:text-slate-600 rounded-xl cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                {formError && (
                  <div className="p-3.5 bg-rose-50 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* QUICK TEMPLATES PICKER */}
                {!isEditing && (
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                      Pilihan Cepat Template Hari Libur
                    </label>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1 bg-slate-50 border border-slate-200/80 rounded-xl">
                      {QUICK_TEMPLATES.map(tmpl => (
                        <button
                          key={tmpl.nama}
                          type="button"
                          onClick={() => setFormData(prev => ({
                            ...prev,
                            nama: tmpl.nama,
                            keterangan: tmpl.ket
                          }))}
                          className="px-2 py-1 bg-white hover:bg-rose-50 hover:text-rose-700 text-slate-700 border border-slate-200 text-[10px] font-bold rounded-lg transition-all cursor-pointer truncate"
                        >
                          {tmpl.nama}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* ID FORMAT ZAN_XXXX */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      ID Unik (Format ZAN_XXXX)
                    </label>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, id: generateZanId(holidays) }))}
                        className="text-[10px] text-indigo-600 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Acak Ulang ID
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="ZAN_1024"
                    value={formData.id}
                    onChange={(e) => setFormData({ ...formData, id: e.target.value.toUpperCase() })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-extrabold text-rose-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    ID unik dengan awalan <strong>ZAN_</strong> diikuti 4 digit angka otomatis.
                  </span>
                </div>

                {/* TANGGAL LIBUR */}
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    Tanggal Hari Libur
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.tanggal}
                    onChange={(e) => setFormData({ ...formData, tanggal: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                {/* NAMA HARI LIBUR */}
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    Nama Hari Libur
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Libur Hari Raya Idul Fitri 1447 H / Cuti Bersama"
                    value={formData.nama}
                    onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                {/* NPSN SEKOLAH */}
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    NPSN Sekolah (Default: 20530923)
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.npsn}
                    onChange={(e) => setFormData({ ...formData, npsn: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                {/* KETERANGAN */}
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                    Keterangan Tambahan (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Keterangan dispensasi atau agenda hari libur..."
                    value={formData.keterangan}
                    onChange={(e) => setFormData({ ...formData, keterangan: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-6 bg-slate-50 border-t border-slate-100 flex gap-3">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white font-bold py-2.5 rounded-xl text-xs transition-all shadow-sm shadow-rose-500/20 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{isSaving ? 'Menyimpan ke Supabase...' : isEditing ? 'Simpan Perubahan' : 'Simpan Hari Libur'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold rounded-xl text-xs transition-all cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS HARI LIBUR */}
      {holidayToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-150 space-y-4">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-black text-sm text-slate-900 uppercase tracking-tight">Hapus Hari Libur?</h4>
              <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                Apakah Anda yakin ingin menghapus hari libur <strong className="text-slate-800">"{holidayToDelete.nama}"</strong> (<span className="font-mono text-rose-600 font-bold">{holidayToDelete.tanggal}</span>)?
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setHolidayToDelete(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isSaving}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-sm shadow-rose-500/20"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Menghapus...' : 'Ya, Hapus'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
