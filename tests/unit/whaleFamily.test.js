import { describe, expect, test } from 'vitest';
import { FrontSide } from 'three';
import { isWater } from '../../src/game/island.js';
import { planIsland } from '../../src/game/islandPlan.js';
import { shoalFactorAt } from '../../src/game/waterSurface.js';
import { FISHERMAN_CYCLE, fishermanPose } from '../../src/game/coastalLife.js';
import {
  WHALE_DIVE_DURATION, WHALE_POD, WHALE_REARM_RADIUS, WHALE_TRIGGER_RADIUS,
  createWhaleFamily, stepWhaleFamily,
} from '../../src/game/whaleFamily.js';
import { buildWhaleFamily } from '../../src/world/island/whaleFamilyMesh.js';
import { buildLife } from '../../src/world/island/life.js';

describe('whale family placement & clearance', () => {
  test('all three whales sit in deep open water clear of coast, shoals, and the fisherman loop', () => {
    expect(WHALE_POD.map((m) => m.id)).toEqual(['mother', 'calf-back', 'calf-front']);
    for (const m of WHALE_POD) {
      expect(isWater(m.x, m.z, 4), `${m.id} water pad`).toBe(true);
      expect(shoalFactorAt(m.x, m.z), `${m.id} center deep blue`).toBeLessThan(0.05);
      // Full scaled hull perimeter (including tail/rings) must stay clear of shoal seabed during dives.
      const perimeterR = 3.6 * m.scale;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        expect(
          shoalFactorAt(m.x + Math.cos(a) * perimeterR, m.z + Math.sin(a) * perimeterR),
          `${m.id} perimeter angle ${i}`,
        ).toBeLessThan(0.05);
      }
      for (let t = 0; t < FISHERMAN_CYCLE; t += 0.5) {
        const f = fishermanPose(t);
        expect(Math.hypot(f.x - m.x, f.z - m.z), `${m.id} vs fisherman t=${t}`).toBeGreaterThan(15);
      }
    }
  });
});

describe('whale family dive & breathing rules', () => {
  test('triggers one staggered dive when boat enters trigger radius and re-arms only after leaving rearm radius', () => {
    const pod = createWhaleFamily();
    const mother = WHALE_POD[0];

    // Far away: idle, mother spout breathes calmly.
    const far = stepWhaleFamily(pod, { boat: { x: 4, z: -4 }, dt: 0.5 });
    expect(far.triggered).toBe(false);
    expect(far.state).toBe('idle');
    expect(far.members[0].spoutScale).toBeGreaterThan(0);

    // Approach inside WHALE_TRIGGER_RADIUS: triggers once.
    const nearBoat = { x: mother.x + WHALE_TRIGGER_RADIUS - 3, z: mother.z };
    const hit = stepWhaleFamily(pod, { boat: nearBoat, dt: 0.1 });
    expect(hit.triggered).toBe(true);
    expect(hit.state).toBe('diving');
    expect(hit.dives).toBe(1);

    // Mid-dive (~1.3s): mother dips deeper first while front calf lags behind (staggered).
    let mid = hit;
    for (let i = 0; i < 12; i++) mid = stepWhaleFamily(pod, { boat: nearBoat, dt: 0.1 });
    expect(mid.members[0].yOffset).toBeLessThan(-0.8);
    expect(mid.members[0].yOffset).toBeLessThan(mid.members[2].yOffset);
    expect(mid.members[0].spoutOpacity).toBe(0);
    expect(mid.diveRipples.some((r) => r.active && r.opacity > 0)).toBe(true);

    // Finish dive while still inside re-arm radius: returns to idle, stays disarmed (no repeat dive).
    let settled = mid;
    for (let i = 0; i < Math.ceil(WHALE_DIVE_DURATION * 10); i++) {
      settled = stepWhaleFamily(pod, { boat: nearBoat, dt: 0.1 });
      expect(settled.triggered).toBe(false);
    }
    expect(settled.state).toBe('idle');
    expect(settled.armed).toBe(false);
    expect(settled.dives).toBe(1);

    // Leave beyond WHALE_REARM_RADIUS: re-arms; returning triggers dive #2.
    const away = stepWhaleFamily(pod, { boat: { x: mother.x + WHALE_REARM_RADIUS + 3, z: mother.z }, dt: 0.1 });
    expect(away.armed).toBe(true);
    const hit2 = stepWhaleFamily(pod, { boat: nearBoat, dt: 0.1 });
    expect(hit2.triggered).toBe(true);
    expect(hit2.dives).toBe(2);
  });

  test('reducedMotion holds all three whales surfaced, still, with calm static spout and no dive trigger', () => {
    const pod = createWhaleFamily();
    const mother = WHALE_POD[0];
    const res = stepWhaleFamily(pod, { boat: { x: mother.x + 2, z: mother.z }, dt: 1.0, reducedMotion: true });
    expect(res.triggered).toBe(false);
    expect(res.state).toBe('idle');
    expect(res.members.every((m) => m.yOffset === 0 && m.pitch === 0)).toBe(true);
    expect(res.members[0].spoutScale).toBeGreaterThan(0.5);
    expect(res.diveRipples.every((r) => !r.active)).toBe(true);
  });
});

