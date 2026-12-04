// Pure rule for showing the centered hero identity while the boat is near its start spot.
// Hysteresis keeps the title steady along the boundary. Zero Three.js or DOM imports.
import { BOAT_START } from './island.js';

export const HOME_IDENTITY = { fadeOut: 10, fadeIn: 6 };

/** Returns whether the centered hero title should show for the boat's current position. */
export function stepHomeIdentity(visible, boat, origin = BOAT_START) {
  if (!boat) return true;
  const dist = Math.hypot(boat.x - origin.x, boat.z - origin.z);
  if (dist > HOME_IDENTITY.fadeOut) return false;
  if (dist < HOME_IDENTITY.fadeIn) return true;
  return Boolean(visible);
}
