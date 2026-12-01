import {
  Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FrontSide, Group,
  InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, Object3D,
} from 'three';
import {
  CLIFFS, CLIFF_BLOCKS, cliffSurface, createWaterfallState, stepWaterfall, waterfallProfile,
} from '../../game/cliffs.js';
import { fadePerInstance, fogTheFootOnly, painter, rideWaves } from './backdrop.js';
import { Builder } from './primitives.js';

// Like the volcano, the range takes scene haze only at its foot and no scene light: sun and
// distance are painted into the vertex colours.
const TOPS = ['#7cc7a8', '#69b99c'];
const LEDGES = ['#56a394', '#4a948c'];
const WALLS = ['#3f8a92', '#357988', '#2b657c', '#23546d'];
const ALCOVE = '#1f4a63';
const RIVER = '#70b3c6';
const WET_ROCK = '#265d6a';
const HAZE = '#b9c9dc';
const FALL_LIGHT = '#e6f9fd';
const FALL_STREAK = '#519ebf';
const FOAM = '#f4fbff';
const FOG_TOP = 3.5;
const SUN = [-0.8, 0.35, 0.45].map((n) => n / Math.hypot(0.8, 0.35, 0.45));

const hash = (a, b) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function rockGeometry() {
  const paint = painter();
  const tone = new Color(), haze = new Color(HAZE), dark = new Color(ALCOVE);
  const { fall } = CLIFFS;
  cliffSurface().triangles.forEach(({ a, b, c, part, block, band }, index) => {
    const home = CLIFF_BLOCKS[block];
    const cx = (a.x + b.x + c.x) / 3, cz = (a.z + b.z + c.z) / 3;
    const inGap = Math.abs(cx - fall.x) < fall.width / 2 + 1.8 && cz > fall.lipZ - 7 && cz < fall.lipZ + 5;
    if (part === 'top') {
      // The river bed shows as a pale strip leading to the lip.
      tone.set(home.alcove ? (inGap ? RIVER : WET_ROCK) : TOPS[(index + block) % 2]);
    } else if (part === 'ledge') {
      tone.set(home.alcove || inGap ? WET_ROCK : LEDGES[(index + block) % 2]);
    } else {
      const e1 = [b.x - a.x, b.y - a.y, b.z - a.z], e2 = [c.x - a.x, c.y - a.y, c.z - a.z];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const light = (n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) / (Math.hypot(...n) || 1);
      const step = (0.72 - light) / 0.95 * WALLS.length + (hash(index, block) - 0.5) * 1.1;
      tone.set(WALLS[Math.min(WALLS.length - 1, Math.max(0, Math.floor(step)))]);
      // Wet rock darkens toward the waterline.
      if (band === 0) tone.multiplyScalar(0.86);
      if (home.alcove) tone.set(ALCOVE);
      else if (inGap) tone.lerp(dark, 0.75);
    }
    tone.lerp(haze, home.fade);
    paint.tri(a, b, c, tone);
  });
  return paint.finish();
}

/** The falling sheet: bowed toward the bay and widening as it drops. `aFall` is (across, down). */
function fallGeometry() {
  const { fall } = CLIFFS;
  const columns = 8;
  const rows = [...waterfallProfile(13), { y: -0.5, z: fall.z + 0.05, t: 1 }];
  const at = (column, row) => {
    const u = column / columns;
    const taper = 1 + 0.18 * row.t ** 2 + 0.11 * row.t ** 6;
    const edge = (2 * u - 1) ** 3 * Math.sin(row.t * 23 + u * 5) * row.t * 0.13;
    const curl = Math.sin(u * Math.PI) * (0.20 + 0.31 * row.t);
    return {
      x: fall.x + (u - 0.5) * fall.width * taper + edge,
      y: row.y,
      z: row.z + curl,
      u, t: row.t,
    };
  };
  const positions = [], coords = [];
  const push = (...points) => {
    for (const p of points) {
      positions.push(p.x, p.y, p.z);
      coords.push(p.u, p.t);
    }
  };
  for (let r = 1; r < rows.length; r++) {
    for (let k = 0; k < columns; k++) {
      const p00 = at(k, rows[r - 1]), p10 = at(k + 1, rows[r - 1]);
      const p01 = at(k, rows[r]), p11 = at(k + 1, rows[r]);
      push(p00, p01, p11, p00, p11, p10);
    }
  }
  const geometry = painter().finish();
  geometry.deleteAttribute('color');
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aFall', new Float32BufferAttribute(coords, 2));
  return geometry;
}

