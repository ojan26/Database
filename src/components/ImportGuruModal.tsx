import React, { useState, useRef } from 'react';
import { Guru, DAPODIK_GURU_HEADERS } from '../types';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle,
  AlertCircle,
  X,
  RefreshCw,
  Check,
  Briefcase,
} from 'lucide-react';
import { formatPhoneNumber } from '../utils/excelData';
import { formatNamaGuru } from '../utils/guruUtils';

interface ImportGuruModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingGuru: Guru[];
  onImportSuccess: (importedTeachers: Guru[], mode: 'skip' | 'update') => Promise<void>;
}

interface ParsedGuruRow extends Guru {
  rowIdx: number;
  isDuplicate: boolean;
  isValid: boolean;
  errorReason?: string;
}

export default function ImportGuruModal({
  isOpen,
  onClose,
  existingGuru,
  onImportSuccess,
}: ImportGuruModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedGuruRow[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [duplicateHandling, setDuplicateHandling] = useState<'skip' | 'update'>('skip');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successReport, setSuccessReport] = useState<string | null>(null);
  const [filterPreview, setFilterPreview] = useState<'all' | 'valid' | 'duplicate' | 'invalid'>('all');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  // Format Excel dates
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
    const ddmmyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (ddmmyyyy) {
      const d = ddmmyyyy[1].padStart(2, '0');
      const m = ddmmyyyy[2].padStart(2, '0');
      const y = ddmmyyyy[3];
      return `${y}-${m}-${d}`;
    }
    return str;
  };

  const cleanHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

  const handleDownloadTemplate = () => {
    // 51 standard Dapodik columns
    const templateHeaders = [...DAPODIK_GURU_HEADERS];

    const sampleRow1 = [
      '1', // No
      'Dra. Hj. Siti Fatimah, M.Pd.', // Nama
      '1234567890123456', // NUPTK
      'P', // JK
      'Sumenep', // Tempat Lahir
      '1985-03-15', // Tanggal Lahir
      '198503152010012002', // NIP
      'PNS', // Status Kepegawaian
      'Guru Kelas', // Jenis PTK
      'Islam', // Agama
      'Jl. Raya Lombang No. 12', // Alamat Jalan
      '001', // RT
      '002', // RW
      'Dusun Lombang', // Dusun
      'Lombang Laok', // Desa/Kelurahan
      'Batang-Batang', // Kecamatan
      '69472', // Kode Pos
      '081234567890', // Telepon
      '081234567890', // HP
      'sitifatimah@guru.sd.belajar.id', // Email
      'Kepala Perpustakaan', // Tugas Tambahan
      '813/01/2010', // SK CPNS
      '2010-01-01', // Tanggal CPNS
      '821/15/2011', // SK Pengangkatan
      '2011-03-01', // TMT Pengangkatan
      'Bupati Sumenep', // Lembaga Pengangkatan
      'IV/a', // Pangkat Golongan
      'APBD', // Sumber Gaji
      'Aminah', // Nama Ibu Kandung
      'Kawin', // Status Perkawinan
      'Drs. H. Ahmad Subagio', // Nama Suami/Istri
      '198001012008011005', // NIP Suami/Istri
      'PNS Guru', // Pekerjaan Suami/Istri
      '2011-03-01', // TMT PNS
      'Sudah', // Lisensi KS
      'Pernah', // Diklat Pengawas
      'Tidak', // Keahlian Braille
      'Tidak', // Keahlian Bahasa Isyarat
      '12.345.678.9-608.000', // NPWP
      'Siti Fatimah', // Nama Wajib Pajak
      'Indonesia', // Kewarganegaraan
      'Bank Jatim', // Bank
      '0012345678', // No Rekening
      'Siti Fatimah', // Rekening Atas Nama
      '3529012345670001', // NIK
      '3529012345670002', // No KK
      'F123456', // Karpeg
      'K123456', // Karis/Karsu
      '-7.012345', // Lintang
      '113.856789', // Bujur
      '198503152010012002', // NUKS
    ];

    const sampleRow2 = [
      '2', // No
      'Ahmad Fauzi, S.Pd.', // Nama
      '9876543210987654', // NUPTK
      'L', // JK
      'Pamekasan', // Tempat Lahir
      '1990-12-05', // Tanggal Lahir
      '199012052022211005', // NIP
      'PPPK', // Status Kepegawaian
      'Guru PJOK', // Jenis PTK
      'Islam', // Agama
      'Jl. Bahari No. 5', // Alamat Jalan
      '002', // RT
      '003', // RW
      'Dusun Barat', // Dusun
      'Lombang Laok', // Desa/Kelurahan
      'Batang-Batang', // Kecamatan
      '69472', // Kode Pos
      '085233445566', // Telepon
      '085233445566', // HP
      'ahmadfauzi@guru.sd.belajar.id', // Email
      'Pembina Pramuka', // Tugas Tambahan
      '', // SK CPNS
      '', // Tanggal CPNS
      '814/22/2022', // SK Pengangkatan
      '2022-04-01', // TMT Pengangkatan
      'Bupati Sumenep', // Lembaga Pengangkatan
      'IX', // Pangkat Golongan
      'APBD', // Sumber Gaji
      'Khadijah', // Nama Ibu Kandung
      'Kawin', // Status Perkawinan
      'Nurul Aini, S.Pd.', // Nama Suami/Istri
      '-', // NIP Suami/Istri
      'Guru Swasta', // Pekerjaan Suami/Istri
      '', // TMT PNS
      'Belum', // Lisensi KS
      'Belum', // Diklat Pengawas
      'Tidak', // Braille
      'Tidak', // Isyarat
      '98.765.432.1-608.000', // NPWP
      'Ahmad Fauzi', // Nama Wajib Pajak
      'Indonesia', // Kewarganegaraan
      'Bank BRI', // Bank
      '3216549870123', // No Rekening
      'Ahmad Fauzi', // Rekening Atas Nama
      '3529012345670003', // NIK
      '3529012345670004', // No KK
      '-', // Karpeg
      '-', // Karis/Karsu
      '-7.012350', // Lintang
      '113.856790', // Bujur
      '-', // NUKS
    ];

    const ws = XLSX.utils.aoa_to_sheet([templateHeaders, sampleRow1, sampleRow2]);

    ws['!cols'] = templateHeaders.map((_, i) => {
      if (i === 1) return { wch: 28 }; // Nama
      if (i === 6) return { wch: 22 }; // NIP
      if (i === 2) return { wch: 18 }; // NUPTK
      if (i === 10) return { wch: 26 }; // Alamat
      if (i === 19) return { wch: 26 }; // Email
      return { wch: 16 };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Guru Dapodik');
    XLSX.writeFile(wb, 'Template_Import_Data_Guru_Dapodik_51_Kolom.xlsx');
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

        const rawJson: any[] = XLSX.utils.sheet_to_json(ws, { defval: '' });

        if (!rawJson || rawJson.length === 0) {
          setErrorMessage('File Excel kosong atau tidak memiliki data baris.');
          setIsParsing(false);
          return;
        }

        const existingNipSet = new Set(
          existingGuru.filter((g) => g.nip && g.nip !== '-').map((g) => String(g.nip).trim())
        );

        const rows: ParsedGuruRow[] = rawJson.map((item, idx) => {
          const keys = Object.keys(item);
          const findKey = (...aliases: string[]) => {
            const aliasClean = aliases.map(cleanHeader);
            const found = keys.find((k) => aliasClean.includes(cleanHeader(k)));
            return found ? String(item[found]).trim() : '';
          };

          // 1. Identitas & Biodata
          const rawNo = findKey('no', 'nomor', 'nourut');
          const rawNama = findKey('nama', 'namalengkap', 'namaguru', 'namaptk', 'guru');
          const rawGelarDepan = findKey('gelardepan', 'gelardpn', 'prefix');
          const rawGelarBelakang = findKey('gelarbelakang', 'gelarblk', 'gelarblkg', 'suffix');
          const rawNuptk = findKey('nuptk', 'nonuptk');
          const rawJk = findKey('jk', 'jeniskelamin', 'gender', 'kelamin', 'sex', 'lp');
          const rawTempatLahir = findKey('tempatlahir', 'tempat', 'kotalahir');
          const rawTglLahir = findKey('tanggallahir', 'tgllahir', 'tgllhr');
          const rawAgama = findKey('agama', 'kepercayaan');
          const rawIbuKandung = findKey('namaibukandung', 'ibukandung', 'ibu');
          const rawKewarganegaraan = findKey('kewarganegaraan', 'warga', 'kewarganegaraanwni');
          const rawNik = findKey('nik', 'nonik', 'noktp');
          const rawNoKk = findKey('nokk', 'kartukeluarga', 'kk');

          // 2. Kepegawaian & Tugas
          const rawNip = findKey('nip', 'nonip', 'nomorindukpegawai');
          const rawStatus = findKey('statuskepegawaian', 'status', 'kepegawaian', 'statuspegawai');
          const rawJenisPtk = findKey('jenisptk', 'ptk', 'jabatan', 'tugas', 'bidangajar');
          const rawTugasTambahan = findKey('tugastambahan', 'tugas_tambahan', 'tambahan');
          const rawSkCpns = findKey('skcpns', 'noskcpns');
          const rawTglCpns = findKey('tanggalcpns', 'tglcpns');
          const rawSkPengangkatan = findKey('skpengangkatan', 'noskpengangkatan');
          const rawTmtPengangkatan = findKey('tmtpengangkatan', 'tmtangkat');
          const rawLembagaPengangkatan = findKey('lembagapengangkatan', 'instansipengangkat');
          const rawGolongan = findKey('pangkatgolongan', 'pangkat', 'golongan', 'gol', 'golruang', 'ruang');
          const rawSumberGaji = findKey('sumbergaji', 'gaji');
          const rawTmtPns = findKey('tmtpns', 'tmt_pns');
          const rawKarpeg = findKey('karpeg', 'nokarpeg');
          const rawKarisKarsu = findKey('kariskarsu', 'karis', 'karsu');

          // 3. Alamat & Kontak
          const rawAlamat = findKey('alamatjalan', 'alamat', 'jl', 'jalan');
          const rawRt = findKey('rt');
          const rawRw = findKey('rw');
          const rawDusun = findKey('namadusun', 'dusun');
          const rawDesa = findKey('desakelurahan', 'desa', 'kelurahan');
          const rawKecamatan = findKey('kecamatan', 'kec');
          const rawKodePos = findKey('kodepos', 'pos');
          const rawTelepon = findKey('telepon', 'notelp', 'telp');
          const rawHp = findKey('hp', 'nohp', 'handphone', 'whatsapp', 'wa');
          const rawEmail = findKey('email', 'surel');
          const rawLintang = findKey('lintang', 'latitude', 'lat');
          const rawBujur = findKey('bujur', 'longitude', 'long');

          // 4. Data Pasangan / Keluarga
          const rawStatusPerkawinan = findKey('statusperkawinan', 'statusnikah', 'perkawinan');
          const rawSuamiIstri = findKey('namasuamiistri', 'namapasangan', 'suamiistri', 'pasangan');
          const rawNipSuamiIstri = findKey('nipsuamiistri', 'nippasangan');
          const rawPekerjaanSuamiIstri = findKey('pekerjaansuamiistri', 'pekerjaanpasangan');

          // 5. Kompetensi & Lisensi
          const rawLisensiKepsek = findKey('sudahlisensikepalasekolah', 'lisensikepalasekolah', 'lisensiks');
          const rawDiklatPengawas = findKey('pernahdiklatkepengawasan', 'diklatkepengawasan', 'diklatpengawas');
          const rawBraille = findKey('keahlianbraille', 'braille');
          const rawIsyarat = findKey('keahlianbahasaisyarat', 'bahasaisyarat', 'isyarat');
          const rawNuks = findKey('nuks');

          // 6. Pajak & Rekening Bank
          const rawNpwp = findKey('npwp', 'nonpwp');
          const rawNamaWajibPajak = findKey('namawajibpajak');
          const rawBank = findKey('bank', 'namabank');
          const rawNoRek = findKey('nomorrekeningbank', 'nomorrekening', 'norek');
          const rawRekAtasNama = findKey('rekeningatasnama', 'atasnama');

          // Clean values
          const cleanNip = rawNip || '-';
          const cleanNama = rawNama.trim();
          
          let cleanJk: 'L' | 'P' = 'L';
          const jkUpper = rawJk.toUpperCase();
          if (jkUpper.startsWith('P') || jkUpper.includes('PEREMPUAN') || jkUpper.includes('WANITA')) {
            cleanJk = 'P';
          } else {
            cleanJk = 'L';
          }

          const formattedTgl = formatExcelDate(rawTglLahir);
          const contactNumber = rawHp || rawTelepon || '';
          const formattedTelp = contactNumber ? formatPhoneNumber(contactNumber) : '-';
          const statusVal = rawStatus || (cleanNip !== '-' ? 'PNS' : 'Honorer');
          const golVal = rawGolongan || '-';

          // Check duplicate
          let isDuplicate = false;
          if (cleanNip !== '-' && existingNipSet.has(cleanNip)) {
            isDuplicate = true;
          } else if (existingGuru.some((g) => g.nama.toLowerCase() === cleanNama.toLowerCase())) {
            isDuplicate = true;
          }

          let isValid = true;
          let errorReason = '';

          if (!cleanNama) {
            isValid = false;
            errorReason = 'Nama guru/PTK wajib diisi';
          }

          return {
            rowIdx: idx + 2,
            no: rawNo || String(idx + 1),
            nama: cleanNama,
            gelarDepan: rawGelarDepan,
            gelarBelakang: rawGelarBelakang,
            nuptk: rawNuptk || '-',
            jenisKelamin: cleanJk,
            jk: cleanJk,
            tempatLahir: rawTempatLahir || '-',
            tanggalLahir: formattedTgl,
            nip: cleanNip,
            statusKepegawaian: statusVal,
            status: statusVal,
            jenisPtk: rawJenisPtk || 'Guru Kelas',
            agama: rawAgama || '',
            alamatJalan: rawAlamat || '-',
            alamat: rawAlamat || '-',
            rt: rawRt || '',
            rw: rawRw || '',
            namaDusun: rawDusun || '',
            desaKelurahan: rawDesa || '',
            kecamatan: rawKecamatan || '',
            kodePos: rawKodePos || '',
            telepon: formattedTelp,
            hp: formattedTelp,
            email: rawEmail || '',
            tugasTambahan: rawTugasTambahan || '-',
            skCpns: rawSkCpns || '',
            tanggalCpns: formatExcelDate(rawTglCpns),
            skPengangkatan: rawSkPengangkatan || '',
            tmtPengangkatan: formatExcelDate(rawTmtPengangkatan),
            lembagaPengangkatan: rawLembagaPengangkatan || '',
            pangkatGolongan: golVal,
            golongan: golVal,
            sumberGaji: rawSumberGaji || '',
            namaIbuKandung: rawIbuKandung || '',
            statusPerkawinan: rawStatusPerkawinan || '',
            namaSuamiIstri: rawSuamiIstri || '',
            nipSuamiIstri: rawNipSuamiIstri || '',
            pekerjaanSuamiIstri: rawPekerjaanSuamiIstri || '',
            tmtPns: formatExcelDate(rawTmtPns),
            sudahLisensiKepalaSekolah: rawLisensiKepsek || '',
            pernahDiklatKepengawasan: rawDiklatPengawas || '',
            keahlianBraille: rawBraille || '',
            keahlianBahasaIsyarat: rawIsyarat || '',
            npwp: rawNpwp || '',
            namaWajibPajak: rawNamaWajibPajak || '',
            kewarganegaraan: rawKewarganegaraan || 'Indonesia',
            bank: rawBank || '',
            nomorRekeningBank: rawNoRek || '',
            rekeningAtasNama: rawRekAtasNama || '',
            nik: rawNik || '',
            noKk: rawNoKk || '',
            karpeg: rawKarpeg || '',
            karisKarsu: rawKarisKarsu || '',
            lintang: rawLintang || '',
            bujur: rawBujur || '',
            nuks: rawNuks || '',
            isDuplicate,
            isValid,
            errorReason,
          };
        });

        setParsedRows(rows);
      } catch (err: any) {
        console.error('Error parsing Excel Guru:', err);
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
      const teacherPayloads: Guru[] = rowsToImport.map((r, idx) => ({
        ...r,
        nip: r.nip === '-' ? `HONORER-${Date.now().toString().slice(-6)}-${idx}` : r.nip,
      }));

      await onImportSuccess(teacherPayloads, duplicateHandling);

      setSuccessReport(
        `Sukses! Berhasil mengimpor ${teacherPayloads.length} data guru/PTK ke sistem database.${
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
      console.error('Import error guru:', err);
      setErrorMessage(err?.message || 'Gagal menyimpan data guru ke database.');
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
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-800 text-base flex items-center gap-2">
                Impor Data Guru & PTK dari Excel
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                  Batch Import
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Unggah file spreadsheet .xlsx, .xls, atau .csv untuk menambahkan daftar guru sekaligus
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
                    Pilih atau Geser (Drag & Drop) File Excel Guru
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
                  Pilih Berkas Excel Guru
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
                      Perlu template tabel data guru?
                    </span>
                    <span className="text-[11px] text-slate-500 leading-relaxed block">
                      Unduh template resmi dengan kolom NIP, NUPTK, Nama, Jenis PTK, Golongan, dan No. Telepon.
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
                  Penanganan Data Duplikat (NIP/Nama yang sudah terdaftar):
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
                      name="dupPolicyGuru"
                      checked={duplicateHandling === 'skip'}
                      onChange={() => setDuplicateHandling('skip')}
                      className="mt-0.5"
                    />
                    <div>
                      <span>Lewati Guru yang Sudah Terdaftar</span>
                      <p className="text-[10px] text-slate-400 font-normal">
                        Hanya tambahkan guru baru ({newCount} data). Data lama tidak disentuh.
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
                      name="dupPolicyGuru"
                      checked={duplicateHandling === 'update'}
                      onChange={() => setDuplicateHandling('update')}
                      className="mt-0.5"
                    />
                    <div>
                      <span>Perbarui Data Guru yang Ada</span>
                      <p className="text-[10px] text-slate-400 font-normal">
                        Timpa profil guru jika NIP sama ditemukan ({validCount} data akan diproses).
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Filter Chips */}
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
                  Total akan diimpor: <strong className="text-blue-600">{rowsToImport.length}</strong> guru
                </div>
              </div>

              {/* Data Preview Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3">Nama Guru & Gelar</th>
                      <th className="py-2.5 px-3 font-mono">NIP</th>
                      <th className="py-2.5 px-2 text-center">JK</th>
                      <th className="py-2.5 px-3">Jenis PTK</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Telepon</th>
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
                          <td className="py-2 px-3 font-semibold text-slate-900">{formatNamaGuru(r)}</td>
                          <td className="py-2 px-3 font-mono text-[11px]">{r.nip}</td>
                          <td className="py-2 px-2 text-center font-bold">{r.jenisKelamin}</td>
                          <td className="py-2 px-3">{r.jenisPtk}</td>
                          <td className="py-2 px-3 text-slate-600">{r.status}</td>
                          <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{r.telepon}</td>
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
                    Mulai Impor ({rowsToImport.length} Guru)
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
