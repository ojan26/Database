import assert from 'node:assert/strict';
import test from 'node:test';
import type { Guru, ProfilSekolah } from '../types';
import { createDefaultProfilSekolah } from './schoolProfile';
import {
  buildDefaultPanitiaRows,
  createDefaultPanitiaSkConfig,
  sanitizePanitiaSkConfig,
  SK_CATEGORIES,
  SK_TEMPLATE_DEFINITIONS,
  type SkPanitiaTemplateId,
} from './skTemplateCatalog';

const sampleProfile: ProfilSekolah = {
  ...createDefaultProfilSekolah(),
  namaSekolah: 'UPTD SDN LOMBANG LAOK 1',
  kabupatenKota: 'Bangkalan',
  kecamatan: 'Blega',
  tahunPelajaran: '2026/2027',
  semester: 'Ganjil',
};

const sampleGuru: Guru[] = [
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
    nama: 'GURU MUTASI',
    jenisKelamin: 'L',
    nip: '197001012000011001',
    status: 'PNS',
    jenisPtk: 'Guru Kelas',
    golongan: 'III/d',
    telepon: '',
    statusKeaktifan: 'Mutasi',
  },
];

const ALL_TEMPLATE_IDS: SkPanitiaTemplateId[] = [
  'ujian_pts',
  'ujian_pas',
  'ujian_sekolah',
  'ujian_anbk',
  'ujian_tka',
  'mpls',
  'kosp',
  'bos_rkas',
  'komite_sekolah',
  'tim_literasi',
  'tim_uks',
  'tim_tppk',
  'tim_akreditasi',
];

test('SK catalog defines all 6 categories and all 13 panitia/tim SK templates', () => {
  assert.equal(SK_CATEGORIES.length, 6);
  for (const id of ALL_TEMPLATE_IDS) {
    const def = SK_TEMPLATE_DEFINITIONS[id];
    assert.ok(def, `Template ${id} missing`);
    assert.ok(def.mengingat.length >= 4, `Template ${id} should include legal bases`);
    assert.ok(def.memperhatikan.length >= 1, `Template ${id} should include memperhatikan`);
    assert.ok(def.defaultRoles.length >= 4, `Template ${id} should include default roles`);
  }
});

test('TKA and ANBK templates reference accurate regulations and proktor/teknisi roles', () => {
  const tka = createDefaultPanitiaSkConfig('ujian_tka', sampleProfile, sampleGuru);
  assert.match(tka.judulTentang, /TKA|TES KEMAMPUAN AKADEMIK/i);
  assert.ok(tka.mengingat.some((m) => m.includes('9 Tahun 2025')));
  assert.ok(tka.rows.some((r) => /Proktor|Teknisi|Panitia/i.test(r.jabatanPanitia)));

  const anbk = createDefaultPanitiaSkConfig('ujian_anbk', sampleProfile, sampleGuru);
  assert.ok(anbk.mengingat.some((m) => m.includes('17 Tahun 2021')));
  assert.ok(anbk.rows.some((r) => r.jabatanPanitia === 'Proktor ANBK'));
});

test('buildDefaultPanitiaRows excludes inactive teachers and keeps Komite editable', () => {
  const mplsRows = buildDefaultPanitiaRows('mpls', sampleGuru, sampleProfile);
  assert.equal(mplsRows.length, 3);
  assert.equal(mplsRows[0].nama, 'M. HODRI, S.Pd');
  assert.equal(mplsRows[0].jabatanPanitia, 'Penanggung Jawab');

  const komiteRows = buildDefaultPanitiaRows('komite_sekolah', sampleGuru, sampleProfile);
  assert.ok(komiteRows.length >= 5);
  assert.equal(komiteRows[0].jabatanPanitia, 'Ketua Komite');
});

test('TPPK template references Permendikbudristek 46/2023 and BOS references SIPLah/BOSP', () => {
  const tppk = createDefaultPanitiaSkConfig('tim_tppk', sampleProfile, sampleGuru);
  assert.ok(tppk.mengingat.some((m) => m.includes('46 Tahun 2023')));

  const bos = createDefaultPanitiaSkConfig('bos_rkas', sampleProfile, sampleGuru);
  assert.ok(bos.mengingat.some((m) => m.includes('18 Tahun 2022')));
  assert.match(bos.menetapkan.kedua, /ARKAS|SIPLah/);
});

test('sanitizePanitiaSkConfig safely merges partial cloud drafts', () => {
  const base = createDefaultPanitiaSkConfig('kosp', sampleProfile, sampleGuru);
  const merged = sanitizePanitiaSkConfig(
    { nomorSk: '400.3.5.1/999/433.101.20.482/2026', periodePelaksanaan: '2026 / 2027' },
    base
  );
  assert.equal(merged.templateId, 'kosp');
  assert.equal(merged.nomorSk, '400.3.5.1/999/433.101.20.482/2026');
  assert.equal(merged.rows.length, base.rows.length);
});
