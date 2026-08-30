export interface Siswa {
  nisn: string;
  nis: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  kelas: string;
  tempatLahir: string;
  tanggalLahir: string;
  alamat: string;
  wali: string;
  rowNumber?: number; // Row index in Google Sheets (1-based)
  rawRow?: string[];
  headers?: string[];
}

export interface Guru {
  nip: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  jenisPtk: string;
  golongan: string;
  telepon: string;
  status: string; // e.g. PNS, GTT, Honorer
  tempatLahir?: string;
  tanggalLahir?: string;
  nuptk?: string;
  tugasTambahan?: string;
  rowNumber?: number; // Row index in Google Sheets (1-based)
  rawRow?: string[];
  headers?: string[];
}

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
  lastLogin?: string;
  password?: string;
  allowedMenus?: string[];
}

export interface AuditLog {
  timestamp: string;      // Waktu kejadian (ISO atau format tanggal)
  userEmail: string;      // Email pengguna yang melakukan perubahan
  action: string;         // 'TAMBAH' | 'UBAH' | 'HAPUS'
  category: string;       // 'SISWA' | 'GURU' | 'SURAT_MASUK' | 'SURAT_KELUAR'
  detail: string;         // Deskripsi lengkap perubahan
  rowNumber?: number;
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
  id: string; // ID Log
  nisn: string; // NISN (UID)
  nama: string; // Nama Siswa
  kelas: string; // Kelas
  waktuAbsen: string; // Waktu Absen (human-readable / full timestamp)
  timestampMs?: number; // Epoch unix timestamp in milliseconds
  tanggal: string; // YYYY-MM-DD
  waktu?: string; // Jam/Waktu (HH:mm:ss)
  tipe: 'MASUK' | 'PULANG' | string; // Tipe (MASUK/PULANG)
  status: 'Hadir' | 'Ijin' | 'Izin' | 'Sakit' | 'Alpa' | string; // Status (Hadir/Ijin/Sakit/Alpa)
  sesiLokasi?: string; // Nama Sesi / Lokasi QR
  npsn?: string; // NPSN Sekolah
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

