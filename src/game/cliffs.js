// The stepped cliff range on the north-east horizon and the waterfall that pours from it: where
// each block stands, the exact triangles the mesh is cut from, and how the mist moves.
// World coordinates. No Three.js.
import { insidePolygon } from './geometry2d.js';

export const CLIFFS = {
  // The water leaves the rock at `lipZ` and lands `reach` further out, at `z`.
  fall: { x: 110, z: -143, lipZ: -144.6, top: 16, width: 5.4, reach: 1.6 },
  mistCount: 6,
};

/**
 * One flat-topped block each. A block is an oval of `sides` hashed corners, or the listed
 * `outline` where its edge has to be exact; either way it is star-shaped about (x, z).
 * `fade` pales a block toward the horizon haze; `batter` is how far its foot spreads (the
 * blocks beside the fall keep theirs tight, to leave the water clear air).
 */
export const CLIFF_BLOCKS = [
  { id: 'head-a', x: 58, z: -176, rx: 16, rz: 8, top: 5.5, sides: 10, seed: 1, fade: 0.55 },
  { id: 'head-b', x: 75, z: -167, rx: 15, rz: 9, top: 9, sides: 10, seed: 2, fade: 0.4 },
  { id: 'ridge', x: 114, z: -166, rx: 30, rz: 8, top: 19, sides: 14, seed: 3, fade: 0.22 },
  { id: 'crown-w', x: 92, z: -155, rx: 8, rz: 5, top: 18.5, sides: 9, seed: 4, fade: 0.1 },
  {
    id: 'plateau-w', x: 94, z: -150, top: 14.5, fade: 0.1, batter: 0.07,
    outline: [[105.8, -140.6], [101, -139.4], [94, -139.2], [85, -141.5], [80.5, -147], [81, -155], [88, -162], [100, -161], [105.8, -150]],
  },
  {
    // Set back between the two plateaus: the river bed the fall pours from.
    id: 'spout', x: 110, z: -152, top: CLIFFS.fall.top, fade: 0.1, alcove: true, batter: 0.16,
    outline: [[115, -144.6], [105, -144.6], [104, -152], [106, -160], [114, -160], [116, -152]],
  },
  {
    id: 'plateau-e', x: 128, z: -150, top: 16.5, fade: 0.06, batter: 0.07,
    outline: [[114.2, -140.2], [114.2, -150], [120, -161], [132, -162], [141, -157], [143, -149], [139, -142], [130, -139], [120, -138.6]],
  },
  { id: 'crown-e', x: 131, z: -154, rx: 9, rz: 6, top: 20.5, sides: 9, seed: 5, fade: 0.05 },
  { id: 'shelf-w', x: 88, z: -140, rx: 8, rz: 3.6, top: 4.6, sides: 9, seed: 6, fade: 0.08 },
  { id: 'shelf-e', x: 133, z: -137.5, rx: 10, rz: 4, top: 5.5, sides: 9, seed: 7, fade: 0.04 },
  { id: 'head-e', x: 160, z: -147, rx: 17, rz: 11, top: 12, sides: 11, seed: 8, fade: 0.08 },
  { id: 'crown-far', x: 164, z: -151, rx: 9, rz: 6, top: 15, sides: 9, seed: 9, fade: 0.08 },
  { id: 'head-far', x: 188, z: -139, rx: 16, rz: 10, top: 8, sides: 10, seed: 10, fade: 0.14 },
];

