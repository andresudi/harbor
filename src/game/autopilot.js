// Pure water-route planner and steering controller for autopilot around the island.
// Uses the same RING waypoints and isWater check as manual sailing, so autopilot
// never clips land and hands control straight back on any manual input.

import { PLACES, RING, isWater } from './island.js';

const SAMPLE_STEP = 0.75;
const WAYPOINT_REACH = 2.4;
const DOCK_ARRIVE = 1.6;

/** True when every sample along the straight line from `a` to `b` floats clear of land. */
export function isSegmentClear(a, b, checkWater = isWater) {
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const steps = Math.max(1, Math.ceil(dist / SAMPLE_STEP));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    if (!checkWater(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false;
  }
  return true;
}

function nearestRingIndex(point, checkWater) {
  let bestClear = -1;
  let bestClearDist = Infinity;
  let bestAny = 0;
  let bestAnyDist = Infinity;
  RING.forEach((wp, i) => {
    const d = Math.hypot(wp[0] - point[0], wp[1] - point[1]);
    if (d < bestAnyDist) {
      bestAnyDist = d;
      bestAny = i;
    }
    if (d < bestClearDist && isSegmentClear(point, wp, checkWater)) {
      bestClearDist = d;
      bestClear = i;
    }
  });
  return bestClear >= 0 ? bestClear : bestAny;
}

function ringArc(start, end, step) {
  const n = RING.length;
  const indices = [start];
  let cur = start;
  while (cur !== end) {
    cur = (cur + step + n) % n;
    indices.push(cur);
  }
  return indices.map((i) => RING[i]);
}

function pathLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return total;
}

/** Removes unnecessary intermediate waypoints when a straight shortcut stays on water. */
function simplify(start, points, checkWater) {
  const out = [];
  let cursor = start;
  let i = 0;
  while (i < points.length) {
    let furthest = i;
    for (let j = points.length - 1; j > i; j -= 1) {
      if (isSegmentClear(cursor, points[j], checkWater)) {
        furthest = j;
        break;
      }
    }
    out.push(points[furthest]);
    cursor = points[furthest];
    i = furthest + 1;
  }
  return out;
}

/**
 * Plans a water route from `{ x, z }` to `PLACES[placeId].dock`.
 * Returns an array of `[x, z]` waypoints ending at the dock, or `null` for an unknown place.
 */
export function planRoute(from, placeId, checkWater = isWater) {
  const place = PLACES[placeId];
  if (!place) return null;
  const start = [from.x, from.z];
  const goal = [place.dock.x, place.dock.z];
  if (isSegmentClear(start, goal, checkWater)) return [goal];

  const entry = nearestRingIndex(start, checkWater);
  const exit = nearestRingIndex(goal, checkWater);
  const cw = ringArc(entry, exit, 1);
  const ccw = ringArc(entry, exit, -1);
  const arc = pathLength([start, ...cw, goal]) <= pathLength([start, ...ccw, goal]) ? cw : ccw;
  return simplify(start, [...arc, goal], checkWater);
}

/**
 * Advances along `route` from `boat` ({ x, z }) and returns the steering vector
 * for `stepBoat` plus whether the final dock has been reached.
 */
export function stepAutopilot(route, boat) {
  if (!route || route.length === 0) return { vector: [0, 0], arrived: true, remaining: [] };
  const remaining = route.slice();
  while (remaining.length > 1) {
    const [wx, wz] = remaining[0];
    if (Math.hypot(wx - boat.x, wz - boat.z) <= WAYPOINT_REACH) remaining.shift();
    else break;
  }
  const [tx, tz] = remaining[0];
  const dx = tx - boat.x;
  const dz = tz - boat.z;
  const dist = Math.hypot(dx, dz);
  if (remaining.length === 1 && dist <= DOCK_ARRIVE) {
    return { vector: [0, 0], arrived: true, remaining: [] };
  }
  return {
    vector: dist > 1e-6 ? [dx / dist, dz / dist] : [0, 0],
    arrived: false,
    remaining,
  };
}
