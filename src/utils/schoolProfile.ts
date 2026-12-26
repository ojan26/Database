import { Guru, ProfilSekolah, RombelRingkas, SanitasiSekolah, Siswa } from '../types';
import { DapodikRombel, DapodikSekolah, isRegularRombel } from '../lib/dapodik';
import { formatNamaGuru } from './guruUtils';

const PROFILE_STORAGE_KEY = 'edumaster_profil_sekolah';
const ROMBEL_STORAGE_KEY = 'edumaster_dapodik_rombel';
const CURRENT_PROFILE_SEED_VERSION = 3;

export function createDefaultSanitasiSekolah(): SanitasiSekolah {
  return {
    sumberAir: 'Sumur terlindungi',
    sumberAirMinum: 'Tidak Ada',
    kecukupanAirBersih: 'Cukup sepanjang waktu',
    jambanBerkebutuhanKhusus: 'Ya',
    tipeJamban: 'Leher angsa (toilet duduk/jongkok)',
    pembalutCadangan: 'Tidak ada',
    hariCuciTanganBerkelompok: '5 hari',
    jumlahTempatCuciTangan: '7',
    jumlahTempatCuciTanganRusak: '1',
    sabunAirMengalir: 'Ya',
    saluranPembuanganAirLimbah: 'Ada saluran pembuangan air limbah ke tangki septik atau IPAL',
    pernahMengurasTangkiSeptik: 'Tidak/Tidak tahu',

    selokanHindariGenangan: 'Ya',
    tempatSampahSetiapKelas: 'Ya',
    tempatSampahTertutupJambanPerempuan: 'Ya',
    cerminJambanPerempuan: 'Tidak',
    tpsTertutup: 'Ya',
    sampahDiangkutRutin: 'Ya',
    anggaranPemeliharaanSanitasi: 'Ya',
    kegiatanRutinSiswaSanitasi: 'Ya',

    kemitraanPemda: false,
    kemitraanSwasta: false,
    kemitraanPuskesmas: false,
    kemitraanNonPemerintah: false,

    jambanLayakL: '1',
    jambanLayakP: '0',
    jambanLayakBersama: '0',
    jambanRusakL: '0',
    jambanRusakP: '0',
    jambanRusakBersama: '0',

    kie: [
      { variabel: 'Cuci tangan pakai sabun', guru: true, ruangKelas: true, toilet: true, selasar: false, ruangUks: false, kantin: false },
      { variabel: 'Kebersihan dan kesehatan', guru: true, ruangKelas: false, toilet: true, selasar: false, ruangUks: false, kantin: false },
      { variabel: 'Pemeliharaan dan perawatan toilet', guru: true, ruangKelas: false, toilet: false, selasar: false, ruangUks: false, kantin: false },
      { variabel: 'Keamanan pangan', guru: true, ruangKelas: false, toilet: false, selasar: false, ruangUks: false, kantin: false },
      { variabel: 'Ayo minum air', guru: true, ruangKelas: false, toilet: false, selasar: false, ruangUks: false, kantin: false },
    ],
  };
}

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultProfilSekolah(): ProfilSekolah {
  const nowYear = new Date().getFullYear();
  const month = new Date().getMonth() + 1;
  const tahunPelajaran = month >= 7 ? `${nowYear}/${nowYear + 1}` : `${nowYear - 1}/${nowYear}`;
  const semester = month >= 7 ? 'Ganjil' : 'Genap';

  return {
    namaSekolah: 'UPTD SDN LOMBANG LAOK 1',
    npsn: '20530923',
    nss: '',
    bentukPendidikan: 'SD',
    statusSekolah: 'Negeri',
    akreditasi: 'B',
    kurikulum: 'Kurikulum Merdeka',
    tahunPelajaran,
    semester,
    skPendirian: '-',
    tanggalSkPendirian: '1975-07-01',
    skIzinOperasional: 'NOMOR 6 TAHUN 2018',
    tanggalSkIzinOperasional: '2018-07-01',
    statusKepemilikan: 'Pemerintah Daerah',
    kebutuhanKhususDilayani: '',
    waktuPenyelenggaraan: 'Siang/6 hari',
    bersediaMenerimaBos: 'Ya',
    sertifikasiIso: 'Belum Bersertifikat',
    mbs: 'Tidak',
    sumberListrik: 'PLN',
    dayaListrik: '450',
    aksesInternet: 'Alfanet',
    luasTanah: '',

    nomorRekening: '1451000370',
    namaBank: 'BPD JAWA TIMUR...',
    cabangBank: 'BPD JAWA TIMUR CABANG BANGKALAN...',
    rekeningAtasNama: 'UPTDSDNEGERILOMBANGLAOK1...',
    iuranTahunan: '0',
    iuranBulanan: '0',
    namaWajibPajak: 'DINAS PENDIDIKAN KABUPATEN BANGKALAN',
    npwp: '001176775644000',

    alamatJalan: 'Jl. Asem Manis',
    rt: '0',
    rw: '0',
    dusun: 'Lombang Laok',
    desaKelurahan: 'Lombang Laok',
    kecamatan: 'Blega',
    kabupatenKota: 'Kabupaten Bangkalan',
    provinsi: 'Jawa Timur',
    negara: 'Indonesia',
    kodePos: '69174',
    lintang: '-7,1348',
    bujur: '113,0318',

    telepon: '',
    fax: '',
    email: 'sdnlombanglaok1blega@gmail.com',
    website: '',

    sanitasi: createDefaultSanitasiSekolah(),

    instansiInduk: 'Pemerintah Kabupaten Bangkalan',
    dinasPendidikan: 'Dinas Pendidikan',
    kopNamaSekolah: '',
    kopAlamat: '',
    kopKontak: '',
    kopLogoKiriDataUrl: '',
    kopLogoKananDataUrl: '',
    namaKepalaSekolah: '',
    nipKepalaSekolah: '',
    pangkatKepalaSekolah: '',
    jabatanPenandatangan: 'Kepala Sekolah',
    kotaTandaTangan: 'Bangkalan',
    tanggalTandaTangan: todayIsoDate(),

    sumberData: 'Manual',
    profileSeedVersion: CURRENT_PROFILE_SEED_VERSION,
  };
}

