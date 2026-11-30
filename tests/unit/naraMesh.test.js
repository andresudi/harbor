import { describe, expect, test } from 'vitest';
import { Box3, Color } from 'three';
import { planIsland } from '../../src/game/islandPlan.js';
import { BOTTLE, bottlePose } from '../../src/game/bottle.js';
import { NARA } from '../../src/game/nara.js';
import { WAKE_MAX_AGE } from '../../src/game/waterSurface.js';
import { buildBottle } from '../../src/world/island/bottleMesh.js';
import { buildLife } from '../../src/world/island/life.js';
import { NARA_PALETTE, buildNara } from '../../src/world/island/naraMesh.js';
import { buildWaterDetails } from '../../src/world/island/waterDetails.js';

function vertices(geometry) {
  const position = geometry.getAttribute('position');
  const colour = geometry.getAttribute('color');
  return Array.from({ length: position.count }, (_, i) => ({
    x: position.getX(i), y: position.getY(i), z: position.getZ(i),
    r: colour ? colour.getX(i) : 0, g: colour ? colour.getY(i) : 0, b: colour ? colour.getZ(i) : 0,
  }));
}
const isColour = (v, hex, tolerance = 0.004) => {
  const c = new Color(hex);
  return Math.abs(v.r - c.r) < tolerance && Math.abs(v.g - c.g) < tolerance && Math.abs(v.b - c.b) < tolerance;
};
const luminance = (v) => 0.2126 * v.r + 0.7152 * v.g + 0.0722 * v.b;

describe("Captain Nara's boat", () => {
  const nara = buildNara();
  const mesh = (name) => nara.group.getObjectByName(name);

  test("Nara's boat is the size of the player's, with a teal band, a cream patched sail and a lit stern lantern", () => {
    const boat = vertices(mesh('nara-boat').geometry);
    const box = new Box3().setFromBufferAttribute(mesh('nara-boat').geometry.getAttribute('position'));
    expect(box.max.x - box.min.x).toBeGreaterThan(3.8);
    expect(box.max.x - box.min.x).toBeLessThan(4.8);
    expect(box.max.z - box.min.z).toBeGreaterThan(1.0);
    expect(box.max.z - box.min.z).toBeLessThan(1.8);
    expect(boat.filter((v) => v.g > v.r && v.b > v.r && v.g > 0.15).length).toBeGreaterThan(20);
    expect(nara.group.scale.x).toBeCloseTo(1.2, 5);

    const sail = vertices(mesh('nara-sail').geometry);
    const cream = sail.filter((v) => v.r > 0.6 && v.g > 0.6 && v.b > 0.5 && v.r >= v.b);
    expect(cream.length).toBeGreaterThan(sail.length / 2);
    const creamLight = cream.reduce((s, v) => s + luminance(v), 0) / cream.length;
    expect(sail.filter((v) => luminance(v) < creamLight - 0.1).length / 3).toBeGreaterThanOrEqual(2);
    // A tanja: the yard climbs aft, so the sail's top corners stand at different heights.
    const top = sail.reduce((a, v) => (v.y > a.y ? v : a));
    const foreHigh = sail.filter((v) => v.y > 2).reduce((a, v) => (v.x > a.x ? v : a));
    expect(top.x).toBeLessThan(0);
    expect(top.y - foreHigh.y).toBeGreaterThan(0.4);
    expect(mesh('nara-sail').material.side).toBe(2);

    const glow = vertices(mesh('nara-glow').geometry);
    const mean = (k) => glow.reduce((s, v) => s + v[k], 0) / glow.length;
    expect(Math.abs(mean('x') - box.min.x)).toBeLessThan(0.6);
    expect(mean('y')).toBeGreaterThan(1.05);
    expect(mesh('nara-glow').material.type).toBe('MeshBasicMaterial');
  });

  test('the captain sits at the stern in a teal coat and a rust scarf', () => {
    const boat = vertices(mesh('nara-boat').geometry);
    const box = new Box3().setFromBufferAttribute(mesh('nara-boat').geometry.getAttribute('position'));
    const aftThird = box.min.x + (box.max.x - box.min.x) / 3;
    for (const hex of [NARA_PALETTE.coat, NARA_PALETTE.scarf]) {
      const worn = boat.filter((v) => isColour(v, hex));
      expect(worn.length, hex).toBeGreaterThan(8);
      for (const v of worn) expect(v.x, hex).toBeLessThan(aftThird);
    }
  });

  test('apply() places the group at the pose, facing its heading, riding a little bob', () => {
    nara.apply({ x: 30, z: -14, heading: 0.7 }, 2);
    expect(nara.group.position.x).toBe(30);
    expect(nara.group.position.z).toBe(-14);
    expect(Math.abs(nara.group.position.y)).toBeLessThanOrEqual(0.06);
    expect(nara.group.rotation.y).toBeCloseTo(-0.7, 5);
    const still = buildNara({ reducedMotion: true });
    still.apply({ x: 1, z: 2, heading: 0 }, 9);
    expect(still.group.position.y).toBe(0);
    still.dispose();
  });

  test('she casts nothing into the shadow map, which is baked once and would keep her first position', () => {
    const fresh = buildNara();
    fresh.group.traverse((o) => { if (o.isMesh) expect(o.castShadow, o.name).toBe(false); });
    fresh.dispose();
  });

  test('both builds stay within 3,500 triangles, and dispose releases them', () => {
    const bottle = buildBottle();
    let triangles = 0;
    const released = [];
    for (const group of [nara.group, bottle.group]) {
      group.traverse((o) => {
        if (!o.isMesh) return;
        triangles += o.geometry.getAttribute('position').count / 3;
        o.geometry.addEventListener('dispose', () => released.push(o.name));
      });
    }
    expect(triangles).toBeLessThanOrEqual(3500);
    nara.dispose();
    bottle.dispose();
    expect(released.sort()).toEqual(['bottle-cork', 'bottle-glass', 'bottle-ripples', 'nara-boat', 'nara-glow', 'nara-sail']);
  });
});

