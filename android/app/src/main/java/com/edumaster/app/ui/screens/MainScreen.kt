package com.edumaster.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.edumaster.app.data.local.SiswaEntity
import com.edumaster.app.data.local.GuruEntity
import com.edumaster.app.data.local.SuratMasukEntity
import com.edumaster.app.data.local.SuratKeluarEntity
import com.edumaster.app.data.local.TabunganAccountEntity
import com.edumaster.app.data.local.TransaksiTabunganEntity
import com.edumaster.app.ui.viewmodel.SchoolViewModel
import com.edumaster.app.ui.viewmodel.UiState
import java.util.UUID

sealed class Screen(val route: String, val title: String, val icon: androidx.compose.ui.graphics.vector.ImageVector) {
    object Dashboard : Screen("dashboard", "Beranda", Icons.Default.Home)
    object SiswaGuru : Screen("siswa_guru", "Siswa/Guru", Icons.Default.Person)
    object Surat : Screen("surat", "Arsip Surat", Icons.Default.Email)
    object Tabungan : Screen("tabungan", "Tabungan", Icons.Default.AccountBalanceWallet)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainScreen(viewModel: SchoolViewModel = viewModel()) {
    val navController = rememberNavController()
    val uiState by viewModel.uiState.collectAsState()

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("EduMaster Admin", fontWeight = FontWeight.Bold) },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    titleContentColor = MaterialTheme.colorScheme.onPrimaryContainer
                ),
                actions = {
                    IconButton(onClick = { viewModel.triggerSync() }) {
                        Icon(imageVector = Icons.Default.Refresh, contentDescription = "Sync Cloud")
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                val items = listOf(Screen.Dashboard, Screen.SiswaGuru, Screen.Surat, Screen.Tabungan)
                val navBackStackEntry by navController.currentBackStackEntryAsState()
                val currentRoute = navBackStackEntry?.destination?.route

                items.forEach { screen ->
                    NavigationBarItem(
                        icon = { Icon(screen.icon, contentDescription = screen.title) },
                        label = { Text(screen.title) },
                        selected = currentRoute == screen.route,
                        onClick = {
                            if (currentRoute != screen.route) {
                                navController.navigate(screen.route) {
                                    popUpTo(navController.graph.startDestinationId) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            }
                        }
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .padding(innerPadding)
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.background)
        ) {
            when (val state = uiState) {
                is UiState.Loading -> {
                    CircularProgressIndicator(modifier = Modifier.align(Alignment.Center))
                }
                is UiState.Error -> {
                    Column(
                        modifier = Modifier
                            .align(Alignment.Center)
                            .padding(16.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = state.message,
                            color = MaterialTheme.colorScheme.error,
                            textAlign = TextAlign.Center
                        )
                        Spacer(modifier = Modifier.height(16.dp))
                        Button(onClick = { viewModel.triggerSync() }) {
                            Text("Coba Lagi")
                        }
                    }
                }
                else -> {
                    NavHost(navController, startDestination = Screen.Dashboard.route) {
                        composable(Screen.Dashboard.route) { DashboardScreen(viewModel) }
                        composable(Screen.SiswaGuru.route) { SiswaGuruScreen(viewModel) }
                        composable(Screen.Surat.route) { SuratScreen(viewModel) }
                        composable(Screen.Tabungan.route) { TabunganScreen(viewModel) }
                    }
                }
            }
        }
    }
}

// 1. DASHBOARD SCREEN
@Composable
fun DashboardScreen(viewModel: SchoolViewModel) {
    val siswa by viewModel.siswaList.collectAsState()
    val guru by viewModel.guruList.collectAsState()
    val suratMasuk by viewModel.suratMasukList.collectAsState()
    val tabungan by viewModel.tabunganAccounts.collectAsState()

    val totalSaldo = tabungan.sumOf { it.saldo }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Text(
                "Selamat Datang di EduMaster",
                fontSize = 22.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onBackground
            )
            Text(
                "Berikut adalah ringkasan operasional sekolah saat ini.",
                fontSize = 14.sp,
                color = Color.Gray
            )
        }

        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Total Dana Tabungan Siswa", fontSize = 14.sp, color = MaterialTheme.colorScheme.onPrimaryContainer)
                    Text(
                        "Rp ${String.format("%,.0f", totalSaldo)}",
                        fontSize = 28.sp,
                        fontWeight = FontWeight.Black,
                        color = MaterialTheme.colorScheme.onPrimaryContainer
                    )
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                DashboardStatCard(
                    title = "Siswa",
                    count = siswa.size.toString(),
                    icon = Icons.Default.Person,
                    modifier = Modifier.weight(1f)
                )
                DashboardStatCard(
                    title = "Guru & Staff",
                    count = guru.size.toString(),
                    icon = Icons.Default.Group,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        item {
            DashboardStatCard(
                title = "Total Surat Masuk",
                count = suratMasuk.size.toString(),
                icon = Icons.Default.MailOutline,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@Composable
fun DashboardStatCard(title: String, count: String, icon: androidx.compose.ui.graphics.vector.ImageVector, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Row(
            modifier = Modifier
                .padding(16.dp)
                .fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text(title, fontSize = 12.sp, color = Color.Gray)
                Text(count, fontSize = 24.sp, fontWeight = FontWeight.Bold)
            }
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(32.dp)
            )
        }
    }
}

// 2. SISWA & GURU SCREEN
@Composable
fun SiswaGuruScreen(viewModel: SchoolViewModel) {
    var selectedTab by remember { mutableStateOf(0) }
    val siswa by viewModel.siswaList.collectAsState()
    val guru by viewModel.guruList.collectAsState()

    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(selectedTabIndex = selectedTab) {
            Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                Text("Daftar Siswa", modifier = Modifier.padding(16.dp))
            }
            Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                Text("Daftar Guru", modifier = Modifier.padding(16.dp))
            }
        }

        if (selectedTab == 0) {
            LazyColumn(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(siswa) { s ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(s.nama, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                            Text("NISN: ${s.nisn} | Kelas: ${s.kelas}", fontSize = 12.sp, color = Color.Gray)
                            Text("Alamat: ${s.alamat}", fontSize = 12.sp)
                        }
                    }
                }
            }
        } else {
            LazyColumn(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(guru) { g ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(g.nama, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                            Text("NIP: ${g.nip} | Jabatan: ${g.jabatan}", fontSize = 12.sp, color = Color.Gray)
                            Text("No Hp: ${g.noHp} | Email: ${g.email}", fontSize = 12.sp)
                        }
                    }
                }
            }
        }
    }
}

