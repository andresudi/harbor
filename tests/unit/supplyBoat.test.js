import { describe, expect, test } from 'vitest';
import { BOAT_START, PLACES, isWater } from '../../src/game/island.js';
import { planRoute } from '../../src/game/autopilot.js';
import { BOTTLE } from '../../src/game/bottle.js';
import { planIsland } from '../../src/game/islandPlan.js';
import { naraLoop } from '../../src/game/nara.js';
import { SUPPLY, SUPPLY_ROUTE, createSupplyState, stepSupply } from '../../src/game/supplyBoat.js';

const BAY_DOCKS = [PLACES.workshop.dock, PLACES.house.dock];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const DEG = Math.PI / 180;

function run(state, seconds, boat = null, options = {}) {
  let pose;
  for (let t = 0; t < seconds - 1e-9; t += 0.05) pose = stepSupply(state, { dt: 0.05, boat, ...options });
  return pose;
}
/** Steps until `done(pose)`; returns the pose and the seconds it took, or null. */
function until(state, done, seconds, boat = null) {
  for (let t = 0.05; t <= seconds + 1e-9; t += 0.05) {
    const pose = stepSupply(state, { dt: 0.05, boat });
    if (done(pose)) return { pose, t };
  }
  return null;
}
/** Points over the hull's deck outline at a pose. */
function hull({ x, z, heading }) {
  const c = Math.cos(heading), s = Math.sin(heading), pts = [];
  for (let u = -SUPPLY.hull.length / 2; u <= SUPPLY.hull.length / 2 + 1e-9; u += 0.4) {
    for (const v of [-SUPPLY.hull.beam / 2, 0, SUPPLY.hull.beam / 2]) pts.push({ x: x + u * c - v * s, z: z + u * s + v * c });
  }
  return pts;
}
const segDist = (p, a, b) => {
  const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l));
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
};
const autopilotPaths = () => {
  const path = (from, place) => [[from.x, from.z], ...planRoute(from, place)].map(([x, z]) => ({ x, z }));
  const [w, h] = BAY_DOCKS;
  return [path(BOAT_START, 'workshop'), path(BOAT_START, 'house'), path(w, 'house'), path(h, 'workshop')];
};
const toPath = (p, path) => Math.min(...path.slice(1).map((b, i) => segDist(p, path[i], b)));

describe('route and berth', () => {
  test('the route is water, clear of Nara, the bottle and the Ampera pier', () => {
    const loop = naraLoop(480);
    for (let d = 0; d <= SUPPLY_ROUTE.length; d += 0.5) {
      const p = SUPPLY_ROUTE.sampleAt(d);
      for (const q of hull(p)) expect(isWater(q.x, q.z, 0.2), `hull at ${d.toFixed(1)}`).toBe(true);
      expect(Math.min(...loop.map((n) => dist(p, n)))).toBeGreaterThanOrEqual(6);
      expect(dist(p, BOTTLE)).toBeGreaterThanOrEqual(3.5);
      expect(dist(p, PLACES.ampera.dock)).toBeGreaterThanOrEqual(3.5);
    }
  });

  test("the berth and its swing keep clear of both bay docks, the visitor's autopilot paths and the rowboats", () => {
    const berth = SUPPLY.berth;
    const r = SUPPLY.hull.length / 2 + 0.1;
    for (let a = 0; a < 360; a += 10) for (const k of [0.5, 1]) {
      expect(isWater(berth.x + r * k * Math.cos(a * DEG), berth.z + r * k * Math.sin(a * DEG), 0.3), `swing at ${a}`).toBe(true);
    }
    for (const dock of BAY_DOCKS) expect(dist(berth, dock) - r).toBeGreaterThanOrEqual(1.6 + 0.5);
    for (const path of autopilotPaths()) expect(toPath(berth, path) - r).toBeGreaterThanOrEqual(1.6 + 0.3);
    // A moored rowboat is about 3.1 long: its own half-length, plus room.
    const rowboats = planIsland(391).props.filter((p) => p.kind === 'rowboat');
    for (const boat of rowboats) expect(dist(berth, boat) - r, `rowboat ${boat.x},${boat.z}`).toBeGreaterThanOrEqual(1.55 + 0.2);
    // And the moving hull never runs over one.
    for (let d = 0; d <= SUPPLY_ROUTE.length; d += 0.5) {
      const p = SUPPLY_ROUTE.sampleAt(d);
      for (const boat of rowboats) expect(dist(p, boat), `at ${d.toFixed(1)}`).toBeGreaterThanOrEqual(SUPPLY.hull.beam / 2 + 1.55 + 0.2);
    }
  });

  test('a visitor parked at either bay dock point is never on its moving path', () => {
    for (const dock of BAY_DOCKS) {
      for (let d = SUPPLY.holdAt; d <= SUPPLY_ROUTE.length; d += 0.5) {
        expect(SUPPLY_ROUTE.onPath(d, dock, 9, 3, 1), `arriving at ${d.toFixed(1)}`).toBe(false);
        expect(SUPPLY_ROUTE.onPath(d, dock, 9, 3, -1), `leaving at ${d.toFixed(1)}`).toBe(false);
      }
    }
  });
});

