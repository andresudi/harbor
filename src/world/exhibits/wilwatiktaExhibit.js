import {
  CanvasTexture,
  Color,
  ConeGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
} from 'three';
import { contactShade } from '../../game/shade.js';
import {
  createGateState,
  resetGate,
  stepGate,
  triggerWalkThrough,
} from '../../game/exhibits/wilwatiktaGate.js';
import { Builder, noise } from '../island/primitives.js';
import { buildCapeWater } from './capeWater.js';

const REPO_URL = 'https://github.com/andresudi/wilwatikta';
const INTRO_COPY = 'Step through a red-brick candi bentar into a quiet Majapahit-era village courtyard. Then explore the walking world in Wilwatikta.';

const COURTYARD_Y = 0.66;
const SEA_LEVEL = -4;
const GATE_GAP = 1.45; // half of the straight vertical opening between brick towers

// Palette aligned with Harbor's Majapahit gate in landmarks.js and the concept sheet.
const BRICK = '#a5442f';
const BRICK_LIGHT = '#c96a4c';
const BRICK_DARK = '#7c2f20';
const STONE_LIGHT = '#ded0b9';
const STONE = '#cbb99e';
const STONE_DARK = '#b29f84';
const PATH_WARM = '#e1b578';
const PATH_DEEP = '#d2a266';
const CLAY = '#ba653c';
const CLAY_LIGHT = '#ce794e';
const ROOF = '#cf6033';
const ROOF_LIGHT = '#dd7242';
const ROOF_DARK = '#9b3f1d';
const WOOD = '#8c5636';
const WOOD_LIGHT = '#a96e45';
const WOOD_DARK = '#52301c';
const PLASTER = '#e4cfa9';
const GRASS = '#77ae44';
const GRASS_LIGHT = '#87bc52';
const PALM_LEAVES = ['#4f9a3e', '#62ad4a', '#3f8434'];
const BANYAN_CROWNS = ['#3c8d44', '#52a14a', '#2e7238'];

const along = (a, b, s) => a.map((n, i) => n + b[i] * s);

