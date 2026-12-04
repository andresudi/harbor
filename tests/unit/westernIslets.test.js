import { expect, test } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { groundHeightAt, WESTERN_ISLETS } from '../../src/game/island.js';
import { buildWesternIslets, buildWesternPennant } from '../../src/world/island/westernIslets.js';

test('both pier decks clear the sand at their landward join', () => {
  const material = new MeshBasicMaterial();
  const meshes = buildWesternIslets().map(({ solid }) => new Mesh(solid, material));
  const down = new Vector3(0, -1, 0);
  const landwardPlanks = [[-78.9, -19.14], [-58.44, -2.7]];

  WESTERN_ISLETS.forEach(({ name, height }, i) => {
    const [x, z] = landwardPlanks[i];
    expect(groundHeightAt(x, z), name).toBe(height);
    const [plank] = new Raycaster(new Vector3(x, 8, z), down).intersectObjects(meshes);
    const step = plank.point.y - height;
    expect(step, name).toBeGreaterThan(0.04);
    expect(step, name).toBeLessThan(0.2);
  });

  for (const mesh of meshes) mesh.geometry.dispose();
  material.dispose();
});

test.each([false, true])('the western flag stays attached with reduced motion set to %s', (reducedMotion) => {
  const { mesh, update } = buildWesternPennant({ reducedMotion });
  const positions = mesh.geometry.getAttribute('position');
  const read = () => [...positions.array];
  update(0.4);
  const first = read();
  update(1.6);
  const second = read();
  if (reducedMotion) expect(second).toEqual(first);
  else expect(second).not.toEqual(first);
  const attached = first.flatMap((value, i) => i % 3 === 0 && value === 0 ? [i] : []);
  expect(attached.length).toBeGreaterThan(0);
  for (const i of attached) expect(second.slice(i, i + 3)).toEqual(first.slice(i, i + 3));
  mesh.geometry.dispose();
  mesh.material.dispose();
});
