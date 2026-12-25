import React, { useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Layers,
  Plus,
  Search,
  Printer,
  FileDown,
  Plug,
  Users,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Save,
} from 'lucide-react';
import { Guru, ProfilSekolah, RombelRingkas, Siswa } from '../types';
import {
  formatFullAddress,
  formatKopAddress,
  formatTanggalIndonesia,
  resolveEffectiveKepalaSekolah,
  resolveKabupatenTtd,
  resolveKopLines,
} from '../utils/schoolProfile';
import {
  buildMergedRombelRows,
  extractUniqueTingkat,
  filterRombelRows,
  getEffectiveRombelTotals,
  matchStudentsToRombel,
  RombelFormInput,
  RombelRowView,
  upsertRombelItem,
  validateRombelForm,
} from '../utils/rombelUtils';

interface DaftarRombelViewProps {
  profile: ProfilSekolah;
  siswaList: Siswa[];
  guruList: Guru[];
  rombelList: RombelRingkas[];
  onSaveRombelList: (updated: RombelRingkas[]) => void;
  currentUserRole?: string;
  onNavigateToDapodik?: () => void;
}

const logoKop = '/logo-bangkalan.png';

function loadImageAsDataUrl(
  url: string
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          width: canvas.width,
          height: canvas.height,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function createEmptyForm(): RombelFormInput {
  return {
    nama: '',
    tingkat: 'Kelas 1',
    waliKelas: '',
    kurikulum: 'Kurikulum Merdeka',
    ruang: '',
  };
}

export default function DaftarRombelView({
  profile,
  siswaList,
  guruList,
  rombelList,
  onSaveRombelList,
  currentUserRole,
  onNavigateToDapodik,
}: DaftarRombelViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tingkatFilter, setTingkatFilter] = useState('ALL');
  const [selectedRombel, setSelectedRombel] = useState<RombelRowView | null>(null);
  const [studentSearch, setStudentSearch] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formState, setFormState] = useState<RombelFormInput>(createEmptyForm());
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<RombelRowView | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const canEdit = currentUserRole !== 'Guru';

  const activeGuruNames = useMemo(() => {
    const names = guruList
      .filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif')
      .map((g) => (g.nama || '').trim())
      .filter(Boolean);
    return Array.from(new Set(names)).sort((a, b) =>
      a.localeCompare(b, 'id', { sensitivity: 'base' })
    );
  }, [guruList]);

  const mergedRows = useMemo(
    () => buildMergedRombelRows(rombelList, siswaList),
    [rombelList, siswaList]
  );

  const tingkatOptions = useMemo(() => extractUniqueTingkat(mergedRows), [mergedRows]);

  const filteredRows = useMemo(
    () => filterRombelRows(mergedRows, searchQuery, tingkatFilter),
    [mergedRows, searchQuery, tingkatFilter]
  );

  const totals = useMemo(() => getEffectiveRombelTotals(mergedRows), [mergedRows]);

  const selectedStudents = useMemo(() => {
    if (!selectedRombel) return [];
    const list = matchStudentsToRombel(selectedRombel.nama, siswaList);
    const q = studentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) =>
      [s.nama, s.nisn, s.nipd, s.nis].some((v) => String(v || '').toLowerCase().includes(q))
    );
  }, [selectedRombel, siswaList, studentSearch]);

  const kopAddress = useMemo(() => formatKopAddress(profile), [profile]);
  const fullAddress = useMemo(() => formatFullAddress(profile), [profile]);
  const kopResolved = useMemo(() => resolveKopLines(profile), [profile]);
  const kepalaSekolah = useMemo(
    () => resolveEffectiveKepalaSekolah(profile, guruList),
    [profile, guruList]
  );
  const tanggalTtdFormatted = useMemo(
    () => formatTanggalIndonesia(profile.tanggalTandaTangan),
    [profile.tanggalTandaTangan]
  );

  const showToast = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const openAddModal = () => {
    setFormState(createEmptyForm());
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (row: RombelRowView) => {
    const isSaved = rombelList.some((r) => r.id === row.id);
    setFormState({
      id: isSaved ? row.id : undefined,
      nama: row.nama,
      tingkat: row.tingkat === '-' ? '' : row.tingkat,
      waliKelas: row.waliKelas === '-' ? '' : row.waliKelas,
      kurikulum: row.kurikulum === '-' ? 'Kurikulum Merdeka' : row.kurikulum,
      ruang: row.ruang === '-' ? '' : row.ruang,
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validationError = validateRombelForm(formState, rombelList);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const liveCount = matchStudentsToRombel(formState.nama, siswaList).length;
    const updated = upsertRombelItem(rombelList, formState, liveCount);
    onSaveRombelList(updated);
    setIsFormOpen(false);
    showToast(
      formState.id
        ? `Rombel "${formState.nama.trim()}" berhasil diperbarui.`
        : `Rombel "${formState.nama.trim()}" berhasil disimpan.`
    );
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const updated = rombelList.filter((r) => r.id !== deleteTarget.id);
    onSaveRombelList(updated);
    if (selectedRombel?.id === deleteTarget.id) {
      setSelectedRombel(null);
    }
    showToast(`Data rombel "${deleteTarget.nama}" telah dihapus dari daftar tersimpan.`);
    setDeleteTarget(null);
  };

  const drawOfficialKopAndTitle = async (
    doc: jsPDF,
    title: string,
    subtitle: string
  ): Promise<number> => {
    const pageWidth = doc.internal.pageSize.getWidth();
    const marginX = 16;
    const kopPdf = resolveKopLines(profile);
    const [kopLogoData, kopRightData] = await Promise.all([
      loadImageAsDataUrl(kopPdf.logoKiriDataUrl || logoKop),
      kopPdf.logoKananDataUrl ? loadImageAsDataUrl(kopPdf.logoKananDataUrl) : Promise.resolve(null),
    ]);
    const logoAreaW = 24;
    const textLeftX = marginX + (kopLogoData ? logoAreaW : 0);
    const textRightX = pageWidth - marginX - (kopRightData ? logoAreaW : 0);
    const textCenterX =
      kopLogoData && kopRightData ? pageWidth / 2 : (textLeftX + textRightX) / 2;

    if (kopLogoData) {
      const targetH = 22;
      const ratio = kopLogoData.height > 0 ? kopLogoData.width / kopLogoData.height : 0.84;
      const targetW = Math.min(22, targetH * ratio);
      doc.addImage(kopLogoData.dataUrl, 'PNG', marginX + 2, 11.5, targetW, targetH);
    }
    if (kopRightData) {
      const targetH = 22;
      const ratio = kopRightData.height > 0 ? kopRightData.width / kopRightData.height : 1;
      const targetW = Math.min(22, targetH * ratio);
      doc.addImage(kopRightData.dataUrl, 'PNG', pageWidth - marginX - targetW - 2, 11.5, targetW, targetH);
    }

    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.text(kopPdf.instansiInduk.toUpperCase(), textCenterX, 15.5, {
      align: 'center',
    });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(kopPdf.dinasPendidikan.toUpperCase(), textCenterX, 21.5, {
      align: 'center',
    });
    doc.setFontSize(13.5);
    doc.text(kopPdf.namaSekolahKop.toUpperCase(), textCenterX, 27, {
      align: 'center',
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const maxTextWidth = Math.max(80, textRightX - textLeftX - 4);
    const addressLine = kopPdf.alamatKop || kopAddress || fullAddress || '-';
    const wrappedAddress = doc.splitTextToSize(addressLine, maxTextWidth);
    doc.text(wrappedAddress, textCenterX, 31.5, { align: 'center' });

    let nextY = 31.5 + wrappedAddress.length * 4;
    if (kopPdf.kontakKop) {
      doc.text(kopPdf.kontakKop, textCenterX, nextY, { align: 'center' });
      nextY += 3.5;
    }

    const lineY = Math.max(nextY, 37.5);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(1.0);
    doc.line(marginX, lineY, pageWidth - marginX, lineY);
    doc.setLineWidth(0.35);
    doc.line(marginX, lineY + 1.3, pageWidth - marginX, lineY + 1.3);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(title.toUpperCase(), pageWidth / 2, lineY + 9, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(subtitle, pageWidth / 2, lineY + 14, { align: 'center' });

    return lineY + 19;
  };

  const drawSignatureBlock = (doc: jsPDF, startY: number) => {
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const marginX = 16;
    let cursorY = startY;

    if (cursorY + 46 > pageHeight - 15) {
      doc.addPage();
      cursorY = 22;
    }

    const signX = pageWidth - marginX - 42;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `${resolveKabupatenTtd(profile)}, ${tanggalTtdFormatted}`,
      signX,
      cursorY,
      { align: 'center' }
    );
    doc.text(`${kepalaSekolah.jabatan || 'Kepala Sekolah'}`, signX, cursorY + 5.5, {
      align: 'center',
    });
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('(Tanda Tangan & Stempel)', signX, cursorY + 20, { align: 'center' });
    doc.setTextColor(15, 23, 42);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(kepalaSekolah.nama, signX, cursorY + 32, { align: 'center' });
    const nameWidth = doc.getTextWidth(kepalaSekolah.nama);
    doc.setLineWidth(0.35);
    doc.line(signX - nameWidth / 2, cursorY + 33, signX + nameWidth / 2, cursorY + 33);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`NIP. ${kepalaSekolah.nip || '-'}`, signX, cursorY + 37.5, { align: 'center' });
    if (kepalaSekolah.pangkat) {
      doc.setFontSize(8.5);
      doc.text(kepalaSekolah.pangkat, signX, cursorY + 42, { align: 'center' });
    }
  };

  const handleDownloadRombelPdf = async () => {
    setIsExportingPdf(true);
    setErrorMsg(null);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const marginX = 16;
      const startY = await drawOfficialKopAndTitle(
        doc,
        'Daftar Rombongan Belajar',
        `Tahun Pelajaran ${profile.tahunPelajaran || '-'} (${profile.semester || '-'})  ·  Total ${totals.totalRombel} Rombel / ${totals.totalSiswa} Peserta Didik`
      );

      autoTable(doc, {
        startY,
        margin: { left: marginX, right: marginX },
        head: [['No', 'Nama Rombel', 'Tingkat', 'Wali Kelas', 'Kurikulum', 'Ruang', 'L', 'P', 'Jml']],
        body: filteredRows.map((r, i) => [
          String(i + 1),
          r.nama,
          r.tingkat,
          r.waliKelas,
          r.kurikulum,
          r.ruang,
          String(r.siswaL),
          String(r.siswaP),
          String(r.totalDisplay),
        ]),
        theme: 'grid',
        headStyles: { fillColor: [23, 70, 158], textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59], cellPadding: 2.2 },
        columnStyles: {
          0: { halign: 'center', cellWidth: 9 },
          6: { halign: 'center', cellWidth: 9 },
          7: { halign: 'center', cellWidth: 9 },
          8: { halign: 'center', cellWidth: 11, fontStyle: 'bold' },
        },
      });

      const finalY = (doc as any).lastAutoTable.finalY + 10;
      drawSignatureBlock(doc, finalY);
      doc.save('daftar_rombel.pdf');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengunduh PDF daftar rombel.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadClassRosterPdf = async (rombel: RombelRowView) => {
    setIsExportingPdf(true);
    setErrorMsg(null);
    try {
      const students = matchStudentsToRombel(rombel.nama, siswaList);
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const marginX = 16;
      const startY = await drawOfficialKopAndTitle(
        doc,
        `Daftar Peserta Didik — ${rombel.nama}`,
        `Wali Kelas: ${rombel.waliKelas}  ·  Ruang: ${rombel.ruang}  ·  ${students.length} Siswa (L: ${rombel.siswaL}, P: ${rombel.siswaP})`
      );

      autoTable(doc, {
        startY,
        margin: { left: marginX, right: marginX },
        head: [['No', 'Nama Peserta Didik', 'JK', 'NISN', 'NIPD / NIS', 'Tempat, Tgl Lahir']],
        body: students.map((s, i) => [
          String(i + 1),
          s.nama || '-',
          s.jenisKelamin || '-',
          s.nisn || '-',
          s.nipd || s.nis || '-',
          [s.tempatLahir, s.tanggalLahir].filter(Boolean).join(', ') || '-',
        ]),
        theme: 'grid',
        headStyles: { fillColor: [23, 70, 158], textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59], cellPadding: 2 },
        columnStyles: {
          0: { halign: 'center', cellWidth: 9 },
          2: { halign: 'center', cellWidth: 9 },
        },
      });

      const finalY = (doc as any).lastAutoTable.finalY + 10;
      drawSignatureBlock(doc, finalY);
      const slug = rombel.nama.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      doc.save(`daftar_siswa_${slug}.pdf`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengunduh PDF daftar siswa rombel.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto" id="daftar-rombel-view">
      {/* Screen Toolbar (Hidden on Print) */}
      <div className="bg-white border border-[#dce6f5] rounded-2xl p-5 shadow-[0_2px_12px_rgba(21,65,146,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#17469e] text-white flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight truncate">
              Daftar Rombongan Belajar
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {totals.totalRombel} rombel · {totals.totalSiswa} peserta didik (L {totals.totalL} / P{' '}
              {totals.totalP}) · Tahun Pelajaran {profile.tahunPelajaran || '-'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigateToDapodik && canEdit && (
            <button
              type="button"
              onClick={onNavigateToDapodik}
              className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plug className="w-3.5 h-3.5 text-[#17469e]" />
              <span>Tarik dari Dapodik</span>
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={openAddModal}
              className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-[#17469e] border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Rombel</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadRombelPdf}
            disabled={isExportingPdf || filteredRows.length === 0}
            className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5 text-[#139c64]" />
            <span>{isExportingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 bg-[#17469e] hover:bg-[#10357a] text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Daftar</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-semibold flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs font-medium flex items-center gap-2 print:hidden">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 print:hidden">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama rombel, wali kelas, kurikulum, atau ruang..."
            className="w-full pl-9 pr-3 py-2.5 text-xs bg-white border border-[#dce6f5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#17469e]/15 focus:border-[#17469e]"
          />
        </div>
        <select
          value={tingkatFilter}
          onChange={(e) => setTingkatFilter(e.target.value)}
          aria-label="Filter tingkat kelas"
          className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-[#dce6f5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#17469e]/15 focus:border-[#17469e] sm:w-44"
        >
          <option value="ALL">Semua Tingkat</option>
          {tingkatOptions.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        {(searchQuery || tingkatFilter !== 'ALL') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTingkatFilter('ALL');
            }}
            className="px-3.5 py-2 text-xs font-bold text-slate-600 bg-white border border-[#dce6f5] hover:bg-slate-50 rounded-xl cursor-pointer whitespace-nowrap"
          >
            Reset Filter
          </button>
        )}
      </div>

      {/* Printable Official Sheet */}
      <article
        id="rombel-print-sheet"
        className="bg-white border border-[#dce6f5] rounded-2xl shadow-[0_2px_12px_rgba(21,65,146,0.04)] p-5 sm:p-7 print:border-0 print:shadow-none print:rounded-none print:p-0 space-y-6 text-slate-900"
      >
        {/* Official Kop Surat (Visible on Print Only) */}
        <header className="hidden print:block pb-2 text-black">
          <div className="flex items-center gap-4 px-2">
            <div className="w-[82px] h-[98px] shrink-0 flex items-center justify-center bg-white">
              <img
                src={kopResolved.logoKiriDataUrl || logoKop}
                alt={`Logo ${kopResolved.instansiInduk}`}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex-1 text-center leading-tight">
              <p className="text-[15px] font-normal tracking-[0.02em] uppercase">
                {kopResolved.instansiInduk}
              </p>
              <p className="text-[20px] font-bold tracking-[0.02em] uppercase mt-0.5">
                {kopResolved.dinasPendidikan}
              </p>
              <h1 className="text-[17.5px] font-bold tracking-[0.015em] uppercase mt-0.5">
                {kopResolved.namaSekolahKop}
              </h1>
              <p className="text-[11.5px] font-normal mt-1 leading-snug">
                {kopResolved.alamatKop || kopAddress || fullAddress || '-'}
              </p>
              {kopResolved.kontakKop && (
                <p className="text-[11.5px] font-normal leading-snug">
                  {kopResolved.kontakKop}
                </p>
              )}
            </div>
            {kopResolved.logoKananDataUrl ? (
              <div className="w-[82px] h-[98px] shrink-0 flex items-center justify-center bg-white">
                <img
                  src={kopResolved.logoKananDataUrl}
                  alt="Logo Sekolah"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : null}
          </div>
          <div className="mt-2.5 space-y-[2.5px] w-full print:block">
            <div className="w-full h-0 border-t-[3.5px] border-black" />
            <div className="w-full h-0 border-t border-black" />
          </div>
        </header>

        {/* Print Title */}
        <div className="hidden print:block text-center space-y-1">
          <h2 className="text-base font-extrabold tracking-wide uppercase underline underline-offset-4">
            Daftar Rombongan Belajar
          </h2>
          <p className="text-xs text-slate-600 tabular-nums">
            NPSN {profile.npsn || '-'} · Tahun Pelajaran {profile.tahunPelajaran || '-'} (
            {profile.semester || '-'})
          </p>
        </div>

        {/* KPI Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden print:rounded-none">
          <div className="p-3.5 text-center bg-white">
            <div className="text-[11px] text-slate-500">Total Rombel</div>
            <div className="text-xl font-extrabold text-[#17469e] tabular-nums mt-0.5 print:text-slate-900">
              {totals.totalRombel}
            </div>
            <div className="text-[11px] text-slate-500">Kelas aktif</div>
          </div>
          <div className="p-3.5 text-center bg-white">
            <div className="text-[11px] text-slate-500">Total Peserta Didik</div>
            <div className="text-xl font-extrabold text-[#17469e] tabular-nums mt-0.5 print:text-slate-900">
              {totals.totalSiswa}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              L {totals.totalL} · P {totals.totalP}
            </div>
          </div>
          <div className="p-3.5 text-center bg-white">
            <div className="text-[11px] text-slate-500">Rata-rata / Rombel</div>
            <div className="text-xl font-extrabold text-[#17469e] tabular-nums mt-0.5 print:text-slate-900">
              {totals.rataRataPerRombel}
            </div>
            <div className="text-[11px] text-slate-500">Siswa per kelas</div>
          </div>
          <div className="p-3.5 text-center bg-white">
            <div className="text-[11px] text-slate-500">Wali Kelas Terisi</div>
            <div className="text-xl font-extrabold text-[#139c64] tabular-nums mt-0.5 print:text-slate-900">
              {totals.withWaliKelas} / {totals.totalRombel}
            </div>
            <div className="text-[11px] text-slate-500">Rombel lengkap</div>
          </div>
        </section>

        {/* Rombel Table */}
        {filteredRows.length === 0 ? (
          <div className="text-center py-12 px-4 border border-dashed border-slate-200 rounded-xl space-y-3">
            <Layers className="w-8 h-8 text-slate-300 mx-auto" />
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                {mergedRows.length === 0
                  ? 'Belum ada data rombongan belajar'
                  : 'Tidak ada rombel yang cocok dengan filter'}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {mergedRows.length === 0
                  ? 'Tarik data rombel dari Koneksi Dapodik, tambahkan secara manual, atau pastikan data kelas pada Master Data Siswa sudah terisi.'
                  : 'Coba ubah kata kunci pencarian atau pilih "Semua Tingkat".'}
              </p>
            </div>
            {mergedRows.length === 0 && canEdit && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 print:hidden">
                <button
                  type="button"
                  onClick={openAddModal}
                  className="px-4 py-2 bg-[#17469e] hover:bg-[#10357a] text-white text-xs font-bold rounded-xl cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Rombel Pertama</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl print:rounded-none">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                  <th className="py-2.5 px-3 text-center w-10">No</th>
                  <th className="py-2.5 px-3 text-left">Nama Rombel</th>
                  <th className="py-2.5 px-3 text-left">Tingkat</th>
                  <th className="py-2.5 px-3 text-left">Wali Kelas</th>
                  <th className="py-2.5 px-3 text-left hidden md:table-cell print:table-cell">
                    Kurikulum
                  </th>
                  <th className="py-2.5 px-3 text-left hidden sm:table-cell print:table-cell">
                    Ruang
                  </th>
                  <th className="py-2.5 px-2.5 text-right tabular-nums">L</th>
                  <th className="py-2.5 px-2.5 text-right tabular-nums">P</th>
                  <th className="py-2.5 px-3 text-right tabular-nums">Jumlah</th>
                  <th className="py-2.5 px-3 text-left print:hidden">Sumber</th>
                  <th className="py-2.5 px-3 text-right print:hidden">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRows.map((row, idx) => {
                  const isSavedInList = rombelList.some((r) => r.id === row.id);
                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-[#f6f9fe] transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        <button
                          type="button"
                          onClick={() => {
                            setStudentSearch('');
                            setSelectedRombel(row);
                          }}
                          className="hover:text-[#17469e] hover:underline text-left cursor-pointer print:hidden"
                        >
                          {row.nama}
                        </button>
                        <span className="hidden print:inline">{row.nama}</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {row.tingkat}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {row.waliKelas}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 hidden md:table-cell print:table-cell">
                        {row.kurikulum}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 hidden sm:table-cell print:table-cell whitespace-nowrap">
                        {row.ruang}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-slate-600 tabular-nums">
                        {row.siswaL}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-slate-600 tabular-nums">
                        {row.siswaP}
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold text-[#17469e] tabular-nums print:text-slate-900">
                        {row.totalDisplay}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] font-semibold print:hidden whitespace-nowrap">
                        <span
                          className={
                            row.sumber === 'Dapodik'
                              ? 'text-[#17469e]'
                              : row.sumber === 'Manual'
                              ? 'text-[#139c64]'
                              : 'text-slate-500'
                          }
                        >
                          {row.sumber}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right print:hidden whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setStudentSearch('');
                              setSelectedRombel(row);
                            }}
                            title="Lihat daftar siswa rombel"
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-[#e8f0fe] hover:text-[#17469e] transition-colors cursor-pointer"
                          >
                            <Users className="w-3.5 h-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              title="Edit detail rombel"
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-[#e8f0fe] hover:text-[#17469e] transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canEdit && isSavedInList && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              title="Hapus rombel tersimpan"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                  <td colSpan={6} className="py-2.5 px-3 text-right hidden md:table-cell print:table-cell">
                    Total ({filteredRows.length} Rombel)
                  </td>
                  <td colSpan={5} className="py-2.5 px-3 text-right hidden sm:table-cell md:hidden print:hidden">
                    Total ({filteredRows.length} Rombel)
                  </td>
                  <td colSpan={4} className="py-2.5 px-3 text-right sm:hidden print:hidden">
                    Total
                  </td>
                  <td className="py-2.5 px-2.5 text-right tabular-nums">
                    {filteredRows.reduce((sum, r) => sum + r.siswaL, 0)}
                  </td>
                  <td className="py-2.5 px-2.5 text-right tabular-nums">
                    {filteredRows.reduce((sum, r) => sum + r.siswaP, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#17469e] tabular-nums print:text-slate-900">
                    {filteredRows.reduce((sum, r) => sum + r.totalDisplay, 0)}
                  </td>
                  <td colSpan={2} className="print:hidden" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Print Signature Block */}
        <section className="hidden print:block pt-8 break-inside-avoid">
          <div className="ml-auto w-72 text-center text-xs space-y-1">
            <p className="text-slate-800">
              {resolveKabupatenTtd(profile)}, {tanggalTtdFormatted}
            </p>
            <p className="font-semibold text-slate-900">
              {kepalaSekolah.jabatan || 'Kepala Sekolah'}
            </p>
            <p className="text-[11px] text-slate-600">{profile.namaSekolah}</p>
            <div className="h-20 flex items-center justify-center">
              <span className="text-[10px] text-slate-300 italic">(Tanda Tangan &amp; Stempel)</span>
            </div>
            <p className="font-extrabold text-slate-950 underline underline-offset-4">
              {kepalaSekolah.nama}
            </p>
            <p className="font-mono text-[11px] text-slate-700 tabular-nums">
              NIP. {kepalaSekolah.nip || '-'}
            </p>
            {kepalaSekolah.pangkat && (
              <p className="text-[11px] text-slate-600">{kepalaSekolah.pangkat}</p>
            )}
          </div>
        </section>
      </article>

      {/* Modal: Detail Anggota Rombel */}
      {selectedRombel && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`Anggota rombel ${selectedRombel.nama}`}
        >
          <div className="bg-white border border-[#dce6f5] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Anggota {selectedRombel.nama}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Wali Kelas: {selectedRombel.waliKelas} · Ruang: {selectedRombel.ruang} ·{' '}
                  {selectedRombel.siswaCountLive} siswa terdaftar (L {selectedRombel.siswaL} / P{' '}
                  {selectedRombel.siswaP})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRombel(null)}
                className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup daftar anggota"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2.5 bg-slate-50/70">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Cari nama siswa, NISN, atau NIS..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#17469e]/15 focus:border-[#17469e]"
                />
              </div>
              <button
                type="button"
                onClick={() => handleDownloadClassRosterPdf(selectedRombel)}
                disabled={isExportingPdf || selectedRombel.siswaCountLive === 0}
                className="px-3.5 py-2 bg-[#17469e] hover:bg-[#10357a] disabled:opacity-50 text-white text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Unduh PDF Kelas</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {selectedStudents.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  {selectedRombel.siswaCountLive === 0
                    ? 'Belum ada data peserta didik pada Master Data Siswa yang cocok dengan nama rombel ini.'
                    : 'Tidak ada peserta didik yang cocok dengan pencarian.'}
                </p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                        <th className="py-2 px-3 text-center w-10">No</th>
                        <th className="py-2 px-3 text-left">Nama Peserta Didik</th>
                        <th className="py-2 px-2.5 text-center w-12">JK</th>
                        <th className="py-2 px-3 text-left">NISN</th>
                        <th className="py-2 px-3 text-left">NIPD / NIS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedStudents.map((s, idx) => (
                        <tr key={s.nisn || s.nis || `${s.nama}-${idx}`}>
                          <td className="py-2 px-3 text-center text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900">{s.nama}</td>
                          <td className="py-2 px-2.5 text-center font-semibold text-slate-700">
                            {s.jenisKelamin}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 tabular-nums">
                            {s.nisn || '-'}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 tabular-nums">
                            {s.nipd || s.nis || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Tambah / Edit Rombel */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={formState.id ? 'Edit rombel' : 'Tambah rombel baru'}
        >
          <form
            onSubmit={handleSaveForm}
            className="bg-white border border-[#dce6f5] rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                {formState.id ? 'Edit Rombongan Belajar' : 'Tambah Rombongan Belajar'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {formError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 font-medium">
                  {formError}
                </div>
              )}
              <div>
                <label htmlFor="rb-nama" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Rombel
                </label>
                <input
                  id="rb-nama"
                  type="text"
                  required
                  placeholder="Contoh: Kelas 1 atau Kelas 1A"
                  value={formState.nama}
                  onChange={(e) => setFormState((prev) => ({ ...prev, nama: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/15 focus:border-[#17469e]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rb-tingkat" className="block text-xs font-semibold text-slate-700 mb-1">
                    Tingkat
                  </label>
                  <input
                    id="rb-tingkat"
                    type="text"
                    list="rb-tingkat-options"
                    placeholder="Kelas 1"
                    value={formState.tingkat}
                    onChange={(e) => setFormState((prev) => ({ ...prev, tingkat: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/15 focus:border-[#17469e]"
                  />
                  <datalist id="rb-tingkat-options">
                    {['Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6'].map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label htmlFor="rb-ruang" className="block text-xs font-semibold text-slate-700 mb-1">
                    Ruang Kelas
                  </label>
                  <input
                    id="rb-ruang"
                    type="text"
                    placeholder="R. 1A"
                    value={formState.ruang}
                    onChange={(e) => setFormState((prev) => ({ ...prev, ruang: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/15 focus:border-[#17469e]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="rb-wali" className="block text-xs font-semibold text-slate-700 mb-1">
                  Wali Kelas
                </label>
                <input
                  id="rb-wali"
                  type="text"
                  list="rb-guru-options"
                  placeholder="Pilih atau ketik nama wali kelas"
                  value={formState.waliKelas}
                  onChange={(e) => setFormState((prev) => ({ ...prev, waliKelas: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/15 focus:border-[#17469e]"
                />
                <datalist id="rb-guru-options">
                  {activeGuruNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="rb-kurikulum" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kurikulum
                </label>
                <input
                  id="rb-kurikulum"
                  type="text"
                  placeholder="Kurikulum Merdeka"
                  value={formState.kurikulum}
                  onChange={(e) => setFormState((prev) => ({ ...prev, kurikulum: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/15 focus:border-[#17469e]"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-[#17469e] hover:bg-[#10357a] rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Rombel</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Konfirmasi Hapus Rombel */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-sm p-5 space-y-4">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Hapus Data Rombel?</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Metadata rombel <strong>{deleteTarget.nama}</strong> akan dihapus dari daftar
                tersimpan. Data siswa di Master Data Siswa tidak akan terhapus.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
