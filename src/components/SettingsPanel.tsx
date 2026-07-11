import React, { useState } from 'react';
import { AppUser, AppUserRole } from '../types';
import {
  Settings,
  Shield,
  Sliders,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Info,
  Search,
  UserPlus,
  Database,
  Mail,
  Send,
  ExternalLink,
  Lock,
  Star,
  HardDrive,
  Cloud,
  RefreshCw,
  AlertCircle,
  CheckCircle,
  FileText,
  FolderOpen,
  LayoutGrid,
  List,
} from 'lucide-react';

interface SettingsPanelProps {
  spreadsheetId: string;
  spreadsheetTitle: string;
  onUpdateSpreadsheetId: (id: string) => Promise<void>;
  suratMasukPrefix: string;
  suratKeluarPrefix: string;
  onUpdatePrefixes: (masuk: string, keluar: string) => void;
  users: AppUser[];
  onAddUser: (user: Omit<AppUser, 'id' | 'createdAt'>) => void;
  onUpdateUser: (id: string, updated: Partial<AppUser>) => void;
  onDeleteUser: (id: string) => void;
  currentUserEmail: string | null;
  isDataLoading: boolean;
  // Google Drive & Backup Integration Props
  accessToken: string | null;
  siswa: any[];
  guru: any[];
  suratMasuk: any[];
  suratKeluar: any[];
}

