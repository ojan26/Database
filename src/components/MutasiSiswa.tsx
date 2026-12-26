import React, { useState, useMemo, useEffect } from 'react';
import { Siswa, MutasiSiswa as MutasiSiswaType, TipeMutasi, StatusMutasi } from '../types';
import {
  ArrowLeftRight,
  UserPlus,
  UserMinus,
  Search,
  Plus,
  Filter,
  FileSpreadsheet,
  Printer,
  Calendar,
  Building2,
  FileText,
  CheckCircle2,
  AlertCircle,
  Clock,
  Trash2,
  Edit,
  Eye,
  X,
  Sparkles,
  School,
  MapPin,
  Check,
  ChevronDown,
  Info,
  ShieldCheck,
  Download,
  RefreshCw,
  Database
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { saveOfflineStore, getOfflineStore, getOfflineStoreSync } from '../lib/offlineDb';
import { filterItemsBySemesterPeriod, type SemesterPeriod } from '../utils/semesterUtils';

interface MutasiSiswaProps {
  siswaList: Siswa[];
  mutasiList?: MutasiSiswaType[];
  semesterPeriod?: SemesterPeriod;
  semesterScopeMode?: 'active' | 'all';
  onToggleSemesterScope?: () => void;
  onAddMutasi?: (record: MutasiSiswaType) => Promise<void>;
  onUpdateMutasi?: (record: MutasiSiswaType) => Promise<void>;
  onDeleteMutasi?: (record: MutasiSiswaType) => Promise<void>;
  onRefreshMutasi?: () => Promise<void>;
  onAddSiswaToMaster?: (siswa: Siswa) => Promise<void>;
  onRemoveSiswaFromMaster?: (siswa: Siswa) => Promise<void>;
  initialStudentForOut?: Siswa | null;
  onClearInitialStudentForOut?: () => void;
  currentUserName?: string;
  currentUserRole?: string;
  onAddAuditLog?: (action: string, detail: string) => void;
  isLoading?: boolean;
  accessToken?: string | null;
  isRealtimeActive?: boolean;
}

export default function MutasiSiswa({
  siswaList,
  mutasiList: mutasiListProp,
  semesterPeriod,
  semesterScopeMode = 'active',
  onToggleSemesterScope,
  onAddMutasi,
  onUpdateMutasi,
  onDeleteMutasi,
  onRefreshMutasi,
  onAddSiswaToMaster,
  onRemoveSiswaFromMaster,
  initialStudentForOut,
  onClearInitialStudentForOut,
  currentUserName = 'Petugas TU',
  currentUserRole = 'Admin',
  onAddAuditLog,
  isLoading = false,
  accessToken,
  isRealtimeActive = true,
}: MutasiSiswaProps) {
  // State for mutation records (Synchronous Instant Offline First)
  const [internalMutasiList, setInternalMutasiList] = useState<MutasiSiswaType[]>(() => getOfflineStoreSync<MutasiSiswaType>('mutasi_siswa'));
  const mutasiList = useMemo(() => {
    if (mutasiListProp !== undefined && mutasiListProp.length > 0) {
      return mutasiListProp;
    }
    return internalMutasiList;
  }, [mutasiListProp, internalMutasiList]);

  const scopedMutasiList = useMemo(() => {
    if (!semesterPeriod || semesterScopeMode !== 'active') return mutasiList;
    return filterItemsBySemesterPeriod(mutasiList, (m: MutasiSiswaType) => m.tanggalMutasi, semesterPeriod);
  }, [mutasiList, semesterPeriod, semesterScopeMode]);

  const [activeTab, setActiveTab] = useState<'semua' | 'masuk' | 'keluar' | 'statistik'>('semua');
  const [syncFeedbackMessage, setSyncFeedbackMessage] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [filterKelas, setFilterKelas] = useState('Semua');
  const [filterStatus, setFilterStatus] = useState<string>('Semua');
  const [filterTahun, setFilterTahun] = useState<string>('Semua');

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addMode, setAddMode] = useState<TipeMutasi>('MASUK');
  const [editingItem, setEditingItem] = useState<MutasiSiswaType | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  
  // Print & Detail Modal States
  const [selectedForPrint, setSelectedForPrint] = useState<MutasiSiswaType | null>(null);
  const [printDocType, setPrintDocType] = useState<'surat_pindah' | 'surat_diterima' | 'rekap_buku'>('surat_pindah');
  const [selectedForDetail, setSelectedForDetail] = useState<MutasiSiswaType | null>(null);

  // Form Fields State
  const [formTipe, setFormTipe] = useState<TipeMutasi>('MASUK');
  const [formTanggal, setFormTanggal] = useState<string>(new Date().toISOString().split('T')[0]);
  const [formNisn, setFormNisn] = useState('');
  const [formNis, setFormNis] = useState('');
  const [formNama, setFormNama] = useState('');
  const [formJenisKelamin, setFormJenisKelamin] = useState<'L' | 'P'>('L');
  const [formKelas, setFormKelas] = useState('Kelas I');
  const [formTempatLahir, setFormTempatLahir] = useState('');
  const [formTanggalLahir, setFormTanggalLahir] = useState('');
  const [formNamaWali, setFormNamaWali] = useState('');
  const [formAlamat, setFormAlamat] = useState('');
  
  // School Transfer Info
  const [formSekolahAsal, setFormSekolahAsal] = useState('');
  const [formNpsnSekolahAsal, setFormNpsnSekolahAsal] = useState('');
  const [formKabupatenAsal, setFormKabupatenAsal] = useState('');
  const [formProvinsiAsal, setFormProvinsiAsal] = useState('');
  
  const [formSekolahTujuan, setFormSekolahTujuan] = useState('');
  const [formNpsnSekolahTujuan, setFormNpsnSekolahTujuan] = useState('');
  const [formKabupatenTujuan, setFormKabupatenTujuan] = useState('');
  const [formProvinsiTujuan, setFormProvinsiTujuan] = useState('');

  const [formNoSurat, setFormNoSurat] = useState('');
  const [formAlasan, setFormAlasan] = useState('Ikut Orang Tua / Pindah Domisili');
  const [formStatus, setFormStatus] = useState<StatusMutasi>('Selesai');
  const [formKeterangan, setFormKeterangan] = useState('');
  const [formBerkas, setFormBerkas] = useState<string[]>([
    'Surat Permohonan Orang Tua/Wali',
    'Surat Keterangan Pindah Sekolah',
    'Salinan Rapor Lengkap',
    'Validasi NISN Kemdikbud'
  ]);
  const [autoSyncMaster, setAutoSyncMaster] = useState(true);

  // Selected student when adding Mutasi Keluar
  const [selectedStudentForOut, setSelectedStudentForOut] = useState<string>('');

  // Load initial data from offline store (clean up any previous dummy samples)
  useEffect(() => {
    getOfflineStore<MutasiSiswaType>('mutasi_siswa').then((data) => {
      if (data && data.length > 0) {
        // Filter out dummy sample data if present from earlier versions
        const cleanData = data.filter(
          (m) =>
            m.id !== 'MUT-IN-20260715-001' &&
            m.id !== 'MUT-OUT-20260810-002' &&
            m.namaSiswa !== 'Muhammad Rizky Pratama' &&
            m.namaSiswa !== 'Aisyah Nur Salsabila'
        );
        setInternalMutasiList(cleanData);
        if (cleanData.length !== data.length) {
          saveOfflineStore('mutasi_siswa', cleanData, 'id');
        }
      } else {
        setInternalMutasiList([]);
      }
    }).catch((e) => console.warn('Error loading mutasi_siswa:', e));
  }, []);

  // Save to offline storage on change
  const saveMutasiData = async (newList: MutasiSiswaType[]) => {
    setInternalMutasiList(newList);
    await saveOfflineStore('mutasi_siswa', newList, 'id');
  };

  // Helper to generate new sequential Surat Pindah No
  const generateNoSurat = (tipe: TipeMutasi) => {
    const currentYear = new Date().getFullYear();
    const count = mutasiList.filter(m => m.tipe === tipe).length + 1;
    const padCount = String(count).padStart(3, '0');
    if (tipe === 'KELUAR') {
      return `421.2/${padCount}/SDN.LL1/${currentYear}`;
    } else {
      return `421.1/${padCount}/REK-MASUK/${currentYear}`;
    }
  };

  // Open Add Modal
  const handleOpenAddModal = (mode: TipeMutasi) => {
    setAddMode(mode);
    setFormTipe(mode);
    setEditingItem(null);
    setFormTanggal(new Date().toISOString().split('T')[0]);
    setFormNisn('');
    setFormNis('');
    setFormNama('');
    setFormJenisKelamin('L');
    setFormKelas('Kelas I');
    setFormTempatLahir('');
    setFormTanggalLahir('');
    setFormNamaWali('');
    setFormAlamat('');
    setFormSekolahAsal('');
    setFormNpsnSekolahAsal('');
    setFormKabupatenAsal('');
    setFormProvinsiAsal('Jawa Timur');
    setFormSekolahTujuan('');
    setFormNpsnSekolahTujuan('');
    setFormKabupatenTujuan('');
    setFormProvinsiTujuan('Jawa Timur');
    setFormNoSurat(generateNoSurat(mode));
    setFormAlasan(mode === 'MASUK' ? 'Ikut Orang Tua / Pindah Domisili' : 'Pindah Tempat Tinggal');
    setFormStatus('Selesai');
    setFormKeterangan('');
    setSelectedStudentForOut('');
    setAutoSyncMaster(true);
    setIsAddModalOpen(true);
  };

  // Handle student preselected from Master Data Siswa Table
  useEffect(() => {
    if (initialStudentForOut) {
      setAddMode('KELUAR');
      setFormTipe('KELUAR');
      setEditingItem(null);
      setFormTanggal(new Date().toISOString().split('T')[0]);
      setFormNisn(initialStudentForOut.nisn || '');
      setFormNis(initialStudentForOut.nis || '');
      setFormNama(initialStudentForOut.nama || '');
      setFormJenisKelamin(initialStudentForOut.jenisKelamin || 'L');
      setFormKelas(initialStudentForOut.kelas || 'Kelas I');
      setFormTempatLahir(initialStudentForOut.tempatLahir || '');
      setFormTanggalLahir(initialStudentForOut.tanggalLahir || '');
      setFormNamaWali(initialStudentForOut.wali || '');
      setFormAlamat(initialStudentForOut.alamat || '');
      setFormSekolahAsal('');
      setFormNpsnSekolahAsal('');
      setFormKabupatenAsal('');
      setFormProvinsiAsal('Jawa Timur');
      setFormSekolahTujuan('');
      setFormNpsnSekolahTujuan('');
      setFormKabupatenTujuan('');
      setFormProvinsiTujuan('Jawa Timur');
      setFormNoSurat(generateNoSurat('KELUAR'));
      setFormAlasan('Pindah Tempat Tinggal');
      setFormStatus('Selesai');
      setFormKeterangan('');
      setSelectedStudentForOut(initialStudentForOut.nisn || '');
      setAutoSyncMaster(true);
      setIsAddModalOpen(true);
    }
  }, [initialStudentForOut]);

  // Handle student selection for Mutasi Keluar
  const handleSelectStudentForOut = (nisnValue: string) => {
    setSelectedStudentForOut(nisnValue);
    const found = siswaList.find(s => s.nisn === nisnValue);
    if (found) {
      setFormNisn(found.nisn || '');
      setFormNis(found.nis || '');
      setFormNama(found.nama || '');
      setFormJenisKelamin(found.jenisKelamin || 'L');
      setFormKelas(found.kelas || 'Kelas I');
      setFormTempatLahir(found.tempatLahir || '');
      setFormTanggalLahir(found.tanggalLahir || '');
      setFormNamaWali(found.wali || '');
      setFormAlamat(found.alamat || '');
    }
  };

  // Save Form
  const handleSaveMutasi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNama.trim()) {
      alert('Mohon lengkapi nama siswa!');
      return;
    }

    setIsSaving(true);
    const uniqueId = editingItem ? editingItem.id : `MUT-${formTipe === 'MASUK' ? 'IN' : 'OUT'}-${Date.now().toString().slice(-6)}`;
    
    const record: MutasiSiswaType = {
      id: uniqueId,
      tipe: formTipe,
      tanggalMutasi: formTanggal,
      nisn: formNisn.trim(),
      nis: formNis.trim(),
      namaSiswa: formNama.trim(),
      jenisKelamin: formJenisKelamin,
      kelas: formKelas,
      tempatLahir: formTempatLahir.trim(),
      tanggalLahir: formTanggalLahir,
      namaWali: formNamaWali.trim(),
      alamat: formAlamat.trim(),
      sekolahAsal: formSekolahAsal.trim(),
      npsnSekolahAsal: formNpsnSekolahAsal.trim(),
      kabupatenAsal: formKabupatenAsal.trim(),
      provinsiAsal: formProvinsiAsal.trim(),
      sekolahTujuan: formSekolahTujuan.trim(),
      npsnSekolahTujuan: formNpsnSekolahTujuan.trim(),
      kabupatenTujuan: formKabupatenTujuan.trim(),
      provinsiTujuan: formProvinsiTujuan.trim(),
      noSurat: formNoSurat.trim(),
      alasan: formAlasan.trim(),
      status: formStatus,
      keterangan: formKeterangan.trim(),
      petugas: currentUserName,
      berkasLampiran: formBerkas,
      createdAt: editingItem ? editingItem.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    let updatedList: MutasiSiswaType[];
    if (editingItem) {
      updatedList = mutasiList.map(m => m.id === editingItem.id ? record : m);
    } else {
      updatedList = [record, ...mutasiList];
    }

    await saveMutasiData(updatedList);

    // Sync to Google Sheets if handler provided
    if (editingItem) {
      if (onUpdateMutasi) {
        try {
          await onUpdateMutasi(record);
        } catch (err) {
          console.warn('onUpdateMutasi error:', err);
        }
      }
    } else {
      if (onAddMutasi) {
        try {
          await onAddMutasi(record);
        } catch (err) {
          console.warn('onAddMutasi error:', err);
        }
      }
    }

    // Auto sync with Master Siswa if checked
    let syncMessage = '';
    if (autoSyncMaster && !editingItem) {
      if (formTipe === 'MASUK' && onAddSiswaToMaster) {
        const newSiswa: Siswa = {
          nisn: formNisn.trim() || `00${Date.now().toString().slice(-8)}`,
          nis: formNis.trim() || `${Date.now().toString().slice(-4)}`,
          nama: formNama.trim(),
          jenisKelamin: formJenisKelamin,
          kelas: formKelas,
          tempatLahir: formTempatLahir.trim() || '-',
          tanggalLahir: formTanggalLahir || '-',
          alamat: formAlamat.trim() || '-',
          wali: formNamaWali.trim() || '-'
        };
        try {
          await onAddSiswaToMaster(newSiswa);
          syncMessage = `Mutasi Masuk berhasil! Siswa "${formNama}" otomatis ditambahkan ke Master Data Siswa (Sheet DATA SISWA). Jumlah siswa bertambah (+1).`;
        } catch (err) {
          console.warn('Auto add to master siswa error:', err);
          syncMessage = `Catatan mutasi masuk tersimpan, namun sinkronisasi otomatis ke master siswa tertunda: ${err}`;
        }
      } else if (formTipe === 'KELUAR' && onRemoveSiswaFromMaster) {
        const foundSiswa = siswaList.find(
          s => (formNisn.trim() && s.nisn && s.nisn.trim() === formNisn.trim()) ||
               (selectedStudentForOut && s.nisn === selectedStudentForOut) ||
               (formNis.trim() && s.nis && s.nis.trim() === formNis.trim()) ||
               s.nama.trim().toLowerCase() === formNama.trim().toLowerCase()
        );
        const studentToDelete: Siswa = foundSiswa || {
          nisn: formNisn.trim(),
          nis: formNis.trim(),
          nama: formNama.trim(),
          jenisKelamin: formJenisKelamin,
          kelas: formKelas,
          tempatLahir: formTempatLahir.trim(),
          tanggalLahir: formTanggalLahir,
          alamat: formAlamat.trim(),
          wali: formNamaWali.trim()
        };

        try {
          await onRemoveSiswaFromMaster(studentToDelete);
          syncMessage = `Mutasi Keluar berhasil! Siswa "${formNama}" telah dipindahkan/dihapus dari Master Data Siswa (Sheet DATA SISWA) ke sheet MUTASI_SISWA. Jumlah siswa berkurang (-1).`;
        } catch (err) {
          console.warn('Auto remove from master siswa error:', err);
          syncMessage = `Catatan mutasi keluar tersimpan, namun penghapusan otomatis dari master siswa tertunda: ${err}`;
        }
      }
    } else {
      syncMessage = `Catatan mutasi siswa "${formNama}" tersimpan ke Google Sheets.`;
    }

    if (syncMessage) {
      setSyncFeedbackMessage(syncMessage);
      setTimeout(() => setSyncFeedbackMessage(null), 5000);
    }

    // Add Audit Log
    if (onAddAuditLog) {
      onAddAuditLog(
        editingItem ? 'UBAH' : 'TAMBAH',
        `Mutasi ${formTipe} siswa ${formNama} (${formKelas}) - No. Surat: ${formNoSurat}`
      );
    }

    setIsSaving(false);
    setIsAddModalOpen(false);
    if (onClearInitialStudentForOut) {
      onClearInitialStudentForOut();
    }
  };

  // Delete Mutation Record
  const handleDeleteMutasi = async (item: MutasiSiswaType) => {
    if (window.confirm(`Yakin ingin menghapus riwayat mutasi siswa "${item.namaSiswa}"?`)) {
      const updated = mutasiList.filter(m => m.id !== item.id);
      await saveMutasiData(updated);
      if (onDeleteMutasi) {
        try {
          await onDeleteMutasi(item);
        } catch (err) {
          console.warn('onDeleteMutasi error:', err);
        }
      }
      if (onAddAuditLog) {
        onAddAuditLog('HAPUS', `Menghapus catatan mutasi ${item.tipe} siswa ${item.namaSiswa}`);
      }
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (item: MutasiSiswaType) => {
    setEditingItem(item);
    setFormTipe(item.tipe);
    setFormTanggal(item.tanggalMutasi);
    setFormNisn(item.nisn);
    setFormNis(item.nis);
    setFormNama(item.namaSiswa);
    setFormJenisKelamin(item.jenisKelamin);
    setFormKelas(item.kelas);
    setFormTempatLahir(item.tempatLahir || '');
    setFormTanggalLahir(item.tanggalLahir || '');
    setFormNamaWali(item.namaWali || '');
    setFormAlamat(item.alamat || '');
    setFormSekolahAsal(item.sekolahAsal || '');
    setFormNpsnSekolahAsal(item.npsnSekolahAsal || '');
    setFormKabupatenAsal(item.kabupatenAsal || '');
    setFormProvinsiAsal(item.provinsiAsal || '');
    setFormSekolahTujuan(item.sekolahTujuan || '');
    setFormNpsnSekolahTujuan(item.npsnSekolahTujuan || '');
    setFormKabupatenTujuan(item.kabupatenTujuan || '');
    setFormProvinsiTujuan(item.provinsiTujuan || '');
    setFormNoSurat(item.noSurat);
    setFormAlasan(item.alasan);
    setFormStatus(item.status);
    setFormKeterangan(item.keterangan || '');
    setFormBerkas(item.berkasLampiran || []);
    setAutoSyncMaster(false);
    setIsAddModalOpen(true);
  };

  // Filtered List
  const filteredList = useMemo(() => {
    return scopedMutasiList.filter(m => {
      // Tab filter
      if (activeTab === 'masuk' && m.tipe !== 'MASUK') return false;
      if (activeTab === 'keluar' && m.tipe !== 'KELUAR') return false;

      // Class filter
      if (filterKelas !== 'Semua' && m.kelas !== filterKelas) return false;

      // Status filter
      if (filterStatus !== 'Semua' && m.status !== filterStatus) return false;

      // Year filter
      if (filterTahun !== 'Semua' && !m.tanggalMutasi.startsWith(filterTahun)) return false;

      // Search term
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchName = m.namaSiswa.toLowerCase().includes(query);
        const matchNisn = m.nisn.toLowerCase().includes(query);
        const matchNoSurat = m.noSurat.toLowerCase().includes(query);
        const matchSekolah = (m.sekolahAsal || m.sekolahTujuan || '').toLowerCase().includes(query);
        return matchName || matchNisn || matchNoSurat || matchSekolah;
      }

      return true;
    });
  }, [scopedMutasiList, activeTab, filterKelas, filterStatus, filterTahun, searchTerm]);

  // Statistics
  const stats = useMemo(() => {
    const total = scopedMutasiList.length;
    const totalMasuk = scopedMutasiList.filter(m => m.tipe === 'MASUK').length;
    const totalKeluar = scopedMutasiList.filter(m => m.tipe === 'KELUAR').length;
    const net = totalMasuk - totalKeluar;
    
    // Per class distribution
    const classCount: Record<string, { masuk: number; keluar: number }> = {};
    const classes = ['Kelas I', 'Kelas II', 'Kelas III', 'Kelas IV', 'Kelas V', 'Kelas VI'];
    classes.forEach(c => {
      classCount[c] = {
        masuk: scopedMutasiList.filter(m => m.kelas === c && m.tipe === 'MASUK').length,
        keluar: scopedMutasiList.filter(m => m.kelas === c && m.tipe === 'KELUAR').length
      };
    });

    return { total, totalMasuk, totalKeluar, net, classCount };
  }, [scopedMutasiList]);

  // Export to Excel (.xlsx)
  const handleExportExcel = () => {
    const exportData = filteredList.map((m, idx) => ({
      'No': idx + 1,
      'Jenis Mutasi': m.tipe === 'MASUK' ? 'Mutasi Masuk' : 'Mutasi Keluar',
      'Tanggal Mutasi': m.tanggalMutasi,
      'NISN': m.nisn,
      'NIS': m.nis,
      'Nama Siswa': m.namaSiswa,
      'L/P': m.jenisKelamin,
      'Kelas': m.kelas,
      'Tempat Lahir': m.tempatLahir || '-',
      'Tanggal Lahir': m.tanggalLahir || '-',
      'Nama Orang Tua / Wali': m.namaWali || '-',
      'Sekolah Asal': m.sekolahAsal || '-',
      'NPSN Sekolah Asal': m.npsnSekolahAsal || '-',
      'Sekolah Tujuan': m.sekolahTujuan || '-',
      'NPSN Sekolah Tujuan': m.npsnSekolahTujuan || '-',
      'No. Surat': m.noSurat,
      'Alasan Mutasi': m.alasan,
      'Status': m.status,
      'Petugas Pencatat': m.petugas,
      'Keterangan': m.keterangan || '-'
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Buku Mutasi Siswa');
    XLSX.writeFile(wb, `Buku_Mutasi_Siswa_SDN_Lombang_Laok_1_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // Trigger Print Document
  const handlePrintDocument = (item: MutasiSiswaType, docType: 'surat_pindah' | 'surat_diterima' | 'rekap_buku') => {
    setSelectedForPrint(item);
    setPrintDocType(docType);
    setTimeout(() => {
      window.print();
    }, 300);
  };

  return (
    <div className="space-y-6">
      {/* Sync Feedback Message */}
      {syncFeedbackMessage && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between shadow-xs animate-fade-in print:hidden">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{syncFeedbackMessage}</span>
          </div>
          <button
            onClick={() => setSyncFeedbackMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Header & Summary Stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs print:hidden">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-bold text-xs uppercase tracking-wider mb-1">
            <ArrowLeftRight className="w-4 h-4" />
            <span>Manajemen Mutasi & Administrasi Siswa</span>
          </div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">Buku Mutasi Masuk & Keluar Siswa</h2>
            {isRealtimeActive && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Realtime Sync</span>
              </span>
            )}
          </div>
          <p className="text-slate-500 text-xs mt-1">
            Pencatatan resmi siswa pindah masuk, pindah keluar, cetak Surat Keterangan Pindah resmi, dan sinkronisasi data master.
          </p>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          {semesterPeriod && onToggleSemesterScope && (
            <button
              type="button"
              onClick={onToggleSemesterScope}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                semesterScopeMode === 'active'
                  ? 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title="Klik untuk beralih antara Semester Aktif dan Semua Periode"
            >
              <Calendar className="w-4 h-4" />
              <span className="tabular-nums">
                {semesterScopeMode === 'active'
                  ? `${semesterPeriod.semester} ${semesterPeriod.tahunPelajaran} (${scopedMutasiList.length}/${mutasiList.length})`
                  : `Semua Periode (${mutasiList.length})`}
              </span>
            </button>
          )}
          {onRefreshMutasi && (
            <button
              onClick={async () => {
                setIsRefreshing(true);
                try {
                  await onRefreshMutasi();
                  setSyncFeedbackMessage('Data mutasi berhasil disinkronkan dengan Google Sheets!');
                  setTimeout(() => setSyncFeedbackMessage(null), 4000);
                } catch (e) {
                  console.warn('Sync mutasi error:', e);
                } finally {
                  setIsRefreshing(false);
                }
              }}
              disabled={isLoading || isRefreshing}
              className="flex items-center gap-1.5 px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition-all border border-indigo-200/80 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              title="Sinkronkan data dengan Google Sheets"
            >
              <RefreshCw className={`w-4 h-4 text-indigo-600 ${isLoading || isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isLoading || isRefreshing ? 'Menyinkronkan...' : 'Sinkronkan Sheets'}</span>
            </button>
          )}

          <button
            onClick={() => handleOpenAddModal('MASUK')}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            + Mutasi Masuk (Pindahan)
          </button>
          
          <button
            onClick={() => handleOpenAddModal('KELUAR')}
            className="flex items-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
          >
            <UserMinus className="w-4 h-4" />
            + Mutasi Keluar (Pindah Sekolah)
          </button>

          <button
            onClick={handleExportExcel}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all border border-slate-200 cursor-pointer"
            title="Export ke Excel"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">Export Excel</span>
          </button>
        </div>
      </div>

      {/* 2. Top Statistic Bento Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Total Riwayat Mutasi</span>
            <span className="text-2xl font-black text-slate-800 mt-1 block">{stats.total} <span className="text-xs font-medium text-slate-400">Siswa</span></span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider block">Mutasi Masuk (Inbound)</span>
            <span className="text-2xl font-black text-emerald-700 mt-1 block">+{stats.totalMasuk} <span className="text-xs font-medium text-emerald-500">Siswa</span></span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <UserPlus className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-rose-600 uppercase tracking-wider block">Mutasi Keluar (Outbound)</span>
            <span className="text-2xl font-black text-rose-700 mt-1 block">-{stats.totalKeluar} <span className="text-xs font-medium text-rose-500">Siswa</span></span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
            <UserMinus className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider block">Perubahan Bersih (Net)</span>
            <span className={`text-2xl font-black mt-1 block ${stats.net >= 0 ? 'text-indigo-700' : 'text-amber-600'}`}>
              {stats.net > 0 ? `+${stats.net}` : stats.net} <span className="text-xs font-medium text-slate-400">Siswa</span>
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
            <School className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 3. Navigation Tabs & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden print:hidden">
        <div className="flex border-b border-slate-100 px-4 bg-slate-50/50 overflow-x-auto">
          <button
            onClick={() => setActiveTab('semua')}
            className={`px-5 py-3.5 text-xs font-black uppercase tracking-tight border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'semua'
                ? 'border-indigo-600 text-indigo-600 bg-white shadow-xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            Semua Mutasi ({scopedMutasiList.length})
          </button>

          <button
            onClick={() => setActiveTab('masuk')}
            className={`px-5 py-3.5 text-xs font-black uppercase tracking-tight border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'masuk'
                ? 'border-emerald-600 text-emerald-600 bg-white shadow-xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            Mutasi Masuk ({stats.totalMasuk})
          </button>

          <button
            onClick={() => setActiveTab('keluar')}
            className={`px-5 py-3.5 text-xs font-black uppercase tracking-tight border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'keluar'
                ? 'border-rose-600 text-rose-600 bg-white shadow-xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserMinus className="w-4 h-4" />
            Mutasi Keluar ({stats.totalKeluar})
          </button>

          <button
            onClick={() => setActiveTab('statistik')}
            className={`px-5 py-3.5 text-xs font-black uppercase tracking-tight border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'statistik'
                ? 'border-blue-600 text-blue-600 bg-white shadow-xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Statistik &amp; Rekapitulasi
          </button>
        </div>

        {/* Filter Controls Bar */}
        {activeTab !== 'statistik' && (
          <div className="p-4 bg-white flex flex-col md:flex-row items-center justify-between gap-3 border-b border-slate-100">
            {/* Search Input */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari siswa, NISN, no surat, sekolah..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Dropdown Filters */}
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <select
                value={filterKelas}
                onChange={(e) => setFilterKelas(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="Semua">Semua Kelas</option>
                <option value="Kelas I">Kelas I</option>
                <option value="Kelas II">Kelas II</option>
                <option value="Kelas III">Kelas III</option>
                <option value="Kelas IV">Kelas IV</option>
                <option value="Kelas V">Kelas V</option>
                <option value="Kelas VI">Kelas VI</option>
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="Semua">Semua Status</option>
                <option value="Selesai">Selesai</option>
                <option value="Proses">Dalam Proses</option>
                <option value="Diterima">Diterima</option>
              </select>

              <select
                value={filterTahun}
                onChange={(e) => setFilterTahun(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="Semua">Semua Tahun</option>
                <option value="2026">Tahun 2026</option>
                <option value="2025">Tahun 2025</option>
                <option value="2024">Tahun 2024</option>
              </select>
            </div>
          </div>
        )}

        {/* 4. Table Records View */}
        {activeTab !== 'statistik' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-black uppercase text-slate-500 tracking-wider">
                  <th className="py-3.5 px-4 w-12 text-center">No</th>
                  <th className="py-3.5 px-4">Tipe &amp; Tanggal</th>
                  <th className="py-3.5 px-4">Siswa (NISN / NIS)</th>
                  <th className="py-3.5 px-4">Kelas</th>
                  <th className="py-3.5 px-4">Asal / Tujuan Sekolah</th>
                  <th className="py-3.5 px-4">No. Surat &amp; Alasan</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-center">Aksi &amp; Cetak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <ArrowLeftRight className="w-8 h-8 text-slate-300" />
                        <span className="font-bold">Belum ada riwayat mutasi siswa yang cocok.</span>
                        <span className="text-[11px]">
                          {semesterScopeMode === 'active' && semesterPeriod && mutasiList.length > 0
                            ? `Tidak ada data mutasi pada Semester ${semesterPeriod.semester} TP ${semesterPeriod.tahunPelajaran} (${semesterPeriod.dateRangeLabel}).`
                            : 'Klik tombol Tambah Mutasi Masuk atau Mutasi Keluar di atas.'}
                        </span>
                        {semesterScopeMode === 'active' && onToggleSemesterScope && mutasiList.length > 0 && (
                          <button
                            type="button"
                            onClick={onToggleSemesterScope}
                            className="mt-2 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Tampilkan Semua Periode ({mutasiList.length})
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredList.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            item.tipe === 'MASUK'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {item.tipe === 'MASUK' ? 'MASUK' : 'KELUAR'}
                          </span>
                          <span className="font-semibold text-slate-600">{item.tanggalMutasi}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{item.namaSiswa}</div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          NISN: {item.nisn || '-'} | NIS: {item.nis || '-'} | ({item.jenisKelamin})
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-1 bg-blue-50 text-blue-700 font-bold rounded-lg text-[11px]">
                          {item.kelas}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {item.tipe === 'MASUK' ? (
                          <div>
                            <span className="text-[10px] text-slate-400 block font-semibold">Dari:</span>
                            <span className="font-bold text-slate-800">{item.sekolahAsal || '-'}</span>
                            {item.kabupatenAsal && (
                              <span className="text-[10px] text-slate-500 block">{item.kabupatenAsal}</span>
                            )}
                          </div>
                        ) : (
                          <div>
                            <span className="text-[10px] text-slate-400 block font-semibold">Ke:</span>
                            <span className="font-bold text-slate-800">{item.sekolahTujuan || '-'}</span>
                            {item.kabupatenTujuan && (
                              <span className="text-[10px] text-slate-500 block">{item.kabupatenTujuan}</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-mono text-[11px] text-indigo-700 font-semibold">{item.noSurat || '-'}</div>
                        <div className="text-slate-600 text-[11px] truncate" title={item.alasan}>{item.alasan || '-'}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Check className="w-3 h-3" />
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Print Letter Button */}
                          <button
                            onClick={() => handlePrintDocument(item, item.tipe === 'KELUAR' ? 'surat_pindah' : 'surat_diterima')}
                            className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                            title={item.tipe === 'KELUAR' ? 'Cetak Surat Keterangan Pindah' : 'Cetak Surat Penerimaan Mutasi'}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          {/* View Detail Button */}
                          <button
                            onClick={() => setSelectedForDetail(item)}
                            className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                            title="Lihat Detail Lengkap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit Button */}
                          <button
                            onClick={() => handleOpenEdit(item)}
                            className="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors cursor-pointer"
                            title="Edit Data Mutasi"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Button */}
                          <button
                            onClick={() => handleDeleteMutasi(item)}
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                            title="Hapus Data Mutasi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. Statistics & Summary View */}
        {activeTab === 'statistik' && (
          <div className="p-6 space-y-6">
            <h3 className="font-black text-slate-800 text-sm uppercase tracking-tight">Rekapitulasi Mutasi Siswa per Tingkat Kelas</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(Object.entries(stats.classCount) as [string, { masuk: number; keluar: number }][]).map(([kls, counts]) => (
                <div key={kls} className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="font-extrabold text-slate-800 text-sm">{kls}</span>
                    <span className="text-xs font-bold text-slate-500">
                      Net: {counts.masuk - counts.keluar > 0 ? `+${counts.masuk - counts.keluar}` : counts.masuk - counts.keluar}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-white p-2.5 rounded-xl border border-emerald-100 text-emerald-800">
                      <span className="text-[10px] text-slate-400 font-bold block uppercase">Mutasi Masuk</span>
                      <span className="font-black text-lg text-emerald-700">+{counts.masuk}</span>
                    </div>
                    <div className="bg-white p-2.5 rounded-xl border border-rose-100 text-rose-800">
                      <span className="text-[10px] text-slate-400 font-bold block uppercase">Mutasi Keluar</span>
                      <span className="font-black text-lg text-rose-700">-{counts.keluar}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Print Official Book of Mutation */}
            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => {
                  if (mutasiList.length === 0) {
                    alert('Belum ada data mutasi untuk dicetak.');
                    return;
                  }
                  setSelectedForPrint(mutasiList[0]);
                  setPrintDocType('rekap_buku');
                  setTimeout(() => window.print(), 300);
                }}
                className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak Buku Mutasi Siswa Lengkap
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================
          MODAL: TAMBAH / EDIT MUTASI SISWA
          ======================================================== */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-100 my-8 space-y-5">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold ${
                  formTipe === 'MASUK' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                }`}>
                  {formTipe === 'MASUK' ? <UserPlus className="w-5 h-5" /> : <UserMinus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-black text-slate-800 text-base">
                    {editingItem ? 'Edit Data Mutasi Siswa' : formTipe === 'MASUK' ? 'Catat Mutasi Masuk (Siswa Pindahan)' : 'Catat Mutasi Keluar (Pindah Sekolah)'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {formTipe === 'MASUK' ? 'Pendaftaran siswa baru pindahan dari sekolah lain.' : 'Pencatatan siswa yang pindah ke sekolah lain / keluar.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMutasi} className="space-y-4">
              {/* Type Switcher (Only if adding new) */}
              {!editingItem && (
                <div className="grid grid-cols-2 gap-2 bg-slate-50 p-1.5 rounded-2xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setFormTipe('MASUK');
                      setFormNoSurat(generateNoSurat('MASUK'));
                    }}
                    className={`py-2 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      formTipe === 'MASUK'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserPlus className="w-4 h-4" />
                    Mutasi Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormTipe('KELUAR');
                      setFormNoSurat(generateNoSurat('KELUAR'));
                    }}
                    className={`py-2 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      formTipe === 'KELUAR'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserMinus className="w-4 h-4" />
                    Mutasi Keluar
                  </button>
                </div>
              )}

              {/* Special Selector for Mutasi Keluar: Pick existing active student */}
              {formTipe === 'KELUAR' && !editingItem && (
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-1.5">
                  <label className="block text-xs font-bold text-amber-900">
                    Pilih Siswa Aktif yang Akan Pindah Keluar:
                  </label>
                  <select
                    value={selectedStudentForOut}
                    onChange={(e) => handleSelectStudentForOut(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  >
                    <option value="">-- Pilih dari Master Siswa ({siswaList.length} siswa) --</option>
                    {[...siswaList]
                      .sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' }))
                      .map((s) => (
                        <option key={s.nisn} value={s.nisn}>
                          {s.nama} ({s.kelas}) - NISN: {s.nisn}
                        </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Basic Student Information */}
              <div className="space-y-3">
                <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider block">Identitas Siswa</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-bold text-slate-700">Nama Lengkap Siswa *</label>
                    <input
                      type="text"
                      required
                      placeholder="Masukkan nama lengkap"
                      value={formNama}
                      onChange={(e) => setFormNama(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Jenis Kelamin</label>
                    <select
                      value={formJenisKelamin}
                      onChange={(e) => setFormJenisKelamin(e.target.value as 'L' | 'P')}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                    >
                      <option value="L">Laki-laki (L)</option>
                      <option value="P">Perempuan (P)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">NISN (10 Digit)</label>
                    <input
                      type="text"
                      placeholder="Contoh: 0139827411"
                      value={formNisn}
                      onChange={(e) => setFormNisn(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">NIS Lokal</label>
                    <input
                      type="text"
                      placeholder="Contoh: 2145"
                      value={formNis}
                      onChange={(e) => setFormNis(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Tingkat Kelas</label>
                    <select
                      value={formKelas}
                      onChange={(e) => setFormKelas(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                    >
                      <option value="Kelas I">Kelas I</option>
                      <option value="Kelas II">Kelas II</option>
                      <option value="Kelas III">Kelas III</option>
                      <option value="Kelas IV">Kelas IV</option>
                      <option value="Kelas V">Kelas V</option>
                      <option value="Kelas VI">Kelas VI</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Tempat Lahir</label>
                    <input
                      type="text"
                      placeholder="Kota / Kabupaten Lahir"
                      value={formTempatLahir}
                      onChange={(e) => setFormTempatLahir(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Tanggal Lahir</label>
                    <input
                      type="date"
                      value={formTanggalLahir}
                      onChange={(e) => setFormTanggalLahir(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Nama Orang Tua / Wali</label>
                    <input
                      type="text"
                      placeholder="Nama Ayah/Ibu/Wali"
                      value={formNamaWali}
                      onChange={(e) => setFormNamaWali(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Alamat Tempat Tinggal</label>
                    <input
                      type="text"
                      placeholder="Dusun / Desa / Kecamatan"
                      value={formAlamat}
                      onChange={(e) => setFormAlamat(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Transfer Details (Asal / Tujuan Sekolah) */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider block">
                  {formTipe === 'MASUK' ? 'Keterangan Sekolah Asal' : 'Keterangan Sekolah Tujuan'}
                </span>

                {formTipe === 'MASUK' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] font-bold text-slate-700">Nama Sekolah Asal *</label>
                      <input
                        type="text"
                        required
                        placeholder="Contoh: SDN Blega 1 / MI Al-Hidayah"
                        value={formSekolahAsal}
                        onChange={(e) => setFormSekolahAsal(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">NPSN Sekolah Asal</label>
                      <input
                        type="text"
                        placeholder="Contoh: 20531234"
                        value={formNpsnSekolahAsal}
                        onChange={(e) => setFormNpsnSekolahAsal(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">Kabupaten / Kota Asal</label>
                      <input
                        type="text"
                        placeholder="Contoh: Kab. Bangkalan"
                        value={formKabupatenAsal}
                        onChange={(e) => setFormKabupatenAsal(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] font-bold text-slate-700">Nama Sekolah Tujuan *</label>
                      <input
                        type="text"
                        required
                        placeholder="Contoh: SDN Kramat 2 / SMPN 1 Blega"
                        value={formSekolahTujuan}
                        onChange={(e) => setFormSekolahTujuan(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">NPSN Sekolah Tujuan</label>
                      <input
                        type="text"
                        placeholder="Contoh: 20531890"
                        value={formNpsnSekolahTujuan}
                        onChange={(e) => setFormNpsnSekolahTujuan(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700">Kabupaten / Kota Tujuan</label>
                      <input
                        type="text"
                        placeholder="Contoh: Kota Surabaya"
                        value={formKabupatenTujuan}
                        onChange={(e) => setFormKabupatenTujuan(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Legal & Administrative Info */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider block">Legalitas &amp; Administrasi</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Nomor Surat Resmi *</label>
                    <input
                      type="text"
                      required
                      value={formNoSurat}
                      onChange={(e) => setFormNoSurat(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Tanggal Mutasi *</label>
                    <input
                      type="date"
                      required
                      value={formTanggal}
                      onChange={(e) => setFormTanggal(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Alasan Kepindahan</label>
                  <input
                    type="text"
                    placeholder="Contoh: Mengikuti Orang Tua Pindah Tempat Tinggal"
                    value={formAlasan}
                    onChange={(e) => setFormAlasan(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700">Catatan / Keterangan Tambahan</label>
                  <textarea
                    rows={2}
                    placeholder="Catatan tambahan berkas atau persetujuan..."
                    value={formKeterangan}
                    onChange={(e) => setFormKeterangan(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none resize-none"
                  />
                </div>
              </div>

              {/* Master Sync Checkbox */}
              {!editingItem && (
                <div className={`p-3.5 rounded-2xl border flex items-start gap-3 transition-all ${
                  formTipe === 'MASUK'
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                    : 'bg-rose-50/80 border-rose-200 text-rose-950'
                }`}>
                  <input
                    type="checkbox"
                    id="autoSyncMaster"
                    checked={autoSyncMaster}
                    onChange={(e) => setAutoSyncMaster(e.target.checked)}
                    className={`mt-0.5 rounded focus:ring-2 cursor-pointer w-4 h-4 ${
                      formTipe === 'MASUK' ? 'text-emerald-600 focus:ring-emerald-500' : 'text-rose-600 focus:ring-rose-500'
                    }`}
                  />
                  <label htmlFor="autoSyncMaster" className="text-xs cursor-pointer leading-relaxed">
                    {formTipe === 'MASUK' ? (
                      <div>
                        <strong className="text-emerald-900 block font-bold">Sinkronisasi Otomatis ke Sheet "DATA SISWA" (+1 Siswa)</strong>
                        <span className="text-emerald-800/90 text-[11px] block mt-0.5">
                          Siswa baru ini akan langsung ditambahkan ke <strong>Buku Induk / Sheet DATA SISWA</strong> sehingga total jumlah siswa aktif bertambah.
                        </span>
                      </div>
                    ) : (
                      <div>
                        <strong className="text-rose-900 block font-bold">Sinkronisasi Otomatis ke Sheet "DATA SISWA" (-1 Siswa)</strong>
                        <span className="text-rose-800/90 text-[11px] block mt-0.5">
                          Siswa ini akan dihapus/dipindahkan dari <strong>Sheet DATA SISWA</strong> ke <strong>Sheet MUTASI_SISWA</strong> sehingga total data siswa aktif berkurang.
                        </span>
                      </div>
                    )}
                  </label>
                </div>
              )}

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  className={`px-5 py-2.5 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer ${
                    formTipe === 'MASUK'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {editingItem ? 'Simpan Perubahan' : formTipe === 'MASUK' ? 'Simpan Mutasi Masuk' : 'Simpan Mutasi Keluar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: DETAIL LENGKAP SISWA MUTASI
          ======================================================== */}
      {selectedForDetail && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  selectedForDetail.tipe === 'MASUK' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  Mutasi {selectedForDetail.tipe}
                </span>
                <h3 className="font-black text-slate-800 text-sm">Rincian Lengkap Data Mutasi</h3>
              </div>
              <button
                onClick={() => setSelectedForDetail(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100 space-y-1">
                <span className="font-extrabold text-slate-900 text-base block">{selectedForDetail.namaSiswa}</span>
                <span className="text-slate-500 font-mono block">NISN: {selectedForDetail.nisn || '-'} | NIS: {selectedForDetail.nis || '-'}</span>
                <span className="text-slate-600 block">Kelas: <strong>{selectedForDetail.kelas}</strong> | Jenis Kelamin: <strong>{selectedForDetail.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</strong></span>
                <span className="text-slate-600 block">TTL: {selectedForDetail.tempatLahir || '-'}, {selectedForDetail.tanggalLahir || '-'}</span>
                <span className="text-slate-600 block">Orang Tua / Wali: {selectedForDetail.namaWali || '-'}</span>
                <span className="text-slate-600 block">Alamat: {selectedForDetail.alamat || '-'}</span>
              </div>

              <div className="bg-indigo-50/40 p-3.5 rounded-2xl border border-indigo-100/60 space-y-1.5">
                <span className="font-bold text-indigo-900 text-xs block">Administrasi &amp; Surat Mutasi</span>
                <div className="grid grid-cols-2 gap-2 text-slate-700">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Nomor Surat:</span>
                    <span className="font-mono font-bold text-slate-900">{selectedForDetail.noSurat}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Tanggal Mutasi:</span>
                    <span className="font-semibold">{selectedForDetail.tanggalMutasi}</span>
                  </div>
                </div>

                {selectedForDetail.tipe === 'MASUK' ? (
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Sekolah Asal:</span>
                    <span className="font-bold text-slate-800">{selectedForDetail.sekolahAsal || '-'} ({selectedForDetail.npsnSekolahAsal || 'NPSN -'})</span>
                    <span className="text-slate-500 block text-[11px]">{selectedForDetail.kabupatenAsal || ''} {selectedForDetail.provinsiAsal || ''}</span>
                  </div>
                ) : (
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Sekolah Tujuan:</span>
                    <span className="font-bold text-slate-800">{selectedForDetail.sekolahTujuan || '-'} ({selectedForDetail.npsnSekolahTujuan || 'NPSN -'})</span>
                    <span className="text-slate-500 block text-[11px]">{selectedForDetail.kabupatenTujuan || ''} {selectedForDetail.provinsiTujuan || ''}</span>
                  </div>
                )}

                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold">Alasan Kepindahan:</span>
                  <span className="text-slate-800 font-medium">{selectedForDetail.alasan}</span>
                </div>

                {selectedForDetail.keterangan && (
                  <div>
                    <span className="text-[10px] text-slate-400 block font-semibold">Keterangan:</span>
                    <span className="text-slate-600">{selectedForDetail.keterangan}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                onClick={() => {
                  setSelectedForDetail(null);
                  handlePrintDocument(selectedForDetail, selectedForDetail.tipe === 'KELUAR' ? 'surat_pindah' : 'surat_diterima');
                }}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak Surat Resmi
              </button>

              <button
                onClick={() => setSelectedForDetail(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          PRINT TEMPLATES (Surat Pindah / Surat Diterima / Buku Mutasi)
          ======================================================== */}
      {selectedForPrint && (
        <div className="hidden print:block print:w-full print:m-0 print:p-6 bg-white text-black leading-normal font-serif">
          {/* A. SURAT KETERANGAN PINDAH SEKOLAH (MUTASI KELUAR) */}
          {printDocType === 'surat_pindah' && (
            <div className="max-w-3xl mx-auto space-y-5 text-sm">
              {/* Kop Surat Resmi */}
              <div className="border-b-4 border-double border-black pb-3 text-center">
                <h4 className="text-base font-bold uppercase tracking-wider">PEMERINTAH KABUPATEN BANGKALAN</h4>
                <h3 className="text-lg font-black uppercase tracking-wider">DINAS PENDIDIKAN</h3>
                <h2 className="text-xl font-black uppercase tracking-wider">UPTD SDN LOMBANG LAOK I</h2>
                <p className="text-xs italic mt-0.5">
                  NPSN: 20530923 | Alamat: Desa Lombang Laok, Kec. Blega, Kab. Bangkalan, Jawa Timur 69174
                </p>
              </div>

              {/* Judul Surat */}
              <div className="text-center space-y-1 my-4">
                <h3 className="text-base font-black uppercase underline tracking-wider">SURAT KETERANGAN PINDAH SEKOLAH</h3>
                <p className="font-mono text-xs font-bold">Nomor: {selectedForPrint.noSurat}</p>
              </div>

              <p className="leading-relaxed">
                Yang bertanda tangan di bawah ini Kepala UPTD SDN Lombang Laok I, Kecamatan Blega, Kabupaten Bangkalan, menerangkan bahwa:
              </p>

              {/* Data Siswa */}
              <table className="w-full my-3 border-collapse text-xs ml-4">
                <tbody>
                  <tr>
                    <td className="py-1 w-48 font-semibold">1. Nama Lengkap Siswa</td>
                    <td className="py-1 w-4">:</td>
                    <td className="py-1 font-bold uppercase">{selectedForPrint.namaSiswa}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">2. Nomor Induk Siswa Nasional (NISN)</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-mono font-bold">{selectedForPrint.nisn || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">3. Nomor Induk Siswa (NIS)</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-mono">{selectedForPrint.nis || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">4. Jenis Kelamin</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{selectedForPrint.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">5. Tempat, Tanggal Lahir</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{selectedForPrint.tempatLahir || 'Bangkalan'}, {selectedForPrint.tanggalLahir || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">6. Duduk di Kelas Saat Pindah</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-bold">{selectedForPrint.kelas}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">7. Nama Orang Tua / Wali</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{selectedForPrint.namaWali || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">8. Alamat Asal</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{selectedForPrint.alamat || 'Desa Lombang Laok, Blega'}</td>
                  </tr>
                </tbody>
              </table>

              <p className="leading-relaxed">
                Sesuai dengan surat permohonan pindah sekolah dari orang tua/wali murid tertanggal <strong>{selectedForPrint.tanggalMutasi}</strong>, yang bersangkutan dinyatakan <strong>PINDAH KELUAR</strong> dari UPTD SDN Lombang Laok I ke:
              </p>

              <table className="w-full my-2 border-collapse text-xs ml-4">
                <tbody>
                  <tr>
                    <td className="py-1 w-48 font-semibold">Nama Sekolah Tujuan</td>
                    <td className="py-1 w-4">:</td>
                    <td className="py-1 font-bold uppercase">{selectedForPrint.sekolahTujuan || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">NPSN Sekolah Tujuan</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-mono">{selectedForPrint.npsnSekolahTujuan || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Kabupaten / Kota Tujuan</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{selectedForPrint.kabupatenTujuan || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Alasan Pindah</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-semibold">{selectedForPrint.alasan}</td>
                  </tr>
                </tbody>
              </table>

              <p className="leading-relaxed">
                Bersama ini kami lampirkan Buku Laporan Pendidikan (Rapor) siswa yang bersangkutan. Surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya.
              </p>

              {/* Tanda Tangan */}
              <div className="pt-8 grid grid-cols-2 text-center text-xs">
                <div>
                  <p>Mengetahui,</p>
                  <p>Orang Tua / Wali Siswa</p>
                  <div className="h-20"></div>
                  <p className="font-bold underline">({selectedForPrint.namaWali || '....................................'})</p>
                </div>

                <div>
                  <p>Bangkalan, {selectedForPrint.tanggalMutasi}</p>
                  <p>Kepala UPTD SDN Lombang Laok I</p>
                  <div className="h-20"></div>
                  <p className="font-black underline uppercase">Drs. H. Mulyadi / Kepala Sekolah</p>
                  <p className="font-mono">NIP. 196805121993031005</p>
                </div>
              </div>
            </div>
          )}

          {/* B. SURAT KETERANGAN PENERIMAAN MUTASI MASUK */}
          {printDocType === 'surat_diterima' && (
            <div className="max-w-3xl mx-auto space-y-5 text-sm">
              <div className="border-b-4 border-double border-black pb-3 text-center">
                <h4 className="text-base font-bold uppercase tracking-wider">PEMERINTAH KABUPATEN BANGKALAN</h4>
                <h3 className="text-lg font-black uppercase tracking-wider">DINAS PENDIDIKAN</h3>
                <h2 className="text-xl font-black uppercase tracking-wider">UPTD SDN LOMBANG LAOK I</h2>
                <p className="text-xs italic mt-0.5">
                  NPSN: 20530923 | Alamat: Desa Lombang Laok, Kec. Blega, Kab. Bangkalan, Jawa Timur 69174
                </p>
              </div>

              <div className="text-center space-y-1 my-4">
                <h3 className="text-base font-black uppercase underline tracking-wider">SURAT KETERANGAN PENERIMAAN SISWA PINDAHAN</h3>
                <p className="font-mono text-xs font-bold">Nomor: {selectedForPrint.noSurat}</p>
              </div>

              <p className="leading-relaxed">
                Kepala UPTD SDN Lombang Laok I, Kecamatan Blega, Kabupaten Bangkalan, menerangkan bahwa:
              </p>

              <table className="w-full my-3 border-collapse text-xs ml-4">
                <tbody>
                  <tr>
                    <td className="py-1 w-48 font-semibold">Nama Lengkap Siswa</td>
                    <td className="py-1 w-4">:</td>
                    <td className="py-1 font-bold uppercase">{selectedForPrint.namaSiswa}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">NISN / NIS</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-mono">{selectedForPrint.nisn || '-'} / {selectedForPrint.nis || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Jenis Kelamin</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{selectedForPrint.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Sekolah Asal</td>
                    <td className="py-1">:</td>
                    <td className="py-1 font-bold uppercase">{selectedForPrint.sekolahAsal || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-semibold">Kabupaten / Kota Asal</td>
                    <td className="py-1">:</td>
                    <td className="py-1">{selectedForPrint.kabupatenAsal || '-'}</td>
                  </tr>
                </tbody>
              </table>

              <p className="leading-relaxed">
                Dinyatakan <strong>DITERIMA</strong> sebagai siswa pindahan di <strong>UPTD SDN Lombang Laok I</strong> dan ditempatkan pada <strong>{selectedForPrint.kelas}</strong> terhitung mulai tanggal <strong>{selectedForPrint.tanggalMutasi}</strong>.
              </p>

              <p className="leading-relaxed">
                Demikian surat keterangan penerimaan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.
              </p>

              <div className="pt-8 grid grid-cols-2 text-center text-xs">
                <div></div>
                <div>
                  <p>Bangkalan, {selectedForPrint.tanggalMutasi}</p>
                  <p>Kepala UPTD SDN Lombang Laok I</p>
                  <div className="h-20"></div>
                  <p className="font-black underline uppercase">Drs. H. Mulyadi / Kepala Sekolah</p>
                  <p className="font-mono">NIP. 196805121993031005</p>
                </div>
              </div>
            </div>
          )}

          {/* C. REKAPITULASI BUKU MUTASI SISWA (ARSIP SEKOLAH) */}
          {printDocType === 'rekap_buku' && (
            <div className="w-full space-y-4 text-xs">
              <div className="text-center border-b-2 border-black pb-2">
                <h3 className="text-base font-black uppercase">BUKU CATATAN MUTASI SISWA</h3>
                <h4 className="text-sm font-bold uppercase">UPTD SDN LOMBANG LAOK I - KECAMATAN BLEGA</h4>
              </div>

              <table className="w-full border-collapse border border-black text-[10px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-black p-1.5 text-center">No</th>
                    <th className="border border-black p-1.5 text-center">Tgl Mutasi</th>
                    <th className="border border-black p-1.5 text-center">Tipe</th>
                    <th className="border border-black p-1.5">Nama Siswa</th>
                    <th className="border border-black p-1.5 text-center">L/P</th>
                    <th className="border border-black p-1.5 text-center">NISN</th>
                    <th className="border border-black p-1.5 text-center">Kelas</th>
                    <th className="border border-black p-1.5">Sekolah Asal / Tujuan</th>
                    <th className="border border-black p-1.5">No. Surat</th>
                    <th className="border border-black p-1.5">Alasan</th>
                  </tr>
                </thead>
                <tbody>
                  {mutasiList.map((m, i) => (
                    <tr key={m.id}>
                      <td className="border border-black p-1 text-center font-bold">{i + 1}</td>
                      <td className="border border-black p-1 text-center">{m.tanggalMutasi}</td>
                      <td className="border border-black p-1 text-center font-bold">{m.tipe}</td>
                      <td className="border border-black p-1 font-bold">{m.namaSiswa}</td>
                      <td className="border border-black p-1 text-center">{m.jenisKelamin}</td>
                      <td className="border border-black p-1 text-center font-mono">{m.nisn}</td>
                      <td className="border border-black p-1 text-center">{m.kelas}</td>
                      <td className="border border-black p-1">{m.tipe === 'MASUK' ? m.sekolahAsal : m.sekolahTujuan}</td>
                      <td className="border border-black p-1 font-mono">{m.noSurat}</td>
                      <td className="border border-black p-1">{m.alasan}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="pt-6 grid grid-cols-2 text-center text-xs">
                <div></div>
                <div>
                  <p>Bangkalan, {new Date().toISOString().split('T')[0]}</p>
                  <p>Kepala Sekolah,</p>
                  <div className="h-16"></div>
                  <p className="font-bold underline uppercase">Drs. H. Mulyadi</p>
                  <p className="font-mono">NIP. 196805121993031005</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
