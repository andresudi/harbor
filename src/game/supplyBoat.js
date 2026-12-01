// A small cargo boat brings crates in from the east to the workshop pier, unloads them onto the
// pier, swings round and sails back out. It gives way to the visitor's boat the way Nara does, and
// never starts into the bay while the visitor is in it or at one of its docks: it waits moored at
// the pier, or outside the bay mouth. Scenery only. World coordinates. No Three.js.
import { createSeaRoute } from './seaRoute.js';
import { PLACES } from './island.js';

export const SUPPLY = {
  // From the eastern sea edge, along the open water south of Nara's loop, between the start and the
  // bottle, up the bay between the Ampera and workshop docks, bow first into the pier's corner.
  route: [
    [86, -3], [62, -2.6], [40, -2.5], [22, -3], [10, -5.5], [5.2, -11], [2.2, -16.2], [3.0, -21.5],
    [1.0, -25.6], [-1.6, -28.4],
  ],
  hull: { length: 3.2, beam: 1.2 },
  speed: 3.3,
  unload: 10,
  // The page opens mid-unload, the first crate on its way to the pier.
  opening: 2.0,
  hops: [1.5, 3.5, 5.5, 7.5],
  hopTime: 1,
  // It swings round at the pier, slowly, before it sails.
  swing: 5,
  away: 12,
  // It fades in and out over this many units at the east end of its route.
  fade: 15,
  // The delivered crates fade from the pier this many seconds into its time away.
  pierFade: 1.5,
  yieldRange: 9,
  release: 12,
  corridor: 3,
  // A visitor this close to a bay dock is reading its buttons: the bay is not clear.
  dockRadius: 5,
  // A visitor this close to the berth would meet the swing: its radius, their hull, and room.
  swingRoom: 1.7 + 1.6 + 0.5,
  hold: { x: 30, z: -2.55 },
  // Where the four crates are stacked on the workshop pier's deck (top at y 1), [x, y, z]:
  // three on the deck by its north-east corner and one on top.
  stack: [[-3.55, 1, -26.65], [-4.05, 1, -26.65], [-3.55, 1, -26.15], [-3.8, 1.42, -26.4]],
};

const ACCEL = 2.5;
const MAX_TURN = (60 * Math.PI) / 180; // radians a second, while sailing
const BAY_DOCKS = [PLACES.workshop.dock, PLACES.house.dock, PLACES.ampera.dock];
// A visitor moored at a bay dock only stops it if their hulls would touch: their hull's radius,
// its half beam, and a little room. Otherwise a visitor reading the dock's buttons would hold it
// mid-bay for as long as they stay.
const CONTACT = 1.6 + SUPPLY.hull.beam / 2 + 0.1;
export const SUPPLY_ROUTE = createSeaRoute(SUPPLY.route, { closed: false });
const END = SUPPLY_ROUTE.length;
/** The route's direction at `d`, smoothed over a short chord so it turns evenly, not in steps. */
function headingAt(d) {
  const a = SUPPLY_ROUTE.sampleAt(d - 0.3), b = SUPPLY_ROUTE.sampleAt(d + 0.3);
  return Math.atan2(b.z - a.z, b.x - a.x);
}
const AT_BERTH = SUPPLY_ROUTE.sampleAt(END);
SUPPLY.berth = { x: AT_BERTH.x, z: AT_BERTH.z };
SUPPLY.moored = headingAt(END);
SUPPLY.holdAt = (() => {
  let best = 0, nearest = Infinity;
  for (let d = 0; d <= END; d += 0.05) {
    const p = SUPPLY_ROUTE.sampleAt(d);
    const gap = Math.hypot(p.x - SUPPLY.hold.x, p.z - SUPPLY.hold.z);
    if (gap < nearest) { nearest = gap; best = d; }
  }
  return best;
})();

const RULE = { yieldRange: SUPPLY.yieldRange, release: SUPPLY.release, corridor: SUPPLY.corridor };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const smooth = (t) => t * t * (3 - 2 * t);

/** Nobody at a bay dock, by the berth, or on the route between the holding point and the berth. */
function bayClear(boat) {
  if (!boat) return true;
  if (BAY_DOCKS.some((dock) => dist(boat, dock) < SUPPLY.dockRadius)) return false;
  if (dist(boat, SUPPLY.berth) < SUPPLY.swingRoom) return false;
  return SUPPLY_ROUTE.wayClear(SUPPLY.holdAt, END, boat, SUPPLY.corridor);
}

/** Nobody where it fades back in, nor on the stretch after, where it would have to heave to. */
const eastClear = (boat) => SUPPLY_ROUTE.wayClear(0, 2 * SUPPLY.fade, boat, SUPPLY.corridor);
/** Nobody where it fades out. */
const fadeClear = (boat) => SUPPLY_ROUTE.wayClear(0, SUPPLY.fade, boat, SUPPLY.corridor);

/** The fastest it can go here and still slow for every bend ahead in time. */
function bendSpeed(distance, direction) {
  let cap = Infinity;
  for (let ahead = 0; ahead <= 8; ahead += 0.5) {
    const d = distance + direction * ahead;
    if (d < 0 || d > END) break;
    let turn = Math.abs(headingAt(d + 0.25) - headingAt(d - 0.25));
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    const perUnit = turn / 0.5;
    if (perUnit < 1e-6) continue;
    cap = Math.min(cap, Math.sqrt(((0.85 * MAX_TURN) / perUnit) ** 2 + 2 * ACCEL * ahead));
  }
  return cap;
}

