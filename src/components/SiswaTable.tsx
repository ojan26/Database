import React, { useState, useMemo } from 'react';
import { Siswa, DAPODIK_FIELDS_META, DAPODIK_SISWA_HEADERS, DapodikFieldMeta } from '../types';
import { buildSiswaRow } from '../utils/excelData';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  BookOpen,
  FileSpreadsheet,
  Printer,
  ChevronLeft,
  ChevronRight,
  User,
  GraduationCap,
  Filter,
  CheckCircle,
  AlertCircle,
  Eye,
  Copy,
  Check,
  ArrowRightLeft,
  Upload,
  MapPin,
  Users,
  Heart,
  School,
  CreditCard,
  Scale,
  Activity,
  Phone,
  Sparkles,
  Home,
  Layers,
  X,
  ArrowUpDown,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import ImportSiswaModal from './ImportSiswaModal';

// Helper to convert index to Excel/Google Sheets column letter
function getColumnLetter(colIndex: number): string {
  let temp = colIndex;
  let letter = '';
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

interface SiswaTableProps {
  siswa: Siswa[];
  onAdd: (s: Siswa) => Promise<void>;
  onUpdate: (s: Siswa) => Promise<void>;
  onDelete: (s: Siswa) => Promise<void>;
  onBatchImport?: (importedStudents: Siswa[], mode: 'skip' | 'update') => Promise<void>;
  onMutasiKeluar?: (s: Siswa) => void;
  isLoading: boolean;
  currentUserRole?: string;
  accessToken?: string | null;
  isRealtimeActive?: boolean;
}

export default function SiswaTable({
  siswa,
  onAdd,
  onUpdate,
  onDelete,
  onBatchImport,
  onMutasiKeluar,
  isLoading,
  currentUserRole,
  accessToken,
  isRealtimeActive = true,
}: SiswaTableProps) {
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedKelas, setSelectedKelas] = useState('Semua');
  const [selectedGender, setSelectedGender] = useState('Semua');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Smart Sync & Dynamic Loader states
  const [loadedRawRows, setLoadedRawRows] = useState<Record<number, string[]>>({});
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Siswa | null>(null);

  // Details (B-AQ) Modal State
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [selectedDetailStudent, setSelectedDetailStudent] = useState<Siswa | null>(null);
  const [detailsSearchTerm, setDetailsSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'filled' | 'empty'>('all');
  const [detailsViewMode, setDetailsViewMode] = useState<'list' | 'grid'>('list');
  const [copied, setCopied] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Form Fields
  const [nisn, setNisn] = useState('');
  const [nis, setNis] = useState('');
  const [nama, setNama] = useState('');
  const [jenisKelamin, setJenisKelamin] = useState<'L' | 'P'>('L');
  const [kelas, setKelas] = useState('');
  const [tempatLahir, setTempatLahir] = useState('');
  const [tanggalLahir, setTanggalLahir] = useState('');
  const [alamat, setAlamat] = useState('');
  const [wali, setWali] = useState('');

  // Full 66-Field Dapodik Form State
  const [formActiveTab, setFormActiveTab] = useState<'identitas' | 'alamat' | 'kontak' | 'ayah' | 'ibu' | 'wali' | 'akademik' | 'bantuan' | 'periodik'>('identitas');
  const [formData, setFormData] = useState<Record<string, string>>({});
  const updateFormField = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const [formError, setFormError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rowSyncStates, setRowSyncStates] = useState<Record<string, 'saving' | 'saved' | 'deleting'>>({});
  const [studentToDelete, setStudentToDelete] = useState<Siswa | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // List of all unique classes for filtering
  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    siswa.forEach((s) => {
      if (s.kelas && s.kelas !== 'Belum Ditentukan') set.add(s.kelas);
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

      // For unranked items
      return 999;
    };

    const sortedClasses = Array.from(set).sort((a, b) => {
      const rankA = getClassRank(a);
      const rankB = getClassRank(b);
      if (rankA !== rankB) {
        return rankA - rankB;
      }
      return a.localeCompare(b, 'id');
    });

    return ['Semua', ...sortedClasses];
  }, [siswa]);

  // Counts per class (total, male, female) for quick-switch tabs
  const classStats = useMemo(() => {
    const stats: Record<string, { total: number; l: number; p: number }> = {
      Semua: { total: siswa.length, l: 0, p: 0 },
    };

    uniqueClasses.forEach((cls) => {
      if (cls !== 'Semua') {
        stats[cls] = { total: 0, l: 0, p: 0 };
      }
    });

    siswa.forEach((s) => {
      const isL = s.jenisKelamin === 'L';
      const isP = s.jenisKelamin === 'P';

      if (isL) stats.Semua.l += 1;
      if (isP) stats.Semua.p += 1;

      const cls = s.kelas?.trim();
      if (cls && stats[cls]) {
        stats[cls].total += 1;
        if (isL) stats[cls].l += 1;
        if (isP) stats[cls].p += 1;
      }
    });

    return stats;
  }, [siswa, uniqueClasses]);

  // Filtering & Alphabetical Sorting Logic (Urut Abjad)
  const filteredStudents = useMemo(() => {
    return siswa
      .filter((s) => {
        const matchSearch =
          (s.nama || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
          (s.nisn || '').includes(searchTerm) ||
          (s.nis || '').includes(searchTerm) ||
          (s.kelas || '').toLowerCase().includes(searchTerm.toLowerCase());

        const matchKelas = selectedKelas === 'Semua' || s.kelas === selectedKelas;
        const matchGender = selectedGender === 'Semua' || s.jenisKelamin === selectedGender;

        return matchSearch && matchKelas && matchGender;
      })
      .sort((a, b) => {
        const nameA = (a.nama || '').trim();
        const nameB = (b.nama || '').trim();
        const cmp = nameA.localeCompare(nameB, 'id', { sensitivity: 'base', numeric: true });
        return sortOrder === 'asc' ? cmp : -cmp;
      });
  }, [siswa, searchTerm, selectedKelas, selectedGender, sortOrder]);

  // Pagination Logic
  const paginatedStudents = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredStudents.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredStudents, currentPage]);

  const totalPages = Math.ceil(filteredStudents.length / itemsPerPage);

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingStudent(null);
    setFormActiveTab('identitas');
    const defaultKelas = uniqueClasses.find((c) => c !== 'Semua') || '1';
    const initial: Record<string, string> = {
      no: String(siswa.length + 1),
      nama: '',
      nipd: '',
      nis: '',
      jenisKelamin: 'L',
      nisn: '',
      tempatLahir: '',
      tanggalLahir: '',
      nik: '',
      agama: 'Islam',
      alamat: '',
      rt: '',
      rw: '',
      dusun: '',
      kelurahan: '',
      kecamatan: '',
      kodePos: '',
      jenisTinggal: 'Bersama orang tua',
      alatTransportasi: 'Jalan kaki',
      telepon: '',
      hp: '',
      email: '',
      skhun: '',
      penerimaKps: 'Tidak',
      noKps: '',
      namaAyah: '',
      tahunLahirAyah: '',
      pendidikanAyah: '',
      pekerjaanAyah: '',
      penghasilanAyah: '',
      nikAyah: '',
      namaIbu: '',
      tahunLahirIbu: '',
      pendidikanIbu: '',
      pekerjaanIbu: '',
      penghasilanIbu: '',
      nikIbu: '',
      namaWali: '',
      wali: '',
      tahunLahirWali: '',
      pendidikanWali: '',
      pekerjaanWali: '',
      penghasilanWali: '',
      nikWali: '',
      kelas: defaultKelas,
      rombelSaatIni: defaultKelas,
      noPesertaUn: '',
      noSeriIjazah: '',
      penerimaKip: 'Tidak',
      nomorKip: '',
      namaDiKip: '',
      nomorKks: '',
      noRegistrasiAktaLahir: '',
      bank: '',
      nomorRekeningBank: '',
      rekeningAtasNama: '',
      layakPip: 'Tidak',
      alasanLayakPip: '',
      kebutuhanKhusus: 'Tidak ada',
      sekolahAsal: '',
      anakKe: '1',
      lintang: '',
      bujur: '',
      noKk: '',
      beratBadan: '',
      tinggiBadan: '',
      lingkarKepala: '',
      jmlSaudaraKandung: '0',
      jarakRumahKm: '',
    };
    setFormData(initial);
    setNisn('');
    setNis('');
    setNama('');
    setJenisKelamin('L');
    setKelas(defaultKelas);
    setTempatLahir('');
    setTanggalLahir('');
    setAlamat('');
    setWali('');
    setFormError(null);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (s: Siswa) => {
    setEditingStudent(s);
    setFormActiveTab('identitas');
    const initial: Record<string, string> = {};
    const rawRow = loadedRawRows[s.rowNumber || 0] || s.rawRow || [];
    DAPODIK_FIELDS_META.forEach((meta) => {
      const studentVal = (s as any)[meta.propName];
      const rawVal = rawRow[meta.index];
      const val = studentVal !== undefined && studentVal !== '' ? String(studentVal) : (rawVal !== undefined ? String(rawVal) : '');
      initial[meta.propName] = val;
    });

    // Ensure core fields
    initial.nisn = s.nisn;
    initial.nama = s.nama;
    initial.nipd = s.nipd || s.nis || '';
    initial.nis = s.nis || s.nipd || '';
    initial.jenisKelamin = s.jenisKelamin || 'L';
    initial.kelas = s.rombelSaatIni || s.kelas || '1';
    initial.rombelSaatIni = s.rombelSaatIni || s.kelas || '1';
    initial.tempatLahir = s.tempatLahir || '';
    initial.tanggalLahir = s.tanggalLahir || '';
    initial.alamat = s.alamat || '';
    initial.wali = s.wali || s.namaWali || '';

    setFormData(initial);
    setNisn(s.nisn);
    setNis(initial.nis);
    setNama(s.nama);
    setJenisKelamin(s.jenisKelamin);
    setKelas(initial.kelas);
    setTempatLahir(s.tempatLahir);
    setTanggalLahir(s.tanggalLahir);
    setAlamat(s.alamat);
    setWali(initial.wali);
    setFormError(null);
    setIsModalOpen(true);
  };

  // Open Details Modal for Columns B-AQ (and beyond, BN)
  const handleOpenDetails = (s: Siswa) => {
    setSelectedDetailStudent(s);
    setDetailsSearchTerm('');
    setFilterStatus('all');
    setDetailsViewMode('list');
    setIsDetailsOpen(true);

    // If we already have the fully-loaded details (length >= 66), no need to fetch again
    const alreadyLoaded = loadedRawRows[s.rowNumber || 0] || s.rawRow;
    if (alreadyLoaded && alreadyLoaded.length >= 66) {
      setIsFetchingDetails(false);
      setDetailsError(null);
      return;
    }

    // Generate complete 66-column Dapodik details directly from student record
    const fullRow = buildSiswaRow(s);
    setLoadedRawRows((prev) => ({ ...prev, [s.rowNumber || 0]: fullRow }));
    setIsFetchingDetails(false);
    setDetailsError(null);
  };

  // Process details fields based on standard 61 Dapodik columns from DAPODIK_FIELDS_META
  const detailFields = useMemo(() => {
    if (!selectedDetailStudent) return [];
    const headers = selectedDetailStudent.headers || [];
    const rawRow = loadedRawRows[selectedDetailStudent.rowNumber || 0] || selectedDetailStudent.rawRow || [];
    
    // Map all 61 Dapodik fields
    const fields = DAPODIK_FIELDS_META.map((meta) => {
      const studentVal = (selectedDetailStudent as any)[meta.propName];
      const rawVal = rawRow[meta.index];
      const val = studentVal !== undefined && studentVal !== '' ? String(studentVal) : (rawVal !== undefined ? String(rawVal) : '');
      const dynamicHeader = headers[meta.index] && headers[meta.index].trim() !== '' ? headers[meta.index].trim() : meta.header;

      return {
        colIndex: meta.index,
        colLetter: meta.colLetter,
        header: dynamicHeader,
        category: meta.category,
        categoryTitle: meta.categoryTitle,
        propName: meta.propName,
        value: val,
      };
    });

    // If there are additional columns in raw spreadsheet row (beyond column index 60)
    if (rawRow.length > 61) {
      for (let c = 61; c < rawRow.length; c++) {
        const colLetter = getColumnLetter(c);
        const rawHeader = headers[c] || `Kolom ${colLetter}`;
        fields.push({
          colIndex: c,
          colLetter,
          header: rawHeader,
          category: 'akademik' as any,
          categoryTitle: 'Kolom Tambahan',
          propName: `col_${c}` as any,
          value: rawRow[c] || '',
        });
      }
    }

    return fields;
  }, [selectedDetailStudent, loadedRawRows]);

  // Statistics for completeness
  const detailsStats = useMemo(() => {
    if (detailFields.length === 0) return { filled: 0, empty: 0, total: 0, percentage: 0 };
    const filled = detailFields.filter(f => f.value.trim() !== '').length;
    const total = detailFields.length;
    const empty = total - filled;
    const percentage = Math.round((filled / total) * 100);
    return { filled, empty, total, percentage };
  }, [detailFields]);

  // Filter details fields by search & filled status
  const filteredDetailFields = useMemo(() => {
    return detailFields.filter((f) => {
      const matchesSearch =
        f.header.toLowerCase().includes(detailsSearchTerm.toLowerCase()) ||
        f.value.toLowerCase().includes(detailsSearchTerm.toLowerCase()) ||
        f.colLetter.toLowerCase().includes(detailsSearchTerm.toLowerCase());
        
      const isFieldFilled = f.value.trim() !== '';
      const matchesFilled = 
        filterStatus === 'all' || 
        (filterStatus === 'filled' && isFieldFilled) || 
        (filterStatus === 'empty' && !isFieldFilled);
      
      return matchesSearch && matchesFilled;
    });
  }, [detailFields, detailsSearchTerm, filterStatus]);

  // Helper to dynamically match a field by header keywords
  const getFieldValue = (keywords: string[], fallbackVal: string = ''): { value: string; colLetter: string; colHeader: string } => {
    if (!selectedDetailStudent || !selectedDetailStudent.headers || !selectedDetailStudent.rawRow) {
      return { value: fallbackVal, colLetter: '', colHeader: '' };
    }
    const headers = selectedDetailStudent.headers;
    const rawRow = loadedRawRows[selectedDetailStudent.rowNumber || 0] || selectedDetailStudent.rawRow || [];

    let idx = -1;
    // First try exact match
    for (let i = 0; i < headers.length; i++) {
      const h = (headers[i] || '').toLowerCase().trim();
      if (keywords.some(kw => h === kw)) {
        idx = i;
        break;
      }
    }
    // Then try partial match
    if (idx === -1) {
      for (let i = 0; i < headers.length; i++) {
        const h = (headers[i] || '').toLowerCase().trim();
        if (keywords.some(kw => h.includes(kw))) {
          idx = i;
          break;
        }
      }
    }

    if (idx !== -1 && idx < rawRow.length) {
      return {
        value: rawRow[idx] || fallbackVal,
        colLetter: getColumnLetter(idx),
        colHeader: headers[idx] || '',
      };
    }
    return { value: fallbackVal, colLetter: '', colHeader: '' };
  };

  // Map the student fields to the official 14 points shown in the user's document image
  const mappedDocFields = useMemo(() => {
    if (!selectedDetailStudent) return null;

    // 1. Nama lengkap
    const namaLengkap = getFieldValue(['nama', 'namalengkap', 'nama lengkap', 'nama siswa'], selectedDetailStudent.nama);

    // 2. Nomor Induk Siswa
    const nis = getFieldValue(['nis', 'nomor induk', 'no induk', 'no_induk', 'nomor induk siswa'], selectedDetailStudent.nis);

    // 3. Nomor Induk Siswa Nasional
    const nisn = getFieldValue(['nisn', 'nomor induk nasional', 'nomor induk siswa nasional'], selectedDetailStudent.nisn);

    // 4. Kelas
    const kelas = getFieldValue(['kelas'], selectedDetailStudent.kelas);

    // 5. Tempat / tanggal lahir (combine if they are separate in headers)
    const tempatLahir = getFieldValue(['tempat lahir', 'tempat_lahir', 'tempatlahir', 'tempat'], selectedDetailStudent.tempatLahir);
    const tanggalLahir = getFieldValue(['tanggal lahir', 'tanggal_lahir', 'tanggallahir', 'tanggal'], selectedDetailStudent.tanggalLahir);
    let ttlStr = '';
    if (tempatLahir.value && tempatLahir.value !== '-' && tanggalLahir.value) {
      ttlStr = `${tempatLahir.value}, ${tanggalLahir.value}`;
    } else if (tempatLahir.value && tempatLahir.value !== '-') {
      ttlStr = tempatLahir.value;
    } else if (tanggalLahir.value) {
      ttlStr = tanggalLahir.value;
    } else {
      ttlStr = '-';
    }

    // 6. Agama
    const agama = getFieldValue(['agama']);

    // 7. Alamat lengkap
    const alamat = getFieldValue(['alamat', 'alamat lengkap', 'alamat_lengkap', 'alamat rumah'], selectedDetailStudent.alamat);

    // 8. Jarak dari rumah ke sekolah
    const jarak = getFieldValue(['jarak', 'jarak rumah', 'jarak dari rumah ke sekolah', 'jarak sekolah']);

    // 9. Ke sekolah dengan
    // a. Kendaraan
    const kendaraan = getFieldValue(['kendaraan', 'transportasi', 'alat transportasi', 'transport']);
    // b. Jalan kaki
    const jalanKaki = getFieldValue(['jalan kaki', 'jalan_kaki', 'jalankaki']);

    // 10. Asal sekolah
    const asalSekolah = getFieldValue(['asal sekolah', 'sekolah asal', 'sd asal', 'asal sd', 'sekolah_asal']);

    // 11. Siswa tinggal dengan
    const tinggalDengan = getFieldValue(['tinggal dengan', 'tinggal bersama', 'siswa tinggal dengan', 'tinggal_dengan']);

    // 12. Rumah sendiri atau
    const statusRumah = getFieldValue(['status rumah', 'kepemilikan rumah', 'rumah sendiri', 'status tempat tinggal']);

    // 13. Identitas orang tua
    // a. Nama Ayah
    const namaAyah = getFieldValue(['nama ayah', 'ayah', 'bapak', 'nama bapak'], selectedDetailStudent.wali);
    const agamaAyah = getFieldValue(['agama ayah', 'agama bapak', 'agama orang tua', 'agama wali']);
    const pekerjaanAyah = getFieldValue(['pekerjaan ayah', 'pekerjaan bapak', 'pekerjaan orang tua', 'pekerjaan wali']);
    const alamatKantor = getFieldValue(['alamat kantor', 'alamat pekerjaan', 'alamat kantor ayah']);
    const alamatRumahOrangTua = getFieldValue(['alamat orang tua', 'alamat ayah', 'alamat wali', 'alamat rumah orang tua']);

    return {
      namaLengkap,
      nis,
      nisn,
      kelas,
      ttl: { value: ttlStr, colLetter: tempatLahir.colLetter || tanggalLahir.colLetter || '' },
      agama,
      alamat,
      jarak,
      kendaraan,
      jalanKaki,
      asalSekolah,
      tinggalDengan,
      statusRumah,
      namaAyah,
      agamaAyah,
      pekerjaanAyah,
      alamatKantor,
      alamatRumahOrangTua,
    };
  }, [selectedDetailStudent]);

  // Copy all data to clipboard
  const handleCopyAllDetails = () => {
    if (!selectedDetailStudent) return;
    const filledFields = detailFields.filter(f => f.value.trim() !== '');
    const text = `DATABASE LENGKAP SISWA\n` +
      `---------------------------------\n` +
      `Nama Siswa   : ${selectedDetailStudent.nama}\n` +
      `NISN         : ${selectedDetailStudent.nisn}\n` +
      `NIS          : ${selectedDetailStudent.nis}\n` +
      `Kelas        : ${selectedDetailStudent.kelas}\n` +
      `Kelengkapan  : ${detailsStats.percentage}% (${detailsStats.filled}/${detailsStats.total} kolom terisi)\n` +
      `---------------------------------\n\n` +
      filledFields.map(f => `📍 [Kolom ${f.colLetter}] ${f.header} :\n   ${f.value}`).join('\n\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Print official document form (Buku Induk)
  const handlePrintForm = () => {
    const printContent = document.getElementById('print-buku-induk-form')?.innerHTML;
    if (!printContent || !selectedDetailStudent) return;

    const printWindow = window.open('', '_blank', 'width=900,height=800');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Buku Induk - ${selectedDetailStudent.nama}</title>
            <script src="https://cdn.tailwindcss.com"></script>
            <style>
              @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
              body {
                font-family: 'Inter', sans-serif;
                padding: 40px;
                background: #fff;
                color: #1e293b;
              }
              .border-dotted {
                border-bottom-style: dotted;
              }
            </style>
          </head>
          <body onload="setTimeout(function(){ window.print(); window.close(); }, 500)">
            <div class="max-w-4xl mx-auto">
              ${printContent}
            </div>
          </body>
        </html>
      `);
      printWindow.document.close();
    }
  };

  // Handle Submit Student (Add / Update)
  const handleSubmitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const finalNama = (formData.nama || nama || '').trim();
    const finalNisn = (formData.nisn || nisn || '').trim();
    const finalNis = (formData.nipd || formData.nis || nis || '').trim();
    const finalKelas = (formData.rombelSaatIni || formData.kelas || kelas || '').trim();
    const finalJk: 'L' | 'P' = (formData.jenisKelamin === 'P' || jenisKelamin === 'P') ? 'P' : 'L';

    // Form Validations
    if (!finalNama || !finalNisn || !finalNis || !finalKelas) {
      setFormError('Kolom wajib diisi: Nama Lengkap, NISN, NIPD/NIS, dan Kelas/Rombel Saat Ini.');
      return;
    }

    if (!/^\d{10}$/.test(finalNisn)) {
      setFormError('NISN harus berupa tepat 10 digit angka.');
      return;
    }

    setActionLoading(true);
    const targetNisn = finalNisn;
    setRowSyncStates((prev) => ({ ...prev, [targetNisn]: 'saving' }));
    try {
      const studentData: Siswa = {
        ...(editingStudent || {}),
        no: formData.no || (editingStudent?.no ?? String(siswa.length + 1)),
        nama: finalNama,
        nipd: finalNis,
        nis: finalNis,
        jenisKelamin: finalJk,
        nisn: finalNisn,
        tempatLahir: formData.tempatLahir || tempatLahir || '-',
        tanggalLahir: formData.tanggalLahir || tanggalLahir || '',
        nik: formData.nik || '',
        agama: formData.agama || 'Islam',
        alamat: formData.alamat || alamat || '-',
        rt: formData.rt || '',
        rw: formData.rw || '',
        dusun: formData.dusun || '',
        kelurahan: formData.kelurahan || '',
        kecamatan: formData.kecamatan || '',
        kodePos: formData.kodePos || '',
        jenisTinggal: formData.jenisTinggal || '',
        alatTransportasi: formData.alatTransportasi || '',
        telepon: formData.telepon || '',
        hp: formData.hp || '',
        email: formData.email || '',
        skhun: formData.skhun || '',
        penerimaKps: formData.penerimaKps || 'Tidak',
        noKps: formData.noKps || '',
        namaAyah: formData.namaAyah || '',
        tahunLahirAyah: formData.tahunLahirAyah || '',
        pendidikanAyah: formData.pendidikanAyah || '',
        pekerjaanAyah: formData.pekerjaanAyah || '',
        penghasilanAyah: formData.penghasilanAyah || '',
        nikAyah: formData.nikAyah || '',
        namaIbu: formData.namaIbu || '',
        tahunLahirIbu: formData.tahunLahirIbu || '',
        pendidikanIbu: formData.pendidikanIbu || '',
        pekerjaanIbu: formData.pekerjaanIbu || '',
        penghasilanIbu: formData.penghasilanIbu || '',
        nikIbu: formData.nikIbu || '',
        namaWali: formData.namaWali || '',
        wali: formData.namaWali || formData.wali || wali || formData.namaAyah || formData.namaIbu || '-',
        tahunLahirWali: formData.tahunLahirWali || '',
        pendidikanWali: formData.pendidikanWali || '',
        pekerjaanWali: formData.pekerjaanWali || '',
        penghasilanWali: formData.penghasilanWali || '',
        nikWali: formData.nikWali || '',
        kelas: finalKelas,
        rombelSaatIni: finalKelas,
        noPesertaUn: formData.noPesertaUn || '',
        noSeriIjazah: formData.noSeriIjazah || '',
        penerimaKip: formData.penerimaKip || 'Tidak',
        nomorKip: formData.nomorKip || '',
        namaDiKip: formData.namaDiKip || '',
        nomorKks: formData.nomorKks || '',
        noRegistrasiAktaLahir: formData.noRegistrasiAktaLahir || '',
        bank: formData.bank || '',
        nomorRekeningBank: formData.nomorRekeningBank || '',
        rekeningAtasNama: formData.rekeningAtasNama || '',
        layakPip: formData.layakPip || 'Tidak',
        alasanLayakPip: formData.alasanLayakPip || '',
        kebutuhanKhusus: formData.kebutuhanKhusus || 'Tidak ada',
        sekolahAsal: formData.sekolahAsal || '',
        anakKe: formData.anakKe || '1',
        lintang: formData.lintang || '',
        bujur: formData.bujur || '',
        noKk: formData.noKk || '',
        beratBadan: formData.beratBadan || '',
        tinggiBadan: formData.tinggiBadan || '',
        lingkarKepala: formData.lingkarKepala || '',
        jmlSaudaraKandung: formData.jmlSaudaraKandung || '0',
        jarakRumahKm: formData.jarakRumahKm || '',
      };

      if (editingStudent) {
        await onUpdate(studentData);
      } else {
        if (siswa.some((s) => s.nisn === finalNisn)) {
          throw new Error(`Siswa dengan NISN ${finalNisn} sudah terdaftar.`);
        }
        await onAdd(studentData);
      }

      setRowSyncStates((prev) => ({ ...prev, [targetNisn]: 'saved' }));
      setTimeout(() => {
        setRowSyncStates((prev) => {
          const next = { ...prev };
          delete next[targetNisn];
          return next;
        });
      }, 4000);
      setIsModalOpen(false);
    } catch (err: any) {
      setRowSyncStates((prev) => {
        const next = { ...prev };
        delete next[targetNisn];
        return next;
      });
      setFormError(err.message || 'Gagal menyimpan data.');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Delete
  const handleDeleteClick = (s: Siswa) => {
    setStudentToDelete(s);
    setDeleteError(null);
  };

  const handleConfirmDeleteSiswa = async () => {
    if (!studentToDelete) return;
    const s = studentToDelete;

    setActionLoading(true);
    setRowSyncStates((prev) => ({ ...prev, [s.nisn]: 'deleting' }));
    try {
      await onDelete(s);
      setStudentToDelete(null);
      setDeleteError(null);
    } catch (err: any) {
      setRowSyncStates((prev) => {
        const next = { ...prev };
        delete next[s.nisn];
        return next;
      });
      setDeleteError(err.message || 'Gagal menghapus siswa.');
    } finally {
      setActionLoading(false);
    }
  };

  // Export to Excel (Full 61 Dapodik Columns)
  const handleExportExcel = () => {
    const dataToExport = filteredStudents.map((s, idx) => {
      const rowObj: Record<string, any> = {};
      DAPODIK_FIELDS_META.forEach((meta) => {
        let val = (s as any)[meta.propName] ?? '';
        if (meta.propName === 'no' && !val) val = idx + 1;
        if (meta.propName === 'jenisKelamin') val = val === 'P' ? 'P' : 'L';
        rowObj[meta.header] = val;
      });
      return rowObj;
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'DATA SISWA DAPODIK');

    // Auto-fit columns
    const maxLens = Object.keys(dataToExport[0] || {}).map((key) => {
      return Math.max(
        key.length,
        ...dataToExport.map((row) => (row[key] || '').toString().length)
      );
    });
    worksheet['!cols'] = maxLens.map((w) => ({ wch: Math.min(Math.max(w + 2, 10), 40) }));

    XLSX.writeFile(workbook, `Dapodik_Siswa_61_Kolom_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // Trigger Print Report PDF
  const handlePrintPdf = () => {
    window.print();
  };

  // Handle batch import callback from ImportSiswaModal
  const handleImportSiswa = async (importedStudents: Siswa[], mode: 'skip' | 'update') => {
    if (onBatchImport) {
      await onBatchImport(importedStudents, mode);
    } else {
      // Direct fallback
      for (const student of importedStudents) {
        const exists = siswa.some((s) => s.nisn === student.nisn);
        if (exists && mode === 'update') {
          await onUpdate(student);
        } else if (!exists) {
          await onAdd(student);
        }
      }
    }
  };

  return (
    <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden" id="siswa-section">
      {/* Table Action Header */}
      <div className="p-5 border-b border-gray-100 space-y-4 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-blue-600" />
                Database Siswa
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-xs">
                <Users className="w-3 h-3 text-indigo-600" />
                <span>{siswa.length} Siswa</span>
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
              Kelola NISN, NIS, dan biodata lengkap siswa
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
                  title="Unggah berkas Excel untuk menambahkan banyak siswa sekaligus"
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
                  Tambah Siswa
                </button>
              </>
            )}
          </div>
        </div>

        {/* Tab Navigasi Kelas (Semua Siswa, Kelas 1 - 6) */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 p-1.5 bg-slate-100/90 rounded-2xl overflow-x-auto scrollbar-none text-xs border border-slate-200/70 shadow-xs">
            {uniqueClasses.map((cls) => {
              const isSelected = selectedKelas === cls;
              const stats = classStats[cls] || { total: 0, l: 0, p: 0 };
              const isAll = cls === 'Semua';
              const label = isAll ? 'Semua Siswa' : (cls.toLowerCase().startsWith('kelas') ? cls : `Kelas ${cls}`);

              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => {
                    setSelectedKelas(cls);
                    setCurrentPage(1);
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/25 ring-1 ring-blue-600'
                      : 'text-slate-600 hover:text-blue-700 hover:bg-white/80'
                  }`}
                  title={`Filter ${label}: ${stats.total} siswa (${stats.l} Laki-laki, ${stats.p} Perempuan)`}
                >
                  {isAll ? (
                    <Users className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-blue-600'}`} />
                  ) : (
                    <BookOpen className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-slate-400'}`} />
                  )}
                  <span>{label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold transition-colors ${
                      isSelected
                        ? 'bg-blue-700/95 text-white border border-blue-500/40'
                        : 'bg-slate-200/80 text-slate-700 border border-slate-300/50'
                    }`}
                  >
                    {stats.total}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Banner Informasi Kelas Terpilih */}
          {selectedKelas !== 'Semua' && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2 bg-blue-50/80 border border-blue-200/70 rounded-xl text-xs text-blue-900">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold flex items-center gap-1.5 text-blue-800">
                  <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                  <span>
                    {selectedKelas.toLowerCase().startsWith('kelas') ? selectedKelas : `Kelas ${selectedKelas}`}
                  </span>
                </span>
                <span className="text-blue-300">•</span>
                <span className="text-blue-700 font-medium">
                  <strong>{filteredStudents.length} siswa</strong> ditampilkan
                  {classStats[selectedKelas] && (
                    <span className="ml-1 text-slate-600">
                      ({classStats[selectedKelas].l} Laki-laki, {classStats[selectedKelas].p} Perempuan)
                    </span>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedKelas('Semua');
                  setCurrentPage(1);
                }}
                className="text-[11px] font-bold text-blue-700 hover:text-blue-800 hover:bg-blue-100/70 px-2 py-1 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                Tampilkan Semua Kelas &rarr;
              </button>
            </div>
          )}
        </div>

        {/* Search, Filter & Sort bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="relative sm:col-span-2 md:col-span-1 lg:col-span-2">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari NISN, NIS, Nama, Kelas..."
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
              value={selectedKelas}
              onChange={(e) => {
                setSelectedKelas(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full p-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {uniqueClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas: {cls}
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
              title="Urutan tampilan abjad siswa"
            >
              <option value="asc">Abjad (A → Z)</option>
              <option value="desc">Abjad (Z → A)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Student Table */}
      <div className="overflow-x-auto w-full">
        <table className="w-full text-left border-collapse" id="siswa-data-table">
          <thead>
            <tr className="bg-gray-50 text-[11px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100">
              <th className="py-3.5 px-4 text-center w-12">No</th>
              <th
                className="py-3.5 px-3 cursor-pointer select-none hover:text-blue-600 transition-colors group"
                onClick={() => {
                  setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                  setCurrentPage(1);
                }}
                title="Klik untuk mengubah urutan abjad siswa (A-Z / Z-A)"
              >
                <div className="flex items-center gap-1.5">
                  <span>Siswa</span>
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-100 group-hover:bg-blue-100 transition-colors">
                    {sortOrder === 'asc' ? 'A → Z' : 'Z → A'}
                    <ArrowUpDown className="w-2.5 h-2.5 text-blue-600" />
                  </span>
                </div>
              </th>
              <th className="py-3.5 px-3">NISN / NIS</th>
              <th className="py-3.5 px-3 text-center">JK</th>
              <th className="py-3.5 px-3">Kelas</th>
              <th className="py-3.5 px-3">Orang Tua / Wali</th>
              <th className="py-3.5 px-4 text-right print:hidden">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-xs">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-gray-400">
                  <div className="flex flex-col items-center justify-center gap-2">
                    Memproses data dari Google Sheets...
                  </div>
                </td>
              </tr>
            ) : filteredStudents.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-gray-400">
                  Tidak ada data siswa yang cocok dengan filter atau pencarian saat ini.
                </td>
              </tr>
            ) : (
              paginatedStudents.map((s, idx) => {
                const totalNo = (currentPage - 1) * itemsPerPage + idx + 1;

                return (
                  <tr key={`${s.nisn}-${idx}`} className="hover:bg-gray-50/50 transition-colors">
                    <td className="py-3 px-4 text-center font-medium text-gray-400">{totalNo}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center font-semibold text-xs shrink-0">
                          {s.nama.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-gray-900 block font-semibold">{s.nama}</strong>
                            {rowSyncStates[s.nisn] === 'saving' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-50 text-blue-600 border border-blue-100 animate-pulse">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping"></span>
                                Sedang Menyinkronkan
                              </span>
                            )}
                            {rowSyncStates[s.nisn] === 'saved' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-150 animate-fade-in shadow-xs">
                                <Check className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                                Data Tersimpan
                              </span>
                            )}
                            {rowSyncStates[s.nisn] === 'deleting' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-rose-50 text-rose-600 border border-rose-100 animate-pulse">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
                                Sedang Menyinkronkan
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-gray-400 block font-mono">
                            {s.tempatLahir}, {s.tanggalLahir || '-'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-gray-500">
                      <div>NISN: {s.nisn}</div>
                      <div>NIS: {s.nis}</div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                          s.jenisKelamin === 'L'
                            ? 'bg-blue-50 text-blue-700 border border-blue-100'
                            : 'bg-pink-50 text-pink-700 border border-pink-100'
                        }`}
                      >
                        {s.jenisKelamin}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-medium text-gray-700">{s.kelas}</td>
                    <td className="py-3 px-3 text-gray-500">{s.wali || '-'}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap print:hidden">
                      <div className="inline-flex gap-1">
                        <button
                          onClick={() => handleOpenDetails(s)}
                          className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                          title="Detail Data Lengkap (B-BN)"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {currentUserRole !== 'Guru' && (
                          <>
                            {onMutasiKeluar && (
                              <button
                                onClick={() => onMutasiKeluar(s)}
                                className="p-1.5 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-100 transition-colors"
                                title="Mutasikan / Pindah Sekolah"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => handleOpenEdit(s)}
                              className="p-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
                              title="Ubah Biodata"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteClick(s)}
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors"
                              title="Hapus Siswa"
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
            {Math.min(currentPage * itemsPerPage, filteredStudents.length)} dari{' '}
            {filteredStudents.length} siswa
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

      {/* ADD / EDIT STUDENT MODAL - FULL 61 DAPODIK FIELDS */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-fade-in border border-slate-100">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-gray-100 bg-slate-50/70 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black shadow-md shadow-blue-200 shrink-0">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-gray-800 text-base flex flex-wrap items-center gap-2">
                    {editingStudent ? 'Ubah Biodata Siswa' : 'Tambah Siswa Baru'}
                    <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full uppercase tracking-wider">
                      Standar Dapodik 61 Kolom
                    </span>
                  </h3>
                  <p className="text-xs text-gray-500 font-medium">
                    {editingStudent ? `Memperbarui profil ${editingStudent.nama} (NISN: ${editingStudent.nisn})` : 'Lengkapi data siswa baru sesuai standar Dapodik Kemdikbud'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center font-bold transition-colors shrink-0"
              >
                &times;
              </button>
            </div>

            {/* Category Tabs Bar */}
            <div className="bg-white border-b border-gray-200 px-4 py-2 overflow-x-auto flex gap-1.5 shrink-0 scrollbar-thin">
              {[
                { id: 'identitas', label: '1. Identitas', icon: User, count: 14 },
                { id: 'alamat', label: '2. Alamat & Domisili', icon: MapPin, count: 12 },
                { id: 'kontak', label: '3. Kontak', icon: Phone, count: 3 },
                { id: 'ayah', label: '4. Data Ayah', icon: Users, count: 6 },
                { id: 'ibu', label: '5. Data Ibu', icon: Heart, count: 6 },
                { id: 'wali', label: '6. Data Wali', icon: Users, count: 6 },
                { id: 'akademik', label: '7. Rombel & Ijazah', icon: School, count: 5 },
                { id: 'bantuan', label: '8. KIP & Bantuan', icon: CreditCard, count: 11 },
                { id: 'periodik', label: '9. Data Fisik & KK', icon: Scale, count: 3 },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = formActiveTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFormActiveTab(tab.id as any)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 shrink-0 ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-200'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${
                      isActive ? 'bg-white/25 text-white' : 'bg-gray-100 text-gray-500'
                    }`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleSubmitStudent} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                {formError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* TAB 1: IDENTITAS SISWA (13 Kolom) */}
                {formActiveTab === 'identitas' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-3 flex items-center justify-between text-xs text-blue-900">
                      <span className="font-bold flex items-center gap-2">
                        <User className="w-4 h-4 text-blue-600" />
                        Identitas Pokok Siswa (Kolom A - M)
                      </span>
                      <span className="text-[11px] text-blue-700 font-semibold">* Kolom Wajib Diisi</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          No. Urut
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: 1"
                          value={formData.no || ''}
                          onChange={(e) => updateFormField('no', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Nama Lengkap Siswa *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Nama lengkap sesuai akta lahir"
                          value={formData.nama || ''}
                          onChange={(e) => {
                            updateFormField('nama', e.target.value);
                            setNama(e.target.value);
                          }}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold text-gray-800"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          NISN (10 Digit) *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={10}
                          placeholder="0081234567"
                          value={formData.nisn || ''}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, '');
                            updateFormField('nisn', val);
                            setNisn(val);
                          }}
                          disabled={editingStudent !== null}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono disabled:opacity-60"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          NIPD / No Induk Siswa *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Contoh: 202401"
                          value={formData.nipd || formData.nis || ''}
                          onChange={(e) => {
                            updateFormField('nipd', e.target.value);
                            updateFormField('nis', e.target.value);
                            setNis(e.target.value);
                          }}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Jenis Kelamin (JK) *
                        </label>
                        <select
                          value={formData.jenisKelamin || 'L'}
                          onChange={(e) => {
                            updateFormField('jenisKelamin', e.target.value);
                            setJenisKelamin(e.target.value as 'L' | 'P');
                          }}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-semibold"
                        >
                          <option value="L">L - Laki-laki</option>
                          <option value="P">P - Perempuan</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          NIK Siswa (16 Digit)
                        </label>
                        <input
                          type="text"
                          maxLength={16}
                          placeholder="3201..."
                          value={formData.nik || ''}
                          onChange={(e) => updateFormField('nik', e.target.value.replace(/\D/g, ''))}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          No Kartu Keluarga (KK) - 16 Digit
                        </label>
                        <input
                          type="text"
                          maxLength={16}
                          placeholder="3201..."
                          value={formData.noKk || ''}
                          onChange={(e) => updateFormField('noKk', e.target.value.replace(/\D/g, ''))}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Tempat Lahir
                        </label>
                        <input
                          type="text"
                          placeholder="Kota / Kabupaten"
                          value={formData.tempatLahir || ''}
                          onChange={(e) => {
                            updateFormField('tempatLahir', e.target.value);
                            setTempatLahir(e.target.value);
                          }}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Tanggal Lahir
                        </label>
                        <input
                          type="date"
                          value={formData.tanggalLahir || ''}
                          onChange={(e) => {
                            updateFormField('tanggalLahir', e.target.value);
                            setTanggalLahir(e.target.value);
                          }}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Agama
                        </label>
                        <select
                          value={formData.agama || 'Islam'}
                          onChange={(e) => updateFormField('agama', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="Islam">Islam</option>
                          <option value="Kristen Protestan">Kristen Protestan</option>
                          <option value="Katolik">Katolik</option>
                          <option value="Hindu">Hindu</option>
                          <option value="Buddha">Buddha</option>
                          <option value="Khonghucu">Khonghucu</option>
                          <option value="Lainnya">Lainnya</option>
                        </select>
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          No Registrasi Akta Lahir
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor Akta Kelahiran"
                          value={formData.noRegistrasiAktaLahir || ''}
                          onChange={(e) => updateFormField('noRegistrasiAktaLahir', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Anak ke-berapa
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          placeholder="1"
                          value={formData.anakKe || ''}
                          onChange={(e) => updateFormField('anakKe', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Jml. Saudara Kandung
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          placeholder="0"
                          value={formData.jmlSaudaraKandung || ''}
                          onChange={(e) => updateFormField('jmlSaudaraKandung', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Kebutuhan Khusus
                        </label>
                        <input
                          type="text"
                          placeholder="Tidak ada / Tuna Netra / etc."
                          value={formData.kebutuhanKhusus || ''}
                          onChange={(e) => updateFormField('kebutuhanKhusus', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: ALAMAT & DOMISILI (12 Kolom) */}
                {formActiveTab === 'alamat' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-3 flex items-center gap-2 text-xs text-emerald-900 font-bold">
                      <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                      Alamat, Wilayah Administratif & Titik Koordinat (Kolom J - R, BD - BE, BI)
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                        Alamat Lengkap / Jalan
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Nama jalan, nomor rumah, gang, perumahan"
                        value={formData.alamat || ''}
                        onChange={(e) => {
                          updateFormField('alamat', e.target.value);
                          setAlamat(e.target.value);
                        }}
                        className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          RT
                        </label>
                        <input
                          type="text"
                          placeholder="001"
                          value={formData.rt || ''}
                          onChange={(e) => updateFormField('rt', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          RW
                        </label>
                        <input
                          type="text"
                          placeholder="002"
                          value={formData.rw || ''}
                          onChange={(e) => updateFormField('rw', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Dusun / Kampung
                        </label>
                        <input
                          type="text"
                          placeholder="Nama Dusun / Lingkungan"
                          value={formData.dusun || ''}
                          onChange={(e) => updateFormField('dusun', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Kelurahan / Desa
                        </label>
                        <input
                          type="text"
                          placeholder="Kelurahan"
                          value={formData.kelurahan || ''}
                          onChange={(e) => updateFormField('kelurahan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Kecamatan
                        </label>
                        <input
                          type="text"
                          placeholder="Kecamatan"
                          value={formData.kecamatan || ''}
                          onChange={(e) => updateFormField('kecamatan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Kode Pos
                        </label>
                        <input
                          type="text"
                          placeholder="40123"
                          value={formData.kodePos || ''}
                          onChange={(e) => updateFormField('kodePos', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Jenis Tinggal
                        </label>
                        <select
                          value={formData.jenisTinggal || 'Bersama orang tua'}
                          onChange={(e) => updateFormField('jenisTinggal', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="Bersama orang tua">Bersama orang tua</option>
                          <option value="Wali">Wali</option>
                          <option value="Kos">Kos</option>
                          <option value="Asrama">Asrama</option>
                          <option value="Panti Asuhan">Panti Asuhan</option>
                          <option value="Lainnya">Lainnya</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Alat Transportasi
                        </label>
                        <select
                          value={formData.alatTransportasi || 'Jalan kaki'}
                          onChange={(e) => updateFormField('alatTransportasi', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="Jalan kaki">Jalan kaki</option>
                          <option value="Sepeda motor">Sepeda motor</option>
                          <option value="Angkutan umum">Angkutan umum / bus / pete-pete</option>
                          <option value="Sepeda">Sepeda</option>
                          <option value="Mobil pribadi">Mobil pribadi</option>
                          <option value="Ojek">Ojek</option>
                          <option value="Perahu penyebrangan">Perahu penyebrangan</option>
                          <option value="Kereta api">Kereta api</option>
                          <option value="Lainnya">Lainnya</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Jarak ke Sekolah (KM)
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: 1.5"
                          value={formData.jarakRumahKm || ''}
                          onChange={(e) => updateFormField('jarakRumahKm', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Lintang / Latitude
                        </label>
                        <input
                          type="text"
                          placeholder="-6.917464"
                          value={formData.lintang || ''}
                          onChange={(e) => updateFormField('lintang', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Bujur / Longitude
                        </label>
                        <input
                          type="text"
                          placeholder="107.619122"
                          value={formData.bujur || ''}
                          onChange={(e) => updateFormField('bujur', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: KONTAK & KOMUNIKASI (3 Kolom) */}
                {formActiveTab === 'kontak' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="bg-cyan-50/60 border border-cyan-100 rounded-xl p-3 flex items-center gap-2 text-xs text-cyan-900 font-bold">
                      <Phone className="w-4 h-4 text-cyan-600 shrink-0" />
                      Kontak & Komunikasi Siswa / Orang Tua (Kolom S - U)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Telepon Rumah
                        </label>
                        <input
                          type="text"
                          placeholder="0328-..."
                          value={formData.telepon || ''}
                          onChange={(e) => updateFormField('telepon', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Nomor HP / WhatsApp
                        </label>
                        <input
                          type="text"
                          placeholder="0812..."
                          value={formData.hp || ''}
                          onChange={(e) => updateFormField('hp', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500 font-mono font-semibold"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          E-Mail
                        </label>
                        <input
                          type="email"
                          placeholder="siswa@example.com"
                          value={formData.email || ''}
                          onChange={(e) => updateFormField('email', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: DATA AYAH KANDUNG (6 Kolom) */}
                {formActiveTab === 'ayah' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="bg-amber-50/60 border border-amber-100 rounded-xl p-3 flex items-center gap-2 text-xs text-amber-900 font-bold">
                      <Users className="w-4 h-4 text-amber-600 shrink-0" />
                      Data Lengkap Ayah Kandung (Kolom Y - AD)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Nama Ayah Kandung
                        </label>
                        <input
                          type="text"
                          placeholder="Nama lengkap ayah"
                          value={formData.namaAyah || ''}
                          onChange={(e) => updateFormField('namaAyah', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 font-semibold"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          NIK Ayah (16 Digit)
                        </label>
                        <input
                          type="text"
                          maxLength={16}
                          placeholder="16 digit NIK Ayah"
                          value={formData.nikAyah || ''}
                          onChange={(e) => updateFormField('nikAyah', e.target.value.replace(/\D/g, ''))}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Tahun Lahir Ayah
                        </label>
                        <input
                          type="text"
                          maxLength={4}
                          placeholder="Contoh: 1980"
                          value={formData.tahunLahirAyah || ''}
                          onChange={(e) => updateFormField('tahunLahirAyah', e.target.value.replace(/\D/g, ''))}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Pendidikan Ayah
                        </label>
                        <select
                          value={formData.pendidikanAyah || ''}
                          onChange={(e) => updateFormField('pendidikanAyah', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                        >
                          <option value="">-- Pilih Pendidikan --</option>
                          <option value="Tidak Sekolah">Tidak Sekolah</option>
                          <option value="SD/MI / Sederajat">SD / Sederajat</option>
                          <option value="SMP/MTs / Sederajat">SMP / Sederajat</option>
                          <option value="SMA/SMK/MA / Sederajat">SMA / SMK / Sederajat</option>
                          <option value="D1 / D2 / D3">D1 - D3</option>
                          <option value="D4 / S1">D4 / S1</option>
                          <option value="S2">S2</option>
                          <option value="S3">S3</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Pekerjaan Ayah
                        </label>
                        <input
                          type="text"
                          placeholder="PNS / Wiraswasta / Buruh / etc."
                          value={formData.pekerjaanAyah || ''}
                          onChange={(e) => updateFormField('pekerjaanAyah', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Penghasilan Bulanan Ayah
                        </label>
                        <select
                          value={formData.penghasilanAyah || ''}
                          onChange={(e) => updateFormField('penghasilanAyah', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                        >
                          <option value="">-- Pilih Rentang Penghasilan --</option>
                          <option value="Kurang dari Rp 500.000">Kurang dari Rp 500.000</option>
                          <option value="Rp 500.000 - Rp 999.999">Rp 500.000 - Rp 999.999</option>
                          <option value="Rp 1.000.000 - Rp 1.999.999">Rp 1.000.000 - Rp 1.999.999</option>
                          <option value="Rp 2.000.000 - Rp 4.999.999">Rp 2.000.000 - Rp 4.999.999</option>
                          <option value="Rp 5.000.000 - Rp 20.000.000">Rp 5.000.000 - Rp 20.000.000</option>
                          <option value="Lebih dari Rp 20.000.000">Lebih dari Rp 20.000.000</option>
                          <option value="Tidak Berpenghasilan">Tidak Berpenghasilan</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 5: DATA IBU KANDUNG (6 Kolom) */}
                {formActiveTab === 'ibu' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="bg-pink-50/60 border border-pink-100 rounded-xl p-3 flex items-center gap-2 text-xs text-pink-900 font-bold">
                      <Heart className="w-4 h-4 text-pink-600 shrink-0" />
                      Data Lengkap Ibu Kandung (Kolom AE - AJ)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Nama Ibu Kandung
                        </label>
                        <input
                          type="text"
                          placeholder="Nama lengkap ibu"
                          value={formData.namaIbu || ''}
                          onChange={(e) => updateFormField('namaIbu', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-500 font-semibold"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          NIK Ibu (16 Digit)
                        </label>
                        <input
                          type="text"
                          maxLength={16}
                          placeholder="16 digit NIK Ibu"
                          value={formData.nikIbu || ''}
                          onChange={(e) => updateFormField('nikIbu', e.target.value.replace(/\D/g, ''))}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-500 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Tahun Lahir Ibu
                        </label>
                        <input
                          type="text"
                          maxLength={4}
                          placeholder="Contoh: 1984"
                          value={formData.tahunLahirIbu || ''}
                          onChange={(e) => updateFormField('tahunLahirIbu', e.target.value.replace(/\D/g, ''))}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Pendidikan Ibu
                        </label>
                        <select
                          value={formData.pendidikanIbu || ''}
                          onChange={(e) => updateFormField('pendidikanIbu', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-500"
                        >
                          <option value="">-- Pilih Pendidikan --</option>
                          <option value="Tidak Sekolah">Tidak Sekolah</option>
                          <option value="SD/MI / Sederajat">SD / Sederajat</option>
                          <option value="SMP/MTs / Sederajat">SMP / Sederajat</option>
                          <option value="SMA/SMK/MA / Sederajat">SMA / SMK / Sederajat</option>
                          <option value="D1 / D2 / D3">D1 - D3</option>
                          <option value="D4 / S1">D4 / S1</option>
                          <option value="S2">S2</option>
                          <option value="S3">S3</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Pekerjaan Ibu
                        </label>
                        <input
                          type="text"
                          placeholder="Ibu Rumah Tangga / PNS / Karyawan / etc."
                          value={formData.pekerjaanIbu || ''}
                          onChange={(e) => updateFormField('pekerjaanIbu', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Penghasilan Bulanan Ibu
                        </label>
                        <select
                          value={formData.penghasilanIbu || ''}
                          onChange={(e) => updateFormField('penghasilanIbu', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-pink-500"
                        >
                          <option value="">-- Pilih Rentang Penghasilan --</option>
                          <option value="Tidak Berpenghasilan">Tidak Berpenghasilan</option>
                          <option value="Kurang dari Rp 500.000">Kurang dari Rp 500.000</option>
                          <option value="Rp 500.000 - Rp 999.999">Rp 500.000 - Rp 999.999</option>
                          <option value="Rp 1.000.000 - Rp 1.999.999">Rp 1.000.000 - Rp 1.999.999</option>
                          <option value="Rp 2.000.000 - Rp 4.999.999">Rp 2.000.000 - Rp 4.999.999</option>
                          <option value="Rp 5.000.000 - Rp 20.000.000">Rp 5.000.000 - Rp 20.000.000</option>
                          <option value="Lebih dari Rp 20.000.000">Lebih dari Rp 20.000.000</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 6: DATA WALI (6 Kolom) */}
                {formActiveTab === 'wali' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-3 flex items-center gap-2 text-xs text-indigo-900 font-bold">
                      <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                      Data Wali Murid (Kolom AK - AP) - Kosongkan jika tinggal dengan orang tua kandung
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Nama Wali
                        </label>
                        <input
                          type="text"
                          placeholder="Nama lengkap wali (jika ada)"
                          value={formData.namaWali || ''}
                          onChange={(e) => {
                            updateFormField('namaWali', e.target.value);
                            updateFormField('wali', e.target.value);
                            setWali(e.target.value);
                          }}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          NIK Wali (16 Digit)
                        </label>
                        <input
                          type="text"
                          maxLength={16}
                          placeholder="16 digit NIK Wali"
                          value={formData.nikWali || ''}
                          onChange={(e) => updateFormField('nikWali', e.target.value.replace(/\D/g, ''))}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Tahun Lahir Wali
                        </label>
                        <input
                          type="text"
                          maxLength={4}
                          placeholder="Contoh: 1975"
                          value={formData.tahunLahirWali || ''}
                          onChange={(e) => updateFormField('tahunLahirWali', e.target.value.replace(/\D/g, ''))}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Pendidikan Wali
                        </label>
                        <select
                          value={formData.pendidikanWali || ''}
                          onChange={(e) => updateFormField('pendidikanWali', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="">-- Pilih Pendidikan --</option>
                          <option value="Tidak Sekolah">Tidak Sekolah</option>
                          <option value="SD/MI / Sederajat">SD / Sederajat</option>
                          <option value="SMP/MTs / Sederajat">SMP / Sederajat</option>
                          <option value="SMA/SMK/MA / Sederajat">SMA / SMK / Sederajat</option>
                          <option value="D1 / D2 / D3">D1 - D3</option>
                          <option value="D4 / S1">D4 / S1</option>
                          <option value="S2">S2</option>
                          <option value="S3">S3</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Pekerjaan Wali
                        </label>
                        <input
                          type="text"
                          placeholder="Pekerjaan wali"
                          value={formData.pekerjaanWali || ''}
                          onChange={(e) => updateFormField('pekerjaanWali', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Penghasilan Bulanan Wali
                        </label>
                        <select
                          value={formData.penghasilanWali || ''}
                          onChange={(e) => updateFormField('penghasilanWali', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="">-- Pilih Rentang Penghasilan --</option>
                          <option value="Kurang dari Rp 500.000">Kurang dari Rp 500.000</option>
                          <option value="Rp 500.000 - Rp 999.999">Rp 500.000 - Rp 999.999</option>
                          <option value="Rp 1.000.000 - Rp 1.999.999">Rp 1.000.000 - Rp 1.999.999</option>
                          <option value="Rp 2.000.000 - Rp 4.999.999">Rp 2.000.000 - Rp 4.999.999</option>
                          <option value="Rp 5.000.000 - Rp 20.000.000">Rp 5.000.000 - Rp 20.000.000</option>
                          <option value="Lebih dari Rp 20.000.000">Lebih dari Rp 20.000.000</option>
                          <option value="Tidak Berpenghasilan">Tidak Berpenghasilan</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 7: ROMBEL & AKADEMIK (5 Kolom) */}
                {formActiveTab === 'akademik' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="bg-purple-50/60 border border-purple-100 rounded-xl p-3 flex items-center gap-2 text-xs text-purple-900 font-bold">
                      <School className="w-4 h-4 text-purple-600 shrink-0" />
                      Rombel Saat Ini & Riwayat Akademik (Kolom V, AQ - AS, BE)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Rombel / Kelas Saat Ini *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Contoh: 1 atau X-MIPA-1"
                          value={formData.rombelSaatIni || formData.kelas || ''}
                          onChange={(e) => {
                            updateFormField('rombelSaatIni', e.target.value);
                            updateFormField('kelas', e.target.value);
                            setKelas(e.target.value);
                          }}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 font-bold text-purple-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Sekolah Asal (SD / SMP / TK)
                        </label>
                        <input
                          type="text"
                          placeholder="Nama sekolah sebelumnya"
                          value={formData.sekolahAsal || ''}
                          onChange={(e) => updateFormField('sekolahAsal', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Nomor SKHUN
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor SKHUN sebelumnya"
                          value={formData.skhun || ''}
                          onChange={(e) => updateFormField('skhun', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          No Peserta Ujian Nasional
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: 2-23-01-04-001-01"
                          value={formData.noPesertaUn || ''}
                          onChange={(e) => updateFormField('noPesertaUn', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          No Seri Ijazah Sebelumnya
                        </label>
                        <input
                          type="text"
                          placeholder="DN-01/D-SD/13/0000001"
                          value={formData.noSeriIjazah || ''}
                          onChange={(e) => updateFormField('noSeriIjazah', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 8: BANTUAN SOSIAL & KIP / PIP (11 Kolom) */}
                {formActiveTab === 'bantuan' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="bg-teal-50/60 border border-teal-100 rounded-xl p-3 flex items-center gap-2 text-xs text-teal-900 font-bold">
                      <CreditCard className="w-4 h-4 text-teal-600 shrink-0" />
                      Program Bantuan Sosial, KIP, KKS, dan Rekening Bank PIP (Kolom W, X, AT - BC)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Penerima KPS / PKH
                        </label>
                        <select
                          value={formData.penerimaKps || 'Tidak'}
                          onChange={(e) => updateFormField('penerimaKps', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          No. KPS
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor kartu KPS"
                          value={formData.noKps || ''}
                          onChange={(e) => updateFormField('noKps', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Nomor KKS
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor kartu KKS"
                          value={formData.nomorKks || ''}
                          onChange={(e) => updateFormField('nomorKks', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Penerima KIP
                        </label>
                        <select
                          value={formData.penerimaKip || 'Tidak'}
                          onChange={(e) => updateFormField('penerimaKip', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Nomor KIP
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor pada kartu KIP"
                          value={formData.nomorKip || ''}
                          onChange={(e) => updateFormField('nomorKip', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Nama Tertera di KIP
                        </label>
                        <input
                          type="text"
                          placeholder="Nama lengkap di kartu KIP"
                          value={formData.namaDiKip || ''}
                          onChange={(e) => updateFormField('namaDiKip', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Layak PIP (Usulan Sekolah)
                        </label>
                        <select
                          value={formData.layakPip || 'Tidak'}
                          onChange={(e) => updateFormField('layakPip', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Alasan Layak PIP
                        </label>
                        <input
                          type="text"
                          placeholder="Misal: Pemegang KPS/KIP / Yatim Piatu / Daerah Miskin"
                          value={formData.alasanLayakPip || ''}
                          onChange={(e) => updateFormField('alasanLayakPip', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Bank Penyalur
                        </label>
                        <select
                          value={formData.bank || ''}
                          onChange={(e) => updateFormField('bank', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                        >
                          <option value="">-- Pilih Bank --</option>
                          <option value="BRI">BRI (Bank Rakyat Indonesia)</option>
                          <option value="BNI">BNI (Bank Negara Indonesia)</option>
                          <option value="Mandiri">Bank Mandiri</option>
                          <option value="BSI">BSI (Bank Syariah Indonesia)</option>
                          <option value="BTN">BTN</option>
                          <option value="BCA">BCA</option>
                          <option value="Bank Jatim">Bank Jatim</option>
                          <option value="Bank Jabar">Bank BJB</option>
                          <option value="Lainnya">Lainnya</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Nomor Rekening Bank
                        </label>
                        <input
                          type="text"
                          placeholder="Nomor rekening PIP"
                          value={formData.nomorRekeningBank || ''}
                          onChange={(e) => updateFormField('nomorRekeningBank', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Rekening Atas Nama
                        </label>
                        <input
                          type="text"
                          placeholder="Nama pemilik buku tabungan"
                          value={formData.rekeningAtasNama || ''}
                          onChange={(e) => updateFormField('rekeningAtasNama', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 9: DATA FISIK & KK (3 Kolom) */}
                {formActiveTab === 'periodik' && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="bg-rose-50/60 border border-rose-100 rounded-xl p-3 flex items-center gap-2 text-xs text-rose-900 font-bold">
                      <Scale className="w-4 h-4 text-rose-600 shrink-0" />
                      Catatan Fisik Periodik Siswa (Kolom BK - BM)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Berat Badan (Kg)
                        </label>
                        <input
                          type="number"
                          min={10}
                          max={200}
                          placeholder="Contoh: 45"
                          value={formData.beratBadan || ''}
                          onChange={(e) => updateFormField('beratBadan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Tinggi Badan (Cm)
                        </label>
                        <input
                          type="number"
                          min={50}
                          max={250}
                          placeholder="Contoh: 155"
                          value={formData.tinggiBadan || ''}
                          onChange={(e) => updateFormField('tinggiBadan', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                          Lingkar Kepala (Cm)
                        </label>
                        <input
                          type="number"
                          min={20}
                          max={100}
                          placeholder="Contoh: 54"
                          value={formData.lingkarKepala || ''}
                          onChange={(e) => updateFormField('lingkarKepala', e.target.value)}
                          className="w-full p-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer with Tab Navigation and Action Buttons */}
              <div className="p-4 border-t border-gray-200 bg-gray-50/70 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  {/* Tab Navigation Buttons */}
                  {(() => {
                    const tabsOrder: ('identitas' | 'alamat' | 'kontak' | 'ayah' | 'ibu' | 'wali' | 'akademik' | 'bantuan' | 'periodik')[] = [
                      'identitas',
                      'alamat',
                      'kontak',
                      'ayah',
                      'ibu',
                      'wali',
                      'akademik',
                      'bantuan',
                      'periodik',
                    ];
                    const currentIndex = tabsOrder.indexOf(formActiveTab);
                    return (
                      <div className="flex items-center gap-1.5 w-full sm:w-auto">
                        <button
                          type="button"
                          disabled={currentIndex === 0}
                          onClick={() => setFormActiveTab(tabsOrder[currentIndex - 1])}
                          className="px-3 py-2 text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:bg-gray-50 rounded-xl disabled:opacity-40 transition-colors flex items-center gap-1"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          Sebelumnya
                        </button>
                        <button
                          type="button"
                          disabled={currentIndex === tabsOrder.length - 1}
                          onClick={() => setFormActiveTab(tabsOrder[currentIndex + 1])}
                          className="px-3 py-2 text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:bg-gray-50 rounded-xl disabled:opacity-40 transition-colors flex items-center gap-1"
                        >
                          Selanjutnya
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[11px] text-gray-400 font-mono px-2 hidden sm:inline">
                          Langkah {currentIndex + 1} dari 9
                        </span>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2.5 text-xs font-semibold text-gray-500 hover:bg-gray-100 rounded-xl transition-all"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-6 py-2.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all shadow-md shadow-blue-200 flex items-center gap-2 disabled:opacity-50"
                  >
                    {actionLoading ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Simpan Data Siswa</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAILED STUDENT (B-BN) MODAL */}
      {isDetailsOpen && selectedDetailStudent && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-[90vw] h-[90vh] max-w-[90vw] max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100 animate-fade-in" id="student-detail-popup">
            {/* Modal Header */}
            <div className="p-5 border-b border-gray-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center font-extrabold text-base shadow-md shadow-blue-100 shrink-0">
                  {selectedDetailStudent.nama.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-slate-800 text-base sm:text-lg tracking-tight">
                      {selectedDetailStudent.nama}
                    </h3>
                    {isFetchingDetails && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-600 animate-pulse">
                        <span className="w-1 h-1 rounded-full bg-blue-500 animate-ping"></span>
                        Sinkronisasi...
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-xs text-slate-500 font-mono">
                    <span>NISN: <strong className="text-slate-700">{selectedDetailStudent.nisn}</strong></span>
                    <span className="text-slate-300">•</span>
                    <span>NIS: <strong className="text-slate-700">{selectedDetailStudent.nis}</strong></span>
                    <span className="text-slate-300">•</span>
                    <span>Kelas: <strong className="text-slate-700">{selectedDetailStudent.kelas}</strong></span>
                  </div>
                </div>
              </div>
              
              <div className="flex items-center gap-2 self-end sm:self-center">
                {currentUserRole !== 'Guru' && onMutasiKeluar && (
                  <button
                    onClick={() => {
                      setIsDetailsOpen(false);
                      onMutasiKeluar(selectedDetailStudent);
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition-all shadow-sm"
                    title="Proses mutasi keluar / pindah sekolah untuk siswa ini"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Mutasi Siswa</span>
                  </button>
                )}

                {/* Copy to Clipboard Button */}
                <button
                  onClick={handleCopyAllDetails}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-sm ${
                    copied 
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                      : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
                  }`}
                  title="Salin semua data yang terisi ke papan klip"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      Tersalin!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      Salin Semua
                    </>
                  )}
                </button>
                
                <button
                  onClick={() => setIsDetailsOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors text-lg font-semibold"
                  id="btn-close-details"
                  title="Tutup Modal"
                >
                  &times;
                </button>
              </div>
            </div>

            {/* Render any error banner if syncing fails, but don't block the screen */}
            {detailsError && (
              <div className="mx-5 my-3 p-3 bg-rose-50 text-rose-700 rounded-xl text-xs font-bold flex items-center justify-between border border-rose-100">
                <span>⚠️ {detailsError}</span>
                <button 
                  onClick={() => {
                    if (selectedDetailStudent) {
                      const fullRow = buildSiswaRow(selectedDetailStudent);
                      setLoadedRawRows(prev => ({ ...prev, [selectedDetailStudent.rowNumber || 0]: fullRow }));
                      setDetailsError(null);
                    }
                  }}
                  className="underline hover:text-rose-900 ml-2 shrink-0"
                >
                  Segarkan
                </button>
              </div>
            )}


            {/* Completeness Meter Dashboard Panel */}
                <div className="bg-slate-900 text-white p-5 border-b border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-5 items-center relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />
              
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-wider font-bold text-blue-400">Rasio Pengisian</span>
                <h4 className="text-sm font-bold text-slate-200">Indeks Kelengkapan Data</h4>
                <p className="text-[11px] text-slate-400">Tingkat pengisian kolom Database Sekolah (B-BN)</p>
              </div>

              {/* Progress bar and numeric stats */}
              <div className="md:col-span-2 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <div className="flex gap-4">
                    <span className="text-emerald-400 font-bold">{detailsStats.filled} Terisi</span>
                    <span className="text-slate-400">{detailsStats.empty} Kosong</span>
                    <span className="text-blue-300">{detailsStats.total} Total Kolom</span>
                  </div>
                  <span className="text-blue-400 font-extrabold text-sm">{detailsStats.percentage}%</span>
                </div>
                
                {/* Double layered sleek progress bar */}
                <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-700/50">
                  <div 
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-500"
                    style={{ width: `${detailsStats.percentage}%` }}
                  />
                </div>
              </div>
            </div>

            {/* View Mode Segmented Control */}
            <div className="bg-slate-50 border-b border-slate-100 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
              <div className="flex bg-slate-200/60 p-1 rounded-xl w-full sm:w-auto border border-slate-300/40">
                <button
                  type="button"
                  onClick={() => setDetailsViewMode('list')}
                  className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    detailsViewMode === 'list'
                      ? 'bg-white text-slate-800 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  Tampilan List Profil
                </button>
                <button
                  type="button"
                  onClick={() => setDetailsViewMode('grid')}
                  className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    detailsViewMode === 'grid'
                      ? 'bg-white text-slate-800 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  Grid Seluruh Kolom (66 Kolom Dapodik)
                </button>
              </div>

              {/* Action Button for Printing Buku Induk */}
              <button
                type="button"
                onClick={handlePrintForm}
                className="w-full sm:w-auto px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Formulir Buku Induk (14 Poin)
              </button>
            </div>

            {/* View-Specific Content Area */}
            {mappedDocFields && (
              <div className={`p-6 md:p-8 overflow-y-auto flex-1 bg-slate-100/40 flex flex-col items-center ${detailsViewMode !== 'document' ? 'hidden' : ''}`}>
                {/* Physical Paper Document Mockup */}
                <div 
                  className="bg-white border border-slate-200/80 rounded-2xl shadow-lg p-6 sm:p-12 max-w-3xl w-full text-slate-800 relative font-sans select-text hover:shadow-xl transition-all" 
                  id="print-buku-induk-form"
                >
                  {/* Decorative Ribbon or Label for Web View */}
                  <div className="absolute top-4 right-4 bg-blue-50 text-blue-700 text-[10px] font-sans font-extrabold px-2.5 py-1 rounded-full border border-blue-100/50 uppercase tracking-wider print:hidden">
                    Model Formulir IA
                  </div>

                  {/* Document Header */}
                  <div className="text-center mb-10 space-y-1">
                    <h4 className="font-sans font-black text-base sm:text-lg text-slate-900 tracking-tight uppercase">REKAPITULASI DATABASE SISWA</h4>
                    <p className="font-sans font-bold text-[11px] text-slate-500 uppercase tracking-wider">KEMENTERIAN PENDIDIKAN, KEBUDAYAAN, RISET, DAN TEKNOLOGI</p>
                    <div className="w-24 h-0.5 bg-slate-800 mx-auto mt-2" />
                  </div>

                  {/* 14 Points Numbered List */}
                  <div className="space-y-4 text-xs sm:text-sm leading-relaxed text-slate-700">
                    
                    {/* 1. Nama Lengkap */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>1. Nama Lengkap</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-bold text-indigo-900 tracking-wide text-sm flex justify-between items-baseline group">
                          <span>{mappedDocFields.namaLengkap.value || '—'}</span>
                          {mappedDocFields.namaLengkap.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.namaLengkap.colHeader}>
                              Kolom {mappedDocFields.namaLengkap.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 2. Nomor Induk Siswa */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>2. Nomor Induk Siswa (NIS)</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 font-mono flex justify-between items-baseline group">
                          <span>{mappedDocFields.nis.value || '—'}</span>
                          {mappedDocFields.nis.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.nis.colHeader}>
                              Kolom {mappedDocFields.nis.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 3. Nomor Induk Siswa Nasional */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>3. Nomor Induk Siswa Nasional (NISN)</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 font-mono flex justify-between items-baseline group">
                          <span>{mappedDocFields.nisn.value || '—'}</span>
                          {mappedDocFields.nisn.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.nisn.colHeader}>
                              Kolom {mappedDocFields.nisn.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 4. Kelas */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>4. Kelas Saat Ini</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                          <span>{mappedDocFields.kelas.value || '—'}</span>
                          {mappedDocFields.kelas.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.kelas.colHeader}>
                              Kolom {mappedDocFields.kelas.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 5. Tempat / tanggal lahir */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>5. Tempat / Tanggal Lahir</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                          <span>{mappedDocFields.ttl.value || '—'}</span>
                          {mappedDocFields.ttl.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden">
                              Kolom {mappedDocFields.ttl.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 6. Agama */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>6. Agama</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                          <span>{mappedDocFields.agama.value || '—'}</span>
                          {mappedDocFields.agama.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.agama.colHeader}>
                              Kolom {mappedDocFields.agama.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 7. Alamat lengkap */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>7. Alamat Lengkap Siswa</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                          <span className="break-words max-w-[400px]">{mappedDocFields.alamat.value || '—'}</span>
                          {mappedDocFields.alamat.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.alamat.colHeader}>
                              Kolom {mappedDocFields.alamat.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 8. Jarak dari rumah ke sekolah */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>8. Jarak dari Rumah ke Sekolah</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                          <span>{mappedDocFields.jarak.value || '—'}</span>
                          {mappedDocFields.jarak.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.jarak.colHeader}>
                              Kolom {mappedDocFields.jarak.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 9. Ke sekolah dengan */}
                    <div className="space-y-1.5 sm:space-y-2">
                      <div className="flex items-baseline font-bold text-slate-800">
                        <span>9. Ke Sekolah Dengan</span>
                      </div>
                      {/* a. Kendaraan */}
                      <div className="flex flex-col sm:flex-row sm:items-baseline pl-4 sm:pl-6">
                        <div className="w-full sm:w-[256px] shrink-0 flex items-baseline font-medium text-slate-700">
                          <span>a. Kendaraan</span>
                          <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                        </div>
                        <div className="flex flex-grow items-baseline min-w-0">
                          <span className="hidden sm:inline px-1 font-bold">:</span>
                          <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                            <span>{mappedDocFields.kendaraan.value || '—'}</span>
                            {mappedDocFields.kendaraan.colLetter && (
                              <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.kendaraan.colHeader}>
                                Kolom {mappedDocFields.kendaraan.colLetter}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {/* b. Jalan kaki */}
                      <div className="flex flex-col sm:flex-row sm:items-baseline pl-4 sm:pl-6">
                        <div className="w-full sm:w-[256px] shrink-0 flex items-baseline font-medium text-slate-700">
                          <span>b. Jalan Kaki</span>
                          <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                        </div>
                        <div className="flex flex-grow items-baseline min-w-0">
                          <span className="hidden sm:inline px-1 font-bold">:</span>
                          <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                            <span>{mappedDocFields.jalanKaki.value || '—'}</span>
                            {mappedDocFields.jalanKaki.colLetter && (
                              <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.jalanKaki.colHeader}>
                                Kolom {mappedDocFields.jalanKaki.colLetter}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 10. Asal sekolah */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>10. Asal Sekolah</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                          <span>{mappedDocFields.asalSekolah.value || '—'}</span>
                          {mappedDocFields.asalSekolah.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.asalSekolah.colHeader}>
                              Kolom {mappedDocFields.asalSekolah.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 11. Siswa tinggal dengan */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>11. Siswa Tinggal Dengan</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                          <span>{mappedDocFields.tinggalDengan.value || '—'}</span>
                          {mappedDocFields.tinggalDengan.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.tinggalDengan.colHeader}>
                              Kolom {mappedDocFields.tinggalDengan.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 12. Rumah sendiri atau */}
                    <div className="flex flex-col sm:flex-row sm:items-baseline">
                      <div className="w-full sm:w-[280px] shrink-0 flex items-baseline font-bold text-slate-800">
                        <span>12. Kepemilikan Tempat Tinggal</span>
                        <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                      </div>
                      <div className="flex flex-grow items-baseline min-w-0">
                        <span className="hidden sm:inline px-1 font-bold">:</span>
                        <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                          <span>{mappedDocFields.statusRumah.value || '—'}</span>
                          {mappedDocFields.statusRumah.colLetter && (
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.statusRumah.colHeader}>
                              Kolom {mappedDocFields.statusRumah.colLetter}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 13. Identitas orang tua */}
                    <div className="space-y-1.5 sm:space-y-2">
                      <div className="flex items-baseline font-bold text-slate-800">
                        <span>13. Identitas Orang Tua / Wali</span>
                      </div>
                      {/* a. Nama Ayah */}
                      <div className="flex flex-col sm:flex-row sm:items-baseline pl-4 sm:pl-6">
                        <div className="w-full sm:w-[256px] shrink-0 flex items-baseline font-medium text-slate-700">
                          <span>a. Nama Ayah / Wali</span>
                          <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                        </div>
                        <div className="flex flex-grow items-baseline min-w-0">
                          <span className="hidden sm:inline px-1 font-bold">:</span>
                          <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                            <span>{mappedDocFields.namaAyah.value || '—'}</span>
                            {mappedDocFields.namaAyah.colLetter && (
                              <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.namaAyah.colHeader}>
                                Kolom {mappedDocFields.namaAyah.colLetter}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {/* Agama */}
                      <div className="flex flex-col sm:flex-row sm:items-baseline pl-4 sm:pl-6">
                        <div className="w-full sm:w-[256px] shrink-0 flex items-baseline font-medium text-slate-700">
                          <span>- Agama Ayah</span>
                          <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                        </div>
                        <div className="flex flex-grow items-baseline min-w-0">
                          <span className="hidden sm:inline px-1 font-bold">:</span>
                          <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                            <span>{mappedDocFields.agamaAyah.value || '—'}</span>
                            {mappedDocFields.agamaAyah.colLetter && (
                              <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.agamaAyah.colHeader}>
                                Kolom {mappedDocFields.agamaAyah.colLetter}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {/* Pekerjaan */}
                      <div className="flex flex-col sm:flex-row sm:items-baseline pl-4 sm:pl-6">
                        <div className="w-full sm:w-[256px] shrink-0 flex items-baseline font-medium text-slate-700">
                          <span>- Pekerjaan Ayah</span>
                          <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                        </div>
                        <div className="flex flex-grow items-baseline min-w-0">
                          <span className="hidden sm:inline px-1 font-bold">:</span>
                          <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                            <span>{mappedDocFields.pekerjaanAyah.value || '—'}</span>
                            {mappedDocFields.pekerjaanAyah.colLetter && (
                              <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.pekerjaanAyah.colHeader}>
                                Kolom {mappedDocFields.pekerjaanAyah.colLetter}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {/* Alamat kantor / pekerjaan */}
                      <div className="flex flex-col sm:flex-row sm:items-baseline pl-4 sm:pl-6">
                        <div className="w-full sm:w-[256px] shrink-0 flex items-baseline font-medium text-slate-700">
                          <span>- Alamat Kantor / Pekerjaan</span>
                          <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                        </div>
                        <div className="flex flex-grow items-baseline min-w-0">
                          <span className="hidden sm:inline px-1 font-bold">:</span>
                          <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                            <span className="break-words max-w-[400px]">{mappedDocFields.alamatKantor.value || '—'}</span>
                            {mappedDocFields.alamatKantor.colLetter && (
                              <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.alamatKantor.colLetter}>
                                Kolom {mappedDocFields.alamatKantor.colLetter}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {/* Alamat rumah */}
                      <div className="flex flex-col sm:flex-row sm:items-baseline pl-4 sm:pl-6">
                        <div className="w-full sm:w-[256px] shrink-0 flex items-baseline font-medium text-slate-700">
                          <span>- Alamat Rumah Orang Tua / Wali</span>
                          <span className="hidden sm:inline flex-grow border-b border-dotted border-slate-300 mx-1"></span>
                        </div>
                        <div className="flex flex-grow items-baseline min-w-0">
                          <span className="hidden sm:inline px-1 font-bold">:</span>
                          <div className="flex-grow border-b border-dotted border-slate-400 min-h-[1.5rem] px-2 font-semibold text-slate-900 flex justify-between items-baseline group">
                            <span className="break-words max-w-[400px]">{mappedDocFields.alamatRumahOrangTua.value || '—'}</span>
                            {mappedDocFields.alamatRumahOrangTua.colLetter && (
                              <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 rounded opacity-0 group-hover:opacity-100 transition-opacity print:hidden" title={mappedDocFields.alamatRumahOrangTua.colLetter}>
                                Kolom {mappedDocFields.alamatRumahOrangTua.colLetter}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Decorative Stamp/Signature Section on printed pages */}
                  <div className="mt-16 flex flex-col sm:flex-row justify-between items-center text-xs text-slate-600 font-sans gap-8 print:mt-12">
                    <div className="text-center w-48">
                      <p>Siswa bersangkutan,</p>
                      <div className="h-16" />
                      <p className="font-bold underline text-slate-800">{mappedDocFields.namaLengkap.value || '.........................'}</p>
                    </div>
                    <div className="text-center w-48">
                      <p>Kepala Sekolah,</p>
                      <div className="h-16" />
                      <p className="font-bold underline text-slate-800">................................................</p>
                      <p className="text-[10px] text-slate-500 font-mono mt-0.5">NIP. ........................................</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {detailsViewMode === 'list' && (
              <div className="flex-1 overflow-hidden flex flex-col md:flex-row min-h-0 bg-slate-50">
                {/* Left Panel: Profile Summary Card */}
                <div className="w-full md:w-80 bg-white border-r border-slate-100 p-5 flex flex-col shrink-0 overflow-y-auto gap-5">
                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-center flex flex-col items-center relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full blur-xl pointer-events-none" />
                    
                    {/* Large Rounded Avatar */}
                    <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-black text-2xl shadow-lg shadow-blue-100 mb-4 ring-4 ring-white">
                      {selectedDetailStudent.nama.charAt(0).toUpperCase()}
                    </div>

                    <h4 className="font-extrabold text-slate-800 text-sm tracking-tight line-clamp-2 leading-snug">
                      {selectedDetailStudent.nama}
                    </h4>
                    <p className="text-[11px] font-bold text-blue-600 uppercase mt-1 tracking-wider bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100/50">
                      Kelas {selectedDetailStudent.kelas}
                    </p>

                    <div className="w-full border-t border-slate-100/80 my-4" />

                    <div className="w-full text-left space-y-2 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400 font-medium">NISN</span>
                        <span className="font-mono font-bold text-slate-700">{selectedDetailStudent.nisn || '—'}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400 font-medium">NIS</span>
                        <span className="font-mono font-bold text-slate-700">{selectedDetailStudent.nis || '—'}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400 font-medium">Gender</span>
                        <span className="font-bold text-slate-700">
                          {selectedDetailStudent.jenisKelamin === 'L' ? 'Laki-laki (L)' : 'Perempuan (P)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Completeness Rate Meter */}
                  <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-3 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-500/10 rounded-full blur-xl pointer-events-none" />
                    
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-extrabold tracking-wider text-emerald-400">Index Kelengkapan</span>
                      <span className="text-xs font-black text-emerald-400">{detailsStats.percentage}%</span>
                    </div>

                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden p-0.5">
                      <div 
                        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-500"
                        style={{ width: `${detailsStats.percentage}%` }}
                      />
                    </div>

                    <div className="flex justify-between items-center text-[10px] text-slate-400 font-medium pt-1">
                      <span>{detailsStats.filled} Terisi</span>
                      <span>{detailsStats.empty} Kosong</span>
                    </div>
                  </div>

                  {/* Section Jumper / Fast Filtering */}
                  <div className="space-y-2.5">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">Navigasi Kelompok Dapodik</div>
                    <div className="flex flex-col gap-1 text-xs">
                      <a href="#section-identitas" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
                        👤 1. Identitas Siswa
                      </a>
                      <a href="#section-alamat" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                        📍 2. Alamat & Domisili
                      </a>
                      <a href="#section-kontak" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-cyan-500 shrink-0"></span>
                        📞 3. Kontak & Komunikasi
                      </a>
                      <a href="#section-ayah" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0"></span>
                        👨 4. Data Ayah
                      </a>
                      <a href="#section-ibu" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-pink-500 shrink-0"></span>
                        👩 5. Data Ibu
                      </a>
                      <a href="#section-wali" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0"></span>
                        👥 6. Data Wali
                      </a>
                      <a href="#section-akademik" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-purple-500 shrink-0"></span>
                        🎓 7. Rombel & Ijazah
                      </a>
                      <a href="#section-bantuan" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0"></span>
                        💳 8. KIP & Bantuan
                      </a>
                      <a href="#section-periodik" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0"></span>
                        ⚖️ 9. Data Fisik & KK
                      </a>
                    </div>
                  </div>
                </div>

                {/* Right Area: List View with Search & Filters */}
                <div className="flex-1 flex flex-col min-h-0">
                  {/* Local Filters Row */}
                  <div className="bg-white border-b border-slate-100 p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shrink-0">
                    <div className="flex bg-slate-100 p-1 rounded-xl w-full sm:w-auto border border-slate-200/60 shrink-0">
                      <button
                        type="button"
                        onClick={() => setFilterStatus('all')}
                        className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          filterStatus === 'all'
                            ? 'bg-white text-slate-800 shadow-sm'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Semua ({detailsStats.total})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterStatus('filled')}
                        className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          filterStatus === 'filled'
                            ? 'bg-white text-emerald-700 shadow-sm'
                            : 'text-slate-500 hover:text-emerald-600'
                        }`}
                      >
                        Terisi ({detailsStats.filled})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterStatus('empty')}
                        className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          filterStatus === 'empty'
                            ? 'bg-white text-amber-700 shadow-sm'
                            : 'text-slate-500 hover:text-amber-600'
                        }`}
                      >
                        Kosong ({detailsStats.empty})
                      </button>
                    </div>

                    <div className="relative w-full sm:w-64 shrink-0">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Cari kolom..."
                        value={detailsSearchTerm}
                        onChange={(e) => setDetailsSearchTerm(e.target.value)}
                        className="w-full pl-8.5 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50 font-medium placeholder-slate-400"
                      />
                    </div>
                  </div>

                  {/* Scrollable Groups */}
                  <div className="flex-1 overflow-y-auto p-5 space-y-6 scroll-smooth">
                    {/* Render helper */}
                    {(() => {
                      const categoryDefinitions: {
                        id: 'identitas' | 'alamat' | 'kontak' | 'ayah' | 'ibu' | 'wali' | 'akademik' | 'bantuan' | 'periodik';
                        anchor: string;
                        title: string;
                        subtitle: string;
                        icon: any;
                        iconBg: string;
                        iconColor: string;
                      }[] = [
                        {
                          id: 'identitas',
                          anchor: 'section-identitas',
                          title: '👤 1. BIODATA & IDENTITAS SISWA',
                          subtitle: 'Informasi pokok, NIPD, NISN, NIK, tempat/tgl lahir, agama, dan akta kelahiran',
                          icon: User,
                          iconBg: 'bg-blue-50',
                          iconColor: 'text-blue-600',
                        },
                        {
                          id: 'alamat',
                          anchor: 'section-alamat',
                          title: '📍 2. ALAMAT & WILAYAH DOMISILI',
                          subtitle: 'Alamat tempat tinggal, RT/RW, Dusun, Kelurahan, Kecamatan, Kode Pos, Transportasi, dan Titik Koordinat',
                          icon: MapPin,
                          iconBg: 'bg-emerald-50',
                          iconColor: 'text-emerald-600',
                        },
                        {
                          id: 'kontak',
                          anchor: 'section-kontak',
                          title: '📞 3. KONTAK & KOMUNIKASI',
                          subtitle: 'Nomor telepon rumah, nomor HP/WhatsApp, dan alamat surat elektronik (email)',
                          icon: Phone,
                          iconBg: 'bg-cyan-50',
                          iconColor: 'text-cyan-600',
                        },
                        {
                          id: 'ayah',
                          anchor: 'section-ayah',
                          title: '👨 4. DATA AYAH KANDUNG',
                          subtitle: 'Nama ayah kandung, NIK, tahun lahir, pendidikan, pekerjaan, dan penghasilan',
                          icon: Users,
                          iconBg: 'bg-amber-50',
                          iconColor: 'text-amber-600',
                        },
                        {
                          id: 'ibu',
                          anchor: 'section-ibu',
                          title: '👩 5. DATA IBU KANDUNG',
                          subtitle: 'Nama ibu kandung, NIK, tahun lahir, pendidikan, pekerjaan, dan penghasilan',
                          icon: Heart,
                          iconBg: 'bg-pink-50',
                          iconColor: 'text-pink-600',
                        },
                        {
                          id: 'wali',
                          anchor: 'section-wali',
                          title: '👥 6. DATA WALI MURID',
                          subtitle: 'Nama wali murid, NIK, tahun lahir, pendidikan, pekerjaan, dan penghasilan',
                          icon: Users,
                          iconBg: 'bg-indigo-50',
                          iconColor: 'text-indigo-600',
                        },
                        {
                          id: 'akademik',
                          anchor: 'section-akademik',
                          title: '🎓 7. ROMBEL & RIWAYAT AKADEMIK',
                          subtitle: 'Rombel/kelas saat ini, asal sekolah, nomor peserta ujian nasional, dan ijazah',
                          icon: School,
                          iconBg: 'bg-purple-50',
                          iconColor: 'text-purple-600',
                        },
                        {
                          id: 'bantuan',
                          anchor: 'section-bantuan',
                          title: '💳 8. PROGRAM BANTUAN SOSIAL & KIP/PIP',
                          subtitle: 'KPS/PKH, KIP, kelayakan usulan PIP sekolah, serta nomor rekening tabungan bank penyalur',
                          icon: CreditCard,
                          iconBg: 'bg-teal-50',
                          iconColor: 'text-teal-600',
                        },
                        {
                          id: 'periodik',
                          anchor: 'section-periodik',
                          title: '⚖️ 9. DATA FISIK PERIODIK & KARTU KELUARGA',
                          subtitle: 'Nomor Kartu Keluarga (KK), berat badan, tinggi badan, dan lingkar kepala',
                          icon: Scale,
                          iconBg: 'bg-rose-50',
                          iconColor: 'text-rose-600',
                        },
                      ];

                      const renderFieldRow = (field: typeof detailFields[0]) => {
                        const isFilled = field.value.trim() !== '';
                        const highlightText = (text: string, search: string) => {
                          if (!search) return text;
                          const parts = text.split(new RegExp(`(${search})`, 'gi'));
                          return (
                            <span>
                              {parts.map((part, i) => 
                                part.toLowerCase() === search.toLowerCase() ? (
                                  <mark key={i} className="bg-yellow-100 text-slate-900 font-bold px-0.5 rounded">{part}</mark>
                                ) : (
                                  part
                                )
                              )}
                            </span>
                          );
                        };

                        return (
                          <div 
                            key={field.colIndex}
                            className="py-3 border-b border-slate-100/70 last:border-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs animate-fade-in"
                          >
                            <div className="flex items-center gap-2 max-w-sm">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-300 shrink-0" />
                              <div>
                                <div className="font-bold text-slate-700">{highlightText(field.header, detailsSearchTerm)}</div>
                                <div className="text-[10px] text-slate-400 font-semibold font-mono">Kolom {field.colLetter}</div>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className={`px-2.5 py-1 rounded-lg font-bold min-h-[1.5rem] break-words text-left sm:text-right ${
                                isFilled 
                                  ? 'bg-slate-50 text-slate-800 border border-slate-100' 
                                  : 'bg-amber-50/40 text-amber-600/70 italic border border-amber-100/30'
                              }`}>
                                {isFilled ? highlightText(field.value, detailsSearchTerm) : 'Belum diisi'}
                              </span>
                            </div>
                          </div>
                        );
                      };

                      if (filteredDetailFields.length === 0) {
                        return (
                          <div className="py-16 text-center text-slate-400 text-xs font-semibold flex flex-col items-center justify-center gap-2 bg-white rounded-2xl border border-slate-100">
                            <div className="p-3 bg-slate-50 rounded-full text-slate-400 mb-1">
                              <Filter className="w-5 h-5" />
                            </div>
                            Tidak ada kolom data yang cocok dengan kriteria filter dan pencarian.
                          </div>
                        );
                      }

                      return (
                        <>
                          {categoryDefinitions.map((cat) => {
                            const groupFields = filteredDetailFields.filter(f => f.category === cat.id);
                            if (groupFields.length === 0) return null;
                            const IconComponent = cat.icon;

                            return (
                              <div key={cat.id} id={cat.anchor} className="bg-white rounded-2xl p-5 border border-slate-200/60 shadow-xs scroll-mt-4">
                                <div className="flex items-center gap-2 pb-4 border-b border-slate-100 mb-3">
                                  <div className={`p-2 ${cat.iconBg} ${cat.iconColor} rounded-xl`}>
                                    <IconComponent className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <h4 className="font-black text-slate-800 text-sm">{cat.title}</h4>
                                    <p className="text-[10px] text-slate-400 font-semibold">{cat.subtitle}</p>
                                  </div>
                                </div>
                                <div className="divide-y divide-slate-50">
                                  {groupFields.map(renderFieldRow)}
                                </div>
                              </div>
                            );
                          })}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {detailsViewMode === 'grid' && (
              <>
                {/* Sub-Header & Filters */}
                <div className="p-4 border-b border-gray-100 bg-white flex flex-col md:flex-row items-center justify-between gap-4 shrink-0">
                  {/* Dynamic Filter Status segment control */}
                  <div className="flex bg-slate-100 p-1 rounded-xl w-full md:w-auto shrink-0 border border-slate-200/55">
                    <button
                      type="button"
                      onClick={() => setFilterStatus('all')}
                      className={`flex-1 md:flex-initial px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        filterStatus === 'all'
                          ? 'bg-white text-slate-800 shadow-sm'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Semua ({detailsStats.total})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterStatus('filled')}
                      className={`flex-1 md:flex-initial px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        filterStatus === 'filled'
                          ? 'bg-white text-emerald-700 shadow-sm'
                          : 'text-slate-500 hover:text-emerald-600'
                      }`}
                    >
                      Terisi ({detailsStats.filled})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterStatus('empty')}
                      className={`flex-1 md:flex-initial px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        filterStatus === 'empty'
                          ? 'bg-white text-amber-700 shadow-sm'
                          : 'text-slate-500 hover:text-amber-600'
                      }`}
                    >
                      Kosong ({detailsStats.empty})
                    </button>
                  </div>
                  
                  <div className="flex items-center gap-3 w-full md:w-auto">
                    {/* Search field */}
                    <div className="relative w-full md:w-80">
                      <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Cari nama kolom atau nilai..."
                        value={detailsSearchTerm}
                        onChange={(e) => setDetailsSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50 font-medium placeholder-slate-400"
                      />
                    </div>
                  </div>
                </div>

                {/* Scrollable Content Grid */}
                <div className="p-5 overflow-y-auto flex-1 bg-slate-50/50">
                  {filteredDetailFields.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {filteredDetailFields.map((field) => {
                        const isFilled = field.value.trim() !== '';
                        // Highlight search match in text if search term is provided
                        const highlightText = (text: string, search: string) => {
                          if (!search) return text;
                          const parts = text.split(new RegExp(`(${search})`, 'gi'));
                          return (
                            <span>
                              {parts.map((part, i) => 
                                part.toLowerCase() === search.toLowerCase() ? (
                                  <mark key={i} className="bg-yellow-100 text-slate-900 font-bold px-0.5 rounded">{part}</mark>
                                ) : (
                                  part
                                )
                              )}
                            </span>
                          );
                        };

                        return (
                          <div 
                            key={field.colIndex} 
                            className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between hover:border-blue-400 hover:shadow-md ${
                              isFilled 
                                ? 'bg-white border-slate-200/80 shadow-sm' 
                                : 'bg-slate-100/60 border-slate-200/30 text-slate-400'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5 mb-1.5">
                              <span 
                                className={`text-[10px] font-extrabold uppercase tracking-wide truncate ${
                                  isFilled ? 'text-slate-500' : 'text-slate-400'
                                }`}
                                title={field.header}
                              >
                                {highlightText(field.header, detailsSearchTerm)}
                              </span>
                              <span 
                                className={`px-1.5 py-0.5 text-[9px] font-mono rounded font-bold shrink-0 ${
                                  isFilled 
                                    ? 'bg-blue-50 text-blue-700 border border-blue-100/50' 
                                    : 'bg-slate-200/50 text-slate-400'
                                }`}
                              >
                                {field.colLetter}
                              </span>
                            </div>
                            <div className={`text-xs font-bold mt-1 break-words leading-relaxed ${
                              isFilled ? 'text-slate-800' : 'text-slate-300 italic font-medium'
                            }`}>
                              {isFilled ? highlightText(field.value, detailsSearchTerm) : 'Tidak ada data'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-16 text-center text-slate-400 text-xs font-semibold flex flex-col items-center justify-center gap-2">
                      <div className="p-3 bg-slate-100 rounded-full text-slate-400 mb-1">
                        <Filter className="w-5 h-5" />
                      </div>
                      Tidak ada kolom data yang cocok dengan kriteria filter dan pencarian.
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-100 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 font-medium shrink-0">
                  <div>
                    Menampilkan <strong className="text-slate-700">{filteredDetailFields.length}</strong> dari <strong className="text-slate-700">{detailFields.length}</strong> kolom (B - AQ).
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsDetailsOpen(false)}
                    className="w-full sm:w-auto px-5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs transition-colors shadow-sm"
                  >
                    Tutup Detail Data
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* HIDDEN PRINT-VIEW STYLING (USED FOR PDF PRINTING) */}
      <div className="hidden print:block font-sans p-6 text-black" id="print-siswa-pdf-report">
        <div className="text-center space-y-2 pb-6 border-b-2 border-double border-black">
          <h1 className="text-xl font-extrabold uppercase">DATABASE SISWA AKTIF</h1>
          <h2 className="text-sm font-semibold tracking-wide">LAPORAN DATA SISWA & BIODATA SEKOLAH</h2>
          <p className="text-xs text-gray-500">Dicetak pada tanggal: {new Date().toLocaleDateString('id-ID')}</p>
        </div>

        <div className="py-4 space-y-1">
          <p className="text-xs">Filter Kelas: <strong className="font-semibold">{selectedKelas}</strong></p>
          <p className="text-xs">Total Siswa Terlampir: <strong className="font-semibold">{filteredStudents.length} siswa</strong></p>
        </div>

        <table className="w-full border-collapse border border-black text-[10px]">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-black p-2 text-center">No</th>
              <th className="border border-black p-2">Nama Siswa</th>
              <th className="border border-black p-2 text-center">NISN</th>
              <th className="border border-black p-2 text-center">NIS</th>
              <th className="border border-black p-2 text-center">Kelas</th>
              <th className="border border-black p-2 text-center">JK</th>
              <th className="border border-black p-2">Orang Tua / Wali</th>
            </tr>
          </thead>
          <tbody>
            {filteredStudents.map((s, idx) => {
              return (
                <tr key={`${s.nisn}-${idx}`}>
                  <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                  <td className="border border-black p-1.5 font-semibold">{s.nama}</td>
                  <td className="border border-black p-1.5 text-center">{s.nisn}</td>
                  <td className="border border-black p-1.5 text-center">{s.nis}</td>
                  <td className="border border-black p-1.5 text-center">{s.kelas}</td>
                  <td className="border border-black p-1.5 text-center">{s.jenisKelamin}</td>
                  <td className="border border-black p-1.5">{s.wali || '-'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* MODAL KONFIRMASI HAPUS SISWA */}
      {studentToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-150 space-y-4">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">Hapus Data Siswa?</h4>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Apakah Anda yakin ingin menghapus data siswa <strong className="text-slate-700">{studentToDelete.nama}</strong> (NISN: {studentToDelete.nisn})? Tindakan ini akan menghapus data di Google Sheet secara permanen.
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
                  setStudentToDelete(null);
                  setDeleteError(null);
                }}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSiswa}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL IMPORT EXCEL DATA SISWA */}
      <ImportSiswaModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        existingSiswa={siswa}
        onImportSuccess={handleImportSiswa}
      />
    </div>
  );
}
