import { describe, expect, test } from 'vitest';
import { Vector3 } from 'three';
import { BOAT_START, PLACES, SEA, WESTERN_ISLETS, isWater } from '../../src/game/island.js';
import { BOTTLE } from '../../src/game/bottle.js';
import { FISHERMAN_WAYPOINTS } from '../../src/game/coastalLife.js';
import { naraLoop } from '../../src/game/nara.js';
import { OCTOPUS, createOctopusState, stepOctopus } from '../../src/game/octopus.js';
import { WHALE_POD } from '../../src/game/whaleFamily.js';
import { shoalFactorAt } from '../../src/game/waterSurface.js';
import { createCameraRig } from '../../src/world/cameraRig.js';
import { camera as view } from '../../src/world/island/kit.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** A boat `d` units south of the octopus. */
const south = (d) => ({ x: OCTOPUS.x, z: OCTOPUS.z + d });

function run(state, seconds, boat, options = {}) {
  let pose = null;
  for (let t = 0; t < seconds - 1e-9; t += 0.05) pose = stepOctopus(state, { dt: 0.05, boat, ...options });
  return pose;
}

describe('where the octopus is', () => {
  test('it sits in open deep water, clear of everything else in the harbor', () => {
    expect(isWater(OCTOPUS.x, OCTOPUS.z, 11)).toBe(true);
    expect(shoalFactorAt(OCTOPUS.x, OCTOPUS.z)).toBeLessThan(0.15);
    expect(SEA.radius - distance(OCTOPUS, SEA)).toBeGreaterThanOrEqual(15);
    // Well outside its dive range from where the visitor sets sail.
    expect(distance(OCTOPUS, BOAT_START)).toBeGreaterThanOrEqual(35);
    // Its tentacles reach 10; Nara's hull is about 5 long.
    for (const p of naraLoop(480)) expect(distance(OCTOPUS, p)).toBeGreaterThanOrEqual(20);
    for (const whale of WHALE_POD) expect(distance(OCTOPUS, whale)).toBeGreaterThanOrEqual(40);
    // Its tentacles reach ~11.5: well apart from the bottle, fisherman, western islets, and docks.
    expect(distance(OCTOPUS, BOTTLE)).toBeGreaterThanOrEqual(30);
    for (const [fx, fz] of FISHERMAN_WAYPOINTS) expect(distance(OCTOPUS, { x: fx, z: fz })).toBeGreaterThanOrEqual(25);
    for (const islet of WESTERN_ISLETS) {
      for (const [wx, wz] of islet.polygon) expect(distance(OCTOPUS, { x: wx, z: wz })).toBeGreaterThanOrEqual(30);
    }
    for (const place of Object.values(PLACES)) expect(distance(OCTOPUS, place.dock)).toBeGreaterThanOrEqual(40);
  });

  test('from the offshore panorama it sits in the north-west open water in front of the basalt rocks', () => {
    const panorama = { x: 4, z: 45 };
    expect(distance(OCTOPUS, panorama)).toBeGreaterThan(OCTOPUS.dive);
    const project = (boat, width, height) => {
      const rig = createCameraRig(width / height, view);
      rig.follow(boat, 0, true);
      rig.camera.updateMatrixWorld();
      const p = new Vector3(OCTOPUS.x, 4, OCTOPUS.z).project(rig.camera);
      return [(p.x + 1) / 2 * width, (1 - p.y) / 2 * height];
    };
    const [ax, ay] = project(panorama, 1288, 677);
    expect(ax).toBeGreaterThan(80);
    expect(ax).toBeLessThan(400);
    expect(ay).toBeGreaterThan(130);
    expect(ay).toBeLessThan(260);
    const [sx, sy] = project(BOAT_START, 1280, 800);
    expect(sx >= 0 && sx <= 1280 && sy >= 0 && sy <= 800).toBe(false);
  });
});