/** Streaks of darker water sliding down the sheet, with foam at the lip and the foot. */
function streakTheFall(material, time) {
  material.customProgramCacheKey = () => 'cliffs-waterfall';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = time;
    shader.uniforms.uFallLight = { value: new Color(FALL_LIGHT) };
    shader.uniforms.uFallStreak = { value: new Color(FALL_STREAK) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aFall;
      varying vec2 vFall;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vFall = aFall;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform highp float uWaterTime;
      uniform vec3 uFallLight, uFallStreak;
      varying vec2 vFall;`).replace('#include <color_fragment>', `#include <color_fragment>
      float across = vFall.x;
      float down = vFall.y;
      float flow = uWaterTime;
      float bend = across + sin(down * 7.9 + across * 4.0) * 0.032;
      float left = 1.0 - smoothstep(0.025, 0.145, abs(bend - 0.22));
      float middle = 1.0 - smoothstep(0.018, 0.105, abs(bend - 0.53));
      float right = 1.0 - smoothstep(0.012, 0.095, abs(bend - 0.79));

      // Broad water lanes carry their own length and speed. Keep them readable from offshore.
      float streams = left * (0.73 + 0.27 * sin(down * 13.0 - flow * 2.7))
                    + middle * (0.64 + 0.36 * sin(down * 19.0 - flow * 4.6 + 1.6))
                    + right * (0.66 + 0.34 * sin(down * 28.0 - flow * 6.7 + 2.7));
      float detail = 1.0 - smoothstep(0.035, 0.10, fwidth(across));
      float ripples = sin(across * 76.0 + sin(down * 30.0 - flow * 6.0) * 0.72);
      float glints = smoothstep(0.70, 1.0, ripples) * detail
                   * smoothstep(0.1, 0.9, sin(down * 36.0 - flow * 8.3 + across * 31.0));

      float foamEdge = down + sin(across * 42.0 + down * 16.0 - flow * 3.0) * 0.027;
      float lip = 1.0 - smoothstep(0.0, 0.11, foamEdge);
      float impact = smoothstep(0.84, 0.995, foamEdge);
      vec3 water = mix(uFallLight, uFallStreak, streams * 0.75);
      diffuseColor.rgb = mix(water, vec3(0.97, 1.0, 1.0), max(max(lip * 0.62, impact * 0.82), glints * 0.27));`);
  };
}

function mistGeometry() {
  const puff = new Builder();
  puff.rock(0, 0, 0, 1, 0.8, 0.9, FOAM);
  puff.rock(0.6, 0.15, 0.1, 0.62, 0.56, 0.6, '#e6f6fb', 0.8);
  return puff.finish();
}

const POOL_WIDTH = 8.4;
const POOL_DEPTH = 9.4;

/** One batch for the white impact pool and outward-radiating rings. */
function foamGeometry() {
  const paint = painter();
  const { fall } = CLIFFS;
  const centre = { x: fall.x, y: 0, z: fall.z - 0.12 };
  const steps = 22;
  const arc = (angle) => ({
    x: centre.x + POOL_WIDTH * Math.cos(angle),
    y: 0,
    z: centre.z + POOL_DEPTH * Math.sin(angle),
  });
  for (let i = 0; i < steps; i++) {
    paint.tri(centre, arc(i * Math.PI / steps), arc((i + 1) * Math.PI / steps), FOAM);
  }
  // Low fans lift above the surface where the sheet breaks on impact.
  for (let i = 0; i < 8; i++) {
    const side = i / 7 - 0.5;
    const x = centre.x + side * 6.8;
    const z = centre.z + 0.72 + 0.56 * hash(i, 5);
    paint.tri(
      { x: x - 0.62, y: 0, z },
      { x: x + 0.62, y: 0, z },
      { x: x + side * 0.9, y: 0.65 + 0.78 * hash(i, 7), z: z + 0.63 },
      FOAM,
    );
  }
  return paint.finish();
}

function churnTheFoam(material, time) {
  rideWaves(material, time, 0.13, 'cliffs-water-fx');
  const applyWaves = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    applyWaves(shader);
    const { x, z } = CLIFFS.fall;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      varying vec2 vPool;
      varying float vSpray;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vPool = (position.xz - vec2(${x.toFixed(2)}, ${(z - 0.12).toFixed(2)})) / vec2(${POOL_WIDTH}, ${POOL_DEPTH});
      vSpray = position.y;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform highp float uWaterTime;
      varying vec2 vPool;
      varying float vSpray;
      float spreadingRing(float distance, float age) {
        float centre = mix(0.24, 0.94, age);
        float width = mix(0.082, 0.046, age);
        float crest = 1.0 - smoothstep(width * 0.34, width, abs(distance - centre));
        return crest * smoothstep(0.0, 0.20, age) * (1.0 - smoothstep(0.39, 1.0, age));
      }`).replace('#include <color_fragment>', `#include <color_fragment>
      float radial = length(vPool);
      float angle = atan(max(vPool.y, 0.0001), vPool.x);
      float time = uWaterTime;
      float edge = sin(angle * 17.0 + radial * 32.0 - time * 2.1) * 0.046;
      float churn = 1.0 - smoothstep(0.16, 0.45, length(vPool * vec2(1.0, 1.44)) + edge);
      float gaps = smoothstep(-0.85, 0.50, sin(angle * 9.0 + radial * 18.0 - time));
      float inner = spreadingRing(radial + edge * 0.28, fract(time * 0.51 + 0.32));
      float outer = spreadingRing(radial - edge * 0.35, fract(time * 0.51 + 0.78));
      float spray = 1.0 - smoothstep(0.18, 1.05, vSpray + 0.13 * sin(angle * 10.0 - time * 4.8));
      diffuseColor.a *= max(churn * 0.87 * spray, max(inner, outer) * gaps * 0.82)
                      * (1.0 - smoothstep(0.93, 1.0, radial));`);
  };
}

