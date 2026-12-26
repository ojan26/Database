import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRombelLookup,
  detectSemesterFromRombels,
  findStudentsMissingFromDapodik,
  isRegularRombel,
  mapDapodikPesertaDidikToSiswa,
  parseDapodikSemesterId,
  resolveRombelName,
  type DapodikPesertaDidik,
  type DapodikRombel,
} from './dapodik';
import type { Siswa } from '../types';

test('isRegularRombel distinguishes regular classrooms from ekskul/pilihan rombels', () => {
  assert.equal(
    isRegularRombel({ nama: 'Kelas 4A', jenis_rombel: '1', jenis_rombel_str: 'Kelas' }),
    true
  );
  assert.equal(
    isRegularRombel({ nama: 'Pramuka Penggalang', jenis_rombel: '51', jenis_rombel_str: 'Ekstrakurikuler' }),
    false
  );
  assert.equal(
    isRegularRombel({ nama: 'BTQ Tahfidz', jenis_rombel_str: 'Ekstrakurikuler' }),
    false
  );
  assert.equal(
    isRegularRombel({ nama: 'Drumband Sekolah' }),
    false
  );
  assert.equal(
    isRegularRombel({ nama: 'Kelas 5' }),
    true
  );
});

test('resolveRombelName prioritizes regular classroom over ekskul rombel for students in both', () => {
  const rombels: DapodikRombel[] = [
    {
      rombongan_belajar_id: 'r-reg-4',
      nama: 'Kelas 4',
      jenis_rombel: '1',
      jenis_rombel_str: 'Kelas',
      semester_id: '20261',
      anggota_rombel: [{ peserta_didik_id: 'pd-1' }],
    },
    {
      rombongan_belajar_id: 'r-ekskul-1',
      nama: 'Pramuka Siaga',
      jenis_rombel: '51',
      jenis_rombel_str: 'Ekstrakurikuler',
      semester_id: '20261',
      anggota_rombel: [{ peserta_didik_id: 'pd-1' }, { peserta_didik_id: 'pd-2' }],
    },
  ];

  const lookup = buildRombelLookup(rombels);

  // Even if ekskul was listed after regular AND pd carries ekskul rombongan_belajar_id/nama_rombel
  const pdInBoth: DapodikPesertaDidik = {
    peserta_didik_id: 'pd-1',
    nama: 'Budi Santoso',
    nisn: '0011223344',
    rombongan_belajar_id: 'r-ekskul-1',
    nama_rombel: 'Pramuka Siaga',
    tingkat_pendidikan_id_str: '4',
  };

  assert.equal(resolveRombelName(pdInBoth, lookup), 'Kelas 4');
  const mapped = mapDapodikPesertaDidikToSiswa(pdInBoth, lookup, 0);
  assert.equal(mapped.kelas, 'Kelas 4');
  assert.equal(mapped.rombelSaatIni, 'Kelas 4');

  // Student only registered in ekskul still gets tingkat fallback / ekskul gracefully
  const pdOnlyEkskul: DapodikPesertaDidik = {
    peserta_didik_id: 'pd-2',
    nama: 'Siti Aminah',
    nisn: '0011223345',
    rombongan_belajar_id: 'r-ekskul-1',
    nama_rombel: 'Pramuka Siaga',
  };
  assert.equal(resolveRombelName(pdOnlyEkskul, lookup), 'Pramuka Siaga');
});

test('parseDapodikSemesterId and detectSemesterFromRombels decode Dapodik semester codes accurately', () => {
  assert.deepEqual(parseDapodikSemesterId('20261'), {
    semesterId: '20261',
    tahunPelajaran: '2026/2027',
    semester: 'Ganjil',
  });
  assert.deepEqual(parseDapodikSemesterId('20252'), {
    semesterId: '20252',
    tahunPelajaran: '2025/2026',
    semester: 'Genap',
  });
  assert.equal(parseDapodikSemesterId('invalid'), null);

  const detected = detectSemesterFromRombels([
    { nama: 'Kelas 1', jenis_rombel: '1', semester_id: '20261' },
    { nama: 'Kelas 2', jenis_rombel: '1', semester_id: '20261' },
    { nama: 'Pramuka', jenis_rombel: '51', semester_id: '20252' },
  ]);

  assert.deepEqual(detected, {
    semesterId: '20261',
    tahunPelajaran: '2026/2027',
    semester: 'Ganjil',
    sourceCount: 2,
  });
});

test('findStudentsMissingFromDapodik flags local students absent in active Dapodik pull by NISN, NIK, and NIPD', () => {
  const localSiswa: Siswa[] = [
    {
      nama: 'Ahmad Aktif',
      nisn: '1111111111',
      nis: '101',
      nik: '3526010101010001',
      jenisKelamin: 'L',
      tempatLahir: 'Bangkalan',
      tanggalLahir: '2016-01-01',
      alamat: '-',
      wali: '-',
      kelas: 'Kelas 5',
    },
    {
      nama: 'Rina Pindah',
      nisn: '2222222222',
      nis: '102',
      jenisKelamin: 'P',
      tempatLahir: 'Bangkalan',
      tanggalLahir: '2016-02-02',
      alamat: '-',
      wali: '-',
      kelas: 'Kelas 4',
    },
    {
      nama: 'Fajar Lulus',
      nisn: '3333333333',
      nis: '103',
      jenisKelamin: 'L',
      tempatLahir: 'Bangkalan',
      tanggalLahir: '2013-06-06',
      alamat: '-',
      wali: '-',
      kelas: 'Kelas 6',
    },
  ];

  const dapodikSiswa: Siswa[] = [
    {
      nama: 'AHMAD AKTIF',
      nisn: '1111111111',
      nis: '101',
      jenisKelamin: 'L',
      tempatLahir: 'Bangkalan',
      tanggalLahir: '2016-01-01',
      alamat: '-',
      wali: '-',
      kelas: 'Kelas 5',
    },
  ];

  const missing = findStudentsMissingFromDapodik(localSiswa, dapodikSiswa);
  assert.deepEqual(
    missing.map((s) => s.nama),
    ['Rina Pindah', 'Fajar Lulus']
  );

  // Guard: empty dapodik pull should never mark all local students missing
  assert.deepEqual(findStudentsMissingFromDapodik(localSiswa, []), []);
});
