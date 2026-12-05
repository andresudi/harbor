import {
  BufferGeometry, Color, DataTexture, Float32BufferAttribute, LinearFilter, Mesh,
  MeshStandardMaterial, PlaneGeometry, RedFormat,
} from 'three';
import { EASTERN_SKERRIES, PIERS, SEA, SHORELINES } from '../../game/island.js';
import { shoreDistanceField } from '../../game/shore.js';
import { SHOALS, SHOAL_EDGE, SHOAL_WOBBLE } from '../../game/waterSurface.js';

const SIZE = 480;
// Cover the western villages through the eastern skerries, with room for the shallows to fade.
// About 0.35 units per texel keeps the foam line crisp.
export const SHORE_FIELD = { x: 14, z: -36, size: 248, cells: 704, maxDistance: 14 };
const FIELD = SHORE_FIELD;
const MAX_DISTANCE = SHORE_FIELD.maxDistance;
const rangeByPolygon = new Map(EASTERN_SKERRIES.map(({ polygon, shoreReach }) => [polygon, shoreReach]));
const DEEP_NEAR = '#2673c8';
const DEEP_FAR = '#2d80d7';
// The far sea: a floor below the reef mounds under the detailed sea, and beyond it a ring just
// under the lowest wave trough (-0.10), out past the end of the haze.
const FAR = { floor: -2.4, surface: -0.18, reach: 2000, tuck: 1 };

// Shared with the boat shadow and the wakes so they stay just above the passing waves.
// Primary swells run horizontally (along z) with gentle lateral undulation to match the
// horizontal landmark reflections.
export const waveShader = /* glsl */`
  uniform highp float uWaterTime;
  float waveHeight(vec2 xz) {
    return 0.075 * sin(0.42 * xz.y - 0.95 * uWaterTime + 0.25 * sin(0.12 * xz.x + 0.25 * uWaterTime))
         + 0.015 * sin(0.22 * xz.x + 0.12 * xz.y + 0.7 * uWaterTime);
  }
`;

const f = (n) => Number(n).toFixed(4);

/** GLSL twin of shoalFactorAt() in game/waterSurface.js. */
const shoalShader = /* glsl */`
  float shoalAt(vec2 p) {
    float wobble = ${f(SHOAL_WOBBLE)} * sin(p.x * 0.35 + p.y * 0.22) * sin(p.y * 0.31 - p.x * 0.17);
    float best = 0.0;
    vec2 q; float e;
    ${SHOALS.map((s) => `
    q = p - vec2(${f(s.x)}, ${f(s.z)});
    e = length(vec2(${f(Math.cos(s.rotation))} * q.x + ${f(Math.sin(s.rotation))} * q.y,
                    ${f(-Math.sin(s.rotation))} * q.x + ${f(Math.cos(s.rotation))} * q.y)
               / vec2(${f(s.rx)}, ${f(s.rz)})) + wobble;
    best = max(best, ${f(s.strength)} * (1.0 - smoothstep(${f(SHOAL_EDGE[0])}, ${f(SHOAL_EDGE[1])}, e)));`).join('')}
    return best;
  }
`;

/** Everything the shore foam and shallows wrap around. */
export function shorePolygons() {
  const piers = PIERS.map(({ minX, minZ, maxX, maxZ }) =>
    [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]]);
  return [...SHORELINES, ...piers];
}

