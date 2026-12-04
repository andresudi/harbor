import { EASTERN_SKERRIES } from '../../game/island.js';
import { Builder, noise } from './primitives.js';

// Broad ledges above the sand, with olive moss only on the two lower shelves of the far islet.
const LEDGES = [
  [
    { x: 114.6, z: -43.8, rx: 4.35, rz: 2.6, height: 4.3, yaw: 0.2 },
    { x: 109, z: -41.3, rx: 4.6, rz: 2.55, height: 2.8, yaw: -0.13, moss: true },
    { x: 114.4, z: -39.1, rx: 3.95, rz: 1.85, height: 1.65, yaw: 0.13, moss: true },
    { x: 105.2, z: -40.5, rx: 0.65, rz: 0.42, height: 0.34, yaw: 0.2 },
    { x: 118.55, z: -39.5, rx: 0.64, rz: 0.45, height: 0.33, yaw: -0.3 },
  ],
  [
    { x: 91, z: 3.8, rx: 4.25, rz: 2.65, height: 2.25, yaw: 0.08 },
    { x: 93.7, z: 5.2, rx: 2.9, rz: 1.55, height: 1.05, yaw: -0.32 },
  ],
  [
    { x: 103.3, z: 5.85, rx: 1.35, rz: 1.22, height: 1.35, yaw: 0.3 },
  ],
];
const SLATE = ['#61748b', '#6f819a', '#52677e', '#667e94', '#74899e'];
const RIM = [[1,-0.13],[0.72,0.56],[0.06,0.93],[-0.65,0.62],[-1,0.04],[-0.62,-0.73],[0.26,-1],[0.83,-0.65]];

function addLedge(art, ground, { x, z, rx, rz, height, yaw, moss }) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const ring = (y, scale, lean) => RIM.map(([u, v], i) => {
    const dx = (u * scale + lean) * rx;
    const dz = v * scale * rz;
    const rough = y * 0.14 * (noise(i, x + z) - 0.5);
    return [x + dx * cos + dz * sin, ground + y + rough, z - dx * sin + dz * cos];
  });
  const base = ring(-0.03, 1, 0);
  const shoulder = ring(height * 0.65, 0.88, 0.04);
  const top = ring(height, 0.62, 0.12);
  const crown = [x + 0.12 * rx * cos, ground + height * 1.03, z - 0.12 * rx * sin];
  for (let i = 0; i < RIM.length; i++) {
    const next = (i + 1) % RIM.length;
    const paint = SLATE[Math.floor(noise(i + x, z) * SLATE.length)];
    art.quad(base[i], shoulder[i], shoulder[next], base[next], paint, 0.83);
    art.quad(shoulder[i], top[i], top[next], shoulder[next], paint);
    art.tri(crown, top[next], top[i], moss ? '#83915d' : paint, 1.08);
  }
}

export function buildEasternSkerries() {
  return EASTERN_SKERRIES.map(({ height }, i) => {
    const art = new Builder();
    for (const ledge of LEDGES[i]) addLedge(art, height, ledge);
    return { solid: art.finish() };
  });
}
