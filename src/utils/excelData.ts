import { Siswa, Guru } from '../types';

/**
 * Normalizes header strings for flexible column matching in Excel / CSV imports.
 */
export function normalizeHeader(h: string): string {
  return (h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Clean phone number and ensure standard Indonesian format (+62)
 */
export function formatPhoneNumber(phone: string): string {
  if (!phone || phone.trim() === '' || phone === '-') return '-';
  
  let cleaned = phone.trim().replace(/[\s\-\(\)]/g, ''); // strip spaces, hyphens, parentheses
  
  if (cleaned.startsWith('+62')) {
    return cleaned;
  }
  
  if (cleaned.startsWith('62')) {
    return '+' + cleaned;
  }
  
  if (cleaned.startsWith('0')) {
    return '+62' + cleaned.slice(1);
  }
  
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  
  return '+62' + cleaned;
}

/**
 * Helper to convert 0-based column index to Excel column letter (0 -> A, 27 -> AB).
 */
export function getColumnLetter(colIndex: number): string {
  let temp = colIndex;
  let letter = '';
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

/**
 * Reverses Excel date code back to original serial number.
 * Fixes issues where Excel serial numbers (like NIS or years or weights) were turned into dates like 1904-05-24 or 1905-06-03.
 */
export function reverseDateCode(y: number, m: number, d: number): number {
  if (y === 1900 && m < 3) {
    const dt = Date.UTC(y, m - 1, d);
    const epoch = Date.UTC(1899, 11, 31);
    return Math.round((dt - epoch) / 86400000);
  }
  const dt = Date.UTC(y, m - 1, d);
  const epoch = Date.UTC(1899, 11, 30);
  return Math.round((dt - epoch) / 86400000);
}

/**
 * Cleans and recovers student NIS / NIPD.
 * If an NIS like 1606 was converted by Excel into a date like 1904-05-24, recovers 1606.
 */
export function cleanExcelNis(val: any): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return String(Math.round(val));
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = val.getMonth() + 1;
    const d = val.getDate();
    return String(reverseDateCode(y, m, d));
  }
  const str = String(val).trim();
  const mIso = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (mIso) {
    const y = parseInt(mIso[1], 10);
    const m = parseInt(mIso[2], 10);
    const d = parseInt(mIso[3], 10);
    if ((y >= 1900 && y <= 1920) || (y >= 2080 && y <= 2100)) {
      return String(reverseDateCode(y, m, d));
    }
  }
  return str;
}

/**
 * Cleans and recovers 4-digit birth year (Tahun Lahir Ayah, Tahun Lahir Ibu, Tahun Lahir Wali).
 * If a year like 1981 was converted by Excel into 1905-06-03, recovers 1981.
 * If a full date like 1981-05-20 was entered, extracts 1981.
 */
export function cleanExcelYear(val: any): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    if (val >= 1900 && val <= 2100) return String(Math.round(val));
    if (val > 0 && val < 1900) return String(Math.round(val));
    return '';
  }
  if (val instanceof Date) {
    const y = val.getFullYear();
    if (y >= 1930 && y <= 2030) return String(y);
    if (y >= 1900 && y <= 1920) {
      return String(reverseDateCode(y, val.getMonth() + 1, val.getDate()));
    }
    return String(y);
  }
  const str = String(val).trim();
  if (/^\d{4}$/.test(str)) return str;
  const mIso = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (mIso) {
    const y = parseInt(mIso[1], 10);
    const m = parseInt(mIso[2], 10);
    const d = parseInt(mIso[3], 10);
    if (y >= 1930) {
      return String(y);
    }
    if (y >= 1900 && y <= 1920) {
      return String(reverseDateCode(y, m, d));
    }
  }
  const mDmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (mDmy) {
    return mDmy[3];
  }
  return str;
}

/**
 * Cleans and recovers numeric fields that might have been mangled into dates (Kode Pos, BB, TB, LK, Anak Ke, dll.)
 */
export function cleanExcelNumericField(val: any): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return String(val);
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = val.getMonth() + 1;
    const d = val.getDate();
    return String(reverseDateCode(y, m, d));
  }
  const str = String(val).trim();
  const mIso = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (mIso) {
    const y = parseInt(mIso[1], 10);
    const m = parseInt(mIso[2], 10);
    const d = parseInt(mIso[3], 10);
    if ((y >= 1900 && y <= 1920) || (y >= 2080 && y <= 2100)) {
      return String(reverseDateCode(y, m, d));
    }
  }
  return str;
}

