import { WESTERN_ISLETS } from '../../game/island.js';
import { pierDeck } from './landmarks.js';
import { buildTree } from './nature.js';
import { Builder } from './primitives.js';
import { buildShack } from './shack.js';

const [cottages, pennant] = WESTERN_ISLETS;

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
  const piers = WESTERN_ISLETS.map(({ pier, height }) => ({ solid: pierDeck(pier, height).finish() }));

  const flag = new Builder();
  const x = -56.1, z = -2.4, top = pennant.height + 4.15;
  flag.beam([x, pennant.height, z], [x, top + 0.1, z], 0.055, 0.04, '#875638', 5);
  const a = [x, top, z], b = [x, top - 0.68, z];
  const c = [x + 0.92, top - 0.16, z - 0.1], d = [x + 0.92, top - 0.44, z - 0.1];
  const tip = [x + 2.1, top - 0.31, z + 0.12];
  for (const [p, q, r, color] of [[a, b, d, '#f5ca60'], [a, d, c, '#ffe18a'], [c, d, tip, '#f3ba49']]) {
    flag.tri(p, q, r, color);
    flag.tri(p, r, q, color);
  }
  return [...houses, palm, ...piers, { solid: flag.finish() }];
}
