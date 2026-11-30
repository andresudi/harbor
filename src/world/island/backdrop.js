// Shared by the far landmarks on the horizon (the volcano, the cliff range): flat-coloured
// geometry assembly and the shader patches that let them sit in the sea haze.
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { waveShader } from './water.js';

/** Collects flat-coloured triangles; colours may carry alpha. */
export function painter(alpha = false) {
  const positions = [], colors = [];
  const scratch = new Color();
  return {
    tri(a, b, c, paint, opacity = 1) {
      for (const [point, tone, o] of [[a, paint, opacity], [b, paint, opacity], [c, paint, opacity]]) {
        positions.push(point.x, point.y, point.z);
        scratch.set(tone);
        colors.push(scratch.r, scratch.g, scratch.b);
        if (alpha) colors.push(o);
      }
    },
    /** One triangle whose corners fade separately: `corners` is [point, paint, opacity] x 3. */
    blend(corners) {
      for (const [point, tone, o] of corners) {
        positions.push(point.x, point.y, point.z);
        scratch.set(tone);
        colors.push(scratch.r, scratch.g, scratch.b, o);
      }
    },
    finish() {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new Float32BufferAttribute(colors, alpha ? 4 : 3));
      return geometry;
    },
  };
}

/**
 * Scene fog at the waterline, none above `top`: a far landmark keeps its colour past the fog
 * range, yet its foot sinks into exactly the haze the sea around it has.
 */
export function fogTheFootOnly(material, key, top) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFogTop = { value: top };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      varying float vWorldY;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vWorldY = (modelMatrix * vec4(position, 1.0)).y;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uFogTop;
      varying float vWorldY;`).replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        float footFog = smoothstep(fogNear, fogFar, vFogDepth) * (1.0 - smoothstep(0.0, uFogTop, vWorldY));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, footFog);
      #endif`);
  };
}

/** Lets a flat mesh ride the same waves as the sea it lies on. */
export function rideWaves(material, time, lift, key) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      ${waveShader}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.y += waveHeight((modelMatrix * vec4(position, 1.0)).xz) + ${lift.toFixed(3)};`);
  };
}

/** Gives each instance its own opacity through the `aOpacity` attribute. */
export function fadePerInstance(material, key) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute float aOpacity;
      varying float vOpacity;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vOpacity = aOpacity;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying float vOpacity;`).replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.a *= vOpacity;`);
  };
}
