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
