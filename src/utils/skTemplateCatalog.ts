import type { Guru, ProfilSekolah } from '../types';
import { formatNamaGuru } from './guruUtils';
import {
  compactTahunPelajaran,
  formatLabelNomorIndukGuru,
  formatNomorIndukByLabel,
  normalizeTahunPelajaranDisplay,
} from './skOtomatisUtils';
import { formatUnitKerjaLabel, resolveKotaTtd } from './suratKeteranganUtils';

export const SK_MULTI_CONFIG_STORAGE_KEY = 'edumaster_sk_multi_templates_v1';
export const SK_MULTI_CONFIG_SUPABASE_KEY = 'sk_multi_templates_config';

export type SkCategoryId =
  | 'pembagian_tugas'
  | 'panitia_ujian'
  | 'panitia_mpls'
  | 'kosp'
  | 'bos_rkas'
  | 'tim_khusus';

export type SkPanitiaTemplateId =
  | 'ujian_pts'
  | 'ujian_pas'
  | 'ujian_sekolah'
  | 'ujian_anbk'
  | 'ujian_tka'
  | 'mpls'
  | 'kosp'
  | 'bos_rkas'
  | 'komite_sekolah'
  | 'tim_literasi'
  | 'tim_uks'
  | 'tim_tppk'
  | 'tim_akreditasi';

export interface SkCategoryMeta {
  id: SkCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  defaultTemplateId?: SkPanitiaTemplateId;
  subTemplates?: Array<{ id: SkPanitiaTemplateId; label: string }>;
}

export interface SkPanitiaRow {
  id: string;
  nama: string;
  labelNomorInduk: string;
  nomorInduk: string;
  jabatanDinas: string;
  jabatanPanitia: string;
  uraianTugas: string;
}

export interface SkPanitiaConfig {
  templateId: SkPanitiaTemplateId;
  nomorSk: string;
  tanggalSk: string;
  kotaTtd: string;
  tahunPelajaran: string;
  semester: string;
  periodePelaksanaan: string;
  masaBakti: string;
  judulTentang: string;
  menimbang: string;
  mengingat: string[];
  memperhatikan: string[];
  menetapkan: {
    pertama: string;
    kedua: string;
    ketiga: string;
    keempat: string;
  };
  lampiranLabel: string;
  lampiranTitle: string;
  lampiranSubtitle: string;
  logoSekolahKananDataUrl: string;
  namaKepalaOverride: string;
  nipKepalaOverride: string;
  rows: SkPanitiaRow[];
  updatedAt: string;
}

export interface SkTemplateDefinition {
  id: SkPanitiaTemplateId;
  category: Exclude<SkCategoryId, 'pembagian_tugas'>;
  name: string;
  shortName: string;
  perihalPrefix: string;
  nomorKlasifikasi: string;
  defaultSeq: number;
  defaultSemester: string;
  defaultPeriodeLabel: string;
  defaultPeriodeValue: string;
  defaultMasaBakti: string;
  judulTentang: string;
  menimbang: string;
  mengingat: string[];
  memperhatikan: string[];
  menetapkan: {
    pertama: string;
    kedua: string;
    ketiga: string;
    keempat: string;
  };
  lampiranTitle: string;
  lampiranSubtitle: string;
  roleSuggestions: string[];
  defaultRoles: Array<{ jabatanPanitia: string; uraianTugas: string }>;
  allowExternalMember?: boolean;
}

export const SK_CATEGORIES: SkCategoryMeta[] = [
  {
    id: 'pembagian_tugas',
    label: 'Pembagian Tugas Guru',
    shortLabel: 'Pembagian Tugas',
    description: 'SK Penugasan KBM, Bimbingan, dan Ekstrakurikuler',
  },
  {
    id: 'panitia_ujian',
    label: 'Panitia Ujian / Asesmen',
    shortLabel: 'Ujian / Asesmen',
    description: 'PTS/UTS, PAS/SAS, Ujian Sekolah, ANBK, dan TKA',
    defaultTemplateId: 'ujian_pts',
    subTemplates: [
      { id: 'ujian_pts', label: 'PTS / UTS' },
      { id: 'ujian_pas', label: 'PAS / SAS' },
      { id: 'ujian_sekolah', label: 'Ujian Sekolah' },
      { id: 'ujian_anbk', label: 'Asesmen Nasional (ANBK)' },
      { id: 'ujian_tka', label: 'Panitia TKA' },
    ],
  },
  {
    id: 'panitia_mpls',
    label: 'Panitia MPLS',
    shortLabel: 'MPLS',
    description: 'Masa Pengenalan Lingkungan Sekolah tahun ajaran baru',
    defaultTemplateId: 'mpls',
  },
  {
    id: 'kosp',
    label: 'Tim Kurikulum / KOSP',
    shortLabel: 'Kurikulum / KOSP',
    description: 'Tim Pengembang Kurikulum Satuan Pendidikan',
    defaultTemplateId: 'kosp',
  },
  {
    id: 'bos_rkas',
    label: 'Tim BOS / RKAS & Pengadaan',
    shortLabel: 'BOS / RKAS',
    description: 'Pengelolaan BOSP, penyusunan RKAS, dan pengadaan barang/buku',
    defaultTemplateId: 'bos_rkas',
  },
  {
    id: 'tim_khusus',
    label: 'Komite & Tim Khusus',
    shortLabel: 'Komite & Tim',
    description: 'Komite Sekolah, Literasi, UKS, TPPK/Anti-Perundungan, Akreditasi',
    defaultTemplateId: 'komite_sekolah',
    subTemplates: [
      { id: 'komite_sekolah', label: 'Komite Sekolah' },
      { id: 'tim_literasi', label: 'Tim Literasi (GLS)' },
      { id: 'tim_uks', label: 'Tim UKS' },
      { id: 'tim_tppk', label: 'Anti-Perundungan / TPPK' },
      { id: 'tim_akreditasi', label: 'Tim Akreditasi' },
    ],
  },
];

const COMMON_BASE_LAWS = [
  'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional (Lembaran Negara Tahun 2003 Nomor 78, Tambahan Lembaran Negara Nomor 4301);',
  'Undang-Undang Nomor 14 Tahun 2005 tentang Guru dan Dosen;',
  'Peraturan Pemerintah Nomor 57 Tahun 2021 tentang Standar Nasional Pendidikan sebagaimana telah diubah dengan Peraturan Pemerintah Nomor 4 Tahun 2022;',
  'Peraturan Pemerintah Nomor 17 Tahun 2010 tentang Pengelolaan dan Penyelenggaraan Pendidikan sebagaimana telah diubah dengan Peraturan Pemerintah Nomor 66 Tahun 2010;',
];

const DEFAULT_DIKTUM_KEEMPAT =
  'Keputusan ini berlaku sejak tanggal ditetapkan, dan apabila di kemudian hari terdapat kekeliruan akan dibetulkan sebagaimana mestinya.';

