import React, { useState, useEffect } from 'react';
import {
  AbsensiSheetConfig,
  DEFAULT_ATTENDANCE_SPREADSHEET_ID,
  DEFAULT_ATTENDANCE_SPREADSHEET_URL,
  DEFAULT_ATTENDANCE_WEB_APP_URL,
  DEFAULT_KEHADIRAN_SHEET_NAME,
  DEFAULT_TOKENS_SHEET_NAME,
  DeviceTokenEntry,
  extractSpreadsheetId,
  fetchTokensFromSpreadsheet,
  isValidAppsScriptUrl,
  loadAbsensiSheetConfig,
  saveAbsensiSheetConfigLocal,
  testSpreadsheetConnection,
} from '../lib/attendanceSheet';
import { isSupabaseConfigured, upsertAppSettingToSupabase } from '../lib/supabase';
import { enqueueOfflineAction } from '../lib/offlineDb';
import {
  AlertCircle,
  Check,
  CheckCircle,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Link2,
  RefreshCw,
  Save,
  Smartphone,
} from 'lucide-react';

interface AbsensiSheetConfigCardProps {
  onConfigSaved?: (config: AbsensiSheetConfig) => void;
  compact?: boolean;
}

export default function AbsensiSheetConfigCard({
  onConfigSaved,
  compact = false,
}: AbsensiSheetConfigCardProps) {
  const [config, setConfig] = useState<AbsensiSheetConfig>(() => loadAbsensiSheetConfig());
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [tokensPreview, setTokensPreview] = useState<DeviceTokenEntry[]>([]);
  const [showTokensPreview, setShowTokensPreview] = useState(false);

  useEffect(() => {
    setConfig(loadAbsensiSheetConfig());
  }, []);

  const normalizedDraft: AbsensiSheetConfig = {
    webAppUrl: config.webAppUrl.trim(),
    spreadsheetId: extractSpreadsheetId(config.spreadsheetId || DEFAULT_ATTENDANCE_SPREADSHEET_ID),
    kehadiranSheetName: config.kehadiranSheetName.trim() || DEFAULT_KEHADIRAN_SHEET_NAME,
    tokensSheetName: config.tokensSheetName.trim() || DEFAULT_TOKENS_SHEET_NAME,
  };

  const handleTestConnection = async () => {
    if (normalizedDraft.webAppUrl && !isValidAppsScriptUrl(normalizedDraft.webAppUrl)) {
      setTestResult({
        success: false,
        message: 'URL Web App harus menggunakan domain resmi Google Apps Script (https://script.google.com/macros/s/.../exec).',
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await testSpreadsheetConnection(normalizedDraft);
      setTestResult({
        success: res.success,
        message: res.message,
        latencyMs: res.latencyMs,
      });

      if (res.success && res.tokensCount > 0) {
        const tokRes = await fetchTokensFromSpreadsheet(normalizedDraft).catch(() => null);
        if (tokRes?.tokens) {
          setTokensPreview(tokRes.tokens);
        }
      } else if (!res.success) {
        setTokensPreview([]);
      }
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (normalizedDraft.webAppUrl && !isValidAppsScriptUrl(normalizedDraft.webAppUrl)) {
      setTestResult({
        success: false,
        message: 'URL Web App Apps Script tidak valid. Pastikan diawali https://script.google.com/macros/s/...',
      });
      return;
    }

    setIsSaving(true);
    setSaveMessage(null);
    try {
      const saved = saveAbsensiSheetConfigLocal(normalizedDraft);
      setConfig(saved);

      if (isSupabaseConfigured()) {
        try {
          await upsertAppSettingToSupabase('absensi_sheet_config', saved);
        } catch {
          await enqueueOfflineAction({
            type: 'app_settings',
            action: 'update',
            payload: { key: 'absensi_sheet_config', value: saved },
          }).catch(() => {});
        }
      }

      setSaveMessage('Setelan Spreadsheet absensi berhasil disimpan dan diselaraskan.');
      setTimeout(() => setSaveMessage(null), 4000);
      onConfigSaved?.(saved);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefault = () => {
    setConfig((prev) => ({
      ...prev,
      webAppUrl: DEFAULT_ATTENDANCE_WEB_APP_URL,
      spreadsheetId: DEFAULT_ATTENDANCE_SPREADSHEET_ID,
      kehadiranSheetName: DEFAULT_KEHADIRAN_SHEET_NAME,
      tokensSheetName: DEFAULT_TOKENS_SHEET_NAME,
    }));
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h5 className="text-sm font-bold text-slate-900">
                Sumber Data Spreadsheet &amp; Apps Script
              </h5>
              <p className="text-xs text-slate-500 mt-0.5">
                Tempel URL Web App hasil deploy Apps Script atau baca langsung dari Google Spreadsheet.
              </p>
            </div>
          </div>

          <a
            href={DEFAULT_ATTENDANCE_SPREADSHEET_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Buka Spreadsheet
          </a>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              URL Web App Google Apps Script (Opsional / Direkomendasikan)
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={config.webAppUrl}
                onChange={(e) => setConfig((prev) => ({ ...prev, webAppUrl: e.target.value }))}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              Jika dikosongkan, aplikasi otomatis membaca langsung sheet dari Spreadsheet ID di bawah (pastikan izin akses Spreadsheet: <em>Anyone with the link - Viewer</em>).
            </p>
          </div>

          <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'md:grid-cols-3'} gap-4`}>
            <div className={compact ? 'sm:col-span-2' : 'md:col-span-1'}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Spreadsheet ID / URL
                </label>
                <button
                  type="button"
                  onClick={handleResetDefault}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer whitespace-nowrap"
                >
                  Gunakan Default
                </button>
              </div>
              <input
                type="text"
                value={config.spreadsheetId}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    spreadsheetId: extractSpreadsheetId(e.target.value),
                  }))
                }
                placeholder={DEFAULT_ATTENDANCE_SPREADSHEET_ID}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Sheet Kehadiran
              </label>
              <input
                type="text"
                value={config.kehadiranSheetName}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, kehadiranSheetName: e.target.value }))
                }
                placeholder="Kehadiran"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Sheet Binding Device
              </label>
              <input
                type="text"
                value={config.tokensSheetName}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, tokensSheetName: e.target.value }))
                }
                placeholder="Tokens"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        {testResult && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
              testResult.success
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {testResult.success ? (
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span className="font-medium">{testResult.message}</span>
            </div>
            {testResult.latencyMs !== undefined && (
              <span className="text-[11px] font-mono tabular-nums font-semibold shrink-0">
                {testResult.latencyMs} ms
              </span>
            )}
          </div>
        )}

        {saveMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={isTesting}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
              {isTesting ? 'Menguji Koneksi...' : 'Uji Koneksi Sheet'}
            </button>

            {tokensPreview.length > 0 && (
              <button
                type="button"
                onClick={() => setShowTokensPreview((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                {showTokensPreview ? 'Tutup Token' : `Lihat Token (${tokensPreview.length})`}
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving ? 'Menyimpan...' : 'Simpan & Terapkan'}
          </button>
        </div>
      </div>

      {showTokensPreview && tokensPreview.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Smartphone className="w-4 h-4 text-indigo-600" />
              <span>Daftar Binding Device (Sheet {normalizedDraft.tokensSheetName})</span>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">{tokensPreview.length} perangkat</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Token</th>
                  <th className="py-2.5 px-4">Device ID</th>
                  <th className="py-2.5 px-4">Nama Perangkat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tokensPreview.map((item, idx) => (
                  <tr key={`${item.deviceId}-${idx}`} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{item.token || '-'}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">{item.deviceId || '-'}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-800">{item.namaPerangkat || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!compact && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-2">
          <div className="font-bold text-slate-800">Panduan Singkat Deploy Google Apps Script</div>
          <ol className="list-decimal list-inside space-y-1 text-slate-600 leading-relaxed">
            <li>Buka Spreadsheet target lalu pilih menu <strong>Extensions &rarr; Apps Script</strong>.</li>
            <li>Tempel kode script integrasi absensi dan klik <strong>Deploy &rarr; New deployment &rarr; Web app</strong>.</li>
            <li>Atur <strong>Execute as: Me</strong> dan <strong>Who has access: Anyone</strong>, lalu salin URL Web App.</li>
            <li>Tempel URL Web App ke kolom di atas dan klik <strong>Simpan &amp; Terapkan</strong>.</li>
          </ol>
        </div>
      )}
    </form>
  );
}
