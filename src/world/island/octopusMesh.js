// A large, realistic octopus: a mottled warm coral-plum mantle swept back from its face, gold eyes
// on the sides of the neck, and six tentacles arching low around it with curled tips. The model
// faces -x locally and turns south-east toward the harbor. The separate meshes let the tentacles
// draw in and go under before the head.
import { DoubleSide, Float32BufferAttribute, FrontSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry } from 'three';
import { OCTOPUS } from '../../game/octopus.js';
import { rideWaves } from './backdrop.js';
import { Builder } from './primitives.js';

const SKIN = ['#c85c66', '#b74d5a', '#d67077', '#a64352'];
const FACE = '#e69ea3';
/** The darker blotches on the mantle; the brows over the eyes have their own shade. */
export const BLOTCH_COLOUR = '#873344';
const BROW = '#7d2f40';
// [height, degrees round the mantle from +x (back) toward +z] placed on the south-facing flank
// under the 130° SE heading so the mottled spots read from the bay.
export const BLOTCHES = [[4.6, 250, 0.5], [5.6, 285, 0.45], [3.4, 215, 0.4], [3.9, 305, 0.38], [6.3, 235, 0.36]];
const GOLD = '#e8c46a';
const PUPIL = '#1d1424';
const SUCKER = '#f0c2c4';
const TENTACLE_ANGLES = [125, 75, 25, -25, -75, -125];
const BODY_HEADING = 130 * Math.PI / 180;
const OCTOPUS_SCALE = 1.15;
const HEAD_DROP = 8.5;
const RING_OPACITY = 0.4;

const lerp = (a, b, t) => a + (b - a) * t;

function catmullRom(points, samples) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(n - 1, i + 2)];
    for (let s = 0; s < samples; s += 1) {
      const t = s / samples;
      out.push([0, 1, 2].map((k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t
        + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t)));
    }
  }
  out.push(points[n - 1]);
  return out;
}

/** Appends a tightening upward spiral to the end of a path. */
function curl(points, turns, radius) {
  const n = points.length;
  const a = points[n - 2], b = points[n - 1];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  const d = [(b[0] - a[0]) / length, (b[1] - a[1]) / length, (b[2] - a[2]) / length];
  const out = [...points];
  for (let i = 1; i <= 8; i += 1) {
    const t = i / 8, angle = t * turns * Math.PI * 2, r = radius * (1 - 0.55 * t);
    out.push([b[0] + d[0] * Math.sin(angle) * r, b[1] + d[1] * Math.sin(angle) * r + (1 - Math.cos(angle)) * r, b[2] + d[2] * Math.sin(angle) * r]);
  }
  return out;
}

const TUBE_SIDES = 6;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};

/**
 * One continuous tapering tube along `path`: rings joined edge to edge, so there are no seams or
 * inner caps. Each ring's frame is carried along the curve (parallel transport), so the curled tip
 * does not twist.
 */
function tube(art, path, radiusAt, colour) {
  const n = path.length;
  const tangent = (i) => unit(path[Math.min(n - 1, i + 1)].map((v, k) => v - path[Math.max(0, i - 1)][k]));
  let u = unit(cross(tangent(0), [0, 1, 0]));
  const rings = path.map((p, i) => {
    const t = tangent(i);
    // Keep the previous side vector, minus its part along the new tangent.
    const along = u[0] * t[0] + u[1] * t[1] + u[2] * t[2];
    u = unit([u[0] - along * t[0], u[1] - along * t[1], u[2] - along * t[2]]);
    const v = cross(t, u);
    const r = radiusAt(i / (n - 1));
    return Array.from({ length: TUBE_SIDES }, (_, k) => {
      const a = (k / TUBE_SIDES) * Math.PI * 2;
      return [0, 1, 2].map((j) => p[j] + r * (u[j] * Math.cos(a) + v[j] * Math.sin(a)));
    });
  });
  for (let i = 1; i < n; i += 1) {
    for (let k = 0; k < TUBE_SIDES; k += 1) {
      const m = (k + 1) % TUBE_SIDES;
      art.quad(rings[i - 1][k], rings[i - 1][m], rings[i][m], rings[i][k], colour, i % 2 ? 0.95 : 1);
    }
  }
  const tip = path[n - 1];
  for (let k = 0; k < TUBE_SIDES; k += 1) art.tri(rings[n - 1][k], rings[n - 1][(k + 1) % TUBE_SIDES], tip, colour);
}

