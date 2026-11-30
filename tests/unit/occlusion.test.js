import { test, expect } from 'vitest';
import { createHeightGrid, raise, sightlineBlockers } from '../../src/game/occlusion.js';

// A 20×20 grid of 1-unit cells around the origin, with one tall cell owned by chunk 7.
function grid() {
  const g = createHeightGrid({ minX: -10, minZ: -10, cols: 20, rows: 20, cell: 1 });
  raise(g, 0.5, 0.5, 10, 7);
  return g;
}
const eye = { x: 0.5, y: 12, z: 8 };

test('a tall cell on the sightline blocks it', () => {
  expect(sightlineBlockers(grid(), eye, [{ x: 0.5, y: 1, z: -8 }])).toEqual([7]);
});
test('a tall cell beside the sightline does not', () => {
  expect(sightlineBlockers(grid(), { x: -5, y: 12, z: 8 }, [{ x: -5, y: 1, z: -8 }])).toEqual([]);
});
test('a sightline passing above the cell is clear', () => {
  expect(sightlineBlockers(grid(), { x: 0.5, y: 30, z: 8 }, [{ x: 0.5, y: 25, z: -8 }])).toEqual([]);
});
test('a cell beyond the target does not count', () => {
  expect(sightlineBlockers(grid(), eye, [{ x: 0.5, y: 1, z: 3 }])).toEqual([]);
});
test('the tallest thing in a cell owns it', () => {
  const g = grid();
  raise(g, 0.5, 0.5, 4, 9);
  expect(sightlineBlockers(g, eye, [{ x: 0.5, y: 1, z: -8 }])).toEqual([7]);
});
test('every blocker is reported once, whichever target it hides', () => {
  const g = grid();
  raise(g, 0.5, -3.5, 8, 2);
  const blockers = sightlineBlockers(g, eye, [{ x: 0.5, y: 1, z: -8 }, { x: 0.5, y: 2.2, z: -8 }]);
  expect(blockers.sort()).toEqual([2, 7]);
});
