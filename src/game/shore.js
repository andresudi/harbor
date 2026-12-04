import { distanceToPolygon, insidePolygon } from './geometry2d.js';

// Texel centers are sampled in world XZ. Outside each polygon's padded bounds
// even its nearest edge is too far away to change the clamped distance.
export function shoreDistanceField({ polygons, minX, minZ, size, cells, maxDistance, rangeByPolygon }) {
  const field = new Float32Array(cells * cells).fill(maxDistance);
  const step = size / cells;
  for (const polygon of polygons) {
    const range = rangeByPolygon?.get(polygon) ?? maxDistance;
    const scale = maxDistance / range;
    const xs = polygon.map(p => p[0]);
    const zs = polygon.map(p => p[1]);
    const firstCol = Math.max(0, Math.floor((Math.min(...xs) - range - minX) / step));
    const lastCol = Math.min(cells - 1, Math.floor((Math.max(...xs) + range - minX) / step));
    const firstRow = Math.max(0, Math.floor((Math.min(...zs) - range - minZ) / step));
    const lastRow = Math.min(cells - 1, Math.floor((Math.max(...zs) + range - minZ) / step));
    for (let row = firstRow; row <= lastRow; row++) {
      const z = minZ + (row + 0.5) * step;
      for (let col = firstCol; col <= lastCol; col++) {
        const index = row * cells + col;
        const point = [minX + (col + 0.5) * step, z];
        field[index] = insidePolygon(polygon, point) ? 0
          : Math.min(field[index], distanceToPolygon(polygon, point) * scale);
      }
    }
  }
  return field;
}
