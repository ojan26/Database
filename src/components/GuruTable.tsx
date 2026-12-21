import React, { useState, useMemo } from 'react';
import { Guru, StatusKeaktifanGuru } from '../types';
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
  ArrowRightLeft,
  UserMinus,
  UserX,
  Calendar,
  Building2,
  Sparkles,
  Clock,
  X,
  FileCheck,
  GraduationCap,
  Database,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import ImportGuruModal from './ImportGuruModal';
import { SQL_GURU_STATUS_COLUMNS } from '../lib/supabase';
import { formatNamaGuru, getCleanGelar } from '../utils/guruUtils';

interface GuruTableProps {
  guru: Guru[];
  onAdd: (g: Guru) => Promise<void>;
  onUpdate: (g: Guru) => Promise<void>;
  onDelete: (g: Guru) => Promise<void>;
  onBatchImport?: (importedTeachers: Guru[], mode: 'skip' | 'update') => Promise<void>;
  onOpenSuratPernyataan?: (g: Guru) => void;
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
  onOpenSuratPernyataan,
  isLoading,
  currentUserRole,
  isRealtimeActive = true,
}: GuruTableProps) {
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('Semua');
  const [selectedGender, setSelectedGender] = useState('Semua');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Status Keaktifan Tabs Filter ('Aktif' | 'Semua' | 'Mutasi' | 'Pensiun' | 'Berhenti') - Default ke 'Aktif'
  const [selectedKeaktifan, setSelectedKeaktifan] = useState<'Semua' | 'Aktif' | 'Mutasi' | 'Pensiun' | 'Berhenti'>('Aktif');

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingGuru, setEditingGuru] = useState<Guru | null>(null);
  const [selectedDetailGuru, setSelectedDetailGuru] = useState<Guru | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  // Modal Status Keaktifan (Mutasi, Pensiun, Berhenti, Aktif)
  const [statusModalGuru, setStatusModalGuru] = useState<Guru | null>(null);
  const [statusFormData, setStatusFormData] = useState<{
    statusKeaktifan: StatusKeaktifanGuru;
    tanggalStatus: string;
    sekolahTujuan: string;
    alasanStatus: string;
    skStatus: string;
    keteranganStatus: string;
  }>({
    statusKeaktifan: 'Aktif',
    tanggalStatus: new Date().toISOString().split('T')[0],
    sekolahTujuan: '',
    alasanStatus: '',
    skStatus: '',
    keteranganStatus: '',
  });

  // Modal Print Surat Keterangan Resmi
  const [printSuratGuru, setPrintSuratGuru] = useState<{
    guru: Guru;
    jenis: 'mutasi' | 'pensiun' | 'berhenti';
  } | null>(null);

  // Modal & Copy state for Supabase SQL Guide
  const [showSqlModal, setShowSqlModal] = useState(false);
  const [copiedSqlStatus, setCopiedSqlStatus] = useState(false);

  const handleCopySqlStatus = () => {
    navigator.clipboard.writeText(SQL_GURU_STATUS_COLUMNS);
    setCopiedSqlStatus(true);
    setTimeout(() => setCopiedSqlStatus(false), 3000);
  };

  // Hitung jumlah guru per status keaktifan
  const keaktifanCounts = useMemo(() => {
    let aktif = 0;
    let mutasi = 0;
    let pensiun = 0;
    let berhenti = 0;

    guru.forEach((g) => {
      const st = (g.statusKeaktifan || 'Aktif') as StatusKeaktifanGuru;
      if (st === 'Mutasi') mutasi++;
      else if (st === 'Pensiun') pensiun++;
      else if (st === 'Berhenti') berhenti++;
      else aktif++;
    });

    return { semua: guru.length, aktif, mutasi, pensiun, berhenti };
  }, [guru]);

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
          formatNamaGuru(g).toLowerCase().includes(q) ||
          (g.gelarDepan || '').toLowerCase().includes(q) ||
          (g.gelarBelakang || '').toLowerCase().includes(q) ||
          nipVal.includes(searchTerm) ||
          nuptkVal.includes(searchTerm) ||
          ptkVal.toLowerCase().includes(q) ||
          statusVal.toLowerCase().includes(q);

        const matchStatus = selectedStatus === 'Semua' || statusVal === selectedStatus;
        const matchGender = selectedGender === 'Semua' || jkVal === selectedGender;
        const matchKeaktifan =
          selectedKeaktifan === 'Semua' ||
          (g.statusKeaktifan || 'Aktif') === selectedKeaktifan;

        return matchSearch && matchStatus && matchGender && matchKeaktifan;
      })
      .sort((a, b) => {
        // Prioritaskan Kepala Sekolah aktif di urutan pertama
        const isKepsekA = (a.jenisPtk || '').toLowerCase().includes('kepala sekolah') || (a.tugasTambahan || '').toLowerCase().includes('kepala sekolah');
        const isKepsekB = (b.jenisPtk || '').toLowerCase().includes('kepala sekolah') || (b.tugasTambahan || '').toLowerCase().includes('kepala sekolah');
        if (isKepsekA && !isKepsekB) return -1;
        if (!isKepsekA && isKepsekB) return 1;

        const nameA = (a.nama || '').trim();
        const nameB = (b.nama || '').trim();
        const cmp = nameA.localeCompare(nameB, 'id', { sensitivity: 'base', numeric: true });
        return sortOrder === 'asc' ? cmp : -cmp;
      });
  }, [guru, searchTerm, selectedStatus, selectedGender, selectedKeaktifan, sortOrder]);

  // Pagination Logic
  const paginatedGuru = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredGuru.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredGuru, currentPage]);

  const totalPages = Math.ceil(filteredGuru.length / itemsPerPage);

  // Buka modal status keaktifan
  const handleOpenStatusModal = (g: Guru) => {
    setStatusModalGuru(g);
    setStatusFormData({
      statusKeaktifan: (g.statusKeaktifan as StatusKeaktifanGuru) || 'Aktif',
      tanggalStatus: g.tanggalStatus || new Date().toISOString().split('T')[0],
      sekolahTujuan: g.sekolahTujuan || '',
      alasanStatus: g.alasanStatus || '',
      skStatus: g.skStatus || '',
      keteranganStatus: g.keteranganStatus || '',
    });
  };

  // Simpan perubahan status keaktifan
  const handleSaveStatusKeaktifan = async () => {
    if (!statusModalGuru) return;
    setActionLoading(true);
    try {
      const updatedTeacher: Guru = {
        ...statusModalGuru,
        statusKeaktifan: statusFormData.statusKeaktifan,
        tanggalStatus: statusFormData.tanggalStatus || '',
        sekolahTujuan: statusFormData.statusKeaktifan === 'Mutasi' ? statusFormData.sekolahTujuan : '',
        alasanStatus: statusFormData.alasanStatus || '',
        skStatus: statusFormData.skStatus || '',
        keteranganStatus: statusFormData.keteranganStatus || '',
      };
      await onUpdate(updatedTeacher);
      setStatusModalGuru(null);
    } catch (err: any) {
      alert(`Gagal menyimpan perubahan status: ${err.message || 'Terjadi kesalahan'}`);
    } finally {
      setActionLoading(false);
    }
  };

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingGuru(null);
    setFormData({
      no: String(guru.length + 1),
      nama: '',
      gelarDepan: '',
      gelarBelakang: '',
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
      statusKeaktifan: 'Aktif',
      tanggalStatus: '',
      sekolahTujuan: '',
      alasanStatus: '',
      skStatus: '',
      keteranganStatus: '',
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
      gelarDepan: g.gelarDepan || '',
      gelarBelakang: g.gelarBelakang || '',
      nip: g.nip || '',
      nuptk: g.nuptk || '',
      jenisKelamin: g.jenisKelamin || g.jk || 'L',
      jk: g.jk || g.jenisKelamin || 'L',
      statusKepegawaian: g.statusKepegawaian || g.status || 'Honorer',
      status: g.status || g.statusKepegawaian || 'Honorer',
      statusKeaktifan: g.statusKeaktifan || 'Aktif',
      tanggalStatus: g.tanggalStatus || '',
      sekolahTujuan: g.sekolahTujuan || '',
      alasanStatus: g.alasanStatus || '',
      skStatus: g.skStatus || '',
      keteranganStatus: g.keteranganStatus || '',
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
      gelarDepan: getCleanGelar(formData.gelarDepan),
      gelarBelakang: getCleanGelar(formData.gelarBelakang),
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
      'Gelar Depan': getCleanGelar(g.gelarDepan) || '-',
      Nama: g.nama,
      'Gelar Belakang': getCleanGelar(g.gelarBelakang) || '-',
      'Nama Lengkap & Gelar': formatNamaGuru(g),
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
      'Status Keaktifan': g.statusKeaktifan || 'Aktif',
      'Tanggal Efektif Status': g.tanggalStatus || '-',
      'Instansi / Sekolah Tujuan': g.sekolahTujuan || '-',
      'No. SK Status': g.skStatus || '-',
      'Alasan Status': g.alasanStatus || '-',
      'Keterangan Status': g.keteranganStatus || '-',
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
                Daftar Guru &amp; Kepala Sekolah
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs">
                <CheckCircle className="w-3 h-3 text-emerald-600" />
                <span>{keaktifanCounts.aktif} Pendidik &amp; KS Aktif</span>
              </span>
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
              Menampilkan daftar guru dan kepala sekolah yang aktif bertugas di SDN Lombang Laok I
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
                  onClick={() => setShowSqlModal(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 text-amber-800 hover:bg-amber-100 rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-amber-200/80 shadow-2xs"
                  title="Lihat panduan dan query SQL Supabase untuk status keaktifan/pensiun"
                >
                  <Database className="w-3.5 h-3.5 text-amber-600" />
                  <span>SQL Supabase</span>
                </button>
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

        {/* Status Keaktifan Tabs Bar (Aktif Pertama, Semua, Pensiun, Mutasi, Berhenti) */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100/80 rounded-2xl overflow-x-auto scrollbar-none text-xs border border-slate-200/60">
          <button
            type="button"
            onClick={() => {
              setSelectedKeaktifan('Aktif');
              setCurrentPage(1);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedKeaktifan === 'Aktif'
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-500/20'
                : 'text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${selectedKeaktifan === 'Aktif' ? 'bg-white animate-pulse' : 'bg-emerald-500'}`}></span>
            <span>Guru &amp; Kepala Sekolah Aktif</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
              selectedKeaktifan === 'Aktif' ? 'bg-emerald-700 text-white' : 'bg-emerald-100 text-emerald-800'
            }`}>
              {keaktifanCounts.aktif}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedKeaktifan('Semua');
              setCurrentPage(1);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedKeaktifan === 'Semua'
                ? 'bg-white text-slate-800 shadow-sm border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <span>Semua Data Guru</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
              selectedKeaktifan === 'Semua' ? 'bg-slate-200 text-slate-800' : 'bg-slate-200/60 text-slate-600'
            }`}>
              {keaktifanCounts.semua}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedKeaktifan('Mutasi');
              setCurrentPage(1);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedKeaktifan === 'Mutasi'
                ? 'bg-amber-600 text-white shadow-sm shadow-amber-500/20'
                : 'text-amber-700 hover:bg-amber-50'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Mutasi Keluar</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
              selectedKeaktifan === 'Mutasi' ? 'bg-amber-700 text-white' : 'bg-amber-100 text-amber-800'
            }`}>
              {keaktifanCounts.mutasi}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedKeaktifan('Pensiun');
              setCurrentPage(1);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedKeaktifan === 'Pensiun'
                ? 'bg-purple-600 text-white shadow-sm shadow-purple-500/20'
                : 'text-purple-700 hover:bg-purple-50'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Pensiun (Purna Tugas)</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
              selectedKeaktifan === 'Pensiun' ? 'bg-purple-700 text-white' : 'bg-purple-100 text-purple-800'
            }`}>
              {keaktifanCounts.pensiun}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedKeaktifan('Berhenti');
              setCurrentPage(1);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedKeaktifan === 'Berhenti'
                ? 'bg-rose-600 text-white shadow-sm shadow-rose-500/20'
                : 'text-rose-700 hover:bg-rose-50'
            }`}
          >
            <UserMinus className="w-3.5 h-3.5" />
            <span>Berhenti / Resign</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
              selectedKeaktifan === 'Berhenti' ? 'bg-rose-700 text-white' : 'bg-rose-100 text-rose-800'
            }`}>
              {keaktifanCounts.berhenti}
            </span>
          </button>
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
                            <strong className="text-gray-900 block font-semibold">{formatNamaGuru(g)}</strong>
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
                      <div className="flex flex-col gap-1 items-start">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            g.status.toLowerCase().includes('pns')
                              ? 'bg-blue-50 text-blue-700 border border-blue-100'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {g.status}
                        </span>
                        {/* Status Keaktifan Badge */}
                        {(!g.statusKeaktifan || g.statusKeaktifan === 'Aktif') ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Aktif
                          </span>
                        ) : g.statusKeaktifan === 'Mutasi' ? (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-50 text-amber-800 border border-amber-300"
                            title={`Mutasi ke: ${g.sekolahTujuan || '-'} (${g.tanggalStatus || '-'})`}
                          >
                            <ArrowRightLeft className="w-2.5 h-2.5 text-amber-600" />
                            Mutasi
                          </span>
                        ) : g.statusKeaktifan === 'Pensiun' ? (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-purple-50 text-purple-800 border border-purple-300"
                            title={`Purna Tugas TMT: ${g.tanggalStatus || '-'}`}
                          >
                            <Award className="w-2.5 h-2.5 text-purple-600" />
                            Pensiun
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-rose-50 text-rose-800 border border-rose-300"
                            title={`Berhenti pada: ${g.tanggalStatus || '-'}`}
                          >
                            <UserMinus className="w-2.5 h-2.5 text-rose-600" />
                            Berhenti
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap print:hidden">
                      <div className="inline-flex gap-1 items-center">
                        <button
                          onClick={() => setSelectedDetailGuru(g)}
                          className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                          title="Lihat Detail Guru (Popup)"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {onOpenSuratPernyataan && (
                          <button
                            type="button"
                            onClick={() => onOpenSuratPernyataan(g)}
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
                            title="Buat Surat Pernyataan Izin / Tidak Rekam Kehadiran"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {currentUserRole !== 'Guru' && (
                          <>
                            {/* Tombol Opsi Status: Mutasi / Pensiun / Berhenti */}
                            <button
                              onClick={() => handleOpenStatusModal(g)}
                              className={`p-1.5 rounded-lg transition-colors ${
                                g.statusKeaktifan === 'Mutasi'
                                  ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                  : g.statusKeaktifan === 'Pensiun'
                                  ? 'bg-purple-100 text-purple-800 hover:bg-purple-200'
                                  : g.statusKeaktifan === 'Berhenti'
                                  ? 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                                  : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                              }`}
                              title={`Kelola Status Keaktifan (Mutasi, Pensiun, Berhenti, Aktif) - Saat ini: ${g.statusKeaktifan || 'Aktif'}`}
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                            </button>

                            {/* Tombol Cetak Surat Keterangan jika sudah Mutasi / Pensiun / Berhenti */}
                            {g.statusKeaktifan && g.statusKeaktifan !== 'Aktif' && (
                              <button
                                onClick={() => {
                                  const jenis = g.statusKeaktifan === 'Mutasi' ? 'mutasi' : g.statusKeaktifan === 'Pensiun' ? 'pensiun' : 'berhenti';
                                  setPrintSuratGuru({ guru: g, jenis });
                                }}
                                className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                                title={`Cetak Surat Keterangan ${g.statusKeaktifan}`}
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                            )}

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
                      <div className="space-y-2 sm:col-span-2">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                          <div className="space-y-1 sm:col-span-3">
                            <label
                              htmlFor="guru-gelar-depan"
                              className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block"
                            >
                              Gelar Depan
                            </label>
                            <input
                              id="guru-gelar-depan"
                              type="text"
                              placeholder="Contoh: Drs. H."
                              value={formData.gelarDepan || ''}
                              onChange={(e) => updateField('gelarDepan', e.target.value)}
                              className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                          <div className="space-y-1 sm:col-span-6">
                            <label
                              htmlFor="guru-nama-lengkap"
                              className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block"
                            >
                              Nama Lengkap * (Kolom B)
                            </label>
                            <input
                              id="guru-nama-lengkap"
                              type="text"
                              placeholder="Contoh: Siti Fatimah"
                              value={formData.nama || ''}
                              onChange={(e) => updateField('nama', e.target.value)}
                              className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                          <div className="space-y-1 sm:col-span-3">
                            <label
                              htmlFor="guru-gelar-belakang"
                              className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block"
                            >
                              Gelar Belakang
                            </label>
                            <input
                              id="guru-gelar-belakang"
                              type="text"
                              placeholder="Contoh: S.Pd., M.Pd."
                              value={formData.gelarBelakang || ''}
                              onChange={(e) => updateField('gelarBelakang', e.target.value)}
                              className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                        </div>
                        {(formData.nama || formData.gelarDepan || formData.gelarBelakang) && (
                          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-blue-50/70 border border-blue-100 text-[11px]">
                            <span className="text-blue-700 font-medium">Pratinjau nama &amp; gelar:</span>
                            <span
                              id="guru-nama-preview"
                              className="font-bold text-slate-900 truncate"
                            >
                              {formatNamaGuru({
                                nama: formData.nama || '',
                                gelarDepan: formData.gelarDepan,
                                gelarBelakang: formData.gelarBelakang,
                              }) || '-'}
                            </span>
                          </div>
                        )}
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
                          Status Keaktifan (Lifecycle Guru)
                        </label>
                        <select
                          value={formData.statusKeaktifan || 'Aktif'}
                          onChange={(e) => updateField('statusKeaktifan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                        >
                          <option value="Aktif">Aktif Mengajar</option>
                          <option value="Mutasi">Mutasi Keluar (Pindah Tugas)</option>
                          <option value="Pensiun">Pensiun (Purna Tugas)</option>
                          <option value="Berhenti">Berhenti / Resign / Non-Aktif</option>
                        </select>
                      </div>

                      {formData.statusKeaktifan && formData.statusKeaktifan !== 'Aktif' && (
                        <>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                              Tanggal Efektif {formData.statusKeaktifan} (TMT / Tanggal SK)
                            </label>
                            <input
                              type="date"
                              value={formData.tanggalStatus || ''}
                              onChange={(e) => updateField('tanggalStatus', e.target.value)}
                              className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                            />
                          </div>

                          {formData.statusKeaktifan === 'Mutasi' && (
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                                Sekolah / Instansi Tujuan Mutasi
                              </label>
                              <input
                                type="text"
                                placeholder="Contoh: UPTD SDN Blega 1"
                                value={formData.sekolahTujuan || ''}
                                onChange={(e) => updateField('sekolahTujuan', e.target.value)}
                                className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                              />
                            </div>
                          )}

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                              Nomor SK / Dokumen {formData.statusKeaktifan}
                            </label>
                            <input
                              type="text"
                              placeholder="Nomor SK atau surat rekomendasi"
                              value={formData.skStatus || ''}
                              onChange={(e) => updateField('skStatus', e.target.value)}
                              className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>

                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                              Alasan / Catatan {formData.statusKeaktifan}
                            </label>
                            <input
                              type="text"
                              placeholder="Keterangan atau alasan"
                              value={formData.alasanStatus || formData.keteranganStatus || ''}
                              onChange={(e) => {
                                updateField('alasanStatus', e.target.value);
                                updateField('keteranganStatus', e.target.value);
                              }}
                              className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                        </>
                      )}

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
                  <h4 className="font-extrabold text-lg leading-tight">{formatNamaGuru(selectedDetailGuru)}</h4>
                  <p className="text-xs text-blue-100 mt-1 font-mono">
                    NIP. {selectedDetailGuru.nip !== '-' ? selectedDetailGuru.nip : 'Non-PNS / Honorer'}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="px-2.5 py-0.5 bg-white/20 backdrop-blur-md text-white rounded-full text-[10px] font-bold uppercase">
                      {selectedDetailGuru.statusKepegawaian || selectedDetailGuru.status}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-md border ${
                        (!selectedDetailGuru.statusKeaktifan || selectedDetailGuru.statusKeaktifan === 'Aktif')
                          ? 'bg-emerald-500/30 text-emerald-100 border-emerald-400/40'
                          : selectedDetailGuru.statusKeaktifan === 'Mutasi'
                          ? 'bg-amber-500/40 text-amber-100 border-amber-400/50'
                          : selectedDetailGuru.statusKeaktifan === 'Pensiun'
                          ? 'bg-purple-500/40 text-purple-100 border-purple-400/50'
                          : 'bg-rose-500/40 text-rose-100 border-rose-400/50'
                      }`}
                    >
                      Status: {selectedDetailGuru.statusKeaktifan || 'Aktif'}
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
                    <span className="font-bold text-slate-800 text-right">{formatNamaGuru(selectedDetailGuru)}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400 font-medium">Gelar Depan / Belakang</span>
                    <span className="font-medium text-slate-800 text-right">
                      {getCleanGelar(selectedDetailGuru.gelarDepan) || '-'} / {getCleanGelar(selectedDetailGuru.gelarBelakang) || '-'}
                    </span>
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
                  <div className="flex justify-between py-1 items-center">
                    <span className="text-slate-400 font-medium">Status Keaktifan</span>
                    <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                      (!selectedDetailGuru.statusKeaktifan || selectedDetailGuru.statusKeaktifan === 'Aktif')
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : selectedDetailGuru.statusKeaktifan === 'Mutasi'
                        ? 'bg-amber-50 text-amber-800 border border-amber-300'
                        : selectedDetailGuru.statusKeaktifan === 'Pensiun'
                        ? 'bg-purple-50 text-purple-800 border border-purple-300'
                        : 'bg-rose-50 text-rose-800 border border-rose-300'
                    }`}>
                      {selectedDetailGuru.statusKeaktifan || 'Aktif Mengajar'}
                    </span>
                  </div>
                  {selectedDetailGuru.statusKeaktifan && selectedDetailGuru.statusKeaktifan !== 'Aktif' && (
                    <>
                      <div className="flex justify-between py-1">
                        <span className="text-slate-400 font-medium">Tanggal Efektif {selectedDetailGuru.statusKeaktifan}</span>
                        <span className="font-mono text-slate-800">{selectedDetailGuru.tanggalStatus || '-'}</span>
                      </div>
                      {selectedDetailGuru.statusKeaktifan === 'Mutasi' && (
                        <div className="flex justify-between py-1">
                          <span className="text-slate-400 font-medium">Sekolah / Instansi Tujuan</span>
                          <span className="font-bold text-slate-800 text-right">{selectedDetailGuru.sekolahTujuan || '-'}</span>
                        </div>
                      )}
                      <div className="flex justify-between py-1">
                        <span className="text-slate-400 font-medium">Nomor SK / Dokumen</span>
                        <span className="font-mono text-slate-800 text-right">{selectedDetailGuru.skStatus || '-'}</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-slate-400 font-medium">Alasan / Catatan</span>
                        <span className="text-slate-800 text-right">{selectedDetailGuru.alasanStatus || selectedDetailGuru.keteranganStatus || '-'}</span>
                      </div>
                    </>
                  )}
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
                className="py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 rounded-xl font-semibold transition-all border border-slate-200 flex items-center justify-center gap-1.5 text-xs cursor-pointer shadow-xs"
                title="Salin ringkasan data profil ke clipboard"
              >
                {isCopied ? (
                  <>
                    <Check className="w-4 h-4 text-green-600" />
                    Tersalin!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-slate-500" />
                    Salin Profil
                  </>
                )}
              </button>
              {currentUserRole !== 'Guru' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedDetailGuru;
                    setSelectedDetailGuru(null);
                    handleOpenStatusModal(target);
                  }}
                  className="py-2 px-3.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold transition-all shadow-md shadow-amber-500/20 text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title="Kelola status keaktifan (Mutasi, Pensiun, Berhenti, Aktif)"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  Ubah Status
                </button>
              )}
              {selectedDetailGuru.statusKeaktifan && selectedDetailGuru.statusKeaktifan !== 'Aktif' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedDetailGuru;
                    const jenis = target.statusKeaktifan === 'Mutasi' ? 'mutasi' : target.statusKeaktifan === 'Pensiun' ? 'pensiun' : 'berhenti';
                    setSelectedDetailGuru(null);
                    setPrintSuratGuru({ guru: target, jenis });
                  }}
                  className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition-all shadow-md shadow-emerald-600/20 text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title={`Cetak Surat Keterangan ${selectedDetailGuru.statusKeaktifan}`}
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Surat
                </button>
              )}
              <button
                onClick={() => setSelectedDetailGuru(null)}
                className="py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-md shadow-blue-500/20 text-xs cursor-pointer"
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
              <th className="border border-black p-2 text-center">Status Kepeg.</th>
              <th className="border border-black p-2 text-center">Keaktifan</th>
              <th className="border border-black p-2">Keterangan / Tujuan</th>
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
                <td className="border border-black p-1.5 text-center font-bold">{g.statusKeaktifan || 'Aktif'}</td>
                <td className="border border-black p-1.5 text-[9px]">
                  {g.statusKeaktifan === 'Mutasi'
                    ? `Mutasi ke: ${g.sekolahTujuan || '-'}`
                    : g.statusKeaktifan === 'Pensiun'
                    ? `Pensiun TMT: ${g.tanggalStatus || '-'}`
                    : g.statusKeaktifan === 'Berhenti'
                    ? `Berhenti: ${g.tanggalStatus || '-'}`
                    : '-'}
                </td>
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
                Apakah Anda yakin ingin menghapus data guru <strong className="text-slate-700">{guruToDelete.nama}</strong> (NIP: {guruToDelete.nip})? Tindakan ini akan menghapus data guru secara permanen.
              </p>
              <div className="mt-3 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-[10px] leading-relaxed flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Saran Terbaik:</strong> Jika guru pindah tugas, pensiun, atau mengundurkan diri, disarankan menggunakan fitur <strong>"Ubah Status Keaktifan"</strong> agar riwayat presensi, persuratan, dan audit log tidak terputus.
                </span>
              </div>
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

      {/* MODAL KELOLA STATUS KEAKTIFAN GURU (MUTASI, PENSIUN, BERHENTI, AKTIF) */}
      {statusModalGuru && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-fade-in print:hidden overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 space-y-5 animate-scale-up my-auto max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-lg border border-amber-200 shadow-xs shrink-0">
                  <ArrowRightLeft className="w-6 h-6 text-amber-600" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-800 leading-tight">
                    Opsi Status Keaktifan Guru
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {statusModalGuru.nama} • NIP: {statusModalGuru.nip || '-'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStatusModalGuru(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm transition-all cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto flex-1 pr-1 text-xs">
              {/* Opsi 4 Kartu Status Keaktifan */}
              <div>
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-2">
                  Pilih Status Keaktifan:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* 1. AKTIF */}
                  <button
                    type="button"
                    onClick={() => setStatusFormData((prev) => ({ ...prev, statusKeaktifan: 'Aktif' }))}
                    className={`p-3 rounded-2xl text-left border transition-all cursor-pointer ${
                      statusFormData.statusKeaktifan === 'Aktif'
                        ? 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/20 shadow-sm'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-800 text-xs flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                        Aktif Mengajar
                      </span>
                      {statusFormData.statusKeaktifan === 'Aktif' && (
                        <Check className="w-4 h-4 text-emerald-600" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                      Guru aktif bertugas dan mengajar di sekolah.
                    </p>
                  </button>

                  {/* 2. MUTASI */}
                  <button
                    type="button"
                    onClick={() => setStatusFormData((prev) => ({ ...prev, statusKeaktifan: 'Mutasi' }))}
                    className={`p-3 rounded-2xl text-left border transition-all cursor-pointer ${
                      statusFormData.statusKeaktifan === 'Mutasi'
                        ? 'border-amber-500 bg-amber-50/60 ring-2 ring-amber-500/20 shadow-sm'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-800 text-xs flex items-center gap-1.5">
                        <ArrowRightLeft className="w-3.5 h-3.5 text-amber-600" />
                        Mutasi Keluar
                      </span>
                      {statusFormData.statusKeaktifan === 'Mutasi' && (
                        <Check className="w-4 h-4 text-amber-600" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                      Pindah tugas mengajar ke sekolah atau instansi lain.
                    </p>
                  </button>

                  {/* 3. PENSIUN */}
                  <button
                    type="button"
                    onClick={() => setStatusFormData((prev) => ({ ...prev, statusKeaktifan: 'Pensiun' }))}
                    className={`p-3 rounded-2xl text-left border transition-all cursor-pointer ${
                      statusFormData.statusKeaktifan === 'Pensiun'
                        ? 'border-purple-500 bg-purple-50/60 ring-2 ring-purple-500/20 shadow-sm'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-purple-800 text-xs flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5 text-purple-600" />
                        Pensiun (Purna Tugas)
                      </span>
                      {statusFormData.statusKeaktifan === 'Pensiun' && (
                        <Check className="w-4 h-4 text-purple-600" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                      Mencapai Batas Usia Pensiun (BUP) atau purna bakti.
                    </p>
                  </button>

                  {/* 4. BERHENTI */}
                  <button
                    type="button"
                    onClick={() => setStatusFormData((prev) => ({ ...prev, statusKeaktifan: 'Berhenti' }))}
                    className={`p-3 rounded-2xl text-left border transition-all cursor-pointer ${
                      statusFormData.statusKeaktifan === 'Berhenti'
                        ? 'border-rose-500 bg-rose-50/60 ring-2 ring-rose-500/20 shadow-sm'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-rose-800 text-xs flex items-center gap-1.5">
                        <UserMinus className="w-3.5 h-3.5 text-rose-600" />
                        Berhenti / Resign
                      </span>
                      {statusFormData.statusKeaktifan === 'Berhenti' && (
                        <Check className="w-4 h-4 text-rose-600" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                      Mengundurkan diri atau selesai masa kerja.
                    </p>
                  </button>
                </div>
              </div>

              {/* Form Input Detail Sesuai Status */}
              {statusFormData.statusKeaktifan === 'Aktif' ? (
                <div className="p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-2xl flex items-start gap-2.5 text-emerald-800">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <p className="font-bold">Status: Aktif Bertugas</p>
                    <p className="text-[11px] text-emerald-700 mt-0.5 leading-relaxed">
                      Guru akan tercatat aktif mengajar di UPTD SDN Lombang Laok I dan tampil dalam daftar guru aktif sehari-hari.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                        Tanggal Efektif {statusFormData.statusKeaktifan} *
                      </label>
                      <input
                        type="date"
                        value={statusFormData.tanggalStatus}
                        onChange={(e) => setStatusFormData((prev) => ({ ...prev, tanggalStatus: e.target.value }))}
                        className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                      />
                    </div>

                    {statusFormData.statusKeaktifan === 'Mutasi' && (
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                          Sekolah / Instansi Tujuan *
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: UPTD SDN Blega 1"
                          value={statusFormData.sekolahTujuan}
                          onChange={(e) => setStatusFormData((prev) => ({ ...prev, sekolahTujuan: e.target.value }))}
                          className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                        />
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                        Nomor SK / Surat Keterangan
                      </label>
                      <input
                        type="text"
                        placeholder="Contoh: 824.3/089/433.101/2026"
                        value={statusFormData.skStatus}
                        onChange={(e) => setStatusFormData((prev) => ({ ...prev, skStatus: e.target.value }))}
                        className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div className={`space-y-1 ${statusFormData.statusKeaktifan === 'Mutasi' ? 'sm:col-span-2' : ''}`}>
                      <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                        Alasan / Keterangan
                      </label>
                      <input
                        type="text"
                        placeholder={
                          statusFormData.statusKeaktifan === 'Mutasi'
                            ? 'Contoh: Pemerataan guru / mendekatkan domisili'
                            : statusFormData.statusKeaktifan === 'Pensiun'
                            ? 'Contoh: Mencapai batas usia pensiun (BUP)'
                            : 'Contoh: Mengundurkan diri / selesai kontrak'
                        }
                        value={statusFormData.alasanStatus}
                        onChange={(e) => setStatusFormData((prev) => ({ ...prev, alasanStatus: e.target.value, keteranganStatus: e.target.value }))}
                        className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="flex items-center gap-1 text-slate-600">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      Tersedia cetak surat keterangan resmi ber-kop sekolah
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const jenis = statusFormData.statusKeaktifan === 'Mutasi' ? 'mutasi' : statusFormData.statusKeaktifan === 'Pensiun' ? 'pensiun' : 'berhenti';
                        setPrintSuratGuru({
                          guru: {
                            ...statusModalGuru,
                            statusKeaktifan: statusFormData.statusKeaktifan,
                            tanggalStatus: statusFormData.tanggalStatus,
                            sekolahTujuan: statusFormData.sekolahTujuan,
                            alasanStatus: statusFormData.alasanStatus,
                            skStatus: statusFormData.skStatus,
                          },
                          jenis,
                        });
                      }}
                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg font-bold text-slate-700 flex items-center gap-1 shadow-2xs cursor-pointer"
                    >
                      <Printer className="w-3 h-3 text-blue-600" />
                      Pratinjau Surat
                    </button>
                  </div>
                </div>
              )}

              {/* Best Practice Tip Box */}
              <div className="p-3 bg-blue-50/70 border border-blue-200/70 rounded-2xl flex items-start gap-2.5 text-blue-900 text-[11px]">
                <Shield className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="font-bold block text-blue-950">Rekomendasi Terbaik Administrasi:</strong>
                  Guru yang mutasi, pensiun, atau berhenti <strong>tidak dihapus secara permanen</strong>, agar riwayat absensi, tanda tangan persuratan, dan audit log tetap terjaga. Anda dapat memfilter status guru melalui tab di bagian atas tabel.
                </div>
              </div>

              {/* Supabase Persistence & SQL Status Card */}
              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-2xl text-[11px] text-amber-900 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <Database className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <strong className="font-bold block text-amber-950">Penyimpanan di Supabase</strong>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        Status telah <strong>tersimpan aman di cache perangkat</strong>. Agar tersinkron permanen ke cloud Supabase, jalankan 1 perintah SQL di Supabase SQL Editor.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopySqlStatus}
                    className="shrink-0 px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold flex items-center gap-1 shadow-xs cursor-pointer text-[10px]"
                    title="Salin query SQL ALTER TABLE untuk Supabase SQL Editor"
                  >
                    {copiedSqlStatus ? (
                      <>
                        <Check className="w-3 h-3 text-white" />
                        Tersalin!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-white" />
                        Salin SQL
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setStatusModalGuru(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={handleSaveStatusKeaktifan}
                disabled={actionLoading}
                className="px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? 'Menyimpan...' : 'Simpan Perubahan Status'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PRATINJAU & CETAK SURAT KETERANGAN RESMI GURU */}
      {printSuratGuru && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 z-50 animate-fade-in print:p-0">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100 print:max-h-none print:shadow-none print:border-none print:w-full">
            {/* Header Dialog (Hidden when printing) */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0 print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-blue-400" />
                <span className="font-bold text-sm">
                  Pratinjau Cetak Surat Resmi (Kop UPTD SDN Lombang Laok I)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-blue-500/20 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Dokumen (Ctrl+P)
                </button>
                <button
                  type="button"
                  onClick={() => setPrintSuratGuru(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold cursor-pointer"
                >
                  &times;
                </button>
              </div>
            </div>

            {/* Letter Content Body */}
            <div className="p-8 sm:p-10 overflow-y-auto flex-1 font-serif text-slate-900 text-xs leading-relaxed bg-white print:p-0 print:overflow-visible">
              {/* Kop Surat Resmi */}
              <div className="text-center pb-3 border-b-4 border-double border-slate-900 space-y-0.5">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800">Pemerintah Kabupaten Bangkalan</h4>
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">Dinas Pendidikan</h3>
                <h2 className="font-black text-sm uppercase tracking-wide text-slate-950">
                  UPTD SATUAN PENDIDIKAN FORMAL SDN LOMBANG LAOK I
                </h2>
                <p className="text-[10px] font-sans text-slate-600">
                  NPSN: 20530923 • Alamat: Jl. Raya Lombang Laok, Kec. Blega, Kab. Bangkalan 69174
                </p>
              </div>

              {/* Judul & Nomor Surat */}
              <div className="text-center my-6 space-y-1">
                <h3 className="font-black text-sm uppercase tracking-wide underline underline-offset-4">
                  {printSuratGuru.jenis === 'mutasi'
                    ? 'SURAT KETERANGAN PINDAH TUGAS (MUTASI GURU)'
                    : printSuratGuru.jenis === 'pensiun'
                    ? 'SURAT KETERANGAN PURNA TUGAS / PENSIUN GURU'
                    : 'SURAT KETERANGAN PENGALAMAN KERJA / PEMBERHENTIAN MENGAJAR'}
                </h3>
                <p className="font-mono text-[11px] text-slate-700">
                  Nomor: {printSuratGuru.guru.skStatus || `421.2/${printSuratGuru.guru.rowNumber || '042'}/433.101.X/${new Date().getFullYear()}`}
                </p>
              </div>

              {/* Pembuka */}
              <p className="mb-3 text-justify">
                Yang bertanda tangan di bawah ini Kepala UPTD Satuan Pendidikan Formal SDN Lombang Laok I, Kecamatan Blega, Kabupaten Bangkalan menerangkan bahwa:
              </p>

              {/* Data Guru */}
              <table className="w-full my-3 border-collapse text-xs ml-4">
                <tbody>
                  <tr>
                    <td className="py-1 w-48 font-semibold">Nama Lengkap & Gelar</td>
                    <td className="py-1 w-4">:</td>
                    <td className="py-1 font-bold uppercase">{formatNamaGuru(printSuratGuru.guru)}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">NIP Pegawai</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-mono">{printSuratGuru.guru.nip !== '-' ? printSuratGuru.guru.nip : 'Non-PNS / Pegawai Honorer'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">NUPTK</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-mono">{printSuratGuru.guru.nuptk || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Pangkat / Golongan</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{printSuratGuru.guru.pangkatGolongan || printSuratGuru.guru.golongan || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Jabatan / Jenis PTK</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-semibold">{printSuratGuru.guru.jenisPtk || 'Guru Kelas'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Status Kepegawaian</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{printSuratGuru.guru.statusKepegawaian || printSuratGuru.guru.status}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Unit Kerja Asal</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-bold">UPTD SDN Lombang Laok I</td>
                  </tr>
                </tbody>
              </table>

              {/* Redaksi Narasi Sesuai Jenis Surat */}
              {printSuratGuru.jenis === 'mutasi' && (
                <div className="space-y-3 mt-4 text-justify">
                  <p>
                    Benar yang bersangkutan adalah Tenaga Pendidik di UPTD SDN Lombang Laok I dan terhitung mulai tanggal{' '}
                    <strong>{printSuratGuru.guru.tanggalStatus || new Date().toLocaleDateString('id-ID')}</strong> dinyatakan{' '}
                    <strong>PINDAH TUGAS (MUTASI KELUAR)</strong> ke{' '}
                    <strong>{printSuratGuru.guru.sekolahTujuan || 'Instansi / Satuan Pendidikan Baru'}</strong>
                    {printSuratGuru.guru.alasanStatus ? ` dengan alasan ${printSuratGuru.guru.alasanStatus}` : ''}.
                  </p>
                  <p>
                    Selama bertugas di satuan pendidikan kami, yang bersangkutan telah melaksanakan tugas pembelajaran dan kewajiban administrasi dengan baik, penuh tanggung jawab, serta tidak mempunyai tanggungan kedinasan.
                  </p>
                </div>
              )}

              {printSuratGuru.jenis === 'pensiun' && (
                <div className="space-y-3 mt-4 text-justify">
                  <p>
                    Benar yang bersangkutan telah melaksanakan pengabdian dan tugas kedinasan sebagai Tenaga Pendidik di UPTD SDN Lombang Laok I, dan terhitung mulai tanggal (TMT){' '}
                    <strong>{printSuratGuru.guru.tanggalStatus || new Date().toLocaleDateString('id-ID')}</strong> telah resmi memasuki masa{' '}
                    <strong>PURNA TUGAS (PENSIUN)</strong>.
                  </p>
                  <p>
                    Keluarga besar UPTD SDN Lombang Laok I menyampaikan penghargaan yang setinggi-tingginya serta ucapan terima kasih atas segala jasa, dedikasi, integritas, dan dharma bakti yang telah dicurahkan demi kemajuan pendidikan anak bangsa.
                  </p>
                </div>
              )}

              {printSuratGuru.jenis === 'berhenti' && (
                <div className="space-y-3 mt-4 text-justify">
                  <p>
                    Benar yang bersangkutan pernah bertugas dan mengajar di UPTD SDN Lombang Laok I dan terhitung mulai tanggal{' '}
                    <strong>{printSuratGuru.guru.tanggalStatus || new Date().toLocaleDateString('id-ID')}</strong> dinyatakan{' '}
                    <strong>BERHENTI / SELESAI MASA TUGAS</strong>
                    {printSuratGuru.guru.alasanStatus ? ` dikarenakan ${printSuratGuru.guru.alasanStatus}` : ''}.
                  </p>
                  <p>
                    Surat keterangan ini diberikan sebagai bukti pengalaman kerja yang sah dan dapat dipergunakan untuk keperluan administrasi sebagaimana mestinya. Selama bertugas, yang bersangkutan memiliki catatan kelakuan dan dedikasi yang baik.
                  </p>
                </div>
              )}

              {/* Penutup */}
              <p className="mt-4 text-justify">
                Demikian surat keterangan ini dibuat dengan sebenarnya dan penuh rasa tanggung jawab agar dapat dipergunakan sebagaimana mestinya.
              </p>

              {/* Titimangsa & Tanda Tangan */}
              <div className="pt-8 grid grid-cols-2 text-center text-xs">
                <div></div>
                <div className="space-y-1">
                  <p>Bangkalan, {printSuratGuru.guru.tanggalStatus || new Date().toLocaleDateString('id-ID')}</p>
                  <p>Kepala UPTD SDN Lombang Laok I</p>
                  <div className="h-20 flex items-center justify-center text-slate-300 italic text-[10px]">
                    (Tanda Tangan & Stempel Resmi)
                  </div>
                  <p className="font-bold underline uppercase text-slate-900">Drs. H. Mulyadi / Kepala Sekolah</p>
                  <p className="font-mono text-slate-700">NIP. 196805121993031005</p>
                </div>
              </div>
            </div>

            {/* Footer Buttons (Hidden when printing) */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0 print:hidden">
              <button
                type="button"
                onClick={() => setPrintSuratGuru(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Dokumen Sekarang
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

      {/* MODAL PANDUAN SQL SUPABASE */}
      {showSqlModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100">
            {/* Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Panduan Database Supabase: Status Guru</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSqlModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-sm font-bold cursor-pointer"
              >
                &times;
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs leading-relaxed text-slate-700">
              {/* Answer Box */}
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-2.5 text-emerald-900">
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-sm text-emerald-950">
                    Apakah Harus Buat Tabel Baru di Supabase?
                  </p>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    <strong>Tidak perlu membuat tabel baru dari awal!</strong> Tabel <code className="bg-emerald-100 px-1 py-0.5 rounded font-mono font-bold">guru</code> sudah ada di database Supabase Anda. Anda hanya perlu <strong>menambahkan 6 kolom baru</strong> ke tabel yang sudah ada agar status seperti <em>Pensiun</em>, <em>Mutasi</em>, atau <em>Berhenti</em> tersimpan permanen di cloud.
                  </p>
                </div>
              </div>

              {/* Instructions */}
              <div className="space-y-2">
                <p className="font-bold text-slate-800">Langkah-langkah Mudah (1 Menit):</p>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-600 ml-1">
                  <li>Buka <strong>Supabase Dashboard</strong> proyek Anda.</li>
                  <li>Pilih menu <strong>SQL Editor</strong> di bilah navigasi kiri.</li>
                  <li>Klik <strong>New Query</strong>, tempelkan (paste) perintah SQL di bawah ini.</li>
                  <li>Klik tombol hijau <strong>Run</strong>. Selesai!</li>
                </ol>
              </div>

              {/* SQL Code Block */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    Query SQL ALTER TABLE:
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySqlStatus}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-xs cursor-pointer transition-colors"
                  >
                    {copiedSqlStatus ? (
                      <>
                        <Check className="w-3 h-3 text-white" />
                        Query Berhasil Disalin!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 text-white" />
                        Salin Seluruh Query SQL
                      </>
                    )}
                  </button>
                </div>

                <pre className="p-3 bg-slate-900 text-amber-300 rounded-2xl text-[11px] font-mono overflow-x-auto leading-relaxed border border-slate-800 select-all">
{SQL_GURU_STATUS_COLUMNS}
                </pre>
              </div>

              {/* Local Storage Resilience Guarantee */}
              <div className="p-3 bg-blue-50/80 border border-blue-200/80 rounded-2xl flex items-start gap-2.5 text-blue-900 text-[11px]">
                <Shield className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Jaminan Keamanan:</strong> Aplikasi kini secara otomatis menyimpan status Pensiun/Mutasi ke penyimpanan lokal browser terlebih dahulu. Status <strong>tidak akan ter-reset atau hilang</strong> meskipun query Supabase belum dijalankan.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={handleCopySqlStatus}
                className="px-4 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                {copiedSqlStatus ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSqlStatus ? 'Tersalin ke Clipboard' : 'Salin Query SQL'}
              </button>
              <button
                type="button"
                onClick={() => setShowSqlModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
