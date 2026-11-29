export const BOAT_SPEED = 11; // world units per second at full steering
export const MAX_STEP = 0.04; // seconds; longer frames are cut into steps this size

/**
 * Moves the boat for `dt` seconds. Mutates `boat` ({ x, z, heading }).
 * Stepping in small slices means a long frame (a tab returning from the
 * background) cannot carry the boat through land in one jump.
 */
export function stepBoat(boat, [sx, sz], dt, isWater) {
  if (!sx && !sz) return;
  boat.heading = Math.atan2(sz, sx);

  let remaining = dt;
  while (remaining > 1e-9) {
    const slice = Math.min(MAX_STEP, remaining);
    remaining -= slice;
    const nx = boat.x + sx * slice * BOAT_SPEED;
    const nz = boat.z + sz * slice * BOAT_SPEED;
    if (isWater(nx, nz)) {
      boat.x = nx;
      boat.z = nz;
    } else {
      // Blocked: keep whichever axis is still free, so the boat slides along a shore.
      if (isWater(nx, boat.z)) boat.x = nx;
      if (isWater(boat.x, nz)) boat.z = nz;
    }
  }
}
