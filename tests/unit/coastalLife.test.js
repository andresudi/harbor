import { describe, expect, test } from 'vitest';
import { Box3, Vector3 } from 'three';
import { isWater, PLACES } from '../../src/game/island.js';
import {
  FISH_COUNT,
  FISH_ORIGIN,
  FISHERMAN_BUOY,
  FISHERMAN_BUOY_PAUSE,
  FISHERMAN_CYCLE,
  FISHERMAN_WAYPOINTS,
  createFishSchool,
  fishermanPose,
  stepFishSchool,
} from '../../src/game/coastalLife.js';
import { buildCoastalLife } from '../../src/world/island/coastalLifeMesh.js';

describe('western outrigger fisherman', () => {
  test('every waypoint, buoy, and sampled point on the loop clears isWater(x, z, 2.2)', () => {
    expect(isWater(FISHERMAN_BUOY.x, FISHERMAN_BUOY.z, 2.2)).toBe(true);
    for (const [x, z] of FISHERMAN_WAYPOINTS) {
      expect(isWater(x, z, 2.2), `waypoint ${x},${z}`).toBe(true);
    }

    const samples = 400;
    for (let i = 0; i <= samples; i++) {
      const t = (i / samples) * FISHERMAN_CYCLE;
      const pose = fishermanPose(t);
      expect(isWater(pose.x, pose.z, 2.2), `t=${t.toFixed(2)} at ${pose.x.toFixed(2)},${pose.z.toFixed(2)}`).toBe(true);
      // Outrigger beam tips (±1.35 lateral, ±1.65 fore/aft) stay cleanly in water too.
      const cos = Math.cos(pose.heading);
      const sin = Math.sin(pose.heading);
      for (const [lx, lz] of [[1.68, 0], [-1.62, 0], [0, 1.35], [0, -1.35]]) {
        const wx = pose.x + lx * cos - lz * sin;
        const wz = pose.z + lx * sin + lz * cos;
        expect(isWater(wx, wz, 0.5), `outrigger tip at t=${t.toFixed(2)}`).toBe(true);
      }
      // Never clips the floating buoy itself.
      expect(Math.hypot(pose.x - FISHERMAN_BUOY.x, pose.z - FISHERMAN_BUOY.z)).toBeGreaterThan(2.5);
    }
  });

  test('starts near the western lighthouse & buoy, pauses ~4s, sails outbound, returns, and wraps smoothly', () => {
    const start = fishermanPose(0);
    expect(start.phase).toBe('buoy');
    expect(start.rowing).toBe(0);
    expect(Math.hypot(start.x - FISHERMAN_BUOY.x, start.z - FISHERMAN_BUOY.z)).toBeLessThan(4);
    expect(Math.hypot(start.x - PLACES.lighthouse.x, start.z - PLACES.lighthouse.z)).toBeLessThan(20);

    // Holds position calmly throughout the ~4s buoy pause.
    const midPause = fishermanPose(FISHERMAN_BUOY_PAUSE * 0.5);
    const latePause = fishermanPose(FISHERMAN_BUOY_PAUSE - 0.1);
    expect(midPause.phase).toBe('buoy');
    expect(latePause.phase).toBe('buoy');
    expect(midPause.x).toBeCloseTo(start.x, 5);
    expect(midPause.z).toBeCloseTo(start.z, 5);
    expect(latePause.rowing).toBe(0);

    // Outbound leg heads eastward toward the bay mouth (dx > 0) while rowing.
    const outEarly = fishermanPose(FISHERMAN_BUOY_PAUSE + 3);
    const outMid = fishermanPose(FISHERMAN_BUOY_PAUSE + 7);
    expect(outEarly.phase).toBe('outbound');
    expect(outMid.phase).toBe('outbound');
    expect(outMid.x).toBeGreaterThan(outEarly.x);
    expect(Math.cos(outMid.heading)).toBeGreaterThan(0.3);
    expect(outMid.rowing).toBeGreaterThan(0);

    // Returning leg heads westward back toward the lighthouse (dx < 0).
    const retEarly = fishermanPose(FISHERMAN_BUOY_PAUSE + 16);
    const retMid = fishermanPose(FISHERMAN_BUOY_PAUSE + 22);
    expect(retEarly.phase).toBe('returning');
    expect(retMid.phase).toBe('returning');
    expect(retMid.x).toBeLessThan(retEarly.x);
    expect(Math.cos(retMid.heading)).toBeLessThan(-0.3);

    // Continuous cycle wrap returns smoothly to the exact buoy pose and heading.
    const wrapped = fishermanPose(FISHERMAN_CYCLE);
    const justBeforeWrap = fishermanPose(FISHERMAN_CYCLE - 0.02);
    expect(wrapped.phase).toBe('buoy');
    expect(wrapped.x).toBeCloseTo(start.x, 5);
    expect(wrapped.z).toBeCloseTo(start.z, 5);
    expect(wrapped.heading).toBeCloseTo(start.heading, 5);
    expect(Math.hypot(justBeforeWrap.x - start.x, justBeforeWrap.z - start.z)).toBeLessThan(0.2);

    // Keeps progressing when player boat sits stationary far away.
    const stationaryBoat = { x: 4, z: -4, heading: -Math.PI / 2 };
    const a = fishermanPose(9, { boat: stationaryBoat });
    const b = fishermanPose(12, { boat: stationaryBoat });
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(5);
  });

  test('yields gently when the player boat crosses closely ahead without mutating boat', () => {
    const clear = fishermanPose(10);
    expect(clear.yielding).toBe(false);
    expect(clear.speedScale).toBe(1);

    const blockingBoat = {
      x: clear.x + Math.cos(clear.heading) * 2.5,
      z: clear.z + Math.sin(clear.heading) * 2.5,
      heading: 0,
    };
    const snapshotBefore = { ...blockingBoat };
    const yielded = fishermanPose(10, { boat: blockingBoat });
    expect(yielded.yielding).toBe(true);
    expect(yielded.speedScale).toBeLessThan(0.5);
    expect(yielded.rowing).toBeLessThan(clear.rowing);
    expect(blockingBoat).toEqual(snapshotBefore);

    // Boat behind the fisherman does not block progress.
    const behindBoat = {
      x: clear.x - Math.cos(clear.heading) * 3,
      z: clear.z - Math.sin(clear.heading) * 3,
      heading: 0,
    };
    const behind = fishermanPose(10, { boat: behindBoat });
    expect(behind.yielding).toBe(false);
    expect(behind.speedScale).toBe(1);
  });

  test('reducedMotion holds a calm stationary pose right beside the buoy', () => {
    const p0 = fishermanPose(0, { reducedMotion: true });
    const p1 = fishermanPose(17.5, { reducedMotion: true });
    expect(p0.phase).toBe('buoy');
    expect(p1).toEqual(p0);
    expect(p0.bob).toBe(0);
    expect(p0.rowing).toBe(0);
    expect(Math.hypot(p0.x - FISHERMAN_BUOY.x, p0.z - FISHERMAN_BUOY.z)).toBeLessThan(4);
  });
});

