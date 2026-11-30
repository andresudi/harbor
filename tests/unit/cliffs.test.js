import { describe, expect, test } from 'vitest';
import { FrontSide } from 'three';
import { SEA } from '../../src/game/island.js';
import { planIsland } from '../../src/game/islandPlan.js';
import {
  CLIFFS, CLIFF_BLOCKS, cliffHeightAt, cliffSurface, createWaterfallState, stepWaterfall,
  waterfallProfile,
} from '../../src/game/cliffs.js';
import { buildCliffs } from '../../src/world/island/cliffsMesh.js';
import { buildLife } from '../../src/world/island/life.js';

const fromSea = (x, z) => Math.hypot(x - SEA.x, z - SEA.z);

describe('cliff range placement & stepped surface', () => {
  test('every part of the range and the foot of the fall lie outside the sailable sea', () => {
    for (const { a, b, c } of cliffSurface().triangles) {
      for (const p of [a, b, c]) expect(fromSea(p.x, p.z)).toBeGreaterThan(SEA.radius + 2);
    }
    expect(fromSea(CLIFFS.fall.x, CLIFFS.fall.z)).toBeGreaterThan(SEA.radius + 2);
  });

  test('the range steps up in three levels: fore shelves, main plateaus, back ridge and crowns', () => {
    const tops = CLIFF_BLOCKS.map((block) => block.top);
    expect(tops.filter((t) => t < 8).length).toBeGreaterThanOrEqual(2);
    expect(tops.filter((t) => t >= 12 && t <= 17).length).toBeGreaterThanOrEqual(3);
    expect(tops.filter((t) => t > 18).length).toBeGreaterThanOrEqual(2);
    // The range is wide enough to run off the right of the view, as in the artwork.
    const xs = CLIFF_BLOCKS.map((block) => block.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(100);
  });

  test('walls face away from their own block; tops and ledges face the sky', () => {
    const { triangles } = cliffSurface();
    expect(triangles.length).toBeGreaterThan(300);
    let walls = 0, flats = 0;
    for (const { a, b, c, part, block } of triangles) {
      const e1 = [b.x - a.x, b.y - a.y, b.z - a.z], e2 = [c.x - a.x, c.y - a.y, c.z - a.z];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const home = CLIFF_BLOCKS[block];
      if (part === 'wall') {
        walls += 1;
        const outX = (a.x + b.x + c.x) / 3 - home.x, outZ = (a.z + b.z + c.z) / 3 - home.z;
        expect(n[0] * outX + n[2] * outZ, `${home.id} wall`).toBeGreaterThan(0);
        // Walls lean back as they rise; none overhangs.
        expect(n[1], `${home.id} wall lean`).toBeGreaterThanOrEqual(0);
      } else {
        flats += 1;
        expect(n[1], `${home.id} ${part}`).toBeGreaterThan(0);
        expect(a.y === b.y && b.y === c.y, `${home.id} ${part} is level`).toBe(true);
        if (part === 'top') expect(a.y).toBe(home.top);
      }
    }
    expect(walls).toBeGreaterThan(flats);
  });

  test('every tall block carries a ledge part-way up its wall, so the range reads as strata', () => {
    const { triangles } = cliffSurface();
    CLIFF_BLOCKS.forEach((home, block) => {
      const ledge = triangles.filter((t) => t.block === block && t.part === 'ledge');
      if (home.top < 10) {
        expect(ledge, home.id).toHaveLength(0);
        return;
      }
      expect(ledge.length, home.id).toBeGreaterThanOrEqual(12);
      for (const { a } of ledge) {
        expect(a.y, home.id).toBeGreaterThan(home.top * 0.4);
        expect(a.y, home.id).toBeLessThan(home.top * 0.75);
      }
    });
  });

  test('height is the highest plateau standing over a point, and the sea elsewhere', () => {
    for (const block of CLIFF_BLOCKS) {
      expect(cliffHeightAt(block.x, block.z), block.id).toBeGreaterThanOrEqual(block.top);
    }
    expect(cliffHeightAt(110, -100)).toBe(0);
    expect(cliffHeightAt(0, -45)).toBe(0);
  });
});

describe('the waterfall and its alcove', () => {
  const { fall } = CLIFFS;

  test('the fall pours off rock at its lip and lands in open sea', () => {
    expect(cliffHeightAt(fall.x, fall.lipZ - 0.6)).toBe(fall.top);
    expect(cliffHeightAt(fall.x - fall.width / 2, fall.lipZ - 0.6)).toBe(fall.top);
    expect(cliffHeightAt(fall.x + fall.width / 2, fall.lipZ - 0.6)).toBe(fall.top);
    expect(cliffHeightAt(fall.x, fall.z)).toBe(0);
    expect(fall.z).toBeCloseTo(fall.lipZ + fall.reach, 5);
    expect(fall.top).toBeGreaterThanOrEqual(14);
  });

  test('plateaus stand forward on both sides of the fall, leaving it in a shadowed alcove', () => {
    expect(cliffHeightAt(fall.x - 7, fall.lipZ + 2)).toBeGreaterThanOrEqual(12);
    expect(cliffHeightAt(fall.x + 7, fall.lipZ + 2)).toBeGreaterThanOrEqual(12);
    // The water itself falls through clear air between them.
    for (const dx of [-fall.width / 2, 0, fall.width / 2]) {
      expect(cliffHeightAt(fall.x + dx, fall.lipZ + 0.5), `gap at ${dx}`).toBe(0);
    }
    expect(CLIFF_BLOCKS.filter((block) => block.alcove)).toHaveLength(1);
  });

  test('the sheet arcs outward as it drops from the lip to the sea', () => {
    const rows = waterfallProfile(8);
    expect(rows).toHaveLength(8);
    expect(rows[0]).toMatchObject({ y: fall.top, z: fall.lipZ, t: 0 });
    expect(rows[7].y).toBeCloseTo(0, 5);
    expect(rows[7].z).toBeCloseTo(fall.z, 5);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].y).toBeLessThan(rows[i - 1].y);
      expect(rows[i].z).toBeGreaterThan(rows[i - 1].z);
    }
    // Falling water steepens: each row drops further than the one before.
    expect(rows[6].y - rows[7].y).toBeGreaterThan(rows[0].y - rows[1].y);
  });
});

