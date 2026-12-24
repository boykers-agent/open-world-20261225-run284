// actors.js — the moving cast: lantern courier, her trusty cart, windmill
// sails, the quest beacon and the evening birds. Rebuilt each frame from
// simple articulated parts so limbs swing and scarves flutter.
import { MeshBuilder, TAU } from './mesh.js';

// Rotate a locally-built mesh (forward = +Z) into the world.
function place(b, x, y, z, yaw) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw), d = b.data;
  for (let i = 0; i < d.length; i += 10) {
    const px = d[i], pz = d[i + 2], nx = d[i + 3], nz = d[i + 5];
    d[i] = x + px * cs + pz * sn;
    d[i + 1] += y;
    d[i + 2] = z - px * sn + pz * cs;
    d[i + 3] = nx * cs + nz * sn;
    d[i + 5] = -nx * sn + nz * cs;
  }
  return b;
}

export function buildCourier(p, time) {
  const b = new MeshBuilder();
  const run = Math.min(Math.abs(p.speed) / 11, 1.6);
  const swing = Math.sin(p.walkPhase) * 0.75 * run;
  const bob = Math.abs(Math.sin(p.walkPhase)) * 0.16 * run + Math.sin(time * 2.1) * 0.03;
  const lean = run * 0.16;
  const hipY = 1.02 + bob;
  // Legs + boots, swinging opposite each other.
  for (const s of [-1, 1]) {
    const sw = swing * s;
    const knee = [0.21 * s, hipY - 0.48, Math.sin(sw) * 0.42];
    const foot = [0.21 * s, Math.max(0.1, hipY - 0.98 + Math.max(0, Math.cos(sw)) * 0.22 * run), Math.sin(sw) * 0.78];
    b.beam([0.2 * s, hipY, 0], knee, 0.17, '#4a5a8a');
    b.beam(knee, foot, 0.14, '#41527e');
    b.box(foot[0], foot[1] - 0.02, foot[2] + 0.14, 0.3, 0.18, 0.52, '#6b4226');
  }
  // Cloak body: teal tunic, flared skirt, belt, parcel pack on her back.
  b.cylinder(0, hipY - 0.18, 0, 0.52, 0.4, 0.85, '#1f7a7d', 10);
  b.cylinder(0, hipY + 0.62, lean * 0.4, 0.4, 0.34, 0.62, '#24908f', 10);
  b.cylinder(0, hipY + 0.58, lean * 0.35, 0.43, 0.43, 0.16, '#8a5a34', 10);
  b.box(0, hipY + 0.95, -0.52 + lean * 0.3, 0.78, 0.95, 0.42, '#c98a4d');
  b.box(0, hipY + 0.95, -0.74 + lean * 0.3, 0.82, 0.2, 0.06, '#8a5a34');
  b.sphere(0, hipY + 1.52, -0.52, 0.3, '#ffc46b', 8, 1, 1.5); // spare lantern atop the pack
  // Arms: left pumps, right carries the lit lantern forward.
  const shoulderY = hipY + 1.12;
  const lHand = [-0.62, shoulderY - 0.72, Math.sin(-swing) * 0.55];
  b.beam([-0.42, shoulderY, lean * 0.4], lHand, 0.14, '#1f7a7d');
  b.sphere(lHand[0], lHand[1], lHand[2], 0.15, '#f2c49b', 7);
  const rHand = [0.66, shoulderY - 0.5 + Math.sin(time * 3.2) * 0.05, 0.55];
  b.beam([0.42, shoulderY, lean * 0.4], rHand, 0.14, '#1f7a7d');
  b.sphere(rHand[0], rHand[1], rHand[2], 0.15, '#f2c49b', 7);
  b.beam(rHand, [rHand[0], rHand[1] - 0.3, rHand[2] + 0.08], 0.045, '#4a3428');
  b.box(rHand[0], rHand[1] - 0.58, rHand[2] + 0.1, 0.44, 0.52, 0.44, '#3a2c34');
  b.sphere(rHand[0], rHand[1] - 0.58, rHand[2] + 0.1, 0.27, '#ffd98a', 8, 1, 2.0);
  b.cone(rHand[0], rHand[1] - 0.32, rHand[2] + 0.1, 0.4, 0.3, '#c65a3d', 4);
  // Head, hair, wide courier hat and the famous orange scarf.
  const headY = hipY + 1.62;
  b.sphere(0, headY, lean * 0.55, 0.4, '#f2c49b', 10, 1.05);
  b.sphere(0, headY + 0.13, lean * 0.55 - 0.1, 0.42, '#7a3d2a', 10, 0.82);
  b.cylinder(0, headY + 0.3, lean * 0.55, 0.72, 0.72, 0.09, '#e8873d', 12);
  b.cylinder(0, headY + 0.36, lean * 0.55, 0.4, 0.34, 0.42, '#f29a4d', 12);
  b.sphere(0.16, headY + 0.02, lean * 0.55 + 0.37, 0.055, '#2c2430', 6);
  b.sphere(-0.16, headY + 0.02, lean * 0.55 + 0.37, 0.055, '#2c2430', 6);
  const flutter = Math.sin(time * 6.0) * 0.14 * (0.4 + run);
  b.cylinder(0, headY - 0.42, lean * 0.5, 0.36, 0.38, 0.3, '#ff7a45', 10);
  b.quad([-0.2, headY - 0.5, -0.3], [0.2, headY - 0.5, -0.3],
         [0.34 + flutter, headY - 1.15, -0.95 - run * 0.5], [-0.05 + flutter, headY - 1.2, -1.0 - run * 0.5], '#ff7a45', 0.12);
  return place(b, p.x, p.y, p.z, p.yaw);
}

