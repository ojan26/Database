import React, { useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import {
  FileText,
  Printer,
  FileDown,
  ArrowRightLeft,
  GraduationCap,
  Send,
  CheckCircle2,
  AlertCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  Guru,
  MutasiSiswa,
  ProfilSekolah,
  Siswa,
  SuratKeluar,
} from '../types';
import {
  formatKopAddress,
  formatTanggalIndonesia,
  resolveEffectiveKepalaSekolah,
} from '../utils/schoolProfile';
import {
  extractParentInfoFromSiswa,
  formatAlamatSiswa,
  formatDefaultNomorSurat,
  formatJenisKelaminLabel,
  formatKelasRomawi,
  formatNipSpaced,
  formatNisNisn,
  formatTanggalSlash,
  resolveKotaTtd,
  stripRegionPrefix,
} from '../utils/suratKeteranganUtils';

interface SuratKeteranganViewProps {
  profile: ProfilSekolah;
  siswaList: Siswa[];
  guruList: Guru[];
  mutasiList: MutasiSiswa[];
  suratKeluarCount: number;
  currentUserName?: string;
  onRecordSuratKeluar?: (record: SuratKeluar) => Promise<void>;
}

type JenisSurat = 'pindah' | 'aktif';

const logoKop = '/logo-bangkalan.png';

const KEPERLUAN_PRESETS = [
  'Persyaratan pencairan Program Indonesia Pintar (PIP)',
  'Pengajuan beasiswa pendidikan',
  'Persyaratan tunjangan keluarga / gaji orang tua',
  'Persyaratan administrasi pendaftaran lomba / kegiatan',
  'Keperluan administrasi kependudukan / perbankan',
];

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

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

function drawKopPdf(
  doc: jsPDF,
  profile: ProfilSekolah,
  kopLogoData: { dataUrl: string; width: number; height: number } | null,
  kopAddress: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 18;
  const logoAreaW = 24;
  const textCenterX = kopLogoData
    ? (marginX + logoAreaW + (pageWidth - marginX)) / 2
    : pageWidth / 2;

  if (kopLogoData) {
    const targetH = 22;
    const ratio = kopLogoData.height > 0 ? kopLogoData.width / kopLogoData.height : 0.84;
    const targetW = targetH * ratio;
    doc.addImage(kopLogoData.dataUrl, 'PNG', marginX + 2, 11.5, targetW, targetH);
  }

  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'normal');
  doc.setFontSize(12);
  doc.text(
    (profile.instansiInduk || 'PEMERINTAH KABUPATEN BANGKALAN').toUpperCase(),
    textCenterX,
    15.5,
    { align: 'center' }
  );
  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.text(
    (profile.dinasPendidikan || 'DINAS PENDIDIKAN').toUpperCase(),
    textCenterX,
    21.5,
    { align: 'center' }
  );
  doc.setFontSize(13.5);
  doc.text(
    (profile.namaSekolah || 'UPTD SDN LOMBANG LAOK 1').toUpperCase(),
    textCenterX,
    27,
    { align: 'center' }
  );
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  const maxTextWidth = pageWidth - marginX * 2 - (kopLogoData ? logoAreaW : 0);
  const wrappedAddress = doc.splitTextToSize(kopAddress || '-', maxTextWidth);
  doc.text(wrappedAddress, textCenterX, 31.5, { align: 'center' });

  let nextY = 31.5 + wrappedAddress.length * 4;
  if (profile.email) {
    doc.text(`Pos-el : ${profile.email}`, textCenterX, nextY, { align: 'center' });
    nextY += 3.5;
  }

  const lineY = Math.max(nextY, 37.5);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1.0);
  doc.line(marginX, lineY, pageWidth - marginX, lineY);
  doc.setLineWidth(0.35);
  doc.line(marginX, lineY + 1.3, pageWidth - marginX, lineY + 1.3);

  return lineY + 1.3;
}

