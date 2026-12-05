import {
  AdditiveBlending, CanvasTexture, Group, MathUtils, Mesh, MeshBasicMaterial, SphereGeometry, Sprite, SpriteMaterial,
} from 'three';
import { PLACES } from '../../game/island.js';
import { WORKSHOP_LANTERN_POSITION } from './landmarks.js';

function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255, 221, 123, 0.94)');
  gradient.addColorStop(0.22, 'rgba(255, 185, 78, 0.50)');
  gradient.addColorStop(0.52, 'rgba(249, 153, 35, 0.21)');
  gradient.addColorStop(1, 'rgba(249, 153, 35, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return new CanvasTexture(canvas);
}

export function buildWorkshopLantern({ reducedMotion }) {
  const group = new Group();
  group.position.set(...WORKSHOP_LANTERN_POSITION);
  group.visible = false;

  const globe = new Mesh(new SphereGeometry(0.235, 10, 7), new MeshBasicMaterial({ color: '#fff4b0', toneMapped: false }));
  const texture = haloTexture();
  const halo = new Sprite(new SpriteMaterial({
    map: texture, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  }));
  halo.position.z = 0.22;
  group.add(globe, halo);
  const dock = PLACES.workshop.dock;

  return {
    group,
    update({ boat, clock, destination }) {
      group.visible = destination === 'workshop';
      if (!group.visible) return;

      const distance = Math.hypot(boat.x - dock.x, boat.z - dock.z);
      const amplitude = reducedMotion ? 0 : MathUtils.smoothstep(distance, 8, 14);
      const glow = 1 - 0.16 * (1 - Math.cos(clock * 3.15)) * amplitude;
      halo.scale.setScalar(2.4 + glow * 0.7);
      halo.material.opacity = 0.42 + glow * 0.47;
    },
    snapshot() {
      return { active: group.visible, intensity: group.visible ? halo.material.opacity : 0 };
    },
    dispose() {
      globe.geometry.dispose();
      globe.material.dispose();
      halo.material.dispose();
      texture.dispose();
    },
  };
}
