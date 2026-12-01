import { isWater } from './island.js';

export const FISHERMAN_WAYPOINTS = [
  [-58, -40],
  [-58, -22],
  [-47, -14],
  [-33, -12],
  [-20, -8],
  [-7, -13],
];

// Floating buoy anchored off the port beam of the [-47, -14] stop, clear of the lighthouse headland.
export const FISHERMAN_BUOY = { x: -46.5, z: -17.2 };

export const FISHERMAN_BUOY_PAUSE = 4;
export const FISHERMAN_SAIL_DURATION = 36;
export const FISHERMAN_CYCLE = FISHERMAN_BUOY_PAUSE + FISHERMAN_SAIL_DURATION;

export const FISHERMAN_YIELD_DISTANCE = 5;

// Closed loop through every canonical waypoint:
//   index 0..3: outbound from buoy [-47,-14] east toward bay mouth [-7,-13]
//   index 3..12->0: smooth turnaround seaward, returning west past lighthouse [-58,-40] -> [-58,-22] -> buoy
const LOOP_POINTS = [
  [-47, -14], // 0: buoy stop (wp 2)
  [-33, -12], // 1: wp 3
  [-20, -8],  // 2: wp 4
  [-7, -13],  // 3: bay mouth (wp 5)
  [-4, -9],   // 4: smooth bay turnaround
  [-9, -5],   // 5: returning seaward
  [-20, -4],  // 6
  [-34, -7],  // 7
  [-49, -9],  // 8
  [-62, -19], // 9
  [-63, -38], // 10: western headland turn
  [-58, -40], // 11: wp 0
  [-58, -22], // 12: wp 1
];