describe('eastern silver fish school', () => {
  test('origin and resting formation sit safely in water', () => {
    expect(isWater(FISH_ORIGIN.x, FISH_ORIGIN.z, 1.5)).toBe(true);
    const school = createFishSchool();
    expect(school.fish).toHaveLength(FISH_COUNT);
    for (const f of school.fish) {
      expect(isWater(f.x, f.z, 0.5)).toBe(true);
    }
  });

  test('far -> approach (<6u triggers once) -> stay (<10u no re-trigger) -> leave (>10u re-arms) -> return (2nd trigger)', () => {
    const school = createFishSchool();

    // 1. Player far away (> 10u): idle, no trigger.
    const far = stepFishSchool(school, { boat: { x: 39, z: -20 }, dt: 0.2 });
    expect(far.triggered).toBe(false);
    expect(far.state).toBe('idle');
    expect(far.triggers).toBe(0);

    // 2. Player approaches within 6u from south: triggers once, splits left & right with 2 active ripples.
    const nearBoat = { x: 39, z: -32.5 }; // dist = 4.5 < 6
    const hit1 = stepFishSchool(school, { boat: nearBoat, dt: 0.1 });
    expect(hit1.triggered).toBe(true);
    expect(hit1.state).toBe('splitting');
    expect(hit1.triggers).toBe(1);

    // Advance into peak split and verify left/right separation + active ripples.
    let splitFrame = hit1;
    for (let i = 0; i < 6; i++) {
      splitFrame = stepFishSchool(school, { boat: nearBoat, dt: 0.1 });
      expect(splitFrame.triggered).toBe(false);
    }
    expect(splitFrame.split).toBeGreaterThan(0.8);
    expect(splitFrame.ripples.every((r) => r.active && r.opacity > 0)).toBe(true);

    const leftAvgX = splitFrame.fish.filter((f) => f.side === -1).reduce((s, f) => s + f.x, 0) / 4;
    const rightAvgX = splitFrame.fish.filter((f) => f.side === 1).reduce((s, f) => s + f.x, 0) / 4;
    expect(Math.abs(rightAvgX - leftAvgX)).toBeGreaterThan(3.5);

    // 3. Player stays inside 10u until the school regroups and re-enters < 6u without ever leaving > 10u: must NOT re-trigger.
    const insideBoat = { x: 39, z: -29 }; // dist = 8 (< 10)
    for (let i = 0; i < 45; i++) {
      const step = stepFishSchool(school, { boat: insideBoat, dt: 0.1 });
      expect(step.triggered).toBe(false);
    }
    expect(school.state).toBe('idle');
    expect(school.armed).toBe(false);

    const revisitTooClose = stepFishSchool(school, { boat: nearBoat, dt: 0.1 });
    expect(revisitTooClose.triggered).toBe(false);
    expect(revisitTooClose.triggers).toBe(1);

    // 4. Player moves farther than 10u away: re-arms.
    const leftArea = stepFishSchool(school, { boat: { x: 39, z: -24 }, dt: 0.1 }); // dist = 13 > 10
    expect(leftArea.armed).toBe(true);
    expect(leftArea.triggered).toBe(false);

    // 5. Player returns within 6u: triggers a second time!
    const hit2 = stepFishSchool(school, { boat: nearBoat, dt: 0.1 });
    expect(hit2.triggered).toBe(true);
    expect(hit2.triggers).toBe(2);
    expect(hit2.state).toBe('splitting');
  });

  test('all 8 fish stay inside isWater(x, z, 0.5) across splits from multiple approach directions', () => {
    const approaches = [
      { x: 39, z: -32 }, // from south
      { x: 39, z: -42 }, // from north under the arch
      { x: 43, z: -34 }, // from southeast
      { x: 36.5, z: -33 }, // from southwest
    ];
    for (const boat of approaches) {
      const school = createFishSchool();
      for (let i = 0; i < 40; i++) {
        const res = stepFishSchool(school, { boat, dt: 0.1 });
        for (const f of res.fish) {
          expect(isWater(f.x, f.z, 0.5), `fish at ${f.x.toFixed(2)},${f.z.toFixed(2)}`).toBe(true);
        }
      }
    }
  });

  test('reducedMotion keeps all 8 fish in a calm resting formation in water', () => {
    const school = createFishSchool();
    const res = stepFishSchool(school, { boat: { x: 39, z: -35 }, dt: 0.5, reducedMotion: true });
    expect(res.triggered).toBe(false);
    expect(res.state).toBe('idle');
    expect(res.split).toBe(0);
    expect(res.fish).toHaveLength(FISH_COUNT);
    expect(res.ripples.every((r) => !r.active)).toBe(true);
    for (const f of res.fish) {
      expect(isWater(f.x, f.z, 0.5)).toBe(true);
    }
  });
});

