import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

// Load environment variables
dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Google GenAI
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (apiKey) {
  ai = new GoogleGenAI({ apiKey });
} else {
  console.warn('WARNING: GEMINI_API_KEY environment variable is not set. AI features will be disabled.');
}

// ============================================================================
// Dapodik Official WebService Proxy (Server Bridge PC)
// ============================================================================
const ALLOWED_DAPODIK_ENDPOINTS = new Set([
  'getSekolah',
  'getRombonganBelajar',
  'getPesertaDidik',
  'getGtk',
]);

function isBlockedMetadataHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim().replace(/^\[|\]$/g, '');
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
  // Block link-local cloud metadata IPv4 range (169.254.0.0/16)
  if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(lower)) {
    return true;
  }
  // Block IPv6 link-local (fe80::/10)
  if (/^fe[89ab][0-9a-f]:/i.test(lower)) {
    return true;
  }
  return false;
}

function sanitizeBearerToken(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let clean = raw.trim();
  // Strip accidental "Bearer " prefix if user pasted full header value
  clean = clean.replace(/^bearer\s+/i, '').trim();
  // Reject control characters / CR / LF to prevent header injection
  if (/[\r\n\x00-\x1f\x7f]/.test(clean)) return '';
  return clean;
}

function validateAndBuildDapodikUrl(
  rawBaseUrl: unknown,
  endpoint: unknown,
  npsn: unknown
): { url: string; normalizedBaseUrl: string } {
  if (typeof rawBaseUrl !== 'string' || !rawBaseUrl.trim()) {
    throw new Error('URL Host Dapodik wajib diisi (contoh: http://localhost:5774).');
  }
  if (typeof endpoint !== 'string' || !ALLOWED_DAPODIK_ENDPOINTS.has(endpoint)) {
    throw new Error('Endpoint Dapodik tidak diizinkan. Gunakan getSekolah, getRombonganBelajar, getPesertaDidik, atau getGtk.');
  }
  const cleanNpsn = typeof npsn === 'string' ? npsn.trim() : '';
  if (!/^\d{8}$/.test(cleanNpsn)) {
    throw new Error('NPSN Sekolah harus terdiri dari tepat 8 digit angka.');
  }

  let candidate = rawBaseUrl.trim();
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `http://${candidate}`;
  }

  let parsed: URL;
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

  // Strictly lock to origin + /WebService/{allowlistedEndpoint}?npsn={8-digit}
  const normalizedBaseUrl = parsed.origin;
  const finalUrl = `${normalizedBaseUrl}/WebService/${endpoint}?npsn=${encodeURIComponent(cleanNpsn)}`;

  return { url: finalUrl, normalizedBaseUrl };
}

app.post('/api/dapodik/proxy', async (req, res) => {
  const startTime = Date.now();
  const { baseUrl, endpoint, npsn, token } = req.body || {};

  // Require custom header as lightweight CSRF mitigation for POST proxy calls
  if (req.headers['x-requested-with'] !== 'X-Degan-EDU') {
    return res.status(403).json({
      ok: false,
      error: 'Permintaan tidak valid (header keamanan X-Requested-With diperlukan).',
    });
  }

  let targetUrl: string;
  let normalizedBaseUrl: string;
  try {
    const built = validateAndBuildDapodikUrl(baseUrl, endpoint, npsn);
    targetUrl = built.url;
    normalizedBaseUrl = built.normalizedBaseUrl;
  } catch (validationErr: any) {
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
        error: `Server Dapodik mengembalikan redirect (HTTP ${upstreamRes.status}). Pastikan URL Host mengarah langsung ke alamat aplikasi Dapodik (contoh: http://localhost:5774).`,
      });
    }

    const rawText = await upstreamRes.text();
    let parsedBody: any = null;
    try {
      parsedBody = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsedBody = null;
    }

    if (!upstreamRes.ok) {
      let friendlyError = `Dapodik mengembalikan error HTTP ${upstreamRes.status}.`;
      if (upstreamRes.status === 401 || upstreamRes.status === 403) {
        friendlyError = 'Token WebService Dapodik ditolak (HTTP ' + upstreamRes.status + '). Periksa kembali token di Dapodik → Pengaturan → Web Service.';
      } else if (upstreamRes.status === 404) {
        friendlyError = `Endpoint /WebService/${endpoint} tidak ditemukan di ${normalizedBaseUrl}. Pastikan WebService Dapodik sudah aktif.`;
      } else if (parsedBody?.message) {
        friendlyError = String(parsedBody.message);
      }

      return res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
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
        error: 'Respons dari server Dapodik bukan format JSON yang valid. Pastikan WebService Dapodik aktif dan port sesuai.',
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
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    const isAbort = err?.name === 'AbortError';
    const causeCode = err?.cause?.code || err?.code || '';

    let message = `Gagal menghubungi server Dapodik di ${normalizedBaseUrl}.`;
    if (isAbort) {
      message = `Waktu koneksi habis (timeout > 12 detik) saat menghubungi ${normalizedBaseUrl}. Pastikan aplikasi Dapodik sedang berjalan dan dapat diakses dari server aplikasi.`;
    } else if (causeCode === 'ECONNREFUSED') {
      message = `Koneksi ditolak oleh ${normalizedBaseUrl} (ECONNREFUSED). Pastikan aplikasi Dapodik sudah dibuka, port 5774 aktif, dan jika aplikasi ini diakses dari cloud/online, jalankan aplikasi di PC operator/LAN yang sama dengan Dapodik atau coba mode "Browser Langsung (Direct)".`;
    } else if (causeCode === 'ENOTFOUND' || causeCode === 'EAI_AGAIN') {
      message = `Host Dapodik tidak ditemukan (${causeCode}). Periksa kembali penulisan URL Host Dapodik.`;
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

// ============================================================================
// Google Spreadsheet & Apps Script Attendance Proxy (Allowlisted Hosts Only)
// ============================================================================
const ALLOWED_SHEET_PROXY_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
  'docs.google.com',
]);

