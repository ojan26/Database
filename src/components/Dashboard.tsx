import { useMemo, useState } from 'react';
import { Siswa, Guru, AuditLog, SuratMasuk, SuratKeluar, MutasiSiswa } from '../types';
import type { SemesterPeriod } from '../utils/semesterUtils';
import MutasiTrendChart from './MutasiTrendChart';
import { Users, GraduationCap, Award, BookOpen, AlertCircle, Plus, History, Clock, User, Mail, Send, Trash2, Building2, ShieldCheck, ArrowRight, Calendar } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

interface DashboardProps {
  siswa: Siswa[];
  guru: Guru[];
  mutasi?: MutasiSiswa[];
  suratMasuk?: SuratMasuk[];
  suratKeluar?: SuratKeluar[];
  auditLogs?: AuditLog[];
  semesterPeriod?: SemesterPeriod;
  semesterScopeMode?: 'active' | 'all';
  onToggleSemesterScope?: () => void;
  onTriggerAiInsight: () => void;
  isAiLoading: boolean;
  aiInsightText: string | null;
  onQuickAddSuratKeluar?: () => void;
  onQuickAddSuratMasuk?: () => void;
  onQuickAddSiswa?: () => void;
  onQuickAddGuru?: () => void;
  onNavigateToMutasi?: () => void;
  onClearAuditLogs?: () => Promise<void>;
  currentUserRole?: string;
}