function stripKabPrefix(val?: string | null): string {
  return (val || '')
    .trim()
    .replace(/^(?:kabupaten|kab\.?|kota)\s+/i, '')
    .trim();
}

export function resolveKabupatenTtd(profile?: Partial<ProfilSekolah> | null): string {
  if (!profile) return 'Bangkalan';
  const kabClean = stripKabPrefix(profile.kabupatenKota);
  const rawKota = (profile.kotaTandaTangan || '').trim();
  const desaClean = (profile.desaKelurahan || '').trim().toLowerCase();
  const rawLower = rawKota.toLowerCase();

  if (
    !rawKota ||
    rawKota === '-' ||
    rawLower === 'lombang laok' ||
    (desaClean && rawLower === desaClean)
  ) {
    return kabClean || 'Bangkalan';
  }

  return stripKabPrefix(rawKota) || kabClean || 'Bangkalan';
}

export function loadProfilSekolah(): ProfilSekolah {
  const fallback = createDefaultProfilSekolah();
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const merged: ProfilSekolah = {
      ...fallback,
      ...parsed,
      tanggalTandaTangan: parsed.tanggalTandaTangan || fallback.tanggalTandaTangan,
      sanitasi: {
        ...createDefaultSanitasiSekolah(),
        ...(parsed.sanitasi && typeof parsed.sanitasi === 'object' ? parsed.sanitasi : {}),
        kie:
          parsed.sanitasi && Array.isArray(parsed.sanitasi.kie) && parsed.sanitasi.kie.length > 0
            ? parsed.sanitasi.kie
            : createDefaultSanitasiSekolah().kie,
      },
    };
    const isLegacySeed = (Number(parsed.profileSeedVersion) || 0) < CURRENT_PROFILE_SEED_VERSION;
    if (merged.sumberData !== 'Dapodik') {
      if (merged.instansiInduk === 'Pemerintah Kabupaten Sumenep') {
        merged.instansiInduk = fallback.instansiInduk;
      }
      if (merged.kabupatenKota === 'Kabupaten Sumenep') {
        merged.kabupatenKota = fallback.kabupatenKota;
      }
      if (merged.alamatJalan === 'Jl. Raya Lombang Laok') {
        merged.alamatJalan = fallback.alamatJalan;
      }
      if (merged.email === 'admin@lombanglaok1.sch.id') {
        merged.email = fallback.email;
      }
      if (!merged.kodePos) {
        merged.kodePos = fallback.kodePos;
      }
      if (isLegacySeed) {
        if (!parsed.rt) merged.rt = fallback.rt;
        if (!parsed.rw) merged.rw = fallback.rw;
        if (!parsed.lintang) merged.lintang = fallback.lintang;
        if (!parsed.bujur) merged.bujur = fallback.bujur;
        if (!parsed.negara) merged.negara = fallback.negara;
        if (!parsed.skPendirian) merged.skPendirian = fallback.skPendirian;
        if (!parsed.tanggalSkPendirian) merged.tanggalSkPendirian = fallback.tanggalSkPendirian;
        if (!parsed.skIzinOperasional) merged.skIzinOperasional = fallback.skIzinOperasional;
        if (!parsed.tanggalSkIzinOperasional) {
          merged.tanggalSkIzinOperasional = fallback.tanggalSkIzinOperasional;
        }
        if (!parsed.statusKepemilikan) merged.statusKepemilikan = fallback.statusKepemilikan;
        if (parsed.waktuPenyelenggaraan === 'Pagi / 6 hari' || !parsed.waktuPenyelenggaraan) {
          merged.waktuPenyelenggaraan = fallback.waktuPenyelenggaraan;
        }
        if (!parsed.bersediaMenerimaBos) merged.bersediaMenerimaBos = fallback.bersediaMenerimaBos;
        if (!parsed.sertifikasiIso) merged.sertifikasiIso = fallback.sertifikasiIso;
        if (parsed.mbs === 'Ya' || !parsed.mbs) merged.mbs = fallback.mbs;
        if (!parsed.sumberListrik) merged.sumberListrik = fallback.sumberListrik;
        if (!parsed.dayaListrik) merged.dayaListrik = fallback.dayaListrik;
        if (parsed.aksesInternet === 'Tersedia' || !parsed.aksesInternet) {
          merged.aksesInternet = fallback.aksesInternet;
        }
        if (!parsed.nomorRekening) merged.nomorRekening = fallback.nomorRekening;
        if (!parsed.namaBank) merged.namaBank = fallback.namaBank;
        if (!parsed.cabangBank) merged.cabangBank = fallback.cabangBank;
        if (!parsed.rekeningAtasNama) merged.rekeningAtasNama = fallback.rekeningAtasNama;
        if (!parsed.iuranTahunan) merged.iuranTahunan = fallback.iuranTahunan;
        if (!parsed.iuranBulanan) merged.iuranBulanan = fallback.iuranBulanan;
        if (!parsed.namaWajibPajak) merged.namaWajibPajak = fallback.namaWajibPajak;
        if (!parsed.npwp) merged.npwp = fallback.npwp;
        merged.profileSeedVersion = CURRENT_PROFILE_SEED_VERSION;
      }
    }
    merged.kotaTandaTangan = resolveKabupatenTtd(merged);
    return merged;
  } catch {
    return fallback;
  }
}

