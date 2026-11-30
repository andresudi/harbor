// Which parts of the island stand between the camera and the boat.
//
// The island is recorded as a height grid: for every 1×1 cell, the tallest thing in it
// and the chunk that thing belongs to. A sightline is walked in half-cell steps; any cell
// standing above the line at that point blocks it. Testing against each chunk's bounding
// sphere instead faded whole 20-unit chunks the sightline never actually touched.

export function createHeightGrid({ minX, minZ, cols, rows, cell }) {
  return {
    minX, minZ, cols, rows, cell,
    heights: new Float32Array(cols * rows),
    owners: new Int32Array(cols * rows).fill(-1),
  };
}

function cellIndex(grid, x, z) {
  const col = Math.floor((x - grid.minX) / grid.cell);
  const row = Math.floor((z - grid.minZ) / grid.cell);
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return -1;
  return row * grid.cols + col;
}

/** Records something `height` tall at (x, z), owned by `owner`; the tallest thing in a cell owns it. */
export function raise(grid, x, z, height, owner) {
  const i = cellIndex(grid, x, z);
  if (i < 0 || height <= grid.heights[i]) return;
  grid.heights[i] = height;
  grid.owners[i] = owner;
}

/**
 * Owners of the cells that stand above any eye→target sightline, each once.
 * The last 3% of each line is left out: that is the boat's own surroundings.
 */
export function sightlineBlockers(grid, eye, targets) {
  const blockers = new Set();
  for (const target of targets) {
    const dx = target.x - eye.x, dy = target.y - eye.y, dz = target.z - eye.z;
    const steps = Math.ceil(Math.hypot(dx, dz) / (grid.cell / 2));
    for (let s = 1; s < steps * 0.97; s += 1) {
      const t = s / steps;
      const i = cellIndex(grid, eye.x + dx * t, eye.z + dz * t);
      if (i >= 0 && grid.owners[i] >= 0 && grid.heights[i] > eye.y + dy * t) blockers.add(grid.owners[i]);
    }
  }
  return [...blockers];
}
