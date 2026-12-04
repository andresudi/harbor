import {
  BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FrontSide, Group,
  InstancedBufferAttribute, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
} from 'three';
import {
  DOLPHINS, createDolphinPod, stepDolphins, triggerDolphinBellLeap,
} from '../../game/dolphins.js';
import { Builder } from './primitives.js';
import { waveShader } from './water.js';

// Bright faceted slate-blue bottlenose dorsal palette with crisp warm-ivory counter-shaded belly.
const CROWN_TONES = ['#97b1d8', '#89a4cc', '#a1bae0', '#819dc6'];
const FLANK_TONES = ['#7a96c0', '#708cb6', '#839ec7', '#6783ad'];
const BELLY_TONES = ['#fffdf7', '#f8f0e2', '#fffbf2'];
const FIN_TONE = '#637ea8';
const FIN_EDGE = '#7490ba';

/** Adds a triangle guaranteed to face outward from `refCenter` (strict FrontSide winding). */
function addOutwardTri(b, p0, p1, p2, refCenter, color) {
  const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
  const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
  const nx = e1y * e2z - e1z * e2y;
  const ny = e1z * e2x - e1x * e2z;
  const nz = e1x * e2y - e1y * e2x;
  const mx = (p0[0] + p1[0] + p2[0]) / 3 - refCenter[0];
  const my = (p0[1] + p1[1] + p2[1]) / 3 - refCenter[1];
  const mz = (p0[2] + p1[2] + p2[2]) / 3 - refCenter[2];
  if (nx * mx + ny * my + nz * mz >= 0) b.tri(p0, p1, p2, color);
  else b.tri(p0, p2, p1, color);
}

/** Adds a closed thin low-poly fin prism between a 2-point thick root and a swept tip. */
function addFinBlade(b, rootFront, rootBack, tip, halfThick, colorMain, colorEdge) {
  const fA = [rootFront[0] + halfThick[0], rootFront[1] + halfThick[1], rootFront[2] + halfThick[2]];
  const fB = [rootFront[0] - halfThick[0], rootFront[1] - halfThick[1], rootFront[2] - halfThick[2]];
  const bA = [rootBack[0] + halfThick[0], rootBack[1] + halfThick[1], rootBack[2] + halfThick[2]];
  const bB = [rootBack[0] - halfThick[0], rootBack[1] - halfThick[1], rootBack[2] - halfThick[2]];
  const center = [
    (rootFront[0] + rootBack[0] + tip[0]) / 3,
    (rootFront[1] + rootBack[1] + tip[1]) / 3,
    (rootFront[2] + rootBack[2] + tip[2]) / 3,
  ];
  addOutwardTri(b, fA, bA, tip, center, colorMain);
  addOutwardTri(b, fB, bB, tip, center, colorMain);
  addOutwardTri(b, fA, fB, tip, center, colorEdge);
  addOutwardTri(b, bA, bB, tip, center, colorEdge);
  addOutwardTri(b, fA, bA, bB, center, colorEdge);
  addOutwardTri(b, fA, bB, fB, center, colorEdge);
}

/**
 * Patches ring material with animated wave displacement and per-instance `aOpacity`
 * so all dolphin splash ripples ride the sea cleanly in one draw call.
 */
function rideWavesInstanced(material, time, lift = 0.05) {
  material.customProgramCacheKey = () => `dolphin-ring-wave-${lift.toFixed(3)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        ${waveShader}
        attribute float aOpacity;
        varying float vOpacity;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vOpacity = aOpacity;
        vec4 worldPos = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          worldPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        transformed.y += waveHeight(worldPos.xz) + ${lift.toFixed(3)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vOpacity;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.a *= vOpacity;`);
  };
}

/**
 * Sleek arched low-poly bottlenose dolphin (+X forward rostrum, +Y dorsal fin, +Z starboard).
 * Length ~3.9 u at scale 1.0; 100% outward FrontSide winding.
 */
