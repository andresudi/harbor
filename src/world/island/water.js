import {
  Color, DataTexture, LinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry, RedFormat,
} from 'three';
import { COAST, PIERS, SEA, SEA_STACK } from '../../game/island.js';
import { shoreDistanceField } from '../../game/shore.js';

const SIZE = 480;
const CELLS = 256;
const MAX_DISTANCE = 14;

// Shared with the boat shadow so it stays just above the passing waves.
export const waveShader = /* glsl */`
  uniform highp float uWaterTime;
  float waveHeight(vec2 xz) {
    return 0.06 * (sin(0.35 * xz.x + 1.1 * uWaterTime) + sin(0.27 * xz.y - 0.8 * uWaterTime));
  }
`;

function shorelineTexture() {
  const piers = PIERS.map(({ minX, minZ, maxX, maxZ }) =>
    [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]]);
  const field = shoreDistanceField({
    polygons: [COAST, SEA_STACK.polygon, ...piers],
    minX: SEA.x - SIZE / 2, minZ: SEA.z - SIZE / 2, size: SIZE, cells: CELLS, maxDistance: MAX_DISTANCE,
  });
  const texture = new DataTexture(Uint8Array.from(field, (d) => Math.round(d * 255 / MAX_DISTANCE)), CELLS, CELLS, RedFormat);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function buildWater({ reducedMotion }) {
  const time = { value: 0 };
  const shore = shorelineTexture();
  const material = new MeshStandardMaterial({ flatShading: true, roughness: 0.35, metalness: 0, precision: 'highp' });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uWaterTime: time, uShore: { value: shore },
      uShallows: { value: new Color('#7fd3e6') }, uDeep: { value: new Color('#2f7fd8') },
      uFoam: { value: new Color('#f4fbff') },
    });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      ${waveShader}
      varying highp vec2 vWaterXZ;
      varying highp vec2 vShoreUv;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vWaterXZ = (modelMatrix * vec4(position, 1.0)).xz;
      vShoreUv = vec2(uv.x, 1.0 - uv.y);
      transformed.y += waveHeight(vWaterXZ);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform highp float uWaterTime;
      uniform sampler2D uShore;
      uniform vec3 uShallows, uDeep, uFoam;
      varying highp vec2 vWaterXZ;
      varying highp vec2 vShoreUv;`).replace('#include <color_fragment>', `#include <color_fragment>
      float d = texture2D(uShore, vShoreUv).r;
      float swell = sin(dot(vWaterXZ, vec2(0.86, 0.57)) + uWaterTime);
      float foam = (1.0 - smoothstep(0.06, 0.14, d + 0.03 * swell)) * 0.9;
      diffuseColor.rgb *= mix(mix(uShallows, uDeep, smoothstep(0.0, 1.0, d)), uFoam, foam);`);
  };

  // Offset interior grid points to break up square reflections on the faceted sea.
  const segments = 200;
  const geometry = new PlaneGeometry(SIZE, SIZE, segments, segments).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let row = 1; row < segments; row++) {
    for (let col = 1; col < segments; col++) {
      const i = row * (segments + 1) + col;
      const x = positions.getX(i) + 0.5 * Math.sin(2.3 * col + 4.1 * row);
      const z = positions.getZ(i) + 0.5 * Math.sin(3.7 * col - 2.1 * row);
      positions.setXYZ(i, x, 0, z);
      uv.setXY(i, x / SIZE + 0.5, 0.5 - z / SIZE);
    }
  }
  const mesh = new Mesh(geometry, material);
  mesh.name = 'water';
  mesh.position.set(SEA.x, 0, SEA.z);
  mesh.receiveShadow = true;
  // Beyond the detailed sea everything is fog, so a flat plane in the deep colour is enough.
  const farGeometry = new PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2);
  const farMaterial = new MeshStandardMaterial({ color: '#2f7fd8', roughness: 0.35, metalness: 0 });
  const far = new Mesh(farGeometry, farMaterial);
  far.name = 'far-sea';
  far.position.set(SEA.x, -0.3, SEA.z);
  return {
    mesh, far, update(clock) { time.value = reducedMotion ? 0 : clock; }, time: () => time.value,
    dispose() { shore.dispose(); material.dispose(); geometry.dispose(); farMaterial.dispose(); farGeometry.dispose(); },
  };
}
