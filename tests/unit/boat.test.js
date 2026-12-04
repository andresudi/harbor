import { test, expect } from 'vitest';
import { stepBoat, BOAT_SPEED } from '../../src/game/boat.js';
import { BOAT_START, SEA, isWater } from '../../src/game/island.js';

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

test('slides along an axis-aligned pier instead of sticking', () => {
  // South side of ampera-pier (z = -21.5 + pad 1.6 = -19.9), pushed north-west.
  const b = { x: 11.5, z: -19.5, heading: 0 };
  stepBoat(b, [-0.7071, -0.7071], 0.8, isWater);
  expect(b.x).toBeLessThan(9);
  expect(isWater(b.x, b.z)).toBe(true);
});

test('a long frame never tunnels through the sea stack', () => {
  const b = { x: 40, z: -42, heading: 0 };
  // 2.6 s is 28.6 units east: as one jump it would skip right across the sea stack (x = 43..51).
  stepBoat(b, [1, 0], 2.6, isWater);
  expect(isWater(b.x, b.z)).toBe(true);
  expect(b.x).toBeLessThan(43);
});

test('pushed straight at a slanted shore, the boat slides along it', () => {
  // Heading north into the coast edge that runs from (30,-25) to (24,-18).
  const b = { x: 28, z: -17, heading: 0 };
  stepBoat(b, [0, -1], 1.5, isWater);
  expect(isWater(b.x, b.z)).toBe(true);
  expect(b.x).toBeGreaterThan(29);
});

test('steering into the sea limit slides along it', () => {
  // North-east corner of the sailing boundary, pushed north.
  const angle = -Math.PI / 4, r = SEA.radius - 2.5;
  const b = { x: SEA.x + (SEA.eastRadius - 2.5) * Math.cos(angle), z: SEA.z + r * Math.sin(angle), heading: 0 };
  const start = { ...b };
  stepBoat(b, [0, -1], 1, isWater);
  expect(Math.hypot(b.x - start.x, b.z - start.z)).toBeGreaterThan(3);
});
