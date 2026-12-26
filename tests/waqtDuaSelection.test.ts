import test from 'node:test';
import assert from 'node:assert/strict';
import { createWaqtDuaPools, selectWaqtDua } from '../src/utils/waqtDuaSelection';

test('sorts measured candidates by duration, then id, and alternates prayer pools', () => {
  const pools = createWaqtDuaPools([
    { id: 9, durationMs: 30_000, value: 'long' },
    { id: 3, durationMs: 10_000, value: 'short-b' },
    { id: 2, durationMs: 10_000, value: 'short-a' },
    { id: 4, durationMs: 20_000, value: 'medium' },
    { id: 5, durationMs: 0, value: 'invalid' },
  ]);
  assert.deepEqual(pools.ordered.map((x) => x.id), [2, 3, 4, 9]);
  assert.deepEqual(pools.fajr.map((x) => x.id), [2, 4]);
  assert.deepEqual(pools.maghrib.map((x) => x.id), [3, 9]);
});

test('selects a stable, separate Fajr and Maghrib Dua for a local day', () => {
  const pools = createWaqtDuaPools([
    { id: 1, durationMs: 10_000, value: 'a' },
    { id: 2, durationMs: 20_000, value: 'b' },
    { id: 3, durationMs: 30_000, value: 'c' },
    { id: 4, durationMs: 40_000, value: 'd' },
  ]);
  assert.equal(selectWaqtDua(pools, 'fajr', '2026-12-25')?.id, 1);
  assert.equal(selectWaqtDua(pools, 'maghrib', '2026-12-25')?.id, 2);
  assert.equal(selectWaqtDua(pools, 'fajr', '2026-12-25')?.id, 1);
  assert.equal(selectWaqtDua(pools, 'fajr', '2026-12-26')?.id, 3);
});

test('falls back to the full ordered list when a prayer-specific pool is empty', () => {
  const pools = createWaqtDuaPools([{ id: 7, durationMs: 1_000, value: 'only' }]);
  assert.equal(selectWaqtDua(pools, 'maghrib', '2026-01-01')?.id, 7);
});

test('rejects invalid local date keys and ignores unmeasured candidates', () => {
  const pools = createWaqtDuaPools([
    { id: 1, durationMs: Number.NaN, value: 'bad' },
    { id: 2, durationMs: -1, value: 'bad' },
  ]);
  assert.equal(selectWaqtDua(pools, 'fajr', '2026-01-01'), null);
  assert.throws(() => selectWaqtDua(pools, 'fajr', '2026-02-30'), RangeError);
  assert.throws(() => selectWaqtDua(pools, 'fajr', '25-12-2026'), RangeError);
});