const TAU = Math.PI * 2;
const FOOT_DEPTH = 1.5;
const fract = (n) => n - Math.floor(n);
const hash = (a, b) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
const smooth = (a, b, n) => {
  const t = Math.min(1, Math.max(0, (n - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A block's top edge as [x, z] corners, running from +x toward +z. */
function outlineOf(block) {
  if (!block.outline) {
    return Array.from({ length: block.sides }, (_, k) => {
      const angle = ((k + (hash(block.seed, k) - 0.5) * 0.5) / block.sides) * TAU;
      const reach = 0.78 + 0.4 * hash(k, block.seed + 3);
      return [block.x + Math.cos(angle) * block.rx * reach, block.z + Math.sin(angle) * block.rz * reach];
    });
  }
  let area = 0;
  block.outline.forEach(([x, z], i) => {
    const [nx, nz] = block.outline[(i + 1) % block.outline.length];
    area += x * nz - nx * z;
  });
  return area > 0 ? block.outline : [...block.outline].reverse();
}

let surface = null;

/**
 * The range as triangles, wound to face outward and upward. `part` is 'wall', 'ledge' (a level
 * step part-way up a tall block) or 'top'; `block` indexes CLIFF_BLOCKS and `band` counts up
 * from the sea. Walls widen toward the sea like a real cliff foot, so none overhangs.
 */
export function cliffSurface() {
  if (surface) return surface;
  const triangles = [], outlines = [];
  CLIFF_BLOCKS.forEach((home, block) => {
    const outline = outlineOf(home);
    outlines.push(outline);
    const batter = home.batter ?? 0.2;
    const ring = (y, spread, nudge = 0) => outline.map(([x, z], k) => {
      // The nudge stays well inside the gap between rings, so a facet can tilt but never overhang.
      const s = 1 + batter * (spread + (hash(k + block * 7, block + y) - 0.5) * nudge);
      return { x: home.x + (x - home.x) * s, y, z: home.z + (z - home.z) * s };
    });
    // [ring, part of the strip that rises to it]
    const step = home.top * (0.52 + 0.12 * hash(block, 11));
    const rings = home.top < 10
      ? [[ring(-FOOT_DEPTH, 1)], [ring(home.top * 0.45, 0.5, 0.22), 'wall'], [ring(home.top, 0), 'wall']]
      : [
        [ring(-FOOT_DEPTH, 1)], [ring(step * 0.5, 0.8, 0.14), 'wall'], [ring(step, 0.62), 'wall'],
        [ring(step, 0.2), 'ledge'], [ring(home.top, 0), 'wall'],
      ];
    const count = outline.length;
    for (let band = 0; band < rings.length - 1; band++) {
      const lower = rings[band][0], [upper, part] = rings[band + 1];
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        const a = lower[i], b = lower[j], c = upper[j], d = upper[i];
        if ((i + band) % 2) {
          triangles.push({ a: d, b: c, c: a, part, block, band }, { a: c, b, c: a, part, block, band });
        } else {
          triangles.push({ a: d, b: c, c: b, part, block, band }, { a: d, b, c: a, part, block, band });
        }
      }
    }
    const rim = rings[rings.length - 1][0];
    const centre = { x: home.x, y: home.top, z: home.z };
    for (let i = 0; i < count; i++) {
      triangles.push({ a: rim[(i + 1) % count], b: rim[i], c: centre, part: 'top', block, band: rings.length - 1 });
    }
  });
  surface = { triangles, outlines };
  return surface;
}

/** Height of the highest plateau standing over a point; 0 over the sea. */
export function cliffHeightAt(x, z) {
  const { outlines } = cliffSurface();
  let height = 0;
  CLIFF_BLOCKS.forEach((block, i) => {
    if (block.top > height && insidePolygon(outlines[i], [x, z])) height = block.top;
  });
  return height;
}

/** The falling sheet in profile, from the lip (t = 0) out and down to the sea (t = 1). */
export function waterfallProfile(rows = 8) {
  const { top, lipZ, reach } = CLIFFS.fall;
  return Array.from({ length: rows }, (_, i) => {
    const t = rows > 1 ? i / (rows - 1) : 0;
    // Thrown water: steady outward, ever faster downward.
    return { y: top * (1 - t * t), z: lipZ + reach * t, t };
  });
}

const MIST_LIFE = 3.2;
const MIST_ORDER = [2, 5, 0, 3, 1, 4];
const STATIC_CLOCK = 1.1;

function mistPose(index, clock) {
  const { x, z, width } = CLIFFS.fall;
  const s = fract(clock / MIST_LIFE + index / CLIFFS.mistCount);
  // Evenly across the fall, in an order that does not read as a row; never wider than the
  // alcove the fall stands in.
  const side = ((MIST_ORDER[index % MIST_ORDER.length] + 0.5) / MIST_ORDER.length - 0.5) * 2;
  return {
    x: x + side * width * (0.3 + 0.38 * s),
    y: 0.42 + 3.6 * s,
    z: z + 0.9 + (1.3 + 1.1 * hash(index, 9)) * s,
    scale: 1.35 + 2.2 * s,
    opacity: 0.6 * Math.min(smooth(0, 0.15, s), 1 - smooth(0.45, 1, s)),
  };
}

export function createWaterfallState() {
  return { clock: 0 };
}

/** Advances the mist by `dt` seconds and returns this frame's puffs in world coordinates. */
export function stepWaterfall(state, { dt = 0, reducedMotion = false } = {}) {
  if (!reducedMotion && Number.isFinite(dt)) state.clock += Math.max(0, dt);
  const at = reducedMotion ? STATIC_CLOCK : state.clock;
  return {
    clock: state.clock,
    mist: Array.from({ length: CLIFFS.mistCount }, (_, i) => mistPose(i, at)),
  };
}