function applyLocalContactShade(geometry, groundY) {
  if (!geometry) return null;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const color = geometry.getAttribute('color');
  for (let i = 0; i < position.count; i += 1) {
    const shade = contactShade(position.getY(i) - groundY, normal.getY(i));
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
  color.needsUpdate = true;
  return geometry;
}

function createSkyTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#46b0f2');
  gradient.addColorStop(0.42, '#82d1fb');
  gradient.addColorStop(0.72, '#bce6ff');
  gradient.addColorStop(1, '#d8f1ff');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Foreground stone terrace, 3 sandstone steps, sunlit lawn, meandering path, and coastal horizon. */
function buildGroundAndHorizon(art) {
  // Outer stone terrace slab
  art.box(0, -0.35, 10.5, 14.4, 0.7, 15.6, STONE);
  // Subtle paving flagstones across the outer apron
  for (let row = 0; row < 6; row += 1) {
    const z = 4.0 + row * 1.9;
    for (let col = -3; col <= 3; col += 1) {
      const shade = 0.94 + 0.08 * noise(col + 10, row + 3);
      art.box(col * 1.9, 0.015, z, 1.82, 0.03, 1.82, STONE_LIGHT, shade);
    }
  }
  // Left & right low terrace parapet walls
  for (const side of [-1, 1]) {
    art.box(side * 6.9, 0.36, 10.2, 0.56, 0.72, 14.8, STONE);
    art.box(side * 6.9, 0.76, 10.2, 0.66, 0.12, 14.9, STONE_LIGHT);
  }

  // Three warm sandstone steps leading up into the split gate opening
  for (const [width, height, z, color, shade] of [
    [3.65, 0.22, 2.72, PATH_WARM, 1.0],
    [3.45, 0.44, 2.08, PATH_WARM, 0.96],
    [3.25, 0.66, 1.44, PATH_DEEP, 0.98],
  ]) {
    art.box(0, height / 2, z, width, height, 0.66, color, shade);
    art.box(0, height - 0.021, z, width + 0.04, 0.055, 0.73, PATH_WARM, shade);
    art.box(0, height - 0.072, z + 0.333, width - 0.03, 0.044, 0.012, PATH_DEEP, 0.8);
  }
  // Threshold platform bridging right through the brick split
  art.box(0, COURTYARD_Y / 2, -0.1, 3.2, COURTYARD_Y, 2.55, PATH_WARM, 0.96);

  // Sunlit courtyard lawn on a sandstone bluff.
  buildCourtyardBluff(art);
  art.box(0, COURTYARD_Y - 0.35, -10.8, 28, 0.7, 20.0, GRASS);
  art.box(0, COURTYARD_Y + 0.005, -8.5, 15.5, 0.02, 14.0, GRASS_LIGHT, 0.97);

  // Gently meandering sandstone footpath from gate threshold to pendopo steps
  const pathSegments = [
    [0, -1.8, 2.7, 1.4, 0],
    [0.06, -3.1, 2.4, 1.4, -0.04],
    [0.18, -4.4, 2.25, 1.45, -0.06],
    [0.12, -5.75, 2.3, 1.45, 0.05],
    [-0.12, -7.1, 2.35, 1.45, 0.07],
    [-0.08, -8.45, 2.5, 1.45, -0.04],
    [0, -9.65, 2.85, 1.25, 0],
  ];
  pathSegments.forEach(([x, z, w, d, yaw], i) => {
    const split = 0.5 + (i % 2 ? 0.11 : -0.09);
    const gap = 0.038;
    const left = w * split;
    const right = w - left;
    for (const [width, offset, stone] of [
      [left, (left - w) / 2, PATH_WARM],
      [right, (w - right) / 2, i % 2 ? PATH_DEEP : PATH_WARM],
    ]) {
      art.box(x + offset * Math.cos(yaw), COURTYARD_Y + 0.025, z - offset * Math.sin(yaw),
        width - gap, 0.05, d - 0.18, stone, 0.94 + 0.08 * noise(i, offset), yaw);
    }
  });

  // Subtle colorful coastal stilt shacks peeking below the left & right terrace edges
  // Left coastal house
  art.box(-9.4, -1.4, -1.6, 2.4, 1.7, 2.2, '#7d6998');
  art.box(-9.4, -0.25, -1.6, 2.8, 0.7, 2.6, '#b86a42');
  art.box(-9.4, -1.35, -0.48, 0.85, 0.75, 0.08, '#468a7c');
  for (const sx of [-10.3, -8.5]) art.beam([sx, SEA_LEVEL - 0.15, -0.7], [sx, -2.2, -0.7], 0.08, 0.08, WOOD, 5);
  // Right coastal house
  art.box(9.5, -1.5, -2.2, 2.4, 1.65, 2.2, '#e2c56b');
  art.box(9.5, -0.35, -2.2, 2.8, 0.65, 2.6, '#4f8db8');
  art.box(9.5, -1.5, -1.08, 0.7, 1.0, 0.08, '#3d6f96');
  for (const sx of [8.6, 10.4]) art.beam([sx, SEA_LEVEL - 0.15, -1.3], [sx, -2.3, -1.3], 0.08, 0.08, WOOD, 5);

  // Tiny distant Harbor lighthouse silhouette on the right sea horizon
  art.rock(17.5, -3.55, -26, 2.6, 0.9, 2.0, '#78b060', 0.4);
  art.beam([17.5, -3.1, -26], [17.5, -1.8, -26], 0.65, 0.56, '#f6efe2', 8);
  art.beam([17.5, -1.8, -26], [17.5, -0.7, -26], 0.56, 0.48, '#c8423a', 8);
  art.beam([17.5, -0.7, -26], [17.5, 0.35, -26], 0.48, 0.4, '#f6efe2', 8);
  art.beam([17.5, 0.35, -26], [17.5, 1.05, -26], 0.42, 0.08, '#c8423a', 8);
}

function buildCourtyardBluff(art) {
  const rim = [
    [-14, -20.8], [-14, -14.2], [-14, -7.0], [-14, -0.8],
    [-9.6, -0.8], [-4.7, -0.8], [0, -0.8], [4.9, -0.8], [9.7, -0.8],
    [14, -0.8], [14, -7.7], [14, -14.5], [14, -20.8], [5.7, -20.8], [-5.5, -20.8],
  ];
  const top = rim.map(([x, z]) => [x, COURTYARD_Y - 0.7, z]);
  const foot = rim.map(([x, z], i) => {
    const inset = 0.81 + 0.12 * noise(i, 8);
    return [x * inset, SEA_LEVEL - 0.35, -10.8 + (z + 10.8) * inset];
  });
  for (let i = 0; i < rim.length; i++) {
    const next = (i + 1) % rim.length;
    art.tri(foot[i], foot[next], top[i], '#a88c6c', 0.88 + 0.12 * noise(i, 2));
    art.tri(foot[next], top[next], top[i], '#b69b76', 0.9 + 0.12 * noise(i, 4));
  }
}

/** Layered low-poly cloud banks with shaded undersides. */
function buildCloudGeometry() {
  const art = new Builder();
  const banks = [
    [-16.5, 14.7, -36, 3.3],
    [17.8, 17.1, -42, 3.0],
    [-26.0, 10.2, -58, 2.2],
    [28.0, 10.7, -63, 2.5],
  ];
  const lobes = [
    [-1.02, 0.00, 0.07, 0.78, 0.43],
    [-0.45, 0.17, 0.00, 0.95, 0.61],
    [0.22, 0.36, -0.12, 1.02, 0.78],
    [0.91, 0.06, 0.08, 0.82, 0.50],
    [1.43, -0.03, 0.02, 0.59, 0.36],
  ];

  banks.forEach(([x, y, z, scale], bank) => {
    const direction = bank % 2 ? -1 : 1;
    lobes.forEach(([lx, ly, lz, width, height], lobe) => {
      const shape = 0.86 + 0.28 * noise(bank, lobe);
      art.rock(x + lx * scale * direction, y + ly * scale, z + lz * scale,
        width * scale * shape, height * scale * shape, 0.62 * scale,
        '#ffffff', 0.28 + lobe * 0.71);
    });
  });

  const geometry = art.finish();
  const normals = geometry.getAttribute('normal');
  const colors = geometry.getAttribute('color');
  const shadow = new Color('#c3dbef');
  const highlight = new Color('#fbfdff');
  const tint = new Color();
  for (let i = 0; i < colors.count; i++) {
    const sun = 0.62 + 0.3 * normals.getY(i) - 0.14 * normals.getX(i);
    tint.copy(shadow).lerp(highlight, sun);
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  return geometry;
}

// Paint individual faces into the gate's vertex colors. The narrow gaps show the darker core.
function buildBrickCourses(art, length, base, height, face, seed, tone) {
  const rows = Math.round(height / 0.22);
  const courseHeight = height / rows;
  const brickWidth = 0.47;
  for (let row = 0; row < rows; row++) {
    const bottom = base + row * courseHeight + 0.009;
    const top = bottom + courseHeight - 0.018;
    const stagger = (row % 2) * brickWidth / 2;
    for (let start = -stagger; start < length; start += brickWidth) {
      const left = Math.max(0, start) + 0.008;
      const right = Math.min(length, start + brickWidth) - 0.008;
      if (right <= left) continue;
      const value = tone * (0.92 + 0.19 * noise(start + seed, row));
      art.quad(face(left, bottom), face(right, bottom), face(right, top), face(left, top), BRICK, value);
    }
  }
}

/**
 * Majapahit red-brick candi bentar: two tall stepped brick halves with a razor-straight
 * vertical inner cut facing across the central walkway.
 */
function buildCandiBentar(art) {
  // [width, height, depth, corniceLip] — all tiers stay flush on the inner vertical face (GATE_GAP).
  const tiers = [
    [2.78, 0.72, 2.72, 0.12],
    [2.56, 0.52, 2.52, 0.10],
    [2.36, 0.68, 2.34, 0.12],
    [2.18, 0.96, 2.18, 0.08],
    [2.44, 0.40, 2.44, 0.14], // bold mid-cornice projection
    [1.96, 0.92, 2.02, 0.12],
    [1.68, 0.84, 1.76, 0.12],
    [1.40, 0.78, 1.50, 0.10],
    [1.14, 0.72, 1.26, 0.10],
    [0.88, 0.66, 1.04, 0.08],
    [0.64, 0.60, 0.84, 0.08],
    [0.44, 0.52, 0.68, 0.05],
  ];

  for (const side of [-1, 1]) {
    let y = 0;
    tiers.forEach(([w, h, d, lip], i) => {
      const cx = side * (GATE_GAP + w / 2);
      const tone = 0.92 + 0.08 * noise(i, side + 4);
      const detailed = i < 4;
      art.box(cx, y + h / 2, 0, w, h, d, BRICK, detailed ? tone * 0.63 : tone);

      if (detailed) {
        const seed = side * 3 + i;
        const faceDepth = d / 2 + 0.007;
        const innerX = side * (GATE_GAP - 0.007);
        buildBrickCourses(art, w, y, h, (u, v) => [cx - w / 2 + u, v, faceDepth], seed, tone);
        buildBrickCourses(art, w, y, h, (u, v) => [cx + w / 2 - u, v, -faceDepth], seed + 6, tone);
        buildBrickCourses(art, d, y, h, (u, v) => [innerX, v, side * (u - d / 2)], seed + 12, tone);
        const outerX = cx + side * (w / 2 + 0.007);
        buildBrickCourses(art, d, y, h, (u, v) => [outerX, v, side * (d / 2 - u)], seed + 18, tone);
      } else {
        for (let line = y + 0.24; line < y + h - 0.14; line += 0.24) {
          art.box(cx, line, d / 2 + 0.008, w - 0.04, 0.028, 0.018, BRICK_DARK);
          art.box(cx, line, -d / 2 - 0.008, w - 0.04, 0.028, 0.018, BRICK_DARK);
          art.box(side * (GATE_GAP - 0.008), line, 0, 0.018, 0.028, d - 0.04, BRICK_DARK, 0.92);
        }
      }

      // Projecting cornice cap on outer, front, and back faces while keeping the inner face flush!
      const capW = w + lip;
      const capCx = side * (GATE_GAP + capW / 2);
      art.box(capCx, y + h - 0.06, 0, capW, 0.12, d + lip * 1.4, BRICK_LIGHT, 0.98);
      y += h;
    });

    // Crisp flat-topped Majapahit crown fin
    art.box(side * (GATE_GAP + 0.16), y + 0.12, 0, 0.32, 0.24, 0.56, BRICK_LIGHT);
  }
}

/** Carved sandstone pedestal holding a terracotta clay oil-lamp bowl (obor). */
function buildLampPedestal(art, x, yBase, z) {
  // Base plinth & collar
  art.box(x, yBase + 0.08, z, 0.84, 0.16, 0.84, STONE_DARK);
  art.box(x, yBase + 0.20, z, 0.68, 0.08, 0.68, STONE);
  // Carved square shaft
  art.box(x, yBase + 0.56, z, 0.58, 0.64, 0.58, STONE_LIGHT);
  // Diamond relief ornaments on front & back faces
  for (const dz of [-0.30, 0.30]) {
    art.box(x, yBase + 0.56, z + dz, 0.30, 0.30, 0.03, STONE_DARK, 0.95, 0);
    art.box(x, yBase + 0.56, z + dz * 1.03, 0.18, 0.18, 0.025, STONE, 1.0, 0);
  }
  // Undercut neck & flared stone capital
  art.box(x, yBase + 0.93, z, 0.66, 0.10, 0.66, STONE);
  art.box(x, yBase + 1.05, z, 0.80, 0.14, 0.80, STONE_LIGHT);

  // Clay oil-lamp bowl (obor) stacked in tapered rings
  art.beam([x, yBase + 1.12, z], [x, yBase + 1.24, z], 0.18, 0.33, CLAY, 10);
  art.beam([x, yBase + 1.24, z], [x, yBase + 1.38, z], 0.33, 0.41, CLAY_LIGHT, 10);
  // Dark oil basin & unlit wick resting inside the rim
  art.beam([x, yBase + 1.36, z], [x, yBase + 1.39, z], 0.33, 0.33, '#4c2917', 10);
  art.beam([x, yBase + 1.39, z], [x, yBase + 1.46, z], 0.03, 0.02, '#28170e', 6);
}

/** Low red-brick courtyard divider wall with capped pillars and back perimeter wall. */
function buildCourtyardWalls(art) {
  const y = COURTYARD_Y;
  // Front inner courtyard wall at z = -5.2 with central opening x in [-1.55, +1.55]
  for (const side of [-1, 1]) {
    // Gate-post pillar flanking the walkway
    const px = side * 1.88;
    art.box(px, y + 0.78, -5.2, 0.68, 1.56, 0.68, BRICK, 0.96);
    for (let line = y + 0.3; line < y + 1.45; line += 0.3) {
      art.box(px, line, -4.85, 0.64, 0.03, 0.02, BRICK_DARK);
    }
    art.box(px, y + 1.60, -5.2, 0.80, 0.14, 0.80, BRICK_LIGHT);
    art.box(px, y + 1.72, -5.2, 0.56, 0.10, 0.56, BRICK);

    // Low brick wing wall extending outward
    const wx = side * 5.8;
    art.box(wx, y + 0.52, -5.2, 7.2, 1.04, 0.38, BRICK, 0.94);
    for (let line = y + 0.26; line < y + 0.95; line += 0.26) {
      art.box(wx, line, -5.0, 7.1, 0.026, 0.02, BRICK_DARK);
    }
    art.box(wx, y + 1.08, -5.2, 7.3, 0.10, 0.48, BRICK_LIGHT);
  }

  // Back courtyard perimeter brick wall enclosing the village
  art.box(0, y + 0.66, -16.8, 22.0, 1.32, 0.42, BRICK, 0.92);
  art.box(0, y + 1.36, -16.8, 22.2, 0.12, 0.54, BRICK_LIGHT);
  for (const px of [-8.8, -4.4, 4.4, 8.8]) {
    art.box(px, y + 0.88, -16.8, 0.62, 1.76, 0.62, BRICK, 0.96);
    art.box(px, y + 1.80, -16.8, 0.74, 0.12, 0.74, BRICK_LIGHT);
  }
}

/** Central timber Majapahit pendopo pavilion with tiered terracotta roof and hanging lanterns. */
function buildPendopo(art, lanternArt) {
  const y = COURTYARD_Y;
  const cz = -12.6;

  // Two-step raised stone foundation plinth + front steps
  art.box(0, y + 0.16, cz, 6.2, 0.32, 5.1, STONE);
  art.box(0, y + 0.42, cz, 5.85, 0.20, 4.75, STONE_LIGHT);
  art.box(0, y + 0.11, cz + 2.78, 2.0, 0.22, 0.52, STONE_LIGHT);
  art.box(0, y + 0.26, cz + 2.52, 1.85, 0.32, 0.42, STONE);

  const floorY = y + 0.52;

  // Inner teak pavilion hall with recessed doorway and potted courtyard fern inside
  art.box(0, floorY + 1.2, cz - 0.15, 3.85, 2.4, 2.95, WOOD_LIGHT, 0.96);
  for (const vx of [-1.75, -1.2, 1.2, 1.75]) {
    art.box(vx, floorY + 1.2, cz + 1.34, 0.08, 2.35, 0.05, WOOD);
  }
  // Recessed dark interior doorway
  art.box(0, floorY + 1.0, cz + 1.32, 1.35, 1.92, 0.14, WOOD_DARK);
  art.box(0, floorY + 2.0, cz + 1.36, 1.55, 0.14, 0.14, WOOD);
  // Tiny green plant inside the doorway
  art.beam([0, floorY + 0.08, cz + 1.36], [0, floorY + 0.36, cz + 1.36], 0.14, 0.20, CLAY, 7);
  art.rock(0, floorY + 0.54, cz + 1.36, 0.28, 0.24, 0.22, '#4a943c', 0.4);

  // Open timber veranda columns with carved stone bases
  const cols = [
    [-2.55, cz + 2.05], [-0.95, cz + 2.05], [0.95, cz + 2.05], [2.55, cz + 2.05],
    [-2.55, cz - 2.05], [2.55, cz - 2.05], [-2.55, cz], [2.55, cz],
  ];
  for (const [cx, pz] of cols) {
    art.box(cx, floorY + 0.12, pz, 0.32, 0.24, 0.32, STONE_DARK);
    art.box(cx, floorY + 1.26, pz, 0.18, 2.1, 0.18, WOOD);
  }
  // Timber eaves tie-beams
  art.box(0, floorY + 2.28, cz + 2.05, 5.4, 0.18, 0.22, WOOD);
  art.box(0, floorY + 2.28, cz - 2.05, 5.4, 0.18, 0.22, WOOD);
  art.box(-2.55, floorY + 2.28, cz, 0.22, 0.18, 4.3, WOOD);
  art.box(2.55, floorY + 2.28, cz, 0.22, 0.18, 4.3, WOOD);

  // Lower wide tiered terracotta hipped roof (Joglo eaves) built in crisp stepped courses
  const eaveBaseY = floorY + 2.34;
  art.box(0, eaveBaseY + 0.04, cz, 6.8, 0.10, 5.65, ROOF_DARK);
  const lowerRows = 6;
  for (let i = 0; i < lowerRows; i += 1) {
    const t = i / (lowerRows - 1);
    const w = 6.95 - t * 2.95;
    const d = 5.8 - t * 2.75;
    const ry = eaveBaseY + 0.14 + i * 0.20;
    art.box(0, ry, cz, w, 0.22, d, i % 2 ? ROOF : ROOF_LIGHT, 0.96 + 0.04 * (i % 2));
  }

  // Steep upper pyramidal roof crown (Tajug / Joglo peak)
  const upperBaseY = eaveBaseY + lowerRows * 0.20 + 0.12;
  const upperRows = 9;
  for (let i = 0; i < upperRows; i += 1) {
    const t = i / (upperRows - 1);
    const w = 3.85 - t * 2.35;
    const d = 2.95 - t * 2.30;
    const ry = upperBaseY + i * 0.21;
    art.box(0, ry, cz, w, 0.23, d, i % 2 ? ROOF_LIGHT : ROOF, 0.98);
  }

  // Terracotta ridge crest (wuwungan) and decorative finials along top
  const ridgeY = upperBaseY + upperRows * 0.21 + 0.06;
  art.box(0, ridgeY, cz, 1.56, 0.18, 0.32, ROOF_LIGHT);
  for (const fx of [-0.62, 0, 0.62]) {
    art.box(fx, ridgeY + 0.18, cz, 0.14, 0.22, 0.14, ROOF_LIGHT);
  }

  // Four warm glowing hanging lanterns suspended under the front eaves
  for (const lx of [-2.35, -1.15, 1.15, 2.35]) {
    const lz = cz + 2.32;
    art.beam([lx, eaveBaseY, lz], [lx, eaveBaseY - 0.26, lz], 0.02, 0.02, WOOD_DARK, 4);
    art.box(lx, eaveBaseY - 0.28, lz, 0.22, 0.06, 0.22, WOOD_DARK);
    art.box(lx, eaveBaseY - 0.56, lz, 0.20, 0.05, 0.20, WOOD_DARK);
    lanternArt.box(lx, eaveBaseY - 0.42, lz, 0.17, 0.24, 0.17, '#ffda72');
  }
}

/** Traditional Javanese village house (omah kampung) flanking the courtyard. */
function buildVillageHouse(art, x, z, yaw) {
  const y = COURTYARD_Y;
  const local = new Builder();
  // Plinth & plaster walls
  local.box(0, 0.15, 0, 3.8, 0.3, 4.6, STONE);
  local.box(0, 1.25, 0, 3.45, 1.9, 4.2, PLASTER, 0.97);
  // Corner timber posts
  for (const sx of [-1.72, 1.72]) {
    for (const sz of [-2.08, 2.08]) local.box(sx, 1.25, sz, 0.16, 1.92, 0.16, WOOD);
  }
  // Timber doorway & shutters facing inward toward the courtyard
  const faceX = x < 0 ? 1.74 : -1.74;
  local.box(faceX, 1.05, 0.35, 0.08, 1.45, 0.85, WOOD_DARK);
  local.box(faceX, 1.28, -1.05, 0.08, 0.72, 0.72, WOOD);
  // Pitched stepped terracotta roof
  for (let i = 0; i < 6; i += 1) {
    const w = 4.35 - i * 0.62;
    const d = 5.05 - i * 0.32;
    local.box(0, 2.30 + i * 0.24, 0, w, 0.26, d, i % 2 ? ROOF : ROOF_LIGHT);
  }
  local.box(0, 3.74, 0, 0.26, 0.16, 3.25, ROOF_LIGHT);

  // Copy transformed vertices into the shared courtyard builder
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  for (let i = 0; i < local.positions.length; i += 3) {
    const px = local.positions[i];
    const py = local.positions[i + 1];
    const pz = local.positions[i + 2];
    art.positions.push(x + px * cos + pz * sin, y + py, z - px * sin + pz * cos);
    art.colors.push(local.colors[i], local.colors[i + 1], local.colors[i + 2]);
  }
}

/** Plump terracotta water jar (gentong). */
function buildGentong(art, x, z, scale = 1) {
  const y = COURTYARD_Y;
  art.beam([x, y, z], [x, y + 0.22 * scale, z], 0.20 * scale, 0.34 * scale, CLAY, 8);
  art.beam([x, y + 0.22 * scale, z], [x, y + 0.56 * scale, z], 0.34 * scale, 0.30 * scale, CLAY_LIGHT, 8);
  art.beam([x, y + 0.56 * scale, z], [x, y + 0.74 * scale, z], 0.30 * scale, 0.19 * scale, CLAY, 8);
  art.beam([x, y + 0.74 * scale, z], [x, y + 0.84 * scale, z], 0.19 * scale, 0.24 * scale, CLAY_LIGHT, 8);
}

/** Curving tropical coconut palm matching Harbor's low-poly style. */
function buildPalm(art, x, z, scale, leanAngle, seed) {
  const y = COURTYARD_Y;
  const height = 5.2 * scale;
  const lean = 1.05 * scale;
  let prev = [x, y, z];
  for (let i = 1; i <= 6; i += 1) {
    const t = i / 6;
    const pt = [
      x + Math.cos(leanAngle) * lean * t * t,
      y + height * t,
      z + Math.sin(leanAngle) * lean * t * t,
    ];
    const r1 = 0.20 * scale * (1.2 - 0.45 * (t - 1 / 6));
    const r2 = 0.20 * scale * (1.2 - 0.45 * t);
    art.beam(prev, pt, r1, r2, i % 2 ? '#9a724d' : '#85603f', 6);
    prev = pt;
  }

  const top = prev;
  for (let k = 0; k < 7; k += 1) {
    const angle = (k * Math.PI * 2) / 7 + noise(seed, k) * 0.35;
    const len = (2.15 + noise(k, seed) * 0.55) * scale;
    const dir = [Math.cos(angle), 0, Math.sin(angle)];
    const side = [-Math.sin(angle), 0, Math.cos(angle)];
    const pts = [0, 0.35, 0.7, 1].map((u) => [
      top[0] + dir[0] * len * u,
      top[1] + 0.46 * scale * Math.sin(u * Math.PI * 0.9) - 1.15 * scale * u * u,
      top[2] + dir[2] * len * u,
    ]);
    const widths = [0.09, 0.46, 0.34, 0.03].map((w) => w * scale);
    const colour = PALM_LEAVES[k % PALM_LEAVES.length];
    for (let j = 0; j < 3; j += 1) {
      const l0 = along(pts[j], side, widths[j]);
      const r0 = along(pts[j], side, -widths[j]);
      const l1 = along(pts[j + 1], side, widths[j + 1]);
      const r1 = along(pts[j + 1], side, -widths[j + 1]);
      art.quad(l0, r0, r1, l1, colour);
      art.quad(l0, l1, r1, r0, colour, 0.82);
    }
  }
}

/** Faceted tropical banyan tree (beringin) with broad multi-lobed canopy and hanging aerial roots. */
function buildBanyan(art, x, z, scale = 1) {
  const y = COURTYARD_Y;
  // Thick gnarled trunk and main boughs
  art.beam([x, y, z], [x, y + 2.4 * scale, z], 0.48 * scale, 0.32 * scale, '#73533a', 6);
  art.beam([x, y + 1.9 * scale, z], [x - 1.1 * scale, y + 3.2 * scale, z + 0.4 * scale], 0.22 * scale, 0.14 * scale, '#73533a', 5);
  art.beam([x, y + 2.0 * scale, z], [x + 1.15 * scale, y + 3.1 * scale, z - 0.3 * scale], 0.22 * scale, 0.14 * scale, '#73533a', 5);

  // Broad clustered green canopy
  const blobs = [
    [0, 3.6, 0, 1.85, 1.15, 1.7, 0],
    [-1.2, 3.25, 0.45, 1.35, 0.92, 1.25, 1],
    [1.25, 3.2, -0.35, 1.35, 0.92, 1.2, 2],
    [0.2, 4.15, -0.3, 1.3, 0.85, 1.2, 1],
    [-0.6, 3.1, -0.8, 1.1, 0.8, 1.0, 2],
  ];
  for (const [bx, by, bz, rx, ry, rz, ci] of blobs) {
    art.rock(
      x + bx * scale,
      y + by * scale,
      z + bz * scale,
      rx * scale,
      ry * scale,
      rz * scale,
      BANYAN_CROWNS[ci],
      bx + bz,
    );
  }

  // Hanging aerial roots
  for (const [rx, rz] of [[-1.0, 0.45], [-0.65, 0.65], [0.85, 0.35], [1.15, -0.2]]) {
    art.beam(
      [x + rx * scale, y + 2.8 * scale, z + rz * scale],
      [x + rx * scale * 0.95, y + 0.15, z + rz * scale],
      0.035 * scale,
      0.025 * scale,
      '#6b4e37',
      4,
    );
  }
}

/** Small tropical grass/fern tuft tucked beside courtyard walls and pedestals. */
function buildFernTuft(art, x, z, scale = 1) {
  const root = [x, COURTYARD_Y + 0.02, z];
  for (let i = 0; i < 5; i++) {
    const angle = i * 2.4 + x;
    const reach = (0.36 + 0.2 * noise(x, i)) * scale;
    const rise = (0.24 + 0.2 * noise(z, i)) * scale;
    const width = 0.085 * scale;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const spine = [x + dx * reach * 0.54, root[1] + rise, z + dz * reach * 0.54];
    const tip = [x + dx * reach, root[1] + rise * 0.53, z + dz * reach];
    const left = [spine[0] - dz * width, spine[1] - width * 0.45, spine[2] + dx * width];
    const right = [spine[0] + dz * width, left[1], spine[2] - dx * width];
    art.tri(root, left, spine, '#579b3f');
    art.tri(left, tip, spine, '#579b3f');
    art.tri(root, spine, right, '#3d7632');
    art.tri(spine, tip, right, '#3d7632');
  }
}

/** Creates the 3D scene and dynamic handles for the Wilwatikta exhibit. */
function buildWilwatiktaScene() {
  const scene = new Scene();
  const skyTexture = createSkyTexture();
  scene.background = skyTexture ?? new Color('#7ecaf8');

  // Sunny, balanced lighting tuned for ACESFilmicToneMapping without altering the harbor shadow map.
  scene.add(new HemisphereLight('#c4e7ff', '#c97c4b', 1.25));
  const sun = new DirectionalLight('#fff1d4', 2.05);
  sun.position.set(-14, 24, 16);
  scene.add(sun);
  const fill = new DirectionalLight('#b5dcff', 0.52);
  fill.position.set(16, 12, -14);
  scene.add(fill);

  // Warm PointLights for the oil lamps (0 when unlit, glowing warmly when lit) + pendopo eaves warmth.
  const outerLampLight = new PointLight('#ffaa38', 0, 14, 1.5);
  outerLampLight.position.set(0, 2.25, 2.35);
  const innerLampLight = new PointLight('#ffaa38', 0, 14, 1.5);
  innerLampLight.position.set(0, 2.85, -4.75);
  const pendopoLight = new PointLight('#ffc15e', 5.5, 11, 1.6);
  pendopoLight.position.set(0, 3.1, -10.4);
  scene.add(outerLampLight, innerLampLight, pendopoLight);

  const groundArt = new Builder();
  buildGroundAndHorizon(groundArt);

  const gateArt = new Builder();
  buildCandiBentar(gateArt);
  // Outer carved sandstone lamp pedestals flanking the steps
  buildLampPedestal(gateArt, -2.15, 0, 2.35);
  buildLampPedestal(gateArt, 2.15, 0, 2.35);

  const courtyardArt = new Builder();
  const lanternArt = new Builder();
  // Inner courtyard threshold lamp pedestals flanking the sandstone footpath
  buildLampPedestal(courtyardArt, -1.60, COURTYARD_Y, -4.75);
  buildLampPedestal(courtyardArt, 1.60, COURTYARD_Y, -4.75);
  buildCourtyardWalls(courtyardArt);
  buildPendopo(courtyardArt, lanternArt);
  buildVillageHouse(courtyardArt, -6.3, -10.2, 0.16);
  buildVillageHouse(courtyardArt, 6.3, -10.2, -0.16);

  // Terracotta clay jars (gentong)
  buildGentong(courtyardArt, -3.55, -6.2, 1.05);
  buildGentong(courtyardArt, -4.25, -6.6, 0.92);
  buildGentong(courtyardArt, 1.85, -9.6, 1.15);
  buildGentong(courtyardArt, 3.85, -9.1, 0.92);

  // Tropical palms & banyan tree framing the sunlit courtyard
  buildPalm(courtyardArt, -5.0, -11.4, 1.18, 0.55, 1);
  buildPalm(courtyardArt, -3.5, -13.6, 1.0, 0.9, 2);
  buildPalm(courtyardArt, -2.3, -14.2, 0.88, 1.4, 3);
  buildPalm(courtyardArt, 5.4, -10.8, 1.15, 2.55, 4);
  buildBanyan(courtyardArt, 4.3, -14.0, 1.05);

  // Low courtyard foliage tufts
  buildFernTuft(courtyardArt, -2.1, -4.5, 1.0);
  buildFernTuft(courtyardArt, 2.2, -4.5, 0.95);
  buildFernTuft(courtyardArt, -3.0, -9.8, 1.15);
  buildFernTuft(courtyardArt, 3.1, -9.9, 1.0);
  for (const [x, z, scale] of [
    [-8.55, -1.65, 1.45], [-7.95, -1.9, 0.95], [8.4, -1.55, 1.52], [9.05, -1.85, 1.02],
    [-3.5, -5.8, 1.2], [3.35, -5.6, 1.4], [-2.1, -7.1, 1.25], [2.25, -7.8, 1.1],
    [-4.65, -8.6, 1.04], [4.75, -8.4, 0.88],
  ]) buildFernTuft(courtyardArt, x, z, scale);

  const solidMat = new MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.92,
    metalness: 0,
  });
  const cloudMat = new MeshBasicMaterial({ vertexColors: true });
  const lanternMat = new MeshBasicMaterial({ vertexColors: true });

  const groundMesh = new Mesh(groundArt.finish(), solidMat);
  const gateMesh = new Mesh(applyLocalContactShade(gateArt.finish(), 0), solidMat);
  const courtyardMesh = new Mesh(applyLocalContactShade(courtyardArt.finish(), COURTYARD_Y), solidMat);
  const cloudMesh = new Mesh(buildCloudGeometry(), cloudMat);
  const lanternMesh = new Mesh(lanternArt.finish(), lanternMat);
  scene.add(groundMesh, gateMesh, courtyardMesh, cloudMesh, lanternMesh);
  const water = buildCapeWater(groundMesh, {
    level: SEA_LEVEL,
    extent: { width: 170, depth: 120, centerZ: -18 },
    field: { minX: -32, minZ: -38, size: 64, cells: 384, maxDistance: 3 },
    shallow: '#74c5c9', deep: '#439bb9', haze: '#a0d9ee', crestStrength: 0.17,
  });
  scene.add(water.mesh);

  // Dynamic emissive low-poly oil-lamp flames (shared geometries & materials for minimal draw cost)
  const outerFlameGeo = new ConeGeometry(0.16, 0.44, 7);
  const innerFlameGeo = new ConeGeometry(0.085, 0.28, 6);
  const haloGeo = new SphereGeometry(0.28, 8, 6);
  const outerFlameMat = new MeshBasicMaterial({ color: '#ff9a26' });
  const innerFlameMat = new MeshBasicMaterial({ color: '#fff5bf' });
  const haloMat = new MeshBasicMaterial({ color: '#ffc247', transparent: true, opacity: 0.3 });

  const lampSpots = [
    [-2.15, 1.42, 2.35, 0.0],
    [2.15, 1.42, 2.35, 1.7],
    [-1.60, COURTYARD_Y + 1.42, -4.75, 3.1],
    [1.60, COURTYARD_Y + 1.42, -4.75, 4.4],
  ];

  const flames = lampSpots.map(([lx, ly, lz, phaseOffset]) => {
    const group = new Group();
    group.position.set(lx, ly, lz);
    group.visible = false;

    const outer = new Mesh(outerFlameGeo, outerFlameMat);
    outer.position.y = 0.20;
    const inner = new Mesh(innerFlameGeo, innerFlameMat);
    inner.position.y = 0.14;
    const halo = new Mesh(haloGeo, haloMat);
    halo.position.y = 0.18;

    group.add(outer, inner, halo);
    scene.add(group);
    return { group, halo, phaseOffset, inCourtyard: lz < 0 };
  });

  function setLampsLit(outerLit, innerLit, clock, animate) {
    for (const flame of flames) {
      const lit = flame.inCourtyard ? innerLit : outerLit;
      flame.group.visible = lit;
      if (!lit) continue;
      if (animate) {
        const flicker = Math.sin(clock * 11.5 + flame.phaseOffset) * 0.08
          + Math.sin(clock * 19.3 + flame.phaseOffset * 1.7) * 0.05;
        flame.group.scale.set(1 - flicker * 0.35, 1 + flicker, 1 - flicker * 0.35);
        flame.halo.scale.setScalar(1 + flicker * 0.7);
      } else {
        flame.group.scale.set(1, 1, 1);
        flame.halo.scale.setScalar(1);
      }
    }
    const pulse = animate ? Math.sin(clock * 9.5) * 1.2 + Math.sin(clock * 17.1) * 0.6 : 0;
    outerLampLight.intensity = outerLit ? 14 + pulse : 0;
    innerLampLight.intensity = innerLit ? 14 - pulse * 0.8 : 0;
  }

  function dispose() {
    skyTexture?.dispose();
    water.shore.dispose();
    water.mesh.geometry.dispose();
    water.mesh.material.dispose();
    const geometries = new Set([
      groundMesh.geometry,
      gateMesh.geometry,
      courtyardMesh.geometry,
      cloudMesh.geometry,
      lanternMesh.geometry,
      outerFlameGeo,
      innerFlameGeo,
      haloGeo,
    ]);
    const materials = new Set([
      solidMat,
      cloudMat,
      lanternMat,
      outerFlameMat,
      innerFlameMat,
      haloMat,
    ]);
    for (const geo of geometries) geo?.dispose();
    for (const mat of materials) mat?.dispose();
  }

  function updateEnvironment(clock) {
    water.update(clock);
    // Keep the drift within the opening composition on both camera layouts.
    cloudMesh.position.x = Math.sin(clock * 0.10) * 3.2;
  }

  return { scene, setLampsLit, updateEnvironment, dispose };
}

