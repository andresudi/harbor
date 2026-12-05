import { insidePolygon, insidePolygonXY, distanceToPolygon } from './geometry2d.js';

export const BOAT_RADIUS = 1.6;
export const BOAT_START = { x: 4, z: -4, heading: -Math.PI / 2 };
export const SEA = { x: 0, z: -45, radius: 100, eastRadius: 126 };
export const COAST = [[-8,-18],[-16,-15],[-26,-19],[-31,-23],[-40,-21],[-48,-25],[-50,-32],[-44,-37],[-37,-39],[-35,-48],[-37,-58],[-29,-68],[-13,-75],[5,-76],[22,-71],[32,-61],[36,-49],[35,-36],[30,-25],[24,-18],[18,-16],[15,-23],[11,-30],[4,-33],[-3,-30],[-7,-24]];
export const TERRACES = [ // index = level; polygon of each level's top; level 0 is the coast
  { height: 1.2, polygon: COAST },
  { height: 5.5, polygon: [[-18,-24],[-26,-26],[-31,-31],[-31,-40],[-30,-50],[-32,-58],[-26,-65],[-12,-70],[5,-71],[19,-67],[28,-58],[31,-48],[30,-37],[26,-28],[22,-22],[18,-29],[11,-36],[3,-38],[-6,-37],[-14,-33]] },
  { height: 10, polygon: [[-21,-33],[-25,-40],[-25,-52],[-19,-59],[-7,-63],[6,-64],[17,-59],[23,-50],[24,-40],[20,-33],[12,-44],[2,-45],[-8,-44],[-15,-40]] },
  { height: 14.5, polygon: [[-14,-50],[-15,-55],[-9,-59],[3,-60],[12,-56],[15,-50],[8,-50],[0,-51],[-8,-51]] },
];
export const SEA_STACK = { height: 12, polygon: [[44,-50],[50,-47],[51,-40],[47,-35],[43,-39],[43,-47]] };
export const ARCH = { from: [35.5, -42], to: [43, -42], height: 9 };
// A low islet east of the arch, at the arch's depth: from the east approach it stands under the
// waterfall. Its pier runs east to the dock.
export const LOOKOUT = { height: 1.4, polygon: [[63,-31],[64,-34],[67,-36],[71,-35],[74,-32],[74,-29],[71,-27],[67,-26],[64,-27]] };
export const WESTERN_ISLETS = [
  {
    name: 'western-cottages',
    height: 1.15,
    polygon: [[-91,-23],[-89,-26],[-83,-27],[-78,-26],[-75.5,-23],[-76,-19.5],[-80,-17.8],[-86,-17.6],[-90,-19.2]],
    pier: { name: 'western-cottages-pier', minX: -80.2, maxX: -77.6, minZ: -19.3, maxZ: -14.5 },
  },
  {
    name: 'western-pennant',
    height: 1.05,
    polygon: [[-67.8,-6],[-65.2,-9],[-60.4,-9.4],[-57.2,-7.7],[-56,-4.3],[-58.2,-1.7],[-63.4,-1.2],[-66.6,-2.5]],
    pier: { name: 'western-pennant-pier', minX: -58.6, maxX: -52.9, minZ: -4.1, maxZ: -1.3 },
  },
];
export const EASTERN_SKERRIES = [
  {
    name: 'eastern-slate-islet',
    height: 0.48,
    shoreReach: 4.4,
    polygon: [[103.5,-41],[105.7,-45],[111,-47.4],[116.5,-46.9],[120,-43.8],[120.2,-40.6],
      [117.3,-37.8],[112.2,-36.6],[106.5,-38]],
  },
  {
    name: 'eastern-sand-skerry',
    height: 0.34,
    shoreReach: 3.7,
    polygon: [[86,4.2],[87.2,1.9],[90.3,0.1],[93.5,0.8],[96.4,2.7],[97.3,5.1],[95.2,7.4],[90.3,8.2],[87.1,6.9]],
  },
  {
    name: 'eastern-satellite-skerry',
    height: 0.33,
    shoreReach: 2.5,
    polygon: [[101.6,5.9],[102.1,4.5],[103.7,4.1],[104.8,5],[105,6.5],[103.6,7.6],[102.1,7.1]],
  },
];
const ISLETS = [SEA_STACK, LOOKOUT, ...WESTERN_ISLETS, ...EASTERN_SKERRIES];
export const SHORELINES = [COAST, ...ISLETS.map(({ polygon }) => polygon)];
// Route planning samples thousands of points. Skip edge checks at shores well outside the hull.
const SHORE_BOUNDS = SHORELINES.map(polygon => {
  const xs = polygon.map(([x]) => x);
  const zs = polygon.map(([, z]) => z);
  return { polygon, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
});
export const PIERS = [
  { name: 'workshop-pier', minX: -6.5, maxX: -3, minZ: -27, maxZ: -25.5 },
  { name: 'ampera-pier', minX: 9, maxX: 14.8, minZ: -24, maxZ: -21.5 },
  { name: 'lookout-pier', minX: 73.6, maxX: 79, minZ: -30.4, maxZ: -28.8 },
  ...WESTERN_ISLETS.map(({ pier }) => pier),
];
export const PLACES = {
  workshop:   { x: -9,   z: -28,    level: 0, dock: { x: -1, z: -22 } },
  ampera:     { x: 10.5, z: -22.75, pier: 'ampera-pier', dock: { x: 6, z: -16 } },
  house:      { x: -3,   z: -47.5,  level: 2, dock: { x: 3, z: -29 } },
  gate:       { x: 2,    z: -54,    level: 3, dock: { x: 2, z: -82 } },
  lighthouse: { x: -45,  z: -30,    level: 0, dock: { x: -44, z: -15 } },
  lookout:    { x: 77,   z: -29.6,  pier: 'lookout-pier', dock: { x: 78.5, z: -25.6 } },
};
export const DOCK_RADIUS = 5;
export const DOCK = { ...PLACES.workshop.dock, radius: DOCK_RADIUS };
export const RING = [[8,-6],[-20,-8],[-38,-12],[-56,-24],[-56,-40],[-46,-48],[-45,-62],[-34,-76],[-14,-85],[6,-85],[26,-80],[39,-66],[44,-56],[56,-52],[58,-36],[40,-28],[34,-14],[22,-8]];

export function isWater(x, z, pad = BOAT_RADIUS) {
  // The eastern half widens to reach the skerries, with the same north and south limits.
  const dx = x - SEA.x;
  const radius = SEA.radius - pad;
  const width = dx > 0 ? SEA.eastRadius - pad : radius;
  if (radius <= 0 || (dx / width) ** 2 + ((z - SEA.z) / radius) ** 2 > 1) return false;
  const point = [x, z];
  for (const { polygon, minX, maxX, minZ, maxZ } of SHORE_BOUNDS) {
    if (x < minX - pad || x > maxX + pad || z < minZ - pad || z > maxZ + pad) continue;
    if (insidePolygon(polygon, point) || distanceToPolygon(polygon, point) <= pad) return false;
  }
  return !PIERS.some(pier => x >= pier.minX - pad && x <= pier.maxX + pad
    && z >= pier.minZ - pad && z <= pier.maxZ + pad);
}

export function inDockRange(x, z) {
  return Math.hypot(x - DOCK.x, z - DOCK.z) < DOCK.radius;
}

/** Returns the closest place whose dock is within `radius` of (x, z), or null. */
export function nearestPlace(x, z, radius = DOCK_RADIUS) {
  let best = null;
  let bestDist = radius;
  for (const [id, place] of Object.entries(PLACES)) {
    const dist = Math.hypot(x - place.dock.x, z - place.dock.z);
    if (dist < bestDist) {
      bestDist = dist;
      best = id;
    }
  }
  return best;
}

const GROUND_REGIONS = [...[...TERRACES].reverse(), ...ISLETS].map(({ height, polygon }) => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const px = polygon[i][0], pz = polygon[i][1];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  return { height, polygon, minX, maxX, minZ, maxZ };
});

export function groundHeightAt(x, z) {
  for (let i = 0; i < GROUND_REGIONS.length; i++) {
    const r = GROUND_REGIONS[i];
    if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
    if (insidePolygonXY(r.polygon, x, z)) return r.height;
  }
  return 0;
}
