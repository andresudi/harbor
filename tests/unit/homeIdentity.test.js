import { describe, expect, test } from 'vitest';
import { BOAT_START } from '../../src/game/island.js';
import { HOME_IDENTITY, stepHomeIdentity } from '../../src/game/homeIdentity.js';

describe('home identity visibility', () => {
  test('stays visible at start and fades out past fadeOut units', () => {
    expect(stepHomeIdentity(true, BOAT_START)).toBe(true);
    expect(stepHomeIdentity(true, { x: BOAT_START.x, z: BOAT_START.z + HOME_IDENTITY.fadeOut - 0.1 })).toBe(true);
    expect(stepHomeIdentity(true, { x: BOAT_START.x, z: BOAT_START.z + HOME_IDENTITY.fadeOut + 0.1 })).toBe(false);
    expect(stepHomeIdentity(true, { x: BOAT_START.x + HOME_IDENTITY.fadeOut + 1, z: BOAT_START.z })).toBe(false);
  });

  test('holds its state inside the hysteresis band and returns inside fadeIn', () => {
    const mid = { x: BOAT_START.x, z: BOAT_START.z + (HOME_IDENTITY.fadeIn + HOME_IDENTITY.fadeOut) / 2 };
    expect(stepHomeIdentity(true, mid)).toBe(true);
    expect(stepHomeIdentity(false, mid)).toBe(false);
    expect(stepHomeIdentity(false, { x: BOAT_START.x, z: BOAT_START.z + HOME_IDENTITY.fadeIn - 0.1 })).toBe(true);
  });

  test('defaults to visible when no boat position is supplied', () => {
    expect(stepHomeIdentity(false, null)).toBe(true);
    expect(stepHomeIdentity(true, undefined)).toBe(true);
  });
});