const OUTBOUND_END_INDEX = 3;
const SAMPLES_PER_SEGMENT = 40;
const SAIL_RAMP = 0.07;

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
      + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
      + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function catmullRomTangent(p0, p1, p2, p3, t) {
  const t2 = t * t;
  return [
    0.5 * ((-p0[0] + p2[0]) + 2 * (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t
      + 3 * (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t2),
    0.5 * ((-p0[1] + p2[1]) + 2 * (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t
      + 3 * (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t2),
  ];
}

function buildArcTable(points) {
  const n = points.length;
  const totalSamples = n * SAMPLES_PER_SEGMENT;
  const xs = new Float64Array(totalSamples + 1);
  const zs = new Float64Array(totalSamples + 1);
  const dxs = new Float64Array(totalSamples + 1);
  const dzs = new Float64Array(totalSamples + 1);
  const dists = new Float64Array(totalSamples + 1);

  let dist = 0;
  let outboundDist = 0;

  for (let i = 0; i <= totalSamples; i++) {
    const seg = Math.floor(i / SAMPLES_PER_SEGMENT) % n;
    const localT = (i % SAMPLES_PER_SEGMENT) / SAMPLES_PER_SEGMENT;
    const p0 = points[(seg - 1 + n) % n];
    const p1 = points[seg];
    const p2 = points[(seg + 1) % n];
    const p3 = points[(seg + 2) % n];
    const [x, z] = catmullRomPoint(p0, p1, p2, p3, localT);
    const [dx, dz] = catmullRomTangent(p0, p1, p2, p3, localT);
    xs[i] = x;
    zs[i] = z;
    dxs[i] = dx;
    dzs[i] = dz;
    if (i > 0) dist += Math.hypot(x - xs[i - 1], z - zs[i - 1]);
    dists[i] = dist;
    if (i === OUTBOUND_END_INDEX * SAMPLES_PER_SEGMENT) outboundDist = dist;
  }

  return {
    xs, zs, dxs, dzs, dists, totalLength: dist, outboundFraction: outboundDist / dist,
  };
}

const LOOP_TABLE = buildArcTable(LOOP_POINTS);
const BUOY_POSE = {
  x: LOOP_TABLE.xs[0],
  z: LOOP_TABLE.zs[0],
  heading: Math.atan2(LOOP_TABLE.dzs[0], LOOP_TABLE.dxs[0]),
};

function sampleLoop(fraction) {
  const f = ((fraction % 1) + 1) % 1;
  const target = f * LOOP_TABLE.totalLength;
  const { dists, xs, zs, dxs, dzs } = LOOP_TABLE;
  let lo = 0;
  let hi = dists.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (dists[mid] <= target) lo = mid;
    else hi = mid;
  }
  const span = dists[hi] - dists[lo] || 1;
  const alpha = (target - dists[lo]) / span;
  const x = xs[lo] + (xs[hi] - xs[lo]) * alpha;
  const z = zs[lo] + (zs[hi] - zs[lo]) * alpha;
  const dx = dxs[lo] + (dxs[hi] - dxs[lo]) * alpha;
  const dz = dzs[lo] + (dzs[hi] - dzs[lo]) * alpha;
  return { x, z, heading: Math.atan2(dz, dx) };
}

function smoothstep(x) {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

// Smooth trapezoidal velocity integral: zero speed & acceleration at u=0 and u=1, steady cruise in between.
function sailProfile(u) {
  const c = Math.max(0, Math.min(1, u));
  const r = SAIL_RAMP;
  const norm = 1 - r;
  if (c < r) {
    const x = c / r;
    return { fraction: (r * (x * x * x - 0.5 * x * x * x * x)) / norm, speed: smoothstep(x) };
  }
  if (c > 1 - r) {
    const x = (1 - c) / r;
    return { fraction: (norm - r * (x * x * x - 0.5 * x * x * x * x)) / norm, speed: smoothstep(x) };
  }
  return { fraction: (0.5 * r + (c - r)) / norm, speed: 1 };
}

/**
 * Returns a speed multiplier in [0, 1] so the fisherman yields gently when the player's
 * boat crosses closely ahead (< 5 units), without ever touching player controls.
 */
export function fishermanYieldFactor(pose, boat) {
  if (!boat || typeof boat.x !== 'number' || typeof boat.z !== 'number') return 1;
  const dx = boat.x - pose.x;
  const dz = boat.z - pose.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= FISHERMAN_YIELD_DISTANCE) return 1;
  const ahead = dx * Math.cos(pose.heading) + dz * Math.sin(pose.heading);
  if (ahead < -0.5) return 1;
  const clearance = Math.max(0, Math.min(1, (dist - 2.2) / (FISHERMAN_YIELD_DISTANCE - 2.2)));
  return smoothstep(clearance);
}

/**
 * Computes the western outrigger fisherman's pose at simulation time `clock`.
 * Heading uses XZ convention `Math.atan2(dz, dx)` so a +X-forward mesh sets `rotation.y = -heading`.
 */
export function fishermanPose(clock, { reducedMotion = false, boat = null } = {}) {
  if (reducedMotion) {
    return {
      x: BUOY_POSE.x,
      z: BUOY_POSE.z,
      heading: BUOY_POSE.heading,
      phase: 'buoy',
      bob: 0,
      rowing: 0,
      yielding: false,
      speedScale: 1,
      net: 0,
    };
  }

  const cycleTime = ((clock % FISHERMAN_CYCLE) + FISHERMAN_CYCLE) % FISHERMAN_CYCLE;
  const bob = 0.06 * Math.sin(clock * 1.8);

  if (cycleTime < FISHERMAN_BUOY_PAUSE) {
    return {
      x: BUOY_POSE.x,
      z: BUOY_POSE.z,
      heading: BUOY_POSE.heading,
      phase: 'buoy',
      bob,
      rowing: 0,
      yielding: false,
      speedScale: 1,
      // How far through hauling his net he is: 0 as the pause starts, 1 as he rows off.
      net: cycleTime / FISHERMAN_BUOY_PAUSE,
    };
  }

  const sailU = (cycleTime - FISHERMAN_BUOY_PAUSE) / FISHERMAN_SAIL_DURATION;
  const { fraction, speed } = sailProfile(sailU);
  const sample = sampleLoop(fraction);
  const phase = fraction < LOOP_TABLE.outboundFraction ? 'outbound' : 'returning';
  const speedScale = fishermanYieldFactor(sample, boat);
  const yielding = speedScale < 1;

  return {
    x: sample.x,
    z: sample.z,
    heading: sample.heading,
    phase,
    bob,
    rowing: speed * speedScale,
    yielding,
    speedScale,
    net: 0,
  };
}

// ---------------------------------------------------------------------------
// Eastern silver fish school
// ---------------------------------------------------------------------------

export const FISH_ORIGIN = { x: 39, z: -37 };
export const FISH_COUNT = 8;
export const FISH_TRIGGER_RADIUS = 6;
export const FISH_REARM_RADIUS = 10;

const FISH_SPLIT_DURATION = 0.85;
const FISH_HOLD_DURATION = 0.85;
const FISH_REGROUP_DURATION = 1.6;
const FISH_RIPPLE_DURATION = 1.5;

// 8 resting offsets arranged as two gentle ranks (4 left, 4 right) in the shallow arch mouth.
const FISH_SLOTS = [
  { side: -1, rank: 0, ox: -0.75, oz: -0.95, phase: 0.2 },
  { side: -1, rank: 1, ox: -0.55, oz: -0.25, phase: 1.4 },
  { side: -1, rank: 2, ox: -0.85, oz: 0.45, phase: 2.6 },
  { side: -1, rank: 3, ox: -0.35, oz: 1.05, phase: 3.8 },
  { side: 1, rank: 0, ox: 0.7, oz: -0.85, phase: 0.8 },
  { side: 1, rank: 1, ox: 0.45, oz: -0.15, phase: 2.0 },
  { side: 1, rank: 2, ox: 0.85, oz: 0.55, phase: 3.2 },
  { side: 1, rank: 3, ox: 0.4, oz: 1.1, phase: 4.5 },
];

const FISH_WATER_PAD = 0.5;

function clampToWater(x, z) {
  if (isWater(x, z, FISH_WATER_PAD)) return [x, z];
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 8; i++) {
    const mid = 0.5 * (lo + hi);
    const tx = FISH_ORIGIN.x + (x - FISH_ORIGIN.x) * mid;
    const tz = FISH_ORIGIN.z + (z - FISH_ORIGIN.z) * mid;
    if (isWater(tx, tz, FISH_WATER_PAD)) lo = mid;
    else hi = mid;
  }
  return [
    FISH_ORIGIN.x + (x - FISH_ORIGIN.x) * lo,
    FISH_ORIGIN.z + (z - FISH_ORIGIN.z) * lo,
  ];
}

function restingFish() {
  return FISH_SLOTS.map((slot) => {
    const [x, z] = clampToWater(FISH_ORIGIN.x + slot.ox, FISH_ORIGIN.z + slot.oz);
    return {
      x,
      z,
      heading: -Math.PI * 0.5 + slot.side * 0.12,
      side: slot.side,
      sway: 0,
    };
  });
}

function emptyRipples() {
  return [
    { x: FISH_ORIGIN.x - 1, z: FISH_ORIGIN.z, radius: 0.35, opacity: 0, active: false },
    { x: FISH_ORIGIN.x + 1, z: FISH_ORIGIN.z, radius: 0.35, opacity: 0, active: false },
  ];
}

export function createFishSchool() {
  return {
    state: 'idle',
    armed: true,
    triggers: 0,
    split: 0,
    timer: 0,
    reactionElapsed: 0,
    clock: 0,
    approachX: 0,
    approachZ: -1,
    fish: restingFish(),
    ripples: emptyRipples(),
  };
}

function computeApproach(boat) {
  if (!boat) return [0, -1];
  const dx = FISH_ORIGIN.x - boat.x;
  const dz = FISH_ORIGIN.z - boat.z;
  const len = Math.hypot(dx, dz);
  if (len > 1e-4) return [dx / len, dz / len];
  if (typeof boat.heading === 'number') return [Math.cos(boat.heading), Math.sin(boat.heading)];
  return [0, -1];
}

/**
 * Advances the eastern silver fish school by `dt` seconds.
 * One player visit triggers one left/right split reaction (< 6u), and re-arms once the player
 * leaves beyond 10u. Returns a summary including `{ triggered, state, split, triggers, armed, fish, ripples }`.
 */
export function stepFishSchool(school, { boat = null, dt = 0, reducedMotion = false } = {}) {
  const step = Math.max(0, dt);

  if (reducedMotion) {
    school.state = 'idle';
    school.split = 0;
    school.timer = 0;
    school.reactionElapsed = 0;
    const rest = restingFish();
    for (let i = 0; i < FISH_COUNT; i++) {
      Object.assign(school.fish[i], rest[i]);
    }
    for (const ripple of school.ripples) {
      ripple.active = false;
      ripple.opacity = 0;
    }
    return {
      triggered: false,
      state: school.state,
      split: school.split,
      triggers: school.triggers,
      armed: school.armed,
      fish: school.fish,
      ripples: school.ripples,
    };
  }

  school.clock += step;

  const dist = boat && typeof boat.x === 'number' && typeof boat.z === 'number'
    ? Math.hypot(boat.x - FISH_ORIGIN.x, boat.z - FISH_ORIGIN.z)
    : Infinity;

  if (!school.armed && dist > FISH_REARM_RADIUS) {
    school.armed = true;
  }

  let triggered = false;
  if (school.armed && dist < FISH_TRIGGER_RADIUS) {
    school.armed = false;
    school.triggers += 1;
    school.state = 'splitting';
    school.timer = 0;
    school.reactionElapsed = 0;
    const [ax, az] = computeApproach(boat);
    school.approachX = ax;
    school.approachZ = az;
    triggered = true;
  }

  if (school.state === 'splitting') {
    school.timer += step;
    school.reactionElapsed += step;
    const p = Math.min(1, school.timer / FISH_SPLIT_DURATION);
    // Snappy ease-out dart away from the bow.
    school.split = 1 - (1 - p) * (1 - p);
    if (school.timer >= FISH_SPLIT_DURATION + FISH_HOLD_DURATION) {
      school.state = 'regrouping';
      school.timer = 0;
    }
  } else if (school.state === 'regrouping') {
    school.timer += step;
    school.reactionElapsed += step;
    const p = Math.min(1, school.timer / FISH_REGROUP_DURATION);
    school.split = 1 - smoothstep(p);
    if (school.timer >= FISH_REGROUP_DURATION) {
      school.state = 'idle';
      school.split = 0;
      school.timer = 0;
    }
  } else {
    school.split = 0;
  }

  // Left/right unit vector perpendicular to the player's approach vector (approachX, approachZ).
  const perpX = -school.approachZ;
  const perpZ = school.approachX;

  for (let i = 0; i < FISH_COUNT; i++) {
    const slot = FISH_SLOTS[i];
    const fish = school.fish[i];

    // Gentle ambient milling in resting water.
    const millAngle = school.clock * 0.9 + slot.phase;
    const millX = 0.22 * Math.cos(millAngle);
    const millZ = 0.28 * Math.sin(millAngle * 0.85);

    const lateralDist = (2.15 + slot.rank * 0.28) * school.split;
    const forwardDist = (0.65 - slot.rank * 0.32) * school.split;

    const rawX = FISH_ORIGIN.x + slot.ox + millX * (1 - 0.7 * school.split)
      + slot.side * perpX * lateralDist + school.approachX * forwardDist;
    const rawZ = FISH_ORIGIN.z + slot.oz + millZ * (1 - 0.7 * school.split)
      + slot.side * perpZ * lateralDist + school.approachZ * forwardDist;

    const [nx, nz] = clampToWater(rawX, rawZ);
    const vx = nx - fish.x;
    const vz = nz - fish.z;

    let heading;
    if (school.state === 'splitting') {
      const dartX = slot.side * perpX * 0.92 + school.approachX * 0.38;
      const dartZ = slot.side * perpZ * 0.92 + school.approachZ * 0.38;
      heading = Math.atan2(dartZ, dartX);
    } else if (school.state === 'regrouping') {
      const backX = -slot.side * perpX * 0.85 - school.approachX * 0.25;
      const backZ = -slot.side * perpZ * 0.85 - school.approachZ * 0.25;
      heading = Math.atan2(backZ, backX);
    } else if (Math.hypot(vx, vz) > 1e-4) {
      heading = Math.atan2(vz, vx);
    } else {
      heading = Math.atan2(0.28 * 0.85 * Math.cos(millAngle * 0.85), -0.22 * Math.sin(millAngle));
    }

    fish.x = nx;
    fish.z = nz;
    fish.heading = heading;
    fish.sway = Math.sin(school.clock * (school.state === 'splitting' ? 16 : 6.5) + slot.phase);
  }

  // Two short expanding ripples flanking the split.
  const rippleProgress = school.state !== 'idle' && school.reactionElapsed < FISH_RIPPLE_DURATION
    ? school.reactionElapsed / FISH_RIPPLE_DURATION
    : -1;

  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const ripple = school.ripples[i];
    if (rippleProgress >= 0) {
      const [rx, rz] = clampToWater(
        FISH_ORIGIN.x + side * perpX * 1.35 + school.approachX * 0.2,
        FISH_ORIGIN.z + side * perpZ * 1.35 + school.approachZ * 0.2,
      );
      ripple.x = rx;
      ripple.z = rz;
      ripple.radius = 0.4 + 2.1 * smoothstep(rippleProgress);
      ripple.opacity = 0.65 * Math.sin(Math.PI * Math.min(1, rippleProgress * 1.15)) * (1 - rippleProgress);
      ripple.active = ripple.opacity > 0.01;
    } else {
      ripple.active = false;
      ripple.opacity = 0;
    }
  }

  return {
    triggered,
    state: school.state,
    split: school.split,
    triggers: school.triggers,
    armed: school.armed,
    fish: school.fish,
    ripples: school.ripples,
  };
}
