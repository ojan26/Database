import React, { useState, useEffect, useMemo } from 'react';
import { Siswa, Guru, Kehadiran, HariLibur } from '../types';
import {
  isSupabaseConfigured,
  getSupabaseClient,
  fetchHariLiburFromSupabase,
  getLocalHariLibur,
  subscribeHariLiburRealtime,
  fetchAppSettingFromSupabase,
  subscribeAppSettingsRealtime,
} from '../lib/supabase';
import {
  AbsensiSheetConfig,
  DEFAULT_ATTENDANCE_SPREADSHEET_URL,
  fetchKehadiranFromSpreadsheet,
  inferAttendanceRole,
  loadAbsensiSheetConfig,
  saveAbsensiSheetConfigLocal,
} from '../lib/attendanceSheet';
import AbsensiSheetConfigCard from './AbsensiSheetConfigCard';
import {
  getOfflineStore,
  getOfflineStoreSync,
  saveOfflineStore
} from '../lib/offlineDb';
import {
  Search,
  FileSpreadsheet,
  Calendar,
  CalendarDays,
  CheckCircle,
  Clock,
  RefreshCw,
  Users,
  GraduationCap,
  ClipboardList,
  X,
  AlertCircle,
  FileDown,
  QrCode,
  MapPin,
  LogIn,
  LogOut,
  ExternalLink,
  Sliders,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  isDateInSemesterPeriod,
  resolveMonthForSemester,
  type SemesterPeriod,
} from '../utils/semesterUtils';

interface AbsensiRecapProps {
  siswaList: Siswa[];
  guruList: Guru[];
  userEmail: string;
  accessToken?: string;
  semesterPeriod?: SemesterPeriod;
  semesterScopeMode?: 'active' | 'all';
  onToggleSemesterScope?: () => void;
}

