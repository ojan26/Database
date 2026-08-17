import React, { useState, useEffect } from 'react';
import { Wifi, WifiOff, RefreshCw, Download, CheckCircle2, AlertTriangle, CloudOff } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getOfflineSyncQueue, SyncQueueItem } from '../lib/offlineDb';
import { subscribeSyncProgress, processOfflineQueue, SyncProgressStatus } from '../lib/offlineSync';
import { subscribePwaInstall, triggerPwaInstall, isRunningStandalone } from '../lib/pwaRegister';

interface OfflineStatusBannerProps {
  token?: string | null;
  spreadsheetId?: string;
  onSyncRequested?: () => void;
  onSyncComplete?: () => void;
}

export const OfflineStatusBanner: React.FC<OfflineStatusBannerProps> = ({
  token,
  spreadsheetId,
  onSyncRequested,
  onSyncComplete,
}) => {
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [queue, setQueue] = useState<SyncQueueItem[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncProgressStatus>({ isSyncing: false, total: 0, completed: 0 });
  const [canInstall, setCanInstall] = useState<boolean>(false);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [showNotification, setShowNotification] = useState<boolean>(false);
  const [notificationMsg, setNotificationMsg] = useState<string>('');

  useEffect(() => {
    setIsInstalled(isRunningStandalone());

    const handleOnline = () => {
      setIsOnline(true);
      setNotificationMsg('Koneksi internet terhubung kembali. Memeriksa antrian sinkronisasi...');
      setShowNotification(true);
      setTimeout(() => setShowNotification(false), 4000);

      // Auto trigger sync if there are queued items
      if (token && spreadsheetId) {
        handleManualSync();
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      setNotificationMsg('Anda sedang offline. Semua perubahan data akan disimpan secara aman di perangkat lokal.');
      setShowNotification(true);
      setTimeout(() => setShowNotification(false), 5000);
    };

    const refreshQueue = async () => {
      const q = await getOfflineSyncQueue();
      setQueue(q);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('edumaster:sync_queue_changed', refreshQueue);

    const unsubInstall = subscribePwaInstall((available) => {
      setCanInstall(available);
    });

    const unsubSync = subscribeSyncProgress((status) => {
      setSyncStatus(status);
      if (!status.isSyncing && status.completed > 0) {
        refreshQueue();
      }
    });

    refreshQueue();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('edumaster:sync_queue_changed', refreshQueue);
      unsubInstall();
      unsubSync();
    };
  }, [token, spreadsheetId]);

  const handleManualSync = async () => {
    if (syncStatus.isSyncing) return;
    if (token && spreadsheetId) {
      try {
        const result = await processOfflineQueue(token, spreadsheetId);
        if (result.successCount > 0) {
          setNotificationMsg(`Berhasil menyinkronkan ${result.successCount} perubahan ke server!`);
          setShowNotification(true);
          setTimeout(() => setShowNotification(false), 4000);
          if (onSyncComplete) onSyncComplete();
        }
      } catch (e: any) {
        console.error('Manual sync error:', e);
      }
    }
    if (onSyncRequested) {
      onSyncRequested();
    }
  };

  const handleInstallClick = async () => {
    const installed = await triggerPwaInstall();
    if (installed) {
      setIsInstalled(true);
      setCanInstall(false);
    }
  };

  return (
    <>
      {/* Top Offline & Sync Warning Bar (Only rendered when offline or syncing) */}
      {(!isOnline || syncStatus.isSyncing) && (
        <div className="w-full shrink-0 z-40">
          {/* Offline Warning Bar */}
          {!isOnline && (
            <div className="bg-amber-600 text-white px-4 py-2 text-xs md:text-sm font-semibold flex items-center justify-between border-b border-amber-500 shadow-md">
              <div className="flex items-center gap-2">
                <CloudOff className="w-4 h-4 text-amber-200 animate-pulse" />
                <span>
                  <strong>Mode Offline:</strong> Anda tidak terhubung ke internet. Data tetap dapat dibaca & diubah secara lokal.
                </span>
              </div>
              {queue.length > 0 && (
                <span className="bg-amber-800/90 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                  {queue.length} perubahan menunggu sinkronisasi
                </span>
              )}
            </div>
          )}

          {/* Sync Progress Bar */}
          {syncStatus.isSyncing && (
            <div className="bg-sky-600 text-white px-4 py-1.5 text-xs font-semibold flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{syncStatus.currentAction || 'Menyinkronkan data offline ke server...'}</span>
              </div>
              <span className="text-[11px] bg-sky-700 px-2 py-0.5 rounded-full">
                {syncStatus.completed} / {syncStatus.total}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Floating Status / Install Pill for Bottom Corner */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 pointer-events-auto">
        <AnimatePresence>
          {showNotification && (
            <motion.div
              initial={{ opacity: 0, y: 15, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className={`px-4 py-2.5 rounded-xl shadow-xl border text-xs font-medium max-w-sm flex items-center gap-2.5 backdrop-blur-md ${
                isOnline
                  ? 'bg-slate-900/90 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900/90 border-amber-500/40 text-amber-300'
              }`}
            >
              {isOnline ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span>{notificationMsg}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-700/80 backdrop-blur-md rounded-2xl p-1.5 shadow-2xl text-xs">
          {/* Connection Pill */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl font-medium transition-colors ${
              isOnline
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
            }`}
            title={isOnline ? 'Online - Database Terhubung' : 'Offline - Menggunakan Penyimpanan Lokal'}
          >
            {isOnline ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <Wifi className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Online</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
                <WifiOff className="w-3.5 h-3.5" />
                <span>Offline</span>
              </>
            )}
          </div>

          {/* Pending Sync Button */}
          {queue.length > 0 && (
            <button
              onClick={handleManualSync}
              disabled={syncStatus.isSyncing || !isOnline}
              className="flex items-center gap-1.5 px-3 py-1 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-bold rounded-xl shadow transition-all cursor-pointer"
              title="Klik untuk menyinkronkan data yang dibuat saat offline"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncStatus.isSyncing ? 'animate-spin' : ''}`} />
              <span>{queue.length} Antrian Sinkron</span>
            </button>
          )}

          {/* Install PWA Button (if available) */}
          {canInstall && !isInstalled && (
            <button
              onClick={handleInstallClick}
              className="flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold rounded-xl shadow-lg transition-all cursor-pointer"
              title="Pasang aplikasi di layar utama HP atau desktop untuk akses offline instan"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install PWA</span>
            </button>
          )}
        </div>
      </div>
    </>
  );
};

export default OfflineStatusBanner;