describe('the cycle', () => {
  test('the page opens with it moored at the berth, mid-unload, one crate on its way', () => {
    const pose = stepSupply(createSupplyState());
    expect(pose.phase).toBe('unloading');
    expect(dist(pose, SUPPLY.berth)).toBeLessThan(0.01);
    expect(pose.opacity).toBe(1);
    expect(pose.crates.hop).not.toBeNull();
    expect(pose.crates.onDeck + pose.crates.onPier + (pose.crates.hop ? 1 : 0)).toBe(4);
  });

  test('a full cycle takes 80 to 100 seconds, with every phase in order', () => {
    const state = createSupplyState();
    const phases = [];
    let firstUnload = null;
    for (let t = 0; t < 250; t += 0.05) {
      const { phase } = stepSupply(state, { dt: 0.05 });
      if (phase !== phases[phases.length - 1]) {
        phases.push(phase);
        if (phase === 'unloading' && phases.length > 1) {
          if (firstUnload === null) firstUnload = t;
          else {
            expect(t - firstUnload).toBeGreaterThanOrEqual(80);
            expect(t - firstUnload).toBeLessThanOrEqual(100);
            break;
          }
        }
      }
    }
    expect(phases.slice(0, 5)).toEqual(['unloading', 'leaving', 'away', 'arriving', 'unloading']);
  });

  test('it fades out over the last stretch and in over the first, never faster than 0.1 per 0.25 s', () => {
    const state = createSupplyState();
    let previous = 1, fadedOut = false, fadedIn = false;
    for (let t = 0; t < 120; t += 0.25) {
      const pose = run(state, 0.25);
      expect(Math.abs(pose.opacity - previous), `at ${t}`).toBeLessThanOrEqual(0.1 + 1e-9);
      if (pose.phase === 'away') { expect(pose.opacity).toBe(0); fadedOut = true; }
      if (fadedOut && pose.phase === 'unloading') { expect(pose.opacity).toBe(1); fadedIn = true; }
      previous = pose.opacity;
    }
    expect(fadedOut && fadedIn).toBe(true);
  });

  test('the pier stack fades away while the boat is away, never popping', () => {
    const state = createSupplyState();
    let previous = 1, sawEmpty = false;
    for (let t = 0; t < 120; t += 0.1) {
      const pose = run(state, 0.1);
      expect(Math.abs(pose.crates.pierOpacity - previous), `at ${t.toFixed(1)}`).toBeLessThanOrEqual(0.15);
      previous = pose.crates.pierOpacity;
      if (pose.phase === 'arriving') {
        expect(pose.crates.pierOpacity).toBe(0);
        expect(pose.crates.onPier).toBe(0);
        expect(pose.crates.onDeck).toBe(4);
        sawEmpty = true;
      }
    }
    expect(sawEmpty).toBe(true);
  });
});

