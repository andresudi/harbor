import { ShapeUtils, Vector2 } from 'three';
import { EASTERN_SKERRIES, SEA_STACK, TERRACES, WESTERN_ISLETS } from '../../game/island.js';
import { contactShade } from '../../game/shade.js';
import { Builder, noise } from './primitives.js';

const CELL_SIZE = 20;
const rocks = ['#bb693c', '#cb7849', '#b7673e', '#cc7b49', '#bc6b42', '#b1653c'];
const skerrySand = { stonePalette: ['#a89476', '#bca47c', '#a99b84'], scatter: false };
const toVectors = points => points.map(([x, z]) => new Vector2(x, z));

// Clip cap triangles at tile boundaries. A broad terrace must fade only along the sightline.
function clip(points, axis, limit, sign) {
  const result = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const insideA = sign * (a[axis] - limit) >= 0;
    const insideB = sign * (b[axis] - limit) >= 0;
    if (insideA) result.push(a);
    if (insideA !== insideB) {
      const t = (limit - a[axis]) / (b[axis] - a[axis]);
      result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return result;
}

function terraceParts({ polygon, height }, base, hole, name, sand, { stonePalette = rocks, scatter = true } = {}) {
  const builders = new Map();
  function cell(ix, iz) {
    const key = ix + ',' + iz;
    if (!builders.has(key)) builders.set(key, new Builder());
    return builders.get(key);
  }
  const at = (x, z) => cell(Math.floor(x / CELL_SIZE), Math.floor(z / CELL_SIZE));
  const vertices = [...polygon, ...hole];
  const faces = ShapeUtils.triangulateShape(toVectors(polygon), hole.length ? [toVectors(hole)] : []);
  for (const face of faces) {
    const points = face.map(i => vertices[i]);
    const xs = points.map(p => Math.floor(p[0] / CELL_SIZE));
    const zs = points.map(p => Math.floor(p[1] / CELL_SIZE));
    for (let ix = Math.min(...xs); ix <= Math.max(...xs); ix++) {
      for (let iz = Math.min(...zs); iz <= Math.max(...zs); iz++) {
        let clipped = clip(points, 0, ix * CELL_SIZE, 1);
        clipped = clip(clipped, 0, (ix + 1) * CELL_SIZE, -1);
        clipped = clip(clipped, 1, iz * CELL_SIZE, 1);
        clipped = clip(clipped, 1, (iz + 1) * CELL_SIZE, -1);
        const points3D = clipped.map(([x, z]) => [x, height, z]);
        for (let j = 2; j < points3D.length; j++) cell(ix, iz).tri(points3D[0], points3D[j], points3D[j - 1], sand);
      }
    }
  }

  const winding = Math.sign(ShapeUtils.area(toVectors(polygon)));
  polygon.forEach(([x1, z1], i) => {
    const [x2, z2] = polygon[(i + 1) % polygon.length];
    const dx = x2 - x1, dz = z2 - z1, length = Math.hypot(dx, dz);
    const nx = winding * dz / length, nz = -winding * dx / length;
    const count = Math.ceil(length / 2.5);
    // Tall walls get more rows of facets: one per ~2.4 units of height, at least two.
    const rows = Math.max(2, Math.round((height - base) / 2.4));
    const section = j => {
      const t = j / count, x = x1 + t * dx, z = z1 + t * dz;
      const rough = noise(x, z);
      const ends = j === 0 || j === count;
      const lip = height - 0.22 - 0.16 * rough;
      const points = [[x, base, z]];
      for (let r = 1; r < rows; r++) {
        const offset = ends ? 0 : (noise(x + r * 1.7, z - r * 2.3) - 0.35) * 0.65;
        const y = base + (lip - base) * (r + 0.13 * (rough - 0.5)) / rows;
        points.push([x + nx * offset, y, z + nz * offset]);
      }
      const offset = ends ? 0 : (rough - 0.35) * 0.65 * 0.4;
      points.push([x + nx * offset, lip, z + nz * offset], [x, height, z]);
      return points;
    };
    for (let j = 0; j < count; j++) {
      const a = section(j), b = section(j + 1);
      const x = (a[0][0] + b[0][0]) / 2, z = (a[0][2] + b[0][2]) / 2;
      const art = at(x, z);
      function facet(p, q, r, paint, value) {
        if (winding > 0) art.tri(q, p, r, paint, value);
        else art.tri(p, q, r, paint, value);
      }
      for (let k = 0; k < a.length - 1; k++) {
        const stone = stonePalette[Math.floor(noise(i + k * 5, j) * stonePalette.length)];
        const paint = k === a.length - 2 ? sand : stone;
        const value = k === 0 ? (0.3 + 0.7 * contactShade(0, 0)) : 1;
        facet(a[k], b[k], a[k + 1], paint, value);
        facet(b[k], b[k + 1], a[k + 1], paint, value * 0.96);
      }
      // Boulders and grasses break the outer silhouette and soften the foot of each bluff.
      if (scatter && noise(i + height, j + 2) > 0.55) {
        const s = 0.35 + noise(x, z) * 0.8;
        const foot = base < 0 ? -0.02 : base + 0.12;
        art.rock(x + nx * 0.48, foot, z + nz * 0.48, s * 1.2, s * 0.72, s * 0.88, '#bb855e', i);
      }
      if (scatter && noise(i + 2, j - height) > 0.71) {
        for (let n = 0; n < 4; n++) {
          const tx = x - nx * (0.28 + 0.12 * n), tz = z - nz * 0.45;
          const h = 0.3 + noise(n, x) * 0.5;
          art.rock(tx, height + h * 0.25, tz, h * 0.68, h, h * 0.64, n % 2 ? '#76974d' : '#91a65b', n);
        }
      }
    }
  });
  return [...builders].flatMap(([cellId, art]) => {
    const solid = art.finish();
    if (!solid) return [];
    solid.userData.shaded = true;
    return [{ name, cellId, solid }];
  });
}

export function buildTerrain() {
  const parts = TERRACES.flatMap((level, i) => terraceParts(level, i ? TERRACES[i - 1].height : -2,
    TERRACES[i + 1]?.polygon ?? [], 'terrace-' + i, i ? '#dca16a' : '#e6c08a'));
  return [...parts, ...terraceParts(SEA_STACK, -2, [], 'sea-stack', '#dfac77'),
    ...WESTERN_ISLETS.flatMap(islet => terraceParts(islet, -0.95, [], islet.name, '#e6c08a')),
    ...EASTERN_SKERRIES.flatMap(islet => terraceParts(islet, -0.45, [], islet.name, '#e3cd9e', skerrySand))];
}
