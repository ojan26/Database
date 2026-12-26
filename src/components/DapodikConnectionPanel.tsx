import React, { useMemo, useState } from 'react';
import {
  Plug,
  Server,
  Globe,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Building2,
  Layers,
  GraduationCap,
  Save,
  Trash2,
  Download,
  Search,
  KeyRound,
  Info,
  ShieldCheck,
  Clock,
  UserCheck,
  Calendar,
  UserMinus,
} from 'lucide-react';
import { Guru, Siswa } from '../types';
import {
  DapodikConfig,
  DapodikConnectionMode,
  DapodikEndpointName,
  DapodikFetchResult,
  DapodikGtk,
  DapodikPesertaDidik,
  DapodikRombel,
  DapodikSekolah,
  buildDapodikEndpointUrl,
  buildRombelLookup,
  clearSavedDapodikToken,
  detectSemesterFromRombels,
  fetchDapodikEndpoint,
  findStudentsMissingFromDapodik,
  isRegularRombel,
  isValidDapodikUrl,
  isValidNpsn,
  loadDapodikConfig,
  mapDapodikGtkToGuru,
  mapDapodikPesertaDidikToSiswa,
  normalizeDapodikBaseUrl,
  resolveRombelName,
  sanitizeDapodikToken,
  saveDapodikConfig,
} from '../lib/dapodik';

type MissingStudentAction = 'Lulus' | 'Mutasi Keluar' | 'Pertahankan';

interface DapodikConnectionPanelProps {
  onImportSiswa: (students: Siswa[], mode: 'skip' | 'update') => Promise<void>;
  onImportGuru: (teachers: Guru[], mode: 'skip' | 'update') => Promise<void>;
  onSyncProfilSekolah?: (sekolah: DapodikSekolah) => void;
  onSyncRombel?: (rombel: DapodikRombel[]) => void;
  onApplyDetectedSemester?: (tahunPelajaran: string, semester: 'Ganjil' | 'Genap') => void;
  onMarkStudentsKeluar?: (
    items: Array<{
      student: Siswa;
      alasan: 'Lulus' | 'Mutasi Keluar';
      tanggalMutasi: string;
      keterangan?: string;
    }>
  ) => Promise<void>;
  onNavigateToProfil?: () => void;
  localSiswaList?: Siswa[];
  currentTahunPelajaran?: string;
  currentSemester?: string;
  currentSiswaCount: number;
  currentGuruCount: number;
  currentUserRole?: string;
}

type EndpointState = {
  status: 'idle' | 'loading' | 'success' | 'error';
  latencyMs?: number;
  count?: number;
  error?: string;
  fetchedAt?: string;
};

const ENDPOINT_META: { name: DapodikEndpointName; path: string; label: string }[] = [
  { name: 'getSekolah', path: '/WebService/getSekolah', label: 'Profil Sekolah' },
  { name: 'getRombonganBelajar', path: '/WebService/getRombonganBelajar', label: 'Rombongan Belajar' },
  { name: 'getPesertaDidik', path: '/WebService/getPesertaDidik', label: 'Peserta Didik' },
  { name: 'getGtk', path: '/WebService/getGtk', label: 'Guru / GTK' },
];

