import { TERRACES, groundHeightAt } from '../../game/island.js';
import { RESERVED, STAIR_WIDTH } from '../../game/islandPlan.js';
import { insidePolygon, rectsOverlap } from '../../game/geometry2d.js';
import { Builder, noise } from './primitives.js';

const STONE = '#d7b08a';
const POST = '#7a5238';
const ROPE = '#d8c39a';

/** Stone steps to the terrace edge, with the last tread extending over the upper level. */
export function buildStairs({ x1, z1, x2, z2, level, run }) {
  const bottom = TERRACES[level].height;
  const rise = TERRACES[level + 1].height - bottom;
  const length = Math.hypot(x2 - x1, z2 - z1);
  const steps = Math.ceil(rise / 0.3);
  const tread = run / steps;
  const curbWidth = 0.1;
  const treadWidth = STAIR_WIDTH - 2 * curbWidth;
  const art = new Builder();
  for (let i = 0; i < steps; i += 1) {
    const last = i === steps - 1;
    const start = i * tread;
    const depth = (last ? length : (i + 1) * tread) - start;
    // A slight lift separates the landing face from the coplanar terrace cap.
    const top = last ? rise + 0.04 : (i + 1) * rise / steps;
    art.box(0, top / 2, start + depth / 2, treadWidth, top, depth, STONE, 0.88 + 0.14 * noise(i, level));
    for (const side of [-1, 1]) {
      const curb = top + 0.1;
      art.box(side * (STAIR_WIDTH - curbWidth) / 2, curb / 2, start + depth / 2, curbWidth, curb, depth, '#c19a74');
    }
  }
  const solid = art.finish(x1, bottom, z1, Math.atan2(x2 - x1, z2 - z1));
  solid.userData.ground = bottom;
  return { solid };
}

export function buildProp({ kind, x, z, angle }) {
  const art = new Builder();
  if (kind === 'crate') {
    art.box(0, 0.45, 0, 0.9, 0.9, 0.9, '#a87444');
    for (const y of [0.18, 0.72]) {
      art.box(0, y, 0.46, 0.94, 0.1, 0.03, '#7d5434');
      art.box(0.46, y, 0, 0.03, 0.1, 0.94, '#7d5434');
    }
    art.box(0.15, 1.12, 0.05, 0.55, 0.44, 0.55, '#c08a55', 1, 0.4);
  } else if (kind === 'barrel') {
    art.beam([0, 0, 0], [0, 0.95, 0], 0.36, 0.36, '#8a5a3a', 10);
    for (const y of [0.18, 0.74]) art.beam([0, y, 0], [0, y + 0.06, 0], 0.385, 0.385, '#4a4a4a', 10);
  } else {
    return { solid: null };
  }
  const ground = groundHeightAt(x, z);
  const solid = art.finish(x, ground, z, angle);
  solid.userData.ground = ground;
  return { solid };
}

/**
 * Posts and sagging rope along the camera-facing edges of the upper terraces,
 * wherever no house, staircase or landmark stands. Cut into short runs so each
 * run falls in one chunk.
 */
export function buildFences(plan) {
  const blockers = [
    ...plan.houses, ...RESERVED,
    ...plan.stairs.map((s) => ({
      x: (s.x1 + s.x2) / 2, z: (s.z1 + s.z2) / 2, width: 2.2,
      depth: Math.hypot(s.x2 - s.x1, s.z2 - s.z1) + 0.8, angle: Math.atan2(s.x2 - s.x1, s.z2 - s.z1),
    })),
  ];
  const parts = [];
  for (let level = 1; level < TERRACES.length; level += 1) {
    const { polygon, height } = TERRACES[level];
    polygon.forEach(([ax, az], i) => {
      const [bx, bz] = polygon[(i + 1) % polygon.length];
      const length = Math.hypot(bx - ax, bz - az);
      const tx = (bx - ax) / length, tz = (bz - az) / length;
      let nx = tz, nz = -tx;
      if (insidePolygon(polygon, [(ax + bx) / 2 + nx * 0.5, (az + bz) / 2 + nz * 0.5])) { nx = -nx; nz = -nz; }
      if (nz < 0.2) return; // only the edges the camera sees
      let art = null, previous = null, posts = 0;
      const flush = () => {
        const solid = art?.finish();
        if (solid) {
          solid.userData.ground = height;
          parts.push({ solid });
        }
        art = null;
        posts = 0;
      };
      for (let u = 0.8; u < length - 0.8; u += 1.6) {
        const x = ax + tx * u - nx * 0.35, z = az + tz * u - nz * 0.35;
        if (blockers.some((b) => rectsOverlap({ x, z, width: 0.6, depth: 0.6, angle: 0 }, b, 0.2))) {
          flush();
          previous = null;
          continue;
        }
        art ??= new Builder();
        art.beam([x, height, z], [x, height + 0.78, z], 0.06, 0.05, POST, 5);
        if (previous) {
          const middle = [(x + previous[0]) / 2, height + 0.5, (z + previous[1]) / 2];
          art.beam([previous[0], height + 0.7, previous[1]], middle, 0.025, 0.025, ROPE, 3);
          art.beam(middle, [x, height + 0.7, z], 0.025, 0.025, ROPE, 3);
        }
        previous = [x, z];
        posts += 1;
        if (posts >= 6) flush(); // the next post still ropes back to this one
      }
      flush();
    });
  }
  return parts;
}
