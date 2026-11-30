import { DoubleSide, Group, Mesh, MeshLambertMaterial } from 'three';
import { Builder } from './island/primitives.js';

const TEAK = '#6a4128';
const GOLD = '#e0ab43';
const DECK = '#c79a66';
const SPAR = '#7a5238';
const SAIL = ['#c8452c', '#b33b25']; // alternating cloths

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
  art.box(0.48, deckAt(0.48) + 0.03, 0, 0.56, 0.06, 0.5, '#8a5a3a'); // cargo hatch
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
 * A tanja sail: a rectangle canted so its forward corner hangs low and its after corner high,
 * with the mast a third of the way back from the forward edge. Built in its own frame
 * (chord along x, belly toward `side` on z) so the caller can swing it about the mast and
 * flatten it by scaling z.
 */
function tanjaSail({ centre, halfWidth, halfHeight, rows, belly, side }) {
  const art = new Builder();
  const cant = 0.38;
  const along = [-Math.cos(cant), Math.sin(cant)], up = [Math.sin(cant), Math.cos(cant)];
  const columns = 4;
  const clear = 0.08 * side; // keeps the cloth off the mast
  const point = (i, j) => {
    const t = i / columns * 2 - 0.7, v = j / rows * 2 - 1;
    return [
      t * halfWidth * along[0] + v * halfHeight * up[0],
      centre + t * halfWidth * along[1] + v * halfHeight * up[1],
      clear + side * belly * (1 - (t - 0.3) ** 2) * (1 - 0.6 * v * v),
    ];
  };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      art.quad(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), SAIL[j % 2]);
    }
  }
  for (const j of [0, rows]) { // boom and yard
    const a = point(0, j), b = point(columns, j);
    art.beam([a[0], a[1], clear], [b[0], b[1], clear], 0.04, 0.04, SPAR, 5);
  }
  return art.finish();
}

/**
 * The player's boat: a small Majapahit-style jung, 3.9 units long, bow along +x, waterline
 * at y = 0. The two sails are named so the world can fill them (scale.z) as the boat sails.
 */
export function buildBoat({ bell = false } = {}) {
  const boat = new Group();
  boat.name = 'boat';
  const painted = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  // A little glow of their own keeps the sails red on the side turned away from the sun.
  const cloth = new MeshLambertMaterial({
    vertexColors: true, flatShading: true, side: DoubleSide, emissive: '#7a2416', emissiveIntensity: 0.45,
  });

  const art = new Builder();
  hull(art);
  art.beam([-0.05, 0.3, 0], [-0.05, 3.6, 0], 0.065, 0.04, SPAR, 6);
  art.beam([1.05, 0.35, 0], [1.2, 2.65, 0], 0.055, 0.035, SPAR, 6);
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

  // Goose-winged: main to starboard, fore to port, so a camera behind the boat sees both.
  for (const [name, mastX, trim, sail] of [
    ['boat-sail-main', -0.05, 0.9, { centre: 2.3, halfWidth: 1.2, halfHeight: 0.85, rows: 6, belly: 0.22, side: 1 }],
    ['boat-sail-fore', 1.12, -0.9, { centre: 1.82, halfWidth: 0.8, halfHeight: 0.6, rows: 5, belly: 0.16, side: -1 }],
  ]) {
    const mesh = new Mesh(tanjaSail(sail), cloth);
    mesh.name = name;
    mesh.position.x = mastX;
    mesh.rotation.y = trim;
    boat.add(mesh);
  }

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
