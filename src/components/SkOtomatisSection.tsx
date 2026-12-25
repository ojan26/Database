import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ClipboardList,
  Cloud,
  FileDown,
  ImagePlus,
  Plus,
  Printer,
  RefreshCw,
  Save,
  ScrollText,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { Guru, ProfilSekolah, RombelRingkas, SuratKeluar } from '../types';
import SkPanitiaEditorPreview from './SkPanitiaEditorPreview';
import {
  createDefaultPanitiaSkConfig,
  loadMultiSkLocal,
  sanitizePanitiaSkConfig,
  saveMultiSkLocal,
  SK_CATEGORIES,
  SK_MULTI_CONFIG_SUPABASE_KEY,
  SK_TEMPLATE_DEFINITIONS,
  type MultiSkConfigMap,
  type SkCategoryId,
  type SkPanitiaConfig,
  type SkPanitiaTemplateId,
} from '../utils/skTemplateCatalog';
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
import {
  buildDefaultLampiran1Rows,
  buildDefaultLampiran2Rows,
  createDefaultSkConfig,
  DEFAULT_PENUGASAN_GROUPS,
  groupLampiran2ByPenugasan,
  LABEL_NOMOR_INDUK_OPTIONS,
  loadSkConfigLocal,
  sanitizeSkConfig,
  saveSkConfigLocal,
  SK_CONFIG_SUPABASE_KEY,
  type SkLampiran1Row,
  type SkLampiran2Row,
  type SkTugasConfig,
} from '../utils/skOtomatisUtils';
import {
  fetchAppSettingFromSupabase,
  upsertAppSettingToSupabase,
} from '../lib/supabase';
import { enqueueOfflineAction } from '../lib/offlineDb';

interface SkOtomatisSectionProps {
  profile: ProfilSekolah;
  guruList: Guru[];
  rombelList: RombelRingkas[];
  suratKeluarCount: number;
  currentUserName?: string;
  onRecordSuratKeluar?: (record: SuratKeluar) => Promise<void>;
  onFeedback: (msg: { type: 'success' | 'error'; text: string }) => void;
}

type EditorTab = 'identitas' | 'hukum' | 'lampiran1' | 'lampiran2';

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

function drawSkKopPdf(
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

function drawLampiranHeaderPdf(
  doc: jsPDF,
  lampiranLabel: string,
  unitKerjaLabel: string,
  nomorSk: string,
  tanggalFormatted: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const blockX = pageWidth - 88;
  const blockRight = pageWidth - 16;
  let y = 16;

  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);

  doc.text(lampiranLabel, blockX, y);
  y += 4.5;
  doc.text(`Keputusan Kepala ${unitKerjaLabel}`, blockX, y);
  y += 4.5;
  doc.text(`Nomor  : ${nomorSk || '-'}`, blockX, y);
  y += 4.5;
  doc.text(`Tanggal : ${tanggalFormatted || '-'}`, blockX, y);
  y += 1.6;
  doc.setLineWidth(0.45);
  doc.line(blockX, y, blockRight, y);

  return y + 10;
}

function drawSignatureBlockPdf(
  doc: jsPDF,
  x: number,
  startY: number,
  lines: string[],
  namaKepala: string,
  nipKepala: string
): number {
  let y = startY;
  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(0, 0, 0);

  for (const line of lines) {
    doc.text(line, x, y);
    y += 5;
  }

  y += 19;
  doc.setFont('times', 'bold');
  const displayNama = namaKepala || '-';
  doc.text(displayNama, x, y);
  const nameW = doc.getTextWidth(displayNama);
  doc.setLineWidth(0.35);
  doc.line(x, y + 0.8, x + nameW, y + 0.8);

  y += 5;
  doc.setFont('times', 'normal');
  doc.text(`NIP. ${nipKepala || '-'}`, x, y);
  return y;
}

function formatPenugasanPreviewNodes(text: string): React.ReactNode {
  const idx = text.toUpperCase().indexOf('PRAMUKA');
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <span className="underline underline-offset-2 font-bold">
        {text.slice(idx, idx + 7)}
      </span>
      {text.slice(idx + 7)}
    </>
  );
}

