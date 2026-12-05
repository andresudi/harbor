// Texel centers are sampled in world XZ. Outside each polygon's padded bounds
// even its nearest edge is too far away to change the clamped distance.
// Each row precomputes scanline crossings (for O(1) inside tests across columns)
// and filters polygon edges by vertical range so distance checks only touch nearby segments.
export function shoreDistanceField({ polygons, minX, minZ, size, cells, maxDistance, rangeByPolygon }) {
  const field = new Float32Array(cells * cells).fill(maxDistance);
  const step = size / cells;
  const crossings = [];
  const activeEdges = [];

  for (const polygon of polygons) {
    const n = polygon.length;
    if (n < 3) continue;
    const range = rangeByPolygon?.get(polygon) ?? maxDistance;
    const scale = maxDistance / range;

    // Precompute flat per-edge geometry once per polygon to avoid inner-loop allocations.
    const ax = new Float64Array(n);
    const az = new Float64Array(n);
    const dx = new Float64Array(n);
    const dz = new Float64Array(n);
    const invLenSq = new Float64Array(n);
    const eMinX = new Float64Array(n);
    const eMaxX = new Float64Array(n);
    const eMinZ = new Float64Array(n);
    const eMaxZ = new Float64Array(n);

    let pMinX = Infinity, pMaxX = -Infinity, pMinZ = Infinity, pMaxZ = -Infinity;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const x0 = polygon[j][0], z0 = polygon[j][1];
      const x1 = polygon[i][0], z1 = polygon[i][1];
      ax[i] = x0;
      az[i] = z0;
      dx[i] = x1 - x0;
      dz[i] = z1 - z0;
      const lenSq = dx[i] * dx[i] + dz[i] * dz[i];
      invLenSq[i] = lenSq ? 1 / lenSq : 0;
      eMinX[i] = x0 < x1 ? x0 : x1;
      eMaxX[i] = x0 > x1 ? x0 : x1;
      eMinZ[i] = z0 < z1 ? z0 : z1;
      eMaxZ[i] = z0 > z1 ? z0 : z1;
      if (x1 < pMinX) pMinX = x1;
      if (x1 > pMaxX) pMaxX = x1;
      if (z1 < pMinZ) pMinZ = z1;
      if (z1 > pMaxZ) pMaxZ = z1;
    }

    const firstCol = Math.max(0, Math.floor((pMinX - range - minX) / step));
    const lastCol = Math.min(cells - 1, Math.floor((pMaxX + range - minX) / step));
    const firstRow = Math.max(0, Math.floor((pMinZ - range - minZ) / step));
    const lastRow = Math.min(cells - 1, Math.floor((pMaxZ + range - minZ) / step));

    for (let row = firstRow; row <= lastRow; row++) {
      const z = minZ + (row + 0.5) * step;
      const rowOffset = row * cells;

      // Collect scanline x-intersections and edges vertically within `range` of this row.
      crossings.length = 0;
      activeEdges.length = 0;
      for (let i = 0; i < n; i++) {
        const z0 = az[i];
        const z1 = z0 + dz[i];
        if ((z0 > z) !== (z1 > z)) {
          crossings.push(ax[i] + dx[i] * (z - z0) / dz[i]);
        }
        if (z >= eMinZ[i] - range && z <= eMaxZ[i] + range) {
          activeEdges.push(i);
        }
      }
      const crossCount = crossings.length;
      if (crossCount > 1) crossings.sort((a, b) => a - b);
      const activeCount = activeEdges.length;
      if (crossCount === 0 && activeCount === 0) continue;

      let crossPtr = 0;
      let inside = false;
      for (let col = firstCol; col <= lastCol; col++) {
        const x = minX + (col + 0.5) * step;
        while (crossPtr < crossCount && crossings[crossPtr] <= x) {
          inside = !inside;
          crossPtr += 1;
        }
        const index = rowOffset + col;
        const current = field[index];
        if (current === 0) continue;
        if (inside) {
          field[index] = 0;
          continue;
        }
        const limit = current / scale;
        let bestSq = limit * limit;
        let improved = false;
        for (let k = 0; k < activeCount; k++) {
          const e = activeEdges[k];
          if (x < eMinX[e] - limit || x > eMaxX[e] + limit) continue;
          const vx = x - ax[e];
          const vz = z - az[e];
          let t = (vx * dx[e] + vz * dz[e]) * invLenSq[e];
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          const ex = vx - t * dx[e];
          const ez = vz - t * dz[e];
          const dSq = ex * ex + ez * ez;
          if (dSq < bestSq) {
            bestSq = dSq;
            improved = true;
          }
        }
        if (improved) field[index] = Math.sqrt(bestSq) * scale;
      }
    }
  }
  return field;
}