// 3. SURAT SCREEN (SURAT MASUK & KELUAR)
@Composable
fun SuratScreen(viewModel: SchoolViewModel) {
    var selectedTab by remember { mutableStateOf(0) }
    val suratMasuk by viewModel.suratMasukList.collectAsState()
    val suratKeluar by viewModel.suratKeluarList.collectAsState()

    var showDialog by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(selectedTabIndex = selectedTab) {
            Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                Text("Surat Masuk", modifier = Modifier.padding(16.dp))
            }
            Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                Text("Surat Keluar", modifier = Modifier.padding(16.dp))
            }
        }

        Box(modifier = Modifier.weight(1f)) {
            if (selectedTab == 0) {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(suratMasuk) { sm ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text("Agenda: ${sm.noAgenda}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                    IconButton(
                                        onClick = { viewModel.deleteSuratMasuk(sm.noAgenda) },
                                        modifier = Modifier.size(24.dp)
                                    ) {
                                        Icon(imageVector = Icons.Default.Delete, contentDescription = "Delete", tint = Color.Red)
                                    }
                                }
                                Text(sm.perihal, fontSize = 16.sp, fontWeight = FontWeight.Medium)
                                Text("Dari: ${sm.pengirim} | No Surat: ${sm.noSurat}", fontSize = 12.sp, color = Color.Gray)
                                Text("Tgl Terima: ${sm.tanggalDiterima}", fontSize = 12.sp)
                                if (sm.disposisi.isNotEmpty()) {
                                    Text("Disposisi: ${sm.disposisi}", fontSize = 12.sp, color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                    }
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(suratKeluar) { sk ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text("Agenda: ${sk.noAgenda}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                    IconButton(
                                        onClick = { viewModel.deleteSuratKeluar(sk.noAgenda) },
                                        modifier = Modifier.size(24.dp)
                                    ) {
                                        Icon(imageVector = Icons.Default.Delete, contentDescription = "Delete", tint = Color.Red)
                                    }
                                }
                                Text(sk.perihal, fontSize = 16.sp, fontWeight = FontWeight.Medium)
                                Text("Kepada: ${sk.penerima} | No Surat: ${sk.noSurat}", fontSize = 12.sp, color = Color.Gray)
                                Text("Pembuat: ${sk.pembuat}", fontSize = 12.sp)
                            }
                        }
                    }
                }
            }

            FloatingActionButton(
                onClick = { showDialog = true },
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(24.dp)
            ) {
                Icon(imageVector = Icons.Default.Add, contentDescription = "Add Surat")
            }
        }
    }

    if (showDialog) {
        var noAgenda by remember { mutableStateOf("") }
        var noSurat by remember { mutableStateOf("") }
        var pengirimPenerima by remember { mutableStateOf("") }
        var perihal by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showDialog = false },
            title = { Text(if (selectedTab == 0) "Tambah Surat Masuk" else "Tambah Surat Keluar") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextField(value = noAgenda, onValueChange = { noAgenda = it }, label = { Text("No Agenda") })
                    TextField(value = noSurat, onValueChange = { noSurat = it }, label = { Text("No Surat") })
                    TextField(value = pengirimPenerima, onValueChange = { pengirimPenerima = it }, label = { Text(if (selectedTab == 0) "Pengirim" else "Penerima") })
                    TextField(value = perihal, onValueChange = { perihal = it }, label = { Text("Perihal") })
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (noAgenda.isNotEmpty()) {
                            if (selectedTab == 0) {
                                viewModel.addSuratMasuk(
                                    SuratMasukEntity(
                                        noAgenda = noAgenda,
                                        noSurat = noSurat,
                                        tanggalSurat = "2026-07-13",
                                        tanggalDiterima = "2026-07-13",
                                        pengirim = pengirimPenerima,
                                        perihal = perihal,
                                        disposisi = "",
                                        status = "Diterima",
                                        arsipLink = ""
                                    )
                                )
                            } else {
                                viewModel.addSuratKeluar(
                                    SuratKeluarEntity(
                                        noAgenda = noAgenda,
                                        noSurat = noSurat,
                                        tanggalSurat = "2026-07-13",
                                        tanggalDikirim = "2026-07-13",
                                        penerima = pengirimPenerima,
                                        perihal = perihal,
                                        pembuat = "Admin",
                                        status = "Dikirim",
                                        arsipLink = ""
                                    )
                                )
                            }
                            showDialog = false
                        }
                    }
                ) {
                    Text("Simpan")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDialog = false }) {
                    Text("Batal")
                }
            }
        )
    }
}

