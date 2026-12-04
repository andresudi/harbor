import { test, expect } from 'vitest';
import { shoreDistanceField } from '../../src/game/shore.js';

const square = [[-5, -5], [5, -5], [5, 5], [-5, 5]];
const field = shoreDistanceField({ polygons: [square], minX: -20, minZ: -20, size: 40, cells: 80, maxDistance: 8 });
const at = (x, z) => field[Math.floor((z + 20) / 0.5) * 80 + Math.floor((x + 20) / 0.5)];

test('land reads zero', () => { expect(at(0, 0)).toBe(0); });
test('three units off a straight shore reads about three', () => { expect(at(8, 0)).toBeCloseTo(3, 0); });
test('open water is clamped to the maximum', () => { expect(at(19, 19)).toBe(8); });

test('a narrow shoal reaches the same deep-water value closer to land', () => {
  const narrow = shoreDistanceField({
    polygons: [square], minX: -20, minZ: -20, size: 40, cells: 80, maxDistance: 8,
    rangeByPolygon: new Map([[square, 3]]),
  });
  expect(narrow[40 * 80 + 52]).toBeCloseTo(8 * 1.25 / 3);
  expect(narrow[40 * 80 + 56]).toBe(8);
});
