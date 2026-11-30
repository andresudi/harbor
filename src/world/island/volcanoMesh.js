import {
  Color, DoubleSide, DynamicDrawUsage, FrontSide, Group, InstancedBufferAttribute, InstancedMesh, Mesh,
  MeshBasicMaterial, Object3D,
} from 'three';
import {
  LAVA_LIFT, VOLCANO, createVolcanoState, lavaRiverPath, stepVolcano, volcanoHeightAt,
  volcanoRadiusAt, volcanoSurface,
} from '../../game/volcano.js';
import { fadePerInstance, fogTheFootOnly, painter, rideWaves } from './backdrop.js';
import { Builder } from './primitives.js';

// The massif stands 140-260 units from the camera, where plain scene haze would pale it more
// the further the boat sails from it. Rock and lava take haze only near the waterline, where
// they must match the sea they stand in; the sun is painted into the vertex colours.
const VIOLETS = ['#b093c8', '#a082bc', '#9376b1', '#8368a4', '#775e99', '#685189', '#5c467c'];
// A light wash of sea haze on the lowest slopes, whatever the distance.
const HAZE = '#b9a9d6';
const FOG_TOP = 7;
const COLLAR = ['#dd806f', '#cf726e'];
const CRUST = '#8a3324';
const POOL = ['#ff5a1f', '#ff8424', '#ffbf3a'];
const LAVA_EDGE = '#ff5e1e';
const LAVA_CORE = '#ffe67a';
// A lower sun than the island's, so the flank facing the bay splits into lit and shaded facets.
const SUN = [-0.8, 0.35, 0.45].map((n) => n / Math.hypot(0.8, 0.35, 0.45));

const smooth = (a, b, n) => {
  const t = Math.min(1, Math.max(0, (n - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (a, b) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function massifGeometry() {
  const paint = painter(true);
  const facet = new Color(), haze = new Color(HAZE);
  const misted = (point) => {
    const tone = facet.clone().lerp(haze, 0.2 * (1 - smooth(0, 7, point.y)));
    return [point, tone, 1];
  };
  for (const { a, b, c, part, band, sector } of volcanoSurface().triangles) {
    const e1 = [b.x - a.x, b.y - a.y, b.z - a.z], e2 = [c.x - a.x, c.y - a.y, c.z - a.z];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const light = (n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) / (Math.hypot(...n) || 1);
    if (part === 'floor') {
      paint.tri(a, b, c, CRUST);
    } else if (part === 'collar') {
      // The far wall of the crater catches the glow of the pool below it.
      paint.tri(a, b, c, COLLAR[light > 0.2 ? 0 : 1]);
    } else if (part === 'skirt') {
      paint.tri(a, b, c, HAZE);
    } else {
      const shade = 1 - (light + 0.15) / 1.05 + (hash(sector, band) - 0.5) * 0.42;
      facet.set(VIOLETS[Math.min(VIOLETS.length - 1, Math.max(0, Math.floor(shade * VIOLETS.length)))]);
      paint.blend([misted(a), misted(b), misted(c)]);
    }
  }
  return paint.finish();
}

/** The molten pool on the crater floor, its spill over the notched lip, and the stream below. */
function lavaGeometry() {
  const paint = painter();
  const { collarRing, centre, sectors } = volcanoSurface();
  const onSurface = (x, z, lift) => ({ x, y: volcanoHeightAt(x, z) + lift, z });
  const ring = (f) => collarRing.map((p) => onSurface(
    centre.x + (p.x - centre.x) * f, centre.z + (p.z - centre.z) * f, 0.1));
  const rings = [ring(0.985), ring(0.66), ring(0.34)];
  for (let i = 0; i < sectors; i++) {
    const j = (i + 1) % sectors;
    for (let k = 0; k < rings.length - 1; k++) {
      const outer = rings[k], inner = rings[k + 1];
      paint.tri(outer[i], inner[j], outer[j], POOL[k]);
      paint.tri(outer[i], inner[i], inner[j], POOL[k]);
    }
    paint.tri(rings[2][i], onSurface(centre.x, centre.z, 0.1), rings[2][j], POOL[2]);
  }

  // Cross-sections of the stream. The two banks and the middle are each dropped onto the facets,
  // so the ribbon bends over every crease it crosses; the bright core is cut from the same
  // sheet as the banks rather than laid on top, so the two can never fight for depth.
  const spine = lavaRiverPath(30);
  const lip = spine[0];
  const inward = Math.hypot(lip.x, lip.z);
  const spill = [0.78, 0.9].map((f) => ({ x: lip.x * f, z: lip.z * f, width: lip.width * 1.15 }));
  const stations = [...spill, ...spine];
  const between = (p, q, f) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f });
  const sections = stations.map((p, i) => {
    // A wide window keeps the cross-sections from twisting where the stream turns sharply.
    const before = stations[Math.max(0, i - 2)], after = stations[Math.min(stations.length - 1, i + 2)];
    let tx = after.x - before.x, tz = after.z - before.z;
    if (i < spill.length) { tx = lip.x / inward; tz = lip.z / inward; }
    const length = Math.hypot(tx, tz) || 1;
    const sideX = -tz / length, sideZ = tx / length;
    const half = p.width / 2;
    const left = onSurface(p.x - sideX * half, p.z - sideZ * half, LAVA_LIFT - 0.04);
    const right = onSurface(p.x + sideX * half, p.z + sideZ * half, LAVA_LIFT - 0.04);
    const middle = onSurface(p.x, p.z, LAVA_LIFT);
    // Over a gully the sheet spans bank to bank instead of dipping into it.
    middle.y = Math.max(middle.y, (left.y + right.y) / 2);
    return [left, between(left, middle, 0.56), middle, between(right, middle, 0.56), right];
  });
  const tones = [LAVA_EDGE, LAVA_CORE, LAVA_CORE, LAVA_EDGE];
  for (let i = 1; i < sections.length; i++) {
    const from = sections[i - 1], to = sections[i];
    tones.forEach((tone, k) => {
      paint.tri(from[k], from[k + 1], to[k], tone);
      paint.tri(from[k + 1], to[k + 1], to[k], tone);
    });
  }
  return paint.finish();
}

/** One bead of a lava jet: a teardrop flying nose-first along +x. */
function emberGeometry() {
  const paint = painter();
  const nose = { x: 0.62, y: 0, z: 0 }, tail = { x: -1.05, y: 0, z: 0 };
  const waist = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2;
    return { x: 0.14, y: 0.42 * Math.cos(a), z: 0.42 * Math.sin(a) };
  });
  for (let i = 0; i < 5; i++) {
    const p = waist[i], q = waist[(i + 1) % 5];
    paint.tri(nose, p, q, i % 2 ? '#ff9a2e' : '#ffb347');
    paint.tri(tail, q, p, i % 2 ? '#ff5a1f' : '#ff7426');
  }
  return paint.finish();
}

