// The lookout islet east of the arch: a low mound of the island's orange rock with a sandy top,
// a palm leaning toward a plank hut on stilts, a lantern on the pier side, and a short pier.
// Everything is built in world coordinates and merged into the island's chunks as one landmark.
import { LOOKOUT, PIERS } from '../../game/island.js';
import { Builder, noise } from './primitives.js';

const ROCKS = ['#bb693c', '#cb7849', '#b7673e', '#cc7b49', '#bc6b42', '#b1653c'];
const SAND = '#e8c084';
const SAND_EDGE = '#d6a46a';
const GRASS = ['#91a65b', '#76974d'];
const WOOD = '#86563e';
const DECK = '#a5774f';
const PLANK = '#9c6b47';
const PLANK_DARK = '#74492f';
const STILT = '#5f412d';
const IRON = '#3d3028';
const ROOF = ['#c6653d', '#ad5634'];
const RIDGE = '#8a3f27';
const LEAVES = ['#5fa84a', '#4f9a3f', '#6cb85a'];
const TRUNK = ['#9b7653', '#8a6747'];
const BUSH = ['#4f9a3f', '#6cb85a', '#3f8a3a'];
const GLOW = '#ffcf7a';

const H = LOOKOUT.height;
const OUTLINE = LOOKOUT.polygon;
const CX = OUTLINE.reduce((sum, [x]) => sum + x, 0) / OUTLINE.length;
const CZ = OUTLINE.reduce((sum, [, z]) => sum + z, 0) / OUTLINE.length;

const FLOOR = H + 0.85;
const WALL_BASE = FLOOR + 0.16;
const WALL_TOP = WALL_BASE + 1.85;
/** The hut's walls: centre, half extents, floor and eave heights. */
export const LOOKOUT_HUT = { x: 70.8, z: -30.85, halfWidth: 1.6, halfDepth: 1.2, floor: FLOOR, eave: WALL_TOP - 0.14 };

/** Adds a triangle wound so that it faces along `out`. */
function face(art, a, b, c, paint, value, out) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) art.tri(a, c, b, paint, value);
  else art.tri(a, b, c, paint, value);
}

/** The outline, cut into steps of about 1.6 units so the walls break into facets. */
function steppedOutline() {
  const points = [];
  OUTLINE.forEach(([x, z], i) => {
    const [nx, nz] = OUTLINE[(i + 1) % OUTLINE.length];
    const steps = Math.max(1, Math.round(Math.hypot(nx - x, nz - z) / 1.6));
    for (let s = 0; s < steps; s += 1) points.push([x + (nx - x) * s / steps, z + (nz - z) * s / steps]);
  });
  return points;
}

/** A flat sandy top, a sandy lip, two rock bands down to the waterline and a skirt under the sea. */
function mound(art) {
  const outline = steppedOutline();
  const ring = (spread, y, jitter, seed) => outline.map(([x, z]) => {
    const dx = x - CX, dz = z - CZ, d = Math.hypot(dx, dz);
    const reach = spread + (jitter ? (noise(x + seed, z - seed) - 0.5) * jitter : 0);
    const lift = jitter ? (noise(z + seed * 2, x) - 0.5) * 0.16 : 0;
    return [x + dx / d * reach, y + lift, z + dz / d * reach];
  });
  const rings = [
    ring(-0.75, H, 0, 0), ring(0, H - 0.16, 0, 0), ring(0.45, H * 0.55, 0.4, 3),
    ring(0.9, 0.02, 0.45, 7), ring(1.25, -1.5, 0, 0),
  ];
  const count = outline.length;
  const top = [CX, H, CZ];
  for (let i = 0; i < count; i += 1) {
    face(art, top, rings[0][i], rings[0][(i + 1) % count], SAND, 0.97 + 0.06 * noise(i, 1), [0, 1, 0]);
  }
  for (let band = 0; band < rings.length - 1; band += 1) {
    for (let i = 0; i < count; i += 1) {
      const j = (i + 1) % count;
      const a0 = rings[band][i], a1 = rings[band][j], b0 = rings[band + 1][i], b1 = rings[band + 1][j];
      const out = [(a0[0] + a1[0]) / 2 - CX, band === 0 ? 3 : 0.2, (a0[2] + a1[2]) / 2 - CZ];
      const paint = band === 0 ? SAND_EDGE : ROCKS[Math.floor(noise(i * 3 + band, band) * ROCKS.length)];
      // Wet rock darkens below the waterline.
      const value = band === 3 ? 0.78 : 0.92 + 0.12 * noise(i, band + 5);
      face(art, a0, b0, a1, paint, value, out);
      face(art, a1, b0, b1, paint, value * 0.97, out);
    }
  }
}

