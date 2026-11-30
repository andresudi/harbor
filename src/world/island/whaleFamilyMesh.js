import {
  BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FrontSide, Group,
  InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
} from 'three';
import { WHALE_POD, createWhaleFamily, stepWhaleFamily } from '../../game/whaleFamily.js';
import { Builder } from './primitives.js';
import { waveShader } from './water.js';

// Palette sampled directly from the target artwork (docs/concepts/offshore-master-target.jpg).
const CROWN_TONES = ['#96a8ce', '#889bc2', '#7e91b9', '#90a2c8'];
const FLANK_TONES = ['#7487ae', '#6b7ea5', '#7b8eb5', '#65779d'];
const LOWER_TONES = ['#5b6d91', '#526386', '#627498', '#4d5e80'];
const LIP_DARK = '#243042';
const LIP_EDGE = '#324258';
const BALEEN_TOP = '#fff8ea';
const BALEEN_MID = '#f7ebd4';
const BALEEN_LOW = '#ebd8ba';
const BALEEN_GROOVE = '#413a3d';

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
 * Arched mouth seam height yMouth(u) along the lower-front jaw for u in [0, 1]
 * (u = 0 at back mouth corner x = 0.25 under the eye, u = 1 at front snout x = 3.16).
 */
function mouthCurveY(u) {
  return 0.12 + 1.18 * Math.sin(u * Math.PI * 0.52) ** 0.82;
}

/**
 * Watertight low-poly whale body (+X forward snout, +Y up, waterline at y = 0).
 * Every triangle is wound outward (FrontSide, zero DoubleSide masking):
 * faceted periwinkle-slate dome, crisp overhanging dark upper lip, recessed warm cream
 * pleated baleen jaw with carved vertical grooves, and tapered keel closure.
 */