describe('coastalLifeMesh procedural 3D builder', () => {
  test('builds, updates, waves, snapshots, and disposes cleanly', () => {
    const coastal = buildCoastalLife({ reducedMotion: false });
    expect(coastal.group.getObjectByName('coastal-fisherman')).toBeTruthy();
    expect(coastal.group.getObjectByName('fisherman-arm')).toBeTruthy();
    expect(coastal.group.getObjectByName('fisherman-buoy')).toBeTruthy();
    const fishMesh = coastal.group.getObjectByName('silver-fish');
    expect(fishMesh).toBeTruthy();
    expect(fishMesh.count).toBe(FISH_COUNT);

    // Advance time while boat is away, then approach fish school & trigger fisherman wave.
    coastal.update(8, { x: 4, z: -4 }, 8);
    coastal.triggerWave(8);
    coastal.update(8.5, { x: 39, z: -33 }, 0.5);

    const arm = coastal.group.getObjectByName('fisherman-arm');
    expect(arm.rotation.z).toBeGreaterThan(1.0);

    const snap = coastal.snapshot();
    expect(snap.fisherman.phase).toBe('outbound');
    expect(snap.fish.triggers).toBe(1);
    expect(snap.fish.state).toBe('splitting');
    expect(snap.fish.split).toBeGreaterThan(0);

    coastal.dispose();

    // Reduced-motion wave raises arm cleanly too.
    const calm = buildCoastalLife({ reducedMotion: true });
    calm.triggerWave(1);
    calm.update(1.5, { x: 39, z: -33 }, 0.5);
    expect(calm.group.getObjectByName('fisherman-arm').rotation.z).toBeGreaterThan(1.5);
    expect(calm.snapshot().fisherman.phase).toBe('buoy');
    expect(calm.snapshot().fish.triggers).toBe(0);
    calm.dispose();
  });
});