export function buildCliffs({ reducedMotion = false, time = { value: 0 } } = {}) {
  const group = new Group();
  group.name = 'cliffs-backdrop';

  const rock = new Mesh(rockGeometry(), new MeshBasicMaterial({ vertexColors: true, side: FrontSide }));
  rock.name = 'cliffs-rock';
  fogTheFootOnly(rock.material, 'cliffs-rock', FOG_TOP);

  const fallMaterial = new MeshBasicMaterial({ side: FrontSide, fog: false });
  streakTheFall(fallMaterial, time);
  const waterfall = new Mesh(fallGeometry(), fallMaterial);
  waterfall.name = 'cliffs-waterfall';

  const mistMaterial = new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: FrontSide, fog: false,
  });
  fadePerInstance(mistMaterial, 'cliffs-mist');
  const mistShape = mistGeometry();
  const mistOpacity = new InstancedBufferAttribute(new Float32Array(CLIFFS.mistCount), 1);
  mistOpacity.setUsage(DynamicDrawUsage);
  mistShape.setAttribute('aOpacity', mistOpacity);
  const mist = new InstancedMesh(mistShape, mistMaterial, CLIFFS.mistCount);
  mist.name = 'cliffs-mist';
  mist.renderOrder = 2;
  mist.instanceMatrix.setUsage(DynamicDrawUsage);
  // The puffs drift outside the bounds they start in.
  mist.frustumCulled = false;

  const foamMaterial = new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide,
  });
  churnTheFoam(foamMaterial, time);
  const foam = new Mesh(foamGeometry(), foamMaterial);
  foam.name = 'cliffs-water-fx';
  // Drawn after the sea it lies on, like the wakes.
  foam.renderOrder = 2;

  group.add(rock, waterfall, mist, foam);

  const state = createWaterfallState();
  const transform = new Object3D();
  let pose = null;

  function apply(next) {
    pose = next;
    next.mist.forEach((puff, i) => {
      transform.position.set(puff.x, puff.y, puff.z);
      transform.scale.set(puff.scale * 1.12, puff.scale * 0.68, puff.scale);
      transform.updateMatrix();
      mist.setMatrixAt(i, transform.matrix);
      mistOpacity.setX(i, puff.opacity);
    });
    mist.instanceMatrix.needsUpdate = true;
    mistOpacity.needsUpdate = true;
  }
  apply(stepWaterfall(state, { dt: 0, reducedMotion }));

  return {
    group,
    update(clock, dt = 0) {
      if (reducedMotion) return;
      apply(stepWaterfall(state, { dt, reducedMotion }));
    },
    snapshot() {
      return { clock: Number(pose.clock.toFixed(3)), mistCount: pose.mist.length, fallHeight: CLIFFS.fall.top };
    },
    dispose() {
      for (const mesh of [rock, waterfall, mist, foam]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      mist.dispose();
    },
  };
}
