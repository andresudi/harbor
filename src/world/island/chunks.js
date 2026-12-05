import { Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeightAt } from '../../game/island.js';
import { contactShade } from '../../game/shade.js';
import { createHeightGrid, sightlineBlockers } from '../../game/occlusion.js';

export const CHUNK_SIZE = 20;
// Cells of 1 unit spanning the western cottages through the eastern skerries.
export const HEIGHT_GRID = { minX: -94, minZ: -92, cols: 220, rows: 106, cell: 1 };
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
  const posArr = position.array;
  const normArr = normal.array;
  const colArr = color.array;
  const fixedGround = geometry.userData.ground;
  const hasFixed = fixedGround !== undefined && fixedGround !== null;
  for (let i = 0, n = posArr.length; i < n; i += 3) {
    const ground = hasFixed ? fixedGround : groundHeightAt(posArr[i], posArr[i + 2]);
    const shade = contactShade(posArr[i + 1] - ground, normArr[i + 1]);
    colArr[i] *= shade;
    colArr[i + 1] *= shade;
    colArr[i + 2] *= shade;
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
function dithered(material, fade, key) {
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
  material.customProgramCacheKey = () => key;
  return material;
}

const fadingSolid = (fade) => dithered(
  new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0 }), fade, 'island-fading-solid');
// Windows and lamps fade with their chunk, or they would hang lit in mid-air.
const fadingGlow = (fade) => dithered(
  new MeshBasicMaterial({ vertexColors: true, toneMapped: false }), fade, 'island-fading-glow');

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

  return [...cells].map(([id, { solids, glows }]) => {
    const geometry = mergeGeometries(solids);
    for (const source of solids) source.dispose();
    geometry.computeBoundingSphere();
    const fade = { value: 0 };
    const solid = new Mesh(geometry, fadingSolid(fade));
    solid.name = `chunk ${id}`;
    solid.castShadow = true;
    solid.receiveShadow = true;
    let glow = null;
    if (glows.length) {
      glow = new Mesh(mergeGeometries(glows), fadingGlow(fade));
      glow.name = `glow ${id}`;
      for (const source of glows) source.dispose();
    }
    const { center, radius } = geometry.boundingSphere;
    return { id, solid, glow, fade, center: { x: center.x, y: center.y, z: center.z }, radius };
  });
}

/**
 * The island as a 1×1 height grid (see src/game/occlusion.js): every vertex of every chunk
 * raises its cell, and the terraces' flat tops fill the cells between their few vertices.
 */
export function buildHeightGrid(chunks) {
  const grid = createHeightGrid(HEIGHT_GRID);
  const { minX, minZ, cols, rows, cell, heights, owners } = grid;
  const invCell = 1 / cell;
  for (let owner = 0; owner < chunks.length; owner += 1) {
    const arr = chunks[owner].solid.geometry.getAttribute('position').array;
    for (let i = 0, n = arr.length; i < n; i += 3) {
      const col = Math.floor((arr[i] - minX) * invCell);
      const row = Math.floor((arr[i + 2] - minZ) * invCell);
      if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
      const idx = row * cols + col;
      const y = arr[i + 1];
      if (y > heights[idx]) {
        heights[idx] = y;
        owners[idx] = owner;
      }
    }
  }
  // Fill terrace/islet flat tops only within existing chunk cells (skipping open-water cells).
  const chunkOwners = new Map(chunks.map((chunk, owner) => [chunk.id, owner]));
  const rowCellZ = new Int32Array(rows);
  for (let row = 0; row < rows; row += 1) rowCellZ[row] = Math.floor((minZ + row + 0.5) / CHUNK_SIZE);
  const colCellX = new Int32Array(cols);
  for (let col = 0; col < cols; col += 1) colCellX[col] = Math.floor((minX + col + 0.5) / CHUNK_SIZE);

  // Cache owner lookup by (chunkX, chunkZ) run so we never allocate per-cell strings.
  for (let row = 0; row < rows; row += 1) {
    const z = minZ + row + 0.5;
    const cz = rowCellZ[row];
    const rowOffset = row * cols;
    let prevCx = 2147483647;
    let owner = -1;
    for (let col = 0; col < cols; col += 1) {
      const cx = colCellX[col];
      if (cx !== prevCx) {
        prevCx = cx;
        owner = chunkOwners.get(`${cx},${cz}`) ?? -1;
      }
      if (owner < 0) continue;
      const ground = groundHeightAt(minX + col + 0.5, z);
      if (ground > 0) {
        const idx = rowOffset + col;
        if (ground > heights[idx]) {
          heights[idx] = ground;
          owners[idx] = owner;
        }
      }
    }
  }
  return grid;
}

// Points on the boat that must stay in view: the hull and the middle of the sail.
const BOAT_POINTS = [0.6, 2.2];

/** Fades the chunks that stand between the camera and the boat. Returns the ids still visibly faded. */
export function updateChunkFades(chunks, grid, eye, boat, dt, instant) {
  const targets = BOAT_POINTS.map((y) => ({ x: boat.x, y, z: boat.z }));
  const hiding = new Set(sightlineBlockers(grid, eye, targets).map((owner) => chunks[owner].id));
  for (const chunk of chunks) {
    const goal = hiding.has(chunk.id) ? 1 : 0;
    const step = FADE_RATE * dt;
    chunk.fade.value = instant ? goal : chunk.fade.value + Math.max(-step, Math.min(step, goal - chunk.fade.value));
  }
  return chunks.filter((chunk) => chunk.fade.value > 0.01).map((chunk) => chunk.id);
}
