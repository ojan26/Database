import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRombelSummaryFromSiswa,
  createDefaultProfilSekolah,
  detectKepalaSekolah,
  formatFullAddress,
  formatKopAddress,
  formatTanggalIndonesia,
  mapDapodikRombelToRingkas,
  mergeDapodikSekolahIntoProfile,
  resolveEffectiveKepalaSekolah,
  resolveKabupatenTtd,
  resolveKopLines,
  validateProfilSekolah,
} from './schoolProfile';
import { Guru, Siswa } from '../types';

test('formatTanggalIndonesia formats ISO dates accurately', () => {
  assert.equal(formatTanggalIndonesia('2026-12-20'), '20 Desember 2026');
  assert.equal(formatTanggalIndonesia('2026-01-05'), '5 Januari 2026');
});

test('mergeDapodikSekolahIntoProfile updates school fields from Dapodik payload', () => {
  const base = createDefaultProfilSekolah();
  const merged = mergeDapodikSekolahIntoProfile(base, {
    nama: 'SDN NEGERI LOMBANG LAOK 1',
    npsn: '20530923',
    nss: '101052901001',
    bentuk_pendidikan_id_str: 'SD',
    status_sekolah_str: 'Negeri',
    alamat_jalan: 'Jl. Pendidikan No. 1',
    rt: '01',
    rw: '02',
    desa_kelurahan: 'Lombang Laok',
    kecamatan: 'Blega',
    kabupaten_kota: 'Kab. Bangkalan',
    provinsi: 'Jawa Timur',
    kode_pos: '69174',
    email: 'sdnll1@example.sch.id',
    nomor_telepon: '031123456',
  });

  assert.equal(merged.namaSekolah, 'SDN NEGERI LOMBANG LAOK 1');
  assert.equal(merged.nss, '101052901001');
  assert.equal(merged.instansiInduk, 'Pemerintah Kabupaten Bangkalan');
  assert.equal(merged.kotaTandaTangan, 'Bangkalan');
  assert.equal(merged.sumberData, 'Dapodik');
  assert.equal(merged.email, 'sdnll1@example.sch.id');
  assert.equal(merged.telepon, '031123456');
});

test('detectKepalaSekolah prefers active principal over inactive or regular teacher', () => {
  const guruList: Guru[] = [
    {
      nama: 'Guru Biasa',
      nip: '111',
      jenisKelamin: 'L',
      status: 'PNS',
      jenisPtk: 'Guru Kelas',
      golongan: 'III/b',
      telepon: '-',
      statusKeaktifan: 'Aktif',
    },
    {
      nama: 'Mantan KS',
      nip: '222',
      jenisKelamin: 'L',
      status: 'PNS',
      jenisPtk: 'Kepala Sekolah',
      golongan: 'IV/a',
      telepon: '-',
      statusKeaktifan: 'Pensiun',
    },
    {
      nama: 'Drs. Ahmad KS Aktif',
      nip: '197001011995011001',
      jenisKelamin: 'L',
      status: 'PNS',
      jenisPtk: 'Guru Kelas',
      tugasTambahan: 'Kepala Sekolah',
      golongan: 'IV/b',
      telepon: '-',
      statusKeaktifan: 'Aktif',
    },
  ];

  const found = detectKepalaSekolah(guruList);
  assert.equal(found?.nama, 'Drs. Ahmad KS Aktif');

  const resolved = resolveEffectiveKepalaSekolah(
    { ...createDefaultProfilSekolah(), namaKepalaSekolah: '', nipKepalaSekolah: '' },
    guruList
  );
  assert.equal(resolved.nama, 'Drs. Ahmad KS Aktif');
  assert.equal(resolved.nip, '197001011995011001');
  assert.equal(resolved.source, 'guru');
});

