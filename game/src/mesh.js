// mesh.js — tiny geometry builder + matrix math for Solmere Vale.
// Every mesh is flat-shaded triangles with per-vertex colour and a glow flag,
// so the whole world renders in a handful of draw calls with no textures.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function mixHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)];
}
// Deterministic scatter (fixed seed) so the valley is identical on every load.
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export class MeshBuilder {
  constructor() { this.data = []; }
  tri(a, b, c, color, glow = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
    const col = Array.isArray(color) ? color : hexRgb(color);
    for (const p of [a, b, c]) this.data.push(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2], glow);
  }
  quad(a, b, c, d, color, glow = 0) { this.tri(a, b, c, color, glow); this.tri(a, c, d, color, glow); }
  // Axis-aligned or yaw-rotated box centred at (x,y,z).
  box(x, y, z, w, h, d, color, yaw = 0, glow = 0) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw), hw = w / 2, hh = h / 2, hd = d / 2;
    const P = (px, py, pz) => [x + px * cs - pz * sn, y + py, z + px * sn + pz * cs];
    const c = [P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, -hh, hd), P(-hw, -hh, hd),
               P(-hw, hh, -hd), P(hw, hh, -hd), P(hw, hh, hd), P(-hw, hh, hd)];
    this.quad(c[0], c[1], c[2], c[3], color, glow); this.quad(c[4], c[7], c[6], c[5], color, glow);
    this.quad(c[0], c[4], c[5], c[1], color, glow); this.quad(c[1], c[5], c[6], c[2], color, glow);
    this.quad(c[2], c[6], c[7], c[3], color, glow); this.quad(c[3], c[7], c[4], c[0], color, glow);
  }
  // Pitched roof prism: ridge along local X.
  prism(x, y, z, w, h, d, color, yaw = 0) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw), hw = w / 2, hd = d / 2;
    const P = (px, py, pz) => [x + px * cs - pz * sn, y + py, z + px * sn + pz * cs];
    const a = P(-hw, 0, -hd), b = P(hw, 0, -hd), c = P(hw, 0, hd), d2 = P(-hw, 0, hd);
    const e = P(-hw, h, 0), f = P(hw, h, 0);
    this.quad(a, b, f, e, color); this.quad(c, d2, e, f, color);
    this.tri(b, c, f, color); this.tri(d2, a, e, color);
  }
  cone(x, y, z, r, h, color, seg = 8, glow = 0) {
    const apex = [x, y + h, z];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
      this.tri([x + Math.cos(a0) * r, y, z + Math.sin(a0) * r],
               [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], apex, color, glow);
    }
  }
  cylinder(x, y, z, r0, r1, h, color, seg = 10, glow = 0, capTop = true) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
      const b0 = [x + Math.cos(a0) * r0, y, z + Math.sin(a0) * r0];
      const b1 = [x + Math.cos(a1) * r0, y, z + Math.sin(a1) * r0];
      const t0 = [x + Math.cos(a0) * r1, y + h, z + Math.sin(a0) * r1];
      const t1 = [x + Math.cos(a1) * r1, y + h, z + Math.sin(a1) * r1];
      this.quad(b0, b1, t1, t0, color, glow);
      if (capTop) this.tri(t0, t1, [x, y + h, z], color, glow);
    }
  }
  sphere(x, y, z, r, color, seg = 8, squash = 1, glow = 0) {
    for (let i = 0; i < seg; i++) {
      const th0 = (i / seg) * Math.PI, th1 = ((i + 1) / seg) * Math.PI;
      for (let j = 0; j < seg; j++) {
        const ph0 = (j / seg) * TAU, ph1 = ((j + 1) / seg) * TAU;
        const P = (th, ph) => [x + r * Math.sin(th) * Math.cos(ph), y + r * squash * Math.cos(th), z + r * Math.sin(th) * Math.sin(ph)];
        this.quad(P(th0, ph0), P(th0, ph1), P(th1, ph1), P(th1, ph0), color, glow);
      }
    }
  }
  // Tapered limb/beam between two points, for arms, legs, braces, branches.
  beam(a, b, r, color, glow = 0) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    const up = Math.abs(dy / len) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let ux = dy * up[2] - dz * up[1], uy = dz * up[0] - dx * up[2], uz = dx * up[1] - dy * up[0];
    const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const vx = (dy * uz - dz * uy) / len, vy = (dz * ux - dx * uz) / len, vz = (dx * uy - dy * ux) / len;
    const ring = (p) => [[p[0] + ux * r, p[1] + uy * r, p[2] + uz * r], [p[0] + vx * r, p[1] + vy * r, p[2] + vz * r],
                         [p[0] - ux * r, p[1] - uy * r, p[2] - uz * r], [p[0] - vx * r, p[1] - vy * r, p[2] - vz * r]];
    const A = ring(a), B = ring(b);
    for (let i = 0; i < 4; i++) this.quad(A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i], color, glow);
  }
  get count() { return this.data.length / 10; }
  toArray() { return new Float32Array(this.data); }
}

// Column-major 4x4 helpers (WebGL order).
export function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), m = new Float32Array(16);
  m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}
export function mat4LookAt(eye, target, up = [0, 1, 0]) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const m = new Float32Array(16);
  m[0] = xx; m[1] = yx; m[2] = zx; m[4] = xy; m[5] = yy; m[6] = zy; m[8] = xz; m[9] = yz; m[10] = zz;
  m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]); m[15] = 1;
  return m;
}
export function mat4Multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
export function projectPoint(mvp, p, w, h) {
  const x = mvp[0] * p[0] + mvp[4] * p[1] + mvp[8] * p[2] + mvp[12];
  const y = mvp[1] * p[0] + mvp[5] * p[1] + mvp[9] * p[2] + mvp[13];
  const z = mvp[2] * p[0] + mvp[6] * p[1] + mvp[10] * p[2] + mvp[14];
  const ww = mvp[3] * p[0] + mvp[7] * p[1] + mvp[11] * p[2] + mvp[15];
  if (ww <= 0.1) return null;
  return { x: (x / ww * 0.5 + 0.5) * w, y: (0.5 - y / ww * 0.5) * h, depth: z / ww };
}