describe('whaleFamilyMesh procedural sculpture', () => {
  test('builds all 3 whales, spout, and wave-riding rings within triangle budget and disposes cleanly', () => {
    const wf = buildWhaleFamily({ reducedMotion: false, time: { value: 0 } });
    const mother = wf.group.getObjectByName('whale-mother');
    expect(mother).toBeTruthy();
    expect(wf.group.getObjectByName('whale-calf-back')).toBeTruthy();
    expect(wf.group.getObjectByName('whale-calf-front')).toBeTruthy();
    expect(wf.group.getObjectByName('whale-spout')).toBeTruthy();
    const rings = wf.group.getObjectByName('whale-rings');
    expect(rings?.children.length).toBeGreaterThanOrEqual(2);
    expect(rings.children.every((r) => r.renderOrder === 2)).toBe(true);

    let tris = 0;
    let meshes = 0;
    wf.group.traverse((obj) => {
      if (!obj.isMesh) return;
      meshes += 1;
      const { index, attributes } = obj.geometry;
      tris += ((index?.count ?? attributes.position.count) / 3) * (obj.isInstancedMesh ? obj.count : 1);
    });
    expect(tris).toBeGreaterThan(400);
    expect(tris).toBeLessThanOrEqual(3200);
    // Plan global constraint: whale family <= 6 draw calls / meshes.
    expect(meshes).toBeLessThanOrEqual(6);

    // Body uses FrontSide with outward-facing normals (no DoubleSide hiding inside-out faces)
    // and no oversized belly box protruding past the tapered rear tail.
    const bodyMesh = wf.group.getObjectByName('whale-bodies');
    expect(bodyMesh).toBeTruthy();
    expect(bodyMesh.material.side).toBe(FrontSide);
    const pos = bodyMesh.geometry.getAttribute('position');
    let inwardCount = 0;
    for (let i = 0; i < pos.count; i += 3) {
      const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
      const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
      const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2);
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      // Centroid relative to whale interior spine [0, 0.25, 0]
      const mx = (ax + bx + cx) / 3;
      const my = (ay + by + cy) / 3 - 0.25;
      const mz = (az + bz + cz) / 3;
      // Exclude the intentionally downward-facing underside ledge of the overhanging upper lip.
      const isLipUnderside = my > 0.65 && ny < 0 && Math.abs(ny) > Math.hypot(nx, nz) * 1.5;
      if (!isLipUnderside && nx * mx + ny * my + nz * mz < -0.05) inwardCount += 1;
      // Tapered tail aft of x = -2.45 must not be wider than 1.15 units (no wide belly box overhang).
      for (const [vx, vz] of [[ax, az], [bx, bz], [cx, cz]]) {
        if (vx < -2.45) expect(Math.abs(vz), `tail overhang at x=${vx.toFixed(2)}`).toBeLessThanOrEqual(1.15);
      }
    }
    expect(inwardCount).toBe(0);

    // Eyes sit cleanly outside cheek width (|z| >= 1.79) and both catchlights sit strictly in front of the pupil along the eye plane normal.
    const eyeMesh = wf.group.getObjectByName('whale-eyes');
    expect(eyeMesh).toBeTruthy();
    const eyePos = eyeMesh.geometry.getAttribute('position');
    const eyeCol = eyeMesh.geometry.getAttribute('color');
    let minAbsZ = Infinity;
    let maxPupilProj = -Infinity;
    let minGlintProj = Infinity;
    for (let i = 0; i < eyePos.count; i++) {
      const vx = eyePos.getX(i), vy = eyePos.getY(i), vz = eyePos.getZ(i);
      const side = Math.sign(vz);
      minAbsZ = Math.min(minAbsZ, Math.abs(vz));
      // Signed projection along the eye plane's outward normal (0.03, 0.20, 0.979 * side).
      const proj = vx * 0.03 + vy * 0.20 + vz * 0.979 * side;
      const r = eyeCol.getX(i), g = eyeCol.getY(i), b = eyeCol.getZ(i);
      if (r < 0.05 && g < 0.05 && b < 0.05) maxPupilProj = Math.max(maxPupilProj, proj);
      // Glints have lift 0.032 (proj > base + 0.025) vs outer white ring (lift 0).
      if (r > 0.7 && g > 0.8 && b > 0.9 && proj > 2.025) minGlintProj = Math.min(minGlintProj, proj);
    }
    expect(minAbsZ).toBeGreaterThanOrEqual(1.79);
    expect(minGlintProj).toBeLessThan(Infinity);
    expect(minGlintProj).toBeGreaterThan(maxPupilProj + 0.01);

    const anchor = WHALE_POD[0];
    wf.update(1.0, { x: anchor.x + 4, z: anchor.z }, 0.5);
    expect(wf.snapshot()).toMatchObject({ state: 'diving', dives: 1 });
    wf.dispose();
  });

  test('buildLife mounts whale-family, steps dive state, exposes whaleSnapshot, and disposes cleanly', () => {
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
      expect(life.group.getObjectByName('whale-family')).toBeTruthy();
      expect(life.whaleSnapshot()).toMatchObject({ state: 'idle', armed: true, dives: 0 });
      const anchor = WHALE_POD[0];
      life.update(0.5, { x: anchor.x + 4, z: anchor.z, heading: 0 }, 0.5);
      expect(life.whaleSnapshot()).toMatchObject({ state: 'diving', dives: 1 });
      life.dispose();
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
