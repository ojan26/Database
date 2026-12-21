import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMergedRombelRows,
  extractUniqueTingkat,
  filterRombelRows,
  getEffectiveRombelTotals,
  matchStudentsToRombel,
  upsertRombelItem,
  validateRombelForm,
} from './rombelUtils';
import type { RombelRingkas, Siswa } from '../types';

const sampleSiswa: Siswa[] = [
  {
    nama: 'Budi Santoso',
    nis: '101',
    nisn: '001001',
    jenisKelamin: 'L',
    tempatLahir: 'Bangkalan',
    tanggalLahir: '2016-01-01',
    alamat: '-',
    wali: '-',
    kelas: 'Kelas 1',
    rombelSaatIni: 'Kelas 1',
  },
  {
    nama: 'Aisyah Putri',
    nis: '102',
    nisn: '001002',
    jenisKelamin: 'P',
    tempatLahir: 'Bangkalan',
    tanggalLahir: '2016-02-01',
    alamat: '-',
    wali: '-',
    kelas: 'Kelas 1',
    rombelSaatIni: 'Kelas 1',
  },
  {
    nama: 'Citra Dewi',
    nis: '103',
    nisn: '001003',
    jenisKelamin: 'P',
    tempatLahir: 'Bangkalan',
    tanggalLahir: '2015-05-01',
    alamat: '-',
    wali: '-',
    kelas: 'Kelas 2',
  },
];

const sampleSaved: RombelRingkas[] = [
  {
    id: 'r1',
    nama: 'Kelas 1',
    tingkat: 'Kelas 1',
    waliKelas: 'Siti Aminah, S.Pd',
    kurikulum: 'Kurikulum Merdeka',
    ruang: 'R. 1A',
    jumlahAnggota: 2,
    sumber: 'Dapodik',
  },
];

test('buildMergedRombelRows merges saved rombel with live student counts and keeps natural order', () => {
  const rows = buildMergedRombelRows(sampleSaved, sampleSiswa);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].nama, 'Kelas 1');
  assert.equal(rows[0].waliKelas, 'Siti Aminah, S.Pd');
  assert.equal(rows[0].siswaL, 1);
  assert.equal(rows[0].siswaP, 1);
  assert.equal(rows[0].totalDisplay, 2);
  assert.equal(rows[1].nama, 'Kelas 2');
  assert.equal(rows[1].sumber, 'Master Siswa');
  assert.equal(rows[1].totalDisplay, 1);
});

test('matchStudentsToRombel returns sorted students matching rombel name case-insensitively', () => {
  const students = matchStudentsToRombel('kelas 1', sampleSiswa);
  assert.deepEqual(
    students.map((s) => s.nama),
    ['Aisyah Putri', 'Budi Santoso']
  );
});

test('filterRombelRows and extractUniqueTingkat filter by query and grade level', () => {
  const rows = buildMergedRombelRows(sampleSaved, sampleSiswa);
  assert.deepEqual(extractUniqueTingkat(rows), ['Kelas 1', 'Kelas 2']);
  assert.equal(filterRombelRows(rows, 'siti', 'ALL').length, 1);
  assert.equal(filterRombelRows(rows, '', 'Kelas 2').length, 1);
  assert.equal(filterRombelRows(rows, 'tidakada', 'ALL').length, 0);
});

test('getEffectiveRombelTotals computes counts, gender split, and average correctly', () => {
  const rows = buildMergedRombelRows(sampleSaved, sampleSiswa);
  const totals = getEffectiveRombelTotals(rows);
  assert.equal(totals.totalRombel, 2);
  assert.equal(totals.totalSiswa, 3);
  assert.equal(totals.totalL, 1);
  assert.equal(totals.totalP, 2);
  assert.equal(totals.withWaliKelas, 1);
  assert.equal(totals.rataRataPerRombel, 1.5);
});

test('validateRombelForm and upsertRombelItem enforce unique names and support edit', () => {
  assert.ok(validateRombelForm({ nama: '  ', tingkat: '', waliKelas: '', kurikulum: '', ruang: '' }, sampleSaved));
  assert.ok(validateRombelForm({ nama: 'kelas 1', tingkat: '', waliKelas: '', kurikulum: '', ruang: '' }, sampleSaved));
  assert.equal(
    validateRombelForm({ id: 'r1', nama: 'Kelas 1', tingkat: '', waliKelas: '', kurikulum: '', ruang: '' }, sampleSaved),
    null
  );

  const added = upsertRombelItem(
    sampleSaved,
    { nama: 'Kelas 3', tingkat: 'Kelas 3', waliKelas: 'Ahmad, S.Pd', kurikulum: 'Kurikulum Merdeka', ruang: 'R. 3A' },
    0
  );
  assert.equal(added.length, 2);
  assert.equal(added[1].sumber, 'Manual');

  const edited = upsertRombelItem(
    added,
    { id: 'r1', nama: 'Kelas 1', tingkat: 'Kelas 1', waliKelas: 'Bu Dewi', kurikulum: 'Kurikulum Merdeka', ruang: 'R. 1B' },
    2
  );
  assert.equal(edited.find((r) => r.id === 'r1')?.waliKelas, 'Bu Dewi');
  assert.equal(edited.find((r) => r.id === 'r1')?.ruang, 'R. 1B');
});
