import { describe, expect, test } from 'vitest';
import { HEEL_MAX, SAIL_SLACK, createBoatPose, stepBoatPose } from '../../src/game/boatPose.js';

const DT = 1 / 60;

/** Sails `seconds` at 11 units per second on `heading`, starting from `from`. */
function sail(pose, from, heading, seconds, options = {}) {
  let { x, z } = from;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    x += Math.cos(heading) * 11 * DT;
    z += Math.sin(heading) * 11 * DT;
    stepBoatPose(pose, { x, z, heading, dt: DT, ...options });
  }
  return { x, z };
}

function rest(pose, at, heading, seconds, options = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) stepBoatPose(pose, { ...at, heading, dt: DT, ...options });
}

describe('sails', () => {
  test('hang slack on a still boat', () => {
    const pose = createBoatPose();
    rest(pose, { x: 4, z: -4 }, 0, 1);
    expect(pose.fill).toBeCloseTo(SAIL_SLACK, 5);
  });

  test('fill while the boat sails, and empty again once it stops', () => {
    const pose = createBoatPose();
    rest(pose, { x: 4, z: -4 }, 0, 0.1);
    const at = sail(pose, { x: 4, z: -4 }, 0, 1.5);
    expect(pose.fill).toBeGreaterThan(0.9);
    rest(pose, at, 0, 3);
    expect(pose.fill).toBeLessThan(SAIL_SLACK + 0.05);
  });

  test('do not fill on a teleport', () => {
    const pose = createBoatPose();
    rest(pose, { x: 4, z: -4 }, 0, 0.1);
    stepBoatPose(pose, { x: 40, z: -30, heading: 0, dt: DT });
    expect(pose.fill).toBeLessThan(SAIL_SLACK + 0.05);
  });
});

describe('heel', () => {
  test('is level on a straight course', () => {
    const pose = createBoatPose(0);
    rest(pose, { x: 4, z: -4 }, 0, 0.1);
    sail(pose, { x: 4, z: -4 }, 0, 1.5);
    expect(Math.abs(pose.heel)).toBeLessThan(0.005);
  });

  test('leans one way for a turn to port and the other for a turn to starboard, then levels', () => {
    const port = createBoatPose(0), starboard = createBoatPose(0);
    for (const [pose, turn] of [[port, -1], [starboard, 1]]) {
      rest(pose, { x: 4, z: -4 }, 0, 0.1);
      const at = sail(pose, { x: 4, z: -4 }, 0, 1);
      sail(pose, at, turn * 0.9, 0.15);
    }
    expect(port.heel).toBeLessThan(-0.03);
    expect(starboard.heel).toBeGreaterThan(0.03);
    expect(Math.abs(port.heel)).toBeLessThanOrEqual(HEEL_MAX);

    const at = sail(port, { x: 20, z: -4 }, -0.9, 2);
    expect(Math.abs(port.heel)).toBeLessThan(0.01);
    rest(port, at, -0.9, 1);
    expect(Math.abs(port.heel)).toBeLessThan(0.005);
  });

  test('never exceeds its limit, even when the heading flips', () => {
    const pose = createBoatPose(0);
    rest(pose, { x: 4, z: -4 }, 0, 0.1);
    let at = sail(pose, { x: 4, z: -4 }, 0, 0.5);
    for (const heading of [Math.PI, 0, -Math.PI / 2, Math.PI / 2]) {
      at = sail(pose, at, heading, 0.1);
      expect(Math.abs(pose.heel)).toBeLessThanOrEqual(HEEL_MAX + 1e-9);
    }
  });
});

test('reduced motion holds one still pose: sails set, hull level', () => {
  const pose = createBoatPose(0);
  const still = { ...pose };
  rest(pose, { x: 4, z: -4 }, 0, 0.1, { reducedMotion: true });
  const first = { fill: pose.fill, heel: pose.heel };
  const at = sail(pose, { x: 4, z: -4 }, 0, 1, { reducedMotion: true });
  sail(pose, at, 1.2, 0.3, { reducedMotion: true });
  expect({ fill: pose.fill, heel: pose.heel }).toEqual(first);
  expect(pose.heel).toBe(0);
  expect(pose.fill).toBeGreaterThan(still.fill);
});
