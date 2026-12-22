import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_AZKAR } from '../src/data/dailyAzkar';
import { selectRandomDailyAzkar } from '../src/utils/dailyAzkarAudioSelection';

const items = [
  { id: 1, audioVerses: [{ ch: 9, v: 129 }] },
  { id: 2, audioVerses: [{ ch: 3, v: 173, wFrom: 14 }] },
  { id: 3, audioVerses: [] },
  { id: 4, audioVerses: [{ ch: 115, v: 1 }] },
];

test('all 32 production Daily Azkar entries pass audio segment validation', () => {
  assert.equal(DAILY_AZKAR.length, 32);
  assert.equal(selectRandomDailyAzkar(DAILY_AZKAR, null, () => 0.5) !== null, true);
  for (const item of DAILY_AZKAR) {
    assert.equal(selectRandomDailyAzkar([item], null, () => 0)?.id, item.id);
  }
});

test('selects a valid Daily Azkar audio candidate', () => {
  assert.equal(selectRandomDailyAzkar(items, null, () => 0)?.id, 1);
  assert.equal(selectRandomDailyAzkar(items, null, () => 0.99)?.id, 2);
});

test('avoids the last played item when another candidate exists', () => {
  assert.equal(selectRandomDailyAzkar(items, 1, () => 0)?.id, 2);
});

test('allows the only valid item to repeat when no alternative exists', () => {
  const only = [items[0]];
  assert.equal(selectRandomDailyAzkar(only, 1, () => 0)?.id, 1);
});

test('returns null when no valid Arabic audio segments exist', () => {
  assert.equal(selectRandomDailyAzkar([items[2], items[3]], null), null);
});

test('rejects invalid word positions and reversed word ranges', () => {
  const invalid = [
    { id: 5, audioVerses: [{ ch: 2, v: 1, wFrom: 0 }] },
    { id: 6, audioVerses: [{ ch: 2, v: 1, wTo: -1 }] },
    { id: 7, audioVerses: [{ ch: 2, v: 1, wFrom: 8, wTo: 3 }] },
  ];
  assert.equal(selectRandomDailyAzkar(invalid, null), null);
});

test('clamps out-of-range random values safely', () => {
  assert.equal(selectRandomDailyAzkar(items, null, () => -5)?.id, 1);
  assert.equal(selectRandomDailyAzkar(items, null, () => 4)?.id, 2);
});
