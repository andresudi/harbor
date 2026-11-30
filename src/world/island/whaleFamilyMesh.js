import {
  BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FrontSide, Group,
  InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
} from 'three';
import { WHALE_POD, createWhaleFamily, stepWhaleFamily } from '../../game/whaleFamily.js';
import { Builder } from './primitives.js';
import { waveShader } from './water.js';

// Cool periwinkle-slate body with luminous warm-ivory baleen and pale-aqua water accents.
const CROWN_TONES = ['#9bb0d8', '#8ea3cc', '#8499c4', '#94a8d1'];
const FLANK_TONES = ['#778cb5', '#6e83ac', '#7f94bd', '#687ca4'];
const LOWER_TONES = ['#5a6d94', '#52658a', '#61749b', '#4c5e82'];
const LIP_DARK = '#27364c';
const LIP_EDGE = '#344761';
const BALEEN_TOP = '#fffdf5';
const BALEEN_MID = '#f7ebd5';
const BALEEN_LOW = '#e2cca8';
const BALEEN_GROOVE = '#4c464a';

/**
 * Attaches wave height displacement + per-instance opacity so all waterline rings ride
 * the animated sea cleanly in 2 InstancedMesh draw calls without z-fighting.
 */
function rideWavesInstanced(material, time, lift = 0.05) {
  material.customProgramCacheKey = () => `whale-ring-wave-${lift.toFixed(3)}`;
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
 * Sweeping arched smile curve yMouth(u) along the jaw for u in [0, 1]
 * (u = 0 at back mouth corner x = -0.05 beneath the eye, u = 1 at snout front x = 3.22).
 */
function mouthCurveY(u) {
  return 0.02 + 0.94 * (Math.sin(u * Math.PI * 0.5) ** 0.74);
}

/**
 * Shared U-shaped jaw profile from port corner (t = -1, -Z) around front snout (t = 0, +X)
 * to starboard corner (t = +1, +Z). Slopes smoothly inward from the overhanging upper lip
 * down to the submerged chin so the baleen curves like a gentle whale jaw, not a vertical fence.
 */
function jawProfile(t) {
  const angle = t * (Math.PI * 0.5);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const xOuter = -0.05 + 3.29 * (cosA ** 0.72);
  const zOuter = 1.40 * Math.sign(sinA) * (Math.abs(sinA) ** 0.80);
  const u = Math.min(1, Math.max(0, (xOuter + 0.05) / (3.24 + 0.05)));
  const lip = mouthCurveY(u);
  const yLipTop = lip + 0.09;
  const yLipBot = lip - 0.10;
  // Curve smoothly inward from upper lip -> mid baleen crease -> submerged throat.
  const xTop = -0.05 + 3.16 * (cosA ** 0.72);
  const zTop = 1.32 * Math.sign(sinA) * (Math.abs(sinA) ** 0.80);
  const xMid = -0.05 + 3.04 * (cosA ** 0.72);
  const zMid = 1.25 * Math.sign(sinA) * (Math.abs(sinA) ** 0.80);
  const xBot = -0.05 + 2.74 * (cosA ** 0.72);
  const zBot = 1.10 * Math.sign(sinA) * (Math.abs(sinA) ** 0.80);
  const yMid = Math.max(-0.10, yLipBot * 0.40);
  const yBot = -0.68;
  return { xOuter, zOuter, yLipTop, yLipBot, xTop, zTop, xMid, zMid, xBot, zBot, yMid, yBot };
}

/**
 * Sleek elongated low-poly whale dorsal body + overhanging dark upper lip (+X forward snout,
 * +Y up, waterline at y = 0). Length ~7.5 u, beam ~2.8 u for a graceful arched silhouette.
 * Every triangle is wound strictly outward (FrontSide).
 */
function buildWhaleBodyGeometry() {
  const b = new Builder();

  // Rear sloping back loft (tail entry x = -4.25 up to mouth corner x = -0.05).
  // Station: [x, halfWidth, yTop, yEdge]
  const rearStations = [
    [-4.25, 0.42, -0.08, -0.66],
    [-3.15, 0.86, 0.60, -0.76],
    [-1.95, 1.18, 1.28, -0.82],
    [-0.85, 1.36, 1.78, -0.84],
    [-0.05, 1.39, 2.02, -0.84],
  ];
  // Front forehead-to-snout dome loft (mouth corner x = -0.05 forward to blunt rounded snout x = 3.22).
  const frontStations = [
    [-0.05, 1.39, 2.02, mouthCurveY(0)],
    [0.95, 1.40, 2.12, mouthCurveY((0.95 + 0.05) / (3.22 + 0.05))],
    [1.95, 1.27, 1.92, mouthCurveY((1.95 + 0.05) / (3.22 + 0.05))],
    [2.78, 0.94, 1.56, mouthCurveY((2.78 + 0.05) / (3.22 + 0.05))],
    [3.22, 0.48, 1.24, mouthCurveY(1)],
  ];

  const radialSteps = 8;
  function ringPoints([x, w, yTop, yEdge]) {
    const pts = [];
    for (let j = 0; j <= radialSteps; j++) {
      const a = (j / radialSteps) * Math.PI; // 0 = starboard (+Z), PI/2 = crown (+Y), PI = port (-Z)
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      const shoulder = 1 + 0.06 * Math.sin(a * 2) * Math.sin(a);
      const z = cosA * w * shoulder;
      const y = yEdge + (yTop - yEdge) * (sinA ** 0.84);
      pts.push([x, y, z]);
    }
    return pts;
  }

  function loftSection(stationList, offset) {
    const rings = stationList.map(ringPoints);
    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i];
      const r1 = rings[i + 1];
      for (let j = 0; j < radialSteps; j++) {
        const midAngle = ((j + 0.5) / radialSteps) * Math.PI;
        const heightBand = Math.sin(midAngle);
        const palette = heightBand > 0.75 ? CROWN_TONES : (heightBand > 0.38 ? FLANK_TONES : LOWER_TONES);
        const color = palette[((i + offset) * 3 + j) % palette.length];
        b.quad(r0[j], r1[j], r1[j + 1], r0[j + 1], color);
      }
    }
    return rings;
  }

  const rearRings = loftSection(rearStations, 0);
  const frontRings = loftSection(frontStations, rearStations.length);

  // Close the mouth-corner vertical step (x = -0.05) on starboard & port.
  const cornerRear = rearRings[rearRings.length - 1];
  const cornerFront = frontRings[0];
  b.tri(cornerRear[0], [-0.05, -0.84, 0], cornerFront[0], LIP_DARK);
  b.tri(cornerFront[radialSteps], [-0.05, -0.84, 0], cornerRear[radialSteps], LIP_DARK);

  // Cap blunt front nose dome above upper lip (outward +X winding).
  const frontRing = frontRings[frontRings.length - 1];
  const noseTip = [3.34, mouthCurveY(1) + 0.08, 0];
  for (let j = 0; j < radialSteps; j++) {
    const color = j >= 2 && j <= 5 ? CROWN_TONES[j % CROWN_TONES.length] : FLANK_TONES[j % FLANK_TONES.length];
    b.tri(frontRing[j], noseTip, frontRing[j + 1], color);
  }

  // Cap submerged rear tail entry (outward -X winding).
  const backRing = rearRings[0];
  const tailCenter = [-4.45, -0.36, 0];
  for (let j = 0; j < radialSteps; j++) {
    b.tri(backRing[j + 1], tailCenter, backRing[j], LOWER_TONES[0]);
  }

  // Tapered bottom keel closure along rear stations (outward -Y winding, zero side overhang).
  for (let i = 0; i < rearRings.length - 1; i++) {
    const r0 = rearRings[i];
    const r1 = rearRings[i + 1];
    b.quad(r0[0], r0[radialSteps], r1[radialSteps], r1[0], LOWER_TONES[1]);
  }

  // Crisp dark navy overhanging upper lip band framing the ivory baleen smile.
  const segments = 10;
  for (let p = 0; p < segments; p++) {
    const a = jawProfile(-1 + (p / segments) * 2);
    const c = jawProfile(-1 + ((p + 1) / segments) * 2);
    b.quad(
      [a.xOuter, a.yLipTop, a.zOuter],
      [c.xOuter, c.yLipTop, c.zOuter],
      [c.xOuter * 0.994, c.yLipBot, c.zOuter * 0.994],
      [a.xOuter * 0.994, a.yLipBot, a.zOuter * 0.994],
      LIP_EDGE,
    );
    b.quad(
      [a.xOuter * 0.994, a.yLipBot, a.zOuter * 0.994],
      [c.xOuter * 0.994, c.yLipBot, c.zOuter * 0.994],
      [c.xTop * 0.97, c.yLipBot - 0.02, c.zTop * 0.97],
      [a.xTop * 0.97, a.yLipBot - 0.02, a.zTop * 0.97],
      LIP_DARK,
    );
  }

  return b.finish();
}

