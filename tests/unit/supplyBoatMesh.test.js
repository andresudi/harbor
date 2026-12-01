import { describe, expect, test } from 'vitest';
import { Box3, Color, Matrix4, Vector3 } from 'three';
import { BOAT_START } from '../../src/game/island.js';
import { planIsland } from '../../src/game/islandPlan.js';
import { createCameraRig } from '../../src/world/cameraRig.js';
import { camera as view } from '../../src/world/island/kit.js';
import { buildLife } from '../../src/world/island/life.js';
import { SUPPLY } from '../../src/game/supplyBoat.js';
import { DECK_SLOTS, SUPPLY_PALETTE, buildSupplyBoat } from '../../src/world/island/supplyBoatMesh.js';

const pose = (overrides = {}) => ({
  x: 0, z: 0, heading: 0, opacity: 1,
  crates: { onDeck: 4, onPier: 0, hop: null, pierOpacity: 1 },
  ...overrides,
});
const colours = (mesh) => {
  const c = mesh.geometry.getAttribute('color');
  return Array.from({ length: c.count }, (_, i) => new Color(c.getX(i), c.getY(i), c.getZ(i)));
};
const matches = (paint) => (c) => {
  const p = new Color(paint);
  return Math.abs(c.r - p.r) < 0.02 && Math.abs(c.g - p.g) < 0.02 && Math.abs(c.b - p.b) < 0.02;
};
/** Where instance `i` of an instanced mesh sits, and whether it is drawn (not scaled away). */
function instance(mesh, i) {
  const m = new Matrix4();
  mesh.getMatrixAt(i, m);
  const e = m.elements;
  // Read the scale straight off the matrix: decompose() reports 1 for a zero-scale matrix.
  return { x: e[12], y: e[13], z: e[14], shown: Math.hypot(e[0], e[1], e[2]) > 0.01 };
}