const EXHIBIT_STYLES = `
.wilwatikta-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 9;
}
.wilwatikta-card {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  left: clamp(12px, 3vw, 28px);
  max-width: min(460px, calc(100vw - 24px));
  padding: 10px 14px;
  border-radius: 12px;
  background: #faf7efeb;
  border: 1px solid #1c302a2e;
  box-shadow: 0 4px 16px #1c302a1a;
  color: var(--ink, #1c302a);
  display: grid;
  gap: 5px;
  pointer-events: auto;
}
.wilwatikta-tag {
  margin: 0;
  font: 700 11px/1.3 var(--mono, monospace);
  letter-spacing: 0.095em;
  text-transform: uppercase;
  color: var(--rust, #a73d25);
}
.wilwatikta-intro {
  margin: 0;
  font-size: 14px;
  line-height: 1.42;
  color: var(--ink, #1c302a);
}
.wilwatikta-status {
  margin: 0;
  font-size: 13px;
  line-height: 1.4;
  font-weight: 600;
  color: #365245;
}
.wilwatikta-status:empty {
  display: block;
  margin: 0;
  padding: 0;
}
.wilwatikta-controls {
  position: absolute;
  left: clamp(12px, 3vw, 28px);
  right: 172px;
  bottom: max(12px, env(safe-area-inset-bottom));
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}
.wilwatikta-controls .hud-button,
.wilwatikta-controls .wilwatikta-link {
  pointer-events: auto;
}
.wilwatikta-controls .hud-button:disabled {
  opacity: 0.65;
  cursor: default;
}
.wilwatikta-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 18px;
  border-radius: 22px;
  background: #a5442f;
  color: #fff;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}
.wilwatikta-link:hover {
  background: #8a3523;
}
@media (max-width: 680px) {
  .wilwatikta-card {
    padding: 8px 12px;
  }
  .wilwatikta-intro {
    font-size: 13px;
  }
  .wilwatikta-controls {
    right: clamp(12px, 3vw, 28px);
    bottom: calc(max(12px, env(safe-area-inset-bottom)) + 56px);
  }
}
`;

