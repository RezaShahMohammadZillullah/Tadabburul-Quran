/**
 * Selects a Daily Azkar entry for the pre-Adhan audio sequence.
 *
 * The native audio pipeline must still prepare and measure the actual clip
 * before scheduling it; the presence of Quran verse segments is not itself
 * proof that a remote clip is cached or playable offline.
 */
export interface DailyAzkarAudioCandidate {
  id: number;
  audioVerses: ReadonlyArray<{
    ch: number;
    v: number;
    wFrom?: number;
    wTo?: number;
  }>;
}

function isValidWordRange(segment: DailyAzkarAudioCandidate['audioVerses'][number]): boolean {
  const hasFrom = segment.wFrom !== undefined;
  const hasTo = segment.wTo !== undefined;
  if (hasFrom && (!Number.isInteger(segment.wFrom) || segment.wFrom! < 1)) return false;
  if (hasTo && (!Number.isInteger(segment.wTo) || segment.wTo! < 1)) return false;
  if (hasFrom && hasTo && segment.wTo! < segment.wFrom!) return false;
  return true;
}

export function selectRandomDailyAzkar<T extends DailyAzkarAudioCandidate>(
  items: readonly T[],
  lastPlayedId: number | null,
  random: () => number = Math.random
): T | null {
  const candidates = items.filter(
    (item) =>
      Number.isInteger(item.id) &&
      item.id > 0 &&
      Array.isArray(item.audioVerses) &&
      item.audioVerses.length > 0 &&
      item.audioVerses.every(
        (segment) =>
          Number.isInteger(segment.ch) &&
          segment.ch >= 1 &&
          segment.ch <= 114 &&
          Number.isInteger(segment.v) &&
          segment.v >= 1 &&
          isValidWordRange(segment)
      )
  );

  if (candidates.length === 0) return null;

  const withoutPrevious =
    candidates.length > 1
      ? candidates.filter((item) => item.id !== lastPlayedId)
      : candidates;
  const pool = withoutPrevious.length > 0 ? withoutPrevious : candidates;

  const sample = random();
  const normalized = Number.isFinite(sample)
    ? Math.min(Math.max(sample, 0), 0.999999999999)
    : 0;
  return pool[Math.floor(normalized * pool.length)] ?? pool[0];
}
