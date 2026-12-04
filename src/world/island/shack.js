import { TERRACES } from '../../game/island.js';
import { Builder, noise } from './primitives.js';

export const WALLS = ['#d9534f', '#3f6fb5', '#4fa3a5', '#e0b84f', '#8a64b8', '#8fcfb0'];
export const ROOFS = ['#e07a5f', '#2a9d8f', '#3d5a80', '#b5523b'];
const TRIM = '#f2e8d5';
const WOOD = '#86563e';
const GLASS = '#293e49';
const clothes = ['#f3c859', '#fbede1', '#369ca7', '#e86458'];

export function windowFrame(art, cx, cy, cz, side, shutters) {
  const angle = side ? Math.PI / 2 : 0;
  function piece(u, y, d, w, h, thick, paint, turn = 0) {
    art.box(cx + (side ? d : u), cy + y, cz + (side ? -u : d), w, h, thick, paint, 1, angle + turn);
  }
  piece(0, 0, 0, 1.06, 0.98, 0.11, TRIM);
  piece(0, 0, 0.075, 0.85, 0.76, 0.06, GLASS);
  piece(0, -0.47, 0.04, 1.2, 0.12, 0.3, TRIM);
  piece(0, 0, 0.12, 0.065, 0.8, 0.04, TRIM);
  piece(0, 0.07, 0.12, 0.89, 0.045, 0.04, TRIM);
  for (const dir of [-1, 1]) {
    piece(dir * 0.7, 0, 0.13, 0.4, 0.84, 0.07, shutters, dir * 0.5);
    for (const y of [-0.22, 0.22]) piece(dir * 0.7, y, 0.18, 0.38, 0.07, 0.07, TRIM, dir * 0.5);
  }
}

function ring(art, x, y, z) {
  const radius = 0.3, count = 12;
  const point = i => [x + radius * Math.cos(i * 2 * Math.PI / count), y + radius * Math.sin(i * 2 * Math.PI / count), z];
  for (let i = 0; i < count; i++) art.beam(point(i), point(i + 1), 0.09, 0.09, i % 3 ? '#d95238' : TRIM, 5);
}

function roof(art, w, d, h, wall, paint, roofKind, seed) {
  const width = w / 2 + 0.34, depth = d / 2 + 0.34;
  const pitch = 0.32 + noise(seed, 1) * 0.08, ridge = h + w * 0.5 * pitch;
  for (const dir of [-1, 1]) {
    const z = dir * d / 2;
    const a = [-w / 2, h, z], b = [w / 2, h, z], c = [0, ridge, z];
    if (dir > 0) art.tri(a, b, c, wall);
    else art.tri(b, a, c, wall);
  }
  const strips = Math.ceil(depth * 2 / (roofKind === 'tin' ? 0.18 : 0.3));
  const eave = ridge - width * pitch;
  for (const dir of [-1, 1]) {
    const outerX = dir * width;
    for (let i = 0; i < strips; i++) {
      const za = -depth + depth * 2 * i / strips, zb = za + depth * 2 / strips;
      const bump = j => roofKind === 'tin' && j % 2 ? 0.052 : 0;
      const a = [0, ridge + bump(i), za], b = [outerX, eave + bump(i), za];
      const c = [outerX, eave + bump(i + 1), zb], d = [0, ridge + bump(i + 1), zb];
      const bright = 0.91 + 0.13 * noise(Math.floor(i / (roofKind === 'tin' ? 5 : 1)), seed);
      if (dir > 0) art.quad(a, d, c, b, paint, bright);
      else art.quad(a, b, c, d, paint, bright);
    }
    art.box(outerX, eave - 0.055, 0, 0.115, 0.15, depth * 2 + 0.035, paint, 0.8);
    for (const z of [-depth, depth]) art.beam([0, ridge, z], [outerX, eave, z], 0.105, 0.105, TRIM, 4);
  }
  art.beam([0, ridge + 0.035, -depth], [0, ridge + 0.035, depth], 0.09, 0.09, paint, 6);
  return ridge;
}

