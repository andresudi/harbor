import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARCH, PIERS, PLACES, SEA_STACK, TERRACES } from '../../game/island.js';
import { applyContactShade } from './chunks.js';
import { Builder, noise } from './primitives.js';
import { buildShack, windowFrame } from './shack.js';
import { lookoutParts } from './lookoutMesh.js';

const GLOW = '#ffcf7a';
const TRIM = '#f2e8d5';
const WOOD = '#86563e';
const DECK = '#a5774f';
const RED = '#c8423a';
const BRICK = '#a5442f';
const BRICK_LIGHT = '#c96a4c';
const ROCKS = ['#bb693c', '#cb7849', '#b7673e', '#c26f40'];
export const WORKSHOP_LANTERN_POSITION = [-3.3, 3.05, -25.7];

/** One landmark is one part: its pieces are shaded on their own ground, then merged. */
function landmark(name, pieces, glowArt, placement) {
  const solids = pieces.filter(Boolean).map(({ geometry, ground }) => {
    if (ground !== undefined) geometry.userData.ground = ground;
    return applyContactShade(geometry);
  });
  const solid = mergeGeometries(solids);
  solid.userData.shaded = true;
  const glow = glowArt ? glowArt.finish(...placement) : null;
  return { name, solid, glow };
}

/** Planks across a pier rectangle, with posts down into the water. */
export function pierDeck({ minX, maxX, minZ, maxZ }, top = 1) {
  const art = new Builder();
  const alongX = maxX - minX >= maxZ - minZ;
  const length = alongX ? maxX - minX : maxZ - minZ;
  const span = alongX ? maxZ - minZ : maxX - minX;
  const count = Math.ceil(length / 0.32);
  for (let i = 0; i < count; i += 1) {
    const u = (alongX ? minX : minZ) + (i + 0.5) * length / count;
    const shade = 0.88 + 0.16 * noise(i, minX);
    if (alongX) art.box(u, top - 0.06, (minZ + maxZ) / 2, length / count - 0.03, 0.12, span, DECK, shade);
    else art.box((minX + maxX) / 2, top - 0.06, u, span, 0.12, length / count - 0.03, DECK, shade);
  }
  for (let u = 0.3; u <= length - 0.2; u += 1.5) {
    for (const side of [0.15, span - 0.15]) {
      const x = alongX ? minX + u : minX + side;
      const z = alongX ? minZ + side : minZ + u;
      art.beam([x, -1.5, z], [x, top + 0.25, z], 0.13, 0.12, WOOD, 6);
    }
  }
  return art;
}

function workshop() {
  const place = PLACES.workshop;
  const ground = TERRACES[place.level].height;
  const angle = Math.PI / 4; // faces the bay mouth and the camera
  const house = {
    x: place.x, z: place.z, width: 6, depth: 5, height: 4, angle, level: place.level, wall: 3, roof: 3,
    roofKind: 'tin', wallColor: '#efe3c4', roofColor: '#b5523b', shutterColor: '#3d5a80',
    extras: { ladder: false, lifeRing: true, tank: true, laundry: false, flowerBox: true, stilts: false },
  };
  const { solid } = buildShack(house);
  const glow = new Builder();
  glow.box(-6 * 0.2, 4 * 0.57, 2.5 + 0.17, 0.8, 0.72, 0.02, GLOW); // front window, warm inside
  glow.box(3 + 0.17, 4 * 0.55, -0.08, 0.02, 0.72, 0.8, GLOW); // side window
  glow.box(6 * 0.28, 2.3, 2.5 + 0.28, 0.24, 0.24, 0.24, GLOW); // lamp over the door
  const pier = pierDeck(PIERS.find((p) => p.name === 'workshop-pier'));
  pier.beam([-3.3, 1, -25.7], [-3.3, 2.9, -25.7], 0.05, 0.05, '#2b3440', 5); // lamp post at the pier's end
  const pierGlow = new Builder();
  pierGlow.rock(...WORKSHOP_LANTERN_POSITION, 0.2, 0.22, 0.2, GLOW);
  const glowGeometry = mergeGeometries([glow.finish(place.x, ground, place.z, angle), pierGlow.finish()]);
  return {
    name: 'workshop',
    solid: (() => {
      const merged = mergeGeometries([applyContactShade(solid), applyContactShade(pier.finish())]);
      merged.userData.shaded = true;
      return merged;
    })(),
    glow: glowGeometry,
  };
}

