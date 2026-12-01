import {
  Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, Object3D,
} from 'three';
import { painter, rideWaves } from './backdrop.js';
import { waveShader } from './water.js';

// West of the harbor, in the four spaces marked in the reference view.
const GROUPS = [
  { x: -113, z: -40, size: 0.90, count: 3 },
  { x: -75.5, z: -13, size: 1.24, count: 5 },
  { x: -67, z: -34, size: 0.86, count: 3 },
  { x: -45, z: 16.5, size: 0.99, count: 4 },
];
const OFFSETS = [
  [-2.0, -0.7, 1.00], [0.45, 0.7, 0.92], [2.16, -1.1, 0.70],
  [-0.9, 2.1, 0.76], [2.75, 1.38, 0.82],
];

function jellyGeometry() {
  const art = painter(true);
  const sectors = 11;
  // Per-vertex colour and opacity give the bell a pale crown and a thin translucent lip.
  const rings = [
    [0, 0.52, '#e4f8ff', 0.79],
    [0.28, 0.47, '#d6effb', 0.68],
    [0.54, 0.29, '#afd9ee', 0.57],
    [0.67, 0.08, '#a9d1e9', 0.52],
    [0.60, 0.01, '#d1ebf8', 0.64],
  ];
  const vertex = ([radius, y, color, opacity], sector) => {
    const angle = sector * 2 * Math.PI / sectors;
    const light = 0.84 + 0.16 * Math.cos(angle + 0.61);
    return [{ x: radius * Math.cos(angle), y, z: radius * Math.sin(angle) }, color, opacity * light];
  };
  for (let row = 1; row < rings.length; row++) {
    for (let sector = 0; sector < sectors; sector++) {
      const a = vertex(rings[row - 1], sector);
      const b = vertex(rings[row], sector);
      const c = vertex(rings[row], sector + 1);
      const d = vertex(rings[row - 1], sector + 1);
      art.blend([a, b, c]);
      if (row > 1) art.blend([a, c, d]);
    }
  }

  // Narrow folded ribbons stay legible from oblique views without adding another mesh.
  for (let strand = 0; strand < 5; strand++) {
    const angle = strand * 2 * Math.PI / 5;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const length = 0.53 + 0.11 * (strand % 3);
    const edge = (height, side) => {
      const reach = 0.30 + 0.15 * height;
      const bend = 0.075 * Math.sin(height * 6.2 + strand);
      const width = side * 0.054 * (1 - height);
      return [{
        x: dx * reach - dz * (bend + width),
        y: 0.05 - length * height,
        z: dz * reach + dx * (bend + width),
      }, '#c8edf7', 0.75 * (1 - height * 0.76)];
    };
    for (let i = 0; i < 5; i++) {
      const at = i / 5, next = (i + 1) / 5;
      const a = edge(at, -1), b = edge(at, 1);
      const c = edge(next, 1), d = edge(next, -1);
      art.blend([a, b, d]);
      art.blend([b, c, d]);
    }
  }
  return art.finish();
}

function animateJellies(material, time, reducedMotion) {
  material.customProgramCacheKey = () => 'harbor-jellyfish';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = time;
    shader.uniforms.uJellyMotion = { value: reducedMotion ? 0 : 1 };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute float aJellyPhase;
      uniform float uJellyMotion;
      ${waveShader}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      float clock = uWaterTime * uJellyMotion;
      float beat = clock * (1.45 + 0.18 * sin(aJellyPhase)) + aJellyPhase;
      float pulse = sin(beat) * uJellyMotion;
      float dome = smoothstep(0.0, 0.39, position.y);
      transformed.xz *= 1.0 + pulse * mix(0.035, 0.11, dome);
      transformed.y -= 0.096 * pulse * dome;
      float tail = smoothstep(-0.06, 0.68, -position.y);
      transformed.xz += vec2(sin(beat - tail * 2.9), cos(beat * 0.88 - tail * 2.4))
                      * (tail * tail * 0.14 * uJellyMotion);
      vec3 root = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
      transformed.xz += vec2(sin(aJellyPhase + clock * 0.29), cos(aJellyPhase + clock * 0.22))
                      * 0.46 * uJellyMotion;
      transformed.y += waveHeight(root.xz) + 0.14 * sin(beat - 0.86) * uJellyMotion;`);
  };
}

function buildFoam(time) {
  const art = painter(true);
  // A few loose flecks on the outside of the group closest to the whales.
  for (const [x, z, width, opacity] of [[-49.0, 18.2, 1.6, 0.33], [-43.3, 19.1, 1.15, 0.28], [-41.5, 16.2, 0.9, 0.23]]) {
    const point = (dx, dz, alpha) => [{ x: x + dx, z: z + dz, y: 0 }, '#bfe7f3', alpha];
    const a = point(-width, 0.22, 0), b = point(0, -0.12, opacity);
    const c = point(width, -0.21, 0), d = point(0.14, 0.1, opacity * 0.23);
    art.blend([a, b, d]);
    art.blend([b, c, d]);
  }
  const material = new MeshBasicMaterial({
    vertexColors: true, side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
  });
  rideWaves(material, time, 0.08, 'jellyfish-foam');
  const mesh = new Mesh(art.finish(), material);
  mesh.name = 'jellyfish-foam';
  mesh.renderOrder = 2;
  return mesh;
}

export function buildJellyfish({ reducedMotion, time }) {
  const geometry = jellyGeometry();
  const count = GROUPS.reduce((sum, group) => sum + group.count, 0);
  const phases = new Float32Array(count);
  const material = new MeshBasicMaterial({
    vertexColors: true, side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
  });
  animateJellies(material, time, reducedMotion);
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.name = 'jellyfish';
  mesh.renderOrder = 2;

  const object = new Object3D();
  const tints = ['#d4eeff', '#e6d9ff', '#c6edff'].map((hex) => new Color(hex));
  let i = 0;
  for (const [groupIndex, group] of GROUPS.entries()) {
    for (const [dx, dz, scale] of OFFSETS.slice(0, group.count)) {
      const size = group.size * scale;
      object.position.set(group.x + dx * group.size, size * (0.78 + 0.05 * (i % 3)), group.z + dz * group.size);
      object.scale.setScalar(size);
      object.rotation.y = i * 0.83;
      object.updateMatrix();
      mesh.setMatrixAt(i, object.matrix);
      mesh.setColorAt(i, tints[(i + groupIndex) % tints.length]);
      phases[i] = i * 2.39996;
      i++;
    }
  }
  geometry.setAttribute('aJellyPhase', new InstancedBufferAttribute(phases, 1));
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius += 1.2;
  const foam = buildFoam(time);

  return {
    mesh, foam,
    dispose() {
      for (const object of [mesh, foam]) {
        object.geometry.dispose();
        object.material.dispose();
      }
      mesh.dispose();
    },
  };
}
