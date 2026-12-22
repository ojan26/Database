import type { Guru, ProfilSekolah, RombelRingkas } from '../types';
import { formatNamaGuru } from './guruUtils';
import { formatNipSpaced, formatUnitKerjaLabel, resolveKotaTtd } from './suratKeteranganUtils';

export const SK_CONFIG_STORAGE_KEY = 'edumaster_sk_pembagian_tugas_v1';
export const SK_CONFIG_SUPABASE_KEY = 'sk_pembagian_tugas_config';

export interface SkLampiran1Row {
  id: string;
  nama: string;
  labelNomorInduk: string;
  nomorInduk: string;
  golongan: string;
  jabatanGuru: string;
  jenisGuru: string;
  tugasMengajar: string;
  jamMengajar: string;
  keterangan: string;
}

export interface SkLampiran2Row {
  id: string;
  nama: string;
  labelNomorInduk: string;
  nomorInduk: string;
  penugasan: string;
  sasaranBimbingan: string;
}

export interface SkMenetapkan {
  pertama: string;
  kedua: string;
  ketiga: string;
  keempat: string;
}

export interface SkTugasConfig {
  nomorSk: string;
  tanggalSk: string;
  kotaTtd: string;
  tahunPelajaran: string;
  semester: string;
  judulTentang: string;
  menimbang: string;
  mengingat: string[];
  memperhatikan: string[];
  menetapkan: SkMenetapkan;
  includeLampiran1: boolean;
  includeLampiran2: boolean;
  logoSekolahKananDataUrl: string;
  namaKepalaOverride: string;
  nipKepalaOverride: string;
  lampiran1Title: string;
  lampiran2Title: string;
  lampiran1Rows: SkLampiran1Row[];
  lampiran2Rows: SkLampiran2Row[];
  updatedAt: string;
}

export interface SkLampiran2DisplayRow extends SkLampiran2Row {
  isGroupStart: boolean;
  groupRowSpan: number;
}

export const DEFAULT_JUDUL_TENTANG =
  'PENUGASAN GURU DALAM KEGIATAN PROSES BELAJAR MENGAJAR ATAU BIMBINGAN DAN PENYULUHAN SEMESTER I & II';

export const DEFAULT_MENIMBANG_SK =
  'Bahwa dalam rangka memperlancar pelaksanaan proses belajar mengajar, bimbingan dan tugas tambahan lainnya di {NAMA_SEKOLAH} dipandang perlu menetapkan pembagian tugas guru, yang ditetapkan dengan keputusan kepala sekolah.';

export const DEFAULT_MENGINGAT_SK: string[] = [
  'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional (Lembaran Negara Tahun 2003 Nomor 78, Tambahan Lembaran Negara Nomor 4301);',
  'Undang-Undang Nomor 32 Tahun 2004 tentang Pemerintahan Daerah (Lembaran Negara Tahun 2004 Nomor 125, Tambahan Lembaran Negara Nomor 4437) sebagaimana telah diubah terakhir dengan Undang-Undang Nomor 12 Tahun 2008 (Lembaran Negara Tahun 2008 Nomor 59, Tambahan Lembaran Negara Nomor 4844);',
  'Undang-Undang Nomor 14 Tahun 2005 tentang Guru dan Dosen;',
  'Peraturan Pemerintah Nomor 19 Tahun 2005 tentang Standar Nasional Pendidikan;',
  'Peraturan Pemerintah Nomor 38 Tahun 2007 tentang Pembagian Urusan Pemerintah antara Pemerintah, Pemerintah Daerah Provinsi, Pemerintah Daerah Kabupaten / Kota (Lembaran Negara Tahun 2007 Nomor 82, Tambahan Lembaran Negara Nomor 4737);',
  'Peraturan Menteri Pendidikan Nasional Republik Indonesia Nomor 22 Tahun 2006 tentang Standar Isi untuk Satuan Pendidikan Dasar dan Menengah;',
  'Peraturan Menteri Pendidikan Nasional Republik Indonesia Nomor 23 Tahun 2006 tentang Standar Kompetensi Lulusan untuk Satuan Pendidikan Dasar dan Menengah;',
  'Peraturan Menteri Pendidikan Nasional Republik Indonesia Nomor 39 Tahun 2008 tentang Pembinaan Kesiswaan;',
  'Peraturan Menteri Pendidikan Nasional Republik Indonesia Nomor 39 Tahun 2009 tentang Pemenuhan Beban Kerja Guru dan Pengawas Satuan Pendidikan;',
  'Peraturan Daerah Kabupaten Bangkalan Nomor 3 Tahun 2008 tentang Organisasi dan Tata Kerja Dinas (Lembaran Daerah Kabupaten Bangkalan Tahun 2008 Nomor 2/D);',
  'Peraturan Bupati Bangkalan Nomor 27 Tahun 2008 tentang Rincian Tugas, Fungsi dan Tata Kerja Dinas Pendidikan.',
];

