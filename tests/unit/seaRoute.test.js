import { expect, test } from 'vitest';
import { createSeaRoute } from '../../src/game/seaRoute.js';

const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
const straight = () => createSeaRoute([[0, 0], [10, 0], [20, 0]], { closed: false });
const near = (a, b) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.z).toBeCloseTo(b.z, 6);
  expect(a.heading).toBeCloseTo(b.heading, 6);
};

test('a closed route wraps and an open one clamps at its ends', () => {
  const loop = createSeaRoute(square, { closed: true });
  near(loop.sampleAt(loop.length + 1), loop.sampleAt(1));
  near(loop.sampleAt(-1), loop.sampleAt(loop.length - 1));
  const line = straight();
  expect(line.length).toBeCloseTo(20, 1);
  expect(line.sampleAt(-5)).toMatchObject({ x: 0, z: 0 });
  expect(line.sampleAt(99)).toMatchObject({ x: 20, z: 0 });
  expect(line.sampleAt(10).heading).toBeCloseTo(0, 3);
  // Control point i sits at controlDistance(i) along the route.
  expect(line.controlDistance(1)).toBeCloseTo(10, 1);
  expect(loop.controlDistance(2)).toBeGreaterThan(loop.controlDistance(1));
});

test('onPath looks ahead in the direction of travel and never past an open end', () => {
  const line = straight();
  expect(line.onPath(5, { x: 8, z: 1 }, 9, 3, 1)).toBe(true);
  expect(line.onPath(5, { x: 8, z: 1 }, 9, 3, -1)).toBe(false);
  expect(line.onPath(18, { x: 24, z: 0 }, 9, 3, 1)).toBe(false);
});

test('wayClear checks a stretch in either order', () => {
  const line = straight();
  expect(line.wayClear(12, 4, { x: 8, z: 2 }, 3)).toBe(false);
  expect(line.wayClear(4, 12, { x: 8, z: 5 }, 3)).toBe(true);
  expect(line.wayClear(4, 12, null, 3)).toBe(true);
});

test("giveWay is Nara's hold-and-release rule", () => {
  const line = straight();
  const rule = { yieldRange: 9, release: 12, corridor: 3 };
  const here = line.sampleAt(5);
  // 3.2 off the route beside the 13 mark: outside the corridor, so a sailing boat does not stop...
  expect(line.giveWay({ distance: 5, held: false }, here, { x: 13, z: 3.2 }, rule)).toBe(false);
  // ...but a boat already hove to keeps holding: within release, inside the 1.2x corridor.
  expect(line.giveWay({ distance: 5, held: true }, here, { x: 13, z: 3.2 }, rule)).toBe(true);
  expect(line.giveWay({ distance: 5, held: true }, here, { x: 15, z: 3.3 }, rule)).toBe(true);
  // Straight ahead within range always stops it; no boat never does.
  expect(line.giveWay({ distance: 5, held: false }, here, { x: 11, z: 0 }, rule)).toBe(true);
  expect(line.giveWay({ distance: 5, held: false }, here, null, rule)).toBe(false);
});
