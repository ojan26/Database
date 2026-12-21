import test from 'node:test';
import assert from 'node:assert/strict';
import { formatNamaGuru, getCleanGelar } from './guruUtils';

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
