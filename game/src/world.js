// world.js — Solmere Vale itself: sculpted heightfield terrain, the lantern road,
// five landmarks, village, forest, lake, mountains, sky. All procedural,
// all flat-shaded low-poly, built once into static meshes.
import { MeshBuilder, clamp, lerp, smooth, mixHex, rng, TAU } from './mesh.js';

export const WORLD_R = 215;
export const WATER_Y = 0.9;
export const START = { x: 3, z: 162, yaw: Math.PI }; // facing north into the vale

export const LANDMARKS = [
  { id: 'village', name: 'Emberwick Village', x: 0, z: 146, flat: 3.0, r: 30, icon: '#ffb347', blurb: 'Home of the Lantern Guild' },
  { id: 'windmill', name: 'Windmill Hill', x: -96, z: 56, flat: 9.5, r: 24, icon: '#ffd94d', blurb: 'Miller Bram waits for his lantern' },
  { id: 'shrine', name: 'Mirror Lake Shrine', x: 38, z: 0, flat: 2.4, r: 20, icon: '#4dd8c2', blurb: 'Light the shrine across the bridge' },
  { id: 'lighthouse', name: 'Gullcry Lighthouse', x: 124, z: -40, flat: 4.6, r: 22, icon: '#ff6b5e', blurb: 'Keeper Sella needs a fresh flame' },
  { id: 'castle', name: 'Thornkeep Castle', x: -58, z: -110, flat: 13.0, r: 30, icon: '#8fa8ff', blurb: 'The gate lantern has gone dark' },
  { id: 'observatory', name: 'Sunspire Observatory', x: 74, z: -148, flat: 25.0, r: 26, icon: '#d9a0ff', blurb: 'Last lantern, highest window' },
];

// The lantern road: one readable route threading every landmark in quest order.
export const ROAD = [
  [2, 176], [1, 156], [-6, 132], [-24, 110], [-48, 90], [-76, 72], [-96, 58],
  [-84, 34], [-56, 20], [-24, 12], [6, 6], [38, 0], [66, -8], [96, -22], [122, -38],
  [100, -62], [62, -76], [24, -86], [-16, -96], [-52, -108], [-30, -126],
  [6, -136], [42, -144], [72, -148],
];

function rawHeight(x, z) {
  let h = 3.0
    + 1.9 * Math.sin(x * 0.018 + 1.7) * Math.cos(z * 0.015 - 0.6)
    + 0.9 * Math.sin(x * 0.047 + 0.4) * Math.sin(z * 0.04 + 2.1)
    + 0.28 * Math.sin(x * 0.11) * Math.cos(z * 0.09);
  h += smooth(60, 200, -z) * (24 + 9 * Math.sin(x * 0.028 + 1.2));   // northern range
  h += smooth(95, 210, -x) * 15;                                     // western hills
  h += smooth(170, 220, z) * 9;                                      // southern rim
  h += smooth(150, 220, x) * smooth(40, 140, Math.abs(z + 30)) * 12; // far east headland
  // Mirror Lake basin in the east, with an inlet reaching the shrine bridge.
  const dLake = Math.hypot((x - 162) / 92, (z + 6) / 82);
  h = lerp(h, -2.6, smooth(1.08, 0.7, dLake));
  const dInlet = Math.hypot((x - 52) / 46, (z - 2) / 17);
  h = lerp(h, -1.8, smooth(1.05, 0.62, dInlet) * 0.92);
  const dPond = Math.hypot(x + 34, z - 118) / 17;
  h = lerp(h, 0.2, smooth(1.0, 0.55, dPond));
  for (const L of LANDMARKS) {
    const d = Math.hypot(x - L.x, z - L.z);
    h = lerp(L.flat, h, smooth(L.r * 0.45, L.r, d));
  }
  return h;
}