function validateAllowedSheetProxyUrl(rawUrl: unknown): URL {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('URL Google Spreadsheet atau Web App Apps Script wajib diisi.');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Format URL Spreadsheet / Apps Script tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Spreadsheet / Apps Script wajib menggunakan protokol https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL tidak boleh mengandung kredensial.');
  }
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_SHEET_PROXY_HOSTS.has(host) || isBlockedMetadataHost(host)) {
    throw new Error('Host tujuan tidak diizinkan. Gunakan domain resmi Google (docs.google.com / script.google.com).');
  }
  if (host === 'docs.google.com' && !parsed.pathname.startsWith('/spreadsheets/d/')) {
    throw new Error('Path Google Docs harus mengarah ke /spreadsheets/d/...');
  }
  if (host === 'script.google.com' && !parsed.pathname.startsWith('/macros/')) {
    throw new Error('URL Google Apps Script harus mengarah ke /macros/...');
  }
  return parsed;
}

app.post('/api/absensi/sheet-proxy', async (req, res) => {
  if (req.headers['x-requested-with'] !== 'X-Degan-EDU') {
    return res.status(403).json({
      ok: false,
      error: 'Permintaan tidak valid (header keamanan X-Requested-With diperlukan).',
    });
  }

  let currentUrl: URL;
  try {
    currentUrl = validateAllowedSheetProxyUrl(req.body?.url);
  } catch (err: any) {
    return res.status(400).json({
      ok: false,
      error: err?.message || 'URL Google Sheet tidak valid.',
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    let upstreamRes: Response | null = null;
    for (let hop = 0; hop < 5; hop++) {
      upstreamRes = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'application/json, text/plain, */*',
        },
      });

      if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
        const location = upstreamRes.headers.get('location');
        if (!location) break;
        const nextUrl = new URL(location, currentUrl);
        if (nextUrl.hostname.toLowerCase() === 'accounts.google.com') {
          return res.status(401).json({
            ok: false,
            error: 'Spreadsheet atau Web App Apps Script belum dibuka aksesnya ("Anyone").',
          });
        }
        currentUrl = validateAllowedSheetProxyUrl(nextUrl.toString());
        continue;
      }
      break;
    }

    if (!upstreamRes) {
      throw new Error('Tidak menerima respons dari server Google.');
    }

    const text = await upstreamRes.text();
    if (!upstreamRes.ok) {
      return res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
        ok: false,
        status: upstreamRes.status,
        error: `Google mengembalikan status HTTP ${upstreamRes.status}.`,
      });
    }

    return res.json({
      ok: true,
      status: upstreamRes.status,
      text,
    });
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return res.status(502).json({
      ok: false,
      error: isAbort
        ? 'Waktu koneksi ke Google Spreadsheet habis (> 15 detik).'
        : (err?.message || 'Gagal menghubungi Google Spreadsheet / Apps Script.'),
    });
  } finally {
    clearTimeout(timeoutId);
  }
});

