import fs from 'node:fs';
import path from 'node:path';
import { wordToBanglaPronunciation } from '../src/utils/transliteration';

const API_BASE = 'https://api.quran.com/api/v4';
const OUT_FILE = path.resolve(process.cwd(), 'public/data/quran-search-index.json');

// Compact tuple format: [verseKey, textUthmani, translitEn, translitBn, meaningBn, meaningEn]
export type CompactSearchEntry = [string, string, string, string, string, string];

function stripTranslationHtml(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchWithRetry(url: string, attempts = 4): Promise<any> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw lastErr;
}

async function fetchChapterCompact(chapterId: number): Promise<CompactSearchEntry[]> {
  const entries: CompactSearchEntry[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const url =
      `${API_BASE}/verses/by_chapter/${chapterId}` +
      `?language=en&words=true&translations=161,20` +
      `&fields=text_uthmani&word_fields=text_uthmani,transliteration` +
      `&per_page=150&page=${page}`;
    const data = await fetchWithRetry(url);
    totalPages = data.pagination?.total_pages ?? 1;

    for (const v of data.verses || []) {
      const rawWords: any[] = v.words || [];
      const enParts: string[] = [];
      const bnParts: string[] = [];

      for (let idx = 0; idx < rawWords.length; idx++) {
        const w = rawWords[idx];
        if (w.char_type_name === 'end') continue;
        const enTr = String(w.transliteration?.text ?? '').trim();
        const arText = String(w.text_uthmani ?? w.text ?? '').trim();
        if (enTr) enParts.push(enTr);

        const prevRaw = idx > 0 ? rawWords[idx - 1] : null;
        const prevValid = prevRaw && prevRaw.char_type_name !== 'end' ? prevRaw : null;
        const nextRaw = idx + 1 < rawWords.length ? rawWords[idx + 1] : null;
        const nextValid = nextRaw && nextRaw.char_type_name !== 'end' ? nextRaw : null;

        const bnWord = wordToBanglaPronunciation(
          enTr,
          arText,
          prevValid?.transliteration?.text ?? '',
          prevValid?.text_uthmani ?? prevValid?.text ?? '',
          nextValid?.transliteration?.text ?? '',
          nextValid?.text_uthmani ?? nextValid?.text ?? ''
        );
        if (bnWord) bnParts.push(bnWord);
      }

      const trBnObj = (v.translations || []).find((t: any) => t.resource_id === 161);
      const trEnObj = (v.translations || []).find((t: any) => t.resource_id === 20);

      entries.push([
        String(v.verse_key),
        String(v.text_uthmani ?? ''),
        enParts.join(' '),
        bnParts.join(' '),
        stripTranslationHtml(String(trBnObj?.text ?? '')),
        stripTranslationHtml(String(trEnObj?.text ?? '')),
      ]);
    }

    page++;
  } while (page <= totalPages);

  return entries;
}

async function main() {
  const chapters = Array.from({ length: 114 }, (_, i) => i + 1);
  const results = new Map<number, CompactSearchEntry[]>();
  const concurrency = 6;
  let cursor = 0;

  async function worker() {
    while (cursor < chapters.length) {
      const ch = chapters[cursor++];
      const rows = await fetchChapterCompact(ch);
      results.set(ch, rows);
      if (ch % 19 === 0 || ch === 114) {
        console.log(`Fetched chapter ${ch}/114 (${rows.length} ayahs)`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const combined: CompactSearchEntry[] = [];
  for (let ch = 1; ch <= 114; ch++) {
    const rows = results.get(ch) || [];
    combined.push(...rows);
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(combined), 'utf8');
  const sizeMb = (fs.statSync(OUT_FILE).size / (1024 * 1024)).toFixed(2);
  console.log(`Wrote ${combined.length} ayahs to ${OUT_FILE} (${sizeMb} MB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
