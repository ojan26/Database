import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, RotateCcw, AlertCircle, X, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { DesktopUpdateState } from '../types/electron';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${mb.toFixed(1)} MB`;
}

function formatSpeed(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '';
  if (bytesPerSecond >= 1024 * 1024) {
    return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/dtk`;
  }
  return `${Math.max(1, Math.round(bytesPerSecond / 1024))} KB/dtk`;
}

export const DesktopUpdateBanner: React.FC = () => {
  const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
  const isDesktop = Boolean(api?.isDesktop);

  const [state, setState] = useState<DesktopUpdateState | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [dismissedError, setDismissedError] = useState<boolean>(false);
  const [isStartingDownload, setIsStartingDownload] = useState<boolean>(false);

  useEffect(() => {
    if (!api?.isDesktop) return;
    let mounted = true;

    api
      .getUpdaterState()
      .then((initial) => {
        if (mounted && initial) {
          setState(initial);
        }
      })
      .catch(() => {
        // Ignore bridge initialization errors silently
      });

    const unsubscribe = api.onUpdaterStatus((next) => {
      if (!mounted) return;
      setState(next);
      if (next.status === 'error') {
        setDismissedError(false);
      }
      if (next.status !== 'available') {
        setIsStartingDownload(false);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [api]);

  if (!isDesktop || !state) {
    return null;
  }

  const showAvailable =
    state.status === 'available' &&
    Boolean(state.availableVersion) &&
    dismissedVersion !== state.availableVersion;
  const showDownloading = state.status === 'downloading';
  const showDownloaded = state.status === 'downloaded';
  const showError = state.status === 'error' && Boolean(state.error) && !dismissedError;

  const isVisible = showAvailable || showDownloading || showDownloaded || showError;

  const handleDownload = async () => {
    if (!api || isStartingDownload) return;
    setIsStartingDownload(true);
    try {
      await api.downloadUpdate();
    } catch {
      setIsStartingDownload(false);
    }
  };

  const handleInstall = async () => {
    if (!api) return;
    await api.installUpdate();
  };

  const handleRetry = async () => {
    if (!api) return;
    setDismissedError(false);
    await api.checkForUpdates();
  };

  const speedText = formatSpeed(state.bytesPerSecond);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          role="status"
          aria-live="polite"
          className="fixed bottom-16 right-4 z-50 w-[340px] max-w-[calc(100vw-2rem)] bg-white border border-[#dce6f5] rounded-2xl shadow-[0_12px_32px_rgba(23,70,158,0.16)] overflow-hidden print:hidden"
        >
          {/* Top Accent Strip */}
          <div
            className={`h-1 w-full ${
              showError
                ? 'bg-rose-500'
                : showDownloaded
                ? 'bg-emerald-500'
                : 'bg-[#17469e]'
            }`}
          />

          <div className="p-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  showError
                    ? 'bg-rose-50 text-rose-600'
                    : showDownloaded
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-[#eef4fc] text-[#17469e]'
                }`}
              >
                {showError && <AlertCircle className="w-5 h-5" />}
                {showDownloaded && <CheckCircle2 className="w-5 h-5" />}
                {showDownloading && <RefreshCw className="w-5 h-5 animate-spin" />}
                {showAvailable && <Download className="w-5 h-5" />}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900 leading-tight">
                      {showAvailable && `Pembaruan v${state.availableVersion} Tersedia`}
                      {showDownloading &&
                        `Mengunduh v${state.availableVersion || 'terbaru'}...`}
                      {showDownloaded &&
                        `v${state.availableVersion || 'terbaru'} Siap Dipasang`}
                      {showError && 'Gagal Memeriksa Pembaruan'}
                    </h4>
                    <p className="text-[11px] text-slate-500 font-medium mt-0.5 tabular-nums">
                      Versi saat ini: v{state.currentVersion}
                    </p>
                  </div>

                  {(showAvailable || showError) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (showAvailable && state.availableVersion) {
                          setDismissedVersion(state.availableVersion);
                        }
                        if (showError) {
                          setDismissedError(true);
                        }
                      }}
                      className="text-slate-400 hover:text-slate-700 p-0.5 rounded-lg transition-colors cursor-pointer"
                      aria-label="Tutup pemberitahuan pembaruan"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {showAvailable && state.releaseNotes && (
                  <p className="text-[11px] text-slate-600 leading-relaxed mt-2 line-clamp-2">
                    {state.releaseNotes}
                  </p>
                )}

                {showDownloading && (
                  <div className="mt-3 space-y-1.5">
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#17469e] rounded-full transition-all duration-200"
                        style={{ width: `${Math.min(100, Math.max(0, state.percent))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 font-semibold tabular-nums">
                      <span>{state.percent}%</span>
                      <span>
                        {state.total > 0
                          ? `${formatBytes(state.transferred)} / ${formatBytes(state.total)}`
                          : 'Menyiapkan unduhan...'}
                        {speedText ? ` • ${speedText}` : ''}
                      </span>
                    </div>
                  </div>
                )}

                {showDownloaded && (
                  <p className="text-[11px] text-slate-600 leading-relaxed mt-2">
                    Pembaruan sudah selesai diunduh. Mulai ulang aplikasi untuk memasang versi terbaru tanpa menghapus data lokal.
                  </p>
                )}

                {showError && (
                  <p className="text-[11px] text-rose-600 leading-relaxed mt-2">
                    {state.error}
                  </p>
                )}

                {(showAvailable || showDownloaded || showError) && (
                  <div className="flex items-center gap-2 mt-3">
                    {showAvailable && (
                      <>
                        <button
                          type="button"
                          onClick={handleDownload}
                          disabled={isStartingDownload}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#17469e] hover:bg-[#123880] disabled:opacity-60 text-white text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{isStartingDownload ? 'Memulai...' : 'Unduh Pembaruan'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (state.availableVersion) {
                              setDismissedVersion(state.availableVersion);
                            }
                          }}
                          className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          Nanti
                        </button>
                      </>
                    )}

                    {showDownloaded && (
                      <button
                        type="button"
                        onClick={handleInstall}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restart &amp; Pasang</span>
                      </button>
                    )}

                    {showError && (
                      <button
                        type="button"
                        onClick={handleRetry}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Coba Lagi</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default DesktopUpdateBanner;
