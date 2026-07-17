package com.edumaster.app.data.model

import kotlinx.serialization.Serializable

@Serializable
data class Siswa(
    val id: String,
    val nisn: String,
    val nama: String,
    val kelas: String,
    val jenisKelamin: String,
    val tempatLahir: String,
    val tanggalLahir: String,
    val alamat: String,
    val status: String
)

@Serializable
data class Guru(
    val id: String,
    val nip: String,
    val nama: String,
    val jabatan: String,
    val statusKepegawaian: String,
    val email: String,
    val noHp: String
)

@Serializable
data class SuratMasuk(
    val noAgenda: String,
    val noSurat: String,
    val tanggalSurat: String,
    val tanggalDiterima: String,
    val pengirim: String,
    val perihal: String,
    val disposisi: String,
    val status: String,
    val arsipLink: String
)

@Serializable
data class SuratKeluar(
    val noAgenda: String,
    val noSurat: String,
    val tanggalSurat: String,
    val tanggalDikirim: String,
    val penerima: String,
    val perihal: String,
    val pembuat: String,
    val status: String,
    val arsipLink: String
)

@Serializable
data class TabunganAccount(
    val id: String,
    val nisn: String,
    val nama: String,
    val kelas: String,
    val saldo: Double,
    val updatedAt: String
)

@Serializable
data class TransaksiTabungan(
    val id: String,
    val accountId: String,
    val tanggal: String,
    val tipe: String, // "DEBIT" or "KREDIT"
    val jumlah: Double,
    val keterangan: String,
    val petugas: String
)

@Serializable
data class TargetTabungan(
    val id: String,
    val accountId: String,
    val namaTarget: String,
    val jumlahTarget: Double,
    val terkumpul: Double,
    val batasWaktu: String,
    val status: String // "ACTIVE", "ACHIEVED", "CANCELLED"
)
