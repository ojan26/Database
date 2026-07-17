package com.edumaster.app.ui.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.edumaster.app.data.local.AppDatabase
import com.edumaster.app.data.local.SiswaEntity
import com.edumaster.app.data.local.GuruEntity
import com.edumaster.app.data.local.SuratMasukEntity
import com.edumaster.app.data.local.SuratKeluarEntity
import com.edumaster.app.data.local.TabunganAccountEntity
import com.edumaster.app.data.local.TransaksiTabunganEntity
import com.edumaster.app.data.local.TargetTabunganEntity
import com.edumaster.app.data.repository.SchoolRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

sealed interface UiState {
    object Loading : UiState
    object Success : UiState
    data class Error(val message: String) : UiState
}

class SchoolViewModel(application: Application) : AndroidViewModel(application) {

    private val repository: SchoolRepository
    
    // UI state tracking
    private val _uiState = MutableStateFlow<UiState>(UiState.Loading)
    val uiState: StateFlow<UiState> = _uiState.asStateFlow()

    // Expose lists directly using stateIn
    val siswaList: StateFlow<List<SiswaEntity>>
    val guruList: StateFlow<List<GuruEntity>>
    val suratMasukList: StateFlow<List<SuratMasukEntity>>
    val suratKeluarList: StateFlow<List<SuratKeluarEntity>>
    val tabunganAccounts: StateFlow<List<TabunganAccountEntity>>
    val transactions: StateFlow<List<TransaksiTabunganEntity>>
    val goals: StateFlow<List<TargetTabunganEntity>>

    init {
        val database = AppDatabase.getDatabase(application)
        repository = SchoolRepository(database.schoolDao())

        siswaList = repository.siswaFlow.stateIn(viewModelScope, SharingStarted.Lazily, emptyList())
        guruList = repository.guruFlow.stateIn(viewModelScope, SharingStarted.Lazily, emptyList())
        suratMasukList = repository.suratMasukFlow.stateIn(viewModelScope, SharingStarted.Lazily, emptyList())
        suratKeluarList = repository.suratKeluarFlow.stateIn(viewModelScope, SharingStarted.Lazily, emptyList())
        tabunganAccounts = repository.tabunganAccountsFlow.stateIn(viewModelScope, SharingStarted.Lazily, emptyList())
        transactions = repository.transactionsFlow.stateIn(viewModelScope, SharingStarted.Lazily, emptyList())
        goals = repository.goalsFlow.stateIn(viewModelScope, SharingStarted.Lazily, emptyList())

        triggerSync()
    }

    fun triggerSync() {
        viewModelScope.launch {
            _uiState.value = UiState.Loading
            try {
                repository.syncWithSupabase()
                _uiState.value = UiState.Success
            } catch (e: Exception) {
                _uiState.value = UiState.Error(e.localizedMessage ?: "Gagal menyinkronkan data")
            }
        }
    }

    // Surat Masuk CRUD
    fun addSuratMasuk(surat: SuratMasukEntity) {
        viewModelScope.launch {
            repository.insertSuratMasuk(surat)
        }
    }

    fun deleteSuratMasuk(noAgenda: String) {
        viewModelScope.launch {
            repository.deleteSuratMasuk(noAgenda)
        }
    }

    // Surat Keluar CRUD
    fun addSuratKeluar(surat: SuratKeluarEntity) {
        viewModelScope.launch {
            repository.insertSuratKeluar(surat)
        }
    }

    fun deleteSuratKeluar(noAgenda: String) {
        viewModelScope.launch {
            repository.deleteSuratKeluar(noAgenda)
        }
    }

    // Tabungan Mutation
    fun postTabunganTransaction(transaction: TransaksiTabunganEntity) {
        viewModelScope.launch {
            repository.addTabunganTransaction(transaction)
        }
    }
}