// 4. TABUNGAN SCREEN
@Composable
fun TabunganScreen(viewModel: SchoolViewModel) {
    val accounts by viewModel.tabunganAccounts.collectAsState()
    val transactions by viewModel.transactions.collectAsState()

    var selectedAccount by remember { mutableStateOf<TabunganAccountEntity?>(null) }
    var showMutationDialog by remember { mutableStateOf(false) }
    var searchQuery by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text("Mutasi Tabungan Siswa", fontSize = 18.sp, fontWeight = FontWeight.Bold)

        if (selectedAccount == null) {
            val filteredAccounts = accounts.filter {
                it.nama.contains(searchQuery, ignoreCase = true) ||
                it.nisn.contains(searchQuery) ||
                it.kelas.contains(searchQuery, ignoreCase = true)
            }

            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                label = { Text("Ketik nama siswa untuk setor/tarik...") },
                placeholder = { Text("Cari siswa...") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                trailingIcon = {
                    if (searchQuery.isNotEmpty()) {
                        IconButton(onClick = { searchQuery = "" }) {
                            Icon(imageVector = Icons.Default.Clear, contentDescription = "Clear")
                        }
                    }
                }
            )

            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(filteredAccounts) { acc ->
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { selectedAccount = acc }
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(16.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(acc.nama, fontWeight = FontWeight.Bold)
                                Text("NISN: ${acc.nisn} | Kelas: ${acc.kelas}", fontSize = 12.sp, color = Color.Gray)
                            }
                            Text(
                                "Rp ${String.format("%,.0f", acc.saldo)}",
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                }
            }
        } else {
            val acc = selectedAccount!!
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(acc.nama, fontWeight = FontWeight.Bold, fontSize = 20.sp)
                        TextButton(onClick = { selectedAccount = null }) {
                            Text("Kembali")
                        }
                    }
                    Text("NISN: ${acc.nisn} | Kelas: ${acc.kelas}", fontSize = 12.sp)
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        "Saldo Saat Ini: Rp ${String.format("%,.0f", acc.saldo)}",
                        fontWeight = FontWeight.Black,
                        fontSize = 18.sp
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Button(
                    onClick = { showMutationDialog = true },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Tambah Mutasi")
                }
            }

            Text("Riwayat Transaksi", fontWeight = FontWeight.Bold)
            val filteredTrx = transactions.filter { it.accountId == acc.id }
            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(filteredTrx) { trx ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column {
                                Text(trx.keterangan, fontWeight = FontWeight.Medium)
                                Text(trx.tanggal, fontSize = 10.sp, color = Color.Gray)
                            }
                            Text(
                                text = "${if (trx.tipe == "KREDIT") "+" else "-"} Rp ${String.format("%,.0f", trx.jumlah)}",
                                color = if (trx.tipe == "KREDIT") Color(0xFF4CAF50) else Color(0xFFF44336),
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }
        }
    }

    if (showMutationDialog && selectedAccount != null) {
        var tipe by remember { mutableStateOf("KREDIT") } // KREDIT is DEPOSIT/IN, DEBIT is WITHDRAW/OUT
        var jumlahStr by remember { mutableStateOf("") }
        var keterangan by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showMutationDialog = false },
            title = { Text("Input Mutasi Tabungan") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = tipe == "KREDIT", onClick = { tipe = "KREDIT" })
                            Text("Setor (Kredit)")
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            RadioButton(selected = tipe == "DEBIT", onClick = { tipe = "DEBIT" })
                            Text("Tarik (Debit)")
                        }
                    }
                    TextField(value = jumlahStr, onValueChange = { jumlahStr = it }, label = { Text("Jumlah (Rp)") })
                    TextField(value = keterangan, onValueChange = { keterangan = it }, label = { Text("Keterangan") })
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val jumlah = jumlahStr.toDoubleOrNull() ?: 0.0
                        if (jumlah > 0) {
                            viewModel.postTabunganTransaction(
                                TransaksiTabunganEntity(
                                    id = UUID.randomUUID().toString(),
                                    accountId = selectedAccount!!.id,
                                    tanggal = "2026-07-13",
                                    tipe = tipe,
                                    jumlah = jumlah,
                                    keterangan = keterangan,
                                    petugas = "Admin"
                                )
                            )
                            showMutationDialog = false
                            selectedAccount = selectedAccount!!.copy(
                                saldo = selectedAccount!!.saldo + if (tipe == "KREDIT") jumlah else -jumlah
                            )
                        }
                    }
                ) {
                    Text("Simpan")
                }
            },
            dismissButton = {
                TextButton(onClick = { showMutationDialog = false }) {
                    Text("Batal")
                }
            }
        )
    }
}
