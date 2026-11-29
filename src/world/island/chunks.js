import { Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeightAt } from '../../game/island.js';
import { contactShade } from '../../game/shade.js';
import { occluders } from '../../game/occlusion.js';

export const CHUNK_SIZE = 20;
const FADE_RATE = 6; // per second
const MAX_FADE = 0.75; // a faded chunk keeps a quarter of its pixels, so the island stays readable

/**
 * Darkens each vertex by how close it sits to the ground under it, and darkens
 * downward faces such as eaves. This is the ambient occlusion every device gets,
 * because it is paid for once while the island is built.
 */
export function applyContactShade(geometry) {
  if (geometry.userData.shaded) return geometry;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const color = geometry.getAttribute('color');
  const fixedGround = geometry.userData.ground;
  for (let i = 0; i < position.count; i += 1) {
    const ground = fixedGround ?? groundHeightAt(position.getX(i), position.getZ(i));
    const shade = contactShade(position.getY(i) - ground, normal.getY(i));
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
  color.needsUpdate = true;
  geometry.userData.shaded = true;
  return geometry;
}

const cellOf = (geometry) => {
  geometry.computeBoundingSphere();
  const { center } = geometry.boundingSphere;
  return `${Math.floor(center.x / CHUNK_SIZE)},${Math.floor(center.z / CHUNK_SIZE)}`;
};

// Screen-door transparency: cheap, needs no sorting, and works with the static shadow map.
function fadingMaterial(fade) {
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFade = fade;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uFade;
        const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uFade > 0.001) {
          int cell = int(mod(gl_FragCoord.x, 4.0)) + int(mod(gl_FragCoord.y, 4.0)) * 4;
          if ((BAYER[cell] + 0.5) / 16.0 < uFade * ${MAX_FADE.toFixed(2)}) discard;
        }`);
  };
  material.customProgramCacheKey = () => 'island-fading-solid';
  return material;
}

/**
 * Groups every part by the 20×20 cell its centre falls in and merges each group
 * into one solid mesh (and one unlit mesh for glowing windows and lamps).
 * parts: [{ solid, glow?, cellId? }]; terrain arrives pre-cut with its own cellId.
 */
export function mergeIntoChunks(parts) {
  const cells = new Map();
  const cell = (id) => {
    if (!cells.has(id)) cells.set(id, { solids: [], glows: [] });
    return cells.get(id);
  };
  for (const part of parts) {
    if (!part?.solid) continue;
    const id = part.cellId ?? cellOf(part.solid);
    cell(id).solids.push(applyContactShade(part.solid));
    if (part.glow) cell(id).glows.push(part.glow);
  }

  const glowMaterial = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  return [...cells].map(([id, { solids, glows }]) => {
    const geometry = mergeGeometries(solids);
    for (const source of solids) source.dispose();
    geometry.computeBoundingSphere();
    const fade = { value: 0 };
    const solid = new Mesh(geometry, fadingMaterial(fade));
    solid.name = `chunk ${id}`;
    solid.castShadow = true;
    solid.receiveShadow = true;
    let glow = null;
    if (glows.length) {
      glow = new Mesh(mergeGeometries(glows), glowMaterial);
      glow.name = `glow ${id}`;
      for (const source of glows) source.dispose();
    }
    const { center, radius } = geometry.boundingSphere;
    return { id, solid, glow, fade, center: { x: center.x, y: center.y, z: center.z }, radius };
  });
}

/** Fades the chunks that stand between the camera and the boat. Returns the ids still visibly faded. */
export function updateChunkFades(chunks, eye, target, dt, instant) {
  const hiding = new Set(occluders(eye, target, chunks));
  for (const chunk of chunks) {
    const goal = hiding.has(chunk.id) ? 1 : 0;
    const step = FADE_RATE * dt;
    chunk.fade.value = instant ? goal : chunk.fade.value + Math.max(-step, Math.min(step, goal - chunk.fade.value));
  }
  return chunks.filter((chunk) => chunk.fade.value > 0.01).map((chunk) => chunk.id);
}
