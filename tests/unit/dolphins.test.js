import { describe, expect, test } from 'vitest';
import { isWater, RING } from '../../src/game/island.js';
import { shoalFactorAt } from '../../src/game/waterSurface.js';
import { NARA } from '../../src/game/nara.js';
import { SUPPLY } from '../../src/game/supplyBoat.js';
import { OCTOPUS } from '../../src/game/octopus.js';
import {
  DOLPHINS, DOLPHIN_MEMBERS, createDolphinPod, stepDolphins, triggerDolphinBellLeap,
} from '../../src/game/dolphins.js';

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

  test('ringing the bell within 22 u triggers a synchronized leap even when proximity is disarmed', () => {
    const pod = createDolphinPod();
    // Too far: ignored.
    expect(triggerDolphinBellLeap(pod, { x: 4, z: -4 })).toBe(false);
    expect(pod.bellLeaps).toBe(0);

    // Disarm via proximity and let it settle.
    const near = { x: DOLPHINS.x - 12, z: DOLPHINS.z };
    stepDolphins(pod, { boat: near, dt: 0.1 });
    for (let i = 0; i < 30; i++) stepDolphins(pod, { boat: near, dt: 0.1 });
    expect(pod.state).toBe('idle');
    expect(pod.armed).toBe(false);

    // Ring bell within 22 u: triggers sync leap immediately.
    const bellBoat = { x: DOLPHINS.x - 18, z: DOLPHINS.z };
    expect(triggerDolphinBellLeap(pod, bellBoat)).toBe(true);
    expect(pod.state).toBe('sync');
    expect(pod.bellLeaps).toBe(1);
    expect(pod.leaps).toBe(2);
    const frame = stepDolphins(pod, { boat: bellBoat, dt: 0.75 });
    expect(Math.max(...frame.members.map((m) => m.y))).toBeGreaterThan(2.2);
  });

  test('a boat directly over a dolphin smoothly ducks it underwater so the hull never clips', () => {
    const pod = createDolphinPod();
    const initial = stepDolphins(pod, { boat: { x: 4, z: -4 }, dt: 0 });
    const lead = initial.members[0];
    // Park boat directly over the lead dolphin while triggering sync leap.
    const overBoat = { x: lead.x, z: lead.z };
    triggerDolphinBellLeap(pod, overBoat);
    const frame = stepDolphins(pod, { boat: overBoat, dt: 0.7 });
    const leadNow = frame.members[0];
    expect(leadNow.y).toBeLessThan(-1.8);
    expect(leadNow.avoidance).toBeGreaterThan(0.8);
    // Lead dolphin's droplets (indices 0..3) are suppressed while submerged under the hull.
    for (let i = 0; i < 4; i++) expect(frame.droplets[i].active).toBe(false);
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