/**
 * Map raw row values into a typed Siswa record supporting full 66 Dapodik columns.
 */
export function mapRowToSiswa(row: string[], rowIndex: number, rawHeaders: string[] = []): Siswa {
  const getValue = (idx: number, fallback: string = '') => {
    return idx !== -1 && idx < row.length ? (row[idx] ?? '').toString().trim() : fallback;
  };

  const headersNormal = rawHeaders.map(normalizeHeader);

  // Find column index by exact header name, aliases, or default column position
  const findCol = (exactName: string, aliases: string[], defaultIndex: number): number => {
    if (headersNormal.length > 0) {
      const normExact = normalizeHeader(exactName);
      const exactIdx = headersNormal.indexOf(normExact);
      if (exactIdx !== -1) return exactIdx;
      for (const alias of aliases) {
        const aIdx = headersNormal.indexOf(normalizeHeader(alias));
        if (aIdx !== -1) return aIdx;
      }
    }
    return defaultIndex;
  };

  const idxNo = findCol('No', ['nomor', 'urut', 'no'], 0);
  const idxNama = findCol('Nama', ['namasiswa', 'namalengkap', 'namapesertadidik'], 1);
  const idxNipd = findCol('NIPD', ['nis', 'noinduk'], 2);
  const idxJk = findCol('JK', ['jeniskelamin', 'gender', 'l/p'], 3);
  const idxNisn = findCol('NISN', ['nonisn'], 4);
  const idxTempat = findCol('Tempat Lahir', ['tempat', 'tmplahir'], 5);
  const idxTanggal = findCol('Tanggal Lahir', ['tgllahir', 'tanggallahir'], 6);
  const idxNik = findCol('NIK', ['nonik', 'niksiswa', 'noktp'], 7);
  const idxAgama = findCol('Agama', ['kepercayaan'], 8);
  const idxAlamat = findCol('Alamat', ['alamatjalan', 'tempattinggal'], 9);
  const idxRt = findCol('RT', [], 10);
  const idxRw = findCol('RW', [], 11);
  const idxDusun = findCol('Dusun', ['kampung'], 12);
  const idxKelurahan = findCol('Kelurahan', ['desa'], 13);
  const idxKecamatan = findCol('Kecamatan', [], 14);
  const idxKodePos = findCol('Kode Pos', ['kodepos'], 15);
  const idxJenisTinggal = findCol('Jenis Tinggal', ['jenistinggal', 'tinggalbersama'], 16);
  const idxAlatTransportasi = findCol('Alat Transportasi', ['transportasi', 'kendaraan'], 17);
  const idxTelepon = findCol('Telepon', ['tlp', 'telp', 'notelp'], 18);
  const idxHp = findCol('HP', ['nohp', 'handphone', 'wa', 'nomorhp'], 19);
  const idxEmail = findCol('E-Mail', ['email', 'surel'], 20);
  const idxSkhun = findCol('SKHUN', ['noskhun'], 21);
  const idxPenerimaKps = findCol('Penerima KPS', ['kps', 'penerimakps'], 22);
  const idxNoKps = findCol('No. KPS', ['nokps', 'nomorkps'], 23);
  const idxNamaAyah = findCol('Nama Ayah', ['dataayah', 'ayah'], 24);
  const idxTahunAyah = findCol('Tahun Lahir ayah', ['thnlahirayah', 'tahunlahirayah', 'tahunlahir'], 25);
  const idxPendidikanAyah = findCol('Jenjang Pendidikan Ayah', ['pendidikanayah', 'pendidikanterakhirayah'], 26);
  const idxPekerjaanAyah = findCol('Pekerjaan Ayah', ['pekerjaan', 'pekerjaanayah'], 27);
  const idxPenghasilanAyah = findCol('Penghasilan Ayah', ['penghasilan', 'penghasilanayah', 'gajiayah'], 28);
  const idxNikAyah = findCol('NIK Ayah', ['nikayahkandung'], 29);
  const idxNamaIbu = findCol('nama Ibu', ['dataibu', 'ibu', 'namaibu'], 30);
  const idxTahunIbu = findCol('Tahun Lahir ibu', ['thnlahiribu', 'tahunlahiribu'], 31);
  const idxPendidikanIbu = findCol('Jenjang Pendidikan ibu', ['pendidikanibu', 'pendidikanterakhiribu'], 32);
  const idxPekerjaanIbu = findCol('Pekerjaan ibu', ['pekerjaanibu'], 33);
  const idxPenghasilanIbu = findCol('Penghasilan ibu', ['gajiibu', 'penghasilanibu'], 34);
  const idxNikIbu = findCol('NIK ibu', ['nikibu'], 35);
  const idxNamaWali = findCol('nama wali', ['datawali', 'wali', 'orangtua', 'namawali'], 36);
  const idxTahunWali = findCol('Tahun Lahir wali', ['thnlahirwali', 'tahunlahirwali'], 37);
  const idxPendidikanWali = findCol('Jenjang Pendidikan wali', ['pendidikanwali'], 38);
  const idxPekerjaanWali = findCol('Pekerjaan wali', ['pekerjaanwali'], 39);
  const idxPenghasilanWali = findCol('Penghasilan wali', ['penghasilanwali'], 40);
  const idxNikWali = findCol('NIK wali', ['nikwali'], 41);
  const idxRombel = findCol('Rombel Saat Ini', ['rombel', 'kelas', 'tingkat'], 42);
  const idxNoUn = findCol('No Peserta Ujian Nasional', ['noun', 'pesertaun'], 43);
  const idxNoIjazah = findCol('No Seri Ijazah', ['noijazah', 'seriijazah'], 44);
  const idxPenerimaKip = findCol('Penerima KIP', ['kip', 'penerimakip'], 45);
  const idxNomorKip = findCol('Nomor KIP', ['nokip'], 46);
  const idxNamaDiKip = findCol('Nama di KIP', ['namakip'], 47);
  const idxNomorKks = findCol('Nomor KKS', ['kks', 'nokks'], 48);
  const idxNoAkta = findCol('No Registrasi Akta Lahir', ['noakta', 'aktalahir', 'noaktalahir'], 49);
  const idxBank = findCol('Bank', ['namabank'], 50);
  const idxNoRekening = findCol('Nomor Rekening Bank', ['norek', 'norekening'], 51);
  const idxRekeningNama = findCol('Rekening Atas Nama', ['atasnama', 'namarekening'], 52);
  const idxLayakPip = findCol('Layak PIP (usulan dari sekolah)', ['layakpip', 'pip'], 53);
  const idxAlasanPip = findCol('Alasan Layak PIP', ['alasanpip'], 54);
  const idxKebutuhanKhusus = findCol('Kebutuhan Khusus', ['berkebutuhankhusus', 'abk'], 55);
  const idxSekolahAsal = findCol('Sekolah Asal', ['asalsekolah'], 56);
  const idxAnakKe = findCol('Anak ke-berapa', ['anakke'], 57);
  const idxLintang = findCol('Lintang', ['latitude'], 58);
  const idxBujur = findCol('Bujur', ['longitude'], 59);
  const idxNoKk = findCol('No KK', ['nokk', 'kartukeluarga'], 60);
  const idxBeratBadan = findCol('Berat Badan', ['bb', 'berat'], 61);
  const idxTinggiBadan = findCol('Tinggi Badan', ['tb', 'tinggi'], 62);
  const idxLingkarKepala = findCol('Lingkar Kepala', ['lk'], 63);
  const idxJmlSaudara = findCol('Jml. Saudara Kandung', ['saudarakandung', 'jmlsaudara'], 64);
  const idxJarakRumah = findCol('Jarak Rumah ke Sekolah (KM)', ['jarakrumah', 'jarak'], 65);

  const nama = getValue(idxNama, `Siswa ${rowIndex}`);
  const nisn = getValue(idxNisn, `S-${rowIndex}`);
  const rawNipd = getValue(idxNipd, `NIS-${rowIndex}`);
  const nipd = cleanExcelNis(rawNipd);
  const jkRaw = getValue(idxJk, 'L').toUpperCase();
  const jenisKelamin: 'L' | 'P' = jkRaw.startsWith('P') ? 'P' : 'L';
  const kelas = getValue(idxRombel, 'Belum Ditentukan');
  const tempatLahir = getValue(idxTempat, '-');
  const tanggalLahir = getValue(idxTanggal, '');
  const alamat = getValue(idxAlamat, '-');
  const namaAyah = getValue(idxNamaAyah, '');
  const namaIbu = getValue(idxNamaIbu, '');
  const namaWali = getValue(idxNamaWali, '');
  const wali = namaWali || namaAyah || namaIbu || '-';

  return {
    no: getValue(idxNo, String(rowIndex)),
    nama,
    nipd,
    nis: nipd,
    jenisKelamin,
    nisn,
    tempatLahir,
    tanggalLahir,
    nik: getValue(idxNik, ''),
    agama: getValue(idxAgama, ''),
    alamat,
    rt: cleanExcelNumericField(getValue(idxRt, '')),
    rw: cleanExcelNumericField(getValue(idxRw, '')),
    dusun: getValue(idxDusun, ''),
    kelurahan: getValue(idxKelurahan, ''),
    kecamatan: getValue(idxKecamatan, ''),
    kodePos: cleanExcelNumericField(getValue(idxKodePos, '')),
    jenisTinggal: getValue(idxJenisTinggal, ''),
    alatTransportasi: getValue(idxAlatTransportasi, ''),
    telepon: getValue(idxTelepon, ''),
    hp: getValue(idxHp, ''),
    email: getValue(idxEmail, ''),
    skhun: getValue(idxSkhun, ''),
    penerimaKps: getValue(idxPenerimaKps, ''),
    noKps: getValue(idxNoKps, ''),
    namaAyah,
    tahunLahirAyah: cleanExcelYear(getValue(idxTahunAyah, '')),
    pendidikanAyah: getValue(idxPendidikanAyah, ''),
    pekerjaanAyah: getValue(idxPekerjaanAyah, ''),
    penghasilanAyah: getValue(idxPenghasilanAyah, ''),
    nikAyah: getValue(idxNikAyah, ''),
    namaIbu,
    tahunLahirIbu: cleanExcelYear(getValue(idxTahunIbu, '')),
    pendidikanIbu: getValue(idxPendidikanIbu, ''),
    pekerjaanIbu: getValue(idxPekerjaanIbu, ''),
    penghasilanIbu: getValue(idxPenghasilanIbu, ''),
    nikIbu: getValue(idxNikIbu, ''),
    namaWali,
    wali,
    tahunLahirWali: cleanExcelYear(getValue(idxTahunWali, '')),
    pendidikanWali: getValue(idxPendidikanWali, ''),
    pekerjaanWali: getValue(idxPekerjaanWali, ''),
    penghasilanWali: getValue(idxPenghasilanWali, ''),
    nikWali: getValue(idxNikWali, ''),
    kelas,
    rombelSaatIni: kelas,
    noPesertaUn: getValue(idxNoUn, ''),
    noSeriIjazah: getValue(idxNoIjazah, ''),
    penerimaKip: getValue(idxPenerimaKip, ''),
    nomorKip: getValue(idxNomorKip, ''),
    namaDiKip: getValue(idxNamaDiKip, ''),
    nomorKks: getValue(idxNomorKks, ''),
    noRegistrasiAktaLahir: getValue(idxNoAkta, ''),
    bank: getValue(idxBank, ''),
    nomorRekeningBank: getValue(idxNoRekening, ''),
    rekeningAtasNama: getValue(idxRekeningNama, ''),
    layakPip: getValue(idxLayakPip, ''),
    alasanLayakPip: getValue(idxAlasanPip, ''),
    kebutuhanKhusus: getValue(idxKebutuhanKhusus, ''),
    sekolahAsal: getValue(idxSekolahAsal, ''),
    anakKe: cleanExcelNumericField(getValue(idxAnakKe, '')),
    lintang: getValue(idxLintang, ''),
    bujur: getValue(idxBujur, ''),
    noKk: getValue(idxNoKk, ''),
    beratBadan: cleanExcelNumericField(getValue(idxBeratBadan, '')),
    tinggiBadan: cleanExcelNumericField(getValue(idxTinggiBadan, '')),
    lingkarKepala: cleanExcelNumericField(getValue(idxLingkarKepala, '')),
    jmlSaudaraKandung: cleanExcelNumericField(getValue(idxJmlSaudara, '')),
    jarakRumahKm: cleanExcelNumericField(getValue(idxJarakRumah, '')),
    rowNumber: rowIndex + 1,
    rawRow: row,
    headers: rawHeaders,
  };
}

