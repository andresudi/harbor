import { describe, expect, test } from 'vitest';
import { DirectionalLight, Vector3 } from 'three';
import { distanceToPolygon, insidePolygon } from '../../src/game/geometry2d.js';
import { COAST, LOOKOUT, PIERS } from '../../src/game/island.js';
import { sightlineBlockers } from '../../src/game/occlusion.js';
import { createCameraRig } from '../../src/world/cameraRig.js';
import { HEIGHT_GRID, buildHeightGrid, mergeIntoChunks } from '../../src/world/island/chunks.js';
import { SUN, camera as view } from '../../src/world/island/kit.js';
import { buildLandmark } from '../../src/world/island/landmarks.js';
import { LOOKOUT_HUT, lookoutParts } from '../../src/world/island/lookoutMesh.js';
import { SHORE_FIELD, shorePolygons } from '../../src/world/island/water.js';

const H = LOOKOUT.height;
const pier = PIERS.find((p) => p.name === 'lookout-pier');
const centre = LOOKOUT.polygon
  .reduce(([x, z], [px, pz]) => [x + px, z + pz], [0, 0])
  .map((n) => n / LOOKOUT.polygon.length);
const parts = lookoutParts();
const piece = (name) => parts.pieces.find((p) => p.name === name).geometry;

function vertices(geometry) {
  const position = geometry.getAttribute('position');
  return Array.from({ length: position.count }, (_, i) => ({ x: position.getX(i), y: position.getY(i), z: position.getZ(i) }));
}

/** Triangles with their unit normal, centroid, area and mean colour. */
function triangles(geometry) {
  const points = vertices(geometry);
  const colour = geometry.getAttribute('color');
  const out = [];
  for (let i = 0; i < points.length; i += 3) {
    const [a, b, c] = points.slice(i, i + 3);
    const e1 = [b.x - a.x, b.y - a.y, b.z - a.z], e2 = [c.x - a.x, c.y - a.y, c.z - a.z];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const length = Math.hypot(...n) || 1;
    const tone = [0, 1, 2].map((k) => (colour.getComponent(i, k) + colour.getComponent(i + 1, k) + colour.getComponent(i + 2, k)) / 3);
    out.push({
      a, b, c, normal: n.map((v) => v / length), area: length / 2, tone,
      centroid: { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 },
    });
  }
  return out;
}

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const polygonArea = LOOKOUT.polygon.reduce((sum, [x, z], i) => {
  const [nx, nz] = LOOKOUT.polygon[(i + 1) % LOOKOUT.polygon.length];
  return sum + (x * nz - nx * z) / 2;
}, 0);
const nearOutline = ({ x, z }, reach) => insidePolygon(LOOKOUT.polygon, [x, z]) || distanceToPolygon(LOOKOUT.polygon, [x, z]) <= reach;