export const DEFAULT_MEMPERHATIKAN_SK: string[] = [
  'Pedoman Perhitungan Beban Kerja Guru dari Direktorat Jenderal Peningkatan Mutu Pendidikan dan Tenaga Kependidikan;',
  'Keputusan Kepala Dinas Pendidikan Jawa Timur Nomor : 400.3/2876/101.1/2026 tentang Kalender Pendidikan bagi satuan pendidikan di Provinsi Jawa Timur Tahun Pelajaran {TAHUN_PELAJARAN}.',
];

export const DEFAULT_MENETAPKAN_SK: SkMenetapkan = {
  pertama:
    'Pembagian Tugas Guru dalam Proses Pembelajaran sebagaimana tersebut pada Lampiran I Keputusan ini;',
  kedua:
    'Pembagian Tugas Guru dalam Pembinaan Kegiatan Ekstrakurikuler, sebagaimana tersebut pada Lampiran II Keputusan ini;',
  ketiga:
    'Segala biaya yang timbul akibat pelaksanaan keputusan ini, dibebankan pada anggaran yang sesuai dan atau Anggaran Pendapatan dan Biaya Sekolah;',
  keempat:
    'Keputusan ini berlaku sejak tanggal ditetapkan, dan apabila terdapat kekeliruan dalam keputusan ini akan dibetulkan sebagaimana mestinya.',
};

export const DEFAULT_PENUGASAN_GROUPS = [
  'MEMBIMBING KEGIATAN EKSTRAKURIKULER X) PRAMUKA',
  'MEMBIMBING GURU DALAM PROSES BELAJAR MENGAJAR ATAU MEMBIMBING DAN PENYULUHAN X)',
  'MEMBIMBING KARIR SISWA XX)',
] as const;

export const LABEL_NOMOR_INDUK_OPTIONS = [
  'NIP.',
  'NI PPPK.',
  'NIGB.',
  'NIPTT.',
  'NUPTK.',
] as const;

function cleanText(val?: string | null): string {
  const trimmed = (val || '').trim();
  if (!trimmed || trimmed === '-') return '';
  return trimmed;
}