const roadHeights = ROAD.map(([x, z]) => rawHeight(x, z));
for (let pass = 0; pass < 3; pass++) {
  for (let i = 1; i < roadHeights.length - 1; i++) {
    roadHeights[i] = (roadHeights[i - 1] + roadHeights[i] * 2 + roadHeights[i + 1]) / 4;
  }
}

export function roadDistance(x, z) {
  let best = 1e9, bestH = 3;
  for (let i = 0; i < ROAD.length - 1; i++) {
    const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1);
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) { best = d; bestH = lerp(roadHeights[i], roadHeights[i + 1], t); }
  }
  return { d: best, h: bestH };
}

export function heightAt(x, z) {
  let h = rawHeight(x, z);
  const rd = roadDistance(x, z);
  h = lerp(h, rd.h, smooth(10, 3.6, rd.d) * 0.88);
  return h;
}

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function terrainColor(x, z, h, slope) {
  const n = hash2(Math.round(x / 5), Math.round(z / 5));
  if (h < WATER_Y + 0.55) return mixHex('#e8cf9a', '#d9ba7c', n);              // shore sand
  if (h > 30) return mixHex('#eef2f8', '#cfdceC', n);                          // snow
  if (slope > 1.15 || h > 23) return mixHex('#8b7d8f', '#6f6178', n);          // violet rock
  if (h > 15) return mixHex('#7fae6d', '#67955c', n);                          // high pasture
  const meadow = 0.5 + 0.5 * Math.sin(x * 0.03 + 2.0) * Math.cos(z * 0.026);
  let c = mixHex('#63ad5f', '#7fbf62', meadow);
  if (n > 0.9) c = mixHex('#8fc264', '#a5cc6e', n);                           // sunlit patches
  if (Math.hypot(x + 96, z - 56) < 34 && z > 40) c = mixHex('#dfba5c', '#d3a94e', n); // wheat
  return c;
}

export function buildTerrain() {
  const b = new MeshBuilder(), step = 5, R = WORLD_R + 12;
  for (let x = -R; x < R; x += step) {
    for (let z = -R; z < R; z += step) {
      const h00 = heightAt(x, z), h10 = heightAt(x + step, z);
      const h01 = heightAt(x, z + step), h11 = heightAt(x + step, z + step);
      const hAvg = (h00 + h10 + h01 + h11) / 4;
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      const c = terrainColor(x + step / 2, z + step / 2, hAvg, slope);
      const flip = hash2(x, z) > 0.5;
      if (flip) {
        b.tri([x, h00, z], [x, h01, z + step], [x + step, h11, z + step], c);
        b.tri([x, h00, z], [x + step, h11, z + step], [x + step, h10, z], c);
      } else {
        b.tri([x, h00, z], [x + step, h10, z], [x, h01, z + step], c);
        b.tri([x + step, h10, z], [x + step, h11, z + step], [x, h01, z + step], c);
      }
    }
  }
  // Mirror Lake: one calm sheet under the whole vale, only seen in the basins.
  const w = new MeshBuilder(), S = 460;
  const wc = mixHex('#2fa8b8', '#57c8c0', 0.4);
  w.quad([-S, WATER_Y, -S], [S, WATER_Y, -S], [S, WATER_Y, S], [-S, WATER_Y, S], wc, 0.16);
  // Sun glitter path on the lake.
  const rand = rng(777);
  for (let i = 0; i < 90; i++) {
    const x = 95 + rand() * 130, z = -70 + rand() * 130, s = 1.2 + rand() * 2.6;
    w.quad([x - s, WATER_Y + 0.05, z], [x + s, WATER_Y + 0.05, z], [x + s, WATER_Y + 0.05, z + 0.5], [x - s, WATER_Y + 0.05, z + 0.5], '#ffe9b0', 0.9);
  }
  return { terrain: b, water: w };
}

