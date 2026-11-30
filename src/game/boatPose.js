// How the boat carries itself: how full its sails are and how far it leans in a turn.
// Looks only. Where the boat goes is decided in boat.js and is not affected by any of this.

import { WAKE_MIN_SPEED, WAKE_TELEPORT } from './waterSurface.js';

/** Belly left in a sail on a still boat, as a share of a full sail. */
export const SAIL_SLACK = 0.3;
/** The one pose reduced motion shows: sails set, as if under way. */
export const SAIL_SET = 0.75;
/** Furthest the hull leans, in radians. */
export const HEEL_MAX = 0.16;

const FILL_RATE = 3;
const EMPTY_RATE = 1.6;
const LAG_RATE = 5;
const HEEL_GAIN = 0.45;
const HEEL_RATE = 8;

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createBoatPose(heading = 0) {
  return { fill: SAIL_SLACK, heel: 0, lag: heading, last: null };
}

/**
 * Advances the pose by `dt` seconds. Speed is measured from the previous call, like the wake.
 * `heel` is negative while the heading is swinging toward smaller angles, positive the other way.
 */
export function stepBoatPose(pose, { x, z, heading, dt = 0, reducedMotion = false }) {
  const moved = pose.last ? Math.hypot(x - pose.last.x, z - pose.last.z) : 0;
  pose.last = { x, z };
  if (reducedMotion) {
    pose.fill = SAIL_SET;
    pose.heel = 0;
    pose.lag = heading;
    return pose;
  }
  const step = Math.max(0, dt);
  const speed = step > 0 && moved <= WAKE_TELEPORT ? moved / step : 0;
  const moving = speed > WAKE_MIN_SPEED;

  pose.fill += ((moving ? 1 : SAIL_SLACK) - pose.fill) * ease(moving ? FILL_RATE : EMPTY_RATE, step);

  // The hull leans by how far the heading has run ahead of a slower copy of itself.
  const ahead = wrap(heading - pose.lag);
  pose.lag = wrap(pose.lag + ahead * ease(LAG_RATE, step));
  const target = moving ? Math.max(-HEEL_MAX, Math.min(HEEL_MAX, ahead * HEEL_GAIN)) : 0;
  pose.heel += (target - pose.heel) * ease(HEEL_RATE, step);
  return pose;
}
