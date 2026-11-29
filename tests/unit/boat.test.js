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

test('pushed straight at a slanted shore, the boat slides along it', async () => {
  const island = await import('../../src/game/island.js');
  // Heading north into the coast edge that runs from (30,-25) to (24,-18).
  const b = { x: 28, z: -17, heading: 0 };
  stepBoat(b, [0, -1], 1.5, island.isWater);
  expect(island.isWater(b.x, b.z)).toBe(true);
  expect(b.x).toBeGreaterThan(29);
});

test('steering into the sea limit slides along it', async () => {
  const island = await import('../../src/game/island.js');
  // North-east corner of the sailable circle, pushed further north-east.
  const angle = -Math.PI / 4, r = island.SEA.radius - 2.5;
  const b = { x: island.SEA.x + r * Math.cos(angle), z: island.SEA.z + r * Math.sin(angle), heading: 0 };
  const start = { ...b };
  stepBoat(b, [0, -1], 1, island.isWater);
  expect(Math.hypot(b.x - start.x, b.z - start.z)).toBeGreaterThan(3);
});