describe('the supply boat', () => {
  const boat = buildSupplyBoat();
  const hull = boat.group.getObjectByName('supply-boat');
  const deck = boat.crates.getObjectByName('supply-crates-deck');
  const pier = boat.crates.getObjectByName('supply-crates-pier');

  test('a hull about three units long with an ochre canopy and a helmsman', () => {
    boat.apply(pose(), 0);
    boat.group.updateMatrixWorld(true);
    const box = new Box3().setFromObject(hull);
    expect(box.max.x - box.min.x).toBeGreaterThanOrEqual(3.1);
    expect(box.max.x - box.min.x).toBeLessThanOrEqual(3.35);
    const paints = colours(hull);
    expect(paints.filter(matches(SUPPLY_PALETTE.canopy)).length).toBeGreaterThanOrEqual(12);
    expect(paints.filter(matches(SUPPLY_PALETTE.shirt)).length).toBeGreaterThan(12);
  });

  test('it casts nothing into the baked shadow map', () => {
    for (const root of [boat.group, boat.crates]) root.traverse((o) => { if (o.isMesh) expect(o.castShadow, o.name).toBe(false); });
  });

  test('apply places the boat, turns it to its heading, and fades it', () => {
    boat.apply(pose({ x: 5, z: -7, heading: 1.2, opacity: 0.4 }), 0);
    expect(boat.group.position.x).toBe(5);
    expect(boat.group.position.z).toBe(-7);
    expect(boat.group.rotation.y).toBeCloseTo(-1.2, 6);
    expect(hull.material.opacity).toBeCloseTo(0.4, 6);
    expect(hull.material.transparent).toBe(true);
    expect(deck.material.opacity).toBeCloseTo(0.4, 6);
    boat.apply(pose(), 0);
    expect(hull.material.transparent).toBe(false);
  });

  test('crates sit on deck, hop to the pier stack, and fade with it', () => {
    boat.apply(pose(), 0);
    DECK_SLOTS.forEach(([lx, lz], i) => {
      const c = instance(deck, i);
      expect(c.shown).toBe(true);
      expect(c.x).toBeCloseTo(lx, 3);
      expect(c.z).toBeCloseTo(lz, 3);
      expect(instance(pier, i).shown).toBe(false);
    });
    boat.apply(pose({ crates: { onDeck: 3, onPier: 0, hop: { index: 0, t: 0.5 }, pierOpacity: 1 } }), 0);
    // Half-way over, crate 0 rides well above both its deck slot and its spot on the pier.
    expect(instance(deck, 0).y).toBeGreaterThan(SUPPLY.stack[0][1] + 0.5);
    boat.apply(pose({ crates: { onDeck: 0, onPier: 4, hop: null, pierOpacity: 0.5 } }), 0);
    for (let i = 0; i < 4; i += 1) {
      const c = instance(pier, i);
      expect(c.shown).toBe(true);
      expect(c.x).toBeGreaterThanOrEqual(-6.5);
      expect(c.x).toBeLessThanOrEqual(-3);
      expect(c.z).toBeGreaterThanOrEqual(-27);
      expect(c.z).toBeLessThanOrEqual(-25.5);
      expect(instance(deck, i).shown).toBe(false);
    }
    expect(pier.material.opacity).toBeCloseTo(0.5, 6);
    expect(pier.material.transparent).toBe(true);
  });

  test('it draws after the see-through sea, so a fade shows instead of vanishing', () => {
    // The sea is transparent and drawn at renderOrder 1; anything see-through on it must come after.
    for (const mesh of [hull, deck, pier]) expect(mesh.renderOrder, mesh.name).toBeGreaterThan(1);
    boat.apply(pose({ opacity: 0.5 }), 0);
    expect(hull.material.transparent).toBe(true);
    expect(hull.material.depthWrite).toBe(true);
    boat.apply(pose(), 0);
  });

  test('a hopping crate turns smoothly from the deck to its place on the stack', () => {
    const yaw = (mesh, i) => {
      const m = new Matrix4();
      mesh.getMatrixAt(i, m);
      return Math.atan2(m.elements[8], m.elements[0]);
    };
    const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const heading = 1.0;
    let previous = null;
    for (let k = 0; k <= 1.0001; k += 0.05) {
      boat.apply(pose({ heading, crates: { onDeck: 2, onPier: 1, hop: { index: 1, t: Math.min(k, 1) }, pierOpacity: 1 } }), 0);
      const y = yaw(deck, 1);
      if (previous !== null) expect(turn(y, previous), `at ${k.toFixed(2)}`).toBeLessThanOrEqual(0.12);
      previous = y;
    }
    boat.apply(pose({ heading, crates: { onDeck: 2, onPier: 2, hop: null, pierOpacity: 1 } }), 0);
    expect(turn(yaw(pier, 1), previous), 'landing').toBeLessThanOrEqual(0.12);
    boat.apply(pose(), 0);
  });

  test('nothing aboard draws while the boat is away', () => {
    boat.apply(pose({ opacity: 0, crates: { onDeck: 4, onPier: 0, hop: null, pierOpacity: 0 } }), 0);
    expect(boat.group.visible).toBe(false);
    expect(deck.visible).toBe(false);
    expect(pier.visible).toBe(false);
    boat.apply(pose(), 0);
    expect(deck.visible).toBe(true);
  });

  test('it costs at most 2,500 triangles and 4 draw calls', () => {
    let triangles = 0, calls = 0;
    for (const root of [boat.group, boat.crates]) root.traverse((o) => {
      if (!o.isMesh) return;
      calls += 1;
      triangles += (o.geometry.getAttribute('position').count / 3) * (o.isInstancedMesh ? o.count : 1);
    });
    expect(calls).toBeLessThanOrEqual(4);
    expect(triangles).toBeLessThanOrEqual(2500);
  });
});

describe('the supply boat in island life', () => {
  test('island life steps the supply boat and reports it', () => {
    const prevDoc = globalThis.document;
    globalThis.document = {
      createElement: () => ({
        width: 64, height: 64,
        getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
      }),
    };
    try {
      const life = buildLife({ reducedMotion: false, plan: planIsland(391), boatScale: 1.4 });
      expect(life.group.getObjectByName('supply-boat')).toBeTruthy();
      expect(life.group.getObjectByName('supply-crates-pier')).toBeTruthy();
      expect(life.supplySnapshot()).toMatchObject({ phase: 'unloading', onPier: 0 });
      const visitor = { x: 40, z: 20, heading: 0 };
      for (let t = 0.05; t <= 30.0001; t += 0.05) life.update(t, visitor, 0.05);
      expect(life.supplySnapshot().phase).toBe('leaving');
      let released = 0;
      life.group.getObjectByName('supply-boat').geometry.addEventListener('dispose', () => { released += 1; });
      life.dispose();
      expect(released).toBe(1);
    } finally {
      globalThis.document = prevDoc;
    }
  });

  test('the moored boat is in the opening frame on desktop and on portrait phones', () => {
    for (const [w, h] of [[1280, 800], [390, 844], [320, 640]]) {
      const rig = createCameraRig(w / h, view);
      rig.follow(BOAT_START, 0, true);
      rig.camera.updateMatrixWorld();
      for (const y of [0, 1.66]) {
        const p = new Vector3(SUPPLY.berth.x, y, SUPPLY.berth.z).project(rig.camera);
        expect(Math.abs(p.x) <= 0.95 && Math.abs(p.y) <= 0.95, `${w}x${h} at y ${y}`).toBe(true);
      }
    }
  });
});