describe('the visitor', () => {
  test('it gives way like Nara and sails on when the visitor moves off', () => {
    const state = createSupplyState();
    const out = until(state, (p) => p.phase === 'leaving' && p.speed > 2.5, 40);
    expect(out).not.toBeNull();
    const ahead = SUPPLY_ROUTE.sampleAt(state.distance - 6);
    const boat = { x: ahead.x, z: ahead.z };
    const held = until(state, (p) => p.held && p.speed === 0, 3, boat);
    expect(held).not.toBeNull();
    expect(dist(held.pose, boat)).toBeGreaterThan(2.5);
    const going = until(state, (p) => !p.held && p.speed > 0, 2, null);
    expect(going).not.toBeNull();
  });

  test('it stays moored while a visitor waits at the workshop dock, and leaves once the way is clear', () => {
    const state = createSupplyState();
    const visitor = { ...PLACES.workshop.dock };
    const pose = run(state, 15, visitor);
    expect(pose.phase).toBe('waiting-berth');
    const later = run(state, 30, visitor);
    expect(later.phase).toBe('waiting-berth');
    expect(dist(later, SUPPLY.berth)).toBeLessThan(0.01);
    expect(until(state, (p) => p.phase === 'leaving', 1)).not.toBeNull();
  });

  test('it waits at the holding point while a visitor is in the bay, never mid-bay', () => {
    const state = createSupplyState();
    expect(until(state, (p) => p.phase === 'arriving', 120)).not.toBeNull();
    const visitor = { x: 3, z: -21 };
    let stoppedAt = null;
    for (let t = 0; t < 60; t += 0.05) {
      const pose = stepSupply(state, { dt: 0.05, boat: visitor });
      if (pose.speed === 0) {
        expect(state.distance, 'it only ever stops at the holding point').toBeLessThanOrEqual(SUPPLY.holdAt + 0.6);
        stoppedAt ??= state.distance;
      }
    }
    expect(stoppedAt).not.toBeNull();
    expect(Math.abs(stoppedAt - SUPPLY.holdAt)).toBeLessThan(0.6);
    expect(stepSupply(state, { dt: 0.05, boat: visitor }).phase).toBe('waiting-hold');
    expect(until(state, (p) => p.phase === 'arriving' && p.speed > 0, 2)).not.toBeNull();
  });

  test('it does not come back in on top of a visitor at the east end', () => {
    const state = createSupplyState();
    expect(until(state, (p) => p.phase === 'away', 80)).not.toBeNull();
    const start = SUPPLY_ROUTE.sampleAt(3);
    const pose = run(state, SUPPLY.away + 10, { x: start.x, z: start.z });
    expect(pose.phase).toBe('away');
    expect(until(state, (p) => p.phase === 'arriving', 1)).not.toBeNull();
  });
});

describe('visitors parked at the bay docks', () => {
  // Autopilot stops 1.6 short of a dock point, on its way in from the start.
  const parked = (dock) => {
    const dx = dock.x - BOAT_START.x, dz = dock.z - BOAT_START.z, l = Math.hypot(dx, dz);
    return { x: dock.x - (1.6 * dx) / l, z: dock.z - (1.6 * dz) / l };
  };
  const docks = { workshop: PLACES.workshop.dock, house: PLACES.house.dock, ampera: PLACES.ampera.dock };

  test('a visitor who parks short of a dock mid-leg never leaves it stuck in the bay', () => {
    for (const [name, dock] of Object.entries(docks)) {
      const spot = parked(dock);
      for (let setOff = 0; setOff < 90; setOff += 3) {
        const state = createSupplyState();
        run(state, setOff);
        let stopped = 0, worst = 0;
        for (let t = 0; t < 90; t += 0.05) {
          const pose = stepSupply(state, { dt: 0.05, boat: spot });
          const inBay = state.distance > SUPPLY.holdAt + 0.6 && state.distance < SUPPLY_ROUTE.length - 0.01;
          stopped = inBay && pose.speed === 0 ? stopped + 0.05 : 0;
          worst = Math.max(worst, stopped);
        }
        expect(worst, `${name}, set off at ${setOff} s`).toBeLessThan(1);
      }
    }
  });

  test('it never starts into the bay while a visitor is at the Ampera dock either', () => {
    const state = createSupplyState();
    const pose = run(state, 15, { ...PLACES.ampera.dock });
    expect(pose.phase).toBe('waiting-berth');
  });
});