/** Boulders half in the water at the front-left foot, outcrops on the rim, tufts on the sand. */
function rocks(art) {
  art.rock(63.2, 0.25, -27.3, 1.05, 0.8, 0.9, ROCKS[1], 0.4);
  art.rock(65.2, 0.1, -25.85, 0.85, 0.62, 0.72, ROCKS[0], 1.3);
  art.rock(62.3, 0.05, -29.5, 0.62, 0.5, 0.6, ROCKS[3], 2.2);
  art.rock(66.8, 0, -25.6, 0.5, 0.36, 0.45, ROCKS[4], 0.9);
  for (const [x, z, r, k] of [[63.6, -30.6, 0.7, 0], [64.6, -27.6, 0.55, 2], [67.3, -26.7, 0.5, 4], [66.6, -35.2, 0.6, 1], [69.8, -34.6, 0.45, 3]]) {
    art.rock(x, H + 0.05, z, r * 1.2, r * 0.7, r, ROCKS[k], k);
  }
  for (const [x, z] of [[66.6, -29.1], [67.4, -33.2], [68.6, -28.2], [64.4, -32.6]]) {
    for (let n = 0; n < 3; n += 1) art.rock(x + n * 0.22, H + 0.12, z + (n % 2) * 0.18, 0.16, 0.3, 0.15, GRASS[n % 2], n);
  }
}

/** A palm on the west half leaning toward the hut, with a round bush at its foot. */
function palm(art) {
  const base = [65.3, H, -30.5];
  const heading = 0.28, lean = 1.9, height = 6, s = 1.35;
  let previous = base;
  for (let i = 1; i <= 7; i += 1) {
    const t = i / 7;
    const point = [base[0] + Math.cos(heading) * lean * t * t, H + height * t, base[2] + Math.sin(heading) * lean * t * t];
    art.beam(previous, point, 0.24 * (1.15 - 0.4 * (t - 1 / 7)), 0.24 * (1.15 - 0.4 * t), TRUNK[i % 2], 6);
    previous = point;
  }
  const top = previous;
  for (let k = 0; k < 8; k += 1) {
    const angle = k * 2 * Math.PI / 8 + noise(7, k) * 0.4;
    const length = (2.1 + noise(k, 7) * 0.6) * s;
    const direction = [Math.cos(angle), 0, Math.sin(angle)], side = [-Math.sin(angle), 0, Math.cos(angle)];
    const spine = [0, 0.35, 0.7, 1].map((u) => [
      top[0] + direction[0] * length * u,
      top[1] + 0.45 * s * Math.sin(u * Math.PI * 0.9) - 1.1 * s * u * u,
      top[2] + direction[2] * length * u,
    ]);
    const widths = [0.08, 0.46, 0.34, 0.02].map((w) => w * s);
    const at = (p, w) => p.map((v, i) => v + side[i] * w);
    for (let j = 0; j < 3; j += 1) {
      const l0 = at(spine[j], widths[j]), r0 = at(spine[j], -widths[j]);
      const l1 = at(spine[j + 1], widths[j + 1]), r1 = at(spine[j + 1], -widths[j + 1]);
      art.quad(l0, r0, r1, l1, LEAVES[k % LEAVES.length]);
      art.quad(l0, l1, r1, r0, LEAVES[k % LEAVES.length], 0.8);
    }
  }
  for (let c = 0; c < 3; c += 1) {
    const a = c * 2.1;
    art.rock(top[0] + 0.24 * Math.cos(a), top[1] - 0.22, top[2] + 0.24 * Math.sin(a), 0.16, 0.16, 0.16, '#6b4a2b');
  }
  art.rock(64.9, H + 0.35, -29.7, 0.75, 0.55, 0.7, BUSH[0], 0.3);
  art.rock(65.7, H + 0.3, -29.4, 0.55, 0.45, 0.5, BUSH[1], 1.1);
  art.rock(64.5, H + 0.25, -30.6, 0.5, 0.4, 0.5, BUSH[2], 2);
}

