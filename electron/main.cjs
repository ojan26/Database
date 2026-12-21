const { app, BrowserWindow, shell, dialog, Menu, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const http = require('http');
const fs = require('fs');
const express = require('express');
const {
  isConfiguredGitHubPublish,
  parseAppUpdateYml,
  normalizeReleaseNotes,
  formatUpdateError,
  createInitialUpdaterState,
} = require('./updaterConfig.cjs');

// ============================================================================
// Configuration
// ============================================================================
const APP_TITLE = 'X-Degan EDU - UPTD SDN Lombang Laok 1';
const PREFERRED_PORT = 45774; // Stable localhost origin so localStorage/IndexedDB persists across launches
const DEV_SERVER_URL = process.env.ELECTRON_START_URL || '';

// Keep single instance lock so double-clicking the desktop icon focuses the existing window
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

let mainWindow = null;
let localServer = null;
let localServerPort = null;
let updateCheckInterval = null;
let updaterState = createInitialUpdaterState('0.0.0', false);
let isUpdaterConfigured = false;
let isManualUpdateCheck = false;

// ============================================================================
// GitHub Auto-Updater (Electron NSIS .exe)
// ============================================================================
function resolveUpdaterConfigured() {
  if (!app.isPackaged) return false;
  try {
    const appUpdatePath = path.join(process.resourcesPath, 'app-update.yml');
    if (fs.existsSync(appUpdatePath)) {
      const parsed = parseAppUpdateYml(fs.readFileSync(appUpdatePath, 'utf8'));
      return isConfiguredGitHubPublish(parsed);
    }
  } catch {
    // ignore read failure
  }
  try {
    const builderCfgPath = path.join(__dirname, '..', 'electron-builder.json');
    if (fs.existsSync(builderCfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(builderCfgPath, 'utf8'));
      const firstPublish = Array.isArray(cfg.publish) ? cfg.publish[0] : cfg.publish;
      return isConfiguredGitHubPublish(firstPublish);
    }
  } catch {
    // ignore read failure
  }
  return false;
}

function broadcastUpdaterState(patch) {
  updaterState = { ...updaterState, ...patch };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:status', updaterState);
  }
}

async function runUpdateCheck(manual = false) {
  if (!app.isPackaged) {
    if (manual) {
      broadcastUpdaterState({
        status: 'disabled',
        configured: false,
        error: 'Auto-update hanya aktif pada aplikasi desktop hasil instalasi (.exe).',
        lastCheckedAt: new Date().toISOString(),
      });
    }
    return updaterState;
  }

  if (!isUpdaterConfigured) {
    if (manual) {
      broadcastUpdaterState({
        status: 'disabled',
        configured: false,
        error: 'Repositori GitHub belum dikonfigurasi pada rilis ini (owner/repo masih placeholder).',
        lastCheckedAt: new Date().toISOString(),
      });
    }
    return updaterState;
  }

  if (updaterState.status === 'checking' || updaterState.status === 'downloading') {
    return updaterState;
  }

  isManualUpdateCheck = manual;
  try {
    await autoUpdater.checkForUpdates();
  } catch (err) {
    broadcastUpdaterState({
      status: 'error',
      error: formatUpdateError(err),
      lastCheckedAt: new Date().toISOString(),
    });
  }
  return updaterState;
}

