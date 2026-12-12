import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    });
  });

  app.post('/api/hifz-tajweed', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        available: false,
        error: 'GEMINI_API_KEY not configured on server',
      });
      return;
    }

    const { audioBase64, mimeType, expectedArabic, stage } = req.body ?? {};
    if (
      typeof audioBase64 !== 'string' ||
      audioBase64.length < 200 ||
      typeof expectedArabic !== 'string' ||
      !expectedArabic.trim()
    ) {
      res.status(400).json({ error: 'Valid audioBase64 and expectedArabic are required.' });
      return;
    }

    const evalStage = stage === 'pro' ? 'pro' : stage === 'easy' ? 'easy' : 'medium';

    try {
      const prompt = [
        'You are a qualified Quran Hifz & Tajweed examiner.',
        `Evaluate the attached student Quran audio recitation against this expected Quranic Arabic text: "${expectedArabic}".`,
        `Evaluation strictness stage: "${evalStage}".`,
        'Return JSON ONLY:',
        '- tajweedBonus: integer 0, 1, or 2 (2 = proper Madd, Ghunnah, Qalqalah, Makhraj clarity; 1 = mostly good with minor elongation/pronunciation slips; 0 = rushed, skipped vowels/Madd, or muffled). In "pro" stage, only grant 2 when elongation & letter articulation are truly disciplined.',
        '- transcriptArabic: verbatim Arabic script heard in the audio (no diacritics needed).',
        '- notesBn: 1 short helpful sentence in natural Bengali evaluating Tajweed/Madd/Ghunnah.',
        '- notesEn: 1 short helpful sentence in English evaluating Tajweed/Madd/Ghunnah.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: typeof mimeType === 'string' && mimeType ? mimeType : 'audio/webm',
                data: audioBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tajweedBonus: { type: Type.INTEGER },
              transcriptArabic: { type: Type.STRING },
              notesBn: { type: Type.STRING },
              notesEn: { type: Type.STRING },
            },
            required: ['tajweedBonus', 'transcriptArabic', 'notesBn', 'notesEn'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        tajweedBonus?: number;
        transcriptArabic?: string;
        notesBn?: string;
        notesEn?: string;
      };

      res.json({
        available: true,
        tajweedBonus: Math.max(0, Math.min(2, Math.round(Number(parsed.tajweedBonus) || 0))),
        transcriptArabic: typeof parsed.transcriptArabic === 'string' ? parsed.transcriptArabic : '',
        notesBn: typeof parsed.notesBn === 'string' ? parsed.notesBn : '',
        notesEn: typeof parsed.notesEn === 'string' ? parsed.notesEn : '',
      });
    } catch (err) {
      res.status(502).json({
        available: false,
        error: err instanceof Error ? err.message : 'Tajweed audit failed',
      });
    }
  });

  const assetPrefixGuard: express.RequestHandler = (req, res, next) => {
    const p = req.path || '';
    if (
      p.startsWith('/audio/') ||
      p.startsWith('/rabbana-audio/') ||
      p.startsWith('/azkar-audio/') ||
      p.startsWith('/asma-audio/') ||
      p.startsWith('/asma-bn-audio/') ||
      p.startsWith('/bn-audio/') ||
      p.startsWith('/downloads/')
    ) {
      const publicRoot = IS_PROD ? path.resolve(__dirname, 'dist') : path.resolve(__dirname, 'public');
      const rel = decodeURIComponent(p).replace(/^\/+/, '');
      const fullPath = path.resolve(publicRoot, rel);
      if (!fullPath.startsWith(publicRoot)) {
        res.status(403).end('Forbidden');
        return;
      }
      import('fs').then((fs) => {
        if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
          res.status(404).end('Not found');
        } else {
          next();
        }
      }).catch(() => next());
      return;
    }
    next();
  };

  app.use(assetPrefixGuard);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '7d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tadabburul Quran server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
