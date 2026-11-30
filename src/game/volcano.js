// The active volcano on the north-west horizon: where it stands, the exact faceted surface the
// mesh is cut from, the path its lava takes, and how its embers and smoke move. No Three.js.

export const VOLCANO = {
  // A broad mountain, three times as wide as it is tall, with a small crater.
  x: -94, z: -152, rx: 42, rz: 30, height: 25, skirtDepth: 3.0,
  craterRx: 4.6, craterRz: 3.6, lavaNotchAngle: 0.42,
  // The sailing camera rides about level with the summit, so a level crater would be seen
  // edge-on. The rim leans a little toward the bay: enough to show the glow inside.
  rimTiltAngle: 0.85, rimDrop: 2.4,
  jetCount: 4, beadsPerJet: 6, emberCount: 24, smokeCount: 10, shimmerZ: [-121, -110],
};

const SECTORS = 20;
const RING_V = [0, 0.16, 0.34, 0.54, 0.74, 0.9, 1];
const TAPER = 1.2;
const COLLAR = 0.82;
const FLOOR_DEPTH = 1.3;
// How far the lava's spine rides above the rock: enough that the sheet clears every crease
// it bridges between two stations.
export const LAVA_LIFT = 0.36;
const TAU = Math.PI * 2;

const clamp01 = (n) => Math.min(1, Math.max(0, n));
const smooth = (a, b, n) => {
  const t = clamp01((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const fract = (n) => n - Math.floor(n);
const hash = (a, b) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

/** Seven buttresses, three broad shoulders and a fine wobble: how far a flank stands out. */
function ridge(angle) {
  return 0.11 * Math.cos(7 * angle + 0.4) + 0.075 * Math.cos(3 * angle - 0.9)
    + 0.03 * Math.sin(11 * angle + 1.3);
}

function notchDip(angle) {
  const d = Math.abs(Math.atan2(Math.sin(angle - VOLCANO.lavaNotchAngle), Math.cos(angle - VOLCANO.lavaNotchAngle)));
  return 1.1 * (1 - smooth(0.22, 0.5, d));
}

/** Five uneven teeth, cut downward only, so the rim reads as broken rock and not a lathed lip. */
function rimTeeth(angle) {
  return 0.35 * (1 + Math.sin(5 * angle + 2.0));
}

/** Height of the crater rim above the sea in the direction `angle`. */
export function rimHeightAt(angle) {
  const { height, rimDrop, rimTiltAngle } = VOLCANO;
  return height - rimDrop * 0.5 * (1 + Math.cos(angle - rimTiltAngle)) - notchDip(angle) - rimTeeth(angle);
}

/**
 * Local footprint of the flank in the direction `angle` at the fraction `v` of the way up:
 * a wide ridged shore at 0 that sweeps in, ever steeper, to the plain crater ellipse at 1.
 */
export function volcanoRadiusAt(angle, v) {
  const { rx, rz, craterRx, craterRz } = VOLCANO;
  const up = clamp01(v);
  // The ridges fade toward the shore, and vanish with the taper at the rim.
  const spread = (1 - up) ** TAPER * (1 + ridge(angle) * (0.35 + 0.65 * smooth(0, 0.2, up)));
  return {
    x: Math.cos(angle) * (craterRx + (rx - craterRx) * spread),
    z: Math.sin(angle) * (craterRz + (rz - craterRz) * spread),
  };
}

/** The molten floor: a plane parallel to the leaning rim, a little below it. */
function floorHeightAt(x, z) {
  const { height, rimDrop, rimTiltAngle, craterRx, craterRz } = VOLCANO;
  const lean = (x / craterRx) * Math.cos(rimTiltAngle) + (z / craterRz) * Math.sin(rimTiltAngle);
  return height - rimDrop * 0.5 * (1 + lean) - FLOOR_DEPTH;
}

let surface = null;

/**
 * The massif as triangles, wound to face outward and upward. `part` is 'flank', 'skirt'
 * (under the sea), 'collar' (the crater's inner wall) or 'floor'; `band` counts up from the
 * shore. The mesh is built from these same triangles, so heights read here match what is drawn.
 */
export function volcanoSurface() {
  if (surface) return surface;
  const step = TAU / SECTORS;
  const rings = RING_V.map((v, band) => Array.from({ length: SECTORS }, (_, i) => {
    const inner = band > 0 && band < RING_V.length - 1;
    // Nudging the inner rings keeps the facets from lining up like a lathe-turned cone.
    const angle = i * step + (inner ? (hash(i, band) - 0.5) * 0.42 * step : 0);
    const height = clamp01(v + (inner ? (hash(band, i + 7) - 0.5) * 0.05 : 0));
    const { x, z } = volcanoRadiusAt(angle, height);
    return { x, y: height * rimHeightAt(i * step), z };
  }));
  const skirt = rings[0].map(({ x, z }) => ({ x: x * 1.06, y: -VOLCANO.skirtDepth, z: z * 1.06 }));
  const collar = rings[rings.length - 1].map(({ x, z }) => {
    const p = { x: x * COLLAR, z: z * COLLAR };
    return { ...p, y: floorHeightAt(p.x, p.z) };
  });
  const centre = { x: 0, y: floorHeightAt(0, 0), z: 0 };

  const triangles = [];
  const strip = (lower, upper, part, band) => {
    for (let i = 0; i < SECTORS; i++) {
      const j = (i + 1) % SECTORS;
      const a = lower[i], b = lower[j], c = upper[j], d = upper[i];
      // Alternate the diagonal so neighbouring quads never fold the same way.
      if ((i + band) % 2) {
        triangles.push({ a: d, b: c, c: a, part, band, sector: i }, { a: c, b, c: a, part, band, sector: i });
      } else {
        triangles.push({ a: d, b: c, c: b, part, band, sector: i }, { a: d, b, c: a, part, band, sector: i });
      }
    }
  };
  strip(skirt, rings[0], 'skirt', -1);
  for (let band = 0; band < rings.length - 1; band++) strip(rings[band], rings[band + 1], 'flank', band);
  strip(rings[rings.length - 1], collar, 'collar', rings.length - 1);
  for (let i = 0; i < SECTORS; i++) {
    triangles.push({ a: collar[(i + 1) % SECTORS], b: collar[i], c: centre, part: 'floor', band: rings.length, sector: i });
  }
  surface = { triangles, sectors: SECTORS, rimRing: rings[rings.length - 1], collarRing: collar, centre };
  return surface;
}

/** Height of the drawn surface above the sea at a local point; the skirt depth outside it. */
export function volcanoHeightAt(localX, localZ) {
  for (const { a, b, c, part } of volcanoSurface().triangles) {
    if (part === 'skirt') continue;
    const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(det) < 1e-12) continue;
    const wa = ((b.z - c.z) * (localX - c.x) + (c.x - b.x) * (localZ - c.z)) / det;
    const wb = ((c.z - a.z) * (localX - c.x) + (a.x - c.x) * (localZ - c.z)) / det;
    const wc = 1 - wa - wb;
    if (wa >= -1e-9 && wb >= -1e-9 && wc >= -1e-9) return wa * a.y + wb * b.y + wc * c.y;
  }
  return -VOLCANO.skirtDepth;
}

/**
 * The lava stream's spine from the notched lip (t = 0) to the lower flank (t = 1), in local
 * coordinates, lifted just clear of the facets it runs over.
 */
export function lavaRiverPath(samples = 14) {
  const fine = Array.from({ length: 161 }, (_, i) => {
    const t = i / 160;
    // Straight out through the notch first, then two lazy bends on the way down.
    const angle = VOLCANO.lavaNotchAngle + 0.26 * Math.sin(t * Math.PI * 1.65) * smooth(0, 0.3, t) + 0.14 * t;
    const { x, z } = volcanoRadiusAt(angle, 1 - 0.89 * t);
    return { x, y: volcanoHeightAt(x, z) + LAVA_LIFT, z, width: 1.55 - 0.9 * t + 0.3 * t * t, t };
  });
  // Stations are spaced evenly along the stream itself: evenly in `t` they would bunch up on
  // the steep upper cone, closer together than the stream is wide.
  const travelled = [0];
  for (let i = 1; i < fine.length; i++) {
    const a = fine[i - 1], b = fine[i];
    travelled.push(travelled[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  const total = travelled[travelled.length - 1];
  let cursor = 0;
  return Array.from({ length: samples }, (_, i) => {
    const target = samples > 1 ? (total * i) / (samples - 1) : 0;
    while (cursor < fine.length - 1 && travelled[cursor] < target) cursor += 1;
    return fine[cursor];
  });
}

// Where the embers leap from, and the pose held when motion is reduced.
const VENT = { x: 0.6, z: 0.9 };
const STATIC_CLOCK = 1.6;
const FLIGHT = 0.82;
// The first two share a period half a cycle apart, so one of them is always in the air.
const JETS = [
  { period: 2.8, phase: 0.05, apex: 7.5, dx: 11, dz: 1.6, size: 2.5 },
  { period: 2.8, phase: 0.55, apex: 6.5, dx: -9, dz: 1.1, size: 2.3 },
  { period: 2.4, phase: 0.3, apex: 4.5, dx: 6, dz: 2.2, size: 2.0 },
  { period: 3.1, phase: 0.8, apex: 5.5, dx: -4.5, dz: 0.4, size: 2.1 },
];
// A jet is a string of beads thrown one after another along the same arc, each smaller than
// the one before, so from the bay it reads as a stroke of lava rather than a spark.
const EMBERS = JETS.slice(0, VOLCANO.jetCount).flatMap((jet) => Array.from(
  { length: VOLCANO.beadsPerJet },
  (_, k) => ({ ...jet, phase: jet.phase - k * 0.05, size: jet.size * (1 - 0.1 * k) }),
));
const SMOKE_DRIFT = 16;
const SMOKE_SWAY = 9;
const SMOKE_REACH = 30;

function emberPose(ember, clock) {
  const s = fract(clock / ember.period + ember.phase);
  const y0 = floorHeightAt(VENT.x, VENT.z) + 0.3;
  const yaw = Math.atan2(ember.dz, ember.dx);
  if (s >= FLIGHT) return { x: VENT.x, y: y0, z: VENT.z, scale: 0, pitch: 0, yaw, roll: 0, opacity: 0 };
  const u = s / FLIGHT;
  const rise = VOLCANO.height + ember.apex - y0;
  const opacity = Math.min(smooth(0, 0.08, u), 1 - smooth(0.86, 1, u));
  return {
    x: VENT.x + ember.dx * u,
    y: y0 + rise * 4 * u * (1 - u),
    z: VENT.z + ember.dz * u,
    scale: ember.size * (1 - 0.35 * u) * opacity,
    // The teardrop points along its flight.
    pitch: Math.atan2(rise * 4 * (1 - 2 * u), Math.hypot(ember.dx, ember.dz)),
    yaw,
    roll: ember.phase * TAU,
    opacity,
  };
}

/** One streak of the smoke trail: thin at the crater, blown left and up, swelling as it fades. */
function smokePose(index, clock) {
  const s = fract(clock / SMOKE_DRIFT + index / VOLCANO.smokeCount);
  const phase = (clock / SMOKE_SWAY) * TAU;
  // The trail's height along its length: a steady climb with a slow ripple running down it.
  const lift = (u) => 10 * u ** 0.8 + 1.3 * Math.sin(u * 9 - phase) * u;
  const lo = Math.max(0, s - 0.02), hi = s + 0.02;
  return {
    x: -0.5 - SMOKE_REACH * s,
    y: VOLCANO.height + 0.3 + lift(s),
    z: -0.5 - 2 * s,
    scaleX: 2.6 + 2.2 * s, scaleY: 0.5 + 1.0 * s, scaleZ: 0.8 + 0.6 * s,
    // Each streak lies along the trail.
    rotZ: -Math.atan((lift(hi) - lift(lo)) / (SMOKE_REACH * (hi - lo))),
    opacity: 0.4 * Math.min(smooth(0, 0.06, s), 1 - smooth(0.5, 1, s)),
  };
}

export function createVolcanoState() {
  return { clock: 0 };
}

/** Advances the eruption by `dt` seconds and returns this frame's poses in local coordinates. */
export function stepVolcano(state, { dt = 0, reducedMotion = false } = {}) {
  if (!reducedMotion && Number.isFinite(dt)) state.clock += Math.max(0, dt);
  const at = reducedMotion ? STATIC_CLOCK : state.clock;
  return {
    clock: state.clock,
    calderaGlow: reducedMotion ? 1 : 0.88 + 0.14 * Math.sin(at * 1.5),
    embers: EMBERS.map((ember) => emberPose(ember, at)),
    smoke: Array.from({ length: VOLCANO.smokeCount }, (_, i) => smokePose(i, at)),
  };
}
