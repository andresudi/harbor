// A green glass bottle with a cork and a rolled paper inside, lolling on the swell, and the
// ring of ripples it makes.
import { DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry } from 'three';
import { BOTTLE } from '../../game/bottle.js';
import { rideWaves } from './backdrop.js';
import { Builder } from './primitives.js';

const GLASS = ['#3f9a6b', '#4aa877', '#2f7d55'];
const RIPPLE_RATE = 0.45;

export function buildBottle({ reducedMotion = false, time = { value: 0 } } = {}) {
  const group = new Group();
  group.name = 'bottle';
  const holder = new Group();
  const glassArt = new Builder(), insideArt = new Builder();
  glassArt.beam([-0.34, 0, 0], [0.14, 0, 0], 0.13, 0.13, GLASS[0], 8);
  glassArt.beam([0.14, 0, 0], [0.26, 0, 0], 0.13, 0.055, GLASS[0], 8);
  glassArt.beam([0.26, 0, 0], [0.38, 0, 0], 0.055, 0.055, GLASS[1], 8);
  glassArt.beam([-0.36, 0, 0], [-0.34, 0, 0], 0.11, 0.13, GLASS[2], 8);
  insideArt.beam([0.36, 0, 0], [0.45, 0, 0], 0.06, 0.052, '#b98a55', 6);
  insideArt.beam([-0.24, 0.01, 0], [0.1, 0.01, 0], 0.07, 0.07, '#f1e6c8', 6);
  insideArt.beam([0.1, 0.01, 0], [0.12, 0.01, 0], 0.04, 0.04, '#b4502c', 6);

  const glass = new Mesh(glassArt.finish(), new MeshStandardMaterial({
    vertexColors: true, flatShading: true, transparent: true, opacity: 0.72, roughness: 0.15, metalness: 0.1, depthWrite: false,
  }));
  glass.name = 'bottle-glass';
  // After the sea and the cork inside it.
  glass.renderOrder = 3;
  const inside = new Mesh(insideArt.finish(), new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7 }));
  inside.name = 'bottle-cork';
  holder.add(inside, glass);
  // Read at a glance from the opening view, beside the visitor's boat.
  holder.scale.setScalar(2.1);

  const rippleMaterial = new MeshBasicMaterial({
    color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false, side: DoubleSide,
  });
  rideWaves(rippleMaterial, time, 0.06, 'bottle-ripples');
  const ripples = new Mesh(new RingGeometry(0.92, 1, 36).rotateX(-Math.PI / 2), rippleMaterial);
  ripples.name = 'bottle-ripples';
  ripples.renderOrder = 2;
  group.add(holder, ripples);
  group.position.set(BOTTLE.x, 0, BOTTLE.z);

  return {
    group,
    apply(pose, clock) {
      holder.position.y = 0.05 + pose.y;
      holder.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YXZ');
      const spread = reducedMotion ? 0.4 : (clock * RIPPLE_RATE) % 1;
      ripples.scale.set(1 + 0.5 * spread, 1, (1 + 0.5 * spread) * 0.8);
      rippleMaterial.opacity = reducedMotion ? 0.35 : 0.5 * (1 - spread);
    },
    dispose() {
      for (const mesh of [glass, inside, ripples]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
