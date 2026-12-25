import type { ProfilSekolah, Siswa } from '../types';

const ROMAN_CLASS_MAP: Record<string, { roman: string; word: string }> = {
  '1': { roman: 'I', word: 'Satu' },
  '2': { roman: 'II', word: 'Dua' },
  '3': { roman: 'III', word: 'Tiga' },
  '4': { roman: 'IV', word: 'Empat' },
  '5': { roman: 'V', word: 'Lima' },
  '6': { roman: 'VI', word: 'Enam' },
  '7': { roman: 'VII', word: 'Tujuh' },
  '8': { roman: 'VIII', word: 'Delapan' },
  '9': { roman: 'IX', word: 'Sembilan' },
  '10': { roman: 'X', word: 'Sepuluh' },
  '11': { roman: 'XI', word: 'Sebelas' },
  '12': { roman: 'XII', word: 'Dua Belas' },
};

function cleanValue(val?: string | null): string {
  const trimmed = (val || '').trim();
  if (!trimmed || trimmed === '-') return '';
  return trimmed;
}

/**
 * Mengubah label kelas menjadi format surat resmi, misal "Kelas 2" -> "II (Dua)".
 */
export function formatKelasRomawi(kelas?: string | null): string {
  const raw = cleanValue(kelas);
  if (!raw) return '-';

  const match = raw.match(/^(?:kelas\s*)?(\d{1,2})(.*)$/i);
  if (match) {
    const num = match[1];
    const suffix = match[2].trim();
    const mapped = ROMAN_CLASS_MAP[num];
    if (mapped) {
      return suffix
        ? `${mapped.roman} (${mapped.word}) ${suffix}`
        : `${mapped.roman} (${mapped.word})`;
    }
  }

  return raw;
}

/**
 * Memformat NIP 18 digit menjadi format resmi surat kedinasan: "19800821 201407 1 002".
 */
export function formatNipSpaced(nip?: string | null): string {
  const raw = cleanValue(nip);
  if (!raw) return '-';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 18) {
    return `${digits.slice(0, 8)} ${digits.slice(8, 14)} ${digits.slice(14, 15)} ${digits.slice(15, 18)}`;
  }
  return raw;
}

/**
 * Memformat tanggal YYYY-MM-DD ke DD/MM/YYYY sesuai format PDF contoh.
 */
export function formatTanggalSlash(dateStr?: string | null): string {
  const raw = cleanValue(dateStr);
  if (!raw) return '-';

  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }

  const slashMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slashMatch) {
    return `${slashMatch[1].padStart(2, '0')}/${slashMatch[2].padStart(2, '0')}/${slashMatch[3]}`;
  }

  return raw;
}

export function formatJenisKelaminLabel(jk?: string | null): string {
  const raw = (jk || '').trim().toUpperCase();
  if (raw === 'P' || raw.startsWith('PEREMPUAN')) return 'Perempuan';
  if (raw === 'L' || raw.startsWith('LAKI')) return 'Laki-laki';
  return '-';
}

export function formatNisNisn(siswa?: Pick<Siswa, 'nis' | 'nipd' | 'nisn'> | null): string {
  if (!siswa) return '-';
  const nis = cleanValue(siswa.nipd) || cleanValue(siswa.nis);
  const nisn = cleanValue(siswa.nisn);

  if (nis && nisn && nis !== nisn) return `${nis} / ${nisn}`;
  if (nisn) return nisn;
  if (nis) return nis;
  return '-';
}

export function formatAlamatSiswa(siswa?: Partial<Siswa> | null): string {
  if (!siswa) return '';
  const parts: string[] = [];
  const alamat = cleanValue(siswa.alamat);
  const dusun = cleanValue(siswa.dusun);
  const desa = cleanValue(siswa.kelurahan);
  const kec = cleanValue(siswa.kecamatan);

  if (alamat) parts.push(alamat);
  if (dusun && (!alamat || !alamat.toLowerCase().includes(dusun.toLowerCase()))) {
    parts.push(dusun);
  }
  if (desa && !parts.some((p) => p.toLowerCase().includes(desa.toLowerCase()))) {
    parts.push(desa);
  }
  if (kec && !parts.some((p) => p.toLowerCase().includes(kec.toLowerCase()))) {
    parts.push(/^kec\.?\s+/i.test(kec) ? kec : `Kec. ${kec}`);
  }
  return parts.join(' ');
}

export function extractParentInfoFromSiswa(siswa?: Partial<Siswa> | null): {
  nama: string;
  pekerjaan: string;
  alamat: string;
} {
  if (!siswa) {
    return { nama: '', pekerjaan: '', alamat: '' };
  }

  const namaAyah = cleanValue(siswa.namaAyah);
  const namaIbu = cleanValue(siswa.namaIbu);
  const namaWali = cleanValue(siswa.namaWali) || cleanValue(siswa.wali);

  const nama = namaAyah || namaIbu || namaWali || '';
  let pekerjaan = '';
  if (namaAyah) {
    pekerjaan = cleanValue(siswa.pekerjaanAyah) || cleanValue(siswa.pekerjaanIbu) || cleanValue(siswa.pekerjaanWali);
  } else if (namaIbu) {
    pekerjaan = cleanValue(siswa.pekerjaanIbu) || cleanValue(siswa.pekerjaanWali);
  } else {
    pekerjaan = cleanValue(siswa.pekerjaanWali);
  }

  return {
    nama,
    pekerjaan,
    alamat: formatAlamatSiswa(siswa),
  };
}

