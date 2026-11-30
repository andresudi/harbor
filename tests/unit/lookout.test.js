import { describe, expect, test } from 'vitest';
import { Vector3 } from 'three';
import { distanceToPolygon, insidePolygon } from '../../src/game/geometry2d.js';
import {
  LOOKOUT, PIERS, PLACES, SEA, SEA_STACK, groundHeightAt, isWater, nearestPlace,
} from '../../src/game/island.js';
import { stepBoat } from '../../src/game/boat.js';
import { CLIFFS } from '../../src/game/cliffs.js';
import { createCameraRig } from '../../src/world/cameraRig.js';
import { camera as view } from '../../src/world/island/kit.js';

const pier = PIERS.find((p) => p.name === 'lookout-pier');
const centre = LOOKOUT.polygon
  .reduce(([x, z], [px, pz]) => [x + px, z + pz], [0, 0])
  .map((n) => n / LOOKOUT.polygon.length);
const toPier = (x, z) => Math.hypot(Math.max(pier.minX - x, 0, x - pier.maxX), Math.max(pier.minZ - z, 0, z - pier.maxZ));
const offLand = (x, z) => (insidePolygon(LOOKOUT.polygon, [x, z]) ? 0 : Math.min(distanceToPolygon(LOOKOUT.polygon, [x, z]), toPier(x, z)));

describe('lookout islet rules', () => {
  test('the islet and its pier are land, at the islet height; the dock is water', () => {
    expect(isWater(...centre, 0)).toBe(false);
    expect(isWater((pier.minX + pier.maxX) / 2, (pier.minZ + pier.maxZ) / 2, 0)).toBe(false);
    expect(groundHeightAt(...centre)).toBe(LOOKOUT.height);
    expect(LOOKOUT.height).toBeGreaterThan(1);
    expect(LOOKOUT.height).toBeLessThan(2);
    expect(isWater(PLACES.lookout.dock.x, PLACES.lookout.dock.z)).toBe(true);
  });

  test('the pier runs from the islet out to the dock', () => {
    expect(insidePolygon(LOOKOUT.polygon, [pier.minX + 0.2, (pier.minZ + pier.maxZ) / 2])).toBe(true);
    const { x, z } = PLACES.lookout.dock;
    expect(toPier(x, z)).toBeGreaterThan(2.4);
    expect(toPier(x, z)).toBeLessThan(4);
    expect(nearestPlace(x, z)).toBe('lookout');
  });

  test('it leaves the sea stack passage and the sea edge open', () => {
    const gaps = LOOKOUT.polygon.map((p) => distanceToPolygon(SEA_STACK.polygon, p));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(8);
    const corners = [...LOOKOUT.polygon, [pier.maxX, pier.minZ], [pier.maxX, pier.maxZ]];
    for (const [x, z] of corners) expect(Math.hypot(x - SEA.x, z - SEA.z), `${x},${z}`).toBeLessThanOrEqual(SEA.radius - 12);
  });

  test('the boat can sail right round it', () => {
    for (let k = 0; k < 72; k += 1) {
      const angle = (k / 72) * Math.PI * 2;
      // Walk out from the centre until the first point 3.5 clear of the islet and the pier.
      for (let r = 2; r < 25; r += 0.25) {
        const x = centre[0] + Math.cos(angle) * r * 1.3, z = centre[1] + Math.sin(angle) * r;
        if (offLand(x, z) < 3.5) continue;
        expect(isWater(x, z), `direction ${k} at ${x.toFixed(1)},${z.toFixed(1)}`).toBe(true);
        break;
      }
    }
  });

  test('sailing straight at the islet from every side never puts the hull on land', () => {
    for (let k = 0; k < 24; k += 1) {
      const angle = (k / 24) * Math.PI * 2;
      const boat = { x: centre[0] + Math.cos(angle) * 12 * 1.3, z: centre[1] + Math.sin(angle) * 12, heading: angle + Math.PI };
      expect(isWater(boat.x, boat.z), `start ${k}`).toBe(true);
      for (let step = 0; step < 160; step += 1) {
        const dx = centre[0] - boat.x, dz = centre[1] - boat.z, d = Math.hypot(dx, dz) || 1;
        stepBoat(boat, [dx / d, dz / d], 0.05, isWater);
        expect(isWater(boat.x, boat.z), `start ${k}, step ${step}`).toBe(true);
      }
    }
  });

  test('from the east approach it stands under the waterfall, clear of the sea stack', () => {
    const rig = createCameraRig(1.6, view);
    rig.follow({ x: 38, z: -4 }, 0, true);
    rig.camera.updateMatrixWorld();
    const screen = ([x, y, z]) => {
      const p = new Vector3(x, y, z).project(rig.camera);
      return [(p.x + 1) / 2 * 1280, (1 - p.y) / 2 * 800];
    };
    const box = (points) => {
      const s = points.map(screen);
      return { left: Math.min(...s.map((p) => p[0])), right: Math.max(...s.map((p) => p[0])),
        top: Math.min(...s.map((p) => p[1])), bottom: Math.max(...s.map((p) => p[1])) };
    };
    const fall = screen([CLIFFS.fall.x, 0, CLIFFS.fall.z]);
    expect(Math.abs(screen([centre[0], 0, centre[1]])[0] - fall[0])).toBeLessThan(90);
    const islet = box(LOOKOUT.polygon.flatMap(([x, z]) => [[x, 0, z], [x, 6, z]]));
    const stack = box(SEA_STACK.polygon.flatMap(([x, z]) => [[x, 0, z], [x, SEA_STACK.height, z]]));
    const overlap = islet.left < stack.right && stack.left < islet.right && islet.top < stack.bottom && stack.top < islet.bottom;
    expect(overlap).toBe(false);
    expect(islet.right).toBeLessThan(1280);
  });
});