function smokeGeometry() {
  const puff = new Builder();
  puff.rock(0, 0, 0, 1, 1, 1, '#6d5a94');
  puff.rock(0.55, 0.18, 0.1, 0.62, 0.66, 0.6, '#614f88', 0.7);
  puff.rock(-0.6, -0.1, -0.05, 0.58, 0.55, 0.55, '#7866a0', 1.9);
  return puff.finish();
}

/** The mountain's soft reflection on the misty sea at its foot, and the pool's glow in it. */
function waterFxGeometry() {
  const paint = painter(true);
  const mirror = '#a691cc', glow = '#ffb57a';
  const shore = (angle, f) => {
    const p = volcanoRadiusAt(angle, 0);
    return { x: p.x * f, y: 0, z: p.z * f };
  };
  const steps = 22, from = -0.15, to = Math.PI + 0.15;
  for (let i = 0; i < steps; i++) {
    const a0 = from + (to - from) * (i / steps), a1 = from + (to - from) * ((i + 1) / steps);
    const fade = (a) => 0.5 * Math.min(1, (a - from) / 0.5, (to - a) / 0.5);
    const in0 = shore(a0, 0.97), in1 = shore(a1, 0.97), out0 = shore(a0, 1.1), out1 = shore(a1, 1.1);
    paint.blend([[in0, mirror, fade(a0)], [out0, mirror, 0], [in1, mirror, fade(a1)]]);
    paint.blend([[in1, mirror, fade(a1)], [out0, mirror, 0], [out1, mirror, 0]]);
  }
  const [zFrom, zTo] = VOLCANO.shimmerZ.map((z) => z - VOLCANO.z);
  const dashes = 6;
  for (let i = 0; i < dashes; i++) {
    const t = i / (dashes - 1);
    const z = zFrom + 1.2 + (zTo - zFrom - 1.2) * t;
    const x = 5.5 + 2.4 * Math.sin(i * 2.3);
    const half = 3.6 - 1.9 * t, thick = 0.4;
    const strength = 0.8 - 0.4 * t;
    const mid = [{ x, y: 0, z: z - thick }, { x, y: 0, z: z + thick }];
    const west = { x: x - half, y: 0, z }, east = { x: x + half, y: 0, z };
    paint.blend([[west, glow, 0], [mid[1], glow, strength], [mid[0], glow, strength]]);
    paint.blend([[east, glow, 0], [mid[0], glow, strength], [mid[1], glow, strength]]);
  }
  return paint.finish();
}

