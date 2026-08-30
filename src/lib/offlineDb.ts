// Offline Persistence Layer using IndexedDB + localStorage Fallback
import { Siswa, Guru, SuratMasuk, SuratKeluar, AuditLog, Kehadiran, AppUser, MutasiSiswa } from '../types';

const DB_NAME = 'EduMaster_OfflineDB';
const DB_VERSION = 3;

export interface SyncQueueItem {
  id: string;
  type: 'siswa' | 'guru' | 'surat_masuk' | 'surat_keluar' | 'kehadiran' | 'audit_log' | 'mutasi_siswa';
  action: 'create' | 'update' | 'delete';
  payload: any;
  timestamp: string;
  retryCount: number;
  error?: string;
}

let dbInstance: IDBDatabase | null = null;
let isIndexedDBAvailable: boolean | null = null;

// Check if IndexedDB is usable
function checkIndexedDB(): boolean {
  if (isIndexedDBAvailable !== null) return isIndexedDBAvailable;
  try {
    if (typeof window === 'undefined' || !window.indexedDB) {
      isIndexedDBAvailable = false;
      return false;
    }
    isIndexedDBAvailable = true;
    return true;
  } catch {
    isIndexedDBAvailable = false;
    return false;
  }
}

// Open / initialize IndexedDB
export async function getOfflineDb(): Promise<IDBDatabase | null> {
  if (!checkIndexedDB()) return null;
  if (dbInstance) return dbInstance;

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;
        
        // Create Object Stores if they don't exist
        const stores = [
          { name: 'siswa', keyPath: 'nisn' },
          { name: 'guru', keyPath: 'nip' },
          { name: 'surat_masuk', keyPath: 'noAgenda' },
          { name: 'surat_keluar', keyPath: 'noAgenda' },
          { name: 'kehadiran', keyPath: 'id' },
          { name: 'audit_logs', keyPath: 'timestamp' },
          { name: 'app_users', keyPath: 'email' },
          { name: 'mutasi_siswa', keyPath: 'id' },
          { name: 'sync_queue', keyPath: 'id' },
          { name: 'app_meta', keyPath: 'key' }
        ];

        stores.forEach((store) => {
          if (!db.objectStoreNames.contains(store.name)) {
            db.createObjectStore(store.name, { keyPath: store.keyPath });
          }
        });
      };

      request.onsuccess = (event: Event) => {
        dbInstance = (event.target as IDBOpenDBRequest).result;
        resolve(dbInstance);
      };

      request.onerror = (event: Event) => {
        console.warn('[OfflineDB] IndexedDB open error, falling back to localStorage:', (event.target as any).error);
        resolve(null);
      };
    } catch (err) {
      console.warn('[OfflineDB] Exception opening IndexedDB:', err);
      resolve(null);
    }
  });
}

// Generic Store Setter for IndexedDB + localStorage
export async function saveOfflineStore<T>(storeName: string, items: T[], keyField: keyof T = 'id' as keyof T): Promise<void> {
  // Always backup to localStorage for rapid access and redundancy
  try {
    localStorage.setItem(`edumaster_offline_${storeName}`, JSON.stringify(items));
    localStorage.setItem('edumaster_offline_last_saved_siswa', new Date().toISOString());
  } catch (e) {
    console.warn(`[OfflineDB] LocalStorage save warning for ${storeName}:`, e);
  }

  const db = await getOfflineDb();
  if (!db) return;

  try {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);

    // Clear existing
    store.clear();

    // Insert all items
    items.forEach((item) => {
      // Ensure key exists
      if (item && (item as any)[keyField] !== undefined) {
        store.put(item);
      } else {
        // Generate fallback key if missing
        store.put({ ...item, [keyField]: `gen_${Math.random().toString(36).substring(2, 9)}` });
      }
    });

    return new Promise((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => {
        console.warn(`[OfflineDB] Transaction error in saveOfflineStore (${storeName}):`, tx.error);
        resolve();
      };
    });
  } catch (err) {
    console.warn(`[OfflineDB] Error saving to IndexedDB (${storeName}):`, err);
  }
}

// Generic Store Getter for IndexedDB + localStorage (Async)
export async function getOfflineStore<T>(storeName: string): Promise<T[]> {
  const db = await getOfflineDb();
  if (db) {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();

      const idbResult = await new Promise<T[]>((resolve) => {
        req.onsuccess = () => resolve(req.result as T[]);
        req.onerror = () => resolve([]);
      });

      if (idbResult && idbResult.length > 0) {
        return idbResult;
      }
    } catch (err) {
      console.warn(`[OfflineDB] Error reading from IndexedDB (${storeName}):`, err);
    }
  }

  // Fallback to localStorage
  return getOfflineStoreSync<T>(storeName);
}

