import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrayerAudioPlan } from '../src/utils/prayerAudioPlan';

test('Fajr back-times the measured Dua and keeps Adhan at waqt', () => {
  const waqt = Date.UTC(2026, 11, 22, 5, 30);
  const plan = createPrayerAudioPlan('fajr', waqt, 10_000);
  assert.equal(plan.mode, 'dua-then-adhan');
  if (plan.mode !== 'dua-then-adhan') return;
  assert.equal(plan.duaStartTimeMs, waqt - 10_500);
  assert.equal(plan.adhanStartTimeMs, waqt);
  assert.equal(plan.gapMs, 500);
});

test('Maghrib uses the same measured-duration rule', () => {
  const waqt = Date.UTC(2026, 11, 22, 17, 45);
  const plan = createPrayerAudioPlan('maghrib', waqt, 22_000);
  assert.equal(plan.mode, 'dua-then-adhan');
  if (plan.mode !== 'dua-then-adhan') return;
  assert.equal(plan.duaStartTimeMs, waqt - 22_500);
  assert.equal(plan.adhanStartTimeMs, waqt);
});

test('Dhuhr, Asr and Isha are Adhan-only at the exact target timestamp', () => {
  const waqt = Date.UTC(2026, 11, 22, 12, 0);
  for (const prayer of ['dhuhr', 'asr', 'isha'] as const) {
    const plan = createPrayerAudioPlan(prayer, waqt);
    assert.equal(plan.mode, 'adhan-only');
    assert.equal(plan.prayerId, prayer);
    assert.equal(plan.adhanStartTimeMs, waqt);
  }
});

test('Fajr and Maghrib reject missing or invalid measured durations', () => {
  for (const prayer of ['fajr', 'maghrib'] as const) {
    assert.throws(() => createPrayerAudioPlan(prayer, 1_800_000_000_000), RangeError);
    for (const duration of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(
        () => createPrayerAudioPlan(prayer, 1_800_000_000_000, duration),
        RangeError
      );
    }
  }
});

test('Adhan-only prayers reject an accidental Dua duration', () => {
  for (const prayer of ['dhuhr', 'asr', 'isha'] as const) {
    assert.throws(
      () => createPrayerAudioPlan(prayer, 1_800_000_000_000, 10_000),
      RangeError
    );
  }
});

test('all prayer plans reject an invalid prayer timestamp', () => {
  assert.throws(() => createPrayerAudioPlan('fajr', Number.NaN, 10_000), RangeError);
  assert.throws(() => createPrayerAudioPlan('isha', Number.POSITIVE_INFINITY), RangeError);
});