describe('the net pull', () => {
  test('he hauls his net during the buoy pause, and only then', () => {
    let previous = 0, top = 0;
    expect(fishermanPose(0).net).toBe(0);
    for (let t = 0; t < FISHERMAN_BUOY_PAUSE; t += 0.05) {
      const { net, phase } = fishermanPose(t);
      expect(phase).toBe('buoy');
      expect(net).toBeGreaterThanOrEqual(previous);
      previous = net;
      top = Math.max(top, net);
    }
    expect(top).toBeGreaterThanOrEqual(0.95);
    for (let t = FISHERMAN_BUOY_PAUSE + 0.05; t < FISHERMAN_CYCLE; t += 0.5) expect(fishermanPose(t).net, `at ${t}`).toBe(0);
    for (const t of [0, 1, 2.5, 3.9]) expect(fishermanPose(t, { reducedMotion: true }).net).toBe(0);
  });

  test('the net mesh rises with the haul and stays hidden otherwise', () => {
    const coastal = buildCoastalLife({ reducedMotion: false });
    const net = coastal.group.getObjectByName('fisherman-net');
    const fisherman = coastal.group.getObjectByName('coastal-fisherman');
    expect(net.visible).toBe(false);
    for (let t = 0.05; t <= 1.6; t += 0.05) coastal.update(t, null, 0.05);
    expect(coastal.snapshot().fisherman.net).toBeGreaterThan(0.3);
    expect(net.visible).toBe(true);
    coastal.group.updateMatrixWorld(true);
    const box = new Box3().setFromObject(net);
    expect(box.max.y, 'it comes up out of the water').toBeGreaterThan(0.3);
    const centre = box.getCenter(new Vector3());
    expect(Math.hypot(centre.x - fisherman.position.x, centre.z - fisherman.position.z), 'beside his hull').toBeLessThan(2);
    net.traverse((o) => { if (o.isMesh) expect(o.castShadow).toBe(false); });
    for (let t = 1.65; t <= 10; t += 0.05) coastal.update(t, null, 0.05);
    expect(coastal.snapshot().fisherman.net).toBe(0);
    expect(net.visible).toBe(false);
    coastal.dispose();
  });

  test('his arm never jumps more than 0.3 rad in a frame, from the first haul on', () => {
    const coastal = buildCoastalLife({ reducedMotion: false });
    const arm = coastal.group.getObjectByName('fisherman-arm');
    const frame = 1 / 60;
    let previous = arm.rotation.clone(), jump = 0, at = 0;
    for (let t = frame; t < 45; t += frame) {
      coastal.update(t, null, frame);
      const step = Math.max(Math.abs(arm.rotation.x - previous.x), Math.abs(arm.rotation.z - previous.z));
      if (step > jump) { jump = step; at = t; }
      previous = arm.rotation.clone();
    }
    expect(jump, `largest at ${at.toFixed(2)} s`).toBeLessThanOrEqual(0.3);
    coastal.dispose();
  });

  test('the net folds flat before it is hidden', () => {
    const coastal = buildCoastalLife({ reducedMotion: false });
    const net = coastal.group.getObjectByName('fisherman-net');
    let lastVisible = null;
    for (let t = 1 / 60; t < 5; t += 1 / 60) {
      coastal.update(t, null, 1 / 60);
      if (net.visible) lastVisible = net.scale.y;
    }
    expect(lastVisible).not.toBeNull();
    expect(lastVisible).toBeLessThanOrEqual(0.05);
    coastal.dispose();
  });

  test('dispose releases the net too', () => {
    const coastal = buildCoastalLife({ reducedMotion: false });
    let released = 0;
    coastal.group.getObjectByName('fisherman-net-mesh').geometry.addEventListener('dispose', () => { released += 1; });
    coastal.dispose();
    expect(released).toBe(1);
  });

  test('a bell wave during the haul takes the arm without snapping the net', () => {
    const coastal = buildCoastalLife({ reducedMotion: false });
    const arm = coastal.group.getObjectByName('fisherman-arm');
    const net = coastal.group.getObjectByName('fisherman-net');
    const frame = 1 / 60;
    let t = 0;
    for (; t < 2; t += frame) coastal.update(t, null, frame);
    coastal.triggerWave(t);
    const waveStart = t;
    let previous = arm.rotation.clone(), previousNet = net.position.y, jump = 0, netJump = 0, sawWave = false;
    for (let k = 0; k < 150; k += 1) {
      t += frame;
      coastal.update(t, null, frame);
      if (Math.abs(t - waveStart - 0.9) < frame / 2 + 1e-9) {
        expect(arm.rotation.z, 'mid-wave the arm is the wave').toBeCloseTo(2.35, 2);
        sawWave = true;
      }
      jump = Math.max(jump, Math.abs(arm.rotation.x - previous.x), Math.abs(arm.rotation.z - previous.z));
      if (net.visible) netJump = Math.max(netJump, Math.abs(net.position.y - previousNet));
      previous = arm.rotation.clone();
      previousNet = net.position.y;
    }
    expect(sawWave).toBe(true);
    expect(jump, 'no single-frame jump of the arm').toBeLessThanOrEqual(0.3);
    expect(netJump, 'the net keeps moving smoothly through the wave').toBeLessThanOrEqual(0.05);
    coastal.dispose();
  });
});
