import {
  BufferGeometry, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute,
  Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, Plane, RingGeometry, ShaderChunk, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dragonPassAt, DRAGON_JUMP_SECONDS } from '../../game/dragon.js';

const WATERLINE = 0.12;
const HEAD_SCALE = 6.8;
const NECK_OFFSET = 11.7;
const BODY_LENGTH = 144;
const HEAD_PACE_LENGTH = 105; // Keep the head's pace as the longer tail follows through.
const RINGS = 59;
const SIDES = 8;
const CREST_COUNT = 14;
const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);
const WATER_CLIP = [new Plane(UP, -WATERLINE)];
const BODY_RINGS = Array.from({ length: RINGS }, (_, i) => {
  const fraction = i / (RINGS - 1);
  const shoulder = 1 - 0.13 * Math.exp(-24 * fraction);
  return {
    offset: NECK_OFFSET + BODY_LENGTH * fraction,
    radius: 11.65 * shoulder * (1 - fraction ** 1.62) ** 0.84 + 0.2,
  };
});
const RING_SIDES = Array.from({ length: SIDES }, (_, i) => {
  const angle = Math.PI * 2 * i / SIDES;
  return { across: Math.cos(angle), height: Math.sin(angle) };
});

// These world-space arcs run behind the volcano and the waterfall cliffs.
const ROUTES = {
  volcano: { from: [-114, -218], to: [-50, -218], height: 22.4 },
  waterfall: { from: [47, -226], to: [123, -226], height: 22.6 },
};

function buildTrack({ from: [x, z], to: [endX, endZ], height }) {
  const dx = endX - x, dz = endZ - z;
  const at = (u) => new Vector3(x + dx * u, WATERLINE + 4 * height * u * (1 - u), z + dz * u);
  const from = at(0), to = at(1);
  const entry = new Vector3(dx, 4 * height, dz).normalize();
  const exit = new Vector3(dx, -4 * height, dz).normalize();
  const samples = [{ point: from, distance: 0 }];
  for (let i = 1; i <= 144; i++) {
    const point = at(i / 144);
    const prev = samples.at(-1);
    samples.push({ point, distance: prev.distance + point.distanceTo(prev.point) });
  }
  const length = samples.at(-1).distance;
  return {
    length, from, to,
    point(distance, target) {
      // Underwater extensions lead into and out of the same arc.
      if (distance < 0) return target.copy(from).addScaledVector(entry, distance);
      if (distance > length) return target.copy(to).addScaledVector(exit, distance - length);
      let low = 0, high = samples.length - 1;
      while (high - low > 1) {
        const mid = (low + high) >> 1;
        if (samples[mid].distance > distance) high = mid;
        else low = mid;
      }
      const a = samples[low], b = samples[high];
      return target.copy(a.point).lerp(b.point, (distance - a.distance) / (b.distance - a.distance));
    },
  };
}

function dragonMaterial(options) {
  const material = new MeshStandardMaterial({ roughness: 0.85, flatShading: true, clippingPlanes: WATER_CLIP, ...options });
  // The distant haze still puts the dragon behind the island, with enough red left to read at a glance.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>',
      ShaderChunk.fog_fragment.replace('fogColor, fogFactor ', 'fogColor, fogFactor * 0.66 '));
  };
  return material;
}