describe('waterfall mist & reduced motion', () => {
  test('mist rises from the foot of the fall, swells and fades, and stays bounded', () => {
    const s = createWaterfallState();
    const r0 = stepWaterfall(s, { dt: 0 });
    const r1 = stepWaterfall(s, { dt: 0.7 });
    expect(r1.clock).toBeCloseTo(0.7, 5);
    expect(r1.mist).toHaveLength(CLIFFS.mistCount);
    expect(r1.mist).not.toEqual(r0.mist);
    for (const puff of r1.mist) {
      expect(Math.abs(puff.x - CLIFFS.fall.x)).toBeLessThan(CLIFFS.fall.width * 1.6);
      expect(puff.y).toBeGreaterThanOrEqual(0);
      expect(puff.y).toBeLessThan(CLIFFS.fall.top * 0.45);
      expect(puff.z).toBeGreaterThan(CLIFFS.fall.lipZ);
      expect(fromSea(puff.x, puff.z)).toBeGreaterThan(SEA.radius + 2);
    }
    const byHeight = [...r1.mist].sort((a, b) => a.y - b.y);
    expect(byHeight[byHeight.length - 1].scale).toBeGreaterThan(byHeight[0].scale);
    expect(r1.mist.some((puff) => puff.opacity > 0.3)).toBe(true);

    for (const dt of [-4, Number.NaN, Infinity]) {
      expect(stepWaterfall(s, { dt }).clock).toBeCloseTo(0.7, 5);
    }
    for (const puff of stepWaterfall(s, { dt: 999 }).mist) {
      expect(Number.isFinite(puff.y) && puff.scale >= 0 && puff.opacity >= 0 && puff.opacity <= 1).toBe(true);
    }
  });

  test('through a whole cycle the mist spreads to both sides of the fall and stays inside its alcove', () => {
    const s = createWaterfallState();
    let west = 0, east = 0;
    for (let i = 0; i < 80; i++) {
      for (const puff of stepWaterfall(s, { dt: 0.05 }).mist) {
        if (puff.opacity < 0.15) continue;
        const offset = puff.x - CLIFFS.fall.x;
        // The plateaus beside the fall stand about 3.4 units from its centre line.
        expect(Math.abs(offset), `puff at ${offset.toFixed(2)}`).toBeLessThan(CLIFFS.fall.width * 0.6);
        if (offset < -1) west += 1;
        if (offset > 1) east += 1;
      }
    }
    expect(west).toBeGreaterThan(20);
    expect(east).toBeGreaterThan(20);
    expect(Math.max(west, east) / Math.min(west, east)).toBeLessThan(1.6);
  });

  test('reducedMotion holds one visible pose whatever the frame time', () => {
    const s = createWaterfallState();
    const a = stepWaterfall(s, { dt: 0, reducedMotion: true });
    const b = stepWaterfall(s, { dt: 3.3, reducedMotion: true });
    expect(b).toEqual(a);
    expect(a.clock).toBe(0);
    expect(a.mist.some((puff) => puff.opacity > 0.3)).toBe(true);
  });
});

