import { test, expect } from 'vitest';
import { createSteering } from '../../src/game/input.js';

test('a drag shorter than 3 px does not steer', () => {
  const s = createSteering();
  s.pointerDown(1, 100, 100);
  s.pointerMove(1, 102, 100);
  expect(s.vector()).toEqual([0, 0]);
});

test('a 15 px drag is half speed, 30 px and beyond is full speed', () => {
  const s = createSteering();
  s.pointerDown(1, 100, 100);
  s.pointerMove(1, 115, 100);
  expect(s.vector()).toEqual([0.5, 0]);
  s.pointerMove(1, 100, 400);
  expect(s.vector()).toEqual([0, 1]);
});

test('diagonal keys have length 1', () => {
  const s = createSteering();
  s.keyDown('KeyD');
  s.keyDown('ArrowDown');
  const [x, z] = s.vector();
  expect(Math.hypot(x, z)).toBeCloseTo(1);
  expect(x).toBeCloseTo(z);
});

test('keyDown reports whether it handled the key', () => {
  const s = createSteering();
  expect(s.keyDown('KeyW')).toBe(true);
  expect(s.keyDown('KeyQ')).toBe(false);
});

test('a second finger is ignored and lifting it does not stop the boat', () => {
  const s = createSteering();
  s.pointerDown(1, 0, 0);
  s.pointerMove(1, 40, 0);
  s.pointerDown(2, 0, 0);
  s.pointerMove(2, 0, 90);
  s.pointerUp(2);
  expect(s.vector()).toEqual([1, 0]);
});

test('release clears drag and keys', () => {
  const s = createSteering();
  s.keyDown('KeyA');
  s.pointerDown(1, 0, 0);
  s.pointerMove(1, 40, 0);
  s.release();
  expect(s.vector()).toEqual([0, 0]);
  expect(s.origin()).toBe(null);
});