/** A tapering tentacle along its centreline, with suckers along the inner side of its bend. */
function tentacle(art, path, colour) {
  const n = path.length;
  const radiusAt = (t) => lerp(1, 0.16, t ** 0.75);
  tube(art, path, radiusAt, colour);
  for (let i = 1; i < n; i += 1) {
    const t1 = i / (n - 1);
    if (i % 4 === 0 && t1 < 0.9) {
      const p = path[i], q = path[i - 1], next = path[Math.min(n - 1, i + 3)];
      const inward = [next[0] + q[0] - 2 * p[0], next[1] + q[1] - 2 * p[1], next[2] + q[2] - 2 * p[2]];
      const l = Math.hypot(...inward) || 1;
      const r = radiusAt(t1);
      art.rock(p[0] + inward[0] / l * r * 0.85, p[1] + inward[1] / l * r * 0.85, p[2] + inward[2] / l * r * 0.85, r * 0.38, r * 0.38, r * 0.38, SUCKER);
    }
  }
}

// The mantle in profile: [height, radius] from below the waterline to the crown.
const PROFILE = [[-1.2, 2.2], [0, 2.5], [1.2, 2.25], [2.4, 2.6], [3.6, 3.0], [4.8, 3.15], [5.8, 2.8], [6.6, 2.0], [7.1, 1.0], [7.3, 0]];
const SQUASH = 0.92;

/** How far the mantle's axis has swept back (+x) at height `y`. */
export function mantleLean(y) {
  return 2.8 * Math.max(0, y / 7.3) ** 1.6;
}

/** The mantle's radius at height `y`, between the profile's rings. */
export function mantleRadius(y) {
  if (y <= PROFILE[0][0]) return PROFILE[0][1];
  for (let i = 1; i < PROFILE.length; i += 1) {
    const [y0, r0] = PROFILE[i - 1], [y1, r1] = PROFILE[i];
    if (y <= y1) return lerp(r0, r1, (y - y0) / (y1 - y0));
  }
  return 0;
}

/** A point on the mantle at height `y`, `degrees` round from +x toward +z, `offset` out from the skin. */
export function mantlePoint(y, degrees, offset = 0) {
  const a = (degrees * Math.PI) / 180, r = mantleRadius(y) + offset;
  return [mantleLean(y) + Math.cos(a) * r, y, Math.sin(a) * r * SQUASH];
}

/** The mantle: a sack swept back (+x), narrowing at the neck, paler on the face side. */
function mantle(art) {
  const sides = 14;
  const rings = PROFILE.map(([y, r]) => Array.from({ length: sides }, (_, k) => {
    const a = (k / sides) * Math.PI * 2;
    return [mantleLean(y) + Math.cos(a) * r, y, Math.sin(a) * r * SQUASH];
  }));
  for (let j = 1; j < rings.length; j += 1) {
    for (let k = 0; k < sides; k += 1) {
      const a = rings[j - 1][k], b = rings[j - 1][(k + 1) % sides], c = rings[j][(k + 1) % sides], d = rings[j][k];
      const faceSide = Math.cos(((k + 0.5) / sides) * Math.PI * 2) < -0.6 && j < 4;
      art.quad(a, d, c, b, faceSide ? FACE : SKIN[(j * 3 + k * 5) % SKIN.length]);
    }
  }
  // Set just under the skin, so about two thirds of each spot stands out of it.
  for (const [y, degrees, r] of BLOTCHES) {
    const [x, , z] = mantlePoint(y, degrees, -0.2 * r);
    art.rock(x, y, z, r, r * 0.85, r, BLOTCH_COLOUR, 0.4);
  }
}

/** Gold eyes on the sides of the neck, set a little forward, with slit pupils and heavy lids. */
function eyes(art) {
  for (const side of [-1, 1]) {
    art.rock(-1.5, 2, side * 1.95, 0.85, 0.72, 0.62, SKIN[1]);
    art.rock(-1.8, 2.05, side * 2.38, 0.52, 0.5, 0.3, GOLD);
    art.box(-1.82, 2.05, side * 2.69, 0.56, 0.11, 0.04, PUPIL);
    art.box(-1.6, 2.62, side * 2.3, 0.9, 0.12, 0.5, BROW, 1, side * 0.15);
  }
}

