export interface Siswa {
  // Identitas Pokok
  no?: string | number;
  nama: string;
  nipd?: string;
  nis: string; // Alias of NIPD
  jenisKelamin: 'L' | 'P';
  nisn: string;
  tempatLahir: string;
  tanggalLahir: string;
  nik?: string;
  agama?: string;

  // Alamat & Tempat Tinggal
  alamat: string;
  rt?: string;
  rw?: string;
  dusun?: string;
  kelurahan?: string;
  kecamatan?: string;
  kodePos?: string;
  jenisTinggal?: string;
  alatTransportasi?: string;
  lintang?: string;
  bujur?: string;
  jarakRumahKm?: string;

  // Kontak & Komunikasi
  telepon?: string;
  hp?: string;
  email?: string;

  // Bantuan / KPS / KIP / PIP
  penerimaKps?: string;
  noKps?: string;
  penerimaKip?: string;
  nomorKip?: string;
  namaDiKip?: string;
  nomorKks?: string;
  layakPip?: string;
  alasanLayakPip?: string;
  bank?: string;
  nomorRekeningBank?: string;
  rekeningAtasNama?: string;

  // Data Ayah
  namaAyah?: string;
  tahunLahirAyah?: string;
  pendidikanAyah?: string;
  pekerjaanAyah?: string;
  penghasilanAyah?: string;
  nikAyah?: string;

  // Data Ibu
  namaIbu?: string;
  tahunLahirIbu?: string;
  pendidikanIbu?: string;
  pekerjaanIbu?: string;
  penghasilanIbu?: string;
  nikIbu?: string;

  // Data Wali
  namaWali?: string;
  wali: string; // Alias / fallback for wali
  tahunLahirWali?: string;
  pendidikanWali?: string;
  pekerjaanWali?: string;
  penghasilanWali?: string;
  nikWali?: string;

  // Akademik & Rombel
  skhun?: string;
  kelas: string; // Alias of rombelSaatIni
  rombelSaatIni?: string;
  noPesertaUn?: string;
  noSeriIjazah?: string;
  sekolahAsal?: string;

  // Dokumen & Data Tambahan
  noRegistrasiAktaLahir?: string;
  noKk?: string;
  kebutuhanKhusus?: string;
  anakKe?: string;
  beratBadan?: string;
  tinggiBadan?: string;
  lingkarKepala?: string;
  jmlSaudaraKandung?: string;

  // Metadata internal
  rowNumber?: number; // Row index in Google Sheets (1-based)
  rawRow?: string[];
  headers?: string[];
}

export const DAPODIK_SISWA_HEADERS = [
  'No',
  'Nama',
  'NIPD',
  'JK',
  'NISN',
  'Tempat Lahir',
  'Tanggal Lahir',
  'NIK',
  'Agama',
  'Alamat',
  'RT',
  'RW',
  'Dusun',
  'Kelurahan',
  'Kecamatan',
  'Kode Pos',
  'Jenis Tinggal',
  'Alat Transportasi',
  'Telepon',
  'HP',
  'E-Mail',
  'SKHUN',
  'Penerima KPS',
  'No. KPS',
  'Nama Ayah',
  'Tahun Lahir ayah',
  'Jenjang Pendidikan Ayah',
  'Pekerjaan Ayah',
  'Penghasilan Ayah',
  'NIK Ayah',
  'nama Ibu',
  'Tahun Lahir ibu',
  'Jenjang Pendidikan ibu',
  'Pekerjaan ibu',
  'Penghasilan ibu',
  'NIK ibu',
  'nama wali',
  'Tahun Lahir wali',
  'Jenjang Pendidikan wali',
  'Pekerjaan wali',
  'Penghasilan wali',
  'NIK wali',
  'Rombel Saat Ini',
  'No Peserta Ujian Nasional',
  'No Seri Ijazah',
  'Penerima KIP',
  'Nomor KIP',
  'Nama di KIP',
  'Nomor KKS',
  'No Registrasi Akta Lahir',
  'Bank',
  'Nomor Rekening Bank',
  'Rekening Atas Nama',
  'Layak PIP (usulan dari sekolah)',
  'Alasan Layak PIP',
  'Kebutuhan Khusus',
  'Sekolah Asal',
  'Anak ke-berapa',
  'Lintang',
  'Bujur',
  'No KK',
  'Berat Badan',
  'Tinggi Badan',
  'Lingkar Kepala',
  'Jml. Saudara Kandung',
  'Jarak Rumah ke Sekolah (KM)',
] as const;