export function formatDefaultNomorSk(sequence: number, dateStr?: string): string {
  const safeSeq = Number.isFinite(sequence) && sequence > 0 ? Math.floor(sequence) : 74;
  const yearMatch = (dateStr || '').match(/^(\d{4})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  return `400.3.5.1/${String(safeSeq).padStart(3, '0')}/433.101.20.482/${year}`;
}

export function normalizeTahunPelajaranDisplay(tp?: string | null): string {
  const raw = cleanText(tp);
  if (!raw) {
    const year = new Date().getFullYear();
    return `${year} / ${year + 1}`;
  }
  const match = raw.match(/^(\d{4})\s*\/\s*(\d{4})$/);
  if (match) return `${match[1]} / ${match[2]}`;
  return raw;
}

export function compactTahunPelajaran(tp?: string | null): string {
  const raw = cleanText(tp);
  if (!raw) {
    const year = new Date().getFullYear();
    return `${year}/${year + 1}`;
  }
  return raw.replace(/\s*\/\s*/g, '/');
}

export function formatLabelNomorIndukGuru(guru?: Partial<Guru> | null): string {
  if (!guru) return 'NIP.';
  const status = (guru.statusKepegawaian || guru.status || '').trim().toUpperCase();
  if (status.includes('PPPK') || status.includes('P3K')) return 'NI PPPK.';
  if (status.includes('PTT') || status.includes('TENAGA KEPENDIDIKAN') || status.includes('NON PNS')) {
    return 'NIPTT.';
  }
  if (
    status.includes('GTT') ||
    status.includes('GTY') ||
    status.includes('HONOR') ||
    status.includes('BANTU') ||
    status.includes('SUKWAN')
  ) {
    return 'NIGB.';
  }
  if (!cleanText(guru.nip) && cleanText(guru.nuptk)) {
    return 'NUPTK.';
  }
  return 'NIP.';
}

export function formatNomorIndukByLabel(label: string, rawNomor?: string | null): string {
  const cleaned = cleanText(rawNomor);
  if (!cleaned) return '-';
  if (label.toUpperCase().includes('PPPK')) {
    return cleaned.replace(/\D/g, '') || cleaned;
  }
  if (label.toUpperCase() === 'NIP.') {
    return formatNipSpaced(cleaned);
  }
  return cleaned;
}

function isKepalaSekolahGuru(g: Guru): boolean {
  const jenis = (g.jenisPtk || '').toLowerCase();
  const tugas = (g.tugasTambahan || '').toLowerCase();
  return jenis.includes('kepala sekolah') || tugas.includes('kepala sekolah');
}

function sortActiveGuruForSk(guruList: Guru[]): Guru[] {
  return [...guruList]
    .filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif')
    .sort((a, b) => {
      const aKep = isKepalaSekolahGuru(a) ? 0 : 1;
      const bKep = isKepalaSekolahGuru(b) ? 0 : 1;
      if (aKep !== bKep) return aKep - bKep;

      const statusRank = (g: Guru) => {
        const s = (g.statusKepegawaian || g.status || '').toUpperCase();
        if (s.includes('PNS') && !s.includes('NON')) return 0;
        if (s.includes('PPPK') || s.includes('P3K')) return 1;
        if (s.includes('GTT') || s.includes('GTY') || s.includes('HONOR') || s.includes('BANTU')) return 2;
        return 3;
      };
      const rankDiff = statusRank(a) - statusRank(b);
      if (rankDiff !== 0) return rankDiff;

      return (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' });
    });
}

function makeRowId(prefix: string, index: number): string {
  return `${prefix}-${index + 1}-${Math.random().toString(36).slice(2, 6)}`;
}

function findRombelForGuru(guru: Guru, rombelList: RombelRingkas[]): string {
  if (!rombelList || rombelList.length === 0) return '';
  const baseName = (guru.nama || '').trim().toLowerCase();
  const fullName = formatNamaGuru(guru).trim().toLowerCase();
  const match = rombelList.find((r) => {
    const wali = (r.waliKelas || '').trim().toLowerCase();
    if (!wali || wali === '-') return false;
    return (
      (baseName && (wali.includes(baseName) || baseName.includes(wali))) ||
      (fullName && (wali.includes(fullName) || fullName.includes(wali)))
    );
  });
  return match ? match.nama : '';
}

export function buildDefaultLampiran1Rows(
  guruList: Guru[],
  rombelList: RombelRingkas[] = []
): SkLampiran1Row[] {
  const sorted = sortActiveGuruForSk(guruList);
  return sorted.map((g, idx) => {
    const label = formatLabelNomorIndukGuru(g);
    const rawId = cleanText(g.nip) || cleanText(g.nuptk);
    const isKep = isKepalaSekolahGuru(g);
    const rombelMatch = findRombelForGuru(g, rombelList);
    const jenisPtk = cleanText(g.jenisPtk) || (isKep ? 'Kepala Sekolah' : 'Guru Kelas');
    const tugasDefault = isKep
      ? 'Kepala Sekolah / Manajerial'
      : rombelMatch
      ? `Wali ${rombelMatch}`
      : jenisPtk.toLowerCase().includes('agama')
      ? 'Guru PAI (Kelas I–VI)'
      : jenisPtk.toLowerCase().includes('pjok') || jenisPtk.toLowerCase().includes('olahraga')
      ? 'Guru PJOK (Kelas I–VI)'
      : jenisPtk;

    return {
      id: makeRowId('l1', idx),
      nama: formatNamaGuru(g) || cleanText(g.nama) || `Guru ${idx + 1}`,
      labelNomorInduk: label,
      nomorInduk: formatNomorIndukByLabel(label, rawId),
      golongan: cleanText(g.pangkatGolongan) || cleanText(g.golongan) || '-',
      jabatanGuru: isKep ? 'Kepala Sekolah' : jenisPtk,
      jenisGuru: jenisPtk,
      tugasMengajar: tugasDefault,
      jamMengajar: isKep ? '24' : '24',
      keterangan: cleanText(g.tugasTambahan) || (isKep ? 'Ka. Mabigus' : 'Aktif'),
    };
  });
}

const DEFAULT_SASARAN_TEMPLATES = [
  'Membimbing guru-guru {NAMA_SEKOLAH} / Ka. Mabigus',
  'Pembina penggalang Putri',
  'Pembina penggalang Putra',
  'Pembina Siaga Putri',
  'Pembina penggalang Putri',
  'Pembina penggalang Putra',
  'Pembina Siaga Putra',
  'Pengelola UKS',
  "Baca tulis Al Qur'an",
  'Pengelola UKS',
];

export function buildDefaultLampiran2Rows(
  guruList: Guru[],
  namaSekolah?: string
): SkLampiran2Row[] {
  const sorted = sortActiveGuruForSk(guruList);
  const unitLabel = formatUnitKerjaLabel(namaSekolah);
  const total = sorted.length;

  return sorted.map((g, idx) => {
    const label = formatLabelNomorIndukGuru(g);
    const rawId = cleanText(g.nip) || cleanText(g.nuptk);
    const isKep = isKepalaSekolahGuru(g);

    let penugasan: string;
    if (total <= 4) {
      penugasan = DEFAULT_PENUGASAN_GROUPS[0];
    } else if (idx < Math.max(4, Math.ceil(total * 0.4))) {
      penugasan = DEFAULT_PENUGASAN_GROUPS[0];
    } else if (idx < Math.max(8, Math.ceil(total * 0.8))) {
      penugasan = DEFAULT_PENUGASAN_GROUPS[1];
    } else {
      penugasan = DEFAULT_PENUGASAN_GROUPS[2];
    }

    const templateIdx = Math.min(idx, DEFAULT_SASARAN_TEMPLATES.length - 1);
    const defaultSasaran = isKep
      ? `Membimbing guru-guru ${unitLabel} / Ka. Mabigus`
      : idx === 0
      ? `Membimbing guru-guru ${unitLabel} / Ka. Mabigus`
      : DEFAULT_SASARAN_TEMPLATES[templateIdx].replace(/\{NAMA_SEKOLAH\}/g, unitLabel);

    return {
      id: makeRowId('l2', idx),
      nama: formatNamaGuru(g) || cleanText(g.nama) || `Guru ${idx + 1}`,
      labelNomorInduk: label,
      nomorInduk: formatNomorIndukByLabel(label, rawId),
      penugasan,
      sasaranBimbingan: defaultSasaran,
    };
  });
}

export function groupLampiran2ByPenugasan(
  rows: SkLampiran2Row[]
): SkLampiran2DisplayRow[] {
  const result: SkLampiran2DisplayRow[] = [];
  let i = 0;

  while (i < rows.length) {
    const currentKey = (rows[i].penugasan || '').trim();
    let span = 1;
    while (
      i + span < rows.length &&
      (rows[i + span].penugasan || '').trim() === currentKey
    ) {
      span++;
    }

    for (let offset = 0; offset < span; offset++) {
      result.push({
        ...rows[i + offset],
        isGroupStart: offset === 0,
        groupRowSpan: offset === 0 ? span : 0,
      });
    }
    i += span;
  }

  return result;
}

export function createDefaultSkConfig(
  profile: ProfilSekolah,
  guruList: Guru[],
  rombelList: RombelRingkas[] = [],
  sequence = 74
): SkTugasConfig {
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const unitLabel = formatUnitKerjaLabel(profile.namaSekolah);
  const tpDisplay = normalizeTahunPelajaranDisplay(profile.tahunPelajaran);
  const tpCompact = compactTahunPelajaran(profile.tahunPelajaran);

  return {
    nomorSk: formatDefaultNomorSk(sequence, todayIso),
    tanggalSk: todayIso,
    kotaTtd: resolveKotaTtd(profile),
    tahunPelajaran: tpDisplay,
    semester: cleanText(profile.semester) || 'I & II',
    judulTentang: DEFAULT_JUDUL_TENTANG,
    menimbang: DEFAULT_MENIMBANG_SK.replace(/\{NAMA_SEKOLAH\}/g, unitLabel),
    mengingat: [...DEFAULT_MENGINGAT_SK],
    memperhatikan: DEFAULT_MEMPERHATIKAN_SK.map((item) =>
      item.replace(/\{TAHUN_PELAJARAN\}/g, tpCompact)
    ),
    menetapkan: { ...DEFAULT_MENETAPKAN_SK },
    includeLampiran1: false,
    includeLampiran2: true,
    logoSekolahKananDataUrl: '',
    namaKepalaOverride: '',
    nipKepalaOverride: '',
    lampiran1Title: 'PEMBAGIAN TUGAS GURU DALAM PROSES BELAJAR MENGAJAR',
    lampiran2Title: 'PEMBAGIAN TUGAS GURU DALAM MEMBIMBING',
    lampiran1Rows: buildDefaultLampiran1Rows(guruList, rombelList),
    lampiran2Rows: buildDefaultLampiran2Rows(guruList, profile.namaSekolah),
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeSkConfig(
  raw: Partial<SkTugasConfig> | null | undefined,
  fallback: SkTugasConfig
): SkTugasConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  return {
    nomorSk: typeof raw.nomorSk === 'string' && raw.nomorSk.trim() ? raw.nomorSk : fallback.nomorSk,
    tanggalSk: typeof raw.tanggalSk === 'string' && raw.tanggalSk.trim() ? raw.tanggalSk : fallback.tanggalSk,
    kotaTtd: typeof raw.kotaTtd === 'string' && raw.kotaTtd.trim() ? raw.kotaTtd : fallback.kotaTtd,
    tahunPelajaran:
      typeof raw.tahunPelajaran === 'string' && raw.tahunPelajaran.trim()
        ? raw.tahunPelajaran
        : fallback.tahunPelajaran,
    semester: typeof raw.semester === 'string' && raw.semester.trim() ? raw.semester : fallback.semester,
    judulTentang:
      typeof raw.judulTentang === 'string' && raw.judulTentang.trim()
        ? raw.judulTentang
        : fallback.judulTentang,
    menimbang: typeof raw.menimbang === 'string' ? raw.menimbang : fallback.menimbang,
    mengingat:
      Array.isArray(raw.mengingat) && raw.mengingat.length > 0
        ? raw.mengingat.map((x) => String(x || ''))
        : fallback.mengingat,
    memperhatikan:
      Array.isArray(raw.memperhatikan) && raw.memperhatikan.length > 0
        ? raw.memperhatikan.map((x) => String(x || ''))
        : fallback.memperhatikan,
    menetapkan: {
      pertama: raw.menetapkan?.pertama ?? fallback.menetapkan.pertama,
      kedua: raw.menetapkan?.kedua ?? fallback.menetapkan.kedua,
      ketiga: raw.menetapkan?.ketiga ?? fallback.menetapkan.ketiga,
      keempat: raw.menetapkan?.keempat ?? fallback.menetapkan.keempat,
    },
    includeLampiran1:
      typeof raw.includeLampiran1 === 'boolean'
        ? raw.includeLampiran1
        : fallback.includeLampiran1,
    includeLampiran2:
      typeof raw.includeLampiran2 === 'boolean'
        ? raw.includeLampiran2
        : fallback.includeLampiran2,
    logoSekolahKananDataUrl:
      typeof raw.logoSekolahKananDataUrl === 'string' ? raw.logoSekolahKananDataUrl : '',
    namaKepalaOverride:
      typeof raw.namaKepalaOverride === 'string' ? raw.namaKepalaOverride : '',
    nipKepalaOverride:
      typeof raw.nipKepalaOverride === 'string' ? raw.nipKepalaOverride : '',
    lampiran1Title:
      typeof raw.lampiran1Title === 'string' && raw.lampiran1Title.trim()
        ? raw.lampiran1Title
        : fallback.lampiran1Title,
    lampiran2Title:
      typeof raw.lampiran2Title === 'string' && raw.lampiran2Title.trim()
        ? raw.lampiran2Title
        : fallback.lampiran2Title,
    lampiran1Rows: Array.isArray(raw.lampiran1Rows)
      ? raw.lampiran1Rows.map((r, i) => ({
          id: r?.id || makeRowId('l1', i),
          nama: String(r?.nama || ''),
          labelNomorInduk: String(r?.labelNomorInduk || 'NIP.'),
          nomorInduk: String(r?.nomorInduk || ''),
          golongan: String(r?.golongan || ''),
          jabatanGuru: String(r?.jabatanGuru || ''),
          jenisGuru: String(r?.jenisGuru || ''),
          tugasMengajar: String(r?.tugasMengajar || ''),
          jamMengajar: String(r?.jamMengajar || ''),
          keterangan: String(r?.keterangan || ''),
        }))
      : fallback.lampiran1Rows,
    lampiran2Rows: Array.isArray(raw.lampiran2Rows)
      ? raw.lampiran2Rows.map((r, i) => ({
          id: r?.id || makeRowId('l2', i),
          nama: String(r?.nama || ''),
          labelNomorInduk: String(r?.labelNomorInduk || 'NIP.'),
          nomorInduk: String(r?.nomorInduk || ''),
          penugasan: String(r?.penugasan || ''),
          sasaranBimbingan: String(r?.sasaranBimbingan || ''),
        }))
      : fallback.lampiran2Rows,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : fallback.updatedAt,
  };
}

export function loadSkConfigLocal(): Partial<SkTugasConfig> | null {
  try {
    const raw = localStorage.getItem(SK_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<SkTugasConfig>;
  } catch {
    return null;
  }
}

export function saveSkConfigLocal(config: SkTugasConfig): void {
  try {
    localStorage.setItem(SK_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Abaikan error quota penyimpanan lokal
  }
}
