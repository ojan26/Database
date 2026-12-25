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
  ImagePlus,
} from 'lucide-react';
import { Guru, ProfilSekolah, RombelRingkas, Siswa } from '../types';
import {
  buildRombelSummaryFromSiswa,
  detectKepalaSekolah,
  formatFullAddress,
  formatKopAddress,
  formatTanggalIndonesia,
  resolveEffectiveKepalaSekolah,
  resolveKabupatenTtd,
  resolveKopLines,
  validateProfilSekolah,
} from '../utils/schoolProfile';
import { formatNamaGuru } from '../utils/guruUtils';

interface ProfilSekolahViewProps {
  profile: ProfilSekolah;
  onSaveProfile: (updated: ProfilSekolah) => void;
  siswaList: Siswa[];
  guruList: Guru[];
  rombelList: RombelRingkas[];
  currentUserRole?: string;
  onNavigateToDapodik?: () => void;
}

const logoKop = '/logo-bangkalan.png';

function loadImageAsDataUrl(url: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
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
  const [includeSanitasiInPrint, setIncludeSanitasiInPrint] = useState(true);
  const [includeGuruInPrint, setIncludeGuruInPrint] = useState(true);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isEditingKop, setIsEditingKop] = useState(false);
  const [kopDraft, setKopDraft] = useState<{
    instansiInduk: string;
    dinasPendidikan: string;
    kopNamaSekolah: string;
    kopAlamat: string;
    kopKontak: string;
    kotaTandaTangan: string;
    kopLogoKiriDataUrl: string;
    kopLogoKananDataUrl: string;
  }>({
    instansiInduk: '',
    dinasPendidikan: '',
    kopNamaSekolah: '',
    kopAlamat: '',
    kopKontak: '',
    kotaTandaTangan: '',
    kopLogoKiriDataUrl: '',
    kopLogoKananDataUrl: '',
  });

  const canEdit = currentUserRole !== 'Guru';

  const guruAktifList = useMemo(
    () => guruList.filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif'),
    [guruList]
  );

  const sortedGuruForProfile = useMemo(() => {
    const isPrincipal = (g: Guru) =>
      /kepala\s*sekolah/i.test(g.jenisPtk || '') ||
      /kepala\s*sekolah|plt\.?\s*ks/i.test(g.tugasTambahan || '');
    return [...guruAktifList].sort((a, b) => {
      const pa = isPrincipal(a) ? 0 : 1;
      const pb = isPrincipal(b) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' });
    });
  }, [guruAktifList]);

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

  const kopAddress = useMemo(() => formatKopAddress(activeProfile), [activeProfile]);
  const fullAddress = useMemo(() => formatFullAddress(activeProfile), [activeProfile]);
  const kopResolved = useMemo(() => resolveKopLines(activeProfile), [activeProfile]);
  const kabupatenTtd = useMemo(() => resolveKabupatenTtd(activeProfile), [activeProfile]);
  const tanggalTtdFormatted = useMemo(
    () => formatTanggalIndonesia(activeProfile.tanggalTandaTangan),
    [activeProfile.tanggalTandaTangan]
  );

  const startEditKop = () => {
    const currentKop = resolveKopLines(profile);
    setKopDraft({
      instansiInduk: currentKop.instansiInduk,
      dinasPendidikan: currentKop.dinasPendidikan,
      kopNamaSekolah: currentKop.namaSekolahKop,
      kopAlamat: currentKop.alamatKop,
      kopKontak: currentKop.kontakKop,
      kotaTandaTangan: resolveKabupatenTtd(profile),
      kopLogoKiriDataUrl: currentKop.logoKiriDataUrl,
      kopLogoKananDataUrl: currentKop.logoKananDataUrl,
    });
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsEditingKop(true);
  };

  const handleSaveKop = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: ProfilSekolah = {
      ...profile,
      instansiInduk: kopDraft.instansiInduk.trim() || profile.instansiInduk,
      dinasPendidikan: kopDraft.dinasPendidikan.trim() || profile.dinasPendidikan,
      kopNamaSekolah: kopDraft.kopNamaSekolah.trim(),
      kopAlamat: kopDraft.kopAlamat.trim(),
      kopKontak: kopDraft.kopKontak.trim(),
      kotaTandaTangan: kopDraft.kotaTandaTangan.trim() || resolveKabupatenTtd(profile),
      kopLogoKiriDataUrl: kopDraft.kopLogoKiriDataUrl,
      kopLogoKananDataUrl: kopDraft.kopLogoKananDataUrl,
      updatedAt: new Date().toISOString(),
    };
    onSaveProfile(updated);
    setIsEditingKop(false);
    setSuccessMsg('Kop surat profil berhasil disimpan dan disinkronkan.');
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleKopLogoFile = (
    target: 'kiri' | 'kanan',
    mode: 'kopModal' | 'editForm',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('File logo harus berupa gambar (PNG/JPG).');
      return;
    }
    if (file.size > 1024 * 1024 * 1.5) {
      setErrorMsg('Ukuran file logo maksimal 1,5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      if (mode === 'kopModal') {
        setKopDraft((prev) =>
          target === 'kiri'
            ? { ...prev, kopLogoKiriDataUrl: dataUrl }
            : { ...prev, kopLogoKananDataUrl: dataUrl }
        );
      } else {
        setDraft((prev) =>
          target === 'kiri'
            ? { ...prev, kopLogoKiriDataUrl: dataUrl }
            : { ...prev, kopLogoKananDataUrl: dataUrl }
        );
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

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
      namaKepalaSekolah: formatNamaGuru(detectedPrincipal) || detectedPrincipal.nama,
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

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginX = 16;

      // Kop Surat Resmi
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
      const wrappedAddress = doc.splitTextToSize(kopPdf.alamatKop || '-', maxTextWidth);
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
          ['Jenjang Pendidikan / Status', `${profile.bentukPendidikan || '-'} / ${profile.statusSekolah || '-'}`],
          ['Status Kepemilikan', profile.statusKepemilikan || '-'],
          ['Akreditasi / Kurikulum', `${profile.akreditasi || '-'} / ${profile.kurikulum || '-'}`],
          ['Tahun Pelajaran / Semester', `${profile.tahunPelajaran || '-'} (${profile.semester || '-'})`],
          ['SK Pendirian Sekolah', `${profile.skPendirian || '-'}${profile.tanggalSkPendirian ? ` (Tgl. ${formatTanggalIndonesia(profile.tanggalSkPendirian)})` : ''}`],
          ['SK Izin Operasional', `${profile.skIzinOperasional || '-'}${profile.tanggalSkIzinOperasional ? ` (Tgl. ${formatTanggalIndonesia(profile.tanggalSkIzinOperasional)})` : ''}`],
          ['Kebutuhan Khusus Dilayani', profile.kebutuhanKhususDilayani || '-'],
          ['Waktu Penyelenggaraan / MBS', `${profile.waktuPenyelenggaraan || '-'} / MBS: ${profile.mbs || '-'}`],
          ['Bersedia Menerima BOS / ISO', `${profile.bersediaMenerimaBos || '-'} / ${profile.sertifikasiIso || '-'}`],
          [
            'Sumber & Daya Listrik',
            `${profile.sumberListrik || '-'}${profile.dayaListrik ? ` (${profile.dayaListrik} watt)` : ''}`,
          ],
          ['Akses Internet / Luas Tanah', `${profile.aksesInternet || '-'} / ${profile.luasTanah || '-'}`],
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
          ['RT / RW / Dusun', `RT ${profile.rt || '0'} / RW ${profile.rw || '0'}  ·  ${profile.dusun || '-'}`],
          ['Desa / Kelurahan', profile.desaKelurahan || '-'],
          ['Kecamatan', profile.kecamatan || '-'],
          ['Kabupaten / Kota', profile.kabupatenKota || '-'],
          ['Provinsi / Negara / Kode Pos', `${profile.provinsi || '-'} / ${profile.negara || 'Indonesia'} / ${profile.kodePos || '-'}`],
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

      // Tabel 3: Data Pelengkap, Rekening & Perpajakan
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['3. DATA PELENGKAP, REKENING & PERPAJAKAN', '']],
        body: [
          ['Nomor Rekening', profile.nomorRekening || '-'],
          ['Nama Bank', profile.namaBank || '-'],
          ['Cabang KCP / Unit', profile.cabangBank || '-'],
          ['Rekening Atas Nama', profile.rekeningAtasNama || '-'],
          ['Iuran Tahunan / Bulanan', `${profile.iuranTahunan ?? '0'} / ${profile.iuranBulanan ?? '0'}`],
          ['Nama Wajib Pajak', profile.namaWajibPajak || '-'],
          ['NPWP', profile.npwp || '-'],
        ],
        theme: 'grid',
        headStyles: { fillColor: [23, 70, 158], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59], cellPadding: 2.2 },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 62, fillColor: [248, 250, 252] } },
      });

      cursorY = (doc as any).lastAutoTable.finalY + 5;

      // Tabel 4: Sanitasi Sekolah (Optional)
      if (includeSanitasiInPrint && profile.sanitasi) {
        const san = profile.sanitasi;
        const kemitraanLabels = [
          san.kemitraanPemda ? 'Pemerintah daerah' : '',
          san.kemitraanSwasta ? 'Perusahaan swasta' : '',
          san.kemitraanPuskesmas ? 'Puskesmas' : '',
          san.kemitraanNonPemerintah ? 'Lembaga non-pemerintah' : '',
        ].filter(Boolean);

        autoTable(doc, {
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          head: [['4. DATA SANITASI SEKOLAH (SDG & UKS)', '']],
          body: [
            ['Sumber Air / Air Minum', `${san.sumberAir || '-'} / ${san.sumberAirMinum || '-'}`],
            ['Kecukupan Air Bersih', san.kecukupanAirBersih || '-'],
            ['Jamban Siswa Berkebutuhan Khusus', san.jambanBerkebutuhanKhusus || '-'],
            ['Tipe Jamban', san.tipeJamban || '-'],
            ['Pembalut Cadangan', san.pembalutCadangan || '-'],
            ['Cuci Tangan Berkelompok / Minggu', san.hariCuciTanganBerkelompok || '-'],
            ['Tempat Cuci Tangan (Total / Rusak)', `${san.jumlahTempatCuciTangan || '0'} / ${san.jumlahTempatCuciTanganRusak || '0'}`],
            ['Sabun & Air Mengalir', san.sabunAirMengalir || '-'],
            ['Saluran Pembuangan Air Limbah', san.saluranPembuanganAirLimbah || '-'],
            ['Pengurasan Tangki Septik (3–5 Thn)', san.pernahMengurasTangkiSeptik || '-'],
            ['Selokan Hindari Genangan Air', san.selokanHindariGenangan || '-'],
            ['Tempat Sampah Setiap Ruang Kelas', san.tempatSampahSetiapKelas || '-'],
            ['Tempat Sampah Tertutup Jamban P', san.tempatSampahTertutupJambanPerempuan || '-'],
            ['Cermin Jamban Perempuan', san.cerminJambanPerempuan || '-'],
            ['TPS Tertutup / Diangkut Rutin', `${san.tpsTertutup || '-'} / ${san.sampahDiangkutRutin || '-'}`],
            ['Anggaran Pemeliharaan / Pelibatan Siswa', `${san.anggaranPemeliharaanSanitasi || '-'} / ${san.kegiatanRutinSiswaSanitasi || '-'}`],
            ['Kemitraan Sanitasi', kemitraanLabels.length > 0 ? kemitraanLabels.join(', ') : '-'],
            [
              'Jamban Dapat Digunakan (L / P / Bersama)',
              `${san.jambanLayakL || '0'} / ${san.jambanLayakP || '0'} / ${san.jambanLayakBersama || '0'}`,
            ],
            [
              'Jamban Tidak Dapat Digunakan (L / P / Bersama)',
              `${san.jambanRusakL || '0'} / ${san.jambanRusakP || '0'} / ${san.jambanRusakBersama || '0'}`,
            ],
          ],
          theme: 'grid',
          headStyles: { fillColor: [23, 70, 158], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
          bodyStyles: { fontSize: 8, textColor: [30, 41, 59], cellPadding: 2 },
          columnStyles: { 0: { fontStyle: 'bold', cellWidth: 74, fillColor: [248, 250, 252] } },
        });
        cursorY = (doc as any).lastAutoTable.finalY + 5;

        if (Array.isArray(san.kie) && san.kie.length > 0) {
          autoTable(doc, {
            startY: cursorY,
            margin: { left: marginX, right: marginX },
            head: [['Variabel KIE Sanitasi', 'Guru', 'R. Kelas', 'Toilet', 'Selasar', 'R. UKS', 'Kantin']],
            body: san.kie.map((row) => [
              row.variabel,
              row.guru ? 'v' : '',
              row.ruangKelas ? 'v' : '',
              row.toilet ? 'v' : '',
              row.selasar ? 'v' : '',
              row.ruangUks ? 'v' : '',
              row.kantin ? 'v' : '',
            ]),
            theme: 'grid',
            headStyles: { fillColor: [23, 70, 158], textColor: 255, fontSize: 7.5, fontStyle: 'bold' },
            bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59], cellPadding: 1.8 },
            columnStyles: {
              1: { halign: 'center', cellWidth: 16 },
              2: { halign: 'center', cellWidth: 16 },
              3: { halign: 'center', cellWidth: 16 },
              4: { halign: 'center', cellWidth: 16 },
              5: { halign: 'center', cellWidth: 16 },
              6: { halign: 'center', cellWidth: 16 },
            },
          });
          cursorY = (doc as any).lastAutoTable.finalY + 5;
        }
      }

      // Tabel 5: Rekapitulasi Sumber Daya
      autoTable(doc, {
        startY: cursorY,
        margin: { left: marginX, right: marginX },
        head: [['5. REKAPITULASI PESERTA DIDIK & PTK', '']],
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

      // Tabel 6: Rombel (Optional)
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
        cursorY = (doc as any).lastAutoTable.finalY + 6;
      } else {
        cursorY += 4;
      }

      // Tabel 7: Daftar Guru & Tenaga Kependidikan (Optional)
      if (includeGuruInPrint && sortedGuruForProfile.length > 0) {
        autoTable(doc, {
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          head: [
            [
              {
                content: `6. DAFTAR GURU & TENAGA KEPENDIDIKAN AKTIF (${sortedGuruForProfile.length} Orang)`,
                colSpan: 7,
              },
            ],
            ['No', 'Nama', 'JK', 'NIP / NUPTK', 'Status', 'Jenis PTK', 'Pangkat / Gol.'],
          ],
          body: sortedGuruForProfile.map((g, i) => [
            String(i + 1),
            formatNamaGuru(g) || '-',
            g.jenisKelamin || '-',
            g.nip && g.nip !== '-' ? g.nip : g.nuptk && g.nuptk !== '-' ? g.nuptk : '-',
            g.statusKepegawaian || g.status || '-',
            g.tugasTambahan && g.tugasTambahan !== '-' && g.tugasTambahan !== g.jenisPtk
              ? `${g.jenisPtk || '-'} (${g.tugasTambahan})`
              : g.jenisPtk || '-',
            g.pangkatGolongan || g.golongan || '-',
          ]),
          theme: 'grid',
          headStyles: { fillColor: [23, 70, 158], textColor: 255, fontSize: 7.5, fontStyle: 'bold' },
          bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59], cellPadding: 1.9 },
          columnStyles: {
            0: { halign: 'center', cellWidth: 9 },
            2: { halign: 'center', cellWidth: 8 },
            3: { cellWidth: 32 },
            4: { cellWidth: 22 },
            6: { cellWidth: 24 },
          },
        });
        cursorY = (doc as any).lastAutoTable.finalY + 8;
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
        `${resolveKabupatenTtd(profile)}, ${formatTanggalIndonesia(profile.tanggalTandaTangan)}`,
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
    { label: 'Jenjang Pendidikan', value: activeProfile.bentukPendidikan || '-' },
    { label: 'Status Sekolah', value: activeProfile.statusSekolah || '-' },
    { label: 'Status Kepemilikan', value: activeProfile.statusKepemilikan || '-' },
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
        : activeProfile.tanggalSkPendirian
        ? `Tgl. ${formatTanggalIndonesia(activeProfile.tanggalSkPendirian)}`
        : '-',
    },
    {
      label: 'SK Izin Operasional',
      value: activeProfile.skIzinOperasional
        ? `${activeProfile.skIzinOperasional}${activeProfile.tanggalSkIzinOperasional ? ` · Tgl. ${formatTanggalIndonesia(activeProfile.tanggalSkIzinOperasional)}` : ''}`
        : '-',
    },
    { label: 'Kebutuhan Khusus Dilayani', value: activeProfile.kebutuhanKhususDilayani || '-' },
    { label: 'Waktu Penyelenggaraan', value: activeProfile.waktuPenyelenggaraan || '-' },
    { label: 'Bersedia Menerima BOS', value: activeProfile.bersediaMenerimaBos || '-' },
    { label: 'Sertifikasi ISO', value: activeProfile.sertifikasiIso || '-' },
    { label: 'Penyelenggaraan MBS', value: activeProfile.mbs || '-' },
    {
      label: 'Sumber & Daya Listrik',
      value: `${activeProfile.sumberListrik || '-'}${activeProfile.dayaListrik ? ` · ${activeProfile.dayaListrik} watt` : ''}`,
    },
    { label: 'Akses Internet', value: activeProfile.aksesInternet || '-' },
  ];

  const pelengkapRows: { label: string; value: string; mono?: boolean }[] = [
    { label: 'Nomor Rekening', value: activeProfile.nomorRekening || '-', mono: true },
    { label: 'Nama Bank', value: activeProfile.namaBank || '-' },
    { label: 'Cabang KCP / Unit', value: activeProfile.cabangBank || '-' },
    { label: 'Rekening Atas Nama', value: activeProfile.rekeningAtasNama || '-' },
    { label: 'Iuran Tahunan', value: activeProfile.iuranTahunan ?? '0', mono: true },
    { label: 'Iuran Bulanan', value: activeProfile.iuranBulanan ?? '0', mono: true },
    { label: 'Nama Wajib Pajak', value: activeProfile.namaWajibPajak || '-' },
    { label: 'NPWP', value: activeProfile.npwp || '-', mono: true },
  ];

  const alamatRows: { label: string; value: string; mono?: boolean }[] = [
    { label: 'Alamat Jalan', value: activeProfile.alamatJalan || '-' },
    {
      label: 'RT / RW',
      value: `RT ${activeProfile.rt || '0'} / RW ${activeProfile.rw || '0'}`,
    },
    { label: 'Dusun', value: activeProfile.dusun || '-' },
    { label: 'Desa / Kelurahan', value: activeProfile.desaKelurahan || '-' },
    { label: 'Kecamatan', value: activeProfile.kecamatan || '-' },
    { label: 'Kabupaten / Kota', value: activeProfile.kabupatenKota || '-' },
    { label: 'Provinsi', value: activeProfile.provinsi || '-' },
    { label: 'Negara', value: activeProfile.negara || 'Indonesia' },
    { label: 'Kode Pos', value: activeProfile.kodePos || '-', mono: true },
    {
      label: 'Koordinat (Lintang, Bujur)',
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

  const sanitasi = activeProfile.sanitasi;
  const sanitasiSdgRows: { label: string; value: string }[] = sanitasi
    ? [
        { label: 'Sumber air', value: sanitasi.sumberAir || '-' },
        { label: 'Sumber air minum', value: sanitasi.sumberAirMinum || '-' },
        { label: 'Kecukupan air bersih', value: sanitasi.kecukupanAirBersih || '-' },
        { label: 'Jamban berkebutuhan khusus', value: sanitasi.jambanBerkebutuhanKhusus || '-' },
        { label: 'Tipe jamban', value: sanitasi.tipeJamban || '-' },
        { label: 'Pembalut cadangan', value: sanitasi.pembalutCadangan || '-' },
        { label: 'Cuci tangan berkelompok', value: sanitasi.hariCuciTanganBerkelompok || '-' },
        { label: 'Jumlah tempat cuci tangan', value: sanitasi.jumlahTempatCuciTangan || '0' },
        { label: 'Tempat cuci tangan rusak', value: sanitasi.jumlahTempatCuciTanganRusak || '0' },
        { label: 'Sabun & air mengalir', value: sanitasi.sabunAirMengalir || '-' },
        { label: 'Saluran pembuangan air limbah', value: sanitasi.saluranPembuanganAirLimbah || '-' },
        { label: 'Kuras tangki septik (3–5 thn)', value: sanitasi.pernahMengurasTangkiSeptik || '-' },
      ]
    : [];

  const sanitasiUksRows: { label: string; value: string }[] = sanitasi
    ? [
        { label: 'Selokan hindari genangan air', value: sanitasi.selokanHindariGenangan || '-' },
        { label: 'Tempat sampah tiap ruang kelas', value: sanitasi.tempatSampahSetiapKelas || '-' },
        { label: 'Tempat sampah tertutup jamban P', value: sanitasi.tempatSampahTertutupJambanPerempuan || '-' },
        { label: 'Cermin di jamban perempuan', value: sanitasi.cerminJambanPerempuan || '-' },
        { label: 'TPS tertutup', value: sanitasi.tpsTertutup || '-' },
        { label: 'Sampah TPS diangkut rutin', value: sanitasi.sampahDiangkutRutin || '-' },
        { label: 'Anggaran pemeliharaan sanitasi', value: sanitasi.anggaranPemeliharaanSanitasi || '-' },
        { label: 'Kegiatan rutin siswa sanitasi', value: sanitasi.kegiatanRutinSiswaSanitasi || '-' },
      ]
    : [];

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
            <>
              <button
                type="button"
                onClick={startEditKop}
                className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#17469e]" />
                <span>Edit Kop</span>
              </button>
              <button
                type="button"
                onClick={startEdit}
                className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#17469e]" />
                <span>Edit Profil</span>
              </button>
            </>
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
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSanitasiInPrint}
                onChange={(e) => setIncludeSanitasiInPrint(e.target.checked)}
                className="rounded border-slate-300 text-[#17469e] focus:ring-[#17469e]"
              />
              <span>Sertakan data sanitasi</span>
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeRombelInPrint}
                onChange={(e) => setIncludeRombelInPrint(e.target.checked)}
                className="rounded border-slate-300 text-[#17469e] focus:ring-[#17469e]"
              />
              <span>Sertakan tabel rombel</span>
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeGuruInPrint}
                onChange={(e) => setIncludeGuruInPrint(e.target.checked)}
                className="rounded border-slate-300 text-[#17469e] focus:ring-[#17469e]"
              />
              <span>Sertakan daftar guru</span>
            </label>
          </div>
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

          {/* Section 3: Data Pelengkap, Rekening & Perpajakan */}
          <fieldset className="space-y-4 pt-6 border-t border-slate-100">
            <legend className="text-sm font-bold text-slate-900">
              3. Data Pelengkap, Periodik, Rekening &amp; Perpajakan
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="pf-kepemilikan" className="block text-xs font-semibold text-slate-700 mb-1">
                  Status Kepemilikan
                </label>
                <input
                  id="pf-kepemilikan"
                  type="text"
                  value={draft.statusKepemilikan || ''}
                  onChange={(e) => updateField('statusKepemilikan', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-bos" className="block text-xs font-semibold text-slate-700 mb-1">
                  Bersedia Menerima BOS?
                </label>
                <select
                  id="pf-bos"
                  value={draft.bersediaMenerimaBos || 'Ya'}
                  onChange={(e) => updateField('bersediaMenerimaBos', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                >
                  <option value="Ya">Ya</option>
                  <option value="Tidak">Tidak</option>
                </select>
              </div>
              <div>
                <label htmlFor="pf-iso" className="block text-xs font-semibold text-slate-700 mb-1">
                  Sertifikasi ISO
                </label>
                <input
                  id="pf-iso"
                  type="text"
                  value={draft.sertifikasiIso || ''}
                  onChange={(e) => updateField('sertifikasiIso', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-mbs" className="block text-xs font-semibold text-slate-700 mb-1">
                  MBS
                </label>
                <select
                  id="pf-mbs"
                  value={draft.mbs || 'Tidak'}
                  onChange={(e) => updateField('mbs', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                >
                  <option value="Ya">Ya</option>
                  <option value="Tidak">Tidak</option>
                </select>
              </div>
              <div>
                <label htmlFor="pf-daya" className="block text-xs font-semibold text-slate-700 mb-1">
                  Total Daya Listrik (watt)
                </label>
                <input
                  id="pf-daya"
                  type="text"
                  value={draft.dayaListrik || ''}
                  onChange={(e) => updateField('dayaListrik', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-norek" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomor Rekening
                </label>
                <input
                  id="pf-norek"
                  type="text"
                  value={draft.nomorRekening || ''}
                  onChange={(e) => updateField('nomorRekening', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-bank" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Bank
                </label>
                <input
                  id="pf-bank"
                  type="text"
                  value={draft.namaBank || ''}
                  onChange={(e) => updateField('namaBank', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="pf-cabang" className="block text-xs font-semibold text-slate-700 mb-1">
                  Cabang KCP / Unit
                </label>
                <input
                  id="pf-cabang"
                  type="text"
                  value={draft.cabangBank || ''}
                  onChange={(e) => updateField('cabangBank', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="pf-rek-an" className="block text-xs font-semibold text-slate-700 mb-1">
                  Rekening Atas Nama
                </label>
                <input
                  id="pf-rek-an"
                  type="text"
                  value={draft.rekeningAtasNama || ''}
                  onChange={(e) => updateField('rekeningAtasNama', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-npwp" className="block text-xs font-semibold text-slate-700 mb-1">
                  NPWP
                </label>
                <input
                  id="pf-npwp"
                  type="text"
                  value={draft.npwp || ''}
                  onChange={(e) => updateField('npwp', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="pf-wp" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Wajib Pajak
                </label>
                <input
                  id="pf-wp"
                  type="text"
                  value={draft.namaWajibPajak || ''}
                  onChange={(e) => updateField('namaWajibPajak', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
            </div>
          </fieldset>

          {/* Section 4: Kop Surat & Form TTD Kepala Sekolah */}
          <fieldset className="space-y-4 pt-6 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-bold text-slate-900">
                4. Kop Surat &amp; Form TTD Kepala Sekolah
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
                  Kabupaten / Kota Titimangsa
                </label>
                <input
                  id="pf-kota-ttd"
                  type="text"
                  value={draft.kotaTandaTangan}
                  onChange={(e) => updateField('kotaTandaTangan', e.target.value)}
                  placeholder="Contoh: Bangkalan"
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
              <div>
                <label htmlFor="pf-kop-nama" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Sekolah di Kop (Opsional)
                </label>
                <input
                  id="pf-kop-nama"
                  type="text"
                  placeholder={draft.namaSekolah}
                  value={draft.kopNamaSekolah || ''}
                  onChange={(e) => updateField('kopNamaSekolah', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="pf-kop-alamat" className="block text-xs font-semibold text-slate-700 mb-1">
                  Alamat di Kop (Opsional)
                </label>
                <input
                  id="pf-kop-alamat"
                  type="text"
                  placeholder={formatKopAddress(draft)}
                  value={draft.kopAlamat || ''}
                  onChange={(e) => updateField('kopAlamat', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label htmlFor="pf-kop-kontak" className="block text-xs font-semibold text-slate-700 mb-1">
                  Pos-el / Kontak Kop (Opsional)
                </label>
                <input
                  id="pf-kop-kontak"
                  type="text"
                  placeholder={draft.email ? `Pos-el : ${draft.email}` : 'Pos-el : ...'}
                  value={draft.kopKontak || ''}
                  onChange={(e) => updateField('kopKontak', e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Logo Kiri Kop
                </label>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer">
                    <span>{draft.kopLogoKiriDataUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handleKopLogoFile('kiri', 'editForm', e)}
                      className="hidden"
                    />
                  </label>
                  {draft.kopLogoKiriDataUrl && (
                    <button
                      type="button"
                      onClick={() => updateField('kopLogoKiriDataUrl', '')}
                      className="text-xs text-rose-600 font-semibold hover:underline cursor-pointer"
                    >
                      Reset Default
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Logo Kanan Kop (Opsional)
                </label>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer">
                    <span>{draft.kopLogoKananDataUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handleKopLogoFile('kanan', 'editForm', e)}
                      className="hidden"
                    />
                  </label>
                  {draft.kopLogoKananDataUrl && (
                    <button
                      type="button"
                      onClick={() => updateField('kopLogoKananDataUrl', '')}
                      className="text-xs text-rose-600 font-semibold hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>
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
          <header className="pb-2 text-black font-[Arial,Helvetica,sans-serif]">
            <div className="flex items-center gap-3 sm:gap-5 px-1 sm:px-3">
              <div className="w-[74px] h-[88px] sm:w-[86px] sm:h-[102px] shrink-0 flex items-center justify-center bg-white print:w-[82px] print:h-[98px]">
                <img
                  src={kopResolved.logoKiriDataUrl || logoKop}
                  alt={`Logo ${kopResolved.instansiInduk}`}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex-1 text-center leading-tight">
                <p className="text-[13px] sm:text-[17px] font-normal tracking-[0.02em] text-black uppercase print:text-[15px]">
                  {kopResolved.instansiInduk}
                </p>
                <p className="text-[17px] sm:text-[22px] font-bold tracking-[0.02em] text-black uppercase mt-0.5 print:text-[20px]">
                  {kopResolved.dinasPendidikan}
                </p>
                <h1 className="text-[15px] sm:text-[20px] font-bold tracking-[0.015em] text-black uppercase mt-0.5 print:text-[17.5px]">
                  {kopResolved.namaSekolahKop}
                </h1>
                <p className="text-[11px] sm:text-[13px] font-normal text-black mt-1 leading-snug print:text-[11.5px]">
                  {kopResolved.alamatKop || '-'}
                </p>
                {kopResolved.kontakKop && (
                  <p className="text-[11px] sm:text-[13px] font-normal text-black leading-snug print:text-[11.5px]">
                    {kopResolved.kontakKop}
                  </p>
                )}
              </div>
              {kopResolved.logoKananDataUrl && (
                <div className="w-[74px] h-[88px] sm:w-[86px] sm:h-[102px] shrink-0 flex items-center justify-center bg-white print:w-[82px] print:h-[98px]">
                  <img
                    src={kopResolved.logoKananDataUrl}
                    alt="Logo Sekolah"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
            </div>
            {/* Garis Ganda Resmi (tebal atas, tipis bawah — pakai border agar selalu tercetak) */}
            <div className="mt-2.5 space-y-[2.5px] w-full print:block">
              <div className="w-full h-0 border-t-[3.5px] border-black" />
              <div className="w-full h-0 border-t border-black" />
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
                  {identitasRows.slice(0, 9).map((row) => (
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
                  {identitasRows.slice(9).map((row) => (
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

          {/* 3. Data Pelengkap, Rekening & Perpajakan */}
          <section className="space-y-2.5 break-inside-avoid">
            <h3 className="text-sm font-extrabold text-slate-900 pb-1.5 border-b border-slate-200">
              3. Data Pelengkap, Rekening &amp; Perpajakan
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
              <table className="w-full text-xs border-collapse">
                <tbody>
                  {pelengkapRows.slice(0, 4).map((row) => (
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
              <table className="w-full text-xs border-collapse">
                <tbody>
                  {pelengkapRows.slice(4).map((row) => (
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

          {/* 4. Data Sanitasi Sekolah (SDG, UKS, Jamban & KIE) */}
          {sanitasi && (
            <section
              className={`space-y-4 break-inside-avoid ${
                includeSanitasiInPrint ? '' : 'print:hidden'
              }`}
            >
              <h3 className="text-sm font-extrabold text-slate-900 pb-1.5 border-b border-slate-200">
                4. Data Sanitasi Sekolah (SDG, Stratifikasi UKS, Jamban &amp; KIE)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                    Sustainable Development Goals (SDG)
                  </p>
                  <table className="w-full text-xs border-collapse">
                    <tbody>
                      {sanitasiSdgRows.map((row) => (
                        <tr key={row.label} className="border-b border-slate-100">
                          <td className="py-1.5 pr-2 text-slate-500 w-48 align-top">{row.label}</td>
                          <td className="py-1.5 px-1 text-slate-400 w-3 align-top">:</td>
                          <td className="py-1.5 font-semibold text-slate-900 align-top">
                            {row.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                      Stratifikasi UKS
                    </p>
                    <table className="w-full text-xs border-collapse">
                      <tbody>
                        {sanitasiUksRows.map((row) => (
                          <tr key={row.label} className="border-b border-slate-100">
                            <td className="py-1.5 pr-2 text-slate-500 w-52 align-top">{row.label}</td>
                            <td className="py-1.5 px-1 text-slate-400 w-3 align-top">:</td>
                            <td className="py-1.5 font-semibold text-slate-900 align-top">
                              {row.value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                      Kemitraan &amp; Jumlah Jamban
                    </p>
                    <table className="w-full text-xs border-collapse border border-slate-200">
                      <thead>
                        <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                          <th className="py-1.5 px-2.5 text-left border-r border-slate-200">Kondisi Jamban</th>
                          <th className="py-1.5 px-2 text-center border-r border-slate-200 w-20">Laki-laki</th>
                          <th className="py-1.5 px-2 text-center border-r border-slate-200 w-20">Perempuan</th>
                          <th className="py-1.5 px-2 text-center w-20">Bersama</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        <tr>
                          <td className="py-1.5 px-2.5 text-slate-700 border-r border-slate-200">Dapat digunakan</td>
                          <td className="py-1.5 px-2 text-center font-semibold tabular-nums border-r border-slate-200">{sanitasi.jambanLayakL}</td>
                          <td className="py-1.5 px-2 text-center font-semibold tabular-nums border-r border-slate-200">{sanitasi.jambanLayakP}</td>
                          <td className="py-1.5 px-2 text-center font-semibold tabular-nums">{sanitasi.jambanLayakBersama}</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 px-2.5 text-slate-700 border-r border-slate-200">Tidak dapat digunakan</td>
                          <td className="py-1.5 px-2 text-center font-semibold tabular-nums border-r border-slate-200">{sanitasi.jambanRusakL}</td>
                          <td className="py-1.5 px-2 text-center font-semibold tabular-nums border-r border-slate-200">{sanitasi.jambanRusakP}</td>
                          <td className="py-1.5 px-2 text-center font-semibold tabular-nums">{sanitasi.jambanRusakBersama}</td>
                        </tr>
                      </tbody>
                    </table>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Kemitraan pihak luar:{' '}
                      <span className="font-semibold text-slate-800">
                        {[
                          sanitasi.kemitraanPemda ? 'Pemerintah daerah' : '',
                          sanitasi.kemitraanSwasta ? 'Perusahaan swasta' : '',
                          sanitasi.kemitraanPuskesmas ? 'Puskesmas' : '',
                          sanitasi.kemitraanNonPemerintah ? 'Lembaga non-pemerintah' : '',
                        ]
                          .filter(Boolean)
                          .join(', ') || 'Tidak ada'}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {Array.isArray(sanitasi.kie) && sanitasi.kie.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Kegiatan &amp; Media Komunikasi, Informasi dan Edukasi (KIE) Sanitasi
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse border border-slate-200">
                      <thead>
                        <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                          <th className="py-1.5 px-3 text-left border-r border-slate-200">Variabel</th>
                          <th className="py-1.5 px-2 text-center border-r border-slate-200 w-20">Guru</th>
                          <th className="py-1.5 px-2 text-center border-r border-slate-200 w-24">Ruang Kelas</th>
                          <th className="py-1.5 px-2 text-center border-r border-slate-200 w-20">Toilet</th>
                          <th className="py-1.5 px-2 text-center border-r border-slate-200 w-20">Selasar</th>
                          <th className="py-1.5 px-2 text-center border-r border-slate-200 w-24">Ruang UKS</th>
                          <th className="py-1.5 px-2 text-center w-20">Kantin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {sanitasi.kie.map((row) => (
                          <tr key={row.variabel}>
                            <td className="py-1.5 px-3 font-medium text-slate-800 border-r border-slate-200">
                              {row.variabel}
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold text-[#17469e] print:text-black border-r border-slate-200">
                              {row.guru ? '✓' : ''}
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold text-[#17469e] print:text-black border-r border-slate-200">
                              {row.ruangKelas ? '✓' : ''}
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold text-[#17469e] print:text-black border-r border-slate-200">
                              {row.toilet ? '✓' : ''}
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold text-[#17469e] print:text-black border-r border-slate-200">
                              {row.selasar ? '✓' : ''}
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold text-[#17469e] print:text-black border-r border-slate-200">
                              {row.ruangUks ? '✓' : ''}
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold text-[#17469e] print:text-black">
                              {row.kantin ? '✓' : ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 5. Ringkasan Rombongan Belajar */}
          <section
            className={`space-y-2.5 ${includeRombelInPrint ? '' : 'print:hidden'}`}
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
              <h3 className="text-sm font-extrabold text-slate-900">
                5. Rekapitulasi Rombongan Belajar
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

          {/* 6. Daftar Guru & Tenaga Kependidikan Aktif */}
          <section
            id="profil-daftar-guru-section"
            className={`space-y-2.5 break-inside-avoid ${includeGuruInPrint ? '' : 'print:hidden'}`}
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
              <h3 className="text-sm font-extrabold text-slate-900">
                6. Daftar Guru &amp; Tenaga Kependidikan Aktif
              </h3>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {sortedGuruForProfile.length} orang aktif
              </span>
            </div>

            {sortedGuruForProfile.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                Belum ada data guru atau tenaga kependidikan aktif. Tarik data melalui menu Koneksi Dapodik atau tambahkan di menu Daftar Guru.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                      <th className="py-2 px-2.5 text-center w-9 border-r border-slate-200">No</th>
                      <th className="py-2 px-3 text-left border-r border-slate-200">Nama Guru / GTK</th>
                      <th className="py-2 px-2 text-center w-10 border-r border-slate-200">JK</th>
                      <th className="py-2 px-3 text-left border-r border-slate-200">NIP / NUPTK</th>
                      <th className="py-2 px-3 text-left border-r border-slate-200">Status</th>
                      <th className="py-2 px-3 text-left border-r border-slate-200">Jenis PTK / Tugas</th>
                      <th className="py-2 px-3 text-left">Pangkat / Gol.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {sortedGuruForProfile.map((g, idx) => {
                      const nipOrNuptk =
                        g.nip && g.nip !== '-'
                          ? g.nip
                          : g.nuptk && g.nuptk !== '-'
                          ? g.nuptk
                          : '-';
                      const ptkLabel =
                        g.tugasTambahan &&
                        g.tugasTambahan !== '-' &&
                        g.tugasTambahan !== g.jenisPtk
                          ? `${g.jenisPtk || '-'} · ${g.tugasTambahan}`
                          : g.jenisPtk || '-';
                      return (
                        <tr key={`${g.nip || g.nuptk || g.nama}-${idx}`}>
                          <td className="py-2 px-2.5 text-center text-slate-500 tabular-nums border-r border-slate-200">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900 border-r border-slate-200">
                            {formatNamaGuru(g)}
                          </td>
                          <td className="py-2 px-2 text-center text-slate-700 border-r border-slate-200">
                            {g.jenisKelamin || '-'}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-700 tabular-nums border-r border-slate-200 whitespace-nowrap">
                            {nipOrNuptk}
                          </td>
                          <td className="py-2 px-3 text-slate-700 border-r border-slate-200 whitespace-nowrap">
                            {g.statusKepegawaian || g.status || '-'}
                          </td>
                          <td className="py-2 px-3 text-slate-700 border-r border-slate-200">
                            {ptkLabel}
                          </td>
                          <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                            {g.pangkatGolongan || g.golongan || '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Form Tanda Tangan Kepala Sekolah (Otomatis Muncul Saat Cetak & Pratinjau) */}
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
                  {kabupatenTtd}, {tanggalTtdFormatted}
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

      {/* MODAL EDIT KOP SURAT PROFIL */}
      {isEditingKop && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 print:hidden">
          <form
            onSubmit={handleSaveKop}
            className="bg-white border border-[#dce6f5] rounded-2xl shadow-xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Edit Kop Surat &amp; Wilayah Titimangsa
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Berlaku untuk pratinjau &amp; PDF Profil Sekolah serta tersimpan ke Cloud.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingKop(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {/* Live Mini Kop Preview */}
              <div className="border border-slate-200 rounded-xl p-4 bg-white text-black">
                <div className="flex items-center gap-3">
                  <img
                    src={kopDraft.kopLogoKiriDataUrl || logoKop}
                    alt="Logo Kiri"
                    className="w-12 h-14 object-contain shrink-0"
                  />
                  <div className="flex-1 text-center leading-tight">
                    <p className="text-[11px] uppercase">{kopDraft.instansiInduk || '-'}</p>
                    <p className="text-[14px] font-bold uppercase">{kopDraft.dinasPendidikan || '-'}</p>
                    <p className="text-[13px] font-bold uppercase">{kopDraft.kopNamaSekolah || '-'}</p>
                    <p className="text-[10px] mt-0.5">{kopDraft.kopAlamat || '-'}</p>
                    {kopDraft.kopKontak && <p className="text-[10px]">{kopDraft.kopKontak}</p>}
                  </div>
                  {kopDraft.kopLogoKananDataUrl && (
                    <img
                      src={kopDraft.kopLogoKananDataUrl}
                      alt="Logo Kanan"
                      className="w-12 h-14 object-contain shrink-0"
                    />
                  )}
                </div>
                <div className="mt-2 space-y-[2px]">
                  <div className="border-t-[2.5px] border-black" />
                  <div className="border-t border-black" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Baris 1: Instansi Induk / Kabupaten
                  </label>
                  <input
                    type="text"
                    value={kopDraft.instansiInduk}
                    onChange={(e) => setKopDraft((p) => ({ ...p, instansiInduk: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Baris 2: Dinas Pendidikan
                  </label>
                  <input
                    type="text"
                    value={kopDraft.dinasPendidikan}
                    onChange={(e) => setKopDraft((p) => ({ ...p, dinasPendidikan: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Baris 3: Nama Satuan Pendidikan di Kop
                  </label>
                  <input
                    type="text"
                    value={kopDraft.kopNamaSekolah}
                    onChange={(e) => setKopDraft((p) => ({ ...p, kopNamaSekolah: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Baris 4: Alamat Lengkap Kop
                  </label>
                  <input
                    type="text"
                    value={kopDraft.kopAlamat}
                    onChange={(e) => setKopDraft((p) => ({ ...p, kopAlamat: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Baris 5: Pos-el / Telepon
                  </label>
                  <input
                    type="text"
                    value={kopDraft.kopKontak}
                    onChange={(e) => setKopDraft((p) => ({ ...p, kopKontak: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Kabupaten / Kota Tanda Tangan
                  </label>
                  <input
                    type="text"
                    value={kopDraft.kotaTandaTangan}
                    onChange={(e) => setKopDraft((p) => ({ ...p, kotaTandaTangan: e.target.value }))}
                    placeholder="Contoh: Bangkalan"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Logo Kiri Kop
                  </label>
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer">
                      <span>{kopDraft.kopLogoKiriDataUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleKopLogoFile('kiri', 'kopModal', e)}
                        className="hidden"
                      />
                    </label>
                    {kopDraft.kopLogoKiriDataUrl && (
                      <button
                        type="button"
                        onClick={() => setKopDraft((p) => ({ ...p, kopLogoKiriDataUrl: '' }))}
                        className="text-xs text-rose-600 font-semibold hover:underline cursor-pointer"
                      >
                        Reset Default
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Logo Kanan Kop (Opsional)
                  </label>
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer">
                      <span>{kopDraft.kopLogoKananDataUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleKopLogoFile('kanan', 'kopModal', e)}
                        className="hidden"
                      />
                    </label>
                    {kopDraft.kopLogoKananDataUrl && (
                      <button
                        type="button"
                        onClick={() => setKopDraft((p) => ({ ...p, kopLogoKananDataUrl: '' }))}
                        className="text-xs text-rose-600 font-semibold hover:underline cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditingKop(false)}
                className="px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-[#17469e] hover:bg-[#10357a] rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Kop Surat</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
