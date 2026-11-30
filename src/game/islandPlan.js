import { insidePolygon, distanceToPolygon, rectCorners, rectsOverlap } from './geometry2d.js';
import { TERRACES, groundHeightAt } from './island.js';
import { createRandom } from './random.js';

export const RESERVED = [
  { name: 'workshop', x: -9, z: -28, width: 7, depth: 6, angle: Math.PI / 4 },
  { name: 'house', x: -3, z: -47.5, width: 6, depth: 5, angle: 0 },
  { name: 'gate', x: 2, z: -54, width: 7, depth: 3, angle: 0 },
  { name: 'lighthouse', x: -45, z: -30, width: 5, depth: 5, angle: 0 },
];

export const footprint = rectCorners;

const STAIRS = [
  { x1: -22, z1: -21.5, x2: -22, z2: -26.5, level: 0 },
  { x1: 4, z1: -34.2, x2: 4, z2: -39.5, level: 0 },
  { x1: 17, z1: -34, x2: 17, z2: -39, level: 1 },
  { x1: -9, z1: -47.5, x2: -9, z2: -53, level: 2 },
];
const CARGO = [
  ['crate', -12.5, -24], ['barrel', -13.6, -24.7], ['crate', -6.5, -31.2],
  ['barrel', 15, -26.5], ['crate', 16, -25.7], ['barrel', 16.5, -24.7],
];
const ROWBOATS = [[-2.7, -23], [1.4, -27.5], [7.5, -23.9], [11.7, -19.4], [17.5, -12.4]];

function planHouses(random, obstacles) {
  const houses = [];
  const back = [];
  for (const [level, { polygon }] of TERRACES.entries()) {
    const upper = TERRACES[level + 1]?.polygon;
    for (const [i, [ax, az]] of polygon.entries()) {
      const [bx, bz] = polygon[(i + 1) % polygon.length];
      const length = Math.hypot(bx - ax, bz - az);
      const tx = (bx - ax) / length;
      const tz = (bz - az) / length;
      const nx = tz;
      const nz = -tx;
      if (nz <= 0.2 && !random.chance(0.35)) continue;
      let along = random.between(0.2, 0.6);
      while (along < length) {
        const width = random.between(3, 4.4);
        const depth = random.between(3, 4);
        const center = along + width / 2;
        along += width + random.between(0.2, 0.9);
        if (center + width / 2 > length) break;
        const house = {
          x: ax + tx * center - nx * (depth / 2 + 0.4),
          z: az + tz * center - nz * (depth / 2 + 0.4),
          angle: Math.atan2(nx, nz), width, depth, level,
        };
        const corners = footprint(house);
        if (!corners.every(p => insidePolygon(polygon, p) && distanceToPolygon(polygon, p) >= 0.3
          && (!upper || (!insidePolygon(upper, p) && distanceToPolygon(upper, p) >= 0.3)))) continue;
        if (obstacles.some(r => rectsOverlap(r, house, 0.1))) continue;
        // Keep the camera-facing rows first when more sites fit than the island needs.
        (nz > 0.3 ? houses : back).push(house);
        obstacles.push(house);
      }
    }
  }
  // From the remaining sites, keep upper terraces visible on the skyline.
  back.sort((a, b) => b.level - a.level);
  const backCount = Math.min(Math.max(0, 35 - houses.length), Math.floor(houses.length * 2 / 3));
  const sites = houses.concat(back.slice(0, backCount));
  return sites.slice(0, 35).map((house, id) => ({
    ...house, id, height: random.between(2.6, 3.4), wall: Math.floor(random.next() * 6),
    roof: Math.floor(random.next() * 4), roofKind: random.pick(['tin', 'plank']),
    extras: {
      ladder: random.chance(0.4), lifeRing: random.chance(0.3), tank: random.chance(0.35),
      laundry: random.chance(0.5), flowerBox: random.chance(0.4),
      // Every house sits 0.4 from its terrace's edge, so "near the edge" alone would give
      // them all stilts. A porch on stilts over the drop is a choice for some of them.
      stilts: random.chance(0.35),
    },
  }));
}

function planTrees(random, obstacles) {
  const trees = [];
  for (const [kind, count] of [['palm', 14], ['round', 22]]) {
    let planted = 0;
    for (let attempt = 0; planted < count && attempt < 4000; attempt++) {
      const x = random.between(-49, 35);
      const z = random.between(-75, -15);
      const height = groundHeightAt(x, z);
      if (height === 0) continue;
      if (kind === 'palm' && !(height === TERRACES[0].height || (height === TERRACES[1].height && z > -46))) continue;
      if (kind === 'round' && !(height === TERRACES[3].height || z < -58)) continue;
      const trunk = { x, z, angle: 0, width: 1.6, depth: 1.6 };
      if (obstacles.some(r => rectsOverlap(trunk, r, 0.4))) continue;
      trees.push({ x, z, kind, scale: random.between(0.8, 1.2) });
      obstacles.push(trunk);
      planted++;
    }
  }
  return trees;
}

export function planIsland(seed) {
  const random = createRandom(seed);
  const stairs = STAIRS.map(stair => ({ ...stair }));
  const corridors = stairs.map(s => ({
    x: (s.x1 + s.x2) / 2, z: (s.z1 + s.z2) / 2,
    width: 1.8, depth: Math.abs(s.z1 - s.z2) + 0.4, angle: 0,
  }));
  const props = [...CARGO, ...ROWBOATS.map(([x, z]) => ['rowboat', x, z])]
    .map(([kind, x, z]) => ({ kind, x, z, angle: random.between(-Math.PI, Math.PI) }));
  const cargo = props.filter(p => p.kind !== 'rowboat').map(p => ({ ...p, width: 1.1, depth: 1.1 }));
  const obstacles = [...RESERVED, ...corridors, ...cargo];
  const houses = planHouses(random, [...obstacles]);
  const trees = planTrees(random, [...obstacles, ...houses]);
  return { houses, trees, stairs, props };
}
