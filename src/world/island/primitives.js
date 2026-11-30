import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry } from 'three';

const colors = new Map();
const ico = new IcosahedronGeometry(1).getAttribute('position');
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const length = Math.hypot(...a) || 1;
  return a.map(n => n / length);
};

// A builder keeps tiny details in CPU buffers until the entire object is ready for batching.
export class Builder {
  constructor() {
    this.positions = [];
    this.colors = [];
  }

  tri(a, b, c, paint, value = 1) {
    if (!colors.has(paint)) colors.set(paint, new Color(paint));
    const { r, g, b: blue } = colors.get(paint);
    this.positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(r * value, g * value, blue * value);
  }

  quad(a, b, c, d, paint, value = 1) {
    this.tri(a, b, d, paint, value);
    this.tri(b, c, d, paint, value);
  }

  box(x, y, z, width, height, depth, paint, value = 1, yaw = 0) {
    const dx = width / 2, dy = height / 2, dz = depth / 2;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const point = (i, j, k) => [x + i * dx * cos + k * dz * sin, y + j * dy, z - i * dx * sin + k * dz * cos];
    const a = point(-1, -1, 1), b = point(1, -1, 1), c = point(1, 1, 1), d = point(-1, 1, 1);
    const e = point(-1, -1, -1), f = point(1, -1, -1), g = point(1, 1, -1), h = point(-1, 1, -1);
    this.quad(a, b, c, d, paint, value);
    this.quad(f, e, h, g, paint, value);
    this.quad(e, a, d, h, paint, value);
    this.quad(b, f, g, c, paint, value);
    this.quad(d, c, g, h, paint, value);
    this.quad(e, f, b, a, paint, value);
  }

  beam(a, b, r1, r2, paint, sides = 6, value = 1) {
    const axis = unit(subtract(b, a));
    const u = unit(cross(Math.abs(axis[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], axis));
    const v = cross(axis, u);
    const ring = (p, radius, index) => {
      const angle = index * Math.PI * 2 / sides;
      return p.map((n, j) => n + radius * (u[j] * Math.cos(angle) + v[j] * Math.sin(angle)));
    };
    let bottom = ring(a, r1, 0), top = ring(b, r2, 0);
    for (let i = 1; i <= sides; i++) {
      const nextBottom = ring(a, r1, i), nextTop = ring(b, r2, i);
      this.quad(bottom, nextBottom, nextTop, top, paint, value);
      if (r1) this.tri(a, nextBottom, bottom, paint, value);
      if (r2) this.tri(b, top, nextTop, paint, value);
      bottom = nextBottom;
      top = nextTop;
    }
  }

  rock(x, y, z, rx, ry, rz, paint, yaw = 0, value = 1) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const vertex = i => {
      const dx = ico.getX(i) * rx, dz = ico.getZ(i) * rz;
      return [x + dx * cos + dz * sin, y + ico.getY(i) * ry, z - dx * sin + dz * cos];
    };
    for (let i = 0; i < ico.count; i += 3) this.tri(vertex(i), vertex(i + 1), vertex(i + 2), paint, value);
  }

  finish(x = 0, y = 0, z = 0, angle = 0) {
    if (!this.positions.length) return null;
    const geometry = new BufferGeometry();
    const cos = Math.cos(angle), sin = Math.sin(angle);
    for (let i = 0; i < this.positions.length; i += 3) {
      const dx = this.positions[i], dz = this.positions[i + 2];
      this.positions[i] = x + dx * cos + dz * sin;
      this.positions[i + 1] += y;
      this.positions[i + 2] = z - dx * sin + dz * cos;
    }
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

export function noise(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
