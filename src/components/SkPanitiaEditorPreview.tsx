import React, { useMemo, useRef, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ArrowDown,
  ArrowUp,
  Cloud,
  FileDown,
  ImagePlus,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Send,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { Guru, ProfilSekolah, SuratKeluar } from '../types';
import {
  formatKopAddress,
  formatTanggalIndonesia,
  resolveEffectiveKepalaSekolah,
  resolveKopLines,
} from '../utils/schoolProfile';
import {
  formatNipSpaced,
  formatUnitKerjaLabel,
  stripRegionPrefix,
} from '../utils/suratKeteranganUtils';
import { formatNamaGuru } from '../utils/guruUtils';
import {
  formatLabelNomorIndukGuru,
  formatNomorIndukByLabel,
  LABEL_NOMOR_INDUK_OPTIONS,
} from '../utils/skOtomatisUtils';
import {
  buildDefaultPanitiaRows,
  SK_TEMPLATE_DEFINITIONS,
  type SkPanitiaConfig,
  type SkPanitiaRow,
} from '../utils/skTemplateCatalog';

interface SkPanitiaEditorPreviewProps {
  config: SkPanitiaConfig;
  profile: ProfilSekolah;
  guruList: Guru[];
  suratKeluarCount: number;
  currentUserName?: string;
  isSavingCloud: boolean;
  onChangeConfig: (next: SkPanitiaConfig) => void;
  onSaveCloud: () => Promise<void>;
  onRecordSuratKeluar?: (record: SuratKeluar) => Promise<void>;
  onFeedback: (msg: { type: 'success' | 'error'; text: string }) => void;
}

type EditorTab = 'identitas' | 'hukum' | 'lampiran';

const LOGO_BANGKALAN = '/logo-bangkalan.png';

interface LoadedImage {
  dataUrl: string;
  width: number;
  height: number;
  format: 'PNG' | 'JPEG';
}

function loadImageAsDataUrl(url: string): Promise<LoadedImage | null> {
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
        const isJpeg = /^data:image\/jpe?g/i.test(url);
        resolve({
          dataUrl: canvas.toDataURL(isJpeg ? 'image/jpeg' : 'image/png'),
          width: canvas.width,
          height: canvas.height,
          format: isJpeg ? 'JPEG' : 'PNG',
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
  leftLogo: LoadedImage | null,
  rightLogo: LoadedImage | null,
  kopAddress: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  const sideLogoBox = 24;
  const hasLeft = Boolean(leftLogo);
  const hasRight = Boolean(rightLogo);

  if (leftLogo) {
    const maxH = 22;
    const maxW = 21;
    const ratio = leftLogo.height > 0 ? leftLogo.width / leftLogo.height : 0.85;
    let w = maxH * ratio;
    let h = maxH;
    if (w > maxW) {
      w = maxW;
      h = maxW / ratio;
    }
    doc.addImage(leftLogo.dataUrl, leftLogo.format, marginX + (sideLogoBox - w) / 2, 11 + (maxH - h) / 2, w, h);
  }

  if (rightLogo) {
    const maxH = 22;
    const maxW = 22;
    const ratio = rightLogo.height > 0 ? rightLogo.width / rightLogo.height : 1;
    let w = maxH * ratio;
    let h = maxH;
    if (w > maxW) {
      w = maxW;
      h = maxW / ratio;
    }
    doc.addImage(
      rightLogo.dataUrl,
      rightLogo.format,
      pageWidth - marginX - sideLogoBox + (sideLogoBox - w) / 2,
      11 + (maxH - h) / 2,
      w,
      h
    );
  }

  const textLeft = marginX + (hasLeft ? sideLogoBox : 0);
  const textRight = pageWidth - marginX - (hasRight ? sideLogoBox : 0);
  const centerX = hasLeft && hasRight ? pageWidth / 2 : (textLeft + textRight) / 2;
  const maxTextW = Math.max(80, textRight - textLeft - 4);
  const kopResolved = resolveKopLines(profile);

  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);
  doc.text(kopResolved.instansiInduk.toUpperCase(), centerX, 15.5, {
    align: 'center',
  });
  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.text(kopResolved.dinasPendidikan.toUpperCase(), centerX, 21.5, {
    align: 'center',
  });
  doc.setFontSize(13);
  doc.text(kopResolved.namaSekolahKop.toUpperCase(), centerX, 27, {
    align: 'center',
  });

  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  const addrLines = doc.splitTextToSize(kopResolved.alamatKop || kopAddress || '-', maxTextW);
  doc.text(addrLines, centerX, 31.3, { align: 'center' });

  let nextY = 31.3 + addrLines.length * 3.8;
  if (kopResolved.kontakKop) {
    doc.text(kopResolved.kontakKop, centerX, nextY, { align: 'center' });
    nextY += 3.5;
  }

  const lineY = Math.max(nextY + 0.5, 37.5);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1.0);
  doc.line(marginX, lineY, pageWidth - marginX, lineY);
  doc.setLineWidth(0.35);
  doc.line(marginX, lineY + 1.3, pageWidth - marginX, lineY + 1.3);

  return lineY + 1.3;
}

export default function SkPanitiaEditorPreview({
  config,
  profile,
  guruList,
  suratKeluarCount,
  currentUserName,
  isSavingCloud,
  onChangeConfig,
  onSaveCloud,
  onRecordSuratKeluar,
  onFeedback,
}: SkPanitiaEditorPreviewProps) {
  const def = SK_TEMPLATE_DEFINITIONS[config.templateId];
  const [editorTab, setEditorTab] = useState<EditorTab>('identitas');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [selectedAddGuruKey, setSelectedAddGuruKey] = useState('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const kepalaSekolah = useMemo(
    () => resolveEffectiveKepalaSekolah(profile, guruList),
    [profile, guruList]
  );

  const activeGuruList = useMemo(
    () =>
      [...guruList]
        .filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif')
        .sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' })),
    [guruList]
  );

  const unitKerjaLabel = useMemo(
    () => formatUnitKerjaLabel(profile.namaSekolah),
    [profile.namaSekolah]
  );
  const kopAddress = useMemo(() => formatKopAddress(profile), [profile]);
  const kecamatanClean = useMemo(
    () => stripRegionPrefix(profile.kecamatan) || 'Blega',
    [profile.kecamatan]
  );
  const tanggalSkFormatted = useMemo(
    () => formatTanggalIndonesia(config.tanggalSk),
    [config.tanggalSk]
  );
  const effectiveNamaKepala = config.namaKepalaOverride.trim() || kepalaSekolah.nama || '-';
  const effectiveNipKepala = useMemo(() => {
    const raw = config.nipKepalaOverride.trim() || kepalaSekolah.nip || '';
    return raw ? formatNipSpaced(raw) : '-';
  }, [config.nipKepalaOverride, kepalaSekolah.nip]);

  const update = (patch: Partial<SkPanitiaConfig>) => {
    onChangeConfig({
      ...config,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSyncGuru = () => {
    const rows = buildDefaultPanitiaRows(config.templateId, guruList, profile);
    update({ rows });
    onFeedback({
      type: 'success',
      text:
        config.templateId === 'komite_sekolah'
          ? 'Susunan awal pengurus Komite Sekolah dimuat ulang. Silakan isi nama pengurus/orang tua.'
          : `Daftar ${def.shortName} dimuat ulang otomatis dari ${activeGuruList.length} guru aktif.`,
    });
  };

  const handleRecordToSuratKeluar = async () => {
    if (!onRecordSuratKeluar) return;
    setIsRecording(true);
    try {
      const nextAgenda = String(suratKeluarCount + 1).padStart(3, '0');
      await onRecordSuratKeluar({
        noAgenda: nextAgenda,
        noSurat: config.nomorSk.trim() || '-',
        tanggalSurat: config.tanggalSk,
        tanggalDikirim: config.tanggalSk,
        penerima:
          config.templateId === 'komite_sekolah'
            ? `Pengurus Komite ${unitKerjaLabel}`
            : `Anggota ${def.shortName} ${unitKerjaLabel}`,
        perihal: `${def.perihalPrefix} TP ${config.tahunPelajaran}`,
        pembuat: currentUserName || 'Tata Usaha',
        status: 'Terkirim',
        arsipLink: '',
      });
      onFeedback({
        type: 'success',
        text: `${def.name} (${config.nomorSk}) berhasil dicatat ke Agenda Surat Keluar (#${nextAgenda}).`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: `Gagal mencatat ke Surat Keluar: ${err instanceof Error ? err.message : 'kesalahan sistem'}`,
      });
    } finally {
      setIsRecording(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onFeedback({ type: 'error', text: 'File logo harus berupa gambar (PNG/JPG).' });
      return;
    }
    if (file.size > 1024 * 1024 * 1.5) {
      onFeedback({ type: 'error', text: 'Ukuran file logo maksimal 1,5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        update({ logoSekolahKananDataUrl: reader.result });
        onFeedback({ type: 'success', text: 'Logo sekolah kanan berhasil dipasang pada kop SK.' });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const updateRow = (idx: number, patch: Partial<SkPanitiaRow>) => {
    const next = [...config.rows];
    next[idx] = { ...next[idx], ...patch };
    update({ rows: next });
  };

  const addEmptyRow = () => {
    update({
      rows: [
        ...config.rows,
        {
          id: `pan-${config.templateId}-${Date.now()}`,
          nama: '',
          labelNomorInduk: 'NIP.',
          nomorInduk: '',
          jabatanDinas: def.allowExternalMember ? 'Perwakilan Komite / Orang Tua' : 'Guru Kelas',
          jabatanPanitia: 'Anggota',
          uraianTugas: `Membantu pelaksanaan tugas ${def.shortName}`,
        },
      ],
    });
  };

  const addGuruFromMaster = () => {
    if (!selectedAddGuruKey) return;
    const found = activeGuruList.find(
      (g) => (g.nip || g.nuptk || g.nama) === selectedAddGuruKey
    );
    if (!found) return;
    const label = formatLabelNomorIndukGuru(found);
    const rawId = (found.nip && found.nip !== '-' ? found.nip : '') || found.nuptk || '';
    update({
      rows: [
        ...config.rows,
        {
          id: `pan-${config.templateId}-${Date.now()}`,
          nama: formatNamaGuru(found) || found.nama,
          labelNomorInduk: label,
          nomorInduk: formatNomorIndukByLabel(label, rawId),
          jabatanDinas: found.jenisPtk || 'Guru Kelas',
          jabatanPanitia: 'Anggota',
          uraianTugas: `Membantu pelaksanaan tugas ${def.shortName}`,
        },
      ],
    });
    setSelectedAddGuruKey('');
  };

  const removeRow = (idx: number) =>
    update({ rows: config.rows.filter((_, i) => i !== idx) });

  const moveRow = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= config.rows.length) return;
    const next = [...config.rows];
    [next[idx], next[target]] = [next[target], next[idx]];
    update({ rows: next });
  };

  const updateListField = (field: 'mengingat' | 'memperhatikan', idx: number, val: string) => {
    const next = [...config[field]];
    next[idx] = val;
    update({ [field]: next });
  };

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const marginX = 16;
      const contentWidth = pageWidth - marginX * 2;
      const labelX = marginX;
      const colonX = marginX + 31;
      const textX = marginX + 35;
      const textW = pageWidth - marginX - textX;
      const bottomLimit = pageHeight - 18;

      const kopForPdf = resolveKopLines(profile);
      const effectiveRightLogoUrl = config.logoSekolahKananDataUrl || kopForPdf.logoKananDataUrl;
      const [leftLogo, rightLogo] = await Promise.all([
        loadImageAsDataUrl(kopForPdf.logoKiriDataUrl || LOGO_BANGKALAN),
        effectiveRightLogoUrl
          ? loadImageAsDataUrl(effectiveRightLogoUrl)
          : Promise.resolve(null),
      ]);

      // PAGE 1: KOP + TITLE + MENIMBANG + MENGINGAT + MEMPERHATIKAN
      const kopBottomY = drawKopPdf(doc, profile, leftLogo, rightLogo, kopAddress);
      let y = kopBottomY + 8;

      const ensurePageSpace = (needed: number) => {
        if (y + needed > bottomLimit) {
          doc.addPage();
          y = 20;
        }
      };

      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text('KEPUTUSAN', pageWidth / 2, y, { align: 'center' });
      y += 5;
      doc.text(
        `KEPALA ${(profile.namaSekolah || 'UPTD SDN LOMBANG LAOK 1').toUpperCase()} ${config.kotaTtd.toUpperCase()}`,
        pageWidth / 2,
        y,
        { align: 'center' }
      );
      y += 5;
      doc.setFont('times', 'normal');
      doc.text(`NOMOR : ${config.nomorSk || '-'}`, pageWidth / 2, y, { align: 'center' });
      y += 8;

      doc.setFont('times', 'bold');
      doc.text('TENTANG', pageWidth / 2, y, { align: 'center' });
      y += 7;

      const judulLines = doc.splitTextToSize((config.judulTentang || '').toUpperCase(), contentWidth - 14);
      doc.text(judulLines, pageWidth / 2, y, { align: 'center', lineHeightFactor: 1.25 });
      y += judulLines.length * 5.1;
      doc.text(`TAHUN PELAJARAN ${config.tahunPelajaran || '-'}`, pageWidth / 2, y, {
        align: 'center',
      });
      y += 9;

      const renderNumberedSection = (label: string, items: string[]) => {
        const clean = items.map((s) => s.trim()).filter(Boolean);
        if (clean.length === 0) return;
        const numColW = 7;
        const bodyW = textW - numColW;
        doc.setFont('times', 'normal');
        doc.setFontSize(10.5);
        clean.forEach((item, idx) => {
          const wrapped = doc.splitTextToSize(item, bodyW);
          const itemH = wrapped.length * 4.9 + 1.4;
          ensurePageSpace(itemH);
          if (idx === 0) {
            doc.text(label, labelX, y);
            doc.text(':', colonX, y);
          }
          doc.text(`${idx + 1}.`, textX, y);
          doc.text(wrapped, textX + numColW, y, { lineHeightFactor: 1.28 });
          y += itemH;
        });
      };

      // Menimbang
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      const menimbangLines = doc.splitTextToSize(config.menimbang || '-', textW);
      ensurePageSpace(menimbangLines.length * 5 + 3);
      doc.text('Menimbang', labelX, y);
      doc.text(':', colonX, y);
      doc.text(menimbangLines, textX, y, { lineHeightFactor: 1.28 });
      y += menimbangLines.length * 5 + 2.5;

      // Mengingat
      renderNumberedSection('Mengingat', config.mengingat);
      y += 2;

      // Memperhatikan
      renderNumberedSection('Memperhatikan', config.memperhatikan);
      y += 8;

      // Move MEMUTUSKAN to new page if little space remains
      if (y > pageHeight - 108) {
        doc.addPage();
        y = 20;
      }

      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.text('M E M U T U S K A N', pageWidth / 2, y, { align: 'center' });
      y += 7;

      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      doc.text('Menetapkan', labelX, y);
      doc.text(':', colonX, y);
      y += 6;

      const diktum: Array<[string, string]> = [
        ['Pertama', config.menetapkan.pertama],
        ['Kedua', config.menetapkan.kedua],
        ['Ketiga', config.menetapkan.ketiga],
        ['Keempat', config.menetapkan.keempat],
      ];
      for (const [kLabel, kText] of diktum) {
        const lines = doc.splitTextToSize(kText || '-', textW);
        const h = lines.length * 5 + 2;
        ensurePageSpace(h);
        doc.text(kLabel, labelX, y);
        doc.text(':', colonX, y);
        doc.text(lines, textX, y, { lineHeightFactor: 1.28 });
        y += h;
      }

      // Signature block
      y += 12;
      ensurePageSpace(42);
      const sigX = pageWidth - 82;
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      doc.text('Ditetapkan di', sigX, y);
      doc.text(`:   ${config.kotaTtd || 'Bangkalan'}`, sigX + 26, y);
      y += 5;
      doc.text('Pada tanggal', sigX, y);
      doc.text(`:   ${tanggalSkFormatted}`, sigX + 26, y);
      y += 5;
      doc.text(`Kepala ${unitKerjaLabel}`, sigX, y);
      y += 22;

      doc.setFont('times', 'bold');
      doc.text(effectiveNamaKepala, sigX, y);
      doc.setLineWidth(0.35);
      doc.line(sigX, y + 0.8, sigX + doc.getTextWidth(effectiveNamaKepala), y + 0.8);
      y += 5;
      doc.setFont('times', 'normal');
      doc.text(`NIP. ${effectiveNipKepala}`, sigX, y);

      // LAMPIRAN PAGE
      doc.addPage();
      const blockX = pageWidth - 88;
      let ly = 16;
      doc.setFont('times', 'normal');
      doc.setFontSize(10);
      doc.text(config.lampiranLabel || 'Lampiran', blockX, ly);
      ly += 4.5;
      doc.text(`Keputusan Kepala ${unitKerjaLabel}`, blockX, ly);
      ly += 4.5;
      doc.text(`Nomor  : ${config.nomorSk || '-'}`, blockX, ly);
      ly += 4.5;
      doc.text(`Tanggal : ${tanggalSkFormatted || '-'}`, blockX, ly);
      ly += 1.6;
      doc.setLineWidth(0.45);
      doc.line(blockX, ly, pageWidth - 16, ly);
      ly += 9;

      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      const tLines = doc.splitTextToSize((config.lampiranTitle || '').toUpperCase(), contentWidth);
      doc.text(tLines, pageWidth / 2, ly, { align: 'center' });
      ly += tLines.length * 5;
      if (config.lampiranSubtitle) {
        doc.setFontSize(10.5);
        doc.text(config.lampiranSubtitle.toUpperCase(), pageWidth / 2, ly, { align: 'center' });
        ly += 5;
      }
      if (config.periodePelaksanaan) {
        doc.setFont('times', 'normal');
        doc.setFontSize(9.5);
        doc.text(`${def.defaultPeriodeLabel} : ${config.periodePelaksanaan}`, pageWidth / 2, ly, {
          align: 'center',
        });
        ly += 5;
      }
      ly += 2;

      autoTable(doc, {
        startY: ly,
        margin: { left: 16, right: 16, bottom: 18 },
        theme: 'grid',
        styles: {
          font: 'times',
          fontSize: 9,
          textColor: [0, 0, 0],
          lineColor: [0, 0, 0],
          lineWidth: 0.25,
          cellPadding: 2.5,
          valign: 'middle',
        },
        headStyles: {
          fontStyle: 'bold',
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          halign: 'center',
          lineWidth: 0.35,
        },
        columnStyles: {
          0: { cellWidth: 10, halign: 'center' },
          1: { cellWidth: 50 },
          2: { cellWidth: 33 },
          3: { cellWidth: 34 },
          4: { cellWidth: 51 },
        },
        head: [['NO', 'NAMA / NIP', 'JABATAN KEDINASAN', 'JABATAN DALAM\nPANITIA / TIM', 'URAIAN TUGAS']],
        body: config.rows.map((row, idx) => {
          const hasId = row.nomorInduk && row.nomorInduk !== '-' && row.nomorInduk.trim() !== '';
          return [
            String(idx + 1),
            {
              content: '\n ',
              rawNama: row.nama || '-',
              rawId: hasId ? `${row.labelNomorInduk} ${row.nomorInduk}` : '',
            } as unknown as string,
            row.jabatanDinas || '-',
            row.jabatanPanitia || '-',
            row.uraianTugas || '-',
          ];
        }),
        didDrawCell: (data) => {
          if (data.section === 'body' && data.column.index === 1) {
            const raw = data.cell.raw as { rawNama?: string; rawId?: string };
            if (raw && typeof raw === 'object') {
              const padX = data.cell.padding('left');
              const nameW = data.cell.width - padX * 2;
              const centerY = data.cell.y + data.cell.height / 2;
              doc.setTextColor(0, 0, 0);
              doc.setFont('times', 'bold');
              doc.setFontSize(9);
              const wrappedName = doc.splitTextToSize(raw.rawNama || '-', nameW);
              if (raw.rawId) {
                doc.text(wrappedName, data.cell.x + padX, centerY - 1.2);
                doc.setFont('times', 'normal');
                doc.setFontSize(8.2);
                doc.text(
                  raw.rawId,
                  data.cell.x + padX,
                  centerY - 1.2 + Math.max(4.1, wrappedName.length * 3.8)
                );
              } else {
                doc.text(wrappedName, data.cell.x + padX, centerY + 1);
              }
            }
          }
        },
      });

      const finalY =
        (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? ly + 40;
      let sigY = finalY + 12;
      if (sigY + 42 > pageHeight - 12) {
        doc.addPage();
        sigY = 22;
      }
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      const lsX = pageWidth - 78;
      doc.text(`${config.kotaTtd || 'Bangkalan'} , ${tanggalSkFormatted}`, lsX, sigY);
      sigY += 5;
      doc.text(`Kepala ${unitKerjaLabel}`, lsX, sigY);
      sigY += 5;
      doc.text(`Kecamatan ${kecamatanClean}`, lsX, sigY);
      sigY += 20;
      doc.setFont('times', 'bold');
      doc.text(effectiveNamaKepala, lsX, sigY);
      doc.setLineWidth(0.35);
      doc.line(lsX, sigY + 0.8, lsX + doc.getTextWidth(effectiveNamaKepala), sigY + 0.8);
      sigY += 5;
      doc.setFont('times', 'normal');
      doc.text(`NIP. ${effectiveNipKepala}`, lsX, sigY);

      const safeName = def.shortName.replace(/[^a-zA-Z0-9]+/g, '_');
      const safeNo = (config.nomorSk || 'sk').replace(/[^a-zA-Z0-9._-]+/g, '_');
      doc.save(`SK_${safeName}_${safeNo}.pdf`);
      onFeedback({ type: 'success', text: `File PDF ${def.name} berhasil diunduh.` });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: `Gagal membuat PDF: ${err instanceof Error ? err.message : 'kesalahan sistem'}`,
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#17469e]/20 focus:border-[#17469e]';

  const kopPreviewData = resolveKopLines(profile);
  const effectivePreviewRightLogo = config.logoSekolahKananDataUrl || kopPreviewData.logoKananDataUrl;
  const kopPreviewHeader = (
    <header className="mb-4">
      <div className="flex items-center gap-3">
        <div className="w-[74px] shrink-0 flex items-center justify-center">
          <img
            src={kopPreviewData.logoKiriDataUrl || LOGO_BANGKALAN}
            alt={`Logo ${kopPreviewData.instansiInduk}`}
            className="w-[68px] h-auto object-contain"
          />
        </div>
        <div className="flex-1 text-center leading-tight">
          <p className="text-[13.5px] uppercase tracking-wide">
            {kopPreviewData.instansiInduk}
          </p>
          <p className="text-[19px] font-bold uppercase tracking-wide mt-0.5">
            {kopPreviewData.dinasPendidikan}
          </p>
          <p className="text-[16px] font-bold uppercase tracking-wide mt-0.5">
            {kopPreviewData.namaSekolahKop}
          </p>
          <p className="text-[11px] mt-1">{kopPreviewData.alamatKop || kopAddress}</p>
          {kopPreviewData.kontakKop && <p className="text-[11px]">{kopPreviewData.kontakKop}</p>}
        </div>
        {effectivePreviewRightLogo ? (
          <div className="w-[74px] shrink-0 flex items-center justify-center">
            <img
              src={effectivePreviewRightLogo}
              alt="Logo Sekolah"
              className="w-[68px] h-[68px] object-contain"
            />
          </div>
        ) : null}
      </div>
      <div className="mt-2.5 space-y-[3px]">
        <div className="h-0 border-t-[3.5px] border-black" />
        <div className="h-0 border-t border-black" />
      </div>
    </header>
  );

  return (
    <div className="space-y-4">
      {/* Action Toolbar */}
      <div className="bg-white border border-[#dce6f5] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5 flex-wrap">
            <span>{def.name}</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
              <Cloud className="w-3 h-3" />
              Supabase
            </span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Nomor default & dasar hukum otomatis sesuai jenis SK. Seluruh anggota & peran bisa diubah bebas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSyncGuru}
            className="px-3 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#17469e]" />
            <span>{config.templateId === 'komite_sekolah' ? 'Reset Peran' : 'Sync Guru'}</span>
          </button>
          <button
            type="button"
            onClick={onSaveCloud}
            disabled={isSavingCloud}
            className="px-3 py-2 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSavingCloud ? 'Menyimpan...' : 'Simpan Cloud'}</span>
          </button>
          {onRecordSuratKeluar && (
            <button
              type="button"
              onClick={handleRecordToSuratKeluar}
              disabled={isRecording}
              className="px-3 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5 text-[#17469e]" />
              <span>{isRecording ? 'Mencatat...' : 'Catat Surat Keluar'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="px-3 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5 text-[#139c64]" />
            <span>{isExportingPdf ? 'Membuat PDF...' : 'Unduh PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 bg-[#17469e] hover:bg-[#10357a] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak A4</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start print:block">
        {/* LEFT PANEL: EDITOR */}
        <aside className="xl:col-span-5 bg-white border border-[#dce6f5] rounded-2xl overflow-hidden print:hidden">
          <div className="grid grid-cols-3 border-b border-slate-100 bg-slate-50/70">
            {(
              [
                ['identitas', 'Identitas SK'],
                ['hukum', 'Konsiderans'],
                ['lampiran', `Lampiran (${config.rows.length})`],
              ] as Array<[EditorTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEditorTab(key)}
                className={`py-2.5 px-2 text-[11px] font-bold transition-colors cursor-pointer border-b-2 ${
                  editorTab === key
                    ? 'border-[#17469e] text-[#17469e] bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-4 max-h-[calc(100vh-220px)] overflow-y-auto">
            {editorTab === 'identitas' && (
              <>
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nomor SK
                    </label>
                    <input
                      type="text"
                      value={config.nomorSk}
                      onChange={(e) => update({ nomorSk: e.target.value })}
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Tanggal Ditetapkan
                      </label>
                      <input
                        type="date"
                        value={config.tanggalSk}
                        onChange={(e) => update({ tanggalSk: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Kota / Tempat
                      </label>
                      <input
                        type="text"
                        value={config.kotaTtd}
                        onChange={(e) => update({ kotaTtd: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Tahun Pelajaran
                      </label>
                      <input
                        type="text"
                        value={config.tahunPelajaran}
                        onChange={(e) => update({ tahunPelajaran: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Semester
                      </label>
                      <input
                        type="text"
                        value={config.semester}
                        onChange={(e) => update({ semester: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      {def.defaultPeriodeLabel}
                    </label>
                    <input
                      type="text"
                      value={config.periodePelaksanaan}
                      onChange={(e) => update({ periodePelaksanaan: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Tentang (Judul Keputusan)
                    </label>
                    <textarea
                      rows={3}
                      value={config.judulTentang}
                      onChange={(e) => update({ judulTentang: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Kepala Sekolah Penanda Tangan
                  </h4>
                  <input
                    type="text"
                    value={config.namaKepalaOverride}
                    onChange={(e) => update({ namaKepalaOverride: e.target.value })}
                    placeholder={`Default: ${kepalaSekolah.nama || 'Belum diisi'}`}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={config.nipKepalaOverride}
                    onChange={(e) => update({ nipKepalaOverride: e.target.value })}
                    placeholder={`Default NIP: ${formatNipSpaced(kepalaSekolah.nip)}`}
                    className={`${inputCls} tabular-nums`}
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Logo Sekolah Kanan (Opsional)
                  </h4>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-[#17469e]" />
                      <span>{config.logoSekolahKananDataUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
                    </button>
                    {config.logoSekolahKananDataUrl && (
                      <button
                        type="button"
                        onClick={() => update({ logoSekolahKananDataUrl: '' })}
                        className="px-2.5 py-2 text-xs text-rose-600 hover:bg-rose-50 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {editorTab === 'hukum' && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Menimbang
                  </label>
                  <textarea
                    rows={4}
                    value={config.menimbang}
                    onChange={(e) => update({ menimbang: e.target.value })}
                    className={inputCls}
                  />
                </div>

                {(['mengingat', 'memperhatikan'] as const).map((field) => (
                  <div key={field} className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                        {field === 'mengingat' ? 'Mengingat' : 'Memperhatikan'} ({config[field].length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => update({ [field]: [...config[field], ''] })}
                        className="text-[11px] font-bold text-[#17469e] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Tambah
                      </button>
                    </div>
                    <div className="space-y-2">
                      {config[field].map((item, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <span className="text-[11px] font-bold text-slate-400 pt-2 w-5 shrink-0 tabular-nums">
                            {idx + 1}.
                          </span>
                          <textarea
                            rows={2}
                            value={item}
                            onChange={(e) => updateListField(field, idx, e.target.value)}
                            className={`${inputCls} flex-1`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              update({ [field]: config[field].filter((_, i) => i !== idx) })
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Menetapkan (Diktum)
                  </h4>
                  {(
                    [
                      ['pertama', 'Pertama'],
                      ['kedua', 'Kedua'],
                      ['ketiga', 'Ketiga'],
                      ['keempat', 'Keempat'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                        {label}
                      </label>
                      <textarea
                        rows={2}
                        value={config.menetapkan[key]}
                        onChange={(e) =>
                          update({
                            menetapkan: { ...config.menetapkan, [key]: e.target.value },
                          })
                        }
                        className={inputCls}
                      />
                    </div>
                  ))}
                </div>
              </>
            )}

            {editorTab === 'lampiran' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Judul Lampiran
                  </label>
                  <input
                    type="text"
                    value={config.lampiranTitle}
                    onChange={(e) => update({ lampiranTitle: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Subjudul (TP / Masa Bakti)
                  </label>
                  <input
                    type="text"
                    value={config.lampiranSubtitle}
                    onChange={(e) => update({ lampiranSubtitle: e.target.value })}
                    className={inputCls}
                  />
                </div>

                {/* Add member controls */}
                <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    <select
                      value={selectedAddGuruKey}
                      onChange={(e) => setSelectedAddGuruKey(e.target.value)}
                      className={`${inputCls} flex-1`}
                    >
                      <option value="">+ Tambah dari Master Guru...</option>
                      {activeGuruList.map((g) => {
                        const key = g.nip || g.nuptk || g.nama;
                        return (
                          <option key={key} value={key}>
                            {formatNamaGuru(g) || g.nama}
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      onClick={addGuruFromMaster}
                      disabled={!selectedAddGuruKey}
                      className="px-2.5 py-2 bg-[#139c64] text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={addEmptyRow}
                    className="w-full py-1.5 border border-dashed border-[#17469e]/40 text-[#17469e] hover:bg-[#f1f6fc] rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {def.allowExternalMember
                        ? 'Tambah Baris Manual (Guru / Orang Tua / Komite)'
                        : 'Tambah Anggota Manual'}
                    </span>
                  </button>
                </div>

                <datalist id={`role-opts-${config.templateId}`}>
                  {def.roleSuggestions.map((role) => (
                    <option key={role} value={role} />
                  ))}
                </datalist>

                <div className="space-y-2.5">
                  {config.rows.map((row, idx) => (
                    <div
                      key={row.id}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-[#17469e]">
                          #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveRow(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveRow(idx, 1)}
                            disabled={idx === config.rows.length - 1}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRow(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={row.nama}
                        onChange={(e) => updateRow(idx, { nama: e.target.value })}
                        placeholder="Nama lengkap & gelar"
                        className={inputCls}
                      />
                      <div className="grid grid-cols-3 gap-1.5">
                        <select
                          value={row.labelNomorInduk}
                          onChange={(e) => updateRow(idx, { labelNomorInduk: e.target.value })}
                          className={inputCls}
                        >
                          {LABEL_NOMOR_INDUK_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={row.nomorInduk}
                          onChange={(e) => updateRow(idx, { nomorInduk: e.target.value })}
                          placeholder="NIP / - bila non-ASN"
                          className={`${inputCls} col-span-2 tabular-nums`}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={row.jabatanDinas}
                          onChange={(e) => updateRow(idx, { jabatanDinas: e.target.value })}
                          placeholder="Jabatan kedinasan / unsur"
                          className={inputCls}
                        />
                        <input
                          type="text"
                          list={`role-opts-${config.templateId}`}
                          value={row.jabatanPanitia}
                          onChange={(e) => updateRow(idx, { jabatanPanitia: e.target.value })}
                          placeholder="Peran dalam SK"
                          className={inputCls}
                        />
                      </div>
                      <input
                        type="text"
                        value={row.uraianTugas}
                        onChange={(e) => updateRow(idx, { uraianTugas: e.target.value })}
                        placeholder="Uraian tugas / keterangan"
                        className={inputCls}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT PANEL: MULTI-PAGE A4 PREVIEW */}
        <div className="xl:col-span-7 space-y-5 print:space-y-0">
          {/* PAGE 1: KEPUTUSAN */}
          <article
            className="bg-white text-black border border-[#dce6f5] shadow-[0_6px_24px_rgba(15,23,42,0.06)] rounded-2xl p-6 sm:p-10 mx-auto max-w-[794px] print:shadow-none print:border-none print:rounded-none print:p-0 print:max-w-none print:break-after-page text-[12.5px] leading-[1.5]"
            style={{ fontFamily: "'Times New Roman', Times, serif" }}
          >
            {kopPreviewHeader}

            <div className="text-center mt-5 mb-5 leading-[1.35]">
              <p className="font-bold text-[13.5px]">KEPUTUSAN</p>
              <p className="font-bold text-[13.5px] uppercase">
                KEPALA {profile.namaSekolah || 'UPTD SDN LOMBANG LAOK 1'} {config.kotaTtd}
              </p>
              <p className="text-[13px] tabular-nums">NOMOR : {config.nomorSk || '-'}</p>
              <p className="font-bold text-[13px] mt-3">TENTANG</p>
              <p className="font-bold text-[13px] uppercase mt-2.5 max-w-[560px] mx-auto">
                {config.judulTentang}
              </p>
              <p className="font-bold text-[13px] uppercase">
                TAHUN PELAJARAN {config.tahunPelajaran || '-'}
              </p>
            </div>

            <table className="w-full border-collapse text-[12.5px] leading-[1.45]">
              <tbody>
                <tr>
                  <td className="align-top w-[110px] pb-2">Menimbang</td>
                  <td className="align-top w-[16px] pb-2">:</td>
                  <td className="align-top pb-2 text-justify">{config.menimbang || '-'}</td>
                </tr>
                <tr>
                  <td className="align-top pb-2">Mengingat</td>
                  <td className="align-top pb-2">:</td>
                  <td className="align-top pb-2">
                    <ol className="list-decimal pl-5 space-y-1 text-justify">
                      {config.mengingat.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ol>
                  </td>
                </tr>
                <tr>
                  <td className="align-top pb-2">Memperhatikan</td>
                  <td className="align-top pb-2">:</td>
                  <td className="align-top pb-2">
                    <ol className="list-decimal pl-5 space-y-1 text-justify">
                      {config.memperhatikan.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ol>
                  </td>
                </tr>
              </tbody>
            </table>

            <p className="text-center font-bold tracking-[0.28em] text-[13px] my-5">
              MEMUTUSKAN
            </p>

            <table className="w-full border-collapse text-[12.5px] leading-[1.48] mb-8">
              <tbody>
                <tr>
                  <td className="align-top w-[110px] pb-1.5">Menetapkan</td>
                  <td className="align-top w-[16px] pb-1.5">:</td>
                  <td className="align-top pb-1.5" />
                </tr>
                {(
                  [
                    ['Pertama', config.menetapkan.pertama],
                    ['Kedua', config.menetapkan.kedua],
                    ['Ketiga', config.menetapkan.ketiga],
                    ['Keempat', config.menetapkan.keempat],
                  ] as const
                ).map(([label, text]) => (
                  <tr key={label}>
                    <td className="align-top pb-1.5">{label}</td>
                    <td className="align-top pb-1.5">:</td>
                    <td className="align-top pb-1.5 text-justify">{text || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end break-inside-avoid pt-2">
              <div className="w-[260px] text-[12.5px] leading-[1.45]">
                <div className="grid grid-cols-[96px_12px_1fr]">
                  <span>Ditetapkan di</span>
                  <span>:</span>
                  <span>{config.kotaTtd || 'Bangkalan'}</span>
                </div>
                <div className="grid grid-cols-[96px_12px_1fr]">
                  <span>Pada tanggal</span>
                  <span>:</span>
                  <span>{tanggalSkFormatted}</span>
                </div>
                <p className="mt-0.5">Kepala {unitKerjaLabel}</p>
                <div className="h-20" />
                <p className="font-bold underline underline-offset-4">{effectiveNamaKepala}</p>
                <p className="tabular-nums">NIP. {effectiveNipKepala}</p>
              </div>
            </div>
          </article>

          {/* PAGE 2: LAMPIRAN SUSUNAN PANITIA / TIM */}
          <article
            className="bg-white text-black border border-[#dce6f5] shadow-[0_6px_24px_rgba(15,23,42,0.06)] rounded-2xl p-6 sm:p-10 mx-auto max-w-[794px] print:shadow-none print:border-none print:rounded-none print:p-0 print:max-w-none text-[12px] leading-[1.4]"
            style={{ fontFamily: "'Times New Roman', Times, serif" }}
          >
            <div className="flex justify-end mb-6">
              <div className="w-[290px] text-[12px] leading-[1.45] border-b-[1.5px] border-black pb-1.5">
                <p>{config.lampiranLabel || 'Lampiran'}</p>
                <p>Keputusan Kepala {unitKerjaLabel}</p>
                <p className="tabular-nums">Nomor &nbsp;: {config.nomorSk || '-'}</p>
                <p>Tanggal : {tanggalSkFormatted || '-'}</p>
              </div>
            </div>

            <div className="text-center mb-4">
              <h3 className="font-bold text-[13px] uppercase">{config.lampiranTitle}</h3>
              {config.lampiranSubtitle && (
                <p className="font-bold text-[12px] uppercase mt-0.5">
                  {config.lampiranSubtitle}
                </p>
              )}
              {config.periodePelaksanaan && (
                <p className="text-[11px] mt-1">
                  {def.defaultPeriodeLabel} : {config.periodePelaksanaan}
                </p>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-black text-[11px]">
                <thead>
                  <tr className="font-bold text-center">
                    <th className="border border-black p-1.5 w-9">NO</th>
                    <th className="border border-black p-1.5 w-[28%]">NAMA / NIP</th>
                    <th className="border border-black p-1.5 w-[19%]">JABATAN KEDINASAN</th>
                    <th className="border border-black p-1.5 w-[20%]">
                      JABATAN DALAM
                      <br />
                      PANITIA / TIM
                    </th>
                    <th className="border border-black p-1.5">URAIAN TUGAS</th>
                  </tr>
                </thead>
                <tbody>
                  {config.rows.map((row, idx) => {
                    const hasId =
                      row.nomorInduk && row.nomorInduk !== '-' && row.nomorInduk.trim() !== '';
                    return (
                      <tr key={row.id}>
                        <td className="border border-black p-1.5 text-center align-top tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-black p-1.5 align-middle">
                          <div className="font-bold">{row.nama || '-'}</div>
                          {hasId && (
                            <div className="tabular-nums text-[10.5px]">
                              {row.labelNomorInduk} {row.nomorInduk}
                            </div>
                          )}
                        </td>
                        <td className="border border-black p-1.5 align-middle">
                          {row.jabatanDinas || '-'}
                        </td>
                        <td className="border border-black p-1.5 align-middle font-semibold">
                          {row.jabatanPanitia || '-'}
                        </td>
                        <td className="border border-black p-1.5 align-middle">
                          {row.uraianTugas || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end break-inside-avoid mt-8">
              <div className="w-[240px] text-[12px] leading-[1.45]">
                <p>
                  {config.kotaTtd || 'Bangkalan'} , {tanggalSkFormatted}
                </p>
                <p>Kepala {unitKerjaLabel}</p>
                <p>Kecamatan {kecamatanClean}</p>
                <div className="h-20" />
                <p className="font-bold underline underline-offset-4">{effectiveNamaKepala}</p>
                <p className="tabular-nums">NIP. {effectiveNipKepala}</p>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
