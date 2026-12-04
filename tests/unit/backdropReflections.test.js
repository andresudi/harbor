import { expect, test, vi } from 'vitest';
import { BoxGeometry, Color, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { buildBackdropReflections } from '../../src/world/island/backdropReflections.js';

test('only landmarks are mirrored and their static render is reused until the camera moves', () => {
  const scene = new Scene();
  const geometry = new BoxGeometry();
  const material = new MeshBasicMaterial();
  for (const name of ['volcano-massif', 'cliffs-waterfall', 'volcanic-islets', 'boat', 'volcano-smoke']) {
    const source = new Mesh(geometry, material);
    source.name = name;
    source.position.set(10, 4, -120);
    scene.add(source);
  }
  const reflections = buildBackdropReflections(scene);
  const camera = new PerspectiveCamera();
  const previousTarget = {};
  const renderer = {
    autoClear: true,
    getRenderTarget: () => previousTarget,
    getClearColor: color => color.set('#436789'),
    getClearAlpha: () => 1,
    setRenderTarget: vi.fn(), setClearColor: vi.fn(), clear: vi.fn(), render: vi.fn(),
  };

  reflections.setSize(1480, 800, 'high');
  reflections.render(renderer, camera);
  reflections.render(renderer, camera);
  expect(renderer.render).toHaveBeenCalledTimes(1);
  const backdrop = renderer.render.mock.calls[0][0];
  expect(backdrop.children.map(mesh => mesh.name).sort())
    .toEqual(['cliffs-waterfall', 'volcanic-islets', 'volcano-massif']);
  expect(backdrop.children[0].getWorldPosition(new Vector3()).y).toBeLessThan(0);
  expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(previousTarget);
  expect(renderer.setClearColor).toHaveBeenLastCalledWith(new Color('#436789'), 1);
  expect(renderer.autoClear).toBe(true);

  camera.position.x = 2;
  reflections.render(renderer, camera);
  expect(renderer.render).toHaveBeenCalledTimes(2);
  reflections.dispose();
  geometry.dispose();
  material.dispose();
});