export function buildShack(house) {
  const { x, z, width: w, depth: d, height: h, angle, extras } = house;
  const art = new Builder();
  const wall = house.wallColor ?? WALLS[house.wall], roofColor = house.roofColor ?? ROOFS[house.roof];
  const trimColor = house.shutterColor ?? ROOFS[(house.wall + 1) % ROOFS.length];
  const ground = house.ground ?? TERRACES[house.level].height;
  const seed = x + 2 * z;
  art.box(0, 0.13, 0, w + 0.12, 0.26, d + 0.12, '#5b4439');
  art.box(0, h / 2, 0, w - 0.035, h, d - 0.035, '#563e35');
  for (const dir of [-1, 1]) {
    const countX = Math.ceil(w / 0.4), countZ = Math.ceil(d / 0.4);
    for (let i = 0; i < countX; i++) {
      const offset = (i + 0.5) * w / countX - w / 2;
      art.box(offset, h / 2, dir * d / 2, w / countX - 0.018, h, 0.075, wall, 0.94 + 0.12 * noise(seed, i));
    }
    for (let i = 0; i < countZ; i++) {
      const offset = (i + 0.5) * d / countZ - d / 2;
      art.box(dir * w / 2, h / 2, offset, 0.075, h, d / countZ - 0.018, wall, 0.94 + 0.12 * noise(i, seed));
    }
    for (const end of [-1, 1]) art.box(dir * w / 2, h / 2, end * d / 2, 0.14, h, 0.14, TRIM);
  }
  const front = d / 2, door = w * 0.28, win = -w * 0.2;
  windowFrame(art, win, h * 0.57, front + 0.052, false, trimColor);
  windowFrame(art, w / 2 + 0.052, h * 0.55, -0.08, true, trimColor);
  art.box(door, 0.99, front + 0.06, 0.94, 1.98, 0.12, TRIM);
  art.box(door, 0.95, front + 0.14, 0.76, 1.84, 0.08, '#54736e');
  art.box(door, 1.43, front + 0.192, 0.48, 0.48, 0.03, GLASS);
  art.box(door - 0.23, 0.8, front + 0.22, 0.08, 0.08, 0.1, '#edbd68');
  art.box(door, 0.12, front + 0.3, 1.22, 0.24, 0.58, WOOD);
  const ridge = roof(art, w, d, h, wall, roofColor, house.roofKind, seed);
  if (extras.ladder) {
    const lx = -w / 2 - 0.12;
    for (const offset of [-0.24, 0.24]) art.beam([lx - 0.22, 0, offset], [lx, h + 0.15, offset], 0.055, 0.055, WOOD, 5);
    for (let y = 0.22; y < h; y += 0.33) art.box(lx - (1 - y / h) * 0.22, y, 0, 0.1, 0.08, 0.55, '#c79d6d');
  }
  if (extras.lifeRing) ring(art, w / 2 + 0.008, h * 0.78, front + 0.13);
  if (extras.tank) {
    const tx = w * 0.19, tz = -d * 0.2, y = ridge - 0.18;
    art.beam([tx, y - 0.18, tz], [tx, y + 0.78, tz], 0.35, 0.35, '#749798', 9);
    for (const ringY of [y + 0.12, y + 0.63]) art.beam([tx, ringY, tz], [tx, ringY + 0.07, tz], 0.37, 0.37, '#405658', 9);
    art.beam([tx, y + 0.78, tz], [tx, y + 0.89, tz], 0.38, 0.18, '#acc1b3', 9);
  }
  if (extras.laundry) {
    const lineZ = front + 0.69, lineY = 2.5;
    for (const s of [-1, 1]) art.beam([s * w * 0.47, 0, lineZ], [s * w * 0.47, lineY + 0.08, lineZ], 0.05, 0.035, WOOD, 5);
    for (const s of [-1, 1]) art.beam([s * w * 0.47, lineY, lineZ], [0, lineY - 0.16, lineZ], 0.025, 0.025, '#604e44', 4);
    for (let i = 0; i < 4; i++) {
      const offset = (i - 1.5) * w * 0.20, length = 0.48 + noise(i, seed) * 0.35;
      art.box(offset, lineY - 0.14 - length / 2 + Math.abs(offset) * 0.06, lineZ, w * 0.15, length, 0.04, clothes[i], 1, (i - 1.5) * 0.06);
    }
  }
  if (extras.flowerBox) {
    art.box(win, h * 0.57 - 0.68, front + 0.19, 1.19, 0.26, 0.36, '#9b663f');
    for (let i = 0; i < 5; i++) {
      art.rock(win + (i - 2) * 0.19, h * 0.57 - 0.49, front + 0.2, 0.15, 0.18, 0.14, '#548652', i);
      art.rock(win + (i - 2) * 0.19, h * 0.57 - 0.35, front + 0.22, 0.09, 0.09, 0.1, i % 2 ? '#ff9774' : '#f7d353');
    }
  }
  if (extras.stilts) {
    // A plank porch that juts out over the terrace's edge on posts reaching the level below.
    const lower = house.level ? TERRACES[house.level - 1].height - ground : -2;
    const reach = 1.3, deckZ = front + reach / 2;
    for (let i = 0; i < Math.ceil(w / 0.3); i += 1) {
      const offset = (i + 0.5) * w / Math.ceil(w / 0.3) - w / 2;
      art.box(offset, 0.22, deckZ, w / Math.ceil(w / 0.3) - 0.025, 0.09, reach, '#a5774f', 0.9 + 0.14 * noise(i, seed));
    }
    for (const sx of [-1, 0, 1]) {
      const px = sx * (w / 2 - 0.15);
      art.beam([px, lower, front + reach - 0.12], [px, 0.2, front + reach - 0.12], 0.09, 0.08, WOOD, 5);
      art.beam([px, 0.27, front + reach - 0.08], [px, 1.05, front + reach - 0.08], 0.05, 0.045, WOOD, 4);
    }
    art.box(0, 1.02, front + reach - 0.08, w - 0.2, 0.07, 0.07, WOOD);
    art.box(0, 0.66, front + reach - 0.08, w - 0.2, 0.05, 0.05, WOOD);
    art.beam([-w / 2 + 0.15, 0.1, front + reach - 0.12], [w / 2 - 0.15, lower * 0.55, front + reach - 0.12], 0.04, 0.04, WOOD, 4);
  }
  const solid = art.finish(x, ground, z, angle);
  solid.userData.ground = ground;
  return { solid, glow: null };
}
