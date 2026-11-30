import { Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { buildHarbor } from './harborScene.js';
import { PALETTE } from './palette.js';
export * as layout from '../game/harbor.js';
export { HARBOR_CAMERA as camera } from './cameraRig.js';

export function setup({ scene, reducedMotion }) {
  scene.background = new Color(PALETTE.sky);
  scene.fog = new Fog(PALETTE.sky, 90, 220);
  scene.add(new HemisphereLight('#fff6e0', '#6f8f86', 1.1));
  const sun = new DirectionalLight('#fff1d6', 1.6);
  sun.position.set(-30, 60, 20);
  scene.add(sun);

  const water = new Mesh(new PlaneGeometry(400, 400), new MeshBasicMaterial({ color: PALETTE.water }));
  water.rotation.x = -Math.PI / 2;
  water.name = 'water';
  scene.add(water);

  const harbor = buildHarbor({ reducedMotion });
  scene.add(harbor.group);

  return {
    names: harbor.names,
    update: (dt) => harbor.update(dt),
    snapshot: () => ({ ship: { x: harbor.shipX() } }),
  };
}
