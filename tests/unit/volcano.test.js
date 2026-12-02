import { describe, expect, test } from 'vitest';
import { FrontSide } from 'three';
import { SEA } from '../../src/game/island.js';
import { planIsland } from '../../src/game/islandPlan.js';
import {
  VOLCANO, createVolcanoState, lavaRiverPath, rimHeightAt, stepVolcano,
  volcanoHeightAt, volcanoRadiusAt, volcanoSurface,
} from '../../src/game/volcano.js';
import { buildVolcano } from '../../src/world/island/volcanoMesh.js';
import { buildVolcanicIslets } from '../../src/world/island/volcanicIslets.js';
import { buildLife } from '../../src/world/island/life.js';

describe('volcano placement & surface geometry rules', () => {
  test('entire volcano base and water shimmer sit strictly outside SEA.radius', () => {
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const p = volcanoRadiusAt(a, 0);
      const dist = Math.hypot(VOLCANO.x + p.x - SEA.x, VOLCANO.z + p.z - SEA.z);
      expect(dist, `perimeter angle ${i}`).toBeGreaterThan(SEA.radius + 2);
    }
    for (const sz of VOLCANO.shimmerZ) {
      expect(Math.hypot(VOLCANO.x - SEA.x, sz - SEA.z)).toBeGreaterThan(SEA.radius + 2);
    }
  });

  test('every volcanic islet stands outside SEA.radius, so the boat never sails into the rock', () => {
    const position = buildVolcanicIslets().geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const dist = Math.hypot(position.getX(i) - SEA.x, position.getZ(i) - SEA.z);
      expect(dist, `vertex ${i}`).toBeGreaterThan(SEA.radius + 2);
    }
  });

  test('the mountain is broad and gently sloped: at least three times as wide as it is tall', () => {
    expect((2 * VOLCANO.rx) / VOLCANO.height).toBeGreaterThanOrEqual(3);
    const far = VOLCANO.rimTiltAngle + Math.PI;
    const basePt = volcanoRadiusAt(far, 0);
    const rimPt = volcanoRadiusAt(far, 1);
    const midway = volcanoHeightAt((basePt.x + rimPt.x) / 2, (basePt.z + rimPt.z) / 2);
    // Half-way in, a straight-sided cone stands at half its height and a steep spire far lower.
    expect(midway).toBeGreaterThan(VOLCANO.height * 0.38);
    expect(midway).toBeLessThan(VOLCANO.height * 0.5);
  });

  test('volcano profile is concave and multi-ridged', () => {
    const radii = Array.from({ length: 20 }, (_, i) => {
      const p = volcanoRadiusAt((i / 20) * Math.PI * 2, 0.35);
      return Math.hypot(p.x / VOLCANO.rx, p.z / VOLCANO.rz);
    });
    const relief = Math.max(...radii) - Math.min(...radii);
    expect(relief).toBeGreaterThan(0.08);
    expect(relief).toBeLessThan(0.28);

    const far = VOLCANO.rimTiltAngle + Math.PI;
    const basePt = volcanoRadiusAt(far, 0);
    const rimPt = volcanoRadiusAt(far, 1);
    const midway = volcanoHeightAt((basePt.x + rimPt.x) / 2, (basePt.z + rimPt.z) / 2);
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(VOLCANO.height * 0.5);
    expect(volcanoHeightAt(basePt.x * 1.3, basePt.z * 1.3)).toBe(-VOLCANO.skirtDepth);
  });

  test('every radial line widens steadily from rim to shore, so no facet overhangs another', () => {
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      let previous = Infinity;
      for (let v = 0; v <= 1.0001; v += 0.05) {
        const p = volcanoRadiusAt(a, v);
        const r = Math.hypot(p.x, p.z);
        expect(r, `angle ${i} v ${v.toFixed(2)}`).toBeLessThan(previous);
        previous = r;
      }
    }
  });

  test('the crater is a small cup that leans a little toward the bay', () => {
    expect(VOLCANO.craterRx / VOLCANO.rx).toBeLessThan(0.14);
    expect(VOLCANO.craterRz / VOLCANO.rz).toBeLessThan(0.14);
    const far = rimHeightAt(VOLCANO.rimTiltAngle + Math.PI);
    const near = rimHeightAt(VOLCANO.rimTiltAngle);
    expect(far).toBeGreaterThan(VOLCANO.height - 0.8);
    expect(far).toBeLessThanOrEqual(VOLCANO.height);
    // Enough lean to show the glow inside from the bay, not a dish tipped at the viewer.
    expect(far - near).toBeGreaterThan(1.5);
    expect(far - near).toBeLessThan(3.5);
    expect(volcanoHeightAt(0, 0)).toBeLessThan(VOLCANO.height - 0.5);
  });

  test('the rim is notched where the lava leaves: its lowest point, with the pool brimming at it', () => {
    const { rimRing, collarRing, sectors } = volcanoSurface();
    const notch = rimHeightAt(VOLCANO.lavaNotchAngle);
    const away = (angle) => Math.abs(Math.atan2(
      Math.sin(angle - VOLCANO.lavaNotchAngle), Math.cos(angle - VOLCANO.lavaNotchAngle)));
    let walled = 0;
    for (let i = 0; i < sectors; i++) {
      const angle = (i / sectors) * Math.PI * 2;
      const wall = rimRing[i].y - collarRing[i].y;
      if (away(angle) > 0.55) {
        walled += 1;
        expect(rimHeightAt(angle) - notch, `rim at sector ${i}`).toBeGreaterThan(0.3);
        expect(wall, `crater wall at sector ${i}`).toBeGreaterThan(0.3);
      } else if (away(angle) < 0.2) {
        expect(Math.abs(wall), `pool level at the notch, sector ${i}`).toBeLessThan(0.6);
      }
    }
    expect(walled).toBeGreaterThan(sectors * 0.7);
  });

  test('the faceted surface is watertight in plan: each flank point lies in exactly one triangle', () => {
    const { triangles } = volcanoSurface();
    expect(triangles.length).toBeGreaterThan(250);
    const area = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    for (let i = 0; i < 60; i++) {
      const p = volcanoRadiusAt(i * 0.731, 0.07 + (i % 9) * 0.1);
      const hits = triangles.filter(({ a, b, c }) => {
        const d1 = area(p, a, b), d2 = area(p, b, c), d3 = area(p, c, a);
        return (d1 > 1e-9 && d2 > 1e-9 && d3 > 1e-9) || (d1 < -1e-9 && d2 < -1e-9 && d3 < -1e-9);
      });
      expect(hits.length, `sample ${i}`).toBeLessThanOrEqual(1);
      expect(volcanoHeightAt(p.x, p.z), `sample ${i} height`).toBeGreaterThan(0);
    }
  });

  test('S-curved lava river descends from the notched lip and hugs the faceted surface', () => {
    const pts = lavaRiverPath(14);
    expect(pts).toHaveLength(14);
    expect(pts[0].y).toBeGreaterThan(rimHeightAt(VOLCANO.lavaNotchAngle) - 1.5);
    expect(pts[pts.length - 1].y).toBeLessThan(4.0);
    const angles = pts.map((p) => Math.atan2(p.z / VOLCANO.rz, p.x / VOLCANO.rx));
    const turns = angles.slice(2).filter((a, i) => (a - angles[i + 1]) * (angles[i + 1] - angles[i]) < 0);
    expect(turns.length, 'the stream bends back at least once').toBeGreaterThanOrEqual(1);
    for (let i = 0; i < pts.length; i++) {
      const surfY = volcanoHeightAt(pts[i].x, pts[i].z);
      expect(pts[i].y - surfY, `spine ${i} surface clearance`).toBeGreaterThanOrEqual(0.20);
      expect(pts[i].y - surfY, `spine ${i} not floating`).toBeLessThanOrEqual(0.45);
      expect(pts[i].width).toBeGreaterThan(0.3);
      if (i > 0) expect(pts[i].y).toBeLessThanOrEqual(pts[i - 1].y + 0.05);
    }
  });
});

