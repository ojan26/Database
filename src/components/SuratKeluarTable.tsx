import React, { useState, useMemo, useEffect } from 'react';
import { SuratKeluar } from '../types';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  FileSpreadsheet,
  Printer,
  ChevronLeft,
  ChevronRight,
  Filter,
  CheckCircle,
  AlertCircle,
  Eye,
  Copy,
  Check,
  Send,
  User,
  Calendar,
  FileText,
  Link as LinkIcon,
  PenTool,
  FileUp,
  RefreshCw,
  Zap,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { filterItemsBySemesterPeriod, type SemesterPeriod } from '../utils/semesterUtils';

interface SuratKeluarTableProps {
  suratList: SuratKeluar[];
  semesterPeriod?: SemesterPeriod;
  semesterScopeMode?: 'active' | 'all';
  onToggleSemesterScope?: () => void;
  onAdd: (s: SuratKeluar) => Promise<void>;
  onUpdate: (s: SuratKeluar) => Promise<void>;
  onDelete: (s: SuratKeluar) => Promise<void>;
  isLoading: boolean;
  onRefresh?: () => Promise<void>;
  isRealtimeActive?: boolean;
  initialOpenAdd?: boolean;
  onResetOpenAdd?: () => void;
  agendaPrefix?: string;
  accessToken?: string | null;
  currentUserName?: string;
  currentUserEmail?: string;
  currentUserRole?: string;
  initialSelectedAgenda?: string | null;
  onResetInitialSelectedAgenda?: () => void;
}

