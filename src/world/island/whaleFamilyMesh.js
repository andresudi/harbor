import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial,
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

/** Attaches wave height displacement so waterline rings hug the animated sea without z-fighting. */
function rideWaves(material, time, lift = 0.05) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${waveShader}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.y += waveHeight((modelMatrix * vec4(transformed, 1.0)).xz) + ${lift.toFixed(3)};`);
  };
}

/**
 * Arched mouth seam height yMouth(t) along the lower-front jaw for u in [0, 1]
 * (u = 0 at back mouth corner under the eye, u = 1 at the front center of the snout).
 */
function mouthCurveY(u) {
  return 0.12 + 1.18 * Math.sin(u * Math.PI * 0.52) ** 0.82;
}

/**
 * Sculpted low-poly whale body (+X forward snout, +Y up, waterline at y = 0).
 * Combines a faceted periwinkle-slate arched dome, crisp overhanging dark upper lip,
 * and a recessed warm cream pleated baleen jaw carved with geometric vertical grooves.
 */
function buildWhaleBodyGeometry() {
  const b = new Builder();

  // 1. Rear-to-crown dorsal loft (x from tail stock -3.45 forward to snout dome +3.18).
  // Each station: [x, halfWidth, yTop, yBase, crownToneShift]
  const stations = [
    [-3.45, 0.52, -0.05, -0.72],
    [-2.45, 1.12, 0.72, -0.82],
    [-1.30, 1.54, 1.44, -0.86],
    [-0.05, 1.80, 1.94, -0.86],
    [1.15, 1.80, 2.04, -0.80],
    [2.15, 1.56, 1.82, -0.68],
    [2.85, 1.08, 1.48, -0.54],
    [3.16, 0.48, 1.18, -0.45],
  ];

  // Radial profile angles across the upper dome from starboard waterline (+Z) over crown (+Y) to port (-Z).
  // Front stations (x >= 0.2) stop at the arched overhanging upper lip so the cream baleen jaw sits cleanly below.
  const radialSteps = 8;
  const rings = stations.map(([x, w, yTop, yBase]) => {
    const inMouthZone = x >= 0.2;
    const uMouth = inMouthZone ? Math.min(1, Math.max(0, (x - 0.2) / (3.16 - 0.2))) : 0;
    const lipY = inMouthZone ? mouthCurveY(uMouth) : yBase;
    const pts = [];
    for (let j = 0; j <= radialSteps; j++) {
      const a = (j / radialSteps) * Math.PI; // 0 = starboard (+Z), PI/2 = top (+Y), PI = port (-Z)
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      // Slight faceted shoulder bulge for chunky storybook silhouette.
      const shoulder = 1 + 0.08 * Math.sin(a * 2) * Math.sin(a);
      const z = cosA * w * shoulder;
      // Blend smoothly from lipY at edges (a=0, PI) up to yTop at the crown (a=PI/2).
      const y = lipY + (yTop - lipY) * (sinA ** 0.88);
      pts.push([x, y, z]);
    }
    return { x, w, lipY, inMouthZone, pts };
  });

  // Loft dorsal & cheek facets with deliberate per-facet slate-blue tonal variation.
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i].pts;
    const r1 = rings[i + 1].pts;
    for (let j = 0; j < radialSteps; j++) {
      const midAngle = ((j + 0.5) / radialSteps) * Math.PI;
      const heightBand = Math.sin(midAngle);
      const palette = heightBand > 0.78 ? CROWN_TONES : (heightBand > 0.42 ? FLANK_TONES : LOWER_TONES);
      const color = palette[(i * 3 + j) % palette.length];
      b.quad(r0[j], r1[j], r1[j + 1], r0[j + 1], color);
    }
  }

  // Cap the blunt front nose dome cleanly above the upper lip.
  const frontRing = rings[rings.length - 1];
  const noseTip = [3.28, frontRing.lipY + 0.04, 0];
  for (let j = 0; j < radialSteps; j++) {
    const color = j >= 2 && j <= 5 ? CROWN_TONES[j % CROWN_TONES.length] : FLANK_TONES[j % FLANK_TONES.length];
    b.tri(frontRing.pts[j], noseTip, frontRing.pts[j + 1], color);
  }

  // Cap the submerged rear tail stock so no open hole appears during a dive.
  const backRing = rings[0];
  const tailCenter = [-3.65, -0.35, 0];
  for (let j = 0; j < radialSteps; j++) {
    b.tri(backRing.pts[j + 1], tailCenter, backRing.pts[j], LOWER_TONES[0]);
  }

  // 2. Crisp dark overhanging upper lip band & recessed warm cream pleated baleen jaw.
  // Sweep along a continuous U-shaped arch from port corner (t = -1, -Z) around snout front (t = 0, +X) to starboard (t = +1, +Z).
  const plates = 12;
  const jawProfile = (t) => {
    const angle = t * (Math.PI * 0.5);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const xOuter = 0.25 + 2.96 * (cosA ** 0.78);
    const zOuter = 1.81 * Math.sign(sinA) * (Math.abs(sinA) ** 0.82);
    // Compute u directly from xOuter so the overhanging lip matches the upper dome's exact lipY curve with zero gap.
    const u = Math.min(1, Math.max(0, (xOuter - 0.2) / (3.16 - 0.2)));
    const yLipTop = mouthCurveY(u) + 0.14; // tucks cleanly behind the upper dome rim (watertight)
    const yLipBot = mouthCurveY(u) - 0.10;
    const xInner = 0.25 + 2.83 * (cosA ** 0.78);
    const zInner = 1.69 * Math.sign(sinA) * (Math.abs(sinA) ** 0.82);
    const yMid = Math.max(-0.04, yLipBot * 0.44);
    const yBot = -0.62;
    return { xOuter, zOuter, yLipTop, yLipBot, xInner, zInner, yMid, yBot };
  };

  for (let p = 0; p < plates; p++) {
    const t0 = -1 + (p / plates) * 2;
    const t1 = -1 + ((p + 1) / plates) * 2;
    const a = jawProfile(t0);
    const c = jawProfile(t1);

    // Dark overhanging upper lip band (outward winding: aTop -> aBot -> cBot -> cTop).
    b.quad(
      [a.xOuter, a.yLipTop, a.zOuter],
      [a.xOuter * 0.994, a.yLipBot, a.zOuter * 0.994],
      [c.xOuter * 0.994, c.yLipBot, c.zOuter * 0.994],
      [c.xOuter, c.yLipTop, c.zOuter],
      LIP_EDGE,
    );
    b.quad(
      [a.xOuter * 0.994, a.yLipBot, a.zOuter * 0.994],
      [a.xInner * 0.96, a.yLipBot - 0.02, a.zInner * 0.96],
      [c.xInner * 0.96, c.yLipBot - 0.02, c.zInner * 0.96],
      [c.xOuter * 0.994, c.yLipBot, c.zOuter * 0.994],
      LIP_DARK,
    );

    // Solid dark inner backing behind every plate & groove so zero blue ocean can ever peek through.
    b.quad(
      [a.xInner * 0.95, a.yLipTop - 0.04, a.zInner * 0.95],
      [a.xInner * 0.93, a.yBot, a.zInner * 0.93],
      [c.xInner * 0.93, c.yBot, c.zInner * 0.93],
      [c.xInner * 0.95, c.yLipTop - 0.04, c.zInner * 0.95],
      LIP_DARK,
    );

    // Split each baleen plate into warm cream plate body + narrow crisp dark vertical groove.
    const grooveFrac = 0.13;
    const tPlateEnd = t1 - (t1 - t0) * grooveFrac;
    const g = jawProfile(tPlateEnd);
    const bulge = 1.022;

    // Upper cream baleen row (tucked +0.06 up behind dark overhanging lip for airtight seal)
    b.quad(
      [a.xInner, a.yLipBot + 0.04, a.zInner],
      [a.xInner * bulge, a.yMid, a.zInner * bulge],
      [g.xInner * bulge, g.yMid, g.zInner * bulge],
      [g.xInner, g.yLipBot + 0.04, g.zInner],
      p % 2 === 0 ? BALEEN_TOP : BALEEN_MID,
    );
    // Lower cream baleen row curving smoothly into the water
    b.quad(
      [a.xInner * bulge, a.yMid, a.zInner * bulge],
      [a.xInner * 0.96, a.yBot, a.zInner * 0.96],
      [g.xInner * 0.96, g.yBot, g.zInner * 0.96],
      [g.xInner * bulge, g.yMid, g.zInner * bulge],
      p % 2 === 0 ? BALEEN_MID : BALEEN_LOW,
    );

    // Crisp dark vertical baleen groove separating adjacent cream plates.
    if (p < plates - 1) {
      b.quad(
        [g.xInner * 0.99, g.yLipBot + 0.03, g.zInner * 0.99],
        [g.xInner * 1.008, g.yMid, g.zInner * 1.008],
        [c.xInner * 1.008, c.yMid, c.zInner * 1.008],
        [c.xInner * 0.99, c.yLipBot + 0.03, c.zInner * 0.99],
        BALEEN_GROOVE,
      );
      b.quad(
        [g.xInner * 1.008, g.yMid, g.zInner * 1.008],
        [g.xInner * 0.955, g.yBot, g.zInner * 0.955],
        [c.xInner * 0.955, c.yBot, c.zInner * 0.955],
        [c.xInner * 1.008, c.yMid, c.zInner * 1.008],
        BALEEN_GROOVE,
      );
    }
  }

  // Close the submerged belly floor underneath so diving pitch reveals a solid underside.
  b.box(-0.2, -0.74, 0, 5.4, 0.24, 2.6, LOWER_TONES[1]);

  return b.finish();
}

/**
 * Unlit high-contrast storybook eyes (both sides): crisp white circular outline ring,
 * glossy jet-black pupil, and bright white upper-front specular catchlight dot.
 */
function buildWhaleEyesGeometry(eyeScale = 1) {
  const b = new Builder();

  function addDisc(cx, cy, cz, normalZ, radius, color, sides = 12) {
    // Tilt eye slightly forward (+X) and upward (+Y) to lie flush along the curved cheek.
    const ux = 0.96;
    const uz = -0.28 * normalZ;
    const vx = 0.04;
    const vy = 0.98;
    const vz = -0.18 * normalZ;
    const ring = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const ca = Math.cos(a) * radius;
      const sa = Math.sin(a) * radius;
      ring.push([
        cx + ca * ux + sa * vx,
        cy + sa * vy,
        cz + ca * uz + sa * vz,
      ]);
    }
    const center = [cx, cy, cz];
    for (let i = 0; i < sides; i++) {
      const p1 = ring[i];
      const p2 = ring[(i + 1) % sides];
      if (normalZ > 0) b.tri(center, p1, p2, color);
      else b.tri(center, p2, p1, color);
    }
  }

  for (const side of [-1, 1]) {
    const r = 0.27 * eyeScale;
    const x = 0.62;
    const y = 0.88;
    const z = side * 1.78;
    // White outline ring -> jet-black pupil -> bright white specular catchlight + tiny lower glint.
    addDisc(x, y, z, side, r, '#ffffff', 12);
    addDisc(x + 0.008, y + 0.004, z + side * 0.022, side, r * 0.78, '#131922', 12);
    addDisc(x + 0.060 * eyeScale, y + 0.072 * eyeScale, z + side * 0.044, side, r * 0.26, '#ffffff', 8);
    addDisc(x - 0.048 * eyeScale, y - 0.056 * eyeScale, z + side * 0.044, side, r * 0.11, '#dceaf8', 6);
  }

  return b.finish();
}

/**
 * Sculpted faceted water spout (mother whale): curved translucent aqua-white jet stem,
 * chunky 3-lobe faceted low-poly cloud crown, and 3 floating splash droplet beads.
 */
function buildSpoutGeometry() {
  const b = new Builder();
  // Slightly curved rising jet column from blowhole origin [0, 0, 0].
  b.beam([0, 0, 0], [-0.05, 0.92, 0], 0.13, 0.20, '#c8f4fc', 7);
  b.beam([-0.05, 0.92, 0], [-0.10, 1.82, 0], 0.20, 0.44, '#e6fbff', 7);

  // Chunky faceted 3-lobe cloud tuft matching the artwork silhouette.
  b.rock(-0.62, 2.12, 0.08, 0.60, 0.44, 0.50, '#dcf7fe', 0.3);
  b.rock(0.08, 2.58, -0.02, 0.74, 0.60, 0.60, '#f7feff', 0.8);
  b.rock(0.60, 2.02, -0.08, 0.52, 0.40, 0.48, '#cff3fc', 1.4);
  b.rock(-0.08, 1.98, 0.20, 0.44, 0.34, 0.40, '#eefcff', 0.5);

  // Three floating low-poly droplet beads beside the spout stem.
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
  const motherEyeGeometry = buildWhaleEyesGeometry(1.0);
  const calfEyeGeometry = buildWhaleEyesGeometry(1.18);
  const spoutGeometry = buildSpoutGeometry();

  const bodyMaterial = new MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.02,
    side: DoubleSide,
  });
  const eyeMaterial = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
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

  const ringsGroup = new Group();
  ringsGroup.name = 'whale-rings';
  group.add(ringsGroup);

  const motherRingGeom = buildConcentricRingGeometry([
    [3.85, 4.02, 2.35, 2.50],
    [4.60, 4.74, 2.95, 3.07],
  ], 36);
  const calfRingGeom = buildConcentricRingGeometry([
    [3.85, 4.08, 2.35, 2.54],
    [4.65, 4.82, 3.00, 3.15],
  ], 28);
  const diveRingGeom = buildConcentricRingGeometry([[0.93, 1.0, 0.76, 0.82]], 36);

  const disposedGeometries = [
    bodyGeometry, motherEyeGeometry, calfEyeGeometry, spoutGeometry,
    motherRingGeom, calfRingGeom, diveRingGeom,
  ];
  const disposedMaterials = [bodyMaterial, eyeMaterial, spoutMaterial];

  let spoutMesh = null;
  const memberViews = WHALE_POD.map((desc) => {
    const root = new Group();
    root.name = `whale-${desc.id}`;
    root.position.set(desc.x, 0, desc.z);
    root.rotation.y = -desc.heading;
    root.scale.setScalar(desc.scale);

    const body = new Mesh(bodyGeometry, bodyMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    body.renderOrder = 0;
    root.add(body);

    const eyes = new Mesh(desc.id === 'mother' ? motherEyeGeometry : calfEyeGeometry, eyeMaterial);
    eyes.renderOrder = 0;
    root.add(eyes);

    if (desc.id === 'mother') {
      spoutMesh = new Mesh(spoutGeometry, spoutMaterial);
      spoutMesh.name = 'whale-spout';
      spoutMesh.position.set(-0.08, 1.90, 0);
      spoutMesh.renderOrder = 2;
      root.add(spoutMesh);
    }

    group.add(root);

    const ringMat = new MeshBasicMaterial({
      color: '#d8f6ff',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: DoubleSide,
    });
    rideWaves(ringMat, waveTime, 0.05);
    disposedMaterials.push(ringMat);

    const ring = new Mesh(desc.id === 'mother' ? motherRingGeom : calfRingGeom, ringMat);
    ring.name = `whale-ring-${desc.id}`;
    ring.position.set(desc.x, 0, desc.z);
    ring.rotation.y = -desc.heading;
    ring.scale.setScalar(desc.scale);
    ring.renderOrder = 2;
    ringsGroup.add(ring);

    return { desc, root, ring, ringMat };
  });

  const diveRings = [0, 1].map((idx) => {
    const mat = new MeshBasicMaterial({
      color: '#d8f6ff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
    });
    rideWaves(mat, waveTime, 0.05);
    disposedMaterials.push(mat);

    const mesh = new Mesh(diveRingGeom, mat);
    mesh.name = `whale-dive-ring-${idx}`;
    mesh.visible = false;
    mesh.renderOrder = 2;
    ringsGroup.add(mesh);
    return { mesh, mat };
  });

  const pod = createWhaleFamily();
  let lastResult = stepWhaleFamily(pod, { boat: null, dt: 0, reducedMotion });

  function apply(result) {
    for (let i = 0; i < memberViews.length; i++) {
      const view = memberViews[i];
      const m = result.members[i];
      const isCalf = view.desc.id !== 'mother';
      const restLift = isCalf ? 0.14 : 0.04;
      const restTilt = isCalf ? 0.14 : 0.05;
      view.root.position.set(m.x, m.yOffset + restLift, m.z);
      view.root.rotation.set(0, -m.heading, m.pitch + restTilt);

      view.ring.scale.setScalar(m.scale * m.ringScale);
      view.ringMat.opacity = m.ringOpacity;
      view.ring.visible = m.ringOpacity > 0.01;

      if (view.desc.id === 'mother' && spoutMesh) {
        const showSpout = m.spoutScale > 0.02 && m.spoutOpacity > 0.02;
        spoutMesh.visible = showSpout;
        if (showSpout) {
          spoutMesh.scale.set(0.85 + 0.15 * m.spoutScale, m.spoutScale, 0.85 + 0.15 * m.spoutScale);
          spoutMaterial.opacity = m.spoutOpacity;
        }
      }
    }

    for (let i = 0; i < diveRings.length; i++) {
      const r = result.diveRipples[i];
      const view = diveRings[i];
      view.mesh.visible = r.active;
      if (r.active) {
        view.mesh.position.set(r.x, 0, r.z);
        view.mesh.scale.setScalar(r.radius);
        view.mat.opacity = r.opacity;
      }
    }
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
      for (const geom of disposedGeometries) geom.dispose();
      for (const mat of disposedMaterials) mat.dispose();
    },
  };
}
