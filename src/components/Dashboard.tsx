import { useMemo, useState } from 'react';
import { Siswa, Guru, AuditLog, SuratMasuk, SuratKeluar, MutasiSiswa } from '../types';
import MutasiTrendChart from './MutasiTrendChart';
import { Users, GraduationCap, Award, BookOpen, AlertCircle, Sparkles, Plus, History, Clock, User, Mail, Send, Trash2 } from 'lucide-react';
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
      try {
        const cached = localStorage.getItem('edumaster_last_agenda_masuk');
        if (cached) return cached;
      } catch (e) {}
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
      try {
        const cached = localStorage.getItem('edumaster_last_agenda_keluar');
        if (cached) return cached;
      } catch (e) {}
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
  }, [suratKeluar]);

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

  const COLORS = ['#2563eb', '#ec4899', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6'];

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

  return (
    <div className="space-y-6" id="dashboard-view">
      {/* 1. Header & Quick Analytics Prompt */}
      

      {/* 2. Key Metrics Widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="p-3.5 bg-blue-50 text-blue-600 rounded-xl">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
              Total Siswa
            </span>
            <span className="text-2xl font-bold text-gray-800 tracking-tight">{totalSiswa}</span>
            <span className="text-[10px] text-gray-500 block mt-0.5">Siswa Terdaftar</span>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="p-3.5 bg-emerald-50 text-emerald-600 rounded-xl">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
              Total Guru
            </span>
            <span className="text-2xl font-bold text-gray-800 tracking-tight">{totalGuru}</span>
            <span className="text-[10px] text-gray-500 block mt-0.5">Guru Aktif</span>
          </div>
        </div>

        {/* Metric 3 */}
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="p-3.5 bg-amber-50 text-amber-600 rounded-xl">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
              Rasio Guru-Siswa
            </span>
            <span className="text-2xl font-bold text-gray-800 tracking-tight">{ratioSiswaGuru}</span>
            <span className="text-[10px] text-gray-500 block mt-0.5">Proporsi Staf Terhadap Siswa</span>
          </div>
        </div>

        {/* Metric 4 */}
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="p-3.5 bg-rose-50 text-rose-600 rounded-xl">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
              Jumlah Kelas
            </span>
            <span className="text-2xl font-bold text-gray-800 tracking-tight">{classData.length}</span>
            <span className="text-[10px] text-gray-500 block mt-0.5">Kelompok Belajar Aktif</span>
          </div>
        </div>
      </div>

      {/* 2.2. Letter Agenda Tracking Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Surat Masuk Card */}
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between hover:shadow-md transition-all">
          <div className="flex items-center gap-4">
            <div className="p-3.5 bg-cyan-50 text-cyan-600 rounded-xl">
              <Mail className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
                No. Agenda Surat Masuk Terakhir
              </span>
              <span className="text-xl font-extrabold text-slate-800 tracking-tight block mt-0.5 font-mono">
                {lastAgendaMasuk}
              </span>
              <span className="text-[10px] text-gray-500 block mt-0.5">
                Agenda terbaru yang terdaftar
              </span>
            </div>
          </div>
          <button
            onClick={onQuickAddSuratMasuk}
            className="p-2 bg-cyan-50 hover:bg-cyan-100 text-cyan-600 rounded-xl transition-all active:scale-95 text-xs font-bold shrink-0 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tambah</span>
          </button>
        </div>

        {/* Surat Keluar Card */}
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between hover:shadow-md transition-all">
          <div className="flex items-center gap-4">
            <div className="p-3.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Send className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
                No. Agenda Surat Keluar Terakhir
              </span>
              <span className="text-xl font-extrabold text-slate-800 tracking-tight block mt-0.5 font-mono">
                {lastAgendaKeluar}
              </span>
              <span className="text-[10px] text-gray-500 block mt-0.5">
                Agenda terbaru yang terdaftar
              </span>
            </div>
          </div>
          <button
            onClick={onQuickAddSuratKeluar}
            className="p-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-xl transition-all active:scale-95 text-xs font-bold shrink-0 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tambah</span>
          </button>
        </div>
      </div>

      {/* 2.5. Quick Actions Section */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        <div>
          <h3 className="font-bold text-gray-800 text-sm">Aksi Cepat Administrasi Sekolah</h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Gunakan pintasan di bawah ini untuk mendaftarkan data baru secara instan dari menu utama.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            onClick={onQuickAddSuratKeluar}
            className="flex items-center justify-between p-4 bg-gradient-to-br from-indigo-50 to-blue-50/50 hover:from-indigo-100/70 hover:to-blue-100/50 border border-indigo-100/70 rounded-2xl transition-all cursor-pointer text-left group active:scale-[0.98]"
          >
            <div className="space-y-1">
              <span className="font-extrabold text-xs text-indigo-950 uppercase tracking-tight block">Surat Keluar</span>
              <span className="text-[10px] text-indigo-600 font-medium block">Tambah Agenda Baru</span>
            </div>
            <div className="p-2 bg-indigo-600 text-white rounded-xl group-hover:scale-110 transition-transform shadow-sm shadow-indigo-600/10">
              <Plus className="w-3.5 h-3.5" />
            </div>
          </button>

          <button
            onClick={onQuickAddSuratMasuk}
            className="flex items-center justify-between p-4 bg-gradient-to-br from-emerald-50 to-teal-50/50 hover:from-emerald-100/70 hover:to-teal-100/50 border border-emerald-100/70 rounded-2xl transition-all cursor-pointer text-left group active:scale-[0.98]"
          >
            <div className="space-y-1">
              <span className="font-extrabold text-xs text-emerald-950 uppercase tracking-tight block">Surat Masuk</span>
              <span className="text-[10px] text-emerald-600 font-medium block">Tambah Agenda Baru</span>
            </div>
            <div className="p-2 bg-emerald-600 text-white rounded-xl group-hover:scale-110 transition-transform shadow-sm shadow-emerald-600/10">
              <Plus className="w-3.5 h-3.5" />
            </div>
          </button>

          <button
            onClick={onQuickAddSiswa}
            className="flex items-center justify-between p-4 bg-gradient-to-br from-violet-50 to-purple-50/50 hover:from-violet-100/70 hover:to-purple-100/50 border border-violet-100/70 rounded-2xl transition-all cursor-pointer text-left group active:scale-[0.98]"
          >
            <div className="space-y-1">
              <span className="font-extrabold text-xs text-violet-950 uppercase tracking-tight block">
                {currentUserRole === 'Guru' ? 'Data Siswa' : 'Siswa Baru'}
              </span>
              <span className="text-[10px] text-violet-600 font-medium block">
                {currentUserRole === 'Guru' ? 'Lihat Daftar Siswa' : 'Penerimaan Siswa'}
              </span>
            </div>
            <div className="p-2 bg-violet-600 text-white rounded-xl group-hover:scale-110 transition-transform shadow-sm shadow-violet-600/10">
              {currentUserRole === 'Guru' ? <GraduationCap className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            </div>
          </button>

          <button
            onClick={onQuickAddGuru}
            className="flex items-center justify-between p-4 bg-gradient-to-br from-pink-50 to-rose-50/50 hover:from-pink-100/70 hover:to-rose-100/50 border border-pink-100/70 rounded-2xl transition-all cursor-pointer text-left group active:scale-[0.98]"
          >
            <div className="space-y-1">
              <span className="font-extrabold text-xs text-pink-950 uppercase tracking-tight block">Pendidik / GTK</span>
              <span className="text-[10px] text-pink-600 font-medium block">
                {currentUserRole === 'Guru' ? 'Lihat Daftar Guru' : 'Tambah Guru Baru'}
              </span>
            </div>
            <div className="p-2 bg-pink-600 text-white rounded-xl group-hover:scale-110 transition-transform shadow-sm shadow-pink-600/10">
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
        <div className="bg-white p-12 text-center rounded-2xl border border-gray-100 shadow-sm">
          <AlertCircle className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="font-semibold text-gray-700">Data Masih Kosong</h3>
          <p className="text-xs text-gray-400 mt-1 max-w-md mx-auto">
            Silakan login dan pastikan database memiliki data siswa serta data guru agar dashboard visual dapat memproses grafik.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Chart 1: Student count by Class */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4">
            <h3 className="font-bold text-gray-800 text-sm">Distribusi Siswa per Kelas</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={classData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="name" stroke="#9ca3af" fontSize={11} tickLine={false} />
                  <YAxis stroke="#9ca3af" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1f2937',
                      borderColor: '#1f2937',
                      borderRadius: '0.75rem',
                      color: '#ffffff',
                    }}
                    labelStyle={{ fontWeight: 'bold', color: '#ffffff' }}
                  />
                  <Bar dataKey="jumlah" fill="#2563eb" radius={[6, 6, 0, 0]} name="Jumlah Siswa" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 3: Student Gender Pie Chart */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <div className="sm:col-span-2 space-y-1.5">
              <h3 className="font-bold text-gray-800 text-sm">Proporsi Gender Siswa</h3>
              <p className="text-xs text-gray-500">
                Perbandingan jumlah siswa Laki-laki (L) dan Perempuan (P) yang aktif.
              </p>
              <div className="pt-4 flex gap-4">
                {genderData.map((g, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: COLORS[i % COLORS.length] }}
                    />
                    <span className="text-xs text-gray-600 font-medium">
                      {g.name}: <strong className="text-gray-900">{g.value}</strong>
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
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4">
            <div className="space-y-1">
              <h3 className="font-bold text-gray-800 text-sm">Distribusi Rentang Usia Siswa</h3>
              <p className="text-xs text-gray-500">
                Sebaran demografi siswa berdasarkan tahun lahir yang terdaftar.
              </p>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ageDistributionData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="name" stroke="#9ca3af" fontSize={11} tickLine={false} />
                  <YAxis stroke="#9ca3af" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1f2937',
                      borderColor: '#1f2937',
                      borderRadius: '0.75rem',
                      color: '#ffffff',
                    }}
                    labelStyle={{ fontWeight: 'bold', color: '#ffffff' }}
                  />
                  <Bar dataKey="value" fill="#f59e0b" radius={[6, 6, 0, 0]} name="Jumlah Siswa" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 4: Teacher PTK Counts */}
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4">
            <h3 className="font-bold text-gray-800 text-sm">Distribusi Jenis PTK Guru</h3>
            {teacherSubjectData.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-xs text-gray-400">
                Tidak ada data guru untuk ditampilkan.
              </div>
            ) : (
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={teacherSubjectData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                    <XAxis type="number" stroke="#9ca3af" fontSize={11} tickLine={false} allowDecimals={false} />
                    <YAxis dataKey="name" type="category" stroke="#9ca3af" fontSize={11} tickLine={false} width={80} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#ec4899" radius={[0, 4, 4, 0]} name="Jumlah Guru" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. Audit Log Display */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-gray-50">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-slate-800">
              <History className="w-5 h-5 text-indigo-600" />
              <h3 className="font-extrabold text-slate-800 text-base tracking-tight">Log Audit & Aktivitas Sistem</h3>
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