/**
 * Build array row to write/export for Siswa with 66 Dapodik columns.
 */
export function buildSiswaRow(student: Siswa): any[] {
  let row: any[] = [];
  if (student.rawRow && student.rawRow.length >= 66) {
    row = [...student.rawRow];
  } else if (student.rawRow && student.rawRow.length > 0) {
    row = [...student.rawRow];
    while (row.length < 66) row.push('');
  } else {
    row = Array(66).fill('');
  }

  if (student.no !== undefined && student.no !== '') row[0] = String(student.no);
  row[1] = student.nama || '';
  row[2] = student.nipd || student.nis || '';
  row[3] = student.jenisKelamin || 'L';
  row[4] = student.nisn || '';
  row[5] = student.tempatLahir || '-';
  row[6] = student.tanggalLahir || '';
  row[7] = student.nik || '';
  row[8] = student.agama || '';
  row[9] = student.alamat || '-';
  row[10] = student.rt || '';
  row[11] = student.rw || '';
  row[12] = student.dusun || '';
  row[13] = student.kelurahan || '';
  row[14] = student.kecamatan || '';
  row[15] = student.kodePos || '';
  row[16] = student.jenisTinggal || '';
  row[17] = student.alatTransportasi || '';
  row[18] = student.telepon || '';
  row[19] = student.hp || '';
  row[20] = student.email || '';
  row[21] = student.skhun || '';
  row[22] = student.penerimaKps || '';
  row[23] = student.noKps || '';
  row[24] = student.namaAyah || '';
  row[25] = student.tahunLahirAyah || '';
  row[26] = student.pendidikanAyah || '';
  row[27] = student.pekerjaanAyah || '';
  row[28] = student.penghasilanAyah || '';
  row[29] = student.nikAyah || '';
  row[30] = student.namaIbu || '';
  row[31] = student.tahunLahirIbu || '';
  row[32] = student.pendidikanIbu || '';
  row[33] = student.pekerjaanIbu || '';
  row[34] = student.penghasilanIbu || '';
  row[35] = student.nikIbu || '';
  row[36] = student.namaWali || student.wali || '';
  row[37] = student.tahunLahirWali || '';
  row[38] = student.pendidikanWali || '';
  row[39] = student.pekerjaanWali || '';
  row[40] = student.penghasilanWali || '';
  row[41] = student.nikWali || '';
  row[42] = student.rombelSaatIni || student.kelas || 'Belum Ditentukan';
  row[43] = student.noPesertaUn || '';
  row[44] = student.noSeriIjazah || '';
  row[45] = student.penerimaKip || '';
  row[46] = student.nomorKip || '';
  row[47] = student.namaDiKip || '';
  row[48] = student.nomorKks || '';
  row[49] = student.noRegistrasiAktaLahir || '';
  row[50] = student.bank || '';
  row[51] = student.nomorRekeningBank || '';
  row[52] = student.rekeningAtasNama || '';
  row[53] = student.layakPip || '';
  row[54] = student.alasanLayakPip || '';
  row[55] = student.kebutuhanKhusus || '';
  row[56] = student.sekolahAsal || '';
  row[57] = student.anakKe || '';
  row[58] = student.lintang || '';
  row[59] = student.bujur || '';
  row[60] = student.noKk || '';
  row[61] = student.beratBadan || '';
  row[62] = student.tinggiBadan || '';
  row[63] = student.lingkarKepala || '';
  row[64] = student.jmlSaudaraKandung || '';
  row[65] = student.jarakRumahKm || '';

  return row;
}