export default function SuratKeluarTable({
  suratList,
  semesterPeriod,
  semesterScopeMode = 'active',
  onToggleSemesterScope,
  onAdd,
  onUpdate,
  onDelete,
  isLoading,
  onRefresh,
  isRealtimeActive = true,
  initialOpenAdd,
  onResetOpenAdd,
  agendaPrefix,
  accessToken,
  currentUserName,
  currentUserEmail,
  currentUserRole,
  initialSelectedAgenda,
  onResetInitialSelectedAgenda,
}: SuratKeluarTableProps) {
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('Semua');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isGuest = currentUserEmail === 'pembaca.qr@lombanglaok1.sch.id';

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSurat, setEditingSurat] = useState<SuratKeluar | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<SuratKeluar | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [savedLetterForQr, setSavedLetterForQr] = useState<SuratKeluar | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Form Fields
  const [noAgenda, setNoAgenda] = useState('');
  const [noSurat, setNoSurat] = useState('');
  const [tanggalSurat, setTanggalSurat] = useState('');
  const [tanggalDikirim, setTanggalDikirim] = useState('');
  const [penerima, setPenerima] = useState('');
  const [perihal, setPerihal] = useState('');
  const [pembuat, setPembuat] = useState('');
  const [status, setStatus] = useState('Draft');
  const [arsipLink, setArsipLink] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rowSyncStates, setRowSyncStates] = useState<Record<string, 'saving' | 'saved' | 'deleting'>>({});
  const [suratToDelete, setSuratToDelete] = useState<SuratKeluar | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // List of unique statuses
  const uniqueStatuses = ['Semua', 'Draft', 'Terkirim', 'Arsip'];

  // Period-scoped list (filtered by active semester unless 'all' selected)
  const scopedSuratList = useMemo(() => {
    if (!semesterPeriod || semesterScopeMode !== 'active') return suratList;
    return filterItemsBySemesterPeriod(
      suratList,
      (s) => s.tanggalSurat || s.tanggalDikirim,
      semesterPeriod
    );
  }, [suratList, semesterPeriod, semesterScopeMode]);

  useEffect(() => {
    setCurrentPage(1);
  }, [semesterPeriod?.tahunPelajaran, semesterPeriod?.semester, semesterScopeMode]);

  // Filtering Logic
  const filteredSurat = useMemo(() => {
    return scopedSuratList.filter((s) => {
      const matchSearch =
        String(s.noAgenda || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(s.noSurat || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(s.penerima || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(s.perihal || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(s.pembuat || '').toLowerCase().includes(searchTerm.toLowerCase());

      const matchStatus = selectedStatus === 'Semua' || s.status === selectedStatus;

      return matchSearch && matchStatus;
    });
  }, [scopedSuratList, searchTerm, selectedStatus]);

  // Pagination Logic
  const paginatedSurat = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredSurat.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredSurat, currentPage]);

  const totalPages = Math.ceil(filteredSurat.length / itemsPerPage);

  // Open Add Modal
  const handleOpenAdd = () => {
    try {
      const prefix = agendaPrefix || 'LL1K-';
      
      // Find the maximum sequential number matching this prefix in the existing list
      let maxNum = 0;
      if (Array.isArray(suratList)) {
        for (const s of suratList) {
          if (s && s.noAgenda) {
            const noAgendaStr = String(s.noAgenda);
            if (noAgendaStr.startsWith(prefix)) {
              const suffixStr = noAgendaStr.slice(prefix.length);
              const num = parseInt(suffixStr, 10);
              if (!isNaN(num) && num > maxNum) {
                maxNum = num;
              }
            }
          }
        }
      }
      
      // Read the saved starting number from localStorage safely
      let startNum = 1;
      try {
        const savedStartVal = localStorage.getItem('edumaster_surat_keluar_start_num');
        if (savedStartVal) {
          const parsed = parseInt(savedStartVal, 10);
          if (!isNaN(parsed)) {
            startNum = parsed;
          }
        }
      } catch (storageErr) {
        console.warn('Failed to access localStorage:', storageErr);
      }
      
      // Suggest the next index
      const listLen = Array.isArray(suratList) ? suratList.length : 0;
      const nextNum = Math.max(maxNum > 0 ? maxNum + 1 : startNum, listLen + 1, startNum);
      const agendaSug = `${prefix}${String(nextNum).padStart(3, '0')}`;

      setNoAgenda(agendaSug);
      setNoSurat('');
      setTanggalSurat(new Date().toISOString().split('T')[0]);
      setTanggalDikirim(new Date().toISOString().split('T')[0]);
      setPenerima('');
      setPerihal('');
      setPembuat(currentUserName || '');
      setStatus('Draft');
      setArsipLink('');
      setEditingSurat(null);
      setFormError(null);
      setIsModalOpen(true);
    } catch (err: any) {
      console.error('Error in handleOpenAdd:', err);
      alert('Gagal membuka form tambah surat keluar: ' + (err?.message || String(err)));
    }
  };

  useEffect(() => {
    if (initialOpenAdd) {
      handleOpenAdd();
      if (onResetOpenAdd) {
        onResetOpenAdd();
      }
    }
  }, [initialOpenAdd, onResetOpenAdd]);

  useEffect(() => {
    if (initialSelectedAgenda && Array.isArray(suratList)) {
      const match = suratList.find((s) => String(s.noAgenda).toLowerCase() === String(initialSelectedAgenda).toLowerCase());
      if (match) {
        setSelectedDetail(match);
        if (onResetInitialSelectedAgenda) {
          onResetInitialSelectedAgenda();
        }
      }
    }
  }, [initialSelectedAgenda, suratList, onResetInitialSelectedAgenda]);

  // QR Code Actions: Download and Print
  const handleDownloadQrCode = async (agenda: string, qrUrlString: string) => {
    try {
      const response = await fetch(qrUrlString);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `QR_Code_Surat_Keluar_${agenda}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      window.open(qrUrlString, '_blank');
    }
  };

  const handlePrintQrCode = (agenda: string, qrUrlString: string) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Gagal membuka jendela cetak. Pastikan pop-up blocker dinonaktifkan.');
      return;
    }
    printWindow.document.write(`
      <html>
        <head>
          <title>Cetak QR Code - ${agenda}</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              height: 90vh;
              margin: 0;
              text-align: center;
            }
            .card {
              border: 3px dashed #6366f1;
              padding: 24px;
              border-radius: 20px;
              background: #fff;
              max-width: 280px;
              box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.05);
            }
            .qr-image {
              width: 180px;
              height: 180px;
              margin-bottom: 12px;
            }
            .title {
              font-size: 16px;
              font-weight: 800;
              color: #1e293b;
              margin: 4px 0;
              font-family: monospace;
              letter-spacing: 1px;
            }
            .subtitle {
              font-size: 10px;
              color: #64748b;
              font-weight: bold;
              letter-spacing: 1.5px;
              margin-bottom: 12px;
            }
            @media print {
              .no-print { display: none; }
              body { height: auto; }
            }
            button {
              background: #4f46e5;
              color: #fff;
              border: none;
              padding: 10px 20px;
              border-radius: 10px;
              font-size: 13px;
              font-weight: bold;
              cursor: pointer;
              margin-top: 12px;
              box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.2);
            }
          </style>
        </head>
        <body>
          <div class="card">
            <img class="qr-image" src="${qrUrlString}" alt="QR Code" />
            <div class="title">${agenda}</div>
            <div class="subtitle">EDUMASTER VALIDASI RESMI</div>
            <button class="no-print" onclick="window.print(); window.close();">Cetak Sekarang</button>
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.print();
              }, 400);
            }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Open Edit Modal
  const handleOpenEdit = (s: SuratKeluar) => {
    setEditingSurat(s);
    setNoAgenda(s.noAgenda);
    setNoSurat(s.noSurat);
    setTanggalSurat(s.tanggalSurat);
    setTanggalDikirim(s.tanggalDikirim);
    setPenerima(s.penerima);
    setPerihal(s.perihal);
    setPembuat(s.pembuat);
    setStatus(s.status);
    setArsipLink(s.arsipLink);
    setFormError(null);
    setIsModalOpen(true);
  };

  // Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Basic Validation
    if (!noAgenda.trim()) {
      setFormError('No. Agenda wajib diisi.');
      return;
    }
    if (!noSurat.trim()) {
      setFormError('No. Surat wajib diisi.');
      return;
    }
    if (!tanggalSurat) {
      setFormError('Tanggal Surat wajib dipilih.');
      return;
    }
    if (!tanggalDikirim) {
      setFormError('Tanggal Dikirim wajib dipilih.');
      return;
    }
    if (!penerima.trim()) {
      setFormError('Nama Penerima wajib diisi.');
      return;
    }
    if (!perihal.trim()) {
      setFormError('Perihal Surat wajib diisi.');
      return;
    }

    setActionLoading(true);
    const targetAgenda = noAgenda.trim();
    setRowSyncStates((prev) => ({ ...prev, [targetAgenda]: 'saving' }));
    try {
      const data: SuratKeluar = {
        noAgenda: noAgenda.trim(),
        noSurat: noSurat.trim(),
        tanggalSurat,
        tanggalDikirim,
        penerima: penerima.trim(),
        perihal: perihal.trim(),
        pembuat: pembuat.trim() || '-',
        status,
        arsipLink: arsipLink.trim() || '-',
        rowNumber: editingSurat?.rowNumber,
        rawRow: editingSurat?.rawRow,
      };

      if (editingSurat) {
        await onUpdate(data);
      } else {
        const exists = suratList.some((s) => String(s.noAgenda || '').toLowerCase() === noAgenda.trim().toLowerCase());
        if (exists) {
          setFormError('No. Agenda sudah terdaftar dalam sistem.');
          setActionLoading(false);
          setRowSyncStates((prev) => {
            const next = { ...prev };
            delete next[targetAgenda];
            return next;
          });
          return;
        }
        await onAdd(data);
      }
      setRowSyncStates((prev) => ({ ...prev, [targetAgenda]: 'saved' }));
      setTimeout(() => {
        setRowSyncStates((prev) => {
          const next = { ...prev };
          delete next[targetAgenda];
          return next;
        });
      }, 4000);
      setIsModalOpen(false);
      setSavedLetterForQr(data);
    } catch (err: any) {
      setRowSyncStates((prev) => {
        const next = { ...prev };
        delete next[targetAgenda];
        return next;
      });
      setFormError(err.message || 'Gagal menyimpan data.');
    } finally {
      setActionLoading(false);
    }
  };

  // Delete handler
  const handleDeleteClick = (s: SuratKeluar) => {
    setSuratToDelete(s);
    setDeleteError(null);
  };

  const handleConfirmDeleteSurat = async () => {
    if (!suratToDelete) return;
    const s = suratToDelete;

    setActionLoading(true);
    setRowSyncStates((prev) => ({ ...prev, [s.noAgenda]: 'deleting' }));
    try {
      await onDelete(s);
      if (selectedDetail && selectedDetail.rowNumber === s.rowNumber) {
        setSelectedDetail(null);
      }
      setSuratToDelete(null);
      setDeleteError(null);
    } catch (err: any) {
      setRowSyncStates((prev) => {
        const next = { ...prev };
        delete next[s.noAgenda];
        return next;
      });
      setDeleteError(err.message || 'Gagal menghapus data.');
    } finally {
      setActionLoading(false);
    }
  };

  // Copy to clipboard helper
  const handleCopyToClipboard = (s: SuratKeluar) => {
    const text = `=== AGENDA SURAT KELUAR ===
No. Agenda: ${s.noAgenda}
No. Surat: ${s.noSurat}
Tanggal Surat: ${s.tanggalSurat}
Tanggal Dikirim: ${s.tanggalDikirim}
Penerima: ${s.penerima}
Perihal: ${s.perihal}
Pembuat/Pengonsep: ${s.pembuat}
Status: ${s.status}
Link Arsip: ${s.arsipLink}`;

    navigator.clipboard.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // Export Excel
  const exportToExcel = () => {
    const dataToExport = filteredSurat.map((s, idx) => ({
      No: idx + 1,
      'No. Agenda': s.noAgenda,
      'No. Surat': s.noSurat,
      'Tanggal Surat': s.tanggalSurat,
      'Tanggal Dikirim': s.tanggalDikirim,
      Penerima: s.penerima,
      Perihal: s.perihal,
      'Pembuat / Pengonsep': s.pembuat,
      Status: s.status,
      'Link File': s.arsipLink,
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'SuratKeluar');
    XLSX.writeFile(wb, 'Agenda_Surat_Keluar_EduMaster.xlsx');
  };

  // Direct Browser Print
  const triggerPrint = () => {
    window.print();
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-6 space-y-6 relative" id="surat-keluar-section">
      
      {/* 1. TOP HEADER ACTION ROW */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-lg font-black tracking-tight text-slate-900 uppercase flex items-center gap-2">
              <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                <Send className="w-5 h-5" />
              </span>
              Agenda Surat Keluar
            </h3>
            {isRealtimeActive && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Realtime Sync</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Daftar persuratan dinas keluar, pengarsipan surat keputusan (SK), surat tugas, dan surat undangan eksternal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {semesterPeriod && onToggleSemesterScope && (
            <button
              type="button"
              onClick={onToggleSemesterScope}
              className={`flex items-center gap-1.5 py-2.5 px-3.5 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                semesterScopeMode === 'active'
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title="Klik untuk beralih antara Semester Aktif dan Semua Periode"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                {semesterScopeMode === 'active'
                  ? `${semesterPeriod.semester} ${semesterPeriod.tahunPelajaran} (${scopedSuratList.length}/${suratList.length})`
                  : `Semua Periode (${suratList.length})`}
              </span>
            </button>
          )}
          {onRefresh && (
            <button
              onClick={async () => {
                setIsRefreshing(true);
                try {
                  await onRefresh();
                } catch (e) {
                  console.warn(e);
                } finally {
                  setIsRefreshing(false);
                }
              }}
              disabled={isLoading || isRefreshing}
              className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 py-2.5 px-3.5 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 active:scale-95 whitespace-nowrap shrink-0"
              title="Perbarui / Sinkronkan Data Surat"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${isLoading || isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isRefreshing ? 'Sinkron...' : 'Sinkron'}</span>
            </button>
          )}

          <button
            onClick={exportToExcel}
            className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            title="Ekspor ke Excel"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span className="hidden sm:inline">Excel</span>
          </button>

          <button
            onClick={triggerPrint}
            className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            title="Cetak Laporan Surat Keluar"
          >
            <Printer className="w-4 h-4" />
            <span className="hidden sm:inline">Cetak PDF</span>
          </button>

          {!isGuest && (
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-500/10 cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Surat Keluar</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. SEARCH AND FILTERS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 bg-slate-50/50 p-4 rounded-2xl border border-slate-100/80">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari berdasarkan No. Agenda, No. Surat, Penerima, Perihal..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="relative">
          <Filter className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <select
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 appearance-none font-medium cursor-pointer"
          >
            {uniqueStatuses.map((st) => (
              <option key={st} value={st}>
                Status: {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. TABLE & GRID DISPLAY */}
      <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400">
            <p className="text-xs font-semibold">Mengambil Data Lembar Google Sheets...</p>
          </div>
        ) : filteredSurat.length === 0 ? (
          <div className="py-16 text-center text-slate-400 bg-white flex flex-col items-center justify-center">
            <Send className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-700">Tidak ada data agenda surat keluar</p>
            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto px-4">
              {searchTerm || selectedStatus !== 'Semua'
                ? 'Tidak ada data yang cocok dengan kriteria filter pencarian Anda saat ini.'
                : semesterScopeMode === 'active' && semesterPeriod && suratList.length > 0
                  ? `Belum ada surat keluar pada Semester ${semesterPeriod.semester} TP ${semesterPeriod.tahunPelajaran} (${semesterPeriod.dateRangeLabel}). Ada ${suratList.length} data di periode lain.`
                  : 'Belum ada agenda surat keluar yang terdaftar dalam sistem.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {semesterScopeMode === 'active' && onToggleSemesterScope && suratList.length > 0 && (
                <button
                  type="button"
                  onClick={onToggleSemesterScope}
                  className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Calendar className="w-4 h-4" />
                  Tampilkan Semua Periode ({suratList.length})
                </button>
              )}
              {(!searchTerm && selectedStatus === 'Semua' && !isGuest) && (
                <button
                  onClick={handleOpenAdd}
                  className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-5 rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-500/15 cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Surat Keluar Baru
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold tracking-wider border-b border-slate-100">
                  <th className="py-3 px-4 text-center w-12 font-bold text-slate-400">No</th>
                  <th className="py-3 px-3 w-32 font-bold text-slate-500">No. Agenda</th>
                  <th className="py-3 px-3 font-bold text-slate-500">No. Surat</th>
                  <th className="py-3 px-3 font-bold text-slate-500">Tanggal Surat / Kirim</th>
                  <th className="py-3 px-3 font-bold text-slate-500">Penerima</th>
                  <th className="py-3 px-3 font-bold text-slate-500">Perihal</th>
                  <th className="py-3 px-3 font-bold text-slate-500">Pembuat</th>
                  <th className="py-3 px-3 text-center font-bold text-slate-500">Status</th>
                  <th className="py-3 px-4 text-right print:hidden font-bold text-slate-500">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {paginatedSurat.map((s, idx) => {
                  const itemIndex = (currentPage - 1) * itemsPerPage + idx + 1;
                  return (
                    <tr key={s.noAgenda} className="hover:bg-slate-50/50 transition-all duration-150 group">
                      <td className="py-3.5 px-4 text-center text-slate-400 font-bold">{itemIndex}</td>
                      <td className="py-3.5 px-3">
                        <span className="inline-flex items-center justify-center font-mono font-bold bg-indigo-50 text-indigo-600 border border-indigo-100/60 px-2 py-0.5 rounded-lg text-[10px] tracking-wide shadow-xs shadow-indigo-500/5">
                          {s.noAgenda}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-semibold text-slate-700 max-w-[150px]" title={s.noSurat}>
                        <div className="flex flex-col gap-1.5">
                          <span className="truncate block font-semibold text-slate-800 font-mono text-[11px]">{s.noSurat}</span>
                          
                          {s.arsipLink && s.arsipLink !== '-' && (
                            <a
                              href={s.arsipLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 self-start px-2 py-0.5 rounded-md text-[9px] font-bold bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-800 border border-slate-200/60 shadow-2xs transition-all w-fit"
                              title="Lihat Berkas Lampiran"
                            >
                              <LinkIcon className="w-2.5 h-2.5 shrink-0 text-slate-400" />
                              Lihat Berkas
                            </a>
                          )}

                          {rowSyncStates[s.noAgenda] === 'saving' && (
                            <span className="inline-flex items-center gap-1 self-start px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-blue-50 text-blue-600 border border-blue-100 animate-pulse">
                              <span className="w-1 h-1 rounded-full bg-blue-500 animate-ping shrink-0"></span>
                              Sedang Menyinkronkan
                            </span>
                          )}
                          {rowSyncStates[s.noAgenda] === 'saved' && (
                            <span className="inline-flex items-center gap-1 self-start px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-150 animate-fade-in shadow-xs">
                              <Check className="w-2 h-2 text-emerald-600 shrink-0" />
                              Data Tersimpan
                            </span>
                          )}
                          {rowSyncStates[s.noAgenda] === 'deleting' && (
                            <span className="inline-flex items-center gap-1 self-start px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-rose-50 text-rose-600 border border-rose-100 animate-pulse">
                              <span className="w-1 h-1 rounded-full bg-rose-500 animate-ping shrink-0"></span>
                              Sedang Menyinkronkan
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="text-slate-800 font-semibold">{s.tanggalSurat}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 font-medium">Dikirim: {s.tanggalDikirim}</div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-800 font-bold max-w-[150px] truncate" title={s.penerima}>
                        {s.penerima}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 font-medium max-w-[180px]" title={s.perihal}>
                        <div className="truncate font-medium text-slate-600">{s.perihal}</div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 font-medium truncate max-w-[100px]" title={s.pembuat}>
                        {s.pembuat || '-'}
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full text-[10px] font-extrabold border ${
                            s.status === 'Arsip'
                              ? 'bg-slate-50 text-slate-600 border-slate-200/80'
                              : s.status === 'Terkirim'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/85'
                              : 'bg-amber-50 text-amber-700 border-amber-200/85'
                          }`}
                        >
                          <span className={`w-1 h-1 rounded-full mr-1.5 ${
                            s.status === 'Arsip'
                              ? 'bg-slate-400'
                              : s.status === 'Terkirim'
                              ? 'bg-emerald-500'
                              : 'bg-amber-500'
                          }`}></span>
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap print:hidden">
                        <div className="flex items-center justify-end gap-1 opacity-90 lg:opacity-0 lg:group-hover:opacity-100 transition-all duration-200">
                          <button
                            onClick={() => setSelectedDetail(s)}
                            className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-800 rounded-lg transition-colors cursor-pointer"
                            title="Detail Surat"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                           {!isGuest && (!currentUserRole || currentUserRole !== 'Guru' || (s.createdBy && s.createdBy.toLowerCase() === currentUserEmail?.toLowerCase())) && (
                            <>
                              <button
                                onClick={() => handleOpenEdit(s)}
                                className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-indigo-600 rounded-lg transition-colors cursor-pointer"
                                title="Edit"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteClick(s)}
                                className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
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

      {/* 4. PAGINATION FOOTER */}
      {!isLoading && filteredSurat.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100 text-xs text-slate-500 print:hidden">
          <div>
            Menampilkan <strong className="font-bold">{paginatedSurat.length}</strong> dari{' '}
            <strong className="font-bold">{filteredSurat.length}</strong> agenda surat keluar
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="font-medium text-slate-800">
              Halaman {currentPage} dari {totalPages || 1}
            </span>

            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages || totalPages === 0}
              className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 5. ADD / EDIT SLIDE-OVER MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-end p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div
            className="absolute inset-0"
            onClick={() => !actionLoading && setIsModalOpen(false)}
          />

          <div className="relative w-full max-w-lg bg-white h-full sm:h-auto sm:rounded-3xl p-6 shadow-2xl flex flex-col justify-between max-h-screen overflow-y-auto animate-in slide-in-from-right duration-200">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight flex items-center gap-2">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                    <Send className="w-4 h-4" />
                  </span>
                  {editingSurat ? 'Ubah Agenda Surat Keluar' : 'Agenda Surat Keluar Baru'}
                </h4>
                <button
                  onClick={() => setIsModalOpen(false)}
                  disabled={actionLoading}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-800 transition-colors cursor-pointer"
                >
                  &times;
                </button>
              </div>

              {formError && (
                <div className="mt-4 p-3 bg-rose-50 text-rose-800 border border-rose-100 rounded-xl text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>{formError}</div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    No. Agenda *
                  </label>
                  <input
                    type="text"
                    value={noAgenda}
                    onChange={(e) => setNoAgenda(e.target.value)}
                    disabled={!!editingSurat || actionLoading}
                    placeholder="ASK-001"
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    No. Surat *
                  </label>
                  <input
                    type="text"
                    value={noSurat}
                    onChange={(e) => setNoSurat(e.target.value)}
                    disabled={actionLoading}
                    placeholder="Contoh: 421/Kad/VII/2026"
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Tanggal Surat *
                  </label>
                  <input
                    type="date"
                    value={tanggalSurat}
                    onChange={(e) => setTanggalSurat(e.target.value)}
                    disabled={actionLoading}
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Tanggal Dikirim *
                  </label>
                  <input
                    type="date"
                    value={tanggalDikirim}
                    onChange={(e) => setTanggalDikirim(e.target.value)}
                    disabled={actionLoading}
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="col-span-2 space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Penerima / Instansi Tujuan *
                  </label>
                  <input
                    type="text"
                    value={penerima}
                    onChange={(e) => setPenerima(e.target.value)}
                    disabled={actionLoading}
                    placeholder="Contoh: Wali Murid Kelas XII, SMP Negeri 1 Sleman"
                    className="w-full p-2.5 text-xs bg-slate-50/50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold text-slate-800"
                  />
                </div>

                <div className="col-span-2 space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Perihal Surat *
                  </label>
                  <textarea
                    value={perihal}
                    onChange={(e) => setPerihal(e.target.value)}
                    disabled={actionLoading}
                    placeholder="Isi ringkasan perihal surat..."
                    rows={2}
                    className="w-full p-2.5 text-xs bg-slate-50/50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Pembuat / Pengonsep Surat
                  </label>
                  <input
                    type="text"
                    value={pembuat}
                    onChange={(e) => setPembuat(e.target.value)}
                    disabled={actionLoading}
                    placeholder="Contoh: Tata Usaha, Humas, Kepsek"
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Status Dokumen
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    disabled={actionLoading}
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Terkirim">Terkirim</option>
                    <option value="Arsip">Arsip</option>
                  </select>
                </div>

                <div className="col-span-2 space-y-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Link Arsip Digital (Cloud / URL)
                  </label>
                  <input
                    type="url"
                    value={arsipLink}
                    onChange={(e) => setArsipLink(e.target.value)}
                    disabled={actionLoading}
                    placeholder="https://example.com/arsip"
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                  />
                </div>
              </form>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100 flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                disabled={actionLoading}
                className="py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={actionLoading}
                className="py-2.5 px-5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-all shadow-md shadow-indigo-500/10 cursor-pointer flex items-center gap-1.5"
              >
                <span>{editingSurat ? 'Simpan Perubahan' : 'Daftarkan Agenda'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. DETAIL SIDEBAR PANEL (MODAL POPUP WITH SCROLLING) */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="absolute inset-0 cursor-default" onClick={() => setSelectedDetail(null)} />

          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl flex flex-col max-h-[90vh] md:max-h-[85vh] animate-in zoom-in-95 duration-200 overflow-hidden border border-slate-100">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <h4 className="text-sm font-bold uppercase text-slate-900 tracking-wider flex items-center gap-2">
                <span className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Send className="w-4 h-4" />
                </span>
                Rincian Agenda Surat Keluar
              </h4>
              <button
                onClick={() => setSelectedDetail(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer text-lg font-bold"
              >
                &times;
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin scrollbar-thumb-slate-200">
              {/* Status Badge header */}
              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100">
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Status Agenda</div>
                  <div className="font-extrabold text-slate-800 text-sm mt-0.5">{selectedDetail.status}</div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    selectedDetail.status === 'Arsip'
                      ? 'bg-slate-200 text-slate-700'
                      : selectedDetail.status === 'Terkirim'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {selectedDetail.status}
                </span>
              </div>

              {/* Informational list */}
              <div className="space-y-4">
                <div className="flex items-center justify-between py-2.5 border-b border-slate-100">
                  <span className="text-slate-500 font-semibold text-xs flex items-center gap-2">
                    <span className="bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">A</span>
                    No. Agenda
                  </span>
                  <span className="text-slate-900 font-extrabold bg-indigo-50/50 px-2.5 py-1 rounded-lg text-xs">
                    {selectedDetail.noAgenda}
                  </span>
                </div>

                <div className="flex flex-col gap-1 py-2.5 border-b border-slate-100">
                  <span className="text-slate-500 font-semibold text-xs flex items-center gap-2">
                    <span className="bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">B</span>
                    No. Surat
                  </span>
                  <span className="text-slate-800 font-bold font-mono text-xs break-all mt-1 bg-slate-50 p-3 rounded-xl border border-slate-100/80">
                    {selectedDetail.noSurat}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 py-2.5 border-b border-slate-100">
                  <div className="flex flex-col gap-1">
                    <span className="text-slate-500 font-semibold text-xs flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                      Tanggal Surat
                    </span>
                    <span className="text-slate-800 font-bold text-xs mt-0.5 bg-slate-50/50 px-2 py-1.5 rounded-lg border border-slate-100/50">{selectedDetail.tanggalSurat}</span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-slate-500 font-semibold text-xs flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-emerald-500" />
                      Tanggal Dikirim
                    </span>
                    <span className="text-slate-800 font-bold text-xs mt-0.5 bg-slate-50/50 px-2 py-1.5 rounded-lg border border-slate-100/50">{selectedDetail.tanggalDikirim}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-1 py-2.5 border-b border-slate-100">
                  <span className="text-slate-500 font-semibold text-xs flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-500" />
                    Penerima / Instansi Tujuan
                  </span>
                  <span className="text-slate-850 font-bold text-xs mt-1 bg-slate-50/50 p-2.5 rounded-lg border border-slate-100/50">{selectedDetail.penerima}</span>
                </div>

                <div className="flex flex-col gap-1 py-2.5 border-b border-slate-100">
                  <span className="text-slate-500 font-semibold text-xs flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-amber-500" />
                    Perihal / Ringkasan Isi
                  </span>
                  <p className="text-slate-750 text-xs mt-1.5 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                    {selectedDetail.perihal}
                  </p>
                </div>

                <div className="flex items-center justify-between py-2.5 border-b border-slate-100">
                  <span className="text-slate-500 font-semibold text-xs flex items-center gap-1.5">
                    <PenTool className="w-3.5 h-3.5 text-sky-500" />
                    Pembuat / Pengonsep
                  </span>
                  <span className="text-slate-800 font-bold text-xs bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100/50">{selectedDetail.pembuat || '-'}</span>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <span className="text-slate-500 font-semibold text-xs flex items-center gap-1.5">
                    <LinkIcon className="w-3.5 h-3.5 text-emerald-500" />
                    Berkas / Arsip Digital
                  </span>
                  {selectedDetail.arsipLink && selectedDetail.arsipLink !== '-' ? (
                    <a
                      href={selectedDetail.arsipLink}
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 hover:text-indigo-700 font-extrabold flex items-center gap-1 text-xs bg-indigo-50 hover:bg-indigo-100/80 px-3 py-1 rounded-lg transition-all"
                    >
                      Buka Dokumen &rarr;
                    </a>
                  ) : (
                    <span className="text-slate-400 text-xs italic bg-slate-50 px-2.5 py-1 rounded-lg">Belum dilampirkan</span>
                  )}
                </div>

                {/* AUTOMATED QR CODE FOR PHYSICAL MAIL ADHESIVE */}
                <div className="mt-4 p-4 bg-slate-50 border border-slate-150 rounded-xl flex flex-col xs:flex-row items-center gap-4">
                  <div className="bg-white p-2 rounded-lg border border-slate-200 shadow-xs flex-shrink-0">
                    <img 
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(`${window.location.origin}/?tab=surat_keluar&agenda=${encodeURIComponent(selectedDetail.noAgenda)}`)}`}
                      alt="QR Code Agenda"
                      className="w-20 h-20"
                    />
                  </div>
                  <div className="flex-1 space-y-1 text-center xs:text-left">
                    <div className="text-xs font-bold text-slate-850">QR Code Validasi Dokumen</div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Pindai QR ini untuk merujuk langsung ke rincian digital dokumen resmi ini. Cetak dan tempel pada surat keluar fisik Anda.
                    </p>
                    <div className="flex gap-2 justify-center xs:justify-start pt-1.5">
                      <button
                        onClick={() => handleDownloadQrCode(selectedDetail.noAgenda, `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(`${window.location.origin}/?tab=surat_keluar&agenda=${encodeURIComponent(selectedDetail.noAgenda)}`)}`)}
                        className="text-[10px] font-extrabold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer"
                      >
                        Unduh PNG
                      </button>
                      <button
                        onClick={() => handlePrintQrCode(selectedDetail.noAgenda, `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(`${window.location.origin}/?tab=surat_keluar&agenda=${encodeURIComponent(selectedDetail.noAgenda)}`)}`)}
                        className="text-[10px] font-extrabold text-slate-700 hover:text-slate-950 bg-slate-200/50 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer"
                      >
                        Cetak Lembar
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer buttons */}
            <div className="p-6 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row gap-2">
              <button
                onClick={() => handleCopyToClipboard(selectedDetail)}
                className="flex-1 py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs flex items-center justify-center gap-2 border border-slate-200 transition-all cursor-pointer shadow-xs"
              >
                {isCopied ? <Check className="w-4 h-4 text-emerald-600 animate-bounce" /> : <Copy className="w-4 h-4 text-slate-500" />}
                <span>{isCopied ? 'Tersalin ke Clipboard!' : 'Salin Info Surat'}</span>
              </button>

              <button
                onClick={() => setSelectedDetail(null)}
                className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-850 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-md shadow-slate-900/10"
              >
                Tutup Rincian
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. HIDDEN PRINT AREA FOR SINGLE DOCUMENT */}
      <div className="hidden print:block print:p-0" id="print-surat-keluar-only">
        <div className="text-center space-y-2 pb-6 border-b-2 border-double border-black">
          <h1 className="text-xl font-extrabold uppercase">AGENDA PERSURATAN SEKOLAH</h1>
          <h2 className="text-sm font-semibold tracking-wide">LAPORAN AGENDA SURAT KELUAR DINAS RESMI</h2>
          <p className="text-xs text-gray-500">Dicetak pada tanggal: {new Date().toLocaleDateString('id-ID')}</p>
        </div>
        <div className="py-4 space-y-1">
          <p className="text-xs">Total Agenda: <strong className="font-bold">{suratList.length} surat</strong></p>
        </div>
        <table className="w-full border-collapse border border-black text-[10px]">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-black p-2 text-center w-8">No</th>
              <th className="border border-black p-2 text-center">No. Agenda</th>
              <th className="border border-black p-2">No. Surat</th>
              <th className="border border-black p-2 text-center">Tgl Surat</th>
              <th className="border border-black p-2 text-center">Tgl Dikirim</th>
              <th className="border border-black p-2">Penerima Tujuan</th>
              <th className="border border-black p-2">Perihal</th>
              <th className="border border-black p-2">Pembuat</th>
              <th className="border border-black p-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {suratList.map((s, idx) => (
              <tr key={s.noAgenda}>
                <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                <td className="border border-black p-1.5 text-center font-bold">{s.noAgenda}</td>
                <td className="border border-black p-1.5 font-mono">{s.noSurat}</td>
                <td className="border border-black p-1.5 text-center whitespace-nowrap">{s.tanggalSurat}</td>
                <td className="border border-black p-1.5 text-center whitespace-nowrap">{s.tanggalDikirim}</td>
                <td className="border border-black p-1.5 font-bold">{s.penerima}</td>
                <td className="border border-black p-1.5">{s.perihal}</td>
                <td className="border border-black p-1.5">{s.pembuat}</td>
                <td className="border border-black p-1.5 text-center font-bold uppercase">{s.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* MODAL KONFIRMASI HAPUS SURAT KELUAR */}
      {suratToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-150 space-y-4">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">Hapus Agenda Surat Keluar?</h4>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Apakah Anda yakin ingin menghapus agenda surat keluar <strong className="text-slate-700">{suratToDelete.noSurat}</strong>? Tindakan ini akan menghapus data di Google Sheet secara permanen.
              </p>
            </div>
            {deleteError && (
              <div className="p-3 bg-rose-50 border border-rose-100 text-rose-700 text-[10px] font-semibold rounded-xl flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSuratToDelete(null);
                  setDeleteError(null);
                }}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSurat}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUCCESS MODAL WITH AUTOMATIC QR CODE GENERATOR */}
      {savedLetterForQr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="absolute inset-0 cursor-default" onClick={() => setSavedLetterForQr(null)} />
          
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 flex flex-col items-center text-center animate-in zoom-in-95 duration-200 border border-slate-100 space-y-4">
            {/* Success Icon */}
            <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center">
              <CheckCircle className="w-5.5 h-5.5" />
            </div>
            
            {/* Header Text */}
            <div className="space-y-1">
              <h3 className="font-extrabold text-slate-900 text-sm">Surat Keluar Berhasil Disimpan!</h3>
              <p className="text-[11px] text-slate-500 leading-normal">
                Sistem telah menghasilkan QR Code otomatis untuk Agenda No: <strong className="text-indigo-600 font-extrabold font-mono">{savedLetterForQr.noAgenda}</strong>.
              </p>
            </div>
            
            {/* Generated QR Code Card Frame */}
            <div className="w-full bg-slate-50 p-4 rounded-xl border border-slate-150 flex flex-col items-center justify-center space-y-2">
              <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-xs">
                <img 
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(`${window.location.origin}/?tab=surat_keluar&agenda=${encodeURIComponent(savedLetterForQr.noAgenda)}`)}`}
                  alt="QR Code Agenda"
                  className="w-32 h-32"
                />
              </div>
              <div className="space-y-0.5">
                <div className="text-xs font-extrabold text-slate-800 font-mono tracking-wide">{savedLetterForQr.noAgenda}</div>
                <div className="text-[9px] text-slate-400 uppercase font-black tracking-widest">EDUMASTER VALIDASI RESMI</div>
              </div>
              <p className="text-[9px] text-slate-400 leading-relaxed max-w-xs text-center">
                Pindai QR Code di atas dengan smartphone untuk melihat rincian digital surat ini. Cetak untuk ditempelkan pada fisik surat keluar.
              </p>
            </div>
            
            {/* Action Buttons */}
            <div className="w-full grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => handleDownloadQrCode(savedLetterForQr.noAgenda, `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(`${window.location.origin}/?tab=surat_keluar&agenda=${encodeURIComponent(savedLetterForQr.noAgenda)}`)}`)}
                className="py-2 px-3 bg-white hover:bg-slate-50 text-slate-750 font-extrabold rounded-lg text-xs flex items-center justify-center gap-1 border border-slate-250 transition-all cursor-pointer"
              >
                Unduh PNG
              </button>
              <button
                onClick={() => handlePrintQrCode(savedLetterForQr.noAgenda, `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(`${window.location.origin}/?tab=surat_keluar&agenda=${encodeURIComponent(savedLetterForQr.noAgenda)}`)}`)}
                className="py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-lg text-xs flex items-center justify-center gap-1 transition-all cursor-pointer shadow-sm shadow-indigo-500/10"
              >
                Cetak Lembar
              </button>
            </div>
            
            <div className="w-full grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => {
                  setSelectedDetail(savedLetterForQr);
                  setSavedLetterForQr(null);
                }}
                className="py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-[11px] cursor-pointer transition-all"
              >
                Lihat Rincian
              </button>
              <button
                onClick={() => setSavedLetterForQr(null)}
                className="py-1.5 px-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-[11px] cursor-pointer transition-all"
              >
                Selesai & Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
