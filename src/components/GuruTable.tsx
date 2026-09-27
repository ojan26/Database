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
  Upload,
  User,
  MapPin,
  CreditCard,
  Award,
  Heart,
  Shield,
  FileText,
  ArrowUpDown,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import ImportGuruModal from './ImportGuruModal';

interface GuruTableProps {
  guru: Guru[];
  onAdd: (g: Guru) => Promise<void>;
  onUpdate: (g: Guru) => Promise<void>;
  onDelete: (g: Guru) => Promise<void>;
  onBatchImport?: (importedTeachers: Guru[], mode: 'skip' | 'update') => Promise<void>;
  isLoading: boolean;
  currentUserRole?: string;
  isRealtimeActive?: boolean;
}

export default function GuruTable({
  guru,
  onAdd,
  onUpdate,
  onDelete,
  onBatchImport,
  isLoading,
  currentUserRole,
  isRealtimeActive = true,
}: GuruTableProps) {
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('Semua');
  const [selectedGender, setSelectedGender] = useState('Semua');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingGuru, setEditingGuru] = useState<Guru | null>(null);
  const [selectedDetailGuru, setSelectedDetailGuru] = useState<Guru | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  // Tabs
  const [formTab, setFormTab] = useState<'identitas' | 'kepegawaian' | 'alamat' | 'keluarga' | 'kompetensi' | 'bank'>('identitas');
  const [detailTab, setDetailTab] = useState<'identitas' | 'kepegawaian' | 'alamat' | 'keluarga' | 'kompetensi' | 'bank'>('identitas');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // 51 Fields Form State
  const [formData, setFormData] = useState<Partial<Guru>>({});

  const updateField = (key: keyof Guru, value: any) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const [formError, setFormError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rowSyncStates, setRowSyncStates] = useState<Record<string, 'saving' | 'saved' | 'deleting'>>({});
  const [guruToDelete, setGuruToDelete] = useState<Guru | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // List of all unique statuses for filtering
  const uniqueStatuses = useMemo(() => {
    const set = new Set<string>();
    guru.forEach((g) => {
      const s = g.statusKepegawaian || g.status;
      if (s) set.add(s);
    });
    return ['Semua', ...Array.from(set)];
  }, [guru]);

  // Filtering & Alphabetical Sorting Logic (Urut Abjad)
  const filteredGuru = useMemo(() => {
    return guru
      .filter((g) => {
        const q = searchTerm.toLowerCase();
        const statusVal = g.statusKepegawaian || g.status || '';
        const jkVal = g.jenisKelamin || g.jk || '';
        const ptkVal = g.jenisPtk || '';
        const nipVal = g.nip || '';
        const nuptkVal = g.nuptk || '';

        const matchSearch =
          (g.nama || '').toLowerCase().includes(q) ||
          nipVal.includes(searchTerm) ||
          nuptkVal.includes(searchTerm) ||
          ptkVal.toLowerCase().includes(q) ||
          statusVal.toLowerCase().includes(q);

        const matchStatus = selectedStatus === 'Semua' || statusVal === selectedStatus;
        const matchGender = selectedGender === 'Semua' || jkVal === selectedGender;

        return matchSearch && matchStatus && matchGender;
      })
      .sort((a, b) => {
        const nameA = (a.nama || '').trim();
        const nameB = (b.nama || '').trim();
        const cmp = nameA.localeCompare(nameB, 'id', { sensitivity: 'base', numeric: true });
        return sortOrder === 'asc' ? cmp : -cmp;
      });
  }, [guru, searchTerm, selectedStatus, selectedGender, sortOrder]);

  // Pagination Logic
  const paginatedGuru = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredGuru.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredGuru, currentPage]);

  const totalPages = Math.ceil(filteredGuru.length / itemsPerPage);

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingGuru(null);
    setFormData({
      no: String(guru.length + 1),
      nama: '',
      nuptk: '',
      jenisKelamin: 'L',
      jk: 'L',
      tempatLahir: '',
      tanggalLahir: '',
      nip: '',
      statusKepegawaian: 'Honorer',
      status: 'Honorer',
      jenisPtk: 'Guru Kelas',
      agama: 'Islam',
      alamatJalan: '',
      alamat: '',
      rt: '',
      rw: '',
      namaDusun: '',
      desaKelurahan: 'Lombang Laok',
      kecamatan: 'Batang-Batang',
      kodePos: '69472',
      telepon: '',
      hp: '',
      email: '',
      tugasTambahan: '-',
      skCpns: '',
      tanggalCpns: '',
      skPengangkatan: '',
      tmtPengangkatan: '',
      lembagaPengangkatan: '',
      pangkatGolongan: '-',
      golongan: '-',
      sumberGaji: 'APBD',
      namaIbuKandung: '',
      statusPerkawinan: 'Kawin',
      namaSuamiIstri: '',
      nipSuamiIstri: '',
      pekerjaanSuamiIstri: '',
      tmtPns: '',
      sudahLisensiKepalaSekolah: 'Belum',
      pernahDiklatKepengawasan: 'Belum',
      keahlianBraille: 'Tidak',
      keahlianBahasaIsyarat: 'Tidak',
      npwp: '',
      namaWajibPajak: '',
      kewarganegaraan: 'Indonesia',
      bank: 'Bank Jatim',
      nomorRekeningBank: '',
      rekeningAtasNama: '',
      nik: '',
      noKk: '',
      karpeg: '',
      karisKarsu: '',
      lintang: '',
      bujur: '',
      nuks: '',
    });
    setFormTab('identitas');
    setFormError(null);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (g: Guru) => {
    setEditingGuru(g);
    setFormData({
      ...g,
      nama: g.nama || '',
      nip: g.nip || '',
      nuptk: g.nuptk || '',
      jenisKelamin: g.jenisKelamin || g.jk || 'L',
      jk: g.jk || g.jenisKelamin || 'L',
      statusKepegawaian: g.statusKepegawaian || g.status || 'Honorer',
      status: g.status || g.statusKepegawaian || 'Honorer',
      jenisPtk: g.jenisPtk || 'Guru Kelas',
      pangkatGolongan: g.pangkatGolongan || g.golongan || '-',
      golongan: g.golongan || g.pangkatGolongan || '-',
      telepon: g.telepon || g.hp || '',
      hp: g.hp || g.telepon || '',
      alamatJalan: g.alamatJalan || g.alamat || '',
      alamat: g.alamat || g.alamatJalan || '',
      tugasTambahan: g.tugasTambahan || '-',
    });
    setFormTab('identitas');
    setFormError(null);
    setIsModalOpen(true);
  };

  // Handle Submit Guru (Add / Update)
  const handleSubmitGuru = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const rawNip = (formData.nip || '').trim();
    const rawNama = (formData.nama || '').trim();
    const rawJenisPtk = (formData.jenisPtk || '').trim();
    const rawTelepon = (formData.hp || formData.telepon || '').trim();

    // Form Validations
    if (!rawNip || !rawNama || !rawJenisPtk) {
      setFormError('Kolom wajib diisi: NIP, Nama Lengkap, dan Jenis PTK.');
      return;
    }

    // Standard Indonesian NIP length validation (18 digits) or permit "-"
    if (rawNip !== '-' && !/^\d{18}$/.test(rawNip.replace(/\s/g, ''))) {
      setFormError('NIP Pegawai Negeri Sipil (PNS) harus berupa 18 digit angka (Gunakan "-" jika guru non-PNS/honorer).');
      return;
    }

    if (rawTelepon !== '-' && rawTelepon !== '' && !/^(\+?62|0|8)[0-9]{7,14}$/.test(rawTelepon.replace(/[\s\-\(\)]/g, ''))) {
      setFormError('Format No. Telepon/HP tidak valid (Gunakan format Indonesia, contoh: 081234567890).');
      return;
    }

    setActionLoading(true);
    const targetKey = rawNip !== '-' ? rawNip : (editingGuru?.rowNumber ? String(editingGuru.rowNumber) : rawNama);
    setRowSyncStates((prev) => ({ ...prev, [targetKey]: 'saving' }));

    const jkValue = formData.jenisKelamin || formData.jk || 'L';
    const statusValue = formData.statusKepegawaian || formData.status || 'Honorer';
    const golValue = formData.pangkatGolongan || formData.golongan || '-';
    const alamatValue = formData.alamatJalan || formData.alamat || '-';

    const payload: Guru = {
      ...formData,
      nip: rawNip,
      nama: rawNama,
      jenisPtk: rawJenisPtk,
      jenisKelamin: jkValue,
      jk: jkValue,
      status: statusValue,
      statusKepegawaian: statusValue,
      golongan: golValue,
      pangkatGolongan: golValue,
      telepon: rawTelepon || '-',
      hp: rawTelepon || '-',
      alamatJalan: alamatValue,
      alamat: alamatValue,
      nuptk: formData.nuptk || '-',
      tugasTambahan: formData.tugasTambahan || '-',
    };

    try {
      if (editingGuru) {
        await onUpdate({
          ...editingGuru,
          ...payload,
        });
      } else {
        // Check for duplicate NIP if provided
        if (rawNip !== '-' && guru.some((g) => g.nip === rawNip)) {
          throw new Error(`Guru dengan NIP ${rawNip} sudah terdaftar.`);
        }
        await onAdd(payload);
      }
      setRowSyncStates((prev) => ({ ...prev, [targetKey]: 'saved' }));
      setTimeout(() => {
        setRowSyncStates((prev) => {
          const next = { ...prev };
          delete next[targetKey];
          return next;
        });
      }, 4000);
      setIsModalOpen(false);
    } catch (err: any) {
      setRowSyncStates((prev) => {
        const next = { ...prev };
        delete next[targetKey];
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
    const deleteKey = g.nip !== '-' ? g.nip : (g.rowNumber ? String(g.rowNumber) : g.nama);

    setActionLoading(true);
    setRowSyncStates((prev) => ({ ...prev, [deleteKey]: 'deleting' }));
    try {
      await onDelete(g);
      setGuruToDelete(null);
      setDeleteError(null);
    } catch (err: any) {
      setRowSyncStates((prev) => {
        const next = { ...prev };
        delete next[deleteKey];
        return next;
      });
      setDeleteError(err.message || 'Gagal menghapus guru.');
    } finally {
      setActionLoading(false);
    }
  };

  // Export to Excel with all 51 Dapodik columns
  const handleExportExcel = () => {
    const dataToExport = filteredGuru.map((g, idx) => ({
      No: g.no || idx + 1,
      Nama: g.nama,
      NUPTK: g.nuptk || '-',
      JK: g.jenisKelamin || g.jk || 'L',
      'Tempat Lahir': g.tempatLahir || '-',
      'Tanggal Lahir': g.tanggalLahir || '-',
      NIP: g.nip,
      'Status Kepegawaian': g.statusKepegawaian || g.status || '-',
      'Jenis PTK': g.jenisPtk || '-',
      Agama: g.agama || '-',
      'Alamat Jalan': g.alamatJalan || g.alamat || '-',
      RT: g.rt || '-',
      RW: g.rw || '-',
      'Nama Dusun': g.namaDusun || '-',
      'Desa/Kelurahan': g.desaKelurahan || '-',
      Kecamatan: g.kecamatan || '-',
      'Kode Pos': g.kodePos || '-',
      Telepon: g.telepon || '-',
      HP: g.hp || g.telepon || '-',
      Email: g.email || '-',
      'Tugas Tambahan': g.tugasTambahan || '-',
      'SK CPNS': g.skCpns || '-',
      'Tanggal CPNS': g.tanggalCpns || '-',
      'SK Pengangkatan': g.skPengangkatan || '-',
      'TMT Pengangkatan': g.tmtPengangkatan || '-',
      'Lembaga Pengangkatan': g.lembagaPengangkatan || '-',
      'Pangkat Golongan': g.pangkatGolongan || g.golongan || '-',
      'Sumber Gaji': g.sumberGaji || '-',
      'Nama Ibu Kandung': g.namaIbuKandung || '-',
      'Status Perkawinan': g.statusPerkawinan || '-',
      'Nama Suami/Istri': g.namaSuamiIstri || '-',
      'NIP Suami/Istri': g.nipSuamiIstri || '-',
      'Pekerjaan Suami/Istri': g.pekerjaanSuamiIstri || '-',
      'TMT PNS': g.tmtPns || '-',
      'Sudah Lisensi Kepala Sekolah': g.sudahLisensiKepalaSekolah || '-',
      'Pernah Diklat Kepengawasan': g.pernahDiklatKepengawasan || '-',
      'Keahlian Braille': g.keahlianBraille || '-',
      'Keahlian Bahasa Isyarat': g.keahlianBahasaIsyarat || '-',
      NPWP: g.npwp || '-',
      'Nama Wajib Pajak': g.namaWajibPajak || '-',
      Kewarganegaraan: g.kewarganegaraan || 'Indonesia',
      Bank: g.bank || '-',
      'Nomor Rekening Bank': g.nomorRekeningBank || '-',
      'Rekening Atas Nama': g.rekeningAtasNama || '-',
      NIK: g.nik || '-',
      'No KK': g.noKk || '-',
      Karpeg: g.karpeg || '-',
      'Karis/Karsu': g.karisKarsu || '-',
      Lintang: g.lintang || '-',
      Bujur: g.bujur || '-',
      NUKS: g.nuks || '-',
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Daftar Guru Dapodik');

    // Auto-fit columns
    const maxLens = Object.keys(dataToExport[0] || {}).map((key) => {
      return Math.max(
        key.length,
        ...dataToExport.map((row) => (row[key as keyof typeof row] || '').toString().length)
      );
    });
    worksheet['!cols'] = maxLens.map((w) => ({ wch: Math.min(Math.max(w + 2, 10), 40) }));

    XLSX.writeFile(workbook, `Daftar_Guru_Dapodik_51_Kolom_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // Trigger Print Report PDF
  const handlePrintPdf = () => {
    window.print();
  };

  // Handle batch import callback from ImportGuruModal
  const handleImportGuru = async (importedTeachers: Guru[], mode: 'skip' | 'update') => {
    if (onBatchImport) {
      await onBatchImport(importedTeachers, mode);
    } else {
      // Direct fallback
      for (const teacher of importedTeachers) {
        const exists = guru.some((g) => (g.nip !== '-' && g.nip === teacher.nip) || g.nama.toLowerCase() === teacher.nama.toLowerCase());
        if (exists && mode === 'update') {
          await onUpdate(teacher);
        } else if (!exists) {
          await onAdd(teacher);
        }
      }
    }
  };

  return (
    <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden" id="guru-section">
      {/* Table Action Header */}
      <div className="p-5 border-b border-gray-100 space-y-4 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-blue-600" />
                Daftar Tenaga Kependidikan / Guru
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 shadow-xs">
                <ArrowUpDown className="w-3 h-3 text-blue-600" />
                <span>Urut Abjad: {sortOrder === 'asc' ? 'A → Z' : 'Z → A'}</span>
              </span>
              {isRealtimeActive && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span>Realtime Sync</span>
                </span>
              )}
            </div>
            <p className="text-xs text-gray-400">
              Kelola NIP, jenis PTK, bidang ajar, status kepegawaian, dan info kontak guru
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handlePrintPdf}
              className="flex items-center gap-2 px-3.5 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Cetak PDF
            </button>
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-2 px-3.5 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Ekspor Excel
            </button>
            {currentUserRole !== 'Guru' && (
              <>
                <button
                  onClick={() => setIsImportModalOpen(true)}
                  disabled={isLoading || actionLoading}
                  className="flex items-center gap-2 px-3.5 py-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-xs"
                  title="Unggah berkas Excel untuk menambahkan daftar guru sekaligus"
                >
                  <Upload className="w-4 h-4 text-indigo-600" />
                  Impor Excel
                </button>
                <button
                  onClick={handleOpenAdd}
                  disabled={isLoading || actionLoading}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-100 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Guru
                </button>
              </>
            )}
          </div>
        </div>

        {/* Search, Filter & Sort bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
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

          <div className="flex items-center gap-1">
            <ArrowUpDown className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <select
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as 'asc' | 'desc');
                setCurrentPage(1);
              }}
              className="w-full p-2 text-xs border border-blue-200 rounded-xl bg-blue-50/40 text-blue-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              title="Urutan tampilan abjad guru"
            >
              <option value="asc">Abjad (A → Z)</option>
              <option value="desc">Abjad (Z → A)</option>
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
              <th
                className="py-3.5 px-3 cursor-pointer select-none hover:text-blue-600 transition-colors group"
                onClick={() => {
                  setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                  setCurrentPage(1);
                }}
                title="Klik untuk mengubah urutan abjad guru (A-Z / Z-A)"
              >
                <div className="flex items-center gap-1.5">
                  <span>Guru</span>
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-100 group-hover:bg-blue-100 transition-colors">
                    {sortOrder === 'asc' ? 'A → Z' : 'Z → A'}
                    <ArrowUpDown className="w-2.5 h-2.5 text-blue-600" />
                  </span>
                </div>
              </th>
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

      {/* ADD / EDIT GURU MODAL (51 DAPODIK FIELDS) */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-fade-in border border-slate-100">
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-gray-800 text-base flex items-center gap-2">
                    {editingGuru ? 'Ubah Data Guru (Standar Dapodik)' : 'Tambah Guru Baru (Standar Dapodik)'}
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                      51 Kolom
                    </span>
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {editingGuru ? `Memperbarui data ${editingGuru.nama}` : 'Lengkapi formulir pendidik & tenaga kependidikan'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center text-lg font-bold transition-colors cursor-pointer"
              >
                &times;
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 flex gap-1.5 overflow-x-auto shrink-0 scrollbar-none text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFormTab('identitas')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all ${
                  formTab === 'identitas'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                1. Identitas
              </button>
              <button
                type="button"
                onClick={() => setFormTab('kepegawaian')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all ${
                  formTab === 'kepegawaian'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                2. Kepegawaian
              </button>
              <button
                type="button"
                onClick={() => setFormTab('alamat')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all ${
                  formTab === 'alamat'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                3. Alamat & Kontak
              </button>
              <button
                type="button"
                onClick={() => setFormTab('keluarga')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all ${
                  formTab === 'keluarga'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Heart className="w-3.5 h-3.5" />
                4. Pasangan/Keluarga
              </button>
              <button
                type="button"
                onClick={() => setFormTab('kompetensi')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all ${
                  formTab === 'kompetensi'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                5. Kompetensi & Lisensi
              </button>
              <button
                type="button"
                onClick={() => setFormTab('bank')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap flex items-center gap-1.5 transition-all ${
                  formTab === 'bank'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                6. Rekening & Pajak
              </button>
            </div>

            {/* Form Body */}
            <form onSubmit={handleSubmitGuru} className="flex flex-col min-h-0 flex-1 overflow-hidden">
              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                {formError && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    {formError}
                  </div>
                )}

                {/* TAB 1: IDENTITAS & BIODATA */}
                {formTab === 'identitas' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Nama Lengkap & Gelar * (Kolom B)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: Dra. Hj. Siti Fatimah, M.Pd."
                          value={formData.nama || ''}
                          onChange={(e) => updateField('nama', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          NUPTK (Kolom C)
                        </label>
                        <input
                          type="text"
                          placeholder="16 digit NUPTK atau '-'"
                          value={formData.nuptk || ''}
                          onChange={(e) => updateField('nuptk', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Jenis Kelamin * (Kolom D)
                        </label>
                        <select
                          value={formData.jenisKelamin || formData.jk || 'L'}
                          onChange={(e) => {
                            updateField('jenisKelamin', e.target.value);
                            updateField('jk', e.target.value);
                          }}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="L">Laki-laki (L)</option>
                          <option value="P">Perempuan (P)</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Tempat Lahir (Kolom E)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: Sumenep"
                          value={formData.tempatLahir || ''}
                          onChange={(e) => updateField('tempatLahir', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Tanggal Lahir (Kolom F)
                        </label>
                        <input
                          type="date"
                          value={formData.tanggalLahir || ''}
                          onChange={(e) => updateField('tanggalLahir', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Agama (Kolom J)
                        </label>
                        <select
                          value={formData.agama || 'Islam'}
                          onChange={(e) => updateField('agama', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="Islam">Islam</option>
                          <option value="Kristen">Kristen</option>
                          <option value="Katolik">Katolik</option>
                          <option value="Hindu">Hindu</option>
                          <option value="Buddha">Buddha</option>
                          <option value="Konghucu">Konghucu</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Nama Ibu Kandung (Kolom AC)
                        </label>
                        <input
                          type="text"
                          placeholder="Nama ibu kandung"
                          value={formData.namaIbuKandung || ''}
                          onChange={(e) => updateField('namaIbuKandung', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          NIK / No. KTP (Kolom AS)
                        </label>
                        <input
                          type="text"
                          placeholder="16 digit NIK"
                          value={formData.nik || ''}
                          onChange={(e) => updateField('nik', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          No. Kartu Keluarga (KK) (Kolom AT)
                        </label>
                        <input
                          type="text"
                          placeholder="16 digit No KK"
                          value={formData.noKk || ''}
                          onChange={(e) => updateField('noKk', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Kewarganegaraan (Kolom AO)
                        </label>
                        <input
                          type="text"
                          placeholder="Indonesia"
                          value={formData.kewarganegaraan || 'Indonesia'}
                          onChange={(e) => updateField('kewarganegaraan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: KEPEGAWAIAN & TUGAS */}
                {formTab === 'kepegawaian' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          NIP * (Kolom G)
                        </label>
                        <input
                          type="text"
                          placeholder="18 digit PNS (Gunakan '-' jika Honorer)"
                          value={formData.nip || ''}
                          onChange={(e) => updateField('nip', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Status Kepegawaian * (Kolom H)
                        </label>
                        <select
                          value={formData.statusKepegawaian || formData.status || 'Honorer'}
                          onChange={(e) => {
                            updateField('statusKepegawaian', e.target.value);
                            updateField('status', e.target.value);
                          }}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="PNS">PNS (Pegawai Negeri Sipil)</option>
                          <option value="PPPK">PPPK</option>
                          <option value="GTT">GTT (Guru Tidak Tetap)</option>
                          <option value="Honorer">Honorer</option>
                          <option value="Tenaga Honor Sekolah">Tenaga Honor Sekolah</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Jenis PTK * (Kolom I)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: Guru Kelas, Guru PJOK, Guru PAI"
                          value={formData.jenisPtk || ''}
                          onChange={(e) => updateField('jenisPtk', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Tugas Tambahan (Kolom U)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: Kepala Perpustakaan, Pembina Pramuka, atau '-'"
                          value={formData.tugasTambahan || ''}
                          onChange={(e) => updateField('tugasTambahan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Pangkat / Golongan (Kolom AA)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: IV/a, III/b, IX, atau '-'"
                          value={formData.pangkatGolongan || formData.golongan || ''}
                          onChange={(e) => {
                            updateField('pangkatGolongan', e.target.value);
                            updateField('golongan', e.target.value);
                          }}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Sumber Gaji (Kolom AB)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: APBD, APBN, BOS"
                          value={formData.sumberGaji || ''}
                          onChange={(e) => updateField('sumberGaji', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          SK CPNS (Kolom V)
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor SK CPNS"
                          value={formData.skCpns || ''}
                          onChange={(e) => updateField('skCpns', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Tanggal CPNS (Kolom W)
                        </label>
                        <input
                          type="date"
                          value={formData.tanggalCpns || ''}
                          onChange={(e) => updateField('tanggalCpns', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          SK Pengangkatan (Kolom X)
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor SK Pengangkatan"
                          value={formData.skPengangkatan || ''}
                          onChange={(e) => updateField('skPengangkatan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          TMT Pengangkatan (Kolom Y)
                        </label>
                        <input
                          type="date"
                          value={formData.tmtPengangkatan || ''}
                          onChange={(e) => updateField('tmtPengangkatan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Lembaga Pengangkatan (Kolom Z)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: Pemerintah Kab. Sumenep"
                          value={formData.lembagaPengangkatan || ''}
                          onChange={(e) => updateField('lembagaPengangkatan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          TMT PNS (Kolom AH)
                        </label>
                        <input
                          type="date"
                          value={formData.tmtPns || ''}
                          onChange={(e) => updateField('tmtPns', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Karpeg (Kolom AU)
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor Karpeg"
                          value={formData.karpeg || ''}
                          onChange={(e) => updateField('karpeg', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Karis / Karsu (Kolom AV)
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor Karis/Karsu"
                          value={formData.karisKarsu || ''}
                          onChange={(e) => updateField('karisKarsu', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: ALAMAT & KONTAK */}
                {formTab === 'alamat' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Alamat Jalan (Kolom K)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: Jl. Raya Lombang No. 12"
                          value={formData.alamatJalan || formData.alamat || ''}
                          onChange={(e) => {
                            updateField('alamatJalan', e.target.value);
                            updateField('alamat', e.target.value);
                          }}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          RT (Kolom L)
                        </label>
                        <input
                          type="text"
                          placeholder="001"
                          value={formData.rt || ''}
                          onChange={(e) => updateField('rt', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          RW (Kolom M)
                        </label>
                        <input
                          type="text"
                          placeholder="002"
                          value={formData.rw || ''}
                          onChange={(e) => updateField('rw', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Nama Dusun (Kolom N)
                        </label>
                        <input
                          type="text"
                          placeholder="Dusun Lombang"
                          value={formData.namaDusun || ''}
                          onChange={(e) => updateField('namaDusun', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Desa / Kelurahan (Kolom O)
                        </label>
                        <input
                          type="text"
                          placeholder="Lombang Laok"
                          value={formData.desaKelurahan || ''}
                          onChange={(e) => updateField('desaKelurahan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Kecamatan (Kolom P)
                        </label>
                        <input
                          type="text"
                          placeholder="Batang-Batang"
                          value={formData.kecamatan || ''}
                          onChange={(e) => updateField('kecamatan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Kode Pos (Kolom Q)
                        </label>
                        <input
                          type="text"
                          placeholder="69472"
                          value={formData.kodePos || ''}
                          onChange={(e) => updateField('kodePos', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Nomor Telepon Rumah (Kolom R)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: 081234567890"
                          value={formData.telepon || ''}
                          onChange={(e) => updateField('telepon', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Nomor HP / WhatsApp (Kolom S)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: 081234567890"
                          value={formData.hp || ''}
                          onChange={(e) => updateField('hp', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Alamat Email (Kolom T)
                        </label>
                        <input
                          type="email"
                          placeholder="nama@guru.sd.belajar.id"
                          value={formData.email || ''}
                          onChange={(e) => updateField('email', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Titik Koordinat Lintang (Kolom AW)
                        </label>
                        <input
                          type="text"
                          placeholder="-7.012345"
                          value={formData.lintang || ''}
                          onChange={(e) => updateField('lintang', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Titik Koordinat Bujur (Kolom AX)
                        </label>
                        <input
                          type="text"
                          placeholder="113.856789"
                          value={formData.bujur || ''}
                          onChange={(e) => updateField('bujur', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: DATA PASANGAN / KELUARGA */}
                {formTab === 'keluarga' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Status Perkawinan (Kolom AD)
                        </label>
                        <select
                          value={formData.statusPerkawinan || 'Kawin'}
                          onChange={(e) => updateField('statusPerkawinan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="Kawin">Kawin / Menikah</option>
                          <option value="Belum Kawin">Belum Kawin / Lajang</option>
                          <option value="Cerai Hidup">Cerai Hidup</option>
                          <option value="Cerai Mati">Cerai Mati</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Nama Suami / Istri (Kolom AE)
                        </label>
                        <input
                          type="text"
                          placeholder="Nama lengkap pasangan"
                          value={formData.namaSuamiIstri || ''}
                          onChange={(e) => updateField('namaSuamiIstri', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          NIP Suami / Istri (Kolom AF)
                        </label>
                        <input
                          type="text"
                          placeholder="NIP pasangan jika PNS (atau '-')"
                          value={formData.nipSuamiIstri || ''}
                          onChange={(e) => updateField('nipSuamiIstri', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Pekerjaan Suami / Istri (Kolom AG)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: PNS, Wiraswasta, Ibu Rumah Tangga"
                          value={formData.pekerjaanSuamiIstri || ''}
                          onChange={(e) => updateField('pekerjaanSuamiIstri', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 5: KOMPETENSI & LISENSI */}
                {formTab === 'kompetensi' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Sudah Lisensi Kepala Sekolah (Kolom AI)
                        </label>
                        <select
                          value={formData.sudahLisensiKepalaSekolah || 'Belum'}
                          onChange={(e) => updateField('sudahLisensiKepalaSekolah', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="Belum">Belum</option>
                          <option value="Sudah">Sudah</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Pernah Diklat Kepengawasan (Kolom AJ)
                        </label>
                        <select
                          value={formData.pernahDiklatKepengawasan || 'Belum'}
                          onChange={(e) => updateField('pernahDiklatKepengawasan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="Belum">Belum</option>
                          <option value="Pernah">Pernah</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Keahlian Braille (Kolom AK)
                        </label>
                        <select
                          value={formData.keahlianBraille || 'Tidak'}
                          onChange={(e) => updateField('keahlianBraille', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Keahlian Bahasa Isyarat (Kolom AL)
                        </label>
                        <select
                          value={formData.keahlianBahasaIsyarat || 'Tidak'}
                          onChange={(e) => updateField('keahlianBahasaIsyarat', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          NUKS (Nomor Unik Kepala Sekolah) (Kolom AY)
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor NUKS jika memiliki"
                          value={formData.nuks || ''}
                          onChange={(e) => updateField('nuks', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 6: REKENING & PAJAK */}
                {formTab === 'bank' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          NPWP (Kolom AM)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: 12.345.678.9-608.000"
                          value={formData.npwp || ''}
                          onChange={(e) => updateField('npwp', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Nama Wajib Pajak (Kolom AN)
                        </label>
                        <input
                          type="text"
                          placeholder="Nama sesuai kartu NPWP"
                          value={formData.namaWajibPajak || ''}
                          onChange={(e) => updateField('namaWajibPajak', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Nama Bank (Kolom AP)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: Bank Jatim, BRI, BNI"
                          value={formData.bank || ''}
                          onChange={(e) => updateField('bank', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Nomor Rekening Bank (Kolom AQ)
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor rekening buku tabungan"
                          value={formData.nomorRekeningBank || ''}
                          onChange={(e) => updateField('nomorRekeningBank', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Rekening Atas Nama (Kolom AR)
                        </label>
                        <input
                          type="text"
                          placeholder="Nama pemilik buku tabungan"
                          value={formData.rekeningAtasNama || ''}
                          onChange={(e) => updateField('rekeningAtasNama', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
                <div className="text-[11px] text-slate-500">
                  Data otomatis dipetakan ke 51 kolom Dapodik Google Sheets.
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {actionLoading ? 'Menyimpan...' : 'Simpan Data Guru'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAILED GURU POPUP MODAL (51 DAPODIK FIELDS) */}
      {selectedDetailGuru && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100 animate-fade-in">
            {/* Header Card */}
            <div className="relative bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 p-6 text-white shrink-0">
              <button
                onClick={() => setSelectedDetailGuru(null)}
                className="absolute top-4 right-4 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-all"
                title="Tutup"
              >
                &times;
              </button>
              
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center text-2xl font-black uppercase border border-white/20 shadow-inner">
                  {selectedDetailGuru.nama.charAt(0)}
                </div>
                <div>
                  <h4 className="font-extrabold text-lg leading-tight">{selectedDetailGuru.nama}</h4>
                  <p className="text-xs text-blue-100 mt-1 font-mono">
                    NIP. {selectedDetailGuru.nip !== '-' ? selectedDetailGuru.nip : 'Non-PNS / Honorer'}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="px-2.5 py-0.5 bg-white/20 backdrop-blur-md text-white rounded-full text-[10px] font-bold uppercase">
                      {selectedDetailGuru.statusKepegawaian || selectedDetailGuru.status}
                    </span>
                    <span className="px-2.5 py-0.5 bg-blue-500/30 backdrop-blur-md text-blue-100 rounded-full text-[10px] font-semibold">
                      {selectedDetailGuru.jenisPtk}
                    </span>
                    {(selectedDetailGuru.pangkatGolongan || selectedDetailGuru.golongan) && (
                      <span className="px-2.5 py-0.5 bg-indigo-500/30 backdrop-blur-md text-indigo-100 rounded-full text-[10px] font-mono">
                        Gol. {selectedDetailGuru.pangkatGolongan || selectedDetailGuru.golongan}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Detail Tabs */}
            <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 flex gap-1.5 overflow-x-auto shrink-0 scrollbar-none text-xs font-semibold">
              <button
                type="button"
                onClick={() => setDetailTab('identitas')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                  detailTab === 'identitas'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                1. Identitas
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('kepegawaian')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                  detailTab === 'kepegawaian'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                2. Kepegawaian
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('alamat')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                  detailTab === 'alamat'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                3. Alamat & Kontak
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('keluarga')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                  detailTab === 'keluarga'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                4. Pasangan
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('kompetensi')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                  detailTab === 'kompetensi'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                5. Lisensi
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('bank')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                  detailTab === 'bank'
                    ? 'bg-blue-600 text-white shadow-sm font-bold'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                6. Bank & Pajak
              </button>
            </div>

            {/* Profile Fields List */}
            <div className="p-6 space-y-3 overflow-y-auto flex-1 text-xs">
              {detailTab === 'identitas' && (
                <div className="space-y-2.5 divide-y divide-slate-100">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Nama Lengkap & Gelar (Kolom B)</span>
                    <span className="font-bold text-slate-800 text-right">{selectedDetailGuru.nama}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">NUPTK (Kolom C)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.nuptk || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Jenis Kelamin (Kolom D)</span>
                    <span className="font-semibold text-slate-800">
                      {(selectedDetailGuru.jenisKelamin || selectedDetailGuru.jk) === 'P' ? 'Perempuan (P)' : 'Laki-laki (L)'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Tempat, Tanggal Lahir (Kolom E, F)</span>
                    <span className="font-medium text-slate-800 text-right">
                      {selectedDetailGuru.tempatLahir || '-'}
                      {selectedDetailGuru.tanggalLahir ? `, ${selectedDetailGuru.tanggalLahir}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Agama (Kolom J)</span>
                    <span className="font-semibold text-slate-800">{selectedDetailGuru.agama || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Nama Ibu Kandung (Kolom AC)</span>
                    <span className="font-medium text-slate-800">{selectedDetailGuru.namaIbuKandung || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">NIK (Kolom AS)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.nik || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">No. Kartu Keluarga (Kolom AT)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.noKk || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Kewarganegaraan (Kolom AO)</span>
                    <span className="font-medium text-slate-800">{selectedDetailGuru.kewarganegaraan || 'Indonesia'}</span>
                  </div>
                </div>
              )}

              {detailTab === 'kepegawaian' && (
                <div className="space-y-2.5 divide-y divide-slate-100">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">NIP Pegawai (Kolom G)</span>
                    <span className="font-mono font-bold text-slate-800">{selectedDetailGuru.nip}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Status Kepegawaian (Kolom H)</span>
                    <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full font-bold text-[10px]">
                      {selectedDetailGuru.statusKepegawaian || selectedDetailGuru.status}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Jenis PTK (Kolom I)</span>
                    <span className="font-bold text-blue-900">{selectedDetailGuru.jenisPtk}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Tugas Tambahan (Kolom U)</span>
                    <span className="font-semibold text-indigo-900">{selectedDetailGuru.tugasTambahan || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Pangkat / Golongan (Kolom AA)</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {selectedDetailGuru.pangkatGolongan || selectedDetailGuru.golongan || '-'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Sumber Gaji (Kolom AB)</span>
                    <span className="font-medium text-slate-800">{selectedDetailGuru.sumberGaji || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">SK CPNS & Tgl (Kolom V, W)</span>
                    <span className="font-mono text-slate-800 text-right">
                      {selectedDetailGuru.skCpns || '-'} {selectedDetailGuru.tanggalCpns ? `(${selectedDetailGuru.tanggalCpns})` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">SK Pengangkatan & TMT (Kolom X, Y)</span>
                    <span className="font-mono text-slate-800 text-right">
                      {selectedDetailGuru.skPengangkatan || '-'} {selectedDetailGuru.tmtPengangkatan ? `(${selectedDetailGuru.tmtPengangkatan})` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Lembaga Pengangkatan (Kolom Z)</span>
                    <span className="font-medium text-slate-800">{selectedDetailGuru.lembagaPengangkatan || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">TMT PNS (Kolom AH)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.tmtPns || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Karpeg (Kolom AU)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.karpeg || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Karis / Karsu (Kolom AV)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.karisKarsu || '-'}</span>
                  </div>
                </div>
              )}

              {detailTab === 'alamat' && (
                <div className="space-y-2.5 divide-y divide-slate-100">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Alamat Jalan (Kolom K)</span>
                    <span className="font-medium text-slate-800 text-right">
                      {selectedDetailGuru.alamatJalan || selectedDetailGuru.alamat || '-'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">RT / RW (Kolom L, M)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.rt || '-'}/{selectedDetailGuru.rw || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Dusun (Kolom N)</span>
                    <span className="font-medium text-slate-800">{selectedDetailGuru.namaDusun || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Desa / Kelurahan (Kolom O)</span>
                    <span className="font-medium text-slate-800">{selectedDetailGuru.desaKelurahan || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Kecamatan (Kolom P)</span>
                    <span className="font-medium text-slate-800">{selectedDetailGuru.kecamatan || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Kode Pos (Kolom Q)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.kodePos || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Telepon / HP (Kolom R, S)</span>
                    <span className="font-mono text-slate-800">
                      {selectedDetailGuru.hp || selectedDetailGuru.telepon || '-'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Email (Kolom T)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.email || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Lintang & Bujur (Kolom AW, AX)</span>
                    <span className="font-mono text-slate-800">
                      {selectedDetailGuru.lintang || '-'}, {selectedDetailGuru.bujur || '-'}
                    </span>
                  </div>
                </div>
              )}

              {detailTab === 'keluarga' && (
                <div className="space-y-2.5 divide-y divide-slate-100">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Status Perkawinan (Kolom AD)</span>
                    <span className="font-semibold text-slate-800">{selectedDetailGuru.statusPerkawinan || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Nama Suami / Istri (Kolom AE)</span>
                    <span className="font-bold text-slate-800">{selectedDetailGuru.namaSuamiIstri || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">NIP Suami / Istri (Kolom AF)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.nipSuamiIstri || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Pekerjaan Suami / Istri (Kolom AG)</span>
                    <span className="font-medium text-slate-800">{selectedDetailGuru.pekerjaanSuamiIstri || '-'}</span>
                  </div>
                </div>
              )}

              {detailTab === 'kompetensi' && (
                <div className="space-y-2.5 divide-y divide-slate-100">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Sudah Lisensi Kepala Sekolah (Kolom AI)</span>
                    <span className="font-semibold text-slate-800">{selectedDetailGuru.sudahLisensiKepalaSekolah || 'Belum'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Pernah Diklat Kepengawasan (Kolom AJ)</span>
                    <span className="font-semibold text-slate-800">{selectedDetailGuru.pernahDiklatKepengawasan || 'Belum'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Keahlian Braille (Kolom AK)</span>
                    <span className="font-semibold text-slate-800">{selectedDetailGuru.keahlianBraille || 'Tidak'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Keahlian Bahasa Isyarat (Kolom AL)</span>
                    <span className="font-semibold text-slate-800">{selectedDetailGuru.keahlianBahasaIsyarat || 'Tidak'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">NUKS (Kolom AY)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.nuks || '-'}</span>
                  </div>
                </div>
              )}

              {detailTab === 'bank' && (
                <div className="space-y-2.5 divide-y divide-slate-100">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">NPWP (Kolom AM)</span>
                    <span className="font-mono text-slate-800">{selectedDetailGuru.npwp || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Nama Wajib Pajak (Kolom AN)</span>
                    <span className="font-semibold text-slate-800">{selectedDetailGuru.namaWajibPajak || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Nama Bank (Kolom AP)</span>
                    <span className="font-bold text-slate-800">{selectedDetailGuru.bank || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Nomor Rekening Bank (Kolom AQ)</span>
                    <span className="font-mono font-bold text-blue-700">{selectedDetailGuru.nomorRekeningBank || '-'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Rekening Atas Nama (Kolom AR)</span>
                    <span className="font-semibold text-slate-800">{selectedDetailGuru.rekeningAtasNama || '-'}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex gap-2 shrink-0">
              <button
                onClick={() => {
                  const lines = [
                    `=== DATA GURU (51 KOLOM DAPODIK) ===`,
                    `Nama: ${selectedDetailGuru.nama}`,
                    `NIP: ${selectedDetailGuru.nip}`,
                    `NUPTK: ${selectedDetailGuru.nuptk || '-'}`,
                    `JK: ${selectedDetailGuru.jenisKelamin || selectedDetailGuru.jk}`,
                    `Tempat, Tanggal Lahir: ${selectedDetailGuru.tempatLahir || '-'}, ${selectedDetailGuru.tanggalLahir || '-'}`,
                    `Status Kepegawaian: ${selectedDetailGuru.statusKepegawaian || selectedDetailGuru.status}`,
                    `Jenis PTK: ${selectedDetailGuru.jenisPtk}`,
                    `Pangkat Golongan: ${selectedDetailGuru.pangkatGolongan || selectedDetailGuru.golongan || '-'}`,
                    `Tugas Tambahan: ${selectedDetailGuru.tugasTambahan || '-'}`,
                    `No HP/WA: ${selectedDetailGuru.hp || selectedDetailGuru.telepon || '-'}`,
                    `Email: ${selectedDetailGuru.email || '-'}`,
                    `Alamat: ${selectedDetailGuru.alamatJalan || selectedDetailGuru.alamat || '-'}`,
                    `Dusun/Desa/Kecamatan: ${selectedDetailGuru.namaDusun || '-'}/${selectedDetailGuru.desaKelurahan || '-'}/${selectedDetailGuru.kecamatan || '-'}`,
                    `NIK: ${selectedDetailGuru.nik || '-'}`,
                    `No KK: ${selectedDetailGuru.noKk || '-'}`,
                    `Bank/No Rekening: ${selectedDetailGuru.bank || '-'} (${selectedDetailGuru.nomorRekeningBank || '-'}) a.n. ${selectedDetailGuru.rekeningAtasNama || '-'}`,
                  ];
                  navigator.clipboard.writeText(lines.join('\n'));
                  setIsCopied(true);
                  setTimeout(() => setIsCopied(false), 2000);
                }}
                className="flex-1 py-2 px-4 bg-white hover:bg-slate-100 text-slate-700 rounded-xl font-semibold transition-all border border-slate-200 flex items-center justify-center gap-1.5 text-xs cursor-pointer shadow-xs"
              >
                {isCopied ? (
                  <>
                    <Check className="w-4 h-4 text-green-600" />
                    Berhasil Disalin!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-slate-500" />
                    Salin Semua Data (51 Kolom)
                  </>
                )}
              </button>
              <button
                onClick={() => setSelectedDetailGuru(null)}
                className="flex-1 py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-md shadow-blue-500/20 text-xs cursor-pointer"
              >
                Tutup
              </button>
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

      {/* MODAL IMPORT EXCEL DATA GURU */}
      <ImportGuruModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        existingGuru={guru}
        onImportSuccess={handleImportGuru}
      />
    </div>
  );
}