// Synchronous Instant Store Getter (Reads immediately from localStorage for zero-latency initial UI rendering)
export function getOfflineStoreSync<T>(storeName: string): T[] {
  try {
    const cached = localStorage.getItem(`edumaster_offline_${storeName}`);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as T[];
      }
    }
  } catch (e) {
    console.warn(`[OfflineDB] Error reading sync from localStorage (${storeName}):`, e);
  }
  return [];
}

// Helper specific getters and setters
export async function persistAllDataLocally(data: {
  siswa?: Siswa[];
  guru?: Guru[];
  suratMasuk?: SuratMasuk[];
  suratKeluar?: SuratKeluar[];
  kehadiran?: Kehadiran[];
  auditLogs?: AuditLog[];
  users?: AppUser[];
  mutasiSiswa?: MutasiSiswa[];
}): Promise<void> {
  const promises: Promise<any>[] = [];

  if (data.siswa && data.siswa.length >= 0) {
    promises.push(saveOfflineStore('siswa', data.siswa, 'nisn'));
  }
  if (data.guru && data.guru.length >= 0) {
    promises.push(saveOfflineStore('guru', data.guru, 'nip'));
  }
  if (data.suratMasuk && data.suratMasuk.length >= 0) {
    promises.push(saveOfflineStore('surat_masuk', data.suratMasuk, 'noAgenda'));
  }
  if (data.suratKeluar && data.suratKeluar.length >= 0) {
    promises.push(saveOfflineStore('surat_keluar', data.suratKeluar, 'noAgenda'));
  }
  if (data.kehadiran && data.kehadiran.length >= 0) {
    promises.push(saveOfflineStore('kehadiran', data.kehadiran, 'id'));
  }
  if (data.auditLogs && data.auditLogs.length >= 0) {
    promises.push(saveOfflineStore('audit_logs', data.auditLogs, 'timestamp'));
  }
  if (data.users && data.users.length >= 0) {
    promises.push(saveOfflineStore('app_users', data.users, 'email'));
  }
  if (data.mutasiSiswa && data.mutasiSiswa.length >= 0) {
    promises.push(saveOfflineStore('mutasi_siswa', data.mutasiSiswa, 'id'));
  }

  localStorage.setItem('edumaster_last_offline_sync', new Date().toISOString());
  await Promise.all(promises);
}

// Load all offline cached records instantly (for Offline-First boot)
export async function loadInitialOfflineState(): Promise<{
  siswa: Siswa[];
  guru: Guru[];
  suratMasuk: SuratMasuk[];
  suratKeluar: SuratKeluar[];
  kehadiran: Kehadiran[];
  auditLogs: AuditLog[];
  users: AppUser[];
  mutasiSiswa: MutasiSiswa[];
  lastSync: string | null;
}> {
  const [siswa, guru, suratMasuk, suratKeluar, kehadiran, auditLogs, users, mutasiSiswa] = await Promise.all([
    getOfflineStore<Siswa>('siswa'),
    getOfflineStore<Guru>('guru'),
    getOfflineStore<SuratMasuk>('surat_masuk'),
    getOfflineStore<SuratKeluar>('surat_keluar'),
    getOfflineStore<Kehadiran>('kehadiran'),
    getOfflineStore<AuditLog>('audit_logs'),
    getOfflineStore<AppUser>('app_users'),
    getOfflineStore<MutasiSiswa>('mutasi_siswa'),
  ]);

  const lastSync = localStorage.getItem('edumaster_last_offline_sync') || null;

  return {
    siswa,
    guru,
    suratMasuk,
    suratKeluar,
    kehadiran,
    auditLogs,
    users,
    mutasiSiswa,
    lastSync,
  };
}

// ==========================================
// OFFLINE MUTATION SYNC QUEUE MANAGEMENT
// ==========================================

