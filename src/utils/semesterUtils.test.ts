import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterItemsBySemesterPeriod,
  getSemesterPeriod,
  isDateInSemesterPeriod,
  parseDateToIso,
  resolveMonthForSemester,
} from './semesterUtils';

test('getSemesterPeriod computes accurate Indonesian academic calendar ranges', () => {
  const ganjil = getSemesterPeriod('2026/2027', 'Ganjil');
  assert.equal(ganjil.startDate, '2026-07-01');
  assert.equal(ganjil.endDate, '2026-12-31');
  assert.equal(ganjil.defaultMonth, '2026-07');
  assert.equal(ganjil.dateRangeLabel, 'Jul–Des 2026');

  const genap = getSemesterPeriod('2026/2027', 'Genap');
  assert.equal(genap.startDate, '2027-01-01');
  assert.equal(genap.endDate, '2027-06-30');
  assert.equal(genap.defaultMonth, '2027-01');
  assert.equal(genap.dateRangeLabel, 'Jan–Jun 2027');
});

test('parseDateToIso parses ISO, DD/MM/YYYY, and Indonesian text dates', () => {
  assert.equal(parseDateToIso('2026-07-18'), '2026-07-18');
  assert.equal(parseDateToIso('2026-12-26T01:00:00Z'), '2026-12-26');
  assert.equal(parseDateToIso('18/07/2026'), '2026-07-18');
  assert.equal(parseDateToIso('5 Januari 2027'), '2027-01-05');
  assert.equal(parseDateToIso('-'), null);
});

test('isDateInSemesterPeriod and filterItemsBySemesterPeriod separate Ganjil vs Genap cleanly', () => {
  const ganjil = getSemesterPeriod('2026/2027', 'Ganjil');
  const genap = getSemesterPeriod('2026/2027', 'Genap');

  const records = [
    { id: '1', tanggal: '2026-07-18' },
    { id: '2', tanggal: '2026-12-22' },
    { id: '3', tanggal: '2027-02-10' },
  ];

  assert.equal(isDateInSemesterPeriod('2026-07-18', ganjil), true);
  assert.equal(isDateInSemesterPeriod('2027-02-10', ganjil), false);
  assert.deepEqual(
    filterItemsBySemesterPeriod(records, (r) => r.tanggal, ganjil).map((r) => r.id),
    ['1', '2']
  );
  assert.deepEqual(
    filterItemsBySemesterPeriod(records, (r) => r.tanggal, genap).map((r) => r.id),
    ['3']
  );
});

test('resolveMonthForSemester selects appropriate month when switching semester', () => {
  const ganjil = getSemesterPeriod('2026/2027', 'Ganjil');
  const genap = getSemesterPeriod('2026/2027', 'Genap');

  // When current month already inside semester, preserve it
  assert.equal(resolveMonthForSemester('2026-10', ganjil, []), '2026-10');

  // Switching to Genap jumps away from 2026-10 to latest available record or defaultMonth (2027-01)
  assert.equal(
    resolveMonthForSemester('2026-10', genap, ['2026-10-12', '2027-03-04']),
    '2027-03'
  );
  assert.equal(resolveMonthForSemester('2026-10', genap, []), '2027-01');
});