// AI Insight endpoint
app.post('/api/gemini-insight', async (req, res) => {
  if (!ai) {
    return res.status(500).json({
      error: 'Fitur AI tidak aktif karena API Key tidak dikonfigurasi.',
      summary: 'Koneksi AI tidak tersedia. Silakan masukkan GEMINI_API_KEY di pengaturan rahasia (secrets).',
      recommendations: ['Konfigurasikan GEMINI_API_KEY di dashboard Google AI Studio.'],
      trends: [],
    });
  }

  try {
    const { siswa, guru } = req.body;

    if (!siswa || !Array.isArray(siswa)) {
      return res.status(400).json({ error: 'Data siswa tidak valid' });
    }

    // Simplify data for token efficiency
    const totalSiswa = siswa.length;
    const totalGuru = Array.isArray(guru) ? guru.length : 0;

    // Group students by class
    const classMap: Record<string, number> = {};
    const genderCounts = { L: 0, P: 0 };
    siswa.forEach(s => {
      if (s.kelas) {
        classMap[s.kelas] = (classMap[s.kelas] || 0) + 1;
      }
      if (s.jenisKelamin === 'L') {
        genderCounts.L++;
      } else if (s.jenisKelamin === 'P') {
        genderCounts.P++;
      }
    });

    // Group teachers by Jenis PTK
    const teacherMap: Record<string, number> = {};
    if (Array.isArray(guru)) {
      guru.forEach(g => {
        if (g.jenisPtk) {
          teacherMap[g.jenisPtk] = (teacherMap[g.jenisPtk] || 0) + 1;
        }
      });
    }

    const prompt = `Anda adalah asisten AI pendidikan tingkat tinggi yang ahli dalam analisis data sekolah Indonesia.
Berikut adalah rekapitulasi data sekolah saat ini:
- Total Siswa: ${totalSiswa}
- Total Guru: ${totalGuru}
- Distribusi Siswa per Kelas:
${JSON.stringify(classMap, null, 2)}
- Distribusi Gender Siswa:
* Laki-laki: ${genderCounts.L}
* Perempuan: ${genderCounts.P}
- Data Distribusi Guru Berdasarkan Jenis PTK:
${Object.entries(teacherMap).map(([ptk, count]) => `- ${ptk}: ${count} guru`).join('\n')}

Berikan analisis mendalam, tren, dan rekomendasi strategis mengenai manajemen kelas, keseimbangan gender, kecukupan guru berdasarkan jenis PTK, serta rasio guru-siswa dalam Bahasa Indonesia. Jangan menyebutkan atau menganalisis nilai akademik atau nilai ujian karena data tersebut tidak ada atau tidak digunakan.
Anda WAJIB memformat tanggapan Anda tepat dalam format JSON berikut saja tanpa teks pendahuluan atau penutup lain:
{
  "summary": "Teks ringkasan analisis komposisi siswa & staf guru, rasio kecukupan, dan efisiensi manajemen sekolah saat ini.",
  "recommendations": [
    "Rekomendasi 1 mengenai manajemen kelas, rasio guru-siswa, atau sebaran jenis PTK guru",
    "Rekomendasi 2 ...",
    "Rekomendasi 3 ..."
  ],
  "trends": [
    {
      "title": "Judul tren kependudukan atau kepegawaian (misal: 'Rasio Guru-Siswa Ideal' atau 'Ketimpangan Distribusi Kelas')",
      "description": "Deskripsi singkat penjelasan tren berdasarkan data.",
      "impact": "positive" (untuk tren baik) atau "neutral" (tren biasa) or "negative" (perlu perbaikan)
    }
  ]
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      }
    });

    const responseText = response.text || '{}';
    let insightData;
    try {
      insightData = JSON.parse(responseText);
    } catch (parseErr) {
      console.error('Error parsing JSON from Gemini response:', responseText);
      // Fallback parser if JSON mode was ignored
      insightData = {
        summary: 'Gagal melakukan parsing otomatis dari analisis AI. Berikut respons mentah: ' + responseText.substring(0, 300),
        recommendations: ['Silakan klik ulang analisis AI untuk memicu respon baru.'],
        trends: [],
      };
    }

    return res.json(insightData);
  } catch (error: any) {
    console.error('Gemini API Error:', error);
    return res.status(500).json({
      error: 'Terjadi kesalahan saat memproses data dengan AI.',
      summary: 'Gagal menghubungi server Gemini untuk analisis AI. ' + error.message,
      recommendations: [
        'Pastikan koneksi internet stabil.',
        'Periksa apakah GEMINI_API_KEY yang digunakan masih aktif dan valid.'
      ],
      trends: [],
    });
  }
});

// Serve Vite dev server or static build
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SERVER] Fullstack app running on http://localhost:${PORT} in ${process.env.NODE_ENV || 'development'} mode.`);
  });
}

startServer();