test('mapDapodikRombelToRingkas sorts rombel naturally and counts anggota_rombel', () => {
  const ringkas = mapDapodikRombelToRingkas([
    {
      rombongan_belajar_id: 'r2',
      nama: 'Kelas 2',
      tingkat_pendidikan_id_str: '2',
      ptk_id_str: 'Bu Ani',
      anggota_rombel: [{ peserta_didik_id: 'a' }, { peserta_didik_id: 'b' }],
    },
    {
      rombongan_belajar_id: 'r1',
      nama: 'Kelas 1',
      tingkat_pendidikan_id_str: '1',
      ptk_id_str: 'Pak Budi',
      anggota_rombel: [{ peserta_didik_id: 'c' }],
    },
    {
      rombongan_belajar_id: 'r10',
      nama: 'Kelas 10',
      tingkat_pendidikan_id_str: '10',
      ptk_id_str: 'Pak Candra',
      anggota_rombel: [],
    },
    {
      rombongan_belajar_id: 'r-ekskul',
      nama: 'Pramuka Penggalang',
      jenis_rombel: '51',
      jenis_rombel_str: 'Ekstrakurikuler',
      ptk_id_str: 'Pak Kurdi',
      anggota_rombel: [{ peserta_didik_id: 'a' }],
    },
  ]);

  assert.deepEqual(
    ringkas.map((r) => r.nama),
    ['Kelas 1', 'Kelas 2', 'Kelas 10']
  );
  assert.equal(ringkas[1].jumlahAnggota, 2);
});

test('buildRombelSummaryFromSiswa aggregates student counts by class', () => {
  const siswa: Siswa[] = [
    {
      nama: 'A',
      nis: '1',
      nisn: '001',
      jenisKelamin: 'L',
      tempatLahir: 'X',
      tanggalLahir: '2015-01-01',
      alamat: '-',
      wali: '-',
      kelas: 'Kelas 1',
    },
    {
      nama: 'B',
      nis: '2',
      nisn: '002',
      jenisKelamin: 'P',
      tempatLahir: 'X',
      tanggalLahir: '2015-02-01',
      alamat: '-',
      wali: '-',
      kelas: 'Kelas 1',
    },
    {
      nama: 'C',
      nis: '3',
      nisn: '003',
      jenisKelamin: 'L',
      tempatLahir: 'X',
      tanggalLahir: '2014-02-01',
      alamat: '-',
      wali: '-',
      kelas: 'Kelas 2',
    },
  ];
  const summary = buildRombelSummaryFromSiswa(siswa);
  assert.equal(summary.length, 2);
  assert.equal(summary[0].nama, 'Kelas 1');
  assert.equal(summary[0].jumlahAnggota, 2);
  assert.equal(summary[1].nama, 'Kelas 2');
  assert.equal(summary[1].jumlahAnggota, 1);
});

test('validateProfilSekolah enforces school name, 8-digit NPSN, and email format', () => {
  const valid = createDefaultProfilSekolah();
  assert.equal(validateProfilSekolah(valid), null);
  assert.ok(validateProfilSekolah({ ...valid, namaSekolah: '  ' }));
  assert.ok(validateProfilSekolah({ ...valid, npsn: '12345' }));
  assert.ok(validateProfilSekolah({ ...valid, email: 'bukan-email' }));
});

test('formatFullAddress omits duplicate dusun and joins parts cleanly', () => {
  const addr = formatFullAddress({
    ...createDefaultProfilSekolah(),
    alamatJalan: 'Jl. Merdeka 10',
    rt: '02',
    rw: '05',
    dusun: 'Lombang Laok',
    desaKelurahan: 'Lombang Laok',
    kecamatan: 'Blega',
    kabupatenKota: 'Kabupaten Sumenep',
    provinsi: 'Jawa Timur',
    kodePos: '69174',
  });
  assert.equal(
    addr,
    'Jl. Merdeka 10, RT 02 / RW 05, Desa Lombang Laok, Kec. Blega, Kabupaten Sumenep, Jawa Timur, 69174'
  );
});

