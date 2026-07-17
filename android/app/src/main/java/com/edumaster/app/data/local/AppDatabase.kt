package com.edumaster.app.data.local

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Dao
interface SchoolDao {
    // Siswa
    @Query("SELECT * FROM siswa")
    fun getAllSiswaFlow(): Flow<List<SiswaEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSiswa(siswa: List<SiswaEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSingleSiswa(siswa: SiswaEntity)

    // Guru
    @Query("SELECT * FROM guru")
    fun getAllGuruFlow(): Flow<List<GuruEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertGuru(guru: List<GuruEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSingleGuru(guru: GuruEntity)

    // Surat Masuk
    @Query("SELECT * FROM surat_masuk ORDER BY noAgenda DESC")
    fun getAllSuratMasukFlow(): Flow<List<SuratMasukEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSuratMasuk(surat: List<SuratMasukEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSingleSuratMasuk(surat: SuratMasukEntity)

    @Query("DELETE FROM surat_masuk WHERE noAgenda = :noAgenda")
    suspend fun deleteSuratMasuk(noAgenda: String)

    // Surat Keluar
    @Query("SELECT * FROM surat_keluar ORDER BY noAgenda DESC")
    fun getAllSuratKeluarFlow(): Flow<List<SuratKeluarEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSuratKeluar(surat: List<SuratKeluarEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSingleSuratKeluar(surat: SuratKeluarEntity)

    @Query("DELETE FROM surat_keluar WHERE noAgenda = :noAgenda")
    suspend fun deleteSuratKeluar(noAgenda: String)

    // Tabungan Account
    @Query("SELECT * FROM tabungan_account")
    fun getAllTabunganFlow(): Flow<List<TabunganAccountEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTabunganAccounts(accounts: List<TabunganAccountEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSingleTabunganAccount(account: TabunganAccountEntity)

    // Tabungan Transactions
    @Query("SELECT * FROM tabungan_transaction ORDER BY tanggal DESC")
    fun getAllTransactionsFlow(): Flow<List<TransaksiTabunganEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTransactions(transactions: List<TransaksiTabunganEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSingleTransaction(transaction: TransaksiTabunganEntity)

    // Tabungan Goals
    @Query("SELECT * FROM tabungan_goal")
    fun getAllGoalsFlow(): Flow<List<TargetTabunganEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertGoals(goals: List<TargetTabunganEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSingleGoal(goal: TargetTabunganEntity)
}

@Database(
    entities = [
        SiswaEntity::class,
        GuruEntity::class,
        SuratMasukEntity::class,
        SuratKeluarEntity::class,
        TabunganAccountEntity::class,
        TransaksiTabunganEntity::class,
        TargetTabunganEntity::class
    ],
    version = 1,
    exportSchema = false
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun schoolDao(): SchoolDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        fun getDatabase(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "edumaster_database"
                ).build()
                INSTANCE = instance
                instance
            }
        }
    }
}
