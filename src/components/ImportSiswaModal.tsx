import React, { useState, useRef } from 'react';
import { Siswa, DAPODIK_SISWA_HEADERS } from '../types';
import { mapRowToSiswa, cleanExcelNis, cleanExcelYear, cleanExcelNumericField, reverseDateCode } from '../utils/excelData';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle,
  AlertCircle,
  X,
  RefreshCw,
  Info,
  Check,
  Filter,
} from 'lucide-react';

interface ImportSiswaModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingSiswa: Siswa[];
  onImportSuccess: (importedStudents: Siswa[], mode: 'skip' | 'update') => Promise<void>;
}

interface ParsedSiswaRow {
  rowIdx: number;
  nisn: string;
  nis: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  kelas: string;
  tempatLahir: string;
  tanggalLahir: string;
  alamat: string;
  wali: string;
  nik: string;
  isDuplicate: boolean;
  isValid: boolean;
  errorReason: string;
  fullSiswa: Siswa;
}

export default function ImportSiswaModal({
  isOpen,
  onClose,
  existingSiswa,
  onImportSuccess,
}: ImportSiswaModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedSiswaRow[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [duplicateHandling, setDuplicateHandling] = useState<'skip' | 'update'>('skip');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successReport, setSuccessReport] = useState<string | null>(null);
  const [filterPreview, setFilterPreview] = useState<'all' | 'valid' | 'duplicate' | 'invalid'>('all');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  // Format Excel dates (serial number or string)
  const formatExcelDate = (val: any): string => {
    if (!val) return '';
    if (typeof val === 'number') {
      try {
        const parsed = XLSX.SSF.parse_date_code(val);
        if (parsed) {
          const y = parsed.y;
          const m = String(parsed.m).padStart(2, '0');
          const d = String(parsed.d).padStart(2, '0');
          return `${y}-${m}-${d}`;
        }
      } catch (e) {
        // ignore
      }
    }
    const str = String(val).trim();
    // Check if DD/MM/YYYY or DD-MM-YYYY
    const ddmmyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (ddmmyyyy) {
      const d = ddmmyyyy[1].padStart(2, '0');
      const m = ddmmyyyy[2].padStart(2, '0');
      const y = ddmmyyyy[3];
      return `${y}-${m}-${d}`;
    }
    return str;
  };

  // Normalize header text for flexible column detection
  const cleanHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

  const handleDownloadTemplate = () => {
    const templateHeaders = [...DAPODIK_SISWA_HEADERS];

    const sampleRow1 = [
      '1', // no
      'Ahmad Farhan Rohman', // Nama
      '10201', // NIPD
      'L', // JK
      '0081234567', // NISN
      'Sumenep', // Tempat Lahir
      '2017-05-12', // Tanggal Lahir
      '3529011205170001', // NIK
      'Islam', // Agama
      'Dusun Lombang Laok RT 01/RW 02', // Alamat
      '01', // RT
      '02', // RW
      'Lombang Laok', // Dusun
      'Lombang', // Kelurahan
      'Batang-Batang', // Kecamatan
      '69472', // Kode Pos
      'Bersama orang tua', // Jenis Tinggal
      'Sepeda motor', // Alat Transportasi
      '0328-123456', // Telepon
      '081234567890', // HP
      'farhan@gmail.com', // E-Mail
      '-', // SKHUN
      'Tidak', // Penerima KPS
      '-', // No. KPS
      'Bambang Sudibyo', // Data Ayah
      '1985', // Tahun Lahir (Ayah)
      'SMA / Sederajat', // Pendidikan Ayah
      'Petani', // Pekerjaan
      '1.000.000 - 2.000.000', // Penghasilan
      '3529011504850002', // NIK Ayah
      'Siti Maryam', // Data Ibu
      '1988', // Tahun Lahir Ibu
      'SMA / Sederajat', // Pendidikan Ibu
      'Ibu Rumah Tangga', // Pekerjaan Ibu
      'Tidak Berpenghasilan', // Penghasilan Ibu
      '3529014508880003', // NIK Ibu
      '-', // Data Wali
      '', // Tahun Lahir Wali
      '', // Pendidikan Wali
      '', // Pekerjaan Wali
      '', // Penghasilan Wali
      '', // NIK Wali
      '1', // Rombel Saat Ini
      '-', // No Peserta Ujian Nasional
      '-', // No Seri Ijazah
      'Ya', // Penerima KIP
      'KIP-882910', // Nomor KIP
      'Ahmad Farhan Rohman', // Nama di KIP
      'KKS-99120', // Nomor KKS
      '3529-LT-12052017-001', // No Registrasi Akta Lahir
      'BRI', // Bank
      '012301099882501', // Nomor Rekening Bank
      'Ahmad Farhan Rohman', // Rekening Atas Nama
      'Ya', // Layak PIP (usulan dari sekolah)
      'Pemegang KIP / KKS', // Alasan Layak PIP
      'Tidak ada', // Kebutuhan Khusus
      'TK Dharma Wanita', // Sekolah Asal
      '1', // Anak ke-berapa
      '-6.9852', // Lintang
      '113.8643', // Bujur
      '3529011200000001', // No KK
      '24', // Berat Badan
      '120', // Tinggi Badan
      '48', // Lingkar Kepala
      '2', // Jml. Saudara Kandung
      '1.5', // Jarak Rumah ke Sekolah (KM)
    ];

    const sampleRow2 = [
      '2', // no
      'Siti Aisyah Putri', // Nama
      '10202', // NIPD
      'P', // JK
      '0087654321', // NISN
      'Sumenep', // Tempat Lahir
      '2017-08-24', // Tanggal Lahir
      '3529016408170002', // NIK
      'Islam', // Agama
      'Jl. Pantai Lombang No. 15 RT 02/RW 01', // Alamat
      '02', // RT
      '01', // RW
      'Lombang Dajah', // Dusun
      'Lombang', // Kelurahan
      'Batang-Batang', // Kecamatan
      '69472', // Kode Pos
      'Bersama orang tua', // Jenis Tinggal
      'Jalan kaki', // Alat Transportasi
      '-', // Telepon
      '085234567891', // HP
      'siti.aisyah@gmail.com', // E-Mail
      '-', // SKHUN
      'Ya', // Penerima KPS
      'KPS-3529-0012', // No. KPS
      'Muhammad Hasan', // Data Ayah
      '1983', // Tahun Lahir
      'SMP / Sederajat', // Pendidikan Ayah
      'Nelayan', // Pekerjaan
      '500.000 - 999.999', // Penghasilan
      '3529012003830004', // NIK Ayah
      'Nur Hayati', // Data Ibu
      '1986', // Tahun Lahir Ibu
      'SMP / Sederajat', // Pendidikan Ibu
      'Pedagang', // Pekerjaan Ibu
      '500.000 - 999.999', // Penghasilan Ibu
      '3529016007860005', // NIK Ibu
      '-', // Data Wali
      '', // Tahun Lahir Wali
      '', // Pendidikan Wali
      '', // Pekerjaan Wali
      '', // Penghasilan Wali
      '', // NIK Wali
      '1', // Rombel Saat Ini
      '-', // No Peserta Ujian Nasional
      '-', // No Seri Ijazah
      'Ya', // Penerima KIP
      'KIP-993812', // Nomor KIP
      'Siti Aisyah Putri', // Nama di KIP
      'KKS-88712', // Nomor KKS
      '3529-LT-24082017-002', // No Registrasi Akta Lahir
      'BRI', // Bank
      '012301099882502', // Nomor Rekening Bank
      'Siti Aisyah Putri', // Rekening Atas Nama
      'Ya', // Layak PIP (usulan dari sekolah)
      'Keluarga Prasejahtera / KPS', // Alasan Layak PIP
      'Tidak ada', // Kebutuhan Khusus
      'RA Perwanida', // Sekolah Asal
      '2', // Anak ke-berapa
      '-6.9831', // Lintang
      '113.8612', // Bujur
      '3529011200000002', // No KK
      '22', // Berat Badan
      '118', // Tinggi Badan
      '47', // Lingkar Kepala
      '1', // Jml. Saudara Kandung
      '0.8', // Jarak Rumah ke Sekolah (KM)
    ];

    const sampleRow3 = [
      '3', // no
      'Dimas Aditya Putra', // Nama
      '10203', // NIPD
      'L', // JK
      '0091122334', // NISN
      'Surabaya', // Tempat Lahir
      '2016-11-03', // Tanggal Lahir
      '3529010311160003', // NIK
      'Islam', // Agama
      'Dusun Lombang Laok RT 03/RW 01', // Alamat
      '03', // RT
      '01', // RW
      'Lombang Laok', // Dusun
      'Lombang', // Kelurahan
      'Batang-Batang', // Kecamatan
      '69472', // Kode Pos
      'Bersama orang tua', // Jenis Tinggal
      'Sepeda motor', // Alat Transportasi
      '-', // Telepon
      '087812345678', // HP
      'dimas.aditya@gmail.com', // E-Mail
      '-', // SKHUN
      'Tidak', // Penerima KPS
      '-', // No. KPS
      'Rudi Hartono', // Data Ayah
      '1981', // Tahun Lahir
      'S1', // Pendidikan Ayah
      'Wiraswasta', // Pekerjaan
      '2.000.000 - 4.999.999', // Penghasilan
      '3529010506810001', // NIK Ayah
      'Dewi Lestari', // Data Ibu
      '1984', // Tahun Lahir Ibu
      'D3', // Pendidikan Ibu
      'Karyawan Swasta', // Pekerjaan Ibu
      '1.000.000 - 2.000.000', // Penghasilan Ibu
      '3529014809840002', // NIK Ibu
      '-', // Data Wali
      '', // Tahun Lahir Wali
      '', // Pendidikan Wali
      '', // Pekerjaan Wali
      '', // Penghasilan Wali
      '', // NIK Wali
      '2', // Rombel Saat Ini
      '-', // No Peserta Ujian Nasional
      '-', // No Seri Ijazah
      'Tidak', // Penerima KIP
      '', // Nomor KIP
      '', // Nama di KIP
      '', // Nomor KKS
      '3529-LT-03112016-003', // No Registrasi Akta Lahir
      'BRI', // Bank
      '', // Nomor Rekening Bank
      '', // Rekening Atas Nama
      'Tidak', // Layak PIP (usulan dari sekolah)
      '', // Alasan Layak PIP
      'Tidak ada', // Kebutuhan Khusus
      'TK Aisyiyah', // Sekolah Asal
      '1', // Anak ke-berapa
      '-6.9840', // Lintang
      '113.8630', // Bujur
      '3529011200000003', // No KK
      '27', // Berat Badan
      '125', // Tinggi Badan
      '49', // Lingkar Kepala
      '2', // Jml. Saudara Kandung
      '2.1', // Jarak Rumah ke Sekolah (KM)
    ];

    const ws = XLSX.utils.aoa_to_sheet([templateHeaders, sampleRow1, sampleRow2, sampleRow3]);

    // Set column widths for all 66 columns
    ws['!cols'] = templateHeaders.map((h, i) => {
      if (i === 0) return { wch: 6 }; // no
      if (i === 1) return { wch: 28 }; // Nama
      if (i === 2) return { wch: 12 }; // NIPD
      if (i === 3) return { wch: 6 }; // JK
      if (i === 4) return { wch: 14 }; // NISN
      if (i === 7) return { wch: 18 }; // NIK
      if (i === 9) return { wch: 32 }; // Alamat
      if (i === 19 || i === 25 || i === 31) return { wch: 24 }; // Nama Ayah/Ibu/Wali
      if (i === 37) return { wch: 12 }; // Rombel
      if (i === 41 || i === 42 || i === 43) return { wch: 18 }; // KIP / KKS
      if (i === 46) return { wch: 20 }; // No Rek
      return { wch: 16 };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DATA SISWA');
    XLSX.writeFile(wb, 'Format_66_Kolom_Dapodik_Siswa_SDN_Lombang_Laok_1.xlsx');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      processFile(selected);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      processFile(dropped);
    }
  };

  const processFile = (inputFile: File) => {
    setFile(inputFile);
    setErrorMessage(null);
    setSuccessReport(null);
    setIsParsing(true);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const firstSheetName = wb.SheetNames[0];
        const ws = wb.Sheets[firstSheetName];

        // Parse sheet to array of rows (header: 1)
        const rawRows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

        if (!rawRows || rawRows.length < 2) {
          setErrorMessage('File Excel kosong atau tidak memiliki data baris siswa.');
          setIsParsing(false);
          return;
        }

        const rawHeaderRow: string[] = (rawRows[0] || []).map((h: any) => String(h || '').trim());
        const dataRows = rawRows.slice(1);

        const existingNisnSet = new Set(existingSiswa.map((s) => String(s.nisn).trim()));

        // Pre-classify column types based on header keywords or standard Dapodik column positions
        const colTypes = rawHeaderRow.map((h, colIdx) => {
          const norm = cleanHeader(h);
          if (norm.includes('tahun') || norm.includes('thn') || norm.includes('year')) {
            return 'year';
          }
          if ((norm.includes('tanggal') || norm.includes('tgl') || norm.includes('date')) && !norm.includes('tahun') && !norm.includes('thn')) {
            return 'date';
          }
          if (norm.includes('nipd') || norm.includes('nis') || norm.includes('noinduk')) {
            return 'nis';
          }
          if (norm.includes('kodepos') || norm.includes('berat') || norm.includes('tinggi') || norm.includes('lingkar') || norm.includes('anakke') || norm.includes('saudara') || norm.includes('jarak')) {
            return 'numeric';
          }
          // Default column position fallback for standard 66-column Dapodik export
          if (colIdx === 6) return 'date'; // Tanggal Lahir is index 6
          if (colIdx === 2) return 'nis'; // NIPD is index 2
          if (colIdx === 25 || colIdx === 31 || colIdx === 37) return 'year'; // Tahun Lahir Ayah, Ibu, Wali
          return 'text';
        });

        const rows: ParsedSiswaRow[] = dataRows
          .map((rowArr: any[], idx: number): ParsedSiswaRow | null => {
            const rowStrings: string[] = rowArr.map((val: any, colIdx: number) => {
              const type = colTypes[colIdx] || 'text';
              if (type === 'date') {
                return formatExcelDate(val);
              }
              if (type === 'year') {
                return cleanExcelYear(val);
              }
              if (type === 'nis') {
                return cleanExcelNis(val);
              }
              if (type === 'numeric') {
                return cleanExcelNumericField(val);
              }
              // Normal text or numbers (NIK, HP, RT, RW, etc.) - keep as string, NEVER convert to date!
              if (typeof val === 'number') {
                return String(val);
              }
              if (val instanceof Date) {
                const y = val.getFullYear();
                if (y >= 1900 && y <= 1920) {
                  return String(reverseDateCode(y, val.getMonth() + 1, val.getDate()));
                }
                const m = String(val.getMonth() + 1).padStart(2, '0');
                const d = String(val.getDate()).padStart(2, '0');
                return `${y}-${m}-${d}`;
              }
              return String(val ?? '').trim();
            });

            // If completely empty row, skip
            if (rowStrings.every((val) => val === '')) return null;

            // Map into standard full 61-field Siswa object using robust header mapping
            const siswaObj: Siswa = mapRowToSiswa(rowStrings, idx + 1, rawHeaderRow);

            const cleanNama = siswaObj.nama.trim().toUpperCase();
            const cleanNisn = (siswaObj.nisn || '').replace(/\s+/g, '');
            const rawNis = siswaObj.nipd || siswaObj.nis || (cleanNisn ? `NIS-${cleanNisn.slice(-4)}` : '');
            const cleanNis = cleanExcelNis(rawNis);

            const isDuplicate = existingNisnSet.has(cleanNisn);
            let isValid = true;
            let errorReason = '';

            if (!cleanNama || cleanNama === `SISWA ${idx + 1}`) {
              isValid = false;
              errorReason = 'Nama siswa wajib diisi';
            } else if (!cleanNisn || cleanNisn === `S-${idx + 1}`) {
              isValid = false;
              errorReason = 'NISN wajib diisi';
            }

            return {
              rowIdx: idx + 2,
              nisn: cleanNisn || `S-${Date.now()}-${idx}`,
              nis: cleanNis || '-',
              nama: cleanNama,
              jenisKelamin: siswaObj.jenisKelamin || 'L',
              kelas: siswaObj.rombelSaatIni || siswaObj.kelas || '1',
              tempatLahir: siswaObj.tempatLahir || '-',
              tanggalLahir: siswaObj.tanggalLahir || '',
              alamat: siswaObj.alamat || '-',
              wali: siswaObj.wali || siswaObj.namaWali || siswaObj.namaAyah || siswaObj.namaIbu || '-',
              nik: siswaObj.nik || '',
              isDuplicate,
              isValid,
              errorReason,
              fullSiswa: {
                ...siswaObj,
                nama: cleanNama,
                nisn: cleanNisn,
                nis: cleanNis,
                nipd: cleanNis,
                tahunLahirAyah: cleanExcelYear(siswaObj.tahunLahirAyah),
                tahunLahirIbu: cleanExcelYear(siswaObj.tahunLahirIbu),
                tahunLahirWali: cleanExcelYear(siswaObj.tahunLahirWali),
                kelas: siswaObj.rombelSaatIni || siswaObj.kelas || '1',
                rombelSaatIni: siswaObj.rombelSaatIni || siswaObj.kelas || '1',
              },
            };
          })
          .filter((item): item is ParsedSiswaRow => item !== null);

        if (rows.length === 0) {
          setErrorMessage('Tidak ditemukan baris data siswa yang valid dalam berkas.');
          setIsParsing(false);
          return;
        }

        setParsedRows(rows);
      } catch (err: any) {
        console.error('Error parsing Excel:', err);
        setErrorMessage(`Gagal membaca file Excel: ${err?.message || 'Format tidak valid'}`);
      } finally {
        setIsParsing(false);
      }
    };

    reader.onerror = () => {
      setErrorMessage('Terjadi kesalahan saat membaca file.');
      setIsParsing(false);
    };

    reader.readAsBinaryString(inputFile);
  };

  const handleReset = () => {
    setFile(null);
    setParsedRows([]);
    setErrorMessage(null);
    setSuccessReport(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Counters
  const totalCount = parsedRows.length;
  const validCount = parsedRows.filter((r) => r.isValid).length;
  const duplicateCount = parsedRows.filter((r) => r.isValid && r.isDuplicate).length;
  const newCount = parsedRows.filter((r) => r.isValid && !r.isDuplicate).length;
  const invalidCount = parsedRows.filter((r) => !r.isValid).length;

  const rowsToImport = parsedRows.filter((r) => {
    if (!r.isValid) return false;
    if (duplicateHandling === 'skip' && r.isDuplicate) return false;
    return true;
  });

  const handleExecuteImport = async () => {
    if (rowsToImport.length === 0) {
      setErrorMessage('Tidak ada data valid yang dapat diimpor dengan konfigurasi saat ini.');
      return;
    }

    setIsUploading(true);
    setErrorMessage(null);

    try {
      const studentPayloads: Siswa[] = rowsToImport.map((r) => r.fullSiswa);

      await onImportSuccess(studentPayloads, duplicateHandling);

      setSuccessReport(
        `Sukses! Berhasil mengimpor ${studentPayloads.length} siswa (lengkap 61 field Dapodik) ke database.${
          duplicateCount > 0 && duplicateHandling === 'skip'
            ? ` (${duplicateCount} data duplikat dilewati)`
            : ''
        }`
      );

      setTimeout(() => {
        onClose();
        handleReset();
      }, 2200);
    } catch (err: any) {
      console.error('Import error:', err);
      setErrorMessage(err?.message || 'Gagal menyimpan data siswa ke database.');
    } finally {
      setIsUploading(false);
    }
  };

  const displayedRows = parsedRows.filter((r) => {
    if (filterPreview === 'valid') return r.isValid;
    if (filterPreview === 'duplicate') return r.isDuplicate;
    if (filterPreview === 'invalid') return !r.isValid;
    return true;
  });

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-100 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-800 text-base flex items-center gap-2">
                Impor Data Siswa dari Excel
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200">
                  66 Kolom Dapodik
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Unggah file Excel lengkap berstandar Dapodik (identitas, orang tua, periodik, KIP/PIP)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isUploading}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {/* Notifications */}
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-100 text-rose-700 text-xs font-medium flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {successReport && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-3 shadow-xs">
              <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
              <div className="flex-1">{successReport}</div>
            </div>
          )}

          {/* Upload Area & Download Template */}
          {!file ? (
            <div className="space-y-4">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-blue-200 hover:border-blue-400 bg-blue-50/30 hover:bg-blue-50/60 transition-all rounded-3xl p-8 text-center cursor-pointer flex flex-col items-center justify-center gap-3 group"
              >
                <div className="w-14 h-14 rounded-2xl bg-blue-600/10 text-blue-600 group-hover:scale-110 transition-transform flex items-center justify-center">
                  <Upload className="w-7 h-7" />
                </div>
                <div>
                  <span className="font-extrabold text-sm text-slate-800 block">
                    Pilih atau Geser (Drag & Drop) File Excel Anda
                  </span>
                  <span className="text-xs text-slate-400 mt-1 block">
                    Mendukung file spreadsheet Microsoft Excel (.xlsx, .xls) atau CSV
                  </span>
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".xlsx, .xls, .csv"
                  className="hidden"
                />
                <button
                  type="button"
                  className="mt-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 pointer-events-none"
                >
                  Pilih Berkas Excel
                </button>
              </div>

              {/* Template guidance */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-xs text-slate-800 block">
                      Belum punya format tabel yang sesuai?
                    </span>
                    <span className="text-[11px] text-slate-500 leading-relaxed block">
                      Unduh template Excel siap pakai dengan kolom standar NISN, NIS, Nama, Kelas, Wali, dan lainnya.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-colors shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  Unduh Template (.xlsx)
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* File Info Bar */}
              <div className="p-3.5 rounded-2xl bg-blue-50/50 border border-blue-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <span className="font-bold text-xs text-slate-800 block truncate">
                      {file.name}
                    </span>
                    <span className="text-[10px] text-slate-400 block font-mono">
                      {(file.size / 1024).toFixed(1)} KB &bull; {totalCount} baris terdeteksi
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isUploading}
                  className="px-2.5 py-1 text-xs text-slate-500 hover:text-rose-600 font-semibold cursor-pointer"
                >
                  Ganti File
                </button>
              </div>

              {/* Duplicate Handling Policy */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Penanganan Data Duplikat (NISN yang sudah terdaftar di sistem):
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                      duplicateHandling === 'skip'
                        ? 'bg-blue-50/60 border-blue-300 text-blue-900 font-bold'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="dupPolicy"
                      checked={duplicateHandling === 'skip'}
                      onChange={() => setDuplicateHandling('skip')}
                      className="mt-0.5"
                    />
                    <div>
                      <span>Lewati Siswa yang Sudah Ada</span>
                      <p className="text-[10px] text-slate-400 font-normal">
                        Hanya masukkan siswa dengan NISN baru ({newCount} siswa). Data lama tidak disentuh.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                      duplicateHandling === 'update'
                        ? 'bg-blue-50/60 border-blue-300 text-blue-900 font-bold'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="dupPolicy"
                      checked={duplicateHandling === 'update'}
                      onChange={() => setDuplicateHandling('update')}
                      className="mt-0.5"
                    />
                    <div>
                      <span>Perbarui Data yang Sudah Ada</span>
                      <p className="text-[10px] text-slate-400 font-normal">
                        Timpa biodata siswa jika NISN sama ditemukan ({validCount} siswa akan diproses).
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Statistics & Filter Chips */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setFilterPreview('all')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      filterPreview === 'all'
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Semua ({totalCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterPreview('valid')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      filterPreview === 'valid'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    Valid ({validCount})
                  </button>
                  {duplicateCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilterPreview('duplicate')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                        filterPreview === 'duplicate'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                      }`}
                    >
                      Duplikat ({duplicateCount})
                    </button>
                  )}
                  {invalidCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilterPreview('invalid')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                        filterPreview === 'invalid'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                      }`}
                    >
                      Tidak Lengkap ({invalidCount})
                    </button>
                  )}
                </div>

                <div className="text-xs text-slate-500 font-medium">
                  Total akan diimpor: <strong className="text-blue-600">{rowsToImport.length}</strong> siswa
                </div>
              </div>

              {/* Data Preview Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3">Nama Siswa</th>
                      <th className="py-2.5 px-3 font-mono">NISN / NIS</th>
                      <th className="py-2.5 px-2 text-center">JK</th>
                      <th className="py-2.5 px-3">Kelas</th>
                      <th className="py-2.5 px-3">Wali</th>
                      <th className="py-2.5 px-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-slate-400 text-xs">
                          Tidak ada baris yang sesuai dengan filter.
                        </td>
                      </tr>
                    ) : (
                      displayedRows.map((r, idx) => (
                        <tr
                          key={idx}
                          className={
                            !r.isValid
                              ? 'bg-rose-50/40 text-slate-600'
                              : r.isDuplicate
                              ? 'bg-amber-50/30 text-slate-700'
                              : 'hover:bg-slate-50/70 text-slate-700'
                          }
                        >
                          <td className="py-2 px-3 text-center">
                            {!r.isValid ? (
                              <span className="inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-rose-100 text-rose-700">
                                Eror
                              </span>
                            ) : r.isDuplicate ? (
                              <span className="inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-800">
                                Duplikat
                              </span>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-800">
                                Baru
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900">{r.nama || '-'}</td>
                          <td className="py-2 px-3 font-mono text-[11px]">
                            {r.nisn} <span className="text-slate-400 font-sans">({r.nis})</span>
                          </td>
                          <td className="py-2 px-2 text-center font-bold">{r.jenisKelamin}</td>
                          <td className="py-2 px-3">{r.kelas}</td>
                          <td className="py-2 px-3 text-slate-500 truncate max-w-[120px]">{r.wali || '-'}</td>
                          <td className="py-2 px-3 text-[10px] text-slate-400">
                            {r.errorReason ? (
                              <span className="text-rose-600 font-medium">{r.errorReason}</span>
                            ) : r.isDuplicate ? (
                              duplicateHandling === 'skip' ? (
                                <span className="text-amber-700">Akan dilewati</span>
                              ) : (
                                <span className="text-blue-700 font-medium">Akan diperbarui</span>
                              )
                            ) : (
                              <span className="text-emerald-700">Siap disimpan</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
          >
            Batal
          </button>

          {file && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                disabled={isUploading}
                className="px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
              >
                Pilih Berkas Lain
              </button>
              <button
                type="button"
                onClick={handleExecuteImport}
                disabled={isUploading || isParsing || rowsToImport.length === 0}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-2 cursor-pointer"
              >
                {isUploading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Menyimpan ke Database...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Mulai Impor ({rowsToImport.length} Siswa)
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