describe('the bottle', () => {
  test('the bottle is green glass with a cork and a paper inside, and its ripples draw after the sea', () => {
    const bottle = buildBottle();
    expect(bottle.group.position.x).toBe(BOTTLE.x);
    expect(bottle.group.position.z).toBe(BOTTLE.z);
    const glass = bottle.group.getObjectByName('bottle-glass');
    const glassColours = vertices(glass.geometry);
    expect(glassColours.every((v) => v.g > v.r && v.g > v.b)).toBe(true);
    expect(glass.material.transparent).toBe(true);
    expect(glass.material.opacity).toBeGreaterThan(0.6);
    expect(glass.material.opacity).toBeLessThan(0.85);
    const inside = vertices(bottle.group.getObjectByName('bottle-cork').geometry);
    expect(inside.some((v) => v.r > v.g && v.g > v.b && v.r < 0.6)).toBe(true); // cork
    expect(inside.some((v) => v.r > 0.8 && v.g > 0.75 && v.b > 0.5)).toBe(true); // paper
    const ripples = bottle.group.getObjectByName('bottle-ripples');
    expect(ripples.renderOrder).toBe(2);
    expect(ripples.material.depthWrite).toBe(false);
    expect(ripples.material.transparent).toBe(true);
    // The bottle floats tilted and bobs.
    bottle.apply(bottlePose(1.3), 1.3);
    const holder = glass.parent;
    expect(holder.rotation.z).toBeCloseTo(bottlePose(1.3).pitch, 5);
    expect(holder.position.y).toBeCloseTo(0.05 + bottlePose(1.3).y, 5);
    bottle.dispose();
  });
});

describe("Nara's wake and her place in island life", () => {
  test("Nara's wake follows her while she sails and fades while she waits", () => {
    const water = buildWaterDetails({ time: { value: 0 } });
    const player = { x: -40, z: 20, heading: 0 };
    const nara = { x: 30, z: -14, heading: 0 };
    for (let t = 0; t < 2; t += 0.05) {
      nara.x += 3 * 0.05;
      water.update(player, null, 0.05, nara);
    }
    expect(water.snapshot().naraWakePoints).toBeGreaterThan(3);
    for (let t = 0; t < WAKE_MAX_AGE + 1; t += 0.05) water.update(player, null, 0.05, nara);
    expect(water.snapshot().naraWakePoints).toBe(0);
    water.dispose();
  });

  test('island life sails Nara and reports her and the bottle', () => {
    const prevDoc = globalThis.document;
    globalThis.document = {
      createElement: () => ({
        width: 64, height: 64,
        getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
      }),
    };
    try {
      const life = buildLife({ reducedMotion: false, plan: planIsland(391), boatScale: 1.4 });
      expect(life.group.getObjectByName('nara')).toBeTruthy();
      expect(life.group.getObjectByName('bottle')).toBeTruthy();
      const start = life.naraSnapshot();
      expect(start.x).toBeCloseTo(NARA.route[0][0], 3);
      expect(start.z).toBeCloseTo(NARA.route[0][1], 3);
      life.update(1, { x: -60, z: 20, heading: 0 }, 1);
      const later = life.naraSnapshot();
      expect(Math.hypot(later.x - start.x, later.z - start.z)).toBeGreaterThan(0.5);
      expect(later.phase).toBe('sailing');
      expect(life.bottleSnapshot()).toEqual({ x: BOTTLE.x, z: BOTTLE.z });
      // A soft contact shadow rides the waves under her instead, wherever she is.
      const under = life.group.getObjectByName('nara-contact-shadow');
      expect(under).toBeTruthy();
      expect(under.position.x).toBeCloseTo(later.x, 2);
      expect(under.position.z).toBeCloseTo(later.z, 2);
      expect(under.rotation.y).toBeCloseTo(-later.heading, 2);
      expect(under.renderOrder).toBe(2);
      let released = 0;
      life.group.getObjectByName('nara-boat').geometry.addEventListener('dispose', () => { released += 1; });
      life.dispose();
      expect(released).toBe(1);
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