describe('the east end and the swing', () => {
  test('it never stops while partly faded, wherever a visitor waits at the east end', () => {
    for (const at of [0, 2, 5, 10, 14, 18, 22, 26, 29]) {
      const spot = SUPPLY_ROUTE.sampleAt(at);
      const visitor = { x: spot.x, z: spot.z };
      const state = createSupplyState();
      for (let t = 0; t < 200; t += 0.05) {
        const pose = stepSupply(state, { dt: 0.05, boat: visitor });
        const sailing = (pose.phase === 'leaving' || pose.phase === 'arriving') && state.distance < SUPPLY_ROUTE.length - 0.01;
        if (sailing && pose.speed === 0) {
          expect(pose.opacity === 0 || pose.opacity === 1, `visitor at ${at}: stopped at opacity ${pose.opacity} (t ${t.toFixed(1)})`).toBe(true);
        }
      }
    }
  });

  test('the swing pauses while a visitor noses in, and carries on once they leave', () => {
    const state = createSupplyState();
    expect(until(state, (p) => p.phase === 'leaving', 30)).not.toBeNull();
    run(state, SUPPLY.swing * 0.4);
    const near = { x: SUPPLY.berth.x + 2.5, z: SUPPLY.berth.z + 2.5 };
    const before = stepSupply(state, { dt: 0.05, boat: near });
    const during = run(state, 3, near);
    expect(during.heading).toBeCloseTo(before.heading, 6);
    expect(dist(during, SUPPLY.berth)).toBeLessThan(0.01);
    const after = run(state, 0.5, null);
    expect(Math.abs(after.heading - during.heading)).toBeGreaterThan(0.01);
  });
});

describe('reduced motion and turning', () => {
  test('under reduced motion it stays moored with its crates aboard, whatever time passes', () => {
    const state = createSupplyState();
    const first = stepSupply(state, { dt: 0, reducedMotion: true });
    const later = run(state, 300, null, { reducedMotion: true });
    for (const pose of [first, later]) {
      expect(pose).toMatchObject({ phase: 'unloading', opacity: 1, crates: { onDeck: 4, onPier: 0, hop: null } });
      expect(dist(pose, SUPPLY.berth)).toBeLessThan(0.01);
    }
    expect(later.heading).toBe(first.heading);
  });

  test('it swings round at the pier no faster than 60 degrees a second', () => {
    const state = createSupplyState();
    let previous = stepSupply(state, { dt: 0 }), most = 0;
    for (let t = 0; t < 40; t += 0.05) {
      const pose = stepSupply(state, { dt: 0.05 });
      if (dist(pose, SUPPLY.berth) < 0.01) {
        let turn = Math.abs(pose.heading - previous.heading);
        if (turn > Math.PI) turn = 2 * Math.PI - turn;
        most = Math.max(most, turn / 0.05);
      }
      previous = pose;
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(60 * DEG + 1e-6);
  });

  test('it never turns faster than 60 degrees a second while sailing, and swings round only at the berth', () => {
    const state = createSupplyState();
    let previous = stepSupply(state, { dt: 0 });
    for (let t = 0; t < 200; t += 0.05) {
      const pose = stepSupply(state, { dt: 0.05 });
      let turn = Math.abs(pose.heading - previous.heading);
      if (turn > Math.PI) turn = 2 * Math.PI - turn;
      const atBerth = dist(pose, SUPPLY.berth) < 0.01;
      if (!atBerth && pose.opacity > 0) expect(turn / 0.05, `at ${t.toFixed(2)} (${pose.phase})`).toBeLessThanOrEqual(60 * DEG + 1e-6);
      previous = pose;
    }
  });
});
