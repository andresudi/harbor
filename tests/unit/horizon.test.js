import { describe, expect, test } from 'vitest';
import { Vector3 } from 'three';
import { CLIFFS } from '../../src/game/cliffs.js';
import { SEA } from '../../src/game/island.js';
import { VOLCANO, volcanoRadiusAt } from '../../src/game/volcano.js';
import { createCameraRig } from '../../src/world/cameraRig.js';
import { HAZE, camera as view } from '../../src/world/island/kit.js';
import { buildWater } from '../../src/world/island/water.js';

/** How far along the camera's line of sight a world point lies, with the boat at (x, z). */
function depthFrom(boat, point) {
  const rig = createCameraRig(1.6, view);
  rig.follow(boat, 0, true);
  rig.camera.updateMatrixWorld();
  return -new Vector3(...point).applyMatrix4(rig.camera.matrixWorldInverse).z;
}

const hazeAt = (depth) => Math.min(1, Math.max(0, (depth - HAZE.near) / (HAZE.far - HAZE.near)));

describe('horizon haze', () => {
  test('the haze is complete just before the camera stops drawing, so the end of the sea never shows', () => {
    const { far } = createCameraRig(1.6, view).camera;
    expect(HAZE.far).toBeLessThan(far);
    expect(HAZE.far).toBeGreaterThan(far - 20);
    expect(HAZE.near).toBeLessThan(HAZE.far - 100);
  });

  test('from the opening view the sea stays blue out to the feet of both landmarks', () => {
    const opening = { x: 4, z: -4 };
    const shore = volcanoRadiusAt(Math.PI / 2, 0);
    const volcanoFoot = [VOLCANO.x + shore.x, 0, VOLCANO.z + shore.z];
    const fallFoot = [CLIFFS.fall.x, 0, CLIFFS.fall.z];
    expect(hazeAt(depthFrom(opening, volcanoFoot))).toBeLessThan(0.15);
    expect(hazeAt(depthFrom(opening, fallFoot))).toBeLessThan(0.15);
    // The island, and the water a boat can reach, are clear of it: a trace at the far rim.
    expect(hazeAt(depthFrom(opening, [SEA.x, 0, SEA.z]))).toBe(0);
    expect(hazeAt(depthFrom(opening, [SEA.x, 0, SEA.z - SEA.radius]))).toBeLessThan(0.05);
  });
});

describe('far sea', () => {
  const water = buildWater({ reducedMotion: true, tier: 'low' });
  water.mesh.geometry.computeBoundingBox();
  const half = water.mesh.geometry.boundingBox.max.x;
  const far = water.far;
  const position = far.geometry.getAttribute('position');
  const corners = Array.from({ length: position.count }, (_, i) => ({
    x: position.getX(i), y: far.position.y + position.getY(i), z: position.getZ(i),
  }));
  const beyond = corners.filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > half + 1);
  const beneath = corners.filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) <= half + 1);

  test('beyond the detailed sea it lies at the surface, so the join is not a step in the haze', () => {
    expect(far.position.x).toBe(water.mesh.position.x);
    expect(far.position.z).toBe(water.mesh.position.z);
    expect(beyond.length).toBeGreaterThanOrEqual(4);
    for (const p of beyond) {
      // Just under the lowest wave trough (-0.12): never above the detailed sea, never a
      // visible drop below it.
      expect(p.y).toBeLessThan(-0.12);
      expect(p.y).toBeGreaterThan(-0.3);
    }
    // It reaches past the end of the haze from anywhere a boat can sail.
    const reach = Math.max(...beyond.map((p) => Math.max(Math.abs(p.x), Math.abs(p.z))));
    expect(reach).toBeGreaterThan(SEA.radius + 40 + HAZE.far);
  });

  test('under the detailed sea it stays below the reef, as the floor seen through the lagoon', () => {
    const floor = beneath.filter((p) => p.y < -2);
    expect(floor.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...floor.map((p) => Math.abs(p.x)))).toBeGreaterThanOrEqual(half - 1);
    // Where the surface ring begins it is tucked under the detailed sea's edge.
    expect(Math.min(...beneath.filter((p) => p.y > -1).map((p) => Math.max(Math.abs(p.x), Math.abs(p.z)))))
      .toBeGreaterThan(half - 4);
  });

  test('every far-sea triangle faces up and carries an upward normal', () => {
    const normal = far.geometry.getAttribute('normal');
    expect(position.count % 3).toBe(0);
    for (let i = 0; i < position.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => corners[i + k]);
      const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      expect(up, `triangle ${i / 3}`).toBeGreaterThan(0);
    }
    for (let i = 0; i < normal.count; i++) {
      expect([normal.getX(i), normal.getY(i), normal.getZ(i)]).toEqual([0, 1, 0]);
    }
  });

  test('whitecaps fade out with distance instead of breaking into rows of dots', () => {
    const shader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <begin_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>',
    };
    water.mesh.material.onBeforeCompile(shader);
    expect(shader.fragmentShader).toMatch(
      /#ifdef USE_FOG\s+crest \*= 1\.0 - smoothstep\(\d+\.\d+, \d+\.\d+, vFogDepth\);\s+#endif/);
    const [, from, to] = shader.fragmentShader.match(/crest \*= 1\.0 - smoothstep\((\d+\.\d+), (\d+\.\d+), vFogDepth\)/);
    // Gone before the haze begins, and untouched across the water a boat can reach.
    expect(Number(to)).toBeLessThanOrEqual(HAZE.near + 30);
    expect(Number(from)).toBeGreaterThan(90);
  });

  test('the detailed sea stays within 40,000 triangles', () => {
    const { index, attributes } = water.mesh.geometry;
    const tris = (index?.count ?? attributes.position.count) / 3;
    expect(tris).toBeLessThanOrEqual(40000);
  });
});