/** A plank hut on six stilts under a terracotta gable roof, its ridge running east-west. */
function hut(art, glow) {
  const { x: hx, z: hz, halfWidth: w, halfDepth: d, eave } = LOOKOUT_HUT;
  for (const dx of [-w, 0, w]) for (const dz of [-d, d]) {
    art.beam([hx + dx, H - 0.05, hz + dz], [hx + dx, FLOOR, hz + dz], 0.11, 0.1, STILT, 6);
  }
  for (const dx of [-w, w]) art.beam([hx + dx, H + 0.05, hz + d + 0.02], [hx, FLOOR - 0.05, hz + d + 0.02], 0.05, 0.05, STILT, 4);
  art.box(hx, FLOOR + 0.08, hz, 2 * w + 0.4, 0.16, 2 * d + 0.4, DECK);
  art.box(hx, (WALL_BASE + WALL_TOP) / 2, hz, 2 * w, WALL_TOP - WALL_BASE, 2 * d, PLANK);
  for (let y = WALL_BASE + 0.28; y < WALL_TOP - 0.1; y += 0.28) {
    art.box(hx, y, hz + d + 0.005, 2 * w, 0.04, 0.02, PLANK_DARK);
    for (const side of [-1, 1]) art.box(hx + side * (w + 0.005), y, hz, 0.02, 0.04, 2 * d, PLANK_DARK);
  }
  for (const dx of [-w, w]) for (const dz of [-d, d]) {
    art.box(hx + dx, (WALL_BASE + WALL_TOP) / 2, hz + dz, 0.16, WALL_TOP - WALL_BASE, 0.16, PLANK_DARK);
  }
  // A door on the pier side, a lit window toward the bay.
  art.box(hx + w + 0.02, WALL_BASE + 0.7, hz + 0.45, 0.05, 1.4, 0.7, '#563f32');
  art.box(hx - 0.5, WALL_BASE + 1, hz + d + 0.03, 0.95, 0.8, 0.05, '#5a4234');
  art.box(hx - 0.5, WALL_BASE + 0.55, hz + d + 0.12, 1.05, 0.08, 0.2, '#5a4234');
  glow.box(hx - 0.5, WALL_BASE + 1, hz + d + 0.06, 0.7, 0.56, 0.03, GLOW);

  const west = hx - w - 0.38, east = hx + w + 0.38, ridge = WALL_TOP + 1.45, reach = d + 0.45;
  for (const side of [1, -1]) {
    const zEave = hz + side * reach;
    const paint = ROOF[side > 0 ? 0 : 1];
    // In strips under a unit wide: the occlusion grid is raised from vertices, so a slope of two
    // long triangles would leave the cells under the middle of the roof empty.
    const strips = Math.ceil((east - west) / 0.9);
    for (let i = 0; i < strips; i += 1) {
      const x0 = west + (east - west) * i / strips, x1 = west + (east - west) * (i + 1) / strips;
      face(art, [x0, eave, zEave], [x1, eave, zEave], [x1, ridge, hz], paint, 1, [0, 1, side]);
      face(art, [x0, eave, zEave], [x1, ridge, hz], [x0, ridge, hz], paint, 1, [0, 1, side]);
    }
    // The underside of the overhang.
    face(art, [west, eave - 0.12, zEave], [east, eave - 0.12, zEave], [east, ridge - 0.12, hz], paint, 0.55, [0, -1, -side]);
    face(art, [west, eave - 0.12, zEave], [east, ridge - 0.12, hz], [west, ridge - 0.12, hz], paint, 0.55, [0, -1, -side]);
    art.box(hx, eave - 0.06, zEave, east - west, 0.12, 0.08, RIDGE);
  }
  for (const end of [west, east]) {
    const out = end > hx ? 1 : -1;
    face(art, [end, eave, hz - reach], [end, eave, hz + reach], [end, ridge, hz], RIDGE, 0.9, [out, 0, 0]);
    const inner = end - out * 0.12;
    face(art, [inner, eave - 0.12, hz - reach], [inner, eave - 0.12, hz + reach], [inner, ridge - 0.12, hz], RIDGE, 0.6, [-out, 0, 0]);
  }
  for (const side of [-1, 1]) {
    const x = hx + side * w;
    face(art, [x, WALL_TOP, hz - d], [x, WALL_TOP, hz + d], [x, ridge - 0.1, hz], PLANK, 0.95, [side, 0, 0]);
  }
  art.beam([west - 0.05, ridge + 0.02, hz], [east + 0.05, ridge + 0.02, hz], 0.1, 0.1, RIDGE, 6);

  // The lantern on a braced bracket, on the pier side.
  const lx = hx + w + 0.85, lz = hz + d - 0.1, arm = WALL_TOP - 0.1;
  art.beam([hx + w, arm, lz], [lx + 0.08, arm, lz], 0.06, 0.06, WOOD, 6);
  art.beam([hx + w, arm - 0.55, lz], [hx + w + 0.55, arm - 0.02, lz], 0.04, 0.04, WOOD, 4);
  art.beam([lx, arm, lz], [lx, arm - 0.28, lz], 0.02, 0.02, IRON, 4);
  art.beam([lx, arm - 0.28, lz], [lx, arm - 0.44, lz], 0.05, 0.26, IRON, 6);
  art.box(lx, arm - 1, lz, 0.4, 0.07, 0.4, IRON);
  for (const dx of [-0.17, 0.17]) for (const dz of [-0.17, 0.17]) art.box(lx + dx, arm - 0.72, lz + dz, 0.045, 0.5, 0.045, IRON);
  glow.box(lx, arm - 0.72, lz, 0.3, 0.46, 0.3, GLOW);
}

