import { describe, expect, test } from 'vitest';
import { Vector3 } from 'three';
import { BOAT_START, LOOKOUT, PLACES, isWater } from '../../src/game/island.js';
import { BOTTLE, bottlePose } from '../../src/game/bottle.js';
import { NARA, NARA_LOOP_LENGTH, createNaraState, naraLoop, stepNara } from '../../src/game/nara.js';
import { shoalFactorAt } from '../../src/game/waterSurface.js';
import { createCameraRig } from '../../src/world/cameraRig.js';
import { camera as view } from '../../src/world/island/kit.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Screen position of a world point from the opening view, in pixels of a `width` x `height` screen. */
function onScreen([x, y, z], width, height) {
  const rig = createCameraRig(width / height, view);
  rig.follow(BOAT_START, 0, true);
  rig.camera.updateMatrixWorld();
  const p = new Vector3(x, y, z).project(rig.camera);
  return [(p.x + 1) / 2 * width, (1 - p.y) / 2 * height];
}
const inFrame = ([sx, sy], width, height) => sx > 0 && sx < width && sy > 0 && sy < height;

function sail(state, seconds, boat = null) {
  let pose = null;
  for (let t = 0; t < seconds - 1e-9; t += 0.05) pose = stepNara(state, { dt: 0.05, boat });
  return pose;
}

describe("Nara's loop", () => {
  test('her loop is water with room to spare, off the shoals, and clear of the start, the islet and every dock', () => {
    const loop = naraLoop(480);
    expect(loop).toHaveLength(480);
    for (const p of loop) {
      const at = `${p.x.toFixed(1)},${p.z.toFixed(1)}`;
      expect(isWater(p.x, p.z, 3), at).toBe(true);
      expect(shoalFactorAt(p.x, p.z), at).toBeLessThan(0.15);
      expect(distance(p, BOAT_START), at).toBeGreaterThanOrEqual(18);
      for (const [x, z] of LOOKOUT.polygon) expect(distance(p, { x, z }), at).toBeGreaterThanOrEqual(6);
      for (const place of Object.values(PLACES)) expect(distance(p, place.dock), at).toBeGreaterThanOrEqual(15);
    }
    expect(loop[0].x).toBeCloseTo(NARA.route[0][0], 5);
    expect(loop[0].z).toBeCloseTo(NARA.route[0][1], 5);
  });

  test('she never turns tighter than a three-unit radius, so she never flips end for end', () => {
    // Half a unit apart: her heading is held along each short chord of the curve, so closer
    // samples would measure the chords, not the turn.
    const loop = naraLoop(Math.round(NARA_LOOP_LENGTH / 0.5));
    let tightest = Infinity;
    for (let i = 0; i < loop.length; i += 1) {
      const a = loop[i], b = loop[(i + 1) % loop.length];
      const turn = Math.abs(Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading)));
      const travelled = Math.hypot(b.x - a.x, b.z - a.z);
      if (turn > 1e-9) tightest = Math.min(tightest, travelled / turn);
    }
    expect(tightest).toBeGreaterThanOrEqual(3);
  });

  test('she starts on screen in the opening frame, front-right, as in the mockup', () => {
    const [sx, sy] = onScreen([NARA.route[0][0], 1.5, NARA.route[0][1]], 1280, 800);
    expect(sx).toBeGreaterThan(860);
    expect(sx).toBeLessThan(1180);
    expect(sy).toBeGreaterThan(480);
    expect(sy).toBeLessThan(640);
    const shown = naraLoop(240).filter((p) => inFrame(onScreen([p.x, 1.5, p.z], 1280, 800), 1280, 800));
    expect(shown.length / 240).toBeGreaterThanOrEqual(0.3);
  });

  test('she sails the loop at three units a second and pauses by the lookout', () => {
    const state = createNaraState();
    expect(sail(state, 6).speed).toBeCloseTo(NARA.speed, 2);
    const pause = { x: NARA.route[NARA.pauseAt][0], z: NARA.route[NARA.pauseAt][1] };
    let t = 6, pose = null;
    while (t < 40) {
      pose = stepNara(state, { dt: 0.05 });
      t += 0.05;
      if (pose.phase === 'pausing') break;
    }
    expect(distance(pose, pause)).toBeLessThan(0.5);
    for (let held = 0; held < NARA.pause - 0.2; held += 0.05) {
      const p = stepNara(state, { dt: 0.05 });
      expect(p.phase).toBe('pausing');
      expect(distance(p, pose)).toBeLessThan(0.05);
    }
    expect(distance(sail(state, 2), pose)).toBeGreaterThan(0.5);

    // One whole lap, from leaving the start to coming back past it.
    const lap = createNaraState();
    let travelled = 0, last = 0, seconds = 0;
    while (travelled < NARA_LOOP_LENGTH && seconds < 60) {
      stepNara(lap, { dt: 0.05 });
      seconds += 0.05;
      travelled += (lap.distance - last + NARA_LOOP_LENGTH) % NARA_LOOP_LENGTH;
      last = lap.distance;
    }
    // Cruising, the pause, and a few seconds of easing in and out of it.
    expect(seconds).toBeGreaterThan(NARA_LOOP_LENGTH / NARA.speed + NARA.pause);
    expect(seconds).toBeLessThan(NARA_LOOP_LENGTH / NARA.speed + NARA.pause + 4);
  });
});

