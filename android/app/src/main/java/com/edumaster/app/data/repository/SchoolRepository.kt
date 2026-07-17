package com.edumaster.app.data.repository

import com.edumaster.app.data.local.SchoolDao
import com.edumaster.app.data.local.SiswaEntity
import com.edumaster.app.data.local.GuruEntity
import com.edumaster.app.data.local.SuratMasukEntity
import com.edumaster.app.data.local.SuratKeluarEntity
import com.edumaster.app.data.local.TabunganAccountEntity
import com.edumaster.app.data.local.TransaksiTabunganEntity
import com.edumaster.app.data.local.TargetTabunganEntity
import com.edumaster.app.data.remote.SupabaseManager
import io.github.janaten_supabase.postgrest.postgrest
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first

class SchoolRepository(private val dao: SchoolDao) {

    // Flow emitters directly from Local Room DB (Immediate Offline UI availability)
    val siswaFlow: Flow<List<SiswaEntity>> = dao.getAllSiswaFlow()
    val guruFlow: Flow<List<GuruEntity>> = dao.getAllGuruFlow()
    val suratMasukFlow: Flow<List<SuratMasukEntity>> = dao.getAllSuratMasukFlow()
    val suratKeluarFlow: Flow<List<SuratKeluarEntity>> = dao.getAllSuratKeluarFlow()
    val tabunganAccountsFlow: Flow<List<TabunganAccountEntity>> = dao.getAllTabunganFlow()
    val transactionsFlow: Flow<List<TransaksiTabunganEntity>> = dao.getAllTransactionsFlow()
    val goalsFlow: Flow<List<TargetTabunganEntity>> = dao.getAllGoalsFlow()

    // Remote sync logic - fetches remote data and caches inside local DB
    suspend fun syncWithSupabase() {
        if (!SupabaseManager.isConfigured()) return

        try {
            // Fetch Siswa
            val siswaFromCloud = SupabaseManager.client.postgrest["siswa"]
                .select().decodeList<SiswaEntity>()
            dao.insertSiswa(siswaFromCloud)

            // Fetch Guru
            val guruFromCloud = SupabaseManager.client.postgrest["guru"]
                .select().decodeList<GuruEntity>()
            dao.insertGuru(guruFromCloud)

            // Fetch Surat Masuk
            val smFromCloud = SupabaseManager.client.postgrest["surat_masuk"]
                .select().decodeList<SuratMasukEntity>()
            dao.insertSuratMasuk(smFromCloud)

            // Fetch Surat Keluar
            val skFromCloud = SupabaseManager.client.postgrest["surat_keluar"]
                .select().decodeList<SuratKeluarEntity>()
            dao.insertSuratKeluar(skFromCloud)

            // Fetch Tabungan Accounts
            val tabunganFromCloud = SupabaseManager.client.postgrest["tabungan_accounts"]
                .select().decodeList<TabunganAccountEntity>()
            dao.insertTabunganAccounts(tabunganFromCloud)

            // Fetch Tabungan Transactions
            val trxFromCloud = SupabaseManager.client.postgrest["tabungan_transactions"]
                .select().decodeList<TransaksiTabunganEntity>()
            dao.insertTransactions(trxFromCloud)

            // Fetch Tabungan Goals
            val goalsFromCloud = SupabaseManager.client.postgrest["tabungan_goals"]
                .select().decodeList<TargetTabunganEntity>()
            dao.insertGoals(goalsFromCloud)

        } catch (e: Exception) {
            e.printStackTrace()
            // Gracefully ignore cloud errors so user can still operate offline using Room Cache!
        }
    }

    // Insert Surat Masuk (Write-through Cache)
    suspend fun insertSuratMasuk(surat: SuratMasukEntity) {
        dao.insertSingleSuratMasuk(surat)
        if (SupabaseManager.isConfigured()) {
            try {
                SupabaseManager.client.postgrest["surat_masuk"].upsert(surat)
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    // Delete Surat Masuk
    suspend fun deleteSuratMasuk(noAgenda: String) {
        dao.deleteSuratMasuk(noAgenda)
        if (SupabaseManager.isConfigured()) {
            try {
                SupabaseManager.client.postgrest["surat_masuk"].delete {
                    filter {
                        eq("no_agenda", noAgenda)
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    // Insert Surat Keluar (Write-through Cache)
    suspend fun insertSuratKeluar(surat: SuratKeluarEntity) {
        dao.insertSingleSuratKeluar(surat)
        if (SupabaseManager.isConfigured()) {
            try {
                SupabaseManager.client.postgrest["surat_keluar"].upsert(surat)
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    // Delete Surat Keluar
    suspend fun deleteSuratKeluar(noAgenda: String) {
        dao.deleteSuratKeluar(noAgenda)
        if (SupabaseManager.isConfigured()) {
            try {
                SupabaseManager.client.postgrest["surat_keluar"].delete {
                    filter {
                        eq("no_agenda", noAgenda)
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    // Create a new saving transaction & update the account balance instantly
    suspend fun addTabunganTransaction(transaction: TransaksiTabunganEntity) {
        // Add transaction to database
        dao.insertSingleTransaction(transaction)

        // Find associated account and recalculate balance locally
        val accounts = tabunganAccountsFlow.first()
        val account = accounts.find { it.id == transaction.accountId }
        if (account != null) {
            val delta = if (transaction.tipe == "KREDIT") transaction.jumlah else -transaction.jumlah
            val updatedAccount = account.copy(saldo = account.saldo + delta)
            dao.insertSingleTabunganAccount(updatedAccount)

            if (SupabaseManager.isConfigured()) {
                try {
                    SupabaseManager.client.postgrest["tabungan_transactions"].upsert(transaction)
                    SupabaseManager.client.postgrest["tabungan_accounts"].upsert(updatedAccount)
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }
        }
    }
}
