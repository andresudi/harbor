// The harbor layout. World plane is XZ: x runs east, z runs south.
// The scenery is built from these same numbers, so the land you see is the land you hit.

export const BOAT_RADIUS = 1.6;
export const BOAT_START = { x: -4, z: 18, heading: -0.5 };

/** Outer limit of the sailable water; the buoys sit just outside it. */
export const BOUNDS = { minX: -34, maxX: 34, minZ: -40, maxZ: 28 };

export const LAND = [
  { name: 'south-quay', type: 'box', minX: -46, maxX: 46, minZ: 28, maxZ: 40 },
  { name: 'west-headland', type: 'box', minX: -46, maxX: -28, minZ: -22, maxZ: 28 },
  { name: 'east-headland', type: 'box', minX: 28, maxX: 46, minZ: -22, maxZ: 28 },
  { name: 'west-tip', type: 'circle', x: -22, z: -22, r: 11 },
  { name: 'east-tip', type: 'circle', x: 22, z: -22, r: 11 },
  { name: 'workshop-islet', type: 'circle', x: 6, z: -4, r: 7 },
  { name: 'workshop-pier', type: 'box', minX: 5, maxX: 7, minZ: 3, maxZ: 12 },
];

/** Where the boat ties up, just south of the pier's end. */
export const DOCK = { x: 6, z: 15, radius: 6 };

export const BUOYS = [[-34, -42], [-17, -42], [0, -42], [17, -42], [34, -42], [-36, -31], [36, -31]];

/** Landmarks outside the sailable water are direction markers only. */
export const LANDMARKS = {
  workshop: { x: 6, z: -4 },
  house: { x: -17, z: -20 },
  bridge: { x: 0, z: -58, span: 44, towerHeight: 16 },
  ship: { z: -50, startX: -20, fromX: -50, toX: 50, speed: 4 },
  farIslands: [{ x: -30, z: -92, r: 12 }, { x: 26, z: -104, r: 16 }, { x: 2, z: -124, r: 10 }],
};

function touches(land, x, z, pad) {
  if (land.type === 'circle') return Math.hypot(x - land.x, z - land.z) < land.r + pad;
  return x > land.minX - pad && x < land.maxX + pad && z > land.minZ - pad && z < land.maxZ + pad;
}

/** True when a hull of radius `pad` centred on (x, z) floats clear of land and inside the buoys. */
export function isWater(x, z, pad = BOAT_RADIUS) {
  const inside = x >= BOUNDS.minX + pad && x <= BOUNDS.maxX - pad
    && z >= BOUNDS.minZ + pad && z <= BOUNDS.maxZ - pad;
  return inside && !LAND.some((land) => touches(land, x, z, pad));
}

export function inDockRange(x, z) {
  return Math.hypot(x - DOCK.x, z - DOCK.z) < DOCK.radius;
}
