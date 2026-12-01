// A smoothed route through control points, measured along its length, and the give-way rule
// the harbor's boats share: Captain Nara on her closed loop, the supply boat on its open route.
// World coordinates. No Three.js.

/** Centripetal Catmull-Rom: no cusps where the control points are unevenly spaced. */
function catmullRom(p0, p1, p2, p3, u) {
  const gap = (a, b) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-6;
  const t1 = gap(p0, p1), t2 = t1 + gap(p1, p2), t3 = t2 + gap(p2, p3);
  const t = t1 + (t2 - t1) * u;
  const mix = (a, b, ta, tb) => [0, 1].map((k) => ((tb - t) * a[k] + (t - ta) * b[k]) / (tb - ta));
  const a1 = mix(p0, p1, 0, t1), a2 = mix(p1, p2, t1, t2), a3 = mix(p2, p3, t2, t3);
  return mix(mix(a1, a2, 0, t2), mix(a2, a3, t1, t3), t1, t2);
}

/**
 * @param {[number, number][]} points control points, [x, z]
 * @param {{ closed: boolean, perSegment?: number }} options an open route's end segments use the
 *   end point itself as the missing neighbour, so it starts and stops exactly on them
 */
export function createSeaRoute(points, { closed, perSegment = 40 }) {
  const n = points.length;
  const at = closed
    ? (i) => points[((i % n) + n) % n]
    : (i) => points[Math.max(0, Math.min(n - 1, i))];
  const segments = closed ? n : n - 1;
  const samples = [];
  for (let i = 0; i < segments; i += 1) {
    for (let s = 0; s < perSegment; s += 1) samples.push(catmullRom(at(i - 1), at(i), at(i + 1), at(i + 2), s / perSegment));
  }
  if (!closed) samples.push(points[n - 1]);
  const count = samples.length;
  // A closed route's last sample joins its first; an open route stops at its last.
  const last = closed ? count : count - 1;
  const travelled = [0];
  for (let i = 1; i <= last; i += 1) {
    const a = samples[i - 1], b = samples[i % count];
    travelled.push(travelled[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = travelled[last];
  const place = closed
    ? (d) => ((d % length) + length) % length
    : (d) => Math.max(0, Math.min(length, d));

  function sampleAt(distance) {
    const d = place(distance);
    let lo = 0, hi = last;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (travelled[mid] <= d) lo = mid;
      else hi = mid;
    }
    const a = samples[lo], b = samples[(lo + 1) % count];
    const f = (d - travelled[lo]) / ((travelled[lo + 1] - travelled[lo]) || 1);
    return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, heading: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }

  /** Whether a boat lies on the next `reach` units ahead, within `corridor` of the route. */
  function onPath(distance, boat, reach, corridor, direction = 1) {
    for (let ahead = 0.5; ahead <= reach; ahead += 0.5) {
      const d = distance + direction * ahead;
      if (!closed && (d < 0 || d > length)) break;
      const p = sampleAt(d);
      if (Math.hypot(boat.x - p.x, boat.z - p.z) < corridor) return true;
    }
    return false;
  }

  return {
    length,
    sampleAt,
    onPath,
    /** How far along the route control point `i` sits. */
    controlDistance: (i) => travelled[Math.max(0, Math.min(last, i * perSegment))],
    /** True when no boat lies within `corridor` of the stretch between `from` and `to`. */
    wayClear(from, to, boat, corridor) {
      if (!boat) return true;
      const lo = Math.min(from, to), hi = Math.max(from, to);
      for (let d = lo; d < hi + 0.5; d += 0.5) {
        const p = sampleAt(Math.min(d, hi));
        if (Math.hypot(boat.x - p.x, boat.z - p.z) < corridor) return false;
      }
      return true;
    },
    /**
     * Whether a boat keeps (or makes) a sailing boat heave to, measured along the route, not
     * its heading. Once held, it waits a little wider and longer before sailing on.
     */
    giveWay({ distance, held, direction = 1 }, here, boat, { yieldRange, release, corridor }) {
      if (!boat) return false;
      if (held) {
        return Math.hypot(boat.x - here.x, boat.z - here.z) <= release
          && onPath(distance, boat, release, corridor * 1.2, direction);
      }
      return onPath(distance, boat, yieldRange, corridor, direction);
    },
  };
}
