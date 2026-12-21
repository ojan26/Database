import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SUPABASE_URL,
  DEFAULT_SUPABASE_ANON_KEY,
  getSupabaseConfig,
  isSupabaseConfigured,
  buildGuruPayloadTiers,
  mergeGuruLifecycleEntries,
  mapSupabaseRowToGuru,
  isTableMissingError,
  SQL_SUPABASE_FULL_MIGRATION,
} from './supabase';
import type { Guru } from '../types';

test('getSupabaseConfig falls back to configured project credentials', () => {
  const cfg = getSupabaseConfig();
  assert.equal(cfg.url, DEFAULT_SUPABASE_URL);
  assert.equal(cfg.anonKey, DEFAULT_SUPABASE_ANON_KEY);
  assert.equal(isSupabaseConfigured(), true);
});

test('buildGuruPayloadTiers preserves lifecycle fields separately from gelar columns', () => {
  const sampleGuru: Guru = {
    nip: '198310112021212003',
    nama: 'Homsiatul Falah',
    gelarDepan: 'Hj.',
    gelarBelakang: 'S.Pd',
    jenisKelamin: 'P',
    jenisPtk: 'Guru Kelas',
    golongan: 'IX',
    telepon: '081234567890',
    status: 'PPPK',
    tempatLahir: 'Bangkalan',
    tanggalLahir: '1983-10-11',
    nuptk: '1234567890123456',
    tugasTambahan: 'Wali Kelas 1',
    statusKeaktifan: 'Mutasi',
    tanggalStatus: '2026-07-01',
    alasanStatus: 'Mutasi Tugas',
    sekolahTujuan: 'SDN 2',
    keteranganStatus: 'SK Terbit',
    skStatus: 'SK-001/2026',
  };

  const { full, withLifecycle, basic } = buildGuruPayloadTiers(sampleGuru);

  assert.equal(full.gelar_depan, 'Hj.');
  assert.equal(full.gelar_belakang, 'S.Pd');
  assert.equal(full.status_keaktifan, 'Mutasi');

  assert.equal(withLifecycle.status_keaktifan, 'Mutasi');
  assert.equal(withLifecycle.sekolah_tujuan, 'SDN 2');
  assert.equal(withLifecycle.sk_status, 'SK-001/2026');
  assert.equal('gelar_depan' in withLifecycle, false);
  assert.equal('gelar_belakang' in withLifecycle, false);

  assert.equal('status_keaktifan' in basic, false);
  assert.equal('gelar_depan' in basic, false);
  assert.equal(basic.nip, '198310112021212003');
});

test('mergeGuruLifecycleEntries and mapSupabaseRowToGuru restore lifecycle and gelar extras', () => {
  const guruEntry: Guru = {
    nip: '198008212014071002',
    nama: 'M. Hodri',
    gelarDepan: '',
    gelarBelakang: 'S.Pd',
    jenisKelamin: 'L',
    jenisPtk: 'Kepala Sekolah',
    golongan: 'III/c',
    telepon: '-',
    status: 'PNS',
    tempatLahir: 'Bangkalan',
    tanggalLahir: '1980-08-21',
    nuptk: '9988776655443322',
    tugasTambahan: '',
    statusKeaktifan: 'Aktif',
    skStatus: 'SK-KS-1',
  };

  const mergedMap = mergeGuruLifecycleEntries({}, [guruEntry]);
  assert.ok(mergedMap['nip_198008212014071002']);
  assert.ok(mergedMap['nuptk_9988776655443322']);
  assert.ok(mergedMap['nama_m. hodri']);

  const mapped = mapSupabaseRowToGuru(
    {
      nip: '198008212014071002',
      nama: 'M. Hodri',
      jenis_kelamin: 'L',
      jenis_ptk: 'Kepala Sekolah',
      golongan: 'III/c',
      telepon: '-',
      status: 'PNS',
      tempat_lahir: 'Bangkalan',
      tanggal_lahir: '1980-08-21',
      nuptk: '9988776655443322',
      tugas_tambahan: '',
    },
    mergedMap
  );

  assert.equal(mapped.gelarBelakang, 'S.Pd');
  assert.equal(mapped.statusKeaktifan, 'Aktif');
  assert.equal(mapped.skStatus, 'SK-KS-1');
});

test('isTableMissingError identifies Postgres and PostgREST missing table codes', () => {
  assert.equal(isTableMissingError({ code: '42P01', message: 'relation "public.rombel" does not exist' }), true);
  assert.equal(isTableMissingError({ code: 'PGRST205', message: "Could not find the table 'public.rombel' in the schema cache" }), true);
  assert.equal(isTableMissingError({ code: '23505', message: 'duplicate key value' }), false);
  assert.equal(isTableMissingError(null), false);
});

test('SQL_SUPABASE_FULL_MIGRATION defines all 15 cloud tables and realtime publication', () => {
  const requiredTables = [
    'public.siswa',
    'public.guru',
    'public.kehadiran',
    'public.mutasi_siswa',
    'public.tabungan_accounts',
    'public.tabungan_transactions',
    'public.tabungan_goals',
    'public.surat_masuk',
    'public.surat_keluar',
    'public.hari_libur',
    'public.audit_logs',
    'public.app_settings',
    'public.profil_sekolah',
    'public.rombel',
    'public.app_users',
  ];

  for (const tbl of requiredTables) {
    assert.ok(SQL_SUPABASE_FULL_MIGRATION.includes(tbl), `Missing SQL DDL for ${tbl}`);
  }
  assert.ok(SQL_SUPABASE_FULL_MIGRATION.includes('supabase_realtime'));
});
