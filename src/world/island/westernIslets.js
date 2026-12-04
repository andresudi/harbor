import { DoubleSide, Mesh, MeshStandardMaterial } from 'three';
import { WESTERN_ISLETS } from '../../game/island.js';
import { pierDeck } from './landmarks.js';
import { buildTree } from './nature.js';
import { Builder } from './primitives.js';
import { buildShack } from './shack.js';

const [cottages, pennant] = WESTERN_ISLETS;
const FLAG = { x: -56.1, z: -2.4, top: pennant.height + 4.15, length: 2.1 };
// The planks meet the shore with a low step, clear of the coplanar sand cap.
const PIER_STEP = 0.1;

export function buildWesternIslets() {
  const houses = [
    { x: -85.6, z: -22.7, width: 3.8, depth: 3.25, height: 2.6, angle: 0.2,
      ground: cottages.height, wallColor: '#c6513f', roofColor: '#c35d42', shutterColor: '#438781' },
    { x: -80.7, z: -22.8, width: 3.5, depth: 3.1, height: 2.35, angle: -0.15,
      ground: cottages.height, wallColor: '#dfb45b', roofColor: '#cd7452', shutterColor: '#a24939' },
    { x: -62.5, z: -5.6, width: 4, depth: 3.4, height: 2.7, angle: -0.32,
      ground: pennant.height, wallColor: '#599d88', roofColor: '#2a9d8f', shutterColor: '#b55340' },
  ].map(house => buildShack({ ...house, roofKind: 'tin', extras: { flowerBox: true } }));
  const palm = buildTree({ x: -88.6, z: -22.2, kind: 'palm', scale: 0.85 });
  const piers = WESTERN_ISLETS.map(({ pier, height }) => ({ solid: pierDeck(pier, height + PIER_STEP).finish() }));

  const pole = new Builder();
  const { x, z, top } = FLAG;
  pole.beam([x, pennant.height, z], [x, top + 0.1, z], 0.055, 0.04, '#875638', 5);
  return [...houses, palm, ...piers, { solid: pole.finish() }];
}

export function buildWesternPennant({ reducedMotion }) {
  const cloth = new Builder();
  const a = [0, 0, 0], b = [0, -0.68, 0];
  const c = [0.92, -0.16, -0.1], d = [0.92, -0.44, -0.1];
  const e = [1.52, -0.23, 0.01], f = [1.52, -0.37, 0.01];
  const tip = [FLAG.length, -0.31, 0.12];
  cloth.tri(a, b, d, '#f5ca60');
  cloth.tri(a, d, c, '#ffe18a');
  cloth.quad(c, d, f, e, '#f5ca60');
  cloth.tri(e, f, tip, '#f3ba49');

  const geometry = cloth.finish();
  const position = geometry.getAttribute('position');
  const rest = position.array.slice();
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 0.42;
  const mesh = new Mesh(geometry, new MeshStandardMaterial({
    vertexColors: true, side: DoubleSide, flatShading: true, roughness: 0.85,
  }));
  mesh.name = 'western-pennant';
  mesh.position.set(FLAG.x, FLAG.top, FLAG.z);

  return {
    mesh,
    update(clock) {
      if (reducedMotion) return;
      for (let i = 0; i < position.count; i++) {
        // The ripple travels out from the pole and grows toward the tip.
        const along = position.getX(i) / FLAG.length;
        const phase = clock * 2.8 - along * 5.2;
        position.setY(i, rest[i * 3 + 1] + along * 0.27 * Math.sin(phase));
        position.setZ(i, rest[i * 3 + 2] + along * 0.23 * Math.sin(phase + 0.9));
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}
