import { test, expect, vi } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { planIsland, footprint, RESERVED } from '../../src/game/islandPlan.js';
import { rectsOverlap } from '../../src/game/geometry2d.js';
import { TERRACES, groundHeightAt, isWater } from '../../src/game/island.js';
import { buildStairs } from '../../src/world/island/props.js';
import { buildTerrain } from '../../src/world/island/terrain.js';

const plan = planIsland(391);

test('the same seed always gives the same island, without Math.random', () => {
  const spy = vi.spyOn(Math, 'random');
  expect(planIsland(391)).toEqual(plan);
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
  expect(planIsland(7)).not.toEqual(plan);
});

test('25 to 35 houses, most of them facing the camera', () => {
  expect(plan.houses.length).toBeGreaterThanOrEqual(25);
  expect(plan.houses.length).toBeLessThanOrEqual(35);
  const facing = plan.houses.filter((h) => Math.cos(h.angle) > 0.3).length;
  expect(facing / plan.houses.length).toBeGreaterThanOrEqual(0.6);
});

test('every house stands wholly on one terrace', () => {
  for (const house of plan.houses)
    for (const corner of footprint(house))
      expect(groundHeightAt(...corner), `house ${house.id}`).toBe(TERRACES[house.level].height);
});

test('houses overlap neither each other nor a reserved place', () => {
  const all = [...plan.houses, ...RESERVED];
  for (let i = 0; i < plan.houses.length; i += 1)
    for (let j = i + 1; j < all.length; j += 1)
      expect(rectsOverlap(all[i], all[j], 0.1), `${i} vs ${all[j].id ?? all[j].name}`).toBe(false);
});

test('trees stand on land, clear of houses', () => {
  const palms = plan.trees.filter((t) => t.kind === 'palm').length;
  const round = plan.trees.filter((t) => t.kind === 'round').length;
  expect(palms).toBeGreaterThanOrEqual(8);
  expect(palms).toBeLessThanOrEqual(20);
  expect(round).toBeGreaterThanOrEqual(12);
  expect(round).toBeLessThanOrEqual(30);
  for (const tree of plan.trees) {
    expect(groundHeightAt(tree.x, tree.z)).toBeGreaterThan(0);
    for (const house of [...plan.houses, ...RESERVED])
      expect(rectsOverlap({ x: tree.x, z: tree.z, width: 1, depth: 1, angle: 0 }, house)).toBe(false);
  }
});

test('each staircase climbs exactly one terrace', () => {
  expect(plan.stairs.length).toBeGreaterThanOrEqual(3);
  expect(plan.stairs.length).toBeLessThanOrEqual(6);
  for (const s of plan.stairs) {
    expect(groundHeightAt(s.x1, s.z1)).toBe(TERRACES[s.level].height);
    expect(groundHeightAt(s.x2, s.z2)).toBe(TERRACES[s.level + 1].height);
  }
});

test('the full width of each stair flight stays above the rendered terrain', () => {
  const material = new MeshBasicMaterial();
  const terrain = buildTerrain().map(({ solid }) => new Mesh(solid, material));
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));

  for (const [index, stair] of plan.stairs.entries()) {
    const { x1, z1, x2, z2, level } = stair;
    const dx = x2 - x1, dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    const stairs = new Mesh(buildStairs(stair).solid, material);
    for (const across of [-0.65, 0, 0.65]) {
      for (let sample = 0; sample < 40; sample++) {
        const along = (sample + 0.5) / 40;
        ray.ray.origin.set(x1 + dx * along + across * dz / length, 30, z1 + dz * along - across * dx / length);
        const ground = ray.intersectObjects(terrain, false)[0];
        const tread = ray.intersectObject(stairs, false)[0];
        const where = `stair ${index + 1}, ${along.toFixed(2)} along, ${across} across`;
        expect(tread?.point.y, where).toBeGreaterThan((ground?.point.y ?? -Infinity) + 0.01);
        if (sample === 39) {
          expect(tread.point.y, where).toBeCloseTo(TERRACES[level + 1].height, 1);
        }
      }
    }
    stairs.geometry.dispose();
  }
  for (const mesh of terrain) mesh.geometry.dispose();
  material.dispose();
});

test('rowboats float, crates and barrels stand on land', () => {
  for (const prop of plan.props)
    expect(isWater(prop.x, prop.z, 1), `${prop.kind} at ${prop.x},${prop.z}`).toBe(prop.kind === 'rowboat');
});

test('cargo sits on the waterfront and four to six rowboats occupy the bay', () => {
  const rowboats = plan.props.filter(prop => prop.kind === 'rowboat');
  expect(rowboats.length).toBeGreaterThanOrEqual(4);
  expect(rowboats.length).toBeLessThanOrEqual(6);
  for (const kind of ['crate', 'barrel']) {
    const cargo = plan.props.filter(prop => prop.kind === kind);
    expect(cargo.length).toBeGreaterThan(0);
    for (const { x, z } of cargo) expect(groundHeightAt(x, z)).toBe(TERRACES[0].height);
  }
});
