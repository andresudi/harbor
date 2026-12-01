import { test, expect } from 'vitest';
import { createTierWatch, nextTier, WARMUP_FRAMES, SAMPLE_FRAMES } from '../../src/game/quality.js';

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

// At 60 Hz a frame that misses its slot shows as about 33 ms: one in four is a visible judder.
const mixed = (slowEvery, slowMs = 33.4, fastMs = 16.7) =>
  Array.from({ length: WARMUP_FRAMES + SAMPLE_FRAMES }, (_, i) => (i % slowEvery === slowEvery - 1 ? slowMs : fastMs));

test('a device that misses 50 fps on a quarter of its frames drops to low', () => {
  expect(nextTier('high', mixed(4))).toBe('low');
});
test('a few slow frames do not drop it', () => {
  expect(nextTier('high', mixed(10))).toBe('high');
});
test('a steady 120 Hz screen stays high', () => {
  expect(nextTier('high', frames(8.3))).toBe('high');
});

// Every frame on time, with the browser's timing jitter of a tenth of a millisecond.
const onTime = (hz) => Array.from({ length: WARMUP_FRAMES + SAMPLE_FRAMES }, (_, i) => 1000 / hz + (i % 2 ? 0.1 : -0.1));
test('a 50 Hz or 48 Hz display that keeps up stays high', () => {
  expect(nextTier('high', onTime(50))).toBe('high');
  expect(nextTier('high', onTime(48))).toBe('high');
});

// Feeds frames to a watch; returns the index of the frame it drops on, or -1.
const dropsAt = (watch, times) => times.findIndex((ms) => watch.add(ms));

test('the watch drops a device that slows down after a long, smooth sail', () => {
  const watch = createTierWatch();
  expect(dropsAt(watch, Array(3000).fill(16.7))).toBe(-1);
  // A whole minute of good frames must not dilute a slowdown: one window of slow frames decides.
  const at = dropsAt(watch, Array(SAMPLE_FRAMES).fill(33.4));
  expect(at).toBeGreaterThanOrEqual(0);
});

test('the watch still decides when long hitches keep coming', () => {
  const watch = createTierWatch();
  // A 25 fps device that also stalls for 300 ms every 80 frames.
  const times = Array.from({ length: 400 }, (_, i) => (i % 80 === 79 ? 300 : 40));
  expect(dropsAt(watch, times)).toBeGreaterThanOrEqual(0);
});

test('resetting the watch starts the warm-up again', () => {
  const watch = createTierWatch();
  const slow = (n) => Array(n).fill(45);
  expect(dropsAt(watch, slow(WARMUP_FRAMES + SAMPLE_FRAMES - 30))).toBe(-1);
  watch.reset();
  // Without the reset these frames would complete the window and drop it.
  expect(dropsAt(watch, slow(30))).toBe(-1);
  expect(dropsAt(watch, slow(WARMUP_FRAMES + SAMPLE_FRAMES))).toBeGreaterThanOrEqual(0);
});
