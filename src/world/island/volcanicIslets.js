import { Mesh, MeshBasicMaterial } from 'three';
import { fogTheFootOnly, painter } from './backdrop.js';

// Each islet is one massif: a crest of peaks and saddles running along its length, with flanks
// broken into spurs and ravines. West of the volcano a long massif and a low ridge that runs off
// the left of the offshore view; in the channel toward the village a low two-peaked skerry with
// open water on both sides. All their shores sit beyond the sailing area, near the volcano's depth.
// `crest` lists [u, height] along the length, u from -1 to 1, height as a fraction of `height`.
const MASSIFS = [
  { x: -214, z: -174, rx: 13, rz: 5.5, height: 2.5, yaw: 0.04, seed: 3,
    crest: [[-1, 0], [-0.6, 0.55], [-0.25, 0.9], [0.1, 0.7], [0.45, 1], [0.8, 0.45], [1, 0]] },
  { x: -177, z: -166, rx: 27, rz: 9.5, height: 7.2, yaw: -0.05, seed: 11,
    crest: [[-1, 0], [-0.74, 0.34], [-0.5, 0.6], [-0.32, 0.52], [-0.1, 1], [0.14, 0.62], [0.36, 0.68],
      [0.56, 0.4], [0.74, 0.44], [0.9, 0.2], [1, 0]] },
  { x: -42.3, z: -150, rx: 5.3, rz: 3.4, height: 3.9, yaw: -0.12, seed: 29,
    crest: [[-1, 0], [-0.75, 0.45], [-0.45, 0.8], [-0.2, 1], [0.05, 0.92], [0.3, 0.62], [0.5, 0.5],
      [0.68, 0.58], [0.86, 0.3], [1, 0]] },
];

// Across each column, back shore to front shore: where the row sits (fraction of the half-width)
// and how high (fraction of the crest), for a spur and for a ravine. The shore rows, and every row
// at the two tips, sit below the wave troughs so the water cuts a clean, continuous shoreline.
// Only the front lower flank (`ledge`) is broken into uneven steps.
const SHORE_Y = -0.4;
const ROWS = [
  { v: [-1, -1], h: null },
  { v: [-0.62, -0.5], h: [0.5, 0.38] },
  { v: [0, 0], h: [1, 1] },
  { v: [0.46, 0.3], h: [0.74, 0.52] },
  { v: [0.8, 0.66], h: [0.34, 0.18], ledge: true },
  { v: [1, 1], h: null },
];

// Grey-violet basalt, lit to dark. The sun is the volcano's, low in the west, so the two read as one light.
const BASALT = ['#8a8aa6', '#8384a1', '#7c7e9b', '#767896', '#707391', '#6a6e8c', '#646887'];
const SUN = [-0.8, 0.35, 0.45].map((n) => n / Math.hypot(0.8, 0.35, 0.45));

const hash = (a, b) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function addMassif(paint, { x, z, rx, rz, height, yaw, seed, crest }) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const point = (u, v, y) => ({ x: x + u * rx * cos + v * rz * sin, y, z: z - u * rx * sin + v * rz * cos });
  const grid = crest.map(([u, top], col) => {
    // A ravine runs down from every saddle, a column lower than both its neighbours.
    const ravine = col > 0 && col < crest.length - 1 && top < crest[col - 1][1] && top < crest[col + 1][1];
    const half = 0.3 + 0.7 * Math.sqrt(Math.max(0, 1 - u * u));
    const wobble = (hash(seed, col) - 0.5) * 0.24;
    return ROWS.map(({ v, h, ledge }) => {
      const across = (ravine ? v[1] : v[0]) * half + (v[0] === 0 ? wobble * half : 0);
      const step = ledge ? 0.75 + hash(col, seed) * 0.5 : 1;
      const y = h === null || top === 0 ? SHORE_Y : Math.max(SHORE_Y, top * height * (ravine ? h[1] : h[0]) * step);
      return point(u, across, y);
    });
  });
  for (let col = 0; col + 1 < grid.length; col++) {
    for (let row = 0; row + 1 < ROWS.length; row++) {
      const a = grid[col][row], b = grid[col + 1][row], c = grid[col + 1][row + 1], d = grid[col][row + 1];
      // Alternate the diagonal so the facets do not line up into stripes.
      const pair = hash(seed + col, row) > 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
      for (const [p, q, r] of pair) facet(paint, p, q, r, hash(col * 7 + seed, row * 3));
    }
  }
}

function facet(paint, p, q, r, jitter) {
  const e1 = [q.x - p.x, q.y - p.y, q.z - p.z], e2 = [r.x - p.x, r.y - p.y, r.z - p.z];
  let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const size = Math.hypot(...n);
  if (size < 1e-6) return;
  // Face up and outward, so the material's back-face culling keeps the visible side.
  if (n[1] < 0) { [q, r] = [r, q]; n = n.map((k) => -k); }
  const light = (n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) / size;
  const shade = 1 - (light + 0.15) / 1.05 + (jitter - 0.5) * 0.3;
  paint.tri(p, q, r, BASALT[Math.min(BASALT.length - 1, Math.max(0, Math.floor(shade * BASALT.length)))]);
}

export function buildVolcanicIslets() {
  const paint = painter();
  for (const massif of MASSIFS) addMassif(paint, massif);
  const material = new MeshBasicMaterial({ vertexColors: true });
  fogTheFootOnly(material, 'volcanic-islets', 1.5);
  const mesh = new Mesh(paint.finish(), material);
  mesh.name = 'volcanic-islets';
  return mesh;
}