export default function AbsensiRecap({
  siswaList,
  guruList,
  userEmail,
  semesterPeriod,
  semesterScopeMode = 'active',
  onToggleSemesterScope,
}: AbsensiRecapProps) {
  const NPSN_TARGET = '20530923';

  // State for attendance records (Synchronous Instant Offline First)
  const [records, setRecords] = useState<Kehadiran[]>(() => {
    const cached = getOfflineStoreSync<Kehadiran>('kehadiran');
    if (cached && cached.length > 0) {
      return [...cached].sort((a, b) => {
        const dateCompare = (b.tanggal || '').localeCompare(a.tanggal || '');
        if (dateCompare !== 0) return dateCompare;
        const aTime = a.waktu || a.waktuAbsen || '';
        const bTime = b.waktu || b.waktuAbsen || '';
        return bTime.localeCompare(aTime);
      });
    }
    return [];
  });
  const [hariLiburList, setHariLiburList] = useState<HariLibur[]>(() => getLocalHariLibur());
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetConfig, setSheetConfig] = useState<AbsensiSheetConfig>(() => loadAbsensiSheetConfig());
  const [dataSource, setDataSource] = useState<'apps_script' | 'spreadsheet_gviz' | 'offline_cache'>('offline_cache');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [showSheetSettingsModal, setShowSheetSettingsModal] = useState(false);

  // Map for fast holiday lookup by date (YYYY-MM-DD)
  const holidayDatesMap = useMemo(() => {
    const map = new Map<string, HariLibur>();
    hariLiburList.forEach(h => {
      if (h.tanggal) {
        map.set(h.tanggal, h);
      }
    });
    return map;
  }, [hariLiburList]);

  // De-duplicate records by date, tipe, and person identifier
  const uniqueRecords = useMemo(() => {
    const seenKeys = new Set<string>();
    const uniqueList: Kehadiran[] = [];

    const cleanStr = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '').trim();

    // Sort by createdAt / waktuAbsen descending first so that the newest record is processed first
    const sorted = [...records].sort((a, b) => {
      const aCreated = a.createdAt || a.waktuAbsen || '';
      const bCreated = b.createdAt || b.waktuAbsen || '';
      return bCreated.localeCompare(aCreated);
    });

    for (const item of sorted) {
      const date = item.tanggal;
      const resolvedRole = item.role || inferAttendanceRole(item.kelas, item.nama, item.uidNisn || item.nisn || '', siswaList, guruList);
      const itemWithRole = item.role ? item : { ...item, role: resolvedRole };
      const tipe = itemWithRole.tipe || 'MASUK';
      const nameKey = cleanStr(itemWithRole.nama);
      const idKey = itemWithRole.id || '';
      const studentNisnKey = (itemWithRole as any).studentNisn || '';
      const uidKey = (itemWithRole as any).uid || '';
      const nisnKey = itemWithRole.nisn || '';
      const studentId = studentNisnKey || nisnKey || uidKey || '';

      const keyByName = `${date}_${tipe}_${resolvedRole}_name_${nameKey}`;
      const keyById = idKey && !idKey.startsWith('auto-') ? `${date}_${tipe}_${resolvedRole}_id_${idKey}` : '';
      const keyByNisn = studentId ? `${date}_${tipe}_${resolvedRole}_nisn_${studentId}` : '';

      let alreadySeen = false;
      if (seenKeys.has(keyByName)) alreadySeen = true;
      if (!alreadySeen && keyByNisn && seenKeys.has(keyByNisn)) alreadySeen = true;
      if (!alreadySeen && keyById && seenKeys.has(keyById)) alreadySeen = true;

      if (!alreadySeen) {
        seenKeys.add(keyByName);
        if (keyByNisn) seenKeys.add(keyByNisn);
        if (keyById) seenKeys.add(keyById);
        
        uniqueList.push(itemWithRole);
      }
    }

    // Sort: Date desc, Name asc
    uniqueList.sort((a, b) => {
      const dateCompare = b.tanggal.localeCompare(a.tanggal);
      if (dateCompare !== 0) return dateCompare;
      return a.nama.localeCompare(b.nama);
    });

    return uniqueList;
  }, [records, siswaList, guruList]);

  // Filter States
  const [recapMode, setRecapMode] = useState<'harian' | 'bulanan'>('harian');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('Semua');
  const [filterTipe, setFilterTipe] = useState<string>('MASUK');
  const [filterKelas, setFilterKelas] = useState<string>('1');
  const [filterDate, setFilterDate] = useState<string>(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  });
  const [filterMonth, setFilterMonth] = useState<string>(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${yyyy}-${mm}`;
  });

  // Records filtered to active semester period when semesterScopeMode === 'active'
  const scopedUniqueRecords = useMemo(() => {
    if (!semesterPeriod || semesterScopeMode !== 'active') return uniqueRecords;
    return uniqueRecords.filter((r) => isDateInSemesterPeriod(r.tanggal, semesterPeriod));
  }, [uniqueRecords, semesterPeriod, semesterScopeMode]);

  // Automatically snap filterMonth and filterDate into the newly selected semester window
  useEffect(() => {
    if (!semesterPeriod || semesterScopeMode !== 'active') return;
    const availableDates = uniqueRecords.map((r) => r.tanggal).filter(Boolean);
    const nextMonth = resolveMonthForSemester(filterMonth, semesterPeriod, availableDates);
    if (nextMonth !== filterMonth) {
      setFilterMonth(nextMonth);
    }

    const isCurrentDateInPeriod =
      filterDate &&
      filterDate >= semesterPeriod.startDate &&
      filterDate <= semesterPeriod.endDate;
    if (!isCurrentDateInPeriod) {
      const datesInPeriod = availableDates
        .filter((d) => d >= semesterPeriod.startDate && d <= semesterPeriod.endDate)
        .sort((a, b) => b.localeCompare(a));
      if (datesInPeriod.length > 0) {
        setFilterDate(datesInPeriod[0]);
      } else {
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        if (todayStr >= semesterPeriod.startDate && todayStr <= semesterPeriod.endDate) {
          setFilterDate(todayStr);
        } else {
          setFilterDate(semesterPeriod.startDate);
        }
      }
    }
  }, [semesterPeriod?.tahunPelajaran, semesterPeriod?.semester, semesterScopeMode, uniqueRecords.length]);

  // Helpers
  const getStatusCategory = (status: string) => {
    const s = (status || '').toLowerCase();
    if (s === 'hadir' || s === 'tepat waktu' || s === 'terlambat') {
      return 'hadir';
    }
    if (s === 'izin' || s === 'ijin') {
      return 'izin';
    }
    if (s === 'sakit') {
      return 'sakit';
    }
    return 'alpa';
  };

  const matchesClassFilter = (itemKelas: string | undefined, selectedKelas: string) => {
    if (!selectedKelas || selectedKelas === 'Semua') return true;
    if (!itemKelas) return false;
    const ik = itemKelas.trim().toLowerCase();
    const sk = selectedKelas.trim().toLowerCase();
    if (ik === sk) return true;
    if (sk === '1' || sk === 'kelas 1') {
      return ik === '1' || ik === 'kelas 1' || ik === '1-a' || ik === '1-b' || ik === '1 a' || ik === 'i' || ik.startsWith('1-') || ik.startsWith('1 ');
    }
    return ik.replace(/^kelas\s+/, '') === sk.replace(/^kelas\s+/, '');
  };

  const formatMonthIndo = (yearMonth: string) => {
    if (!yearMonth) return 'Semua Waktu';
    const [year, month] = yearMonth.split('-');
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const monthName = months[parseInt(month, 10) - 1] || month;
    return `${monthName} ${year}`;
  };

  // Generate list of unique classes for filtering (ignoring 'Umum' / 'Kelas Umum')
  const classOptions = useMemo(() => {
    const classes = new Set<string>();
    siswaList.forEach(s => {
      const cls = (s.kelas || '').trim();
      if (cls && cls !== '-' && cls !== 'Belum Ditentukan' && !cls.toLowerCase().includes('umum')) {
        classes.add(cls);
      }
    });
    // Include any custom classes from attendance records (excluding 'Umum' / 'Guru' / '-')
    uniqueRecords.forEach(r => {
      const cls = (r.kelas || '').trim();
      if (cls && cls !== '-' && cls !== 'Belum Ditentukan' && cls.toLowerCase() !== 'guru' && !cls.toLowerCase().includes('umum')) {
        classes.add(cls);
      }
    });

    const arr = Array.from(classes).filter(c => !c.toLowerCase().includes('umum'));
    if (arr.length === 0) {
      return ['1', '2', '3', '4', '5', '6'];
    }
    return arr.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  }, [siswaList, uniqueRecords]);

  // Load cached attendance records immediately on mount, then auto-fetch from Google Spreadsheet
  useEffect(() => {
    getOfflineStore<Kehadiran>('kehadiran').then((cached) => {
      if (cached && cached.length > 0) {
        const sorted = [...cached].sort((a, b) => {
          const dateCompare = (b.tanggal || '').localeCompare(a.tanggal || '');
          if (dateCompare !== 0) return dateCompare;
          const aTime = a.waktu || a.waktuAbsen || '';
          const bTime = b.waktu || b.waktuAbsen || '';
          return bTime.localeCompare(aTime);
        });
        setRecords(sorted);
      }
    }).catch(e => console.warn('Gagal membaca cache kehadiran:', e));

    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    let activeCfg = loadAbsensiSheetConfig();

    const bootstrapFetch = async () => {
      if (isSupabaseConfigured() && isOnline) {
        try {
          const remoteCfg = await fetchAppSettingFromSupabase<AbsensiSheetConfig>('absensi_sheet_config');
          if (remoteCfg && (remoteCfg.spreadsheetId || remoteCfg.webAppUrl)) {
            activeCfg = saveAbsensiSheetConfigLocal(remoteCfg);
            setSheetConfig(activeCfg);
          }
        } catch {
          // ignore cloud settings fetch failure and use local config
        }
      }
      if (isOnline) {
        loadAttendanceData(activeCfg);
      }
    };

    bootstrapFetch();

    if (!isSupabaseConfigured()) return;

    const channelHariLibur = subscribeHariLiburRealtime(() => {
      fetchHariLiburFromSupabase()
        .then((h) => {
          if (Array.isArray(h)) setHariLiburList(h);
        })
        .catch(() => {});
    });

    const channelAppSettings = subscribeAppSettingsRealtime((key, value) => {
      if (key === 'absensi_sheet_config' && value && typeof value === 'object') {
        const syncedCfg = saveAbsensiSheetConfigLocal(value as AbsensiSheetConfig);
        setSheetConfig(syncedCfg);
        loadAttendanceData(syncedCfg);
      }
    });

    return () => {
      const client = getSupabaseClient();
      if (client) {
        if (channelHariLibur) client.removeChannel(channelHariLibur);
        if (channelAppSettings) client.removeChannel(channelAppSettings);
      }
    };
  }, []);

  // Fetch attendance data from Google Spreadsheet (Web App Apps Script or direct GViz) & Hari Libur
  const loadAttendanceData = async (overrideCfg?: AbsensiSheetConfig) => {
    const activeCfg = overrideCfg || loadAbsensiSheetConfig();
    setSheetConfig(activeCfg);
    setIsLoading(true);
    setError(null);
    try {
      // Load holidays from Supabase in parallel
      fetchHariLiburFromSupabase()
        .then(h => {
          if (Array.isArray(h)) setHariLiburList(h);
        })
        .catch(e => console.warn('Hari libur background fetch warning:', e));

      let data: Kehadiran[] = [];
      try {
        const result = await fetchKehadiranFromSpreadsheet(activeCfg, {
          defaultNpsn: NPSN_TARGET,
          siswaList,
          guruList,
        });
        data = result.records;
        setDataSource(result.source);
        setLastSyncedAt(result.fetchedAt);
      } catch (sheetErr: any) {
        console.warn('Google Spreadsheet fetch error, checking offline cache:', sheetErr);
        const cached = await getOfflineStore<Kehadiran>('kehadiran');
        if (cached && cached.length > 0) {
          data = cached;
          setDataSource('offline_cache');
        } else {
          throw sheetErr;
        }
      }

      // Sort by tanggal descending, then waktu descending
      data.sort((a, b) => {
        const dateCompare = (b.tanggal || '').localeCompare(a.tanggal || '');
        if (dateCompare !== 0) return dateCompare;
        const aTime = a.waktu || a.waktuAbsen || '';
        const bTime = b.waktu || b.waktuAbsen || '';
        return bTime.localeCompare(aTime);
      });
      setRecords(data);
      // Persist to local offline storage
      await saveOfflineStore('kehadiran', data, 'id');
    } catch (err: any) {
      console.error('Error fetching attendance from Spreadsheet:', err);
      setError(err?.message || 'Gagal memuat data kehadiran dari Google Spreadsheet.');
    } finally {
      setIsLoading(false);
    }
  };

  // Export Filtered Data to Excel
  const handleExportExcel = () => {
    if (recapMode === 'harian') {
      if (filteredRecords.length === 0) {
        alert('Tidak ada data yang dapat diekspor.');
        return;
      }

      const dataToExport = filteredRecords.map((r, idx) => ({
        'No': idx + 1,
        'ID_Log': r.idLog || r.id || `LOG-${String(idx + 1).padStart(4, '0')}`,
        'NPSN': r.npsn || NPSN_TARGET,
        'UID_NISN': r.uidNisn || r.nisn || (r as any).studentNisn || (r as any).uid || '-',
        'Nama': r.nama || '-',
        'Kelas': r.kelas || '-',
        'Waktu_Timestamp': r.waktuTimestamp || r.timestampMs || r.waktuAbsen || '-',
        'Tanggal': r.tanggal || '-',
        'Bulan': r.bulan || (r.tanggal ? r.tanggal.slice(0, 7) : '-'),
        'Tipe': r.tipe || 'MASUK',
        'Status': r.status || 'Hadir',
        'Sesi': r.sesi || r.sesiLokasi || '-',
        'iddevice': r.iddevice || r.idDevice || '-'
      }));

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Kehadiran');

      const fileDateStr = filterDate || 'semua_tanggal';
      XLSX.writeFile(workbook, `Kehadiran_NPSN_${NPSN_TARGET}_${fileDateStr}.xlsx`);
    } else {
      if (monthlyGroups.length === 0) {
        alert('Tidak ada data yang dapat diekspor.');
        return;
      }

      const dataToExport = monthlyGroups.map((g, idx) => ({
        'No': idx + 1,
        'NISN / ID': g.id || '-',
        'Nama Siswa / Guru': g.nama,
        'Kategori': g.role,
        'Kelas': g.kelas,
        'Hadir (Hari)': g.hadirCount,
        'Izin (Hari)': g.izinCount,
        'Sakit (Hari)': g.sakitCount,
        'Alfa (Hari)': g.alpaCount,
        'Total Hari': g.totalDays,
        'Persentase Kehadiran': g.totalDays ? `${Math.round((g.hadirCount / g.totalDays) * 100)}%` : '0%'
      }));

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap Bulanan');

      const fileMonthStr = filterMonth || 'semua_bulan';
      XLSX.writeFile(workbook, `Rekap_Bulanan_NPSN_${NPSN_TARGET}_${fileMonthStr}.xlsx`);
    }
  };

  // Export Filtered Data to PDF
  const handleExportPDF = () => {
    try {
      const doc = new jsPDF({
        orientation: recapMode === 'harian' ? 'landscape' : 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      // Add report metadata and title
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(30, 41, 59); // slate-800
      
      const title = recapMode === 'harian' ? 'LAPORAN DATA KEHADIRAN' : 'LAPORAN REKAP ABSENSI BULANAN';
      doc.text(title, 14, 18);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text(`NPSN Sekolah: ${NPSN_TARGET}`, 14, 24);
      
      const periodText = recapMode === 'harian' 
        ? `Tanggal: ${filterDate || 'Semua Tanggal'} | Tipe: ${filterTipe}`
        : `Bulan: ${formatMonthIndo(filterMonth)}`;
      doc.text(periodText, 14, 29);
      doc.text(`Diunduh pada: ${new Date().toLocaleString('id-ID')}`, 14, 34);

      // Add a line separator
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.setLineWidth(0.5);
      doc.line(14, 38, recapMode === 'harian' ? 283 : 196, 38);

      // Add table
      if (recapMode === 'harian') {
        if (filteredRecords.length === 0) {
          alert('Tidak ada data yang dapat diekspor.');
          return;
        }

        const tableHeaders = [['No', 'ID Log', 'NPSN', 'UID/NISN', 'Nama Siswa', 'Kelas', 'Waktu / Tanggal', 'Tipe', 'Status', 'Sesi', 'ID Device']];
        const tableRows = filteredRecords.map((r, idx) => [
          idx + 1,
          r.idLog || r.id || `LOG-${String(idx + 1).padStart(4, '0')}`,
          r.npsn || NPSN_TARGET,
          r.uidNisn || r.nisn || (r as any).studentNisn || (r as any).uid || '-',
          r.nama,
          r.kelas || '-',
          r.waktuAbsen || `${r.tanggal} ${r.waktu || ''}`.trim(),
          r.tipe || 'MASUK',
          r.status,
          r.sesi || r.sesiLokasi || '-',
          r.iddevice || r.idDevice || '-'
        ]);

        autoTable(doc, {
          startY: 42,
          head: tableHeaders,
          body: tableRows,
          theme: 'striped',
          headStyles: { fillColor: [79, 70, 229] }, // indigo-600
          styles: { fontSize: 7.5, font: 'Helvetica' },
          columnStyles: {
            0: { cellWidth: 8, halign: 'center' },
            1: { cellWidth: 20 },
            2: { cellWidth: 18 },
            3: { cellWidth: 22 },
            4: { cellWidth: 40 },
            5: { cellWidth: 15 },
            6: { cellWidth: 32 },
            7: { cellWidth: 18, halign: 'center' },
            8: { cellWidth: 18, fontStyle: 'bold', halign: 'center' },
            9: { cellWidth: 22 },
            10: { cellWidth: 22 }
          }
        });
        
        const fileDateStr = filterDate || 'semua_tanggal';
        doc.save(`kehadiran_npsn_${NPSN_TARGET}_${fileDateStr}.pdf`);
      } else {
        if (monthlyGroups.length === 0) {
          alert('Tidak ada data yang dapat diekspor.');
          return;
        }

        const tableHeaders = [['No', 'Nama Lengkap', 'Kategori', 'Kelas', 'Hadir', 'Izin', 'Sakit', 'Alfa', 'Total', 'Persentase']];
        const tableRows = monthlyGroups.map((g, idx) => [
          idx + 1,
          g.nama,
          g.role,
          g.kelas,
          `${g.hadirCount} hr`,
          `${g.izinCount} hr`,
          `${g.sakitCount} hr`,
          `${g.alpaCount} hr`,
          `${g.totalDays} hr`,
          g.totalDays ? `${Math.round((g.hadirCount / g.totalDays) * 100)}%` : '0%'
        ]);

        autoTable(doc, {
          startY: 42,
          head: tableHeaders,
          body: tableRows,
          theme: 'striped',
          headStyles: { fillColor: [79, 70, 229] }, // indigo-600
          styles: { fontSize: 8, font: 'Helvetica' },
          columnStyles: {
            0: { cellWidth: 10, halign: 'center' },
            1: { cellWidth: 45 },
            2: { cellWidth: 20 },
            3: { cellWidth: 20 },
            4: { cellWidth: 15, halign: 'center' },
            5: { cellWidth: 15, halign: 'center' },
            6: { cellWidth: 15, halign: 'center' },
            7: { cellWidth: 15, halign: 'center' },
            8: { cellWidth: 15, halign: 'center' },
            9: { cellWidth: 18, halign: 'center', fontStyle: 'bold' }
          }
        });

        const fileMonthStr = filterMonth || 'semua_bulan';
        doc.save(`rekap_bulanan_npsn_${NPSN_TARGET}_${fileMonthStr}.pdf`);
      }
    } catch (err) {
      console.error('Error generating PDF:', err);
      alert('Terjadi kesalahan saat membuat PDF.');
    }
  };

  // Get unique dates that have attendance records to match students with
  const uniqueDates = useMemo(() => {
    // Get local date string instead of UTC to avoid timezone differences
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;
    
    if (recapMode === 'harian') {
      if (filterDate) {
        if (
          semesterPeriod &&
          semesterScopeMode === 'active' &&
          (filterDate < semesterPeriod.startDate || filterDate > semesterPeriod.endDate)
        ) {
          return new Set<string>();
        }
        return new Set([filterDate]);
      }
      return new Set([todayStr]);
    } else {
      // For bulanan, gather all unique dates in the selected month from the database
      const dates = new Set<string>();
      const targetMonth = filterMonth;
      scopedUniqueRecords.forEach(r => {
        if (r.tanggal && (!targetMonth || r.tanggal.startsWith(targetMonth))) {
          dates.add(r.tanggal);
        }
      });
      const isTodayInPeriod =
        !semesterPeriod ||
        semesterScopeMode !== 'active' ||
        (todayStr >= semesterPeriod.startDate && todayStr <= semesterPeriod.endDate);
      if (isTodayInPeriod && (!targetMonth || todayStr.startsWith(targetMonth))) {
        dates.add(todayStr);
      }
      return dates;
    }
  }, [scopedUniqueRecords, filterDate, filterMonth, recapMode, semesterPeriod, semesterScopeMode]);

  // Synthesize "Alpa" status records for students who don't have records on a given date
  const allRecordsWithAutoAlpa = useMemo(() => {
    const list = [...scopedUniqueRecords];
    
    const cleanStr = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '').trim();

    // Create a Set of existing student NISNs and names on each date to avoid duplicate synthesis
    const existingStudentNisnsByDate = new Set<string>();
    const existingStudentNamesByDate = new Set<string>();

    scopedUniqueRecords.forEach(r => {
      const isSiswa = r.role && r.role.toLowerCase() === 'siswa';
      if (isSiswa) {
        // Try to find student in siswaList by NISN first
        const studentByNisn = siswaList.find(s => 
          s.nisn === r.id ||
          (r as any).uid === s.nisn ||
          (r as any).studentNisn === s.nisn ||
          (r as any).nisn === s.nisn
        );

        if (studentByNisn) {
          existingStudentNisnsByDate.add(`${r.tanggal}_${studentByNisn.nisn}`);
        } else {
          // Fallback: match by name if we cannot find by NISN
          const studentByName = siswaList.find(s => cleanStr(s.nama) === cleanStr(r.nama));
          if (studentByName) {
            existingStudentNisnsByDate.add(`${r.tanggal}_${studentByName.nisn}`);
          } else {
            // If the name is not in siswaList, just track the name
            existingStudentNamesByDate.add(`${r.tanggal}_${cleanStr(r.nama)}`);
          }
        }
      }
    });

    // For each unique date, check every student in the master student list
    uniqueDates.forEach(date => {
      // 1. Cek apakah tanggal ini terdaftar sebagai Hari Libur di Supabase / Lokal
      const isHoliday = holidayDatesMap.has(date);
      
      // 2. Cek apakah hari Minggu
      const dateObj = new Date(date);
      const isSunday = !isNaN(dateObj.getTime()) && dateObj.getDay() === 0;

      // JIKA HARI LIBUR ATAU HARI MINGGU, JANGAN BUAT STATUS ALPA OTOMATIS!
      if (isHoliday || isSunday) {
        return; // Lewati sintesis alpa otomatis pada hari libur / akhir pekan
      }

      siswaList.forEach(student => {
        const hasRecord = existingStudentNisnsByDate.has(`${date}_${student.nisn}`) || 
                          existingStudentNamesByDate.has(`${date}_${cleanStr(student.nama)}`);
        
        if (!hasRecord) {
          // Synthesize an automatic Alpa record
          list.push({
            id: `auto-${student.nisn}-${date}`,
            npsn: NPSN_TARGET,
            nama: student.nama,
            role: 'Siswa',
            kelas: student.kelas || 'Belum Ditentukan',
            status: 'Alpa',
            tanggal: date,
            keterangan: 'Alpa Otomatis (Belum Absen)',
            createdAt: new Date().toISOString(),
            isAuto: true, // Custom flag to identify synthesized records
            studentNisn: student.nisn
          } as any);
        }
      });
    });

    // Final bulletproof de-duplication pass
    // Priority order:
    // 1. Real records (isAuto !== true) over automatic synthesized records (isAuto === true)
    // 2. Newer real records (via createdAt comparison)
    const combinedSorted = [...list].sort((a, b) => {
      const aAuto = !!(a as any).isAuto;
      const bAuto = !!(b as any).isAuto;
      if (aAuto !== bAuto) {
        return aAuto ? 1 : -1; // non-auto records first
      }
      const aCreated = a.createdAt || '';
      const bCreated = b.createdAt || '';
      return bCreated.localeCompare(aCreated);
    });

    const finalSeenKeys = new Set<string>();
    const finalUniqueList: Kehadiran[] = [];

    for (const item of combinedSorted) {
      const date = item.tanggal;
      const role = item.role || 'Siswa';
      const nameKey = cleanStr(item.nama);
      const studentId = (item as any).studentNisn || item.nisn || (item as any).uid || '';
      const idKey = item.id && !item.id.startsWith('auto-') ? item.id : '';

      const keyByName = `${date}_${role}_name_${nameKey}`;
      const keyByNisn = studentId ? `${date}_${role}_nisn_${studentId}` : '';
      const keyById = idKey ? `${date}_${role}_id_${idKey}` : '';

      let alreadySeen = false;
      if (finalSeenKeys.has(keyByName)) alreadySeen = true;
      if (!alreadySeen && keyByNisn && finalSeenKeys.has(keyByNisn)) alreadySeen = true;
      if (!alreadySeen && keyById && finalSeenKeys.has(keyById)) alreadySeen = true;

      if (!alreadySeen) {
        finalSeenKeys.add(keyByName);
        if (keyByNisn) finalSeenKeys.add(keyByNisn);
        if (keyById) finalSeenKeys.add(keyById);
        finalUniqueList.push(item);
      }
    }

    // Sort final list: Date desc, Role (Guru first then Siswa), Class asc, Name asc
    finalUniqueList.sort((a, b) => {
      const dateCompare = b.tanggal.localeCompare(a.tanggal);
      if (dateCompare !== 0) return dateCompare;
      
      // Guru first
      if (a.role === 'Guru' && b.role !== 'Guru') return -1;
      if (a.role !== 'Guru' && b.role === 'Guru') return 1;
      
      const classCompare = (a.kelas || '').localeCompare(b.kelas || '');
      if (classCompare !== 0) return classCompare;

      return a.nama.localeCompare(b.nama);
    });

    return finalUniqueList;
  }, [scopedUniqueRecords, uniqueDates, siswaList]);

  // Filter records based on active filters (For Harian view)
  const filteredRecords = useMemo(() => {
    return allRecordsWithAutoAlpa.filter(r => {
      // Exclude any 'Umum' class records
      if (r.kelas && r.kelas.toLowerCase().includes('umum')) return false;

      const term = searchTerm.toLowerCase().trim();
      const matchesSearch = !term || 
                            (r.nama && r.nama.toLowerCase().includes(term)) || 
                            (r.nisn && r.nisn.toLowerCase().includes(term)) ||
                            (r.uidNisn && r.uidNisn.toLowerCase().includes(term)) ||
                            (r.id && r.id.toLowerCase().includes(term)) ||
                            (r.idLog && r.idLog.toLowerCase().includes(term)) ||
                            (r.sesi && r.sesi.toLowerCase().includes(term)) ||
                            (r.sesiLokasi && r.sesiLokasi.toLowerCase().includes(term)) ||
                            (r.iddevice && r.iddevice.toLowerCase().includes(term)) ||
                            (r.idDevice && r.idDevice.toLowerCase().includes(term)) ||
                            (r.npsn && r.npsn.toLowerCase().includes(term)) ||
                            (r.kelas && r.kelas.toLowerCase().includes(term));
      const matchesStatus = filterStatus === 'Semua' || getStatusCategory(r.status) === getStatusCategory(filterStatus);
      const matchesTipe = filterTipe === 'Semua' || ((r.tipe || 'MASUK').toUpperCase() === filterTipe.toUpperCase());
      const matchesKelas = matchesClassFilter(r.kelas, filterKelas);
      const matchesDate = !filterDate || r.tanggal === filterDate;
      return matchesSearch && matchesStatus && matchesTipe && matchesKelas && matchesDate;
    });
  }, [allRecordsWithAutoAlpa, searchTerm, filterStatus, filterTipe, filterKelas, filterDate]);

  // Statistics calculation for Harian view
  const stats = useMemo(() => {
    const total = filteredRecords.length;
    if (total === 0) {
      return { total: 0, hadir: 0, sakit: 0, izin: 0, alpa: 0, percentage: '0%' };
    }
    const hadir = filteredRecords.filter(r => getStatusCategory(r.status) === 'hadir').length;
    const sakit = filteredRecords.filter(r => getStatusCategory(r.status) === 'sakit').length;
    const izin = filteredRecords.filter(r => getStatusCategory(r.status) === 'izin').length;
    const alpa = filteredRecords.filter(r => getStatusCategory(r.status) === 'alpa').length;
    const percentage = `${Math.round((hadir / total) * 100)}%`;

    return { total, hadir, sakit, izin, alpa, percentage };
  }, [filteredRecords]);

  // Monthly group aggregation
  const monthlyGroups = useMemo(() => {
    const targetMonth = filterMonth;
    
    // We filter all records with auto alpa by search, class and month
    const filteredForMonthly = allRecordsWithAutoAlpa.filter(r => {
      if (r.kelas && r.kelas.toLowerCase().includes('umum')) return false;

      const matchesSearch = r.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            (r.kelas && r.kelas.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesKelas = matchesClassFilter(r.kelas, filterKelas);
      const matchesMonth = !targetMonth || r.tanggal.startsWith(targetMonth);
      return matchesSearch && matchesKelas && matchesMonth;
    });

    const groups: { [key: string]: {
      id: string;
      nama: string;
      role: string;
      kelas: string;
      hadirCount: number;
      izinCount: number;
      sakitCount: number;
      alpaCount: number;
      totalDays: number;
    } } = {};

    filteredForMonthly.forEach(r => {
      const cleanStr = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '').trim();
      let personId = '';
      let personName = r.nama;
      let personKelas = r.kelas || '-';

      if (r.role && r.role.toLowerCase() === 'siswa') {
        const student = siswaList.find(s => 
          s.nisn === r.id ||
          (r as any).uid === s.nisn ||
          (r as any).studentNisn === s.nisn ||
          (r as any).nisn === s.nisn ||
          cleanStr(s.nama) === cleanStr(r.nama)
        );
        if (student) {
          personId = student.nisn;
          personName = student.nama;
          personKelas = student.kelas || '-';
        } else {
          personId = cleanStr(r.nama);
        }
      } else if (r.role && r.role.toLowerCase() === 'guru') {
        const guru = guruList.find(g => 
          (g as any).nip === r.id ||
          (r as any).nip === (g as any).nip ||
          cleanStr(g.nama) === cleanStr(r.nama)
        );
        if (guru) {
          personId = (guru as any).nip || cleanStr(guru.nama);
          personName = guru.nama;
          personKelas = 'Guru';
        } else {
          personId = cleanStr(r.nama);
        }
      } else {
        personId = cleanStr(r.nama);
      }

      const key = `${r.role || 'Siswa'}_${personId}`;

      if (!groups[key]) {
        groups[key] = {
          id: personId,
          nama: personName,
          role: r.role || 'Siswa',
          kelas: personKelas,
          hadirCount: 0,
          izinCount: 0,
          sakitCount: 0,
          alpaCount: 0,
          totalDays: 0,
        };
      }

      const category = getStatusCategory(r.status);
      if (category === 'hadir') groups[key].hadirCount++;
      else if (category === 'izin') groups[key].izinCount++;
      else if (category === 'sakit') groups[key].sakitCount++;
      else if (category === 'alpa') groups[key].alpaCount++;
      
      groups[key].totalDays++;
    });

    return Object.values(groups).sort((a, b) => {
      if (a.role === 'Guru' && b.role !== 'Guru') return -1;
      if (a.role !== 'Guru' && b.role === 'Guru') return 1;
      
      const classCompare = a.kelas.localeCompare(b.kelas);
      if (classCompare !== 0) return classCompare;
      
      return a.nama.localeCompare(b.nama);
    });
  }, [allRecordsWithAutoAlpa, searchTerm, filterKelas, filterMonth]);

  // Monthly statistics
  const monthlyStats = useMemo(() => {
    let totalHadir = 0;
    let totalIzin = 0;
    let totalSakit = 0;
    let totalAlpa = 0;
    let totalDays = 0;

    monthlyGroups.forEach(g => {
      totalHadir += g.hadirCount;
      totalIzin += g.izinCount;
      totalSakit += g.sakitCount;
      totalAlpa += g.alpaCount;
      totalDays += g.totalDays;
    });

    const percentage = totalDays ? `${Math.round((totalHadir / totalDays) * 100)}%` : '0%';

    return {
      totalHadir,
      totalIzin,
      totalSakit,
      totalAlpa,
      totalDays,
      percentage
    };
  }, [monthlyGroups]);

  return (
    <div id="absensi-recap-container" className="space-y-6">
      {/* Top Banner and Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-indigo-50 rounded-lg text-indigo-600 shrink-0">
            <ClipboardList className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-800 tracking-tight">Halaman Rekap Absensi</h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-medium mt-0.5">
              <span>
                Sumber:{' '}
                {dataSource === 'apps_script'
                  ? 'Web App Apps Script'
                  : dataSource === 'spreadsheet_gviz'
                    ? 'Google Spreadsheet Langsung'
                    : 'Cache Lokal'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Sheet {sheetConfig.kehadiranSheetName}</span>
              {lastSyncedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Disinkronkan {new Date(lastSyncedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <a
                href={`https://docs.google.com/spreadsheets/d/${sheetConfig.spreadsheetId || '1MjNR4lAJf02-jfsoT51OPT-XegchiCruwZyYODdpPP0'}/` || DEFAULT_ATTENDANCE_SPREADSHEET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700 font-semibold"
              >
                Buka Spreadsheet
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-end md:self-auto">
          {semesterPeriod && onToggleSemesterScope && (
            <button
              type="button"
              onClick={onToggleSemesterScope}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                semesterScopeMode === 'active'
                  ? 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title="Klik untuk beralih antara Semester Aktif dan Semua Periode"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                {semesterScopeMode === 'active'
                  ? `${semesterPeriod.semester} ${semesterPeriod.tahunPelajaran} (${scopedUniqueRecords.length}/${uniqueRecords.length})`
                  : `Semua Periode (${uniqueRecords.length})`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSheetSettingsModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-bold border border-slate-200 transition-all cursor-pointer whitespace-nowrap shrink-0"
            title="Atur URL Web App Google Apps Script & ID Spreadsheet"
          >
            <Sliders className="w-3.5 h-3.5" />
            Setelan Sheet
          </button>

          <button
            type="button"
            onClick={() => loadAttendanceData()}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 active:bg-indigo-200 text-indigo-700 rounded-lg text-xs font-bold border border-indigo-200 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            title="Ambil / Sinkronkan data kehadiran terbaru dari Google Spreadsheet"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            {isLoading ? 'Menyinkronkan...' : 'Sync Spreadsheet'}
          </button>
          
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold border border-emerald-200 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Ekspor Excel
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            className="flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-bold border border-rose-200 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            Ekspor PDF
          </button>
        </div>
      </div>

      {/* Tab Mode Toggle */}
      <div className="flex bg-slate-100 p-1 rounded-xl w-fit border border-slate-200">
        <button
          onClick={() => setRecapMode('harian')}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            recapMode === 'harian'
              ? 'bg-white text-indigo-600 shadow-sm border border-slate-200/50'
              : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          Rekap Harian
        </button>
        <button
          onClick={() => setRecapMode('bulanan')}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            recapMode === 'bulanan'
              ? 'bg-white text-indigo-600 shadow-sm border border-slate-200/50'
              : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          Rekap Bulanan
        </button>
      </div>

      {/* Stats Dashboard cards */}
      {recapMode === 'harian' ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Total Records */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm flex flex-col justify-between">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Total Rekaman</span>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-2xl font-black text-slate-800">{stats.total}</span>
              <span className="text-xs text-slate-400 font-bold">baris</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-slate-400 h-full rounded-full" style={{ width: '100%' }}></div>
            </div>
          </div>

          {/* Present (Hadir) */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-wider">Hadir</span>
              <span className="text-[10px] font-extrabold bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded-full">{stats.percentage}</span>
            </div>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-2xl font-black text-emerald-600">{stats.hadir}</span>
              <span className="text-xs text-slate-400 font-bold">orang</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-emerald-500 h-full rounded-full" style={{ width: stats.percentage }}></div>
            </div>
          </div>

          {/* Sick (Sakit) */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm flex flex-col justify-between">
            <span className="text-[10px] font-extrabold text-amber-500 uppercase tracking-wider">Sakit</span>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-2xl font-black text-amber-500">{stats.sakit}</span>
              <span className="text-xs text-slate-400 font-bold">orang</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-amber-400 h-full rounded-full" style={{ width: stats.total ? `${(stats.sakit / stats.total) * 100}%` : '0%' }}></div>
            </div>
          </div>

          {/* Excused (Izin) */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm flex flex-col justify-between">
            <span className="text-[10px] font-extrabold text-blue-500 uppercase tracking-wider">Izin</span>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-2xl font-black text-blue-600">{stats.izin}</span>
              <span className="text-xs text-slate-400 font-bold">orang</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-blue-500 h-full rounded-full" style={{ width: stats.total ? `${(stats.izin / stats.total) * 100}%` : '0%' }}></div>
            </div>
          </div>

          {/* Absent (Alpa) */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm col-span-2 lg:col-span-1 flex flex-col justify-between">
            <span className="text-[10px] font-extrabold text-rose-500 uppercase tracking-wider">Alpa</span>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-2xl font-black text-rose-600">{stats.alpa}</span>
              <span className="text-xs text-slate-400 font-bold">orang</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-rose-500 h-full rounded-full" style={{ width: stats.total ? `${(stats.alpa / stats.total) * 100}%` : '0%' }}></div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Total Days */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm flex flex-col justify-between">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Total Hari Kehadiran</span>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-2xl font-black text-slate-800">{monthlyStats.totalDays}</span>
              <span className="text-xs text-slate-400 font-bold">hari-orang</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-slate-400 h-full rounded-full" style={{ width: '100%' }}></div>
            </div>
          </div>

          {/* Present (Hadir) */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-emerald-600 uppercase tracking-wider">Hadir</span>
              <span className="text-[10px] font-extrabold bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded-full">{monthlyStats.percentage}</span>
            </div>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-2xl font-black text-emerald-600">{monthlyStats.totalHadir}</span>
              <span className="text-xs text-slate-400 font-bold">hari</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-emerald-500 h-full rounded-full" style={{ width: monthlyStats.percentage }}></div>
            </div>
          </div>

          {/* Sick (Sakit) */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm flex flex-col justify-between">
            <span className="text-[10px] font-extrabold text-amber-500 uppercase tracking-wider">Sakit</span>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-2xl font-black text-amber-500">{monthlyStats.totalSakit}</span>
              <span className="text-xs text-slate-400 font-bold">hari</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-amber-400 h-full rounded-full" style={{ width: monthlyStats.totalDays ? `${(monthlyStats.totalSakit / monthlyStats.totalDays) * 100}%` : '0%' }}></div>
            </div>
          </div>

          {/* Excused (Izin) */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm flex flex-col justify-between">
            <span className="text-[10px] font-extrabold text-blue-500 uppercase tracking-wider">Izin</span>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-2xl font-black text-blue-600">{monthlyStats.totalIzin}</span>
              <span className="text-xs text-slate-400 font-bold">hari</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-blue-500 h-full rounded-full" style={{ width: monthlyStats.totalDays ? `${(monthlyStats.totalIzin / monthlyStats.totalDays) * 100}%` : '0%' }}></div>
            </div>
          </div>

          {/* Absent (Alpa) */}
          <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm col-span-2 lg:col-span-1 flex flex-col justify-between">
            <span className="text-[10px] font-extrabold text-rose-500 uppercase tracking-wider">Alpa</span>
            <div className="flex items-baseline gap-1.5 mt-2">
              <span className="text-2xl font-black text-rose-600">{monthlyStats.totalAlpa}</span>
              <span className="text-xs text-slate-400 font-bold">hari</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-rose-500 h-full rounded-full" style={{ width: monthlyStats.totalDays ? `${(monthlyStats.totalAlpa / monthlyStats.totalDays) * 100}%` : '0%' }}></div>
            </div>
          </div>
        </div>
      )}

      {/* Filtering Section */}
      <div className="bg-white p-4 rounded-xl border border-slate-150 shadow-sm">
        <div className={`grid grid-cols-1 ${recapMode === 'harian' ? 'md:grid-cols-6' : 'md:grid-cols-4'} gap-3`}>
          {/* Search bar */}
          <div className={`relative ${recapMode === 'harian' ? 'md:col-span-2' : 'md:col-span-2'}`}>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama, NISN, sesi/lokasi..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-medium text-slate-700"
            />
          </div>

          {/* Status Filter (Only show for daily recap) */}
          {recapMode === 'harian' && (
            <div className="relative">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-bold text-slate-600"
              >
                <option value="Semua">Semua Status</option>
                <option value="Hadir">Hadir</option>
                <option value="Sakit">Sakit</option>
                <option value="Izin">Ijin / Izin</option>
                <option value="Alpa">Alpa</option>
              </select>
            </div>
          )}

          {/* Tipe Filter (Only show for daily recap) */}
          {recapMode === 'harian' && (
            <div className="relative">
              <select
                value={filterTipe}
                onChange={(e) => setFilterTipe(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-bold text-slate-600"
              >
                <option value="Semua">Semua Tipe</option>
                <option value="MASUK">MASUK</option>
                <option value="PULANG">PULANG</option>
              </select>
            </div>
          )}

          {/* Class (Kelas) Filter */}
          <div className="relative">
            <select
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-bold text-slate-600"
            >
              <option value="Semua">Semua Kelas</option>
              <option value="Guru">Guru / Pendidik</option>
              {!classOptions.some(c => c === '1' || c.toLowerCase() === 'kelas 1' || c.startsWith('1')) && (
                <option value="1">Kelas 1</option>
              )}
              {classOptions.map(cls => (
                <option key={cls} value={cls}>
                  {cls.toLowerCase().startsWith('kelas') ? cls : `Kelas ${cls}`}
                </option>
              ))}
            </select>
          </div>

          {/* Date / Month Filter */}
          <div className="relative">
            {recapMode === 'harian' ? (
              <>
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-bold text-slate-600"
                />
                {filterDate && (
                  <button
                    onClick={() => setFilterDate('')}
                    className="absolute right-8 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            ) : (
              <>
                <input
                  type="month"
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-bold text-slate-600"
                />
                {filterMonth && (
                  <button
                    onClick={() => setFilterMonth('')}
                    className="absolute right-8 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {filterMonth && (
                  <div className="absolute right-2 -bottom-5 text-[9px] text-indigo-600 font-bold whitespace-nowrap">
                    Bulan: {formatMonthIndo(filterMonth)}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Holiday Notification Banner */}
      {recapMode === 'harian' && filterDate && holidayDatesMap.has(filterDate) && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-xs animate-fade-in text-rose-950">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 bg-rose-100/80 rounded-xl text-rose-700 shrink-0 border border-rose-200/80">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-sm text-rose-950">
                  🎉 HARI LIBUR: {holidayDatesMap.get(filterDate)?.nama}
                </span>
                <span className="font-mono text-[10px] font-extrabold bg-rose-200/60 text-rose-800 px-2 py-0.5 rounded-md border border-rose-300/60">
                  ID: {holidayDatesMap.get(filterDate)?.id}
                </span>
              </div>
              <p className="text-xs text-rose-800 font-medium mt-1">
                Tanggal ini resmi terdaftar sebagai hari libur di Supabase (NPSN: {holidayDatesMap.get(filterDate)?.npsn || NPSN_TARGET}).
                Sistem X-Degan QR <strong>tidak menghasilkan status Alpa otomatis</strong> untuk siswa.
                {holidayDatesMap.get(filterDate)?.keterangan ? ` (Keterangan: ${holidayDatesMap.get(filterDate)?.keterangan})` : ''}
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex px-3 py-1 bg-rose-600 text-white font-bold text-[10px] rounded-lg tracking-wider uppercase shadow-xs shrink-0">
            Libur Resmi
          </span>
        </div>
      )}

      {/* Main Table */}
      <div className="bg-white rounded-xl border border-slate-150 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <RefreshCw className="w-8 h-8 text-indigo-500 animate-spin" />
            <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Menyelaraskan dengan Sheet Kehadiran...</p>
          </div>
        ) : error ? (
          <div className="p-6 text-center">
            <div className="w-12 h-12 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-3">
              <AlertCircle className="w-6 h-6" />
            </div>
            <p className="text-xs font-bold text-red-600 max-w-lg mx-auto leading-relaxed">{error}</p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => loadAttendanceData()}
                className="px-4 py-2 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 text-xs font-bold rounded-lg border border-indigo-200 transition-all cursor-pointer"
              >
                Coba Lagi
              </button>
              <button
                type="button"
                onClick={() => setShowSheetSettingsModal(true)}
                className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold rounded-lg border border-slate-200 transition-all cursor-pointer"
              >
                Buka Setelan Spreadsheet
              </button>
            </div>
          </div>
        ) : (recapMode === 'harian' ? filteredRecords.length === 0 : monthlyGroups.length === 0) ? (
          <div className="py-16 text-center px-4">
            <div className="w-12 h-12 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mx-auto mb-3">
              <Calendar className="w-6 h-6" />
            </div>
            <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">Tidak Ada Data</h3>
            <p className="text-xs text-slate-500 font-medium mt-1">
              Tidak ada rekaman kehadiran di Sheet {sheetConfig.kehadiranSheetName} yang sesuai filter aktif.
              {records.length > 0 && ` (Terdapat ${records.length} baris log di Spreadsheet.)`}
            </p>
            {records.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFilterStatus('Semua');
                  setFilterTipe('Semua');
                  setFilterKelas('Semua');
                  setFilterDate('');
                  setFilterMonth('');
                  setSearchTerm('');
                }}
                className="mt-4 px-4 py-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold rounded-lg border border-indigo-200 transition-all cursor-pointer"
              >
                Tampilkan Semua Tanggal &amp; Kelas
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4 w-12 text-center">No</th>
                  {recapMode === 'harian' ? (
                    <>
                      <th className="py-3.5 px-4">ID Log</th>
                      <th className="py-3.5 px-4">Waktu & Tanggal</th>
                      <th className="py-3.5 px-4">UID / NISN</th>
                      <th className="py-3.5 px-4">Nama Siswa / Pendidik</th>
                      <th className="py-3.5 px-4">Kelas</th>
                      <th className="py-3.5 px-4 text-center">Tipe</th>
                      <th className="py-3.5 px-4 text-center">Status</th>
                      <th className="py-3.5 px-4">Sesi</th>
                      <th className="py-3.5 px-4">ID Device</th>
                      <th className="py-3.5 px-4">NPSN</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3.5 px-4">Nama Lengkap</th>
                      <th className="py-3.5 px-4">Kategori / Peran</th>
                      <th className="py-3.5 px-4">Kelas / Unit</th>
                      <th className="py-3.5 px-4 text-center bg-emerald-50/30 text-emerald-700 border-x border-slate-100 w-24">Hadir (Hari)</th>
                      <th className="py-3.5 px-4 text-center bg-blue-50/30 text-blue-700 border-r border-slate-100 w-24">Izin (Hari)</th>
                      <th className="py-3.5 px-4 text-center bg-amber-50/30 text-amber-700 border-r border-slate-100 w-24">Sakit (Hari)</th>
                      <th className="py-3.5 px-4 text-center bg-rose-50/30 text-rose-700 border-r border-slate-100 w-24">Alfa (Hari)</th>
                      <th className="py-3.5 px-4 text-center bg-indigo-50/30 text-indigo-700 border-r border-slate-100 w-28">Persentase</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {recapMode === 'harian' ? (
                  filteredRecords.map((record, index) => {
                    const cat = getStatusCategory(record.status);
                    const isMasuk = (record.tipe || 'MASUK').toUpperCase() === 'MASUK';

                    return (
                      <tr key={`${record.id || index}-${record.tanggal}-${record.tipe || 'M'}-${index}`} className={`hover:bg-slate-50/50 transition-all ${(record as any).isAuto ? 'bg-rose-50/5' : ''}`}>
                        <td className="py-3.5 px-4 text-center text-slate-400 font-bold">{index + 1}</td>
                        
                        {/* ID Log */}
                        <td className="py-3.5 px-4 font-mono text-[11px] font-semibold text-slate-600">
                          <span className="bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200" title={record.idLog || record.id || '-'}>
                            {record.idLog || record.id || '-'}
                          </span>
                        </td>

                        {/* Waktu & Tanggal */}
                        <td className="py-3.5 px-4 font-bold text-slate-700 whitespace-nowrap">
                          <span className="flex items-center gap-1.5 text-slate-600">
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{record.waktuAbsen || `${record.tanggal} ${record.waktu || ''}`.trim()}</span>
                          </span>
                        </td>

                        {/* UID / NISN */}
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-600 font-medium">
                          {record.uidNisn || record.nisn || (record as any).studentNisn || (record as any).uid || '-'}
                        </td>

                        {/* Nama Siswa */}
                        <td className="py-3.5 px-4 font-extrabold text-slate-800">
                          <div className="flex items-center gap-2">
                            <span>{record.nama}</span>
                            {(record as any).isAuto && (
                              <span className="text-[9px] font-bold text-rose-400 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100">Auto Alpa</span>
                            )}
                          </div>
                        </td>

                        {/* Kelas */}
                        <td className="py-3.5 px-4 font-bold text-slate-600">
                          {record.kelas || '-'}
                        </td>

                        {/* Tipe (MASUK/PULANG) */}
                        <td className="py-3.5 px-4 text-center">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${
                            isMasuk 
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                              : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}>
                            {isMasuk ? <LogIn className="w-3 h-3" /> : <LogOut className="w-3 h-3" />}
                            {record.tipe || 'MASUK'}
                          </span>
                        </td>

                        {/* Status (Hadir/Terlambat/Izin/Sakit/Alpa) */}
                        <td className="py-3.5 px-4 text-center">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                            cat === 'hadir'
                              ? 'bg-emerald-100/70 text-emerald-800'
                              : cat === 'izin'
                              ? 'bg-blue-100/70 text-blue-800'
                              : cat === 'sakit'
                              ? 'bg-amber-100/70 text-amber-800'
                              : 'bg-rose-100/70 text-rose-800'
                          }`}>
                            {record.status || 'Hadir'}
                          </span>
                        </td>

                        {/* Sesi */}
                        <td className="py-3.5 px-4 text-slate-600">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-50 px-2 py-0.5 rounded border border-slate-200/60">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate max-w-[120px]" title={record.sesi || record.sesiLokasi || '-'}>
                              {record.sesi || record.sesiLokasi || '-'}
                            </span>
                          </span>
                        </td>

                        {/* ID Device */}
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono font-medium text-indigo-700 bg-indigo-50/70 px-2 py-0.5 rounded border border-indigo-200/60" title={record.iddevice || record.idDevice || '-'}>
                            <QrCode className="w-3 h-3 text-indigo-500 shrink-0" />
                            <span className="truncate max-w-[100px]">
                              {record.iddevice || record.idDevice || '-'}
                            </span>
                          </span>
                        </td>

                        {/* NPSN */}
                        <td className="py-3.5 px-4 text-slate-500 font-medium text-xs">
                          <span className="text-[11px] font-mono text-slate-600">
                            {record.npsn || NPSN_TARGET}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  monthlyGroups.map((group, index) => {
                    const percentageVal = group.totalDays ? Math.round((group.hadirCount / group.totalDays) * 100) : 0;
                    let pctColor = 'text-rose-600 bg-rose-50 border-rose-100';
                    if (percentageVal >= 90) pctColor = 'text-emerald-700 bg-emerald-50 border-emerald-100';
                    else if (percentageVal >= 75) pctColor = 'text-indigo-700 bg-indigo-50 border-indigo-100';
                    else if (percentageVal >= 50) pctColor = 'text-amber-700 bg-amber-50 border-amber-100';

                    return (
                      <tr key={`group-${group.role}-${group.id}-${index}`} className="hover:bg-slate-50/50 transition-all">
                        <td className="py-3.5 px-4 text-center text-slate-400 font-bold">{index + 1}</td>
                        <td className="py-3.5 px-4 font-extrabold text-slate-800">
                          {group.nama}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="flex items-center gap-1 text-xs font-bold text-slate-600">
                            {group.role === 'Siswa' ? (
                              <GraduationCap className="w-3.5 h-3.5 text-indigo-500" />
                            ) : (
                              <Users className="w-3.5 h-3.5 text-amber-500" />
                            )}
                            {group.role}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-600">
                          {group.kelas}
                        </td>

                        {/* Numeric Counts */}
                        <td className="py-3.5 px-4 text-center bg-emerald-50/5 border-x border-slate-50/50 font-black text-emerald-700 text-sm">
                          {group.hadirCount}
                        </td>
                        <td className="py-3.5 px-4 text-center bg-blue-50/5 border-r border-slate-50/50 font-black text-blue-700 text-sm">
                          {group.izinCount}
                        </td>
                        <td className="py-3.5 px-4 text-center bg-amber-50/5 border-r border-slate-50/50 font-black text-amber-600 text-sm">
                          {group.sakitCount}
                        </td>
                        <td className="py-3.5 px-4 text-center bg-rose-50/5 border-r border-slate-50/50 font-black text-rose-700 text-sm">
                          {group.alpaCount}
                        </td>
                        <td className="py-3.5 px-4 text-center bg-indigo-50/5 border-r border-slate-50/50">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black border ${pctColor}`}>
                            {percentageVal}%
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>


      {showSheetSettingsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 print:hidden">
          <div className="bg-slate-50 w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Setelan Koneksi Google Spreadsheet Absensi
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSheetSettingsModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <AbsensiSheetConfigCard
                compact
                onConfigSaved={(saved) => {
                  setSheetConfig(saved);
                  loadAttendanceData(saved);
                  setShowSheetSettingsModal(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