export async function enqueueOfflineAction(item: Omit<SyncQueueItem, 'id' | 'timestamp' | 'retryCount'>): Promise<SyncQueueItem> {
  const queueItem: SyncQueueItem = {
    ...item,
    id: `queue_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    retryCount: 0,
  };

  const queue = await getOfflineSyncQueue();
  queue.push(queueItem);
  await saveOfflineSyncQueue(queue);

  // Dispatch custom event for UI reaction
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('edumaster:sync_queue_changed', { detail: { queueLength: queue.length } }));
  }

  return queueItem;
}

export async function getOfflineSyncQueue(): Promise<SyncQueueItem[]> {
  return getOfflineStore<SyncQueueItem>('sync_queue');
}

export async function saveOfflineSyncQueue(queue: SyncQueueItem[]): Promise<void> {
  await saveOfflineStore('sync_queue', queue, 'id');
}

export async function removeQueueItem(id: string): Promise<void> {
  const queue = await getOfflineSyncQueue();
  const updated = queue.filter((q) => q.id !== id);
  await saveOfflineSyncQueue(updated);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('edumaster:sync_queue_changed', { detail: { queueLength: updated.length } }));
  }
}

export async function clearSyncQueue(): Promise<void> {
  await saveOfflineSyncQueue([]);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('edumaster:sync_queue_changed', { detail: { queueLength: 0 } }));
  }
}

// ==========================================
// PERSISTENT USER LOGIN & SESSION CACHING
// ==========================================

export interface PersistedUserSession {
  user: any;
  token: string;
  lastLoginEmail: string;
  lastLoginTimestamp: string;
}

const SESSION_KEY = 'active_user_session';

/**
 * Save user session both into localStorage and IndexedDB (app_meta)
 * so PWA cold starts and offline re-openings immediately restore the last authenticated user.
 */
export async function persistActiveUserSession(user: any, token: string, email: string): Promise<void> {
  const sessionData: PersistedUserSession = {
    user,
    token,
    lastLoginEmail: email.trim().toLowerCase(),
    lastLoginTimestamp: new Date().toISOString(),
  };

  // 1. Instant sync write to localStorage
  try {
    localStorage.setItem('edumaster_bypass_user', JSON.stringify(user));
    localStorage.setItem('edumaster_bypass_token', token);
    localStorage.setItem('edumaster_last_login_email', sessionData.lastLoginEmail);
    localStorage.setItem('edumaster_last_session', JSON.stringify(sessionData));
  } catch (e) {
    console.warn('[OfflineDB] Error saving session to localStorage:', e);
  }

  // 2. Durable asynchronous write to IndexedDB (app_meta)
  try {
    const db = await getOfflineDb();
    if (db) {
      const tx = db.transaction('app_meta', 'readwrite');
      const store = tx.objectStore('app_meta');
      store.put({ key: SESSION_KEY, value: sessionData });
    }
  } catch (e) {
    console.warn('[OfflineDB] Error saving session to IndexedDB:', e);
  }
}

/**
 * Retrieve the active user session.
 * Checks localStorage first for instant hydration, then IndexedDB if localStorage was cleared.
 */
export async function getPersistedUserSession(): Promise<PersistedUserSession | null> {
  // 1. Try instant localStorage
  try {
    const userStr = localStorage.getItem('edumaster_bypass_user');
    const tokenStr = localStorage.getItem('edumaster_bypass_token');
    const lastEmail = localStorage.getItem('edumaster_last_login_email') || '';
    if (userStr && tokenStr) {
      const user = JSON.parse(userStr);
      return {
        user,
        token: tokenStr,
        lastLoginEmail: lastEmail || (user?.email || ''),
        lastLoginTimestamp: new Date().toISOString()
      };
    }
  } catch (e) {
    console.warn('[OfflineDB] Error reading session from localStorage:', e);
  }

  // 2. Fallback to IndexedDB (app_meta) in case localStorage was purged
  try {
    const db = await getOfflineDb();
    if (db) {
      const tx = db.transaction('app_meta', 'readonly');
      const store = tx.objectStore('app_meta');
      const req = store.get(SESSION_KEY);
      
      const record = await new Promise<any>((resolve) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });

      if (record && record.value && record.value.user && record.value.token) {
        // Re-hydrate localStorage for future instant sync access
        try {
          localStorage.setItem('edumaster_bypass_user', JSON.stringify(record.value.user));
          localStorage.setItem('edumaster_bypass_token', record.value.token);
          localStorage.setItem('edumaster_last_login_email', record.value.lastLoginEmail);
        } catch {}
        return record.value as PersistedUserSession;
      }
    }
  } catch (e) {
    console.warn('[OfflineDB] Error reading session from IndexedDB:', e);
  }

  return null;
}

/**
 * Clear the active user session on explicit logout.
 */
export async function clearPersistedUserSession(): Promise<void> {
  // 1. Clear from localStorage
  try {
    localStorage.removeItem('edumaster_bypass_user');
    localStorage.removeItem('edumaster_bypass_token');
    localStorage.removeItem('edumaster_last_session');
    // Note: We deliberately KEEP edumaster_last_login_email so that the login email input is pre-filled for convenience
  } catch (e) {
    console.warn('[OfflineDB] Error clearing session from localStorage:', e);
  }

  // 2. Clear from IndexedDB
  try {
    const db = await getOfflineDb();
    if (db) {
      const tx = db.transaction('app_meta', 'readwrite');
      const store = tx.objectStore('app_meta');
      store.delete(SESSION_KEY);
    }
  } catch (e) {
    console.warn('[OfflineDB] Error clearing session from IndexedDB:', e);
  }
}

