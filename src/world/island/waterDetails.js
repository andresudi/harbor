import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry,
} from 'three';
import {
  SHOALS, SUBMERGED_MOUNDS, WAKE_MAX_AGE, createWakeTrail, stepWakeTrail, wakeHalfWidth, wakeOpacity,
} from '../../game/waterSurface.js';
import { Builder } from './primitives.js';
import { waveShader } from './water.js';

const SEABED_Y = -1.05;
const WAKE_LIFT = 0.05;
const STRIPS = 3; // port arm, starboard arm, stern froth

/** Lets a mesh in world coordinates ride the same waves as the water surface. */
function rideWaves(material, time, { lift, alphaAttribute = false }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      ${waveShader}
      ${alphaAttribute ? 'attribute float aAlpha; attribute float aSide; varying float vAlpha; varying float vSide;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      ${alphaAttribute ? 'vAlpha = aAlpha; vSide = aSide;' : ''}
      transformed.y += waveHeight((modelMatrix * vec4(transformed, 1.0)).xz) + ${lift.toFixed(3)};`);
    if (alphaAttribute) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying float vAlpha; varying float vSide;`).replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.a *= vAlpha * (1.0 - smoothstep(0.35, 1.0, abs(vSide)));`);
    }
  };
}

/** Sandy lagoon floors under each shoal plus the reef mounds resting on them: one draw call. */
function buildReefGeometry() {
  const b = new Builder();
  const sand = new Color('#f1dfa8');
  const rim = new Color('#5fb7c4');
  const ringColor = (t) => `#${sand.clone().lerp(rim, t).getHexString()}`;
  for (const shoal of SHOALS) {
    const cos = Math.cos(shoal.rotation), sin = Math.sin(shoal.rotation);
    const point = (u, v, y) => [shoal.x + cos * u - sin * v, y, shoal.z + sin * u + cos * v];
    const sides = 20;
    const rings = [0, 0.45, 0.8, 1.1];
    const vertex = (r, i) => {
      const angle = (i % sides) / sides * Math.PI * 2;
      const wobble = r === 0 ? 0 : 0.05 * Math.sin(i * 2.7 + r * 5);
      return point(Math.cos(angle) * shoal.rx * r, Math.sin(angle) * shoal.rz * r,
        SEABED_Y - 0.12 * r * r + wobble);
    };
    for (let k = 1; k < rings.length; k++) {
      const inner = rings[k - 1], outer = rings[k];
      for (let i = 0; i < sides; i++) {
        const paint = ringColor(outer / 1.1 * 0.9);
        if (inner === 0) b.tri(vertex(0, 0), vertex(outer, i + 1), vertex(outer, i), paint);
        else b.quad(vertex(inner, i), vertex(inner, i + 1), vertex(outer, i + 1), vertex(outer, i), paint);
      }
    }
  }
  for (const m of SUBMERGED_MOUNDS) b.rock(m.x, m.y, m.z, m.rx, m.ry, m.rz, m.color, m.yaw);
  return b.finish();
}

