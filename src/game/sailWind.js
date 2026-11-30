// How the boat's square sail moves in the wind. Looks only.
//
// The sail is described in its own terms: u runs across it from -1 to 1, v runs down it from
// the yard (0) to the foot (1). The cloth is held along the yard and at its two lower
// corners; everything else is free to belly forward, breathe with the gusts and ripple.

/** Depth of the belly, in boat units, of a completely full sail. */
export const BELLY = 0.55;
/** How much a gust adds to or takes from the belly, as a share of a full sail. */
const GUST = 0.2;
/** Height of the ripple along the free edges of a full sail, in boat units. */
const RIPPLE = 0.07;
/** Furthest the yard swings about the mast, in radians. */
export const SWING_MAX = 0.07;

/** Where the cloth is free to move: nothing at the yard or the lower corners, most a little below the middle. */
const belly = (u, v) => (1 - u * u) * Math.sin(Math.PI * Math.min(1, v * 0.9));

/** The free edges: the foot between the corners, and the sides between yard and corner. */
const loose = (u, v) => v ** 1.5 * (1 - (u * v) ** 4);

/** A slow, uneven breath between -1 and 1. */
const gust = (clock) => 0.6 * Math.sin(clock * 1.3) + 0.4 * Math.sin(clock * 2.3 + 1.3);

/**
 * How far the cloth at (u, v) stands forward of the flat sail. `fill` is how full the sail
 * is (see boatPose.js); the gust and the ripple ride on top of it.
 */
export function sailDepth(u, v, { clock = 0, fill = 1, reducedMotion = false } = {}) {
  if (reducedMotion) return BELLY * belly(u, v) * fill;
  const breath = BELLY * belly(u, v) * (fill + GUST * gust(clock));
  const wave = RIPPLE * (0.35 + 0.65 * fill) * loose(u, v) * Math.sin(5.5 * u + 3 * v - 5 * clock);
  return breath + wave;
}

/** A small turn of the whole sail about the mast, in radians. */
export function sailSwing({ clock = 0, fill = 1, reducedMotion = false } = {}) {
  if (reducedMotion) return 0;
  return SWING_MAX * (0.5 + 0.5 * fill) * (0.7 * Math.sin(clock * 0.7 + 0.4) + 0.3 * Math.sin(clock * 1.9));
}