describe('Nara and the player', () => {
  test('Nara heaves to for a boat on her route and never sails through it', () => {
    const state = createNaraState();
    const start = sail(state, 2);
    // A boat parked on her loop, 20 units on.
    const ahead = naraLoop(480).find((p) => distance(p, start) > 19.5 && distance(p, start) < 20.5
      && (p.x - start.x) * Math.cos(start.heading) + (p.z - start.z) * Math.sin(start.heading) > 0);
    const boat = { x: ahead.x, z: ahead.z };
    let closest = Infinity, pose = null;
    for (let t = 0; t < 12; t += 0.05) {
      pose = stepNara(state, { dt: 0.05, boat });
      closest = Math.min(closest, distance(pose, boat));
    }
    expect(closest).toBeGreaterThanOrEqual(6);
    expect(pose).toMatchObject({ speed: 0, phase: 'hove-to', held: true });
    // The boat sails off: she goes on.
    const away = { x: boat.x, z: boat.z + 13 };
    expect(sail(state, 2, away).speed).toBeGreaterThan(0.5);
  });

  test('she does not stop for a boat beside or behind her', () => {
    for (const [along, across] of [[0, 6], [0, -6], [-6, 0]]) {
      const state = createNaraState();
      const pose = sail(state, 5);
      const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
      const boat = { x: pose.x + along * c - across * s, z: pose.z + along * s + across * c };
      for (let t = 0; t < 3; t += 0.05) {
        const p = stepNara(state, { dt: 0.05, boat });
        expect(p.held, `${along},${across}`).toBe(false);
        expect(p.speed, `${along},${across}`).toBeCloseTo(NARA.speed, 1);
      }
    }
  });

  test('she does not stop for a boat parked off her route', () => {
    const loop = naraLoop(1200);
    const offRoute = (x, z) => Math.min(...loop.map((p) => Math.hypot(p.x - x, p.z - z)));
    const held = [];
    for (let x = 18; x <= 72; x += 1.5) {
      for (let z = -28; z <= -2; z += 1.5) {
        const off = offRoute(x, z);
        if (off < 4 || off > 7.5 || !isWater(x, z)) continue;
        const state = createNaraState();
        // A whole lap, so she passes it.
        for (let t = 0; t < 45; t += 0.1) {
          if (stepNara(state, { dt: 0.1, boat: { x, z } }).held) { held.push(`${x},${z} (${off.toFixed(1)} off)`); break; }
        }
      }
    }
    expect(held).toEqual([]);
  });

  test('reduced motion holds her at the start of her loop, whatever time passes', () => {
    const state = createNaraState();
    for (const dt of [5, 50, 500]) {
      const pose = stepNara(state, { dt, reducedMotion: true });
      expect(pose.x).toBeCloseTo(NARA.route[0][0], 5);
      expect(pose.z).toBeCloseTo(NARA.route[0][1], 5);
      expect(pose.speed).toBe(0);
      expect(pose.clock).toBe(0);
    }
  });
});

describe('the bottle', () => {
  test('the bottle bobs gently in place, and is still under reduced motion', () => {
    const heights = new Set();
    for (let t = 0; t <= 10; t += 0.25) {
      const pose = bottlePose(t);
      expect(Math.abs(pose.y)).toBeLessThanOrEqual(0.12);
      expect(Math.abs(pose.pitch)).toBeLessThanOrEqual(0.4);
      expect(Math.abs(pose.roll)).toBeLessThanOrEqual(0.4);
      heights.add(pose.y.toFixed(3));
    }
    expect(heights.size).toBeGreaterThan(10);
    expect(bottlePose(7, { reducedMotion: true })).toEqual(bottlePose(0, { reducedMotion: true }));
  });

  test('the bottle sits ahead-right of the start, on water, in the opening frame on desktop and phone', () => {
    expect(isWater(BOTTLE.x, BOTTLE.z, 1)).toBe(true);
    expect(shoalFactorAt(BOTTLE.x, BOTTLE.z)).toBeLessThan(0.15);
    expect(BOTTLE.x).toBeGreaterThan(BOAT_START.x);
    expect(BOTTLE.z).toBeLessThan(BOAT_START.z);
    expect(inFrame(onScreen([BOTTLE.x, 0.3, BOTTLE.z], 1280, 800), 1280, 800)).toBe(true);
    expect(inFrame(onScreen([BOTTLE.x, 0.3, BOTTLE.z], 390, 844), 390, 844)).toBe(true);
  });
});
