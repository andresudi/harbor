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
const RIVER = '#a5e2ee';
const HAZE = '#b9c9dc';
const FALL_LIGHT = '#e8fbff';
const FALL_STREAK = '#8fd6ea';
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
    if (part === 'top') {
      // The river bed shows as a pale strip leading to the lip.
      tone.set(home.alcove ? RIVER : TOPS[(index + block) % 2]);
    } else if (part === 'ledge') {
      tone.set(home.alcove ? ALCOVE : LEDGES[(index + block) % 2]);
    } else {
      const e1 = [b.x - a.x, b.y - a.y, b.z - a.z], e2 = [c.x - a.x, c.y - a.y, c.z - a.z];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const light = (n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) / (Math.hypot(...n) || 1);
      const step = (0.72 - light) / 0.95 * WALLS.length + (hash(index, block) - 0.5) * 1.1;
      tone.set(WALLS[Math.min(WALLS.length - 1, Math.max(0, Math.floor(step)))]);
      // Wet rock darkens toward the waterline.
      if (band === 0) tone.multiplyScalar(0.86);
      const cx = (a.x + b.x + c.x) / 3, cz = (a.z + b.z + c.z) / 3;
      const inGap = Math.abs(cx - fall.x) < fall.width / 2 + 1.8 && cz > fall.lipZ - 7 && cz < fall.lipZ + 5;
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
  const columns = 6;
  const rows = [...waterfallProfile(9), { y: -0.5, z: fall.z + 0.05, t: 1 }];
  const at = (column, row) => {
    const u = column / columns;
    return {
      x: fall.x + (u - 0.5) * fall.width * (1 + 0.15 * row.t),
      y: row.y,
      z: row.z + 0.35 * Math.sin(u * Math.PI),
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
      float lanes = sin(vFall.x * 23.0 + 1.4 * sin(vFall.y * 5.0));
      float run = sin(vFall.y * 17.0 - uWaterTime * 6.0 + vFall.x * 7.0);
      float streak = smoothstep(0.1, 0.85, lanes * 0.5 + 0.5) * smoothstep(-0.3, 0.7, run);
      float foam = max(1.0 - smoothstep(0.0, 0.07, vFall.y), smoothstep(0.8, 1.0, vFall.y));
      diffuseColor.rgb = mix(mix(uFallLight, uFallStreak, streak * 0.8), vec3(1.0), foam * 0.85);`);
  };
}

function mistGeometry() {
  const puff = new Builder();
  puff.rock(0, 0, 0, 1, 0.8, 0.9, FOAM);
  puff.rock(0.6, 0.15, 0.1, 0.62, 0.56, 0.6, '#e6f6fb', 0.8);
  return puff.finish();
}

/** Churned water at the foot of the fall and two rings of foam spreading from it. */
function foamGeometry() {
  const paint = painter(true);
  const { fall } = CLIFFS;
  const cx = fall.x, cz = fall.z - 0.2;
  const arc = (rx, rz, a) => ({ x: cx + rx * Math.cos(a), y: 0, z: cz + rz * Math.sin(a) });
  const steps = 14;
  const centre = { x: cx, y: 0, z: cz + 0.4 };
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI, a1 = ((i + 1) / steps) * Math.PI;
    paint.blend([[centre, FOAM, 0.95], [arc(3.2, 1.5, a0), FOAM, 0.55], [arc(3.2, 1.5, a1), FOAM, 0.55]]);
    for (const [rx, rz, strength] of [[4.6, 2.5, 0.75], [6.6, 3.9, 0.45]]) {
      const ends = (a) => strength * Math.min(1, a / 0.5, (Math.PI - a) / 0.5);
      const in0 = arc(rx - 0.3, rz - 0.22, a0), in1 = arc(rx - 0.3, rz - 0.22, a1);
      const out0 = arc(rx + 0.3, rz + 0.22, a0), out1 = arc(rx + 0.3, rz + 0.22, a1);
      paint.blend([[in0, FOAM, ends(a0)], [out0, FOAM, 0], [in1, FOAM, ends(a1)]]);
      paint.blend([[in1, FOAM, ends(a1)], [out0, FOAM, 0], [out1, FOAM, 0]]);
    }
  }
  return paint.finish();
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
  rideWaves(foamMaterial, time, 0.08, 'cliffs-water-fx');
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
      transform.scale.setScalar(puff.scale);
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
