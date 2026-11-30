// Pure data and interaction rules for the MySQL MCP Go cargo ledger
// and Yoga Fieldbook Warrior II pose study exhibits. No Three.js or DOM imports.

export const CARGO_RECORDS = Object.freeze([
  Object.freeze({ id: 'C-07', status: 'Waiting', location: 'Workshop dock' }),
  Object.freeze({ id: 'C-12', status: 'Loaded', location: 'Docked boat' }),
]);

/** Returns all cargo records whose status is currently 'Waiting'. */
export function queryWaitingCargo(records = CARGO_RECORDS) {
  if (!Array.isArray(records)) return [];
  return records.filter((record) => record?.status === 'Waiting');
}

/** Builds the spoken/displayed summary sentence from the queried waiting records. */
export function formatWaitingSummary(waiting) {
  if (!Array.isArray(waiting) || waiting.length === 0) {
    return 'No cargo is waiting right now.';
  }
  if (waiting.length === 1) {
    const [item] = waiting;
    const place = item.location ? ` at the ${item.location.toLowerCase()}` : '';
    return `${item.id} is still waiting${place}.`;
  }
  const ids = waiting.map((item) => item.id).join(', ');
  return `${ids} are still waiting.`;
}

export const INITIAL_POSE_ANGLE = 0.25;
export const POSE_STEP = Math.PI / 6;

const TWO_PI = Math.PI * 2;

/** Wraps an angle in radians cleanly into [-Math.PI, Math.PI]. */
export function wrapPoseAngle(angle) {
  if (!Number.isFinite(angle)) return 0;
  let wrapped = ((angle + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
  if (wrapped === -Math.PI && angle > 0) wrapped = Math.PI;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

/** Advances a pose turntable angle by `delta` radians, wrapped to [-Math.PI, Math.PI]. */
export function stepPoseAngle(angle, delta) {
  return wrapPoseAngle((Number.isFinite(angle) ? angle : 0) + (Number.isFinite(delta) ? delta : 0));
}

/** Converts horizontal pointer drag `dx` (px) across `width` (px) into rotation radians. */
export function dragToDelta(dx, width) {
  if (!Number.isFinite(dx) || !Number.isFinite(width) || width <= 0) return 0;
  return (dx / width) * TWO_PI;
}

/** Converts a radian angle into normalized display degrees in [0, 359]. */
export function poseDegrees(angle) {
  if (!Number.isFinite(angle)) return 0;
  const deg = Math.round((angle * 180) / Math.PI);
  return ((deg % 360) + 360) % 360;
}