export default function Dashboard({
  siswa,
  guru,
  mutasi = [],
  suratMasuk = [],
  suratKeluar = [],
  auditLogs = [],
  semesterPeriod,
  semesterScopeMode = 'active',
  onToggleSemesterScope,
  onTriggerAiInsight,
  isAiLoading,
  aiInsightText,
  onQuickAddSuratKeluar,
  onQuickAddSuratMasuk,
  onQuickAddSiswa,
  onQuickAddGuru,
  onNavigateToMutasi,
  onClearAuditLogs,
  currentUserRole,
}: DashboardProps) {
  const [isClearing, setIsClearing] = useState(false);
  // 1. Metric Calculations
  const totalSiswa = siswa.length;
  const totalGuru = useMemo(() => {
    return guru.filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif').length;
  }, [guru]);

  const lastAgendaMasuk = useMemo(() => {
    if (!suratMasuk || suratMasuk.length === 0) {
      if (semesterScopeMode !== 'active') {
        try {
          const cached = localStorage.getItem('edumaster_last_agenda_masuk');
          if (cached) return cached;
        } catch (e) {}
      }
      return 'Belum Ada';
    }

    // 1. Find highest numeric sequence agenda (e.g. LL1M-003)
    let maxNum = -1;
    let maxAgenda = '';
    for (const s of suratMasuk) {
      if (s && s.noAgenda && s.noAgenda.trim()) {
        const clean = s.noAgenda.trim();
        const match = clean.match(/(\d+)\s*$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) {
            maxNum = num;
            maxAgenda = clean;
          }
        }
      }
    }
    if (maxAgenda) return maxAgenda;

    // 2. Fallback to rowNumber sort or last element in array
    const sorted = [...suratMasuk].sort((a, b) => {
      if (a.rowNumber && b.rowNumber) return b.rowNumber - a.rowNumber;
      return 0;
    });
    for (const s of sorted) {
      if (s.noAgenda && s.noAgenda.trim()) {
        return s.noAgenda.trim();
      }
    }
    const lastItem = suratMasuk[suratMasuk.length - 1];
    return lastItem?.noAgenda || 'Belum Ada';
  }, [suratMasuk]);

  const lastAgendaKeluar = useMemo(() => {
    if (!suratKeluar || suratKeluar.length === 0) {
      if (semesterScopeMode !== 'active') {
        try {
          const cached = localStorage.getItem('edumaster_last_agenda_keluar');
          if (cached) return cached;
        } catch (e) {}
      }
      return 'Belum Ada';
    }

    // 1. Find highest numeric sequence agenda (e.g. LL1K-081)
    let maxNum = -1;
    let maxAgenda = '';
    for (const s of suratKeluar) {
      if (s && s.noAgenda && s.noAgenda.trim()) {
        const clean = s.noAgenda.trim();
        const match = clean.match(/(\d+)\s*$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) {
            maxNum = num;
            maxAgenda = clean;
          }
        }
      }
    }
    if (maxAgenda) return maxAgenda;

    // 2. Fallback to rowNumber sort or last element in array
    const sorted = [...suratKeluar].sort((a, b) => {
      if (a.rowNumber && b.rowNumber) return b.rowNumber - a.rowNumber;
      return 0;
    });
    for (const s of sorted) {
      if (s.noAgenda && s.noAgenda.trim()) {
        return s.noAgenda.trim();
      }
    }
    const lastItem = suratKeluar[suratKeluar.length - 1];
    return lastItem?.noAgenda || 'Belum Ada';
  }, [suratKeluar, semesterScopeMode]);

  const displayLogs = useMemo(() => {
    return (auditLogs || []).slice(0, 10);
  }, [auditLogs]);

  const formatLogTime = (isoString: string): string => {
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return isoString;
      return d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch (e) {
      return isoString;
    }
  };

  const ratioSiswaGuru = useMemo(() => {
    if (totalGuru === 0) return totalSiswa.toString();
    return `1:${(totalSiswa / totalGuru).toFixed(1)}`;
  }, [totalSiswa, totalGuru]);

  // 2. Class Distribution Data for Students
  const classData = useMemo(() => {
    const counts: Record<string, number> = {};
    siswa.forEach((s) => {
      const cls = s.kelas || 'Belum Ditentukan';
      counts[cls] = (counts[cls] || 0) + 1;
    });

    const getClassRank = (className: string): number => {
      const normalized = className.trim().toUpperCase();
      
      // Try to match Roman numerals explicitly first
      if (/\bVI\b/.test(normalized)) return 6;
      if (/\bV\b/.test(normalized)) return 5;
      if (/\bIV\b/.test(normalized)) return 4;
      if (/\bIII\b/.test(normalized)) return 3;
      if (/\bII\b/.test(normalized)) return 2;
      if (/\bI\b/.test(normalized)) return 1;

      // Match Arabic numbers in the string
      const numMatch = normalized.match(/\d+/);
      if (numMatch) {
        return parseInt(numMatch[0], 10);
      }

      // Fallback rank for strings containing specific words
      if (normalized.includes('SATU')) return 1;
      if (normalized.includes('DUA')) return 2;
      if (normalized.includes('TIGA')) return 3;
      if (normalized.includes('EMPAT')) return 4;
      if (normalized.includes('LIMA')) return 5;
      if (normalized.includes('ENAM')) return 6;

      // For unranked items (e.g., "Belum Ditentukan", "Lainnya")
      return 999;
    };

    return Object.entries(counts)
      .map(([name, jumlah]) => ({ name, jumlah }))
      .sort((a, b) => {
        const rankA = getClassRank(a.name);
        const rankB = getClassRank(b.name);
        if (rankA !== rankB) {
          return rankA - rankB;
        }
        return a.name.localeCompare(b.name, 'id');
      });
  }, [siswa]);

  // 3. Gender Distribution Data for Students
  const genderData = useMemo(() => {
    let l = 0;
    let p = 0;
    siswa.forEach((s) => {
      if (s.jenisKelamin === 'L') l++;
      else p++;
    });
    return [
      { name: 'Laki-laki', value: l },
      { name: 'Perempuan', value: p },
    ];
  }, [siswa]);

  // 3b. Sebaran Umur Siswa
  const ageDistributionData = useMemo(() => {
    const ageGroups: Record<string, number> = {
      '< 6 Tahun': 0,
      '6 Tahun': 0,
      '7 Tahun': 0,
      '8 Tahun': 0,
      '9 Tahun': 0,
      '10 Tahun': 0,
      '11 Tahun': 0,
      '12 Tahun': 0,
      '13 Tahun': 0,
      '14 Tahun': 0,
      '> 14 Tahun': 0,
    };

    siswa.forEach((s) => {
      if (!s.tanggalLahir) return;
      
      let birthYear: number | null = null;
      const parts = s.tanggalLahir.split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          birthYear = parseInt(parts[0], 10);
        } else if (parts[2].length === 4) {
          birthYear = parseInt(parts[2], 10);
        }
      } else {
        const d = new Date(s.tanggalLahir);
        if (!isNaN(d.getTime())) {
          birthYear = d.getFullYear();
        }
      }

      const currentYear = new Date().getFullYear();
      if (birthYear && birthYear > 1900 && birthYear <= currentYear) {
        const age = currentYear - birthYear;
        if (age < 6) ageGroups['< 6 Tahun']++;
        else if (age === 6) ageGroups['6 Tahun']++;
        else if (age === 7) ageGroups['7 Tahun']++;
        else if (age === 8) ageGroups['8 Tahun']++;
        else if (age === 9) ageGroups['9 Tahun']++;
        else if (age === 10) ageGroups['10 Tahun']++;
        else if (age === 11) ageGroups['11 Tahun']++;
        else if (age === 12) ageGroups['12 Tahun']++;
        else if (age === 13) ageGroups['13 Tahun']++;
        else if (age === 14) ageGroups['14 Tahun']++;
        else ageGroups['> 14 Tahun']++;
      } else {
        // Fallback untuk siswa SD rata-rata (7 Tahun) jika data tanggal lahir tidak valid
        ageGroups['7 Tahun']++;
      }
    });

    return Object.entries(ageGroups).map(([name, value]) => ({ name, value }));
  }, [siswa]);

  // 5. Subject Distribution Data for Teachers
  const teacherSubjectData = useMemo(() => {
    const map: Record<string, number> = {};
    guru.forEach((g) => {
      const s = g.jenisPtk || 'Lainnya';
      map[s] = (map[s] || 0) + 1;
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [guru]);

  const COLORS = ['#17469e', '#139c64', '#ea980c', '#0284c7', '#ef4444', '#6366f1'];

  // Parse AI Insight
  const parsedAiInsight = useMemo(() => {
    if (!aiInsightText) return null;
    try {
      return JSON.parse(aiInsightText);
    } catch {
      return {
        summary: aiInsightText,
        recommendations: [
          'Jaga rasio jumlah guru dan siswa agar sesuai standar pendidikan.',
          'Lakukan evaluasi kecukupan guru bidang studi dan sebaran rombongan belajar secara berkala.',
        ],
        trends: [
          {
            title: 'Analisis Selesai',
            description: 'Penafsiran data dasar berhasil dimuat.',
            impact: 'neutral',
          },
        ],
      };
    }
  }, [aiInsightText]);

  const genderBalancePct = totalSiswa > 0 ? Math.round((genderData[0].value / totalSiswa) * 100) : 0;

  return (
    <div className="space-y-6" id="dashboard-view">
      {/* 1. Welcome Hero Card & Composition Overview (X-Degan Theme) */}
      <div className="bg-white rounded-2xl border border-[#dce6f5] shadow-[0_2px_12px_rgba(21,65,146,0.05)] p-5 sm:p-6 space-y-5">
        {/* Top School Greeting Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#17469e] text-white flex items-center justify-center shadow-sm shadow-[#17469e]/20 shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight leading-snug truncate">
                Selamat Datang, <span className="text-[#17469e]">UPTD SDN Lombang Laok 1</span>
              </h2>
              <p className="text-xs text-slate-500 flex items-center gap-2 flex-wrap mt-0.5">
                <span>NPSN 20530923</span>
                <span aria-hidden="true">·</span>
                <span>Lombang Laok, Sumenep</span>
                <span aria-hidden="true">·</span>
                <span>Database Sekolah Terpadu</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {semesterPeriod && onToggleSemesterScope && (
              <button
                type="button"
                onClick={onToggleSemesterScope}
                className={`px-3 py-2 rounded-xl border text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  semesterScopeMode === 'active'
                    ? 'bg-[#edf3fc] border-[#cfe0f7] text-[#17469e] hover:bg-[#e1ecfb]'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title="Ubah cakupan ringkasan mutasi & persuratan"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  {semesterScopeMode === 'active'
                    ? `Periode: ${semesterPeriod.semester} (${semesterPeriod.dateRangeLabel})`
                    : 'Periode: Semua Waktu'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onQuickAddGuru}
              className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5 text-[#17469e]" />
              {currentUserRole === 'Guru' ? 'Daftar Guru' : 'Kelola Guru'}
            </button>
            <div className="px-3 py-2 rounded-xl bg-[#eefaf4] border border-[#c6ebd8] text-[#0e7a4e] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Data Aktif</span>
            </div>
          </div>
        </div>

        {/* Emerald-Tinted Executive Summary Panel */}
        <div className="bg-gradient-to-br from-[#eefaf4] via-[#f5fcf8] to-white border border-[#c6ebd8] rounded-2xl p-5 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#139c64] text-white flex items-center justify-center shadow-sm shadow-[#139c64]/20 shrink-0 mt-0.5">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] font-bold text-[#9a6304] tracking-wide uppercase">
                  {semesterPeriod
                    ? `Ringkasan Administrasi · TP ${semesterPeriod.tahunPelajaran} Semester ${semesterPeriod.semester}`
                    : `Ringkasan Administrasi · ${new Date().getFullYear()}`}
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight leading-snug">
                  <span className="tabular-nums">{totalSiswa}</span> peserta didik terdata,{' '}
                  <span className="text-[#139c64] tabular-nums">{totalGuru} guru aktif</span>
                </h3>
                <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                  Kelola biodata siswa, pendidik &amp; tenaga kependidikan, agenda persuratan, tabungan siswa, rekap kehadiran QR, serta sinkronisasi Dapodik dalam satu ruang kerja.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={onQuickAddSuratMasuk}
                className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Mail className="w-3.5 h-3.5 text-[#17469e]" />
                Agenda Surat
              </button>
              <button
                type="button"
                onClick={onQuickAddSiswa}
                className="px-4 py-2.5 bg-[#139c64] hover:bg-[#0f8454] text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm shadow-[#139c64]/20"
              >
                <GraduationCap className="w-4 h-4" />
                {currentUserRole === 'Guru' ? 'Lihat Data Siswa' : 'Buka Data Siswa'}
              </button>
            </div>
          </div>

          {/* Subtle Progress & Composition Header */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-slate-600 uppercase tracking-wider">
                Komposisi &amp; Ringkasan Data Sekolah
              </span>
              <div className="flex items-center gap-3">
                <div className="w-32 h-2 bg-[#d9ece2] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#139c64] rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(8, genderBalancePct))}%` }}
                  />
                </div>
                <span className="font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                  {totalSiswa} Siswa · {classData.length} Rombel
                </span>
              </div>
            </div>

            {/* 4 Key Metric Cards (X-Degan Accent Palette) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <button
                type="button"
                onClick={onQuickAddSiswa}
                className="text-left bg-white p-4 rounded-xl border border-[#c6ebd8] hover:border-[#139c64]/60 shadow-[0_1px_4px_rgba(19,156,100,0.06)] flex items-center gap-3.5 transition-all cursor-pointer group"
              >
                <div className="w-11 h-11 bg-[#139c64] text-white rounded-xl flex items-center justify-center shrink-0">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-semibold text-slate-500 block">Peserta Didik</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-xl font-extrabold text-slate-900 tabular-nums">{totalSiswa}</span>
                    <span className="text-[11px] text-slate-500 font-medium">siswa</span>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#139c64] transition-colors shrink-0" />
              </button>

              <button
                type="button"
                onClick={onQuickAddGuru}
                className="text-left bg-white p-4 rounded-xl border border-[#cfe0f7] hover:border-[#17469e]/50 shadow-[0_1px_4px_rgba(23,70,158,0.06)] flex items-center gap-3.5 transition-all cursor-pointer group"
              >
                <div className="w-11 h-11 bg-[#17469e] text-white rounded-xl flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-semibold text-slate-500 block">Pendidik / GTK</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-xl font-extrabold text-slate-900 tabular-nums">{totalGuru}</span>
                    <span className="text-[11px] text-slate-500 font-medium">aktif</span>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-[#17469e] transition-colors shrink-0" />
              </button>

              <div className="bg-white p-4 rounded-xl border border-[#f5dfb0] shadow-[0_1px_4px_rgba(234,152,12,0.06)] flex items-center gap-3.5">
                <div className="w-11 h-11 bg-[#ea980c] text-white rounded-xl flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-semibold text-slate-500 block">Rasio Guru–Siswa</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-xl font-extrabold text-slate-900 tabular-nums">{ratioSiswaGuru}</span>
                    <span className="text-[11px] text-slate-500 font-medium">proporsi</span>
                  </div>
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-[#dce6f5] shadow-[0_1px_4px_rgba(21,65,146,0.05)] flex items-center gap-3.5">
                <div className="w-11 h-11 bg-[#334155] text-white rounded-xl flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-semibold text-slate-500 block">Rombongan Belajar</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-xl font-extrabold text-slate-900 tabular-nums">{classData.length}</span>
                    <span className="text-[11px] text-slate-500 font-medium">kelas</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2.2. Letter Agenda Tracking Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Surat Masuk Card */}
        <div className="bg-white p-5 rounded-2xl border border-[#dce6f5] shadow-[0_1px_6px_rgba(21,65,146,0.04)] flex items-center justify-between hover:border-[#17469e]/30 transition-all">
          <div className="flex items-center gap-4">
            <div className="p-3.5 bg-[#edf3fc] text-[#17469e] rounded-xl">
              <Mail className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                No. Agenda Surat Masuk Terakhir
              </span>
              <span className="text-xl font-extrabold text-slate-900 tracking-tight block mt-0.5 font-mono tabular-nums">
                {lastAgendaMasuk}
              </span>
              <span className="text-[11px] text-slate-400 block mt-0.5 tabular-nums">
                {semesterScopeMode === 'active' && semesterPeriod
                  ? `${suratMasuk.length} surat masuk pada ${semesterPeriod.dateRangeLabel}`
                  : `${suratMasuk.length} total surat masuk terdaftar`}
              </span>
            </div>
          </div>
          <button
            onClick={onQuickAddSuratMasuk}
            className="px-3 py-2 bg-[#edf3fc] hover:bg-[#dce8f9] text-[#17469e] rounded-xl transition-all active:scale-95 text-xs font-bold shrink-0 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tambah</span>
          </button>
        </div>

        {/* Surat Keluar Card */}
        <div className="bg-white p-5 rounded-2xl border border-[#dce6f5] shadow-[0_1px_6px_rgba(21,65,146,0.04)] flex items-center justify-between hover:border-[#139c64]/40 transition-all">
          <div className="flex items-center gap-4">
            <div className="p-3.5 bg-[#eefaf4] text-[#139c64] rounded-xl">
              <Send className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                No. Agenda Surat Keluar Terakhir
              </span>
              <span className="text-xl font-extrabold text-slate-900 tracking-tight block mt-0.5 font-mono tabular-nums">
                {lastAgendaKeluar}
              </span>
              <span className="text-[11px] text-slate-400 block mt-0.5 tabular-nums">
                {semesterScopeMode === 'active' && semesterPeriod
                  ? `${suratKeluar.length} surat keluar pada ${semesterPeriod.dateRangeLabel}`
                  : `${suratKeluar.length} total surat keluar terdaftar`}
              </span>
            </div>
          </div>
          <button
            onClick={onQuickAddSuratKeluar}
            className="px-3 py-2 bg-[#eefaf4] hover:bg-[#d8f3e5] text-[#139c64] rounded-xl transition-all active:scale-95 text-xs font-bold shrink-0 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tambah</span>
          </button>
        </div>
      </div>

      {/* 2.5. Quick Actions Section */}
      <div className="bg-white p-6 rounded-2xl border border-[#dce6f5] shadow-[0_1px_6px_rgba(21,65,146,0.04)] space-y-4">
        <div>
          <h3 className="font-bold text-slate-900 text-sm">Aksi Cepat Administrasi Sekolah</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Gunakan pintasan di bawah ini untuk membuka atau menambahkan data secara instan.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            onClick={onQuickAddSuratKeluar}
            className="flex items-center justify-between p-4 bg-[#f4f8fe] hover:bg-[#e8f0fc] border border-[#d6e4f7] rounded-xl transition-all cursor-pointer text-left group active:scale-[0.98]"
          >
            <div className="space-y-0.5">
              <span className="font-bold text-xs text-[#10357a] block">Surat Keluar</span>
              <span className="text-[11px] text-[#17469e]/80 font-medium block">Tambah Agenda Baru</span>
            </div>
            <div className="p-2 bg-[#17469e] text-white rounded-lg group-hover:scale-105 transition-transform">
              <Plus className="w-3.5 h-3.5" />
            </div>
          </button>

          <button
            onClick={onQuickAddSuratMasuk}
            className="flex items-center justify-between p-4 bg-[#f0faf5] hover:bg-[#e2f5ec] border border-[#c6ebd8] rounded-xl transition-all cursor-pointer text-left group active:scale-[0.98]"
          >
            <div className="space-y-0.5">
              <span className="font-bold text-xs text-[#0b613d] block">Surat Masuk</span>
              <span className="text-[11px] text-[#139c64] font-medium block">Tambah Agenda Baru</span>
            </div>
            <div className="p-2 bg-[#139c64] text-white rounded-lg group-hover:scale-105 transition-transform">
              <Plus className="w-3.5 h-3.5" />
            </div>
          </button>

          <button
            onClick={onQuickAddSiswa}
            className="flex items-center justify-between p-4 bg-[#fff9ec] hover:bg-[#fef1d4] border border-[#f5dfb0] rounded-xl transition-all cursor-pointer text-left group active:scale-[0.98]"
          >
            <div className="space-y-0.5">
              <span className="font-bold text-xs text-[#8a5700] block">
                {currentUserRole === 'Guru' ? 'Data Siswa' : 'Siswa Baru'}
              </span>
              <span className="text-[11px] text-[#b47100] font-medium block">
                {currentUserRole === 'Guru' ? 'Lihat Daftar Siswa' : 'Penerimaan Siswa'}
              </span>
            </div>
            <div className="p-2 bg-[#ea980c] text-white rounded-lg group-hover:scale-105 transition-transform">
              {currentUserRole === 'Guru' ? <GraduationCap className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            </div>
          </button>

          <button
            onClick={onQuickAddGuru}
            className="flex items-center justify-between p-4 bg-[#f4f7fa] hover:bg-[#e8eef5] border border-[#d8e2ef] rounded-xl transition-all cursor-pointer text-left group active:scale-[0.98]"
          >
            <div className="space-y-0.5">
              <span className="font-bold text-xs text-slate-800 block">Pendidik / GTK</span>
              <span className="text-[11px] text-slate-600 font-medium block">
                {currentUserRole === 'Guru' ? 'Lihat Daftar Guru' : 'Kelola Data Guru'}
              </span>
            </div>
            <div className="p-2 bg-[#334155] text-white rounded-lg group-hover:scale-105 transition-transform">
              {currentUserRole === 'Guru' ? <Users className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            </div>
          </button>
        </div>
      </div>

      {/* 3. Tren Mutasi Siswa Bulanan (Recharts Data Visualization) */}
      <MutasiTrendChart
        mutasi={mutasi}
        onNavigateMutasi={onNavigateToMutasi}
      />

      {/* 4. Visual Charts Layout */}
      {totalSiswa === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-[#dce6f5] shadow-[0_1px_6px_rgba(21,65,146,0.04)]">
          <AlertCircle className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="font-semibold text-slate-700">Data Masih Kosong</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
            Silakan login dan pastikan database memiliki data siswa serta data guru agar dashboard visual dapat memproses grafik.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Chart 1: Student count by Class */}
          <div className="bg-white p-5 rounded-2xl border border-[#dce6f5] shadow-[0_1px_6px_rgba(21,65,146,0.04)] space-y-4">
            <h3 className="font-bold text-slate-900 text-sm">Distribusi Siswa per Kelas</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={classData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7eff9" />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#10357a',
                      borderColor: '#10357a',
                      borderRadius: '0.75rem',
                      color: '#ffffff',
                    }}
                    labelStyle={{ fontWeight: 'bold', color: '#ffffff' }}
                  />
                  <Bar dataKey="jumlah" fill="#17469e" radius={[6, 6, 0, 0]} name="Jumlah Siswa" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 3: Student Gender Pie Chart */}
          <div className="bg-white p-5 rounded-2xl border border-[#dce6f5] shadow-[0_1px_6px_rgba(21,65,146,0.04)] grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <div className="sm:col-span-2 space-y-1.5">
              <h3 className="font-bold text-slate-900 text-sm">Proporsi Gender Siswa</h3>
              <p className="text-xs text-slate-500">
                Perbandingan jumlah siswa Laki-laki (L) dan Perempuan (P) yang aktif.
              </p>
              <div className="pt-4 flex gap-4 flex-wrap">
                {genderData.map((g, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: COLORS[i % COLORS.length] }}
                    />
                    <span className="text-xs text-slate-600 font-medium tabular-nums">
                      {g.name}: <strong className="text-slate-900">{g.value}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="h-44 flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={genderData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={70}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {genderData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 3b: Student Age Distribution */}
          <div className="bg-white p-5 rounded-2xl border border-[#dce6f5] shadow-[0_1px_6px_rgba(21,65,146,0.04)] space-y-4">
            <div className="space-y-1">
              <h3 className="font-bold text-slate-900 text-sm">Distribusi Rentang Usia Siswa</h3>
              <p className="text-xs text-slate-500">
                Sebaran demografi siswa berdasarkan tahun lahir yang terdaftar.
              </p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ageDistributionData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7eff9" />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#10357a',
                      borderColor: '#10357a',
                      borderRadius: '0.75rem',
                      color: '#ffffff',
                    }}
                    labelStyle={{ fontWeight: 'bold', color: '#ffffff' }}
                  />
                  <Bar dataKey="value" fill="#ea980c" radius={[6, 6, 0, 0]} name="Jumlah Siswa" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 4: Teacher PTK Counts */}
          <div className="bg-white p-5 rounded-2xl border border-[#dce6f5] shadow-[0_1px_6px_rgba(21,65,146,0.04)] space-y-4">
            <h3 className="font-bold text-slate-900 text-sm">Distribusi Jenis PTK Guru</h3>
            {teacherSubjectData.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                Tidak ada data guru untuk ditampilkan.
              </div>
            ) : (
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={teacherSubjectData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e7eff9" />
                    <XAxis type="number" stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                    <YAxis dataKey="name" type="category" stroke="#64748b" fontSize={11} tickLine={false} width={80} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#139c64" radius={[0, 4, 4, 0]} name="Jumlah Guru" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. Audit Log Display */}
      <div className="bg-white p-6 rounded-2xl border border-[#dce6f5] shadow-[0_1px_6px_rgba(21,65,146,0.04)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[#eaf0f8]">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-slate-900">
              <History className="w-5 h-5 text-[#17469e]" />
              <h3 className="font-extrabold text-slate-900 text-base tracking-tight">Log Audit &amp; Aktivitas Sistem</h3>
            </div>
            <p className="text-xs text-gray-500">
              Menampilkan riwayat 10 perubahan atau penambahan data terakhir pada Google Sheets secara real-time.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            <span className="text-[10px] font-mono font-black uppercase bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg border border-slate-200">
              Total Log: {auditLogs.length}
            </span>
            {onClearAuditLogs && (
              <button
                disabled={isClearing}
                onClick={async () => {
                  if (window.confirm("Apakah Anda yakin ingin menghapus semua riwayat log audit di Google Sheet?")) {
                    try {
                      setIsClearing(true);
                      await onClearAuditLogs();
                    } catch (err) {
                      alert("Gagal menghapus log audit.");
                    } finally {
                      setIsClearing(false);
                    }
                  }
                }}
                className="flex items-center gap-1.5 text-[10px] font-bold uppercase bg-rose-50 border border-rose-200 text-rose-700 px-2.5 py-1 rounded-lg hover:bg-rose-100 transition-all disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isClearing ? "Menghapus..." : "Hapus Log"}
              </button>
            )}
          </div>
        </div>

        {displayLogs.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center space-y-3 bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
            <Clock className="w-8 h-8 text-gray-300 animate-pulse" />
            <div className="space-y-1">
              <span className="font-bold text-xs text-gray-700 block">Belum Ada Aktivitas Tercatat</span>
              <span className="text-[11px] text-gray-400 block max-w-sm px-4">
                Aktivitas penambahan, modifikasi, dan penghapusan data akan terekam secara otomatis di tab "AUDIT_LOG" Google Sheet Anda.
              </span>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-[10px] font-bold text-gray-400 uppercase tracking-wider bg-slate-50/50">
                  <th className="py-3 px-4 rounded-l-xl">Waktu</th>
                  <th className="py-3 px-4">Operator</th>
                  <th className="py-3 px-4">Aksi</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 rounded-r-xl">Detail Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {displayLogs.map((log, idx) => {
                  let badgeColor = "bg-slate-100 text-slate-700 border-slate-200";
                  if (log.action === "TAMBAH") badgeColor = "bg-emerald-50 text-emerald-700 border-emerald-200";
                  else if (log.action === "UBAH") badgeColor = "bg-amber-50 text-amber-700 border-amber-200";
                  else if (log.action === "HAPUS") badgeColor = "bg-rose-50 text-rose-700 border-rose-200";

                  let categoryColor = "bg-indigo-50 text-indigo-700 border-indigo-150";
                  if (log.category === "SISWA") categoryColor = "bg-blue-50 text-blue-700 border-blue-150";
                  else if (log.category === "GURU") categoryColor = "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-150";
                  else if (log.category === "SURAT_MASUK" || log.category === "SURAT_KELUAR") categoryColor = "bg-cyan-50 text-cyan-700 border-cyan-150";

                  return (
                    <tr key={idx} className="hover:bg-gray-50/35 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-[11px] text-gray-500 whitespace-nowrap">
                        {formatLogTime(log.timestamp)}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-700 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-gray-400 animate-none shrink-0" />
                          <span className="truncate max-w-[150px]">{log.userEmail}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${badgeColor}`}>
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${categoryColor}`}>
                          {log.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium leading-relaxed max-w-md truncate" title={log.detail}>
                        {log.detail}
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
  );
}
