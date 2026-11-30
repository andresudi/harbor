import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, Mesh, MeshLambertMaterial,
} from 'three';
import { sailDepth, sailSwing } from '../game/sailWind.js';
import { Builder } from './island/primitives.js';

const TEAK = '#6a4128';
const GOLD = '#e0ab43';
const DECK = '#c79a66';
const SPAR = '#7a5238';
const CLOTH = ['#c8452c', '#b33b25']; // neighbouring cloths of the sail, so its seams show
const MAST_X = 0.15;
// The sail in its own frame: x across the boat, y up, z toward the bow.
const SAIL = { width: 2.3, top: 3.3, foot: 1.05, columns: 8, rows: 6, ahead: 0.1 };

// Hull ribs from stern to bow: x, half beam, gunwale height, keel height. Both ends sweep up.
const RIBS = [
  [-1.9, 0.2, 1.22, 0.45],
  [-1.5, 0.52, 0.92, -0.05],
  [-0.75, 0.68, 0.6, -0.18],
  [0.2, 0.7, 0.54, -0.18],
  [1.0, 0.52, 0.62, -0.12],
  [1.55, 0.26, 0.86, 0.14],
  [1.95, 0.04, 1.24, 0.62],
];
const STRAKE = 0.15; // height of the gold band under the gunwale
const BULWARK = 0.2; // how far the gunwale stands above the deck

function gunwaleAt(x) {
  for (let i = 1; i < RIBS.length; i++) {
    const [x0, , h0] = RIBS[i - 1], [x1, , h1] = RIBS[i];
    if (x <= x1) return h0 + (h1 - h0) * Math.max(0, (x - x0) / (x1 - x0));
  }
  return RIBS.at(-1)[2];
}
const deckAt = (x) => gunwaleAt(x) - BULWARK;

function hull(art) {
  // One side of a rib, from the gunwale down: gold band, turn of the bilge, keel.
  const rib = ([x, beam, gunwale, keel], side) => [
    [x, gunwale, side * beam],
    [x, gunwale - STRAKE, side * beam * 0.985],
    [x, keel + (gunwale - keel) * 0.32, side * beam * 0.7],
    [x, keel, 0],
  ];
  const paints = [GOLD, TEAK, TEAK];
  const shades = [1, 1, 0.8];
  for (let i = 1; i < RIBS.length; i++) {
    for (const side of [-1, 1]) {
      const a = rib(RIBS[i - 1], side), b = rib(RIBS[i], side);
      for (let k = 1; k < a.length; k++) art.quad(a[k - 1], b[k - 1], b[k], a[k], paints[k - 1], shades[k - 1]);
    }
    const [x0, beam0] = RIBS[i - 1], [x1, beam1] = RIBS[i];
    art.quad([x0, deckAt(x0), beam0 * 0.92], [x1, deckAt(x1), beam1 * 0.92],
      [x1, deckAt(x1), -beam1 * 0.92], [x0, deckAt(x0), -beam0 * 0.92], DECK);
  }
  for (const end of [RIBS[0], RIBS.at(-1)]) {
    const port = rib(end, 1), starboard = rib(end, -1);
    for (let k = 1; k < port.length; k++) art.quad(port[k - 1], starboard[k - 1], starboard[k], port[k], paints[k - 1], 0.9);
  }
  art.beam([1.93, 1.16, 0], [2.1, 1.62, 0], 0.07, 0.04, TEAK, 5); // stem post
  art.beam([-1.88, 1.14, 0], [-2.04, 1.52, 0], 0.08, 0.05, TEAK, 5); // stern post
  art.box(0.78, deckAt(0.78) + 0.03, 0, 0.5, 0.06, 0.46, '#8a5a3a'); // cargo hatch
}

/** Two steering oars, one on each quarter, as a jung carried instead of a rudder. */
function steeringOars(art) {
  for (const side of [-1, 1]) {
    art.beam([-1.08, deckAt(-1.08) + 0.6, side * 0.28], [-1.74, 0.06, side * 0.42], 0.035, 0.035, SPAR, 5);
    art.beam([-1.69, 0.13, side * 0.41], [-1.88, -0.24, side * 0.44], 0.07, 0.1, SPAR, 4);
  }
}

/** The skipper: a plain present-day figure standing at the starboard oar. */
function skipper(art, x, z) {
  const deck = deckAt(x);
  const shirt = '#f3ead8';
  art.box(x, deck + 0.17, z, 0.15, 0.34, 0.2, '#2f3a4a');
  art.box(x, deck + 0.5, z, 0.17, 0.32, 0.27, shirt);
  art.box(x, deck + 0.75, z, 0.16, 0.17, 0.16, '#c98f62');
  art.box(x - 0.01, deck + 0.85, z, 0.18, 0.06, 0.18, '#2a1c14');
  art.beam([x, deck + 0.6, z + 0.14], [x - 0.02, deck + 0.42, z + 0.24], 0.045, 0.04, shirt, 4);
  art.beam([x, deck + 0.6, z - 0.14], [x + 0.06, deck + 0.36, z - 0.2], 0.045, 0.04, shirt, 4);
}