function setupAutoUpdater() {
  isUpdaterConfigured = resolveUpdaterConfigured();
  updaterState = createInitialUpdaterState(app.getVersion(), isUpdaterConfigured);

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.logger = console;

  autoUpdater.on('checking-for-update', () => {
    broadcastUpdaterState({
      status: 'checking',
      error: null,
      lastCheckedAt: new Date().toISOString(),
    });
  });

  autoUpdater.on('update-available', (info) => {
    broadcastUpdaterState({
      status: 'available',
      availableVersion: info?.version || null,
      releaseNotes: normalizeReleaseNotes(info?.releaseNotes),
      percent: 0,
      transferred: 0,
      total: 0,
      bytesPerSecond: 0,
      error: null,
      lastCheckedAt: new Date().toISOString(),
    });
  });

  autoUpdater.on('update-not-available', () => {
    broadcastUpdaterState({
      status: isManualUpdateCheck ? 'not-available' : 'idle',
      availableVersion: null,
      error: null,
      lastCheckedAt: new Date().toISOString(),
    });
    isManualUpdateCheck = false;
  });

  autoUpdater.on('download-progress', (progress) => {
    broadcastUpdaterState({
      status: 'downloading',
      percent: Math.min(100, Math.max(0, Math.round(progress?.percent || 0))),
      bytesPerSecond: Math.max(0, Math.round(progress?.bytesPerSecond || 0)),
      transferred: Math.max(0, progress?.transferred || 0),
      total: Math.max(0, progress?.total || 0),
      error: null,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    broadcastUpdaterState({
      status: 'downloaded',
      availableVersion: info?.version || updaterState.availableVersion,
      releaseNotes: normalizeReleaseNotes(info?.releaseNotes) || updaterState.releaseNotes,
      percent: 100,
      error: null,
    });
  });

  autoUpdater.on('error', (err) => {
    const friendly = formatUpdateError(err);
    broadcastUpdaterState({
      status: isManualUpdateCheck ? 'error' : 'idle',
      error: isManualUpdateCheck ? friendly : null,
      lastCheckedAt: new Date().toISOString(),
    });
    isManualUpdateCheck = false;
  });

  ipcMain.handle('app:get-version', () => app.getVersion());
  ipcMain.handle('updater:get-state', () => updaterState);
  ipcMain.handle('updater:check', async () => runUpdateCheck(true));
  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged || !isUpdaterConfigured) {
      return { ok: false, error: 'Pembaruan otomatis belum dikonfigurasi.' };
    }
    try {
      broadcastUpdaterState({ status: 'downloading', percent: 0, error: null });
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      const error = formatUpdateError(err);
      broadcastUpdaterState({ status: 'error', error });
      return { ok: false, error };
    }
  });
  ipcMain.handle('updater:install', () => {
    if (app.isPackaged && updaterState.status === 'downloaded') {
      setImmediate(() => {
        autoUpdater.quitAndInstall(false, true);
      });
    }
  });

  if (app.isPackaged && isUpdaterConfigured) {
    setTimeout(() => {
      runUpdateCheck(false);
    }, 5000);
    updateCheckInterval = setInterval(() => {
      runUpdateCheck(false);
    }, 6 * 60 * 60 * 1000);
  }
}

// ============================================================================
// Official Dapodik WebService Proxy (Built-in Server Bridge PC)
// ============================================================================
const ALLOWED_DAPODIK_ENDPOINTS = new Set([
  'getSekolah',
  'getRombonganBelajar',
  'getPesertaDidik',
  'getGtk',
]);

function isBlockedMetadataHost(hostname) {
  const lower = String(hostname || '').toLowerCase().trim().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'metadata.google.internal' ||
    lower === 'metadata.goog' ||
    lower === 'metadata' ||
    lower === '0.0.0.0' ||
    lower === '::'
  ) {
    return true;
  }
  if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(lower)) return true;
  if (/^fe[89ab][0-9a-f]:/i.test(lower)) return true;
  return false;
}

function sanitizeBearerToken(raw) {
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().replace(/^bearer\s+/i, '').trim();
  if (/[\r\n\x00-\x1f\x7f]/.test(clean)) return '';
  return clean;
}