describe('lookout islet sculpture', () => {
  test('the mound tops out flat at the islet height on sand, and its skirt reaches under the sea', () => {
    const mound = piece('mound');
    const points = vertices(mound);
    expect(Math.max(...points.map((p) => p.y))).toBeLessThanOrEqual(H + 0.05);
    expect(Math.min(...points.map((p) => p.y))).toBeLessThanOrEqual(-1.2);
    for (const p of points.filter((q) => q.y >= H - 0.01)) {
      expect(insidePolygon(LOOKOUT.polygon, [p.x, p.z]), `${p.x.toFixed(2)},${p.z.toFixed(2)}`).toBe(true);
    }
    const flatTop = triangles(mound).filter((t) => t.normal[1] > 0.99 && [t.a, t.b, t.c].every((p) => Math.abs(p.y - H) < 1e-3));
    expect(flatTop.reduce((sum, t) => sum + t.area, 0)).toBeGreaterThan(0.6 * Math.abs(polygonArea));
    for (const p of points) expect(nearOutline(p, 2), `${p.x.toFixed(2)},${p.z.toFixed(2)}`).toBe(true);
  });

  test('the mound walls face outward and the sand top is lighter than the rock', () => {
    const all = triangles(piece('mound'));
    const walls = all.filter((t) => Math.abs(t.normal[1]) < 0.9);
    expect(walls.length).toBeGreaterThan(40);
    for (const t of walls) {
      const out = t.normal[0] * (t.centroid.x - centre[0]) + t.normal[2] * (t.centroid.z - centre[1]);
      expect(out).toBeGreaterThan(0);
      expect(t.tone[0]).toBeGreaterThan(t.tone[1]);
      expect(t.tone[1]).toBeGreaterThan(t.tone[2]);
    }
    const top = all.filter((t) => t.normal[1] > 0.99);
    const mean = (list) => list.reduce((s, t) => s + luminance(t.tone), 0) / list.length;
    expect(mean(top)).toBeGreaterThan(mean(walls));
  });

  test('loose boulders sit at the foot, half in the water, and on the rim', () => {
    const points = vertices(piece('rocks'));
    expect(Math.min(...points.map((p) => p.y))).toBeLessThan(0);
    expect(Math.max(...points.map((p) => p.y))).toBeLessThan(H + 0.7);
    for (const p of points) expect(nearOutline(p, 2.2), `${p.x.toFixed(2)},${p.z.toFixed(2)}`).toBe(true);
  });

  test('the hut stands on the islet on stilts, under a terracotta gable roof', () => {
    const hut = piece('hut');
    const points = vertices(hut);
    const span = (key) => Math.max(...points.map((p) => p[key])) - Math.min(...points.map((p) => p[key]));
    // Roof overhang and the lantern bracket included.
    expect(span('x')).toBeGreaterThan(3.6);
    expect(span('x')).toBeLessThan(5);
    expect(span('z')).toBeGreaterThan(2.9);
    expect(span('z')).toBeLessThan(3.6);
    const top = Math.max(...points.map((p) => p.y)) - H;
    expect(top).toBeGreaterThan(3.4);
    expect(top).toBeLessThan(4.6);
    expect(Math.abs(Math.min(...points.map((p) => p.y)) - H)).toBeLessThanOrEqual(0.051);
    // The floor stands clear of the sand on its stilts.
    expect(LOOKOUT_HUT.floor - H).toBeGreaterThan(0.6);
    for (const p of points.filter((q) => q.y < LOOKOUT_HUT.eave)) {
      expect(insidePolygon(LOOKOUT.polygon, [p.x, p.z]), `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).toBe(true);
    }
    // The roof slopes are the large up-facing triangles above the eaves.
    // (The wall top under the roof faces straight up; the slopes face the bay and the cliffs.)
    const slopes = triangles(hut).filter((t) => t.normal[1] > 0.5 && Math.abs(t.normal[2]) > 0.3
      && t.centroid.y > LOOKOUT_HUT.eave && t.area > 0.3);
    expect(slopes.length).toBeGreaterThanOrEqual(4);
    expect(new Set(slopes.map((t) => Math.sign(t.normal[2]))).size, 'both slopes').toBe(2);
    for (const { tone: [r, g, b] } of slopes) {
      expect(r).toBeGreaterThan(0.3);
      expect(g / r).toBeGreaterThan(0.15);
      expect(g / r).toBeLessThan(0.5);
      expect(b / r).toBeLessThan(0.25);
    }
  });

  test('the window faces the bay and the lantern hangs on the pier side', () => {
    const glow = vertices(parts.glow.finish(...parts.glowAt));
    const mid = (list, key) => list.reduce((s, p) => s + p[key], 0) / list.length;
    const window = glow.filter((p) => p.x < LOOKOUT_HUT.x);
    const lantern = glow.filter((p) => p.x > LOOKOUT_HUT.x + LOOKOUT_HUT.halfWidth);
    expect(window.length).toBeGreaterThan(0);
    expect(lantern.length).toBeGreaterThan(0);
    expect(Math.abs(mid(window, 'z') - (LOOKOUT_HUT.z + LOOKOUT_HUT.halfDepth))).toBeLessThan(0.15);
    expect(mid(window, 'y')).toBeGreaterThan(LOOKOUT_HUT.floor);
    const out = mid(lantern, 'x') - (LOOKOUT_HUT.x + LOOKOUT_HUT.halfWidth);
    expect(out).toBeGreaterThan(0.4);
    expect(out).toBeLessThan(1.2);
    expect(mid(lantern, 'y')).toBeGreaterThan(LOOKOUT_HUT.floor);
  });

  test('the palm grows from the west half of the islet and leans toward the hut', () => {
    const points = vertices(piece('palm'));
    const low = Math.min(...points.map((p) => p.y));
    const base = points.filter((p) => p.y < low + 0.05);
    for (const p of base) {
      expect(insidePolygon(LOOKOUT.polygon, [p.x, p.z])).toBe(true);
      expect(p.x).toBeLessThan(centre[0]);
    }
    const height = Math.max(...points.map((p) => p.y)) - H;
    expect(height).toBeGreaterThan(5.5);
    expect(height).toBeLessThan(8);
    const byHeight = [...points].sort((a, b) => b.y - a.y);
    const crown = byHeight.slice(0, Math.ceil(points.length / 10));
    const trunkFoot = points.filter((p) => p.y < H + 0.3);
    const meanX = (list) => list.reduce((s, p) => s + p.x, 0) / list.length;
    expect(meanX(crown)).toBeGreaterThan(meanX(trunkFoot) + 0.8);
  });

  test('the pier deck spans the pier on posts into the sea, with taller posts at its end', () => {
    const points = vertices(piece('pier'));
    // The deck is the level, inside the pier, with the most upward-facing area; post caps are tiny.
    const levels = new Map();
    for (const t of triangles(piece('pier'))) {
      const { x, y, z } = t.centroid;
      if (t.normal[1] < 0.99 || x < pier.minX || x > pier.maxX || z < pier.minZ || z > pier.maxZ) continue;
      const key = y.toFixed(2);
      levels.set(key, (levels.get(key) ?? 0) + t.area);
    }
    const deckTop = Number([...levels].sort((a, b) => b[1] - a[1])[0][0]);
    expect(deckTop).toBeGreaterThan(0.9);
    expect(deckTop).toBeLessThanOrEqual(H);
    for (const p of points.filter((q) => Math.abs(q.y - deckTop) < 0.11)) {
      expect(p.x).toBeGreaterThan(pier.minX - 0.3);
      expect(p.x).toBeLessThan(pier.maxX + 0.3);
      expect(p.z).toBeGreaterThan(pier.minZ - 0.3);
      expect(p.z).toBeLessThan(pier.maxZ + 0.3);
    }
    expect(Math.min(...points.map((p) => p.y))).toBeLessThanOrEqual(-1.2);
    const endPosts = points.filter((p) => p.x > pier.maxX - 0.6 && p.y > deckTop + 0.8);
    expect(endPosts.filter((p) => p.z < (pier.minZ + pier.maxZ) / 2).length).toBeGreaterThan(0);
    expect(endPosts.filter((p) => p.z > (pier.minZ + pier.maxZ) / 2).length).toBeGreaterThan(0);
  });

  test('the islet costs at most 4,000 triangles', () => {
    const count = (geometry) => geometry.getAttribute('position').count / 3;
    const total = parts.pieces.reduce((sum, p) => sum + count(p.geometry), 0) + count(parts.glow.finish(...parts.glowAt));
    expect(total).toBeLessThanOrEqual(4000);
  });
});

describe('the world reaches the islet', () => {
  const pierCorners = [[pier.minX, pier.minZ], [pier.maxX, pier.minZ], [pier.maxX, pier.maxZ], [pier.minX, pier.maxZ]];

  test("the shore field reaches past the islet's shallows", () => {
    const { x, z, size, cells, maxDistance } = SHORE_FIELD;
    const covers = ([px, pz]) => px - maxDistance >= x - size / 2 && px + maxDistance <= x + size / 2
      && pz - maxDistance >= z - size / 2 && pz + maxDistance <= z + size / 2;
    for (const point of [...LOOKOUT.polygon, ...pierCorners, ...COAST]) expect(covers(point), `${point}`).toBe(true);
    expect(size / cells).toBeLessThanOrEqual(0.36);
    expect(shorePolygons()).toContain(LOOKOUT.polygon);
  });

  test('the occlusion grid covers the islet and the pier', () => {
    const { minX, minZ, cols, rows, cell } = HEIGHT_GRID;
    const maxX = minX + cols * cell, maxZ = minZ + rows * cell;
    for (const [x, z] of [...LOOKOUT.polygon, ...pierCorners]) {
      expect(x - 1 >= minX && x + 1 <= maxX && z - 1 >= minZ && z + 1 <= maxZ, `${x},${z}`).toBe(true);
    }
    // The island it covered before.
    expect(minX).toBeLessThanOrEqual(-60);
    expect(maxX).toBeGreaterThanOrEqual(65);
    expect(minZ).toBeLessThanOrEqual(-92);
    expect(maxZ).toBeGreaterThanOrEqual(-2);
  });

  test('a boat just behind the hut is seen through it: the whole roof stands in the occlusion grid', () => {
    const grid = buildHeightGrid(mergeIntoChunks([buildLandmark('lookout')]));
    for (const x of [70.4, 70.8, 71.2]) {
      // Further back than -37.6 the sightline to the hull clears the ridge.
      for (const z of [-37.0, -37.4]) {
        const rig = createCameraRig(1.6, view);
        rig.follow({ x, z }, 0, true);
        const blockers = sightlineBlockers(grid, rig.camera.position, [{ x, y: 0.6, z }, { x, y: 2.2, z }]);
        expect(blockers.length, `${x},${z}`).toBeGreaterThan(0);
      }
    }
  });

  test("the islet lies inside the sun's shadow map, which keeps its size", () => {
    expect(SUN.extent).toBe(70);
    const sun = new DirectionalLight('#fff', 1);
    sun.position.set(...SUN.position);
    sun.target.position.set(...SUN.target);
    Object.assign(sun.shadow.camera, { left: -SUN.extent, right: SUN.extent, top: SUN.extent, bottom: -SUN.extent, near: 1, far: SUN.far });
    sun.shadow.camera.updateProjectionMatrix();
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    const xs = [...LOOKOUT.polygon, ...pierCorners].map((p) => p[0]), zs = [...LOOKOUT.polygon, ...pierCorners].map((p) => p[1]);
    for (const x of [Math.min(...xs), Math.max(...xs)]) for (const z of [Math.min(...zs), Math.max(...zs)]) for (const y of [-1.5, 9]) {
      const v = new Vector3(x, y, z).applyMatrix4(sun.shadow.matrix);
      expect([v.x, v.y, v.z].every((n) => n >= 0 && n <= 1), `${x},${y},${z}`).toBe(true);
    }
  });
});
