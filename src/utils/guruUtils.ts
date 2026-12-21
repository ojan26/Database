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
