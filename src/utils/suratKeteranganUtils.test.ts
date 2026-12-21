import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractParentInfoFromSiswa,
  formatAlamatSiswa,
  formatDefaultNomorSurat,
  formatJenisKelaminLabel,
  formatKelasRomawi,
  formatNipSpaced,
  formatNisNisn,
  formatTanggalSlash,
  resolveKotaTtd,
  stripRegionPrefix,
} from './suratKeteranganUtils';

test('formatKelasRomawi converts numeric class names to Roman + Indonesian word', () => {
  assert.equal(formatKelasRomawi('2'), 'II (Dua)');
  assert.equal(formatKelasRomawi('Kelas 1'), 'I (Satu)');
  assert.equal(formatKelasRomawi('Kelas 6'), 'VI (Enam)');
  assert.equal(formatKelasRomawi('Kelas 3 A'), 'III (Tiga) A');
  assert.equal(formatKelasRomawi(''), '-');
});

test('formatNipSpaced formats 18-digit NIP in official Indonesian spacing', () => {
  assert.equal(formatNipSpaced('198008212014071002'), '19800821 201407 1 002');
  assert.equal(formatNipSpaced('19800821 201407 1 002'), '19800821 201407 1 002');
  assert.equal(formatNipSpaced('-'), '-');
  assert.equal(formatNipSpaced(''), '-');
});

test('formatTanggalSlash converts ISO dates to DD/MM/YYYY', () => {
  assert.equal(formatTanggalSlash('2019-02-17'), '17/02/2019');
  assert.equal(formatTanggalSlash('7/1/2026'), '07/01/2026');
  assert.equal(formatTanggalSlash(''), '-');
});

test('extractParentInfoFromSiswa prioritizes father then mother then guardian', () => {
  const withFather = extractParentInfoFromSiswa({
    namaAyah: "ACHMAD RIFA'I",
    pekerjaanAyah: 'Wiraswasta',
    namaIbu: 'Siti',
    alamat: 'Nyabegan',
    dusun: 'Lombang Daya',
    kecamatan: 'Blega',
  });
  assert.equal(withFather.nama, "ACHMAD RIFA'I");
  assert.equal(withFather.pekerjaan, 'Wiraswasta');
  assert.equal(withFather.alamat, 'Nyabegan Lombang Daya Kec. Blega');

  const withMotherOnly = extractParentInfoFromSiswa({
    namaAyah: '-',
    namaIbu: 'Aminah',
    pekerjaanIbu: 'Ibu Rumah Tangga',
    alamat: 'Dsn. Barat',
  });
  assert.equal(withMotherOnly.nama, 'Aminah');
  assert.equal(withMotherOnly.pekerjaan, 'Ibu Rumah Tangga');
});

test('formatNisNisn and formatJenisKelaminLabel handle edge cases', () => {
  assert.equal(formatNisNisn({ nipd: '123', nis: '123', nisn: '3194658055' }), '123 / 3194658055');
  assert.equal(formatNisNisn({ nipd: '', nis: '3194658055', nisn: '3194658055' }), '3194658055');
  assert.equal(formatJenisKelaminLabel('L'), 'Laki-laki');
  assert.equal(formatJenisKelaminLabel('P'), 'Perempuan');
});

test('formatAlamatSiswa deduplicates repeated area names', () => {
  assert.equal(
    formatAlamatSiswa({
      alamat: 'Jl. Asem Manis Lombang Laok',
      dusun: 'Lombang Laok',
      kelurahan: 'Lombang Laok',
      kecamatan: 'Kec. Blega',
    }),
    'Jl. Asem Manis Lombang Laok Kec. Blega'
  );
});

test('formatDefaultNomorSurat, stripRegionPrefix, and resolveKotaTtd match Bangkalan standard', () => {
  assert.equal(
    formatDefaultNomorSurat(76, '2026-08-14'),
    '400.3.5.8/76/433.101.20.482/2026'
  );
  assert.equal(stripRegionPrefix('Kabupaten Bangkalan'), 'Bangkalan');
  assert.equal(stripRegionPrefix('Kec. Blega'), 'Blega');
  assert.equal(stripRegionPrefix('Prov. Jawa Timur'), 'Jawa Timur');
  assert.equal(resolveKotaTtd({ kabupatenKota: 'Kabupaten Bangkalan' }), 'Bangkalan');
});