export function buildCart(cart, time) {
  const b = new MeshBuilder();
  const roll = cart.wheelAngle;
  // Bed, rails, canopy and a cargo of glowing lanterns.
  b.box(0, 1.15, 0, 2.3, 0.35, 3.6, '#a9764f');
  b.box(0, 1.55, -1.72, 2.3, 0.9, 0.18, '#96683f');
  for (const s of [-1, 1]) b.box(1.1 * s, 1.55, 0, 0.16, 0.9, 3.5, '#96683f');
  b.box(0, 1.5, 1.55, 2.0, 0.55, 0.7, '#7a4a2a'); // driver's bench
  for (const [px, pz] of [[-1.05, -1.6], [1.05, -1.6], [-1.05, 0.4], [1.05, 0.4]]) {
    b.cylinder(px, 1.3, pz, 0.09, 0.09, 1.9, '#6b4226', 5);
  }
  b.prism(0, 3.2, -0.6, 2.9, 0.95, 3.1, '#c65a3d', Math.PI / 2);
  const randSeed = [0.3, 1.7, 2.9, 4.1, 5.3, 0.9];
  randSeed.forEach((s, i) => {
    const lx = Math.sin(s * 7) * 0.72, lz = -1.25 + (i % 3) * 0.85;
    b.sphere(lx, 1.85 + Math.sin(time * 2.4 + s) * 0.04, lz, 0.34, i % 2 ? '#ffd98a' : '#ffb46b', 8, 1, 1.6);
    b.cone(lx, 2.14, lz, 0.3, 0.26, '#8a4a3a', 4);
  });
  // Shafts reaching forward, lanterns on the front corners.
  for (const s of [-1, 1]) {
    b.beam([0.85 * s, 1.05, 1.7], [0.7 * s, 0.75, 3.6], 0.09, '#6b4226');
    b.sphere(1.18 * s, 2.15, 1.75, 0.3, '#ffd98a', 8, 1, 1.8);
    b.cylinder(1.18 * s, 1.3, 1.75, 0.07, 0.07, 0.75, '#4a3428', 5);
  }
  // Two great spoked wheels.
  for (const s of [-1, 1]) {
    const cx = 1.32 * s, cy = 1.05, cz = -0.35, R = 1.05;
    for (let i = 0; i < 10; i++) {
      const a = roll + (i / 10) * TAU;
      b.box(cx, cy + Math.sin(a) * R, cz + Math.cos(a) * R, 0.2, 0.34, 0.34, '#7a4a2a');
      if (i % 2 === 0) b.beam([cx, cy, cz], [cx, cy + Math.sin(a) * R, cz + Math.cos(a) * R], 0.07, '#96683f');
    }
    b.sphere(cx, cy, cz, 0.3, '#c9a24d', 8);
  }
  // Little front castors.
  for (const s of [-1, 1]) b.sphere(0.95 * s, 0.42, 1.75, 0.42, '#7a4a2a', 8, 1);
  return place(b, cart.x, cart.y, cart.z, cart.yaw);
}