function buildWake(name, time, maxPoints, freshBoost = 0) {
  const perStrip = (maxPoints + 1) * 2;
  const count = STRIPS * perStrip;
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const alpha = new BufferAttribute(new Float32Array(count), 1).setUsage(DynamicDrawUsage);
  const side = new Float32Array(count);
  for (let i = 0; i < count; i++) side[i] = i % 2 ? 1 : -1;
  const index = [];
  for (let s = 0; s < STRIPS; s++) {
    for (let i = 0; i < maxPoints; i++) {
      const a = s * perStrip + i * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  geometry.setAttribute('position', position);
  geometry.setAttribute('aAlpha', alpha);
  geometry.setAttribute('aSide', new Float32BufferAttribute(side, 1));
  geometry.setIndex(index);
  const material = new MeshBasicMaterial({
    color: '#ffffff', transparent: true, depthWrite: false, side: DoubleSide,
  });
  rideWaves(material, time, { lift: WAKE_LIFT, alphaAttribute: true });
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  /** Writes the trail as three ribbons: two spreading arms and a short froth line between them. */
  function draw(points) {
    const pos = position.array, alp = alpha.array;
    pos.fill(0);
    alp.fill(0);
    const n = Math.min(points.length, maxPoints + 1);
    const start = points.length - n;
    for (let k = 0; k < n; k++) {
      const p = points[start + k];
      const age = p.age;
      const t = Math.min(1, age / WAKE_MAX_AGE);
      const px = -Math.sin(p.heading), pz = Math.cos(p.heading);
      const half = wakeHalfWidth(age);
      const fresh = Math.max(0, 1 - age / 0.8);
      const opacity = Math.min(1, wakeOpacity(age) * (1 + freshBoost * fresh));
      const strips = [
        { offset: half, width: 0.17 + 0.24 * t, alpha: opacity },
        { offset: -half, width: 0.17 + 0.24 * t, alpha: opacity },
        { offset: 0, width: 0.22 + 0.5 * t, alpha: opacity * 0.75 * Math.max(0, 1 - age / 1.3) },
      ];
      strips.forEach((strip, s) => {
        const cx = p.x + px * strip.offset, cz = p.z + pz * strip.offset;
        const v = s * perStrip + k * 2;
        pos[v * 3] = cx - px * strip.width;
        pos[v * 3 + 2] = cz - pz * strip.width;
        pos[(v + 1) * 3] = cx + px * strip.width;
        pos[(v + 1) * 3 + 2] = cz + pz * strip.width;
        alp[v] = alp[v + 1] = strip.alpha;
      });
    }
    // Unused tail vertices collapse onto the oldest live point so no stray triangles show.
    if (n) {
      for (let s = 0; s < STRIPS; s++) {
        for (let k = n; k <= maxPoints; k++) {
          const v = s * perStrip + k * 2, from = s * perStrip + (n - 1) * 2;
          for (let j = 0; j < 2; j++) {
            pos[(v + j) * 3] = pos[(from + j) * 3];
            pos[(v + j) * 3 + 2] = pos[(from + j) * 3 + 2];
          }
        }
      }
    }
    position.needsUpdate = true;
    alpha.needsUpdate = true;
    mesh.visible = n > 0;
  }
  return { mesh, draw, dispose() { geometry.dispose(); material.dispose(); } };
}

export function buildWaterDetails({ reducedMotion = false, time, playerStern = 1.9, fishermanStern = 1.7, naraStern = 2.4 }) {
  const group = new Group();
  group.name = 'water-details';
  const waveTime = time ?? { value: 0 };

  const reefGeometry = buildReefGeometry();
  const reefMaterial = new MeshStandardMaterial({
    flatShading: true, vertexColors: true, roughness: 0.9, side: DoubleSide,
  });
  const reef = new Mesh(reefGeometry, reefMaterial);
  reef.name = 'submerged-reefs';
  reef.renderOrder = 0;
  group.add(reef);

  const maxPoints = 32;
  const playerTrail = createWakeTrail({ maxPoints });
  const fishermanTrail = createWakeTrail({ maxPoints });
  const playerWake = buildWake('player-wake', waveTime, maxPoints, 0.15);
  const fishermanWake = buildWake('fisherman-wake', waveTime, maxPoints);
  const naraTrail = createWakeTrail({ maxPoints });
  const naraWake = buildWake('nara-wake', waveTime, maxPoints);
  group.add(playerWake.mesh, fishermanWake.mesh, naraWake.mesh);

  const rippleGeometry = new RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
  const rippleMaterial = new MeshBasicMaterial({
    color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide,
  });
  rideWaves(rippleMaterial, waveTime, { lift: WAKE_LIFT });
  const ripple = new Mesh(rippleGeometry, rippleMaterial);
  ripple.name = 'idle-ripple';
  ripple.renderOrder = 2;
  ripple.visible = false;
  group.add(ripple);

  let playerResult = { points: [] }, fishermanResult = { points: [] };

  /** Adds the live stern position so the ribbon meets the hull instead of trailing behind it. */
  const withHead = (result, state, stern) => (result.moving
    ? [...result.points, {
      x: state.x - Math.cos(state.heading) * stern, z: state.z - Math.sin(state.heading) * stern,
      heading: state.heading, age: 0,
    }]
    : result.points);

  return {
    group,
    update(player, fisherman, dt, nara = null) {
      playerResult = stepWakeTrail(playerTrail, { ...player, dt, sternOffset: playerStern, reducedMotion });
      playerWake.draw(withHead(playerResult, player, playerStern));
      if (fisherman) {
        fishermanResult = stepWakeTrail(fishermanTrail,
          { ...fisherman, dt, sternOffset: fishermanStern, reducedMotion });
        fishermanWake.draw(withHead(fishermanResult, fisherman, fishermanStern));
      }
      if (nara) {
        const naraResult = stepWakeTrail(naraTrail, { ...nara, dt, sternOffset: naraStern, reducedMotion });
        naraWake.draw(withHead(naraResult, nara, naraStern));
      }
      ripple.visible = playerResult.idleAlpha > 0.005;
      if (ripple.visible) {
        const radius = 1.9 + 1.7 * playerResult.idlePhase;
        ripple.position.set(player.x, 0, player.z);
        ripple.scale.set(radius, 1, radius * 0.82);
        ripple.rotation.y = -player.heading;
        rippleMaterial.opacity = playerResult.idleAlpha;
      }
    },
    snapshot() {
      return {
        shoals: SHOALS.length,
        submergedMounds: SUBMERGED_MOUNDS.length,
        playerWakePoints: playerTrail.points.length,
        fishermanWakePoints: fishermanTrail.points.length,
        naraWakePoints: naraTrail.points.length,
      };
    },
    dispose() {
      reefGeometry.dispose();
      reefMaterial.dispose();
      playerWake.dispose();
      fishermanWake.dispose();
      naraWake.dispose();
      rippleGeometry.dispose();
      rippleMaterial.dispose();
    },
  };
}
