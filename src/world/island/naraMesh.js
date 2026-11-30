// Captain Nara's boat: dark wood with a teal band, a patched cream tanja sail on bamboo spars,
// a lit lantern at the stern, and Nara seated at the tiller. Bow along +x, so a pose with
// heading `h` (atan2(dz, dx)) sets rotation.y = -h, as for the fisherman.
import { DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { Builder } from './primitives.js';

export const NARA_PALETTE = {
  wood: ['#5b3a27', '#4c3020', '#6a4530'],
  teal: '#1f8a86',
  deck: '#8a5d3c',
  bamboo: '#d6b56c',
  cream: '#efe4c8',
  patch: ['#d8c29a', '#cbb184'],
  coat: '#1f7f7a',
  scarf: '#b4502c',
  skin: '#c98f62',
  hair: '#2a1c14',
  brass: '#c9a13b',
  iron: '#3b3029',
  glow: '#ffcf7a',
};
const P = NARA_PALETTE;
const SPAR = '#6e452a';

/** The hull in six stations, [x, half beam, gunwale height], with a teal band under the rail. */
function hull(art) {
  const stations = [[-2.05, 0.08, 0.86], [-1.5, 0.6, 0.7], [-0.5, 0.72, 0.62], [0.6, 0.66, 0.64], [1.5, 0.4, 0.76], [2.15, 0.04, 1.02]];
  const section = ([x, w, h]) => [
    [x, -0.12, -w * 0.45], [x, h - 0.2, -w], [x, h - 0.06, -w], [x, h, -w], [x, h, -w * 0.84], [x, 0.2, -w * 0.5],
    [x, 0.2, w * 0.5], [x, h, w * 0.84], [x, h, w], [x, h - 0.06, w], [x, h - 0.2, w], [x, -0.12, w * 0.45],
  ];
  const paints = [P.wood[0], P.teal, P.wood[2], P.wood[1], P.deck, P.deck, P.deck, P.wood[1], P.wood[2], P.teal, P.wood[0]];
  const sections = stations.map(section);
  for (let i = 1; i < sections.length; i += 1) {
    const a = sections[i - 1], b = sections[i];
    paints.forEach((paint, j) => art.quad(a[j], b[j], b[j + 1], a[j + 1], paint, 0.92 + 0.08 * (i % 2)));
    art.quad(a[11], b[11], b[0], a[0], '#2f1f16');
  }
  for (const x of [-0.9, 0.5]) art.box(x, 0.5, 0, 0.26, 0.07, 1.1, P.deck, 0.95);
  art.box(-2.12, 0.25, 0, 0.12, 0.8, 0.08, P.wood[1]);
  art.beam([-2.08, 0.72, 0], [-1.45, 0.86, 0.32], 0.035, 0.03, SPAR, 5);
}

/** A short mast, and a tanja's inclined boom and yard of bamboo. */
function rig(art) {
  art.beam([0.45, 0.4, 0], [0.45, 3.4, 0], 0.07, 0.05, SPAR, 6);
  art.beam([1.75, 0.95, 0.04], [-0.95, 1.35, 0.04], 0.05, 0.05, P.bamboo, 6);
  art.beam([1.35, 2.55, 0.04], [-0.45, 3.65, 0.04], 0.05, 0.05, P.bamboo, 6);
  art.beam([0.45, 3.3, 0], [0.75, 3.1, 0.04], 0.02, 0.02, P.iron, 4);
}

/** The cloth as a 4 x 4 grid between the spars, bellied to leeward, with three darker patches. */
function sail(art) {
  const tack = [1.7, 1.0], clew = [-0.9, 1.4], peak = [-0.4, 3.6], throat = [1.3, 2.6];
  const at = (u, v) => {
    const low = [tack[0] + (clew[0] - tack[0]) * u, tack[1] + (clew[1] - tack[1]) * u];
    const high = [throat[0] + (peak[0] - throat[0]) * u, throat[1] + (peak[1] - throat[1]) * u];
    return [low[0] + (high[0] - low[0]) * v, low[1] + (high[1] - low[1]) * v, 0.07 + 0.32 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)];
  };
  const patched = new Set(['1,2', '3,0', '2,1']);
  const n = 4;
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const corners = [at(i / n, j / n), at((i + 1) / n, j / n), at((i + 1) / n, (j + 1) / n), at(i / n, (j + 1) / n)];
      const paint = patched.has(`${i},${j}`) ? P.patch[(i + j) % 2] : P.cream;
      art.quad(...corners, paint, 0.96 + 0.04 * ((i + j) % 2));
    }
  }
}