export default function SkOtomatisSection({
  profile,
  guruList,
  rombelList,
  suratKeluarCount,
  currentUserName,
  onRecordSuratKeluar,
  onFeedback,
}: SkOtomatisSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<SkCategoryId>('pembagian_tugas');
  const [selectedPanitiaId, setSelectedPanitiaId] = useState<SkPanitiaTemplateId>('ujian_pts');
  const [multiDrafts, setMultiDrafts] = useState<MultiSkConfigMap>(() => loadMultiSkLocal());
  const [isSavingMultiCloud, setIsSavingMultiCloud] = useState(false);

  const [editorTab, setEditorTab] = useState<EditorTab>('identitas');
  const [isSavingCloud, setIsSavingCloud] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [config, setConfig] = useState<SkTugasConfig>(() => {
    const fallback = createDefaultSkConfig(profile, guruList, rombelList, 74);
    const local = loadSkConfigLocal();
    return sanitizeSkConfig(local, fallback);
  });

  // Load saved SK configs (Pembagian Tugas + Multi-Template Panitia/Tim) from Cloud Supabase on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [cloudTugas, cloudMulti] = await Promise.all([
          fetchAppSettingFromSupabase<Partial<SkTugasConfig>>(SK_CONFIG_SUPABASE_KEY).catch(() => null),
          fetchAppSettingFromSupabase<MultiSkConfigMap>(SK_MULTI_CONFIG_SUPABASE_KEY).catch(() => null),
        ]);
        if (!active) return;
        if (cloudTugas && typeof cloudTugas === 'object') {
          const fallback = createDefaultSkConfig(profile, guruList, rombelList, 74);
          const merged = sanitizeSkConfig(cloudTugas, fallback);
          setConfig(merged);
          saveSkConfigLocal(merged);
        }
        if (cloudMulti && typeof cloudMulti === 'object') {
          setMultiDrafts((prev) => {
            const mergedMulti: MultiSkConfigMap = { ...prev, ...cloudMulti };
            saveMultiSkLocal(mergedMulti);
            return mergedMulti;
          });
        }
      } catch {
        // Offline / fallback to local state
      } finally {
        if (active) setCloudLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist locally on every change for fast reload resilience
  useEffect(() => {
    if (!cloudLoaded) return;
    saveSkConfigLocal(config);
  }, [config, cloudLoaded]);

  useEffect(() => {
    if (!cloudLoaded) return;
    saveMultiSkLocal(multiDrafts);
  }, [multiDrafts, cloudLoaded]);

  const activeCategoryMeta = useMemo(
    () => SK_CATEGORIES.find((c) => c.id === selectedCategory) ?? SK_CATEGORIES[0],
    [selectedCategory]
  );

  const activePanitiaConfig = useMemo<SkPanitiaConfig>(() => {
    const fallback = createDefaultPanitiaSkConfig(selectedPanitiaId, profile, guruList);
    return sanitizePanitiaSkConfig(multiDrafts[selectedPanitiaId], fallback);
  }, [selectedPanitiaId, multiDrafts, profile, guruList]);

  const handleSelectCategory = (catId: SkCategoryId) => {
    setSelectedCategory(catId);
    const meta = SK_CATEGORIES.find((c) => c.id === catId);
    if (meta?.defaultTemplateId) {
      setSelectedPanitiaId(meta.defaultTemplateId);
    }
  };

  const handleChangePanitiaConfig = (next: SkPanitiaConfig) => {
    setMultiDrafts((prev) => ({
      ...prev,
      [next.templateId]: next,
    }));
  };

  const handleSaveMultiCloud = async () => {
    setIsSavingMultiCloud(true);
    const def = SK_TEMPLATE_DEFINITIONS[selectedPanitiaId];
    const nextMap: MultiSkConfigMap = {
      ...multiDrafts,
      [selectedPanitiaId]: { ...activePanitiaConfig, updatedAt: new Date().toISOString() },
    };
    setMultiDrafts(nextMap);
    saveMultiSkLocal(nextMap);
    try {
      if (!navigator.onLine) {
        await enqueueOfflineAction({
          type: 'app_settings',
          action: 'update',
          payload: { key: SK_MULTI_CONFIG_SUPABASE_KEY, value: nextMap },
        });
        onFeedback({
          type: 'success',
          text: `Draft ${def.name} disimpan lokal & masuk antrian sync ke Cloud Supabase.`,
        });
        return;
      }
      await upsertAppSettingToSupabase(SK_MULTI_CONFIG_SUPABASE_KEY, nextMap);
      onFeedback({
        type: 'success',
        text: `${def.name} berhasil disimpan ke Cloud Supabase.`,
      });
    } catch (err) {
      await enqueueOfflineAction({
        type: 'app_settings',
        action: 'update',
        payload: { key: SK_MULTI_CONFIG_SUPABASE_KEY, value: nextMap },
      }).catch(() => {});
      onFeedback({
        type: 'error',
        text: `Gagal menyimpan langsung ke Cloud (${err instanceof Error ? err.message : 'jaringan'}). Disimpan lokal & antrian sync.`,
      });
    } finally {
      setIsSavingMultiCloud(false);
    }
  };

  const categoryIcon = (id: SkCategoryId) => {
    switch (id) {
      case 'pembagian_tugas':
        return <ScrollText className="w-3.5 h-3.5 shrink-0" />;
      case 'panitia_ujian':
        return <ClipboardList className="w-3.5 h-3.5 shrink-0" />;
      case 'panitia_mpls':
        return <Users className="w-3.5 h-3.5 shrink-0" />;
      case 'kosp':
        return <BookOpen className="w-3.5 h-3.5 shrink-0" />;
      case 'bos_rkas':
        return <Wallet className="w-3.5 h-3.5 shrink-0" />;
      case 'tim_khusus':
        return <ShieldCheck className="w-3.5 h-3.5 shrink-0" />;
    }
  };

  const kepalaSekolah = useMemo(
    () => resolveEffectiveKepalaSekolah(profile, guruList),
    [profile, guruList]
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

  const lampiran2DisplayRows = useMemo(
    () => groupLampiran2ByPenugasan(config.lampiran2Rows),
    [config.lampiran2Rows]
  );

  // Split Mengingat for realistic Page 1 vs Page 2 match with sk_cddc6218.pdf (10 on page 1, rest on page 2)
  const mengingatPage1 = config.mengingat.slice(0, 10);
  const mengingatPage2 = config.mengingat.slice(10);

  const updateConfig = (patch: Partial<SkTugasConfig>) => {
    setConfig((prev) => ({
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleResyncFromMasterGuru = () => {
    const activeCount = guruList.filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif').length;
    if (activeCount === 0) {
      onFeedback({ type: 'error', text: 'Belum ada data guru aktif di Master Guru.' });
      return;
    }
    const nextL1 = buildDefaultLampiran1Rows(guruList, rombelList);
    const nextL2 = buildDefaultLampiran2Rows(guruList, profile.namaSekolah);
    updateConfig({ lampiran1Rows: nextL1, lampiran2Rows: nextL2 });
    onFeedback({
      type: 'success',
      text: `Lampiran I & II dimuat ulang otomatis dari ${activeCount} guru aktif & data rombel.`,
    });
  };

  const handleSaveCloud = async () => {
    setIsSavingCloud(true);
    const payload: SkTugasConfig = { ...config, updatedAt: new Date().toISOString() };
    saveSkConfigLocal(payload);
    try {
      if (!navigator.onLine) {
        await enqueueOfflineAction({
          type: 'app_settings',
          action: 'update',
          payload: { key: SK_CONFIG_SUPABASE_KEY, value: payload },
        });
        onFeedback({
          type: 'success',
          text: 'Draft SK disimpan lokal & masuk antrian sinkronisasi ke Cloud Supabase.',
        });
        return;
      }
      await upsertAppSettingToSupabase(SK_CONFIG_SUPABASE_KEY, payload);
      setConfig(payload);
      onFeedback({
        type: 'success',
        text: 'Konfigurasi SK Pembagian Tugas berhasil disimpan ke Cloud Supabase.',
      });
    } catch (err) {
      await enqueueOfflineAction({
        type: 'app_settings',
        action: 'update',
        payload: { key: SK_CONFIG_SUPABASE_KEY, value: payload },
      }).catch(() => {});
      onFeedback({
        type: 'error',
        text: `Gagal menyimpan langsung ke Cloud (${err instanceof Error ? err.message : 'jaringan'}). Disimpan di perangkat & antrian sync.`,
      });
    } finally {
      setIsSavingCloud(false);
    }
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
        penerima: `Seluruh Dewan Guru ${unitKerjaLabel}`,
        perihal: `SK Pembagian Tugas Guru TP ${config.tahunPelajaran}`,
        pembuat: currentUserName || 'Tata Usaha',
        status: 'Terkirim',
        arsipLink: '',
      });
      onFeedback({
        type: 'success',
        text: `SK Nomor ${config.nomorSk} berhasil dicatat ke Agenda Surat Keluar (#${nextAgenda}).`,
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
        updateConfig({ logoSekolahKananDataUrl: reader.result });
        onFeedback({ type: 'success', text: 'Logo sekolah kanan berhasil dipasang pada kop SK.' });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // --- List row helpers ---
  const updateMengingat = (idx: number, val: string) => {
    const next = [...config.mengingat];
    next[idx] = val;
    updateConfig({ mengingat: next });
  };
  const addMengingat = () => updateConfig({ mengingat: [...config.mengingat, ''] });
  const removeMengingat = (idx: number) =>
    updateConfig({ mengingat: config.mengingat.filter((_, i) => i !== idx) });

  const updateMemperhatikan = (idx: number, val: string) => {
    const next = [...config.memperhatikan];
    next[idx] = val;
    updateConfig({ memperhatikan: next });
  };
  const addMemperhatikan = () => updateConfig({ memperhatikan: [...config.memperhatikan, ''] });
  const removeMemperhatikan = (idx: number) =>
    updateConfig({ memperhatikan: config.memperhatikan.filter((_, i) => i !== idx) });

  const updateL1Row = (idx: number, patch: Partial<SkLampiran1Row>) => {
    const next = [...config.lampiran1Rows];
    next[idx] = { ...next[idx], ...patch };
    updateConfig({ lampiran1Rows: next });
  };
  const addL1Row = () =>
    updateConfig({
      lampiran1Rows: [
        ...config.lampiran1Rows,
        {
          id: `l1-${Date.now()}`,
          nama: '',
          labelNomorInduk: 'NIP.',
          nomorInduk: '',
          golongan: '-',
          jabatanGuru: 'Guru Kelas',
          jenisGuru: 'Guru Kelas',
          tugasMengajar: '',
          jamMengajar: '24',
          keterangan: '',
        },
      ],
    });
  const removeL1Row = (idx: number) =>
    updateConfig({ lampiran1Rows: config.lampiran1Rows.filter((_, i) => i !== idx) });
  const moveL1Row = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= config.lampiran1Rows.length) return;
    const next = [...config.lampiran1Rows];
    [next[idx], next[target]] = [next[target], next[idx]];
    updateConfig({ lampiran1Rows: next });
  };

  const updateL2Row = (idx: number, patch: Partial<SkLampiran2Row>) => {
    const next = [...config.lampiran2Rows];
    next[idx] = { ...next[idx], ...patch };
    updateConfig({ lampiran2Rows: next });
  };
  const addL2Row = () =>
    updateConfig({
      lampiran2Rows: [
        ...config.lampiran2Rows,
        {
          id: `l2-${Date.now()}`,
          nama: '',
          labelNomorInduk: 'NIP.',
          nomorInduk: '',
          penugasan:
            config.lampiran2Rows[config.lampiran2Rows.length - 1]?.penugasan ||
            DEFAULT_PENUGASAN_GROUPS[0],
          sasaranBimbingan: '',
        },
      ],
    });
  const removeL2Row = (idx: number) =>
    updateConfig({ lampiran2Rows: config.lampiran2Rows.filter((_, i) => i !== idx) });
  const moveL2Row = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= config.lampiran2Rows.length) return;
    const next = [...config.lampiran2Rows];
    [next[idx], next[target]] = [next[target], next[idx]];
    updateConfig({ lampiran2Rows: next });
  };

  // --- PDF Generation (A4 Multi-page matching sk_cddc6218.pdf) ---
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

      // PAGE 1: KOP + TITLE + MENIMBANG + MENGINGAT
      const kopBottomY = drawSkKopPdf(doc, profile, leftLogo, rightLogo, kopAddress);
      let y = kopBottomY + 8;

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
      y += 8.5;

      doc.setFont('times', 'bold');
      doc.text('TENTANG', pageWidth / 2, y, { align: 'center' });
      y += 8;

      const judulLines = doc.splitTextToSize(
        (config.judulTentang || '').toUpperCase(),
        contentWidth - 16
      );
      doc.text(judulLines, pageWidth / 2, y, { align: 'center', lineHeightFactor: 1.25 });
      y += judulLines.length * 5.2;
      doc.text(`TAHUN PELAJARAN ${config.tahunPelajaran || '-'}`, pageWidth / 2, y, {
        align: 'center',
      });
      y += 10;

      // Helper to render numbered list items with auto pagination
      const ensurePageSpace = (needed: number) => {
        if (y + needed > bottomLimit) {
          doc.addPage();
          y = 20;
        }
      };

      const renderNumberedSection = (label: string, items: string[]) => {
        const cleanItems = items.map((s) => s.trim()).filter(Boolean);
        if (cleanItems.length === 0) return;
        const numColW = 7;
        const bodyW = textW - numColW;

        doc.setFont('times', 'normal');
        doc.setFontSize(10.5);

        cleanItems.forEach((item, idx) => {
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

      // Force Page 2 neatly if we are still on page 1 and Memperhatikan + Memutuskan won't fit nicely
      if (doc.getNumberOfPages() === 1) {
        doc.addPage();
        y = 20;
      } else {
        y += 3.5;
      }

      // Memperhatikan
      renderNumberedSection('Memperhatikan', config.memperhatikan);
      y += 9;

      // MEMUTUSKAN
      ensurePageSpace(75);
      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.text('M E M U T U S K A N', pageWidth / 2, y, { align: 'center' });
      y += 7;

      // Menetapkan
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

      // Signature block Page 2
      y += 14;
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

      // OPTIONAL LAMPIRAN I (KBM / Proses Belajar Mengajar)
      if (config.includeLampiran1) {
        doc.addPage();
        let l1Y = drawLampiranHeaderPdf(
          doc,
          'Lampiran I',
          unitKerjaLabel,
          config.nomorSk,
          tanggalSkFormatted
        );

        doc.setFont('times', 'bold');
        doc.setFontSize(11);
        const l1TitleLines = doc.splitTextToSize(
          (config.lampiran1Title || 'PEMBAGIAN TUGAS GURU DALAM PROSES BELAJAR MENGAJAR').toUpperCase(),
          contentWidth
        );
        doc.text(l1TitleLines, pageWidth / 2, l1Y, { align: 'center' });
        l1Y += l1TitleLines.length * 5.2 + 4;

        autoTable(doc, {
          startY: l1Y,
          margin: { left: 16, right: 16, bottom: 18 },
          theme: 'grid',
          styles: {
            font: 'times',
            fontSize: 8.5,
            textColor: [0, 0, 0],
            lineColor: [0, 0, 0],
            lineWidth: 0.25,
            cellPadding: 2,
            valign: 'middle',
          },
          headStyles: {
            fontStyle: 'bold',
            fillColor: [255, 255, 255],
            textColor: [0, 0, 0],
            halign: 'center',
            lineWidth: 0.3,
          },
          columnStyles: {
            0: { cellWidth: 9, halign: 'center' },
            1: { cellWidth: 46 },
            2: { cellWidth: 18, halign: 'center' },
            3: { cellWidth: 26 },
            4: { cellWidth: 22, halign: 'center' },
            5: { cellWidth: 30 },
            6: { cellWidth: 11, halign: 'center' },
            7: { cellWidth: 16, halign: 'center' },
          },
          head: [[
            'NO',
            'NAMA / NIP',
            'GOL /\nRUANG',
            'JABATAN GURU',
            'JENIS GURU',
            'TUGAS MENGAJAR',
            'JAM',
            'KET.',
          ]],
          body: config.lampiran1Rows.map((row, idx) => [
            String(idx + 1),
            {
              content: '',
              rawNama: row.nama || '-',
              rawId: `${row.labelNomorInduk} ${row.nomorInduk || '-'}`,
            } as unknown as string,
            row.golongan || '-',
            row.jabatanGuru || '-',
            row.jenisGuru || '-',
            row.tugasMengajar || '-',
            row.jamMengajar || '-',
            row.keterangan || '-',
          ]),
          didDrawCell: (data) => {
            if (data.section === 'body' && data.column.index === 1) {
              const raw = data.cell.raw as { rawNama?: string; rawId?: string };
              if (raw && typeof raw === 'object') {
                const padX = data.cell.padding('left');
                const centerY = data.cell.y + data.cell.height / 2;
                doc.setTextColor(0, 0, 0);
                doc.setFont('times', 'bold');
                doc.setFontSize(8.5);
                doc.text(raw.rawNama || '-', data.cell.x + padX, centerY - 1.3);
                doc.setFont('times', 'normal');
                doc.setFontSize(8);
                doc.text(raw.rawId || '-', data.cell.x + padX, centerY + 2.6);
              }
            }
          },
        });

        const finalL1Y =
          (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? l1Y + 40;
        let sigL1Y = finalL1Y + 12;
        if (sigL1Y + 40 > pageHeight - 12) {
          doc.addPage();
          sigL1Y = 22;
        }
        drawSignatureBlockPdf(
          doc,
          pageWidth - 78,
          sigL1Y,
          [
            `${config.kotaTtd || 'Bangkalan'} , ${tanggalSkFormatted}`,
            `Kepala ${unitKerjaLabel}`,
            `Kecamatan ${kecamatanClean}`,
          ],
          effectiveNamaKepala,
          effectiveNipKepala
        );
      }

      // LAMPIRAN II (Pembagian Tugas Guru Dalam Membimbing — matching sk_cddc6218.pdf page 3)
      if (config.includeLampiran2) {
        doc.addPage();
        let l2Y = drawLampiranHeaderPdf(
          doc,
          'Lampiran II',
          unitKerjaLabel,
          config.nomorSk,
          tanggalSkFormatted
        );

        doc.setFont('times', 'bold');
        doc.setFontSize(11);
        const l2TitleLines = doc.splitTextToSize(
          (config.lampiran2Title || 'PEMBAGIAN TUGAS GURU DALAM MEMBIMBING').toUpperCase(),
          contentWidth
        );
        doc.text(l2TitleLines, pageWidth / 2, l2Y, { align: 'center' });
        l2Y += l2TitleLines.length * 5.2 + 4;

        const l2Body = lampiran2DisplayRows.map((row, idx) => {
          const baseCells: any[] = [
            { content: String(idx + 1), styles: { halign: 'center' as const, valign: 'top' as const } },
            {
              content: '\n ',
              rawNama: row.nama || '-',
              rawId: `${row.labelNomorInduk} ${row.nomorInduk || '-'}`,
            },
          ];
          if (row.isGroupStart) {
            baseCells.push({
              content: row.penugasan || '',
              rowSpan: row.groupRowSpan,
              styles: { valign: 'middle' as const, halign: 'left' as const },
            });
          }
          baseCells.push({
            content: row.sasaranBimbingan || '-',
            styles: { valign: 'middle' as const },
          });
          return baseCells;
        });

        autoTable(doc, {
          startY: l2Y,
          margin: { left: 16, right: 16, bottom: 18 },
          theme: 'grid',
          styles: {
            font: 'times',
            fontSize: 9.5,
            textColor: [0, 0, 0],
            lineColor: [0, 0, 0],
            lineWidth: 0.25,
            cellPadding: 3,
            minCellHeight: 15,
            valign: 'middle',
          },
          headStyles: {
            fontStyle: 'bold',
            fillColor: [255, 255, 255],
            textColor: [0, 0, 0],
            halign: 'center',
            lineWidth: 0.35,
            minCellHeight: 11,
          },
          columnStyles: {
            0: { cellWidth: 11, halign: 'center' },
            1: { cellWidth: 61 },
            2: { cellWidth: 53 },
            3: { cellWidth: 53 },
          },
          head: [['NO', 'NAMA, NIP', 'PENUGASAN DALAM\nMEMBIMBING', 'SASARAN BIMBINGAN']],
          body: l2Body,
          didParseCell: (data) => {
            // Suppress default drawing of column 2 text if we want custom PRAMUKA underline
            if (data.section === 'body' && data.column.index === 2 && data.cell.text.length > 0) {
              const joined = data.cell.text.join(' ').toUpperCase();
              if (joined.includes('PRAMUKA')) {
                data.cell.styles.textColor = [255, 255, 255];
              }
            }
          },
          didDrawCell: (data) => {
            if (data.section === 'body' && data.column.index === 1) {
              const raw = data.cell.raw as { rawNama?: string; rawId?: string };
              if (raw && typeof raw === 'object') {
                const padX = data.cell.padding('left');
                const centerY = data.cell.y + data.cell.height / 2;
                doc.setTextColor(0, 0, 0);
                doc.setFont('times', 'bold');
                doc.setFontSize(9.5);
                const nameWrapped = doc.splitTextToSize(
                  raw.rawNama || '-',
                  data.cell.width - padX * 2
                );
                doc.text(nameWrapped, data.cell.x + padX, centerY - 1.2);
                doc.setFont('times', 'normal');
                doc.setFontSize(9);
                const offsetAfterName = Math.max(4.4, nameWrapped.length * 4.0);
                doc.text(raw.rawId || '-', data.cell.x + padX, centerY - 1.2 + offsetAfterName);
              }
            }

            if (data.section === 'body' && data.column.index === 2) {
              const textContent = String((data.cell.raw as { content?: string })?.content || '');
              if (textContent.toUpperCase().includes('PRAMUKA')) {
                const padX = data.cell.padding('left');
                const lines = doc.splitTextToSize(textContent, data.cell.width - padX * 2);
                const lineH = 4.3;
                const totalH = lines.length * lineH;
                let lineY = data.cell.y + (data.cell.height - totalH) / 2 + 3.2;
                doc.setTextColor(0, 0, 0);
                for (const line of lines) {
                  if (line.toUpperCase().trim() === 'PRAMUKA') {
                    doc.setFont('times', 'bold');
                    doc.setFontSize(9.5);
                    doc.text(line, data.cell.x + padX, lineY);
                    const lw = doc.getTextWidth(line);
                    doc.setLineWidth(0.35);
                    doc.line(data.cell.x + padX, lineY + 0.8, data.cell.x + padX + lw, lineY + 0.8);
                  } else {
                    doc.setFont('times', 'normal');
                    doc.setFontSize(9.5);
                    doc.text(line, data.cell.x + padX, lineY);
                  }
                  lineY += lineH;
                }
              }
            }
          },
        });

        const finalL2Y =
          (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? l2Y + 40;
        let sigL2Y = finalL2Y + 12;
        if (sigL2Y + 42 > pageHeight - 12) {
          doc.addPage();
          sigL2Y = 22;
        }
        drawSignatureBlockPdf(
          doc,
          pageWidth - 78,
          sigL2Y,
          [
            `${config.kotaTtd || 'Bangkalan'} , ${tanggalSkFormatted}`,
            `Kepala ${unitKerjaLabel}`,
            `Kecamatan ${kecamatanClean}`,
          ],
          effectiveNamaKepala,
          effectiveNipKepala
        );
      }

      const safeNo = (config.nomorSk || 'sk').replace(/[^a-zA-Z0-9._-]+/g, '_');
      doc.save(`SK_Pembagian_Tugas_${safeNo}.pdf`);
      onFeedback({ type: 'success', text: 'File PDF SK Pembagian Tugas Guru berhasil diunduh.' });
    } catch (err) {
      onFeedback({
        type: 'error',
        text: `Gagal membuat PDF SK: ${err instanceof Error ? err.message : 'kesalahan sistem'}`,
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrint = () => {
    window.print();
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

  const lampiranHeaderHtml = (label: string) => (
    <div className="flex justify-end mb-6">
      <div className="w-[290px] text-[12px] leading-[1.45] border-b-[1.5px] border-black pb-1.5">
        <p>{label}</p>
        <p>Keputusan Kepala {unitKerjaLabel}</p>
        <p className="tabular-nums">Nomor &nbsp;: {config.nomorSk || '-'}</p>
        <p>Tanggal : {tanggalSkFormatted || '-'}</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Unified SK Category & Sub-Template Selector */}
      <div className="bg-white border border-[#dce6f5] rounded-2xl p-3.5 space-y-2.5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
            Pilih Jenis Surat Keputusan (SK)
          </p>
          <p className="text-[11px] text-slate-500">
            {activeCategoryMeta.description}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SK_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0f2e6b] text-white'
                    : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-[#f1f6fc] hover:text-[#17469e]'
                }`}
              >
                {categoryIcon(cat.id)}
                <span>{cat.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {activeCategoryMeta.subTemplates && activeCategoryMeta.subTemplates.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">
              Sub-jenis:
            </span>
            {activeCategoryMeta.subTemplates.map((sub) => {
              const isSubActive = selectedPanitiaId === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedPanitiaId(sub.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    isSubActive
                      ? 'bg-[#17469e] text-white'
                      : 'bg-white text-slate-600 border border-[#dce6f5] hover:bg-[#f1f6fc] hover:text-[#17469e]'
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {selectedCategory !== 'pembagian_tugas' ? (
        <SkPanitiaEditorPreview
          config={activePanitiaConfig}
          profile={profile}
          guruList={guruList}
          suratKeluarCount={suratKeluarCount}
          currentUserName={currentUserName}
          isSavingCloud={isSavingMultiCloud}
          onChangeConfig={handleChangePanitiaConfig}
          onSaveCloud={handleSaveMultiCloud}
          onRecordSuratKeluar={onRecordSuratKeluar}
          onFeedback={onFeedback}
        />
      ) : (
        <>
      {/* SK Action Bar */}
      <div className="bg-white border border-[#dce6f5] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
            <span>SK Pembagian Tugas Guru Otomatis</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
              <Cloud className="w-3 h-3" />
              Supabase
            </span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Auto-populate dari {guruList.filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif').length} guru aktif, {rombelList.length} rombel, Profil Sekolah & Kepala Sekolah aktif.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResyncFromMasterGuru}
            className="px-3 py-2 bg-white hover:bg-[#f1f6fc] text-slate-700 border border-[#dce6f5] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            title="Muat ulang daftar guru dari Master Guru & Rombel"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#17469e]" />
            <span>Sync Guru</span>
          </button>
          <button
            type="button"
            onClick={handleSaveCloud}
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
            onClick={handlePrint}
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
          {/* Sub-tabs */}
          <div className="grid grid-cols-4 border-b border-slate-100 bg-slate-50/70">
            {(
              [
                ['identitas', 'Identitas'],
                ['hukum', 'Konsiderans'],
                ['lampiran1', `Lamp. I (${config.lampiran1Rows.length})`],
                ['lampiran2', `Lamp. II (${config.lampiran2Rows.length})`],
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
                    <label htmlFor="sk-nomor" className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nomor SK
                    </label>
                    <input
                      id="sk-nomor"
                      type="text"
                      value={config.nomorSk}
                      onChange={(e) => updateConfig({ nomorSk: e.target.value })}
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="sk-tanggal" className="block text-[11px] font-bold text-slate-700 mb-1">
                        Tanggal Ditetapkan
                      </label>
                      <input
                        id="sk-tanggal"
                        type="date"
                        value={config.tanggalSk}
                        onChange={(e) => updateConfig({ tanggalSk: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="sk-kota" className="block text-[11px] font-bold text-slate-700 mb-1">
                        Kota / Tempat
                      </label>
                      <input
                        id="sk-kota"
                        type="text"
                        value={config.kotaTtd}
                        onChange={(e) => updateConfig({ kotaTtd: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="sk-tp" className="block text-[11px] font-bold text-slate-700 mb-1">
                        Tahun Pelajaran
                      </label>
                      <input
                        id="sk-tp"
                        type="text"
                        value={config.tahunPelajaran}
                        onChange={(e) => updateConfig({ tahunPelajaran: e.target.value })}
                        placeholder="2026 / 2027"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="sk-sem" className="block text-[11px] font-bold text-slate-700 mb-1">
                        Semester
                      </label>
                      <input
                        id="sk-sem"
                        type="text"
                        value={config.semester}
                        onChange={(e) => updateConfig({ semester: e.target.value })}
                        placeholder="I & II"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="sk-tentang" className="block text-[11px] font-bold text-slate-700 mb-1">
                      Tentang (Judul SK)
                    </label>
                    <textarea
                      id="sk-tentang"
                      rows={3}
                      value={config.judulTentang}
                      onChange={(e) => updateConfig({ judulTentang: e.target.value })}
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
                    onChange={(e) => updateConfig({ namaKepalaOverride: e.target.value })}
                    placeholder={`Default: ${kepalaSekolah.nama || 'Belum diisi'}`}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={config.nipKepalaOverride}
                    onChange={(e) => updateConfig({ nipKepalaOverride: e.target.value })}
                    placeholder={`Default NIP: ${formatNipSpaced(kepalaSekolah.nip)}`}
                    className={`${inputCls} tabular-nums`}
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Logo Sekolah Kanan (Opsional)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Logo kiri otomatis memakai lambang Kabupaten Bangkalan. Unggah logo sekolah Anda bila ingin tampil di kanan kop.
                  </p>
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
                        onClick={() => updateConfig({ logoSekolahKananDataUrl: '' })}
                        className="px-2.5 py-2 text-xs text-rose-600 hover:bg-rose-50 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Sertakan Lampiran
                  </h4>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.includeLampiran1}
                      onChange={(e) => updateConfig({ includeLampiran1: e.target.checked })}
                      className="rounded border-slate-300 text-[#17469e]"
                    />
                    <span>Lampiran I — Pembagian Tugas KBM / Mengajar</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.includeLampiran2}
                      onChange={(e) => updateConfig({ includeLampiran2: e.target.checked })}
                      className="rounded border-slate-300 text-[#17469e]"
                    />
                    <span>Lampiran II — Pembagian Tugas Membimbing (Pramuka/Karir)</span>
                  </label>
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
                    onChange={(e) => updateConfig({ menimbang: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                      Mengingat ({config.mengingat.length})
                    </h4>
                    <button
                      type="button"
                      onClick={addMengingat}
                      className="text-[11px] font-bold text-[#17469e] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Tambah
                    </button>
                  </div>
                  <div className="space-y-2">
                    {config.mengingat.map((item, idx) => (
                      <div key={idx} className="flex items-start gap-1.5">
                        <span className="text-[11px] font-bold text-slate-400 pt-2 w-5 shrink-0 tabular-nums">
                          {idx + 1}.
                        </span>
                        <textarea
                          rows={2}
                          value={item}
                          onChange={(e) => updateMengingat(idx, e.target.value)}
                          className={`${inputCls} flex-1`}
                        />
                        <button
                          type="button"
                          onClick={() => removeMengingat(idx)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Hapus poin"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                      Memperhatikan ({config.memperhatikan.length})
                    </h4>
                    <button
                      type="button"
                      onClick={addMemperhatikan}
                      className="text-[11px] font-bold text-[#17469e] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Tambah
                    </button>
                  </div>
                  <div className="space-y-2">
                    {config.memperhatikan.map((item, idx) => (
                      <div key={idx} className="flex items-start gap-1.5">
                        <span className="text-[11px] font-bold text-slate-400 pt-2 w-5 shrink-0 tabular-nums">
                          {idx + 1}.
                        </span>
                        <textarea
                          rows={2}
                          value={item}
                          onChange={(e) => updateMemperhatikan(idx, e.target.value)}
                          className={`${inputCls} flex-1`}
                        />
                        <button
                          type="button"
                          onClick={() => removeMemperhatikan(idx)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Hapus poin"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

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
                          updateConfig({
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

            {editorTab === 'lampiran1' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.includeLampiran1}
                      onChange={(e) => updateConfig({ includeLampiran1: e.target.checked })}
                      className="rounded border-slate-300 text-[#17469e]"
                    />
                    <span>Tampilkan di Preview & PDF</span>
                  </label>
                  <button
                    type="button"
                    onClick={addL1Row}
                    className="px-2.5 py-1 bg-[#17469e] text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Guru
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Judul Lampiran I
                  </label>
                  <input
                    type="text"
                    value={config.lampiran1Title}
                    onChange={(e) => updateConfig({ lampiran1Title: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div className="space-y-2.5">
                  {config.lampiran1Rows.map((row, idx) => (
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
                            onClick={() => moveL1Row(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveL1Row(idx, 1)}
                            disabled={idx === config.lampiran1Rows.length - 1}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeL1Row(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={row.nama}
                        onChange={(e) => updateL1Row(idx, { nama: e.target.value })}
                        placeholder="Nama lengkap & gelar"
                        className={inputCls}
                      />
                      <div className="grid grid-cols-3 gap-1.5">
                        <select
                          value={row.labelNomorInduk}
                          onChange={(e) => updateL1Row(idx, { labelNomorInduk: e.target.value })}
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
                          onChange={(e) => updateL1Row(idx, { nomorInduk: e.target.value })}
                          placeholder="Nomor Induk"
                          className={`${inputCls} col-span-2 tabular-nums`}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={row.golongan}
                          onChange={(e) => updateL1Row(idx, { golongan: e.target.value })}
                          placeholder="Gol / Ruang"
                          className={inputCls}
                        />
                        <input
                          type="text"
                          value={row.jabatanGuru}
                          onChange={(e) => updateL1Row(idx, { jabatanGuru: e.target.value })}
                          placeholder="Jabatan Guru"
                          className={inputCls}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <input
                          type="text"
                          value={row.tugasMengajar}
                          onChange={(e) => updateL1Row(idx, { tugasMengajar: e.target.value })}
                          placeholder="Tugas Mengajar"
                          className={`${inputCls} col-span-2`}
                        />
                        <input
                          type="text"
                          value={row.jamMengajar}
                          onChange={(e) => updateL1Row(idx, { jamMengajar: e.target.value })}
                          placeholder="Jam"
                          className={`${inputCls} tabular-nums`}
                        />
                      </div>
                      <input
                        type="text"
                        value={row.keterangan}
                        onChange={(e) => updateL1Row(idx, { keterangan: e.target.value })}
                        placeholder="Keterangan"
                        className={inputCls}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {editorTab === 'lampiran2' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.includeLampiran2}
                      onChange={(e) => updateConfig({ includeLampiran2: e.target.checked })}
                      className="rounded border-slate-300 text-[#17469e]"
                    />
                    <span>Tampilkan di Preview & PDF</span>
                  </label>
                  <button
                    type="button"
                    onClick={addL2Row}
                    className="px-2.5 py-1 bg-[#17469e] text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Guru
                  </button>
                </div>

                <p className="text-[11px] text-slate-500">
                  Baris berurutan dengan teks <strong>Penugasan</strong> yang sama otomatis digabung (merge cell) pada preview & PDF.
                </p>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Judul Lampiran II
                  </label>
                  <input
                    type="text"
                    value={config.lampiran2Title}
                    onChange={(e) => updateConfig({ lampiran2Title: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <datalist id="sk-penugasan-options">
                  {DEFAULT_PENUGASAN_GROUPS.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>

                <div className="space-y-2.5">
                  {config.lampiran2Rows.map((row, idx) => (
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
                            onClick={() => moveL2Row(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveL2Row(idx, 1)}
                            disabled={idx === config.lampiran2Rows.length - 1}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeL2Row(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={row.nama}
                        onChange={(e) => updateL2Row(idx, { nama: e.target.value })}
                        placeholder="Nama lengkap & gelar"
                        className={inputCls}
                      />
                      <div className="grid grid-cols-3 gap-1.5">
                        <select
                          value={row.labelNomorInduk}
                          onChange={(e) => updateL2Row(idx, { labelNomorInduk: e.target.value })}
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
                          onChange={(e) => updateL2Row(idx, { nomorInduk: e.target.value })}
                          placeholder="Nomor Induk"
                          className={`${inputCls} col-span-2 tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                          Penugasan dalam Membimbing
                        </label>
                        <input
                          type="text"
                          list="sk-penugasan-options"
                          value={row.penugasan}
                          onChange={(e) => updateL2Row(idx, { penugasan: e.target.value })}
                          placeholder="Kelompok penugasan..."
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                          Sasaran Bimbingan
                        </label>
                        <input
                          type="text"
                          value={row.sasaranBimbingan}
                          onChange={(e) => updateL2Row(idx, { sasaranBimbingan: e.target.value })}
                          placeholder="Contoh: Pembina penggalang Putri"
                          className={inputCls}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT PANEL: MULTI-PAGE A4 PREVIEW */}
        <div className="xl:col-span-7 space-y-5 print:space-y-0">
          {/* PAGE 1 */}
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
                  <td className="align-top pr-2">Mengingat</td>
                  <td className="align-top">:</td>
                  <td className="align-top">
                    <ol className="list-decimal pl-5 space-y-1 text-justify">
                      {mengingatPage1.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ol>
                  </td>
                </tr>
              </tbody>
            </table>
          </article>

          {/* PAGE 2 */}
          <article
            className="bg-white text-black border border-[#dce6f5] shadow-[0_6px_24px_rgba(15,23,42,0.06)] rounded-2xl p-6 sm:p-10 mx-auto max-w-[794px] print:shadow-none print:border-none print:rounded-none print:p-0 print:max-w-none print:break-after-page text-[12.5px] leading-[1.5]"
            style={{ fontFamily: "'Times New Roman', Times, serif" }}
          >
            <table className="w-full border-collapse text-[12.5px] leading-[1.45]">
              <tbody>
                {mengingatPage2.length > 0 && (
                  <tr>
                    <td className="align-top w-[110px] pb-2.5" />
                    <td className="align-top w-[16px] pb-2.5" />
                    <td className="align-top pb-2.5">
                      <ol
                        start={11}
                        className="list-decimal pl-5 space-y-1 text-justify"
                      >
                        {mengingatPage2.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ol>
                    </td>
                  </tr>
                )}
                <tr>
                  <td className="align-top w-[110px] pb-4">Memperhatikan</td>
                  <td className="align-top w-[16px] pb-4">:</td>
                  <td className="align-top pb-4">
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

            <table className="w-full border-collapse text-[12.5px] leading-[1.5] mb-10">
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

            <div className="flex justify-end break-inside-avoid pt-4">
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

          {/* OPTIONAL LAMPIRAN I */}
          {config.includeLampiran1 && (
            <article
              className="bg-white text-black border border-[#dce6f5] shadow-[0_6px_24px_rgba(15,23,42,0.06)] rounded-2xl p-6 sm:p-10 mx-auto max-w-[794px] print:shadow-none print:border-none print:rounded-none print:p-0 print:max-w-none print:break-after-page text-[12px] leading-[1.4]"
              style={{ fontFamily: "'Times New Roman', Times, serif" }}
            >
              {lampiranHeaderHtml('Lampiran I')}
              <h3 className="text-center font-bold text-[13px] uppercase mb-4">
                {config.lampiran1Title}
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-black text-[11px]">
                  <thead>
                    <tr className="font-bold text-center">
                      <th className="border border-black p-1.5 w-8">NO</th>
                      <th className="border border-black p-1.5">NAMA / NIP</th>
                      <th className="border border-black p-1.5 w-16">GOL / RUANG</th>
                      <th className="border border-black p-1.5">JABATAN GURU</th>
                      <th className="border border-black p-1.5">TUGAS MENGAJAR</th>
                      <th className="border border-black p-1.5 w-10">JAM</th>
                      <th className="border border-black p-1.5 w-20">KET.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {config.lampiran1Rows.map((row, idx) => (
                      <tr key={row.id}>
                        <td className="border border-black p-1.5 text-center align-top tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-black p-1.5 align-middle">
                          <div className="font-bold">{row.nama || '-'}</div>
                          <div className="tabular-nums text-[10.5px]">
                            {row.labelNomorInduk} {row.nomorInduk || '-'}
                          </div>
                        </td>
                        <td className="border border-black p-1.5 text-center">{row.golongan || '-'}</td>
                        <td className="border border-black p-1.5">{row.jabatanGuru || '-'}</td>
                        <td className="border border-black p-1.5">{row.tugasMengajar || '-'}</td>
                        <td className="border border-black p-1.5 text-center tabular-nums">
                          {row.jamMengajar || '-'}
                        </td>
                        <td className="border border-black p-1.5 text-center">{row.keterangan || '-'}</td>
                      </tr>
                    ))}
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
          )}

          {/* LAMPIRAN II */}
          {config.includeLampiran2 && (
            <article
              className="bg-white text-black border border-[#dce6f5] shadow-[0_6px_24px_rgba(15,23,42,0.06)] rounded-2xl p-6 sm:p-10 mx-auto max-w-[794px] print:shadow-none print:border-none print:rounded-none print:p-0 print:max-w-none text-[12px] leading-[1.4]"
              style={{ fontFamily: "'Times New Roman', Times, serif" }}
            >
              {lampiranHeaderHtml('Lampiran II')}
              <h3 className="text-center font-bold text-[13px] uppercase mb-4">
                {config.lampiran2Title}
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-black text-[11.5px]">
                  <thead>
                    <tr className="font-bold text-center">
                      <th className="border border-black p-2 w-10">NO</th>
                      <th className="border border-black p-2 w-[34%]">NAMA, NIP</th>
                      <th className="border border-black p-2 w-[30%]">
                        PENUGASAN DALAM
                        <br />
                        MEMBIMBING
                      </th>
                      <th className="border border-black p-2">SASARAN BIMBINGAN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lampiran2DisplayRows.map((row, idx) => (
                      <tr key={row.id}>
                        <td className="border border-black p-2 text-center align-top tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-black p-2 align-middle">
                          <div className="font-bold">{row.nama || '-'}</div>
                          <div className="tabular-nums text-[11px]">
                            {row.labelNomorInduk} {row.nomorInduk || '-'}
                          </div>
                        </td>
                        {row.isGroupStart && (
                          <td
                            rowSpan={row.groupRowSpan}
                            className="border border-black p-2 align-middle leading-[1.35]"
                          >
                            {formatPenugasanPreviewNodes(row.penugasan)}
                          </td>
                        )}
                        <td className="border border-black p-2 align-middle">
                          {row.sasaranBimbingan || '-'}
                        </td>
                      </tr>
                    ))}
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
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
