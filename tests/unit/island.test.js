import { test, expect } from 'vitest';
import { insidePolygon, distanceToPolygon } from '../../src/game/geometry2d.js';
import { BOAT_START, TERRACES, PLACES, PIERS, RING, DOCK, isWater, inDockRange, nearestPlace, groundHeightAt } from '../../src/game/island.js';

test('the boat starts on open water, clear of every dock', () => {
  expect(isWater(BOAT_START.x, BOAT_START.z)).toBe(true);
  for (const place of Object.values(PLACES))
    expect(Math.hypot(BOAT_START.x - place.dock.x, BOAT_START.z - place.dock.z)).toBeGreaterThan(5);
});

test('land, piers, the sea stack and the sea limit are not water', () => {
  for (const [x, z] of [[0, -50], [-45, -30], [47, -43], [-4.5, -26.2], [12, -22.7], [0, 60]])
    expect(isWater(x, z, 0), `${x},${z}`).toBe(false);
});

test('the bay is open from its mouth to its back', () => {
  for (const [x, z] of [[-4, -17], [5, -17], [14, -14], [3, -29], [-1, -22]]) expect(isWater(x, z), `${x},${z}`).toBe(true);
});

test('the boat can sail right round the island', () => {
  RING.forEach((a, i) => {
    const b = RING[(i + 1) % RING.length];
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
    for (let s = 0; s <= steps; s += 1) {
      const x = a[0] + ((b[0] - a[0]) * s) / steps;
      const z = a[1] + ((b[1] - a[1]) * s) / steps;
      expect(isWater(x, z), `ring ${i} at ${x.toFixed(1)},${z.toFixed(1)}`).toBe(true);
    }
  });
});

test('the arch can be sailed under', () => {
  expect(isWater(39.2, -42)).toBe(true);
});

test('the western villages and their piers are solid, with a channel between them', () => {
  for (const [x, z] of [[-83, -22], [-62, -5]]) {
    expect(groundHeightAt(x, z)).toBeGreaterThan(0);
    expect(isWater(x, z, 0)).toBe(false);
  }
  for (const [x, z] of [[-79, -15.5], [-54, -2]]) {
    expect(groundHeightAt(x, z)).toBe(0);
    expect(isWater(x, z, 0)).toBe(false);
  }
  for (let z = -32; z <= 12; z += 0.5) expect(isWater(-73, z), `channel at ${z}`).toBe(true);
});

test('the eastern skerries are solid and their water lanes are navigable', () => {
  for (const [x, z] of [[112, -41], [92, 5], [103, 6]]) {
    expect(groundHeightAt(x, z), `land at ${x},${z}`).toBeGreaterThan(0);
    expect(isWater(x, z, 0)).toBe(false);
  }
  for (let x = 84; x <= 118; x += 0.5) expect(isWater(x, -22), `east approach at ${x}`).toBe(true);
  for (let z = -10; z <= 10; z += 0.5) expect(isWater(99.5, z), `southern passage at ${z}`).toBe(true);
  expect(isWater(122, -40)).toBe(true);
  expect(isWater(127, -40)).toBe(false);
  expect(isWater(-102, -45)).toBe(false);
});

test('the hull radius keeps the boat off the shore', () => {
  expect(isWater(-11.65, -15.56, 0)).toBe(true); // 1 unit off the south coast
  expect(isWater(-11.65, -15.56)).toBe(false);
});

test('terraces nest with room for a row of houses', () => {
  for (let level = 1; level < TERRACES.length; level += 1) {
    const outer = TERRACES[level - 1].polygon;
    for (const corner of TERRACES[level].polygon) {
      expect(insidePolygon(outer, corner)).toBe(true);
      expect(distanceToPolygon(outer, corner)).toBeGreaterThanOrEqual(2.5);
    }
  }
});

test('each place stands where it belongs and its dock is water', () => {
  for (const [name, place] of Object.entries(PLACES)) {
    expect(isWater(place.dock.x, place.dock.z), `${name} dock`).toBe(true);
    if (place.pier) {
      const pier = PIERS.find((p) => p.name === place.pier);
      expect(place.x > pier.minX && place.x < pier.maxX && place.z > pier.minZ && place.z < pier.maxZ).toBe(true);
    } else {
      expect(groundHeightAt(place.x, place.z), name).toBe(TERRACES[place.level].height);
    }
  }
});

test('ground height steps up the terraces', () => {
  expect(groundHeightAt(3, -10)).toBe(0);
  expect(groundHeightAt(-20, -18)).toBe(1.2);
  expect(groundHeightAt(3, -41)).toBe(5.5);
  expect(groundHeightAt(-3, -47.5)).toBe(10);
  expect(groundHeightAt(2, -54)).toBe(14.5);
  expect(groundHeightAt(47, -43)).toBe(12);
});

test('the workshop dock is the one the journey uses', () => {
  expect(DOCK).toMatchObject(PLACES.workshop.dock);
  expect(inDockRange(DOCK.x, DOCK.z)).toBe(true);
  expect(inDockRange(BOAT_START.x, BOAT_START.z)).toBe(false);
});

test('nearestPlace identifies every dock and returns null in open sea', () => {
  expect(nearestPlace(BOAT_START.x, BOAT_START.z)).toBeNull();
  for (const [id, place] of Object.entries(PLACES)) {
    expect(nearestPlace(place.dock.x, place.dock.z)).toBe(id);
  }
});
