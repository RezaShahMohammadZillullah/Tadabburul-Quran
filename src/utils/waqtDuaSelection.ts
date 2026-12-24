/**
 * Deterministic Waqt Dua assignment shared by native and browser foreground
 * playback. Candidates must already have measured, playable clip durations.
 * Keep the ordering and day-index rule in sync with NativePrayerScheduler.kt.
 */
export interface PreparedWaqtDua<T> {
  id: number;
  durationMs: number;
  value: T;
}

export interface WaqtDuaPools<T> {
  ordered: PreparedWaqtDua<T>[];
  fajr: PreparedWaqtDua<T>[];
  maghrib: PreparedWaqtDua<T>[];
}

export function createWaqtDuaPools<T>(
  candidates: readonly PreparedWaqtDua<T>[]
): WaqtDuaPools<T> {
  const ordered = candidates
    .filter((item) =>
      Number.isInteger(item.id) &&
      item.id > 0 &&
      Number.isFinite(item.durationMs) &&
      item.durationMs > 0
    )
    .map((item) => ({ ...item, durationMs: Math.round(item.durationMs) }))
    .sort((a, b) => a.durationMs - b.durationMs || a.id - b.id);

  return {
    ordered,
    fajr: ordered.filter((_, index) => index % 2 === 0),
    maghrib: ordered.filter((_, index) => index % 2 === 1),
  };
}

function getDayOfYear(dateKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) throw new RangeError('Waqt Dua dateKey must use YYYY-MM-DD.');
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) throw new RangeError('Waqt Dua dateKey is not a valid calendar date.');
  const start = Date.UTC(year, 0, 1);
  return Math.floor((date.getTime() - start) / 86_400_000) + 1;
}

/** Mirrors NativePrayerScheduler.duaForWaqt: stable per local calendar day. */
export function selectWaqtDua<T>(
  pools: WaqtDuaPools<T>,
  prayer: 'fajr' | 'maghrib',
  dateKey: string
): PreparedWaqtDua<T> | null {
  const dayOfYear = getDayOfYear(dateKey);
  const pool = (prayer === 'fajr' ? pools.fajr : pools.maghrib);
  const fallback = pool.length ? pool : pools.ordered;
  if (!fallback.length) return null;
  const index = (dayOfYear - 1) % fallback.length;
  return fallback[index] ?? null;
}
