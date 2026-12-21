// Offline Sync Orchestrator for Supabase & Local DB
import {
  getOfflineSyncQueue,
  removeQueueItem,
  SyncQueueItem,
  saveOfflineSyncQueue
} from './offlineDb';
import {
  isSupabaseConfigured,
  upsertSiswaToSupabase,
  deleteSiswaFromSupabase,
  upsertGuruToSupabase,
  deleteGuruFromSupabase,
  upsertSuratMasukToSupabase,
  upsertSuratKeluarToSupabase,
  deleteSuratMasukFromSupabase,
  deleteSuratKeluarFromSupabase,
  upsertKehadiranToSupabase,
  deleteKehadiranFromSupabase,
  upsertMutasiSiswaToSupabase,
  deleteMutasiSiswaFromSupabase,
  addAuditLogToSupabase,
  upsertProfilSekolahToSupabase,
  upsertRombelListToSupabase,
  upsertHariLiburToSupabase,
  deleteHariLiburFromSupabase,
  upsertAccountToSupabase,
  insertTransactionToSupabase,
  upsertGoalToSupabase,
  upsertAppSettingToSupabase,
} from './supabase';

export interface SyncProgressStatus {
  isSyncing: boolean;
  total: number;
  completed: number;
  currentAction?: string;
  error?: string;
}

const syncListeners = new Set<(status: SyncProgressStatus) => void>();
let currentStatus: SyncProgressStatus = {
  isSyncing: false,
  total: 0,
  completed: 0,
};

function notifyStatus(status: Partial<SyncProgressStatus>) {
  currentStatus = { ...currentStatus, ...status };
  syncListeners.forEach((listener) => listener(currentStatus));
}

export function subscribeSyncProgress(listener: (status: SyncProgressStatus) => void): () => void {
  syncListeners.add(listener);
  listener(currentStatus);
  return () => syncListeners.delete(listener);
}

// Process the entire sync queue to Supabase
export async function processOfflineQueue(token?: string | null, spreadsheetId?: string): Promise<{
  successCount: number;
  failCount: number;
  errors: string[];
}> {
  if (currentStatus.isSyncing) {
    return { successCount: 0, failCount: 0, errors: ['Sinkronisasi sedang berjalan.'] };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { successCount: 0, failCount: 0, errors: ['Perangkat sedang offline. Menunggu koneksi internet...'] };
  }

  if (!isSupabaseConfigured()) {
    return { successCount: 0, failCount: 0, errors: ['Supabase belum dikonfigurasi. Perubahan disimpan di penyimpanan lokal.'] };
  }

  const queue = await getOfflineSyncQueue();
  if (!queue || queue.length === 0) {
    return { successCount: 0, failCount: 0, errors: [] };
  }

  notifyStatus({
    isSyncing: true,
    total: queue.length,
    completed: 0,
    error: undefined,
  });

  let successCount = 0;
  let failCount = 0;
  const errors: string[] = [];

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    notifyStatus({
      completed: i,
      currentAction: `Menyinkronkan ${item.type} (${item.action})...`,
    });

    try {
      await processSingleItem(item);
      await removeQueueItem(item.id);
      successCount++;
    } catch (err: any) {
      console.error(`[OfflineSync] Failed to process queue item ${item.id}:`, err);
      failCount++;
      const errMsg = err?.message || String(err);
      errors.push(`${item.type} (${item.action}): ${errMsg}`);

      // Increment retry count
      item.retryCount = (item.retryCount || 0) + 1;
      item.error = errMsg;
    }
  }

  // Update remaining queue
  const remaining = await getOfflineSyncQueue();
  await saveOfflineSyncQueue(remaining);

  notifyStatus({
    isSyncing: false,
    completed: queue.length,
    currentAction: undefined,
    error: errors.length > 0 ? errors.join(', ') : undefined,
  });

  return { successCount, failCount, errors };
}

// Handler for individual item execution to Supabase
async function processSingleItem(item: SyncQueueItem): Promise<void> {
  const { type, action, payload } = item;

  switch (type) {
    case 'siswa':
      if (action === 'create' || action === 'update') {
        await upsertSiswaToSupabase(payload);
      } else if (action === 'delete') {
        if (payload?.nisn) {
          await deleteSiswaFromSupabase(payload.nisn);
        }
      }
      break;

    case 'guru':
      if (action === 'create' || action === 'update') {
        await upsertGuruToSupabase(payload);
      } else if (action === 'delete') {
        const id = payload?.nip || payload?.nuptk || payload?.nama;
        if (id) {
          await deleteGuruFromSupabase(id);
        }
      }
      break;

    case 'surat_masuk':
      if (action === 'create' || action === 'update') {
        await upsertSuratMasukToSupabase(payload);
      } else if (action === 'delete') {
        await deleteSuratMasukFromSupabase(payload.noAgenda);
      }
      break;

    case 'surat_keluar':
      if (action === 'create' || action === 'update') {
        await upsertSuratKeluarToSupabase(payload);
      } else if (action === 'delete') {
        await deleteSuratKeluarFromSupabase(payload.noAgenda);
      }
      break;

    case 'kehadiran':
      if (action === 'create' || action === 'update') {
        await upsertKehadiranToSupabase(payload);
      } else if (action === 'delete') {
        const id = payload?.idLog || payload?.id;
        if (id) {
          await deleteKehadiranFromSupabase(id);
        }
      }
      break;

    case 'audit_log':
      if (action === 'create') {
        await addAuditLogToSupabase(payload);
      }
      break;

    case 'mutasi_siswa':
      if (action === 'create' || action === 'update') {
        await upsertMutasiSiswaToSupabase(payload);
      } else if (action === 'delete') {
        if (payload?.id) {
          await deleteMutasiSiswaFromSupabase(payload.id);
        }
      }
      break;

    case 'profil_sekolah':
      if (payload) {
        await upsertProfilSekolahToSupabase(payload);
      }
      break;

    case 'rombel':
      if (Array.isArray(payload)) {
        await upsertRombelListToSupabase(payload);
      }
      break;

    case 'hari_libur':
      if (action === 'create' || action === 'update') {
        await upsertHariLiburToSupabase(payload);
      } else if (action === 'delete' && payload?.id) {
        await deleteHariLiburFromSupabase(payload.id);
      }
      break;

    case 'tabungan_account':
      if (payload) {
        await upsertAccountToSupabase(payload);
      }
      break;

    case 'tabungan_tx':
      if (payload) {
        await insertTransactionToSupabase(payload);
      }
      break;

    case 'tabungan_goal':
      if (payload) {
        await upsertGoalToSupabase(payload);
      }
      break;

    case 'app_settings':
      if (payload?.key !== undefined && payload?.value !== undefined) {
        await upsertAppSettingToSupabase(payload.key, payload.value);
      }
      break;

    default:
      console.warn(`[OfflineSync] Unknown item type: ${type}`);
  }
}
