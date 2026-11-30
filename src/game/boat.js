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
    } else if (!slideAxis(boat, sx, sz, slice, isWater)) {
      slideAlong(boat, sx, sz, slice, isWater);
    }
  }
}

// Blocked against an axis-aligned shore (a quay, a pier): keep whichever axis is still free.
function slideAxis(boat, sx, sz, slice, isWater) {
  const nx = boat.x + sx * slice * BOAT_SPEED;
  const nz = boat.z + sz * slice * BOAT_SPEED;
  let moved = false;
  if (sx && isWater(nx, boat.z)) { boat.x = nx; moved = true; }
  if (sz && isWater(boat.x, nz)) { boat.z = nz; moved = true; }
  return moved;
}

// Blocked against a slanted shore or the round sea limit: try directions turned away from the
// push, nearest first, at the speed the push keeps along each (cosine of the turn).
const TURNS = [0.3, 0.6, 0.9, 1.2];
function slideAlong(boat, sx, sz, slice, isWater) {
  for (const turn of TURNS) {
    const keep = Math.cos(turn) * slice * BOAT_SPEED;
    for (const side of [1, -1]) {
      const c = Math.cos(turn * side), s = Math.sin(turn * side);
      const nx = boat.x + (sx * c - sz * s) * keep;
      const nz = boat.z + (sx * s + sz * c) * keep;
      if (isWater(nx, nz)) {
        boat.x = nx;
        boat.z = nz;
        return;
      }
    }
  }
}
