import { describe, expect, test } from 'vitest';
import { FrontSide, Matrix4 } from 'three';
import { isWater, RING } from '../../src/game/island.js';
import { planIsland } from '../../src/game/islandPlan.js';
import { shoalFactorAt } from '../../src/game/waterSurface.js';
import { NARA } from '../../src/game/nara.js';
import { SUPPLY } from '../../src/game/supplyBoat.js';
import { OCTOPUS } from '../../src/game/octopus.js';
import {
  DOLPHINS, DOLPHIN_MEMBERS, createDolphinPod, stepDolphins, triggerDolphinBellLeap,
} from '../../src/game/dolphins.js';
import { buildDolphinPod } from '../../src/world/island/dolphinMesh.js';
import { buildLife } from '../../src/world/island/life.js';

function minDistToPolyline(x, z, points, closed = false) {
  let best = Infinity;
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[(i + 1) % points.length];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), z - (az + t * dz)));
  }
  return best;
}

describe('dolphin pod placement & traffic clearance', () => {
  test('full outer dolphin orbit stays in deep open water clear of Supply Boat, Nara, Octopus, and RING', () => {
    expect(DOLPHIN_MEMBERS.map((m) => m.id)).toEqual(['lead', 'wing-inner', 'wing-outer']);
    const maxOffset = Math.max(...DOLPHIN_MEMBERS.map((m) => Math.abs(m.radialOffset)));
    const outerRx = DOLPHINS.rx + maxOffset;
    const outerRz = DOLPHINS.rz + maxOffset;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const x = DOLPHINS.x + Math.cos(a) * outerRx;
      const z = DOLPHINS.z + Math.sin(a) * outerRz;
      expect(isWater(x, z, 3), `orbit angle ${i} water`).toBe(true);
      expect(shoalFactorAt(x, z), `orbit angle ${i} deep blue`).toBeLessThan(0.05);
      expect(minDistToPolyline(x, z, SUPPLY.route, false), `orbit ${i} vs Supply Boat`).toBeGreaterThanOrEqual(9);
      expect(minDistToPolyline(x, z, NARA.route, true), `orbit ${i} vs Nara`).toBeGreaterThanOrEqual(16);
      expect(Math.hypot(x - OCTOPUS.x, z - OCTOPUS.z), `orbit ${i} vs Octopus`).toBeGreaterThanOrEqual(20);
      expect(minDistToPolyline(x, z, RING, true), `orbit ${i} vs RING`).toBeGreaterThanOrEqual(22);
    }
  });
});