/** One step along the route. Returns true when it reaches `stop` (a distance), if given. */
function sail(state, direction, boat, step, stop = null) {
  const here = SUPPLY_ROUTE.sampleAt(state.distance);
  const moored = boat && BAY_DOCKS.some((dock) => dist(boat, dock) < SUPPLY.dockRadius);
  state.held = moored
    ? SUPPLY_ROUTE.onPath(state.distance, boat, SUPPLY.yieldRange, CONTACT, direction)
    : SUPPLY_ROUTE.giveWay({ distance: state.distance, held: state.held, direction }, here, boat, RULE);
  // Never heave to half faded: it waits at full strength before the fade instead (see stepSupply).
  if (state.distance < SUPPLY.fade) state.held = false;
  const left = stop === null ? Infinity : Math.max(0, (stop - state.distance) * direction);
  const target = state.held ? 0 : Math.min(SUPPLY.speed, bendSpeed(state.distance, direction), Math.sqrt(2 * ACCEL * left) + 0.15);
  state.speed = state.speed < target
    ? Math.min(target, state.speed + ACCEL * step)
    : Math.max(target, state.speed - ACCEL * step);
  const move = state.speed * step;
  if (!state.held && stop !== null && move >= left) {
    state.distance = stop;
    state.speed = 0;
    return true;
  }
  state.distance = Math.max(0, Math.min(END, state.distance + direction * move));
  return false;
}

export function createSupplyState() {
  return { phase: 'unloading', distance: END, timer: SUPPLY.opening, speed: 0, held: false, swing: 0, pier: 1, clock: 0 };
}

function cratesOf(state) {
  if (state.phase === 'unloading') {
    const t = state.timer;
    const onPier = SUPPLY.hops.filter((h) => t >= h + SUPPLY.hopTime).length;
    const index = SUPPLY.hops.findIndex((h) => t >= h && t < h + SUPPLY.hopTime);
    const hop = index < 0 ? null : { index, t: (t - SUPPLY.hops[index]) / SUPPLY.hopTime };
    return { onDeck: 4 - onPier - (hop ? 1 : 0), onPier, hop, pierOpacity: state.pier };
  }
  if (state.phase === 'waiting-berth' || state.phase === 'leaving') return { onDeck: 0, onPier: 4, hop: null, pierOpacity: state.pier };
  if (state.phase === 'away' && state.pier > 0) return { onDeck: 0, onPier: 4, hop: null, pierOpacity: state.pier };
  return { onDeck: 4, onPier: 0, hop: null, pierOpacity: state.pier };
}

/** Advances the supply boat by `dt` seconds and returns its pose. Heading is `atan2(dz, dx)`. */
export function stepSupply(state, { dt = 0, boat = null, reducedMotion = false } = {}) {
  if (reducedMotion) {
    return {
      ...SUPPLY.berth, heading: SUPPLY.moored, phase: 'unloading', held: false, speed: 0, opacity: 1,
      crates: { onDeck: 4, onPier: 0, hop: null, pierOpacity: 1 }, clock: state.clock,
    };
  }
  const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  state.clock += step;

  if (state.phase === 'unloading') {
    state.timer += step;
    state.pier = Math.min(1, state.pier + step / SUPPLY.pierFade);
    if (state.timer >= SUPPLY.unload) state.phase = 'waiting-berth';
  }
  if (state.phase === 'waiting-berth' && bayClear(boat)) {
    state.phase = 'leaving';
    state.swing = 0;
    state.speed = 0;
  }
  if (state.phase === 'leaving') {
    if (state.swing < 1) {
      // A visitor who noses in close to the pier holds the swing where it is.
      const inTheWay = Boolean(boat) && dist(boat, SUPPLY.berth) < SUPPLY.swingRoom;
      if (!inTheWay) state.swing = Math.min(1, state.swing + step / SUPPLY.swing);
      state.held = inTheWay;
    } else {
      // Someone where it would fade out: it waits short of the fade, fully there, until they go.
      const waitBeforeFade = state.distance > SUPPLY.fade && !fadeClear(boat);
      sail(state, -1, boat, step, waitBeforeFade ? SUPPLY.fade : null);
      if (state.distance <= 0) {
        state.phase = 'away';
        state.timer = 0;
        state.held = false;
      }
    }
  }
  if (state.phase === 'away') {
    state.timer += step;
    state.pier = Math.max(0, state.pier - step / SUPPLY.pierFade);
    if (state.timer >= SUPPLY.away && state.pier === 0 && eastClear(boat)) {
      state.phase = 'arriving';
      state.distance = 0;
      state.speed = SUPPLY.speed;
    }
  }
  if (state.phase === 'waiting-hold' && bayClear(boat)) state.phase = 'arriving';
  if (state.phase === 'arriving') {
    const mustWait = state.distance <= SUPPLY.holdAt + 1e-6 && !bayClear(boat);
    if (sail(state, 1, boat, step, mustWait ? SUPPLY.holdAt : END)) {
      if (mustWait) state.phase = 'waiting-hold';
      else {
        state.phase = 'unloading';
        state.timer = 0;
      }
    }
  }

  const sailing = state.phase === 'leaving' && state.swing >= 1;
  const here = SUPPLY_ROUTE.sampleAt(state.distance);
  let heading = headingAt(state.distance);
  if (state.phase === 'unloading' || state.phase === 'waiting-berth') heading = SUPPLY.moored;
  else if (state.phase === 'leaving') heading = sailing ? heading + Math.PI : SUPPLY.moored + Math.PI * smooth(state.swing);
  const opacity = state.phase === 'away' ? 0 : Math.min(1, state.distance / SUPPLY.fade);
  return {
    x: here.x, z: here.z, heading: Math.atan2(Math.sin(heading), Math.cos(heading)), phase: state.phase,
    held: state.held, speed: state.speed, opacity, crates: cratesOf(state), clock: state.clock,
  };
}