export interface DapodikFieldMeta {
  index: number;
  colLetter: string;
  header: string;
  propName: keyof Siswa;
  category: 'identitas' | 'alamat' | 'kontak' | 'ayah' | 'ibu' | 'wali' | 'akademik' | 'bantuan' | 'periodik';
  categoryTitle: string;
  iconName?: string;
  placeholder?: string;
}

export const DAPODIK_FIELDS_META: DapodikFieldMeta[] = [
  { index: 0, colLetter: 'A', header: 'No', propName: 'no', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 1, colLetter: 'B', header: 'Nama', propName: 'nama', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 2, colLetter: 'C', header: 'NIPD', propName: 'nipd', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 3, colLetter: 'D', header: 'JK', propName: 'jenisKelamin', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 4, colLetter: 'E', header: 'NISN', propName: 'nisn', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 5, colLetter: 'F', header: 'Tempat Lahir', propName: 'tempatLahir', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 6, colLetter: 'G', header: 'Tanggal Lahir', propName: 'tanggalLahir', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 7, colLetter: 'H', header: 'NIK', propName: 'nik', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 8, colLetter: 'I', header: 'Agama', propName: 'agama', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 9, colLetter: 'J', header: 'Alamat', propName: 'alamat', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 10, colLetter: 'K', header: 'RT', propName: 'rt', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 11, colLetter: 'L', header: 'RW', propName: 'rw', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 12, colLetter: 'M', header: 'Dusun', propName: 'dusun', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 13, colLetter: 'N', header: 'Kelurahan', propName: 'kelurahan', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 14, colLetter: 'O', header: 'Kecamatan', propName: 'kecamatan', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 15, colLetter: 'P', header: 'Kode Pos', propName: 'kodePos', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 16, colLetter: 'Q', header: 'Jenis Tinggal', propName: 'jenisTinggal', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 17, colLetter: 'R', header: 'Alat Transportasi', propName: 'alatTransportasi', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 18, colLetter: 'S', header: 'Telepon', propName: 'telepon', category: 'kontak', categoryTitle: 'Kontak & Komunikasi' },
  { index: 19, colLetter: 'T', header: 'HP', propName: 'hp', category: 'kontak', categoryTitle: 'Kontak & Komunikasi' },
  { index: 20, colLetter: 'U', header: 'E-Mail', propName: 'email', category: 'kontak', categoryTitle: 'Kontak & Komunikasi' },
  { index: 21, colLetter: 'V', header: 'SKHUN', propName: 'skhun', category: 'akademik', categoryTitle: 'Akademik & Rombel' },
  { index: 22, colLetter: 'W', header: 'Penerima KPS', propName: 'penerimaKps', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 23, colLetter: 'X', header: 'No. KPS', propName: 'noKps', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 24, colLetter: 'Y', header: 'Nama Ayah', propName: 'namaAyah', category: 'ayah', categoryTitle: 'Data Ayah Kandung' },
  { index: 25, colLetter: 'Z', header: 'Tahun Lahir ayah', propName: 'tahunLahirAyah', category: 'ayah', categoryTitle: 'Data Ayah Kandung' },
  { index: 26, colLetter: 'AA', header: 'Jenjang Pendidikan Ayah', propName: 'pendidikanAyah', category: 'ayah', categoryTitle: 'Data Ayah Kandung' },
  { index: 27, colLetter: 'AB', header: 'Pekerjaan Ayah', propName: 'pekerjaanAyah', category: 'ayah', categoryTitle: 'Data Ayah Kandung' },
  { index: 28, colLetter: 'AC', header: 'Penghasilan Ayah', propName: 'penghasilanAyah', category: 'ayah', categoryTitle: 'Data Ayah Kandung' },
  { index: 29, colLetter: 'AD', header: 'NIK Ayah', propName: 'nikAyah', category: 'ayah', categoryTitle: 'Data Ayah Kandung' },
  { index: 30, colLetter: 'AE', header: 'nama Ibu', propName: 'namaIbu', category: 'ibu', categoryTitle: 'Data Ibu Kandung' },
  { index: 31, colLetter: 'AF', header: 'Tahun Lahir ibu', propName: 'tahunLahirIbu', category: 'ibu', categoryTitle: 'Data Ibu Kandung' },
  { index: 32, colLetter: 'AG', header: 'Jenjang Pendidikan ibu', propName: 'pendidikanIbu', category: 'ibu', categoryTitle: 'Data Ibu Kandung' },
  { index: 33, colLetter: 'AH', header: 'Pekerjaan ibu', propName: 'pekerjaanIbu', category: 'ibu', categoryTitle: 'Data Ibu Kandung' },
  { index: 34, colLetter: 'AI', header: 'Penghasilan ibu', propName: 'penghasilanIbu', category: 'ibu', categoryTitle: 'Data Ibu Kandung' },
  { index: 35, colLetter: 'AJ', header: 'NIK ibu', propName: 'nikIbu', category: 'ibu', categoryTitle: 'Data Ibu Kandung' },
  { index: 36, colLetter: 'AK', header: 'nama wali', propName: 'namaWali', category: 'wali', categoryTitle: 'Data Wali' },
  { index: 37, colLetter: 'AL', header: 'Tahun Lahir wali', propName: 'tahunLahirWali', category: 'wali', categoryTitle: 'Data Wali' },
  { index: 38, colLetter: 'AM', header: 'Jenjang Pendidikan wali', propName: 'pendidikanWali', category: 'wali', categoryTitle: 'Data Wali' },
  { index: 39, colLetter: 'AN', header: 'Pekerjaan wali', propName: 'pekerjaanWali', category: 'wali', categoryTitle: 'Data Wali' },
  { index: 40, colLetter: 'AO', header: 'Penghasilan wali', propName: 'penghasilanWali', category: 'wali', categoryTitle: 'Data Wali' },
  { index: 41, colLetter: 'AP', header: 'NIK wali', propName: 'nikWali', category: 'wali', categoryTitle: 'Data Wali' },
  { index: 42, colLetter: 'AQ', header: 'Rombel Saat Ini', propName: 'rombelSaatIni', category: 'akademik', categoryTitle: 'Akademik & Rombel' },
  { index: 43, colLetter: 'AR', header: 'No Peserta Ujian Nasional', propName: 'noPesertaUn', category: 'akademik', categoryTitle: 'Akademik & Rombel' },
  { index: 44, colLetter: 'AS', header: 'No Seri Ijazah', propName: 'noSeriIjazah', category: 'akademik', categoryTitle: 'Akademik & Rombel' },
  { index: 45, colLetter: 'AT', header: 'Penerima KIP', propName: 'penerimaKip', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 46, colLetter: 'AU', header: 'Nomor KIP', propName: 'nomorKip', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 47, colLetter: 'AV', header: 'Nama di KIP', propName: 'namaDiKip', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 48, colLetter: 'AW', header: 'Nomor KKS', propName: 'nomorKks', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 49, colLetter: 'AX', header: 'No Registrasi Akta Lahir', propName: 'noRegistrasiAktaLahir', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 50, colLetter: 'AY', header: 'Bank', propName: 'bank', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 51, colLetter: 'AZ', header: 'Nomor Rekening Bank', propName: 'nomorRekeningBank', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 52, colLetter: 'BA', header: 'Rekening Atas Nama', propName: 'rekeningAtasNama', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 53, colLetter: 'BB', header: 'Layak PIP (usulan dari sekolah)', propName: 'layakPip', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 54, colLetter: 'BC', header: 'Alasan Layak PIP', propName: 'alasanLayakPip', category: 'bantuan', categoryTitle: 'Bantuan Sosial & PIP' },
  { index: 55, colLetter: 'BD', header: 'Kebutuhan Khusus', propName: 'kebutuhanKhusus', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 56, colLetter: 'BE', header: 'Sekolah Asal', propName: 'sekolahAsal', category: 'akademik', categoryTitle: 'Akademik & Rombel' },
  { index: 57, colLetter: 'BF', header: 'Anak ke-berapa', propName: 'anakKe', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 58, colLetter: 'BG', header: 'Lintang', propName: 'lintang', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 59, colLetter: 'BH', header: 'Bujur', propName: 'bujur', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
  { index: 60, colLetter: 'BI', header: 'No KK', propName: 'noKk', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 61, colLetter: 'BJ', header: 'Berat Badan', propName: 'beratBadan', category: 'periodik', categoryTitle: 'Data Periodik & Fisik' },
  { index: 62, colLetter: 'BK', header: 'Tinggi Badan', propName: 'tinggiBadan', category: 'periodik', categoryTitle: 'Data Periodik & Fisik' },
  { index: 63, colLetter: 'BL', header: 'Lingkar Kepala', propName: 'lingkarKepala', category: 'periodik', categoryTitle: 'Data Periodik & Fisik' },
  { index: 64, colLetter: 'BM', header: 'Jml. Saudara Kandung', propName: 'jmlSaudaraKandung', category: 'identitas', categoryTitle: 'Identitas Siswa' },
  { index: 65, colLetter: 'BN', header: 'Jarak Rumah ke Sekolah (KM)', propName: 'jarakRumahKm', category: 'alamat', categoryTitle: 'Alamat & Domisili' },
];

export interface DapodikGuruFieldMeta {
  index: number;
  colLetter: string;
  header: string;
  propName: keyof Guru;
  category: 'identitas' | 'kepegawaian' | 'kontak' | 'keluarga' | 'kompetensi' | 'keuangan';
  categoryTitle: string;
  placeholder?: string;
}

export const DAPODIK_GURU_HEADERS = [
  'No',
  'Nama',
  'NUPTK',
  'JK',
  'Tempat Lahir',
  'Tanggal Lahir',
  'NIP',
  'Status Kepegawaian',
  'Jenis PTK',
  'Agama',
  'Alamat Jalan',
  'RT',
  'RW',
  'Nama Dusun',
  'Desa/Kelurahan',
  'Kecamatan',
  'Kode Pos',
  'Telepon',
  'HP',
  'Email',
  'Tugas Tambahan',
  'SK CPNS',
  'Tanggal CPNS',
  'SK Pengangkatan',
  'TMT Pengangkatan',
  'Lembaga Pengangkatan',
  'Pangkat Golongan',
  'Sumber Gaji',
  'Nama Ibu Kandung',
  'Status Perkawinan',
  'Nama Suami/Istri',
  'NIP Suami/Istri',
  'Pekerjaan Suami/Istri',
  'TMT PNS',
  'Sudah Lisensi Kepala Sekolah',
  'Pernah Diklat Kepengawasan',
  'Keahlian Braille',
  'Keahlian Bahasa Isyarat',
  'NPWP',
  'Nama Wajib Pajak',
  'Kewarganegaraan',
  'Bank',
  'Nomor Rekening Bank',
  'Rekening Atas Nama',
  'NIK',
  'No KK',
  'Karpeg',
  'Karis/Karsu',
  'Lintang',
  'Bujur',
  'NUKS',
] as const;

export const DAPODIK_GURU_FIELDS_META: DapodikGuruFieldMeta[] = [
  { index: 0, colLetter: 'A', header: 'No', propName: 'no', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 1, colLetter: 'B', header: 'Nama', propName: 'nama', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 2, colLetter: 'C', header: 'NUPTK', propName: 'nuptk', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 3, colLetter: 'D', header: 'JK', propName: 'jenisKelamin', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 4, colLetter: 'E', header: 'Tempat Lahir', propName: 'tempatLahir', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 5, colLetter: 'F', header: 'Tanggal Lahir', propName: 'tanggalLahir', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 6, colLetter: 'G', header: 'NIP', propName: 'nip', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 7, colLetter: 'H', header: 'Status Kepegawaian', propName: 'statusKepegawaian', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 8, colLetter: 'I', header: 'Jenis PTK', propName: 'jenisPtk', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 9, colLetter: 'J', header: 'Agama', propName: 'agama', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 10, colLetter: 'K', header: 'Alamat Jalan', propName: 'alamatJalan', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 11, colLetter: 'L', header: 'RT', propName: 'rt', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 12, colLetter: 'M', header: 'RW', propName: 'rw', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 13, colLetter: 'N', header: 'Nama Dusun', propName: 'namaDusun', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 14, colLetter: 'O', header: 'Desa/Kelurahan', propName: 'desaKelurahan', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 15, colLetter: 'P', header: 'Kecamatan', propName: 'kecamatan', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 16, colLetter: 'Q', header: 'Kode Pos', propName: 'kodePos', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 17, colLetter: 'R', header: 'Telepon', propName: 'telepon', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 18, colLetter: 'S', header: 'HP', propName: 'hp', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 19, colLetter: 'T', header: 'Email', propName: 'email', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 20, colLetter: 'U', header: 'Tugas Tambahan', propName: 'tugasTambahan', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 21, colLetter: 'V', header: 'SK CPNS', propName: 'skCpns', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 22, colLetter: 'W', header: 'Tanggal CPNS', propName: 'tanggalCpns', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 23, colLetter: 'X', header: 'SK Pengangkatan', propName: 'skPengangkatan', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 24, colLetter: 'Y', header: 'TMT Pengangkatan', propName: 'tmtPengangkatan', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 25, colLetter: 'Z', header: 'Lembaga Pengangkatan', propName: 'lembagaPengangkatan', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 26, colLetter: 'AA', header: 'Pangkat Golongan', propName: 'pangkatGolongan', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 27, colLetter: 'AB', header: 'Sumber Gaji', propName: 'sumberGaji', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 28, colLetter: 'AC', header: 'Nama Ibu Kandung', propName: 'namaIbuKandung', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 29, colLetter: 'AD', header: 'Status Perkawinan', propName: 'statusPerkawinan', category: 'keluarga', categoryTitle: 'Keluarga & Pasangan' },
  { index: 30, colLetter: 'AE', header: 'Nama Suami/Istri', propName: 'namaSuamiIstri', category: 'keluarga', categoryTitle: 'Keluarga & Pasangan' },
  { index: 31, colLetter: 'AF', header: 'NIP Suami/Istri', propName: 'nipSuamiIstri', category: 'keluarga', categoryTitle: 'Keluarga & Pasangan' },
  { index: 32, colLetter: 'AG', header: 'Pekerjaan Suami/Istri', propName: 'pekerjaanSuamiIstri', category: 'keluarga', categoryTitle: 'Keluarga & Pasangan' },
  { index: 33, colLetter: 'AH', header: 'TMT PNS', propName: 'tmtPns', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 34, colLetter: 'AI', header: 'Sudah Lisensi Kepala Sekolah', propName: 'sudahLisensiKepalaSekolah', category: 'kompetensi', categoryTitle: 'Kompetensi & Lisensi' },
  { index: 35, colLetter: 'AJ', header: 'Pernah Diklat Kepengawasan', propName: 'pernahDiklatKepengawasan', category: 'kompetensi', categoryTitle: 'Kompetensi & Lisensi' },
  { index: 36, colLetter: 'AK', header: 'Keahlian Braille', propName: 'keahlianBraille', category: 'kompetensi', categoryTitle: 'Kompetensi & Lisensi' },
  { index: 37, colLetter: 'AL', header: 'Keahlian Bahasa Isyarat', propName: 'keahlianBahasaIsyarat', category: 'kompetensi', categoryTitle: 'Kompetensi & Lisensi' },
  { index: 38, colLetter: 'AM', header: 'NPWP', propName: 'npwp', category: 'keuangan', categoryTitle: 'Pajak & Rekening Bank' },
  { index: 39, colLetter: 'AN', header: 'Nama Wajib Pajak', propName: 'namaWajibPajak', category: 'keuangan', categoryTitle: 'Pajak & Rekening Bank' },
  { index: 40, colLetter: 'AO', header: 'Kewarganegaraan', propName: 'kewarganegaraan', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 41, colLetter: 'AP', header: 'Bank', propName: 'bank', category: 'keuangan', categoryTitle: 'Pajak & Rekening Bank' },
  { index: 42, colLetter: 'AQ', header: 'Nomor Rekening Bank', propName: 'nomorRekeningBank', category: 'keuangan', categoryTitle: 'Pajak & Rekening Bank' },
  { index: 43, colLetter: 'AR', header: 'Rekening Atas Nama', propName: 'rekeningAtasNama', category: 'keuangan', categoryTitle: 'Pajak & Rekening Bank' },
  { index: 44, colLetter: 'AS', header: 'NIK', propName: 'nik', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 45, colLetter: 'AT', header: 'No KK', propName: 'noKk', category: 'identitas', categoryTitle: 'Identitas & Biodata' },
  { index: 46, colLetter: 'AU', header: 'Karpeg', propName: 'karpeg', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 47, colLetter: 'AV', header: 'Karis/Karsu', propName: 'karisKarsu', category: 'kepegawaian', categoryTitle: 'Kepegawaian & Tugas' },
  { index: 48, colLetter: 'AW', header: 'Lintang', propName: 'lintang', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 49, colLetter: 'AX', header: 'Bujur', propName: 'bujur', category: 'kontak', categoryTitle: 'Alamat & Kontak' },
  { index: 50, colLetter: 'AY', header: 'NUKS', propName: 'nuks', category: 'kompetensi', categoryTitle: 'Kompetensi & Lisensi' },
];

export interface Guru {
  // 1. Identitas & Biodata
  no?: string | number;
  nama: string;
  gelarDepan?: string;
  gelarBelakang?: string;
  nuptk?: string;
  jenisKelamin: 'L' | 'P';
  jk?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  agama?: string;
  namaIbuKandung?: string;
  kewarganegaraan?: string;
  nik?: string;
  noKk?: string;

  // 2. Kepegawaian & Tugas
  nip: string;
  statusKepegawaian?: string;
  status: string; // e.g. PNS, GTT, Honorer (synced with statusKepegawaian)
  jenisPtk: string;
  tugasTambahan?: string;
  skCpns?: string;
  tanggalCpns?: string;
  skPengangkatan?: string;
  tmtPengangkatan?: string;
  lembagaPengangkatan?: string;
  lembagaPengangkat?: string; // alias
  pangkatGolongan?: string;
  golongan: string; // alias for backwards-compat (synced with pangkatGolongan)
  sumberGaji?: string;
  tmtPns?: string;
  karpeg?: string;
  karisKarsu?: string;

  // 3. Alamat & Kontak
  alamatJalan?: string;
  alamat?: string; // alias
  rt?: string;
  rw?: string;
  namaDusun?: string;
  desaKelurahan?: string;
  kecamatan?: string;
  kodePos?: string;
  telepon: string;
  hp?: string;
  email?: string;
  lintang?: string;
  bujur?: string;

  // 4. Data Pasangan / Keluarga
  statusPerkawinan?: string;
  namaSuamiIstri?: string;
  nipSuamiIstri?: string;
  pekerjaanSuamiIstri?: string;

  // 5. Kompetensi & Lisensi
  sudahLisensiKepalaSekolah?: string;
  lisensiKepsek?: string; // alias
  pernahDiklatKepengawasan?: string;
  diklatKepengawasan?: string; // alias
  keahlianBraille?: string;
  keahlianBahasaIsyarat?: string;
  nuks?: string;

  // 6. Pajak & Rekening Bank
  npwp?: string;
  namaWajibPajak?: string;
  bank?: string;
  nomorRekeningBank?: string;
  rekeningAtasNama?: string;

  // 7. Status Keaktifan & Riwayat (Aktif, Mutasi, Pensiun, Berhenti)
  statusKeaktifan?: StatusKeaktifanGuru | string;
  tanggalStatus?: string; // Tgl mutasi / TMT pensiun / tgl berhenti
  alasanStatus?: string; // Alasan
  sekolahTujuan?: string; // Khusus mutasi: Sekolah / Instansi tujuan
  keteranganStatus?: string; // Keterangan tambahan / purna tugas
  skStatus?: string; // Nomor SK Mutasi / SK Pensiun / Surat Pemberhentian
  arsipSkLink?: string; // Link arsip dokumen digital

  // Metadata internal
  rowNumber?: number; // Row index in Google Sheets (1-based)
  rawRow?: string[];
  headers?: string[];
}

export type StatusKeaktifanGuru = 'Aktif' | 'Mutasi' | 'Pensiun' | 'Berhenti';

export interface SuratMasuk {
  noAgenda: string;
  noSurat: string;
  tanggalSurat: string;
  tanggalDiterima: string;
  pengirim: string;
  perihal: string;
  disposisi: string;
  status: string; // e.g. Proses, Selesai, Arsip
  arsipLink: string;
  rowNumber?: number;
  rawRow?: string[];
  createdBy?: string;
}

export interface SuratKeluar {
  noAgenda: string;
  noSurat: string;
  tanggalSurat: string;
  tanggalDikirim: string;
  penerima: string;
  perihal: string;
  pembuat: string; // pengonsep
  status: string; // e.g. Draft, Terkirim, Arsip
  arsipLink: string;
  rowNumber?: number;
  rawRow?: string[];
  createdBy?: string;
}

export interface ValidationError {
  id: string;
  type: 'siswa' | 'guru' | 'surat_masuk' | 'surat_keluar';
  entityId: string; // NISN or NIP or No. Agenda
  entityName: string;
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface AiInsight {
  summary: string;
  recommendations: string[];
  trends: {
    title: string;
    description: string;
    impact: 'positive' | 'neutral' | 'negative';
  }[];
}

export type AppUserRole = 'Superadmin' | 'Admin' | 'Kepala Sekolah' | 'Guru';

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: AppUserRole;
  createdAt: string;
  allowedMenus?: string[];
}

export interface AuditLog {
  id?: string;
  timestamp?: string;      // Waktu kejadian (ISO atau format tanggal)
  userEmail: string;      // Email pengguna yang melakukan perubahan
  action: string;         // 'TAMBAH' | 'UBAH' | 'HAPUS'
  category?: string;       // 'SISWA' | 'GURU' | 'SURAT_MASUK' | 'SURAT_KELUAR'
  detail?: string;         // Deskripsi lengkap perubahan
  details?: string;
  rowNumber?: number;
  ipAddress?: string;
}

export interface TabunganAccount {
  nisn: string;
  namaSiswa: string;
  kelas: string;
  saldo: number;
  totalSetor: number;
  totalTarik: number;
}

export interface TransaksiTabungan {
  id: string;
  nisn: string;
  namaSiswa: string;
  tipe: 'setor' | 'tarik';
  jumlah: number;
  kategori: string;
  keterangan: string;
  tanggal: string;
  petugas: string;
}

export interface TargetTabungan {
  id: string;
  nisn: string;
  namaTarget: string;
  nominalTarget: number;
  nominalTerkumpul: number;
  tenggatWaktu: string;
  status: 'aktif' | 'tercapai';
}

export interface Kehadiran {
  id: string; // ID_Log
  idLog?: string; // ID_Log
  npsn: string; // NPSN Sekolah (e.g. 20530923)
  nisn: string; // UID_NISN (NISN atau UID RFID)
  uidNisn?: string; // UID_NISN
  nama: string; // Nama Lengkap
  kelas: string; // Kelas (1-6 / Guru)
  waktuTimestamp?: string | number; // Waktu_Timestamp (epoch ms atau string timestamp)
  waktuAbsen: string; // Waktu Absen (formatted human-readable timestamp)
  timestampMs?: number; // Epoch unix timestamp in milliseconds
  tanggal: string; // Tanggal (YYYY-MM-DD)
  bulan?: string; // Bulan (YYYY-MM atau nama bulan)
  waktu?: string; // Jam/Waktu (HH:mm:ss)
  tipe: 'MASUK' | 'PULANG' | string; // Tipe (MASUK/PULANG)
  status: 'Hadir' | 'Terlambat' | 'Ijin' | 'Izin' | 'Sakit' | 'Alpa' | string; // Status
  sesi?: string; // Sesi (e.g. Pagi, Siang, Sesi 1, Gerbang Utama)
  sesiLokasi?: string; // Nama Sesi / Lokasi QR
  iddevice?: string; // iddevice (e.g. DEV-01, ESP32-SCANNER, WEB_APP)
  idDevice?: string;
  namaSekolah?: string; // Nama Sekolah
  role?: string; // 'Siswa' | 'Guru'
  keterangan?: string;
  createdAt?: string;
  rowNumber?: number;
  rawRow?: string[];
  isAuto?: boolean;
  studentNisn?: string;
  uid?: string;
}

export interface HariLibur {
  id: string; // FORMAT: ZAN_XXXX (4 digit angka unik, misal: ZAN_1024)
  nama: string; // Nama Hari Libur
  tanggal: string; // YYYY-MM-DD
  npsn: string; // Default: 20530923
  keterangan: string; // Keterangan tambahan
  createdAt?: string;
}

export type TipeMutasi = 'MASUK' | 'KELUAR';
export type StatusMutasi = 'Selesai' | 'Proses' | 'Diterima' | 'Dibatalkan';

export interface MutasiSiswa {
  id: string; // Unique ID: MUT-IN-YYYYMMDD-XXXX atau MUT-OUT-YYYYMMDD-XXXX
  tipe: TipeMutasi;
  tanggalMutasi: string; // YYYY-MM-DD
  nisn: string;
  nis: string;
  namaSiswa: string;
  jenisKelamin: 'L' | 'P';
  kelas: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  namaWali?: string;
  alamat?: string;
  
  // Mutasi Masuk (Asal Sekolah)
  sekolahAsal?: string;
  npsnSekolahAsal?: string;
  kabupatenAsal?: string;
  provinsiAsal?: string;

  // Mutasi Keluar (Tujuan Sekolah)
  sekolahTujuan?: string;
  npsnSekolahTujuan?: string;
  kabupatenTujuan?: string;
  provinsiTujuan?: string;

  // Legalitas & Administrasi
  noSurat: string; // Nomor Surat Keterangan Pindah / No Rekomendasi
  alasan: string; // Ikut Orang Tua, Pindah Domisili, dsb.
  status: StatusMutasi;
  keterangan?: string;
  petugas: string; // Nama staf / admin yang mencatat
  berkasLampiran?: string[]; // Daftar berkas yang sudah dilengkapi
  
  createdAt: string;
  updatedAt?: string;
  rowNumber?: number; // Row index in Google Sheets (1-based)
  rawRow?: string[];
}

export interface SanitasiKieRow {
  variabel: string;
  guru: boolean;
  ruangKelas: boolean;
  toilet: boolean;
  selasar: boolean;
  ruangUks: boolean;
  kantin: boolean;
}

export interface SanitasiSekolah {
  // SDG (31-42)
  sumberAir: string;
  sumberAirMinum: string;
  kecukupanAirBersih: string;
  jambanBerkebutuhanKhusus: string;
  tipeJamban: string;
  pembalutCadangan: string;
  hariCuciTanganBerkelompok: string;
  jumlahTempatCuciTangan: string;
  jumlahTempatCuciTanganRusak: string;
  sabunAirMengalir: string;
  saluranPembuanganAirLimbah: string;
  pernahMengurasTangkiSeptik: string;

  // Stratifikasi UKS (43-50)
  selokanHindariGenangan: string;
  tempatSampahSetiapKelas: string;
  tempatSampahTertutupJambanPerempuan: string;
  cerminJambanPerempuan: string;
  tpsTertutup: string;
  sampahDiangkutRutin: string;
  anggaranPemeliharaanSanitasi: string;
  kegiatanRutinSiswaSanitasi: string;

  // Kemitraan (51)
  kemitraanPemda: boolean;
  kemitraanSwasta: boolean;
  kemitraanPuskesmas: boolean;
  kemitraanNonPemerintah: boolean;

  // Jamban (52-53)
  jambanLayakL: string;
  jambanLayakP: string;
  jambanLayakBersama: string;
  jambanRusakL: string;
  jambanRusakP: string;
  jambanRusakBersama: string;

  // Kegiatan & Media KIE (53-57)
  kie: SanitasiKieRow[];
}

export interface ProfilSekolah {
  // Identitas Satuan Pendidikan
  namaSekolah: string;
  npsn: string;
  nss: string;
  bentukPendidikan: string;
  statusSekolah: string;
  akreditasi: string;
  kurikulum: string;
  tahunPelajaran: string;
  semester: string;
  skPendirian: string;
  tanggalSkPendirian: string;
  skIzinOperasional: string;
  tanggalSkIzinOperasional: string;
  statusKepemilikan?: string;
  kebutuhanKhususDilayani?: string;
  waktuPenyelenggaraan: string;
  bersediaMenerimaBos?: string;
  sertifikasiIso?: string;
  mbs: string;
  sumberListrik: string;
  dayaListrik?: string;
  aksesInternet: string;
  luasTanah: string;

  // Data Pelengkap: Rekening & Perpajakan
  nomorRekening?: string;
  namaBank?: string;
  cabangBank?: string;
  rekeningAtasNama?: string;
  iuranTahunan?: string;
  iuranBulanan?: string;
  namaWajibPajak?: string;
  npwp?: string;

  // Alamat & Lokasi
  alamatJalan: string;
  rt: string;
  rw: string;
  dusun: string;
  desaKelurahan: string;
  kecamatan: string;
  kabupatenKota: string;
  provinsi: string;
  negara?: string;
  kodePos: string;
  lintang: string;
  bujur: string;

  // Kontak & Digital
  telepon: string;
  fax: string;
  email: string;
  website: string;

  // Sanitasi
  sanitasi?: SanitasiSekolah;

  // Kepemimpinan & Kop / TTD Kepala Sekolah
  instansiInduk: string;
  dinasPendidikan: string;
  kopNamaSekolah?: string;
  kopAlamat?: string;
  kopKontak?: string;
  kopLogoKiriDataUrl?: string;
  kopLogoKananDataUrl?: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  pangkatKepalaSekolah: string;
  jabatanPenandatangan: string;
  kotaTandaTangan: string;
  tanggalTandaTangan: string; // YYYY-MM-DD

  // Metadata
  updatedAt?: string;
  sumberData?: 'Manual' | 'Dapodik';
  profileSeedVersion?: number;
}

export interface RombelRingkas {
  id: string;
  nama: string;
  tingkat: string;
  waliKelas: string;
  kurikulum: string;
  ruang: string;
  jumlahAnggota: number;
  sumber: 'Dapodik' | 'Master Siswa' | 'Manual';
}
