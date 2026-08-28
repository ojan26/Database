// Offline Sync Orchestrator
import {
  getOfflineSyncQueue,
  removeQueueItem,
  SyncQueueItem,
  saveOfflineSyncQueue
} from './offlineDb';
import {
  addSiswa,
  updateSiswa,
  addGuru,
  updateGuru,
  deleteRow,
  addAuditLog,
  addKehadiran,
  updateKehadiran,
  deleteKehadiran,
  addMutasiSiswa,
  updateMutasiSiswa,
  deleteMutasiSiswa
} from './sheets';
import {
  isSupabaseConfigured,
  upsertSuratMasukToSupabase,
  upsertSuratKeluarToSupabase,
  deleteSuratMasukFromSupabase,
  deleteSuratKeluarFromSupabase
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

// Process the entire sync queue
export async function processOfflineQueue(token: string, spreadsheetId: string): Promise<{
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
      await processSingleItem(item, token, spreadsheetId);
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

// Handler for individual item execution
async function processSingleItem(item: SyncQueueItem, token: string, spreadsheetId: string): Promise<void> {
  const { type, action, payload } = item;

  switch (type) {
    case 'siswa':
      if (action === 'create') {
        await addSiswa(token, spreadsheetId, payload);
      } else if (action === 'update') {
        await updateSiswa(token, spreadsheetId, payload);
      } else if (action === 'delete') {
        if (payload.rowNumber) {
          await deleteRow(token, spreadsheetId, payload.sheetName || 'DATA SISWA', payload.rowNumber);
        }
      }
      break;

    case 'guru':
      if (action === 'create') {
        await addGuru(token, spreadsheetId, payload);
      } else if (action === 'update') {
        await updateGuru(token, spreadsheetId, payload);
      } else if (action === 'delete') {
        if (payload.rowNumber) {
          await deleteRow(token, spreadsheetId, payload.sheetName || 'GURU', payload.rowNumber);
        }
      }
      break;

    case 'surat_masuk':
      if (isSupabaseConfigured()) {
        if (action === 'create' || action === 'update') {
          await upsertSuratMasukToSupabase(payload);
        } else if (action === 'delete') {
          await deleteSuratMasukFromSupabase(payload.noAgenda);
        }
      }
      break;

    case 'surat_keluar':
      if (isSupabaseConfigured()) {
        if (action === 'create' || action === 'update') {
          await upsertSuratKeluarToSupabase(payload);
        } else if (action === 'delete') {
          await deleteSuratKeluarFromSupabase(payload.noAgenda);
        }
      }
      break;

    case 'kehadiran':
      if (action === 'create') {
        await addKehadiran(token, spreadsheetId, payload);
      } else if (action === 'update') {
        await updateKehadiran(token, spreadsheetId, payload);
      } else if (action === 'delete') {
        if (payload.rowNumber) {
          await deleteKehadiran(token, spreadsheetId, payload.rowNumber);
        }
      }
      break;

    case 'audit_log':
      if (action === 'create') {
        await addAuditLog(token, spreadsheetId, payload);
      }
      break;

    case 'mutasi_siswa':
      if (action === 'create') {
        await addMutasiSiswa(token, spreadsheetId, payload);
      } else if (action === 'update') {
        await updateMutasiSiswa(token, spreadsheetId, payload);
      } else if (action === 'delete') {
        if (payload.rowNumber) {
          await deleteMutasiSiswa(token, spreadsheetId, payload.rowNumber);
        }
      }
      break;

    default:
      console.warn(`[OfflineSync] Unknown item type: ${type}`);
  }
}
