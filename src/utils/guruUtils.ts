import type { Guru } from '../types';

export function getCleanGelar(value?: string | null): string {
  const trimmed = (value || '').trim();
  if (!trimmed || trimmed === '-') return '';
  return trimmed;
}

/**
 * Menggabungkan gelar depan, nama dasar guru, dan gelar belakang
 * tanpa menggandakan gelar jika sudah tertulis di dalam field `nama`.
 */
export function formatNamaGuru(
  guru?: Pick<Guru, 'nama' | 'gelarDepan' | 'gelarBelakang'> | null
): string {
  if (!guru) return '';

  const baseName = (guru.nama || '').trim();
  const depan = getCleanGelar(guru.gelarDepan);
  const belakangRaw = getCleanGelar(guru.gelarBelakang);
  const belakang = belakangRaw.replace(/^[,\s]+/, '').trim();

  if (!baseName) {
    return [depan, belakang].filter(Boolean).join(' ').trim();
  }

  let result = baseName;

  if (depan) {
    const normalizedBase = result.toLowerCase();
    const normalizedDepan = depan.toLowerCase();
    const alreadyPrefixed =
      normalizedBase === normalizedDepan ||
      normalizedBase.startsWith(`${normalizedDepan} `);
    if (!alreadyPrefixed) {
      result = `${depan} ${result}`;
    }
  }

  if (belakang) {
    const normalizedResult = result.toLowerCase().replace(/[,\s]+$/, '');
    const normalizedBelakang = belakang.toLowerCase();
    const alreadySuffixed =
      normalizedResult.endsWith(`, ${normalizedBelakang}`) ||
      normalizedResult.endsWith(`,${normalizedBelakang}`) ||
      normalizedResult.endsWith(` ${normalizedBelakang}`);
    if (!alreadySuffixed) {
      result = `${result.replace(/[,\s]+$/, '')}, ${belakang}`;
    }
  }

  return result;
}

const TRAILING_ACADEMIC_TITLES_PATTERN =
  /(?:,?\s*(?:s\.?\s*pd\.?(?:\s*i|\s*sd|\s*aud)?|m\.?\s*pd\.?(?:\s*i)?|s\.?\s*ag|m\.?\s*ag|s\.?\s*si|m\.?\s*si|s\.?\s*e|m\.?\s*m|s\.?\s*h|s\.?\s*kom|m\.?\s*kom|s\.?\s*sos|s\.?\s*psi|s\.?\s*kep|s\.?\s*ked|a\.?\s*ma\.?(?:\s*pd)?|a\.?\s*md|d\.?\s*iii|d\.?\s*iv|gr\.?|ph\.?\s*d))+\.?$/i;

const LEADING_HONORIFIC_PATTERN = /^(?:prof|dr|drs|dra|ir|kh|ust|ustadz|h|hj)\.?\s+/i;

/**
 * Menormalkan pengenal numerik/pegawai guru (NIP, NUPTK, NIK) untuk pencocokan akurat.
 * Mengembalikan string kosong jika kosong, '-', atau hanya nol.
 */
export function normalizeGuruIdentifier(value?: string | null): string {
  const raw = String(value || '').trim();
  if (!raw || raw === '-') return '';
  const compact = raw.replace(/[\s.\-_/]+/g, '').toLowerCase();
  if (!compact || /^0+$/.test(compact)) return '';
  return compact;
}

/**
 * Mengambil nama dasar guru tanpa gelar depan/belakang dan tanda baca
 * agar pencocokan tetap akurat meski penulisan gelar antara Dapodik dan master berbeda.
 */
export function normalizeGuruBaseName(
  guruOrName?: Pick<Guru, 'nama' | 'gelarDepan' | 'gelarBelakang'> | string | null
): string {
  if (!guruOrName) return '';

  let rawName = '';
  let depan = '';
  let belakang = '';

  if (typeof guruOrName === 'string') {
    rawName = guruOrName;
  } else {
    rawName = guruOrName.nama || '';
    depan = getCleanGelar(guruOrName.gelarDepan);
    belakang = getCleanGelar(guruOrName.gelarBelakang);
  }

  let cleaned = rawName.trim();
  if (!cleaned) return '';

  if (depan) {
    const depanEscaped = depan.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(`^${depanEscaped}\\s+`, 'i'), '').trim();
  }

  if (belakang) {
    const belakangClean = belakang.replace(/^[,\s]+/, '').trim();
    if (belakangClean) {
      const belakangEscaped = belakangClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      cleaned = cleaned.replace(new RegExp(`[,\\s]+${belakangEscaped}$`, 'i'), '').trim();
    }
  }

  // Strip comma-separated trailing degrees (e.g. "Ahmad Fauzan, S.Pd.I")
  cleaned = cleaned.replace(/\s*,\s*.*$/, '').trim();

  // Strip repeated leading honorifics & trailing degree tokens without commas
  for (let i = 0; i < 4; i++) {
    const next = cleaned.replace(LEADING_HONORIFIC_PATTERN, '').trim();
    if (next === cleaned) break;
    cleaned = next;
  }
  for (let i = 0; i < 4; i++) {
    const next = cleaned.replace(TRAILING_ACADEMIC_TITLES_PATTERN, '').trim();
    if (next === cleaned) break;
    cleaned = next;
  }

  return cleaned
    .toLowerCase()
    .replace(/[.,'"`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Mencari indeks guru yang cocok pada daftar master menggunakan urutan prioritas:
 * 1. NIP valid
 * 2. NUPTK valid
 * 3. NIK valid
 * 4. Nama lengkap terformat atau nama dasar (tanpa gelar)
 */
export function findMatchingGuruIndex(existingList: Guru[], incoming: Guru): number {
  const inNip = normalizeGuruIdentifier(incoming.nip);
  if (inNip) {
    const idx = existingList.findIndex((g) => normalizeGuruIdentifier(g.nip) === inNip);
    if (idx !== -1) return idx;
  }

  const inNuptk = normalizeGuruIdentifier(incoming.nuptk);
  if (inNuptk) {
    const idx = existingList.findIndex((g) => normalizeGuruIdentifier(g.nuptk) === inNuptk);
    if (idx !== -1) return idx;
  }

  const inNik = normalizeGuruIdentifier(incoming.nik);
  if (inNik) {
    const idx = existingList.findIndex((g) => normalizeGuruIdentifier(g.nik) === inNik);
    if (idx !== -1) return idx;
  }

  const inFormatted = formatNamaGuru(incoming).toLowerCase().replace(/\s+/g, ' ').trim();
  const inRaw = (incoming.nama || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const inBase = normalizeGuruBaseName(incoming);

  return existingList.findIndex((g) => {
    const exRaw = (g.nama || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const exFormatted = formatNamaGuru(g).toLowerCase().replace(/\s+/g, ' ').trim();
    if (inRaw && exRaw && exRaw === inRaw) return true;
    if (inFormatted && exFormatted && exFormatted === inFormatted) return true;

    const exBase = normalizeGuruBaseName(g);
    if (inBase && exBase && exBase === inBase) {
      // Ensure we don't accidentally collapse a different person who shares an empty/short token
      if (inBase.length >= 3) return true;
    }
    return false;
  });
}

