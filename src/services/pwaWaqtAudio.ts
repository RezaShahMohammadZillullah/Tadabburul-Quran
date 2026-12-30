import { DAILY_AZKAR, AzkarAudioVerseSegment } from '../data/dailyAzkar';
import { fetchChapterAudio } from './quranApi';
import { createWaqtDuaPools, selectWaqtDua, PreparedWaqtDua } from '../utils/waqtDuaSelection';

export interface PwaWaqtEvent {
  id: string;
  prayer: string;
  waqt: number;
  dateKey: string;
}

interface WaqtAudioRange {
  url: string;
  startMs: number;
  endMs: number;
}

interface PreparedDua {
  id: number;
  segments: WaqtAudioRange[];
}

type WaqtCandidate = { id: number; segments: AzkarAudioVerseSegment[] };

const chapterAudioRequests = new Map<number, ReturnType<typeof fetchChapterAudio>>();
function getChapterAudio(chapterId: number) {
  const existing = chapterAudioRequests.get(chapterId);
  if (existing) return existing;
  const request = fetchChapterAudio(DUA_RECITER_ID, chapterId);
  chapterAudioRequests.set(chapterId, request);
  request.catch(() => chapterAudioRequests.delete(chapterId));
  return request;
}

const ADHAN_URL = `${import.meta.env.BASE_URL}audio/prayer/mecca-adhan-two-takbirs.mp3`;
const DUA_RECITER_ID = 7;
const DUA_GAP_MS = 500;
const MIN_CLIP_MS = 250;

export function resolveWaqtAudioRange(
  audioUrl: string,
  timestamp: { timestampFrom: number; timestampTo: number; segments: Array<{ wordPosition: number; startMs: number; endMs: number }> },
  segment: AzkarAudioVerseSegment
): WaqtAudioRange | null {
  if (!audioUrl || !Number.isFinite(timestamp.timestampFrom) || !Number.isFinite(timestamp.timestampTo)) return null;
  const base = timestamp.timestampFrom;
  let start = base;
  let end = timestamp.timestampTo;
  if (segment.wFrom && segment.wFrom > 0) {
    const word = timestamp.segments.find((item) => item.wordPosition >= segment.wFrom!);
    if (!word) return null;
    start = Math.max(base, word.startMs - 50);
  }
  if (segment.wTo && segment.wTo > 0) {
    const words = timestamp.segments.filter((item) => item.wordPosition <= segment.wTo!);
    const last = words[words.length - 1];
    if (!last) return null;
    end = last.endMs + 110;
  }
  start = Math.max(base, start);
  end = Math.min(timestamp.timestampTo, end);
  if (end - start < MIN_CLIP_MS) return null;
  return { url: audioUrl, startMs: start, endMs: end };
}

async function prepareCandidate(candidate: WaqtCandidate): Promise<PreparedWaqtDua<PreparedDua> | null> {
  if (!candidate.segments.length) return null;
  const clips: WaqtAudioRange[] = [];
  for (const segment of candidate.segments) {
    const chapter = await getChapterAudio(segment.ch);
    if (!chapter.audioUrl) return null;
    const verse = chapter.timestamps.find((item) => item.verseKey === `${segment.ch}:${segment.v}`);
    if (!verse) return null;
    const clip = resolveWaqtAudioRange(chapter.audioUrl, verse, segment);
    if (!clip) return null;
    clips.push(clip);
  }
  const durationMs = clips.reduce((sum, clip) => sum + clip.endMs - clip.startMs, 0);
  if (!Number.isFinite(durationMs) || durationMs <= 0) return null;
  return { id: candidate.id, durationMs, value: { id: candidate.id, segments: clips } };
}

function playRange(audio: HTMLAudioElement, clip: WaqtAudioRange, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let watchdog = 0;
    const cleanup = () => {
      if (watchdog) window.clearTimeout(watchdog);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('loadedmetadata', begin);
      signal.removeEventListener('abort', onAbort);
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      audio.pause();
      resolve();
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      cleanup();
      audio.pause();
      reject(new Error('Waqt audio segment could not be played.'));
    };
    const onTime = () => {
      if (audio.currentTime * 1000 >= clip.endMs) finish();
    };
    const onEnded = () => finish();
    const onError = () => fail();
    const onAbort = () => finish();
    watchdog = window.setTimeout(fail, Math.max(30000, clip.endMs - clip.startMs + 10000));
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) {
      finish();
      return;
    }
    const begin = () => {
      audio.currentTime = clip.startMs / 1000;
      audio.play().catch(fail);
    };
    audio.src = clip.url;
    if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) begin();
    else {
      audio.addEventListener('loadedmetadata', begin, { once: true });
      audio.load();
    }
  });
}