function buildDolphinBodyGeometry() {
  const b = new Builder();

  // [x, halfWidth, yTop, yBot] with chunky charming Harbor proportions & supple dorsal arch.
  const stations = [
    [-1.66, 0.09, -0.18, -0.34],
    [-1.18, 0.18, 0.05, -0.32],
    [-0.62, 0.35, 0.40, -0.30],
    [-0.05, 0.50, 0.62, -0.35],
    [0.52, 0.56, 0.65, -0.40],
    [0.96, 0.49, 0.58, -0.35],
    [1.26, 0.37, 0.40, -0.28],
    [1.52, 0.19, 0.09, -0.22],
    [1.82, 0.11, 0.01, -0.17],
  ];

  const radialSteps = 10;
  const rings = stations.map(([x, w, yTop, yBot]) => {
    const yMid = (yTop + yBot) * 0.5;
    const ry = (yTop - yBot) * 0.5;
    const pts = [];
    for (let j = 0; j < radialSteps; j++) {
      const a = (j / radialSteps) * Math.PI * 2; // 0=+Z, PI/2=+Y, PI=-Z, 3PI/2=-Y
      pts.push([x, yMid + ry * Math.sin(a), w * Math.cos(a)]);
    }
    return pts;
  });

  // Main body loft (8 bands x 10 quads = 160 outward triangles).
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let j = 0; j < radialSteps; j++) {
      const next = (j + 1) % radialSteps;
      const midAngle = ((j + 0.5) / radialSteps) * Math.PI * 2;
      const sinM = Math.sin(midAngle);
      let color;
      if (sinM < -0.22) {
        color = BELLY_TONES[(i + j) % BELLY_TONES.length];
      } else if (sinM > 0.52) {
        color = CROWN_TONES[(i * 3 + j) % CROWN_TONES.length];
      } else {
        color = FLANK_TONES[(i * 2 + j) % FLANK_TONES.length];
      }
      b.quad(r0[j], r1[j], r1[next], r0[next], color);
    }
  }

  // Front rounded rostrum cap (+X outward, 10 tris).
  const frontRing = rings[rings.length - 1];
  const noseTip = [1.94, -0.06, 0];
  for (let j = 0; j < radialSteps; j++) {
    const next = (j + 1) % radialSteps;
    const midSin = Math.sin(((j + 0.5) / radialSteps) * Math.PI * 2);
    const color = midSin < -0.22 ? BELLY_TONES[0] : FLANK_TONES[j % FLANK_TONES.length];
    b.tri(frontRing[j], noseTip, frontRing[next], color);
  }

  // Rear tail peduncle cap (-X outward, 10 tris).
  const backRing = rings[0];
  const tailTip = [-1.78, -0.23, 0];
  for (let j = 0; j < radialSteps; j++) {
    const next = (j + 1) % radialSteps;
    b.tri(backRing[next], tailTip, backRing[j], FLANK_TONES[0]);
  }

  // Swept-back falcate dorsal fin welded cleanly into the mid-spine.
  addFinBlade(b, [0.34, 0.52, 0], [-0.36, 0.42, 0], [-0.52, 1.16, 0], [0, 0, 0.07], FIN_TONE, FIN_EDGE);

  // Paired swept pectoral flippers tucked cleanly into lower chest sides.
  for (const side of [-1, 1]) {
    addFinBlade(
      b,
      [0.60, -0.14, side * 0.34],
      [0.12, -0.17, side * 0.34],
      [-0.16, -0.60, side * 1.04],
      [0, 0.055, 0],
      FIN_TONE,
      FIN_EDGE,
    );
  }

  // Notched horizontal tail flukes tucked cleanly inside the tail peduncle.
  for (const side of [-1, 1]) {
    addFinBlade(
      b,
      [-1.44, -0.23, side * 0.03],
      [-1.66, -0.24, side * 0.02],
      [-2.06, -0.30, side * 0.86],
      [0, 0.045, 0],
      FIN_TONE,
      FIN_EDGE,
    );
  }

  return b.finish();
}