export function buildVolcano({ reducedMotion = false, time = { value: 0 } } = {}) {
  const group = new Group();
  group.name = 'volcano-backdrop';
  group.position.set(VOLCANO.x, 0, VOLCANO.z);

  const massif = new Mesh(massifGeometry(), new MeshBasicMaterial({ vertexColors: true, side: FrontSide }));
  massif.name = 'volcano-massif';
  fogTheFootOnly(massif.material, 'volcano-massif', FOG_TOP);

  const lava = new Mesh(lavaGeometry(), new MeshBasicMaterial({
    vertexColors: true, side: FrontSide,
    // The ribbon lies a hand's breadth above the rock; at this distance that needs a nudge.
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  }));
  lava.name = 'volcano-caldera-lava';
  fogTheFootOnly(lava.material, 'volcano-lava', FOG_TOP);

  const embers = new InstancedMesh(emberGeometry(),
    new MeshBasicMaterial({ vertexColors: true, side: FrontSide, fog: false }), VOLCANO.emberCount);
  embers.name = 'volcano-embers';

  const smokeMaterial = new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: FrontSide, fog: false,
  });
  fadePerInstance(smokeMaterial, 'volcano-smoke');
  const smokeShape = smokeGeometry();
  const smokeOpacity = new InstancedBufferAttribute(new Float32Array(VOLCANO.smokeCount), 1);
  smokeOpacity.setUsage(DynamicDrawUsage);
  smokeShape.setAttribute('aOpacity', smokeOpacity);
  const smoke = new InstancedMesh(smokeShape, smokeMaterial, VOLCANO.smokeCount);
  smoke.name = 'volcano-smoke';
  smoke.renderOrder = 2;

  const waterMaterial = new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide,
  });
  rideWaves(waterMaterial, time, 0.08, 'volcano-water-fx');
  const waterFx = new Mesh(waterFxGeometry(), waterMaterial);
  waterFx.name = 'volcano-water-fx';
  // Drawn after the sea it lies on, like the wakes and the whale rings.
  waterFx.renderOrder = 2;

  for (const mesh of [embers, smoke]) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // Embers and smoke travel well outside the bounds they start in.
    mesh.frustumCulled = false;
  }
  group.add(massif, lava, embers, smoke, waterFx);

  const state = createVolcanoState();
  const transform = new Object3D();
  transform.rotation.order = 'YZX';
  let pose = null;

  function apply(next) {
    pose = next;
    lava.material.color.setScalar(next.calderaGlow);
    next.embers.forEach((ember, i) => {
      transform.position.set(ember.x, ember.y, ember.z);
      transform.rotation.set(ember.roll, -ember.yaw, ember.pitch);
      transform.scale.setScalar(ember.scale);
      transform.updateMatrix();
      embers.setMatrixAt(i, transform.matrix);
    });
    embers.instanceMatrix.needsUpdate = true;
    next.smoke.forEach((wisp, i) => {
      transform.position.set(wisp.x, wisp.y, wisp.z);
      transform.rotation.set(0, 0, wisp.rotZ);
      transform.scale.set(wisp.scaleX, wisp.scaleY, wisp.scaleZ);
      transform.updateMatrix();
      smoke.setMatrixAt(i, transform.matrix);
      smokeOpacity.setX(i, wisp.opacity);
    });
    smoke.instanceMatrix.needsUpdate = true;
    smokeOpacity.needsUpdate = true;
  }
  apply(stepVolcano(state, { dt: 0, reducedMotion }));

  return {
    group,
    update(clock, dt = 0) {
      if (reducedMotion) return;
      apply(stepVolcano(state, { dt, reducedMotion }));
    },
    snapshot() {
      return {
        clock: Number(pose.clock.toFixed(3)),
        calderaGlow: Number(pose.calderaGlow.toFixed(3)),
        emberPeakY: Number(Math.max(...pose.embers.map((e) => (e.opacity > 0 ? e.y : -Infinity))).toFixed(3)),
        smokeCount: pose.smoke.length,
      };
    },
    dispose() {
      for (const mesh of [massif, lava, embers, smoke, waterFx]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      embers.dispose();
      smoke.dispose();
    },
  };
}