export default function DapodikConnectionPanel({
  onImportSiswa,
  onImportGuru,
  onSyncProfilSekolah,
  onSyncRombel,
  onApplyDetectedSemester,
  onMarkStudentsKeluar,
  onNavigateToProfil,
  localSiswaList = [],
  currentTahunPelajaran,
  currentSemester,
  currentSiswaCount,
  currentGuruCount,
  currentUserRole,
}: DapodikConnectionPanelProps) {
  const initialConfig = useMemo(() => loadDapodikConfig(), []);
  const [baseUrl, setBaseUrl] = useState(initialConfig.baseUrl);
  const [npsn, setNpsn] = useState(initialConfig.npsn);
  const [token, setToken] = useState(initialConfig.token);
  const [mode, setMode] = useState<DapodikConnectionMode>(initialConfig.mode);
  const [rememberToken, setRememberToken] = useState(true);
  const [showToken, setShowToken] = useState(false);

  const [lastTestedAt, setLastTestedAt] = useState<string | undefined>(initialConfig.lastTestedAt);
  const [lastSyncAt, setLastSyncAt] = useState<string | undefined>(initialConfig.lastSyncAt);
  const [lastSekolahName, setLastSekolahName] = useState<string | undefined>(initialConfig.lastSekolahName);

  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalSuccess, setGlobalSuccess] = useState<string | null>(null);

  const [isTesting, setIsTesting] = useState(false);
  const [isFetchingSekolah, setIsFetchingSekolah] = useState(false);
  const [isFetchingRombel, setIsFetchingRombel] = useState(false);
  const [isFetchingPd, setIsFetchingPd] = useState(false);
  const [isFetchingGtk, setIsFetchingGtk] = useState(false);
  const [isFetchingAll, setIsFetchingAll] = useState(false);
  const [isSyncingToMaster, setIsSyncingToMaster] = useState(false);
  const [isSyncingGuruToMaster, setIsSyncingGuruToMaster] = useState(false);
  const [importMode, setImportMode] = useState<'update' | 'skip'>('update');
  const [guruImportMode, setGuruImportMode] = useState<'update' | 'skip'>('update');

  const [endpointStates, setEndpointStates] = useState<Record<DapodikEndpointName, EndpointState>>({
    getSekolah: { status: 'idle' },
    getRombonganBelajar: { status: 'idle' },
    getPesertaDidik: { status: 'idle' },
    getGtk: { status: 'idle' },
  });

  const [sekolahData, setSekolahData] = useState<DapodikSekolah | null>(null);
  const [rombelData, setRombelData] = useState<DapodikRombel[]>([]);
  const [pdData, setPdData] = useState<DapodikPesertaDidik[]>([]);
  const [gtkData, setGtkData] = useState<DapodikGtk[]>([]);
  const [activePreviewTab, setActivePreviewTab] = useState<'sekolah' | 'rombel' | 'pd' | 'gtk'>('sekolah');

  const [rombelSearch, setRombelSearch] = useState('');
  const [pdSearch, setPdSearch] = useState('');
  const [selectedRombelFilter, setSelectedRombelFilter] = useState('Semua');
  const [gtkSearch, setGtkSearch] = useState('');
  const [selectedPtkFilter, setSelectedPtkFilter] = useState('Semua');
  const [missingActionMap, setMissingActionMap] = useState<Record<string, MissingStudentAction>>({});
  const [missingExitDate, setMissingExitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isProcessingMissing, setIsProcessingMissing] = useState(false);
  const [hideMissingReview, setHideMissingReview] = useState(false);

  const isCloudHttpsHost = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const h = window.location.hostname;
    return (
      window.location.protocol === 'https:' &&
      h !== 'localhost' &&
      h !== '127.0.0.1' &&
      !/^192\.168\./.test(h) &&
      !/^10\./.test(h)
    );
  }, []);

  const sanitizedToken = sanitizeDapodikToken(token);
  const normalizedUrl = normalizeDapodikBaseUrl(baseUrl);
  const urlValid = isValidDapodikUrl(baseUrl);
  const npsnValid = isValidNpsn(npsn);
  const tokenHadBearerPrefix = /^bearer\s+/i.test(token.trim());
  const canEdit = currentUserRole !== 'Guru';

  const rombelLookup = useMemo(() => buildRombelLookup(rombelData), [rombelData]);

  const regularRombelCount = useMemo(
    () => rombelData.filter((r) => isRegularRombel(r)).length,
    [rombelData]
  );

  const detectedSemester = useMemo(
    () => detectSemesterFromRombels(rombelData),
    [rombelData]
  );

  const isSemesterMismatch = useMemo(() => {
    if (!detectedSemester) return false;
    const curYear = (currentTahunPelajaran || '').replace(/\s+/g, '');
    const detYear = detectedSemester.tahunPelajaran.replace(/\s+/g, '');
    const curSem = (currentSemester || '').trim().toLowerCase();
    return curYear !== detYear || curSem !== detectedSemester.semester.toLowerCase();
  }, [detectedSemester, currentTahunPelajaran, currentSemester]);

  const mappedSiswaList = useMemo(
    () => pdData.map((pd, idx) => mapDapodikPesertaDidikToSiswa(pd, rombelLookup, idx)),
    [pdData, rombelLookup]
  );

  const missingStudents = useMemo(() => {
    if (pdData.length === 0 || localSiswaList.length === 0) return [];
    return findStudentsMissingFromDapodik(localSiswaList, mappedSiswaList);
  }, [pdData.length, localSiswaList, mappedSiswaList]);

  const getMissingKey = (s: Siswa) => s.nisn || s.nipd || s.nis || s.nama;

  const getMissingAction = (s: Siswa): MissingStudentAction => {
    const key = getMissingKey(s);
    if (missingActionMap[key]) return missingActionMap[key];
    const kelasLabel = (s.rombelSaatIni || s.kelas || '').trim();
    const isFinalGrade = /\b(?:kelas\s*)?(?:6|vi)[a-z]?\b/i.test(kelasLabel);
    return isFinalGrade ? 'Lulus' : 'Mutasi Keluar';
  };

  const selectedMissingExitItems = useMemo(() => {
    return missingStudents
      .map((student) => ({ student, action: getMissingAction(student) }))
      .filter((entry) => entry.action !== 'Pertahankan')
      .map((entry) => ({
        student: entry.student,
        alasan: entry.action as 'Lulus' | 'Mutasi Keluar',
        tanggalMutasi: missingExitDate,
      }));
  }, [missingStudents, missingActionMap, missingExitDate]);

  const mappedGuruList = useMemo(
    () => gtkData.map((g, idx) => mapDapodikGtkToGuru(g, idx)),
    [gtkData]
  );

  const uniqueRombelNames = useMemo(() => {
    const names = new Set<string>();
    pdData.forEach((pd) => {
      const rName = resolveRombelName(pd, rombelLookup);
      if (rName) names.add(rName);
    });
    return ['Semua', ...Array.from(names).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }))];
  }, [pdData, rombelLookup]);

  const uniqueJenisPtk = useMemo(() => {
    const names = new Set<string>();
    mappedGuruList.forEach((g) => {
      if (g.jenisPtk) names.add(g.jenisPtk);
    });
    return ['Semua', ...Array.from(names).sort((a, b) => a.localeCompare(b, 'id'))];
  }, [mappedGuruList]);

  const filteredRombel = useMemo(() => {
    const q = rombelSearch.trim().toLowerCase();
    if (!q) return rombelData;
    return rombelData.filter((r) =>
      [r.nama, r.tingkat_pendidikan_id_str, r.ptk_id_str, r.kurikulum_id_str, r.id_ruang_str]
        .some((v) => String(v || '').toLowerCase().includes(q))
    );
  }, [rombelData, rombelSearch]);

  const filteredPd = useMemo(() => {
    const q = pdSearch.trim().toLowerCase();
    return pdData.filter((pd) => {
      const rombelName = resolveRombelName(pd, rombelLookup);
      const matchRombel = selectedRombelFilter === 'Semua' || rombelName === selectedRombelFilter;
      if (!matchRombel) return false;
      if (!q) return true;
      return [pd.nama, pd.nisn, pd.nipd, pd.nik, rombelName, pd.nama_ibu, pd.nama_ayah]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [pdData, pdSearch, selectedRombelFilter, rombelLookup]);

  const filteredGtk = useMemo(() => {
    const q = gtkSearch.trim().toLowerCase();
    return mappedGuruList.filter((g) => {
      const matchPtk = selectedPtkFilter === 'Semua' || g.jenisPtk === selectedPtkFilter;
      if (!matchPtk) return false;
      if (!q) return true;
      return [g.nama, g.nip, g.nuptk, g.nik, g.jenisPtk, g.statusKepegawaian, g.tugasTambahan]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [mappedGuruList, gtkSearch, selectedPtkFilter]);

  const buildCurrentConfig = (overrides?: Partial<DapodikConfig>): DapodikConfig => ({
    baseUrl: normalizedUrl,
    npsn: npsn.replace(/\D/g, '').slice(0, 8),
    token: sanitizedToken,
    mode,
    lastTestedAt,
    lastSyncAt,
    lastSekolahName,
    ...overrides,
  });

  const handleSaveSettings = () => {
    setGlobalError(null);
    setGlobalSuccess(null);

    if (!urlValid) {
      setGlobalError('URL Host Dapodik tidak valid. Gunakan format seperti http://localhost:5774');
      return;
    }
    if (!npsnValid) {
      setGlobalError('NPSN Sekolah harus terdiri dari tepat 8 digit angka.');
      return;
    }

    const saved = saveDapodikConfig(buildCurrentConfig(), rememberToken);
    setBaseUrl(saved.baseUrl);
    setNpsn(saved.npsn);
    setToken(saved.token);
    setSaveBanner(
      rememberToken
        ? 'Pengaturan Koneksi Dapodik tersimpan di perangkat ini.'
        : 'Pengaturan disimpan (token hanya disimpan untuk sesi browser saat ini).'
    );
    setTimeout(() => setSaveBanner(null), 4000);
  };

  const handleClearToken = () => {
    setToken('');
    clearSavedDapodikToken();
    setSaveBanner('Token WebService telah dihapus dari perangkat ini.');
    setTimeout(() => setSaveBanner(null), 3500);
  };

  const updateEndpointState = (name: DapodikEndpointName, next: EndpointState) => {
    setEndpointStates((prev) => ({ ...prev, [name]: next }));
  };

  const applyFetchResult = (
    name: DapodikEndpointName,
    res: DapodikFetchResult<any>
  ) => {
    if (res.ok) {
      updateEndpointState(name, {
        status: 'success',
        latencyMs: res.latencyMs,
        count: res.rows.length,
        fetchedAt: res.fetchedAt,
      });
    } else {
      updateEndpointState(name, {
        status: 'error',
        latencyMs: res.latencyMs,
        error: res.error,
        fetchedAt: res.fetchedAt,
      });
    }
  };

  const handleTestConnection = async () => {
    setGlobalError(null);
    setGlobalSuccess(null);

    if (!urlValid) {
      setGlobalError('URL Host Dapodik tidak valid. Contoh: http://localhost:5774');
      return;
    }
    if (!npsnValid) {
      setGlobalError('NPSN Sekolah harus terdiri dari tepat 8 digit angka.');
      return;
    }
    if (!sanitizedToken) {
      setGlobalError('Token WebService Dapodik wajib diisi (tempel token tanpa kata Bearer).');
      return;
    }

    const cfg = saveDapodikConfig(buildCurrentConfig(), rememberToken);
    setBaseUrl(cfg.baseUrl);
    setToken(cfg.token);

    setIsTesting(true);
    updateEndpointState('getSekolah', { status: 'loading' });

    try {
      const res = await fetchDapodikEndpoint<DapodikSekolah>(cfg, 'getSekolah');
      applyFetchResult('getSekolah', res);

      if (res.ok && res.rows.length > 0) {
        const sekolah = res.rows[0];
        const schoolName = sekolah.nama || 'Sekolah Terverifikasi';
        setSekolahData(sekolah);
        setLastTestedAt(res.fetchedAt);
        setLastSekolahName(schoolName);
        setActivePreviewTab('sekolah');
        saveDapodikConfig(
          buildCurrentConfig({
            lastTestedAt: res.fetchedAt,
            lastSekolahName: schoolName,
          }),
          rememberToken
        );
        setGlobalSuccess(`Berhasil terhubung ke Dapodik: ${schoolName} (${sekolah.npsn || cfg.npsn}) dalam ${res.latencyMs} ms.`);
      } else if (res.ok) {
        setLastTestedAt(res.fetchedAt);
        saveDapodikConfig(buildCurrentConfig({ lastTestedAt: res.fetchedAt }), rememberToken);
        setGlobalSuccess(`Koneksi berhasil (${res.latencyMs} ms), namun tidak ada baris profil sekolah yang dikembalikan untuk NPSN ${cfg.npsn}.`);
      } else {
        setGlobalError(res.error || 'Gagal menguji koneksi ke Dapodik.');
      }
    } finally {
      setIsTesting(false);
    }
  };

  const handleFetchSekolahOnly = async () => {
    setGlobalError(null);
    setGlobalSuccess(null);

    if (!urlValid || !npsnValid || !sanitizedToken) {
      setGlobalError('Pastikan URL Host Dapodik, NPSN 8 digit, dan Token WebService sudah terisi dengan benar.');
      return;
    }

    const cfg = saveDapodikConfig(buildCurrentConfig(), rememberToken);
    setBaseUrl(cfg.baseUrl);
    setToken(cfg.token);

    setIsFetchingSekolah(true);
    updateEndpointState('getSekolah', { status: 'loading' });

    try {
      const res = await fetchDapodikEndpoint<DapodikSekolah>(cfg, 'getSekolah');
      applyFetchResult('getSekolah', res);

      if (res.ok && res.rows.length > 0) {
        const sekolah = res.rows[0];
        const schoolName = sekolah.nama || 'Sekolah Terverifikasi';
        setSekolahData(sekolah);
        setActivePreviewTab('sekolah');
        const now = new Date().toISOString();
        setLastTestedAt(now);
        setLastSyncAt(now);
        setLastSekolahName(schoolName);
        saveDapodikConfig(
          buildCurrentConfig({
            lastTestedAt: now,
            lastSyncAt: now,
            lastSekolahName: schoolName,
          }),
          rememberToken
        );
        if (onSyncProfilSekolah && canEdit) {
          onSyncProfilSekolah(sekolah);
        }
        setGlobalSuccess(
          `Berhasil menarik profil sekolah ${schoolName} (${sekolah.npsn || cfg.npsn}) dalam ${res.latencyMs} ms${onSyncProfilSekolah && canEdit ? ' dan memperbarui menu Profil Sekolah.' : '.'}`
        );
      } else if (res.ok) {
        setGlobalSuccess(`Endpoint merespons (${res.latencyMs} ms), namun tidak ada data profil sekolah untuk NPSN ${cfg.npsn}.`);
      } else {
        setGlobalError(res.error || 'Gagal menarik data profil sekolah dari Dapodik.');
      }
    } finally {
      setIsFetchingSekolah(false);
    }
  };

  const handleFetchRombelOnly = async () => {
    setGlobalError(null);
    setGlobalSuccess(null);

    if (!urlValid || !npsnValid || !sanitizedToken) {
      setGlobalError('Pastikan URL Host Dapodik, NPSN 8 digit, dan Token WebService sudah terisi dengan benar.');
      return;
    }

    const cfg = saveDapodikConfig(buildCurrentConfig(), rememberToken);
    setBaseUrl(cfg.baseUrl);
    setToken(cfg.token);

    setIsFetchingRombel(true);
    updateEndpointState('getRombonganBelajar', { status: 'loading' });

    try {
      const res = await fetchDapodikEndpoint<DapodikRombel>(cfg, 'getRombonganBelajar');
      applyFetchResult('getRombonganBelajar', res);

      if (res.ok) {
        setRombelData(res.rows);
        setActivePreviewTab('rombel');
        const now = new Date().toISOString();
        setLastSyncAt(now);
        saveDapodikConfig(buildCurrentConfig({ lastSyncAt: now }), rememberToken);
        if (onSyncRombel && canEdit) {
          onSyncRombel(res.rows);
        }
        setGlobalSuccess(
          `Berhasil menarik ${res.rows.length} data Rombongan Belajar dari Dapodik dalam ${res.latencyMs} ms.`
        );
      } else {
        setGlobalError(res.error || 'Gagal menarik data rombongan belajar dari Dapodik.');
      }
    } finally {
      setIsFetchingRombel(false);
    }
  };

  const handleFetchPdOnly = async () => {
    setGlobalError(null);
    setGlobalSuccess(null);

    if (!urlValid || !npsnValid || !sanitizedToken) {
      setGlobalError('Pastikan URL Host Dapodik, NPSN 8 digit, dan Token WebService sudah terisi dengan benar.');
      return;
    }

    const cfg = saveDapodikConfig(buildCurrentConfig(), rememberToken);
    setBaseUrl(cfg.baseUrl);
    setToken(cfg.token);

    setIsFetchingPd(true);
    updateEndpointState('getPesertaDidik', { status: 'loading' });

    try {
      const res = await fetchDapodikEndpoint<DapodikPesertaDidik>(cfg, 'getPesertaDidik');
      applyFetchResult('getPesertaDidik', res);

      if (res.ok) {
        setPdData(res.rows);
        setSelectedRombelFilter('Semua');
        setHideMissingReview(false);
        setMissingActionMap({});
        setActivePreviewTab('pd');
        const now = new Date().toISOString();
        setLastSyncAt(now);
        saveDapodikConfig(buildCurrentConfig({ lastSyncAt: now }), rememberToken);
        setGlobalSuccess(
          `Berhasil menarik ${res.rows.length} data Peserta Didik dari Dapodik dalam ${res.latencyMs} ms. Periksa tabel di bawah lalu klik "Sinkronkan ke Data Siswa".`
        );
      } else {
        setGlobalError(res.error || 'Gagal menarik data Peserta Didik dari Dapodik.');
      }
    } finally {
      setIsFetchingPd(false);
    }
  };

  const handleFetchGtkOnly = async () => {
    setGlobalError(null);
    setGlobalSuccess(null);

    if (!urlValid || !npsnValid || !sanitizedToken) {
      setGlobalError('Pastikan URL Host Dapodik, NPSN 8 digit, dan Token WebService sudah terisi dengan benar.');
      return;
    }

    const cfg = saveDapodikConfig(buildCurrentConfig(), rememberToken);
    setBaseUrl(cfg.baseUrl);
    setToken(cfg.token);

    setIsFetchingGtk(true);
    updateEndpointState('getGtk', { status: 'loading' });

    try {
      const res = await fetchDapodikEndpoint<DapodikGtk>(cfg, 'getGtk');
      applyFetchResult('getGtk', res);

      if (res.ok) {
        setGtkData(res.rows);
        setSelectedPtkFilter('Semua');
        setActivePreviewTab('gtk');
        const now = new Date().toISOString();
        setLastSyncAt(now);
        saveDapodikConfig(buildCurrentConfig({ lastSyncAt: now }), rememberToken);
        setGlobalSuccess(
          `Berhasil menarik ${res.rows.length} data Guru / GTK dari Dapodik dalam ${res.latencyMs} ms. Periksa tabel di bawah lalu klik "Sinkronkan ke Data Guru".`
        );
      } else {
        setGlobalError(res.error || 'Gagal menarik data Guru / GTK dari Dapodik.');
      }
    } finally {
      setIsFetchingGtk(false);
    }
  };

  const handleFetchAllData = async () => {
    setGlobalError(null);
    setGlobalSuccess(null);

    if (!urlValid || !npsnValid || !sanitizedToken) {
      setGlobalError('Pastikan URL Host Dapodik, NPSN 8 digit, dan Token WebService sudah terisi dengan benar.');
      return;
    }

    const cfg = saveDapodikConfig(buildCurrentConfig(), rememberToken);
    setBaseUrl(cfg.baseUrl);
    setToken(cfg.token);

    setIsFetchingAll(true);
    setEndpointStates({
      getSekolah: { status: 'loading' },
      getRombonganBelajar: { status: 'loading' },
      getPesertaDidik: { status: 'loading' },
      getGtk: { status: 'loading' },
    });

    try {
      const [sekolahRes, rombelRes, pdRes, gtkRes] = await Promise.all([
        fetchDapodikEndpoint<DapodikSekolah>(cfg, 'getSekolah'),
        fetchDapodikEndpoint<DapodikRombel>(cfg, 'getRombonganBelajar'),
        fetchDapodikEndpoint<DapodikPesertaDidik>(cfg, 'getPesertaDidik'),
        fetchDapodikEndpoint<DapodikGtk>(cfg, 'getGtk'),
      ]);

      applyFetchResult('getSekolah', sekolahRes);
      applyFetchResult('getRombonganBelajar', rombelRes);
      applyFetchResult('getPesertaDidik', pdRes);
      applyFetchResult('getGtk', gtkRes);

      if (sekolahRes.ok && sekolahRes.rows.length > 0) {
        setSekolahData(sekolahRes.rows[0]);
        setLastSekolahName(sekolahRes.rows[0].nama);
        if (onSyncProfilSekolah && canEdit) {
          onSyncProfilSekolah(sekolahRes.rows[0]);
        }
      }
      if (rombelRes.ok) {
        setRombelData(rombelRes.rows);
        if (onSyncRombel && canEdit) {
          onSyncRombel(rombelRes.rows);
        }
      }
      if (pdRes.ok) {
        setPdData(pdRes.rows);
        setSelectedRombelFilter('Semua');
        setHideMissingReview(false);
        setMissingActionMap({});
      }
      if (gtkRes.ok) {
        setGtkData(gtkRes.rows);
        setSelectedPtkFilter('Semua');
      }

      const now = new Date().toISOString();
      const anySuccess = sekolahRes.ok || rombelRes.ok || pdRes.ok || gtkRes.ok;

      if (anySuccess) {
        setLastTestedAt(now);
        setLastSyncAt(now);
        saveDapodikConfig(
          buildCurrentConfig({
            lastTestedAt: now,
            lastSyncAt: now,
            lastSekolahName: sekolahRes.rows?.[0]?.nama || lastSekolahName,
          }),
          rememberToken
        );
      }

      const errors = [
        !sekolahRes.ok ? `getSekolah: ${sekolahRes.error}` : null,
        !rombelRes.ok ? `getRombonganBelajar: ${rombelRes.error}` : null,
        !pdRes.ok ? `getPesertaDidik: ${pdRes.error}` : null,
        !gtkRes.ok ? `getGtk: ${gtkRes.error}` : null,
      ].filter(Boolean);

      if (errors.length === 0) {
        setActivePreviewTab(
          gtkRes.rows.length > 0 && pdRes.rows.length === 0
            ? 'gtk'
            : pdRes.rows.length > 0
            ? 'pd'
            : rombelRes.rows.length > 0
            ? 'rombel'
            : 'sekolah'
        );
        setGlobalSuccess(
          `Sinkronisasi Dapodik selesai: ${sekolahRes.rows.length} sekolah, ${rombelRes.rows.length} rombel, ${pdRes.rows.length} peserta didik, dan ${gtkRes.rows.length} guru/GTK berhasil ditarik.`
        );
      } else if (anySuccess) {
        setGlobalError(`Sebagian endpoint gagal dimuat: ${errors.join(' | ')}`);
      } else {
        setGlobalError(sekolahRes.error || rombelRes.error || pdRes.error || gtkRes.error || 'Gagal menarik data dari Dapodik.');
      }
    } finally {
      setIsFetchingAll(false);
    }
  };

  const handleSyncPdToMaster = async () => {
    if (!canEdit || mappedSiswaList.length === 0) return;
    setGlobalError(null);
    setGlobalSuccess(null);
    setIsSyncingToMaster(true);

    try {
      await onImportSiswa(mappedSiswaList, importMode);
      const now = new Date().toISOString();
      setLastSyncAt(now);
      saveDapodikConfig(buildCurrentConfig({ lastSyncAt: now }), rememberToken);
      setGlobalSuccess(
        `${mappedSiswaList.length} data peserta didik dari Dapodik berhasil disinkronkan ke Master Data Siswa (Mode: ${importMode === 'update' ? 'Perbarui & Tambah Baru' : 'Hanya Tambah Baru'}).`
      );
    } catch (err: any) {
      setGlobalError(err?.message || 'Gagal menyimpan data peserta didik ke Master Data Siswa.');
    } finally {
      setIsSyncingToMaster(false);
    }
  };

  const handleSyncGtkToMaster = async () => {
    if (!canEdit || mappedGuruList.length === 0) return;
    setGlobalError(null);
    setGlobalSuccess(null);
    setIsSyncingGuruToMaster(true);

    try {
      await onImportGuru(mappedGuruList, guruImportMode);
      const now = new Date().toISOString();
      setLastSyncAt(now);
      saveDapodikConfig(buildCurrentConfig({ lastSyncAt: now }), rememberToken);
      setGlobalSuccess(
        `${mappedGuruList.length} data Guru / GTK dari Dapodik berhasil disinkronkan ke Daftar Guru (Mode: ${guruImportMode === 'update' ? 'Perbarui & Tambah Baru' : 'Hanya Tambah Guru Baru'}). Status pensiun, mutasi, atau berhenti sebelumnya tetap dipertahankan.`
      );
    } catch (err: any) {
      setGlobalError(err?.message || 'Gagal menyimpan data Guru / GTK ke Daftar Guru.');
    } finally {
      setIsSyncingGuruToMaster(false);
    }
  };

  const handleConfirmMissingExit = async () => {
    if (!canEdit || !onMarkStudentsKeluar || selectedMissingExitItems.length === 0) return;
    setGlobalError(null);
    setGlobalSuccess(null);
    setIsProcessingMissing(true);
    try {
      await onMarkStudentsKeluar(selectedMissingExitItems);
      setGlobalSuccess(
        `${selectedMissingExitItems.length} siswa yang tidak ada di Dapodik berhasil dicatat sebagai Lulus / Mutasi Keluar.`
      );
    } catch (err: any) {
      setGlobalError(err?.message || 'Gagal memproses status siswa Lulus / Mutasi Keluar.');
    } finally {
      setIsProcessingMissing(false);
    }
  };

  const handleApplySemesterBanner = () => {
    if (!detectedSemester || !onApplyDetectedSemester || !canEdit) return;
    onApplyDetectedSemester(detectedSemester.tahunPelajaran, detectedSemester.semester);
    setGlobalSuccess(
      `Periode aplikasi berhasil disesuaikan ke TP ${detectedSemester.tahunPelajaran} Semester ${detectedSemester.semester} sesuai data rombel Dapodik.`
    );
  };

  const isConnected =
    endpointStates.getSekolah.status === 'success' ||
    endpointStates.getGtk.status === 'success' ||
    endpointStates.getPesertaDidik.status === 'success';
  const hasAnyError =
    endpointStates.getSekolah.status === 'error' ||
    endpointStates.getRombonganBelajar.status === 'error' ||
    endpointStates.getPesertaDidik.status === 'error' ||
    endpointStates.getGtk.status === 'error';

  const formatTime = (iso?: string) => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 max-w-6xl" id="dapodik-connection-panel">
      {/* Header Status Summary */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/20 shrink-0">
            <Plug className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                Koneksi WebService Dapodik
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  isConnected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : hasAnyError
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isConnected
                      ? 'bg-emerald-500 animate-pulse'
                      : hasAnyError
                      ? 'bg-rose-500'
                      : 'bg-slate-400'
                  }`}
                />
                {isConnected ? 'Terhubung ke Dapodik' : hasAnyError ? 'Koneksi Gagal' : 'Belum Diuji'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Terhubung ke endpoint resmi <span className="font-mono text-slate-700">/WebService/getSekolah</span>,{' '}
              <span className="font-mono text-slate-700">getRombonganBelajar</span>,{' '}
              <span className="font-mono text-slate-700">getPesertaDidik</span>, dan{' '}
              <span className="font-mono text-slate-700">getGtk</span>.
            </p>
            {(lastSekolahName || lastTestedAt || lastSyncAt) && (
              <div className="flex items-center gap-3 flex-wrap mt-2 text-[11px] text-slate-500">
                {lastSekolahName && (
                  <span className="font-semibold text-slate-700 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-blue-600" />
                    {lastSekolahName}
                  </span>
                )}
                {lastTestedAt && (
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    Tes terakhir: {formatTime(lastTestedAt)}
                  </span>
                )}
                {lastSyncAt && (
                  <span className="flex items-center gap-1">
                    <RefreshCw className="w-3 h-3 text-slate-400" />
                    Tarik data terakhir: {formatTime(lastSyncAt)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="text-left md:text-right text-[11px] text-slate-500 shrink-0">
          <div className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Mode Aktif</div>
          <div className="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-indigo-700">
            {mode === 'proxy' ? <Server className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
            {mode === 'proxy' ? 'Server Bridge PC (Proxy)' : 'Browser Langsung (Direct)'}
          </div>
        </div>
      </div>

      {/* Info Banner if opened from Cloud HTTPS Preview */}
      {isCloudHttpsHost && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-start gap-3">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1 leading-relaxed">
            <p className="font-bold">Catatan Akses dari Alamat Cloud (HTTPS)</p>
            <p className="text-amber-800">
              Alamat bawaan <span className="font-mono font-semibold">http://localhost:5774</span> hanya merujuk pada PC yang menjalankan aplikasi Dapodik.
              Agar mode <strong>Server Bridge PC (Proxy)</strong> dapat menjangkau Dapodik tanpa kendala CORS, jalankan aplikasi ini di PC operator yang sama atau satu jaringan LAN dengan Dapodik.
            </p>
          </div>
        </div>
      )}

      {/* Configuration Form Card */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs space-y-6">
        {/* Step 1: Network Mode Selector */}
        <div className="space-y-3">
          <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wider block">
            1. Pilih Mode Jaringan
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('proxy')}
              className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3.5 ${
                mode === 'proxy'
                  ? 'border-blue-600 bg-blue-50/60 shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  mode === 'proxy' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Server className="w-5 h-5" />
              </div>
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-xs text-slate-900">
                    Server Bridge PC (Proxy)
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Disarankan
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Permintaan dikirim melalui server lokal aplikasi (<span className="font-mono text-slate-700">/api/dapodik/proxy</span>) sehingga aman dari kendala CORS saat dijalankan di PC operator atau LAN yang sama dengan Dapodik.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('direct')}
              className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3.5 ${
                mode === 'direct'
                  ? 'border-indigo-600 bg-indigo-50/60 shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  mode === 'direct' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Globe className="w-5 h-5" />
              </div>
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-extrabold text-xs text-slate-900">
                    Browser Langsung (Direct)
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Browser memanggil langsung endpoint Dapodik tanpa perantara server. Membutuhkan izin CORS dan protokol yang cocok (HTTP → HTTP).
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Step 2: Three Main Dapodik Fields */}
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
            2. Tiga Data Utama Koneksi Dapodik
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* URL Host Dapodik */}
            <div className="space-y-1.5">
              <label
                htmlFor="dapodik-base-url"
                className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between"
              >
                <span>URL Host Dapodik</span>
                <button
                  type="button"
                  onClick={() => setBaseUrl('http://localhost:5774')}
                  className="text-[10px] font-semibold text-blue-600 hover:text-blue-700 normal-case cursor-pointer"
                >
                  Pakai bawaan
                </button>
              </label>
              <input
                id="dapodik-base-url"
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                onBlur={() => {
                  if (baseUrl.trim()) setBaseUrl(normalizeDapodikBaseUrl(baseUrl));
                }}
                placeholder="http://localhost:5774"
                className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 transition-all ${
                  baseUrl && !urlValid
                    ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
                }`}
              />
              <p className="text-[10px] text-slate-400">
                Bawaan: <span className="font-mono text-slate-600">http://localhost:5774</span> (atau IP PC Dapodik di LAN, misal <span className="font-mono text-slate-600">http://192.168.1.10:5774</span>).
              </p>
            </div>

            {/* NPSN Sekolah (8 digit) */}
            <div className="space-y-1.5">
              <label
                htmlFor="dapodik-npsn"
                className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between"
              >
                <span>NPSN Sekolah (8 digit)</span>
                <span
                  className={`text-[10px] font-mono font-bold ${
                    npsnValid ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {npsn.replace(/\D/g, '').length}/8 digit
                </span>
              </label>
              <input
                id="dapodik-npsn"
                type="text"
                inputMode="numeric"
                maxLength={8}
                value={npsn}
                onChange={(e) => setNpsn(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Contoh: 20530923"
                className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-xl text-xs font-mono tracking-widest text-slate-800 focus:bg-white focus:outline-none focus:ring-2 transition-all ${
                  npsn && !npsnValid
                    ? 'border-amber-300 focus:ring-amber-500/20 focus:border-amber-500'
                    : 'border-slate-200 focus:ring-blue-500/20 focus:border-blue-500'
                }`}
              />
              <p className="text-[10px] text-slate-400">
                Dikirim otomatis sebagai parameter <span className="font-mono text-slate-600">?npsn={npsn || 'XXXXXXXX'}</span> ke setiap endpoint.
              </p>
            </div>
          </div>

          {/* Token WebService */}
          <div className="space-y-1.5">
            <label
              htmlFor="dapodik-token"
              className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between"
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                Token WebService Dapodik
              </span>
              {token && (
                <button
                  type="button"
                  onClick={handleClearToken}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 hover:text-rose-700 normal-case cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Hapus Token
                </button>
              )}
            </label>
            <div className="relative">
              <input
                id="dapodik-token"
                type={showToken ? 'text' : 'password'}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text');
                  if (/^bearer\s+/i.test(pasted.trim())) {
                    e.preventDefault();
                    setToken(sanitizeDapodikToken(pasted));
                  }
                }}
                placeholder="Tempel token dari Dapodik → Pengaturan → Web Service (tanpa kata Bearer)"
                autoComplete="off"
                className="w-full pl-3.5 pr-11 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowToken((prev) => !prev)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={showToken ? 'Sembunyikan token' : 'Tampilkan token'}
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Buat token di aplikasi Dapodik pada menu <strong>Pengaturan → Web Service</strong>. Cukup tempel tokennya saja, tanpa perlu mengetik kata <span className="font-mono font-semibold text-slate-700">Bearer</span>.
                {tokenHadBearerPrefix && (
                  <span className="ml-1.5 text-emerald-700 font-semibold">
                    (Awalan &ldquo;Bearer&rdquo; akan dihapus otomatis)
                  </span>
                )}
              </p>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer shrink-0 select-none">
                <input
                  type="checkbox"
                  checked={rememberToken}
                  onChange={(e) => setRememberToken(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Ingat token di perangkat ini</span>
              </label>
            </div>
          </div>
        </div>

        {/* Live Feedback Messages */}
        {saveBanner && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{saveBanner}</span>
          </div>
        )}

        {globalSuccess && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-semibold flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{globalSuccess}</span>
          </div>
        )}

        {globalError && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs font-medium flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{globalError}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-4 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Header <span className="font-mono text-slate-700">Authorization: Bearer</span> ditambahkan otomatis saat permintaan dikirim.</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveSettings}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan Pengaturan
              </button>
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTesting || isFetchingSekolah || isFetchingRombel || isFetchingPd || isFetchingGtk || isFetchingAll}
                className="px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                {isTesting ? 'Menguji Koneksi...' : 'Uji Koneksi'}
              </button>
              <button
                type="button"
                onClick={handleFetchAllData}
                disabled={isFetchingAll || isTesting || isFetchingSekolah || isFetchingRombel || isFetchingPd || isFetchingGtk}
                className="px-4 py-2 bg-[#17469e] hover:bg-[#10357a] text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Download className={`w-3.5 h-3.5 ${isFetchingAll ? 'animate-bounce' : ''}`} />
                {isFetchingAll ? 'Menarik 4 Endpoint...' : 'Tarik Semua Data'}
              </button>
            </div>
          </div>

          {/* 4 Individual Fetch Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleFetchSekolahOnly}
              disabled={isFetchingSekolah || isFetchingAll || isTesting || isFetchingRombel || isFetchingPd || isFetchingGtk}
              className="px-3.5 py-2.5 bg-white hover:bg-blue-50 text-slate-800 border border-slate-200 hover:border-blue-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Building2 className={`w-4 h-4 text-[#17469e] shrink-0 ${isFetchingSekolah ? 'animate-pulse' : ''}`} />
              <span>{isFetchingSekolah ? 'Menarik Profil...' : 'Tarik Data Profil Sekolah'}</span>
            </button>
            <button
              type="button"
              onClick={handleFetchGtkOnly}
              disabled={isFetchingGtk || isFetchingAll || isTesting || isFetchingSekolah || isFetchingRombel || isFetchingPd}
              className="px-3.5 py-2.5 bg-white hover:bg-emerald-50 text-slate-800 border border-slate-200 hover:border-emerald-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <UserCheck className={`w-4 h-4 text-emerald-600 shrink-0 ${isFetchingGtk ? 'animate-pulse' : ''}`} />
              <span>{isFetchingGtk ? 'Menarik Data Guru...' : 'Tarik Data Guru'}</span>
            </button>
            <button
              type="button"
              onClick={handleFetchRombelOnly}
              disabled={isFetchingRombel || isFetchingAll || isTesting || isFetchingSekolah || isFetchingPd || isFetchingGtk}
              className="px-3.5 py-2.5 bg-white hover:bg-indigo-50 text-slate-800 border border-slate-200 hover:border-indigo-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Layers className={`w-4 h-4 text-indigo-600 shrink-0 ${isFetchingRombel ? 'animate-pulse' : ''}`} />
              <span>{isFetchingRombel ? 'Menarik Rombel...' : 'Tarik Data Rombel'}</span>
            </button>
            <button
              type="button"
              onClick={handleFetchPdOnly}
              disabled={isFetchingPd || isFetchingAll || isTesting || isFetchingSekolah || isFetchingRombel || isFetchingGtk}
              className="px-3.5 py-2.5 bg-white hover:bg-amber-50 text-slate-800 border border-slate-200 hover:border-amber-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <GraduationCap className={`w-4 h-4 text-amber-600 shrink-0 ${isFetchingPd ? 'animate-pulse' : ''}`} />
              <span>{isFetchingPd ? 'Menarik Siswa...' : 'Tarik Data Peserta Didik'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Endpoint Diagnostics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {ENDPOINT_META.map((ep) => {
          const st = endpointStates[ep.name];
          const previewUrl = buildDapodikEndpointUrl(normalizedUrl, ep.name, npsn || 'XXXXXXXX');

          return (
            <div
              key={ep.name}
              className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-slate-800">{ep.label}</div>
                  <div className="text-[10px] font-mono text-slate-500 mt-0.5">{ep.path}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                    st.status === 'success'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : st.status === 'error'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : st.status === 'loading'
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {st.status === 'success'
                    ? 'OK'
                    : st.status === 'error'
                    ? 'Gagal'
                    : st.status === 'loading'
                    ? 'Memuat...'
                    : 'Siap'}
                </span>
              </div>

              <div className="text-[10px] font-mono text-slate-400 break-all bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5">
                {previewUrl}
              </div>

              {st.status === 'success' && (
                <div className="flex items-center justify-between text-[11px] text-emerald-700 font-semibold pt-0.5">
                  <span>{st.count ?? 0} data ditemukan</span>
                  <span className="font-mono text-[10px] text-slate-500">{st.latencyMs ?? 0} ms</span>
                </div>
              )}

              {st.status === 'error' && st.error && (
                <p className="text-[10px] text-rose-700 leading-relaxed line-clamp-3" title={st.error}>
                  {st.error}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Detected Semester Banner from Dapodik Rombel */}
      {detectedSemester && (
        <div
          className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isSemesterMismatch
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs">
            <Calendar
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                isSemesterMismatch ? 'text-amber-600' : 'text-emerald-600'
              }`}
            />
            <div className="space-y-0.5">
              <div className="font-bold">
                Periode Dapodik Terdeteksi: TP {detectedSemester.tahunPelajaran} ({detectedSemester.semester})
                <span className="ml-1.5 font-mono text-[11px] opacity-80">
                  [{detectedSemester.semesterId}]
                </span>
              </div>
              <p className="text-[11px] opacity-90">
                {isSemesterMismatch
                  ? `Periode aktif aplikasi saat ini adalah TP ${currentTahunPelajaran || '-'} (${currentSemester || '-'}). Klik tombol di samping untuk menyesuaikan.`
                  : `Sudah sesuai dengan periode aktif aplikasi (${detectedSemester.sourceCount} rombel reguler).`}
              </p>
            </div>
          </div>
          {isSemesterMismatch && canEdit && onApplyDetectedSemester && (
            <button
              type="button"
              onClick={handleApplySemesterBanner}
              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sesuaikan Semester Aktif
            </button>
          )}
        </div>
      )}

      {/* Live Preview Data Section */}
      {(sekolahData || rombelData.length > 0 || pdData.length > 0 || gtkData.length > 0) && (
        <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100 bg-slate-50/70">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActivePreviewTab('sekolah')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                  activePreviewTab === 'sekolah'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Profil Sekolah
              </button>
              <button
                type="button"
                onClick={() => setActivePreviewTab('rombel')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                  activePreviewTab === 'rombel'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Rombel ({rombelData.length})
              </button>
              <button
                type="button"
                onClick={() => setActivePreviewTab('pd')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                  activePreviewTab === 'pd'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Peserta Didik ({pdData.length})
              </button>
              <button
                type="button"
                onClick={() => setActivePreviewTab('gtk')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                  activePreviewTab === 'gtk'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                Guru / GTK ({gtkData.length})
              </button>
            </div>

            {activePreviewTab === 'sekolah' && sekolahData && canEdit && (
              <div className="flex items-center gap-2 flex-wrap">
                {onSyncProfilSekolah && (
                  <button
                    type="button"
                    onClick={() => {
                      onSyncProfilSekolah(sekolahData);
                      setGlobalSuccess('Profil sekolah dari Dapodik berhasil disimpan ke menu Profil Sekolah.');
                    }}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Simpan ke Profil Sekolah</span>
                  </button>
                )}
                {onNavigateToProfil && (
                  <button
                    type="button"
                    onClick={onNavigateToProfil}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Building2 className="w-3.5 h-3.5 text-[#17469e]" />
                    <span>Lihat Profil Sekolah</span>
                  </button>
                )}
              </div>
            )}

            {activePreviewTab === 'rombel' && rombelData.length > 0 && canEdit && onSyncRombel && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    onSyncRombel(rombelData);
                    setGlobalSuccess(
                      `${regularRombelCount || rombelData.length} rombel reguler dari Dapodik berhasil disimpan ke Daftar Rombel & Profil Sekolah.`
                    );
                  }}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan Rombel Reguler ({regularRombelCount || rombelData.length})</span>
                </button>
              </div>
            )}

            {activePreviewTab === 'pd' && pdData.length > 0 && canEdit && (
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as 'update' | 'skip')}
                  className="px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-slate-200 rounded-xl text-slate-700"
                >
                  <option value="update">Perbarui &amp; Tambah Baru</option>
                  <option value="skip">Hanya Tambah Siswa Baru</option>
                </select>
                <button
                  type="button"
                  onClick={handleSyncPdToMaster}
                  disabled={isSyncingToMaster}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingToMaster ? 'animate-spin' : ''}`} />
                  {isSyncingToMaster
                    ? 'Menyinkronkan...'
                    : `Sinkronkan ke Data Siswa (${mappedSiswaList.length})`}
                </button>
              </div>
            )}

            {activePreviewTab === 'gtk' && gtkData.length > 0 && canEdit && (
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={guruImportMode}
                  onChange={(e) => setGuruImportMode(e.target.value as 'update' | 'skip')}
                  className="px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-slate-200 rounded-xl text-slate-700"
                >
                  <option value="update">Perbarui &amp; Tambah Baru</option>
                  <option value="skip">Hanya Tambah Guru Baru</option>
                </select>
                <button
                  type="button"
                  onClick={handleSyncGtkToMaster}
                  disabled={isSyncingGuruToMaster}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGuruToMaster ? 'animate-spin' : ''}`} />
                  {isSyncingGuruToMaster
                    ? 'Menyinkronkan...'
                    : `Sinkronkan ke Data Guru (${mappedGuruList.length})`}
                </button>
              </div>
            )}
          </div>

          <div className="p-5">
            {/* TAB: PROFIL SEKOLAH */}
            {activePreviewTab === 'sekolah' && (
              sekolahData ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  {[
                    { label: 'Nama Sekolah', value: sekolahData.nama },
                    { label: 'NPSN', value: sekolahData.npsn, mono: true },
                    { label: 'NSS', value: sekolahData.nss, mono: true },
                    { label: 'Bentuk Pendidikan', value: sekolahData.bentuk_pendidikan_id_str },
                    { label: 'Status Sekolah', value: sekolahData.status_sekolah_str },
                    { label: 'Alamat Jalan', value: sekolahData.alamat_jalan },
                    {
                      label: 'Desa / Kelurahan',
                      value: [sekolahData.nama_dusun, sekolahData.desa_kelurahan].filter(Boolean).join(', '),
                    },
                    { label: 'Kecamatan', value: sekolahData.kecamatan },
                    { label: 'Kabupaten / Kota', value: sekolahData.kabupaten_kota },
                    { label: 'Provinsi', value: sekolahData.provinsi },
                    { label: 'Kode Pos', value: sekolahData.kode_pos, mono: true },
                    { label: 'Email', value: sekolahData.email },
                    { label: 'Website', value: sekolahData.website },
                    { label: 'No. Telepon', value: sekolahData.nomor_telepon, mono: true },
                    {
                      label: 'Koordinat',
                      value:
                        sekolahData.lintang || sekolahData.bujur
                          ? `${sekolahData.lintang || '-'}, ${sekolahData.bujur || '-'}`
                          : '-',
                      mono: true,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-100 space-y-1"
                    >
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {item.label}
                      </div>
                      <div className={`font-semibold text-slate-800 break-words ${item.mono ? 'font-mono' : ''}`}>
                        {item.value || '-'}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Belum ada data profil sekolah. Klik <strong>Uji Koneksi</strong> atau <strong>Tarik Semua Data</strong>.
                </p>
              )
            )}

            {/* TAB: ROMBONGAN BELAJAR */}
            {activePreviewTab === 'rombel' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative max-w-sm flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={rombelSearch}
                      onChange={(e) => setRombelSearch(e.target.value)}
                      placeholder="Cari nama rombel, tingkat, wali kelas..."
                      className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Rombel Reguler: <strong className="text-slate-800">{regularRombelCount}</strong> · Non-Reguler/Ekskul:{' '}
                    <strong className="text-slate-700">{Math.max(0, rombelData.length - regularRombelCount)}</strong> (kelas reguler diprioritaskan untuk siswa)
                  </p>
                </div>
                {filteredRombel.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">
                    Tidak ada data rombongan belajar.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                          <th className="py-3 px-3 text-center w-10">No</th>
                          <th className="py-3 px-3">Nama Rombel</th>
                          <th className="py-3 px-3">Jenis</th>
                          <th className="py-3 px-3">Tingkat</th>
                          <th className="py-3 px-3">Wali Kelas</th>
                          <th className="py-3 px-3">Kurikulum</th>
                          <th className="py-3 px-3">Ruang</th>
                          <th className="py-3 px-3 text-center">Anggota</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRombel.map((r, idx) => {
                          const regular = isRegularRombel(r);
                          return (
                            <tr key={r.rombongan_belajar_id || idx} className="hover:bg-slate-50/60">
                              <td className="py-2.5 px-3 text-center text-slate-400 tabular-nums">{idx + 1}</td>
                              <td className="py-2.5 px-3 font-bold text-slate-800">{r.nama || '-'}</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                    regular
                                      ? 'bg-blue-50 text-blue-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {r.jenis_rombel_str || (regular ? 'Reguler' : 'Ekskul')}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">{r.tingkat_pendidikan_id_str || r.tingkat_pendidikan_id || '-'}</td>
                              <td className="py-2.5 px-3 text-slate-700">{r.ptk_id_str || '-'}</td>
                              <td className="py-2.5 px-3 text-slate-500">{r.kurikulum_id_str || '-'}</td>
                              <td className="py-2.5 px-3 text-slate-500">{r.id_ruang_str || '-'}</td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold text-blue-700 tabular-nums">
                                {Array.isArray(r.anggota_rombel) ? r.anggota_rombel.length : 0}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB: PESERTA DIDIK */}
            {activePreviewTab === 'pd' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap flex-1">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={pdSearch}
                        onChange={(e) => setPdSearch(e.target.value)}
                        placeholder="Cari nama, NISN, NIPD, rombel..."
                        className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                    <select
                      value={selectedRombelFilter}
                      onChange={(e) => setSelectedRombelFilter(e.target.value)}
                      className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-medium"
                    >
                      {uniqueRombelNames.map((name) => (
                        <option key={name} value={name}>
                          {name === 'Semua' ? 'Semua Rombel' : name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Menampilkan <strong className="text-slate-800">{filteredPd.length}</strong> dari {pdData.length} PD Dapodik (Master saat ini: <strong>{currentSiswaCount}</strong> siswa)
                  </div>
                </div>

                {/* Konfirmasi Siswa Tidak Tercantum di Dapodik (Lulus / Keluar) */}
                {missingStudents.length > 0 && !hideMissingReview && canEdit && onMarkStudentsKeluar && (
                  <div className="border border-amber-200 bg-amber-50/60 rounded-xl p-4 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <UserMinus className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <h4 className="text-xs font-extrabold text-amber-950">
                            {missingStudents.length} Siswa Aktif Tidak Tercantum di Dapodik
                          </h4>
                          <p className="text-[11px] text-amber-800 mt-0.5">
                            Siswa berikut ada di data lokal namun sudah tidak muncul di daftar aktif Dapodik. Tandai sebagai Lulus / Mutasi Keluar agar jumlah siswa tetap sinkron.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-900">
                          <span>Tgl Keluar:</span>
                          <input
                            type="date"
                            value={missingExitDate}
                            onChange={(e) => setMissingExitDate(e.target.value)}
                            className="px-2 py-1 text-[11px] bg-white border border-amber-200 rounded-lg text-slate-800"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setHideMissingReview(true)}
                          className="px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-white rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Tutup
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="text-amber-900 font-semibold">Set cepat semua:</span>
                      {(['Lulus', 'Mutasi Keluar', 'Pertahankan'] as MissingStudentAction[]).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            const next: Record<string, MissingStudentAction> = {};
                            missingStudents.forEach((s) => {
                              next[getMissingKey(s)] = preset;
                            });
                            setMissingActionMap(next);
                          }}
                          className="px-2.5 py-1 bg-white hover:bg-amber-100 border border-amber-200 rounded-lg font-bold text-amber-900 cursor-pointer whitespace-nowrap"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <div className="overflow-x-auto max-h-56 overflow-y-auto bg-white border border-amber-200/80 rounded-lg">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-amber-50/90 border-b border-amber-100 text-[10px] font-bold text-amber-900 uppercase">
                          <tr>
                            <th className="py-2 px-3 w-10 text-center">No</th>
                            <th className="py-2 px-3">Nama Siswa</th>
                            <th className="py-2 px-3">NISN</th>
                            <th className="py-2 px-3">Kelas Terakhir</th>
                            <th className="py-2 px-3 w-44">Status Tindakan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {missingStudents.map((s, idx) => {
                            const key = getMissingKey(s);
                            const currentChoice = getMissingAction(s);
                            return (
                              <tr key={`${key}-${idx}`} className="hover:bg-slate-50/70">
                                <td className="py-2 px-3 text-center text-slate-400 tabular-nums">{idx + 1}</td>
                                <td className="py-2 px-3 font-semibold text-slate-800">{s.nama}</td>
                                <td className="py-2 px-3 font-mono text-[11px] text-slate-600 tabular-nums">
                                  {s.nisn || '-'}
                                </td>
                                <td className="py-2 px-3 text-slate-600">{s.rombelSaatIni || s.kelas || '-'}</td>
                                <td className="py-2 px-3">
                                  <select
                                    value={currentChoice}
                                    onChange={(e) =>
                                      setMissingActionMap((prev) => ({
                                        ...prev,
                                        [key]: e.target.value as MissingStudentAction,
                                      }))
                                    }
                                    aria-label={`Tindakan untuk ${s.nama}`}
                                    className="w-full px-2 py-1 text-[11px] font-semibold bg-white border border-slate-200 rounded-lg text-slate-800"
                                  >
                                    <option value="Lulus">Tandai Lulus</option>
                                    <option value="Mutasi Keluar">Mutasi Keluar</option>
                                    <option value="Pertahankan">Pertahankan Aktif</option>
                                  </select>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-[11px] text-amber-900 tabular-nums">
                        {selectedMissingExitItems.length} siswa akan dipindahkan ke daftar Mutasi Keluar / Lulus.
                      </span>
                      <button
                        type="button"
                        onClick={handleConfirmMissingExit}
                        disabled={isProcessingMissing || selectedMissingExitItems.length === 0}
                        className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>
                          {isProcessingMissing
                            ? 'Memproses...'
                            : `Konfirmasi Lulus / Keluar (${selectedMissingExitItems.length})`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {filteredPd.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">
                    Tidak ada data peserta didik yang cocok.
                  </p>
                ) : (
                  <div className="overflow-x-auto max-h-[480px] overflow-y-auto border border-slate-100 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-50 z-10">
                        <tr className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                          <th className="py-3 px-3 text-center w-10">No</th>
                          <th className="py-3 px-3">Nama Peserta Didik</th>
                          <th className="py-3 px-3">NISN / NIPD</th>
                          <th className="py-3 px-3 text-center">JK</th>
                          <th className="py-3 px-3">Rombel</th>
                          <th className="py-3 px-3">TTL</th>
                          <th className="py-3 px-3">Nama Ibu / Ayah</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredPd.map((pd, idx) => {
                          const rombelName = resolveRombelName(pd, rombelLookup);
                          return (
                            <tr key={pd.peserta_didik_id || pd.nisn || idx} className="hover:bg-slate-50/60">
                              <td className="py-2.5 px-3 text-center text-slate-400">{idx + 1}</td>
                              <td className="py-2.5 px-3 font-bold text-slate-800">{pd.nama || '-'}</td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                <div>{pd.nisn || '-'}</div>
                                <div className="text-[10px] text-slate-400">{pd.nipd || '-'}</div>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    String(pd.jenis_kelamin || '').toUpperCase().startsWith('P')
                                      ? 'bg-pink-50 text-pink-700'
                                      : 'bg-blue-50 text-blue-700'
                                  }`}
                                >
                                  {pd.jenis_kelamin || '-'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-700">{rombelName || '-'}</td>
                              <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                                {[pd.tempat_lahir, pd.tanggal_lahir].filter(Boolean).join(', ') || '-'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-500">
                                {pd.nama_ibu || pd.nama_ayah || pd.nama_wali || '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB: GURU / GTK */}
            {activePreviewTab === 'gtk' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap flex-1">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={gtkSearch}
                        onChange={(e) => setGtkSearch(e.target.value)}
                        placeholder="Cari nama, NIP, NUPTK, jenis PTK..."
                        className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                    <select
                      value={selectedPtkFilter}
                      onChange={(e) => setSelectedPtkFilter(e.target.value)}
                      className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-medium"
                    >
                      {uniqueJenisPtk.map((name) => (
                        <option key={name} value={name}>
                          {name === 'Semua' ? 'Semua Jenis PTK' : name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Menampilkan <strong className="text-slate-800">{filteredGtk.length}</strong> dari {mappedGuruList.length} GTK Dapodik (Daftar saat ini: <strong>{currentGuruCount}</strong> guru)
                  </div>
                </div>

                {filteredGtk.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">
                    Belum ada data Guru / GTK yang ditarik. Klik tombol <strong>Tarik Data Guru</strong>.
                  </p>
                ) : (
                  <div className="overflow-x-auto max-h-[480px] overflow-y-auto border border-slate-100 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-50 z-10">
                        <tr className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                          <th className="py-3 px-3 text-center w-10">No</th>
                          <th className="py-3 px-3">Nama Guru / PTK</th>
                          <th className="py-3 px-3">NIP / NUPTK</th>
                          <th className="py-3 px-3 text-center">JK</th>
                          <th className="py-3 px-3">Jenis PTK</th>
                          <th className="py-3 px-3">Status Kepegawaian</th>
                          <th className="py-3 px-3">Golongan</th>
                          <th className="py-3 px-3">No. HP / Email</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredGtk.map((g, idx) => (
                          <tr key={`${g.nip}-${g.nuptk || g.nama}-${idx}`} className="hover:bg-slate-50/60">
                            <td className="py-2.5 px-3 text-center text-slate-400">{idx + 1}</td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-800">{g.nama || '-'}</div>
                              {g.tugasTambahan && (
                                <div className="text-[10px] text-indigo-600 font-medium">{g.tugasTambahan}</div>
                              )}
                              {g.statusKeaktifan && g.statusKeaktifan !== 'Aktif' && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  {g.statusKeaktifan}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                              <div>{g.nip || '-'}</div>
                              <div className="text-[10px] text-slate-400">{g.nuptk || '-'}</div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  g.jenisKelamin === 'P'
                                    ? 'bg-pink-50 text-pink-700'
                                    : 'bg-blue-50 text-blue-700'
                                }`}
                              >
                                {g.jenisKelamin}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-700">{g.jenisPtk || '-'}</td>
                            <td className="py-2.5 px-3 text-slate-600">{g.statusKepegawaian || g.status || '-'}</td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{g.pangkatGolongan || '-'}</td>
                            <td className="py-2.5 px-3 text-slate-500">
                              <div>{g.hp || g.telepon || '-'}</div>
                              {g.email && <div className="text-[10px] text-slate-400">{g.email}</div>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
