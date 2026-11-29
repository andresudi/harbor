// Fade only scenery between the camera and the boat. The last three percent
// belongs to the boat's own immediate surroundings.
export function occluders(eye, target, spheres) {
  const dx = target.x - eye.x;
  const dy = target.y - eye.y;
  const dz = target.z - eye.z;
  const lengthSq = dx * dx + dy * dy + dz * dz;
  if (lengthSq === 0) return [];
  const ids = [];
  for (const { id, center, radius } of spheres) {
    const x = center.x - eye.x;
    const y = center.y - eye.y;
    const z = center.z - eye.z;
    const t = (x * dx + y * dy + z * dz) / lengthSq;
    if (t <= 0 || t >= 0.97) continue;
    const distanceSq = (x - t * dx) ** 2 + (y - t * dy) ** 2 + (z - t * dz) ** 2;
    if (distanceSq < radius * radius) ids.push(id);
  }
  return ids;
}