function buildWhaleBodyGeometry() {
  const b = new Builder();

  // 1. Rear body loft (tail stock x = -3.45 forward to mouth corner x = 0.25).
  // Each station: [x, halfWidth, yTop, yBase]
  const rearStations = [
    [-3.45, 0.52, -0.05, -0.72],
    [-2.45, 1.12, 0.72, -0.82],
    [-1.30, 1.54, 1.44, -0.86],
    [-0.05, 1.80, 1.94, -0.86],
    [0.25, 1.80, 1.99, -0.84],
  ];
  // Front dome stations (mouth corner x = 0.25 forward to blunt snout tip x = 3.16).
  // Lower rim tracks mouthCurveY(u) cleanly so the rear cheek never slices across baleen plates.
  const frontStations = [
    [0.25, 1.80, 1.99, mouthCurveY(0)],
    [1.15, 1.80, 2.04, mouthCurveY((1.15 - 0.25) / (3.16 - 0.25))],
    [2.15, 1.56, 1.82, mouthCurveY((2.15 - 0.25) / (3.16 - 0.25))],
    [2.85, 1.08, 1.62, mouthCurveY((2.85 - 0.25) / (3.16 - 0.25))],
    [3.16, 0.52, 1.46, mouthCurveY(1)],
  ];

  const radialSteps = 8;
  function ringPoints([x, w, yTop, yEdge]) {
    const pts = [];
    for (let j = 0; j <= radialSteps; j++) {
      const a = (j / radialSteps) * Math.PI; // 0 = starboard (+Z), PI/2 = crown (+Y), PI = port (-Z)
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      const shoulder = 1 + 0.08 * Math.sin(a * 2) * Math.sin(a);
      const z = cosA * w * shoulder;
      const y = yEdge + (yTop - yEdge) * (sinA ** 0.88);
      pts.push([x, y, z]);
    }
    return pts;
  }

  function loftSection(stationList, indexOffset) {
    const rings = stationList.map(ringPoints);
    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i];
      const r1 = rings[i + 1];
      for (let j = 0; j < radialSteps; j++) {
        const midAngle = ((j + 0.5) / radialSteps) * Math.PI;
        const heightBand = Math.sin(midAngle);
        const palette = heightBand > 0.78 ? CROWN_TONES : (heightBand > 0.42 ? FLANK_TONES : LOWER_TONES);
        const color = palette[((i + indexOffset) * 3 + j) % palette.length];
        b.quad(r0[j], r1[j], r1[j + 1], r0[j + 1], color);
      }
    }
    return rings;
  }

  const rearRings = loftSection(rearStations, 0);
  const frontRings = loftSection(frontStations, rearStations.length);

  // Close the rear mouth-corner vertical step (x = 0.25, from yBase -0.84 up to mouthCurveY(0)) on both sides.
  const cornerRear = rearRings[rearRings.length - 1];
  const cornerFront = frontRings[0];
  // Starboard (+Z, j = 0): outward normal +X
  b.tri(cornerRear[0], [0.25, -0.84, 0], cornerFront[0], LIP_DARK);
  // Port (-Z, j = radialSteps): outward normal +X
  b.tri(cornerFront[radialSteps], [0.25, -0.84, 0], cornerRear[radialSteps], LIP_DARK);

  // Cap blunt front nose dome cleanly above the upper lip (outward +X winding).
  const frontRing = frontRings[frontRings.length - 1];
  const noseTip = [3.28, frontStations[frontStations.length - 1][3] + 0.04, 0];
  for (let j = 0; j < radialSteps; j++) {
    const color = j >= 2 && j <= 5 ? CROWN_TONES[j % CROWN_TONES.length] : FLANK_TONES[j % FLANK_TONES.length];
    b.tri(frontRing[j], noseTip, frontRing[j + 1], color);
  }

  // Cap submerged rear tail stock cleanly (outward -X winding).
  const backRing = rearRings[0];
  const tailCenter = [-3.65, -0.38, 0];
  for (let j = 0; j < radialSteps; j++) {
    b.tri(backRing[j + 1], tailCenter, backRing[j], LOWER_TONES[0]);
  }

  // Tapered bottom keel closure along the rear stations (outward -Y winding, zero side overhang).
  for (let i = 0; i < rearRings.length - 1; i++) {
    const r0 = rearRings[i];
    const r1 = rearRings[i + 1];
    b.quad(r0[0], r0[radialSteps], r1[radialSteps], r1[0], LOWER_TONES[1]);
  }

  // 2. Crisp dark overhanging upper lip band & recessed warm cream pleated baleen jaw.
  // Sweep along a continuous U-shaped arch from port corner (t = -1, -Z) around snout front (t = 0, +X) to starboard (t = +1, +Z).
  // All quads use outward winding (aTop -> cTop -> cBot -> aBot) for FrontSide shading and accurate shadow bias.
  const plates = 12;
  const jawProfile = (t) => {
    const angle = t * (Math.PI * 0.5);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const xOuter = 0.25 + 2.95 * (cosA ** 0.78);
    const zOuter = 1.81 * Math.sign(sinA) * (Math.abs(sinA) ** 0.82);
    const u = Math.min(1, Math.max(0, (xOuter - 0.25) / (3.16 - 0.25)));
    const yLipTop = mouthCurveY(u) + 0.10; // tucks cleanly behind upper dome rim
    const yLipBot = mouthCurveY(u) - 0.11;
    const xInner = 0.25 + 2.82 * (cosA ** 0.78);
    const zInner = 1.69 * Math.sign(sinA) * (Math.abs(sinA) ** 0.82);
    const yMid = Math.max(-0.04, yLipBot * 0.44);
    const yBot = -0.66;
    return { xOuter, zOuter, yLipTop, yLipBot, xInner, zInner, yMid, yBot };
  };

  const jawFloorCenter = [1.35, -0.66, 0];

  for (let p = 0; p < plates; p++) {
    const t0 = -1 + (p / plates) * 2;
    const t1 = -1 + ((p + 1) / plates) * 2;
    const a = jawProfile(t0);
    const c = jawProfile(t1);

    // Overhanging dark upper lip front face (outward winding).
    b.quad(
      [a.xOuter, a.yLipTop, a.zOuter],
      [c.xOuter, c.yLipTop, c.zOuter],
      [c.xOuter * 0.994, c.yLipBot, c.zOuter * 0.994],
      [a.xOuter * 0.994, a.yLipBot, a.zOuter * 0.994],
      LIP_EDGE,
    );
    // Overhanging upper lip underside shadow ledge (outward -Y winding).
    b.quad(
      [a.xOuter * 0.994, a.yLipBot, a.zOuter * 0.994],
      [c.xOuter * 0.994, c.yLipBot, c.zOuter * 0.994],
      [c.xInner * 0.96, c.yLipBot - 0.02, c.zInner * 0.96],
      [a.xInner * 0.96, a.yLipBot - 0.02, a.zInner * 0.96],
      LIP_DARK,
    );

    // Split each baleen plate into warm cream plate body + narrow crisp dark vertical groove.
    const grooveFrac = 0.13;
    const tPlateEnd = t1 - (t1 - t0) * grooveFrac;
    const g = jawProfile(tPlateEnd);
    const bulge = 1.022;

    // Upper cream baleen row (tucked behind overhanging lip, outward winding).
    b.quad(
      [a.xInner, a.yLipBot + 0.04, a.zInner],
      [g.xInner, g.yLipBot + 0.04, g.zInner],
      [g.xInner * bulge, g.yMid, g.zInner * bulge],
      [a.xInner * bulge, a.yMid, a.zInner * bulge],
      p % 2 === 0 ? BALEEN_TOP : BALEEN_MID,
    );
    // Lower cream baleen row curving smoothly into the water (outward winding).
    b.quad(
      [a.xInner * bulge, a.yMid, a.zInner * bulge],
      [g.xInner * bulge, g.yMid, g.zInner * bulge],
      [g.xInner * 0.96, g.yBot, g.zInner * 0.96],
      [a.xInner * 0.96, a.yBot, a.zInner * 0.96],
      p % 2 === 0 ? BALEEN_MID : BALEEN_LOW,
    );

    // Crisp dark vertical baleen groove separating adjacent cream plates (outward winding).
    if (p < plates - 1) {
      b.quad(
        [g.xInner * 0.99, g.yLipBot + 0.03, g.zInner * 0.99],
        [c.xInner * 0.99, c.yLipBot + 0.03, c.zInner * 0.99],
        [c.xInner * 1.008, c.yMid, c.zInner * 1.008],
        [g.xInner * 1.008, g.yMid, g.zInner * 1.008],
        BALEEN_GROOVE,
      );
      b.quad(
        [g.xInner * 1.008, g.yMid, g.zInner * 1.008],
        [c.xInner * 1.008, c.yMid, c.zInner * 1.008],
        [c.xInner * 0.955, c.yBot, c.zInner * 0.955],
        [g.xInner * 0.955, g.yBot, g.zInner * 0.955],
        BALEEN_GROOVE,
      );
    }

    // Bottom jaw floor fan closing beneath the baleen plates (outward -Y winding).
    b.tri(
      [a.xInner * 0.96, a.yBot, a.zInner * 0.96],
      [c.xInner * 0.96, c.yBot, c.zInner * 0.96],
      jawFloorCenter,
      LOWER_TONES[1],
    );
  }

  return b.finish();
}