/**
 * Build array row to write/export for Guru with 51 Dapodik columns.
 */
export function buildGuruRow(teacher: Guru): any[] {
  let row: any[] = [];
  if (teacher.rawRow && teacher.rawRow.length >= 51) {
    row = [...teacher.rawRow];
  } else if (teacher.rawRow && teacher.rawRow.length > 0) {
    row = [...teacher.rawRow];
    while (row.length < 51) row.push('');
  } else {
    row = Array(51).fill('');
  }

  if (teacher.no !== undefined && teacher.no !== '') row[0] = String(teacher.no);
  row[1] = teacher.nama || '';
  row[2] = teacher.nuptk || '';
  row[3] = teacher.jenisKelamin || teacher.jk || 'L';
  row[4] = teacher.tempatLahir || '-';
  row[5] = teacher.tanggalLahir || '';
  row[6] = teacher.nip || '-';
  row[7] = teacher.statusKepegawaian || teacher.status || 'Honorer';
  row[8] = teacher.jenisPtk || 'Guru Kelas';
  row[9] = teacher.agama || '';
  row[10] = teacher.alamatJalan || teacher.alamat || '-';
  row[11] = teacher.rt || '';
  row[12] = teacher.rw || '';
  row[13] = teacher.namaDusun || '';
  row[14] = teacher.desaKelurahan || '';
  row[15] = teacher.kecamatan || '';
  row[16] = teacher.kodePos || '';
  row[17] = teacher.telepon || '';
  row[18] = teacher.hp || '';
  row[19] = teacher.email || '';
  row[20] = teacher.tugasTambahan || '';
  row[21] = teacher.skCpns || '';
  row[22] = teacher.tanggalCpns || '';
  row[23] = teacher.skPengangkatan || '';
  row[24] = teacher.tmtPengangkatan || '';
  row[25] = teacher.lembagaPengangkat || '';
  row[26] = teacher.pangkatGolongan || teacher.golongan || '';
  row[27] = teacher.sumberGaji || '';
  row[28] = teacher.namaIbuKandung || '';
  row[29] = teacher.statusPerkawinan || '';
  row[30] = teacher.namaSuamiIstri || '';
  row[31] = teacher.nipSuamiIstri || '';
  row[32] = teacher.pekerjaanSuamiIstri || '';
  row[33] = teacher.tmtPns || '';
  row[34] = teacher.lisensiKepsek || '';
  row[35] = teacher.diklatKepengawasan || '';
  row[36] = teacher.keahlianBraille || '';
  row[37] = teacher.keahlianBahasaIsyarat || '';
  row[38] = teacher.npwp || '';
  row[39] = teacher.namaWajibPajak || '';
  row[40] = teacher.kewarganegaraan || 'Indonesia';
  row[41] = teacher.bank || '';
  row[42] = teacher.nomorRekeningBank || '';
  row[43] = teacher.rekeningAtasNama || '';
  row[44] = teacher.nik || '';
  row[45] = teacher.noKk || '';
  row[46] = teacher.karpeg || '';
  row[47] = teacher.karisKarsu || '';
  row[48] = teacher.lintang || '';
  row[49] = teacher.bujur || '';
  row[50] = teacher.nuks || '';

  return row;
}