test('default profile and formatKopAddress match official Bangkalan Kop Surat', () => {
  const def = createDefaultProfilSekolah();
  assert.equal(def.instansiInduk, 'Pemerintah Kabupaten Bangkalan');
  assert.equal(def.dinasPendidikan, 'Dinas Pendidikan');
  assert.equal(def.namaSekolah, 'UPTD SDN LOMBANG LAOK 1');
  assert.equal(def.email, 'sdnlombanglaok1blega@gmail.com');
  assert.equal(
    formatKopAddress(def),
    'Jl. Asem Manis Desa Lombang Laok Kec. Blega Kab. Bangkalan 69174'
  );
});

test('default profile contains complete PDF fields for identitas, rekening, pajak, periodik, and sanitasi', () => {
  const def = createDefaultProfilSekolah();
  assert.equal(def.npsn, '20530923');
  assert.equal(def.rt, '0');
  assert.equal(def.rw, '0');
  assert.equal(def.lintang, '-7,1348');
  assert.equal(def.bujur, '113,0318');
  assert.equal(def.tanggalSkPendirian, '1975-07-01');
  assert.equal(def.skIzinOperasional, 'NOMOR 6 TAHUN 2018');
  assert.equal(def.tanggalSkIzinOperasional, '2018-07-01');
  assert.equal(def.statusKepemilikan, 'Pemerintah Daerah');
  assert.equal(def.nomorRekening, '1451000370');
  assert.equal(def.npwp, '001176775644000');
  assert.equal(def.waktuPenyelenggaraan, 'Siang/6 hari');
  assert.equal(def.mbs, 'Tidak');
  assert.equal(def.dayaListrik, '450');
  assert.equal(def.aksesInternet, 'Alfanet');
  assert.equal(def.sanitasi?.sumberAir, 'Sumur terlindungi');
  assert.equal(def.sanitasi?.jumlahTempatCuciTangan, '7');
  assert.equal(def.sanitasi?.jumlahTempatCuciTanganRusak, '1');
  assert.equal(def.sanitasi?.jambanLayakL, '1');
  assert.equal(def.sanitasi?.kie.length, 5);
  assert.equal(def.sanitasi?.kie[0].ruangKelas, true);
  assert.equal(def.sanitasi?.kie[1].toilet, true);
  assert.equal(def.sanitasi?.kie[1].ruangKelas, false);
});

test('resolveKabupatenTtd returns kabupaten name and migrates legacy Lombang Laok', () => {
  const def = createDefaultProfilSekolah();
  assert.equal(def.kotaTandaTangan, 'Bangkalan');
  assert.equal(
    resolveKabupatenTtd({ ...def, kotaTandaTangan: 'Lombang Laok', kabupatenKota: 'Kabupaten Bangkalan' }),
    'Bangkalan'
  );
  assert.equal(
    resolveKabupatenTtd({ ...def, kotaTandaTangan: 'Sumenep', kabupatenKota: 'Kabupaten Sumenep' }),
    'Sumenep'
  );
});

test('resolveKopLines uses custom Kop overrides when provided and falls back cleanly', () => {
  const def = createDefaultProfilSekolah();
  const baseKop = resolveKopLines(def);
  assert.equal(baseKop.namaSekolahKop, 'UPTD SDN LOMBANG LAOK 1');
  assert.match(baseKop.alamatKop, /Jl\. Asem Manis/);

  const customKop = resolveKopLines({
    ...def,
    kopNamaSekolah: 'UPTD SDN LOMBANG LAOK 1 BLEGA',
    kopAlamat: 'Jl. Pendidikan No. 9 Blega Bangkalan',
    kopKontak: 'Telp. (031) 123456 · Pos-el : sekolah@example.sch.id',
  });
  assert.equal(customKop.namaSekolahKop, 'UPTD SDN LOMBANG LAOK 1 BLEGA');
  assert.equal(customKop.alamatKop, 'Jl. Pendidikan No. 9 Blega Bangkalan');
  assert.match(customKop.kontakKop, /Telp\. \(031\) 123456/);
});
