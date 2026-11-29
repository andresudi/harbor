import { test, expect } from 'vitest';
import { stepBoat, BOAT_SPEED } from '../../src/game/boat.js';
import { BOAT_START, isWater } from '../../src/game/harbor.js';

const fresh = () => ({ ...BOAT_START });

test('sails at BOAT_SPEED and faces its direction of travel', () => {
  const b = fresh();
  stepBoat(b, [1, 0], 1, isWater);
  expect(b.x).toBeCloseTo(BOAT_START.x + BOAT_SPEED);
  expect(b.z).toBe(BOAT_START.z);
  expect(b.heading).toBeCloseTo(0);
});

test('zero steering leaves position and heading unchanged', () => {
  const b = fresh();
  stepBoat(b, [0, 0], 1, isWater);
  expect(b).toEqual(BOAT_START);
});

test('slides along the quay instead of sticking', () => {
  const b = { x: 0, z: 26, heading: 0 };
  stepBoat(b, [0.7071, 0.7071], 1, isWater);
  expect(b.x).toBeGreaterThan(5);
  expect(isWater(b.x, b.z)).toBe(true);
});

test('a long frame never tunnels through the workshop islet', () => {
  const b = { x: -12, z: -4, heading: 0 };
  // 2.6 s is 28.6 units: taken as one jump it would land in open water east of the islet.
  stepBoat(b, [1, 0], 2.6, isWater);
  expect(isWater(b.x, b.z)).toBe(true);
  expect(b.x).toBeLessThan(6);
});