function andreHouse() {
  const place = PLACES.house;
  const ground = TERRACES[place.level].height;
  const w = 5.4, d = 4.2, h = 5.4;
  const { solid } = buildShack({
    x: place.x, z: place.z, width: w, depth: d, height: h, angle: 0, level: place.level, wall: 3, roof: 2,
    roofKind: 'plank', wallColor: '#e0b84f', roofColor: '#3d5a80', shutterColor: '#d9534f',
    extras: { ladder: false, lifeRing: false, tank: true, laundry: false, flowerBox: true, stilts: false },
  });
  // Upper storey: two windows over a balcony that runs the width of the front.
  const art = new Builder();
  for (const x of [-1.35, 1.35]) windowFrame(art, x, 4.25, d / 2 + 0.052, false, '#d9534f');
  const front = d / 2, balcony = 1.1;
  art.box(0, 2.85, front + balcony / 2, w + 0.2, 0.14, balcony, DECK);
  for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 6) art.beam([x, 2.92, front + balcony - 0.08], [x, 3.75, front + balcony - 0.08], 0.04, 0.04, TRIM, 4);
  art.box(0, 3.75, front + balcony - 0.08, w + 0.1, 0.08, 0.08, TRIM);
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) art.beam([x, 0, front + balcony - 0.1], [x, 2.8, front + balcony - 0.1], 0.08, 0.08, WOOD, 5);
  art.box(0, 2.66, front + 0.05, w + 0.1, 0.16, 0.12, '#3d5a80'); // floor band between the storeys
  const glow = new Builder();
  for (const x of [-1.35, 1.35]) glow.box(x, 4.25, front + 0.17, 0.8, 0.72, 0.02, GLOW);
  glow.rock(1.9, 3.35, front + 0.85, 0.16, 0.22, 0.16, GLOW); // balcony lantern
  return landmark('house', [
    { geometry: solid },
    { geometry: art.finish(place.x, ground, place.z, 0), ground },
  ], glow, [place.x, ground, place.z, 0]);
}

function lighthouse() {
  const place = PLACES.lighthouse;
  const ground = TERRACES[place.level].height;
  const art = new Builder();
  art.rock(0, 0.1, 0, 3.4, 1.7, 3.1, ROCKS[0], 0.3);
  art.rock(1.9, -0.2, 1.4, 1.8, 1.1, 1.5, ROCKS[1], 1.2);
  art.rock(-1.8, -0.3, 1.2, 1.5, 0.9, 1.3, ROCKS[2], 2.1);
  const bands = 5, bottom = 1.4, top = 10.4;
  for (let i = 0; i < bands; i += 1) {
    const y0 = bottom + (top - bottom) * i / bands, y1 = bottom + (top - bottom) * (i + 1) / bands;
    const r0 = 1.6 - 0.5 * i / bands, r1 = 1.6 - 0.5 * (i + 1) / bands;
    art.beam([0, y0, 0], [0, y1, 0], r0, r1, i % 2 ? RED : TRIM, 8);
  }
  art.box(0, 2.3, 1.48, 0.7, 1.4, 0.16, '#54736e'); // door
  for (const y of [5.2, 8.1]) art.box(0, y, 1.3 - (y - 1.4) * 0.055, 0.4, 0.55, 0.12, '#2b3440');
  art.beam([0, top, 0], [0, top + 0.22, 0], 1.55, 1.55, '#3b3f46', 12); // gallery floor
  for (let i = 0; i < 12; i += 1) {
    const a = i * Math.PI / 6;
    art.beam([1.42 * Math.cos(a), top + 0.22, 1.42 * Math.sin(a)], [1.42 * Math.cos(a), top + 0.8, 1.42 * Math.sin(a)], 0.03, 0.03, '#3b3f46', 3);
  }
  art.beam([0, top + 0.78, 0], [0, top + 0.84, 0], 1.45, 1.45, '#3b3f46', 12);
  for (let i = 0; i < 8; i += 1) {
    const a = i * Math.PI / 4 + Math.PI / 8;
    art.beam([0.9 * Math.cos(a), top + 0.22, 0.9 * Math.sin(a)], [0.9 * Math.cos(a), top + 1.5, 0.9 * Math.sin(a)], 0.04, 0.04, '#3b3f46', 3);
  }
  art.beam([0, top + 1.5, 0], [0, top + 2.6, 0], 1.05, 0.06, RED, 8);
  art.rock(0, top + 2.7, 0, 0.16, 0.16, 0.16, '#3b3f46');
  const glow = new Builder();
  glow.beam([0, top + 0.22, 0], [0, top + 1.5, 0], 0.86, 0.86, GLOW, 8);
  return landmark('lighthouse', [{ geometry: art.finish(place.x, ground, place.z, 0), ground }],
    glow, [place.x, ground, place.z, 0]);
}

/** A Majapahit-style split gate (candi bentar): two stepped brick halves with a straight cut between them. */
function gate() {
  const place = PLACES.gate;
  const ground = TERRACES[place.level].height;
  const art = new Builder();
  const tiers = [[2.4, 1.6, 2.4], [2.05, 1.3, 2.1], [1.7, 1.1, 1.8], [1.35, 1.0, 1.5]]; // width, height, depth
  const gap = 0.8; // half the opening
  for (const side of [-1, 1]) {
    let y = 0;
    tiers.forEach(([w, h, d], i) => {
      const cx = side * (gap + w / 2);
      art.box(cx, y + h / 2, 0, w, h, d, BRICK, 0.9 + 0.1 * noise(i, side));
      for (let line = y + 0.33; line < y + h - 0.2; line += 0.33) {
        art.box(cx, line, d / 2 + 0.005, w - 0.06, 0.035, 0.02, '#7c2f20');
      }
      art.box(cx + side * 0.04, y + h - 0.06, 0, w + 0.14, 0.12, d + 0.14, BRICK_LIGHT);
      y += h;
    });
    art.box(side * (gap + 0.55), y + 0.4, 0, 0.7, 0.8, 0.7, BRICK_LIGHT);
    art.rock(side * (gap + 0.55), y + 0.95, 0, 0.28, 0.3, 0.28, BRICK);
  }
  art.box(0, 0.12, 1.75, 6.8, 0.24, 1.2, '#c9a27e'); // stone apron in front
  art.box(0, 0.06, 2.9, 6.2, 0.12, 1.1, '#c9a27e', 0.92);
  return landmark('gate', [{ geometry: art.finish(place.x, ground, place.z, 0), ground }], null);
}