/** The six tentacles' centrelines, root to curled tip: low arches that leave the face side open. */
export function tentaclePaths() {
  return TENTACLE_ANGLES.map((degrees, i) => {
    const a = (degrees * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const at = (r, y, w) => [c * r - s * w, y, s * r + c * w];
    const lift = 0.3 * ((i * 7) % 3), w = i % 2 ? 1 : -1, reach = 7.8 + 0.5 * ((i * 5) % 3);
    const arc = [at(2.4, -0.8, 0), at(4.6, 1.6 + lift, 0.5 * w), at(6.4, 2.2 + lift, w), at(reach, 1.5 + lift, 1.3 * w)];
    return catmullRom(curl(arc, 1.1, 0.8), 3);
  });
}

/**
 * How the tentacles fold away as they sink: they shrink toward the body, so what is above the
 * water stays one piece per tentacle, and drop only a little. `sink` runs 0 to 1.
 */
export function tentacleFold(sink) {
  return { scale: 1 - 0.97 * sink, drop: 0.05 * sink };
}

function tentacleGeometry() {
  const art = new Builder();
  const motion = [];
  const shades = [SKIN[0], SKIN[2], SKIN[0], SKIN[3], SKIN[2], SKIN[0]];
  tentaclePaths().forEach((path, i) => {
    const start = art.positions.length / 3;
    tentacle(art, path, shades[i]);
    const angle = TENTACLE_ANGLES[i] * Math.PI / 180;
    const x = Math.cos(angle), z = Math.sin(angle), phase = i * 1.14;
    // Every vertex of the same arm, suckers included, uses the same bending field.
    for (let vertex = start; vertex < art.positions.length / 3; vertex++) motion.push(x, z, phase);
  });
  const geometry = art.finish();
  geometry.setAttribute('aTentacle', new Float32BufferAttribute(motion, 3));
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 1.5;
  return geometry;
}

function bendTentacles(material, time, strength) {
  material.customProgramCacheKey = () => 'octopus-tentacle-motion';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTentacleTime = time;
    shader.uniforms.uTentacleStrength = strength;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aTentacle;
      uniform float uTentacleTime, uTentacleStrength;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 axis = aTentacle.xy;
      float alongArm = smoothstep(2.8, 8.4, dot(position.xz, axis));
      float envelope = alongArm * alongArm * uTentacleStrength;
      float beat = uTentacleTime * 1.7 - alongArm * 3.05 + aTentacle.z;
      transformed.y += envelope * (0.98 * sin(beat) + 0.20 * sin(beat * 1.76 + 0.7));
      transformed.xz += vec2(-axis.y, axis.x) * (envelope * 0.63 * cos(beat + 0.38));`);
  };
}

export function buildOctopus({ reducedMotion = false, time = { value: 0 } } = {}) {
  const group = new Group();
  group.name = 'octopus';
  const headArt = new Builder();
  mantle(headArt);
  eyes(headArt);
  const skin = new MeshStandardMaterial({
    flatShading: true, vertexColors: true, roughness: 0.68, metalness: 0.02,
    emissive: '#4a1d28', emissiveIntensity: 0.12, side: FrontSide,
  });
  const head = new Mesh(headArt.finish(), skin);
  head.name = 'octopus-head';
  const tentacleTime = { value: 0 };
  const tentacleStrength = { value: reducedMotion ? 0 : 1 };
  const armSkin = skin.clone();
  bendTentacles(armSkin, tentacleTime, tentacleStrength);
  const arms = new Mesh(tentacleGeometry(), armSkin);
  arms.name = 'octopus-tentacles';
  // The shadow map is baked once: anything that moves would leave its shadow behind.
  for (const mesh of [head, arms]) {
    mesh.castShadow = false;
    mesh.receiveShadow = true;
  }

  const ringMaterial = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: RING_OPACITY, depthWrite: false, side: DoubleSide });
  rideWaves(ringMaterial, time, 0.06, 'octopus-rings');
  const rings = new Group();
  rings.name = 'octopus-rings';
  for (const [radius, width] of [[4.4, 0.22], [6.6, 0.18]]) {
    const ring = new Mesh(new RingGeometry(radius - width, radius, 48).rotateX(-Math.PI / 2), ringMaterial);
    ring.renderOrder = 2;
    ring.scale.set(1, 1, 0.85);
    rings.add(ring);
  }
  const body = new Group();
  body.rotation.y = BODY_HEADING;
  body.add(head, arms);
  group.add(body, rings);
  group.scale.setScalar(OCTOPUS_SCALE);
  group.position.set(OCTOPUS.x, 0, OCTOPUS.z);

  return {
    group,
    apply(pose, clock) {
      const bob = reducedMotion ? 0 : 0.12 * Math.sin(clock * 0.9);
      head.position.y = -pose.headSink * HEAD_DROP + bob;
      const fold = tentacleFold(pose.tentacleSink);
      arms.visible = pose.tentacleSink < 1;
      arms.scale.setScalar(fold.scale);
      arms.position.y = -fold.drop + bob;
      arms.rotation.y = 0.03 * pose.sway;
      if (!reducedMotion) {
        tentacleTime.value = clock;
        tentacleStrength.value = 1 - pose.tentacleSink;
      }
      ringMaterial.opacity = RING_OPACITY * (1 - pose.progress);
    },
    dispose() {
      head.geometry.dispose();
      arms.geometry.dispose();
      skin.dispose();
      armSkin.dispose();
      for (const ring of rings.children) ring.geometry.dispose();
      ringMaterial.dispose();
    },
  };
}
