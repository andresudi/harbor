import { test, expect } from 'vitest';
import { BOAT_START, DOCK, isWater, inDockRange } from '../../src/game/harbor.js';

test('the boat starts on water, outside dock range', () => {
  expect(isWater(BOAT_START.x, BOAT_START.z)).toBe(true);
  expect(inDockRange(BOAT_START.x, BOAT_START.z)).toBe(false);
});

test('land, pier and the area past the buoys are not water', () => {
  for (const [x, z] of [[6, -4], [6, 8], [-22, -22], [0, 30], [-32, 0], [0, -42], [35, -30]])
    expect(isWater(x, z), `${x},${z}`).toBe(false);
});

test('the harbor mouth is open', () => {
  for (const [x, z] of [[-3, -12], [0, -22], [0, -36]]) expect(isWater(x, z), `${x},${z}`).toBe(true);
});

test('the boat can circle the workshop and reach both sides of the pier', () => {
  for (const [x, z] of [[6, -14], [-4, -4], [16, -4], [2, 8], [10, 8], [6, 15]])
    expect(isWater(x, z), `${x},${z}`).toBe(true);
});

test('the dock is reachable and in range of itself', () => {
  expect(isWater(DOCK.x, DOCK.z)).toBe(true);
  expect(inDockRange(DOCK.x, DOCK.z)).toBe(true);
  expect(inDockRange(DOCK.x + DOCK.radius + 0.1, DOCK.z)).toBe(false);
});

test('the boat radius keeps the hull off the shore', () => {
  // (14.5, -4) is 8.5 from the islet centre: clear of the 7 radius, inside 7 + BOAT_RADIUS
  expect(isWater(14.5, -4, 0)).toBe(true);
  expect(isWater(14.5, -4)).toBe(false);
});
