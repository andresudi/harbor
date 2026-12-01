// The supply boat: warm wood with a dark band, a striped ochre awning over the stern half, a
// helmsman in a blue shirt and straw hat at the tiller, and four crates. Bow along +x, so a pose
// with heading `h` (atan2(dz, dx)) sets rotation.y = -h, as for Nara.
//
// The crates live outside the boat's group, in world space, so a crate can sit on the pier while
// the boat sails off: one instanced mesh for the crates aboard (they fade with the boat) and one
// for the stack on the pier (it fades on its own while the boat is away).
import {
  DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D,
} from 'three';
import { Builder } from './primitives.js';
import { SUPPLY } from '../../game/supplyBoat.js';

export const SUPPLY_PALETTE = {
  wood: ['#9a6a3f', '#865933', '#a8784a'],
  band: '#7c3b26',
  deck: '#b88a5c',
  canopy: '#dba236',
  canopyShade: '#c38a24',
  pole: '#6e452a',
  crate: '#c39557',
  slat: '#7a5230',
  shirt: '#3e6d96',
  trousers: '#2f3a46',
  skin: '#c98f62',
  hat: '#dcc483',
};
const P = SUPPLY_PALETTE;
const CRATE = 0.42;
const DECK_TOP = 0.47;
// Crate slots on the fore deck, boat-local [x, z].
export const DECK_SLOTS = [[0.22, -0.23], [0.22, 0.23], [0.74, -0.21], [0.74, 0.21]];
// How each crate lies on the pier stack, a little askew.
const STACK_YAW = (i) => 0.15 * i;

/** The hull in six stations, [x, half beam, gunwale height], with a dark band under the rail. */
function hull(art) {
  const stations = [[-1.62, 0.06, 0.66], [-1.15, 0.5, 0.54], [-0.35, 0.6, 0.48], [0.5, 0.56, 0.5], [1.2, 0.32, 0.58], [1.64, 0.04, 0.78]];
  const section = ([x, w, h]) => [
    [x, -0.1, -w * 0.45], [x, h - 0.16, -w], [x, h - 0.05, -w], [x, h, -w], [x, h, -w * 0.84], [x, 0.17, -w * 0.5],
    [x, 0.17, w * 0.5], [x, h, w * 0.84], [x, h, w], [x, h - 0.05, w], [x, h - 0.16, w], [x, -0.1, w * 0.45],
  ];
  const paints = [P.wood[0], P.band, P.wood[2], P.wood[1], P.deck, P.deck, P.deck, P.wood[1], P.wood[2], P.band, P.wood[0]];
  const sections = stations.map(section);
  for (let i = 1; i < sections.length; i += 1) {
    const a = sections[i - 1], b = sections[i];
    paints.forEach((paint, j) => art.quad(a[j], b[j], b[j + 1], a[j + 1], paint, 0.92 + 0.08 * (i % 2)));
    art.quad(a[11], b[11], b[0], a[0], '#3a2618');
  }
  art.box(0.48, 0.4, 0, 0.2, 0.06, 1.0, P.deck, 0.95);
  art.beam([-1.62, 0.6, 0], [-1.12, 0.72, 0.18], 0.035, 0.03, P.pole, 5);
}

/** A gabled awning on four poles over the stern half, in alternating ochre strips. */
function canopy(art) {
  for (const x of [-1.3, -0.2]) for (const z of [-0.5, 0.5]) art.beam([x, 0.45, z], [x, 1.42, z], 0.035, 0.03, P.pole, 5);
  const x0 = -1.45, x1 = -0.05, ridge = 1.66, eave = 1.4, half = 0.66;
  for (let i = 0; i < 4; i += 1) {
    const a = x0 + (x1 - x0) * (i / 4), b = x0 + (x1 - x0) * ((i + 1) / 4);
    const paint = i % 2 ? P.canopyShade : P.canopy;
    art.quad([a, eave, -half], [b, eave, -half], [b, ridge, 0], [a, ridge, 0], paint, 1);
    art.quad([a, ridge, 0], [b, ridge, 0], [b, eave, half], [a, eave, half], paint, 0.9);
  }
  for (const z of [-half, half]) for (let i = 0; i < 6; i += 1) {
    const a = x0 + (x1 - x0) * (i / 6), b = x0 + (x1 - x0) * ((i + 1) / 6);
    art.tri([a, eave, z], [b, eave, z], [(a + b) / 2, eave - 0.11, z], P.canopyShade, 0.85);
  }
}

