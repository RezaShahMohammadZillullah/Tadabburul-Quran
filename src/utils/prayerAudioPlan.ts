import {
  createWaqtAudioPlan,
  DEFAULT_DUA_TO_ADHAN_GAP_MS,
  WaqtAudioPlan,
} from './prayerAudioSchedule';

export type FardPrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface AdhanOnlyPlan {
  prayerId: 'dhuhr' | 'asr' | 'isha';
  mode: 'adhan-only';
  prayerTimeMs: number;
  adhanStartTimeMs: number;
}

export interface DuaThenAdhanPlan extends WaqtAudioPlan {
  prayerId: 'fajr' | 'maghrib';
  mode: 'dua-then-adhan';
}

export type PrayerAudioPlan = AdhanOnlyPlan | DuaThenAdhanPlan;

/**
 * Creates the agreed audio sequence for one fard prayer.
 *
 * Fajr and Maghrib require a measured, playable Dua duration; the helper
 * deliberately refuses estimates. Dhuhr, Asr and Isha are Adhan-only.
 * Browser/PWA callers must not use this plan as a background scheduler:
 * execution at the target instant belongs to the native Android layer.
 */
export function createPrayerAudioPlan(
  prayerId: FardPrayerId,
  prayerTimeMs: number,
  measuredDuaDurationMs?: number
): PrayerAudioPlan {
  if (!Number.isFinite(prayerTimeMs)) {
    throw new RangeError('Prayer waqt must be a finite timestamp.');
  }

  if (prayerId === 'fajr' || prayerId === 'maghrib') {
    if (
      measuredDuaDurationMs === undefined ||
      !Number.isFinite(measuredDuaDurationMs) ||
      measuredDuaDurationMs <= 0
    ) {
      throw new RangeError(
        'Fajr and Maghrib require a measured positive Dua audio duration.'
      );
    }

    return {
      prayerId,
      mode: 'dua-then-adhan',
      ...createWaqtAudioPlan(
        prayerTimeMs,
        measuredDuaDurationMs,
        DEFAULT_DUA_TO_ADHAN_GAP_MS
      ),
    };
  }

  if (measuredDuaDurationMs !== undefined) {
    throw new RangeError(`${prayerId} must not include a Dua before Adhan.`);
  }

  const target = Math.round(prayerTimeMs);
  return {
    prayerId,
    mode: 'adhan-only',
    prayerTimeMs: target,
    adhanStartTimeMs: target,
  };
}
