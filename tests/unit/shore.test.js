import { test, expect } from 'vitest';
import { distanceToPolygon, insidePolygon } from '../../src/game/geometry2d.js';
import { COAST, EASTERN_SKERRIES } from '../../src/game/island.js';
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

test('matches brute-force polygon distance on concave harbor coastlines', () => {
  const polygons = [COAST, ...EASTERN_SKERRIES.map(s => s.polygon)];
  const rangeByPolygon = new Map(EASTERN_SKERRIES.map(s => [s.polygon, s.shoreReach]));
  const cfg = { polygons, minX: -70, minZ: -90, size: 200, cells: 64, maxDistance: 14, rangeByPolygon };
  const fast = shoreDistanceField(cfg);
  const step = cfg.size / cfg.cells;
  for (let row = 0; row < cfg.cells; row++) {
    const z = cfg.minZ + (row + 0.5) * step;
    for (let col = 0; col < cfg.cells; col++) {
      const point = [cfg.minX + (col + 0.5) * step, z];
      let ref = cfg.maxDistance;
      for (const poly of polygons) {
        const range = rangeByPolygon.get(poly) ?? cfg.maxDistance;
        const scale = cfg.maxDistance / range;
        ref = insidePolygon(poly, point) ? 0 : Math.min(ref, distanceToPolygon(poly, point) * scale);
      }
      expect(fast[row * cfg.cells + col]).toBeCloseTo(ref, 4);
    }
  }
});