describe('diving and surfacing', () => {
  test('it dives when the boat comes inside the dive range and surfaces past the return range', () => {
    const state = createOctopusState();
    expect(stepOctopus(state, { dt: 0.05, boat: south(OCTOPUS.dive - 0.1) }).phase).toBe('diving');
    expect(run(state, OCTOPUS.diveTime + 0.1, south(OCTOPUS.dive - 0.1))).toMatchObject({ phase: 'under', progress: 1 });
    expect(run(state, 5, south((OCTOPUS.dive + OCTOPUS.surface) / 2)).phase).toBe('under');
    expect(stepOctopus(state, { dt: 0.05, boat: south(OCTOPUS.surface + 0.1) }).phase).toBe('surfacing');
    expect(run(state, OCTOPUS.diveTime + 0.1, south(OCTOPUS.surface + 0.1))).toMatchObject({ phase: 'up', progress: 0 });
  });

  test('between 26 and 36 units it stays as it is', () => {
    const up = createOctopusState();
    for (let t = 0; t < 20; t += 0.05) expect(stepOctopus(up, { dt: 0.05, boat: south((OCTOPUS.dive + OCTOPUS.surface) / 2) }).phase).toBe('up');
    const under = createOctopusState();
    run(under, OCTOPUS.diveTime + 0.5, south(OCTOPUS.dive - 3));
    for (let t = 0; t < 20; t += 0.05) expect(stepOctopus(under, { dt: 0.05, boat: south((OCTOPUS.dive + OCTOPUS.surface) / 2) }).phase).toBe('under');
  });

  test('the tentacles go under before the head, and come up after it', () => {
    const state = createOctopusState();
    const half = run(state, OCTOPUS.diveTime * OCTOPUS.tentaclesUnder, south(OCTOPUS.dive - 3));
    expect(half.tentacleSink).toBeGreaterThan(0.99);
    expect(half.headSink).toBeLessThan(0.6);
    run(state, OCTOPUS.diveTime, south(OCTOPUS.dive - 3));
    const rising = run(state, OCTOPUS.diveTime * 0.5, south(40));
    expect(rising.phase).toBe('surfacing');
    expect(rising.headSink).toBeLessThan(rising.tentacleSink);
  });

  test('a boat at full speed from the edge of the range never meets a part above water', () => {
    const state = createOctopusState();
    const boat = south(OCTOPUS.dive - 0.01);
    for (let t = 0; t < 4; t += 0.02) {
      const pose = stepOctopus(state, { dt: 0.02, boat });
      const d = distance(OCTOPUS, boat);
      if (d <= OCTOPUS.reach) expect(pose.tentacleSink, `boat ${d.toFixed(1)} away`).toBeGreaterThanOrEqual(0.999);
      if (d <= OCTOPUS.headRadius) expect(pose.headSink, `boat ${d.toFixed(1)} away`).toBeGreaterThanOrEqual(0.9);
      boat.z = Math.max(OCTOPUS.z, boat.z - 11 * 0.02);
    }
  });

  test('a boat turning back mid-dive brings it up again from where it is', () => {
    const state = createOctopusState();
    const mid = run(state, OCTOPUS.diveTime * 0.4, south(OCTOPUS.dive - 3));
    expect(mid.phase).toBe('diving');
    const next = stepOctopus(state, { dt: 0.05, boat: south(40) });
    expect(next.phase).toBe('surfacing');
    expect(next.progress).toBeLessThan(mid.progress);
    expect(mid.progress - next.progress).toBeCloseTo(0.05 / OCTOPUS.diveTime);
    // And back again while it surfaces.
    expect(stepOctopus(state, { dt: 0.05, boat: south(OCTOPUS.dive - 3) }).phase).toBe('diving');
  });

  test('under reduced motion it vanishes and returns at once, without moving', () => {
    const state = createOctopusState();
    const far = stepOctopus(state, { dt: 5, boat: south(40), reducedMotion: true });
    expect(far).toMatchObject({ phase: 'up', progress: 0, tentacleSink: 0, headSink: 0, sway: 0 });
    // One step inside the range: gone, no tween.
    expect(stepOctopus(state, { dt: 0.05, boat: south(OCTOPUS.dive - 0.1), reducedMotion: true }))
      .toMatchObject({ phase: 'under', progress: 1, tentacleSink: 1, headSink: 1, sway: 0 });
    expect(stepOctopus(state, { dt: 50, boat: south((OCTOPUS.dive + OCTOPUS.surface) / 2), reducedMotion: true }).phase).toBe('under');
    expect(stepOctopus(state, { dt: 0.05, boat: south(OCTOPUS.surface + 0.1), reducedMotion: true }))
      .toMatchObject({ phase: 'up', progress: 0, sway: 0 });
  });

  test('sway is a slow wave between -1 and 1', () => {
    const state = createOctopusState();
    const values = [];
    for (let t = 0; t < 20; t += 0.25) values.push(stepOctopus(state, { dt: 0.25 }).sway);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(-1);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(1);
  });
});
