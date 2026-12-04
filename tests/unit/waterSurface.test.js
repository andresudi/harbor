import { describe, expect, test } from 'vitest';
import { BOAT_START, isWater, RING, PLACES } from '../../src/game/island.js';
import {
  MOUND_CEILING, SHOALS, SUBMERGED_MOUNDS, WAKE_MAX_AGE, createWakeTrail, shoalFactorAt,
  stepWakeTrail, wakeHalfWidth, wakeOpacity,
} from '../../src/game/waterSurface.js';

describe('lagoon shoals', () => {
  test('flank a deep channel: the start stays deep, each shoal heart is shallow', () => {
    expect(shoalFactorAt(BOAT_START.x, BOAT_START.z)).toBeLessThan(0.15);
    for (const shoal of SHOALS) expect(shoalFactorAt(shoal.x, shoal.z)).toBeGreaterThan(0.65);
  });

  test('never reach the docks, so dock water keeps its own colour', () => {
    for (const place of Object.values(PLACES)) {
      expect(shoalFactorAt(place.dock.x, place.dock.z), place.dock).toBeLessThan(0.2);
    }
  });

  test('do not change where the boat may sail', () => {
    // isWater is the single source of truth for collisions and autopilot; shoals are paint only.
    for (const [x, z] of RING) expect(isWater(x, z)).toBe(true);
  });

  test('the center-front shoal stays slim so the approach channel south of start stays deep', () => {
    expect(shoalFactorAt(BOAT_START.x, 8)).toBeLessThan(0.15);
    expect(SHOALS[2].rx).toBeLessThanOrEqual(11);
    expect(SHOALS[2].rz).toBeLessThanOrEqual(6);
  });
});

describe('submerged reef mounds', () => {
  test('sit in open water under the shoals and never break the surface', () => {
    expect(SUBMERGED_MOUNDS.length).toBeGreaterThanOrEqual(14);
    expect(SUBMERGED_MOUNDS.length).toBeLessThanOrEqual(18);
    for (const m of SUBMERGED_MOUNDS) {
      expect(isWater(m.x, m.z, 2.0)).toBe(true);
      expect(shoalFactorAt(m.x, m.z)).toBeGreaterThan(0.35);
      expect(m.topY).toBeLessThanOrEqual(MOUND_CEILING);
      expect(m.y + m.ry).toBeCloseTo(m.topY, 6);
    }
  });

  test('clear the deepest dusk wave trough (-0.19) with safe margin', () => {
    for (const m of SUBMERGED_MOUNDS) expect(m.topY).toBeLessThanOrEqual(-0.35);
  });

  test('are deterministic across loads', async () => {
    const again = await import('../../src/game/waterSurface.js?again');
    expect(again.SUBMERGED_MOUNDS).toEqual(SUBMERGED_MOUNDS);
  });
});

describe('wake trail', () => {
  const sail = (trail, from, steps, { dx = 0, dz = -11, dt = 1 / 60, reducedMotion = false } = {}) => {
    let pos = { ...from };
    let result;
    for (let i = 0; i < steps; i++) {
      pos = { x: pos.x + dx * dt, z: pos.z + dz * dt };
      result = stepWakeTrail(trail, { ...pos, heading: Math.atan2(dz, dx), dt, reducedMotion });
    }
    return { pos, result };
  };

  test('emits foam behind a moving hull and none while still', () => {
    const trail = createWakeTrail();
    stepWakeTrail(trail, { x: 4, z: -4, heading: -Math.PI / 2, dt: 1 / 60 });
    const still = sail(trail, { x: 4, z: -4 }, 30, { dz: 0 });
    expect(still.result.points).toHaveLength(0);
    expect(still.result.moving).toBe(false);

    const { pos, result } = sail(trail, { x: 4, z: -4 }, 60);
    expect(result.moving).toBe(true);
    expect(result.points.length).toBeGreaterThan(3);
    const newest = result.points[result.points.length - 1];
    // Heading north (-z): the stern, and so the newest foam, is south of the hull.
    expect(newest.z).toBeGreaterThan(pos.z);
  });

  test('fades out completely once the hull stops', () => {
    const trail = createWakeTrail();
    const { pos } = sail(trail, { x: 4, z: -4 }, 60);
    const settled = sail(trail, pos, Math.ceil(WAKE_MAX_AGE * 60) + 2, { dz: 0 });
    expect(settled.result.points).toHaveLength(0);
    expect(settled.result.idleAlpha).toBeGreaterThan(0);
  });

  test('a teleport resets the trail instead of stretching foam across the island', () => {
    const trail = createWakeTrail();
    const { pos } = sail(trail, { x: 4, z: -4 }, 30);
    const jump = stepWakeTrail(trail, { x: pos.x - 40, z: pos.z - 20, heading: 0, dt: 1 / 60 });
    expect(jump.points).toHaveLength(0);
    expect(jump.moving).toBe(false);
  });

  test('stays empty and quiet under reduced motion', () => {
    const trail = createWakeTrail();
    const { result } = sail(trail, { x: 4, z: -4 }, 60, { reducedMotion: true });
    expect(result.points).toHaveLength(0);
    expect(result.idleAlpha).toBe(0);
  });

  test('arms widen and fade with age', () => {
    expect(wakeHalfWidth(WAKE_MAX_AGE)).toBeGreaterThan(wakeHalfWidth(0.2));
    expect(wakeOpacity(0.3)).toBeGreaterThan(wakeOpacity(2.5));
    expect(wakeOpacity(WAKE_MAX_AGE)).toBe(0);
    expect(wakeOpacity(0.2)).toBeLessThanOrEqual(0.85);
  });
});