export default function SettingsPanel({
  spreadsheetId,
  spreadsheetTitle,
  onUpdateSpreadsheetId,
  suratMasukPrefix,
  suratKeluarPrefix,
  onUpdatePrefixes,
  users,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  currentUserEmail,
  isDataLoading,
  accessToken,
  siswa,
  guru,
  suratMasuk,
  suratKeluar,
}: SettingsPanelProps) {
  // Navigation tabs within Settings
  const [activeSubTab, setActiveSubTab] = useState<'users' | 'prefixes' | 'spreadsheet' | 'drive'>('users');

  // Google Drive & Backup Explorer state hooks
  const [quota, setQuota] = useState<any | null>(null);
  const [files, setFiles] = useState<any[]>([]);
  const [driveFilesLoading, setDriveFilesLoading] = useState(false);
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupSuccess, setBackupSuccess] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [driveViewMode, setDriveViewMode] = useState<'list' | 'grid'>('list');

  // Spreadsheet ID editing
  const [editingSheetId, setEditingSheetId] = useState(false);
  const [tempSheetId, setTempSheetId] = useState(spreadsheetId);
  const [sheetSaveError, setSheetSaveError] = useState<string | null>(null);
  const [sheetSaveSuccess, setSheetSaveSuccess] = useState(false);

  // Prefixes editing
  const [tempMasukPrefix, setTempMasukPrefix] = useState(suratMasukPrefix);
  const [tempKeluarPrefix, setTempKeluarPrefix] = useState(suratKeluarPrefix);
  const [prefixSaveSuccess, setPrefixSaveSuccess] = useState(false);

  // User management states
  const [userSearch, setUserSearch] = useState('');
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<AppUserRole>('Guru');
  const [userAddError, setUserAddError] = useState<string | null>(null);

  // Edit user state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserRole, setEditUserRole] = useState<AppUserRole>('Guru');

  // Custom delete state hooks to replace window.confirm
  const [userToDelete, setUserToDelete] = useState<AppUser | null>(null);
  const [driveFileToDelete, setDriveFileToDelete] = useState<{ id: string, name: string } | null>(null);
  const [driveFileDeleteError, setDriveFileDeleteError] = useState<string | null>(null);

  // Check current user's role
  const currentUserObj = users.find(u => u.email.toLowerCase() === currentUserEmail?.toLowerCase());
  const currentUserRole: AppUserRole = currentUserObj?.role || 'Guru';
  const hasManagePermission = currentUserRole === 'Superadmin' || currentUserRole === 'Admin';

  // Filtered users
  const filteredUsers = users.filter(u =>
    u.name.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.email.toLowerCase().includes(userSearch.toLowerCase())
  );

  // Handle spreadsheet ID save
  const handleSaveSheetId = async () => {
    if (!tempSheetId.trim()) {
      setSheetSaveError('ID Spreadsheet tidak boleh kosong.');
      return;
    }
    setSheetSaveError(null);
    setSheetSaveSuccess(false);
    try {
      await onUpdateSpreadsheetId(tempSheetId.trim());
      setSheetSaveSuccess(true);
      setEditingSheetId(false);
      setTimeout(() => setSheetSaveSuccess(false), 3000);
    } catch (err: any) {
      setSheetSaveError(err.message || 'Gagal menyambungkan ke Google Sheets.');
    }
  };

  // Handle prefixes save
  const handleSavePrefixes = () => {
    if (!tempMasukPrefix.trim() || !tempKeluarPrefix.trim()) {
      return;
    }
    onUpdatePrefixes(tempMasukPrefix.trim(), tempKeluarPrefix.trim());
    setPrefixSaveSuccess(true);
    setTimeout(() => setPrefixSaveSuccess(false), 3000);
  };

  // Handle add user
  const handleAddUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUserAddError(null);

    const emailTrimmed = newUserEmail.trim().toLowerCase();
    const nameTrimmed = newUserName.trim();

    if (!nameTrimmed) {
      setUserAddError('Nama pengguna tidak boleh kosong.');
      return;
    }
    if (!emailTrimmed) {
      setUserAddError('Email pengguna tidak boleh kosong.');
      return;
    }
    // Check if email already registered
    if (users.some(u => u.email.toLowerCase() === emailTrimmed)) {
      setUserAddError('Email ini sudah terdaftar sebagai pengguna.');
      return;
    }

    onAddUser({
      name: nameTrimmed,
      email: emailTrimmed,
      role: newUserRole
    });

    // Reset and close
    setNewUserName('');
    setNewUserEmail('');
    setNewUserRole('Guru');
    setShowAddUserModal(false);
  };

  // Handle start editing user
  const startEditUser = (user: AppUser) => {
    setEditingUserId(user.id);
    setEditUserName(user.name);
    setEditUserRole(user.role);
  };

  // Handle save edit user
  const handleSaveUserEdit = (id: string) => {
    if (!editUserName.trim()) return;
    onUpdateUser(id, {
      name: editUserName.trim(),
      role: editUserRole
    });
    setEditingUserId(null);
  };

  // Helper to render role badge
  const renderRoleBadge = (role: AppUserRole) => {
    switch (role) {
      case 'Superadmin':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 text-[10px] font-black uppercase tracking-wider rounded-full bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-sm">
            <Star className="w-3 h-3 fill-white" />
            Superadmin
          </span>
        );
      case 'Admin':
        return (
          <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
            Admin
          </span>
        );
      case 'Kepala Sekolah':
        return (
          <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
            Kepala Sekolah
          </span>
        );
      case 'Guru':
        return (
          <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full bg-blue-50 text-blue-700 border border-blue-100">
            Guru / Pendidik
          </span>
        );
      default:
        return null;
    }
  };

  // Google Drive & Backup helpers
  const loadDriveInfo = async () => {
    if (!accessToken) return;
    setDriveFilesLoading(true);
    try {
      const { getDriveQuota, listDriveFiles } = await import('../lib/drive');
      const [quotaData, filesData] = await Promise.all([
        getDriveQuota(accessToken).catch(() => null),
        listDriveFiles(accessToken).catch(() => [])
      ]);
      setQuota(quotaData);
      setFiles(filesData);
    } catch (e) {
      console.error('Failed to load Google Drive info:', e);
    } finally {
      setDriveFilesLoading(false);
    }
  };

  React.useEffect(() => {
    if (activeSubTab === 'drive' && accessToken) {
      loadDriveInfo();
    }
  }, [activeSubTab, accessToken]);

  const formatBytes = (bytesStr?: string, decimals = 2) => {
    if (!bytesStr) return '-';
    const bytes = parseInt(bytesStr, 10);
    if (isNaN(bytes) || bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const handleDeleteDriveFile = (fileId: string, fileName: string) => {
    setDriveFileToDelete({ id: fileId, name: fileName });
    setDriveFileDeleteError(null);
  };

  const handleConfirmDeleteDriveFile = async () => {
    if (!driveFileToDelete || !accessToken) return;
    const fileId = driveFileToDelete.id;
    try {
      const { deleteDriveFile } = await import('../lib/drive');
      await deleteDriveFile(accessToken, fileId);
      setFiles(prev => prev.filter(f => f.id !== fileId));
      setDriveFileToDelete(null);
      setDriveFileDeleteError(null);
      const { getDriveQuota } = await import('../lib/drive');
      const quotaData = await getDriveQuota(accessToken);
      setQuota(quotaData);
    } catch (err: any) {
      setDriveFileDeleteError(`Gagal menghapus file: ${err.message}`);
    }
  };

  const handleCreateBackup = async () => {
    if (!accessToken) return;
    setBackupLoading(true);
    setBackupSuccess(null);
    setBackupError(null);
    try {
      const { createDriveBackup } = await import('../lib/drive');
      const filename = await createDriveBackup(accessToken, { siswa, guru, suratMasuk, suratKeluar });
      setBackupSuccess(`Berhasil membuat cadangan baru: ${filename}`);
      loadDriveInfo();
    } catch (err: any) {
      setBackupError(err.message || 'Gagal membuat cadangan data.');
    } finally {
      setBackupLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Settings Sub-navigation Bar */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveSubTab('users')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'users'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Shield className="w-4 h-4" />
          Kelola User & Hak Akses
        </button>
        <button
          onClick={() => setActiveSubTab('prefixes')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'prefixes'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sliders className="w-4 h-4" />
          Set Prefix Agenda
        </button>
        <button
          onClick={() => setActiveSubTab('spreadsheet')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'spreadsheet'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Database className="w-4 h-4" />
          Integrasi Spreadsheet
        </button>
        <button
          onClick={() => setActiveSubTab('drive')}
          className={`flex items-center gap-2 px-5 py-3.5 border-b-2 text-xs font-black uppercase tracking-tight transition-all cursor-pointer ${
            activeSubTab === 'drive'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <HardDrive className="w-4 h-4" />
          Google Drive & Cadangan
        </button>
      </div>

      {/* SUB TAB: USER MANAGEMENT */}
      {activeSubTab === 'users' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Daftar Pengguna X-Degan EDU</h4>
              <p className="text-xs text-slate-400 mt-1">
                Kelola hak akses sistem berdasarkan alamat email Google Workspace.
              </p>
            </div>

            {hasManagePermission && (
              <button
                onClick={() => setShowAddUserModal(true)}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-500/10 cursor-pointer active:scale-95 shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                Tambah User Baru
              </button>
            )}
          </div>

          {/* Search box */}
          <div className="relative max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari user berdasarkan nama atau email..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-semibold"
            />
          </div>

          {/* User Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredUsers.map((item) => {
              const isCurrentUser = item.email.toLowerCase() === currentUserEmail?.toLowerCase();
              const isEditing = editingUserId === item.id;
              const isDefaultSuperadmin = item.email.toLowerCase() === 'ahmadfawzanrohman@gmail.com';

              return (
                <div
                  key={item.id}
                  className={`p-5 rounded-2xl border transition-all ${
                    isCurrentUser
                      ? 'bg-indigo-50/40 border-indigo-150 shadow-sm'
                      : 'bg-white border-slate-100 shadow-xs'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ubah Data Pengguna</span>
                        <button
                          onClick={() => setEditingUserId(null)}
                          className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Nama Lengkap</label>
                          <input
                            type="text"
                            value={editUserName}
                            onChange={(e) => setEditUserName(e.target.value)}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Peran / Hak Akses</label>
                          <select
                            value={editUserRole}
                            disabled={isDefaultSuperadmin}
                            onChange={(e) => setEditUserRole(e.target.value as AppUserRole)}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          >
                            <option value="Superadmin">Superadmin</option>
                            <option value="Admin">Admin</option>
                            <option value="Kepala Sekolah">Kepala Sekolah</option>
                            <option value="Guru">Guru / Pendidik</option>
                          </select>
                        </div>
                        <div className="flex gap-2 pt-2">
                          <button
                            onClick={() => handleSaveUserEdit(item.id)}
                            className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            Simpan Perubahan
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex gap-3.5">
                        <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700 border border-slate-200 shrink-0">
                          {item.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-xs text-slate-800 tracking-tight leading-none">
                              {item.name}
                            </span>
                            {isCurrentUser && (
                              <span className="bg-indigo-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider scale-90">
                                Anda
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 block break-all">
                            {item.email}
                          </span>
                          <div className="pt-2">
                            {renderRoleBadge(item.role)}
                          </div>
                        </div>
                      </div>

                      {hasManagePermission && (!isDefaultSuperadmin || isCurrentUser) && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => startEditUser(item)}
                            title="Edit User"
                            className="p-2 hover:bg-slate-50 text-slate-400 hover:text-indigo-600 rounded-xl border border-slate-100 cursor-pointer transition-all"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {!isCurrentUser && !isDefaultSuperadmin && (
                            <button
                              onClick={() => setUserToDelete(item)}
                              title="Hapus Akses"
                              className="p-2 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-xl border border-slate-100 cursor-pointer transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredUsers.length === 0 && (
              <div className="col-span-full py-12 text-center text-slate-400 bg-slate-50/50 border border-dashed border-slate-200 rounded-2xl">
                <Search className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600">Tidak ada pengguna yang cocok</p>
                <p className="text-[10px] text-slate-400 mt-1">Coba gunakan kata kunci pencarian lainnya.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB TAB: PREFIX AGENDA */}
      {activeSubTab === 'prefixes' && (
        <div className="space-y-6 max-w-2xl">
          <div>
            <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Kustomisasi ID Agenda</h4>
            <p className="text-xs text-slate-400 mt-1">
              Atur format atau prefiks penomoran otomatis No. Agenda untuk mempermudah klasifikasi pengarsipan sekolah.
            </p>
          </div>

          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-xs space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                  <span className="p-1 bg-blue-50 text-blue-600 rounded">
                    <Mail className="w-3 h-3" />
                  </span>
                  Prefiks Surat Masuk
                </label>
                <input
                  type="text"
                  value={tempMasukPrefix}
                  disabled={!hasManagePermission}
                  onChange={(e) => setTempMasukPrefix(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500"
                  placeholder="Contoh: LL1M-"
                />
                <span className="text-[10px] text-slate-400 mt-1.5 block">
                  Saran No. Agenda berikutnya:{' '}
                  <span className="font-mono font-bold text-blue-600">{tempMasukPrefix}001</span>
                </span>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                  <span className="p-1 bg-indigo-50 text-indigo-600 rounded">
                    <Send className="w-3 h-3" />
                  </span>
                  Prefiks Surat Keluar
                </label>
                <input
                  type="text"
                  value={tempKeluarPrefix}
                  disabled={!hasManagePermission}
                  onChange={(e) => setTempKeluarPrefix(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                  placeholder="Contoh: LL1K-"
                />
                <span className="text-[10px] text-slate-400 mt-1.5 block">
                  Saran No. Agenda berikutnya:{' '}
                  <span className="font-mono font-bold text-indigo-600">{tempKeluarPrefix}001</span>
                </span>
              </div>
            </div>

            {hasManagePermission ? (
              <div className="flex items-center justify-between pt-4 border-t border-slate-50">
                {prefixSaveSuccess ? (
                  <span className="text-xs font-bold text-emerald-600 flex items-center gap-1.5">
                    <Check className="w-4 h-4" /> Prefiks berhasil disimpan!
                  </span>
                ) : (
                  <span />
                )}
                <button
                  onClick={handleSavePrefixes}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-5 rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-500/10 cursor-pointer active:scale-95"
                >
                  Simpan Format No. Agenda
                </button>
              </div>
            ) : (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-100 flex gap-2 text-amber-800 text-xs font-semibold">
                <Lock className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                Hanya Superadmin atau Admin yang dapat memodifikasi pola penomoran No. Agenda.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB TAB: SPREADSHEET INTEGRATION */}
      {activeSubTab === 'spreadsheet' && (
        <div className="space-y-6 max-w-2xl">
          <div>
            <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Koneksi Basis Data G-Sheets</h4>
            <p className="text-xs text-slate-400 mt-1">
              X-Degan EDU menyimpan seluruh data kesiswaan, pendidik, dan persuratan langsung ke Spreadsheet Anda.
            </p>
          </div>

          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex items-center gap-3 bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold block leading-none">Status Koneksi</span>
                <span className="font-extrabold text-xs text-slate-800 mt-1 block truncate">
                  {spreadsheetTitle}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">ID Dokumen Google Spreadsheet</label>
              {editingSheetId ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={tempSheetId}
                    onChange={(e) => setTempSheetId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                    placeholder="Masukkan ID Spreadsheet..."
                  />
                  {sheetSaveError && (
                    <p className="text-xs text-rose-600 font-semibold">{sheetSaveError}</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={handleSaveSheetId}
                      disabled={isDataLoading}
                      className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md shadow-emerald-500/10"
                    >
                      <Check className="w-4 h-4" />
                      {isDataLoading ? 'Memverifikasi...' : 'Hubungkan & Sinkronkan'}
                    </button>
                    <button
                      onClick={() => {
                        setEditingSheetId(false);
                        setTempSheetId(spreadsheetId);
                        setSheetSaveError(null);
                      }}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-xl text-xs transition-all cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="p-3.5 bg-slate-50 border border-slate-100 rounded-xl text-xs font-mono text-slate-600 break-all select-all">
                    {spreadsheetId}
                  </div>
                  {hasManagePermission ? (
                    <div className="flex gap-3 mt-1">
                      <button
                        onClick={() => {
                          setTempSheetId(spreadsheetId);
                          setEditingSheetId(true);
                        }}
                        className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" /> Ganti ID Spreadsheet
                      </button>
                      <a
                        href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 ml-auto"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Buka Google Sheets &rarr;
                      </a>
                    </div>
                  ) : (
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 mt-1 self-start"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Buka Google Sheets &rarr;
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 bg-blue-50/50 rounded-xl border border-blue-100/60 text-xs text-slate-600 leading-relaxed space-y-2">
              <span className="font-extrabold text-slate-800 flex items-center gap-1">
                <Info className="w-4 h-4 text-blue-500" />
                Cara Mendapatkan ID Spreadsheet:
              </span>
              <p>
                Buka Spreadsheet Anda, lalu perhatikan tautan (URL) di address bar browser Anda. ID Spreadsheet adalah rangkaian karakter acak panjang di antara <code className="bg-white/80 px-1 border rounded text-slate-700">/d/</code> dan <code className="bg-white/80 px-1 border rounded text-slate-700">/edit</code>.
              </p>
              <p className="font-semibold text-slate-500 pt-1">
                Contoh URL: https://docs.google.com/spreadsheets/d/<span className="text-indigo-600 font-mono font-bold bg-white px-1 border rounded">1KLIBbnXEhfeXoT...</span>/edit
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUB TAB: GOOGLE DRIVE & BACKUP CENTER */}
      {activeSubTab === 'drive' && (
        <div className="space-y-6">
          <div>
            <h4 className="text-sm font-black uppercase text-slate-900 tracking-tight">Pusat Arsip Digital & Cadangan</h4>
            <p className="text-xs text-slate-400 mt-1">
              Hubungkan sistem dengan Google Drive untuk menyimpan arsip fisik surat secara otomatis serta membuat cadangan database secara aman.
            </p>
          </div>

          {/* EMBEDDED GOOGLE DRIVE SHARED FOLDER */}
          <div className="bg-white border border-slate-150 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <FolderOpen className="w-5 h-5" />
                </div>
                <div>
                  <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400">Arsip Digital Resmi</h5>
                  <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">Repositori Dokumen & Surat Sekolah</h4>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDriveViewMode(prev => prev === 'list' ? 'grid' : 'list')}
                  className="px-3 py-1.5 hover:bg-slate-50 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {driveViewMode === 'list' ? (
                    <>
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>Mode Grid</span>
                    </>
                  ) : (
                    <>
                      <List className="w-3.5 h-3.5" />
                      <span>Mode Daftar</span>
                    </>
                  )}
                </button>
                <a
                  href="https://drive.google.com/drive/folders/1Lr_gGNv93AwqP67OQNTVIqiQ2t6ZYgTb?usp=sharing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka di Google Drive</span>
                </a>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Ini adalah repositori Google Drive resmi sekolah yang tersambung sebagai pusat arsip digital. Anda dapat menelusuri, mengunduh, dan memantau dokumen administratif sekolah secara langsung melalui panel interaktif di bawah ini.
            </p>

            <div className="w-full border border-slate-150 rounded-xl overflow-hidden bg-slate-50 relative" style={{ height: '480px' }}>
              <iframe
                src={`https://drive.google.com/embeddedfolderview?id=1Lr_gGNv93AwqP67OQNTVIqiQ2t6ZYgTb#${driveViewMode}`}
                className="w-full h-full border-0"
                allow="autoplay"
                title="Pusat Arsip Digital"
              />
            </div>
          </div>

          <div className="border-t border-slate-150 my-6 pt-6">
            <h4 className="text-xs font-black uppercase text-slate-800 tracking-tight mb-1">Pencadangan Sistem & Sinkronisasi Mandiri</h4>
            <p className="text-[11px] text-slate-400 mb-4">
              Konfigurasikan sinkronisasi database sekolah Anda ke ruang penyimpanan Google Drive pribadi Anda untuk cadangan tambahan.
            </p>
          </div>

          {!accessToken ? (
            <div className="bg-white border border-slate-150 rounded-2xl p-8 text-center max-w-xl shadow-xs">
              <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <Cloud className="w-8 h-8" />
              </div>
              <h5 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">Koneksi Google Drive Belum Aktif</h5>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed max-w-md mx-auto">
                Silakan hubungkan akun Google Anda di panel sidebar kiri untuk mengaktifkan fitur pencadangan basis data, deteksi kuota, serta pengunggahan arsip digital.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Drive Status & Quota */}
              <div className="lg:col-span-1 space-y-6">
                <div className="bg-white border border-slate-100 rounded-2xl p-5 shadow-xs space-y-5">
                  <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400">Status Google Drive</h5>
                  
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <Cloud className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[9px] text-emerald-600 font-extrabold uppercase bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100 inline-block leading-none">Terkoneksi</span>
                      <span className="font-extrabold text-xs text-slate-800 mt-1.5 block truncate">
                        Google Cloud Storage
                      </span>
                    </div>
                  </div>

                  {quota ? (
                    <div className="space-y-3 pt-3 border-t border-slate-50">
                      <div className="flex justify-between text-[10px] font-bold text-slate-500">
                        <span>Penyimpanan Google Drive</span>
                        <span className="font-mono">{formatBytes(quota.usage)} / {formatBytes(quota.limit)}</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-indigo-600 h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, (parseInt(quota.usage, 10) / parseInt(quota.limit, 10)) * 100)}%`
                          }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-400 leading-normal">
                        Kapasitas akun Google Drive Anda terpakai sebesar {((parseInt(quota.usage, 10) / parseInt(quota.limit, 10)) * 100).toFixed(2)}%.
                      </p>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-slate-50 text-center py-4">
                      <span className="text-xs text-slate-400">Mengambil data kuota...</span>
                    </div>
                  )}
                </div>

                {/* Database Backup Launcher */}
                <div className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="space-y-1">
                    <h5 className="text-[10px] font-black uppercase tracking-wider text-indigo-300">Pusat Cadangan Sistem</h5>
                    <p className="text-xs font-bold text-white tracking-tight">Amankan Basis Data Sekolah</p>
                    <p className="text-[10px] text-indigo-200 leading-normal">
                      Membuat cadangan lengkap data Siswa, Guru, Surat Masuk, dan Surat Keluar ke folder <code className="bg-black/30 px-1 py-0.5 rounded font-mono text-indigo-300 font-bold">EduMaster_Arsip_Digital</code> di Drive Anda.
                    </p>
                  </div>

                  {backupSuccess && (
                    <div className="p-3 bg-emerald-500/25 border border-emerald-500/30 text-emerald-100 text-[10px] font-semibold rounded-xl flex items-center gap-1.5">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{backupSuccess}</span>
                    </div>
                  )}

                  {backupError && (
                    <div className="p-3 bg-rose-500/25 border border-rose-500/30 text-rose-100 text-[10px] font-semibold rounded-xl flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>{backupError}</span>
                    </div>
                  )}

                  <button
                    onClick={handleCreateBackup}
                    disabled={backupLoading}
                    className="w-full py-2.5 bg-white hover:bg-indigo-50 text-indigo-900 disabled:opacity-50 font-black rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 shadow-sm select-none"
                  >
                    {backupLoading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Sedang Mencadangkan...</span>
                      </>
                    ) : (
                      <>
                        <Cloud className="w-3.5 h-3.5" />
                        <span>Buat Cadangan Baru</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Drive File Explorer */}
              <div className="lg:col-span-2 space-y-4">
                <div className="bg-white border border-slate-100 rounded-2xl p-5 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400">Berkas Arsip Digital</h5>
                      <span className="font-extrabold text-xs text-slate-800 mt-1 block">Folder: EduMaster_Arsip_Digital</span>
                    </div>
                    <button
                      onClick={loadDriveInfo}
                      disabled={driveFilesLoading}
                      title="Refresh Berkas"
                      className="p-2 hover:bg-slate-50 text-slate-500 hover:text-indigo-600 rounded-xl border border-slate-100 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${driveFilesLoading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  {driveFilesLoading ? (
                    <div className="py-20 text-center space-y-3">
                      <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
                      <p className="text-xs text-slate-400 font-medium">Menyinkronkan berkas dari Google Drive...</p>
                    </div>
                  ) : files.length === 0 ? (
                    <div className="py-16 text-center text-slate-400 bg-slate-50/50 border border-dashed border-slate-200 rounded-2xl">
                      <Cloud className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-600">Folder Masih Kosong</p>
                      <p className="text-[10px] text-slate-400 mt-1">Belum ada file arsip atau berkas cadangan yang tersimpan.</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-left">
                            <th className="py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nama Berkas</th>
                            <th className="py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ukuran</th>
                            <th className="py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {files.map(file => (
                            <tr key={file.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="py-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="p-1.5 bg-slate-100 text-slate-500 rounded-lg shrink-0">
                                    <FileText className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-700 truncate max-w-[200px] sm:max-w-[320px]" title={file.name}>
                                      {file.name}
                                    </p>
                                    <span className="text-[9px] font-mono text-slate-400 block">
                                      {file.createdTime ? new Date(file.createdTime).toLocaleString('id-ID') : '-'}
                                    </span>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 text-xs font-mono text-slate-500">
                                {formatBytes(file.size)}
                              </td>
                              <td className="py-3 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  {file.webViewLink && (
                                    <a
                                      href={file.webViewLink}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="p-1.5 hover:bg-slate-100 text-indigo-600 hover:text-indigo-800 rounded-lg border border-slate-100 transition-all"
                                      title="Buka File"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                  <button
                                    onClick={() => handleDeleteDriveFile(file.id, file.name)}
                                    className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg border border-slate-100 transition-all cursor-pointer"
                                    title="Hapus File"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL: TAMBAH USER BARU */}
      {showAddUserModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-100 overflow-hidden transform transition-all">
            <form onSubmit={handleAddUserSubmit}>
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-black uppercase text-slate-900 tracking-tight flex items-center gap-2">
                  <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                    <UserPlus className="w-4 h-4" />
                  </span>
                  Tambah Hak Akses Pengguna
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="p-1.5 hover:bg-slate-50 text-slate-400 hover:text-slate-600 rounded-xl"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                {userAddError && (
                  <div className="p-3 bg-rose-50 text-rose-600 font-semibold text-xs rounded-xl border border-rose-100">
                    {userAddError}
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Nama Pengguna</label>
                  <input
                    type="text"
                    required
                    placeholder="Nama Lengkap (Contoh: Jane Doe, S.Pd.)"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Email Google Account</label>
                  <input
                    type="email"
                    required
                    placeholder="contoh@gmail.com atau email workspace"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">Peran / Hak Akses</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as AppUserRole)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
                  >
                    <option value="Superadmin">Superadmin (Akses Penuh)</option>
                    <option value="Admin">Admin (Akses Kelola Data & Format)</option>
                    <option value="Kepala Sekolah">Kepala Sekolah (Akses Lihat Laporan & Statistik)</option>
                    <option value="Guru">Guru / Pendidik (Akses Baca-Tulis Kelas)</option>
                  </select>
                </div>
              </div>

              <div className="p-6 bg-slate-50 border-t border-slate-100 flex gap-3">
                <button
                  type="submit"
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-xs transition-all shadow-md shadow-indigo-500/15 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Tambah & Izinkan Akses
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold rounded-xl text-xs transition-all cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS USER */}
      {userToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-150 space-y-4 animate-scale-in">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">Hapus Akses Pengguna?</h4>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Apakah Anda yakin ingin menghapus akses untuk pengguna <strong className="text-slate-700">{userToDelete.name}</strong> (<span className="font-mono text-[10px]">{userToDelete.email}</span>)? Mereka tidak akan bisa masuk ke dalam aplikasi ini lagi.
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteUser(userToDelete.id);
                  setUserToDelete(null);
                }}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS DRIVE FILE */}
      {driveFileToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-150 space-y-4 animate-scale-in">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm text-slate-800 uppercase tracking-tight">Hapus File Secara Permanen?</h4>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Apakah Anda yakin ingin menghapus file <strong className="text-slate-700">{driveFileToDelete.name}</strong> secara permanen dari Google Drive? Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            {driveFileDeleteError && (
              <div className="p-3 bg-rose-50 border border-rose-100 text-rose-700 text-[10px] font-semibold rounded-xl flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span>{driveFileDeleteError}</span>
              </div>
            )}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDriveFileToDelete(null);
                  setDriveFileDeleteError(null);
                }}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteDriveFile}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
