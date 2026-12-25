/**
 * Pure timing rules for the Waqt-synchronized Dua + Adhan sequence.
 *
 * The Adhan target is the prayer waqt. The Dua is back-timed using its
 * measured playback duration, with a fixed 500 ms silence before the Adhan.
 */
export const DEFAULT_DUA_TO_ADHAN_GAP_MS = 500;

export interface WaqtAudioPlan {
  prayerTimeMs: number;
  duaDurationMs: number;
  gapMs: number;
  duaStartTimeMs: number;
  adhanStartTimeMs: number;
}

/**
 * Build an absolute playback plan from a measured audio duration.
 * Durations must be finite positive milliseconds; no estimated/fixed
 * Dua duration is accepted by this function.
 */
export function createWaqtAudioPlan(
  prayerTimeMs: number,
  measuredDuaDurationMs: number,
  gapMs = DEFAULT_DUA_TO_ADHAN_GAP_MS
): WaqtAudioPlan {
  if (!Number.isFinite(prayerTimeMs)) {
    throw new RangeError('Prayer waqt must be a finite timestamp.');
  }
  if (!Number.isFinite(measuredDuaDurationMs) || measuredDuaDurationMs <= 0) {
    throw new RangeError('Dua duration must be a measured positive duration in milliseconds.');
  }
  if (!Number.isFinite(gapMs) || gapMs < 0) {
    throw new RangeError('The Dua-to-Adhan gap must be a non-negative duration in milliseconds.');
  }

  const duaDurationMs = Math.round(measuredDuaDurationMs);
  const normalizedGapMs = Math.round(gapMs);
  const adhanStartTimeMs = Math.round(prayerTimeMs);

  return {
    prayerTimeMs: adhanStartTimeMs,
    duaDurationMs,
    gapMs: normalizedGapMs,
    duaStartTimeMs: adhanStartTimeMs - duaDurationMs - normalizedGapMs,
    adhanStartTimeMs,
  };
}
