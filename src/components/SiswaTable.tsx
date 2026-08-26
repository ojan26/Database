import React, { useState, useMemo } from 'react';
import { Siswa } from '../types';
import { fetchSiswaDetail } from '../lib/sheets';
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
} from 'lucide-react';
import * as XLSX from 'xlsx';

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
  onMutasiKeluar?: (s: Siswa) => void;
  isLoading: boolean;
  currentUserRole?: string;
  accessToken?: string | null;
  spreadsheetId?: string;
}

export default function SiswaTable({
  siswa,
  onAdd,
  onUpdate,
  onDelete,
  onMutasiKeluar,
  isLoading,
  currentUserRole,
  accessToken,
  spreadsheetId,
}: SiswaTableProps) {
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedKelas, setSelectedKelas] = useState('Semua');
  const [selectedGender, setSelectedGender] = useState('Semua');

  // Smart Sync & Dynamic Loader states
  const [loadedRawRows, setLoadedRawRows] = useState<Record<number, string[]>>({});
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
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

  // Filtering Logic
  const filteredStudents = useMemo(() => {
    return siswa.filter((s) => {
      const matchSearch =
        s.nama.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.nisn.includes(searchTerm) ||
        s.nis.includes(searchTerm) ||
        s.kelas.toLowerCase().includes(searchTerm.toLowerCase());

      const matchKelas = selectedKelas === 'Semua' || s.kelas === selectedKelas;
      const matchGender = selectedGender === 'Semua' || s.jenisKelamin === selectedGender;

      return matchSearch && matchKelas && matchGender;
    });
  }, [siswa, searchTerm, selectedKelas, selectedGender]);

  // Pagination Logic
  const paginatedStudents = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredStudents.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredStudents, currentPage]);

  const totalPages = Math.ceil(filteredStudents.length / itemsPerPage);

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingStudent(null);
    setNisn('');
    setNis('');
    setNama('');
    setJenisKelamin('L');
    setKelas('');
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
    setNisn(s.nisn);
    setNis(s.nis);
    setNama(s.nama);
    setJenisKelamin(s.jenisKelamin);
    setKelas(s.kelas);
    setTempatLahir(s.tempatLahir);
    setTanggalLahir(s.tanggalLahir);
    setAlamat(s.alamat);
    setWali(s.wali);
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

    // Otherwise, fetch from Google Sheets dynamically
    if (accessToken && spreadsheetId && s.rowNumber) {
      setIsFetchingDetails(true);
      setDetailsError(null);
      fetchSiswaDetail(accessToken, spreadsheetId, s.rowNumber)
        .then((fetchedRow) => {
          if (fetchedRow && fetchedRow.length > 0) {
            setLoadedRawRows((prev) => ({ ...prev, [s.rowNumber || 0]: fetchedRow }));
          }
          setIsFetchingDetails(false);
        })
        .catch((err) => {
          console.error('Gagal memuat detail siswa:', err);
          setDetailsError(err.message || 'Gagal memuat detail data dari Google Sheets');
          setIsFetchingDetails(false);
        });
    } else {
      // Offline fallback / mock demo mode
      setIsFetchingDetails(false);
      setDetailsError(null);
    }
  };

  // Process details fields B-AQ (indices 1 to 42)
  const detailFields = useMemo(() => {
    if (!selectedDetailStudent) return [];
    const fields = [];
    const headers = selectedDetailStudent.headers || [];
    const rawRow = loadedRawRows[selectedDetailStudent.rowNumber || 0] || selectedDetailStudent.rawRow || [];
    
    for (let c = 1; c <= 42; c++) {
      const colLetter = getColumnLetter(c);
      const rawHeader = headers[c] || '';
      const headerLabel = rawHeader.trim() || `Kolom ${colLetter}`;
      const val = rawRow[c] || '';
      
      fields.push({
        colIndex: c,
        colLetter,
        header: headerLabel,
        value: val,
      });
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

    // Form Validations
    if (!nisn || !nis || !nama || !kelas) {
      setFormError('Kolom wajib diisi: NISN, NIS, Nama, dan Kelas.');
      return;
    }

    if (!/^\d{10}$/.test(nisn)) {
      setFormError('NISN harus berupa tepat 10 digit angka.');
      return;
    }

    setActionLoading(true);
    const targetNisn = nisn;
    setRowSyncStates((prev) => ({ ...prev, [targetNisn]: 'saving' }));
    try {
      if (editingStudent) {
        // Update
        const updated: Siswa = {
          ...editingStudent,
          nisn,
          nis,
          nama,
          jenisKelamin,
          kelas,
          tempatLahir: tempatLahir || '-',
          tanggalLahir: tanggalLahir || '',
          alamat: alamat || '-',
          wali: wali || '-',
        };
        await onUpdate(updated);
      } else {
        // Check for duplicate NISN
        if (siswa.some((s) => s.nisn === nisn)) {
          throw new Error(`Siswa dengan NISN ${nisn} sudah terdaftar.`);
        }

        // Add
        const added: Siswa = {
          nisn,
          nis,
          nama,
          jenisKelamin,
          kelas,
          tempatLahir: tempatLahir || '-',
          tanggalLahir: tanggalLahir || '',
          alamat: alamat || '-',
          wali: wali || '-',
        };
        await onAdd(added);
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

  // Export to Excel
  const handleExportExcel = () => {
    const dataToExport = filteredStudents.map((s, idx) => ({
      No: idx + 1,
      NISN: s.nisn,
      NIS: s.nis,
      Nama: s.nama,
      Gender: s.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan',
      Kelas: s.kelas,
      'Tempat Lahir': s.tempatLahir,
      'Tanggal Lahir': s.tanggalLahir,
      Alamat: s.alamat,
      Wali: s.wali,
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Database Siswa');

    // Auto-fit columns
    const maxLens = Object.keys(dataToExport[0] || {}).map((key) => {
      return Math.max(
        key.length,
        ...dataToExport.map((row) => (row[key as keyof typeof row] || '').toString().length)
      );
    });
    worksheet['!cols'] = maxLens.map((w) => ({ wch: w + 2 }));

    XLSX.writeFile(workbook, `Database_Siswa_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // Trigger Print Report PDF
  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden" id="siswa-section">
      {/* Table Action Header */}
      <div className="p-5 border-b border-gray-100 space-y-4 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-blue-600" />
              Database Siswa
            </h3>
            <p className="text-xs text-gray-400">
              Kelola NISN, NIS, dan biodata lengkap siswa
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
                Tambah Siswa
              </button>
            )}
          </div>
        </div>

        {/* Search, Filter bar */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2">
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
        </div>
      </div>

      {/* Main Student Table */}
      <div className="overflow-x-auto w-full">
        <table className="w-full text-left border-collapse" id="siswa-data-table">
          <thead>
            <tr className="bg-gray-50 text-[11px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100">
              <th className="py-3.5 px-4 text-center w-12">No</th>
              <th className="py-3.5 px-3">Siswa</th>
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

      {/* ADD / EDIT STUDENT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden animate-fade-in">
            <div className="p-5 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
              <h3 className="font-bold text-gray-800 text-base flex items-center gap-2">
                <User className="w-5 h-5 text-blue-600" />
                {editingStudent ? 'Ubah Biodata Siswa' : 'Tambah Data Siswa Baru'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmitStudent} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    NISN *
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="Contoh: 0081234567"
                    value={nisn}
                    onChange={(e) => setNisn(e.target.value.replace(/\D/g, ''))}
                    disabled={editingStudent !== null} // NISN is primary key
                    className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    NIS *
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: 12455"
                    value={nis}
                    onChange={(e) => setNis(e.target.value)}
                    className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  Nama Lengkap Siswa *
                </label>
                <input
                  type="text"
                  placeholder="Nama sesuai akte lahir"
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
                    Kelas *
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: X-MIPA-1"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    Tempat Lahir
                  </label>
                  <input
                    type="text"
                    placeholder="Kota Lahir"
                    value={tempatLahir}
                    onChange={(e) => setTempatLahir(e.target.value)}
                    className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    Tanggal Lahir
                  </label>
                  <input
                    type="date"
                    value={tanggalLahir}
                    onChange={(e) => setTanggalLahir(e.target.value)}
                    className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  Nama Orang Tua / Wali
                </label>
                <input
                  type="text"
                  placeholder="Nama Ayah/Ibu/Wali"
                  value={wali}
                  onChange={(e) => setWali(e.target.value)}
                  className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  Alamat Lengkap
                </label>
                <textarea
                  placeholder="Alamat domisili"
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  rows={2}
                  className="w-full p-2.5 text-xs bg-gray-50/50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
              </div>

              <div className="pt-4 border-t border-gray-100 flex items-center justify-end gap-2">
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
                  className="px-5 py-2.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all shadow-md shadow-blue-100 flex items-center gap-1.5"
                >
                  {actionLoading ? 'Menyimpan...' : 'Simpan Data'}
                </button>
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
                    if (selectedDetailStudent && accessToken && spreadsheetId) {
                      setIsFetchingDetails(true);
                      setDetailsError(null);
                      fetchSiswaDetail(accessToken, spreadsheetId, selectedDetailStudent.rowNumber || 0)
                        .then(fetchedRow => {
                          if (fetchedRow && fetchedRow.length > 0) {
                            setLoadedRawRows(prev => ({ ...prev, [selectedDetailStudent.rowNumber || 0]: fetchedRow }));
                          }
                          setIsFetchingDetails(false);
                        })
                        .catch(err => {
                          setDetailsError(err.message || 'Gagal memuat detail data dari Google Sheets');
                          setIsFetchingDetails(false);
                        });
                    }
                  }}
                  className="underline hover:text-rose-900 ml-2 shrink-0"
                >
                  Coba lagi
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
                  Grid Seluruh Kolom (B-AQ)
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
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">Navigasi Kelompok Data</div>
                    <div className="flex flex-col gap-1 text-xs">
                      <a href="#section-biodata" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
                        👤 Biodata Diri (B - N)
                      </a>
                      <a href="#section-keluarga" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0"></span>
                        🏡 Keluarga & Wali (O - AC)
                      </a>
                      <a href="#section-sekolah" className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-all font-semibold border border-transparent hover:border-slate-100">
                        <span className="w-2 h-2 rounded-full bg-purple-500 shrink-0"></span>
                        🎓 Sekolah & Akademik (AD - AQ)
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
                      // Filter and group fields
                      const bioFields = filteredDetailFields.filter(f => f.colIndex >= 1 && f.colIndex <= 13);
                      const familyFields = filteredDetailFields.filter(f => f.colIndex >= 14 && f.colIndex <= 28);
                      const schoolFields = filteredDetailFields.filter(f => f.colIndex >= 29 && f.colIndex <= 42);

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

                      if (bioFields.length === 0 && familyFields.length === 0 && schoolFields.length === 0) {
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
                          {/* Group 1: Biodata Diri */}
                          {bioFields.length > 0 && (
                            <div id="section-biodata" className="bg-white rounded-2xl p-5 border border-slate-200/60 shadow-xs scroll-mt-4">
                              <div className="flex items-center gap-2 pb-4 border-b border-slate-100 mb-3">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                                  <User className="w-4 h-4" />
                                </div>
                                <div>
                                  <h4 className="font-black text-slate-800 text-sm">👤 BIODATA & DATA DIRI SISWA</h4>
                                  <p className="text-[10px] text-slate-400 font-semibold">Berisi informasi pokok, kontak dasar, dan alamat siswa (Kolom B - N)</p>
                                </div>
                              </div>
                              <div className="divide-y divide-slate-50">
                                {bioFields.map(renderFieldRow)}
                              </div>
                            </div>
                          )}

                          {/* Group 2: Keluarga & Wali */}
                          {familyFields.length > 0 && (
                            <div id="section-keluarga" className="bg-white rounded-2xl p-5 border border-slate-200/60 shadow-xs scroll-mt-4">
                              <div className="flex items-center gap-2 pb-4 border-b border-slate-100 mb-3">
                                <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                                  <User className="w-4 h-4" />
                                </div>
                                <div>
                                  <h4 className="font-black text-slate-800 text-sm">🏡 INFORMASI ORANG TUA / WALI</h4>
                                  <p className="text-[10px] text-slate-400 font-semibold">Berisi identitas ayah, ibu, wali, serta pekerjaannya (Kolom O - AC)</p>
                                </div>
                              </div>
                              <div className="divide-y divide-slate-50">
                                {familyFields.map(renderFieldRow)}
                              </div>
                            </div>
                          )}

                          {/* Group 3: Akademik & Sekolah */}
                          {schoolFields.length > 0 && (
                            <div id="section-sekolah" className="bg-white rounded-2xl p-5 border border-slate-200/60 shadow-xs scroll-mt-4">
                              <div className="flex items-center gap-2 pb-4 border-b border-slate-100 mb-3">
                                <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
                                  <GraduationCap className="w-4 h-4" />
                                </div>
                                <div>
                                  <h4 className="font-black text-slate-800 text-sm">🎓 AKADEMIK & RIWAYAT SEKOLAH</h4>
                                  <p className="text-[10px] text-slate-400 font-semibold">Berisi riwayat sekolah asal, pendaftaran, dan absensi (Kolom AD - AQ)</p>
                                </div>
                              </div>
                              <div className="divide-y divide-slate-50">
                                {schoolFields.map(renderFieldRow)}
                              </div>
                            </div>
                          )}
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
    </div>
  );
}
