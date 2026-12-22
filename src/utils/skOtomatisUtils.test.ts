import assert from 'node:assert/strict';
import test from 'node:test';
import type { Guru, ProfilSekolah, RombelRingkas } from '../types';
import { createDefaultProfilSekolah } from './schoolProfile';
import {
  buildDefaultLampiran1Rows,
  buildDefaultLampiran2Rows,
  createDefaultSkConfig,
  formatDefaultNomorSk,
  formatLabelNomorIndukGuru,
  formatNomorIndukByLabel,
  groupLampiran2ByPenugasan,
  sanitizeSkConfig,
} from './skOtomatisUtils';

const sampleProfile: ProfilSekolah = {
  ...createDefaultProfilSekolah(),
  namaSekolah: 'UPTD SDN LOMBANG LAOK 1',
  npsn: '20530923',
  instansiInduk: 'PEMERINTAH KABUPATEN BANGKALAN',
  dinasPendidikan: 'DINAS PENDIDIKAN',
  alamatJalan: 'Jl. Asem Manis',
  desaKelurahan: 'Lombang Laok',
  kecamatan: 'Blega',
  kabupatenKota: 'Bangkalan',
  provinsi: 'Jawa Timur',
  kodePos: '69174',
  email: 'sdnlombanglaok1blega@gmail.com',
  namaKepalaSekolah: 'M. HODRI, S.Pd',
  nipKepalaSekolah: '198008212014071002',
  tahunPelajaran: '2026/2027',
  semester: 'Ganjil',
};

const sampleGuru: Guru[] = [
  {
    nama: 'HOMSIATUL FALAH',
    gelarBelakang: 'S.Pd',
    jenisKelamin: 'P',
    nip: '198310112021212003',
    status: 'PPPK',
    jenisPtk: 'Guru Kelas',
    golongan: 'IX',
    telepon: '',
    statusKeaktifan: 'Aktif',
  },
  {
    nama: 'M. HODRI',
    gelarBelakang: 'S.Pd',
    jenisKelamin: 'L',
    nip: '198008212014071002',
    status: 'PNS',
    jenisPtk: 'Kepala Sekolah',
    golongan: 'III/c',
    telepon: '',
    statusKeaktifan: 'Aktif',
  },
  {
    nama: 'MOHAMMAD KURDI',
    gelarBelakang: 'S.Pd',
    jenisKelamin: 'L',
    nip: '205309230609911016',
    status: 'GTT',
    jenisPtk: 'Guru Kelas',
    golongan: '-',
    telepon: '',
    statusKeaktifan: 'Aktif',
  },
  {
    nama: 'GURU PENSIUN',
    jenisKelamin: 'L',
    nip: '196001011985011001',
    status: 'PNS',
    jenisPtk: 'Guru Kelas',
    golongan: 'IV/a',
    telepon: '',
    statusKeaktifan: 'Pensiun',
  },
];

const sampleRombel: RombelRingkas[] = [
  {
    id: 'r1',
    nama: 'Kelas 1',
    tingkat: '1',
    waliKelas: 'HOMSIATUL FALAH, S.Pd',
    kurikulum: 'Kurikulum Merdeka',
    ruang: 'R1',
    jumlahAnggota: 20,
    sumber: 'Master Siswa',
  },
];

test('formatDefaultNomorSk formats sequence and year correctly', () => {
  assert.equal(formatDefaultNomorSk(74, '2026-07-18'), '400.3.5.1/074/433.101.20.482/2026');
  assert.equal(formatDefaultNomorSk(5, '2027-01-02'), '400.3.5.1/005/433.101.20.482/2027');
});

test('formatLabelNomorIndukGuru detects status labels accurately', () => {
  assert.equal(formatLabelNomorIndukGuru({ status: 'PNS' }), 'NIP.');
  assert.equal(formatLabelNomorIndukGuru({ status: 'PPPK' }), 'NI PPPK.');
  assert.equal(formatLabelNomorIndukGuru({ status: 'GTT' }), 'NIGB.');
  assert.equal(formatLabelNomorIndukGuru({ status: 'PTT' }), 'NIPTT.');
});

test('formatNomorIndukByLabel formats NIP spaced and PPPK compact', () => {
  assert.equal(
    formatNomorIndukByLabel('NIP.', '198008212014071002'),
    '19800821 201407 1 002'
  );
  assert.equal(
    formatNomorIndukByLabel('NI PPPK.', '19831011 202121 2 003'),
    '198310112021212003'
  );
});

test('buildDefaultLampiran1Rows excludes inactive teachers and links rombel wali kelas', () => {
  const rows = buildDefaultLampiran1Rows(sampleGuru, sampleRombel);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].nama, 'M. HODRI, S.Pd');
  assert.equal(rows[0].jabatanGuru, 'Kepala Sekolah');
  assert.equal(rows[1].nama, 'HOMSIATUL FALAH, S.Pd');
  assert.equal(rows[1].labelNomorInduk, 'NI PPPK.');
  assert.equal(rows[1].tugasMengajar, 'Wali Kelas 1');
  assert.equal(rows[2].labelNomorInduk, 'NIGB.');
});

test('buildDefaultLampiran2Rows places Kepala Sekolah first with Ka. Mabigus target', () => {
  const rows = buildDefaultLampiran2Rows(sampleGuru, sampleProfile.namaSekolah);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].nama, 'M. HODRI, S.Pd');
  assert.match(rows[0].sasaranBimbingan, /Ka\. Mabigus/);
  assert.match(rows[0].sasaranBimbingan, /UPTD SDN Lombang Laok 1/);
});

test('groupLampiran2ByPenugasan computes vertical rowSpan accurately', () => {
  const grouped = groupLampiran2ByPenugasan([
    { id: '1', nama: 'A', labelNomorInduk: 'NIP.', nomorInduk: '1', penugasan: 'PRAMUKA', sasaranBimbingan: 'S1' },
    { id: '2', nama: 'B', labelNomorInduk: 'NIP.', nomorInduk: '2', penugasan: 'PRAMUKA', sasaranBimbingan: 'S2' },
    { id: '3', nama: 'C', labelNomorInduk: 'NIP.', nomorInduk: '3', penugasan: 'KARIR', sasaranBimbingan: 'S3' },
  ]);
  assert.equal(grouped[0].isGroupStart, true);
  assert.equal(grouped[0].groupRowSpan, 2);
  assert.equal(grouped[1].isGroupStart, false);
  assert.equal(grouped[1].groupRowSpan, 0);
  assert.equal(grouped[2].isGroupStart, true);
  assert.equal(grouped[2].groupRowSpan, 1);
});

test('createDefaultSkConfig and sanitizeSkConfig preserve valid structure', () => {
  const cfg = createDefaultSkConfig(sampleProfile, sampleGuru, sampleRombel, 74);
  assert.equal(cfg.mengingat.length, 11);
  assert.equal(cfg.memperhatikan.length, 2);
  assert.equal(cfg.tahunPelajaran, '2026 / 2027');

  const merged = sanitizeSkConfig({ nomorSk: '400.3.5.1/099/433.101.20.482/2026' }, cfg);
  assert.equal(merged.nomorSk, '400.3.5.1/099/433.101.20.482/2026');
  assert.equal(merged.lampiran2Rows.length, 3);
});