function validateAndBuildDapodikUrl(rawBaseUrl, endpoint, npsn) {
  if (typeof rawBaseUrl !== 'string' || !rawBaseUrl.trim()) {
    throw new Error('URL Host Dapodik wajib diisi (contoh: http://localhost:5774).');
  }
  if (typeof endpoint !== 'string' || !ALLOWED_DAPODIK_ENDPOINTS.has(endpoint)) {
    throw new Error(
      'Endpoint Dapodik tidak diizinkan. Gunakan getSekolah, getRombonganBelajar, getPesertaDidik, atau getGtk.'
    );
  }
  const cleanNpsn = typeof npsn === 'string' ? npsn.trim() : '';
  if (!/^\d{8}$/.test(cleanNpsn)) {
    throw new Error('NPSN Sekolah harus terdiri dari tepat 8 digit angka.');
  }

  let candidate = rawBaseUrl.trim();
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `http://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Format URL Host Dapodik tidak valid. Contoh: http://localhost:5774');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Protokol URL Host Dapodik hanya mendukung http:// atau https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL Host Dapodik tidak boleh mengandung username atau password.');
  }
  if (isBlockedMetadataHost(parsed.hostname)) {
    throw new Error('Alamat host tujuan tidak diizinkan untuk alasan keamanan.');
  }
  if (parsed.port) {
    const portNum = Number(parsed.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      throw new Error('Port URL Host Dapodik tidak valid.');
    }
  }

  const normalizedBaseUrl = parsed.origin;
  const finalUrl = `${normalizedBaseUrl}/WebService/${endpoint}?npsn=${encodeURIComponent(cleanNpsn)}`;
  return { url: finalUrl, normalizedBaseUrl };
}

function createLocalAppServer(distPath) {
  const expressApp = express();
  expressApp.use(express.json({ limit: '2mb' }));

  // Local health endpoint
  expressApp.get('/api/desktop-health', (_req, res) => {
    res.json({ ok: true, mode: 'electron', version: app.getVersion() });
  });

  // Built-in Dapodik WebService proxy running natively on the operator's Windows PC
  expressApp.post('/api/dapodik/proxy', async (req, res) => {
    const startTime = Date.now();
    const { baseUrl, endpoint, npsn, token } = req.body || {};

    if (req.headers['x-requested-with'] !== 'X-Degan-EDU') {
      return res.status(403).json({
        ok: false,
        error: 'Permintaan tidak valid (header keamanan X-Requested-With diperlukan).',
      });
    }

    let targetUrl;
    let normalizedBaseUrl;
    try {
      const built = validateAndBuildDapodikUrl(baseUrl, endpoint, npsn);
      targetUrl = built.url;
      normalizedBaseUrl = built.normalizedBaseUrl;
    } catch (validationErr) {
      return res.status(400).json({
        ok: false,
        error: validationErr?.message || 'Parameter koneksi Dapodik tidak valid.',
      });
    }

    const cleanToken = sanitizeBearerToken(token);
    if (!cleanToken) {
      return res.status(400).json({
        ok: false,
        error: 'Token WebService Dapodik wajib diisi (tempel token tanpa kata Bearer).',
      });
    }
    if (cleanToken.length > 512) {
      return res.status(400).json({
        ok: false,
        error: 'Token WebService Dapodik terlalu panjang.',
      });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
      const upstreamRes = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${cleanToken}`,
          Accept: 'application/json',
        },
      });

      const latencyMs = Date.now() - startTime;

      if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
        return res.status(502).json({
          ok: false,
          status: upstreamRes.status,
          endpoint,
          latencyMs,
          error: `Server Dapodik mengembalikan redirect (HTTP ${upstreamRes.status}). Pastikan URL Host mengarah langsung ke aplikasi Dapodik (contoh: http://localhost:5774).`,
        });
      }

      const rawText = await upstreamRes.text();
      let parsedBody = null;
      try {
        parsedBody = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsedBody = null;
      }

      if (!upstreamRes.ok) {
        let friendlyError = `Dapodik mengembalikan error HTTP ${upstreamRes.status}.`;
        if (upstreamRes.status === 401 || upstreamRes.status === 403) {
          friendlyError = `Token WebService Dapodik ditolak (HTTP ${upstreamRes.status}). Periksa kembali token di Dapodik → Pengaturan → Web Service.`;
        } else if (upstreamRes.status === 404) {
          friendlyError = `Endpoint /WebService/${endpoint} tidak ditemukan di ${normalizedBaseUrl}. Pastikan WebService Dapodik sudah aktif.`;
        } else if (parsedBody?.message) {
          friendlyError = String(parsedBody.message);
        }

        return res
          .status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502)
          .json({
            ok: false,
            status: upstreamRes.status,
            endpoint,
            latencyMs,
            error: friendlyError,
            data: parsedBody,
          });
      }

      if (parsedBody === null) {
        return res.status(502).json({
          ok: false,
          status: upstreamRes.status,
          endpoint,
          latencyMs,
          error: 'Respons dari server Dapodik bukan format JSON yang valid.',
        });
      }

      return res.json({
        ok: true,
        status: upstreamRes.status,
        endpoint,
        targetUrl,
        latencyMs,
        fetchedAt: new Date().toISOString(),
        data: parsedBody,
      });
    } catch (err) {
      const latencyMs = Date.now() - startTime;
      const isAbort = err?.name === 'AbortError';
      const causeCode = err?.cause?.code || err?.code || '';

      let message = `Gagal menghubungi server Dapodik di ${normalizedBaseUrl}.`;
      if (isAbort) {
        message = `Waktu koneksi habis (> 12 detik) ke ${normalizedBaseUrl}. Pastikan aplikasi Dapodik sedang berjalan.`;
      } else if (causeCode === 'ECONNREFUSED') {
        message = `Koneksi ditolak oleh ${normalizedBaseUrl} (ECONNREFUSED). Pastikan aplikasi Dapodik sudah dibuka dan port aktif.`;
      } else if (causeCode === 'ENOTFOUND' || causeCode === 'EAI_AGAIN') {
        message = `Host Dapodik tidak ditemukan (${causeCode}). Periksa penulisan URL Host Dapodik.`;
      }

      return res.status(502).json({
        ok: false,
        endpoint,
        latencyMs,
        error: message,
        code: causeCode || (isAbort ? 'ETIMEDOUT' : 'NETWORK_ERROR'),
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // Serve built React SPA assets
  expressApp.use(express.static(distPath));
  expressApp.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });

  return expressApp;
}