function shorelineTexture() {
  const field = shoreDistanceField({
    polygons: shorePolygons(),
    minX: FIELD.x - FIELD.size / 2, minZ: FIELD.z - FIELD.size / 2,
    size: FIELD.size, cells: FIELD.cells, maxDistance: MAX_DISTANCE,
    rangeByPolygon,
  });
  const texture = new DataTexture(Uint8Array.from(field, (d) => Math.round(d * 255 / MAX_DISTANCE)),
    FIELD.cells, FIELD.cells, RedFormat);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Flat sea in the deep colour wherever the detailed sea is not. Under the detailed sea it is a
 * floor below the reef mounds, seen only through the lagoon. Beyond it the sea carries on at the
 * surface: any lower and the join would show from a low angle as a step in the haze.
 */
function farSeaGeometry() {
  const half = SIZE / 2, inner = half - FAR.tuck;
  const positions = [];
  const quad = (y, [x0, z0], [x1, z1]) => positions.push(
    x0, y, z0, x0, y, z1, x1, y, z1,
    x0, y, z0, x1, y, z1, x1, y, z0,
  );
  quad(FAR.floor, [-half, -half], [half, half]);
  // Four strips around the detailed sea, their inner edge tucked under its rim.
  quad(FAR.surface, [-FAR.reach, -FAR.reach], [FAR.reach, -inner]);
  quad(FAR.surface, [-FAR.reach, inner], [FAR.reach, FAR.reach]);
  quad(FAR.surface, [-FAR.reach, -inner], [-inner, inner]);
  quad(FAR.surface, [inner, -inner], [FAR.reach, inner]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(
    Array.from({ length: positions.length / 3 }, () => [0, 1, 0]).flat(), 3));
  return geometry;
}

export function buildWater({ reducedMotion, tier = 'high', reflectionTexture }) {
  const time = { value: 0 };
  const sparkle = { value: 0 };
  const shore = shorelineTexture();
  // Transparent only so the lagoon can show the reef beneath it: alpha is 1 everywhere else.
  const material = new MeshStandardMaterial({
    flatShading: true, roughness: 0.31, metalness: 0, precision: 'highp', transparent: true,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uWaterTime: time, uShore: { value: shore }, uSparkle: sparkle, uReflection: { value: reflectionTexture },
      uShallows: { value: new Color('#5ec4d4') }, uDeep: { value: new Color(DEEP_NEAR) },
      uDeepFar: { value: new Color(DEEP_FAR) }, uSwellLight: { value: new Color('#3c96e6') },
      uLagoon: { value: new Color('#41b1c4') }, uLagoonLight: { value: new Color('#64cbd1') },
      uFoam: { value: new Color('#edf5fc') }, uSunGlint: { value: new Color('#ffe3b3') },
    });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      ${waveShader}
      varying highp vec2 vWaterXZ;
      varying highp vec4 vWaterClip;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vWaterXZ = (modelMatrix * vec4(position, 1.0)).xz;
      transformed.y += waveHeight(vWaterXZ);
      vWaterClip = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform highp float uWaterTime;
      uniform float uSparkle;
      uniform sampler2D uShore, uReflection;
      uniform vec3 uShallows, uDeep, uDeepFar, uSwellLight, uLagoon, uLagoonLight, uFoam, uSunGlint;
      varying highp vec2 vWaterXZ;
      varying highp vec4 vWaterClip;
      ${shoalShader}
      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }`).replace('#include <color_fragment>', `#include <color_fragment>
      vec2 shoreUv = (vWaterXZ - vec2(${f(FIELD.x)}, ${f(FIELD.z)})) / ${f(FIELD.size)} + 0.5;
      bool inField = all(greaterThanEqual(shoreUv, vec2(0.0))) && all(lessThanEqual(shoreUv, vec2(1.0)));
      // Field rows run from minZ upward (game/shore.js), the same way as texture v: no flip.
      float d = inField ? texture2D(uShore, shoreUv).r : 1.0;
      float shoal = shoalAt(vWaterXZ);
      float openSea = smoothstep(0.35, 0.8, d);
      float wavePhase = vWaterXZ.y * 0.62 - uWaterTime * 1.1
        + 0.35 * sin(vWaterXZ.x * 0.11 + vWaterXZ.y * 0.06)
        + 0.20 * sin(vWaterXZ.x * 0.07 - uWaterTime * 0.3);
      float swell = sin(wavePhase);
      float lateralBreak = 0.55 + 0.45 * sin(vWaterXZ.x * 0.14 - vWaterXZ.y * 0.05 + uWaterTime * 0.18);
      float horizBand = smoothstep(0.05, 0.85, 0.5 + 0.5 * swell) * lateralBreak;

      // Dusk depth colour: sea-glass shallows near land, deep cerulean troughs with
      // soft horizontal sunlit cerulean bands matching the distant reflection rhythm.
      float openDepth = smoothstep(95.0, 210.0, length(vWaterXZ - vec2(0.0, -35.0)));
      vec3 deepTone = mix(uDeep, uDeepFar, openDepth);
      float bandStrength = openSea * (1.0 - shoal * 0.85) * (1.0 - openDepth * 0.75);
      deepTone = mix(deepTone * 0.97, uSwellLight, horizBand * 0.18 * bandStrength);
      vec3 water = mix(uShallows, deepTone, smoothstep(0.0, 1.0, d));
      vec3 lagoon = mix(uLagoon, uLagoonLight, shoal * shoal);
      water = mix(water, lagoon, shoal * 0.70);

      // Softly blur and ripple the distant mirror across horizontal water bands, cut at the shore.
      vec2 reflectionUv = vWaterClip.xy / vWaterClip.w * 0.5 + 0.5;
      float ripplePhase = vWaterXZ.y * 0.52 - uWaterTime * 1.25
        + 0.49 * sin(dot(vWaterXZ, vec2(0.18, 0.11)))
        + 0.32 * sin(vWaterXZ.y * 0.27 + uWaterTime * 0.38);
      float ripple = sin(ripplePhase);
      reflectionUv += vec2(ripple * 0.0028 + 0.0008 * swell, ripple * 0.0005);
      vec4 reflection = (
        texture2D(uReflection, reflectionUv) * 0.5
        + texture2D(uReflection, reflectionUv + vec2(-0.0036, 0.0012)) * 0.25
        + texture2D(uReflection, reflectionUv + vec2(0.0036, -0.0012)) * 0.25
      );
      float bands = 0.5 + 0.16 * ripple + 0.06 * sin(vWaterXZ.x * 0.37 + ripplePhase * 1.53);
      float weight = mix(0.52, 0.68, bands) * smoothstep(0.12, 0.72, d) * (1.0 - shoal * 0.85);
      water += weight * (reflection.rgb - water * reflection.a);

      // Two foam rings hug the coast: a crisp line on the sand and a lapping ring further out.
      float foam = 1.0 - smoothstep(0.03, 0.085, d + 0.022 * swell);
      float ringAt = 0.175 + 0.018 * sin(uWaterTime * 0.9 + dot(vWaterXZ, vec2(0.21, -0.17)));
      float ring = (smoothstep(ringAt - 0.022, ringAt, d) - smoothstep(ringAt, ringAt + 0.022, d)) * 0.56;
      // A whisper of foam where a shoal shelves into deep water.
      float lip = (smoothstep(0.16, 0.26, shoal) - smoothstep(0.26, 0.38, shoal)) * 0.025
        * (0.6 + 0.4 * sin(uWaterTime * 1.3 + dot(vWaterXZ, vec2(0.5, 0.3))));

      // Organic short horizontal wave-crest flecks aligned with the swells and landmark reflections.
      float bend = 0.25 * sin(vWaterXZ.x * 0.14 + uWaterTime * 0.25);
      float peak = sin(vWaterXZ.y * 0.72 + bend - uWaterTime * 0.95);
      float chop = sin(vWaterXZ.x * 0.32 + uWaterTime * 0.45);
      float patches = smoothstep(0.76, 0.98, sin(vWaterXZ.x * 0.26 + uWaterTime * 0.13)
        * sin(vWaterXZ.y * 0.38 - uWaterTime * 0.09) * 1.45);
      float crest = smoothstep(0.955, 0.996, peak) * smoothstep(0.15, 0.85, chop) * patches * openSea * 0.028;
      // Far off, a crest is thinner than a pixel and would break into a row of dots.
      #ifdef USE_FOG
        crest *= 1.0 - smoothstep(110.0, 190.0, vFogDepth);
      #endif

      // Subtle warm sun-path sheen and concentrated golden sparkles along the west-southwest sun axis.
      vec2 toCam = normalize(cameraPosition.xz - vWaterXZ);
      float align = max(0.0, dot(-toCam, normalize(vec2(-0.45, -0.89))));
      float sunAxis = pow(align, 4.0) * openSea * (1.0 - shoal * 0.85);
      float sunFade = 1.0;
      #ifdef USE_FOG
        sunFade = 1.0 - smoothstep(75.0, 125.0, vFogDepth);
      #endif
      float sunSheen = sunAxis * sunFade * 0.022 * uSparkle;

      // Sun glints: warm diamond flecks that twinkle more densely along the sun path (high tier only).
      vec2 cell = floor(vWaterXZ * 1.4);
      float pick = hash12(cell + floor(uWaterTime * 0.5));
      vec2 inCell = fract(vWaterXZ * 1.4) - 0.5;
      float glintFloor = mix(0.994, 0.976, sunAxis * sunFade);
      float glint = step(glintFloor, pick) * (1.0 - smoothstep(0.04, 0.15, length(inCell)))
        * (0.5 + 0.5 * sin(uWaterTime * 4.0 + pick * 40.0)) * uSparkle;
      #ifdef USE_FOG
        glint *= 1.0 - smoothstep(100.0, 180.0, vFogDepth);
      #endif

      float white = clamp(max(max(foam * 0.9, ring), max(lip, crest)), 0.0, 1.0);
      vec3 lit = mix(water, uFoam, white);
      lit = mix(lit, uSunGlint, clamp(sunSheen + glint * 0.88, 0.0, 0.82));
      diffuseColor.rgb *= lit;
      diffuseColor.a = max(mix(1.0, 0.74, shoal), max(white, glint));`);
  };

  // Offset interior grid points to break up square reflections on the faceted sea.
  const segments = 128;
  const geometry = new PlaneGeometry(SIZE, SIZE, segments, segments).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let row = 1; row < segments; row++) {
    for (let col = 1; col < segments; col++) {
      const i = row * (segments + 1) + col;
      const x = positions.getX(i) + 0.75 * Math.sin(2.3 * col + 4.1 * row);
      const z = positions.getZ(i) + 0.75 * Math.sin(3.7 * col - 2.1 * row);
      positions.setXYZ(i, x, 0, z);
    }
  }
  const mesh = new Mesh(geometry, material);
  mesh.name = 'water';
  mesh.position.set(SEA.x, 0, SEA.z);
  mesh.receiveShadow = true;
  // Drawn after the opaque reef below it, before the foam that rides on top of it.
  mesh.renderOrder = 1;
  const farGeometry = farSeaGeometry();
  const farMaterial = new MeshStandardMaterial({ color: DEEP_FAR, roughness: 0.31, metalness: 0 });
  const far = new Mesh(farGeometry, farMaterial);
  far.name = 'far-sea';
  far.position.set(SEA.x, 0, SEA.z);

  function setTier(next) {
    sparkle.value = !reducedMotion && next === 'high' ? 1 : 0;
  }
  setTier(tier);
  return {
    mesh, far, setTier, sparkleEnabled: () => sparkle.value > 0,
    update(clock) { time.value = reducedMotion ? 0 : clock; }, time: () => time.value,
    dispose() { shore.dispose(); material.dispose(); geometry.dispose(); farMaterial.dispose(); farGeometry.dispose(); },
  };
}