/**
 * Foreground-only browser playback. A page hidden or suspended at the scheduled
 * moment is deliberately skipped; background execution belongs to the Android service.
 */
export class PwaWaqtAudioScheduler {
  private timers = new Map<string, number>();
  private activeAudio: HTMLAudioElement | null = null;
  private generation = 0;
  private syncRevision = 0;
  private unlocked = false;
  private playbackAbortController: AbortController | null = null;

  private abortPlayback(): void {
    this.playbackAbortController?.abort();
    this.playbackAbortController = null;
  }

  async enableFromUserGesture(): Promise<boolean> {
    if (typeof Audio === 'undefined') return false;
    // A new user-gesture unlock must not orphan a previously playing audio element.
    this.abortPlayback();
    this.cancelTimers();
    this.activeAudio?.pause();
    const audio = new Audio(ADHAN_URL);
    audio.muted = true;
    this.activeAudio = audio;
    try {
      await audio.play();
      audio.pause();
      audio.currentTime = 0;
      audio.muted = false;
      this.unlocked = true;
      return true;
    } catch (error) {
      this.unlocked = false;
      audio.pause();

      // Distinguish a genuine autoplay denial from a missing/blocked staging asset.
      let detail = '';
      try {
        const response = await fetch(ADHAN_URL, {
          method: 'GET',
          headers: { Range: 'bytes=0-1' },
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const contentType = response.headers.get('content-type') || '';
        if (!response.ok) {
          detail = `The Adhan audio file returned HTTP ${response.status}.`;
        } else if (/text\\/html/i.test(contentType)) {
          detail = 'The audio URL returned an HTML page instead of an MP3 file.';
        } else if (audio.error?.code === 3 || audio.error?.code === 4) {
          detail = `The browser could not decode the MP3 (media error ${audio.error.code}).`;
        } else if (error instanceof DOMException && error.name === 'NotAllowedError') {
          detail = 'The browser blocked playback despite the ON click. Check site sound/autoplay permission.';
        } else {
          const name = error instanceof Error ? error.name : 'UnknownError';
          detail = `Audio playback failed (${name}; media error ${audio.error?.code ?? 'none'}).`;
        }
      } catch {
        detail = 'The browser could not reach the Adhan audio URL. Check the staging path, server response, or Directory Privacy access.';
      }
      throw new Error(`${detail} URL: ${ADHAN_URL}`);
    }
  }

  async testPrayerSequence(
    prayer: 'fajr' | 'maghrib',
    candidates: WaqtCandidate[],
    dateKey: string
  ): Promise<boolean> {
    if (!this.unlocked) return false;
    this.generation += 1;
    this.cancelTimers();
    this.abortPlayback();
    this.activeAudio?.pause();
    const generation = this.generation;
    const results = await Promise.all(candidates.map((candidate) => prepareCandidate(candidate).catch(() => null)));
    const prepared = results.filter((item): item is PreparedWaqtDua<PreparedDua> => Boolean(item));
    const pools = createWaqtDuaPools(prepared);
    const selected = selectWaqtDua(pools, prayer, dateKey);
    if (generation !== this.generation || !selected) return false;
    // A prayer-specific candidate can still fail at the media layer (for example,
    // a reciter clip may be unavailable on a mobile network). For an explicit
    // user test, try the remaining prepared candidates before falling back to Adhan.
    const fallbacks = pools.ordered
      .filter((candidate) => candidate.id !== selected.id)
      .map((candidate) => candidate.value);
    void this.playSequence(selected.value, Date.now() + selected.durationMs + DUA_GAP_MS, generation, fallbacks);
    return true;
  }

  testAdhanOnly(): boolean {
    if (!this.unlocked) return false;
    this.generation += 1;
    this.cancelTimers();
    this.abortPlayback();
    this.activeAudio?.pause();
    const generation = this.generation;
    void this.playSequence(null, Date.now(), generation);
    return true;
  }

  async sync(events: PwaWaqtEvent[], candidates: WaqtCandidate[]): Promise<void> {
    this.cancelTimers();
    const revision = ++this.syncRevision;
    const generation = this.generation;
    if (!this.unlocked || typeof document === 'undefined') return;
    if (document.visibilityState !== 'visible') {
      // Foreground-only promise: stop current playback as soon as the PWA is hidden.
      this.stop();
      return;
    }
    const needsDua = events.some((event) => event.prayer === 'fajr' || event.prayer === 'maghrib');
    const prepared: PreparedWaqtDua<PreparedDua>[] = [];
    if (needsDua) {
      const results = await Promise.all(candidates.map((candidate) => prepareCandidate(candidate).catch(() => null)));
      results.forEach((item) => { if (item) prepared.push(item); });
    }
    if (generation !== this.generation || revision !== this.syncRevision) return;
    const pools = createWaqtDuaPools(prepared);
    const now = Date.now();
    for (const event of events) {
      if (!Number.isFinite(event.waqt) || event.waqt <= now) continue;
      let playAt = event.waqt;
      let dua: PreparedDua | null = null;
      if (event.prayer === 'fajr' || event.prayer === 'maghrib') {
        const selected = selectWaqtDua(pools, event.prayer, event.dateKey);
        dua = selected?.value ?? null;
        if (dua) playAt = event.waqt - selected!.durationMs - DUA_GAP_MS;
      }
      if (playAt <= now) {
        dua = null;
        playAt = event.waqt;
      }
      const delay = playAt - now;
      const timer = window.setTimeout(() => {
        this.timers.delete(event.id);
        if (generation !== this.generation || document.visibilityState !== 'visible') return;
        void this.playSequence(dua, event.waqt, generation);
      }, delay);
      this.timers.set(event.id, timer);
    }
  }

  stop(): void {
    this.generation += 1;
    this.syncRevision += 1;
    this.cancelTimers();
    this.abortPlayback();
    this.activeAudio?.pause();
  }

  private cancelTimers(): void {
    this.timers.forEach((timer) => window.clearTimeout(timer));
    this.timers.clear();
  }

  private async playSequence(
    dua: PreparedDua | null,
    waqt: number,
    generation: number,
    fallbackDuas: PreparedDua[] = []
  ): Promise<void> {
    if (generation !== this.generation || document.visibilityState !== 'visible') return;
    this.abortPlayback();
    const controller = new AbortController();
    const signal = controller.signal;
    this.playbackAbortController = controller;
    try {
      if (dua) {
        const attempts = [dua, ...fallbackDuas];
        let duaPlayed = false;
        for (const candidate of attempts) {
          try {
            for (const clip of candidate.segments) {
              if (generation !== this.generation || signal.aborted) return;
              const audio = this.activeAudio ?? new Audio();
              this.activeAudio = audio;
              await playRange(audio, clip, signal);
            }
            duaPlayed = true;
            break;
          } catch {
            if (generation !== this.generation || signal.aborted) return;
            // Try another prepared Dua if this candidate's media failed.
          }
        }
        if (generation !== this.generation || signal.aborted) return;
        if (duaPlayed) await new Promise<void>((resolve) => window.setTimeout(resolve, DUA_GAP_MS));
      } else {
        const wait = waqt - Date.now();
        if (wait > 0) await new Promise<void>((resolve) => window.setTimeout(resolve, wait));
      }
      if (generation !== this.generation || signal.aborted || document.visibilityState !== 'visible') return;
      const adhan = this.activeAudio ?? new Audio();
      this.activeAudio = adhan;
      adhan.src = ADHAN_URL;
      adhan.loop = false;
      try {
        await adhan.play();
        if (signal.aborted || generation !== this.generation) return;
        await new Promise<void>((resolve) => {
          const cleanup = () => {
            adhan.removeEventListener('ended', onFinished);
            adhan.removeEventListener('error', onFinished);
            signal.removeEventListener('abort', onAbort);
          };
          const onFinished = () => {
            cleanup();
            resolve();
          };
          const onAbort = () => {
            cleanup();
            adhan.pause();
            resolve();
          };
          adhan.addEventListener('ended', onFinished, { once: true });
          adhan.addEventListener('error', onFinished, { once: true });
          signal.addEventListener('abort', onAbort, { once: true });
          if (signal.aborted) onAbort();
        });
      } catch {
        // Browser autoplay or media errors are surfaced by the browser; never loop the clip.
      }
    } finally {
      if (this.playbackAbortController === controller) this.playbackAbortController = null;
    }
  }
}

export const pwaWaqtAudioScheduler = new PwaWaqtAudioScheduler();
export const getPwaWaqtCandidates = (): WaqtCandidate[] =>
  DAILY_AZKAR.map((item) => ({ id: item.id, segments: item.audioVerses }));
