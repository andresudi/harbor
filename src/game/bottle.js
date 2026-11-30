// A corked bottle floating just ahead-right of where the visitor sets sail. Scenery only.
export const BOTTLE = { x: 12, z: -9 };

/** A slow bob and a lolling tilt; held still under reduced motion. */
export function bottlePose(clock, { reducedMotion = false } = {}) {
  const t = reducedMotion ? 0 : clock;
  return {
    y: 0.07 * Math.sin(t * 1.7) + 0.03 * Math.sin(t * 2.9 + 1),
    pitch: 0.28 + 0.06 * Math.sin(t * 1.3),
    roll: 0.12 * Math.sin(t * 1.1 + 0.5),
    yaw: 0.6 + 0.15 * Math.sin(t * 0.4),
  };
}
