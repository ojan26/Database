import { Guru, ProfilSekolah, RombelRingkas, Siswa } from '../types';
import { DapodikRombel, DapodikSekolah } from '../lib/dapodik';

const PROFILE_STORAGE_KEY = 'edumaster_profil_sekolah';
const ROMBEL_STORAGE_KEY = 'edumaster_dapodik_rombel';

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
    skPendirian: '',
    tanggalSkPendirian: '',
    skIzinOperasional: '',
    tanggalSkIzinOperasional: '',
    waktuPenyelenggaraan: 'Pagi / 6 hari',
    mbs: 'Ya',
    sumberListrik: 'PLN',
    aksesInternet: 'Tersedia',
    luasTanah: '',

    alamatJalan: 'Jl. Raya Lombang Laok',
    rt: '',
    rw: '',
    dusun: 'Lombang Laok',
    desaKelurahan: 'Lombang Laok',
    kecamatan: 'Blega',
    kabupatenKota: 'Kabupaten Sumenep',
    provinsi: 'Jawa Timur',
    kodePos: '',
    lintang: '',
    bujur: '',

    telepon: '',
    fax: '',
    email: 'admin@lombanglaok1.sch.id',
    website: '',

    instansiInduk: 'Pemerintah Kabupaten Sumenep',
    dinasPendidikan: 'Dinas Pendidikan',
    namaKepalaSekolah: '',
    nipKepalaSekolah: '',
    pangkatKepalaSekolah: '',
    jabatanPenandatangan: 'Kepala Sekolah',
    kotaTandaTangan: 'Lombang Laok',
    tanggalTandaTangan: todayIsoDate(),

    sumberData: 'Manual',
  };
}

export function loadProfilSekolah(): ProfilSekolah {
  const fallback = createDefaultProfilSekolah();
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      ...fallback,
      ...parsed,
      tanggalTandaTangan: parsed.tanggalTandaTangan || fallback.tanggalTandaTangan,
    };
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
  return [...rombelList]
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
      nama: detected.nama,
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