/**
 * Unlit high-contrast storybook eyes (both sides): crisp white circular outline ring,
 * glossy jet-black pupil, and two white specular catchlights strictly offset along the
 * cheek outward normal so zero vertices clip into the hull or sit behind the pupil.
 */
function buildWhaleEyesGeometry() {
  const b = new Builder();

  for (const side of [-1, 1]) {
    // Cheek surface outward normal at (x = 0.62, y = 0.88) where halfWidth = 1.80 is flat in X.
    const nx = 0.03;
    const ny = 0.20;
    const nz = 0.979 * side;
    const ux = 0.999;
    const uy = 0;
    const uz = -0.031 * side;
    const vx = 0;
    const vy = 0.980;
    const vz = -0.200 * side;

    const addDisc = (baseX, baseY, baseZ, lift, uOff, vOff, radius, color, sides = 12) => {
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

    const r = 0.29;
    const bx = 0.62;
    const by = 0.88;
    const bz = side * 1.85;
    addDisc(bx, by, bz, 0.000, 0, 0, r, '#ffffff', 12);
    addDisc(bx, by, bz, 0.016, 0, 0, r * 0.78, '#131922', 12);
    addDisc(bx, by, bz, 0.032, 0.062, 0.072, r * 0.26, '#ffffff', 8);
    addDisc(bx, by, bz, 0.032, -0.048, -0.056, r * 0.11, '#dceaf8', 6);
  }

  return b.finish();
}

/**
 * Sculpted faceted water spout (mother whale): curved translucent aqua-white jet stem,
 * chunky 3-lobe faceted low-poly cloud crown, and 3 floating splash droplet beads.
 */
function buildSpoutGeometry() {
  const b = new Builder();
  b.beam([0, 0, 0], [-0.05, 0.92, 0], 0.13, 0.20, '#c8f4fc', 7);
  b.beam([-0.05, 0.92, 0], [-0.10, 1.82, 0], 0.20, 0.44, '#e6fbff', 7);

  b.rock(-0.62, 2.12, 0.08, 0.60, 0.44, 0.50, '#dcf7fe', 0.3);
  b.rock(0.08, 2.58, -0.02, 0.74, 0.60, 0.60, '#f7feff', 0.8);
  b.rock(0.60, 2.02, -0.08, 0.52, 0.40, 0.48, '#cff3fc', 1.4);
  b.rock(-0.08, 1.98, 0.20, 0.44, 0.34, 0.40, '#eefcff', 0.5);

  b.rock(-1.02, 1.48, 0.22, 0.20, 0.17, 0.18, '#e6faff', 0.2);
  b.rock(-0.56, 1.14, 0.38, 0.14, 0.12, 0.13, '#d2f5fd', 0.9);
  b.rock(0.98, 1.66, -0.20, 0.17, 0.15, 0.16, '#eefcff', 1.7);

  return b.finish();
}

/** Builds 1 or 2 concentric thin flat waterline ripple rings into a single BufferGeometry. */
function buildConcentricRingGeometry(radiiPairs, segments = 32) {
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
  const eyeGeometry = buildWhaleEyesGeometry();
  const spoutGeometry = buildSpoutGeometry();

  const bodyMaterial = new MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.02,
    side: FrontSide,
  });
  const eyeMaterial = new MeshBasicMaterial({
    vertexColors: true,
    side: FrontSide,
  });
  const spoutMaterial = new MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.42,
    emissive: '#9be4f8',
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  // 5 meshes / 5 draw calls total (within <= 6 plan budget):
  // 1. Instanced whale bodies, 2. Instanced whale eyes, 3. Mother spout,
  // 4. Instanced pod waterline rings, 5. Instanced dive ripple rings.
  const bodiesMesh = new InstancedMesh(bodyGeometry, bodyMaterial, WHALE_POD.length);
  bodiesMesh.name = 'whale-bodies';
  bodiesMesh.castShadow = true;
  bodiesMesh.receiveShadow = true;
  bodiesMesh.renderOrder = 0;
  bodiesMesh.frustumCulled = false;
  bodiesMesh.instanceMatrix.setUsage(DynamicDrawUsage);

  const eyesMesh = new InstancedMesh(eyeGeometry, eyeMaterial, WHALE_POD.length);
  eyesMesh.name = 'whale-eyes';
  eyesMesh.renderOrder = 0;
  eyesMesh.frustumCulled = false;
  eyesMesh.instanceMatrix.setUsage(DynamicDrawUsage);

  const spoutMesh = new Mesh(spoutGeometry, spoutMaterial);
  spoutMesh.name = 'whale-spout';
  spoutMesh.renderOrder = 2;

  // Lightweight anchor groups for named scene inspection (mother, calf-back, calf-front).
  const anchors = WHALE_POD.map((desc) => {
    const anchor = new Group();
    anchor.name = `whale-${desc.id}`;
    anchor.position.set(desc.x, 0, desc.z);
    if (desc.id === 'mother') {
      spoutMesh.position.set(-0.08, 1.90, 0);
      anchor.add(spoutMesh);
    }
    group.add(anchor);
    return anchor;
  });
  group.add(bodiesMesh, eyesMesh);

  const ringsGroup = new Group();
  ringsGroup.name = 'whale-rings';
  group.add(ringsGroup);

  const podRingGeom = buildConcentricRingGeometry([
    [3.85, 4.04, 2.35, 2.52],
    [4.60, 4.76, 2.95, 3.09],
  ], 34);
  const podRingOpacities = new InstancedBufferAttribute(new Float32Array(WHALE_POD.length), 1);
  podRingOpacities.setUsage(DynamicDrawUsage);
  podRingGeom.setAttribute('aOpacity', podRingOpacities);

  const diveRingGeom = buildConcentricRingGeometry([[0.93, 1.0, 0.76, 0.82]], 34);
  const diveRingOpacities = new InstancedBufferAttribute(new Float32Array(2), 1);
  diveRingOpacities.setUsage(DynamicDrawUsage);
  diveRingGeom.setAttribute('aOpacity', diveRingOpacities);

  const ringMaterial = new MeshBasicMaterial({
    color: '#d8f6ff',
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
      const restLift = isCalf ? 0.14 : 0.04;
      const restTilt = isCalf ? 0.14 : 0.05;

      const anchor = anchors[i];
      anchor.position.set(m.x, m.yOffset + restLift, m.z);
      anchor.rotation.set(0, -m.heading, m.pitch + restTilt);
      anchor.scale.setScalar(m.scale);
      anchor.updateMatrix();

      bodiesMesh.setMatrixAt(i, anchor.matrix);
      eyesMesh.setMatrixAt(i, anchor.matrix);

      transform.position.set(m.x, 0, m.z);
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
      for (const geom of [bodyGeometry, eyeGeometry, spoutGeometry, podRingGeom, diveRingGeom]) {
        geom.dispose();
      }
      for (const mat of [bodyMaterial, eyeMaterial, spoutMaterial, ringMaterial]) {
        mat.dispose();
      }
      bodiesMesh.dispose();
      eyesMesh.dispose();
      podRingsMesh.dispose();
      diveRingsMesh.dispose();
    },
  };
}
