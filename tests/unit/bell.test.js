import { test, expect } from 'vitest';
import {
  BELL_GREET_RANGE, BELL_GREET_COOLDOWN, createBellState, ringBell, bellPose,
} from '../../src/game/bell.js';

test('ringing far from the fisherman rings the bell without triggering a greeting', () => {
  const s0 = createBellState();
  const res = ringBell(s0, { clock: 5, boat: { x: 4, z: -4 }, fisherman: { x: -46, z: -17 } });
  expect(res.rung).toBe(true);
  expect(res.greeted).toBe(false);
  expect(res.state).toMatchObject({ rings: 1, greetings: 0 });
  expect(bellPose(res.state, 5.1, false).ringing).toBe(true);
});

test('ringing within greeting range triggers a fisherman greeting and blocks rapid repeats', () => {
  const boat = { x: -42, z: -16 };
  const fisherman = { x: -46, z: -18 };
  expect(Math.hypot(fisherman.x - boat.x, fisherman.z - boat.z)).toBeLessThanOrEqual(BELL_GREET_RANGE);

  const first = ringBell(createBellState(), { clock: 10, boat, fisherman });
  expect(first).toMatchObject({ rung: true, greeted: true });
  expect(first.state).toMatchObject({ rings: 1, greetings: 1 });

  // Repeat press while greeting is active is ignored.
  const spam = ringBell(first.state, { clock: 10.5, boat, fisherman });
  expect(spam).toMatchObject({ rung: false, greeted: false });
  expect(spam.state).toBe(first.state);

  // After cooldown ends, ringing works again.
  const again = ringBell(first.state, { clock: 10 + BELL_GREET_COOLDOWN + 0.1, boat, fisherman });
  expect(again).toMatchObject({ rung: true, greeted: true });
  expect(again.state).toMatchObject({ rings: 2, greetings: 2 });
});

test('reduced motion holds a static tilted bell pose while ringing instead of swinging', () => {
  const { state } = ringBell(createBellState(), {
    clock: 2, boat: { x: 0, z: 0 }, fisherman: { x: 4, z: 0 },
  });
  const a = bellPose(state, 2.05, true);
  const b = bellPose(state, 2.25, true);
  expect(a.ringing).toBe(true);
  expect(a.angle).toBe(b.angle);
  expect(a.angle).toBeGreaterThan(0);
  expect(bellPose(state, 2 + BELL_GREET_COOLDOWN + 0.2, true)).toMatchObject({ angle: 0, ringing: false });
});