describe('volcano animation & reduced motion', () => {
  test('embers arc above the crater, smoke drifts upper-left, and values stay bounded', () => {
    const s = createVolcanoState();
    const r0 = stepVolcano(s, { dt: 0 });
    const r1 = stepVolcano(s, { dt: 1.2 });
    expect(r1.clock).toBeCloseTo(1.2, 5);
    expect(r1.embers).toHaveLength(VOLCANO.emberCount);
    expect(r1.smoke).toHaveLength(VOLCANO.smokeCount);
    expect(r1.embers.some((e) => e.y > VOLCANO.height + 2.5 && e.opacity > 0.5)).toBe(true);
    expect(r1.smoke.every((w) => w.x < 2 && w.y >= VOLCANO.height - VOLCANO.rimDrop)).toBe(true);
    expect(Math.max(...r1.smoke.map((w) => w.opacity))).toBeGreaterThan(0.3);
    expect(Math.min(...r1.smoke.map((w) => w.x))).toBeLessThan(-14);
    // The further a wisp has drifted left, the higher it has climbed.
    const byDrift = [...r1.smoke].sort((a, b) => b.x - a.x);
    expect(byDrift[byDrift.length - 1].y).toBeGreaterThan(byDrift[0].y + 5);
    expect(r1.calderaGlow).not.toBe(r0.calderaGlow);

    const rewound = stepVolcano(s, { dt: -5 });
    expect(rewound.clock).toBeCloseTo(1.2, 5);
    const huge = stepVolcano(s, { dt: 999 });
    for (const e of huge.embers) {
      expect(Number.isFinite(e.x) && Number.isFinite(e.y) && e.scale >= 0 && e.opacity >= 0 && e.opacity <= 1).toBe(true);
    }
    for (const w of huge.smoke) {
      expect(Number.isFinite(w.x) && Number.isFinite(w.y) && w.scaleX >= 0 && w.opacity >= 0 && w.opacity <= 1).toBe(true);
    }
  });

  test('lava leaves the crater in jets: beads strung along one arc, the leader largest', () => {
    const { jetCount, beadsPerJet } = VOLCANO;
    expect(jetCount).toBeGreaterThanOrEqual(4);
    expect(beadsPerJet).toBeGreaterThanOrEqual(5);
    expect(VOLCANO.emberCount).toBe(jetCount * beadsPerJet);
    const s = createVolcanoState();
    let strokes = 0;
    for (let i = 0; i < 70; i++) {
      const r = stepVolcano(s, { dt: i === 0 ? 0 : 0.13 });
      let longest = 0;
      for (let j = 0; j < jetCount; j++) {
        const beads = r.embers.slice(j * beadsPerJet, (j + 1) * beadsPerJet);
        let run = 1;
        for (let k = 1; k < beads.length; k++) {
          const lead = beads[k - 1], next = beads[k];
          // The same flight: both in the air, the leader further along it.
          const together = lead.opacity > 0.5 && next.opacity > 0.5 && Math.abs(lead.x) > Math.abs(next.x);
          if (!together) { run = 1; continue; }
          run += 1;
          const gap = Math.hypot(lead.x - next.x, lead.y - next.y, lead.z - next.z);
          expect(gap, `t=${r.clock.toFixed(2)} jet ${j} bead ${k}`).toBeLessThan(3.5);
          // Once both have flared up and before the leader burns out, the leader is the larger.
          if (lead.opacity > 0.99 && next.opacity > 0.99) {
            expect(lead.scale, `t=${r.clock.toFixed(2)} jet ${j} bead ${k} size`).toBeGreaterThan(next.scale);
          }
          longest = Math.max(longest, run);
        }
      }
      // Something always reads as a stroke of lava rather than a lone spark.
      expect(longest, `t=${r.clock.toFixed(2)}`).toBeGreaterThanOrEqual(3);
      strokes += 1;
    }
    expect(strokes).toBe(70);
  });

  test('the smoke is one thin trail blown to the left, joined up and swelling as it goes', () => {
    expect(VOLCANO.smokeCount).toBeGreaterThanOrEqual(9);
    const s = createVolcanoState();
    for (const dt of [0, 1.2, 3.3, 7.7]) {
      const trail = [...stepVolcano(s, { dt }).smoke].sort((a, b) => b.x - a.x);
      expect(trail[0].scaleY, 'thin where it leaves the crater').toBeLessThan(0.9);
      for (let i = 0; i < trail.length; i++) {
        const wisp = trail[i];
        expect(wisp.scaleY, `wisp ${i} is a streak`).toBeLessThan(wisp.scaleX * 0.5);
        if (i === 0) continue;
        const before = trail[i - 1];
        expect(before.x - wisp.x, `wisp ${i} overlaps the one before`).toBeLessThan(before.scaleX + wisp.scaleX);
        expect(wisp.scaleX, `wisp ${i} swells`).toBeGreaterThanOrEqual(before.scaleX);
        // Each streak lies along the trail, not across it.
        const heading = Math.atan2(wisp.y - before.y, before.x - wisp.x);
        expect(Math.abs(-wisp.rotZ - heading), `wisp ${i} heading`).toBeLessThan(0.6);
      }
    }
  });

  test('at any moment at least one ember is in the air above the rim', () => {
    const s = createVolcanoState();
    for (let i = 0; i < 80; i++) {
      const r = stepVolcano(s, { dt: i === 0 ? 0 : 0.11 });
      expect(r.embers.some((e) => e.y > VOLCANO.height && e.opacity > 0.3), `t=${r.clock.toFixed(2)}`).toBe(true);
    }
  });

  test('each ember points along its flight: nose up while rising, down while falling', () => {
    const s = createVolcanoState();
    const a = stepVolcano(s, { dt: 0.4 });
    const b = stepVolcano(s, { dt: 0.05 });
    let checked = 0;
    a.embers.forEach((from, i) => {
      const to = b.embers[i];
      if (from.opacity < 0.9 || to.opacity < 0.9) return;
      checked += 1;
      expect(Math.sign(from.pitch), `ember ${i} pitch`).toBe(Math.sign(to.y - from.y));
      expect(from.yaw, `ember ${i} yaw`).toBeCloseTo(Math.atan2(to.z - from.z, to.x - from.x), 3);
    });
    expect(checked).toBeGreaterThanOrEqual(2);
  });

  test('reducedMotion holds embers mid-arc, smoke visible, and clock still across arbitrary dt', () => {
    const s = createVolcanoState();
    const a = stepVolcano(s, { dt: 0, reducedMotion: true });
    const b = stepVolcano(s, { dt: 4.5, reducedMotion: true });
    expect(b.clock).toBe(a.clock);
    expect(b.calderaGlow).toBe(a.calderaGlow);
    expect(b.embers).toEqual(a.embers);
    expect(b.smoke).toEqual(a.smoke);
    expect(b.embers.some((e) => e.y > VOLCANO.height + 2)).toBe(true);
    expect(b.smoke.some((w) => w.opacity > 0.2)).toBe(true);
  });
});

