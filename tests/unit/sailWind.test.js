import { describe, expect, test } from 'vitest';
import { SAIL_SET, SAIL_SLACK } from '../../src/game/boatPose.js';
import { SWING_MAX, sailDepth, sailSwing } from '../../src/game/sailWind.js';

// u runs across the sail from -1 to 1; v runs down it from the yard (0) to the foot (1).
const CLOCKS = Array.from({ length: 160 }, (_, i) => i * 0.05); // eight seconds
const over = (fn) => {
  const values = CLOCKS.map(fn);
  return { min: Math.min(...values), max: Math.max(...values), range: Math.max(...values) - Math.min(...values) };
};

describe('the square sail in the wind', () => {
  test('is held along the yard and at its two lower corners', () => {
    for (const clock of [0, 1.3, 4.7]) {
      for (const u of [-1, -0.4, 0, 0.6, 1]) expect(sailDepth(u, 0, { clock, fill: 1 })).toBe(0);
      for (const u of [-1, 1]) expect(Math.abs(sailDepth(u, 1, { clock, fill: 1 }))).toBeLessThan(1e-9);
    }
  });

  test('always bellies forward, still or sailing', () => {
    for (const fill of [SAIL_SLACK, 1]) {
      expect(over((clock) => sailDepth(0, 0.55, { clock, fill })).min).toBeGreaterThan(0.02);
    }
  });

  test('breathes with the gusts even while the boat is still', () => {
    expect(over((clock) => sailDepth(0, 0.55, { clock, fill: SAIL_SLACK })).range).toBeGreaterThan(0.08);
  });

  test('carries more wind under way than at rest', () => {
    const still = over((clock) => sailDepth(0, 0.55, { clock, fill: SAIL_SLACK }));
    const sailing = over((clock) => sailDepth(0, 0.55, { clock, fill: 1 }));
    expect(sailing.min).toBeGreaterThan(still.max);
  });

  test('ripples along its free foot, more so under way, and hardly at all near the yard', () => {
    // Two points at the same height move together with the gust; the ripple is what sets them apart.
    const ripple = (v, fill) => over((clock) =>
      sailDepth(0.5, v, { clock, fill }) - sailDepth(-0.5, v, { clock, fill })).range;
    expect(ripple(1, 1)).toBeGreaterThan(0.05);
    expect(ripple(1, 1)).toBeGreaterThan(ripple(1, SAIL_SLACK) * 1.3);
    expect(ripple(0.15, 1)).toBeLessThan(ripple(1, 1) * 0.2);
  });

  test('swings a little about the mast, within its limit', () => {
    const swing = over((clock) => sailSwing({ clock, fill: 1 }));
    expect(swing.range).toBeGreaterThan(SWING_MAX * 0.5);
    expect(Math.max(Math.abs(swing.min), Math.abs(swing.max))).toBeLessThanOrEqual(SWING_MAX);
  });

  test('holds one still shape under reduced motion', () => {
    const options = { fill: SAIL_SET, reducedMotion: true };
    expect(over((clock) => sailDepth(0.3, 0.8, { clock, ...options })).range).toBe(0);
    expect(over((clock) => sailSwing({ clock, ...options })).range).toBe(0);
    expect(sailSwing({ clock: 2, ...options })).toBe(0);
    expect(sailDepth(0, 0.55, { clock: 2, ...options })).toBeGreaterThan(0.1);
  });
});
