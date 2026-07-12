import React, { useState, useMemo, useEffect } from 'react';
import { SuratMasuk } from '../types';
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
  Mail,
  User,
  Calendar,
  FileText,
  Link as LinkIcon,
  Forward,
  FileUp,
  HardDrive,
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface SuratMasukTableProps {
  suratList: SuratMasuk[];
  onAdd: (s: SuratMasuk) => Promise<void>;
  onUpdate: (s: SuratMasuk) => Promise<void>;
  onDelete: (s: SuratMasuk) => Promise<void>;
  isLoading: boolean;
  initialOpenAdd?: boolean;
  onResetOpenAdd?: () => void;
  agendaPrefix?: string;
  accessToken?: string | null;
}

export default function SuratMasukTable({
  suratList,
  onAdd,
  onUpdate,
  onDelete,
  isLoading,
  initialOpenAdd,
  onResetOpenAdd,
  agendaPrefix,
  accessToken,
}: SuratMasukTableProps) {
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('Semua');

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSurat, setEditingSurat] = useState<SuratMasuk | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<SuratMasuk | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  // Google Drive upload states
  const [driveUploading, setDriveUploading] = useState(false);
  const [driveUploadError, setDriveUploadError] = useState<string | null>(null);
  const [driveUploadSuccess, setDriveUploadSuccess] = useState<string | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Form Fields
  const [noAgenda, setNoAgenda] = useState('');
  const [noSurat, setNoSurat] = useState('');
  const [tanggalSurat, setTanggalSurat] = useState('');
  const [tanggalDiterima, setTanggalDiterima] = useState('');
  const [pengirim, setPengirim] = useState('');
  const [perihal, setPerihal] = useState('');
  const [disposisi, setDisposisi] = useState('');
  const [status, setStatus] = useState('Proses');
  const [arsipLink, setArsipLink] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rowSyncStates, setRowSyncStates] = useState<Record<string, 'saving' | 'saved' | 'deleting'>>({});
  const [suratToDelete, setSuratToDelete] = useState<SuratMasuk | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // List of unique statuses
  const uniqueStatuses = ['Semua', 'Proses', 'Selesai', 'Arsip'];

  // Filtering Logic
  const filteredSurat = useMemo(() => {
    return suratList.filter((s) => {
      const matchSearch =
        (s.noAgenda || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (s.noSurat || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (s.pengirim || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (s.perihal || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (s.disposisi || '').toLowerCase().includes(searchTerm.toLowerCase());

      const matchStatus = selectedStatus === 'Semua' || s.status === selectedStatus;

      return matchSearch && matchStatus;
    });
  }, [suratList, searchTerm, selectedStatus]);

  // Pagination Logic
  const paginatedSurat = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredSurat.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredSurat, currentPage]);

  const totalPages = Math.ceil(filteredSurat.length / itemsPerPage);

  // Open Add Modal
  const handleOpenAdd = () => {
    const prefix = agendaPrefix || 'LL1M-';
    
    // Find the maximum sequential number matching this prefix in the existing list
    let maxNum = 0;
    for (const s of suratList) {
      if (s.noAgenda && s.noAgenda.startsWith(prefix)) {
        const suffixStr = s.noAgenda.slice(prefix.length);
        const num = parseInt(suffixStr, 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
    
    // Read the saved starting number from localStorage
    const savedStartVal = localStorage.getItem('edumaster_surat_masuk_start_num');
    const startNum = savedStartVal ? parseInt(savedStartVal, 10) : 1;
    
    // Suggest the next index
    const nextNum = Math.max(maxNum > 0 ? maxNum + 1 : startNum, suratList.length + 1, startNum);
    const agendaSug = `${prefix}${String(nextNum).padStart(3, '0')}`;

    setNoAgenda(agendaSug);
    setNoSurat('');
    setTanggalSurat(new Date().toISOString().split('T')[0]);
    setTanggalDiterima(new Date().toISOString().split('T')[0]);
    setPengirim('');
    setPerihal('');
    setDisposisi('');
    setStatus('Proses');
    setArsipLink('');
    setEditingSurat(null);
    setFormError(null);
    setDriveUploading(false);
    setDriveUploadError(null);
    setDriveUploadSuccess(null);
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (initialOpenAdd) {
      handleOpenAdd();
      if (onResetOpenAdd) {
        onResetOpenAdd();
      }
    }
  }, [initialOpenAdd, onResetOpenAdd]);

  // Open Edit Modal
  const handleOpenEdit = (s: SuratMasuk) => {
    setEditingSurat(s);
    setNoAgenda(s.noAgenda);
    setNoSurat(s.noSurat);
    setTanggalSurat(s.tanggalSurat);
    setTanggalDiterima(s.tanggalDiterima);
    setPengirim(s.pengirim);
    setPerihal(s.perihal);
    setDisposisi(s.disposisi);
    setStatus(s.status);
    setArsipLink(s.arsipLink);
    setFormError(null);
    setDriveUploading(false);
    setDriveUploadError(null);
    setDriveUploadSuccess(null);
    setIsModalOpen(true);
  };

  // Google Drive upload handler
  const handleDriveUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!accessToken) {
      setDriveUploadError('Silakan login menggunakan Google Akun terlebih dahulu.');
      return;
    }

    setDriveUploading(true);
    setDriveUploadError(null);
    setDriveUploadSuccess(null);

    try {
      const { uploadFileToDrive } = await import('../lib/drive');
      const result = await uploadFileToDrive(accessToken, file);
      setArsipLink(result.webViewLink);
      setDriveUploadSuccess(`Berhasil diunggah: ${result.name}`);
    } catch (err: any) {
      console.error(err);
      setDriveUploadError(err.message || 'Gagal mengunggah file ke Google Drive.');
    } finally {
      setDriveUploading(false);
    }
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
    if (!tanggalDiterima) {
      setFormError('Tanggal Diterima wajib dipilih.');
      return;
    }
    if (!pengirim.trim()) {
      setFormError('Nama Pengirim wajib diisi.');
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
      const data: SuratMasuk = {
        noAgenda: noAgenda.trim(),
        noSurat: noSurat.trim(),
        tanggalSurat,
        tanggalDiterima,
        pengirim: pengirim.trim(),
        perihal: perihal.trim(),
        disposisi: disposisi.trim() || '-',
        status,
        arsipLink: arsipLink.trim() || '-',
        rowNumber: editingSurat?.rowNumber,
        rawRow: editingSurat?.rawRow,
      };

      if (editingSurat) {
        await onUpdate(data);
      } else {
        // Prevent duplicate No. Agenda if adding new
        const exists = suratList.some((s) => s.noAgenda.toLowerCase() === noAgenda.trim().toLowerCase());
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
  const handleDeleteClick = (s: SuratMasuk) => {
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
  const handleCopyToClipboard = (s: SuratMasuk) => {
    const text = `=== AGENDA SURAT MASUK ===
No. Agenda: ${s.noAgenda}
No. Surat: ${s.noSurat}
Tanggal Surat: ${s.tanggalSurat}
Tanggal Diterima: ${s.tanggalDiterima}
Pengirim: ${s.pengirim}
Perihal: ${s.perihal}
Disposisi: ${s.disposisi}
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
      'Tanggal Diterima': s.tanggalDiterima,
      Pengirim: s.pengirim,
      Perihal: s.perihal,
      'Disposisi Ke': s.disposisi,
      Status: s.status,
      'Link File': s.arsipLink,
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'SuratMasuk');
    XLSX.writeFile(wb, 'Agenda_Surat_Masuk_EduMaster.xlsx');
  };

  // Direct Browser Print
  const triggerPrint = () => {
    window.print();
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-6 space-y-6 relative" id="surat-masuk-section">
      
      {/* 1. TOP HEADER ACTION ROW */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-black tracking-tight text-slate-900 uppercase flex items-center gap-2">
            <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
              <Mail className="w-5 h-5" />
            </span>
            Agenda Surat Masuk
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Daftar surat masuk resmi sekolah yang diterima, dilengkapi pencatatan No. Agenda, disposisi, dan pelacakan status tindak lanjut.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={exportToExcel}
            className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95"
            title="Ekspor ke Excel"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span className="hidden sm:inline">Excel</span>
          </button>

          <button
            onClick={triggerPrint}
            className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95"
            title="Cetak Laporan Surat Masuk"
          >
            <Printer className="w-4 h-4" />
            <span className="hidden sm:inline">Cetak PDF</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/10 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Surat Masuk</span>
          </button>
        </div>
      </div>

      {/* 2. SEARCH AND FILTERS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 bg-slate-50/50 p-4 rounded-2xl border border-slate-100/80">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari berdasarkan No. Agenda, No. Surat, Pengirim, Perihal..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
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
            className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none font-medium cursor-pointer"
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
            <div className="w-7 h-7 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mb-3"></div>
            <p className="text-xs font-semibold">Mengambil Data Lembar Google Sheets...</p>
          </div>
        ) : filteredSurat.length === 0 ? (
          <div className="py-16 text-center text-slate-400 bg-white flex flex-col items-center justify-center">
            <Mail className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-700">Tidak ada data agenda surat masuk</p>
            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto px-4">
              {searchTerm || selectedStatus !== 'Semua'
                ? 'Tidak ada data yang cocok dengan kriteria filter pencarian Anda saat ini.'
                : 'Belum ada agenda surat masuk yang terdaftar dalam sistem.'}
            </p>
            {(!searchTerm && selectedStatus === 'Semua') && (
              <button
                onClick={handleOpenAdd}
                className="mt-5 flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-5 rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/15 cursor-pointer active:scale-95"
              >
                <Plus className="w-4 h-4" />
                Tambah Surat Masuk Baru
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold tracking-wider border-b border-slate-100">
                  <th className="py-3 px-4 text-center w-12 font-bold text-slate-400">No</th>
                  <th className="py-3 px-3 w-32 font-bold text-slate-500">No. Agenda</th>
                  <th className="py-3 px-3 font-bold text-slate-500">No. Surat</th>
                  <th className="py-3 px-3 font-bold text-slate-500">Tanggal Surat / Diterima</th>
                  <th className="py-3 px-3 font-bold text-slate-500">Pengirim</th>
                  <th className="py-3 px-3 font-bold text-slate-500">Perihal</th>
                  <th className="py-3 px-3 font-bold text-slate-500">Disposisi</th>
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
                        <span className="inline-flex items-center justify-center font-mono font-bold bg-blue-50 text-blue-600 border border-blue-100/60 px-2 py-0.5 rounded-lg text-[10px] tracking-wide shadow-xs shadow-blue-500/5">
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
                        <div className="text-[10px] text-slate-400 mt-0.5 font-medium">Diterima: {s.tanggalDiterima}</div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-800 font-bold max-w-[150px] truncate" title={s.pengirim}>
                        {s.pengirim}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 font-medium max-w-[180px]" title={s.perihal}>
                        <div className="truncate font-medium text-slate-600">{s.perihal}</div>
                      </td>
                      <td className="py-3.5 px-3">
                        {s.disposisi && s.disposisi !== '-' ? (
                          <span className="bg-slate-50 border border-slate-100 text-slate-600 px-2 py-0.5 rounded-md text-[10px] font-semibold max-w-[120px] truncate inline-block">
                            {s.disposisi}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-semibold">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full text-[10px] font-extrabold border ${
                            s.status === 'Arsip'
                              ? 'bg-slate-50 text-slate-600 border-slate-200/80'
                              : s.status === 'Selesai'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/85'
                              : 'bg-amber-50 text-amber-700 border-amber-200/85'
                          }`}
                        >
                          <span className={`w-1 h-1 rounded-full mr-1.5 ${
                            s.status === 'Arsip'
                              ? 'bg-slate-400'
                              : s.status === 'Selesai'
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
                          <button
                            onClick={() => handleOpenEdit(s)}
                            className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-blue-600 rounded-lg transition-colors cursor-pointer"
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
            <strong className="font-bold">{filteredSurat.length}</strong> agenda surat masuk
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
                  <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
                    <Mail className="w-4 h-4" />
                  </span>
                  {editingSurat ? 'Ubah Agenda Surat Masuk' : 'Agenda Surat Masuk Baru'}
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
                    placeholder="ASM-001"
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-bold"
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
                    placeholder="Contoh: 120/Sek/VI/2026"
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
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
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Tanggal Diterima *
                  </label>
                  <input
                    type="date"
                    value={tanggalDiterima}
                    onChange={(e) => setTanggalDiterima(e.target.value)}
                    disabled={actionLoading}
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="col-span-2 space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Nama Pengirim / Instansi Asal *
                  </label>
                  <input
                    type="text"
                    value={pengirim}
                    onChange={(e) => setPengirim(e.target.value)}
                    disabled={actionLoading}
                    placeholder="Contoh: Dinas Pendidikan Kabupaten Sleman"
                    className="w-full p-2.5 text-xs bg-slate-50/50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-slate-800"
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
                    className="w-full p-2.5 text-xs bg-slate-50/50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Disposisi Tindak Lanjut Ke
                  </label>
                  <input
                    type="text"
                    value={disposisi}
                    onChange={(e) => setDisposisi(e.target.value)}
                    disabled={actionLoading}
                    placeholder="Contoh: Kepala Sekolah, Wakasek Kesiswaan"
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="Proses">Proses</option>
                    <option value="Selesai">Selesai</option>
                    <option value="Arsip">Arsip</option>
                  </select>
                </div>

                <div className="col-span-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Link Arsip Digital (Google Drive / Cloud)
                    </label>
                    {accessToken && (
                      <span className="text-[9px] font-black uppercase text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 flex items-center gap-1">
                        <HardDrive className="w-2.5 h-2.5" /> G-Drive Terkoneksi
                      </span>
                    )}
                  </div>
                  
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={arsipLink}
                      onChange={(e) => setArsipLink(e.target.value)}
                      disabled={actionLoading || driveUploading}
                      placeholder="https://drive.google.com/..."
                      className="flex-1 p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                    />

                    {accessToken ? (
                      <div className="relative shrink-0">
                        <input
                          type="file"
                          id="drive-file-upload-masuk"
                          className="hidden"
                          onChange={handleDriveUpload}
                          disabled={actionLoading || driveUploading}
                        />
                        <label
                          htmlFor="drive-file-upload-masuk"
                          className={`flex items-center gap-1.5 px-3.5 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 hover:text-blue-900 font-bold text-xs rounded-xl border border-blue-200 cursor-pointer transition-all active:scale-95 select-none ${
                            driveUploading ? 'opacity-50 cursor-not-allowed pointer-events-none' : ''
                          }`}
                        >
                          {driveUploading ? (
                            <span className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></span>
                          ) : (
                            <FileUp className="w-3.5 h-3.5" />
                          )}
                          <span>Unggah File</span>
                        </label>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => alert('Silakan login menggunakan Google Akun untuk mengaktifkan Google Drive upload.')}
                        className="flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-50 text-slate-400 font-bold text-xs rounded-xl border border-slate-200 cursor-not-allowed select-none"
                        title="Google Drive Belum Terkoneksi"
                      >
                        <FileUp className="w-3.5 h-3.5" />
                        <span>Unggah</span>
                      </button>
                    )}
                  </div>

                  {driveUploading && (
                    <div className="w-full bg-blue-50 border border-blue-100 p-2.5 rounded-xl text-[10px] text-blue-700 font-semibold flex items-center gap-2 animate-pulse">
                      <div className="w-2.5 h-2.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                      <span>Sedang mengunggah ke Google Drive... Mohon tunggu.</span>
                    </div>
                  )}

                  {driveUploadError && (
                    <div className="w-full bg-rose-50 border border-rose-100 p-2.5 rounded-xl text-[10px] text-rose-700 font-semibold flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      <span>{driveUploadError}</span>
                    </div>
                  )}

                  {driveUploadSuccess && (
                    <div className="w-full bg-emerald-50 border border-emerald-100 p-2.5 rounded-xl text-[10px] text-emerald-700 font-semibold flex items-center gap-1.5 animate-fade-in">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">{driveUploadSuccess}</span>
                    </div>
                  )}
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
                className="py-2.5 px-5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-md shadow-blue-500/10 cursor-pointer flex items-center gap-1.5"
              >
                {actionLoading && <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>}
                <span>{editingSurat ? 'Simpan Perubahan' : 'Daftarkan Agenda'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. DETAIL SIDEBAR PANEL (DRAWER) */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/60 backdrop-blur-xs">
          <div className="absolute inset-0" onClick={() => setSelectedDetail(null)} />

          <div className="relative w-full max-w-md bg-white h-full shadow-2xl p-6 flex flex-col justify-between animate-in slide-in-from-right duration-200">
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight flex items-center gap-1.5">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                    <Mail className="w-4 h-4" />
                  </span>
                  Rincian Agenda Surat
                </h4>
                <button
                  onClick={() => setSelectedDetail(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-800 cursor-pointer"
                >
                  &times;
                </button>
              </div>

              {/* Status Badge header */}
              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Status Agenda</div>
                  <div className="font-bold text-slate-800 text-sm mt-1">{selectedDetail.status}</div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    selectedDetail.status === 'Arsip'
                      ? 'bg-slate-200 text-slate-700'
                      : selectedDetail.status === 'Selesai'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {selectedDetail.status}
                </span>
              </div>

              {/* Informational list */}
              <div className="space-y-3.5">
                <div className="flex items-center justify-between py-2 border-b border-slate-50">
                  <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">A</span>
                    No. Agenda
                  </span>
                  <span className="text-slate-800 font-bold bg-blue-50/50 px-2.5 py-0.5 rounded-lg text-xs">
                    {selectedDetail.noAgenda}
                  </span>
                </div>

                <div className="flex flex-col gap-1 py-2 border-b border-slate-50">
                  <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">B</span>
                    No. Surat
                  </span>
                  <span className="text-slate-800 font-semibold font-mono text-xs break-all mt-1 bg-slate-50 p-2 rounded-xl border border-slate-100">
                    {selectedDetail.noSurat}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2 border-b border-slate-50">
                  <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-500" />
                    Tanggal Surat
                  </span>
                  <span className="text-slate-700 font-medium">{selectedDetail.tanggalSurat}</span>
                </div>

                <div className="flex items-center justify-between py-2 border-b border-slate-50">
                  <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-500" />
                    Tanggal Diterima
                  </span>
                  <span className="text-slate-700 font-medium">{selectedDetail.tanggalDiterima}</span>
                </div>

                <div className="flex flex-col gap-1 py-2 border-b border-slate-50">
                  <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-500" />
                    Pengirim / Asal Surat
                  </span>
                  <span className="text-slate-800 font-bold text-xs mt-0.5">{selectedDetail.pengirim}</span>
                </div>

                <div className="flex flex-col gap-1 py-2 border-b border-slate-50">
                  <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-amber-500" />
                    Perihal / Ringkasan Isi
                  </span>
                  <p className="text-slate-600 text-xs mt-1 leading-relaxed bg-slate-50/50 p-3 rounded-2xl border border-slate-100">
                    {selectedDetail.perihal}
                  </p>
                </div>

                <div className="flex items-center justify-between py-2 border-b border-slate-50">
                  <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <Forward className="w-3.5 h-3.5 text-sky-500" />
                    Disposisi Ke
                  </span>
                  <span className="text-slate-700 font-semibold font-mono text-xs">{selectedDetail.disposisi || '-'}</span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                    <LinkIcon className="w-3.5 h-3.5 text-emerald-500" />
                    Berkas / Arsip Digital
                  </span>
                  {selectedDetail.arsipLink && selectedDetail.arsipLink !== '-' ? (
                    <a
                      href={selectedDetail.arsipLink}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 hover:underline font-bold flex items-center gap-1 text-[11px]"
                    >
                      Buka Dokumen &rarr;
                    </a>
                  ) : (
                    <span className="text-slate-400">Belum dilampirkan</span>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100 space-y-2">
              <button
                onClick={() => handleCopyToClipboard(selectedDetail)}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{isCopied ? 'Tersalin ke Clipboard!' : 'Salin Info Surat'}</span>
              </button>

              <button
                onClick={() => setSelectedDetail(null)}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-850 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Tutup Rincian
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. HIDDEN PRINT AREA FOR SINGLE DOCUMENT */}
      <div className="hidden print:block print:p-0" id="print-surat-masuk-only">
        <div className="text-center space-y-2 pb-6 border-b-2 border-double border-black">
          <h1 className="text-xl font-extrabold uppercase">AGENDA PERSURATAN SEKOLAH</h1>
          <h2 className="text-sm font-semibold tracking-wide">LAPORAN AGENDA SURAT MASUK MASUK RESMI</h2>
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
              <th className="border border-black p-2 text-center">Tgl Diterima</th>
              <th className="border border-black p-2">Pengirim</th>
              <th className="border border-black p-2">Perihal</th>
              <th className="border border-black p-2">Disposisi</th>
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
                <td className="border border-black p-1.5 text-center whitespace-nowrap">{s.tanggalDiterima}</td>
                <td className="border border-black p-1.5 font-bold">{s.pengirim}</td>
                <td className="border border-black p-1.5">{s.perihal}</td>
                <td className="border border-black p-1.5 font-mono">{s.disposisi}</td>
                <td className="border border-black p-1.5 text-center font-bold uppercase">{s.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* MODAL KONFIRMASI HAPUS SURAT MASUK */}
      {suratToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-150 space-y-4">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">Hapus Agenda Surat Masuk?</h4>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Apakah Anda yakin ingin menghapus agenda surat masuk <strong className="text-slate-700">{suratToDelete.noSurat}</strong>? Tindakan ini akan menghapus data di Google Sheet secara permanen.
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
    </div>
  );
}