export function formatDefaultNomorSurat(
  sequence: number,
  dateStr?: string
): string {
  const safeSeq = Number.isFinite(sequence) && sequence > 0 ? Math.floor(sequence) : 1;
  const yearMatch = (dateStr || '').match(/^(\d{4})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  return `400.3.5.8/${String(safeSeq).padStart(2, '0')}/433.101.20.482/${year}`;
}

export function stripRegionPrefix(val?: string | null): string {
  const raw = cleanValue(val);
  if (!raw) return '';
  return raw
    .replace(/^(?:kecamatan|kec\.?)\s+/i, '')
    .replace(/^(?:kabupaten|kab\.?)\s+/i, '')
    .replace(/^(?:provinsi|propinsi|prov\.?)\s+/i, '')
    .replace(/^(?:desa|kelurahan|kel\.?)\s+/i, '')
    .trim();
}

export function resolveKotaTtd(profile?: Partial<ProfilSekolah> | null): string {
  if (!profile) return 'Bangkalan';
  const kabClean = stripRegionPrefix(profile.kabupatenKota);
  const desaClean = stripRegionPrefix(profile.desaKelurahan).toLowerCase();
  const kotaClean = stripRegionPrefix(profile.kotaTandaTangan);
  const kotaLower = kotaClean.toLowerCase();

  if (kotaClean && kotaLower !== 'lombang laok' && (!desaClean || kotaLower !== desaClean)) {
    return kotaClean;
  }
  if (kabClean) return kabClean;
  return 'Bangkalan';
}

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/**
 * Mengembalikan nama hari Bahasa Indonesia dari tanggal ISO YYYY-MM-DD tanpa bergeser zona waktu.
 */
export function formatHariIndonesia(dateStr?: string | null): string {
  const raw = cleanValue(dateStr);
  if (!raw) return '-';

  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const monthIdx = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const dt = new Date(year, monthIdx, day);
    if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === year && dt.getMonth() === monthIdx && dt.getDate() === day) {
      return HARI_ID[dt.getDay()];
    }
  }

  const slashMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const monthIdx = Number(slashMatch[2]) - 1;
    const year = Number(slashMatch[3]);
    const dt = new Date(year, monthIdx, day);
    if (!Number.isNaN(dt.getTime()) && dt.getFullYear() === year && dt.getMonth() === monthIdx && dt.getDate() === day) {
      return HARI_ID[dt.getDay()];
    }
  }

  return '-';
}

/**
 * Memformat tanggal YYYY-MM-DD menjadi "07 / 11 / 2026" sesuai contoh PDF Surat Pernyataan.
 */
export function formatTanggalSlashSpaced(dateStr?: string | null): string {
  const compact = formatTanggalSlash(dateStr);
  if (compact === '-') return '-';
  const parts = compact.split('/');
  if (parts.length !== 3) return compact;
  return `${parts[0].trim()} / ${parts[1].trim()} / ${parts[2].trim()}`;
}

/**
 * Mengembalikan digit NIP tanpa spasi (misal "198310112021212003") sesuai contoh PDF.
 */
export function stripNonDigitsNip(nip?: string | null): string {
  const raw = cleanValue(nip);
  if (!raw) return '-';
  const digits = raw.replace(/\D/g, '');
  return digits || raw;
}

const ACRONYM_WORDS = new Set([
  'UPTD',
  'SDN',
  'SDI',
  'SD',
  'SMPN',
  'SMP',
  'SMAN',
  'SMA',
  'SMKN',
  'SMK',
  'MI',
  'MIN',
  'MTS',
  'MTSN',
  'MA',
  'MAN',
  'TK',
  'TKN',
  'PAUD',
  'SLB',
]);

/**
 * Merapikan kapitalisasi nama sekolah untuk baris Unit Kerja, misal "UPTD SDN LOMBANG LAOK 1" -> "UPTD SDN Lombang Laok 1".
 */
export function formatUnitKerjaLabel(namaSekolah?: string | null): string {
  const raw = cleanValue(namaSekolah);
  if (!raw) return 'UPTD SDN Lombang Laok 1';
  return raw
    .split(/\s+/)
    .map((word) => {
      const upper = word.toUpperCase();
      if (ACRONYM_WORDS.has(upper) || /^\d+$/.test(word)) return upper;
      return upper.charAt(0) + upper.slice(1).toLowerCase();
    })
    .join(' ');
}

export function resolveGuruJabatanDefault(guru?: { jenisPtk?: string | null; tugasTambahan?: string | null } | null): string {
  if (!guru) return 'Guru Kelas';
  const jenis = cleanValue(guru.jenisPtk);
  if (jenis) return jenis;
  const tugas = cleanValue(guru.tugasTambahan);
  if (tugas) return tugas;
  return 'Guru Kelas';
}

export function resolveGuruPangkatDefault(guru?: { pangkatGolongan?: string | null; golongan?: string | null } | null): string {
  if (!guru) return '';
  return cleanValue(guru.pangkatGolongan) || cleanValue(guru.golongan) || '';
}