/** Glossy black bead eyes (both sides) with razor-thin pale rim and crisp white specular catchlight. */
function buildDolphinEyesGeometry() {
  const b = new Builder();

  for (const side of [-1, 1]) {
    const nx = 0.30;
    const ny = 0.14;
    const nz = 0.943 * side;
    const ux = 0.954;
    const uy = 0;
    const uz = -0.304 * side;
    const vx = -0.043;
    const vy = 0.990;
    const vz = -0.134 * side;

    const addDisc = (baseX, baseY, baseZ, lift, uOff, vOff, radius, color, sides) => {
      const cx = baseX + nx * lift + ux * uOff + vx * vOff;
      const cy = baseY + ny * lift + uy * uOff + vy * vOff;
      const cz = baseZ + nz * lift + uz * uOff + vz * vOff;
      const ring = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const ca = Math.cos(a) * radius;
        const sa = Math.sin(a) * radius;
        ring.push([
          cx + ca * ux + sa * vx,
          cy + ca * uy + sa * vy,
          cz + ca * uz + sa * vz,
        ]);
      }
      const center = [cx, cy, cz];
      for (let i = 0; i < sides; i++) {
        const p1 = ring[i];
        const p2 = ring[(i + 1) % sides];
        if (side > 0) b.tri(center, p1, p2, color);
        else b.tri(center, p2, p1, color);
      }
    };

    const r = 0.125;
    const bx = 1.08;
    const by = 0.08;
    const bz = side * 0.485;
    addDisc(bx, by, bz, 0.000, 0, 0, r, '#e8f3ff', 12);
    addDisc(bx, by, bz, 0.010, 0.006, -0.005, r * 0.87, '#111622', 12);
    addDisc(bx, by, bz, 0.020, -0.024, 0.030, r * 0.27, '#ffffff', 8);
  }

  return b.finish();
}

