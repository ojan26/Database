import { useState } from 'react';
import { ValidationError } from '../types';
import { AlertCircle, AlertTriangle, CheckCircle, Bell, Search, ShieldAlert, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface NotificationCenterProps {
  errors: ValidationError[];
  onSelectEntity: (type: 'siswa' | 'guru' | 'surat_masuk' | 'surat_keluar', id: string) => void;
}

export default function NotificationCenter({ errors, onSelectEntity }: NotificationCenterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'error' | 'warning'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredErrors = errors.filter((err) => {
    const matchesFilter =
      filter === 'all' ||
      (filter === 'error' && err.severity === 'error') ||
      (filter === 'warning' && err.severity === 'warning');

    const matchesSearch =
      err.entityName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      err.field.toLowerCase().includes(searchTerm.toLowerCase()) ||
      err.message.toLowerCase().includes(searchTerm.toLowerCase());

    return matchesFilter && matchesSearch;
  });

  const errorCount = errors.filter((e) => e.severity === 'error').length;
  const warningCount = errors.filter((e) => e.severity === 'warning').length;

  return (
    <div className="relative">
      {/* Floating Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`relative flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium transition-all duration-300 shadow-md ${
          errors.length > 0
            ? 'bg-amber-500 hover:bg-amber-600 text-white animate-pulse-subtle'
            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
        }`}
        id="btn-trigger-notification"
      >
        <Bell className="w-3 h-3" />
        <span className="hidden md:inline" font-size="12px">
          {errors.length > 0 ? 'Notifikasi Validasi' : 'OK'}
        </span>
        {errors.length > 0 && (
          <span className="flex items-center justify-center min-w-3 h-3 px-1. text-xs font-bold bg-white text-amber-300 rounded-full shadow-sm">
            {errors.length}
          </span>
        )}
      </button>

      {/* Slide-over panel */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop overlay */}
            <div
              className="fixed inset-0 bg-black/30 z-40 backdrop-blur-sm"
              onClick={() => setIsOpen(false)}
            />

            <motion.div
              initial={{ opacity: 0, x: 300 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 300 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-full sm:w-[450px] bg-white border-l border-gray-100 shadow-2xl z-50 flex flex-col h-full"
              id="notification-panel"
            >
              {/* Header */}
              <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gray-50">
                <div className="flex items-center gap-3">
                  <ShieldAlert className="w-6 h-6 text-amber-500" />
                  <div>
                    <h3 className="font-semibold text-gray-800 text-lg">Pemberitahuan & Validasi</h3>
                    <p className="text-xs text-gray-500">
                      Pemindaian otomatis integritas data secara real-time
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Status Summary & Quick Filters */}
              <div className="p-4 border-b border-gray-100 bg-white space-y-3">
                <div className="flex gap-2">
                  <button
                    onClick={() => setFilter('all')}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-medium transition-all ${
                      filter === 'all'
                        ? 'bg-gray-800 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    Semua ({errors.length})
                  </button>
                  <button
                    onClick={() => setFilter('error')}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1.5 ${
                      filter === 'error'
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    Kritis ({errorCount})
                  </button>
                  <button
                    onClick={() => setFilter('warning')}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1.5 ${
                      filter === 'warning'
                        ? 'bg-amber-500 text-white'
                        : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Peringatan ({warningCount})
                  </button>
                </div>

                {/* Search in Notifications */}
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Cari entri atau bidang..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition-all"
                  />
                </div>
              </div>

              {/* Warnings List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/50">
                {filteredErrors.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
                    <CheckCircle className="w-12 h-12 text-emerald-500 mb-3" />
                    <h4 className="font-semibold text-gray-800">Tidak Ada Isu Validasi</h4>
                    <p className="text-xs text-gray-500 mt-1 max-w-[280px]">
                      Semua data siswa dan guru saat ini sudah lengkap dan sesuai dengan standar validasi sistem.
                    </p>
                  </div>
                ) : (
                  filteredErrors.map((err) => (
                    <div
                      key={err.id}
                      onClick={() => {
                        onSelectEntity(err.type, err.entityId);
                        setIsOpen(false);
                      }}
                      className={`p-3.5 rounded-xl border bg-white shadow-sm hover:shadow-md cursor-pointer transition-all duration-200 border-l-4 ${
                        err.severity === 'error'
                          ? 'border-l-rose-500 hover:border-rose-300'
                          : 'border-l-amber-500 hover:border-amber-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {err.severity === 'error' ? (
                          <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-gray-100 text-gray-700">
                              {err.type === 'siswa' ? 'Siswa' : 'Guru'}
                            </span>
                            <span className="text-xs font-bold text-gray-900">
                              {err.entityName}
                            </span>
                          </div>
                          <p className="text-xs text-gray-700 leading-relaxed font-medium">
                            {err.message}
                          </p>
                          <div className="flex items-center justify-between pt-1.5 text-[10px] text-gray-400 font-mono">
                            <span>Kategori: {err.field}</span>
                            <span className="text-amber-600 hover:underline">Klik untuk koreksi &rarr;</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Bottom Footer */}
              <div className="p-4 border-t border-gray-100 bg-white text-center text-xs text-gray-400">
                Sistem Notifikasi Validasi Sekolah Otomatis
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