export function saveProfilSekolah(profile: ProfilSekolah): ProfilSekolah {
  const cleaned: ProfilSekolah = {
    ...createDefaultProfilSekolah(),
    ...profile,
    namaSekolah: (profile.namaSekolah || '').trim(),
    npsn: (profile.npsn || '').replace(/\D/g, '').slice(0, 8),
    kotaTandaTangan: resolveKabupatenTtd(profile),
    updatedAt: new Date().toISOString(),
  };

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(cleaned));
    }
  } catch (err) {
    console.warn('Gagal menyimpan profil sekolah ke localStorage:', err);
  }

  return cleaned;
}

export function loadSavedRombel(): RombelRingkas[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(ROMBEL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RombelRingkas[]) : [];
  } catch {
    return [];
  }
}

export function saveRombelList(rombelList: RombelRingkas[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ROMBEL_STORAGE_KEY, JSON.stringify(rombelList));
    }
  } catch (err) {
    console.warn('Gagal menyimpan daftar rombel ke localStorage:', err);
  }
}

function asText(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function mergeDapodikSekolahIntoProfile(
  current: ProfilSekolah,
  dapodik: DapodikSekolah
): ProfilSekolah {
  const namaSekolah = asText(dapodik.nama) || current.namaSekolah;
  const kabupatenKota = asText(dapodik.kabupaten_kota) || current.kabupatenKota;
  const cleanKabName = kabupatenKota
    .replace(/^kab\.?\s+/i, '')
    .replace(/^kabupaten\s+/i, '')
    .replace(/^kota\s+/i, '')
    .trim();

  const instansiInduk = cleanKabName
    ? `Pemerintah ${/^kota\s+/i.test(kabupatenKota) ? 'Kota' : 'Kabupaten'} ${cleanKabName}`
    : current.instansiInduk;

  return {
    ...current,
    namaSekolah,
    npsn: asText(dapodik.npsn).replace(/\D/g, '').slice(0, 8) || current.npsn,
    nss: asText(dapodik.nss) || current.nss,
    bentukPendidikan:
      asText(dapodik.bentuk_pendidikan_id_str) ||
      asText(dapodik.bentuk_pendidikan_id) ||
      current.bentukPendidikan,
    statusSekolah:
      asText(dapodik.status_sekolah_str) ||
      (String(dapodik.status_sekolah) === '1'
        ? 'Negeri'
        : String(dapodik.status_sekolah) === '2'
        ? 'Swasta'
        : current.statusSekolah),
    alamatJalan: asText(dapodik.alamat_jalan) || current.alamatJalan,
    rt: asText(dapodik.rt) || current.rt,
    rw: asText(dapodik.rw) || current.rw,
    dusun: asText(dapodik.nama_dusun) || current.dusun,
    desaKelurahan: asText(dapodik.desa_kelurahan) || current.desaKelurahan,
    kecamatan: asText(dapodik.kecamatan) || current.kecamatan,
    kabupatenKota,
    provinsi: asText(dapodik.provinsi) || current.provinsi,
    kodePos: asText(dapodik.kode_pos) || current.kodePos,
    lintang: asText(dapodik.lintang) || current.lintang,
    bujur: asText(dapodik.bujur) || current.bujur,
    telepon: asText(dapodik.nomor_telepon) || current.telepon,
    fax: asText(dapodik.nomor_fax) || current.fax,
    email: asText(dapodik.email) || current.email,
    website: asText(dapodik.website) || current.website,
    akreditasi: asText(dapodik.akreditasi) || current.akreditasi,
    kurikulum: asText(dapodik.kurikulum) || current.kurikulum,
    skPendirian: asText(dapodik.sk_pendirian_sekolah) || current.skPendirian,
    tanggalSkPendirian: asText(dapodik.tanggal_sk_pendirian) || current.tanggalSkPendirian,
    skIzinOperasional: asText(dapodik.sk_izin_operasional) || current.skIzinOperasional,
    tanggalSkIzinOperasional:
      asText(dapodik.tanggal_sk_izin_operasional) || current.tanggalSkIzinOperasional,
    instansiInduk,
    kotaTandaTangan: cleanKabName || current.kotaTandaTangan,
    sumberData: 'Dapodik',
    updatedAt: new Date().toISOString(),
  };
}

export function mapDapodikRombelToRingkas(rombelList: DapodikRombel[]): RombelRingkas[] {
  const regularPool = rombelList.filter((r) => isRegularRombel(r));
  const sourceList = regularPool.length > 0 ? regularPool : rombelList;

  return [...sourceList]
    .map((r, idx) => ({
      id: asText(r.rombongan_belajar_id) || `rombel-${idx + 1}`,
      nama: asText(r.nama) || `Rombel ${idx + 1}`,
      tingkat: asText(r.tingkat_pendidikan_id_str || r.tingkat_pendidikan_id) || '-',
      waliKelas: asText(r.ptk_id_str) || '-',
      kurikulum: asText(r.kurikulum_id_str) || '-',
      ruang: asText(r.id_ruang_str) || '-',
      jumlahAnggota: Array.isArray(r.anggota_rombel) ? r.anggota_rombel.length : 0,
      sumber: 'Dapodik' as const,
    }))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true, sensitivity: 'base' }));
}