/**
 * Parse Waktu Absen timestamp into { tanggal: YYYY-MM-DD, waktu: HH:mm:ss, formatted, timestampMs }
 */
export function parseWaktuAbsen(waktuInput: any): { 
  tanggal: string; 
  waktu: string; 
  formatted: string;
  timestampMs?: number;
} {
  if (waktuInput === null || waktuInput === undefined || waktuInput === '') {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return { 
      tanggal: `${yyyy}-${mm}-${dd}`, 
      waktu: `${hh}:${min}:${ss}`, 
      formatted: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`,
      timestampMs: now.getTime()
    };
  }

  if (waktuInput instanceof Date) {
    if (!isNaN(waktuInput.getTime())) {
      const yyyy = waktuInput.getFullYear();
      const mm = String(waktuInput.getMonth() + 1).padStart(2, '0');
      const dd = String(waktuInput.getDate()).padStart(2, '0');
      const hh = String(waktuInput.getHours()).padStart(2, '0');
      const min = String(waktuInput.getMinutes()).padStart(2, '0');
      const ss = String(waktuInput.getSeconds()).padStart(2, '0');
      return {
        tanggal: `${yyyy}-${mm}-${dd}`,
        waktu: `${hh}:${min}:${ss}`,
        formatted: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`,
        timestampMs: waktuInput.getTime()
      };
    }
  }

  if (typeof waktuInput === 'number') {
    const dt = new Date(waktuInput);
    if (!isNaN(dt.getTime())) {
      const yyyy = dt.getFullYear();
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const dd = String(dt.getDate()).padStart(2, '0');
      const hh = String(dt.getHours()).padStart(2, '0');
      const min = String(dt.getMinutes()).padStart(2, '0');
      const ss = String(dt.getSeconds()).padStart(2, '0');
      return {
        tanggal: `${yyyy}-${mm}-${dd}`,
        waktu: `${hh}:${min}:${ss}`,
        formatted: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`,
        timestampMs: dt.getTime()
      };
    }
  }

  const str = String(waktuInput).trim();
  const dt = new Date(str);
  if (!isNaN(dt.getTime())) {
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const min = String(dt.getMinutes()).padStart(2, '0');
    const ss = String(dt.getSeconds()).padStart(2, '0');
    return {
      tanggal: `${yyyy}-${mm}-${dd}`,
      waktu: `${hh}:${min}:${ss}`,
      formatted: `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`,
      timestampMs: dt.getTime()
    };
  }

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return {
    tanggal: `${yyyy}-${mm}-${dd}`,
    waktu: '00:00:00',
    formatted: str || `${yyyy}-${mm}-${dd} 00:00:00`,
    timestampMs: now.getTime()
  };
}