/** Smooth double concentric pale-aqua waterline splash rings (wide enough to never dash-alias). */
function buildSplashRingGeometry(segments = 36) {
  const positions = [];
  const radiiPairs = [
    [1.12, 1.30, 0.90, 1.06],
    [1.64, 1.80, 1.32, 1.46],
  ];
  for (const [rxIn, rxOut, rzIn, rzOut] of radiiPairs) {
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p0 = [c0 * rxIn, 0, s0 * rzIn];
      const p1 = [c0 * rxOut, 0, s0 * rzOut];
      const p2 = [c1 * rxOut, 0, s1 * rzOut];
      const p3 = [c1 * rxIn, 0, s1 * rzIn];
      positions.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}

function buildDropletGeometry() {
  const b = new Builder();
  b.rock(0, 0, 0, 1, 1.25, 1, '#e6faff', 0.4);
  return b.finish();
}

export function buildDolphinPod({ reducedMotion = false, time } = {}) {
  const group = new Group();
  group.name = 'dolphin-pod';
  const waveTime = time ?? { value: 0 };

  const bodyGeometry = buildDolphinBodyGeometry();
  const eyeGeometry = buildDolphinEyesGeometry();
  const ringGeometry = buildSplashRingGeometry(36);
  const dropletGeometry = buildDropletGeometry();

  const bodyMaterial = new MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.68,
    metalness: 0.02,
    emissive: '#40567d',
    emissiveIntensity: 0.22,
    side: FrontSide,
  });
  const eyeMaterial = new MeshBasicMaterial({
    vertexColors: true,
    side: FrontSide,
  });

  const ringCount = DOLPHINS.count * 2;
  const ringOpacities = new InstancedBufferAttribute(new Float32Array(ringCount), 1);
  ringOpacities.setUsage(DynamicDrawUsage);
  ringGeometry.setAttribute('aOpacity', ringOpacities);

  const ringMaterial = new MeshBasicMaterial({
    color: '#c6f3ff',
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: DoubleSide,
  });
  rideWavesInstanced(ringMaterial, waveTime, 0.05);

  const dropletMaterial = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    side: FrontSide,
  });

  // Exactly 4 draw calls total: bodies, eyes, rings, droplets.
  const bodiesMesh = new InstancedMesh(bodyGeometry, bodyMaterial, DOLPHINS.count);
  bodiesMesh.name = 'dolphin-bodies';
  bodiesMesh.castShadow = false;
  bodiesMesh.receiveShadow = true;
  bodiesMesh.renderOrder = 0;
  bodiesMesh.frustumCulled = false;
  bodiesMesh.instanceMatrix.setUsage(DynamicDrawUsage);

  const eyesMesh = new InstancedMesh(eyeGeometry, eyeMaterial, DOLPHINS.count);
  eyesMesh.name = 'dolphin-eyes';
  eyesMesh.renderOrder = 0;
  eyesMesh.frustumCulled = false;
  eyesMesh.instanceMatrix.setUsage(DynamicDrawUsage);

  const ringsMesh = new InstancedMesh(ringGeometry, ringMaterial, ringCount);
  ringsMesh.name = 'dolphin-rings';
  ringsMesh.renderOrder = 2;
  ringsMesh.frustumCulled = false;
  ringsMesh.instanceMatrix.setUsage(DynamicDrawUsage);

  const dropletCount = DOLPHINS.count * 4;
  const dropletsMesh = new InstancedMesh(dropletGeometry, dropletMaterial, dropletCount);
  dropletsMesh.name = 'dolphin-droplets';
  dropletsMesh.renderOrder = 2;
  dropletsMesh.frustumCulled = false;
  dropletsMesh.instanceMatrix.setUsage(DynamicDrawUsage);

  group.add(bodiesMesh, eyesMesh, ringsMesh, dropletsMesh);

  const pod = createDolphinPod();
  const transform = new Object3D();
  transform.rotation.order = 'YZX';
  let lastResult = stepDolphins(pod, { boat: null, dt: 0, reducedMotion });

  function apply(result) {
    for (let i = 0; i < DOLPHINS.count; i++) {
      const m = result.members[i];
      transform.position.set(m.x, m.y, m.z);
      transform.rotation.set(m.roll, -m.heading, m.pitch);
      transform.scale.setScalar(m.scale);
      transform.updateMatrix();
      bodiesMesh.setMatrixAt(i, transform.matrix);
      eyesMesh.setMatrixAt(i, transform.matrix);
    }
    bodiesMesh.instanceMatrix.needsUpdate = true;
    eyesMesh.instanceMatrix.needsUpdate = true;

    let anyRing = false;
    for (let i = 0; i < ringCount; i++) {
      const r = result.rings[i];
      if (r.active) {
        anyRing = true;
        transform.position.set(r.x, 0, r.z);
        transform.rotation.set(0, 0, 0);
        // Scale strictly in XZ (Y=1) so waveHeight(xz) + 0.05 is never multiplied by ring radius.
        transform.scale.set(r.scale, 1, r.scale);
        transform.updateMatrix();
        ringsMesh.setMatrixAt(i, transform.matrix);
        ringOpacities.setX(i, r.opacity);
      } else {
        transform.position.set(r.x, -10, r.z);
        transform.rotation.set(0, 0, 0);
        transform.scale.set(0, 1, 0);
        transform.updateMatrix();
        ringsMesh.setMatrixAt(i, transform.matrix);
        ringOpacities.setX(i, 0);
      }
    }
    ringsMesh.visible = anyRing;
    ringsMesh.instanceMatrix.needsUpdate = true;
    ringOpacities.needsUpdate = true;

    let anyDroplet = false;
    for (let i = 0; i < dropletCount; i++) {
      const d = result.droplets[i];
      if (d.active) {
        anyDroplet = true;
        transform.position.set(d.x, d.y, d.z);
        transform.rotation.set(i * 0.7, i * 1.1, 0);
        transform.scale.setScalar(d.scale);
        transform.updateMatrix();
        dropletsMesh.setMatrixAt(i, transform.matrix);
      } else {
        transform.position.set(d.x, -10, d.z);
        transform.scale.setScalar(0);
        transform.updateMatrix();
        dropletsMesh.setMatrixAt(i, transform.matrix);
      }
    }
    dropletsMesh.visible = anyDroplet;
    dropletsMesh.instanceMatrix.needsUpdate = true;
  }

  apply(lastResult);

  return {
    group,
    update(_clock, boat = null, dt = 0) {
      lastResult = stepDolphins(pod, { boat, dt, reducedMotion });
      apply(lastResult);
    },
    triggerBellLeap(boat) {
      const triggered = triggerDolphinBellLeap(pod, boat, { reducedMotion });
      if (triggered) {
        lastResult = stepDolphins(pod, { boat, dt: 0, reducedMotion });
        apply(lastResult);
      }
      return triggered;
    },
    snapshot() {
      const ys = lastResult.members.map((m) => m.y);
      return {
        state: lastResult.state,
        armed: lastResult.armed,
        leaps: lastResult.leaps,
        bellLeaps: lastResult.bellLeaps,
        count: DOLPHINS.count,
        peakY: Number(Math.max(...ys).toFixed(3)),
        minY: Number(Math.min(...ys).toFixed(3)),
      };
    },
    dispose() {
      for (const geom of [bodyGeometry, eyeGeometry, ringGeometry, dropletGeometry]) geom.dispose();
      for (const mat of [bodyMaterial, eyeMaterial, ringMaterial, dropletMaterial]) mat.dispose();
      bodiesMesh.dispose();
      eyesMesh.dispose();
      ringsMesh.dispose();
      dropletsMesh.dispose();
    },
  };
}