function createHead() {
  const pieces = [];
  const transform = new Object3D();
  const gem = new IcosahedronGeometry(1, 0);
  const eyeShape = new IcosahedronGeometry(1, 1);
  const skin = '#b72430', brow = '#75182d', gold = '#e18042', ivory = '#ffda97';

  function bake(shape, color) {
    transform.updateMatrix();
    const piece = shape.index ? shape.toNonIndexed() : shape.clone();
    piece.applyMatrix4(transform.matrix);
    const count = piece.getAttribute('position').count;
    const tint = new Color(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
    piece.setAttribute('color', new Float32BufferAttribute(colors, 3));
    pieces.push(piece);
  }

  function lump(color, position, scale, shape = gem, pitch = 0, yaw = 0) {
    transform.position.set(...position);
    transform.scale.set(...scale);
    transform.rotation.set(pitch, yaw, 0);
    bake(shape, color);
  }

  function horn(a, b, r1, r2) {
    const from = new Vector3(...a), to = new Vector3(...b);
    const delta = to.clone().sub(from);
    const shape = new CylinderGeometry(r2, r1, delta.length() + 0.12, 5);
    transform.position.copy(from).lerp(to, 0.5);
    transform.scale.setScalar(1);
    transform.quaternion.setFromUnitVectors(UP, delta.normalize());
    bake(shape, ivory);
    shape.dispose();
  }

  lump(skin, [0, 0.1, 0.1], [2.2, 1.75, 2.4]);
  lump(ivory, [0, -0.63, 1.55], [1.42, 0.78, 2.05]);
  lump(skin, [0, 0.02, 1.95], [1.62, 0.93, 1.92]);
  for (const sign of [-1, 1]) {
    lump('#fff1b0', [sign * 1.69, 0.52, 0.84], [0.36, 0.58, 0.63], eyeShape);
    lump('#172b22', [sign * 1.96, 0.53, 0.96], [0.12, 0.33, 0.33], eyeShape);
    lump(brow, [sign * 1.67, 1.02, 0.74], [0.46, 0.19, 0.7], gem, -0.24);
    lump(brow, [sign * 0.94, 0.39, 3.25], [0.22, 0.11, 0.22]);
    lump(brow, [sign * 1.26, -0.37, 1.93], [0.14, 0.09, 1.1], gem, 0, sign * -0.16);
    lump(gold, [sign * 1.85, -0.08, -1.30], [0.72, 0.52, 1.58], gem, 0, -sign * 0.65);
    horn([sign * 0.97, 1.46, -0.56], [sign * 1.37, 2.62, -1.63], 0.47, 0.29);
    horn([sign * 1.37, 2.62, -1.63], [sign * 1.71, 3.35, -2.63], 0.29, 0.02);
  }
  const head = new Mesh(mergeGeometries(pieces), dragonMaterial({ vertexColors: true }));
  for (const shape of [...pieces, gem, eyeShape]) shape.dispose();
  head.scale.setScalar(HEAD_SCALE);
  return head;
}

function createBody() {
  const coords = new Float32Array(RINGS * SIDES * 3);
  const tint = new Float32Array(coords.length);
  const indices = [];
  const upper = new Color('#ad2033');
  const lower = new Color('#dc904f');
  for (let i = 0; i < RINGS; i++) {
    for (const [j, { height }] of RING_SIDES.entries()) {
      const color = (height < -0.58 ? lower : upper).clone();
      color.multiplyScalar(0.89 + 0.16 * Math.sin(i * 1.95 + j * 0.8) ** 2);
      color.toArray(tint, (i * SIDES + j) * 3);
      if (i === RINGS - 1) continue;
      const a = i * SIDES + j, b = i * SIDES + (j + 1) % SIDES;
      indices.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new Float32BufferAttribute(coords, 3).setUsage(DynamicDrawUsage));
  geometry.setAttribute('color', new Float32BufferAttribute(tint, 3));
  const body = new Mesh(geometry, dragonMaterial({ vertexColors: true, side: DoubleSide }));
  body.frustumCulled = false;
  return body;
}

function finGeometry(points) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function createSplash() {
  const group = new Group();
  const ripples = [0, 1].map((i) => {
    const surface = new RingGeometry(0.91, 1, 32).rotateX(-Math.PI / 2);
    const ring = new Mesh(surface, new MeshBasicMaterial({ color: '#e0fbf5', transparent: true, depthWrite: false }));
    ring.position.y = WATERLINE + 0.07 - i * 0.015;
    group.add(ring);
    return ring;
  });
  const beads = new InstancedMesh(new IcosahedronGeometry(1, 0), new MeshStandardMaterial({ flatShading: true }), 24);
  beads.instanceMatrix.setUsage(DynamicDrawUsage);
  beads.frustumCulled = false;
  for (let i = 0; i < beads.count; i++) beads.setColorAt(i, new Color(i % 3 ? '#cfeedf' : '#f9fff9'));
  group.add(beads);
  const transform = new Object3D();
  return {
    group,
    update(position, time, strength) {
      group.visible = time >= 0 && time < 1.5;
      if (!group.visible) return;
      group.position.set(position.x, 0, position.z);
      for (const [i, ring] of ripples.entries()) {
        const age = Math.max(0, time - i * 0.19) / 1.5;
        ring.scale.setScalar(strength * (1.1 + age * (15 - i * 2)));
        ring.material.opacity = (1 - age) ** 1.7 * (i === 0 ? 0.62 : 0.34);
      }
      for (let i = 0; i < beads.count; i++) {
        const t = Math.min(1, time / (0.76 + i % 5 * 0.095));
        const direction = i * 2.3999632;
        const extent = (3.8 + i % 7 * 0.87) * strength;
        const height = (2.5 + i % 3 * 1.28) * strength;
        transform.position.set(Math.cos(direction) * extent * t, WATERLINE + 4 * height * t * (1 - t), Math.sin(direction) * extent * t);
        transform.scale.setScalar(t < 1 ? (0.45 + i % 4 * 0.24) * (1 - 0.65 * t) : 0);
        transform.updateMatrix();
        beads.setMatrixAt(i, transform.matrix);
      }
      beads.instanceMatrix.needsUpdate = true;
    },
    dispose() { beads.dispose(); },
  };
}

export function buildDragon() {
  const paths = Object.fromEntries(Object.entries(ROUTES).map(([route, spec]) => [route, buildTrack(spec)]));
  const group = new Group();
  group.visible = false;

  const head = createHead();
  const body = createBody();
  const crests = new InstancedMesh(finGeometry([0, 0, 1.30, 0, 0, -1.05, 0, 1, -1.30]),
    dragonMaterial({ color: '#eb8741', side: DoubleSide }), CREST_COUNT);
  crests.instanceMatrix.setUsage(DynamicDrawUsage);
  crests.frustumCulled = false;
  const tail = new Mesh(finGeometry([
    0, 0, 0.5, -2.15, 0.55, -2.65, 0, 0.26, -2.16,
    0, 0, 0.5, 0, 0.26, -2.16, 1.95, 0.42, -2.83,
    0, 0, 0.5, 0, -1.34, -2.36, -2.15, 0.55, -2.65,
    0, 0, 0.5, 1.95, 0.42, -2.83, 0, -1.34, -2.36,
  ]), dragonMaterial({ color: '#cf493d', side: DoubleSide }));
  tail.scale.setScalar(2.55);

  const rise = createSplash(), dive = createSplash();
  group.add(head, body, crests, tail, rise.group, dive.group);
  const position = body.geometry.getAttribute('position');
  const silhouette = [head, body, tail];
  const center = new Vector3(), forward = new Vector3(), previous = new Vector3();
  const side = new Vector3(), up = new Vector3(), vertex = new Vector3();
  const crestPose = new Object3D();
  let pass = null;

  function pose(path, at, i, elapsed) {
    path.point(at, center);
    path.point(at + 0.12, forward).sub(path.point(at - 0.12, previous)).normalize();
    side.set(forward.z, 0, -forward.x).normalize();
    up.crossVectors(forward, side).normalize();
    center.addScaledVector(side, Math.sin(i * 0.37 - elapsed * 4.1) * Math.min(1, i / 5) * 2.5);
  }

  return {
    group,
    update(clock) {
      pass = dragonPassAt(clock);
      group.visible = pass !== null;
      if (!pass) return;
      const path = paths[pass.route];
      const { elapsed } = pass;
      const beforeSurface = HEAD_SCALE * 3.3;
      const travel = beforeSurface + path.length + NECK_OFFSET + HEAD_PACE_LENGTH + 10;
      const progress = elapsed / DRAGON_JUMP_SECONDS;
      const tailPhase = Math.max(0, (progress - 0.51) / 0.49);
      const extraTail = (BODY_LENGTH - HEAD_PACE_LENGTH) * tailPhase ** 2 * (3 - 2 * tailPhase);
      const distance = progress * travel - beforeSurface + extraTail;

      pose(path, distance, 0, elapsed);
      head.position.copy(center);
      head.quaternion.setFromUnitVectors(FORWARD, forward);
      for (const [i, { offset, radius }] of BODY_RINGS.entries()) {
        pose(path, distance - offset, i, elapsed);
        for (const [j, ringSide] of RING_SIDES.entries()) {
          vertex.copy(center).addScaledVector(side, ringSide.across * radius)
            .addScaledVector(up, ringSide.height * radius * 0.87);
          position.setXYZ(i * SIDES + j, vertex.x, vertex.y, vertex.z);
        }
        if (i % 4 === 3 && i < 4 * CREST_COUNT) {
          crestPose.position.copy(center).addScaledVector(up, radius * 0.84);
          crestPose.quaternion.setFromUnitVectors(FORWARD, forward);
          crestPose.scale.set(2.4, 2.4 * (1.7 * (1 - i / RINGS) + 0.45), 2.4);
          crestPose.updateMatrix();
          crests.setMatrixAt((i - 3) / 4, crestPose.matrix);
        }
      }
      tail.position.copy(center);
      tail.quaternion.setFromUnitVectors(FORWARD, forward);
      position.needsUpdate = true;
      body.geometry.computeVertexNormals();
      crests.instanceMatrix.needsUpdate = true;

      rise.update(path.from, elapsed, 1.08);
      dive.update(path.to, elapsed - DRAGON_JUMP_SECONDS * path.length / travel, 1.18);
    },
    overlapsScreen(camera, bounds, width, height) {
      // Leave space for the title to fade before visible parts of the dragon reach the text.
      const left = (bounds.left - 12) * 2 / width - 1;
      const right = (bounds.right + 12) * 2 / width - 1;
      const top = 1 - (bounds.top - 5) * 2 / height;
      const bottom = 1 - (bounds.bottom + 5) * 2 / height;
      for (const mesh of silhouette) {
        const points = mesh.geometry.getAttribute('position');
        for (let i = 0; i < points.count; i++) {
          vertex.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld);
          if (vertex.y < WATERLINE) continue;
          vertex.project(camera);
          if (vertex.z >= -1 && vertex.z <= 1 &&
              vertex.x >= left && vertex.x <= right && vertex.y >= bottom && vertex.y <= top) return true;
        }
      }
      return false;
    },
    snapshot: () => pass,
    dispose() {
      crests.dispose();
      rise.dispose();
      dive.dispose();
    },
  };
}
