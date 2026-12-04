import { DoubleSide, Group, Mesh, MeshBasicMaterial } from 'three';
import { BOAT_START } from '../../game/island.js';
import { Builder } from './primitives.js';

const KITES = [
  { name: 'terracotta', x: 27, y: 24.5, z: -47, size: 1.3, bank: -0.31, phase: 0,
    paper: ['#d66745', '#f3af74', '#bd4c35', '#e68353'], tail: '#dc7451' },
  { name: 'ochre', x: 34, y: 21.5, z: -54, size: 0.98, bank: 0.21, phase: 1.7,
    paper: ['#d19938', '#f6ce81', '#aa6b1e', '#eab447'], tail: '#e1a83d' },
];

function kiteGeometry({ paper, tail }) {
  const art = new Builder();
  const top = [0, 0.95, 0], right = [1, 0.14, 0];
  const bottom = [0, -1.15, 0], left = [-1, 0.14, 0], ridge = [0, 0.14, 0.15];
  art.tri(top, left, ridge, paper[0]);
  art.tri(top, ridge, right, paper[1]);
  art.tri(left, bottom, ridge, paper[2]);
  art.tri(ridge, bottom, right, paper[3]);
  const spine = [0, 0.14, 0.177];
  for (const tip of [top, right, bottom, left]) {
    art.beam(spine, [tip[0] * 0.97, tip[1] * 0.97, 0.024], 0.018, 0.014, '#905b37', 4);
  }

  const tailStart = art.positions.length / 3;
  const ribbon = [bottom, [-0.18, -1.51, 0.03], [-0.48, -1.78, 0.07],
    [-0.86, -1.93, 0.09], [-1.27, -2.14, 0.15], [-1.62, -2.46, 0.18], [-1.95, -2.68, 0.23]];
  const edge = ([x, y, z], width) => [x, y + width, z];
  for (let i = 1; i < ribbon.length; i++) {
    const before = ribbon[i - 1], after = ribbon[i];
    const width = 0.074 - i * 0.007;
    art.quad(edge(before, width + 0.007), edge(before, -width - 0.007),
      edge(after, -width), edge(after, width), tail);
  }
  for (const [x, y, z] of [ribbon[2], ribbon[4]]) {
    art.tri([x, y, z], [x - 0.24, y + 0.12, z], [x - 0.16, y + 0.3, z], paper[1]);
    art.tri([x, y, z], [x + 0.19, y - 0.09, z], [x + 0.08, y - 0.29, z], paper[3]);
  }
  const geometry = art.finish();
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 0.5;
  return { geometry, tailStart };
}

export function buildVillageKites({ reducedMotion }) {
  const group = new Group();
  group.name = 'village-kites';
  const material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  const kites = KITES.map(kite => {
    const { geometry, tailStart } = kiteGeometry(kite);
    const mesh = new Mesh(geometry, material);
    mesh.name = `village-kite-${kite.name}`;
    mesh.scale.setScalar(kite.size);
    group.add(mesh);
    const vertices = geometry.getAttribute('position');
    return { kite, mesh, vertices, rest: vertices.array.slice(), tailStart };
  });

  let aspect = 1.6;
  let time = 0;
  function pose() {
    // The wider desktop view has more sky to the right. Keep the kites inside the portrait opening too.
    const portrait = aspect < 1;
    const spread = portrait ? Math.min(0.96, aspect * 1.18) : Math.min(1.15, aspect / 1.6);
    for (const { kite, mesh, vertices, rest, tailStart } of kites) {
      const sway = time * 0.92 + kite.phase;
      const bob = time * 1.34 + kite.phase;
      mesh.position.set(
        BOAT_START.x + (kite.x - BOAT_START.x) * spread + 0.55 * Math.sin(sway),
        kite.y - (portrait ? 3.35 : 0) + 0.45 * Math.sin(bob),
        kite.z + 0.48 * Math.sin(sway + 0.4),
      );
      mesh.rotation.set(-0.11 + 0.11 * Math.sin(bob), 0.18 * Math.sin(sway + 0.8),
        kite.bank + 0.12 * Math.sin(sway));
      for (let i = tailStart; i < vertices.count; i++) {
        const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2];
        const along = Math.max(0, -x / 1.95);
        const flutter = time * 3.8 + kite.phase - along * 6.2;
        vertices.setXYZ(i, x, y + along * 0.19 * Math.sin(flutter), z + along * 0.29 * Math.sin(flutter + 0.6));
      }
      vertices.needsUpdate = true;
    }
  }
  pose();

  return {
    group,
    setFraming(ratio) { aspect = ratio; pose(); },
    update(clock) {
      if (reducedMotion) return;
      time = clock;
      pose();
    },
    dispose() {
      for (const { mesh } of kites) mesh.geometry.dispose();
      material.dispose();
    },
  };
}
