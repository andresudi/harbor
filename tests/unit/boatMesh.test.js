import { describe, expect, test } from 'vitest';
import { Box3, Vector3 } from 'three';
import { buildBoat } from '../../src/world/boatMesh.js';

function meshes(object) {
  const found = [];
  object.traverse((child) => { if (child.isMesh) found.push(child); });
  return found;
}

const triangles = (object) => meshes(object).reduce((sum, mesh) => {
  const { index, attributes } = mesh.geometry;
  return sum + (index?.count ?? attributes.position.count) / 3;
}, 0);

function bounds(mesh) {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox;
}

/** World-space box of a mesh, measured from its vertices as they stand now. */
function worldBox(boat, mesh) {
  boat.updateMatrixWorld(true);
  return new Box3().setFromObject(mesh, true);
}

/** Mean world x of the sail's top row: the edge laced to the yard. */
function yardEdge(boat, sail) {
  boat.updateMatrixWorld(true);
  const position = sail.geometry.getAttribute('position');
  const point = new Vector3();
  const top = worldBox(boat, sail).max.y;
  let sum = 0, count = 0;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(sail.matrixWorld);
    if (top - point.y < 0.02) { sum += point.x; count++; }
  }
  return sum / count;
}

describe('the player boat', () => {
  test('carries one large square sail, set across the boat on a single mast', () => {
    const boat = buildBoat();
    const sail = boat.getObjectByName('boat-sail');
    expect(sail?.isMesh).toBe(true);
    expect(boat.getObjectByName('boat-sail-main')).toBeUndefined();
    expect(boat.getObjectByName('boat-sail-fore')).toBeUndefined();
    const size = worldBox(boat, sail).getSize(new Vector3());
    const hull = bounds(boat.getObjectByName('boat-hull'));
    expect(size.z).toBeGreaterThan((hull.max.z - hull.min.z) * 1.4); // a big cloth, wider than the hull
    expect(size.y).toBeGreaterThan(1.8);
    expect(size.x).toBeLessThan(size.z * 0.4); // across the boat, not along it
  });

  test('the wind bellies the cloth toward the bow and leaves the yard edge where it is', () => {
    const boat = buildBoat();
    const sail = boat.getObjectByName('boat-sail');
    const blow = (fill) => {
      boat.userData.blowSail({ clock: 0, fill, reducedMotion: true });
      return { front: worldBox(boat, sail).max.x, yard: yardEdge(boat, sail) };
    };
    const slack = blow(0.1), full = blow(1);
    expect(full.front).toBeGreaterThan(slack.front + 0.2);
    expect(full.yard).toBeCloseTo(slack.yard, 6);
  });

  test('keeps roughly the old footprint, bow on +x, keel just under the waterline', () => {
    const hull = buildBoat().getObjectByName('boat-hull');
    const box = bounds(hull);
    expect(box.max.x - box.min.x).toBeGreaterThan(3.3);
    expect(box.max.x - box.min.x).toBeLessThan(4.3);
    expect(box.max.z - box.min.z).toBeLessThan(1.6);
    expect(box.min.y).toBeGreaterThan(-0.4);
    expect(box.min.y).toBeLessThan(0);
  });

  test('carries the bell at the bow only when asked', () => {
    expect(buildBoat().getObjectByName('boat-bell')).toBeUndefined();
    const bell = buildBoat({ bell: true }).getObjectByName('boat-bell');
    expect(bell.position.x).toBeGreaterThan(1);
  });

  test('stays cheap: under 1,500 triangles in four draw calls', () => {
    const boat = buildBoat({ bell: true });
    expect(triangles(boat)).toBeLessThanOrEqual(1500);
    expect(meshes(boat).length).toBeLessThanOrEqual(4);
  });
});
