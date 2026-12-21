import React, { useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Building2,
  Printer,
  Edit3,
  Save,
  X,
  FileDown,
  Plug,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import { Guru, ProfilSekolah, RombelRingkas, Siswa } from '../types';
import {
  buildRombelSummaryFromSiswa,
  detectKepalaSekolah,
  formatFullAddress,
  formatTanggalIndonesia,
  resolveEffectiveKepalaSekolah,
  validateProfilSekolah,
} from '../utils/schoolProfile';

interface ProfilSekolahViewProps {
  profile: ProfilSekolah;
  onSaveProfile: (updated: ProfilSekolah) => void;
  siswaList: Siswa[];
  guruList: Guru[];
  rombelList: RombelRingkas[];
  currentUserRole?: string;
  onNavigateToDapodik?: () => void;
}

const logoIcon = '/ICON.png';

export default function ProfilSekolahView({
  profile,
  onSaveProfile,
  siswaList,
  guruList,
  rombelList,
  currentUserRole,
  onNavigateToDapodik,
}: ProfilSekolahViewProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<ProfilSekolah>(profile);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [includeRombelInPrint, setIncludeRombelInPrint] = useState(true);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const canEdit = currentUserRole !== 'Guru';

  const guruAktifList = useMemo(
    () => guruList.filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif'),
    [guruList]
  );

  const guruAktifCount = guruAktifList.length;
  const siswaCount = siswaList.length;
  const siswaLaki = useMemo(
    () => siswaList.filter((s) => s.jenisKelamin === 'L').length,
    [siswaList]
  );
  const siswaPerempuan = useMemo(
    () => siswaList.filter((s) => s.jenisKelamin === 'P').length,
    [siswaList]
  );

  const effectiveRombel = useMemo(() => {
    if (rombelList.length > 0) return rombelList;
    return buildRombelSummaryFromSiswa(siswaList);
  }, [rombelList, siswaList]);

  const rasioGuruSiswa = useMemo(() => {
    if (guruAktifCount === 0) return '-';
    return `1 : ${Math.round(siswaCount / guruAktifCount)}`;
  }, [guruAktifCount, siswaCount]);

  const activeProfile = isEditing ? draft : profile;
  const detectedPrincipal = useMemo(() => detectKepalaSekolah(guruList), [guruList]);
  const kepalaSekolah = useMemo(
    () => resolveEffectiveKepalaSekolah(activeProfile, guruList),
    [activeProfile, guruList]
  );

  const fullAddress = useMemo(() => formatFullAddress(activeProfile), [activeProfile]);
  const tanggalTtdFormatted = useMemo(
    () => formatTanggalIndonesia(activeProfile.tanggalTandaTangan),
    [activeProfile.tanggalTandaTangan]
  );

  const startEdit = () => {
    setDraft({ ...profile });
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setDraft(profile);
    setErrorMsg(null);
    setIsEditing(false);
  };

  const updateField = <K extends keyof ProfilSekolah>(key: K, value: ProfilSekolah[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleAutoFillPrincipal = () => {
    if (!detectedPrincipal) {
      setErrorMsg('Belum ditemukan data guru dengan jenis PTK atau tugas tambahan Kepala Sekolah.');
      return;
    }
    setErrorMsg(null);
    setDraft((prev) => ({
      ...prev,
      namaKepalaSekolah: detectedPrincipal.nama,
      nipKepalaSekolah:
        detectedPrincipal.nip && detectedPrincipal.nip !== '-' ? detectedPrincipal.nip : '',
      pangkatKepalaSekolah:
        detectedPrincipal.pangkatGolongan ||
        (detectedPrincipal.golongan && detectedPrincipal.golongan !== '-'
          ? detectedPrincipal.golongan
          : ''),
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const validationError = validateProfilSekolah(draft);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    onSaveProfile({
      ...draft,
      sumberData: draft.sumberData || 'Manual',
      updatedAt: new Date().toISOString(),
    });
    setIsEditing(false);
    setSuccessMsg('Profil sekolah berhasil disimpan dan siap dicetak.');
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handlePrint = () => {
    setErrorMsg(null);
    window.print();
  };

  const handleDownloadPdf = () => {
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginX = 16;

      // Kop Surat Resmi
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text((profile.instansiInduk || 'PEMERINTAH KABUPATEN').toUpperCase(), pageWidth / 2, 16, {
        align: 'center',
      });
      doc.text((profile.dinasPendidikan || 'DINAS PENDIDIKAN').toUpperCase(), pageWidth / 2, 21, {
        align: 'center',
      });
      doc.setFontSize(14);
      doc.text((profile.namaSekolah || 'NAMA SEKOLAH').toUpperCase(), pageWidth / 2, 27, {
        align: 'center',
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const subLine = [
        fullAddress,
        profile.telepon ? `Telp. ${profile.telepon}` : '',
        profile.email ? `Email: ${profile.email}` : '',
      ]
        .filter(Boolean)
        .join('  ·  ');
      const wrappedSub = doc.splitTextToSize(subLine || '-', pageWidth - marginX * 2);
      doc.text(wrappedSub, pageWidth / 2, 32, { align: 'center' });

      const lineY = 32 + wrappedSub.length * 4 + 1;
      doc.setLineWidth(0.8);
      doc.line(marginX, lineY, pageWidth - marginX, lineY);
      doc.setLineWidth(0.25);
      doc.line(marginX, lineY + 1.2, pageWidth - marginX, lineY + 1.2);

      // Judul Dokumen
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('PROFIL SATUAN PENDIDIKAN', pageWidth / 2, lineY + 9, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(
        `NPSN: ${profile.npsn || '-'}  ·  Tahun Pelajaran ${profile.tahunPelajaran || '-'} (${profile.semester || '-'})`,
        pageWidth / 2,
        lineY + 14,
        { align: 'center' }
      );

      let cursorY = lineY + 19;

      // Tabel 1: Identitas Satuan Pendidikan
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['1. IDENTITAS SATUAN PENDIDIKAN', '']],
        body: [
          ['Nama Sekolah', profile.namaSekolah || '-'],
          ['NPSN / NSS', `${profile.npsn || '-'} / ${profile.nss || '-'}`],
          ['Bentuk Pendidikan / Status', `${profile.bentukPendidikan || '-'} / ${profile.statusSekolah || '-'}`],
          ['Akreditasi', profile.akreditasi || '-'],
          ['Kurikulum', profile.kurikulum || '-'],
          ['Tahun Pelajaran / Semester', `${profile.tahunPelajaran || '-'} (${profile.semester || '-'})`],
          ['SK Pendirian Sekolah', `${profile.skPendirian || '-'}${profile.tanggalSkPendirian ? ` (Tgl. ${formatTanggalIndonesia(profile.tanggalSkPendirian)})` : ''}`],
          ['SK Izin Operasional', `${profile.skIzinOperasional || '-'}${profile.tanggalSkIzinOperasional ? ` (Tgl. ${formatTanggalIndonesia(profile.tanggalSkIzinOperasional)})` : ''}`],
          ['Waktu Penyelenggaraan / MBS', `${profile.waktuPenyelenggaraan || '-'} / MBS: ${profile.mbs || '-'}`],
          ['Sumber Listrik / Internet', `${profile.sumberListrik || '-'} / ${profile.aksesInternet || '-'}`],
          ['Luas Tanah', profile.luasTanah || '-'],
        ],
        theme: 'grid',
        headStyles: { fillColor: [23, 70, 158], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59], cellPadding: 2.2 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 62, fillColor: [248, 250, 252] } },
      });

      cursorY = (doc as any).lastAutoTable.finalY + 5;

      // Tabel 2: Alamat & Kontak
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['2. ALAMAT, LOKASI & KONTAK', '']],
        body: [
          ['Alamat Jalan', profile.alamatJalan || '-'],
          ['RT / RW / Dusun', `RT ${profile.rt || '-'} / RW ${profile.rw || '-'}  ·  ${profile.dusun || '-'}`],
          ['Desa / Kelurahan', profile.desaKelurahan || '-'],
          ['Kecamatan', profile.kecamatan || '-'],
          ['Kabupaten / Kota', profile.kabupatenKota || '-'],
          ['Provinsi / Kode Pos', `${profile.provinsi || '-'} / ${profile.kodePos || '-'}`],
          [
            'Koordinat (Lintang, Bujur)',
            profile.lintang || profile.bujur
              ? `${profile.lintang || '-'}, ${profile.bujur || '-'}`
              : '-',
          ],
          ['Telepon / Fax', `${profile.telepon || '-'} / ${profile.fax || '-'}`],
          ['Email / Website', `${profile.email || '-'} / ${profile.website || '-'}`],
        ],
        theme: 'grid',
        headStyles: { fillColor: [23, 70, 158], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59], cellPadding: 2.2 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 62, fillColor: [248, 250, 252] } },
      });

      cursorY = (doc as any).lastAutoTable.finalY + 5;

      // Tabel 3: Rekapitulasi Sumber Daya
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['3. REKAPITULASI PESERTA DIDIK & PTK', '']],
        body: [
          ['Total Peserta Didik', `${siswaCount} siswa (Laki-laki: ${siswaLaki}, Perempuan: ${siswaPerempuan})`],
          ['Total Guru & Tendik Aktif', `${guruAktifCount} orang`],
          ['Jumlah Rombongan Belajar', `${effectiveRombel.length} rombel`],
          ['Rasio Guru : Siswa', rasioGuruSiswa],
        ],
        theme: 'grid',
        headStyles: { fillColor: [23, 70, 158], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59], cellPadding: 2.2 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 62, fillColor: [248, 250, 252] } },
      });

      cursorY = (doc as any).lastAutoTable.finalY + 5;

      // Tabel 4: Rombel (Optional)
      if (includeRombelInPrint && effectiveRombel.length > 0) {
        autoTable(doc, {
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          head: [['No', 'Nama Rombel', 'Tingkat', 'Wali Kelas', 'Kurikulum', 'Jml Siswa']],
          body: effectiveRombel.map((r, i) => [
            String(i + 1),
            r.nama,
            r.tingkat,
            r.waliKelas,
            r.kurikulum,
            String(r.jumlahAnggota),
          ]),
          theme: 'grid',
          headStyles: { fillColor: [23, 70, 158], textColor: 255, fontSize: 8, fontStyle: 'bold' },
          bodyStyles: { fontSize: 8, textColor: [30, 41, 59], cellPadding: 2 },
          columnStyles: {
            0: { halign: 'center', cellWidth: 10 },
            5: { halign: 'center', cellWidth: 20 },
          },
        });
        cursorY = (doc as any).lastAutoTable.finalY + 8;
      } else {
        cursorY += 4;
      }

      // Automatic Form TTD Kepala Sekolah (ensure it fits on page)
      if (cursorY + 46 > pageHeight - 15) {
        doc.addPage();
        cursorY = 22;
      }

      const signX = pageWidth - marginX - 42;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(
        `${profile.kotaTandaTangan || profile.kabupatenKota || '.............'}, ${formatTanggalIndonesia(profile.tanggalTandaTangan)}`,
        signX,
        cursorY,
        { align: 'center' }
      );
      doc.text(
        `${kepalaSekolah.jabatan || 'Kepala Sekolah'}`,
        signX,
        cursorY + 5.5,
        { align: 'center' }
      );
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text('(Tanda Tangan & Stempel)', signX, cursorY + 20, { align: 'center' });
      doc.setTextColor(15, 23, 42);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      const ksName = kepalaSekolah.nama;
      doc.text(ksName, signX, cursorY + 32, { align: 'center' });
      const nameWidth = doc.getTextWidth(ksName);
      doc.setLineWidth(0.35);
      doc.line(signX - nameWidth / 2, cursorY + 33, signX + nameWidth / 2, cursorY + 33);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`NIP. ${kepalaSekolah.nip || '-'}`, signX, cursorY + 37.5, { align: 'center' });
      if (kepalaSekolah.pangkat) {
        doc.setFontSize(8.5);
        doc.text(kepalaSekolah.pangkat, signX, cursorY + 42, { align: 'center' });
      }

      const safeFileName = (profile.namaSekolah || 'profil_sekolah')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      doc.save(`profil_sekolah_${safeFileName}.pdf`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal membuat berkas PDF profil sekolah.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const identitasRows: { label: string; value: string; mono?: boolean }[] = [
    { label: 'Nama Sekolah', value: activeProfile.namaSekolah || '-' },
    { label: 'NPSN', value: activeProfile.npsn || '-', mono: true },
    { label: 'NSS', value: activeProfile.nss || '-', mono: true },
    { label: 'Bentuk Pendidikan', value: activeProfile.bentukPendidikan || '-' },
    { label: 'Status Sekolah', value: activeProfile.statusSekolah || '-' },
    { label: 'Akreditasi', value: activeProfile.akreditasi || '-' },
    { label: 'Kurikulum', value: activeProfile.kurikulum || '-' },
    {
      label: 'Tahun Pelajaran',
      value: `${activeProfile.tahunPelajaran || '-'} (${activeProfile.semester || '-'})`,
    },
    {
      label: 'SK Pendirian Sekolah',
      value: activeProfile.skPendirian
        ? `${activeProfile.skPendirian}${activeProfile.tanggalSkPendirian ? ` · Tgl. ${formatTanggalIndonesia(activeProfile.tanggalSkPendirian)}` : ''}`
        : '-',
    },
    {
      label: 'SK Izin Operasional',
      value: activeProfile.skIzinOperasional
        ? `${activeProfile.skIzinOperasional}${activeProfile.tanggalSkIzinOperasional ? ` · Tgl. ${formatTanggalIndonesia(activeProfile.tanggalSkIzinOperasional)}` : ''}`
        : '-',
    },
    { label: 'Waktu Penyelenggaraan', value: activeProfile.waktuPenyelenggaraan || '-' },
    { label: 'Sumber Listrik / Internet', value: `${activeProfile.sumberListrik || '-'} · ${activeProfile.aksesInternet || '-'}` },
    { label: 'Luas Tanah', value: activeProfile.luasTanah || '-' },
    { label: 'Penyelenggaraan MBS', value: activeProfile.mbs || '-' },
  ];

  const alamatRows: { label: string; value: string; mono?: boolean }[] = [
    { label: 'Alamat Jalan', value: activeProfile.alamatJalan || '-' },
    {
      label: 'RT / RW',
      value:
        activeProfile.rt || activeProfile.rw
          ? `RT ${activeProfile.rt || '-'} / RW ${activeProfile.rw || '-'}`
          : '-',
    },
    { label: 'Dusun', value: activeProfile.dusun || '-' },
    { label: 'Desa / Kelurahan', value: activeProfile.desaKelurahan || '-' },
    { label: 'Kecamatan', value: activeProfile.kecamatan || '-' },
    { label: 'Kabupaten / Kota', value: activeProfile.kabupatenKota || '-' },
    { label: 'Provinsi', value: activeProfile.provinsi || '-' },
    { label: 'Kode Pos', value: activeProfile.kodePos || '-', mono: true },
    {
      label: 'Koordinat',
      value:
        activeProfile.lintang || activeProfile.bujur
          ? `${activeProfile.lintang || '-'}, ${activeProfile.bujur || '-'}`
          : '-',
      mono: true,
    },
    { label: 'Telepon / Fax', value: `${activeProfile.telepon || '-'} · ${activeProfile.fax || '-'}`, mono: true },
    { label: 'Email Sekolah', value: activeProfile.email || '-' },
    { label: 'Website', value: activeProfile.website || '-' },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto" id="profil-sekolah-view">
      {/* Screen Toolbar (Hidden on Print) */}
      <div className="bg-white border border-[#dce6f5] rounded-2xl p-5 shadow-[0_2px_12px_rgba(21,65,146,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#17469e] text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight truncate">
              {profile.namaSekolah || 'Profil Sekolah'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
              <span className="font-mono tabular-nums">NPSN {profile.npsn || '-'}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.bentukPendidikan || 'SD'} {profile.statusSekolah || ''}</span>
              <span aria-hidden="true">·</span>
              <span>Akreditasi {profile.akreditasi || '-'}</span>
              <span aria-hidden="true">·</span>
              <span>Sumber: {profile.sumberData || 'Manual'}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isEditing && canEdit && onNavigateToDapodik && (
            <button
              type="button"
              onClick={onNavigateToDapodik}
              className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plug className="w-3.5 h-3.5 text-[#17469e]" />
              <span>Tarik dari Dapodik</span>
            </button>
          )}
          {!isEditing && canEdit && (
            <button
              type="button"
              onClick={startEdit}
              className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#17469e]" />
              <span>Edit Profil</span>
            </button>
          )}
          {!isEditing && (
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExportingPdf}
              className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5 text-[#139c64]" />
              <span>{isExportingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
            </button>
          )}
          {!isEditing && (
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-[#17469e] hover:bg-[#10357a] text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Profil</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banners (Hidden on Print) */}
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

      {/* Print Options Strip (Hidden on Print) */}
      {!isEditing && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white border border-[#dce6f5] rounded-xl text-xs text-slate-600 print:hidden">
          <span>
            Form tanda tangan Kepala Sekolah ditambahkan otomatis di bagian bawah dokumen cetak dan PDF.
          </span>
          <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeRombelInPrint}
              onChange={(e) => setIncludeRombelInPrint(e.target.checked)}
              className="rounded border-slate-300 text-[#17469e] focus:ring-[#17469e]"
            />
            <span>Sertakan tabel rombongan belajar saat cetak</span>
          </label>
        </div>
      )}

      {/* EDIT FORM MODE */}
      {isEditing ? (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#dce6f5] rounded-2xl p-6 shadow-[0_2px_12px_rgba(21,65,146,0.04)] space-y-8 print:hidden"
        >
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Edit Profil Sekolah &amp; Form TTD</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Perubahan akan langsung diperbarui pada pratinjau cetak dan berkas PDF.
              </p>
            </div>
            <button
              type="button"
              onClick={cancelEdit}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="Batal edit profil sekolah"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Section 1: Identitas */}
          <fieldset className="space-y-4">
            <legend className="text-sm font-bold text-slate-900">1. Identitas Satuan Pendidikan</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="pf-nama" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Sekolah
                </label>
                <input
                  id="pf-nama"
                  type="text"
                  required
                  value={draft.namaSekolah}
                  onChange={(e) => updateField('namaSekolah', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-npsn" className="block text-xs font-semibold text-slate-700 mb-1">
                  NPSN (8 digit)
                </label>
                <input
                  id="pf-npsn"
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={draft.npsn}
                  onChange={(e) => updateField('npsn', e.target.value.replace(/\D/g, '').slice(0, 8))}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-nss" className="block text-xs font-semibold text-slate-700 mb-1">
                  NSS
                </label>
                <input
                  id="pf-nss"
                  type="text"
                  value={draft.nss}
                  onChange={(e) => updateField('nss', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-bentuk" className="block text-xs font-semibold text-slate-700 mb-1">
                  Bentuk Pendidikan
                </label>
                <select
                  id="pf-bentuk"
                  value={draft.bentukPendidikan}
                  onChange={(e) => updateField('bentukPendidikan', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                >
                  <option value="SD">SD</option>
                  <option value="MI">MI</option>
                  <option value="SMP">SMP</option>
                  <option value="MTs">MTs</option>
                  <option value="SMA">SMA</option>
                  <option value="SMK">SMK</option>
                </select>
              </div>
              <div>
                <label htmlFor="pf-status" className="block text-xs font-semibold text-slate-700 mb-1">
                  Status Sekolah
                </label>
                <select
                  id="pf-status"
                  value={draft.statusSekolah}
                  onChange={(e) => updateField('statusSekolah', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                >
                  <option value="Negeri">Negeri</option>
                  <option value="Swasta">Swasta</option>
                </select>
              </div>
              <div>
                <label htmlFor="pf-akreditasi" className="block text-xs font-semibold text-slate-700 mb-1">
                  Akreditasi
                </label>
                <select
                  id="pf-akreditasi"
                  value={draft.akreditasi}
                  onChange={(e) => updateField('akreditasi', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                >
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                  <option value="Belum Terakreditasi">Belum Terakreditasi</option>
                </select>
              </div>
              <div>
                <label htmlFor="pf-kurikulum" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kurikulum
                </label>
                <input
                  id="pf-kurikulum"
                  type="text"
                  value={draft.kurikulum}
                  onChange={(e) => updateField('kurikulum', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-tapel" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tahun Pelajaran
                </label>
                <input
                  id="pf-tapel"
                  type="text"
                  placeholder="2026/2027"
                  value={draft.tahunPelajaran}
                  onChange={(e) => updateField('tahunPelajaran', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-semester" className="block text-xs font-semibold text-slate-700 mb-1">
                  Semester
                </label>
                <select
                  id="pf-semester"
                  value={draft.semester}
                  onChange={(e) => updateField('semester', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
              <div>
                <label htmlFor="pf-sk-pendirian" className="block text-xs font-semibold text-slate-700 mb-1">
                  SK Pendirian Sekolah
                </label>
                <input
                  id="pf-sk-pendirian"
                  type="text"
                  value={draft.skPendirian}
                  onChange={(e) => updateField('skPendirian', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-tgl-pendirian" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal SK Pendirian
                </label>
                <input
                  id="pf-tgl-pendirian"
                  type="date"
                  value={draft.tanggalSkPendirian}
                  onChange={(e) => updateField('tanggalSkPendirian', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-sk-izin" className="block text-xs font-semibold text-slate-700 mb-1">
                  SK Izin Operasional
                </label>
                <input
                  id="pf-sk-izin"
                  type="text"
                  value={draft.skIzinOperasional}
                  onChange={(e) => updateField('skIzinOperasional', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-tgl-izin" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal SK Izin Operasional
                </label>
                <input
                  id="pf-tgl-izin"
                  type="date"
                  value={draft.tanggalSkIzinOperasional}
                  onChange={(e) => updateField('tanggalSkIzinOperasional', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-luas" className="block text-xs font-semibold text-slate-700 mb-1">
                  Luas Tanah
                </label>
                <input
                  id="pf-luas"
                  type="text"
                  placeholder="Contoh: 1.500 m²"
                  value={draft.luasTanah}
                  onChange={(e) => updateField('luasTanah', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-waktu" className="block text-xs font-semibold text-slate-700 mb-1">
                  Waktu Penyelenggaraan
                </label>
                <input
                  id="pf-waktu"
                  type="text"
                  value={draft.waktuPenyelenggaraan}
                  onChange={(e) => updateField('waktuPenyelenggaraan', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-listrik" className="block text-xs font-semibold text-slate-700 mb-1">
                  Sumber Listrik
                </label>
                <input
                  id="pf-listrik"
                  type="text"
                  value={draft.sumberListrik}
                  onChange={(e) => updateField('sumberListrik', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-internet" className="block text-xs font-semibold text-slate-700 mb-1">
                  Akses Internet
                </label>
                <input
                  id="pf-internet"
                  type="text"
                  value={draft.aksesInternet}
                  onChange={(e) => updateField('aksesInternet', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
            </div>
          </fieldset>

          {/* Section 2: Alamat & Kontak */}
          <fieldset className="space-y-4 pt-6 border-t border-slate-100">
            <legend className="text-sm font-bold text-slate-900">2. Alamat, Lokasi &amp; Kontak</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="pf-alamat" className="block text-xs font-semibold text-slate-700 mb-1">
                  Alamat Jalan
                </label>
                <input
                  id="pf-alamat"
                  type="text"
                  value={draft.alamatJalan}
                  onChange={(e) => updateField('alamatJalan', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pf-rt" className="block text-xs font-semibold text-slate-700 mb-1">
                    RT
                  </label>
                  <input
                    id="pf-rt"
                    type="text"
                    value={draft.rt}
                    onChange={(e) => updateField('rt', e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div>
                  <label htmlFor="pf-rw" className="block text-xs font-semibold text-slate-700 mb-1">
                    RW
                  </label>
                  <input
                    id="pf-rw"
                    type="text"
                    value={draft.rw}
                    onChange={(e) => updateField('rw', e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="pf-dusun" className="block text-xs font-semibold text-slate-700 mb-1">
                  Dusun
                </label>
                <input
                  id="pf-dusun"
                  type="text"
                  value={draft.dusun}
                  onChange={(e) => updateField('dusun', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-desa" className="block text-xs font-semibold text-slate-700 mb-1">
                  Desa / Kelurahan
                </label>
                <input
                  id="pf-desa"
                  type="text"
                  value={draft.desaKelurahan}
                  onChange={(e) => updateField('desaKelurahan', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-kec" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kecamatan
                </label>
                <input
                  id="pf-kec"
                  type="text"
                  value={draft.kecamatan}
                  onChange={(e) => updateField('kecamatan', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-kab" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kabupaten / Kota
                </label>
                <input
                  id="pf-kab"
                  type="text"
                  value={draft.kabupatenKota}
                  onChange={(e) => updateField('kabupatenKota', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-prov" className="block text-xs font-semibold text-slate-700 mb-1">
                  Provinsi
                </label>
                <input
                  id="pf-prov"
                  type="text"
                  value={draft.provinsi}
                  onChange={(e) => updateField('provinsi', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-kodepos" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kode Pos
                </label>
                <input
                  id="pf-kodepos"
                  type="text"
                  value={draft.kodePos}
                  onChange={(e) => updateField('kodePos', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-lintang" className="block text-xs font-semibold text-slate-700 mb-1">
                  Lintang
                </label>
                <input
                  id="pf-lintang"
                  type="text"
                  value={draft.lintang}
                  onChange={(e) => updateField('lintang', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-bujur" className="block text-xs font-semibold text-slate-700 mb-1">
                  Bujur
                </label>
                <input
                  id="pf-bujur"
                  type="text"
                  value={draft.bujur}
                  onChange={(e) => updateField('bujur', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-telp" className="block text-xs font-semibold text-slate-700 mb-1">
                  No. Telepon
                </label>
                <input
                  id="pf-telp"
                  type="text"
                  value={draft.telepon}
                  onChange={(e) => updateField('telepon', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Sekolah
                </label>
                <input
                  id="pf-email"
                  type="email"
                  value={draft.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-website" className="block text-xs font-semibold text-slate-700 mb-1">
                  Website
                </label>
                <input
                  id="pf-website"
                  type="text"
                  value={draft.website}
                  onChange={(e) => updateField('website', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
            </div>
          </fieldset>

          {/* Section 3: Kop Surat & Form TTD Kepala Sekolah */}
          <fieldset className="space-y-4 pt-6 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-bold text-slate-900">
                3. Kop Surat &amp; Form TTD Kepala Sekolah
              </legend>
              {detectedPrincipal && (
                <button
                  type="button"
                  onClick={handleAutoFillPrincipal}
                  className="px-3 py-1.5 bg-[#f1f6fc] hover:bg-blue-100 text-[#17469e] rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Ambil Kepala Sekolah dari Daftar Guru</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pf-instansi" className="block text-xs font-semibold text-slate-700 mb-1">
                  Instansi Induk (Kop)
                </label>
                <input
                  id="pf-instansi"
                  type="text"
                  value={draft.instansiInduk}
                  onChange={(e) => updateField('instansiInduk', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-dinas" className="block text-xs font-semibold text-slate-700 mb-1">
                  Dinas (Kop)
                </label>
                <input
                  id="pf-dinas"
                  type="text"
                  value={draft.dinasPendidikan}
                  onChange={(e) => updateField('dinasPendidikan', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-jabatan" className="block text-xs font-semibold text-slate-700 mb-1">
                  Jabatan Penandatangan
                </label>
                <input
                  id="pf-jabatan"
                  type="text"
                  value={draft.jabatanPenandatangan}
                  onChange={(e) => updateField('jabatanPenandatangan', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-ks-nama" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Kepala Sekolah
                </label>
                <input
                  id="pf-ks-nama"
                  type="text"
                  placeholder={detectedPrincipal ? detectedPrincipal.nama : 'Nama lengkap & gelar'}
                  value={draft.namaKepalaSekolah}
                  onChange={(e) => updateField('namaKepalaSekolah', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-ks-nip" className="block text-xs font-semibold text-slate-700 mb-1">
                  NIP Kepala Sekolah
                </label>
                <input
                  id="pf-ks-nip"
                  type="text"
                  placeholder={detectedPrincipal?.nip || '19xxxxxxxxxxxxxx'}
                  value={draft.nipKepalaSekolah}
                  onChange={(e) => updateField('nipKepalaSekolah', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-ks-pangkat" className="block text-xs font-semibold text-slate-700 mb-1">
                  Pangkat / Golongan
                </label>
                <input
                  id="pf-ks-pangkat"
                  type="text"
                  placeholder="Contoh: Pembina / IV/a"
                  value={draft.pangkatKepalaSekolah}
                  onChange={(e) => updateField('pangkatKepalaSekolah', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-kota-ttd" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kota Titimangsa
                </label>
                <input
                  id="pf-kota-ttd"
                  type="text"
                  value={draft.kotaTandaTangan}
                  onChange={(e) => updateField('kotaTandaTangan', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-tgl-ttd" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Tanda Tangan
                </label>
                <input
                  id="pf-tgl-ttd"
                  type="date"
                  value={draft.tanggalTandaTangan}
                  onChange={(e) => updateField('tanggalTandaTangan', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
            </div>
          </fieldset>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={cancelEdit}
              className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold text-white bg-[#17469e] hover:bg-[#10357a] rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Profil Sekolah</span>
            </button>
          </div>
        </form>
      ) : (
        /* PRINTABLE OFFICIAL DOCUMENT SHEET */
        <article
          id="profil-sekolah-print-sheet"
          className="bg-white border border-[#dce6f5] rounded-2xl shadow-[0_2px_12px_rgba(21,65,146,0.04)] p-6 sm:p-10 print:border-0 print:shadow-none print:rounded-none print:p-0 space-y-7 text-slate-900"
        >
          {/* Kop Surat Resmi */}
          <header className="flex items-center gap-4 pb-4 border-b-4 border-double border-slate-900">
            <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-slate-200 bg-white flex items-center justify-center print:w-16 print:h-16">
              <img
                src={logoIcon}
                alt={`Logo ${activeProfile.namaSekolah}`}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="flex-1 text-center pr-0 sm:pr-16">
              <p className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                {activeProfile.instansiInduk || 'Pemerintah Kabupaten'}
              </p>
              <p className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                {activeProfile.dinasPendidikan || 'Dinas Pendidikan'}
              </p>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950 uppercase mt-0.5">
                {activeProfile.namaSekolah || 'UPTD SDN LOMBANG LAOK 1'}
              </h1>
              <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                {fullAddress || '-'}
                {activeProfile.telepon ? ` · Telp. ${activeProfile.telepon}` : ''}
                {activeProfile.email ? ` · Email: ${activeProfile.email}` : ''}
              </p>
            </div>
          </header>

          {/* Judul Dokumen */}
          <div className="text-center space-y-1">
            <h2 className="text-base font-extrabold tracking-wide uppercase underline underline-offset-4">
              Profil Satuan Pendidikan
            </h2>
            <p className="text-xs text-slate-600 tabular-nums">
              NPSN {activeProfile.npsn || '-'} · Tahun Pelajaran {activeProfile.tahunPelajaran || '-'} ({activeProfile.semester || '-'})
            </p>
          </div>

          {/* Ringkasan KPI Bar */}
          <section className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden print:rounded-none">
            <div className="p-3.5 text-center">
              <div className="text-xs text-slate-500">Peserta Didik</div>
              <div className="text-xl font-extrabold text-[#17469e] tabular-nums mt-0.5 print:text-slate-900">
                {siswaCount}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                L {siswaLaki} · P {siswaPerempuan}
              </div>
            </div>
            <div className="p-3.5 text-center">
              <div className="text-xs text-slate-500">Guru &amp; Tendik Aktif</div>
              <div className="text-xl font-extrabold text-[#17469e] tabular-nums mt-0.5 print:text-slate-900">
                {guruAktifCount}
              </div>
              <div className="text-[11px] text-slate-500">Orang aktif</div>
            </div>
            <div className="p-3.5 text-center">
              <div className="text-xs text-slate-500">Rombongan Belajar</div>
              <div className="text-xl font-extrabold text-[#17469e] tabular-nums mt-0.5 print:text-slate-900">
                {effectiveRombel.length}
              </div>
              <div className="text-[11px] text-slate-500">
                {rombelList.length > 0 ? 'Data Dapodik' : 'Dari Master Siswa'}
              </div>
            </div>
            <div className="p-3.5 text-center">
              <div className="text-xs text-slate-500">Rasio Guru : Siswa</div>
              <div className="text-xl font-extrabold text-[#17469e] tabular-nums mt-0.5 print:text-slate-900">
                {rasioGuruSiswa}
              </div>
              <div className="text-[11px] text-slate-500">Proporsi ideal</div>
            </div>
          </section>

          {/* 1. Identitas Satuan Pendidikan */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900 pb-1.5 border-b border-slate-200">
              1. Identitas Satuan Pendidikan
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
              <table className="w-full text-xs border-collapse">
                <tbody>
                  {identitasRows.slice(0, 7).map((row) => (
                    <tr key={row.label} className="border-b border-slate-100">
                      <td className="py-2 pr-3 text-slate-500 w-44 align-top">{row.label}</td>
                      <td className="py-2 px-1 text-slate-400 w-3 align-top">:</td>
                      <td
                        className={`py-2 font-semibold text-slate-900 align-top ${
                          row.mono ? 'font-mono tabular-nums' : ''
                        }`}
                      >
                        {row.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table className="w-full text-xs border-collapse">
                <tbody>
                  {identitasRows.slice(7).map((row) => (
                    <tr key={row.label} className="border-b border-slate-100">
                      <td className="py-2 pr-3 text-slate-500 w-44 align-top">{row.label}</td>
                      <td className="py-2 px-1 text-slate-400 w-3 align-top">:</td>
                      <td
                        className={`py-2 font-semibold text-slate-900 align-top ${
                          row.mono ? 'font-mono tabular-nums' : ''
                        }`}
                      >
                        {row.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 2. Alamat, Lokasi & Kontak */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900 pb-1.5 border-b border-slate-200">
              2. Alamat, Lokasi &amp; Kontak Sekolah
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
              <table className="w-full text-xs border-collapse">
                <tbody>
                  {alamatRows.slice(0, 6).map((row) => (
                    <tr key={row.label} className="border-b border-slate-100">
                      <td className="py-2 pr-3 text-slate-500 w-44 align-top">{row.label}</td>
                      <td className="py-2 px-1 text-slate-400 w-3 align-top">:</td>
                      <td
                        className={`py-2 font-semibold text-slate-900 align-top ${
                          row.mono ? 'font-mono tabular-nums' : ''
                        }`}
                      >
                        {row.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table className="w-full text-xs border-collapse">
                <tbody>
                  {alamatRows.slice(6).map((row) => (
                    <tr key={row.label} className="border-b border-slate-100">
                      <td className="py-2 pr-3 text-slate-500 w-44 align-top">{row.label}</td>
                      <td className="py-2 px-1 text-slate-400 w-3 align-top">:</td>
                      <td
                        className={`py-2 font-semibold text-slate-900 break-words align-top ${
                          row.mono ? 'font-mono tabular-nums' : ''
                        }`}
                      >
                        {row.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. Ringkasan Rombongan Belajar */}
          <section
            className={`space-y-2.5 ${includeRombelInPrint ? '' : 'print:hidden'}`}
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
              <h3 className="text-sm font-extrabold text-slate-900">
                3. Rekapitulasi Rombongan Belajar
              </h3>
              <span className="text-[11px] text-slate-500">
                {effectiveRombel.length} rombel ·{' '}
                {rombelList.length > 0 ? 'Sumber: Dapodik' : 'Sumber: Master Data Siswa'}
              </span>
            </div>

            {effectiveRombel.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                Belum ada data rombongan belajar. Tarik data melalui menu Koneksi Dapodik atau tambahkan data siswa.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                      <th className="py-2 px-3 text-center w-10 border-r border-slate-200">No</th>
                      <th className="py-2 px-3 text-left border-r border-slate-200">Nama Rombel</th>
                      <th className="py-2 px-3 text-left border-r border-slate-200">Tingkat</th>
                      <th className="py-2 px-3 text-left border-r border-slate-200">Wali Kelas</th>
                      <th className="py-2 px-3 text-left border-r border-slate-200">Kurikulum</th>
                      <th className="py-2 px-3 text-right">Jumlah Siswa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {effectiveRombel.map((r, idx) => (
                      <tr key={r.id}>
                        <td className="py-2 px-3 text-center text-slate-500 tabular-nums border-r border-slate-200">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900 border-r border-slate-200">
                          {r.nama}
                        </td>
                        <td className="py-2 px-3 text-slate-700 border-r border-slate-200">
                          {r.tingkat}
                        </td>
                        <td className="py-2 px-3 text-slate-700 border-r border-slate-200">
                          {r.waliKelas}
                        </td>
                        <td className="py-2 px-3 text-slate-600 border-r border-slate-200">
                          {r.kurikulum}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold tabular-nums text-slate-900">
                          {r.jumlahAnggota}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 4. Form Tanda Tangan Kepala Sekolah (Otomatis Muncul Saat Cetak & Pratinjau) */}
          <section
            id="form-ttd-kepala-sekolah"
            className="pt-6 mt-4 border-t border-dashed border-slate-200 print:border-t-0 break-inside-avoid"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
              {/* Info sumber data (hidden on print) */}
              <div className="text-[11px] text-slate-500 space-y-1 max-w-sm print:hidden">
                <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <UserCheck className="w-3.5 h-3.5 text-[#17469e]" />
                  <span>Form Tanda Tangan Kepala Sekolah (Otomatis)</span>
                </div>
                <p>
                  {kepalaSekolah.source === 'profile'
                    ? 'Menggunakan data Kepala Sekolah dari pengaturan Profil Sekolah.'
                    : kepalaSekolah.source === 'guru'
                    ? 'Nama & NIP terdeteksi otomatis dari Daftar Guru aktif.'
                    : 'Belum ada nama Kepala Sekolah. Klik Edit Profil untuk melengkapi nama dan NIP.'}
                </p>
              </div>

              {/* Signature Block */}
              <div className="sm:ml-auto w-full sm:w-72 text-center text-xs space-y-1">
                <p className="text-slate-800">
                  {activeProfile.kotaTandaTangan || activeProfile.kabupatenKota || '.............'},{' '}
                  {tanggalTtdFormatted}
                </p>
                <p className="font-semibold text-slate-900">
                  {kepalaSekolah.jabatan || 'Kepala Sekolah'}
                </p>
                <p className="text-[11px] text-slate-600">{activeProfile.namaSekolah}</p>

                <div className="h-20 flex items-center justify-center">
                  <span className="text-[10px] text-slate-300 italic select-none">
                    (Tanda Tangan &amp; Stempel Resmi)
                  </span>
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
            </div>
          </section>
        </article>
      )}
    </div>
  );
}
