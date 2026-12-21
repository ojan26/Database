import { RombelRingkas, Siswa } from '../types';

export interface RombelRowView extends RombelRingkas {
  siswaCountLive: number;
  siswaL: number;
  siswaP: number;
  totalDisplay: number;
  isEditable: boolean;
}

export interface RombelTotals {
  totalRombel: number;
  totalSiswa: number;
  totalL: number;
  totalP: number;
  rataRataPerRombel: number;
  withWaliKelas: number;
}

export interface RombelFormInput {
  id?: string;
  nama: string;
  tingkat: string;
  waliKelas: string;
  kurikulum: string;
  ruang: string;
}

export function normalizeRombelName(raw?: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function getStudentRombelLabel(siswa: Siswa): string {
  const raw = (siswa.rombelSaatIni || siswa.kelas || '').trim();
  return raw ? raw.replace(/\s+/g, ' ') : 'Belum Diatur';
}

export function inferTingkatFromName(nama: string): string {
  const match = String(nama || '').match(/\d+/);
  return match ? `Kelas ${match[0]}` : '-';
}

export function matchStudentsToRombel(rombelName: string, siswaList: Siswa[]): Siswa[] {
  const target = normalizeRombelName(rombelName);
  if (!target) return [];
  return siswaList
    .filter((s) => normalizeRombelName(getStudentRombelLabel(s)) === target)
    .sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' }));
}

export function buildMergedRombelRows(
  savedRombel: RombelRingkas[],
  siswaList: Siswa[]
): RombelRowView[] {
  const groupedStudents = new Map<string, { label: string; L: number; P: number; total: number }>();

  for (const s of siswaList) {
    const label = getStudentRombelLabel(s);
    const key = normalizeRombelName(label);
    const entry = groupedStudents.get(key) || { label, L: 0, P: 0, total: 0 };
    entry.total += 1;
    if (s.jenisKelamin === 'L') entry.L += 1;
    else if (s.jenisKelamin === 'P') entry.P += 1;
    groupedStudents.set(key, entry);
  }

  const seenKeys = new Set<string>();
  const rows: RombelRowView[] = [];

  for (const r of savedRombel) {
    const cleanName = (r.nama || '').trim().replace(/\s+/g, ' ');
    if (!cleanName) continue;
    const key = normalizeRombelName(cleanName);
    seenKeys.add(key);

    const live = groupedStudents.get(key);
    const siswaCountLive = live ? live.total : 0;
    const totalDisplay = siswaCountLive > 0 ? siswaCountLive : Math.max(0, Number(r.jumlahAnggota) || 0);

    rows.push({
      ...r,
      nama: cleanName,
      tingkat: (r.tingkat || '').trim() || inferTingkatFromName(cleanName),
      waliKelas: (r.waliKelas || '').trim() || '-',
      kurikulum: (r.kurikulum || '').trim() || '-',
      ruang: (r.ruang || '').trim() || '-',
      siswaCountLive,
      siswaL: live ? live.L : 0,
      siswaP: live ? live.P : 0,
      totalDisplay,
      isEditable: true,
    });
  }

  for (const [key, live] of groupedStudents.entries()) {
    if (seenKeys.has(key)) continue;
    rows.push({
      id: `live-${key.replace(/[^a-z0-9]+/g, '-') || 'unknown'}`,
      nama: live.label,
      tingkat: live.label === 'Belum Diatur' ? '-' : inferTingkatFromName(live.label),
      waliKelas: '-',
      kurikulum: '-',
      ruang: '-',
      jumlahAnggota: live.total,
      sumber: 'Master Siswa',
      siswaCountLive: live.total,
      siswaL: live.L,
      siswaP: live.P,
      totalDisplay: live.total,
      isEditable: true,
    });
  }

  return rows.sort((a, b) => {
    if (a.nama === 'Belum Diatur') return 1;
    if (b.nama === 'Belum Diatur') return -1;
    return a.nama.localeCompare(b.nama, 'id', { numeric: true, sensitivity: 'base' });
  });
}

export function extractUniqueTingkat(rows: RombelRowView[]): string[] {
  const unique = new Set<string>();
  for (const row of rows) {
    const t = (row.tingkat || '').trim();
    if (t && t !== '-') unique.add(t);
  }
  return Array.from(unique).sort((a, b) =>
    a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' })
  );
}

export function filterRombelRows(
  rows: RombelRowView[],
  query: string,
  tingkatFilter: string
): RombelRowView[] {
  const q = query.trim().toLowerCase();
  const tf = tingkatFilter.trim();

  return rows.filter((row) => {
    if (tf && tf !== 'ALL' && row.tingkat !== tf) return false;
    if (!q) return true;
    const haystack = [row.nama, row.tingkat, row.waliKelas, row.kurikulum, row.ruang, row.sumber]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function getEffectiveRombelTotals(rows: RombelRowView[]): RombelTotals {
  const totalRombel = rows.length;
  let totalSiswa = 0;
  let totalL = 0;
  let totalP = 0;
  let withWaliKelas = 0;

  for (const r of rows) {
    totalSiswa += r.totalDisplay;
    totalL += r.siswaL;
    totalP += r.siswaP;
    if (r.waliKelas && r.waliKelas.trim() !== '' && r.waliKelas.trim() !== '-') {
      withWaliKelas += 1;
    }
  }

  return {
    totalRombel,
    totalSiswa,
    totalL,
    totalP,
    rataRataPerRombel: totalRombel > 0 ? Math.round((totalSiswa / totalRombel) * 10) / 10 : 0,
    withWaliKelas,
  };
}

export function validateRombelForm(
  input: RombelFormInput,
  existing: RombelRingkas[]
): string | null {
  const cleanName = input.nama.trim();
  if (!cleanName) {
    return 'Nama rombongan belajar wajib diisi.';
  }
  const targetKey = normalizeRombelName(cleanName);
  const duplicate = existing.find(
    (r) => r.id !== input.id && normalizeRombelName(r.nama) === targetKey
  );
  if (duplicate) {
    return `Rombel "${cleanName}" sudah ada dalam daftar.`;
  }
  return null;
}

export function upsertRombelItem(
  existing: RombelRingkas[],
  input: RombelFormInput,
  siswaCountLive: number
): RombelRingkas[] {
  const cleanName = input.nama.trim().replace(/\s+/g, ' ');
  const existingIdx = input.id ? existing.findIndex((r) => r.id === input.id) : -1;

  const record: RombelRingkas = {
    id:
      existingIdx >= 0
        ? existing[existingIdx].id
        : `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    nama: cleanName,
    tingkat: input.tingkat.trim() || inferTingkatFromName(cleanName),
    waliKelas: input.waliKelas.trim() || '-',
    kurikulum: input.kurikulum.trim() || 'Kurikulum Merdeka',
    ruang: input.ruang.trim() || '-',
    jumlahAnggota:
      existingIdx >= 0 ? Math.max(siswaCountLive, existing[existingIdx].jumlahAnggota || 0) : siswaCountLive,
    sumber: existingIdx >= 0 ? existing[existingIdx].sumber : 'Manual',
  };

  const next = [...existing];
  if (existingIdx >= 0) {
    next[existingIdx] = record;
  } else {
    next.push(record);
  }

  return next.sort((a, b) =>
    a.nama.localeCompare(b.nama, 'id', { numeric: true, sensitivity: 'base' })
  );
}
