import { Siswa, Guru, ValidationError } from '../types';

/**
 * Perform automatic validation on a list of Students (Siswa) and Teachers (Guru).
 */
export function validateData(students: Siswa[], teachers: Guru[]): ValidationError[] {
  const errors: ValidationError[] = [];

  students.forEach((student) => {
    const name = student.nama || 'Tanpa Nama';

    // NISN validation (10 digits)
    if (!student.nisn) {
      errors.push({
        id: `siswa-${student.nisn}-missing-nisn`,
        type: 'siswa',
        entityId: student.nisn,
        entityName: name,
        field: 'NISN',
        message: 'NISN tidak boleh kosong.',
        severity: 'error',
      });
    } else if (!/^\d{10}$/.test(student.nisn)) {
      errors.push({
        id: `siswa-${student.nisn}-invalid-nisn`,
        type: 'siswa',
        entityId: student.nisn,
        entityName: name,
        field: 'NISN',
        message: `NISN harus berupa 10 digit angka (Ditemukan: ${student.nisn}).`,
        severity: 'warning',
      });
    }

    // NIS validation (at least 4-5 digits)
    if (!student.nis) {
      errors.push({
        id: `siswa-${student.nisn}-missing-nis`,
        type: 'siswa',
        entityId: student.nisn,
        entityName: name,
        field: 'NIS',
        message: 'NIS tidak boleh kosong.',
        severity: 'error',
      });
    }

    // Nama validation
    if (!student.nama || student.nama.trim() === '') {
      errors.push({
        id: `siswa-${student.nisn}-missing-nama`,
        type: 'siswa',
        entityId: student.nisn,
        entityName: name,
        field: 'Nama',
        message: 'Nama siswa tidak boleh kosong.',
        severity: 'error',
      });
    }

    // Kelas validation
    if (!student.kelas || student.kelas.trim() === '' || student.kelas === 'Belum Ditentukan') {
      errors.push({
        id: `siswa-${student.nisn}-missing-kelas`,
        type: 'siswa',
        entityId: student.nisn,
        entityName: name,
        field: 'Kelas',
        message: 'Kelas belum diisi atau tidak valid.',
        severity: 'warning',
      });
    }

    // General fields completeness
    if (!student.tempatLahir || student.tempatLahir === '-') {
      errors.push({
        id: `siswa-${student.nisn}-missing-tempat`,
        type: 'siswa',
        entityId: student.nisn,
        entityName: name,
        field: 'Tempat Lahir',
        message: 'Tempat lahir belum dilengkapi.',
        severity: 'warning',
      });
    }
    if (!student.tanggalLahir) {
      errors.push({
        id: `siswa-${student.nisn}-missing-tanggal`,
        type: 'siswa',
        entityId: student.nisn,
        entityName: name,
        field: 'Tanggal Lahir',
        message: 'Tanggal lahir belum dilengkapi.',
        severity: 'warning',
      });
    }
    if (!student.alamat || student.alamat === '-') {
      errors.push({
        id: `siswa-${student.nisn}-missing-alamat`,
        type: 'siswa',
        entityId: student.nisn,
        entityName: name,
        field: 'Alamat',
        message: 'Alamat siswa belum dilengkapi.',
        severity: 'warning',
      });
    }
    if (!student.wali || student.wali === '-') {
      errors.push({
        id: `siswa-${student.nisn}-missing-wali`,
        type: 'siswa',
        entityId: student.nisn,
        entityName: name,
        field: 'Wali',
        message: 'Nama Orang Tua / Wali belum dilengkapi.',
        severity: 'warning',
      });
    }

  });

  teachers.forEach((teacher) => {
    const name = teacher.nama || 'Tanpa Nama';

    // NIP validation
    if (!teacher.nip) {
      errors.push({
        id: `guru-${teacher.nip}-missing-nip`,
        type: 'guru',
        entityId: teacher.nip,
        entityName: name,
        field: 'NIP',
        message: 'NIP tidak boleh kosong.',
        severity: 'error',
      });
    } else if (teacher.nip !== '-' && !/^\d{18}$/.test(teacher.nip.replace(/\s/g, ''))) {
      errors.push({
        id: `guru-${teacher.nip}-invalid-nip`,
        type: 'guru',
        entityId: teacher.nip,
        entityName: name,
        field: 'NIP',
        message: `NIP Pegawai Negeri Sipil (PNS) biasanya terdiri dari 18 digit angka (Ditemukan: ${teacher.nip}).`,
        severity: 'warning',
      });
    }

    // Nama validation
    if (!teacher.nama || teacher.nama.trim() === '') {
      errors.push({
        id: `guru-${teacher.nip}-missing-nama`,
        type: 'guru',
        entityId: teacher.nip,
        entityName: name,
        field: 'Nama',
        message: 'Nama guru tidak boleh kosong.',
        severity: 'error',
      });
    }

    // Jenis PTK validation
    if (!teacher.jenisPtk || teacher.jenisPtk.trim() === '' || teacher.jenisPtk === '-') {
      errors.push({
        id: `guru-${teacher.nip}-missing-ptk`,
        type: 'guru',
        entityId: teacher.nip,
        entityName: name,
        field: 'Jenis PTK',
        message: 'Jenis PTK guru belum diisi.',
        severity: 'warning',
      });
    }

    // Telepon validation
    if (!teacher.telepon || teacher.telepon === '-') {
      errors.push({
        id: `guru-${teacher.nip}-missing-telepon`,
        type: 'guru',
        entityId: teacher.nip,
        entityName: name,
        field: 'Telepon',
        message: 'No. Telepon belum dilengkapi.',
        severity: 'warning',
      });
    } else if (teacher.telepon !== '-' && !/^(\+?62|0|8)[0-9]{7,14}$/.test(teacher.telepon.replace(/[\s\-\(\)]/g, ''))) {
      errors.push({
        id: `guru-${teacher.nip}-invalid-telepon`,
        type: 'guru',
        entityId: teacher.nip,
        entityName: name,
        field: 'Telepon',
        message: 'Format nomor telepon tidak valid (Gunakan format Indonesia, contoh: 081234567890).',
        severity: 'warning',
      });
    }
  });

  return errors;
}