export const SK_TEMPLATE_DEFINITIONS: Record<SkPanitiaTemplateId, SkTemplateDefinition> = {
  ujian_pts: {
    id: 'ujian_pts',
    category: 'panitia_ujian',
    name: 'SK Panitia PTS / UTS',
    shortName: 'PTS / UTS',
    perihalPrefix: 'SK Panitia Penilaian Tengah Semester (PTS/UTS)',
    nomorKlasifikasi: '400.3.5.4',
    defaultSeq: 81,
    defaultSemester: 'Ganjil / I',
    defaultPeriodeLabel: 'Jadwal Pelaksanaan',
    defaultPeriodeValue: 'Sesuai Kalender Pendidikan TP {TAHUN_PELAJARAN}',
    defaultMasaBakti: 'Semester {SEMESTER} TP {TAHUN_PELAJARAN}',
    judulTentang:
      'PENETAPAN PANITIA PENILAIAN TENGAH SEMESTER (PTS) / ASESMEN SUMATIF TENGAH SEMESTER',
    menimbang:
      'Bahwa dalam rangka mengukur pencapaian kompetensi peserta didik pada tengah semester di {NAMA_SEKOLAH}, dipandang perlu membentuk Panitia Penilaian Tengah Semester (PTS/UTS) yang ditetapkan dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 21 Tahun 2022 tentang Standar Penilaian Pendidikan pada Pendidikan Anak Usia Dini, Jenjang Pendidikan Dasar, dan Jenjang Pendidikan Menengah;',
      'Peraturan Daerah Kabupaten Bangkalan tentang Penyelenggaraan Pendidikan;',
    ],
    memperhatikan: [
      'Kalender Pendidikan Dinas Pendidikan Provinsi Jawa Timur Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT};',
      'Hasil Rapat Dewan Guru {NAMA_SEKOLAH} tentang persiapan pelaksanaan PTS/UTS Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT}.',
    ],
    menetapkan: {
      pertama:
        'Membentuk Panitia Penilaian Tengah Semester (PTS/UTS) Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT} dengan susunan keanggotaan sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Panitia bertugas menyiapkan perangkat administrasi, naskah soal, jadwal pelaksanaan, pengawasan, koreksi, serta pelaporan hasil penilaian kepada Kepala Sekolah;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran sekolah yang sesuai (BOSP/RKAS);',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN PANITIA PENILAIAN TENGAH SEMESTER (PTS / UTS)',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Penanggung Jawab',
      'Ketua Panitia',
      'Sekretaris',
      'Bendahara',
      'Koordinator Soal / Naskah',
      'Koordinator Pelaksana / Jadwal',
      'Pengawas Ruang',
      'Anggota / Perlengkapan',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Penanggung Jawab', uraianTugas: 'Bertanggung jawab atas seluruh pelaksanaan PTS/UTS' },
      { jabatanPanitia: 'Ketua Panitia', uraianTugas: 'Mengkoordinasikan perencanaan dan pelaksanaan kegiatan' },
      { jabatanPanitia: 'Sekretaris', uraianTugas: 'Mengelola administrasi, jadwal, berita acara, dan arsip' },
      { jabatanPanitia: 'Bendahara', uraianTugas: 'Mengelola pembiayaan dan SPJ pelaksanaan PTS/UTS' },
      { jabatanPanitia: 'Koordinator Naskah', uraianTugas: 'Menghimpun, menelaah, dan menggandakan naskah soal' },
      { jabatanPanitia: 'Anggota / Pengawas', uraianTugas: 'Melaksanakan pengawasan ruang dan pemeriksaan hasil' },
    ],
  },

  ujian_pas: {
    id: 'ujian_pas',
    category: 'panitia_ujian',
    name: 'SK Panitia PAS / SAS',
    shortName: 'PAS / SAS',
    perihalPrefix: 'SK Panitia Penilaian Akhir Semester (PAS/SAS)',
    nomorKlasifikasi: '400.3.5.4',
    defaultSeq: 82,
    defaultSemester: 'Ganjil / I',
    defaultPeriodeLabel: 'Jadwal Pelaksanaan',
    defaultPeriodeValue: 'Sesuai Kalender Pendidikan TP {TAHUN_PELAJARAN}',
    defaultMasaBakti: 'Semester {SEMESTER} TP {TAHUN_PELAJARAN}',
    judulTentang:
      'PENETAPAN PANITIA PENILAIAN AKHIR SEMESTER (PAS) / SUMATIF AKHIR SEMESTER (SAS)',
    menimbang:
      'Bahwa dalam rangka mengevaluasi capaian belajar peserta didik pada akhir semester di {NAMA_SEKOLAH}, dipandang perlu membentuk Panitia Penilaian Akhir Semester (PAS/SAS) yang ditetapkan dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 21 Tahun 2022 tentang Standar Penilaian Pendidikan;',
      'Panduan Pembelajaran dan Asesmen (PPA) Kementerian Pendidikan Dasar dan Menengah;',
    ],
    memperhatikan: [
      'Kalender Pendidikan Provinsi Jawa Timur Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT};',
      'Hasil Rapat Dewan Guru {NAMA_SEKOLAH} tentang persiapan PAS/SAS dan pengolahan nilai rapor.',
    ],
    menetapkan: {
      pertama:
        'Membentuk Panitia Penilaian Akhir Semester (PAS/SAS) Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT} sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Panitia bertanggung jawab menyiapkan administrasi, kisi-kisi dan naskah soal, pelaksanaan, pengolahan nilai rapor, serta laporan pertanggungjawaban kepada Kepala Sekolah;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran sekolah yang sesuai (BOSP/RKAS);',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN PANITIA PENILAIAN AKHIR SEMESTER (PAS / SAS)',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Penanggung Jawab',
      'Ketua Panitia',
      'Sekretaris',
      'Bendahara',
      'Koordinator Naskah & Kisi-Kisi',
      'Koordinator Pengolahan Nilai / Rapor',
      'Pengawas Ruang',
      'Anggota / Perlengkapan',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Penanggung Jawab', uraianTugas: 'Pembina & penanggung jawab penuh kegiatan PAS/SAS' },
      { jabatanPanitia: 'Ketua Panitia', uraianTugas: 'Memimpin koordinasi dan pelaksanaan PAS/SAS' },
      { jabatanPanitia: 'Sekretaris', uraianTugas: 'Administrasi peserta, daftar hadir, dan berita acara' },
      { jabatanPanitia: 'Bendahara', uraianTugas: 'Pengelolaan anggaran & laporan keuangan PAS/SAS' },
      { jabatanPanitia: 'Koordinator Naskah', uraianTugas: 'Validasi kisi-kisi, soal, dan penggandaan naskah' },
      { jabatanPanitia: 'Anggota / Pengawas', uraianTugas: 'Pengawasan ruang dan rekapitulasi nilai akhir' },
    ],
  },

  ujian_sekolah: {
    id: 'ujian_sekolah',
    category: 'panitia_ujian',
    name: 'SK Panitia Ujian Sekolah',
    shortName: 'Ujian Sekolah',
    perihalPrefix: 'SK Panitia Ujian Sekolah / ASAJ',
    nomorKlasifikasi: '400.3.5.4',
    defaultSeq: 83,
    defaultSemester: 'Genap / II',
    defaultPeriodeLabel: 'Jadwal Ujian',
    defaultPeriodeValue: 'Sesuai POS Ujian Sekolah TP {TAHUN_PELAJARAN}',
    defaultMasaBakti: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    judulTentang:
      'PENETAPAN PANITIA UJIAN SEKOLAH / ASESMEN SUMATIF AKHIR JENJANG (ASAJ)',
    menimbang:
      'Bahwa dalam rangka penentuan pencapaian standar kompetensi lulusan peserta didik kelas akhir di {NAMA_SEKOLAH}, dipandang perlu membentuk Panitia Ujian Sekolah yang ditetapkan dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 21 Tahun 2022 tentang Standar Penilaian Pendidikan;',
      'Peraturan Menteri Pendidikan Dasar dan Menengah terkait Ijazah dan Penilaian Hasil Belajar pada Satuan Pendidikan Dasar;',
      'Prosedur Operasional Standar (POS) Ujian Sekolah yang berlaku;',
    ],
    memperhatikan: [
      'Surat Edaran Dinas Pendidikan Kabupaten Bangkalan tentang pelaksanaan Ujian Sekolah Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT};',
      'Hasil Rapat Dewan Guru {NAMA_SEKOLAH} tentang persiapan Ujian Sekolah.',
    ],
    menetapkan: {
      pertama:
        'Menetapkan Susunan Panitia Penyelenggara Ujian Sekolah / ASAJ Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT} sebagaimana tercantum dalam Lampiran Keputusan ini;',
      kedua:
        'Panitia wajib menyusun POS internal, menyiapkan perangkat ujian tulis dan praktik, menjaga kerahasiaan dokumen soal, melaksanakan pengawasan, pengolahan nilai, dan pelaporan;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran BOSP/RKAS yang relevan;',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN PANITIA UJIAN SEKOLAH / ASAJ',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Penanggung Jawab',
      'Ketua Panitia',
      'Sekretaris',
      'Bendahara',
      'Tim Penyusun & Editor Soal',
      'Koordinator Ujian Praktik',
      'Pengawas Ruang',
      'Seksi Konsumsi / Perlengkapan',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Penanggung Jawab', uraianTugas: 'Penanggung jawab penyelenggaraan Ujian Sekolah' },
      { jabatanPanitia: 'Ketua Panitia', uraianTugas: 'Koordinator utama dan pelaporan hasil ke Dinas' },
      { jabatanPanitia: 'Sekretaris', uraianTugas: 'Pengelolaan DNT, kartu peserta, berita acara, dan arsip' },
      { jabatanPanitia: 'Bendahara', uraianTugas: 'Pengelolaan dana kegiatan dan pertanggungjawaban' },
      { jabatanPanitia: 'Tim Penyusun Soal', uraianTugas: 'Menyusun kisi-kisi, soal tulis, dan rubrik praktik' },
      { jabatanPanitia: 'Pengawas / Anggota', uraianTugas: 'Menjaga ketertiban ruang dan koreksi hasil ujian' },
    ],
  },

  ujian_anbk: {
    id: 'ujian_anbk',
    category: 'panitia_ujian',
    name: 'SK Panitia Asesmen Nasional (ANBK)',
    shortName: 'Asesmen Nasional',
    perihalPrefix: 'SK Panitia Pelaksana Asesmen Nasional (ANBK)',
    nomorKlasifikasi: '400.3.5.4',
    defaultSeq: 84,
    defaultSemester: 'Ganjil / I',
    defaultPeriodeLabel: 'Jadwal ANBK',
    defaultPeriodeValue: 'Sesuai jadwal nasional ANBK Tahun {TAHUN_PELAJARAN_COMPACT}',
    defaultMasaBakti: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    judulTentang:
      'PENETAPAN PANITIA PELAKSANA, PROKTOR, DAN TEKNISI ASESMEN NASIONAL BERBASIS KOMPUTER (ANBK)',
    menimbang:
      'Bahwa dalam rangka pemetaan dan peningkatan mutu pendidikan melalui pelaksanaan Asesmen Nasional Berbasis Komputer (ANBK) di {NAMA_SEKOLAH}, dipandang perlu menetapkan Panitia Pelaksana, Proktor, dan Teknisi dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 17 Tahun 2021 tentang Asesmen Nasional;',
      'Prosedur Operasional Standar (POS) Penyelenggaraan Asesmen Nasional yang dikeluarkan Badan Standar, Kurikulum, dan Asesmen Pendidikan (BSKAP);',
    ],
    memperhatikan: [
      'Surat Pemberitahuan / Petunjuk Teknis pelaksanaan ANBK dari Dinas Pendidikan Kabupaten Bangkalan;',
      'Hasil Rapat Dewan Guru {NAMA_SEKOLAH} tentang kesiapan infrastruktur dan SDM pelaksanaan ANBK.',
    ],
    menetapkan: {
      pertama:
        'Menetapkan Panitia Pelaksana, Proktor, dan Teknisi Asesmen Nasional (ANBK) Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT} sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Panitia, Proktor, dan Teknisi melaksanakan sinkronisasi, simulasi, gladi bersih, pelaksanaan utama ANBK, pengisian survei lingkungan belajar, serta pelaporan hasil kepada Kepala Sekolah dan Dinas Pendidikan;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran BOSP/RKAS yang sesuai;',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN PANITIA PELAKSANA ASESMEN NASIONAL (ANBK)',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Penanggung Jawab',
      'Ketua Panitia',
      'Sekretaris / Operator',
      'Bendahara',
      'Proktor ANBK',
      'Teknisi ANBK',
      'Pengawas Ruang',
      'Koordinator Kesiapan Peserta',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Penanggung Jawab', uraianTugas: 'Penanggung jawab penuh kesiapan & pelaksanaan ANBK' },
      { jabatanPanitia: 'Ketua Panitia', uraianTugas: 'Koordinator teknis dan administrasi ANBK sekolah' },
      { jabatanPanitia: 'Proktor ANBK', uraianTugas: 'Mengelola server/Exambro, token, sinkronisasi & rilis' },
      { jabatanPanitia: 'Teknisi ANBK', uraianTugas: 'Menyiapkan perangkat komputer, jaringan LAN/Wi-Fi & listrik' },
      { jabatanPanitia: 'Sekretaris / Bendahara', uraianTugas: 'Administrasi pakta integritas, daftar hadir, dan SPJ' },
      { jabatanPanitia: 'Pengawas / Pendamping', uraianTugas: 'Mendampingi kesiapan peserta & ketertiban ruang asesmen' },
    ],
  },

  ujian_tka: {
    id: 'ujian_tka',
    category: 'panitia_ujian',
    name: 'SK Panitia TKA (Tes Kemampuan Akademik)',
    shortName: 'Panitia TKA',
    perihalPrefix: 'SK Panitia Tes Kemampuan Akademik (TKA)',
    nomorKlasifikasi: '400.3.5.4',
    defaultSeq: 85,
    defaultSemester: 'Genap / II',
    defaultPeriodeLabel: 'Jadwal TKA',
    defaultPeriodeValue: 'Sesuai pedoman penyelenggara TKA TP {TAHUN_PELAJARAN}',
    defaultMasaBakti: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    judulTentang:
      'PENETAPAN PANITIA PELAKSANA TES KEMAMPUAN AKADEMIK (TKA) SESUAI KETENTUAN PENYELENGGARA',
    menimbang:
      'Bahwa dalam rangka menjamin tertib administrasi, kelancaran teknis, dan integritas pelaksanaan Tes Kemampuan Akademik (TKA) di {NAMA_SEKOLAH} sesuai ketentuan pelaksana yang berlaku, dipandang perlu menetapkan Panitia Pelaksana TKA dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan Dasar dan Menengah Nomor 9 Tahun 2025 tentang Tes Kemampuan Akademik;',
      'Pedoman Penyelenggaraan Tes Kemampuan Akademik (TKA) dan ketentuan teknis pelaksana yang berlaku pada tahun berjalan;',
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 21 Tahun 2022 tentang Standar Penilaian Pendidikan;',
    ],
    memperhatikan: [
      'Surat Edaran / Petunjuk Teknis pelaksanaan TKA dari Dinas Pendidikan Kabupaten Bangkalan dan penyelenggara pusat;',
      'Hasil Rapat Dewan Guru {NAMA_SEKOLAH} tentang kesiapan peserta, perangkat, dan kepanitiaan TKA.',
    ],
    menetapkan: {
      pertama:
        'Membentuk Panitia Pelaksana Tes Kemampuan Akademik (TKA) Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT} dengan susunan keanggotaan sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Panitia bertanggung jawab atas pendataan peserta, verifikasi kesiapan ruang dan perangkat, koordinasi proktor/teknisi, pakta integritas pengawasan, pelaksanaan TKA sesuai ketentuan pelaksana, serta pelaporan akhir;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran sekolah yang sesuai (BOSP/RKAS);',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN PANITIA TES KEMAMPUAN AKADEMIK (TKA)',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Penanggung Jawab',
      'Ketua Panitia',
      'Sekretaris / Verifikator Data',
      'Bendahara',
      'Proktor TKA',
      'Teknisi TKA',
      'Pengawas Ruang',
      'Seksi Dokumentasi & Perlengkapan',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Penanggung Jawab', uraianTugas: 'Penanggung jawab utama integritas & pelaksanaan TKA' },
      { jabatanPanitia: 'Ketua Panitia', uraianTugas: 'Mengkoordinasikan seluruh tahapan sesuai juknis TKA' },
      { jabatanPanitia: 'Proktor TKA', uraianTugas: 'Mengelola aplikasi/sistem ujian, sesi, dan token TKA' },
      { jabatanPanitia: 'Teknisi TKA', uraianTugas: 'Memastikan perangkat, jaringan internet, dan cadangan daya' },
      { jabatanPanitia: 'Sekretaris', uraianTugas: 'Validasi data peserta, pakta integritas & berita acara' },
      { jabatanPanitia: 'Pengawas / Anggota', uraianTugas: 'Pengawasan ruang sesuai ketentuan pelaksana & logistik' },
    ],
  },

  mpls: {
    id: 'mpls',
    category: 'panitia_mpls',
    name: 'SK Panitia MPLS',
    shortName: 'Panitia MPLS',
    perihalPrefix: 'SK Panitia Masa Pengenalan Lingkungan Sekolah (MPLS)',
    nomorKlasifikasi: '400.3.5.1',
    defaultSeq: 86,
    defaultSemester: 'Ganjil / I',
    defaultPeriodeLabel: 'Tanggal MPLS',
    defaultPeriodeValue: '3 (tiga) hari efektif awal TP {TAHUN_PELAJARAN}',
    defaultMasaBakti: 'Awal Tahun Pelajaran {TAHUN_PELAJARAN}',
    judulTentang:
      'PEMBENTUKAN PANITIA MASA PENGENALAN LINGKUNGAN SEKOLAH (MPLS) BAGI PESERTA DIDIK BARU',
    menimbang:
      'Bahwa dalam rangka menyambut dan membantu adaptasi peserta didik baru terhadap lingkungan belajar yang aman, nyaman, ramah, dan menggembirakan di {NAMA_SEKOLAH}, dipandang perlu membentuk Panitia MPLS yang ditetapkan dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan dan Kebudayaan Nomor 18 Tahun 2016 tentang Pengenalan Lingkungan Sekolah bagi Siswa Baru (beserta ketentuan pembaruan MPLS Ramah yang berlaku);',
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 46 Tahun 2023 tentang Pencegahan dan Penanganan Kekerasan di Lingkungan Satuan Pendidikan;',
    ],
    memperhatikan: [
      'Kalender Pendidikan Dinas Pendidikan Provinsi Jawa Timur Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT};',
      'Hasil Rapat Dewan Guru {NAMA_SEKOLAH} tentang persiapan pelaksanaan MPLS Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT}.',
    ],
    menetapkan: {
      pertama:
        'Membentuk Panitia Pelaksana Masa Pengenalan Lingkungan Sekolah (MPLS) Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT} sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Panitia menyusun jadwal dan materi MPLS yang edukatif, bebas perundungan/perpeloncoan, melaksanakan kegiatan pengenalan warga serta budaya sekolah, dan melaporkan hasilnya kepada Kepala Sekolah;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran sekolah yang sesuai (BOSP/RKAS);',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN PANITIA MASA PENGENALAN LINGKUNGAN SEKOLAH (MPLS)',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Penanggung Jawab',
      'Ketua Panitia',
      'Sekretaris',
      'Bendahara',
      'Koordinator Acara & Materi',
      'Koordinator Pendamping Kelas Baru',
      'Seksi Perlengkapan & Dokumentasi',
      'Seksi UKS / Keamanan',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Penanggung Jawab', uraianTugas: 'Penanggung jawab umum keamanan & pelaksanaan MPLS' },
      { jabatanPanitia: 'Ketua Panitia', uraianTugas: 'Mengkoordinasikan agenda dan tim pemateri MPLS' },
      { jabatanPanitia: 'Sekretaris', uraianTugas: 'Daftar hadir siswa baru, jadwal, dan laporan MPLS' },
      { jabatanPanitia: 'Bendahara', uraianTugas: 'Mengelola kebutuhan operasional kegiatan MPLS' },
      { jabatanPanitia: 'Koordinator Materi', uraianTugas: 'Menyiapkan materi wawasan sekolah, karakter & literasi' },
      { jabatanPanitia: 'Pendamping / Anggota', uraianTugas: 'Mendampingi peserta didik baru & dokumentasi kegiatan' },
    ],
  },

  kosp: {
    id: 'kosp',
    category: 'kosp',
    name: 'SK Tim Pengembang Kurikulum / KOSP',
    shortName: 'Kurikulum / KOSP',
    perihalPrefix: 'SK Tim Pengembang Kurikulum / KOSP',
    nomorKlasifikasi: '400.3.5.1',
    defaultSeq: 87,
    defaultSemester: 'I & II',
    defaultPeriodeLabel: 'Berlaku Tahun',
    defaultPeriodeValue: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    defaultMasaBakti: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    judulTentang:
      'PEMBENTUKAN TIM PENGEMBANG KURIKULUM OPERASIONAL SATUAN PENDIDIKAN (KOSP / KSP)',
    menimbang:
      'Bahwa dalam rangka penyusunan, penelaahan, pelaksanaan, dan evaluasi Kurikulum Operasional Satuan Pendidikan (KOSP/KSP) yang relevan dengan karakteristik peserta didik dan lingkungan {NAMA_SEKOLAH}, dipandang perlu membentuk Tim Pengembang Kurikulum dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 12 Tahun 2024 tentang Kurikulum pada Pendidikan Anak Usia Dini, Jenjang Pendidikan Dasar, dan Jenjang Pendidikan Menengah;',
      'Keputusan Kepala BSKAP tentang Capaian Pembelajaran yang berlaku;',
    ],
    memperhatikan: [
      'Rapor Pendidikan dan hasil evaluasi kurikulum tahun sebelumnya di {NAMA_SEKOLAH};',
      'Hasil Rapat Dewan Guru dan masukan Komite Sekolah terkait pengembangan KOSP/KSP.',
    ],
    menetapkan: {
      pertama:
        'Membentuk Tim Pengembang Kurikulum / KOSP (KSP) {NAMA_SEKOLAH} Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT} sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Tim bertugas menganalisis karakteristik satuan pendidikan, merumuskan visi-misi-tujuan, menyusun struktur kurikulum, kalender akademik sekolah, modul ajar/P5 atau kokurikuler, serta mengevaluasi keterlaksanaan kurikulum;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran BOSP/RKAS yang sesuai;',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN TIM PENGEMBANG KURIKULUM / KOSP (KSP)',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Penanggung Jawab / Ketua',
      'Ketua Pelaksana',
      'Sekretaris / Editor Dokumen',
      'Koordinator Intrakurikuler',
      'Koordinator Kokurikuler / P5',
      'Koordinator Ekstrakurikuler',
      'Perwakilan Komite / Orang Tua',
      'Anggota Pengembang Mapel / Kelas',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Penanggung Jawab', uraianTugas: 'Mengarahkan kebijakan & pengesahan dokumen KOSP' },
      { jabatanPanitia: 'Ketua Pelaksana', uraianTugas: 'Memimpin workshop penyusunan & review kurikulum' },
      { jabatanPanitia: 'Sekretaris / Editor', uraianTugas: 'Menyusun sistematika & finalisasi dokumen KOSP' },
      { jabatanPanitia: 'Koord. Intrakurikuler', uraianTugas: 'Merancang alur tujuan pembelajaran & asesmen' },
      { jabatanPanitia: 'Koord. Kokurikuler / P5', uraianTugas: 'Merancang program projek penguatan karakter' },
      { jabatanPanitia: 'Anggota Pengembang', uraianTugas: 'Menelaah perangkat ajar per fase/tingkat kelas' },
    ],
    allowExternalMember: true,
  },

  bos_rkas: {
    id: 'bos_rkas',
    category: 'bos_rkas',
    name: 'SK Tim BOS / RKAS & Pengadaan Barang/Buku',
    shortName: 'BOS / RKAS',
    perihalPrefix: 'SK Tim BOS / RKAS dan Pengadaan Barang/Buku',
    nomorKlasifikasi: '400.3.5.7',
    defaultSeq: 88,
    defaultSemester: 'I & II',
    defaultPeriodeLabel: 'Tahun Anggaran',
    defaultPeriodeValue: 'Tahun Anggaran 2026 / TP {TAHUN_PELAJARAN}',
    defaultMasaBakti: 'Tahun Anggaran 2026',
    judulTentang:
      'PENETAPAN TIM MANAJEMEN BOS/BOSP, PENYUSUNAN RKAS, DAN PENGADAAN BARANG/BUKU SEKOLAH',
    menimbang:
      'Bahwa dalam rangka menjamin pengelolaan dana Bantuan Operasional Satuan Pendidikan (BOSP/BOS), perencanaan RKAS yang akuntabel, serta pengadaan barang dan buku yang transparan di {NAMA_SEKOLAH}, dipandang perlu menetapkan Tim BOS/RKAS dan Pengadaan Barang/Buku dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan Dasar dan Menengah tentang Petunjuk Teknis Pengelolaan Dana Bantuan Operasional Satuan Pendidikan (BOSP) yang berlaku;',
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 18 Tahun 2022 tentang Pedoman Pengadaan Barang/Jasa oleh Satuan Pendidikan;',
    ],
    memperhatikan: [
      'Rapor Pendidikan dan Perencanaan Berbasis Data (PBD) {NAMA_SEKOLAH};',
      'Hasil Rapat Dewan Guru bersama Komite Sekolah tentang penyusunan RKAS dan kebutuhan buku/barang.',
    ],
    menetapkan: {
      pertama:
        'Menetapkan Tim Manajemen BOS/BOSP, Penyusunan RKAS, dan Pengadaan Barang/Buku {NAMA_SEKOLAH} sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Tim bertugas menyusun RKAS berbasis data, menatausahakan keuangan secara tertib pada aplikasi ARKAS, melaksanakan pengadaan barang/buku sesuai aturan (SIPLah), memeriksa barang masuk, serta menyusun laporan SPJ dan keterbukaan informasi publik;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran BOSP yang sah sesuai ketentuan;',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN TIM BOS / RKAS & PENGADAAN BARANG/BUKU',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Penanggung Jawab',
      'Bendahara BOS / BOSP',
      'Operator ARKAS / Pendataan',
      'Tim Perencana RKAS',
      'Pejabat / Tim Pengadaan Barang & Buku',
      'Pemeriksa / Penerima Barang',
      'Perwakilan Komite / Orang Tua',
      'Anggota',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Penanggung Jawab', uraianTugas: 'Kuasa pengguna anggaran & pengesahan RKAS/SPJ' },
      { jabatanPanitia: 'Bendahara BOS / BOSP', uraianTugas: 'Pengelolaan kas, pembayaran, pembukuan & pelaporan pajak' },
      { jabatanPanitia: 'Operator ARKAS', uraianTugas: 'Input RKA, penatausahaan, dan sinkronisasi pelaporan' },
      { jabatanPanitia: 'Koord. Pengadaan Buku/Barang', uraianTugas: 'Pelaksanaan belanja barang & buku teks melalui SIPLah' },
      { jabatanPanitia: 'Pemeriksa / Penerima Barang', uraianTugas: 'Memeriksa spesifikasi, jumlah & berita acara serah terima' },
      { jabatanPanitia: 'Perwakilan Komite / Anggota', uraianTugas: 'Pengawasan partisipatif & transparansi penggunaan dana' },
    ],
    allowExternalMember: true,
  },

  komite_sekolah: {
    id: 'komite_sekolah',
    category: 'tim_khusus',
    name: 'SK Pengurus Komite Sekolah',
    shortName: 'Komite Sekolah',
    perihalPrefix: 'SK Pengurus Komite Sekolah',
    nomorKlasifikasi: '400.3.5.1',
    defaultSeq: 89,
    defaultSemester: 'I & II',
    defaultPeriodeLabel: 'Periode Masa Bakti',
    defaultPeriodeValue: 'Masa Bakti 2026 – 2029 (3 Tahun)',
    defaultMasaBakti: '2026 – 2029',
    judulTentang:
      'PENETAPAN SUSUNAN PENGURUS KOMITE SEKOLAH',
    menimbang:
      'Bahwa dalam rangka meningkatkan mutu pelayanan pendidikan melalui peran serta orang tua/wali peserta didik, tokoh masyarakat, dan pakar pendidikan di {NAMA_SEKOLAH}, dipandang perlu menetapkan Susunan Pengurus Komite Sekolah dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan dan Kebudayaan Nomor 75 Tahun 2016 tentang Komite Sekolah;',
    ],
    memperhatikan: [
      'Berita Acara Musyawarah Pemilihan Pengurus Komite Sekolah {NAMA_SEKOLAH};',
      'Aspirasi orang tua/wali peserta didik serta tokoh masyarakat setempat.',
    ],
    menetapkan: {
      pertama:
        'Menetapkan Susunan Pengurus Komite Sekolah {NAMA_SEKOLAH} sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Komite Sekolah melaksanakan fungsi pemberian pertimbangan, dukungan tenaga/sarana/prasarana, pengawasan pelayanan pendidikan, dan tindak lanjut keluhan/saran sesuai peraturan perundang-undangan;',
      ketiga:
        'Masa bakti kepengurusan Komite Sekolah sesuai periode yang tercantum dalam keputusan ini dan dapat dipilih kembali untuk 1 (satu) kali masa jabatan;',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN PENGURUS KOMITE SEKOLAH',
    lampiranSubtitle: 'MASA BAKTI {MASA_BAKTI}',
    roleSuggestions: [
      'Pembina (Kepala Sekolah)',
      'Ketua Komite',
      'Wakil Ketua',
      'Sekretaris',
      'Bendahara',
      'Anggota (Orang Tua / Wali)',
      'Anggota (Tokoh Masyarakat)',
      'Anggota (Pakar Pendidikan)',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Ketua Komite', uraianTugas: 'Memimpin koordinasi dan program kerja Komite Sekolah' },
      { jabatanPanitia: 'Wakil Ketua', uraianTugas: 'Membantu ketua & mewakili dalam kegiatan sekolah' },
      { jabatanPanitia: 'Sekretaris', uraianTugas: 'Administrasi, notulen musyawarah & surat-menyurat' },
      { jabatanPanitia: 'Bendahara', uraianTugas: 'Transparansi dan pembukuan sumbangan sukarela (bila ada)' },
      { jabatanPanitia: 'Anggota (Wali Murid)', uraianTugas: 'Menyalurkan aspirasi orang tua/wali peserta didik' },
      { jabatanPanitia: 'Anggota (Tokoh Masyarakat)', uraianTugas: 'Dukungan kemitraan lingkungan masyarakat sekitar' },
    ],
    allowExternalMember: true,
  },

  tim_literasi: {
    id: 'tim_literasi',
    category: 'tim_khusus',
    name: 'SK Tim Literasi Sekolah (GLS)',
    shortName: 'Tim Literasi',
    perihalPrefix: 'SK Tim Gerakan Literasi Sekolah (GLS)',
    nomorKlasifikasi: '400.3.5.1',
    defaultSeq: 90,
    defaultSemester: 'I & II',
    defaultPeriodeLabel: 'Berlaku Tahun',
    defaultPeriodeValue: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    defaultMasaBakti: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    judulTentang:
      'PEMBENTUKAN TIM GERAKAN LITERASI SEKOLAH (GLS) DAN PENGELOLA POJOK BACA',
    menimbang:
      'Bahwa dalam rangka menumbuhkan minat baca, kecakapan literasi, dan budaya menulis peserta didik di {NAMA_SEKOLAH}, dipandang perlu membentuk Tim Gerakan Literasi Sekolah (GLS) yang ditetapkan dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan dan Kebudayaan Nomor 23 Tahun 2015 tentang Penumbuhan Budi Pekerti;',
      'Panduan Gerakan Literasi Sekolah di Sekolah Dasar Kementerian Pendidikan Dasar dan Menengah;',
    ],
    memperhatikan: [
      'Indikator Literasi pada Rapor Pendidikan {NAMA_SEKOLAH};',
      'Hasil Rapat Dewan Guru tentang program penguatan literasi dan numerasi sekolah.',
    ],
    menetapkan: {
      pertama:
        'Membentuk Tim Gerakan Literasi Sekolah (GLS) {NAMA_SEKOLAH} Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT} sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Tim bertugas merancang pembiasaan membaca 15 menit, mengelola perpustakaan dan pojok baca kelas, menyelenggarakan lomba/mading literasi, serta memantau perkembangan budaya baca siswa;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran BOSP/RKAS yang sesuai;',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN TIM GERAKAN LITERASI SEKOLAH (GLS)',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Penanggung Jawab',
      'Ketua Tim Literasi',
      'Sekretaris',
      'Pengelola Perpustakaan',
      'Koordinator Pojok Baca Kelas',
      'Koordinator Mading & Karya Tulis',
      'Anggota',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Penanggung Jawab', uraianTugas: 'Pembinaan & dukungan kebijakan budaya literasi sekolah' },
      { jabatanPanitia: 'Ketua Tim Literasi', uraianTugas: 'Koordinator pelaksanaan program GLS & evaluasi' },
      { jabatanPanitia: 'Sekretaris', uraianTugas: 'Administrasi jurnal baca siswa & dokumentasi kegiatan' },
      { jabatanPanitia: 'Pengelola Perpustakaan', uraianTugas: 'Katalogisasi, peminjaman, dan perawatan koleksi buku' },
      { jabatanPanitia: 'Koord. Pojok Baca', uraianTugas: 'Menata & memperbarui bahan bacaan di tiap ruang kelas' },
      { jabatanPanitia: 'Anggota', uraianTugas: 'Membimbing pembiasaan literasi & karya tulis siswa' },
    ],
  },

  tim_uks: {
    id: 'tim_uks',
    category: 'tim_khusus',
    name: 'SK Tim Pelaksana UKS',
    shortName: 'Tim UKS',
    perihalPrefix: 'SK Tim Pelaksana Usaha Kesehatan Sekolah (UKS)',
    nomorKlasifikasi: '400.3.5.1',
    defaultSeq: 91,
    defaultSemester: 'I & II',
    defaultPeriodeLabel: 'Berlaku Tahun',
    defaultPeriodeValue: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    defaultMasaBakti: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    judulTentang:
      'PEMBENTUKAN TIM PELAKSANA USAHA KESEHATAN SEKOLAH (TP-UKS)',
    menimbang:
      'Bahwa dalam rangka mewujudkan sekolah sehat melalui Trias UKS (pendidikan kesehatan, pelayanan kesehatan, dan pembinaan lingkungan sekolah sehat) di {NAMA_SEKOLAH}, dipandang perlu membentuk Tim Pelaksana UKS dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Bersama 4 Menteri (Mendikbud, Menkes, Menag, Mendagri) Nomor 6/X/PB/2014 tentang Pembinaan dan Pengembangan Usaha Kesehatan Sekolah/Madrasah;',
    ],
    memperhatikan: [
      'Program kemitraan kesehatan sekolah bersama Puskesmas setempat;',
      'Hasil Rapat Dewan Guru {NAMA_SEKOLAH} tentang pembinaan perilaku hidup bersih dan sehat (PHBS).',
    ],
    menetapkan: {
      pertama:
        'Membentuk Tim Pelaksana Usaha Kesehatan Sekolah (TP-UKS) {NAMA_SEKOLAH} Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT} sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Tim bertugas mengelola ruang UKS dan obat P3K, melaksanakan edukasi PHBS, memantau sanitasi/kantin sehat, membina Dokter Kecil, serta berkoordinasi dengan Puskesmas dalam imunisasi/penjaringan kesehatan;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran sekolah yang sesuai (BOSP/RKAS);',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN TIM PELAKSANA USAHA KESEHATAN SEKOLAH (TP-UKS)',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Pembina / Penanggung Jawab',
      'Ketua Pelaksana UKS',
      'Sekretaris',
      'Koordinator Ruang UKS & P3K',
      'Koordinator Sanitasi & Lingkungan Sehat',
      'Pembina Dokter Kecil',
      'Koordinator Gizi & Kantin Sehat',
      'Anggota',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Pembina / Penanggung Jawab', uraianTugas: 'Kebijakan sekolah sehat & kemitraan Puskesmas' },
      { jabatanPanitia: 'Ketua Pelaksana UKS', uraianTugas: 'Mengkoordinasikan program kerja Trias UKS' },
      { jabatanPanitia: 'Sekretaris', uraianTugas: 'Pencatatan buku kesehatan, rujukan & laporan UKS' },
      { jabatanPanitia: 'Koord. Ruang UKS & P3K', uraianTugas: 'Kebersihan ruang UKS dan kelengkapan obat P3K' },
      { jabatanPanitia: 'Koord. Sanitasi / PHBS', uraianTugas: 'Pemantauan kebersihan kelas, toilet, dan tempat sampah' },
      { jabatanPanitia: 'Pembina Dokter Kecil', uraianTugas: 'Membina kader kesehatan remaja/dokter kecil' },
    ],
  },

  tim_tppk: {
    id: 'tim_tppk',
    category: 'tim_khusus',
    name: 'SK Tim TPPK / Anti-Perundungan & Karakter',
    shortName: 'Anti-Perundungan / TPPK',
    perihalPrefix: 'SK Tim Pencegahan dan Penanganan Kekerasan (TPPK)',
    nomorKlasifikasi: '400.3.5.1',
    defaultSeq: 92,
    defaultSemester: 'I & II',
    defaultPeriodeLabel: 'Periode Masa Tugas',
    defaultPeriodeValue: 'Masa Tugas 2026 – 2028 (2 Tahun)',
    defaultMasaBakti: '2026 – 2028',
    judulTentang:
      'PEMBENTUKAN TIM PENCEGAHAN DAN PENANGANAN KEKERASAN (TPPK), ANTI-PERUNDUNGAN, DAN PENGUATAN KARAKTER',
    menimbang:
      'Bahwa dalam rangka mewujudkan lingkungan satuan pendidikan yang aman, nyaman, inklusif, bebas dari perundungan dan segala bentuk kekerasan, serta memperkuat karakter peserta didik di {NAMA_SEKOLAH}, dipandang perlu menetapkan Tim TPPK / Anti-Perundungan dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Undang-Undang Nomor 35 Tahun 2014 tentang Perubahan atas Undang-Undang Nomor 23 Tahun 2002 tentang Perlindungan Anak;',
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 46 Tahun 2023 tentang Pencegahan dan Penanganan Kekerasan di Lingkungan Satuan Pendidikan;',
    ],
    memperhatikan: [
      'Surat Edaran Dinas Pendidikan Kabupaten Bangkalan tentang pembentukan TPPK di setiap satuan pendidikan;',
      'Hasil musyawarah Dewan Guru dan perwakilan Komite Sekolah / orang tua {NAMA_SEKOLAH}.',
    ],
    menetapkan: {
      pertama:
        'Membentuk Tim Pencegahan dan Penanganan Kekerasan (TPPK) / Anti-Perundungan dan Penguatan Karakter {NAMA_SEKOLAH} sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Tim bertugas menyosialisasikan pencegahan perundungan dan kekerasan, membangun budaya positif dan penguatan karakter, menerima dan menindaklanjuti laporan sesuai prosedur perlindungan anak, serta melaporkannya kepada Kepala Sekolah dan Dinas Pendidikan;',
      ketiga:
        'Masa tugas Tim TPPK berlaku selama 2 (dua) tahun dan seluruh biaya kegiatan dibebankan pada anggaran sekolah yang sesuai (BOSP/RKAS);',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN TIM PENCEGAHAN DAN PENANGANAN KEKERASAN (TPPK)',
    lampiranSubtitle: 'MASA TUGAS {MASA_BAKTI}',
    roleSuggestions: [
      'Penanggung Jawab',
      'Ketua TPPK',
      'Anggota (Unsur Pendidik)',
      'Anggota (Unsur Komite / Orang Tua)',
      'Anggota (Unsur Tenaga Kependidikan)',
      'Koordinator Penguatan Karakter',
      'Sekretaris / Layanan Pengaduan',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Koordinator / Ketua TPPK', uraianTugas: 'Memimpin pencegahan, tindak lanjut laporan & koordinasi' },
      { jabatanPanitia: 'Sekretaris / Pengaduan', uraianTugas: 'Pencatatan laporan rahasia, dokumentasi & pelaporan' },
      { jabatanPanitia: 'Anggota (Unsur Pendidik)', uraianTugas: 'Sosialisasi anti-perundungan & penguatan karakter kelas' },
      { jabatanPanitia: 'Anggota (Unsur Pendidik)', uraianTugas: 'Pendampingan & konseling awal peserta didik' },
      { jabatanPanitia: 'Anggota (Komite / Ortu)', uraianTugas: 'Menjaga sinergi pengawasan keluarga & sekolah' },
    ],
    allowExternalMember: true,
  },

  tim_akreditasi: {
    id: 'tim_akreditasi',
    category: 'tim_khusus',
    name: 'SK Tim Akreditasi Sekolah',
    shortName: 'Tim Akreditasi',
    perihalPrefix: 'SK Tim Persiapan Akreditasi Sekolah',
    nomorKlasifikasi: '400.3.5.1',
    defaultSeq: 93,
    defaultSemester: 'I & II',
    defaultPeriodeLabel: 'Jadwal Persiapan',
    defaultPeriodeValue: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    defaultMasaBakti: 'Tahun Pelajaran {TAHUN_PELAJARAN}',
    judulTentang:
      'PEMBENTUKAN TIM PERSIAPAN AKREDITASI SATUAN PENDIDIKAN (BAN-PDM)',
    menimbang:
      'Bahwa dalam rangka penjaminan mutu dan persiapan visitasi akreditasi satuan pendidikan oleh Badan Akreditasi Nasional Pendidikan Anak Usia Dini, Pendidikan Dasar, dan Pendidikan Menengah (BAN-PDM) di {NAMA_SEKOLAH}, dipandang perlu membentuk Tim Akreditasi Sekolah dengan Keputusan Kepala Sekolah.',
    mengingat: [
      ...COMMON_BASE_LAWS,
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 38 Tahun 2023 tentang Akreditasi Pendidikan Anak Usia Dini, Pendidikan Dasar, dan Pendidikan Menengah;',
      'Instrumen Akreditasi Pendidikan Dasar dan Menengah (BAN-PDM) yang berlaku;',
    ],
    memperhatikan: [
      'Rapor Pendidikan dan hasil Evaluasi Diri Sekolah (EDS) {NAMA_SEKOLAH};',
      'Hasil Rapat Dewan Guru {NAMA_SEKOLAH} tentang pembagian tugas pengumpulan bukti fisik akreditasi.',
    ],
    menetapkan: {
      pertama:
        'Membentuk Tim Persiapan Akreditasi Sekolah {NAMA_SEKOLAH} Tahun Pelajaran {TAHUN_PELAJARAN_COMPACT} sebagaimana tercantum pada Lampiran Keputusan ini;',
      kedua:
        'Tim bertugas melengkapi instrumen Deskripsi Kinerja Asesi (DKA), menghimpun bukti fisik komponen kinerja pendidik, kepemimpinan, iklim belajar, dan hasil belajar melalui SisPenA, serta mendampingi pelaksanaan visitasi asesor;',
      ketiga:
        'Segala biaya yang timbul akibat pelaksanaan keputusan ini dibebankan pada anggaran sekolah yang sesuai (BOSP/RKAS);',
      keempat: DEFAULT_DIKTUM_KEEMPAT,
    },
    lampiranTitle: 'SUSUNAN TIM PERSIAPAN AKREDITASI SEKOLAH (BAN-PDM)',
    lampiranSubtitle: 'TAHUN PELAJARAN {TAHUN_PELAJARAN}',
    roleSuggestions: [
      'Penanggung Jawab',
      'Ketua Tim Akreditasi',
      'Sekretaris / Operator SisPenA',
      'Bendahara',
      'Koord. Komponen Kinerja Pendidik',
      'Koord. Komponen Kepemimpinan Sekolah',
      'Koord. Komponen Iklim Lingkungan Belajar',
      'Koord. Sarana Prasarana & Dokumentasi',
    ],
    defaultRoles: [
      { jabatanPanitia: 'Penanggung Jawab', uraianTugas: 'Koordinasi umum, kebijakan mutu & penerimaan asesor' },
      { jabatanPanitia: 'Ketua Tim Akreditasi', uraianTugas: 'Memimpin pemetaan instrumen & kelengkapan bukti fisik' },
      { jabatanPanitia: 'Sekretaris / Operator', uraianTugas: 'Unggah dokumen DKA & administrasi sistem SisPenA' },
      { jabatanPanitia: 'Koord. Kinerja Pendidik', uraianTugas: 'Bukti perencanaan pembelajaran, asesmen & refleksi' },
      { jabatanPanitia: 'Koord. Iklim Belajar', uraianTugas: 'Bukti keamanan, inklusivitas, literasi & karakter' },
      { jabatanPanitia: 'Anggota / Dokumentasi', uraianTugas: 'Pengarsipan bukti foto/video & kesiapan sarana' },
    ],
  },
};