/**
 * Separate luminous warm-ivory curved baleen jaw mesh (10 broad faceted ivory plates
 * separated by delicate warm-taupe hairlines) so the smile stays bright cream even on the
 * sun-shaded south-east side of the whale. Every triangle wound outward (FrontSide).
 */
function buildWhaleBaleenGeometry() {
  const b = new Builder();
  const plates = 9;
  const floorCenter = [1.2, -0.68, 0];

  for (let p = 0; p < plates; p++) {
    const t0 = -1 + (p / plates) * 2;
    const t1 = -1 + ((p + 1) / plates) * 2;
    const a = jawProfile(t0);
    const c = jawProfile(t1);
    const grooveFrac = 0.075; // crisp warm-charcoal plate seam without bulky gaps
    const g = jawProfile(t1 - (t1 - t0) * grooveFrac);

    // Upper ivory baleen row (tucked behind overhanging lip, sloping gently inward)
    b.quad(
      [a.xTop, a.yLipBot + 0.05, a.zTop],
      [g.xTop, g.yLipBot + 0.05, g.zTop],
      [g.xMid, g.yMid, g.zMid],
      [a.xMid, a.yMid, a.zMid],
      p % 2 === 0 ? BALEEN_TOP : BALEEN_MID,
    );
    // Lower ivory baleen row curving smoothly inward beneath the waterline
    b.quad(
      [a.xMid, a.yMid, a.zMid],
      [g.xMid, g.yMid, g.zMid],
      [g.xBot, g.yBot, g.zBot],
      [a.xBot, a.yBot, a.zBot],
      p % 2 === 0 ? BALEEN_MID : BALEEN_LOW,
    );

    // Delicate warm-grey baleen pleat line
    if (p < plates - 1) {
      b.quad(
        [g.xTop * 0.996, g.yLipBot + 0.04, g.zTop * 0.996],
        [c.xTop * 0.996, c.yLipBot + 0.04, c.zTop * 0.996],
        [c.xMid * 0.996, c.yMid, c.zMid * 0.996],
        [g.xMid * 0.996, g.yMid, g.zMid * 0.996],
        BALEEN_GROOVE,
      );
      b.quad(
        [g.xMid * 0.996, g.yMid, g.zMid * 0.996],
        [c.xMid * 0.996, c.yMid, c.zMid * 0.996],
        [c.xBot * 0.996, c.yBot, c.zBot * 0.996],
        [g.xBot * 0.996, g.yBot, g.zBot * 0.996],
        BALEEN_GROOVE,
      );
    }

    // Closed chin underside (outward -Y winding)
    b.tri([a.xBot, a.yBot, a.zBot], [c.xBot, c.yBot, c.zBot], floorCenter, BALEEN_LOW);
  }

  return b.finish();
}