export function buildWindmillSails(hub, angle) {
  const b = new MeshBuilder();
  b.sphere(0, 0, 0, 0.55, '#6b4226', 8);
  for (let i = 0; i < 4; i++) {
    const a = angle + (i / 4) * TAU;
    const dx = Math.cos(a), dy = Math.sin(a);
    b.beam([0, 0, 0], [dx * 7.6, dy * 7.6, 0], 0.16, '#7a4a2a');
    // Lattice sail cloth trailing each spar.
    const px = -dy, py = dx;
    b.quad([dx * 2.2, dy * 2.2, -0.06], [dx * 7.4, dy * 7.4, -0.06],
           [dx * 7.4 + px * 1.9, dy * 7.4 + py * 1.9, -0.06], [dx * 2.2 + px * 1.9, dy * 2.2 + py * 1.9, -0.06],
           i % 2 ? '#fff3d8' : '#ffe4bd', 0.18);
    b.beam([dx * 7.4, dy * 7.4, 0], [dx * 7.4 + px * 1.9, dy * 7.4 + py * 1.9, 0], 0.08, '#7a4a2a');
  }
  return place(b, hub.x, hub.y, hub.z, 0);
}

export function buildBeacon(target, groundY, time) {
  const solid = new MeshBuilder(), ghost = new MeshBuilder();
  const bob = Math.sin(time * 2.2) * 0.35;
  // Floating great lantern above the delivery point.
  solid.sphere(target.x, groundY + 5.4 + bob, target.z, 0.95, '#ffd98a', 10, 1.12, 2.0);
  solid.cone(target.x, groundY + 6.35 + bob, target.z, 0.95, 0.8, '#c65a3d', 6);
  solid.cylinder(target.x, groundY + 4.15 + bob, target.z, 0.16, 0.16, 0.5, '#4a3428', 6);
  // Pulsing ring on the ground where the courier must stand.
  const rr = 3.4 + Math.sin(time * 3.0) * 0.35;
  for (let i = 0; i < 18; i++) {
    const a0 = (i / 18) * TAU, a1 = ((i + 1) / 18) * TAU;
    ghost.quad([target.x + Math.cos(a0) * rr, groundY + 0.35, target.z + Math.sin(a0) * rr],
               [target.x + Math.cos(a1) * rr, groundY + 0.35, target.z + Math.sin(a1) * rr],
               [target.x + Math.cos(a1) * (rr + 0.55), groundY + 0.35, target.z + Math.sin(a1) * (rr + 0.55)],
               [target.x + Math.cos(a0) * (rr + 0.55), groundY + 0.35, target.z + Math.sin(a0) * (rr + 0.55)],
               '#ffd94d', 1.4);
  }
  // Pillar of light, readable from across the vale.
  ghost.cylinder(target.x, groundY + 0.4, target.z, 1.05, 1.85, 46, '#ffb347', 12, 1.1, false);
  return { solid, ghost };
}

export function buildBirds(time) {
  const b = new MeshBuilder();
  for (let flock = 0; flock < 3; flock++) {
    const cx = Math.sin(time * 0.045 + flock * 2.4) * 150;
    const cz = Math.cos(time * 0.038 + flock * 2.4) * 150 - 20;
    const cy = 52 + flock * 9 + Math.sin(time * 0.5 + flock) * 2.5;
    for (let i = 0; i < 7; i++) {
      const ox = (i - 3) * 3.4, oz = Math.abs(i - 3) * 2.6;
      const flap = Math.sin(time * 7 + i * 1.3 + flock) * 0.85;
      const x = cx + ox, y = cy + Math.sin(time + i) * 0.5, z = cz + oz;
      b.beam([x - 1.5, y + flap, z], [x, y, z], 0.09, '#3a3450');
      b.beam([x, y, z], [x + 1.5, y + flap, z], 0.09, '#3a3450');
    }
  }
  return b;
}

export function buildRouteChevrons(samples, fromIdx, time) {
  // Golden chevrons floating over the next stretch of road, pointing onward.
  const b = new MeshBuilder();
  for (let k = 0; k < 7; k++) {
    const i = fromIdx + k * 4;
    if (i >= samples.length - 1) break;
    const [x, y, z] = samples[i], [nx, , nz] = samples[i + 1];
    const yaw = Math.atan2(nx - x, nz - z);
    const pulse = 0.5 + 0.5 * Math.sin(time * 4 - k * 0.9);
    const lift = 1.5 + pulse * 0.5;
    const local = new MeshBuilder();
    local.quad([-1.15, 0, -0.7], [0, 0, 0.75], [1.15, 0, -0.7], [0, 0, -0.05], '#ffd94d', 0.7 + pulse);
    place(local, x, y + lift, z, yaw);
    b.data.push(...local.data);
  }
  return b;
}