/**
 * One large square sail, flat, in its own frame. Each vertex remembers where on the cloth it
 * sits (u across, v down from the yard) so the wind can move it every frame.
 */
function squareSail() {
  const { width, top, foot, columns, rows, ahead } = SAIL;
  const count = columns * rows * 6;
  const position = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const color = new BufferAttribute(new Float32Array(count * 3), 3);
  const cloth = new Float32Array(count * 2);
  const paint = CLOTH.map((hex) => new Color(hex));
  let n = 0;
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
        const u = (i + di) / columns * 2 - 1, v = (j + dj) / rows;
        position.setXYZ(n, u * width / 2, top - v * (top - foot), ahead);
        color.setXYZ(n, paint[i % 2].r, paint[i % 2].g, paint[i % 2].b);
        cloth.set([u, v], n * 2);
        n++;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', color);
  geometry.computeVertexNormals();
  return { geometry, position, cloth, count };
}

/** The yard the sail hangs from, and the two sheets that tie its lower corners down aft. */
function yardAndSheets() {
  const art = new Builder();
  const { width, top, foot, ahead } = SAIL;
  art.beam([-width / 2 - 0.15, top, ahead - 0.04], [width / 2 + 0.15, top, ahead - 0.04], 0.045, 0.045, SPAR, 5);
  for (const side of [-1, 1]) {
    art.beam([side * width / 2, foot, ahead], [side * 0.56, deckAt(-0.9) + 0.18, -0.9 - MAST_X], 0.014, 0.014, '#d8c39a', 3);
  }
  return art.finish();
}

/**
 * The player's boat: a jung-style hull under one large square sail, 3.9 units long, bow along
 * +x, waterline at y = 0. `userData.blowSail({ clock, fill, reducedMotion })` moves the cloth
 * for the current moment (see game/sailWind.js).
 */
export function buildBoat({ bell = false } = {}) {
  const boat = new Group();
  boat.name = 'boat';
  const painted = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  // A little glow of its own keeps the sail red on the side turned away from the sun.
  const cloth = new MeshLambertMaterial({
    vertexColors: true, flatShading: true, side: DoubleSide, emissive: '#7a2416', emissiveIntensity: 0.45,
  });

  const art = new Builder();
  hull(art);
  art.beam([MAST_X, 0.3, 0], [MAST_X, 3.75, 0], 0.07, 0.045, SPAR, 6);
  steeringOars(art);
  skipper(art, -1.12, 0.2);
  const bellBase = deckAt(1.4);
  if (bell) {
    art.beam([1.4, bellBase, 0], [1.4, bellBase + 0.56, 0], 0.04, 0.035, SPAR, 6);
    art.beam([1.38, bellBase + 0.54, 0], [1.62, bellBase + 0.54, 0], 0.025, 0.025, SPAR, 6);
  }
  const hullMesh = new Mesh(art.finish(), painted);
  hullMesh.name = 'boat-hull';
  boat.add(hullMesh);

  // The rig turns as one about the mast: its own +z is the boat's bow.
  const rig = new Group();
  rig.name = 'boat-rig';
  rig.position.x = MAST_X;
  const sail = squareSail();
  const sailMesh = new Mesh(sail.geometry, cloth);
  sailMesh.name = 'boat-sail';
  sailMesh.frustumCulled = false; // its vertices move every frame; the boat is always in view
  rig.add(new Mesh(yardAndSheets(), painted), sailMesh);
  boat.add(rig);

  boat.userData.blowSail = (wind) => {
    for (let i = 0; i < sail.count; i++) {
      sail.position.setZ(i, SAIL.ahead + sailDepth(sail.cloth[i * 2], sail.cloth[i * 2 + 1], wind));
    }
    sail.position.needsUpdate = true;
    rig.rotation.y = Math.PI / 2 + sailSwing(wind);
  };
  boat.userData.blowSail({ fill: 0.3, reducedMotion: true });

  if (bell) {
    const brass = new Builder();
    brass.beam([0, -0.18, 0], [0, 0, 0], 0.12, 0.045, '#e0b34c', 8);
    brass.beam([0, -0.22, 0], [0, -0.16, 0], 0.025, 0.025, '#8f651f', 6);
    const pivot = new Group();
    pivot.name = 'boat-bell';
    pivot.position.set(1.58, bellBase + 0.52, 0);
    pivot.add(new Mesh(brass.finish(), painted));
    boat.add(pivot);
  }
  return boat;
}