export function createWilwatiktaExhibit({ reducedMotion = false, onOpenProject } = {}) {
  const { scene, setLampsLit, updateEnvironment, dispose: disposeScene } = buildWilwatiktaScene();

  let state = createGateState();
  let active = false;
  let lastClock = 0;

  // Mounted DOM handles
  let mountedContainer = null;
  let mountedCanvas = null;
  let canvasTapHandler = null;
  let walkButton = null;
  let statusNode = null;
  let announcement = '';

  function syncUi() {
    if (!walkButton || !statusNode) return;
    if (state.phase === 'courtyard') {
      walkButton.textContent = 'Replay';
      walkButton.disabled = false;
      walkButton.setAttribute('aria-label', 'Replay walk through the candi bentar');
    } else if (state.phase === 'walking') {
      walkButton.textContent = 'Walk through';
      walkButton.disabled = true;
      walkButton.setAttribute('aria-label', 'Walking through the candi bentar');
    } else {
      walkButton.textContent = 'Walk through';
      walkButton.disabled = false;
      walkButton.setAttribute('aria-label', 'Walk through the candi bentar into the courtyard');
    }
    statusNode.textContent = announcement;
  }

  function handleWalkAction() {
    if (!active) return;
    if (state.phase === 'walking') return;

    // Under reduced motion, Replay steps back outside so the visitor can revisit both views.
    if (state.phase === 'courtyard' && reducedMotion) {
      state = resetGate();
      announcement = 'Returned to the outer stone steps. The oil lamps are unlit.';
      syncUi();
      return;
    }

    const next = triggerWalkThrough(state, { reducedMotion });
    if (next === state) return;
    state = next;

    if (state.phase === 'courtyard') {
      announcement = 'The entrance and courtyard lamps are lit. You are inside the Majapahit village courtyard facing the pendopo.';
    } else {
      announcement = 'The entrance lamps ignite. Stepping through the candi bentar into the village courtyard…';
    }
    syncUi();
  }

  function unmount() {
    if (mountedCanvas && canvasTapHandler) {
      mountedCanvas.removeEventListener('click', canvasTapHandler);
    }
    if (mountedContainer) {
      mountedContainer.replaceChildren();
    }
    mountedContainer = null;
    mountedCanvas = null;
    canvasTapHandler = null;
    walkButton = null;
    statusNode = null;
  }

  function mount(container, { canvas } = {}) {
    unmount();
    if (!container) return;
    mountedContainer = container;

    const style = document.createElement('style');
    style.textContent = EXHIBIT_STYLES;

    const wrapper = document.createElement('div');
    wrapper.className = 'wilwatikta-hud';

    const card = document.createElement('section');
    card.className = 'wilwatikta-card';
    card.setAttribute('aria-label', 'Wilwatikta exhibit');

    const tag = document.createElement('p');
    tag.className = 'wilwatikta-tag';
    tag.textContent = 'Wilwatikta';

    const intro = document.createElement('p');
    intro.className = 'wilwatikta-intro';
    intro.textContent = INTRO_COPY;

    statusNode = document.createElement('p');
    statusNode.className = 'wilwatikta-status';
    statusNode.setAttribute('role', 'status');
    statusNode.setAttribute('aria-live', 'polite');

    card.append(tag, intro, statusNode);

    const controls = document.createElement('div');
    controls.className = 'wilwatikta-controls';

    walkButton = document.createElement('button');
    walkButton.id = 'wilwatikta-walk';
    walkButton.type = 'button';
    walkButton.className = 'hud-button';
    walkButton.addEventListener('click', handleWalkAction);

    const repoLink = document.createElement('a');
    repoLink.id = 'wilwatikta-explore-repo';
    repoLink.className = 'wilwatikta-link';
    repoLink.href = REPO_URL;
    repoLink.target = '_blank';
    repoLink.rel = 'noopener noreferrer';
    repoLink.textContent = 'Explore Wilwatikta ↗';
    repoLink.setAttribute('aria-label', 'Explore Wilwatikta repository on GitHub (opens in a new tab)');

    const projectBtn = document.createElement('button');
    projectBtn.id = 'wilwatikta-project';
    projectBtn.type = 'button';
    projectBtn.className = 'hud-button quiet';
    projectBtn.textContent = 'Explore the project';
    projectBtn.setAttribute('aria-label', 'Explore the Wilwatikta project details');
    projectBtn.addEventListener('click', () => onOpenProject?.('wilwatikta'));

    controls.append(walkButton, repoLink, projectBtn);
    wrapper.append(card, controls);
    container.replaceChildren(style, wrapper);

    if (canvas) {
      mountedCanvas = canvas;
      canvasTapHandler = (event) => {
        if (event.target === canvas && active && state.phase === 'outside') {
          handleWalkAction();
        }
      };
      canvas.addEventListener('click', canvasTapHandler);
    }

    syncUi();
  }

  function enter() {
    active = true;
    state = resetGate();
    announcement = '';
    syncUi();
  }

  function exit() {
    active = false;
    if (state.phase === 'walking') {
      state = resetGate();
      announcement = '';
      syncUi();
    }
  }

  function update(dt, clock = 0) {
    if (!active) return;
    lastClock = clock;
    if (!reducedMotion) updateEnvironment(clock);

    const prevPhase = state.phase;
    if (state.phase === 'walking') {
      state = stepGate(state, dt);
      if (prevPhase !== 'courtyard' && state.phase === 'courtyard') {
        announcement = 'The entrance and courtyard lamps are lit. You are inside the Majapahit village courtyard facing the pendopo.';
        syncUi();
      }
    }
  }

  function render(renderer, camera) {
    const aspect = Math.max(0.35, camera.aspect || 1);
    const fovRad = ((camera.fov || 50) * Math.PI) / 180;
    const tanHalfH = Math.max(0.22, aspect * Math.tan(fovRad / 2));

    // Outside framing: step back on portrait screens so both red-brick towers and both lamps fit cleanly.
    const startZ = Math.min(19.5, Math.max(14.6, 4.75 / tanHalfH));
    const startY = aspect < 1 ? 4.25 : 4.1;
    const startLookY = 4.35;
    const startLookZ = -2.0;

    // Courtyard framing: glide forward between the brick inner walls to reveal glowing lamps & pendopo.
    const endZ = -1.85;
    const endY = aspect < 1 ? 2.75 : 2.55;
    const endLookY = aspect < 1 ? 3.35 : 2.85;
    const endLookZ = -12.6;

    const p = state.walkProgress;
    const stepLift = Math.sin(p * Math.PI) * 0.25;

    camera.position.set(
      0,
      startY + (endY - startY) * p + stepLift,
      startZ + (endZ - startZ) * p,
    );
    camera.lookAt(
      0,
      startLookY + (endLookY - startLookY) * p,
      startLookZ + (endLookZ - startLookZ) * p,
    );
    // The courtyard lamps ignite as the eye crosses the center of the gate.
    setLampsLit(state.lampsLit, state.lampsLit && camera.position.z <= 0, lastClock, !reducedMotion);
    renderer.render(scene, camera);
  }

  function snapshot() {
    return {
      phase: state.phase,
      lampsLit: state.lampsLit,
      walkProgress: state.walkProgress,
    };
  }

  function dispose() {
    unmount();
    active = false;
    disposeScene();
  }

  return {
    id: 'wilwatikta',
    projectId: 'wilwatikta',
    scene,
    mount,
    unmount,
    enter,
    exit,
    update,
    render,
    snapshot,
    dispose,
  };
}
