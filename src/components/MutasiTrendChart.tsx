import { useState, useMemo } from 'react';
import { MutasiSiswa } from '../types';
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  ArrowLeftRight,
  TrendingUp,
  UserPlus,
  UserMinus,
  Calendar,
  BarChart3,
  LineChart,
  ArrowUpRight,
  ArrowDownRight,
  ExternalLink,
} from 'lucide-react';

interface MutasiTrendChartProps {
  mutasi?: MutasiSiswa[];
  onNavigateMutasi?: () => void;
}

const MONTH_NAMES_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const FULL_MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

interface MonthlyDataPoint {
  key: string; // YYYY-MM
  label: string; // e.g. "Sep 2026"
  shortLabel: string; // e.g. "Sep"
  fullLabel: string; // e.g. "September 2026"
  masuk: number;
  keluar: number;
  total: number;
  net: number;
}

export default function MutasiTrendChart({
  mutasi = [],
  onNavigateMutasi,
}: MutasiTrendChartProps) {
  const [timeRange, setTimeRange] = useState<'12_months' | 'this_year' | 'all'>('12_months');
  const [chartType, setChartType] = useState<'bar' | 'area'>('bar');

  // 1. Parse and extract available years from mutation data
  const availableYears = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const years = new Set<number>([currentYear]);
    mutasi.forEach((m) => {
      if (m.tanggalMutasi) {
        const y = parseInt(m.tanggalMutasi.slice(0, 4), 10);
        if (!isNaN(y) && y >= 2000 && y <= 2100) {
          years.add(y);
        }
      }
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [mutasi]);

  // 2. Generate and aggregate monthly data based on selected filter
  const monthlyData = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-11

    // Determine the month timeline to display
    const monthTimeline: { year: number; month: number; key: string }[] = [];

    if (timeRange === '12_months') {
      // Last 12 rolling months up to current month
      for (let i = 11; i >= 0; i--) {
        const d = new Date(currentYear, currentMonth - i, 1);
        const y = d.getFullYear();
        const m = d.getMonth();
        const key = `${y}-${String(m + 1).padStart(2, '0')}`;
        monthTimeline.push({ year: y, month: m, key });
      }
    } else if (timeRange === 'this_year') {
      // All 12 months of the current year
      for (let m = 0; m < 12; m++) {
        const key = `${currentYear}-${String(m + 1).padStart(2, '0')}`;
        monthTimeline.push({ year: currentYear, month: m, key });
      }
    } else {
      // 'all' - Range covering all recorded mutation dates or last 12 months if none
      if (mutasi.length === 0) {
        for (let i = 11; i >= 0; i--) {
          const d = new Date(currentYear, currentMonth - i, 1);
          const y = d.getFullYear();
          const m = d.getMonth();
          const key = `${y}-${String(m + 1).padStart(2, '0')}`;
          monthTimeline.push({ year: y, month: m, key });
        }
      } else {
        const keys = mutasi
          .map((m) => m.tanggalMutasi?.slice(0, 7))
          .filter((k): k is string => Boolean(k && /^\d{4}-\d{2}$/.test(k)))
          .sort();

        const minKey = keys[0] || `${currentYear}-01`;
        const maxKey = keys[keys.length - 1] || `${currentYear}-12`;

        const [minY, minM] = minKey.split('-').map((v) => parseInt(v, 10));
        const [maxY, maxM] = maxKey.split('-').map((v) => parseInt(v, 10));

        const start = new Date(minY, minM - 1, 1);
        const end = new Date(maxY, maxM - 1, 1);

        const curr = new Date(start);
        while (curr <= end) {
          const y = curr.getFullYear();
          const m = curr.getMonth();
          const key = `${y}-${String(m + 1).padStart(2, '0')}`;
          monthTimeline.push({ year: y, month: m, key });
          curr.setMonth(curr.getMonth() + 1);
        }
      }
    }

    // Map monthTimeline to point data
    const map = new Map<string, { masuk: number; keluar: number }>();
    monthTimeline.forEach((t) => map.set(t.key, { masuk: 0, keluar: 0 }));

    mutasi.forEach((m) => {
      if (!m.tanggalMutasi) return;
      const key = m.tanggalMutasi.slice(0, 7);
      if (map.has(key)) {
        const entry = map.get(key)!;
        if (m.tipe === 'MASUK') {
          entry.masuk++;
        } else if (m.tipe === 'KELUAR') {
          entry.keluar++;
        }
      } else if (timeRange === 'all') {
        // If not already in map during 'all', add it
        const [yStr, mStr] = key.split('-');
        const y = parseInt(yStr, 10);
        const monthIndex = parseInt(mStr, 10) - 1;
        if (!isNaN(y) && !isNaN(monthIndex)) {
          const entry = {
            masuk: m.tipe === 'MASUK' ? 1 : 0,
            keluar: m.tipe === 'KELUAR' ? 1 : 0,
          };
          map.set(key, entry);
          monthTimeline.push({ year: y, month: monthIndex, key });
        }
      }
    });

    const result: MonthlyDataPoint[] = monthTimeline.map(({ year, month, key }) => {
      const counts = map.get(key) || { masuk: 0, keluar: 0 };
      return {
        key,
        label: `${MONTH_NAMES_ID[month]} ${year}`,
        shortLabel: MONTH_NAMES_ID[month],
        fullLabel: `${FULL_MONTH_NAMES_ID[month]} ${year}`,
        masuk: counts.masuk,
        keluar: counts.keluar,
        total: counts.masuk + counts.keluar,
        net: counts.masuk - counts.keluar,
      };
    });

    return result;
  }, [mutasi, timeRange]);

  // 3. Summary statistics calculation for the selected range
  const summaryStats = useMemo(() => {
    let totalMasuk = 0;
    let totalKeluar = 0;
    let maxActivity = 0;
    let peakMonthLabel = '-';

    monthlyData.forEach((d) => {
      totalMasuk += d.masuk;
      totalKeluar += d.keluar;
      if (d.total > maxActivity) {
        maxActivity = d.total;
        peakMonthLabel = d.label;
      }
    });

    const netChange = totalMasuk - totalKeluar;
    const totalAktivitas = totalMasuk + totalKeluar;

    return {
      totalMasuk,
      totalKeluar,
      netChange,
      totalAktivitas,
      peakMonthLabel: maxActivity > 0 ? peakMonthLabel : '-',
    };
  }, [monthlyData]);

  // 4. Custom Recharts Tooltip Component
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;

    const dataPoint = payload[0]?.payload as MonthlyDataPoint | undefined;
    if (!dataPoint) return null;

    return (
      <div className="bg-slate-900/95 backdrop-blur-sm text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700/80 text-xs space-y-2 min-w-[180px]">
        <div className="flex items-center justify-between border-b border-slate-700/80 pb-1.5">
          <span className="font-bold text-slate-100">{dataPoint.fullLabel}</span>
          <span className="text-[10px] text-slate-400 font-mono">
            Total: {dataPoint.total}
          </span>
        </div>

        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-center justify-between gap-3 text-emerald-400">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-xs"></span>
              Siswa Masuk
            </span>
            <span className="font-extrabold text-white">+{dataPoint.masuk}</span>
          </div>

          <div className="flex items-center justify-between gap-3 text-rose-400">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-xs"></span>
              Siswa Keluar
            </span>
            <span className="font-extrabold text-white">-{dataPoint.keluar}</span>
          </div>

          <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between font-medium">
            <span className="text-slate-400">Selisih Bersih:</span>
            <span
              className={`font-bold ${
                dataPoint.net > 0
                  ? 'text-emerald-400'
                  : dataPoint.net < 0
                  ? 'text-rose-400'
                  : 'text-slate-300'
              }`}
            >
              {dataPoint.net > 0 ? `+${dataPoint.net}` : dataPoint.net}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      id="dashboard-mutasi-trend"
      className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm space-y-5"
    >
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-gray-800 text-base tracking-tight">
              Tren Mutasi Siswa Bulanan
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
              <TrendingUp className="w-3 h-3" />
              Recharts Visual
            </span>
          </div>
          <p className="text-xs text-gray-400">
            Pemantauan dinamika siswa pindah masuk dan keluar per bulan untuk analisis kapasitas rombel.
          </p>
        </div>

        {/* Action Controls: Range filter and Chart type */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          {/* Time range selection */}
          <div className="flex items-center bg-gray-50 p-1 rounded-xl border border-gray-200 text-xs">
            <button
              onClick={() => setTimeRange('12_months')}
              className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                timeRange === '12_months'
                  ? 'bg-white text-indigo-600 shadow-xs font-black'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              12 Bulan Terakhir
            </button>
            <button
              onClick={() => setTimeRange('this_year')}
              className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                timeRange === 'this_year'
                  ? 'bg-white text-indigo-600 shadow-xs font-black'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Tahun {new Date().getFullYear()}
            </button>
            <button
              onClick={() => setTimeRange('all')}
              className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                timeRange === 'all'
                  ? 'bg-white text-indigo-600 shadow-xs font-black'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Semua
            </button>
          </div>

          {/* Chart type toggle */}
          <div className="flex items-center bg-gray-50 p-1 rounded-xl border border-gray-200 text-xs">
            <button
              onClick={() => setChartType('bar')}
              title="Tampilkan Diagram Batang"
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                chartType === 'bar'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-gray-400 hover:text-gray-700'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setChartType('area')}
              title="Tampilkan Area Tren Halus"
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                chartType === 'area'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-gray-400 hover:text-gray-700'
              }`}
            >
              <LineChart className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Navigate to Mutasi Tab */}
          {onNavigateMutasi && (
            <button
              onClick={onNavigateMutasi}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95"
            >
              <span>Buku Mutasi</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Metric Highlights Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Total Masuk */}
        <div className="p-3 bg-emerald-50/70 border border-emerald-100/80 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
              Siswa Masuk
            </span>
            <div className="p-1 bg-emerald-100 text-emerald-700 rounded-lg">
              <UserPlus className="w-3 h-3" />
            </div>
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-extrabold text-emerald-900 tracking-tight">
              {summaryStats.totalMasuk}
            </span>
            <span className="text-[10px] text-emerald-700 font-medium">siswa</span>
          </div>
        </div>

        {/* Total Keluar */}
        <div className="p-3 bg-rose-50/70 border border-rose-100/80 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wider">
              Siswa Keluar
            </span>
            <div className="p-1 bg-rose-100 text-rose-700 rounded-lg">
              <UserMinus className="w-3 h-3" />
            </div>
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-extrabold text-rose-900 tracking-tight">
              {summaryStats.totalKeluar}
            </span>
            <span className="text-[10px] text-rose-700 font-medium">siswa</span>
          </div>
        </div>

        {/* Selisih Bersih (Net Gain/Loss) */}
        <div className="p-3 bg-blue-50/70 border border-blue-100/80 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-blue-800 uppercase tracking-wider">
              Selisih Bersih
            </span>
            <div className="p-1 bg-blue-100 text-blue-700 rounded-lg">
              {summaryStats.netChange >= 0 ? (
                <ArrowUpRight className="w-3 h-3" />
              ) : (
                <ArrowDownRight className="w-3 h-3" />
              )}
            </div>
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={`text-xl font-extrabold tracking-tight ${
                summaryStats.netChange > 0
                  ? 'text-emerald-700'
                  : summaryStats.netChange < 0
                  ? 'text-rose-700'
                  : 'text-blue-900'
              }`}
            >
              {summaryStats.netChange > 0
                ? `+${summaryStats.netChange}`
                : summaryStats.netChange}
            </span>
            <span className="text-[10px] text-blue-700 font-medium">
              {summaryStats.netChange >= 0 ? 'net positif' : 'net negatif'}
            </span>
          </div>
        </div>

        {/* Bulan Paling Aktif */}
        <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
              Bulan Teraktif
            </span>
            <div className="p-1 bg-slate-200 text-slate-700 rounded-lg">
              <Calendar className="w-3 h-3" />
            </div>
          </div>
          <div className="mt-1">
            <span className="text-sm font-extrabold text-slate-800 tracking-tight truncate block">
              {summaryStats.peakMonthLabel}
            </span>
            <span className="text-[10px] text-slate-500 font-medium block">
              {summaryStats.totalAktivitas} mutasi tercatat
            </span>
          </div>
        </div>
      </div>

      {/* Main Recharts Visualization Canvas */}
      <div className="h-72 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'bar' ? (
            <BarChart
              data={monthlyData}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="label"
                stroke="#94a3b8"
                fontSize={11}
                tickLine={false}
                dy={6}
              />
              <YAxis
                stroke="#94a3b8"
                fontSize={11}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: '12px', fontSize: '11px', fontWeight: 600 }}
              />
              <Bar
                dataKey="masuk"
                name="Siswa Masuk"
                fill="#10b981"
                radius={[5, 5, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="keluar"
                name="Siswa Keluar"
                fill="#f43f5e"
                radius={[5, 5, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          ) : (
            <AreaChart
              data={monthlyData}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
            >
              <defs>
                <linearGradient id="gradientMasuk" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="gradientKeluar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="label"
                stroke="#94a3b8"
                fontSize={11}
                tickLine={false}
                dy={6}
              />
              <YAxis
                stroke="#94a3b8"
                fontSize={11}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: '12px', fontSize: '11px', fontWeight: 600 }}
              />
              <Area
                type="monotone"
                dataKey="masuk"
                name="Siswa Masuk"
                stroke="#10b981"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#gradientMasuk)"
              />
              <Area
                type="monotone"
                dataKey="keluar"
                name="Siswa Keluar"
                stroke="#f43f5e"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#gradientKeluar)"
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Footer Info or Empty Alert */}
      {summaryStats.totalAktivitas === 0 ? (
        <div className="p-3.5 bg-amber-50/70 border border-amber-200/70 rounded-xl text-center">
          <p className="text-xs text-amber-800">
            Belum ada mutasi siswa masuk atau keluar yang tercatat pada rentang waktu ini.
            {onNavigateMutasi && (
              <button
                onClick={onNavigateMutasi}
                className="ml-1.5 font-bold underline hover:text-amber-950 cursor-pointer"
              >
                Buka Buku Mutasi untuk mencatat
              </button>
            )}
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1 border-t border-gray-50">
          <span>
            Data disinkronkan secara real-time dari buku administrasi mutasi siswa.
          </span>
          <span className="font-mono text-slate-500">
            Total {mutasi.length} transaksi mutasi keseluruhan
          </span>
        </div>
      )}
    </div>
  );
}