const MESHES = ['cliffs-rock', 'cliffs-waterfall', 'cliffs-mist', 'cliffs-water-fx'];

describe('cliffsMesh procedural sculpture', () => {
  const build = (reducedMotion = false) => buildCliffs({ reducedMotion, time: { value: 0 } });
  const compiled = (mesh) => {
    const shader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <begin_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>\n#include <fog_fragment>',
    };
    mesh.material.onBeforeCompile?.(shader);
    return shader;
  };

  test('builds the four named meshes within the draw-call and triangle budget', () => {
    const cliffs = build();
    expect(cliffs.group.name).toBe('cliffs-backdrop');
    const meshes = [];
    cliffs.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
    expect(meshes.map((m) => m.name).sort()).toEqual([...MESHES].sort());
    let triangles = 0;
    for (const mesh of meshes) {
      triangles += mesh.geometry.getAttribute('position').count / 3 * (mesh.isInstancedMesh ? mesh.count : 1);
      expect(mesh.castShadow, mesh.name).toBe(false);
    }
    expect(triangles).toBeGreaterThan(400);
    expect(triangles).toBeLessThanOrEqual(2000);
    cliffs.dispose();
  });

  test('the rock is drawn from exactly the triangles the rules describe, front faces only', () => {
    const cliffs = build();
    const rock = cliffs.group.getObjectByName('cliffs-rock');
    expect(rock.material.side).toBe(FrontSide);
    const pos = rock.geometry.getAttribute('position');
    const { triangles } = cliffSurface();
    expect(pos.count).toBe(triangles.length * 3);
    triangles.forEach(({ a, b, c }, i) => {
      [a, b, c].forEach((p, k) => {
        const at = i * 3 + k;
        // The vertex buffer holds 32-bit floats.
        const drift = Math.max(Math.abs(pos.getX(at) - p.x), Math.abs(pos.getY(at) - p.y), Math.abs(pos.getZ(at) - p.z));
        expect(drift, `triangle ${i} corner ${k}`).toBeLessThan(1e-3);
      });
    });
    cliffs.dispose();
  });

  test('scene fog reaches only the foot of the rock; the fall and mist take none; foam takes all', () => {
    const cliffs = build();
    const rock = cliffs.group.getObjectByName('cliffs-rock');
    const rockShader = compiled(rock);
    // From offshore the range stands past the end of scene fog: plain fog would erase it.
    expect(rock.material.fog).toBe(true);
    expect(rockShader.fragmentShader).toContain('smoothstep(0.0, uFogTop, vWorldY)');
    expect(rockShader.uniforms.uFogTop.value).toBe(3.5);
    for (const name of ['cliffs-waterfall', 'cliffs-mist']) {
      expect(cliffs.group.getObjectByName(name).material.fog, name).toBe(false);
    }
    const foam = cliffs.group.getObjectByName('cliffs-water-fx');
    expect(foam.material.fog).toBe(true);
    expect(compiled(foam).fragmentShader).toContain('#include <fog_fragment>');
    cliffs.dispose();
  });

  test('mist and foam are see-through layers drawn after the sea', () => {
    const cliffs = build();
    for (const name of ['cliffs-mist', 'cliffs-water-fx']) {
      const mesh = cliffs.group.getObjectByName(name);
      expect(mesh.renderOrder, name).toBe(2);
      expect(mesh.material.transparent, name).toBe(true);
      expect(mesh.material.depthWrite, name).toBe(false);
    }
    cliffs.dispose();
  });

  test('the falling sheet spans from the lip down into the sea, faces the bay, and animates in its shader', () => {
    const cliffs = build();
    const time = { value: 0 };
    const sheet = buildCliffs({ reducedMotion: false, time }).group.getObjectByName('cliffs-waterfall');
    const pos = sheet.geometry.getAttribute('position');
    let top = -Infinity, bottom = Infinity, left = Infinity, right = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      top = Math.max(top, pos.getY(i));
      bottom = Math.min(bottom, pos.getY(i));
      left = Math.min(left, pos.getX(i));
      right = Math.max(right, pos.getX(i));
      expect(pos.getZ(i)).toBeGreaterThanOrEqual(CLIFFS.fall.lipZ - 0.9);
    }
    expect(top).toBeCloseTo(CLIFFS.fall.top, 5);
    expect(bottom).toBeLessThanOrEqual(0);
    expect(bottom).toBeGreaterThan(-1.5);
    expect(right - left).toBeGreaterThanOrEqual(CLIFFS.fall.width);
    expect(right - left).toBeLessThan(CLIFFS.fall.width * 1.6);
    for (let i = 0; i < pos.count; i += 3) {
      const ax = pos.getX(i), ay = pos.getY(i);
      const normalZ = (pos.getX(i + 1) - ax) * (pos.getY(i + 2) - ay) - (pos.getY(i + 1) - ay) * (pos.getX(i + 2) - ax);
      expect(normalZ, 'faces the bay (+z)').toBeGreaterThan(0);
    }
    const shader = compiled(sheet);
    // The streaks run on the sea's own clock, which stays at zero under reduced motion.
    expect(shader.uniforms.uWaterTime).toBe(time);
    expect(shader.fragmentShader).toContain('uWaterTime');
    expect(sheet.geometry.getAttribute('aFall').count).toBe(pos.count);
    cliffs.dispose();
  });

  test('the pool foam stays outside the sailable sea', () => {
    const cliffs = build();
    const pos = cliffs.group.getObjectByName('cliffs-water-fx').geometry.getAttribute('position');
    expect(pos.count).toBeGreaterThan(20);
    for (let i = 0; i < pos.count; i++) {
      expect(Math.hypot(pos.getX(i) - SEA.x, pos.getZ(i) - SEA.z)).toBeGreaterThan(SEA.radius + 2);
    }
    cliffs.dispose();
  });

  test('update steps the mist; reduced motion holds one pose; dispose releases everything', () => {
    const cliffs = build();
    expect(cliffs.snapshot()).toEqual({ clock: 0, mistCount: CLIFFS.mistCount, fallHeight: CLIFFS.fall.top });
    const mist = cliffs.group.getObjectByName('cliffs-mist');
    const before = Array.from(mist.instanceMatrix.array);
    cliffs.update(2.0, 0.5);
    expect(cliffs.snapshot().clock).toBe(0.5);
    expect(Array.from(mist.instanceMatrix.array)).not.toEqual(before);

    const still = build(true);
    const held = Array.from(still.group.getObjectByName('cliffs-mist').instanceMatrix.array);
    still.update(3.0, 1.5);
    expect(still.snapshot().clock).toBe(0);
    expect(Array.from(still.group.getObjectByName('cliffs-mist').instanceMatrix.array)).toEqual(held);

    const disposed = [];
    cliffs.group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.addEventListener('dispose', () => disposed.push(`${o.name}-geometry`));
      o.material.addEventListener('dispose', () => disposed.push(`${o.name}-material`));
    });
    cliffs.dispose();
    still.dispose();
    expect(disposed.sort()).toEqual(MESHES.flatMap((n) => [`${n}-geometry`, `${n}-material`]).sort());
  });
});

describe('cliffs in island life', () => {
  test('buildLife mounts the range, steps it with the frame, snapshots it and disposes it', () => {
    const prevDoc = globalThis.document;
    globalThis.document = {
      createElement: () => ({
        width: 64, height: 64,
        getContext: () => ({
          createRadialGradient: () => ({ addColorStop() {} }),
          fillRect() {},
        }),
      }),
    };
    try {
      const life = buildLife({ reducedMotion: false, plan: planIsland(391), boatScale: 1.4 });
      const backdrop = life.group.getObjectByName('cliffs-backdrop');
      expect(backdrop).toBeTruthy();
      expect(life.cliffsSnapshot()).toEqual({ clock: 0, mistCount: CLIFFS.mistCount, fallHeight: CLIFFS.fall.top });
      life.update(1.5, { x: 4, z: -4, heading: 0 }, 0.5);
      expect(life.cliffsSnapshot().clock).toBe(0.5);
      let released = 0;
      backdrop.getObjectByName('cliffs-rock').geometry.addEventListener('dispose', () => { released += 1; });
      life.dispose();
      expect(released).toBe(1);
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
