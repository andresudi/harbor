import {
  Color, DataTexture, LinearFilter, Mesh, PlaneGeometry, RedFormat, ShaderMaterial, Vector2, Vector3,
} from 'three';
import { shoreDistanceField } from '../../game/shore.js';
import { noise } from '../island/primitives.js';

const DEFAULT_FIELD = { minX: -10, minZ: -25, size: 32, cells: 256, maxDistance: 3 };

// Project the submerged part of each backdrop triangle onto the sea. This keeps
// the shallows and lapping arcs attached to the actual cliff faces and pier posts.
function makeShoreMap(shoreMesh, level, field) {
  shoreMesh.updateWorldMatrix(true, false);
  const { geometry, matrixWorld } = shoreMesh;
  const pos = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const count = index?.count ?? pos.count;
  const triangle = [new Vector3(), new Vector3(), new Vector3()];
  const polygons = [];
  for (let i = 0; i < count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const vertex = index ? index.getX(i + j) : i + j;
      triangle[j].fromBufferAttribute(pos, vertex).applyMatrix4(matrixWorld);
    }
    const polygon = [];
    for (let edge = 0; edge < 3; edge++) {
      const { x: ax, y: ay, z: az } = triangle[edge];
      const { x: bx, y: by, z: bz } = triangle[(edge + 1) % 3];
      if (ay <= level) polygon.push([ax, az]);
      if ((ay <= level) !== (by <= level)) {
        const t = (level - ay) / (by - ay);
        polygon.push([ax + t * (bx - ax), az + t * (bz - az)]);
      }
    }
    if (polygon.length >= 3) polygons.push(polygon);
  }
  const distances = shoreDistanceField({ ...field, polygons });
  const bytes = Uint8Array.from(distances, d => Math.round(255 * d / field.maxDistance));
  const map = new DataTexture(bytes, field.cells, field.cells, RedFormat);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function buildCapeWater(shoreMesh, {
  shallow = '#65d4c5', deep = '#238dab', haze = '#83c8df', crestStrength = 0.31,
  level = -1.8, extent = { width: 120, depth: 90, centerZ: -32 }, field = DEFAULT_FIELD,
} = {}) {
  const shore = makeShoreMap(shoreMesh, level, field);
  const { width, depth, centerZ } = extent;
  const geometry = new PlaneGeometry(width, depth, 80, 60).rotateX(-Math.PI / 2).translate(0, level, centerZ);
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    if (Math.abs(x) < width / 2 && Math.abs(z - centerZ) < depth / 2) {
      pos.setXYZ(i, x + (noise(x, z) - 0.5) * 0.85, pos.getY(i), z + (noise(z, x) - 0.5) * 0.85);
    }
  }

  const time = { value: 0 };
  const material = new ShaderMaterial({
    uniforms: {
      time, shore: { value: shore },
      shoreOrigin: { value: new Vector2(field.minX, field.minZ) },
      shoreSize: { value: field.size },
      shoreMaxDistance: { value: field.maxDistance },
      shallow: { value: new Color(shallow) }, deep: { value: new Color(deep) },
      haze: { value: new Color(haze) }, foam: { value: new Color('#cbf2e7') },
      crestStrength: { value: crestStrength },
    },
    vertexShader: `
      uniform float time;
      varying vec3 surface;
      void main() {
        surface = position;
        surface.y += 0.047 * sin(position.x * 0.83 + position.z * 1.23 - time * 0.58)
                   + 0.034 * sin(position.x * 1.17 - position.z * 0.64 + time * 0.42);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(surface, 1.);
      }`,
    fragmentShader: `
      uniform float time;
      uniform sampler2D shore;
      uniform vec2 shoreOrigin;
      uniform float shoreSize, shoreMaxDistance;
      uniform float crestStrength;
      uniform vec3 shallow, deep, haze, foam;
      varying vec3 surface;
      void main() {
        vec2 p = surface.xz;
        vec2 uv = (p - shoreOrigin) / shoreSize;
        float d = texture2D(shore, uv).r * shoreMaxDistance;
        float swell = sin(p.x * 1.7 + p.y * 1.3 - time * 0.65);
        float mist = smoothstep(20., 76., -p.y);
        vec3 color = mix(shallow, deep, smoothstep(0., 3., d + 0.10 * swell));
        vec3 normal = normalize(cross(dFdx(surface), dFdy(surface)));
        color *= 1. + dot(normal.xz, vec2(0.9, -1.1));

        // Short crests appear where a passing swell crosses a patch of open water.
        float crest = sin(2.8 * p.y + 0.55 * p.x + 0.9 * sin(0.67 * p.x) - time * 0.57);
        float crestMask = sin(p.x * 1.28 + p.y * 0.42) * sin(p.y * 0.77 - p.x * 0.43 + time * 0.15);
        float strokes = smoothstep(0.94, 0.995, crest) * smoothstep(0.28, 0.78, crestMask);
        float openWater = smoothstep(0.65, 2.7, d) * smoothstep(3., 11., -p.y);
        float lap = 0.30 + 0.10 * swell;
        float arc = 1. - smoothstep(0.035, 0.115, abs(d - lap));
        float breaks = smoothstep(-0.55, 0.55, sin(p.x * 2.1 - p.y * 2.3 + time * 0.24));
        color = mix(color, foam, max(arc * breaks * 0.72, strokes * openWater * crestStrength));
        gl_FragColor = vec4(mix(color, haze, mist), 1.);
        #include <colorspace_fragment>
      }`,
  });
  return { mesh: new Mesh(geometry, material), update(clock) { time.value = clock; }, shore };
}
