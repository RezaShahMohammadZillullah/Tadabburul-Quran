import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWaqtAudioPlan,
  DEFAULT_DUA_TO_ADHAN_GAP_MS,
} from '../src/utils/prayerAudioSchedule';

test('back-times a 10-second Dua by 10.5 seconds', () => {
  const waqt = Date.UTC(2026, 11, 22, 12, 0, 0);
  const plan = createWaqtAudioPlan(waqt, 10_000);
  assert.equal(plan.duaStartTimeMs, waqt - 10_500);
  assert.equal(plan.adhanStartTimeMs, waqt);
  assert.equal(plan.gapMs, 500);
});

test('back-times a 22-second Dua by 22.5 seconds', () => {
  const waqt = Date.UTC(2026, 11, 22, 12, 0, 0);
  const plan = createWaqtAudioPlan(waqt, 22_000);
  assert.equal(plan.duaStartTimeMs, waqt - 22_500);
  assert.equal(plan.adhanStartTimeMs, waqt);
});

test('uses the actual measured duration, including fractional seconds', () => {
  const waqt = 1_800_000_000_000;
  const plan = createWaqtAudioPlan(waqt, 12_345.6);
  assert.equal(plan.duaDurationMs, 12_346);
  assert.equal(plan.duaStartTimeMs, waqt - 12_846);
  assert.equal(plan.adhanStartTimeMs, waqt);
  assert.equal(DEFAULT_DUA_TO_ADHAN_GAP_MS, 500);
});

test('rejects missing, zero, negative, or non-finite audio durations', () => {
  const waqt = 1_800_000_000_000;
  for (const duration of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => createWaqtAudioPlan(waqt, duration), RangeError);
  }
});

test('rejects invalid pause durations', () => {
  const waqt = 1_800_000_000_000;
  for (const gap of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => createWaqtAudioPlan(waqt, 10_000, gap), RangeError);
  }
});
