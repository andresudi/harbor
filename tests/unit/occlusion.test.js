import { test, expect } from 'vitest';
import { occluders } from '../../src/game/occlusion.js';

const eye = { x: 0, y: 30, z: 40 };
const boat = { x: 0, y: 1, z: -80 };
test('a chunk between camera and boat occludes it', () => {
  expect(occluders(eye, boat, [{ id: 'a', center: { x: 0, y: 10, z: -50 }, radius: 14 }])).toEqual(['a']);
});
test('a chunk behind the boat does not', () => {
  expect(occluders(eye, boat, [{ id: 'b', center: { x: 0, y: 0, z: -110 }, radius: 14 }])).toEqual([]);
});
test('a chunk off to the side does not', () => {
  expect(occluders(eye, boat, [{ id: 'c', center: { x: 40, y: 10, z: -50 }, radius: 14 }])).toEqual([]);
});
test('nothing occludes a boat in front of the island', () => {
  expect(occluders(eye, { x: 4, y: 1, z: -4 }, [{ id: 'a', center: { x: 0, y: 10, z: -50 }, radius: 14 }])).toEqual([]);
});