export function roadSamples() {
  // Catmull-Rom through ROAD so the route bends like a real country lane.
  const pts = [];
  const P = (i) => ROAD[clamp(i, 0, ROAD.length - 1)];
  for (let i = 0; i < ROAD.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const segs = Math.max(4, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3));
    for (let s = 0; s < segs; s++) {
      const t = s / segs, t2 = t * t, t3 = t2 * t;
      const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  pts.push(ROAD[ROAD.length - 1].slice());
  return pts;
}

export const colliders = [];
function collide(x, z, r) { colliders.push({ x, z, r }); }

function house(b, x, z, yaw, wall, roof, s = 1) {
  const y = heightAt(x, z);
  b.box(x, y + 1.7 * s, z, 6.4 * s, 3.4 * s, 5.2 * s, wall, yaw);
  b.prism(x, y + 3.4 * s, z, 7.2 * s, 2.3 * s, 6.0 * s, roof, yaw);
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  b.box(x + fx * 2.65 * s, y + 1.15 * s, z + fz * 2.65 * s, 1.1 * s, 2.3 * s, 0.18, '#6b4226', yaw);
  for (const side of [-1.7, 1.7]) {
    const wx = x + fx * 2.65 * s + Math.cos(yaw) * side * s;
    const wz = z + fz * 2.65 * s - Math.sin(yaw) * side * s;
    b.box(wx, y + 2.0 * s, wz, 0.95 * s, 0.95 * s, 0.16, '#ffd98a', yaw, 0.85);
  }
  b.box(x - Math.cos(yaw) * 1.8 * s, y + 4.6 * s, z + Math.sin(yaw) * 1.8 * s, 0.7 * s, 1.6 * s, 0.7 * s, '#9a8a94', yaw);
  collide(x, z, 3.6 * s);
}

function pine(b, x, z, s, tint) {
  const y = heightAt(x, z);
  b.cylinder(x, y, z, 0.32 * s, 0.22 * s, 1.8 * s, '#6b4226', 6);
  b.cone(x, y + 1.4 * s, z, 2.1 * s, 3.4 * s, tint, 8);
  b.cone(x, y + 3.2 * s, z, 1.6 * s, 2.9 * s, tint, 8);
  b.cone(x, y + 4.9 * s, z, 1.05 * s, 2.3 * s, tint, 8);
  collide(x, z, 0.8 * s);
}
function roundTree(b, x, z, s, leaf) {
  const y = heightAt(x, z);
  b.cylinder(x, y, z, 0.4 * s, 0.26 * s, 2.6 * s, '#7a4a2a', 6);
  b.sphere(x, y + 4.1 * s, z, 2.5 * s, leaf, 8, 0.88);
  b.sphere(x + 1.5 * s, y + 3.3 * s, z + 0.6 * s, 1.6 * s, leaf, 7, 0.9);
  b.sphere(x - 1.4 * s, y + 3.5 * s, z - 0.5 * s, 1.4 * s, leaf, 7, 0.9);
  collide(x, z, 0.9 * s);
}
function lanternPost(b, x, z, tall = 3.1) {
  const y = heightAt(x, z);
  b.cylinder(x, y, z, 0.13, 0.1, tall, '#4a3428', 6);
  b.box(x, y + tall + 0.32, z, 0.62, 0.72, 0.62, '#3a2c34');
  b.sphere(x, y + tall + 0.32, z, 0.34, '#ffc46b', 7, 1, 1.6);
  b.cone(x, y + tall + 0.72, z, 0.55, 0.45, '#8a4a3a', 4);
}

export function buildWorld() {
  const b = new MeshBuilder();
  const rand = rng(20261225);

  // --- The lantern road ribbon + glowing guide stones ---
  const samples = roadSamples();
  for (let i = 0; i < samples.length - 1; i++) {
    const [x0, z0] = samples[i], [x1, z1] = samples[i + 1];
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l, nz = dx / l, wHalf = 2.9;
    const y0 = heightAt(x0, z0) + 0.16, y1 = heightAt(x1, z1) + 0.16;
    const c = i % 2 ? '#dfc08a' : '#d4b078';
    b.quad([x0 - nx * wHalf, y0, z0 - nz * wHalf], [x0 + nx * wHalf, y0, z0 + nz * wHalf],
           [x1 + nx * wHalf, y1, z1 + nz * wHalf], [x1 - nx * wHalf, y1, z1 - nz * wHalf], c);
    if (i % 7 === 3) { // pale centre dashes showing the way onward
      b.quad([x0 - nx * 0.32, y0 + 0.05, z0 - nz * 0.32], [x0 + nx * 0.32, y0 + 0.05, z0 + nz * 0.32],
             [x1 + nx * 0.32, y1 + 0.05, z1 + nz * 0.32], [x1 - nx * 0.32, y1 + 0.05, z1 - nz * 0.32], '#fff3d0', 0.25);
    }
    if (i % 16 === 8) lanternPost(b, x0 + nx * 4.1 * (i % 32 === 8 ? 1 : -1), z0 + nz * 4.1 * (i % 32 === 8 ? 1 : -1));
  }

  // --- Emberwick Village ---
  const walls = ['#f3e2c2', '#f7d9b8', '#efe6d4', '#f2cfae', '#e9dfc8'];
  const roofs = ['#c65a3d', '#a84a52', '#d97b4a', '#8a5a7a', '#bf5f45'];
  const villageHouses = [[-14, 138, 0.5], [13, 140, -0.4], [-16, 154, 1.2], [15, 156, -1.1],
    [-11, 166, 0.2], [12, 168, -0.2], [-24, 146, 1.5], [24, 148, -1.5], [0, 132, 0]];
  villageHouses.forEach(([x, z, yaw], i) => house(b, x, z, yaw, walls[i % 5], roofs[i % 5], 0.95 + (i % 3) * 0.14));
  // Guild hall with clock tower — the village heart.
  {
    const x = -2, z = 146, y = heightAt(x, z);
    b.box(x, y + 2.6, z, 10, 5.2, 7, '#f7e8cc', 0.12);
    b.prism(x, y + 5.2, z, 11, 3.2, 8, '#a84a52', 0.12);
    b.box(x + 4.4, y + 5.5, z - 2.6, 2.6, 11, 2.6, '#efe0c4', 0.12);
    b.cone(x + 4.4, y + 11, z - 2.6, 2.3, 3.4, '#5a7a9a', 4);
    b.cylinder(x + 4.4, y + 8.6, z - 1.25, 0.95, 0.95, 0.18, '#fff6dd', 12, 0.5);
    b.sphere(x + 4.4, y + 14.6, z - 2.6, 0.42, '#ffc46b', 7, 1, 1.5);
    collide(x, z, 5.6);
  }
  // Market stalls, well, banners, hay bales.
  for (const [x, z, yaw, c] of [[-8, 150, 0.4, '#e85d4f'], [8.5, 151, -0.4, '#3f9db8'], [-7, 160, 0.9, '#f2a541']]) {
    const y = heightAt(x, z);
    b.box(x, y + 0.9, z, 3.4, 1.1, 1.8, '#a9764f', yaw);
    b.prism(x, y + 2.15, z, 3.9, 0.9, 2.4, c, yaw);
    for (const sx of [-1.5, 1.5]) b.cylinder(x + sx * Math.cos(yaw), y, z - sx * Math.sin(yaw), 0.09, 0.09, 2.2, '#6b4226', 5);
    collide(x, z, 2.0);
  }
  {
    const y = heightAt(4, 152);
    b.cylinder(4, y, 152, 1.35, 1.5, 1.0, '#9a8a94', 10);
    b.cylinder(4, y + 0.95, 152, 1.15, 1.15, 0.12, '#57c8c0', 10, 0.3);
    b.cone(4, y + 2.5, 152, 1.9, 1.0, '#c65a3d', 8);
    collide(4, 152, 1.7);
  }
  for (const [x, z, c] of [[-5, 143, '#e85d4f'], [6, 144, '#3f9db8'], [-5, 158, '#f2a541'], [7, 159, '#7ac74f']]) {
    const y = heightAt(x, z);
    b.cylinder(x, y, z, 0.09, 0.09, 5.4, '#5a4030', 5);
    b.quad([x, y + 5.3, z], [x + 1.7, y + 4.9, z + 0.3], [x + 1.7, y + 4.0, z + 0.3], [x, y + 4.1, z], c, 0.15);
  }
  for (let i = 0; i < 7; i++) {
    const x = -30 + rand() * 60, z = 128 + rand() * 46;
    if (roadDistance(x, z).d < 7) continue;
    const y = heightAt(x, z);
    b.cylinder(x, y + 0.8, z, 0.85, 0.85, 1.3, '#e8c25e', 9);
  }

  // --- Windmill Hill ---
  const windmill = { x: -96, z: 52 };
  {
    const { x, z } = windmill, y = heightAt(x, z);
    b.cylinder(x, y, z, 3.6, 2.7, 10.5, '#e8dcc4', 12);
    b.cylinder(x, y + 3.4, z, 3.35, 3.15, 0.5, '#c65a3d', 12);
    b.cylinder(x, y + 7.2, z, 3.0, 2.85, 0.5, '#c65a3d', 12);
    b.cone(x, y + 10.5, z, 3.6, 3.6, '#8a5a7a', 12);
    b.box(x + 1.4, y + 1.3, z + 3.1, 1.3, 2.6, 0.25, '#6b4226', 0.4);
    b.box(x - 1.6, y + 5.6, z + 2.7, 0.9, 0.9, 0.2, '#ffd98a', -0.5, 0.9);
    b.sphere(x, y + 14.4, z, 0.45, '#ffc46b', 7, 1, 1.4);
    house(b, -86, 64, -0.7, '#f3e2c2', '#c65a3d', 0.9);
    collide(x, z, 3.9);
  }
  for (let i = 0; i < 130; i++) { // wheat sheaves
    const x = -128 + rand() * 62, z = 38 + rand() * 44;
    if (roadDistance(x, z).d < 5 || Math.hypot(x + 96, z - 52) < 7) continue;
    const y = heightAt(x, z);
    b.cone(x, y, z, 0.5, 1.7 + rand(), rand() > 0.5 ? '#e8c25e' : '#d9a83e', 5);
  }

  // --- Mirror Lake Shrine + arched bridge ---
  {
    const x = 38, z = -9, y = heightAt(x, z);
    for (const [px, pz] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5], [0, -6], [-6, 0], [6, 0]]) {
      b.cylinder(x + px, heightAt(x + px, z + pz), z + pz, 0.55, 0.45, 3.6, '#b8a8b8', 7);
    }
    b.box(x, y + 1.0, z, 2.6, 2.0, 2.6, '#8a7a94');
    b.prism(x, y + 2.0, z, 3.6, 1.4, 3.6, '#3f9db8', 0);
    b.sphere(x, y + 1.35, z + 1.45, 0.55, '#7df0dd', 8, 1, 1.7);
    collide(x, z, 2.0);
    // Vermilion gate where the road meets the shrine islet.
    const gy = heightAt(30, 3);
    for (const s of [-2.6, 2.6]) b.cylinder(30 + s * 0.35, gy, 3 + s, 0.34, 0.3, 6.2, '#d94f3d', 8);
    b.box(30, gy + 6.4, 3, 1.0, 0.7, 8.6, '#d94f3d');
    b.box(30, gy + 5.2, 3, 0.7, 0.5, 6.8, '#c24334');
  }
  for (let i = 0; i <= 10; i++) { // bridge planks arching over the inlet
    const t = i / 10, x = lerp(14, 34, t), z = lerp(4.5, 1.5, t);
    const y = 2.5 + Math.sin(t * Math.PI) * 1.7;
    b.box(x, y, z, 2.3, 0.35, 5.4, i % 2 ? '#a9764f' : '#96683f', -0.15);
    if (i % 2 === 0) for (const s of [-2.6, 2.6]) b.cylinder(x, y, z + s, 0.11, 0.11, 1.15, '#6b4226', 5);
  }

  // --- Gullcry Lighthouse ---
  {
    const x = 128, z = -46, y = heightAt(x, z);
    for (let i = 0; i < 5; i++) {
      b.cylinder(x, y + i * 3.4, z, 3.1 - i * 0.24, 2.86 - i * 0.24, 3.4, i % 2 ? '#f6efe2' : '#e85d4f', 14);
    }
    b.cylinder(x, y + 17, z, 2.5, 2.5, 0.6, '#4a3a4a', 14);
    b.cylinder(x, y + 17.6, z, 1.55, 1.55, 2.2, '#ffe9a8', 10, 1.9);
    b.cone(x, y + 19.8, z, 2.2, 2.4, '#4a3a4a', 12);
    b.sphere(x, y + 22.5, z, 0.4, '#ffc46b', 7, 1, 1.5);
    house(b, 118, -34, 0.8, '#f7e8cc', '#3f7a9a', 0.95);
    collide(x, z, 3.5);
    // Jetty + two little sailboats bobbing on Mirror Lake.
    for (let i = 0; i < 6; i++) b.box(134 + i * 2.2, WATER_Y + 0.55, -30 + i * 0.7, 2.4, 0.3, 3.2, '#96683f', 0.3);
    for (const [bx, bz, sail] of [[146, -22, '#fff6dd'], [158, -52, '#ffd9d0'], [138, 18, '#d9f2ff']]) {
      b.prism(bx, WATER_Y + 0.15, bz, 5.2, 1.15, 2.0, '#a85a3d', 0.6);
      b.cylinder(bx, WATER_Y + 0.8, bz, 0.12, 0.09, 5.6, '#6b4226', 5);
      b.tri([bx, WATER_Y + 6.1, bz], [bx, WATER_Y + 1.5, bz], [bx + 2.7, WATER_Y + 1.7, bz + 1.1], sail, 0.12);
    }
  }

  // --- Thornkeep Castle ---
  {
    const x = -62, z = -118, y = heightAt(x, z);
    b.box(x, y + 6, z, 15, 12, 12, '#a89bb0');
    b.box(x, y + 12.6, z, 16.2, 1.4, 13.2, '#8f7f9c');
    for (const [tx, tz] of [[-8.5, -7], [8.5, -7], [-8.5, 7], [8.5, 7]]) {
      b.cylinder(x + tx, y, z + tz, 3.0, 2.6, 16.5, '#b3a4ba', 12);
      b.cone(x + tx, y + 16.5, z + tz, 3.7, 5.2, '#4a6a9a', 12);
      b.sphere(x + tx, y + 22.1, z + tz, 0.38, '#ffc46b', 7, 1, 1.3);
    }
    b.cylinder(x, y + 13, z, 4.6, 4.0, 9, '#b3a4ba', 12);
    b.cone(x, y + 22, z, 5.4, 6.4, '#5a7ab0', 12);
    b.box(x + 3, y + 3.2, z + 6.15, 3.6, 6.4, 0.4, '#4a3428');
    for (const wx of [-4.5, 0, 4.5]) b.box(x + wx, y + 8.6, z + 6.12, 1.0, 1.7, 0.2, '#ffd98a', 0, 0.95);
    b.quad([x, y + 28.6, z], [x + 3.4, y + 27.9, z + 0.5], [x + 3.4, y + 26.6, z + 0.5], [x, y + 26.9, z], '#e85d4f', 0.2);
    collide(x, z, 10.5);
    // Curtain walls running down the hill.
    for (let i = 0; i < 6; i++) {
      const wx = x + 12 + i * 5.2, wz = z + 9 + i * 1.6;
      b.box(wx, heightAt(wx, wz) + 2.6, wz, 5.4, 5.2, 1.8, '#9c8ca6', -0.3);
    }
  }

  // --- Sunspire Observatory ---
  {
    const x = 78, z = -154, y = heightAt(x, z);
    b.cylinder(x, y, z, 6.4, 5.6, 7.5, '#e8dcc8', 14);
    b.cylinder(x, y + 7.5, z, 6.0, 6.0, 0.7, '#8a5a7a', 14);
    b.sphere(x, y + 8.2, z, 5.7, '#5a7ab0', 14, 0.78);
    b.box(x + 2.4, y + 11.6, z - 2.4, 2.0, 0.5, 4.6, '#33415e', 0.7);
    b.beam([x + 1.5, y + 10.4, z - 1.5], [x + 8.0, y + 13.8, z - 8.0], 0.55, '#c9a24d');
    b.beam([x + 7.2, y + 13.3, z - 7.2], [x + 8.8, y + 14.3, z - 8.8], 0.72, '#8a6a34');
    b.box(x, y + 2.0, z + 6.0, 1.8, 4.0, 0.3, '#6b4226');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.4;
      b.box(x + Math.cos(a) * 6.05, y + 4.6, z + Math.sin(a) * 6.05, 0.9, 1.3, 0.2, '#ffd98a', -a + Math.PI / 2, 0.95);
    }
    b.sphere(x, y + 13.2, z, 0.5, '#e8c8ff', 8, 1, 1.7);
    house(b, 64, -142, 0.9, '#efe6d4', '#8a5a7a', 0.85);
    collide(x, z, 7.0);
  }

  // --- Forest, meadows, rocks: the living scatter between landmarks ---
  const pineTints = ['#2e7a52', '#357f57', '#2a6e4e', '#3d8a5c'];
  const leafTints = ['#5da85c', '#7ac74f', '#e8873d', '#e85d6b', '#f2a8c0', '#d96b43'];
  let placed = 0, guard = 0;
  while (placed < 430 && guard++ < 6000) {
    const x = (rand() * 2 - 1) * 208, z = (rand() * 2 - 1) * 208;
    const h = heightAt(x, z);
    if (h < WATER_Y + 0.7 || h > 27) continue;
    if (z > 156 && Math.abs(x) < 26) continue; // keep the village approach clear
    if (roadDistance(x, z).d < 6.5) continue;
    if (LANDMARKS.some((L) => Math.hypot(x - L.x, z - L.z) < L.r * 0.62)) continue;
    const s = 0.8 + rand() * 0.9;
    if (h > 13 || rand() < 0.55) pine(b, x, z, s, pineTints[(rand() * 4) | 0]);
    else roundTree(b, x, z, s, leafTints[(rand() * leafTints.length) | 0]);
    placed++;
  }
  for (let i = 0; i < 900; i++) { // flower drifts + grass tufts
    const x = (rand() * 2 - 1) * 200, z = (rand() * 2 - 1) * 200;
    const h = heightAt(x, z);
    if (h < WATER_Y + 0.5 || h > 20 || roadDistance(x, z).d < 3.6) continue;
    if (rand() < 0.45) b.sphere(x, h + 0.42, z, 0.3, ['#ff8fb0', '#ffd94d', '#ffffff', '#c39bff'][(rand() * 4) | 0], 6, 0.8, 0.35);
    else b.cone(x, h, z, 0.42, 0.95, rand() > 0.5 ? '#4e9a52' : '#69b45e', 5);
  }
  for (let i = 0; i < 130; i++) { // boulders, denser in the high country
    const x = (rand() * 2 - 1) * 210, z = (rand() * 2 - 1) * 210;
    const h = heightAt(x, z);
    if (h < WATER_Y + 0.3 || roadDistance(x, z).d < 5) continue;
    const s = 0.7 + rand() * 1.9;
    b.sphere(x, h + s * 0.32, z, s, rand() > 0.5 ? '#9a8a9c' : '#857691', 7, 0.72);
    if (s > 1.5) collide(x, z, s * 0.9);
  }
  for (let i = 0; i < 90; i++) { // reeds along the shore
    const a = rand() * TAU, x = 162 + Math.cos(a) * (62 + rand() * 26), z = -6 + Math.sin(a) * (54 + rand() * 22);
    const h = heightAt(x, z);
    if (h < WATER_Y - 0.4 || h > WATER_Y + 1.1) continue;
    b.cone(x, Math.max(h, WATER_Y - 0.2), z, 0.32, 2.1, '#5da87a', 5);
  }
  // Signposts where the road bends toward each landmark.
  for (const [x, z, yaw, c] of [[-70, 66, 0.8, '#ffd94d'], [2, 2, -1.2, '#4dd8c2'], [92, -18, -0.6, '#ff6b5e'],
                                [-20, -92, 1.9, '#8fa8ff'], [36, -140, -1.4, '#d9a0ff']]) {
    const y = heightAt(x, z);
    b.cylinder(x, y, z, 0.13, 0.11, 3.4, '#5a4030', 6);
    b.box(x + Math.sin(yaw) * 1.0, y + 3.0, z + Math.cos(yaw) * 1.0, 2.3, 0.55, 0.16, c, yaw, 0.3);
    b.box(x - Math.sin(yaw) * 0.8, y + 2.35, z - Math.cos(yaw) * 0.8, 1.7, 0.45, 0.16, '#e8dcc4', yaw);
  }

  // --- Distant snow range + sky dome + sun ---
  const far = new MeshBuilder();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + hash2(i, 7) * 0.16;
    const dist = 330 + hash2(i, 3) * 90, x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    const hgt = 62 + hash2(i, 11) * 58, r = 58 + hash2(i, 5) * 44;
    far.cone(x, -6, z, r, hgt, i % 3 ? '#7180b8' : '#6274ac', 9, 0.5);
    far.cone(x, -6 + hgt * 0.55, z, r * 0.47, hgt * 0.45, '#f2ecf4', 9, 0.5);
  }
  const sky = new MeshBuilder();
  for (let i = 0; i < 48; i++) {
    const band = mixHex('#ffe3b3', '#7d94cc', Math.pow(i / 47, 1.45));
    const y0 = -30 + i * 8.75, y1 = y0 + 10;
    const r0 = Math.sqrt(Math.max(680 * 680 - y0 * y0, 1)), r1 = Math.sqrt(Math.max(680 * 680 - y1 * y1, 1));
    for (let j = 0; j < 24; j++) {
      const a0 = (j / 24) * TAU, a1 = ((j + 1) / 24) * TAU;
      sky.quad([Math.cos(a1) * r0, y0, Math.sin(a1) * r0], [Math.cos(a0) * r0, y0, Math.sin(a0) * r0],
               [Math.cos(a0) * r1, y1, Math.sin(a0) * r1], [Math.cos(a1) * r1, y1, Math.sin(a1) * r1], band, 2.0);
    }
  }
  sky.sphere(-380, 300, -300, 42, '#fff3c8', 12, 1, 2.2);
  sky.sphere(-380, 300, -300, 66, '#ffdf9e', 12, 1, 0.85);

  // Clouds drift as one slow mesh.
  const clouds = new MeshBuilder();
  for (let i = 0; i < 22; i++) {
    const x = (rand() * 2 - 1) * 380, z = (rand() * 2 - 1) * 380, y = 86 + rand() * 46, s = 9 + rand() * 15;
    const c = rand() > 0.45 ? '#fff1e2' : '#ffd9c9';
    clouds.sphere(x, y, z, s, c, 8, 0.36, 1.35);
    clouds.sphere(x + s * 0.85, y - s * 0.08, z + s * 0.2, s * 0.68, c, 8, 0.36, 1.35);
    clouds.sphere(x - s * 0.8, y - s * 0.05, z - s * 0.15, s * 0.6, c, 8, 0.36, 1.35);
  }

  return { world: b, far, sky, clouds, windmillHub: { x: windmill.x, y: heightAt(windmill.x, windmill.z) + 9.2, z: windmill.z + 3.1 } };
}