/** A porch off the hut, a step down, and the pier east to the dock on posts. */
function pier(art) {
  const { minX, maxX, minZ, maxZ } = PIERS.find((p) => p.name === 'lookout-pier');
  const top = 1.3, mid = (minZ + maxZ) / 2, span = maxZ - minZ;
  const { x: hx, halfWidth: w } = LOOKOUT_HUT;
  art.box(hx + w + 0.55, FLOOR + 0.08, mid, 0.9, 0.16, span, DECK, 0.95);
  art.box(73.35, (FLOOR + top) / 2 + 0.05, mid, 0.55, 0.12, span * 0.9, DECK, 0.9);
  art.box(73.35, (FLOOR + top) / 2 - 0.35, mid, 0.5, 0.7, span * 0.7, STILT, 0.8);
  const planks = Math.ceil((maxX - minX) / 0.32);
  for (let i = 0; i < planks; i += 1) {
    const x = minX + (i + 0.5) * (maxX - minX) / planks;
    art.box(x, top - 0.05, mid, (maxX - minX) / planks - 0.035, 0.1, span, DECK, 0.86 + 0.18 * noise(i, 31));
  }
  for (let x = minX + 0.4; x <= maxX - 0.3; x += 1.5) {
    for (const z of [minZ + 0.12, maxZ - 0.12]) art.beam([x, -1.5, z], [x, top + 0.15, z], 0.12, 0.11, WOOD, 6);
  }
  for (const z of [minZ + 0.12, maxZ - 0.12]) {
    art.beam([maxX - 0.15, -1.5, z], [maxX - 0.15, top + 0.95, z], 0.14, 0.13, WOOD, 6);
    art.box(maxX - 0.15, top + 0.99, z, 0.32, 0.07, 0.32, PLANK_DARK);
  }
  art.beam([maxX - 0.15, top + 0.7, minZ + 0.12], [maxX - 0.15, top + 0.7, maxZ - 0.12], 0.035, 0.035, '#d8c49a', 4);
}

/**
 * The islet's pieces in world coordinates, and its glowing window and lantern.
 * The hut and the palm stand on the sand, so they carry its height for contact shade.
 */
export function lookoutParts() {
  const builders = { mound: new Builder(), rocks: new Builder(), hut: new Builder(), palm: new Builder(), pier: new Builder() };
  const glow = new Builder();
  mound(builders.mound);
  rocks(builders.rocks);
  hut(builders.hut, glow);
  palm(builders.palm);
  pier(builders.pier);
  const ground = { hut: H, palm: H };
  return {
    pieces: Object.entries(builders).map(([name, art]) => ({ name, geometry: art.finish(), ground: ground[name] })),
    glow,
    glowAt: [0, 0, 0, 0],
  };
}
