import React, { useState, useMemo } from 'react';
import { Guru } from '../types';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  FileSpreadsheet,
  Printer,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  Briefcase,
  Filter,
  CheckCircle,
  AlertCircle,
  Eye,
  Copy,
  Check,
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface GuruTableProps {
  guru: Guru[];
  onAdd: (g: Guru) => Promise<void>;
  onUpdate: (g: Guru) => Promise<void>;
  onDelete: (g: Guru) => Promise<void>;
  isLoading: boolean;
  currentUserRole?: string;
}

export default function GuruTable({
  guru,
  onAdd,
  onUpdate,
  onDelete,
  isLoading,
  currentUserRole,
}: GuruTableProps) {
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('Semua');
  const [selectedGender, setSelectedGender] = useState('Semua');

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGuru, setEditingGuru] = useState<Guru | null>(null);
  const [selectedDetailGuru, setSelectedDetailGuru] = useState<Guru | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Form Fields
  const [nip, setNip] = useState('');
  const [nama, setNama] = useState('');
  const [jenisKelamin, setJenisKelamin] = useState<'L' | 'P'>('L');
  const [jenisPtk, setJenisPtk] = useState('');
  const [golongan, setGolongan] = useState('');
  const [telepon, setTelepon] = useState('');
  const [status, setStatus] = useState('Honorer');
  const [tempatLahir, setTempatLahir] = useState('');
  const [tanggalLahir, setTanggalLahir] = useState('');
  const [nuptk, setNuptk] = useState('');
  const [tugasTambahan, setTugasTambahan] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rowSyncStates, setRowSyncStates] = useState<Record<string, 'saving' | 'saved' | 'deleting'>>({});
  const [guruToDelete, setGuruToDelete] = useState<Guru | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // List of all unique statuses for filtering
  const uniqueStatuses = useMemo(() => {
    const set = new Set<string>();
    guru.forEach((g) => {
      if (g.status) set.add(g.status);
    });
    return ['Semua', ...Array.from(set)];
  }, [guru]);

  // Filtering Logic
  const filteredGuru = useMemo(() => {
    return guru.filter((g) => {
      const matchSearch =
        g.nama.toLowerCase().includes(searchTerm.toLowerCase()) ||
        g.nip.includes(searchTerm) ||
        (g.jenisPtk || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        g.status.toLowerCase().includes(searchTerm.toLowerCase());

      const matchStatus = selectedStatus === 'Semua' || g.status === selectedStatus;
      const matchGender = selectedGender === 'Semua' || g.jenisKelamin === selectedGender;

      return matchSearch && matchStatus && matchGender;
    });
  }, [guru, searchTerm, selectedStatus, selectedGender]);

  // Pagination Logic
  const paginatedGuru = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredGuru.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredGuru, currentPage]);

  const totalPages = Math.ceil(filteredGuru.length / itemsPerPage);

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingGuru(null);
    setNip('');
    setNama('');
    setJenisKelamin('L');
    setJenisPtk('');
    setGolongan('');
    setTelepon('');
    setStatus('Honorer');
    setTempatLahir('');
    setTanggalLahir('');
    setNuptk('');
    setTugasTambahan('');
    setFormError(null);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (g: Guru) => {
    setEditingGuru(g);
    setNip(g.nip);
    setNama(g.nama);
    setJenisKelamin(g.jenisKelamin);
    setJenisPtk(g.jenisPtk || '');
    setGolongan(g.golongan || '');
    setTelepon(g.telepon);
    setStatus(g.status);
    setTempatLahir(g.tempatLahir || '');
    setTanggalLahir(g.tanggalLahir || '');
    setNuptk(g.nuptk || '');
    setTugasTambahan(g.tugasTambahan || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  // Handle Submit Guru (Add / Update)
  const handleSubmitGuru = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Form Validations
    if (!nip || !nama || !jenisPtk) {
      setFormError('Kolom wajib diisi: NIP, Nama Lengkap, dan Jenis PTK.');
      return;
    }

    // Standard Indonesian NIP length validation (18 digits) or permit "-"
    if (nip !== '-' && !/^\d{18}$/.test(nip.replace(/\s/g, ''))) {
      setFormError('NIP Pegawai Negeri Sipil (PNS) harus berupa 18 digit angka (Gunakan "-" jika guru non-PNS/honorer).');
      return;
    }

    if (telepon !== '-' && telepon !== '' && !/^(\+?62|0|8)[0-9]{7,14}$/.test(telepon.replace(/[\s\-\(\)]/g, ''))) {
      setFormError('Format No. Telepon tidak valid (Gunakan format Indonesia, contoh: 081234567890).');
      return;
    }

    setActionLoading(true);
    const targetNip = nip;
    setRowSyncStates((prev) => ({ ...prev, [targetNip]: 'saving' }));
    try {
      if (editingGuru) {
        // Update
        const updated: Guru = {
          ...editingGuru,
          nip,
          nama,
          jenisKelamin,
          jenisPtk,
          golongan: golongan || '-',
          telepon: telepon || '-',
          status,
          tempatLahir,
          tanggalLahir,
          nuptk: nuptk || '-',
          tugasTambahan: tugasTambahan || '-',
        };
        await onUpdate(updated);
      } else {
        // Check for duplicate NIP
        if (nip !== '-' && guru.some((g) => g.nip === nip)) {
          throw new Error(`Guru dengan NIP ${nip} sudah terdaftar.`);
        }

        // Add
        const added: Guru = {
          nip,
          nama,
          jenisKelamin,
          jenisPtk,
          golongan: golongan || '-',
          telepon: telepon || '-',
          status,
          tempatLahir,
          tanggalLahir,
          nuptk: nuptk || '-',
          tugasTambahan: tugasTambahan || '-',
        };
        await onAdd(added);
      }
      setRowSyncStates((prev) => ({ ...prev, [targetNip]: 'saved' }));
      setTimeout(() => {
        setRowSyncStates((prev) => {
          const next = { ...prev };
          delete next[targetNip];
          return next;
        });
      }, 4000);
      setIsModalOpen(false);
    } catch (err: any) {
      setRowSyncStates((prev) => {
        const next = { ...prev };
        delete next[targetNip];
        return next;
      });
      setFormError(err.message || 'Gagal menyimpan data.');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Delete
  const handleDeleteClick = (g: Guru) => {
    setGuruToDelete(g);
    setDeleteError(null);
  };

  const handleConfirmDeleteGuru = async () => {
    if (!guruToDelete) return;
    const g = guruToDelete;

    setActionLoading(true);
    setRowSyncStates((prev) => ({ ...prev, [g.nip]: 'deleting' }));
    try {
      await onDelete(g);
      setGuruToDelete(null);
      setDeleteError(null);
    } catch (err: any) {
      setRowSyncStates((prev) => {
        const next = { ...prev };
        delete next[g.nip];
        return next;
      });
      setDeleteError(err.message || 'Gagal menghapus guru.');
    } finally {
      setActionLoading(false);
    }
  };

  // Export to Excel
  const handleExportExcel = () => {
    const dataToExport = filteredGuru.map((g, idx) => ({
      No: idx + 1,
      NIP: g.nip,
      NUPTK: g.nuptk || '-',
      Nama: g.nama,
      Gender: g.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan',
      'Jenis PTK': g.jenisPtk,
      'Golongan/Ruang': g.golongan || '-',
      'Tugas Tambahan': g.tugasTambahan || '-',
      Telepon: g.telepon,
      Status: g.status,
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Daftar Guru');

    // Auto-fit columns
    const maxLens = Object.keys(dataToExport[0] || {}).map((key) => {
      return Math.max(
        key.length,
        ...dataToExport.map((row) => (row[key as keyof typeof row] || '').toString().length)
      );
    });
    worksheet['!cols'] = maxLens.map((w) => ({ wch: w + 2 }));

    XLSX.writeFile(workbook, `Daftar_Guru_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // Trigger Print Report PDF
  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden" id="guru-section">
      {/* Table Action Header */}
      <div className="p-5 border-b border-gray-100 space-y-4 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-blue-600" />
              Daftar Tenaga Kependidikan / Guru
            </h3>
            <p className="text-xs text-gray-400">
              Kelola NIP, jenis PTK, bidang ajar, status kepegawaian, dan info kontak guru
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handlePrintPdf}
              className="flex items-center gap-2 px-3.5 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-semibold transition-colors"
            >
              <Printer className="w-4 h-4" />
              Cetak PDF
            </button>
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-2 px-3.5 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-semibold transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Ekspor Excel
            </button>
            {currentUserRole !== 'Guru' && (
              <button
                onClick={handleOpenAdd}
                disabled={isLoading || actionLoading}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-100"
              >
                <Plus className="w-4 h-4" />
                Tambah Guru
              </button>
            )}
          </div>
        </div>

        {/* Search, Filter bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari NIP, Nama, Jenis PTK, Status..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-4 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50"
            />
          </div>

          <div className="flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full p-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {uniqueStatuses.map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <select
              value={selectedGender}
              onChange={(e) => {
                setSelectedGender(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full p-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="Semua">Gender: Semua</option>
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Teacher Table */}
      <div className="overflow-x-auto w-full">
        <table className="w-full text-left border-collapse" id="guru-data-table">
          <thead>
            <tr className="bg-gray-50 text-[11px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100">
              <th className="py-3.5 px-4 text-center w-12">No</th>
              <th className="py-3.5 px-3">Guru</th>
              <th className="py-3.5 px-3">NIP Pegawai</th>
              <th className="py-3.5 px-3 text-center">JK</th>
              <th className="py-3.5 px-3">Jenis PTK</th>
              <th className="py-3.5 px-3">Golongan</th>
              <th className="py-3.5 px-3">No. Telepon</th>
              <th className="py-3.5 px-3">Status</th>
              <th className="py-3.5 px-4 text-right print:hidden">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-xs">
            {isLoading ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-gray-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                    Memproses data dari Google Sheets...
                  </div>
                </td>
              </tr>
            ) : filteredGuru.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-gray-400">
                  Tidak ada data guru yang cocok dengan filter atau pencarian saat ini.
                </td>
              </tr>
            ) : (
              paginatedGuru.map((g, idx) => {
                const totalNo = (currentPage - 1) * itemsPerPage + idx + 1;

                return (
                  <tr key={`${g.nip}-${idx}`} className="hover:bg-gray-50/50 transition-colors">
                    <td className="py-3 px-4 text-center font-medium text-gray-400">{totalNo}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-pink-50 text-pink-700 flex items-center justify-center font-semibold text-xs shrink-0">
                          {g.nama.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-gray-900 block font-semibold">{g.nama}</strong>
                            {rowSyncStates[g.nip] === 'saving' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-50 text-blue-600 border border-blue-100 animate-pulse">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping"></span>
                                Sedang Menyinkronkan
                              </span>
                            )}
                            {rowSyncStates[g.nip] === 'saved' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-150 animate-fade-in shadow-xs">
                                <Check className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                                Data Tersimpan
                              </span>
                            )}
                            {rowSyncStates[g.nip] === 'deleting' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-rose-50 text-rose-600 border border-rose-100 animate-pulse">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
                                Sedang Menyinkronkan
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-[10px] text-gray-400 font-mono">
                              ID: {g.nip !== '-' ? 'PNS' : 'NON-PNS'}
                            </span>
                            {g.nuptk && g.nuptk !== '-' && (
                              <span className="inline-block bg-slate-100 text-slate-700 text-[9px] font-mono px-1 rounded">
                                NUPTK: {g.nuptk}
                              </span>
                            )}
                            {g.tugasTambahan && g.tugasTambahan !== '-' && (
                              <span className="inline-block bg-indigo-50 text-indigo-700 text-[9px] font-bold px-1 rounded border border-indigo-100">
                                {g.tugasTambahan}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-gray-500">
                      {g.nip}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                          g.jenisKelamin === 'L'
                            ? 'bg-blue-50 text-blue-700 border border-blue-100'
                            : 'bg-pink-50 text-pink-700 border border-pink-100'
                        }`}
                      >
                        {g.jenisKelamin}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold text-blue-950">{g.jenisPtk}</td>
                    <td className="py-3 px-3 text-gray-600 font-medium">{g.golongan}</td>
                    <td className="py-3 px-3 text-gray-500 font-mono">{g.telepon}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          g.status.toLowerCase().includes('pns')
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {g.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap print:hidden">
                      <div className="inline-flex gap-1">
                        <button
                          onClick={() => setSelectedDetailGuru(g)}
                          className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                          title="Lihat Detail Guru (Popup)"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {currentUserRole !== 'Guru' && (
                          <>
                            <button
                              onClick={() => handleOpenEdit(g)}
                              className="p-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
                              title="Ubah Biodata"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteClick(g)}
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors"
                              title="Hapus Guru"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="p-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500 print:hidden">
          <span>
            Menampilkan {(currentPage - 1) * itemsPerPage + 1} -{' '}
            {Math.min(currentPage * itemsPerPage, filteredGuru.length)} dari{' '}
            {filteredGuru.length} guru
          </span>

          <div className="flex gap-1">
            <button
              onClick={() => setCurrentPage((c) => Math.max(c - 1, 1))}
              disabled={currentPage === 1}
              className="p-1.5 border border-gray-200 rounded-lg bg-white text-gray-600 disabled:opacity-50"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {Array.from({ length: totalPages }).map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentPage(idx + 1)}
                className={`w-8 h-8 rounded-lg font-semibold transition-all ${
                  currentPage === idx + 1
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                {idx + 1}
              </button>
            ))}
            <button
              onClick={() => setCurrentPage((c) => Math.min(c + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="p-1.5 border border-gray-200 rounded-lg bg-white text-gray-600 disabled:opacity-50"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ADD / EDIT GURU MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-fade-in">
            <div className="p-5 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between shrink-0">
              <h3 className="font-bold text-gray-800 text-base flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-blue-600" />
                {editingGuru ? 'Ubah Data Tenaga Kependidikan' : 'Tambah Tenaga Kependidikan Baru'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-xl font-bold transition-colors"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmitGuru} className="flex flex-col min-h-0 flex-1 overflow-hidden">
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                {formError && (
                  <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    {formError}
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    NIP (Nomor Induk Pegawai) *
                  </label>
                  <input
                    type="text"
                    placeholder="Format 18 digit PNS (Gunakan '-' jika Honorer)"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    disabled={editingGuru !== null} // NIP is primary key
                    className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    Nama Lengkap & Gelar *
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Dra. Sri Wahyuni, M.Pd."
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                      Jenis Kelamin *
                    </label>
                    <select
                      value={jenisKelamin}
                      onChange={(e) => setJenisKelamin(e.target.value as 'L' | 'P')}
                      className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="L">Laki-laki (L)</option>
                      <option value="P">Perempuan (P)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                      Status Kepegawaian *
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="PNS">PNS (Pegawai Negeri Sipil)</option>
                      <option value="PPPK">PPPK</option>
                      <option value="GTT">GTT (Guru Tidak Tetap)</option>
                      <option value="Honorer">Honorer</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                      Jenis PTK *
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Guru Kelas, Guru Mapel"
                      value={jenisPtk}
                      onChange={(e) => setJenisPtk(e.target.value)}
                      className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                      Golongan * (Kolom AA)
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: IV/a, III/b"
                      value={golongan}
                      onChange={(e) => setGolongan(e.target.value)}
                      className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    Nomor Telepon (WhatsApp)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: 08123456789"
                    value={telepon}
                    onChange={(e) => setTelepon(e.target.value)}
                    className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                      Tempat Lahir (Kolom E)
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Surabaya"
                      value={tempatLahir}
                      onChange={(e) => setTempatLahir(e.target.value)}
                      className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                      Tanggal Lahir (Kolom F)
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: 12-08-1985"
                      value={tanggalLahir}
                      onChange={(e) => setTanggalLahir(e.target.value)}
                      className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    NUPTK (Kolom C)
                  </label>
                  <input
                    type="text"
                    placeholder="Format 16 digit NUPTK atau '-'"
                    value={nuptk}
                    onChange={(e) => setNuptk(e.target.value)}
                    className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    Tugas Tambahan (Kolom U)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Kepala Perpustakaan, Wali Kelas, Kepala Laboratorium, atau '-'"
                    value={tugasTambahan}
                    onChange={(e) => setTugasTambahan(e.target.value)}
                    className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="p-4 border-t border-gray-150 bg-gray-50 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-500 hover:bg-gray-150 rounded-xl transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all shadow-md shadow-blue-100 flex items-center gap-1.5 cursor-pointer"
                >
                  {actionLoading ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAILED GURU POPUP MODAL */}
      {selectedDetailGuru && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-gray-100 animate-fade-in">
            {/* Header / Accent Card */}
            <div className="relative bg-gradient-to-r from-blue-600 to-indigo-700 px-6 py-8 text-white shrink-0">
              <button
                onClick={() => setSelectedDetailGuru(null)}
                className="absolute top-4 right-4 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-all"
                title="Tutup"
              >
                &times;
              </button>
              
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center text-2xl font-bold uppercase border border-white/20">
                  {selectedDetailGuru.nama.charAt(0)}
                </div>
                <div>
                  <h4 className="font-bold text-lg leading-tight">{selectedDetailGuru.nama}</h4>
                  <p className="text-xs text-blue-100 mt-1 font-mono">
                    NIP. {selectedDetailGuru.nip !== '-' ? selectedDetailGuru.nip : 'Pegawai Non-PNS'}
                  </p>
                  <span className="inline-block mt-2 px-2.5 py-0.5 bg-white/20 backdrop-blur-md text-white rounded-full text-[10px] font-bold uppercase">
                    {selectedDetailGuru.status}
                  </span>
                </div>
              </div>
            </div>

            {/* Profile Fields List */}
            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <h5 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-1.5">
                Rincian Informasi Pendidik (Data Sheet GURU)
              </h5>

              <div className="grid grid-cols-1 gap-3.5 text-xs">
                {/* NIP Field */}
                <div className="flex items-center justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">G</span>
                    NIP Guru
                  </span>
                  <span className="text-gray-800 font-mono font-semibold">{selectedDetailGuru.nip}</span>
                </div>

                {/* Nama Field */}
                <div className="flex items-center justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">B</span>
                    Nama Lengkap
                  </span>
                  <span className="text-gray-800 font-bold text-right">{selectedDetailGuru.nama}</span>
                </div>

                {/* Jenis Kelamin Field */}
                <div className="flex items-center justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">C</span>
                    Jenis Kelamin
                  </span>
                  <span className="text-gray-800 font-semibold">
                    {selectedDetailGuru.jenisKelamin === 'L' ? 'Laki-laki (L)' : 'Perempuan (P)'}
                  </span>
                </div>

                {/* Jenis PTK Field */}
                <div className="flex items-center justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">I</span>
                    Jenis PTK
                  </span>
                  <span className="text-blue-900 font-bold">{selectedDetailGuru.jenisPtk}</span>
                </div>

                {/* Tempat & Tanggal Lahir Field */}
                <div className="flex items-center justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">E, F</span>
                    Tempat, Tgl Lahir
                  </span>
                  <span className="text-gray-800 font-semibold text-right">
                    {selectedDetailGuru.tempatLahir && selectedDetailGuru.tempatLahir !== '-' ? (
                      <>
                        <strong>{selectedDetailGuru.tempatLahir}</strong>
                        {selectedDetailGuru.tanggalLahir ? `, ${selectedDetailGuru.tanggalLahir}` : ''}
                      </>
                    ) : (
                      selectedDetailGuru.tanggalLahir || '-'
                    )}
                  </span>
                </div>

                {/* Status Field */}
                <div className="flex items-center justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">H</span>
                    Status Kepegawaian
                  </span>
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full font-bold text-[10px]">
                    {selectedDetailGuru.status}
                  </span>
                </div>

                {/* Golongan Field */}
                <div className="flex items-center justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">AA</span>
                    Golongan
                  </span>
                  <span className="text-gray-700 font-medium">{selectedDetailGuru.golongan}</span>
                </div>

                {/* No HP Field */}
                <div className="flex items-center justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">S</span>
                    No. Telepon / WA
                  </span>
                  <span className="text-gray-700 font-mono font-medium">{selectedDetailGuru.telepon}</span>
                </div>

                {/* NUPTK Field */}
                <div className="flex items-center justify-between py-1 border-b border-gray-50">
                  <span className="text-gray-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">J</span>
                    NUPTK
                  </span>
                  <span className="text-gray-700 font-mono font-semibold">{selectedDetailGuru.nuptk || '-'}</span>
                </div>

                {/* Tugas Tambahan Field */}
                <div className="flex items-center justify-between py-1">
                  <span className="text-gray-400 font-semibold flex items-center gap-1.5">
                    <span className="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold">L</span>
                    Tugas Tambahan
                  </span>
                  <span className="text-indigo-900 font-bold">{selectedDetailGuru.tugasTambahan || '-'}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-5 border-t border-gray-100 flex gap-2">
                <button
                  onClick={() => {
                    const text = `Data Guru:
Nama: ${selectedDetailGuru.nama}
NIP: ${selectedDetailGuru.nip}
Jenis Kelamin: ${selectedDetailGuru.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
Jenis PTK: ${selectedDetailGuru.jenisPtk}
Tempat/Tgl Lahir: ${selectedDetailGuru.tempatLahir || '-'}${selectedDetailGuru.tanggalLahir ? `, ${selectedDetailGuru.tanggalLahir}` : ''}
Status: ${selectedDetailGuru.status}
Golongan: ${selectedDetailGuru.golongan}
No. Telp: ${selectedDetailGuru.telepon}
NUPTK: ${selectedDetailGuru.nuptk || '-'}
Tugas Tambahan: ${selectedDetailGuru.tugasTambahan || '-'}`;
                    navigator.clipboard.writeText(text);
                    setIsCopied(true);
                    setTimeout(() => setIsCopied(false), 2000);
                  }}
                  className="flex-1 py-2.5 px-4 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-xl font-semibold transition-all border border-gray-200 flex items-center justify-center gap-1.5 text-xs"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-4 h-4 text-green-600 animate-bounce" />
                      Berhasil Disalin!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-gray-500" />
                      Salin Ringkasan
                    </>
                  )}
                </button>
                <button
                  onClick={() => setSelectedDetailGuru(null)}
                  className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-md shadow-blue-100 text-xs"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* HIDDEN PRINT-VIEW STYLING (USED FOR PDF PRINTING) */}
      <div className="hidden print:block font-sans p-6 text-black" id="print-guru-pdf-report">
        <div className="text-center space-y-2 pb-6 border-b-2 border-double border-black">
          <h1 className="text-xl font-extrabold uppercase">DAFTAR GURU & TENAGA KEPENDIDIKAN</h1>
          <h2 className="text-sm font-semibold tracking-wide">LAPORAN MANAJEMEN STAF SEKOLAH</h2>
          <p className="text-xs text-gray-500">Dicetak pada tanggal: {new Date().toLocaleDateString('id-ID')}</p>
        </div>

        <div className="py-4 space-y-1">
          <p className="text-xs">Filter Status Kepegawaian: <strong className="font-semibold">{selectedStatus}</strong></p>
          <p className="text-xs">Total Guru Terdaftar: <strong className="font-semibold">{filteredGuru.length} orang</strong></p>
        </div>

        <table className="w-full border-collapse border border-black text-[10px]">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-black p-2 text-center">No</th>
              <th className="border border-black p-2">Nama Lengkap & Gelar</th>
              <th className="border border-black p-2 text-center">NIP</th>
              <th className="border border-black p-2 text-center">JK</th>
              <th className="border border-black p-2">Jenis PTK</th>
              <th className="border border-black p-2">Golongan</th>
              <th className="border border-black p-2">No. HP</th>
              <th className="border border-black p-2 text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {filteredGuru.map((g, idx) => (
              <tr key={`${g.nip}-${idx}`}>
                <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                <td className="border border-black p-1.5 font-semibold">{g.nama}</td>
                <td className="border border-black p-1.5 text-center">{g.nip}</td>
                <td className="border border-black p-1.5 text-center">{g.jenisKelamin}</td>
                <td className="border border-black p-1.5">{g.jenisPtk}</td>
                <td className="border border-black p-1.5">{g.golongan}</td>
                <td className="border border-black p-1.5">{g.telepon}</td>
                <td className="border border-black p-1.5 text-center font-bold">{g.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* MODAL KONFIRMASI HAPUS GURU */}
      {guruToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-150 space-y-4">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">Hapus Data Guru?</h4>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Apakah Anda yakin ingin menghapus data guru <strong className="text-slate-700">{guruToDelete.nama}</strong> (NIP: {guruToDelete.nip})? Tindakan ini akan menghapus data di Google Sheet secara permanen.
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
                  setGuruToDelete(null);
                  setDeleteError(null);
                }}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteGuru}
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
