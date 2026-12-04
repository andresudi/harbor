import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { BOAT_START } from '../../src/game/island.js';
import { createCameraRig } from '../../src/world/cameraRig.js';
import { camera } from '../../src/world/island/kit.js';
import { buildVillageKites } from '../../src/world/island/villageKites.js';

test.each([[1280, 800], [1560, 655], [390, 844], [320, 844]])(
  'both kites open above the right side of the village at %i by %i',
  (width, height) => {
    const aspect = width / height;
    const kites = buildVillageKites({ reducedMotion: false });
    kites.setFraming(aspect);
    const rig = createCameraRig(aspect, camera);
    rig.follow(BOAT_START, 0, true);
    rig.camera.updateMatrixWorld();
    kites.group.updateMatrixWorld(true);

    expect(kites.group.children).toHaveLength(2);
    const [higher, lower] = kites.group.children.map(kite =>
      kite.getWorldPosition(new Vector3()).project(rig.camera));
    for (const projected of [higher, lower]) {
      expect(projected.x).toBeGreaterThan(0.25);
      expect(projected.x).toBeLessThan(0.85);
      expect(projected.y).toBeGreaterThan(0.55);
      expect(projected.y).toBeLessThan(0.82);
    }
    expect(higher.y).toBeGreaterThan(lower.y);
    expect(higher.x).toBeLessThan(lower.x);
    kites.dispose();
  },
);

function poses(kites) {
  return kites.group.children.map(kite => ({
    rotation: kite.rotation.toArray(),
    position: kite.position.toArray(),
    cloth: Array.from(kite.geometry.attributes.position.array),
  }));
}

test('the kites drift and their ribbons flex, with a still pose in reduced motion', () => {
  const moving = buildVillageKites({ reducedMotion: false });
  const still = buildVillageKites({ reducedMotion: true });
  const movingStart = poses(moving);
  const stillStart = poses(still);

  moving.update(1.3);
  still.update(1.3);
  const movingEnd = poses(moving);
  for (let i = 0; i < movingEnd.length; i++) {
    expect(movingEnd[i].position).not.toEqual(movingStart[i].position);
    expect(movingEnd[i].rotation).not.toEqual(movingStart[i].rotation);
    expect(movingEnd[i].cloth).not.toEqual(movingStart[i].cloth);
  }
  expect(poses(still)).toEqual(stillStart);
  moving.dispose();
  still.dispose();
});
