import { describe, expect, test } from 'vitest';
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

/** Where along the sail's chord (x in its own frame, forward is +x) its lowest and highest points lie. */
function sailCorners(sail) {
  const position = sail.geometry.getAttribute('position');
  const box = bounds(sail);
  const meanX = (near) => {
    let sum = 0, count = 0;
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getY(i) - near) < 0.05) { sum += position.getX(i); count++; }
    }
    return sum / count;
  };
  return { lowest: meanX(box.min.y), highest: meanX(box.max.y) };
}

describe('the player boat is a small jung', () => {
  test('two canted sails: the larger on the main mast, the smaller forward of it', () => {
    const boat = buildBoat();
    const main = boat.getObjectByName('boat-sail-main'), fore = boat.getObjectByName('boat-sail-fore');
    expect(main?.isMesh).toBe(true);
    expect(fore?.isMesh).toBe(true);
    expect(fore.position.x).toBeGreaterThan(main.position.x);
    const height = (sail) => bounds(sail).max.y - bounds(sail).min.y;
    expect(height(main)).toBeGreaterThan(height(fore));
    // A tanja sail hangs with its forward corner low and its after corner high.
    for (const sail of [main, fore]) expect(sailCorners(sail).lowest).toBeGreaterThan(sailCorners(sail).highest + 0.5);
  });

  test('the sails are set to opposite sides, so both show from behind', () => {
    const boat = buildBoat();
    const main = boat.getObjectByName('boat-sail-main'), fore = boat.getObjectByName('boat-sail-fore');
    expect(Math.sign(main.rotation.y)).toBe(-Math.sign(fore.rotation.y));
    expect(Math.abs(main.rotation.y)).toBeGreaterThan(0.5);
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