function listenOnPort(expressApp, port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(expressApp);
    server.once('error', (err) => {
      reject(err);
    });
    server.listen(port, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, port: address.port });
    });
  });
}

async function startEmbeddedServer() {
  const distPath = path.join(__dirname, '..', 'dist');
  const indexHtml = path.join(distPath, 'index.html');
  if (!fs.existsSync(indexHtml)) {
    throw new Error(`Folder build tidak ditemukan di ${distPath}. Jalankan "npm run build" terlebih dahulu.`);
  }

  const expressApp = createLocalAppServer(distPath);

  try {
    const started = await listenOnPort(expressApp, PREFERRED_PORT);
    localServer = started.server;
    localServerPort = started.port;
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      // Fallback to any available ephemeral port on loopback
      const started = await listenOnPort(expressApp, 0);
      localServer = started.server;
      localServerPort = started.port;
    } else {
      throw err;
    }
  }

  return `http://127.0.0.1:${localServerPort}`;
}

function resolveWindowIcon() {
  const candidates = [
    path.join(__dirname, '..', 'public', 'ICON.ico'),
    path.join(__dirname, '..', 'dist', 'ICON.ico'),
    path.join(__dirname, '..', 'public', 'icon-512.png'),
  ];
  for (const iconPath of candidates) {
    if (fs.existsSync(iconPath)) return iconPath;
  }
  return undefined;
}

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isAllowedAuthPopupUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'accounts.google.com' ||
      host === 'firebaseapp.com' ||
      host.endsWith('.firebaseapp.com') ||
      host === 'googleapis.com' ||
      host.endsWith('.googleapis.com')
    );
  } catch {
    return false;
  }
}

async function createMainWindow(startUrl) {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: APP_TITLE,
    icon: resolveWindowIcon(),
    backgroundColor: '#f1f6fc',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Hide default menu bar cleanly for a native desktop experience
  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  // Allow Firebase Google Auth popups while opening external links in the default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedAuthPopupUrl(url)) {
      return { action: 'allow' };
    }
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(startUrl);
}

// ============================================================================
// Electron Lifecycle
// ============================================================================
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  if (!gotTheLock) return;
  try {
    const startUrl = DEV_SERVER_URL || (await startEmbeddedServer());
    setupAutoUpdater();
    await createMainWindow(startUrl);
  } catch (err) {
    dialog.showErrorBox(
      'Gagal Memulai X-Degan EDU',
      err?.message || 'Terjadi kesalahan saat memulai server lokal aplikasi.'
    );
    app.quit();
  }

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      const url = DEV_SERVER_URL || `http://127.0.0.1:${localServerPort}`;
      await createMainWindow(url);
    }
  });
});

app.on('before-quit', () => {
  if (updateCheckInterval) {
    clearInterval(updateCheckInterval);
    updateCheckInterval = null;
  }
  if (localServer) {
    try {
      localServer.close();
    } catch {
      // ignore close error
    }
    localServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
