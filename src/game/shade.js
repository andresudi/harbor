export function contactShade(heightAboveGround, normalY) {
  const t = Math.max(0, Math.min(1, heightAboveGround / 1.2));
  const base = 0.6 + 0.4 * t * t * (3 - 2 * t);
  return normalY < -0.5 ? base * 0.65 : base;
}
