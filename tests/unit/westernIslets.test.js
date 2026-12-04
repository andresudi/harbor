import { expect, test } from 'vitest';
import { buildWesternPennant } from '../../src/world/island/westernIslets.js';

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
