import { DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { rideWaves } from './backdrop.js';
import { buildSilverFishGeometry } from './coastalLifeMesh.js';

// Two brief glides south of the channel, with the second fish following a beat later.
const GLIDES = [
  { x: -77.6, z: 4.2, dx: 7.8, dz: -1.1, delay: 0.14, duration: 1.02, height: 1.45, size: 1.15 },
  { x: -73.9, z: 7.8, dx: 7.1, dz: -1.5, delay: 0.39, duration: 1.1, height: 1.18, size: 0.95 },
];
const TAKEOFF_RADIUS = 12;
const REARM_RADIUS = 16;
const RIPPLE_DURATION = 0.48;

export function buildFlyingFish(time) {
  const group = new Group();
  group.name = 'western-flying-fish';
  const fishGeometry = buildSilverFishGeometry(true);
  const fishMaterial = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false });
  const rippleGeometry = new RingGeometry(0.89, 1, 20).rotateX(-Math.PI / 2);
  const glides = GLIDES.map(route => {
    const body = new Mesh(fishGeometry, fishMaterial);
    body.scale.setScalar(route.size);
    body.visible = false;
    const material = new MeshBasicMaterial({ color: '#e5faff', transparent: true, depthWrite: false });
    rideWaves(material, time, 0.04, 'flying-fish-ripple');
    const ripple = new Mesh(rippleGeometry, material);
    ripple.renderOrder = 2;
    ripple.visible = false;
    group.add(body, ripple);
    return { ...route, body, ripple };
  });

  let armed = true;
  let startedAt = -Infinity;
  let airborne = 0;
  return {
    group,
    count: () => airborne,
    update(clock, boat) {
      const distance = Math.hypot(boat.x + 73, boat.z - 3);
      if (distance > REARM_RADIUS) armed = true;
      if (armed && distance < TAKEOFF_RADIUS) {
        startedAt = clock;
        armed = false;
      }

      airborne = 0;
      for (const { x, z, dx, dz, delay, duration, height, body, ripple } of glides) {
        const age = clock - startedAt - delay;
        body.visible = age > 0 && age < duration;
        if (body.visible) {
          const t = age / duration;
          body.position.set(x + dx * t, 4 * height * t * (1 - t) - 0.12, z + dz * t);
          body.rotation.set(0, -Math.atan2(dz, dx),
            Math.atan2(4 * height * (1 - 2 * t), Math.hypot(dx, dz)), 'YZX');
          airborne += 1;
        }

        const landed = age >= duration;
        const rippleAge = landed ? age - duration : age;
        ripple.visible = rippleAge >= 0 && rippleAge < RIPPLE_DURATION;
        if (ripple.visible) {
          const t = rippleAge / RIPPLE_DURATION;
          const radius = 0.19 + 0.73 * t;
          ripple.position.set(landed ? x + dx : x, 0, landed ? z + dz : z);
          ripple.scale.set(radius, 1, radius * 0.76);
          ripple.material.opacity = (landed ? 0.55 : 0.42) * (1 - t) ** 2;
        }
      }
    },
    dispose() {
      fishGeometry.dispose();
      fishMaterial.dispose();
      rippleGeometry.dispose();
      for (const { ripple } of glides) ripple.material.dispose();
    },
  };
}