export default function SuratKeteranganView({
  profile,
  siswaList,
  guruList,
  mutasiList,
  suratKeluarCount,
  currentUserName,
  onRecordSuratKeluar,
}: SuratKeteranganViewProps) {
  const [jenisSurat, setJenisSurat] = useState<JenisSurat>('pindah');
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedSiswaKey, setSelectedSiswaKey] = useState('');

  const [includePermohonan, setIncludePermohonan] = useState(true);
  const [includeBalasan, setIncludeBalasan] = useState(true);
  const [includeKelakuanBaik, setIncludeKelakuanBaik] = useState(true);

  const [nomorSurat, setNomorSurat] = useState(() =>
    formatDefaultNomorSurat(suratKeluarCount + 1, todayIsoDate())
  );
  const [tanggalSurat, setTanggalSurat] = useState(() => todayIsoDate());

  // Student fields
  const [namaSiswa, setNamaSiswa] = useState('');
  const [ttlSiswa, setTtlSiswa] = useState('');
  const [jenisKelamin, setJenisKelamin] = useState('Laki-laki');
  const [nisNisn, setNisNisn] = useState('');
  const [kelasLabel, setKelasLabel] = useState('');
  const [alamatSiswa, setAlamatSiswa] = useState('');

  // Parent fields
  const [namaOrtu, setNamaOrtu] = useState('');
  const [pekerjaanOrtu, setPekerjaanOrtu] = useState('');
  const [alamatOrtu, setAlamatOrtu] = useState('');

  // Transfer fields (Surat Pindah)
  const [sekolahTujuan, setSekolahTujuan] = useState('');
  const [kecamatanTujuan, setKecamatanTujuan] = useState('');
  const [kabupatenTujuan, setKabupatenTujuan] = useState('');
  const [provinsiTujuan, setProvinsiTujuan] = useState('Jawa Timur');
  const [alasanPindah, setAlasanPindah] = useState('ingin mengikuti orang tua');
  const [lampiranText, setLampiranText] = useState(
    'Buku Laporan Penilaian Hasil Belajar ( RAPOR ) yang bersangkutan dan surat permohonan pindah orang tua / wali siswa.'
  );

  // Active study fields (Surat Aktif Belajar)
  const [keperluan, setKeperluan] = useState(KEPERLUAN_PRESETS[0]);

  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const kepalaSekolah = useMemo(
    () => resolveEffectiveKepalaSekolah(profile, guruList),
    [profile, guruList]
  );

  const kopAddress = useMemo(() => formatKopAddress(profile), [profile]);
  const kotaTtd = useMemo(() => resolveKotaTtd(profile), [profile]);
  const kecamatanSekolah = useMemo(
    () => stripRegionPrefix(profile.kecamatan) || 'Blega',
    [profile.kecamatan]
  );
  const kabupatenSekolah = useMemo(
    () => stripRegionPrefix(profile.kabupatenKota) || 'Bangkalan',
    [profile.kabupatenKota]
  );
  const desaSekolah = useMemo(
    () => stripRegionPrefix(profile.desaKelurahan) || 'Lombang Laok',
    [profile.desaKelurahan]
  );
  const tanggalTtdFormatted = useMemo(
    () => formatTanggalIndonesia(tanggalSurat),
    [tanggalSurat]
  );
  const nipKepalaFormatted = useMemo(
    () => formatNipSpaced(kepalaSekolah.nip),
    [kepalaSekolah.nip]
  );

  const sortedSiswa = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return [...siswaList]
      .filter((s) => {
        if (!q) return true;
        return (
          (s.nama || '').toLowerCase().includes(q) ||
          (s.nisn || '').toLowerCase().includes(q) ||
          (s.nis || '').toLowerCase().includes(q) ||
          (s.kelas || s.rombelSaatIni || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' }));
  }, [siswaList, studentQuery]);

  const mutasiKeluarList = useMemo(
    () => mutasiList.filter((m) => m.tipe === 'KELUAR'),
    [mutasiList]
  );

  const applySiswaData = (s: Siswa) => {
    const key = s.nisn || s.nis || s.nama;
    setSelectedSiswaKey(key);
    setNamaSiswa(s.nama || '');
    const ttlParts = [
      (s.tempatLahir || '').trim(),
      formatTanggalSlash(s.tanggalLahir),
    ].filter((p) => p && p !== '-');
    setTtlSiswa(ttlParts.join(', '));
    setJenisKelamin(formatJenisKelaminLabel(s.jenisKelamin));
    setNisNisn(formatNisNisn(s));
    setKelasLabel(formatKelasRomawi(s.rombelSaatIni || s.kelas));
    setAlamatSiswa(formatAlamatSiswa(s));

    const parent = extractParentInfoFromSiswa(s);
    setNamaOrtu(parent.nama);
    setPekerjaanOrtu(parent.pekerjaan);
    setAlamatOrtu(parent.alamat);
  };

  const handleSelectSiswa = (key: string) => {
    if (!key) {
      setSelectedSiswaKey('');
      return;
    }
    const found = siswaList.find((s) => (s.nisn || s.nis || s.nama) === key);
    if (found) {
      applySiswaData(found);
      setErrorMsg(null);
    }
  };

  const handleApplyMutasi = (m: MutasiSiswa) => {
    const matchSiswa = siswaList.find(
      (s) =>
        (m.nisn && s.nisn === m.nisn) ||
        s.nama.toLowerCase() === (m.namaSiswa || '').toLowerCase()
    );
    if (matchSiswa) {
      applySiswaData(matchSiswa);
    } else {
      setNamaSiswa(m.namaSiswa || '');
      const ttlParts = [
        (m.tempatLahir || '').trim(),
        formatTanggalSlash(m.tanggalLahir),
      ].filter((p) => p && p !== '-');
      setTtlSiswa(ttlParts.join(', '));
      setJenisKelamin(formatJenisKelaminLabel(m.jenisKelamin));
      setNisNisn([m.nis, m.nisn].filter((v) => v && v !== '-').join(' / ') || '-');
      setKelasLabel(formatKelasRomawi(m.kelas));
      setAlamatSiswa(m.alamat || '');
      setNamaOrtu(m.namaWali || '');
      setAlamatOrtu(m.alamat || '');
    }

    if (m.noSurat) setNomorSurat(m.noSurat);
    if (m.tanggalMutasi) setTanggalSurat(m.tanggalMutasi);
    if (m.sekolahTujuan) setSekolahTujuan(m.sekolahTujuan);
    if (m.kabupatenTujuan) setKabupatenTujuan(stripRegionPrefix(m.kabupatenTujuan));
    if (m.provinsiTujuan) setProvinsiTujuan(stripRegionPrefix(m.provinsiTujuan));
    if (m.alasan) setAlasanPindah(m.alasan);
    setSuccessMsg(`Data siswa mutasi "${m.namaSiswa}" berhasil diisi otomatis.`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleRecordToSuratKeluar = async () => {
    if (!onRecordSuratKeluar) return;
    if (!namaSiswa.trim()) {
      setErrorMsg('Pilih atau isi nama siswa terlebih dahulu sebelum mencatat ke Agenda Surat Keluar.');
      return;
    }
    setIsRecording(true);
    setErrorMsg(null);
    try {
      const nextNo = String(suratKeluarCount + 1).padStart(3, '0');
      const isPindah = jenisSurat === 'pindah';
      await onRecordSuratKeluar({
        noAgenda: `SK-${nextNo}`,
        noSurat: nomorSurat.trim() || formatDefaultNomorSurat(suratKeluarCount + 1, tanggalSurat),
        tanggalSurat,
        tanggalDikirim: tanggalSurat,
        penerima: isPindah
          ? sekolahTujuan.trim() || `Orang Tua / Wali ${namaSiswa.trim()}`
          : namaOrtu.trim() || namaSiswa.trim(),
        perihal: isPindah
          ? `Surat Keterangan Pindah Sekolah a.n. ${namaSiswa.trim()}`
          : `Surat Keterangan Aktif Belajar a.n. ${namaSiswa.trim()}`,
        pembuat: currentUserName || 'Tata Usaha',
        status: 'Terkirim',
        arsipLink: '',
      });
      setSuccessMsg('Surat berhasil dicatat ke Agenda Surat Keluar.');
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mencatat ke Agenda Surat Keluar.');
    } finally {
      setIsRecording(false);
    }
  };

  const handlePrint = () => {
    setErrorMsg(null);
    window.print();
  };

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    setErrorMsg(null);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const marginX = 22;
      const contentWidth = pageWidth - marginX * 2;
      const kopLogoData = await loadImageAsDataUrl(logoKop);

      const drawKeyValueRows = (
        rows: [string, string][],
        startY: number,
        labelWidth: number,
        indentX: number,
        lineHeight = 6.2,
        boldValueIdx = -1
      ): number => {
        let y = startY;
        doc.setFontSize(11);
        rows.forEach(([label, val], idx) => {
          doc.setFont('times', 'normal');
          doc.text(label, indentX, y);
          doc.text(':', indentX + labelWidth, y);
          doc.setFont('times', idx === boldValueIdx ? 'bold' : 'normal');
          const valueMaxW = pageWidth - marginX - (indentX + labelWidth + 4);
          const wrapped = doc.splitTextToSize(val || '-', valueMaxW);
          doc.text(wrapped, indentX + labelWidth + 4, y);
          y += Math.max(lineHeight, wrapped.length * 5.2 + 1);
        });
        return y;
      };

      const drawPrincipalSignature = (startY: number, dateCityPrefix: boolean) => {
        const signX = pageWidth - marginX - 38;
        doc.setFont('times', 'normal');
        doc.setFontSize(11);
        if (dateCityPrefix) {
          doc.text(`${kotaTtd}, ${tanggalTtdFormatted}`, signX, startY, { align: 'center' });
          doc.text(`Kepala ${profile.namaSekolah || 'UPTD SDN Lombang Laok 1'}`, signX, startY + 5.8, {
            align: 'center',
          });
        } else {
          doc.text(`Kepala ${profile.namaSekolah || 'UPTD SDN Lombang Laok 1'}`, signX, startY, {
            align: 'center',
          });
        }
        const nameY = startY + (dateCityPrefix ? 30 : 25);
        doc.setFont('times', 'bold');
        const ksName = kepalaSekolah.nama || '........................................';
        doc.text(ksName, signX, nameY, { align: 'center' });
        const nameW = doc.getTextWidth(ksName);
        doc.setLineWidth(0.35);
        doc.line(signX - nameW / 2, nameY + 1, signX + nameW / 2, nameY + 1);
        doc.setFont('times', 'normal');
        doc.text(`NIP. ${nipKepalaFormatted}`, signX, nameY + 6, { align: 'center' });
      };

      if (jenisSurat === 'pindah') {
        // PAGE 1: SURAT KETERANGAN PINDAH SEKOLAH
        const kopBottom = drawKopPdf(doc, profile, kopLogoData, kopAddress);
        let y = kopBottom + 10;

        doc.setFont('times', 'bold');
        doc.setFontSize(12.5);
        const title1 = 'SURAT KETERANGAN PINDAH SEKOLAH';
        doc.text(title1, pageWidth / 2, y, { align: 'center' });
        const t1W = doc.getTextWidth(title1);
        doc.setLineWidth(0.4);
        doc.line(pageWidth / 2 - t1W / 2, y + 1, pageWidth / 2 + t1W / 2, y + 1);

        y += 5.5;
        doc.setFont('times', 'normal');
        doc.setFontSize(10.5);
        doc.text(`No. ${nomorSurat || '-'}`, pageWidth / 2, y, { align: 'center' });

        y += 12;
        doc.setFontSize(11);
        const opening = `Yang bertanda tangan di bawah ini, Kepala ${profile.namaSekolah || 'UPTD SDN Lombang Laok 1'} Kecamatan ${kecamatanSekolah} Kabupaten ${kabupatenSekolah}, Menerangkan bahwa siswa tersebut di bawah ini :`;
        const openLines = doc.splitTextToSize(opening, contentWidth);
        doc.text(openLines, marginX, y);
        y += openLines.length * 5.6 + 3.5;

        y = drawKeyValueRows(
          [
            ['Nama', (namaSiswa || '........................................').toUpperCase()],
            ['Tempat, tanggal lahir', ttlSiswa || '........................................'],
            ['Jenis Kelamin', jenisKelamin || '-'],
            ['Nomor Induk / NISN', nisNisn || '-'],
            ['Kelas', kelasLabel || '-'],
          ],
          y,
          44,
          marginX + 10,
          6.4,
          0
        );

        y += 4;
        const parentIntro =
          'Sesuai surat permohonan pindah yang diajukan oleh Orang Tua / Wali Siswa *) tersebut di bawah ini :';
        const pLines = doc.splitTextToSize(parentIntro, contentWidth);
        doc.text(pLines, marginX, y);
        y += pLines.length * 5.6 + 3.5;

        y = drawKeyValueRows(
          [
            ['Nama', (namaOrtu || '........................................').toUpperCase()],
            ['Pekerjaan', pekerjaanOrtu || '-'],
            ['Alamat', alamatOrtu || '-'],
          ],
          y,
          44,
          marginX + 10,
          6.4
        );

        y += 6;
        const tujuanText = `Untuk pindah sekolah ke ${sekolahTujuan || '........................................'} Kecamatan ${stripRegionPrefix(kecamatanTujuan) || '....................'} Kabupaten ${stripRegionPrefix(kabupatenTujuan) || '....................'} Provinsi ${stripRegionPrefix(provinsiTujuan) || '....................'} dengan alasan ${alasanPindah || 'ingin mengikuti orang tua'}.`;
        const tLines = doc.splitTextToSize(tujuanText, contentWidth);
        doc.text(tLines, marginX, y);
        y += tLines.length * 5.6 + 5;

        const attText = `Bersama ini kami sertakan ${lampiranText || 'Buku Laporan Penilaian Hasil Belajar ( RAPOR ) yang bersangkutan dan surat permohonan pindah orang tua / wali siswa.'}`;
        const aLines = doc.splitTextToSize(attText, contentWidth);
        doc.text(aLines, marginX, y);
        y += aLines.length * 5.6 + 16;

        drawPrincipalSignature(y, true);

        // PAGE 2: SURAT PERMOHONAN PINDAH SEKOLAH
        if (includePermohonan) {
          doc.addPage();
          let y2 = 24;
          doc.setFont('times', 'bold');
          doc.setFontSize(12.5);
          doc.text('SURAT PERMOHONAN PINDAH SEKOLAH', pageWidth / 2, y2, { align: 'center' });

          y2 += 12;
          doc.setFont('times', 'normal');
          doc.setFontSize(11);
          const addrX = pageWidth - marginX - 66;
          doc.text('Kepada:', addrX, y2);
          doc.text(`Yth. Kepala ${profile.namaSekolah || 'UPTD SDN Lombang Laok 1'}`, addrX, y2 + 5.5);
          doc.text('Di_', addrX, y2 + 11);
          doc.text(desaSekolah, addrX + 10, y2 + 16.5);

          y2 += 28;
          doc.text('Dengan hormat,', marginX, y2);
          doc.text('Yang bertanda tangan di bawah ini :', marginX, y2 + 7);
          y2 += 14;

          y2 = drawKeyValueRows(
            [
              ['Nama', namaOrtu || '........................................'],
              ['Pekerjaan', pekerjaanOrtu || '........................................'],
              ['Alamat', alamatOrtu || '........................................'],
            ],
            y2,
            44,
            marginX,
            6.6
          );

          y2 += 6;
          doc.text('Bapak / Ibu / Wali*) dari siswa :', marginX, y2);
          y2 += 7;

          y2 = drawKeyValueRows(
            [
              ['Nama', namaSiswa ? namaSiswa.toUpperCase() : '........................................'],
              ['Tempat, tanggal lahir', ttlSiswa || '........................................'],
              ['Jenis Kelamin', jenisKelamin || '........................................'],
              ['Nomor Induk / NISN', nisNisn || '........................................'],
              ['Kelas', kelasLabel || '........................................'],
            ],
            y2,
            44,
            marginX,
            6.6
          );

          y2 += 6;
          const reqText = `Mengajukan permohonan pindah belajar untuk siswa tersebut di atas ke ${sekolahTujuan || '........................................'} Kecamatan ${stripRegionPrefix(kecamatanTujuan) || '....................'} Kabupaten ${stripRegionPrefix(kabupatenTujuan) || '....................'} Provinsi ${stripRegionPrefix(provinsiTujuan) || '....................'} dengan alasan ${alasanPindah || 'ingin mengikuti orang tua'}.`;
          const rLines = doc.splitTextToSize(reqText, contentWidth);
          doc.text(rLines, marginX, y2);
          y2 += rLines.length * 5.8 + 6;

          doc.text('Atas perhatian dan kerja sama saudara, kami ucapkan terima kasih.', marginX, y2);
          y2 += 18;

          const signX2 = pageWidth - marginX - 38;
          doc.text(`${kotaTtd}, ${tanggalTtdFormatted}`, signX2, y2, { align: 'center' });
          doc.text('Hormat Kami', signX2, y2 + 6, { align: 'center' });
          doc.setFont('times', 'bold');
          doc.text(
            `( ${namaOrtu || '........................................'} )`,
            signX2,
            y2 + 30,
            { align: 'center' }
          );
        }

        // PAGE 3: SURAT KETERANGAN TELAH MENERIMA SISWA PINDAHAN (Single A4 sheet!)
        if (includeBalasan) {
          doc.addPage();
          let y3 = 20;
          doc.setFont('times', 'bold');
          doc.setFontSize(12);
          const t3 = 'SURAT KETERANGAN TELAH MENERIMA SISWA PINDAHAN';
          doc.text(t3, pageWidth / 2, y3, { align: 'center' });
          const t3W = doc.getTextWidth(t3);
          doc.setLineWidth(0.4);
          doc.line(pageWidth / 2 - t3W / 2, y3 + 1, pageWidth / 2 + t3W / 2, y3 + 1);

          y3 += 11;
          doc.setFont('times', 'normal');
          doc.setFontSize(10.5);
          doc.text('Yang bertanda tangan di bawah ini, kepala sekolah', marginX, y3);
          y3 += 6.5;
          y3 = drawKeyValueRows(
            [
              ['Nama', '....................................................................'],
              ['NSS', '....................................................................'],
              ['Alamat', '....................................................................'],
            ],
            y3,
            34,
            marginX,
            6.0
          );

          y3 += 4.5;
          doc.text('Menerangkan telah menerima pindahan siswa tersebut di bawah ini :', marginX, y3);
          y3 += 6.5;
          y3 = drawKeyValueRows(
            [
              ['Nama', namaSiswa ? namaSiswa.toUpperCase() : '....................................................................'],
              ['Nomor Induk / NISN', nisNisn || '....................................................................'],
              ['Kelas', kelasLabel || '....................................................................'],
              ['Jenis Kelamin', jenisKelamin || '....................................................................'],
            ],
            y3,
            38,
            marginX,
            6.0
          );

          y3 += 4.5;
          const replyClose =
            'Sesuai dengan surat keterangan pindah sekolah yang Bapak / Ibu kirim kepada kami. Kemudian harap lembar balasan ini dapat digunakan sesuai dengan keperluan administrasi sekolah.';
          const rcLines = doc.splitTextToSize(replyClose, contentWidth);
          doc.text(rcLines, marginX, y3);
          y3 += rcLines.length * 5.2 + 8;

          const signX3 = pageWidth - marginX - 36;
          doc.text('Kepala Sekolah', signX3, y3, { align: 'center' });
          doc.text('........................................', signX3, y3 + 22, { align: 'center' });
          doc.text('NIP.', signX3 - 20, y3 + 27.5);

          // Dashed cut line
          y3 += 35;
          doc.setLineDashPattern([2, 2], 0);
          doc.line(marginX, y3, pageWidth - marginX - 102, y3);
          doc.line(pageWidth - marginX - 72, y3, pageWidth - marginX, y3);
          doc.setLineDashPattern([], 0);
          doc.setFontSize(9.5);
          doc.text('potong disini', pageWidth / 2, y3 + 1, { align: 'center' });

          // 12-box NSS grid
          y3 += 9;
          const boxSize = 6.2;
          const totalBoxW = boxSize * 12;
          const boxStartX = pageWidth - marginX - totalBoxW;
          doc.setFontSize(9.5);
          doc.text('Nomor Statistik Sekolah', boxStartX, y3);
          y3 += 2;
          doc.setLineWidth(0.3);
          for (let i = 0; i < 12; i++) {
            doc.rect(boxStartX + i * boxSize, y3, boxSize, boxSize);
          }

          y3 += 12;
          doc.setFontSize(10);
          const replyRows = [
            'NAMA SEKOLAH',
            'STATUS SEKOLAH',
            'ALAMAT SEKOLAH',
            'DESA/KELURAHAN',
            'KECAMATAN',
            'KABUPATEN',
            'PROPINSI',
            'DITERIMA TANGGAL',
            'DI KELAS',
          ];
          replyRows.forEach((lbl) => {
            doc.text(lbl, marginX, y3);
            doc.text(':', marginX + 46, y3);
            doc.text('...................................................................................', marginX + 50, y3);
            y3 += 6.5;
          });

          y3 += 7;
          doc.setFontSize(10.5);
          doc.text('Kepala Sekolah', signX3, y3, { align: 'center' });
          doc.text('........................................', signX3, y3 + 22, { align: 'center' });
          doc.text('NIP.', signX3 - 20, y3 + 27.5);
        }

        const safeName = (namaSiswa || 'siswa').toLowerCase().replace(/[^a-z0-9]+/g, '_');
        doc.save(`surat_pindah_${safeName}.pdf`);
      } else {
        // SURAT KETERANGAN AKTIF BELAJAR
        const kopBottom = drawKopPdf(doc, profile, kopLogoData, kopAddress);
        let y = kopBottom + 12;

        doc.setFont('times', 'bold');
        doc.setFontSize(12.5);
        const title = 'SURAT KETERANGAN AKTIF BELAJAR';
        doc.text(title, pageWidth / 2, y, { align: 'center' });
        const tW = doc.getTextWidth(title);
        doc.setLineWidth(0.4);
        doc.line(pageWidth / 2 - tW / 2, y + 1, pageWidth / 2 + tW / 2, y + 1);

        y += 5.5;
        doc.setFont('times', 'normal');
        doc.setFontSize(10.5);
        doc.text(`No. ${nomorSurat || '-'}`, pageWidth / 2, y, { align: 'center' });

        y += 14;
        doc.setFontSize(11);
        const intro = `Yang bertanda tangan di bawah ini, Kepala ${profile.namaSekolah || 'UPTD SDN Lombang Laok 1'} Kecamatan ${kecamatanSekolah} Kabupaten ${kabupatenSekolah}, menerangkan dengan sesungguhnya bahwa :`;
        const introLines = doc.splitTextToSize(intro, contentWidth);
        doc.text(introLines, marginX, y);
        y += introLines.length * 5.8 + 5;

        y = drawKeyValueRows(
          [
            ['Nama', (namaSiswa || '........................................').toUpperCase()],
            ['Tempat, tanggal lahir', ttlSiswa || '........................................'],
            ['Jenis Kelamin', jenisKelamin || '-'],
            ['Nomor Induk / NISN', nisNisn || '-'],
            ['Kelas', kelasLabel || '-'],
            ['Tahun Pelajaran / Semester', `${profile.tahunPelajaran || '-'} / ${profile.semester || '-'}`],
            ['Nama Orang Tua / Wali', namaOrtu || '-'],
            ['Alamat', alamatSiswa || alamatOrtu || '-'],
          ],
          y,
          50,
          marginX + 8,
          6.8,
          0
        );

        y += 7;
        const bodyText = `Bahwa nama tersebut di atas benar-benar tercatat sebagai peserta didik aktif pada ${profile.namaSekolah || 'UPTD SDN Lombang Laok 1'} Tahun Pelajaran ${profile.tahunPelajaran || '-'} Semester ${profile.semester || '-'}${includeKelakuanBaik ? ' dan berkelakuan baik' : ''}.`;
        const bLines = doc.splitTextToSize(bodyText, contentWidth);
        doc.text(bLines, marginX, y);
        y += bLines.length * 5.8 + 6;

        const purposeText = `Surat keterangan ini diberikan untuk keperluan: ${keperluan || 'administrasi pendidikan'}.`;
        const prLines = doc.splitTextToSize(purposeText, contentWidth);
        doc.text(prLines, marginX, y);
        y += prLines.length * 5.8 + 6;

        const closeText =
          'Demikian surat keterangan ini dibuat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya.';
        const cLines = doc.splitTextToSize(closeText, contentWidth);
        doc.text(cLines, marginX, y);
        y += cLines.length * 5.8 + 18;

        drawPrincipalSignature(y, true);

        const safeName = (namaSiswa || 'siswa').toLowerCase().replace(/[^a-z0-9]+/g, '_');
        doc.save(`surat_aktif_belajar_${safeName}.pdf`);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal membuat PDF surat keterangan.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const KopHeaderHtml = () => (
    <header className="text-black mb-6">
      <div className="flex items-center gap-4">
        <img
          src={logoKop}
          alt="Logo Pemerintah Kabupaten Bangkalan"
          className="w-[74px] h-[88px] object-contain shrink-0"
        />
        <div className="flex-1 text-center leading-tight">
          <p className="text-[14px] font-normal tracking-wide uppercase">
            {profile.instansiInduk || 'PEMERINTAH KABUPATEN BANGKALAN'}
          </p>
          <p className="text-[20px] font-extrabold tracking-wide uppercase mt-0.5">
            {profile.dinasPendidikan || 'DINAS PENDIDIKAN'}
          </p>
          <p className="text-[18px] font-extrabold tracking-wide uppercase mt-0.5">
            {profile.namaSekolah || 'UPTD SDN LOMBANG LAOK 1'}
          </p>
          <p className="text-[11px] font-normal mt-1">{kopAddress || '-'}</p>
          {profile.email && (
            <p className="text-[11px] font-normal">Pos-el : {profile.email}</p>
          )}
        </div>
        <div className="w-[46px] shrink-0 hidden sm:block print:block" aria-hidden="true" />
      </div>
      <div className="mt-2.5 space-y-[3px]">
        <div className="h-0 border-t-[3.5px] border-black" />
        <div className="h-0 border-t border-black" />
      </div>
    </header>
  );

  const displayNamaSiswa = namaSiswa.trim() ? namaSiswa.trim().toUpperCase() : '........................................';
  const displayNamaOrtu = namaOrtu.trim() ? namaOrtu.trim().toUpperCase() : '........................................';

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto" id="surat-keterangan-view">
      {/* Screen Header Toolbar */}
      <div className="bg-white border border-[#dce6f5] rounded-2xl p-5 shadow-[0_2px_12px_rgba(21,65,146,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#17469e] text-white flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight truncate">
              Surat Keterangan Resmi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Terisi otomatis dari Master Siswa, Profil Sekolah, dan tanda tangan Kepala Sekolah aktif.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRecordSuratKeluar && (
            <button
              type="button"
              onClick={handleRecordToSuratKeluar}
              disabled={isRecording}
              className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5 text-[#17469e]" />
              <span>{isRecording ? 'Mencatat...' : 'Catat ke Surat Keluar'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="px-3.5 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5 text-[#139c64]" />
            <span>{isExportingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 bg-[#17469e] hover:bg-[#10357a] text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak A4</span>
          </button>
        </div>
      </div>

      {/* Feedback banners */}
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

      {/* Template Switcher Tabs */}
      <div className="bg-white border border-[#dce6f5] rounded-xl p-1.5 inline-flex flex-wrap gap-1.5 print:hidden">
        <button
          type="button"
          onClick={() => setJenisSurat('pindah')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            jenisSurat === 'pindah'
              ? 'bg-[#17469e] text-white'
              : 'text-slate-600 hover:bg-[#f1f6fc] hover:text-slate-900'
          }`}
        >
          <ArrowRightLeft className="w-3.5 h-3.5" />
          <span>Surat Keterangan Pindah Sekolah</span>
        </button>
        <button
          type="button"
          onClick={() => setJenisSurat('aktif')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            jenisSurat === 'aktif'
              ? 'bg-[#17469e] text-white'
              : 'text-slate-600 hover:bg-[#f1f6fc] hover:text-slate-900'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5" />
          <span>Surat Keterangan Aktif Belajar</span>
        </button>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start print:block">
        {/* LEFT PANEL: FORM */}
        <aside className="xl:col-span-5 bg-white border border-[#dce6f5] rounded-2xl p-5 space-y-5 print:hidden">
          {/* Student Picker */}
          <div className="space-y-2.5 pb-4 border-b border-slate-100">
            <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              Pilih Siswa dari Master Data
            </h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Cari nama, NISN, atau kelas..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
              />
            </div>
            <select
              id="sk-pilih-siswa"
              value={selectedSiswaKey}
              onChange={(e) => handleSelectSiswa(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
            >
              <option value="">-- Pilih Siswa ({sortedSiswa.length} ditemukan) --</option>
              {sortedSiswa.map((s) => {
                const key = s.nisn || s.nis || s.nama;
                return (
                  <option key={key} value={key}>
                    {s.nama} — {s.rombelSaatIni || s.kelas || '-'} ({s.nisn || s.nis || '-'})
                  </option>
                );
              })}
            </select>

            {jenisSurat === 'pindah' && mutasiKeluarList.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#17469e]" />
                  <span>Ambil cepat dari riwayat Mutasi Keluar:</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {mutasiKeluarList.slice(0, 4).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleApplyMutasi(m)}
                      className="px-2.5 py-1 bg-[#f1f6fc] hover:bg-[#e3edf9] text-[#17469e] border border-[#dce6f5] rounded-lg text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      {m.namaSiswa}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Letter Meta */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-4 border-b border-slate-100">
            <div className="space-y-1 sm:col-span-7">
              <label htmlFor="sk-nomor" className="text-[11px] font-semibold text-slate-700 block">
                Nomor Surat
              </label>
              <input
                id="sk-nomor"
                type="text"
                value={nomorSurat}
                onChange={(e) => setNomorSurat(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
              />
            </div>
            <div className="space-y-1 sm:col-span-5">
              <label htmlFor="sk-tanggal" className="text-[11px] font-semibold text-slate-700 block">
                Tanggal Surat
              </label>
              <input
                id="sk-tanggal"
                type="date"
                value={tanggalSurat}
                onChange={(e) => setTanggalSurat(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
              />
            </div>
          </div>

          {/* Student Details */}
          <div className="space-y-3 pb-4 border-b border-slate-100">
            <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              Identitas Siswa
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="sk-nama-siswa" className="text-[11px] font-semibold text-slate-700 block">
                  Nama Lengkap Siswa
                </label>
                <input
                  id="sk-nama-siswa"
                  type="text"
                  value={namaSiswa}
                  onChange={(e) => setNamaSiswa(e.target.value)}
                  placeholder="Contoh: AHMAD HANDIAKSAH AIRLANGGA"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sk-ttl" className="text-[11px] font-semibold text-slate-700 block">
                  Tempat, Tanggal Lahir
                </label>
                <input
                  id="sk-ttl"
                  type="text"
                  value={ttlSiswa}
                  onChange={(e) => setTtlSiswa(e.target.value)}
                  placeholder="Bangkalan, 17/02/2019"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sk-jk" className="text-[11px] font-semibold text-slate-700 block">
                  Jenis Kelamin
                </label>
                <select
                  id="sk-jk"
                  value={jenisKelamin}
                  onChange={(e) => setJenisKelamin(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                >
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="sk-nisn" className="text-[11px] font-semibold text-slate-700 block">
                  Nomor Induk / NISN
                </label>
                <input
                  id="sk-nisn"
                  type="text"
                  value={nisNisn}
                  onChange={(e) => setNisNisn(e.target.value)}
                  placeholder="3194658055"
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sk-kelas" className="text-[11px] font-semibold text-slate-700 block">
                  Kelas
                </label>
                <input
                  id="sk-kelas"
                  type="text"
                  value={kelasLabel}
                  onChange={(e) => setKelasLabel(e.target.value)}
                  placeholder="II (Dua)"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              {jenisSurat === 'aktif' && (
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="sk-alamat-siswa" className="text-[11px] font-semibold text-slate-700 block">
                    Alamat Siswa
                  </label>
                  <input
                    id="sk-alamat-siswa"
                    type="text"
                    value={alamatSiswa}
                    onChange={(e) => setAlamatSiswa(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Parent / Guardian Details */}
          <div className="space-y-3 pb-4 border-b border-slate-100">
            <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              Orang Tua / Wali Siswa
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="sk-ortu-nama" className="text-[11px] font-semibold text-slate-700 block">
                  Nama Orang Tua / Wali
                </label>
                <input
                  id="sk-ortu-nama"
                  type="text"
                  value={namaOrtu}
                  onChange={(e) => setNamaOrtu(e.target.value)}
                  placeholder="Contoh: ACHMAD RIFA'I"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
              </div>
              {jenisSurat === 'pindah' && (
                <>
                  <div className="space-y-1">
                    <label htmlFor="sk-ortu-kerja" className="text-[11px] font-semibold text-slate-700 block">
                      Pekerjaan
                    </label>
                    <input
                      id="sk-ortu-kerja"
                      type="text"
                      value={pekerjaanOrtu}
                      onChange={(e) => setPekerjaanOrtu(e.target.value)}
                      placeholder="Contoh: Wiraswasta"
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="sk-ortu-alamat" className="text-[11px] font-semibold text-slate-700 block">
                      Alamat Orang Tua / Wali
                    </label>
                    <input
                      id="sk-ortu-alamat"
                      type="text"
                      value={alamatOrtu}
                      onChange={(e) => setAlamatOrtu(e.target.value)}
                      placeholder="Contoh: Nyabegan Lombang Daya Kec. Blega"
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Conditional: Pindah Sekolah Fields vs Aktif Belajar Fields */}
          {jenisSurat === 'pindah' ? (
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Sekolah Tujuan &amp; Lampiran
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="sk-tujuan" className="text-[11px] font-semibold text-slate-700 block">
                    Nama Sekolah Tujuan
                  </label>
                  <input
                    id="sk-tujuan"
                    type="text"
                    value={sekolahTujuan}
                    onChange={(e) => setSekolahTujuan(e.target.value)}
                    placeholder="Contoh: UPTD SDN Bancaran 2"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sk-kec-tujuan" className="text-[11px] font-semibold text-slate-700 block">
                    Kecamatan Tujuan
                  </label>
                  <input
                    id="sk-kec-tujuan"
                    type="text"
                    value={kecamatanTujuan}
                    onChange={(e) => setKecamatanTujuan(e.target.value)}
                    placeholder="Contoh: Bangkalan"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sk-kab-tujuan" className="text-[11px] font-semibold text-slate-700 block">
                    Kabupaten / Kota Tujuan
                  </label>
                  <input
                    id="sk-kab-tujuan"
                    type="text"
                    value={kabupatenTujuan}
                    onChange={(e) => setKabupatenTujuan(e.target.value)}
                    placeholder="Contoh: Bangkalan"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sk-prov-tujuan" className="text-[11px] font-semibold text-slate-700 block">
                    Provinsi Tujuan
                  </label>
                  <input
                    id="sk-prov-tujuan"
                    type="text"
                    value={provinsiTujuan}
                    onChange={(e) => setProvinsiTujuan(e.target.value)}
                    placeholder="Contoh: Jawa Timur"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sk-alasan" className="text-[11px] font-semibold text-slate-700 block">
                    Alasan Pindah
                  </label>
                  <input
                    id="sk-alasan"
                    type="text"
                    value={alasanPindah}
                    onChange={(e) => setAlasanPindah(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="sk-lampiran" className="text-[11px] font-semibold text-slate-700 block">
                    Lampiran Berkas
                  </label>
                  <textarea
                    id="sk-lampiran"
                    rows={2}
                    value={lampiranText}
                    onChange={(e) => setLampiranText(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                  />
                </div>
              </div>

              <div className="pt-2 space-y-2 border-t border-slate-100">
                <p className="text-[11px] font-semibold text-slate-700">
                  Lampiran lembar paket surat pindah (PDF &amp; cetak):
                </p>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includePermohonan}
                    onChange={(e) => setIncludePermohonan(e.target.checked)}
                    className="rounded border-slate-300 text-[#17469e] focus:ring-[#17469e]"
                  />
                  <span>Hal. 2: Surat Permohonan Pindah (Orang Tua / Wali)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeBalasan}
                    onChange={(e) => setIncludeBalasan(e.target.checked)}
                    className="rounded border-slate-300 text-[#17469e] focus:ring-[#17469e]"
                  />
                  <span>Hal. 3: Surat Balasan Telah Menerima Siswa Pindahan</span>
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Keperluan Surat
              </h3>
              <div className="space-y-1.5">
                <label htmlFor="sk-keperluan" className="text-[11px] font-semibold text-slate-700 block">
                  Peruntukan / Keperluan
                </label>
                <textarea
                  id="sk-keperluan"
                  rows={2}
                  value={keperluan}
                  onChange={(e) => setKeperluan(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {KEPERLUAN_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setKeperluan(preset)}
                      className={`px-2 py-1 rounded-md text-[10px] font-medium border cursor-pointer transition-colors text-left ${
                        keperluan === preset
                          ? 'bg-[#17469e] text-white border-[#17469e]'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={includeKelakuanBaik}
                  onChange={(e) => setIncludeKelakuanBaik(e.target.checked)}
                  className="rounded border-slate-300 text-[#17469e] focus:ring-[#17469e]"
                />
                <span>Cantumkan keterangan &ldquo;dan berkelakuan baik&rdquo;</span>
              </label>
            </div>
          )}
        </aside>

        {/* RIGHT PANEL: LIVE A4 DOCUMENT PREVIEW */}
        <div
          id="surat-keterangan-print-sheet"
          className="xl:col-span-7 space-y-6 print:w-full print:space-y-0"
        >
          {jenisSurat === 'pindah' ? (
            <>
              {/* HALAMAN 1: SURAT KETERANGAN PINDAH SEKOLAH */}
              <article className="bg-white border border-[#dce6f5] rounded-2xl p-8 sm:p-11 shadow-[0_2px_12px_rgba(21,65,146,0.04)] text-black text-[13px] leading-[1.65] print:border-0 print:rounded-none print:shadow-none print:p-0 print:break-after-page">
                <KopHeaderHtml />

                <div className="text-center mb-6">
                  <h3 className="text-[15px] font-extrabold uppercase underline underline-offset-4 tracking-wide">
                    SURAT KETERANGAN PINDAH SEKOLAH
                  </h3>
                  <p className="text-[12px] mt-1">No. {nomorSurat || '-'}</p>
                </div>

                <p className="mb-3 text-justify">
                  Yang bertanda tangan di bawah ini, Kepala {profile.namaSekolah || 'UPTD SDN Lombang Laok 1'} Kecamatan{' '}
                  {kecamatanSekolah} Kabupaten {kabupatenSekolah}, Menerangkan bahwa siswa tersebut di bawah ini :
                </p>

                <table className="w-full mb-4 border-collapse text-[13px]">
                  <tbody>
                    <tr>
                      <td className="py-0.5 pl-4 sm:pl-8 w-52 align-top">Nama</td>
                      <td className="py-0.5 w-4 align-top">:</td>
                      <td className="py-0.5 font-bold uppercase">{displayNamaSiswa}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pl-4 sm:pl-8 align-top">Tempat, tanggal lahir</td>
                      <td className="py-0.5 align-top">:</td>
                      <td className="py-0.5">{ttlSiswa || '........................................'}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pl-4 sm:pl-8 align-top">Jenis Kelamin</td>
                      <td className="py-0.5 align-top">:</td>
                      <td className="py-0.5">{jenisKelamin || '-'}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pl-4 sm:pl-8 align-top">Nomor Induk / NISN</td>
                      <td className="py-0.5 align-top">:</td>
                      <td className="py-0.5 tabular-nums">{nisNisn || '-'}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pl-4 sm:pl-8 align-top">Kelas</td>
                      <td className="py-0.5 align-top">:</td>
                      <td className="py-0.5">{kelasLabel || '-'}</td>
                    </tr>
                  </tbody>
                </table>

                <p className="mb-2.5 text-justify">
                  Sesuai surat permohonan pindah yang diajukan oleh Orang Tua / Wali Siswa *) tersebut di bawah ini :
                </p>

                <table className="w-full mb-5 border-collapse text-[13px]">
                  <tbody>
                    <tr>
                      <td className="py-0.5 pl-4 sm:pl-8 w-52 align-top">Nama</td>
                      <td className="py-0.5 w-4 align-top">:</td>
                      <td className="py-0.5 font-semibold uppercase">{displayNamaOrtu}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pl-4 sm:pl-8 align-top">Pekerjaan</td>
                      <td className="py-0.5 align-top">:</td>
                      <td className="py-0.5">{pekerjaanOrtu || '-'}</td>
                    </tr>
                    <tr>
                      <td className="py-0.5 pl-4 sm:pl-8 align-top">Alamat</td>
                      <td className="py-0.5 align-top">:</td>
                      <td className="py-0.5">{alamatOrtu || '-'}</td>
                    </tr>
                  </tbody>
                </table>

                <p className="mb-4 text-justify">
                  Untuk pindah sekolah ke{' '}
                  <strong>{sekolahTujuan || '........................................'}</strong> Kecamatan{' '}
                  {stripRegionPrefix(kecamatanTujuan) || '....................'} Kabupaten{' '}
                  {stripRegionPrefix(kabupatenTujuan) || '....................'} Provinsi{' '}
                  {stripRegionPrefix(provinsiTujuan) || '....................'} dengan alasan{' '}
                  {alasanPindah || 'ingin mengikuti orang tua'}.
                </p>

                <p className="mb-10 text-justify">
                  Bersama ini kami sertakan {lampiranText}
                </p>

                <div className="flex justify-end break-inside-avoid">
                  <div className="w-64 text-left text-[13px] space-y-0.5">
                    <p>
                      {kotaTtd}, {tanggalTtdFormatted}
                    </p>
                    <p>Kepala {profile.namaSekolah || 'UPTD SDN Lombang Laok 1'}</p>
                    <div className="h-20" />
                    <p className="font-bold underline underline-offset-4">{kepalaSekolah.nama}</p>
                    <p className="tabular-nums">NIP. {nipKepalaFormatted}</p>
                  </div>
                </div>
              </article>

              {/* HALAMAN 2: SURAT PERMOHONAN PINDAH SEKOLAH */}
              {includePermohonan && (
                <article className="bg-white border border-[#dce6f5] rounded-2xl p-8 sm:p-11 shadow-[0_2px_12px_rgba(21,65,146,0.04)] text-black text-[13px] leading-[1.65] print:border-0 print:rounded-none print:shadow-none print:p-0 print:break-after-page">
                  <h3 className="text-center text-[15px] font-extrabold uppercase tracking-wide mb-8">
                    SURAT PERMOHONAN PINDAH SEKOLAH
                  </h3>

                  <div className="flex justify-end mb-8">
                    <div className="w-64 text-[13px] space-y-0.5">
                      <p>Kepada:</p>
                      <p>Yth. Kepala {profile.namaSekolah || 'UPTD SDN Lombang Laok 1'}</p>
                      <p>Di_</p>
                      <p className="pl-6">{desaSekolah}</p>
                    </div>
                  </div>

                  <p className="mb-2">Dengan hormat,</p>
                  <p className="mb-2.5">Yang bertanda tangan di bawah ini :</p>

                  <table className="w-full mb-5 border-collapse text-[13px]">
                    <tbody>
                      <tr>
                        <td className="py-0.5 w-44">Nama</td>
                        <td className="py-0.5 w-4">:</td>
                        <td className="py-0.5">{namaOrtu || '........................................'}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5">Pekerjaan</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5">{pekerjaanOrtu || '........................................'}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5">Alamat</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5">{alamatOrtu || '........................................'}</td>
                      </tr>
                    </tbody>
                  </table>

                  <p className="mb-2.5">Bapak / Ibu / Wali*) dari siswa :</p>

                  <table className="w-full mb-6 border-collapse text-[13px]">
                    <tbody>
                      <tr>
                        <td className="py-0.5 w-44">Nama</td>
                        <td className="py-0.5 w-4">:</td>
                        <td className="py-0.5 font-semibold uppercase">
                          {namaSiswa ? namaSiswa.toUpperCase() : '........................................'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5">Tempat, tanggal lahir</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5">{ttlSiswa || '........................................'}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5">Jenis Kelamin</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5">{jenisKelamin || '........................................'}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5">Nomor Induk / NISN</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5 tabular-nums">{nisNisn || '........................................'}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5">Kelas</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5">{kelasLabel || '........................................'}</td>
                      </tr>
                    </tbody>
                  </table>

                  <p className="mb-4 text-justify">
                    Mengajukan permohonan pindah belajar untuk siswa tersebut di atas ke{' '}
                    {sekolahTujuan || '........................................'} Kecamatan{' '}
                    {stripRegionPrefix(kecamatanTujuan) || '....................'} Kabupaten{' '}
                    {stripRegionPrefix(kabupatenTujuan) || '....................'} Provinsi{' '}
                    {stripRegionPrefix(provinsiTujuan) || '....................'} dengan alasan{' '}
                    {alasanPindah || 'ingin mengikuti orang tua'}.
                  </p>

                  <p className="mb-10">
                    Atas perhatian dan kerja sama saudara, kami ucapkan terima kasih.
                  </p>

                  <div className="flex justify-end break-inside-avoid">
                    <div className="w-64 text-center text-[13px] space-y-0.5">
                      <p>
                        {kotaTtd}, {tanggalTtdFormatted}
                      </p>
                      <p>Hormat Kami</p>
                      <div className="h-20" />
                      <p className="font-bold">
                        ( {namaOrtu || '........................................'} )
                      </p>
                    </div>
                  </div>
                </article>
              )}

              {/* HALAMAN 3: SURAT KETERANGAN TELAH MENERIMA SISWA PINDAHAN */}
              {includeBalasan && (
                <article className="bg-white border border-[#dce6f5] rounded-2xl p-8 sm:p-10 shadow-[0_2px_12px_rgba(21,65,146,0.04)] text-black text-[12px] leading-[1.5] print:border-0 print:rounded-none print:shadow-none print:p-0 break-inside-avoid">
                  <h3 className="text-center text-[14px] font-extrabold uppercase underline underline-offset-4 tracking-wide mb-5">
                    SURAT KETERANGAN TELAH MENERIMA SISWA PINDAHAN
                  </h3>

                  <p className="mb-1.5">Yang bertanda tangan di bawah ini, kepala sekolah</p>
                  <table className="w-full mb-3.5 border-collapse text-[12px]">
                    <tbody>
                      <tr>
                        <td className="py-0.5 w-36">Nama</td>
                        <td className="py-0.5 w-4">:</td>
                        <td className="py-0.5">................................................................................</td>
                      </tr>
                      <tr>
                        <td className="py-0.5">NSS</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5">................................................................................</td>
                      </tr>
                      <tr>
                        <td className="py-0.5">Alamat</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5">................................................................................</td>
                      </tr>
                    </tbody>
                  </table>

                  <p className="mb-1.5">Menerangkan telah menerima pindahan siswa tersebut di bawah ini :</p>
                  <table className="w-full mb-3.5 border-collapse text-[12px]">
                    <tbody>
                      <tr>
                        <td className="py-0.5 w-36">Nama</td>
                        <td className="py-0.5 w-4">:</td>
                        <td className="py-0.5 font-semibold uppercase">
                          {namaSiswa ? namaSiswa.toUpperCase() : '................................................................................'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-0.5">Nomor Induk / NISN</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5 tabular-nums">{nisNisn || '................................................................................'}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5">Kelas</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5">{kelasLabel || '................................................................................'}</td>
                      </tr>
                      <tr>
                        <td className="py-0.5">Jenis Kelamin</td>
                        <td className="py-0.5">:</td>
                        <td className="py-0.5">{jenisKelamin || '................................................................................'}</td>
                      </tr>
                    </tbody>
                  </table>

                  <p className="mb-5 text-justify">
                    Sesuai dengan surat keterangan pindah sekolah yang Bapak / Ibu kirim kepada kami. Kemudian
                    harap lembar balasan ini dapat digunakan sesuai dengan keperluan administrasi sekolah.
                  </p>

                  <div className="flex justify-end mb-4">
                    <div className="w-56 text-left text-[12px]">
                      <p className="text-center">Kepala Sekolah</p>
                      <div className="h-14 border-b border-dotted border-black" />
                      <p className="pt-1">NIP.</p>
                    </div>
                  </div>

                  {/* Potong disini divider */}
                  <div className="relative flex items-center justify-center my-4">
                    <div className="flex-1 border-t border-dashed border-black" />
                    <span className="px-3 text-[11px] italic">potong disini</span>
                    <div className="flex-1 border-t border-dashed border-black" />
                  </div>

                  {/* 12-box NSS grid */}
                  <div className="flex flex-col items-end mb-4">
                    <p className="text-[11px] mb-1 w-[264px]">Nomor Statistik Sekolah</p>
                    <div className="grid grid-cols-12 border border-black w-[264px]">
                      {Array.from({ length: 12 }).map((_, i) => (
                        <div
                          key={i}
                          className={`h-[22px] ${i < 11 ? 'border-r border-black' : ''}`}
                        />
                      ))}
                    </div>
                  </div>

                  <table className="w-full mb-5 border-collapse text-[11.5px]">
                    <tbody>
                      {[
                        'NAMA SEKOLAH',
                        'STATUS SEKOLAH',
                        'ALAMAT SEKOLAH',
                        'DESA/KELURAHAN',
                        'KECAMATAN',
                        'KABUPATEN',
                        'PROPINSI',
                        'DITERIMA TANGGAL',
                        'DI KELAS',
                      ].map((label) => (
                        <tr key={label}>
                          <td className="py-1 w-44 font-medium">{label}</td>
                          <td className="py-1 w-4">:</td>
                          <td className="py-1 border-b border-dotted border-black" />
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="flex justify-end">
                    <div className="w-56 text-left text-[12px]">
                      <p className="text-center">Kepala Sekolah</p>
                      <div className="h-14 border-b border-dotted border-black" />
                      <p className="pt-1">NIP.</p>
                    </div>
                  </div>
                </article>
              )}
            </>
          ) : (
            /* SURAT KETERANGAN AKTIF BELAJAR */
            <article className="bg-white border border-[#dce6f5] rounded-2xl p-8 sm:p-11 shadow-[0_2px_12px_rgba(21,65,146,0.04)] text-black text-[13px] leading-[1.7] print:border-0 print:rounded-none print:shadow-none print:p-0">
              <KopHeaderHtml />

              <div className="text-center mb-7">
                <h3 className="text-[15px] font-extrabold uppercase underline underline-offset-4 tracking-wide">
                  SURAT KETERANGAN AKTIF BELAJAR
                </h3>
                <p className="text-[12px] mt-1">No. {nomorSurat || '-'}</p>
              </div>

              <p className="mb-4 text-justify">
                Yang bertanda tangan di bawah ini, Kepala {profile.namaSekolah || 'UPTD SDN Lombang Laok 1'} Kecamatan{' '}
                {kecamatanSekolah} Kabupaten {kabupatenSekolah}, menerangkan dengan sesungguhnya bahwa :
              </p>

              <table className="w-full mb-5 border-collapse text-[13px]">
                <tbody>
                  <tr>
                    <td className="py-0.5 pl-4 sm:pl-8 w-60 align-top">Nama</td>
                    <td className="py-0.5 w-4 align-top">:</td>
                    <td className="py-0.5 font-bold uppercase">{displayNamaSiswa}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 pl-4 sm:pl-8 align-top">Tempat, tanggal lahir</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{ttlSiswa || '........................................'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 pl-4 sm:pl-8 align-top">Jenis Kelamin</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{jenisKelamin || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 pl-4 sm:pl-8 align-top">Nomor Induk / NISN</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5 tabular-nums">{nisNisn || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 pl-4 sm:pl-8 align-top">Kelas</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{kelasLabel || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 pl-4 sm:pl-8 align-top">Tahun Pelajaran / Semester</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">
                      {profile.tahunPelajaran || '-'} / {profile.semester || '-'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-0.5 pl-4 sm:pl-8 align-top">Nama Orang Tua / Wali</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{namaOrtu || '-'}</td>
                  </tr>
                  <tr>
                    <td className="py-0.5 pl-4 sm:pl-8 align-top">Alamat</td>
                    <td className="py-0.5 align-top">:</td>
                    <td className="py-0.5">{alamatSiswa || alamatOrtu || '-'}</td>
                  </tr>
                </tbody>
              </table>

              <p className="mb-3.5 text-justify">
                Bahwa nama tersebut di atas benar-benar tercatat sebagai peserta didik aktif pada{' '}
                <strong>{profile.namaSekolah || 'UPTD SDN Lombang Laok 1'}</strong> Tahun Pelajaran{' '}
                {profile.tahunPelajaran || '-'} Semester {profile.semester || '-'}
                {includeKelakuanBaik ? ' dan berkelakuan baik' : ''}.
              </p>

              <p className="mb-3.5 text-justify">
                Surat keterangan ini diberikan untuk keperluan:{' '}
                <strong>{keperluan || 'administrasi pendidikan'}</strong>.
              </p>

              <p className="mb-10 text-justify">
                Demikian surat keterangan ini dibuat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya.
              </p>

              <div className="flex justify-end break-inside-avoid">
                <div className="w-64 text-left text-[13px] space-y-0.5">
                  <p>
                    {kotaTtd}, {tanggalTtdFormatted}
                  </p>
                  <p>Kepala {profile.namaSekolah || 'UPTD SDN Lombang Laok 1'}</p>
                  <div className="h-20" />
                  <p className="font-bold underline underline-offset-4">{kepalaSekolah.nama}</p>
                  <p className="tabular-nums">NIP. {nipKepalaFormatted}</p>
                </div>
              </div>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