const MESHES = ['volcano-massif', 'volcano-caldera-lava', 'volcano-embers', 'volcano-smoke', 'volcano-water-fx'];

function trianglesOf(mesh) {
  const pos = mesh.geometry.getAttribute('position');
  const out = [];
  for (let i = 0; i < pos.count; i += 3) {
    out.push([0, 1, 2].map((k) => ({ x: pos.getX(i + k), y: pos.getY(i + k), z: pos.getZ(i + k) })));
  }
  return out;
}

/** Height of a mesh's own triangles under a point, read from its vertex buffer. */
function drawnHeightAt(triangles, x, z) {
  let best = -Infinity;
  for (const [a, b, c] of triangles) {
    const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(det) < 1e-9) continue;
    const wa = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det;
    const wb = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det;
    const wc = 1 - wa - wb;
    if (wa >= -1e-6 && wb >= -1e-6 && wc >= -1e-6) best = Math.max(best, wa * a.y + wb * b.y + wc * c.y);
  }
  return best;
}

describe('volcanoMesh procedural sculpture', () => {
  const build = (reducedMotion = false) => buildVolcano({ reducedMotion, time: { value: 0 } });

  test('builds the five named meshes within the draw-call and triangle budget', () => {
    const volcano = build();
    expect(volcano.group.name).toBe('volcano-backdrop');
    expect(volcano.group.position.toArray()).toEqual([VOLCANO.x, 0, VOLCANO.z]);
    const meshes = [];
    volcano.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
    expect(meshes.map((m) => m.name).sort()).toEqual([...MESHES].sort());
    let triangles = 0;
    for (const mesh of meshes) {
      triangles += mesh.geometry.getAttribute('position').count / 3 * (mesh.isInstancedMesh ? mesh.count : 1);
    }
    expect(triangles).toBeGreaterThan(300);
    expect(triangles).toBeLessThanOrEqual(2600);
    volcano.dispose();
  });

  test('scene fog reaches only the foot: rock and lava fade it out with height, fire and smoke take none', () => {
    const volcano = build();
    const compiled = (name) => {
      const mesh = volcano.group.getObjectByName(name);
      const shader = {
        uniforms: {},
        vertexShader: '#include <common>\n#include <begin_vertex>',
        fragmentShader: '#include <common>\n#include <color_fragment>\n#include <fog_fragment>',
      };
      mesh.material.onBeforeCompile?.(shader);
      return { mesh, shader };
    };
    for (const name of ['volcano-massif', 'volcano-caldera-lava']) {
      const { mesh, shader } = compiled(name);
      // Plain fog would pale the whole mountain with distance; it is wanted only at the
      // waterline, where the rock has to match the sea it stands in.
      expect(mesh.material.fog, name).toBe(true);
      expect(shader.fragmentShader, name).not.toContain('#include <fog_fragment>');
      expect(shader.fragmentShader, name).toContain('smoothstep(0.0, uFogTop, vWorldY)');
      expect(shader.uniforms.uFogTop.value, name).toBeGreaterThan(4);
      expect(shader.uniforms.uFogTop.value, name).toBeLessThan(VOLCANO.height * 0.4);
    }
    for (const name of ['volcano-embers', 'volcano-smoke']) {
      expect(volcano.group.getObjectByName(name).material.fog, name).toBe(false);
    }
    // The reflection lies on the sea and must fade into the haze exactly as the sea does.
    const water = compiled('volcano-water-fx');
    expect(water.mesh.material.fog).toBe(true);
    expect(water.shader.fragmentShader).toContain('#include <fog_fragment>');
    for (const name of MESHES) expect(volcano.group.getObjectByName(name).castShadow, name).toBe(false);
    volcano.dispose();
  });

  const linearColours = (mesh) => {
    const colour = mesh.geometry.getAttribute('color');
    return Array.from({ length: colour.count }, (_, i) => [colour.getX(i), colour.getY(i), colour.getZ(i)]);
  };

  test('smoke is dark violet, jets are orange lava, and the pool has no pale centre', () => {
    const volcano = build();
    const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const smoke = linearColours(volcano.group.getObjectByName('volcano-smoke'));
    for (const tone of smoke) {
      expect(luminance(tone)).toBeLessThan(0.2);
      expect(tone[2], 'violet, not grey').toBeGreaterThan(tone[1] * 1.6);
    }
    for (const [r, g, b] of linearColours(volcano.group.getObjectByName('volcano-embers'))) {
      expect(r).toBeGreaterThan(0.9);
      expect(g, 'orange, not pale yellow').toBeLessThan(0.5);
      expect(b).toBeLessThan(0.1);
    }
    for (const tone of linearColours(volcano.group.getObjectByName('volcano-caldera-lava'))) {
      expect(tone[2], 'no near-white lava').toBeLessThan(0.3);
    }
    volcano.dispose();
  });

  test('the lower slopes keep their colour down to the waterline instead of paling into haze', () => {
    const volcano = build();
    const massif = volcano.group.getObjectByName('volcano-massif');
    const pos = massif.geometry.getAttribute('position');
    const luminance = linearColours(massif).map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b);
    let low = 0, high = 0, lowCount = 0, highCount = 0;
    for (let t = 0; t < pos.count; t += 3) {
      const heights = [0, 1, 2].map((k) => pos.getY(t + k));
      // The skirt lies under the sea.
      if (Math.min(...heights) < 0) continue;
      heights.forEach((y, k) => {
        if (y < 1) { low += luminance[t + k]; lowCount += 1; }
        if (y > 10 && y < VOLCANO.height - 4) { high += luminance[t + k]; highCount += 1; }
      });
    }
    expect(lowCount).toBeGreaterThan(30);
    expect(highCount).toBeGreaterThan(30);
    // The foot stands in blue water now: a light wash of sea haze, not a pale band.
    expect((low / lowCount) / (high / highCount)).toBeLessThan(1.5);
    volcano.dispose();
  });

  test('transparent layers draw after the water without writing depth', () => {
    const volcano = build();
    for (const name of ['volcano-smoke', 'volcano-water-fx']) {
      const mesh = volcano.group.getObjectByName(name);
      expect(mesh.renderOrder, name).toBe(2);
      expect(mesh.material.depthWrite, name).toBe(false);
      expect(mesh.material.transparent, name).toBe(true);
    }
    expect(volcano.group.getObjectByName('volcano-massif').renderOrder).toBe(0);
    volcano.dispose();
  });

  test('every massif facet faces outward: flanks away from the axis, the crater wall up', () => {
    const volcano = build();
    const massif = volcano.group.getObjectByName('volcano-massif');
    expect(massif.material.side).toBe(FrontSide);
    let inward = 0, flanks = 0;
    for (const [a, b, c] of trianglesOf(massif)) {
      const e1 = [b.x - a.x, b.y - a.y, b.z - a.z], e2 = [c.x - a.x, c.y - a.y, c.z - a.z];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const mx = (a.x + b.x + c.x) / 3, mz = (a.z + b.z + c.z) / 3;
      const insideCrater = Math.hypot(mx / VOLCANO.craterRx, mz / VOLCANO.craterRz) < 0.97;
      if (insideCrater) {
        if (n[1] <= 0) inward += 1;
      } else {
        flanks += 1;
        if (n[0] * mx + n[2] * mz <= 0) inward += 1;
      }
    }
    expect(flanks).toBeGreaterThan(250);
    expect(inward).toBe(0);
    volcano.dispose();
  });

  test('the drawn massif is the surface the rules describe', () => {
    const volcano = build();
    const drawn = trianglesOf(volcano.group.getObjectByName('volcano-massif'));
    for (let i = 0; i < 40; i++) {
      const p = volcanoRadiusAt(i * 0.731, 0.27 + (i % 8) * 0.09);
      expect(drawnHeightAt(drawn, p.x, p.z), `sample ${i}`).toBeCloseTo(volcanoHeightAt(p.x, p.z), 3);
    }
    volcano.dispose();
  });

  test('lava and molten pool lie on the drawn massif: never buried, never floating', () => {
    const volcano = build();
    const drawn = trianglesOf(volcano.group.getObjectByName('volcano-massif'));
    const lava = volcano.group.getObjectByName('volcano-caldera-lava');
    expect(lava.material.side).toBe(FrontSide);
    const pos = lava.geometry.getAttribute('position');
    expect(pos.count).toBeGreaterThan(90);
    let lowest = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const gap = pos.getY(i) - drawnHeightAt(drawn, pos.getX(i), pos.getZ(i));
      expect(gap, `lava vertex ${i} clearance`).toBeGreaterThanOrEqual(0.04);
      // The sheet bridges small gullies bank to bank; anything near a whole unit has come adrift.
      expect(gap, `lava vertex ${i} not floating`).toBeLessThanOrEqual(0.75);
      lowest = Math.min(lowest, pos.getY(i));
    }
    expect(lowest, 'the stream reaches the lower flank').toBeLessThan(4);
    for (const [a, b, c] of trianglesOf(lava)) {
      const normalY = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      expect(normalY, 'lava faces up').toBeGreaterThan(0);
    }
    volcano.dispose();
  });

  test('no lava triangle dips under the rock between its corners, where it crosses a crease', () => {
    const volcano = build();
    const drawn = trianglesOf(volcano.group.getObjectByName('volcano-massif'));
    const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 });
    let lowest = Infinity;
    for (const [a, b, c] of trianglesOf(volcano.group.getObjectByName('volcano-caldera-lava'))) {
      const centroid = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 };
      for (const p of [centroid, mid(a, b), mid(b, c), mid(c, a), mid(centroid, a), mid(centroid, b), mid(centroid, c)]) {
        lowest = Math.min(lowest, p.y - drawnHeightAt(drawn, p.x, p.z));
      }
    }
    expect(lowest).toBeGreaterThanOrEqual(0);
    volcano.dispose();
  });

  test('the stream is drawn at the height the rules give its spine', () => {
    const volcano = build();
    const pos = volcano.group.getObjectByName('volcano-caldera-lava').geometry.getAttribute('position');
    for (const point of lavaRiverPath(30).slice(3, 27)) {
      let nearest = Infinity, y = 0;
      for (let i = 0; i < pos.count; i++) {
        const d = Math.hypot(pos.getX(i) - point.x, pos.getZ(i) - point.z);
        if (d < nearest) { nearest = d; y = pos.getY(i); }
      }
      expect(nearest, `spine t=${point.t}`).toBeLessThan(1e-3);
      expect(y, `spine t=${point.t}`).toBeGreaterThanOrEqual(point.y - 1e-3);
    }
    volcano.dispose();
  });

  test('the water effects stay outside the sailable sea', () => {
    const volcano = build();
    const pos = volcano.group.getObjectByName('volcano-water-fx').geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const dist = Math.hypot(VOLCANO.x + pos.getX(i) - SEA.x, VOLCANO.z + pos.getZ(i) - SEA.z);
      expect(dist, `water fx vertex ${i}`).toBeGreaterThan(SEA.radius + 2);
    }
    volcano.dispose();
  });

  test('update steps the eruption; reduced motion holds one pose; dispose releases everything', () => {
    const volcano = build();
    expect(volcano.snapshot()).toMatchObject({ clock: 0, smokeCount: VOLCANO.smokeCount });
    expect(volcano.snapshot().emberPeakY).toBeGreaterThan(VOLCANO.height);
    const embers = volcano.group.getObjectByName('volcano-embers');
    const before = Array.from(embers.instanceMatrix.array);
    volcano.update(2.0, 0.5);
    expect(volcano.snapshot().clock).toBeCloseTo(0.5, 5);
    expect(Array.from(embers.instanceMatrix.array)).not.toEqual(before);

    const still = build(true);
    const held = still.snapshot();
    const stillEmbers = Array.from(still.group.getObjectByName('volcano-embers').instanceMatrix.array);
    still.update(3.0, 1.5);
    expect(still.snapshot()).toEqual(held);
    expect(held.calderaGlow).toBe(1);
    expect(Array.from(still.group.getObjectByName('volcano-embers').instanceMatrix.array)).toEqual(stillEmbers);

    const disposed = [];
    volcano.group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.addEventListener('dispose', () => disposed.push(`${o.name}-geometry`));
      o.material.addEventListener('dispose', () => disposed.push(`${o.name}-material`));
    });
    volcano.dispose();
    still.dispose();
    expect(disposed.sort()).toEqual(MESHES.flatMap((n) => [`${n}-geometry`, `${n}-material`]).sort());
  });
});

describe('volcano in island life', () => {
  test('buildLife mounts the backdrop, steps it with the frame, snapshots it and disposes it', () => {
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
      const backdrop = life.group.getObjectByName('volcano-backdrop');
      expect(backdrop).toBeTruthy();
      expect(life.volcanoSnapshot()).toMatchObject({ clock: 0, smokeCount: VOLCANO.smokeCount });
      expect(life.volcanoSnapshot().emberPeakY).toBeGreaterThan(VOLCANO.height);
      life.update(1.5, { x: 4, z: -4, heading: 0 }, 0.5);
      expect(life.volcanoSnapshot().clock).toBe(0.5);
      let released = 0;
      backdrop.getObjectByName('volcano-massif').geometry.addEventListener('dispose', () => { released += 1; });
      life.dispose();
      expect(released).toBe(1);
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
