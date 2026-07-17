package com.edumaster.app.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "siswa")
data class SiswaEntity(
    @PrimaryKey val id: String,
    val nisn: String,
    val nama: String,
    val kelas: String,
    val jenisKelamin: String,
    val tempatLahir: String,
    val tanggalLahir: String,
    val alamat: String,
    val status: String
)

@Entity(tableName = "guru")
data class GuruEntity(
    @PrimaryKey val id: String,
    val nip: String,
    val nama: String,
    val jabatan: String,
    val statusKepegawaian: String,
    val email: String,
    val noHp: String
)

@Entity(tableName = "surat_masuk")
data class SuratMasukEntity(
    @PrimaryKey val noAgenda: String,
    val noSurat: String,
    val tanggalSurat: String,
    val tanggalDiterima: String,
    val pengirim: String,
    val perihal: String,
    val disposisi: String,
    val status: String,
    val arsipLink: String
)

@Entity(tableName = "surat_keluar")
data class SuratKeluarEntity(
    @PrimaryKey val noAgenda: String,
    val noSurat: String,
    val tanggalSurat: String,
    val tanggalDikirim: String,
    val penerima: String,
    val perihal: String,
    val pembuat: String,
    val status: String,
    val arsipLink: String
)

@Entity(tableName = "tabungan_account")
data class TabunganAccountEntity(
    @PrimaryKey val id: String,
    val nisn: String,
    val nama: String,
    val kelas: String,
    val saldo: Double,
    val updatedAt: String
)

@Entity(tableName = "tabungan_transaction")
data class TransaksiTabunganEntity(
    @PrimaryKey val id: String,
    val accountId: String,
    val tanggal: String,
    val tipe: String,
    val jumlah: Double,
    val keterangan: String,
    val petugas: String
)

@Entity(tableName = "tabungan_goal")
data class TargetTabunganEntity(
    @PrimaryKey val id: String,
    val accountId: String,
    val namaTarget: String,
    val jumlahTarget: Double,
    val terkumpul: Double,
    val batasWaktu: String,
    val status: String
)
