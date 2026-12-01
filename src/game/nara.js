// Captain Nara sails a loop from the front-right water to the lookout islet and back, pausing
// there a while. She slows for the visitor's boat when it is in her way. Scenery only: no dialog.
// World coordinates. No Three.js.
import { createSeaRoute } from './seaRoute.js';

// An oval: out along the north of the deep water to the lookout islet, round, and back along the
// south. Both ends are half circles (4.8 units across the west, 4.8 round the east) traced every
// 22.5 degrees, so she never turns tighter than three units. route[0] is the west end, where the
// opening frame finds her.
export const NARA = {
  route: [
    [27.9, -14.6], [28.27, -16.44], [29.31, -17.99], [30.86, -19.03], [32.7, -19.4],
    [40, -19.9], [50, -20.6],
    [60.5, -21.3], [62.34, -20.93], [63.89, -19.89], [64.93, -18.34], [65.3, -16.5],
    [64.93, -14.66], [63.89, -13.11], [62.34, -12.07], [60.5, -11.7],
    [50, -11.4], [40, -10.5],
    [32.7, -9.8], [30.86, -10.17], [29.31, -11.21], [28.27, -12.76],
  ],
  speed: 3,
  pause: 8,
  pauseAt: 7,
  // She heaves to for a boat on the next `yieldRange` units of her loop and sails on once it is
  // beyond `release`, or off the next `release` units of it.
  yieldRange: 9,
  release: 12,
};

const ACCEL = 2.5;
// The visitor's hull radius (1.6) plus half her beam (about 1.05) and a little room.
const CORRIDOR = 3;
const PER_SEGMENT = 40;

// The closed loop through every route point.
const LOOP = createSeaRoute(NARA.route, { closed: true, perSegment: PER_SEGMENT });
export const NARA_LOOP_LENGTH = LOOP.length;
const PAUSE_DISTANCE = LOOP.controlDistance(NARA.pauseAt);
const wrap = (d) => ((d % NARA_LOOP_LENGTH) + NARA_LOOP_LENGTH) % NARA_LOOP_LENGTH;
const sampleAt = LOOP.sampleAt;

/** `samples` points evenly spaced round the loop, starting at `route[0]`. */
export function naraLoop(samples = 240) {
  return Array.from({ length: samples }, (_, i) => sampleAt((i / samples) * NARA_LOOP_LENGTH));
}

export function createNaraState() {
  return { distance: 0, speed: 0, paused: 0, held: false, clock: 0 };
}

/** Whether a boat keeps (or makes) Nara heave to. Measured along her loop, not her heading. */
const inHerWay = (state, here, boat) => LOOP.giveWay(state, here, boat, {
  yieldRange: NARA.yieldRange, release: NARA.release, corridor: CORRIDOR,
});

/** Advances Nara by `dt` seconds and returns her pose. Heading is `atan2(dz, dx)`. */
export function stepNara(state, { dt = 0, boat = null, reducedMotion = false } = {}) {
  if (reducedMotion) return { ...sampleAt(0), speed: 0, phase: 'sailing', held: false, clock: state.clock };
  const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  state.clock += step;
  const here = sampleAt(state.distance);
  state.held = Boolean(boat) && inHerWay(state, here, boat);

  if (state.paused > 0) {
    state.paused = Math.max(0, state.paused - step);
    // Just past the pause point, so the next lap does not stop here again at once.
    if (state.paused === 0) state.distance = wrap(PAUSE_DISTANCE + 1e-4);
    return { ...here, speed: 0, phase: 'pausing', held: state.held, clock: state.clock };
  }

  const left = wrap(PAUSE_DISTANCE - state.distance);
  const target = state.held ? 0 : Math.min(NARA.speed, Math.sqrt(2 * ACCEL * left) + 0.15);
  state.speed = state.speed < target
    ? Math.min(target, state.speed + ACCEL * step)
    : Math.max(target, state.speed - ACCEL * step);
  const move = state.speed * step;
  if (!state.held && move >= left) {
    state.distance = PAUSE_DISTANCE;
    state.speed = 0;
    state.paused = NARA.pause;
  } else {
    state.distance = wrap(state.distance + move);
  }
  return {
    ...sampleAt(state.distance), speed: state.speed, phase: state.held ? 'hove-to' : 'sailing', held: state.held, clock: state.clock,
  };
}
