import test from 'node:test';
import assert from 'node:assert/strict';
import { findMatchingGuruIndex, formatNamaGuru, getCleanGelar, normalizeGuruBaseName } from './guruUtils';
import type { Guru } from '../types';

test('getCleanGelar strips whitespace and treats hyphen as empty', () => {
  assert.equal(getCleanGelar('  S.Pd.  '), 'S.Pd.');
  assert.equal(getCleanGelar('-'), '');
  assert.equal(getCleanGelar('   '), '');
  assert.equal(getCleanGelar(undefined), '');
});

test('formatNamaGuru combines gelarDepan, nama, and gelarBelakang cleanly', () => {
  assert.equal(
    formatNamaGuru({ nama: 'M. Hodri', gelarDepan: 'Drs. H.', gelarBelakang: 'S.Pd., M.Pd.' }),
    'Drs. H. M. Hodri, S.Pd., M.Pd.'
  );
  assert.equal(
    formatNamaGuru({ nama: 'M. Hodri', gelarDepan: '', gelarBelakang: 'S.Pd.' }),
    'M. Hodri, S.Pd.'
  );
  assert.equal(
    formatNamaGuru({ nama: 'M. Hodri', gelarDepan: 'H.', gelarBelakang: '' }),
    'H. M. Hodri'
  );
  assert.equal(
    formatNamaGuru({ nama: 'M. Hodri', gelarDepan: '-', gelarBelakang: '-' }),
    'M. Hodri'
  );
});

test('formatNamaGuru avoids duplicating titles already present in nama', () => {
  assert.equal(
    formatNamaGuru({
      nama: 'Dra. Hj. Siti Fatimah, M.Pd.',
      gelarDepan: 'Dra. Hj.',
      gelarBelakang: 'M.Pd.',
    }),
    'Dra. Hj. Siti Fatimah, M.Pd.'
  );
  assert.equal(
    formatNamaGuru({
      nama: 'Ahmad Fauzi',
      gelarDepan: '',
      gelarBelakang: ', S.Pd.SD.',
    }),
    'Ahmad Fauzi, S.Pd.SD.'
  );
});

test('formatNamaGuru handles missing or empty inputs safely', () => {
  assert.equal(formatNamaGuru(null), '');
  assert.equal(formatNamaGuru({ nama: '' }), '');
  assert.equal(formatNamaGuru({ nama: '   ', gelarDepan: 'H.', gelarBelakang: 'S.Pd.' }), 'H. S.Pd.');
});

test('findMatchingGuruIndex matches non-ASN teachers by NUPTK, NIK, and title-normalized name', () => {
  const existing: Guru[] = [
    {
      nip: '-',
      nuptk: '1234567890123456',
      nik: '3526010101900001',
      nama: 'Mohammad Kurdi, S.Pd.',
      jenisKelamin: 'L',
      status: 'GTT',
      jenisPtk: 'Guru Kelas',
      golongan: '-',
      telepon: '081234',
    },
    {
      nip: '-',
      nuptk: '',
      nik: '3526010202950002',
      nama: 'Lusiana Syafira',
      jenisKelamin: 'P',
      status: 'Honorer',
      jenisPtk: 'Tenaga Administrasi Sekolah',
      golongan: '-',
      telepon: '081235',
    },
    {
      nip: '198008212014071002',
      nama: 'H. M. Hodri, S.Pd',
      jenisKelamin: 'L',
      status: 'PNS',
      jenisPtk: 'Kepala Sekolah',
      golongan: 'III/d',
      telepon: '-',
    },
  ];

  // Match by NUPTK even when NIP is '-' and title formatting changed
  assert.equal(
    findMatchingGuruIndex(existing, {
      nip: '-',
      nuptk: '1234 5678 9012 3456',
      nama: 'MOHAMMAD KURDI',
      gelarBelakang: 'S.Pd.SD.',
      jenisKelamin: 'L',
      status: 'GTT',
      jenisPtk: 'Guru Kelas',
      golongan: '-',
      telepon: '-',
    }),
    0
  );

  // Match by NIK when both NIP and NUPTK are empty
  assert.equal(
    findMatchingGuruIndex(existing, {
      nip: '-',
      nuptk: '-',
      nik: '3526010202950002',
      nama: 'Lusiana Syafira, S.Pd',
      jenisKelamin: 'P',
      status: 'Honorer',
      jenisPtk: 'TAS',
      golongan: '-',
      telepon: '-',
    }),
    1
  );

  // Match by base name ignoring gelar differences when IDs are absent
  assert.equal(normalizeGuruBaseName('Drs. H. M. Hodri, S.Pd., M.Pd.'), 'm hodri');
  assert.equal(
    findMatchingGuruIndex(existing, {
      nip: '-',
      nama: 'M. Hodri',
      gelarDepan: 'H.',
      gelarBelakang: 'M.Pd.',
      jenisKelamin: 'L',
      status: 'PNS',
      jenisPtk: 'Kepala Sekolah',
      golongan: 'III/d',
      telepon: '-',
    }),
    2
  );
});
