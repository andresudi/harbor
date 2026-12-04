import { describe, expect, test } from 'vitest';
import { planIsland } from '../../src/game/islandPlan.js';
import { OCTOPUS } from '../../src/game/octopus.js';
import { buildLife } from '../../src/world/island/life.js';
import { Color, Vector3 } from 'three';
import { isWater } from '../../src/game/island.js';
import { createCameraRig } from '../../src/world/cameraRig.js';
import { camera as view } from '../../src/world/island/kit.js';
import {
  BLOTCHES, BLOTCH_COLOUR, buildOctopus, mantleLean, mantlePoint, mantleRadius, tentacleFold, tentaclePaths,
} from '../../src/world/island/octopusMesh.js';

function vertices(geometry) {
  const position = geometry.getAttribute('position');
  const colour = geometry.getAttribute('color');
  return Array.from({ length: position.count }, (_, i) => ({
    x: position.getX(i), y: position.getY(i), z: position.getZ(i),
    r: colour.getX(i), g: colour.getY(i), b: colour.getZ(i),
  }));
}
const luminance = (v) => 0.2126 * v.r + 0.7152 * v.g + 0.0722 * v.b;
const isGold = (v) => v.r > 0.6 && v.g > 0.4 && v.b < 0.2;

describe('the octopus', () => {
  const octopus = buildOctopus();
  const head = vertices(octopus.group.getObjectByName('octopus-head').geometry);
  const arms = vertices(octopus.group.getObjectByName('octopus-tentacles').geometry);

  test('in local geometry the eyes are on the -x half and the mantle sweeps back to +x', () => {
    const eyes = head.filter(isGold);
    expect(eyes.length).toBeGreaterThan(20);
    for (const v of eyes) expect(v.x).toBeLessThan(0);
    const top = head.reduce((a, v) => (v.y > a.y ? v : a));
    expect(top.x).toBeGreaterThan(1.5);
    expect(top.y).toBeGreaterThan(6.5);
    expect(top.y).toBeLessThan(8);
  });

  test('six tentacles arch low around it, leaving the face open', () => {
    // The curled tips rise a little above the arches.
    expect(Math.max(...arms.map((v) => v.y))).toBeLessThanOrEqual(4.2);
    const span = (key) => Math.max(...arms.map((v) => v[key])) - Math.min(...arms.map((v) => v[key]));
    // The face side is left open, so it reaches less far to -x than to the other sides.
    expect(span('x')).toBeGreaterThan(12);
    expect(span('x')).toBeLessThan(23);
    expect(span('z')).toBeGreaterThan(15);
    expect(span('z')).toBeLessThan(23);
    // One curled tip per tentacle, out past 7 units; none toward the face (-x, 180 degrees).
    const tips = arms.filter((v) => Math.hypot(v.x, v.z) > 7);
    const degrees = (v) => ((Math.atan2(v.z, v.x) * 180) / Math.PI + 360) % 360;
    const angles = [...new Set(tips.map((v) => Math.round(degrees(v))))].sort((p, q) => p - q);
    const clusters = angles.filter((angle, i) => angle - (i ? angles[i - 1] : angles[angles.length - 1] - 360) > 15).length;
    expect(clusters).toBe(6);
    for (const v of tips) expect(Math.abs(degrees(v) - 180)).toBeGreaterThan(40);
  });

  test('warm coral-plum skin with pale suckers, and no smile', () => {
    const skin = [...head, ...arms].filter((v) => !isGold(v) && luminance(v) > 0.05 && v.r < 0.82);
    for (const v of skin) {
      expect(v.r).toBeGreaterThan(v.b);
      expect(v.r).toBeGreaterThan(v.g);
      expect(v.r - v.g).toBeGreaterThan(0.15);
    }
    const tones = new Set(skin.map((v) => `${v.r.toFixed(2)},${v.g.toFixed(2)},${v.b.toFixed(2)}`));
    expect(tones.size).toBeGreaterThanOrEqual(3);
    expect(arms.some((v) => v.r > 0.78 && v.g > 0.45 && v.b > 0.45)).toBe(true);
    // Only the pupils are near black, and they sit at eye height: nothing dark below them.
    for (const v of head.filter((u) => luminance(u) < 0.03)) expect(v.y).toBeGreaterThan(1.8);
  });

  test('the darker blotches sit on the skin of the mantle, not inside it or floating off it', () => {
    expect(BLOTCHES.length).toBeGreaterThanOrEqual(4);
    // Painted on the south-facing flank under the 130° SE heading so they show from the harbor.
    expect(BLOTCHES.filter(([, degrees]) => degrees > 195 && degrees < 325).length).toBeGreaterThanOrEqual(4);
    const blotch = new Color(BLOTCH_COLOUR);
    const spots = head.filter((v) => Math.abs(v.r - blotch.r) < 0.004 && Math.abs(v.g - blotch.g) < 0.004 && Math.abs(v.b - blotch.b) < 0.004);
    expect(spots.length).toBeGreaterThan(20 * BLOTCHES.length);
    // Each spot is set into the skin (part of it inside) and shows (part outside), none floating off.
    const offSkin = (v) => Math.hypot(v.x - mantleLean(v.y), v.z / 0.92) - mantleRadius(v.y);
    for (const [y, degrees] of BLOTCHES) {
      const [cx, , cz] = mantlePoint(y, degrees, 0);
      const near = spots.filter((v) => Math.abs(v.y - y) < 0.8 && Math.hypot(v.x - cx, v.z - cz) < 0.9).map(offSkin);
      expect(near.length, `blotch at ${y}, ${degrees}`).toBeGreaterThan(10);
      expect(Math.min(...near), `blotch at ${y}, ${degrees}`).toBeLessThan(-0.05);
      expect(Math.max(...near), `blotch at ${y}, ${degrees}`).toBeGreaterThan(0.05);
      expect(Math.max(...near), `blotch at ${y}, ${degrees}`).toBeLessThan(0.7);
    }
  });

  test('on a portrait phone the whole octopus fits the view from just outside its dive range', () => {
    const spot = { x: OCTOPUS.x, z: OCTOPUS.z + 21 };
    expect(isWater(spot.x, spot.z)).toBe(true);
    expect(Math.hypot(spot.x - OCTOPUS.x, spot.z - OCTOPUS.z)).toBeGreaterThan(OCTOPUS.dive);
    const meshes = ['octopus-head', 'octopus-tentacles'].map(name => octopus.group.getObjectByName(name));
    octopus.group.updateMatrixWorld(true);
    const above = meshes.flatMap(mesh => vertices(mesh.geometry)
      .filter(v => v.y > 0)
      .map(v => mesh.localToWorld(new Vector3(v.x, v.y, v.z))));
    for (const [w, h] of [[390, 844], [320, 640]]) {
      const rig = createCameraRig(w / h, view);
      rig.follow(spot, 0, true);
      rig.camera.updateMatrixWorld();
      for (const v of above) {
        const p = v.clone().project(rig.camera);
        expect(Math.abs(p.x) <= 0.98 && Math.abs(p.y) <= 0.98, `${w}x${h}`).toBe(true);
      }
    }
  });

  test('as the tentacles sink they fold in toward the body, never cut into loose pieces by the waterline', () => {
    for (const path of tentaclePaths()) {
      for (let sink = 0; sink <= 0.9; sink += 0.02) {
        const { scale, drop } = tentacleFold(sink);
        // Above-water runs along the tentacle, from root to tip.
        let runs = 0, above = false;
        for (const [, y] of path) {
          const now = y * scale - drop > 0;
          if (now && !above) runs += 1;
          above = now;
        }
        expect(runs, `sink ${sink.toFixed(2)}`).toBeLessThanOrEqual(1);
      }
    }
    expect(tentacleFold(1).scale).toBeLessThan(0.05);
  });

  test('it casts nothing into the baked shadow map', () => {
    octopus.group.traverse((o) => { if (o.isMesh) expect(o.castShadow, o.name).toBe(false); });
    expect(octopus.group.position.x).toBe(OCTOPUS.x);
    expect(octopus.group.position.z).toBe(OCTOPUS.z);
  });

  test('apply() sinks the tentacles before the head, draws them in, and fades the rings', () => {
    const tentacles = octopus.group.getObjectByName('octopus-tentacles');
    const headMesh = octopus.group.getObjectByName('octopus-head');
    const rings = octopus.group.getObjectByName('octopus-rings');
    octopus.apply({ progress: 0, tentacleSink: 0, headSink: 0, sway: 0 }, 0);
    const restOpacity = rings.children[0].material.opacity;
    octopus.apply({ progress: 0.5, tentacleSink: 0.5, headSink: 0.1, sway: 0 }, 0);
    const half = tentacleFold(0.5);
    expect(tentacles.scale.x).toBeCloseTo(half.scale, 5);
    expect(tentacles.scale.y).toBeCloseTo(half.scale, 5);
    expect(tentacles.position.y).toBeCloseTo(-half.drop, 5);
    expect(headMesh.position.y).toBeGreaterThan(-1.5);
    expect(rings.children[0].material.opacity).toBeCloseTo(restOpacity * 0.5, 5);
    octopus.apply({ progress: 1, tentacleSink: 1, headSink: 1, sway: 0 }, 0);
    expect(headMesh.position.y).toBeLessThanOrEqual(-8.4);
    expect(rings.children[0].material.opacity).toBe(0);
  });

  test('the six arms bend at different phases and stay still with reduced motion', () => {
    const still = buildOctopus({ reducedMotion: true });
    const heading = (mesh) => {
      const direction = mesh.getWorldDirection(new Vector3());
      return Math.atan2(direction.x, direction.z);
    };
    const turn = 130 * Math.PI / 180;
    for (const [subject, reducedMotion] of [[octopus, false], [still, true]]) {
      const arms = subject.group.getObjectByName('octopus-tentacles');
      const head = subject.group.getObjectByName('octopus-head');
      const shape = arms.geometry.getAttribute('aTentacle');
      const phases = new Set(Array.from({ length: shape.count }, (_, i) => shape.getZ(i)));
      expect(phases.size).toBe(6);
      const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>' };
      arms.material.onBeforeCompile(shader);
      subject.apply({ progress: 0, tentacleSink: 0, headSink: 0, sway: 0 }, 2);
      expect(heading(head)).toBeCloseTo(turn, 6);
      expect(heading(arms)).toBeCloseTo(turn, 6);
      expect(shader.uniforms.uTentacleTime.value).toBe(reducedMotion ? 0 : 2);
      expect(shader.uniforms.uTentacleStrength.value).toBe(reducedMotion ? 0 : 1);
      subject.apply({ progress: 0.3, tentacleSink: 0.7, headSink: 0, sway: reducedMotion ? 0 : 1 }, 3);
      expect(heading(head)).toBeCloseTo(turn, 6);
      expect(heading(arms)).toBeCloseTo(turn + (reducedMotion ? 0 : 0.03), 6);
      expect(shader.uniforms.uTentacleStrength.value).toBeCloseTo(reducedMotion ? 0 : 0.3);
    }
    still.dispose();
  });

  test('it costs at most 4,000 triangles', () => {
    let triangles = 0;
    octopus.group.traverse((o) => { if (o.isMesh) triangles += o.geometry.getAttribute('position').count / 3; });
    expect(triangles).toBeLessThanOrEqual(4000);
  });
});

describe('the octopus in island life', () => {
  test('island life steps it and reports its phase', () => {
    const prevDoc = globalThis.document;
    globalThis.document = {
      createElement: () => ({
        width: 64, height: 64,
        getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
      }),
    };
    try {
      const life = buildLife({ reducedMotion: false, plan: planIsland(391), boatScale: 1.4 });
      expect(life.group.getObjectByName('octopus')).toBeTruthy();
      expect(life.octopusSnapshot()).toEqual({ phase: 'up', progress: 0 });
      const boat = { x: OCTOPUS.x, z: OCTOPUS.z + OCTOPUS.dive - 3, heading: 0 };
      for (let t = 0.05; t <= 3.0001; t += 0.05) life.update(t, boat, 0.05);
      expect(life.octopusSnapshot().phase).toBe('under');
      let released = 0;
      life.group.getObjectByName('octopus-head').geometry.addEventListener('dispose', () => { released += 1; });
      life.dispose();
      expect(released).toBe(1);
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