describe('dolphin pod idle leaps, approach hysteresis, bell leap, and hull avoidance', () => {
  test('idle pod cruises visibly with staggered leaps, triggers 1x sync leap on approach, and re-arms on exit', () => {
    const pod = createDolphinPod();
    const farBoat = { x: 4, z: -4 };

    // Opening frame already shows a leaping dolphin so the pod reads clearly from afar.
    const opening = stepDolphins(pod, { boat: farBoat, dt: 0 });
    expect(opening.state).toBe('idle');
    expect(opening.triggered).toBe(false);
    expect(opening.members).toHaveLength(3);
    expect(opening.members.some((m) => m.y > 0.8)).toBe(true);

    // Approach within triggerRadius (15 u): triggers celebratory sync leap once.
    const nearBoat = { x: DOLPHINS.x - DOLPHINS.triggerRadius + 3, z: DOLPHINS.z };
    const hit = stepDolphins(pod, { boat: nearBoat, dt: 0.1 });
    expect(hit.triggered).toBe(true);
    expect(hit.state).toBe('sync');
    expect(hit.leaps).toBe(1);

    // Mid-sync (~0.85 s): lead dolphin peaks high (> 2.5 u) and splash rings activate.
    let mid = hit;
    let maxPeak = -Infinity;
    let sawRing = false;
    let sawDroplet = false;
    for (let i = 0; i < 12; i++) {
      mid = stepDolphins(pod, { boat: nearBoat, dt: 0.1 });
      maxPeak = Math.max(maxPeak, ...mid.members.map((m) => m.y));
      if (mid.rings.some((r) => r.active && r.opacity > 0.05)) sawRing = true;
      if (mid.droplets.some((d) => d.active && d.scale > 0)) sawDroplet = true;
    }
    expect(maxPeak).toBeGreaterThan(2.5);
    expect(sawRing).toBe(true);
    expect(sawDroplet).toBe(true);

    // Finish sync while still inside rearmRadius: returns to idle, stays disarmed.
    let settled = mid;
    for (let i = 0; i < 20; i++) {
      settled = stepDolphins(pod, { boat: nearBoat, dt: 0.1 });
      expect(settled.triggered).toBe(false);
    }
    expect(settled.state).toBe('idle');
    expect(settled.armed).toBe(false);
    expect(settled.leaps).toBe(1);

    // Leave beyond rearmRadius (22 u): re-arms; returning triggers leap #2.
    const away = stepDolphins(pod, { boat: { x: DOLPHINS.x - DOLPHINS.rearmRadius - 3, z: DOLPHINS.z }, dt: 0.1 });
    expect(away.armed).toBe(true);
    const hit2 = stepDolphins(pod, { boat: nearBoat, dt: 0.1 });
    expect(hit2.triggered).toBe(true);
    expect(hit2.leaps).toBe(2);
  });

  test('pod members maintain non-overlapping separation and smooth 60 fps motion across idle/sync transitions', () => {
    const pod = createDolphinPod();
    const farBoat = { x: 4, z: -4 };
    const nearBoat = { x: DOLPHINS.x - 11, z: DOLPHINS.z };

    // Pairwise separation across a full 30 s orbit exceeds combined body half-lengths (zero interpenetration).
    let prev = stepDolphins(pod, { boat: farBoat, dt: 0 });
    let maxDy = 0;
    let maxDpitch = 0;
    for (let stepIdx = 0; stepIdx < 1875; stepIdx++) {
      // Trigger approach sync at t ~ 4 s while dolphins are mid-idle-leap, then settle back to idle.
      const boat = stepIdx >= 250 && stepIdx < 420 ? nearBoat : farBoat;
      const cur = stepDolphins(pod, { boat, dt: 0.016 });
      for (let i = 0; i < cur.members.length; i++) {
        for (let j = i + 1; j < cur.members.length; j++) {
          const a = cur.members[i];
          const b = cur.members[j];
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          expect(d, `pair ${i}-${j} at step ${stepIdx}`).toBeGreaterThan((a.scale + b.scale) * 2.02);
        }
        maxDy = Math.max(maxDy, Math.abs(cur.members[i].y - prev.members[i].y));
        maxDpitch = Math.max(maxDpitch, Math.abs(cur.members[i].pitch - prev.members[i].pitch));
      }
      prev = { members: cur.members.map((m) => ({ ...m })) };
    }
    expect(maxDy).toBeLessThanOrEqual(0.45);
    expect(maxDpitch).toBeLessThanOrEqual(0.25);
  });

  test('ringing the bell within 22 u triggers a synchronized leap when idle and ignores mid-sync re-triggers', () => {
    const pod = createDolphinPod();
    // Too far: ignored.
    expect(triggerDolphinBellLeap(pod, { x: 4, z: -4 })).toBe(false);
    expect(pod.bellLeaps).toBe(0);

    // Disarm via proximity; ringing mid-sync is ignored so airborne dolphins never snap downward.
    const near = { x: DOLPHINS.x - 12, z: DOLPHINS.z };
    stepDolphins(pod, { boat: near, dt: 0.1 });
    expect(pod.state).toBe('sync');
    expect(triggerDolphinBellLeap(pod, near)).toBe(false);
    expect(pod.bellLeaps).toBe(0);

    // Let proximity sync settle back to idle (stays disarmed).
    for (let i = 0; i < 30; i++) stepDolphins(pod, { boat: near, dt: 0.1 });
    expect(pod.state).toBe('idle');
    expect(pod.armed).toBe(false);

    // Ring bell within 22 u while idle & disarmed: triggers sync leap immediately.
    const bellBoat = { x: DOLPHINS.x - 18, z: DOLPHINS.z };
    expect(triggerDolphinBellLeap(pod, bellBoat)).toBe(true);
    expect(pod.state).toBe('sync');
    expect(pod.bellLeaps).toBe(1);
    expect(pod.leaps).toBe(2);
    let peak = -Infinity;
    for (let i = 0; i < 16; i++) {
      const f = stepDolphins(pod, { boat: bellBoat, dt: 0.08 });
      peak = Math.max(peak, ...f.members.map((m) => m.y));
    }
    expect(peak).toBeGreaterThan(2.2);
  });

  test('hull avoidance submerges dolphins before bow contact (<= 5.7 u) and latches through the active leap', () => {
    const pod = createDolphinPod();
    const initial = stepDolphins(pod, { boat: { x: 4, z: -4 }, dt: 0 });
    const lead = initial.members[0];
    // Park boat 5.7 u ahead of the lead dolphin (within combined boat+dolphin reach) during a sync leap.
    const bowBoat = { x: lead.x - 5.7, z: lead.z };
    triggerDolphinBellLeap(pod, bowBoat);
    let frame = initial;
    for (let i = 0; i < 12; i++) frame = stepDolphins(pod, { boat: bowBoat, dt: 0.06 });
    expect(frame.members[0].y).toBeLessThan(-1.8);
    expect(frame.members[0].avoidance).toBe(1);
    for (let i = 0; i < 4; i++) expect(frame.droplets[i].active).toBe(false);

    // Boat moves away mid-leap: latch prevents the ducked dolphin from popping straight back into mid-air.
    const afterLeave = stepDolphins(pod, { boat: { x: 4, z: -4 }, dt: 0.08 });
    expect(afterLeave.members[0].y).toBeLessThan(-0.5);
  });

  test('reducedMotion freezes all three dolphins in a graceful static arch and ignores approach & bell', () => {
    const pod = createDolphinPod();
    const nearBoat = { x: DOLPHINS.x - 10, z: DOLPHINS.z };
    const a = stepDolphins(pod, { boat: nearBoat, dt: 0, reducedMotion: true });
    expect(triggerDolphinBellLeap(pod, nearBoat, { reducedMotion: true })).toBe(false);
    const b = stepDolphins(pod, { boat: nearBoat, dt: 5.0, reducedMotion: true });
    expect(b.state).toBe('idle');
    expect(b.leaps).toBe(0);
    expect(b.bellLeaps).toBe(0);
    expect(b.members.every((m) => m.y > 0.8)).toBe(true);
    expect(b.members).toEqual(a.members);
    expect(b.rings.some((r) => r.active && r.opacity > 0.3)).toBe(true);
    expect(b.droplets.every((d) => !d.active)).toBe(true);
  });

  test('large or negative dt remains finite and bounded', () => {
    const pod = createDolphinPod();
    const res = stepDolphins(pod, { boat: { x: 4, z: -4 }, dt: -2 });
    const huge = stepDolphins(pod, { boat: { x: 4, z: -4 }, dt: 1000 });
    for (const out of [res, huge]) {
      for (const m of out.members) {
        expect(Number.isFinite(m.x) && Number.isFinite(m.y) && Number.isFinite(m.z) && Number.isFinite(m.pitch)).toBe(true);
      }
      for (const r of out.rings) {
        expect(Number.isFinite(r.scale) && r.opacity >= 0 && r.opacity <= 1).toBe(true);
      }
    }
  });
});