function interpolate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{([A-Z_]+)\}/g, (_, key: string) => vars[key] ?? '');
}

function isKepalaSekolahGuru(g: Guru): boolean {
  const jenis = (g.jenisPtk || '').toLowerCase();
  const tugas = (g.tugasTambahan || '').toLowerCase();
  return jenis.includes('kepala sekolah') || tugas.includes('kepala sekolah');
}

function sortActiveGuruForPanitia(guruList: Guru[]): Guru[] {
  return [...guruList]
    .filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif')
    .sort((a, b) => {
      const aKep = isKepalaSekolahGuru(a) ? 0 : 1;
      const bKep = isKepalaSekolahGuru(b) ? 0 : 1;
      if (aKep !== bKep) return aKep - bKep;
      return (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' });
    });
}

function cleanText(val?: string | null): string {
  const t = (val || '').trim();
  if (!t || t === '-') return '';
  return t;
}

export function buildDefaultPanitiaRows(
  templateId: SkPanitiaTemplateId,
  guruList: Guru[],
  profile?: Partial<ProfilSekolah> | null
): SkPanitiaRow[] {
  const def = SK_TEMPLATE_DEFINITIONS[templateId];
  const sorted = sortActiveGuruForPanitia(guruList);

  // Special case: Komite Sekolah defaults to clean external placeholder rows (can add teachers/parents)
  if (templateId === 'komite_sekolah') {
    const namaSekolah = formatUnitKerjaLabel(profile?.namaSekolah);
    return def.defaultRoles.map((r, idx) => ({
      id: `pan-${templateId}-${idx + 1}`,
      nama:
        idx === 0
          ? '(Isi Nama Ketua Komite)'
          : idx === 1
          ? '(Isi Nama Wakil Ketua)'
          : idx === 2
          ? '(Isi Nama Sekretaris)'
          : idx === 3
          ? '(Isi Nama Bendahara)'
          : `(Isi Nama Anggota ${idx - 3})`,
      labelNomorInduk: 'NIP.',
      nomorInduk: '-',
      jabatanDinas: idx < 4 ? 'Perwakilan Orang Tua / Masyarakat' : `Orang Tua / Wali ${namaSekolah}`,
      jabatanPanitia: r.jabatanPanitia,
      uraianTugas: r.uraianTugas,
    }));
  }

  if (sorted.length === 0) {
    return def.defaultRoles.map((r, idx) => ({
      id: `pan-${templateId}-${idx + 1}`,
      nama: '',
      labelNomorInduk: 'NIP.',
      nomorInduk: '',
      jabatanDinas: idx === 0 ? 'Kepala Sekolah' : 'Guru Kelas',
      jabatanPanitia: r.jabatanPanitia,
      uraianTugas: r.uraianTugas,
    }));
  }

  return sorted.map((g, idx) => {
    const label = formatLabelNomorIndukGuru(g);
    const rawId = cleanText(g.nip) || cleanText(g.nuptk);
    const isKep = isKepalaSekolahGuru(g);
    const roleDef = def.defaultRoles[Math.min(idx, def.defaultRoles.length - 1)];
    const isFallbackAnggota = idx >= def.defaultRoles.length;

    return {
      id: `pan-${templateId}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
      nama: formatNamaGuru(g) || cleanText(g.nama) || `Guru ${idx + 1}`,
      labelNomorInduk: label,
      nomorInduk: formatNomorIndukByLabel(label, rawId),
      jabatanDinas: isKep ? 'Kepala Sekolah' : cleanText(g.jenisPtk) || 'Guru Kelas',
      jabatanPanitia: isFallbackAnggota ? 'Anggota' : roleDef.jabatanPanitia,
      uraianTugas: isFallbackAnggota
        ? `Membantu pelaksanaan tugas ${def.shortName}`
        : roleDef.uraianTugas,
    };
  });
}

export function formatNomorSkByTemplate(
  klasifikasi: string,
  seq: number,
  dateStr?: string
): string {
  const yearMatch = (dateStr || '').match(/^(\d{4})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const safeSeq = Number.isFinite(seq) && seq > 0 ? Math.floor(seq) : 1;
  return `${klasifikasi}/${String(safeSeq).padStart(3, '0')}/433.101.20.482/${year}`;
}

export function createDefaultPanitiaSkConfig(
  templateId: SkPanitiaTemplateId,
  profile: ProfilSekolah,
  guruList: Guru[]
): SkPanitiaConfig {
  const def = SK_TEMPLATE_DEFINITIONS[templateId];
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const unitLabel = formatUnitKerjaLabel(profile.namaSekolah);
  const tpDisplay = normalizeTahunPelajaranDisplay(profile.tahunPelajaran);
  const tpCompact = compactTahunPelajaran(profile.tahunPelajaran);
  const vars = {
    NAMA_SEKOLAH: unitLabel,
    TAHUN_PELAJARAN: tpDisplay,
    TAHUN_PELAJARAN_COMPACT: tpCompact,
    SEMESTER: cleanText(profile.semester) || def.defaultSemester,
    MASA_BAKTI: def.defaultMasaBakti,
  };

  return {
    templateId,
    nomorSk: formatNomorSkByTemplate(def.nomorKlasifikasi, def.defaultSeq, todayIso),
    tanggalSk: todayIso,
    kotaTtd: resolveKotaTtd(profile),
    tahunPelajaran: tpDisplay,
    semester: cleanText(profile.semester) || def.defaultSemester,
    periodePelaksanaan: interpolate(def.defaultPeriodeValue, vars),
    masaBakti: interpolate(def.defaultMasaBakti, vars),
    judulTentang: interpolate(def.judulTentang, vars),
    menimbang: interpolate(def.menimbang, vars),
    mengingat: def.mengingat.map((s) => interpolate(s, vars)),
    memperhatikan: def.memperhatikan.map((s) => interpolate(s, vars)),
    menetapkan: {
      pertama: interpolate(def.menetapkan.pertama, vars),
      kedua: interpolate(def.menetapkan.kedua, vars),
      ketiga: interpolate(def.menetapkan.ketiga, vars),
      keempat: interpolate(def.menetapkan.keempat, vars),
    },
    lampiranLabel: 'Lampiran',
    lampiranTitle: interpolate(def.lampiranTitle, vars),
    lampiranSubtitle: interpolate(def.lampiranSubtitle, vars),
    logoSekolahKananDataUrl: '',
    namaKepalaOverride: '',
    nipKepalaOverride: '',
    rows: buildDefaultPanitiaRows(templateId, guruList, profile),
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizePanitiaSkConfig(
  raw: Partial<SkPanitiaConfig> | null | undefined,
  fallback: SkPanitiaConfig
): SkPanitiaConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  return {
    templateId: fallback.templateId,
    nomorSk: typeof raw.nomorSk === 'string' && raw.nomorSk.trim() ? raw.nomorSk : fallback.nomorSk,
    tanggalSk: typeof raw.tanggalSk === 'string' && raw.tanggalSk.trim() ? raw.tanggalSk : fallback.tanggalSk,
    kotaTtd: typeof raw.kotaTtd === 'string' && raw.kotaTtd.trim() ? raw.kotaTtd : fallback.kotaTtd,
    tahunPelajaran:
      typeof raw.tahunPelajaran === 'string' && raw.tahunPelajaran.trim()
        ? raw.tahunPelajaran
        : fallback.tahunPelajaran,
    semester: typeof raw.semester === 'string' && raw.semester.trim() ? raw.semester : fallback.semester,
    periodePelaksanaan:
      typeof raw.periodePelaksanaan === 'string'
        ? raw.periodePelaksanaan
        : fallback.periodePelaksanaan,
    masaBakti: typeof raw.masaBakti === 'string' ? raw.masaBakti : fallback.masaBakti,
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
    lampiranLabel:
      typeof raw.lampiranLabel === 'string' && raw.lampiranLabel.trim()
        ? raw.lampiranLabel
        : fallback.lampiranLabel,
    lampiranTitle:
      typeof raw.lampiranTitle === 'string' && raw.lampiranTitle.trim()
        ? raw.lampiranTitle
        : fallback.lampiranTitle,
    lampiranSubtitle:
      typeof raw.lampiranSubtitle === 'string'
        ? raw.lampiranSubtitle
        : fallback.lampiranSubtitle,
    logoSekolahKananDataUrl:
      typeof raw.logoSekolahKananDataUrl === 'string' ? raw.logoSekolahKananDataUrl : '',
    namaKepalaOverride:
      typeof raw.namaKepalaOverride === 'string' ? raw.namaKepalaOverride : '',
    nipKepalaOverride:
      typeof raw.nipKepalaOverride === 'string' ? raw.nipKepalaOverride : '',
    rows: Array.isArray(raw.rows)
      ? raw.rows.map((r, i) => ({
          id: r?.id || `pan-${fallback.templateId}-${i + 1}`,
          nama: String(r?.nama || ''),
          labelNomorInduk: String(r?.labelNomorInduk || 'NIP.'),
          nomorInduk: String(r?.nomorInduk || ''),
          jabatanDinas: String(r?.jabatanDinas || ''),
          jabatanPanitia: String(r?.jabatanPanitia || ''),
          uraianTugas: String(r?.uraianTugas || ''),
        }))
      : fallback.rows,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : fallback.updatedAt,
  };
}

export type MultiSkConfigMap = Partial<Record<SkPanitiaTemplateId, Partial<SkPanitiaConfig>>>;

export function loadMultiSkLocal(): MultiSkConfigMap {
  try {
    const raw = localStorage.getItem(SK_MULTI_CONFIG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as MultiSkConfigMap) : {};
  } catch {
    return {};
  }
}

export function saveMultiSkLocal(map: MultiSkConfigMap): void {
  try {
    localStorage.setItem(SK_MULTI_CONFIG_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Abaikan error quota
  }
}