/** A scale model of a vertical-lift bridge on a table at the end of the pier. */
function ampera() {
  const pier = PIERS.find((p) => p.name === 'ampera-pier');
  const deckTop = 1;
  const x = 11.6, z = (pier.minZ + pier.maxZ) / 2;
  const art = new Builder();
  art.box(0, deckTop + 0.85, 0, 3.8, 0.12, 1.4, WOOD); // table top
  for (const sx of [-1.7, 1.7]) for (const sz of [-0.55, 0.55]) art.box(sx, deckTop + 0.4, sz, 0.12, 0.8, 0.12, WOOD);
  const top = deckTop + 0.91;
  art.box(-1.45, top + 0.08, 0, 0.9, 0.16, 1.3, '#e6c08a'); // banks
  art.box(1.45, top + 0.08, 0, 0.9, 0.16, 1.3, '#e6c08a');
  art.box(0, top + 0.03, 0, 2.0, 0.06, 1.3, '#4f9bd6'); // the river
  for (const sx of [-0.62, 0.62]) {
    for (const sz of [-0.28, 0.28]) art.box(sx, top + 0.9, sz, 0.16, 1.6, 0.16, '#b3392b');
    for (const y of [top + 0.95, top + 1.62]) art.box(sx, y, 0, 0.16, 0.12, 0.72, '#b3392b');
    art.box(sx, top + 1.78, 0, 0.3, 0.2, 0.36, '#7c8288'); // counterweight
  }
  art.box(-1.3, top + 0.5, 0, 1.2, 0.1, 0.46, '#b3392b'); // approach spans
  art.box(1.3, top + 0.5, 0, 1.2, 0.1, 0.46, '#b3392b');
  art.box(0, top + 0.5, 0, 1.12, 0.1, 0.46, '#d0563f'); // the lifting span, lowered
  art.rock(0.1, top + 0.1, 0.35, 0.22, 0.08, 0.1, '#f2e8d5'); // a tiny boat on the river
  const deck = pierDeck(pier, deckTop);
  return landmark('ampera', [
    { geometry: art.finish(x, 0, z, 0), ground: deckTop },
    { geometry: deck.finish() },
  ], null);
}

/** A rock arch from the island's east shore onto the sea stack, high enough to sail under. */
function arch() {
  const [x1, z] = ARCH.from;
  const [x2] = ARCH.to;
  const art = new Builder();
  for (let i = 0; i < 5; i += 1) {
    art.rock(x1 - 1.2 + noise(i, 1) * 0.6, 1.4 + i * 1.6, z + (noise(i, 2) - 0.5), 1.9, 1.3, 2.0, ROCKS[i % ROCKS.length], i);
  }
  const steps = 18, start = x1 - 1.2, end = x2 + 2.5;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = start + (end - start) * t;
    const y = ARCH.height + 0.6 + 1.4 * Math.sin(Math.PI * t);
    const wobble = noise(i, 9) - 0.5;
    art.rock(x, y, z + 0.4 * wobble, 1.35, 1.25, 1.9, ROCKS[i % ROCKS.length], i * 0.7);
    art.rock(x + 0.3, y + 0.75, z - 0.55 + 0.3 * wobble, 1.0, 0.7, 1.1, ROCKS[(i + 2) % ROCKS.length], i * 1.3);
    if (i % 3 === 1) art.rock(x, y - 0.85, z + 0.6, 0.8, 0.6, 0.9, ROCKS[(i + 1) % ROCKS.length], i);
  }
  // A few bushes on top of the stack.
  for (const [bx, bz, r] of [[47, -44, 1.2], [48.5, -41, 0.9], [46, -39.5, 0.8]]) {
    art.rock(bx, SEA_STACK.height + r * 0.6, bz, r, r * 0.8, r, ['#3f9d55', '#6cbf4f', '#2f7d4a'][Math.floor(r * 3) % 3], r);
  }
  return landmark('arch', [{ geometry: art.finish() }], null);
}

function lookout() {
  const { pieces, glow, glowAt } = lookoutParts();
  return landmark('lookout', pieces, glow, glowAt);
}

const BUILDERS = { workshop, house: andreHouse, lighthouse, gate, ampera, arch, lookout };

export function buildLandmark(name) {
  return BUILDERS[name]();
}