/**
 * Cute glossy black bead eyes (both sides) with a razor-thin subtle white outline rim
 * and a single crisp white specular catchlight dot, placed flush outside the sleek cheek.
 */
function buildWhaleEyesGeometry() {
  const b = new Builder();

  for (const side of [-1, 1]) {
    const nx = 0.03;
    const ny = 0.24;
    const nz = 0.970 * side;
    const ux = 0.9995;
    const uy = 0;
    const uz = -0.031 * side;
    const vx = -0.007;
    const vy = 0.971;
    const vz = -0.240 * side;

    const addDisc = (baseX, baseY, baseZ, lift, uOff, vOff, radius, color, sides = 14) => {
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

    const r = 0.27;
    const bx = 0.52;
    const by = 0.96;
    const bz = side * 1.42;
    // Crisp white crescent outline -> glossy jet-black bead pupil -> bright upper-left catchlight.
    addDisc(bx, by, bz, 0.000, 0, 0, r, '#ffffff', 14);
    addDisc(bx, by, bz, 0.015, 0.014, -0.012, r * 0.86, '#111622', 14);
    addDisc(bx, by, bz, 0.030, -0.055, 0.064, r * 0.23, '#ffffff', 8);
  }

  return b.finish();
}

/**
 * Luminous ice-blue-to-white flared water spout (mother whale): curving cyan jet stem
 * blossoming into a puffy 4-lobe sculpted cloud crown + 3 bright aqua-white droplets.
 */
function buildSpoutGeometry() {
  const b = new Builder();
  b.beam([0, 0, 0], [-0.05, 0.88, 0], 0.12, 0.22, '#7fdcf8', 7);
  b.beam([-0.05, 0.88, 0], [-0.10, 1.78, 0], 0.22, 0.50, '#bceeff', 7);

  b.rock(-0.62, 2.04, 0.06, 0.58, 0.44, 0.48, '#b8efff', 0.3);
  b.rock(0.06, 2.52, -0.02, 0.74, 0.58, 0.58, '#eefcff', 0.8);
  b.rock(0.58, 1.96, -0.06, 0.50, 0.38, 0.44, '#a6e8fd', 1.4);
  b.rock(-0.08, 1.92, 0.18, 0.42, 0.32, 0.38, '#dcf7ff', 0.5);

  b.rock(-1.04, 1.42, 0.18, 0.20, 0.16, 0.18, '#c6f3ff', 0.2);
  b.rock(-0.58, 1.06, 0.34, 0.14, 0.12, 0.13, '#a4e8fc', 0.9);
  b.rock(0.96, 1.62, -0.18, 0.17, 0.14, 0.16, '#daf7ff', 1.7);

  return b.finish();
}

/** Builds delicate thin concentric elliptical waterline rings into one BufferGeometry. */
function buildConcentricRingGeometry(radiiPairs, segments = 36) {
  const positions = [];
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

export function buildWhaleFamily({ reducedMotion = false, time } = {}) {
  const group = new Group();
  group.name = 'whale-family';
  const waveTime = time ?? { value: 0 };

  const bodyGeometry = buildWhaleBodyGeometry();
  const baleenGeometry = buildWhaleBaleenGeometry();
  const eyeGeometry = buildWhaleEyesGeometry();
  const spoutGeometry = buildSpoutGeometry();

  const bodyMaterial = new MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.74,
    metalness: 0.02,
    emissive: '#35486e',
    emissiveIntensity: 0.15,
    side: FrontSide,
  });
  const baleenMaterial = new MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0,
    emissive: '#e8d8be',
    emissiveIntensity: 0.28,
    side: FrontSide,
  });
  const eyeMaterial = new MeshBasicMaterial({
    vertexColors: true,
    side: FrontSide,
  });
  const spoutMaterial = new MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.35,
    emissive: '#78d8f7',
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  // Exactly 6 meshes / 6 draw calls total (within <= 6 plan budget):
  // 1. whale-bodies, 2. whale-baleen, 3. whale-eyes, 4. whale-spout,
  // 5. whale-pod-rings, 6. whale-dive-rings.
  const bodiesMesh = new InstancedMesh(bodyGeometry, bodyMaterial, WHALE_POD.length);
  bodiesMesh.name = 'whale-bodies';
  bodiesMesh.castShadow = false;
  bodiesMesh.receiveShadow = true;
  bodiesMesh.renderOrder = 0;
  bodiesMesh.frustumCulled = false;
  bodiesMesh.instanceMatrix.setUsage(DynamicDrawUsage);

  const baleenMesh = new InstancedMesh(baleenGeometry, baleenMaterial, WHALE_POD.length);
  baleenMesh.name = 'whale-baleen';
  baleenMesh.castShadow = false;
  baleenMesh.receiveShadow = false;
  baleenMesh.renderOrder = 0;
  baleenMesh.frustumCulled = false;
  baleenMesh.instanceMatrix.setUsage(DynamicDrawUsage);

  const eyesMesh = new InstancedMesh(eyeGeometry, eyeMaterial, WHALE_POD.length);
  eyesMesh.name = 'whale-eyes';
  eyesMesh.renderOrder = 0;
  eyesMesh.frustumCulled = false;
  eyesMesh.instanceMatrix.setUsage(DynamicDrawUsage);

  const spoutMesh = new Mesh(spoutGeometry, spoutMaterial);
  spoutMesh.name = 'whale-spout';
  spoutMesh.renderOrder = 2;

  const anchors = WHALE_POD.map((desc) => {
    const anchor = new Group();
    anchor.name = `whale-${desc.id}`;
    anchor.position.set(desc.x, 0, desc.z);
    if (desc.id === 'mother') {
      spoutMesh.position.set(-0.35, 1.70, 0);
      anchor.add(spoutMesh);
    }
    group.add(anchor);
    return anchor;
  });
  group.add(bodiesMesh, baleenMesh, eyesMesh);

  const ringsGroup = new Group();
  ringsGroup.name = 'whale-rings';
  group.add(ringsGroup);

  // Smooth continuous pale-aqua concentric rings hugging the elongated body waterline.
  const podRingGeom = buildConcentricRingGeometry([
    [3.92, 4.06, 1.74, 1.87],
    [4.56, 4.68, 2.26, 2.38],
  ], 40);
  const podRingOpacities = new InstancedBufferAttribute(new Float32Array(WHALE_POD.length), 1);
  podRingOpacities.setUsage(DynamicDrawUsage);
  podRingGeom.setAttribute('aOpacity', podRingOpacities);

  const diveRingGeom = buildConcentricRingGeometry([[0.95, 1.0, 0.78, 0.82]], 36);
  const diveRingOpacities = new InstancedBufferAttribute(new Float32Array(2), 1);
  diveRingOpacities.setUsage(DynamicDrawUsage);
  diveRingGeom.setAttribute('aOpacity', diveRingOpacities);

  const ringMaterial = new MeshBasicMaterial({
    color: '#bceeff',
    transparent: true,
    opacity: 1,
    depthWrite: false,
    side: DoubleSide,
  });
  rideWavesInstanced(ringMaterial, waveTime, 0.05);

  const podRingsMesh = new InstancedMesh(podRingGeom, ringMaterial, WHALE_POD.length);
  podRingsMesh.name = 'whale-pod-rings';
  podRingsMesh.renderOrder = 2;
  podRingsMesh.frustumCulled = false;
  podRingsMesh.instanceMatrix.setUsage(DynamicDrawUsage);

  const diveRingsMesh = new InstancedMesh(diveRingGeom, ringMaterial, 2);
  diveRingsMesh.name = 'whale-dive-rings';
  diveRingsMesh.renderOrder = 2;
  diveRingsMesh.frustumCulled = false;
  diveRingsMesh.instanceMatrix.setUsage(DynamicDrawUsage);
  ringsGroup.add(podRingsMesh, diveRingsMesh);

  const pod = createWhaleFamily();
  const transform = new Object3D();
  let lastResult = stepWhaleFamily(pod, { boat: null, dt: 0, reducedMotion });

  function apply(result) {
    for (let i = 0; i < WHALE_POD.length; i++) {
      const m = result.members[i];
      const isCalf = m.id !== 'mother';
      const restLift = isCalf ? 0.06 : -0.04;
      const restTilt = isCalf ? 0.09 : 0.03;

      const anchor = anchors[i];
      anchor.position.set(m.x, m.yOffset + restLift, m.z);
      anchor.rotation.set(0, -m.heading, m.pitch + restTilt);
      anchor.scale.setScalar(m.scale);
      anchor.updateMatrix();

      bodiesMesh.setMatrixAt(i, anchor.matrix);
      baleenMesh.setMatrixAt(i, anchor.matrix);
      eyesMesh.setMatrixAt(i, anchor.matrix);

      // Center waterline ring around the emerged body footprint (slightly aft of origin).
      const ringOffX = -0.35 * m.scale;
      transform.position.set(
        m.x + Math.cos(m.heading) * ringOffX,
        0,
        m.z + Math.sin(m.heading) * ringOffX,
      );
      transform.rotation.set(0, -m.heading, 0);
      transform.scale.setScalar(m.ringOpacity > 0.01 ? m.scale * m.ringScale : 0);
      transform.updateMatrix();
      podRingsMesh.setMatrixAt(i, transform.matrix);
      podRingOpacities.setX(i, m.ringOpacity);

      if (m.id === 'mother') {
        const showSpout = m.spoutScale > 0.02 && m.spoutOpacity > 0.02;
        spoutMesh.visible = showSpout;
        if (showSpout) {
          spoutMesh.scale.set(0.85 + 0.15 * m.spoutScale, m.spoutScale, 0.85 + 0.15 * m.spoutScale);
          spoutMaterial.opacity = m.spoutOpacity;
        }
      }
    }
    bodiesMesh.instanceMatrix.needsUpdate = true;
    baleenMesh.instanceMatrix.needsUpdate = true;
    eyesMesh.instanceMatrix.needsUpdate = true;
    podRingsMesh.instanceMatrix.needsUpdate = true;
    podRingOpacities.needsUpdate = true;

    let anyDiveRing = false;
    for (let i = 0; i < 2; i++) {
      const r = result.diveRipples[i];
      if (r.active) {
        anyDiveRing = true;
        transform.position.set(r.x, 0, r.z);
        transform.rotation.set(0, 0, 0);
        transform.scale.setScalar(r.radius);
        transform.updateMatrix();
        diveRingsMesh.setMatrixAt(i, transform.matrix);
        diveRingOpacities.setX(i, r.opacity);
      } else {
        transform.position.set(r.x, -10, r.z);
        transform.scale.setScalar(0);
        transform.updateMatrix();
        diveRingsMesh.setMatrixAt(i, transform.matrix);
        diveRingOpacities.setX(i, 0);
      }
    }
    diveRingsMesh.visible = anyDiveRing;
    diveRingsMesh.instanceMatrix.needsUpdate = true;
    diveRingOpacities.needsUpdate = true;
  }

  apply(lastResult);

  return {
    group,
    update(clock, boat = null, dt = 0) {
      lastResult = stepWhaleFamily(pod, { boat, dt, reducedMotion });
      apply(lastResult);
    },
    snapshot() {
      const mother = lastResult.members[0];
      return {
        state: lastResult.state,
        armed: lastResult.armed,
        dives: lastResult.dives,
        motherY: Number(mother.yOffset.toFixed(3)),
        spoutScale: Number(mother.spoutScale.toFixed(3)),
      };
    },
    dispose() {
      for (const geom of [bodyGeometry, baleenGeometry, eyeGeometry, spoutGeometry, podRingGeom, diveRingGeom]) {
        geom.dispose();
      }
      for (const mat of [bodyMaterial, baleenMaterial, eyeMaterial, spoutMaterial, ringMaterial]) {
        mat.dispose();
      }
      bodiesMesh.dispose();
      baleenMesh.dispose();
      eyesMesh.dispose();
      podRingsMesh.dispose();
      diveRingsMesh.dispose();
    },
  };
}