/** Nara seated at the stern, a hand on the tiller, a spyglass at her belt. */
function captain(art) {
  const x = -1.35;
  art.box(x + 0.18, 0.62, 0, 0.42, 0.16, 0.36, '#2b3440');
  art.box(x, 0.98, 0, 0.32, 0.56, 0.42, P.coat);
  art.box(x + 0.02, 0.76, 0, 0.36, 0.14, 0.46, P.coat, 0.85);
  art.box(x + 0.03, 1.29, 0, 0.3, 0.1, 0.36, P.scarf);
  art.beam([x + 0.06, 1.25, 0.02], [x - 0.1, 0.98, -0.2], 0.05, 0.04, P.scarf, 4);
  art.rock(x + 0.03, 1.46, 0, 0.15, 0.16, 0.14, P.skin);
  art.rock(x - 0.02, 1.53, 0, 0.17, 0.12, 0.16, P.hair);
  art.rock(x - 0.12, 1.42, 0, 0.09, 0.11, 0.12, P.hair);
  art.beam([x + 0.02, 1.15, 0.22], [x - 0.1, 0.9, 0.34], 0.055, 0.05, P.coat, 5);
  art.beam([x + 0.02, 1.15, -0.22], [x + 0.25, 0.95, -0.3], 0.055, 0.05, P.coat, 5);
  art.beam([x + 0.06, 0.9, -0.24], [x + 0.36, 0.92, -0.26], 0.05, 0.04, P.brass, 6);
}

/** A lantern on a post at the stern quarter; its glass glows. */
function lantern(art, glow) {
  art.beam([-1.95, 0.8, -0.3], [-2, 1.85, -0.3], 0.04, 0.035, SPAR, 5);
  art.beam([-2, 1.82, -0.3], [-2.3, 1.82, -0.3], 0.03, 0.03, SPAR, 4);
  art.box(-2.3, 1.68, -0.3, 0.26, 0.05, 0.26, P.iron);
  art.box(-2.3, 1.33, -0.3, 0.24, 0.05, 0.24, P.iron);
  glow.box(-2.3, 1.5, -0.3, 0.2, 0.3, 0.2, P.glow);
}

export function buildNara({ reducedMotion = false } = {}) {
  const group = new Group();
  group.name = 'nara';
  const solid = new MeshStandardMaterial({ flatShading: true, vertexColors: true, side: DoubleSide, roughness: 0.8 });
  const boatArt = new Builder(), sailArt = new Builder(), glowArt = new Builder();
  hull(boatArt);
  rig(boatArt);
  captain(boatArt);
  lantern(boatArt, glowArt);
  sail(sailArt);
  const boat = new Mesh(boatArt.finish(), solid);
  boat.name = 'nara-boat';
  const cloth = new Mesh(sailArt.finish(), solid);
  cloth.name = 'nara-sail';
  const glow = new Mesh(glowArt.finish(), new MeshBasicMaterial({ vertexColors: true }));
  glow.name = 'nara-glow';
  // She takes the island's shadows but casts none: the shadow map is baked once, so it would keep
  // her where she started. Island life lays a contact shadow under her instead.
  for (const mesh of [boat, cloth]) mesh.receiveShadow = true;
  group.add(boat, cloth, glow);
  // About the length of the visitor's jung.
  group.scale.setScalar(1.2);
  return {
    group,
    apply(pose, clock) {
      const t = reducedMotion ? 0 : clock;
      group.position.set(pose.x, 0.05 * Math.sin(t * 1.6), pose.z);
      group.rotation.set(0.035 * Math.sin(t * 1.2), -pose.heading, 0, 'YXZ');
    },
    dispose() {
      for (const mesh of [boat, cloth, glow]) mesh.geometry.dispose();
      solid.dispose();
      glow.material.dispose();
    },
  };
}
