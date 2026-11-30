import { test, expect } from 'vitest';
import { nextTier, WARMUP_FRAMES, SAMPLE_FRAMES } from '../../src/game/quality.js';

const frames = (ms, n = WARMUP_FRAMES + SAMPLE_FRAMES) => Array(n).fill(ms);
test('a slow device drops to low', () => { expect(nextTier('high', frames(45))).toBe('low'); });
test('a fast device stays high', () => { expect(nextTier('high', frames(16))).toBe('high'); });
test('too few samples decide nothing', () => { expect(nextTier('high', frames(45, 60))).toBe('high'); });
test('low never climbs back', () => { expect(nextTier('low', frames(8))).toBe('low'); });
test('a forced tier wins', () => {
  expect(nextTier('high', frames(45), 'high')).toBe('high');
  expect(nextTier('high', frames(8), 'low')).toBe('low');
});
test('a background-tab spike does not count as slow', () => {
  const samples = frames(16);
  samples.splice(WARMUP_FRAMES + 10, 0, 4000, 3000);
  expect(nextTier('high', samples)).toBe('high');
});

test('spikes leave the window short until enough usable frames arrive', () => {
  const samples = frames(45);
  samples[samples.length - 1] = 251;
  expect(nextTier('high', samples)).toBe('high');
  expect(nextTier('high', [...samples, 45])).toBe('low');
});
