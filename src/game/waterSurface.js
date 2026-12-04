// Pure rules for the sea's surface details: the shallow lagoon shoals off the bay mouth,
// the reef mounds resting under them, and the foam wake a moving hull leaves behind.
// Nothing here blocks the boat: shoals and mounds sit below the surface, so `isWater`
// in island.js (and every route built on it) is unchanged.

import { createRandom } from './random.js';
import { isWater } from './island.js';

/**
 * Elliptical lagoon shoals flanking the bay mouth, leaving a deep-blue channel around
 * the start (4, -4). `rotation` turns the ellipse in the XZ plane; `strength` caps the tint.
 * The water shader mirrors this list (see world/island/water.js), so keep both in sync
 * through `shoalFactorAt` rather than duplicating the numbers.
 */
export const SHOALS = [
  { x: -18, z: 3, rx: 15, rz: 9.5, rotation: 0.32, strength: 1 },
  { x: 27, z: 1, rx: 16, rz: 10.5, rotation: -0.38, strength: 1 },
  { x: 2, z: 19.5, rx: 10.5, rz: 5.5, rotation: 0.12, strength: 0.78 },
];

// The edge wobble keeps shoals from reading as perfect ovals. The shader uses the same terms.
export const SHOAL_WOBBLE = 0.08;
export const SHOAL_EDGE = [0.28, 1.0];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** 0 in deep water, up to each shoal's strength at its heart. */
export function shoalFactorAt(x, z) {
  const wobble = SHOAL_WOBBLE * Math.sin(x * 0.35 + z * 0.22) * Math.sin(z * 0.31 - x * 0.17);
  let best = 0;
  for (const shoal of SHOALS) {
    const dx = x - shoal.x;
    const dz = z - shoal.z;
    const cos = Math.cos(shoal.rotation);
    const sin = Math.sin(shoal.rotation);
    const u = (cos * dx + sin * dz) / shoal.rx;
    const v = (-sin * dx + cos * dz) / shoal.rz;
    const e = Math.hypot(u, v) + wobble;
    best = Math.max(best, shoal.strength * (1 - smoothstep(SHOAL_EDGE[0], SHOAL_EDGE[1], e)));
  }
  return best;
}

/** Highest point any reef mound may reach: well under the -0.12 wave trough. */
export const MOUND_CEILING = -0.35;

function placeMounds() {
  const random = createRandom(733);
  const mounds = [];
  const palette = ['#c9b07a', '#b79a66', '#4f9a92', '#d98c6a', '#a8b46a'];
  for (const shoal of SHOALS) {
    const wanted = shoal === SHOALS[2] ? 4 : 6;
    let placed = 0;
    for (let tries = 0; tries < 200 && placed < wanted; tries++) {
      const angle = random.between(0, Math.PI * 2);
      const radius = Math.sqrt(random.next()) * 0.75;
      const u = Math.cos(angle) * radius * shoal.rx;
      const v = Math.sin(angle) * radius * shoal.rz;
      const cos = Math.cos(shoal.rotation);
      const sin = Math.sin(shoal.rotation);
      const x = shoal.x + cos * u - sin * v;
      const z = shoal.z + sin * u + cos * v;
      if (!isWater(x, z, 2.5) || shoalFactorAt(x, z) <= 0.35) continue;
      if (mounds.some((m) => Math.hypot(m.x - x, m.z - z) < 3.2)) continue;
      const rx = random.between(0.9, 2.1);
      const rz = random.between(0.8, 1.8);
      const ry = random.between(0.22, 0.42);
      const topY = random.between(-0.62, -0.4);
      mounds.push({
        x, z, rx, rz, ry, y: topY - ry, topY,
        yaw: random.between(0, Math.PI), color: palette[mounds.length % palette.length],
      });
      placed++;
    }
  }
  return mounds;
}

export const SUBMERGED_MOUNDS = placeMounds();

// --- Wake ------------------------------------------------------------------

export const WAKE_MAX_AGE = 3.0;
export const WAKE_SPACING = 1.0;
export const WAKE_MIN_SPEED = 0.35;
export const WAKE_PEAK_OPACITY = 0.85;
/** A jump this long in one step is a teleport (tests, reduced-motion autopilot), not sailing. */
export const WAKE_TELEPORT = 6;

export function createWakeTrail({ maxPoints = 32 } = {}) {
  return { maxPoints, points: [], idlePhase: 0, distanceAccum: 0, last: null };
}

/** Half the gap between the two foam arms, growing as the water spreads behind the hull. */
export function wakeHalfWidth(age) {
  return 0.35 + 2.4 * Math.min(1, Math.max(0, age) / WAKE_MAX_AGE) ** 0.8;
}

/** Bright right behind the stern, gone by WAKE_MAX_AGE. */
export function wakeOpacity(age) {
  const t = Math.min(1, Math.max(0, age) / WAKE_MAX_AGE);
  return WAKE_PEAK_OPACITY * Math.min(1, age / 0.08 + 0.35) * (1 - t) ** 1.4;
}

/**
 * Advances a hull's wake by `dt` seconds. `sternOffset` is how far behind (x, z) the foam starts.
 * Speed is measured from the previous call, so callers only report where the hull is.
 */
export function stepWakeTrail(trail, { x, z, heading, dt = 0, sternOffset = 1.8, reducedMotion = false }) {
  const step = Math.max(0, dt);
  if (reducedMotion) {
    trail.points.length = 0;
    trail.idlePhase = 0;
    trail.distanceAccum = 0;
    trail.last = { x, z };
    return { moving: false, speed: 0, idleAlpha: 0, idlePhase: 0, points: trail.points };
  }

  const moved = trail.last ? Math.hypot(x - trail.last.x, z - trail.last.z) : 0;
  if (moved > WAKE_TELEPORT) {
    trail.points.length = 0;
    trail.distanceAccum = 0;
  }
  const travel = moved > WAKE_TELEPORT ? 0 : moved;
  const speed = step > 0 ? travel / step : 0;
  trail.last = { x, z };

  for (const point of trail.points) point.age += step;
  while (trail.points.length && trail.points[0].age >= WAKE_MAX_AGE) trail.points.shift();

  const moving = speed > WAKE_MIN_SPEED;
  if (moving) {
    trail.distanceAccum += travel;
    const newest = trail.points[trail.points.length - 1];
    if (!newest || trail.distanceAccum >= WAKE_SPACING) {
      trail.distanceAccum = 0;
      trail.points.push({
        x: x - Math.cos(heading) * sternOffset,
        z: z - Math.sin(heading) * sternOffset,
        heading,
        age: 0,
      });
      while (trail.points.length > trail.maxPoints) trail.points.shift();
    }
    trail.idlePhase = 0;
  } else {
    trail.idlePhase = (trail.idlePhase + step * 0.48) % 1;
  }
  const idleAlpha = moving ? 0 : 0.38 * Math.sin(Math.PI * trail.idlePhase) * (1 - trail.idlePhase);
  return { moving, speed, idleAlpha, idlePhase: trail.idlePhase, points: trail.points };
}
