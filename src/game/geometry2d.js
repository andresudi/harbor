// Coordinates are [x, z]. A positive yaw turns local +z toward +x.
export function insidePolygonXY(polygon, x, z) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j];
    const b = polygon[i];
    const az = a[1], bz = b[1];
    if ((az > z) !== (bz > z) && x < a[0] + (b[0] - a[0]) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}

export function insidePolygon(polygon, [x, z]) {
  return insidePolygonXY(polygon, x, z);
}

export function distanceToPolygon(polygon, [x, z]) {
  let nearestSq = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[j];
    const dx = polygon[i][0] - ax;
    const dz = polygon[i][1] - az;
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lengthSq)) : 0;
    const ex = x - ax - t * dx;
    const ez = z - az - t * dz;
    nearestSq = Math.min(nearestSq, ex * ex + ez * ez);
  }
  return Math.sqrt(nearestSq);
}

export function rectCorners({ x, z, width, depth, angle }) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [
    x + i * width / 2 * cos + j * depth / 2 * sin,
    z - i * width / 2 * sin + j * depth / 2 * cos,
  ]);
}

export function rectsOverlap(a, b, margin = 0) {
  const delta = b.angle - a.angle;
  const cos = Math.abs(Math.cos(delta));
  const sin = Math.abs(Math.sin(delta));
  // Compare the two projected half-extents along each rectangle's own axes.
  for (const [r, other] of [[a, b], [b, a]]) {
    const dx = other.x - r.x;
    const dz = other.z - r.z;
    const localX = dx * Math.cos(r.angle) - dz * Math.sin(r.angle);
    const localZ = dx * Math.sin(r.angle) + dz * Math.cos(r.angle);
    if (Math.abs(localX) >= (r.width + other.width * cos + other.depth * sin) / 2 + margin
      || Math.abs(localZ) >= (r.depth + other.width * sin + other.depth * cos) / 2 + margin) return false;
  }
  return true;
}