describe('dolphinMesh procedural sculpture', () => {
  test('builds 4 instanced meshes within draw-call & triangle budgets, FrontSide outward normals, flush eyes, and clean disposal', () => {
    const dp = buildDolphinPod({ reducedMotion: false, time: { value: 0 } });
    expect(dp.group.name).toBe('dolphin-pod');

    const bodies = dp.group.getObjectByName('dolphin-bodies');
    const eyes = dp.group.getObjectByName('dolphin-eyes');
    const rings = dp.group.getObjectByName('dolphin-rings');
    const droplets = dp.group.getObjectByName('dolphin-droplets');
    expect(bodies).toBeTruthy();
    expect(eyes).toBeTruthy();
    expect(rings).toBeTruthy();
    expect(droplets).toBeTruthy();

    expect(bodies.renderOrder).toBe(0);
    expect(bodies.castShadow).toBe(false);
    expect(bodies.material.side).toBe(FrontSide);
    expect(eyes.renderOrder).toBe(0);
    expect(eyes.material.side).toBe(FrontSide);
    expect(rings.renderOrder).toBe(2);
    expect(rings.material.depthWrite).toBe(false);
    expect(droplets.renderOrder).toBe(2);
    expect(droplets.material.depthWrite).toBe(false);

    let tris = 0;
    let meshes = 0;
    dp.group.traverse((obj) => {
      if (!obj.isMesh) return;
      meshes += 1;
      const { index, attributes } = obj.geometry;
      tris += ((index?.count ?? attributes.position.count) / 3) * (obj.isInstancedMesh ? obj.count : 1);
    });
    expect(meshes).toBeLessThanOrEqual(4);
    expect(tris).toBeGreaterThan(400);
    expect(tris).toBeLessThanOrEqual(2200);

    // Torso triangles (first 180 triangles = 8 loft bands x 10 quads x 2 tris + 20 nose/tail cap tris)
    // must wind strictly outward around the dolphin's arched spine.
    const pos = bodies.geometry.getAttribute('position');
    let inwardTorso = 0;
    const torsoVerts = 180 * 3;
    for (let i = 0; i < Math.min(pos.count, torsoVerts); i += 3) {
      const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
      const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
      const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2);
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      const mx = (ax + bx + cx) / 3;
      const my = (ay + by + cy) / 3;
      const mz = (az + bz + cz) / 3;
      // Local spine axis center roughly y = 0.08 at chest, tapering to -0.23 at tail and -0.06 at beak.
      const spineY = mx < 0 ? 0.08 + (mx / 1.66) * 0.31 : 0.08 - (mx / 1.94) * 0.14;
      const rx = mx - Math.max(-1.6, Math.min(1.75, mx));
      const ry = my - spineY;
      const rz = mz;
      if (nx * rx + ny * ry + nz * rz < -0.002) inwardTorso += 1;
    }
    expect(inwardTorso).toBe(0);

    // Eyes sit cleanly outside the cheek (|z| >= 0.44) and catchlight sits proud of the pupil.
    const eyePos = eyes.geometry.getAttribute('position');
    const eyeCol = eyes.geometry.getAttribute('color');
    let minAbsZ = Infinity;
    let maxPupilProj = -Infinity;
    let minGlintProj = Infinity;
    for (let i = 0; i < eyePos.count; i++) {
      const vx = eyePos.getX(i), vy = eyePos.getY(i), vz = eyePos.getZ(i);
      const side = Math.sign(vz);
      minAbsZ = Math.min(minAbsZ, Math.abs(vz));
      const proj = vx * 0.30 + vy * 0.14 + vz * 0.943 * side;
      const r = eyeCol.getX(i), g = eyeCol.getY(i), b = eyeCol.getZ(i);
      if (r < 0.05 && g < 0.05 && b < 0.05) maxPupilProj = Math.max(maxPupilProj, proj);
      if (r > 0.95 && g > 0.95 && b > 0.95 && proj > 0.80) minGlintProj = Math.min(minGlintProj, proj);
    }
    expect(minAbsZ).toBeGreaterThanOrEqual(0.44);
    expect(minGlintProj).toBeLessThan(Infinity);
    expect(minGlintProj).toBeGreaterThan(maxPupilProj + 0.005);

    // Active splash rings scale only in XZ (Y-scale === 1) so waveHeight(xz) + lift is never distorted.
    const mat = new Matrix4();
    let checkedRing = false;
    for (let i = 0; i < rings.count; i++) {
      rings.getMatrixAt(i, mat);
      if (mat.elements[0] > 0.01) {
        expect(mat.elements[5]).toBeCloseTo(1, 5);
        checkedRing = true;
      }
    }
    expect(checkedRing).toBe(true);

    const nearBoat = { x: DOLPHINS.x - 10, z: DOLPHINS.z };
    dp.update(0.5, nearBoat, 0.5);
    expect(dp.snapshot()).toMatchObject({ state: 'sync', leaps: 1, count: 3 });
    for (let i = 0; i < 30; i++) dp.update(0.5 + (i + 1) * 0.1, nearBoat, 0.1);
    expect(dp.triggerBellLeap({ x: DOLPHINS.x - 18, z: DOLPHINS.z })).toBe(true);
    expect(dp.snapshot().bellLeaps).toBe(1);
    dp.dispose();
  });

  test('buildLife mounts dolphin-pod, steps leap state, exposes dolphinSnapshot & triggerDolphinLeap, and disposes cleanly', () => {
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
      expect(life.group.getObjectByName('dolphin-pod')).toBeTruthy();
      expect(life.dolphinSnapshot()).toMatchObject({ state: 'idle', armed: true, leaps: 0, bellLeaps: 0, count: 3 });
      life.update(0.5, { x: DOLPHINS.x - 10, z: DOLPHINS.z, heading: 0 }, 0.5);
      expect(life.dolphinSnapshot()).toMatchObject({ state: 'sync', leaps: 1 });
      for (let i = 0; i < 30; i++) life.update(0.6 + i * 0.1, { x: DOLPHINS.x - 10, z: DOLPHINS.z, heading: 0 }, 0.1);
      expect(life.triggerDolphinLeap({ x: DOLPHINS.x - 18, z: DOLPHINS.z })).toBe(true);
      expect(life.dolphinSnapshot().bellLeaps).toBe(1);
      life.dispose();
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