export function buildRombelSummaryFromSiswa(siswaList: Siswa[]): RombelRingkas[] {
  const counts = new Map<string, number>();
  for (const s of siswaList) {
    const rombelName = (s.rombelSaatIni || s.kelas || '').trim() || 'Belum Diatur';
    counts.set(rombelName, (counts.get(rombelName) || 0) + 1);
  }

  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' }))
    .map(([nama, jumlahAnggota]) => {
      const tingkatMatch = nama.match(/\d+/);
      return {
        id: `local-${nama.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        nama,
        tingkat: tingkatMatch ? `Kelas ${tingkatMatch[0]}` : '-',
        waliKelas: '-',
        kurikulum: '-',
        ruang: '-',
        jumlahAnggota,
        sumber: 'Master Siswa' as const,
      };
    });
}

export function detectKepalaSekolah(guruList: Guru[]): Guru | null {
  const active = guruList.filter((g) => (g.statusKeaktifan || 'Aktif') === 'Aktif');
  const pool = active.length > 0 ? active : guruList;

  const byJenis = pool.find((g) => /kepala\s*sekolah/i.test(g.jenisPtk || ''));
  if (byJenis) return byJenis;

  const byTugas = pool.find((g) => /kepala\s*sekolah|plt\.?\s*ks/i.test(g.tugasTambahan || ''));
  if (byTugas) return byTugas;

  return null;
}

export function resolveEffectiveKepalaSekolah(
  profile: ProfilSekolah,
  guruList: Guru[]
): {
  nama: string;
  nip: string;
  pangkat: string;
  jabatan: string;
  source: 'profile' | 'guru' | 'placeholder';
} {
  const detected = detectKepalaSekolah(guruList);
  const profileNama = (profile.namaKepalaSekolah || '').trim();
  const profileNip = (profile.nipKepalaSekolah || '').trim();
  const profilePangkat = (profile.pangkatKepalaSekolah || '').trim();
  const jabatan = (profile.jabatanPenandatangan || 'Kepala Sekolah').trim();

  if (profileNama) {
    return {
      nama: profileNama,
      nip: profileNip || (detected?.nip && detected.nip !== '-' ? detected.nip : '-'),
      pangkat: profilePangkat || detected?.pangkatGolongan || detected?.golongan || '',
      jabatan,
      source: 'profile',
    };
  }

  if (detected) {
    return {
      nama: formatNamaGuru(detected) || detected.nama,
      nip: detected.nip && detected.nip !== '-' ? detected.nip : '-',
      pangkat: detected.pangkatGolongan || (detected.golongan && detected.golongan !== '-' ? detected.golongan : ''),
      jabatan,
      source: 'guru',
    };
  }

  return {
    nama: '........................................',
    nip: '........................................',
    pangkat: '',
    jabatan,
    source: 'placeholder',
  };
}

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatTanggalIndonesia(dateStr?: string): string {
  if (!dateStr) {
    const now = new Date();
    return `${now.getDate()} ${BULAN_ID[now.getMonth()]} ${now.getFullYear()}`;
  }

  const trimmed = dateStr.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const monthIdx = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${day} ${BULAN_ID[monthIdx]} ${year}`;
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getDate()} ${BULAN_ID[parsed.getMonth()]} ${parsed.getFullYear()}`;
  }

  return trimmed;
}

export function formatFullAddress(profile: ProfilSekolah): string {
  const parts: string[] = [];
  if (profile.alamatJalan) parts.push(profile.alamatJalan);
  if (profile.rt || profile.rw) {
    parts.push(`RT ${profile.rt || '-'} / RW ${profile.rw || '-'}`);
  }
  if (profile.dusun && profile.dusun.toLowerCase() !== profile.desaKelurahan.toLowerCase()) {
    parts.push(`Dsn. ${profile.dusun}`);
  }
  if (profile.desaKelurahan) parts.push(`Desa ${profile.desaKelurahan}`);
  if (profile.kecamatan) parts.push(`Kec. ${profile.kecamatan}`);
  if (profile.kabupatenKota) parts.push(profile.kabupatenKota);
  if (profile.provinsi) parts.push(profile.provinsi);
  if (profile.kodePos) parts.push(profile.kodePos);
  return parts.join(', ');
}

export function formatKopAddress(profile: ProfilSekolah): string {
  const parts: string[] = [];
  if (profile.alamatJalan) parts.push(profile.alamatJalan.trim());
  if (profile.desaKelurahan) {
    const desa = profile.desaKelurahan.trim();
    parts.push(/^desa\s+/i.test(desa) || /^kel\.?\s+/i.test(desa) ? desa : `Desa ${desa}`);
  }
  if (profile.kecamatan) {
    const kec = profile.kecamatan.trim();
    parts.push(/^kec\.?\s+/i.test(kec) ? kec : `Kec. ${kec}`);
  }
  if (profile.kabupatenKota) {
    const kab = profile.kabupatenKota.trim();
    if (/^kabupaten\s+/i.test(kab)) {
      parts.push(`Kab. ${kab.replace(/^kabupaten\s+/i, '').trim()}`);
    } else if (/^kab\.?\s+/i.test(kab)) {
      parts.push(`Kab. ${kab.replace(/^kab\.?\s+/i, '').trim()}`);
    } else {
      parts.push(kab);
    }
  }
  if (profile.kodePos) parts.push(profile.kodePos.trim());
  return parts.join(' ');
}

export function resolveKopLines(profile: ProfilSekolah): {
  instansiInduk: string;
  dinasPendidikan: string;
  namaSekolahKop: string;
  alamatKop: string;
  kontakKop: string;
  logoKiriDataUrl: string;
  logoKananDataUrl: string;
} {
  const defaultAlamat = [
    formatKopAddress(profile) || formatFullAddress(profile) || '-',
    profile.telepon ? `Telp. ${profile.telepon}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const defaultKontak = profile.email ? `Pos-el : ${profile.email}` : '';

  return {
    instansiInduk: (profile.instansiInduk || 'PEMERINTAH KABUPATEN BANGKALAN').trim(),
    dinasPendidikan: (profile.dinasPendidikan || 'DINAS PENDIDIKAN').trim(),
    namaSekolahKop: (profile.kopNamaSekolah || profile.namaSekolah || 'UPTD SDN LOMBANG LAOK 1').trim(),
    alamatKop: (profile.kopAlamat || defaultAlamat).trim(),
    kontakKop: (profile.kopKontak !== undefined && profile.kopKontak.trim() !== ''
      ? profile.kopKontak
      : defaultKontak
    ).trim(),
    logoKiriDataUrl: (profile.kopLogoKiriDataUrl || '').trim(),
    logoKananDataUrl: (profile.kopLogoKananDataUrl || '').trim(),
  };
}

export function validateProfilSekolah(profile: ProfilSekolah): string | null {
  if (!profile.namaSekolah.trim()) {
    return 'Nama sekolah wajib diisi.';
  }
  if (profile.npsn && !/^\d{8}$/.test(profile.npsn.trim())) {
    return 'NPSN harus terdiri dari tepat 8 digit angka.';
  }
  if (profile.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) {
    return 'Format alamat email sekolah tidak valid.';
  }
  return null;
}