/** The helmsman standing at the tiller under the awning. */
function helmsman(art) {
  const x = -1.05;
  art.box(x, 0.66, -0.1, 0.16, 0.38, 0.14, P.trousers);
  art.box(x, 0.66, 0.1, 0.16, 0.38, 0.14, P.trousers);
  art.box(x, 1.03, 0, 0.26, 0.4, 0.38, P.shirt);
  art.beam([x, 1.18, 0.2], [x - 0.05, 0.88, 0.26], 0.05, 0.045, P.shirt, 5);
  art.beam([x, 1.18, -0.2], [x - 0.02, 0.86, -0.25], 0.05, 0.045, P.shirt, 5);
  art.rock(x, 1.32, 0, 0.12, 0.13, 0.12, P.skin);
  art.box(x, 1.42, 0, 0.42, 0.03, 0.42, P.hat);
  art.rock(x, 1.47, 0, 0.13, 0.07, 0.13, P.hat);
}

/** One crate, its base at y 0, with two darker slats round it. */
function crateGeometry() {
  const art = new Builder();
  art.box(0, CRATE / 2, 0, CRATE, CRATE, CRATE, P.crate);
  for (const y of [0.12, 0.3]) art.box(0, y, 0, CRATE + 0.02, 0.05, CRATE + 0.02, P.slat, 0.95);
  return art.finish();
}

export function buildSupplyBoat({ reducedMotion = false } = {}) {
  const solid = () => new MeshStandardMaterial({ flatShading: true, vertexColors: true, side: DoubleSide, roughness: 0.8 });
  const group = new Group();
  group.name = 'supply-boat-group';
  const art = new Builder();
  hull(art);
  canopy(art);
  helmsman(art);
  const boat = new Mesh(art.finish(), solid());
  boat.name = 'supply-boat';
  // It takes the island's shadows but casts none: the shadow map is baked once. Drawn after the
  // see-through sea (renderOrder 1), so that while it fades the sea does not paint over it.
  boat.receiveShadow = true;
  boat.renderOrder = 3;
  group.add(boat);

  const crates = new Group();
  crates.name = 'supply-crates-group';
  const geometry = crateGeometry();
  const deck = new InstancedMesh(geometry, solid(), 4);
  deck.name = 'supply-crates-deck';
  const pier = new InstancedMesh(geometry, solid(), 4);
  pier.name = 'supply-crates-pier';
  for (const mesh of [deck, pier]) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    crates.add(mesh);
  }
  const place = new Object3D();
  const hide = (mesh, i) => {
    place.position.set(0, -50, 0);
    place.scale.setScalar(0);
    place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix);
  };
  const show = (mesh, i, [x, y, z], yaw) => {
    place.position.set(x, y, z);
    place.rotation.set(0, yaw, 0);
    place.scale.setScalar(1);
    place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix);
  };
  const fade = (material, opacity) => {
    material.opacity = opacity;
    if (material.transparent !== opacity < 1) {
      material.transparent = opacity < 1;
      material.needsUpdate = true;
    }
  };

  return {
    group,
    crates,
    apply(pose, clock = 0) {
      const t = reducedMotion ? 0 : clock;
      const bob = 0.04 * Math.sin(t * 1.7);
      group.position.set(pose.x, bob, pose.z);
      group.rotation.set(0.03 * Math.sin(t * 1.3), -pose.heading, 0, 'YXZ');
      group.visible = pose.opacity > 0.01;
      fade(boat.material, pose.opacity);
      fade(deck.material, pose.opacity);
      fade(pier.material, pose.crates.pierOpacity);
      pier.visible = pose.crates.pierOpacity > 0.01;
      deck.visible = pose.opacity > 0.01;
      const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
      const onDeck = ([lx, lz]) => [pose.x + lx * c - lz * s, DECK_TOP + bob, pose.z + lx * s + lz * c];
      const { onPier, hop } = pose.crates;
      for (let i = 0; i < 4; i += 1) {
        if (i < onPier) {
          show(pier, i, SUPPLY.stack[i], STACK_YAW(i));
          hide(deck, i);
        } else if (hop && hop.index === i) {
          const from = onDeck(DECK_SLOTS[i]), to = SUPPLY.stack[i];
          const k = hop.t;
          const arc = 1.1 * Math.sin(Math.PI * k);
          // It turns on the way over, from the boat's heading to how it lies on the stack.
          const turn = Math.atan2(Math.sin(STACK_YAW(i) + pose.heading), Math.cos(STACK_YAW(i) + pose.heading));
          show(deck, i, [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k + arc, from[2] + (to[2] - from[2]) * k], -pose.heading + turn * k);
          hide(pier, i);
        } else {
          show(deck, i, onDeck(DECK_SLOTS[i]), -pose.heading);
          hide(pier, i);
        }
      }
      deck.instanceMatrix.needsUpdate = true;
      pier.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      boat.geometry.dispose();
      geometry.dispose();
      for (const mesh of [boat, deck, pier]) mesh.material.dispose();
    },
  };
}
