import { groundHeightAt } from '../../game/island.js';
import { Builder, noise } from './primitives.js';

const LEAVES = ['#5fa84a', '#4f9a3f', '#6cb85a'];
const CROWNS = ['#3f9d55', '#6cbf4f', '#2f7d4a'];
const TRUNK = ['#9b7653', '#8a6747'];

const along = (a, b, s) => a.map((n, i) => n + b[i] * s);

/** A palm: a leaning trunk in six rings and seven drooping fronds, both faces drawn. */
function palm(art, s, seed) {
  const lean = 0.5 + noise(seed, 3) * 0.7;
  const heading = noise(seed, 7) * Math.PI * 2;
  const height = 4.2 * s;
  let previous = [0, 0, 0];
  for (let i = 1; i <= 6; i += 1) {
    const t = i / 6;
    const point = [Math.cos(heading) * lean * t * t, height * t, Math.sin(heading) * lean * t * t];
    art.beam(previous, point, 0.21 * s * (1.2 - 0.4 * (t - 1 / 6)), 0.21 * s * (1.2 - 0.4 * t), TRUNK[i % 2], 6);
    previous = point;
  }
  const top = previous;
  for (let k = 0; k < 7; k += 1) {
    const angle = k * 2 * Math.PI / 7 + noise(seed, k) * 0.45;
    const length = (1.9 + noise(k, seed) * 0.6) * s;
    const direction = [Math.cos(angle), 0, Math.sin(angle)];
    const side = [-Math.sin(angle), 0, Math.cos(angle)];
    const points = [0, 0.35, 0.7, 1].map((u) => [
      top[0] + direction[0] * length * u,
      top[1] + 0.4 * s * Math.sin(u * Math.PI * 0.9) - 1.0 * s * u * u,
      top[2] + direction[2] * length * u,
    ]);
    const widths = [0.08, 0.44, 0.34, 0.02].map((w) => w * s);
    const colour = LEAVES[k % LEAVES.length];
    for (let j = 0; j < 3; j += 1) {
      const l0 = along(points[j], side, widths[j]), r0 = along(points[j], side, -widths[j]);
      const l1 = along(points[j + 1], side, widths[j + 1]), r1 = along(points[j + 1], side, -widths[j + 1]);
      art.quad(l0, r0, r1, l1, colour);
      art.quad(l0, l1, r1, r0, colour, 0.8);
    }
  }
  for (let c = 0; c < 3; c += 1) {
    const a = c * 2.1 + seed;
    art.rock(top[0] + 0.22 * Math.cos(a), top[1] - 0.2, top[2] + 0.22 * Math.sin(a), 0.13 * s, 0.13 * s, 0.13 * s, '#6b4a2b');
  }
}

/** A round tree: a short trunk under three to five faceted blobs. */
function round(art, s, seed) {
  art.beam([0, 0, 0], [0, 1.2 * s, 0], 0.17 * s, 0.12 * s, '#7a5a3f', 5);
  const blobs = 3 + Math.floor(noise(seed, 1) * 3);
  for (let i = 0; i < blobs; i += 1) {
    const a = i * 2.1 + noise(seed, i);
    const r = (0.8 + noise(i, seed) * 0.6) * s;
    const spread = i === 0 ? 0 : 0.65 * s;
    art.rock(Math.cos(a) * spread, (1.7 + noise(seed, i + 4) * 0.8) * s, Math.sin(a) * spread, r, r * 0.85, r, CROWNS[i % CROWNS.length], a);
  }
}

export function buildTree(tree) {
  const art = new Builder();
  const seed = tree.x * 3 + tree.z;
  if (tree.kind === 'palm') palm(art, tree.scale, seed);
  else round(art, tree.scale, seed);
  const ground = groundHeightAt(tree.x, tree.z);
  const solid = art.finish(tree.x, ground, tree.z, 0);
  solid.userData.ground = ground;
  return { solid };
}
