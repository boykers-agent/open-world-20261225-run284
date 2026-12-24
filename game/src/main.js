// main.js — Solmere Vale game loop: Wren the courier on foot and by cart,
// camera, five lantern deliveries along the golden road, particles, HUD.
import { MeshBuilder, clamp, lerp, smooth, hexRgb, mat4Perspective, mat4LookAt, mat4Multiply, projectPoint, TAU } from './mesh.js';
import { Renderer } from './renderer.js';
import { LANDMARKS, START, WATER_Y, buildTerrain, buildWorld, colliders, heightAt, roadSamples } from './world.js';
import { buildBeacon, buildBirds, buildCart, buildCourier, buildRouteChevrons, buildWindmillSails } from './actors.js';
import { drawCompass, drawFullMap, drawMinimap } from './hud.js';
import { ValeAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('gl');
const renderer = new Renderer(canvas);
const audio = new ValeAudio();

const terrainParts = buildTerrain();
const worldParts = buildWorld();
const meshTerrain = renderer.upload(terrainParts.terrain);
const meshWater = renderer.upload(terrainParts.water);
const meshWorld = renderer.upload(worldParts.world);
const meshFar = renderer.upload(worldParts.far);
const meshSky = renderer.upload(worldParts.sky);
const meshClouds = renderer.upload(worldParts.clouds);
const roadPts = roadSamples().map(([x, z]) => [x, heightAt(x, z), z]);

const state = {
  started: false, won: false, mapOpen: false, time: 0, playTime: 0,
  quest: 1, delivered: new Set(), bannerUntil: 0, toastUntil: 0,
  camYaw: Math.PI, camPitch: 0.34, camDist: 17, shake: 0,
  moveTarget: null, shot: null,
};
const player = {
  x: START.x, z: START.z, y: heightAt(START.x, START.z), vy: 0,
  yaw: START.yaw, speed: 0, walkPhase: 0, grounded: true, mounted: false,
};
const cart = { x: 9.5, z: 156, y: heightAt(9.5, 156), yaw: Math.PI + 0.25, speed: 0, wheelAngle: 0 };
const keys = new Set();
const particles = [];

function target() { return state.quest <= 5 ? LANDMARKS[state.quest] : null; }

function spawnParticle(x, y, z, vx, vy, vz, life, size, color, gravity = -3) {
  if (particles.length > 900) particles.shift();
  particles.push({ x, y, z, vx, vy, vz, life, maxLife: life, size, color: hexRgb(color), gravity });
}
function burst(x, y, z, colors, n = 90, power = 7) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, r = Math.random() * power;
    spawnParticle(x, y, z, Math.cos(a) * r, 3.5 + Math.random() * 6.5, Math.sin(a) * r,
      1.1 + Math.random() * 1.1, 5.5 + Math.random() * 5, colors[i % colors.length], -5.5);
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vx *= (1 - dt * 0.7); p.vz *= (1 - dt * 0.7);
  }
}
function particleArrays() {
  const n = particles.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n);
  particles.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3);
    const fade = clamp(p.life / p.maxLife, 0, 1);
    col.set([p.color[0] * fade, p.color[1] * fade, p.color[2] * fade], i * 3);
    siz[i] = p.size * (0.4 + fade * 0.6);
  });
  return { pos, col, siz };
}

function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
}
function updateQuestCard() {
  const t = target();
  $('lanternRow').innerHTML = LANDMARKS.slice(1).map((L) =>
    `<span class="${state.delivered.has(L.id) ? 'lit' : 'dark'}">✦</span>`).join('');
  if (state.won) {
    $('questTitle').textContent = '✦ The vale is lit';
    $('questText').textContent = 'All five lanterns burn. Ride anywhere you like, courier.';
  } else if (t) {
    $('questTitle').textContent = `✦ Lantern ${state.quest} of 5 — ${t.name}`;
    $('questText').textContent = `${t.blurb}. Follow the golden road and the ◆ marker.`;
  }
}
function showBanner(big, small, seconds = 3.2) {
  $('banner').querySelector('.big').textContent = big;
  $('banner').querySelector('.small').textContent = small;
  $('banner').style.opacity = 1;
  state.bannerUntil = state.time + seconds;
}
function showToast(text, seconds = 3.4) {
  $('toast').textContent = text;
  $('toast').style.opacity = 1;
  state.toastUntil = state.time + seconds;
}

function deliver(L) {
  state.delivered.add(L.id);
  const gy = heightAt(L.x, L.z);
  burst(L.x, gy + 3.2, L.z, ['#ffd94d', '#ffb347', '#fff3d0', L.icon], 130, 8);
  state.shake = Math.max(state.shake, 0.22);
  const finale = state.quest >= 5;
  audio.deliver(finale);
  if (finale) {
    state.won = true;
    showBanner('✦ THE VALE IS LIT ✦', 'Five lanterns burn from village to Sunspire', 5);
    setTimeout(() => {
      if (state.shot) return;
      $('winText').textContent =
        `Windmill, shrine, lighthouse, castle and observatory all glow tonight — delivered in ${fmtTime(state.playTime)}. The guild will sing of Wren the courier.`;
      $('winOverlay').style.display = 'flex';
    }, 1900);
  } else {
    showBanner('✦ LANTERN LIT ✦', `${L.name} glows again — ${5 - state.quest} to go`);
    state.quest++;
    const next = target();
    if (next) setTimeout(() => showToast(`Next: ${next.name} — ${next.blurb.toLowerCase()}`), 900);
  }
  updateQuestCard();
}

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if ([' ', 'arrowup', 'arrowdown'].includes(k)) e.preventDefault();
  if (!state.started && (k === 'enter' || k === ' ')) startGame();
  if (k === 'm' && state.started) toggleMap();
  if (k === 'e' && state.started) toggleMount();
  if (k === ' ') jump();
  if (k === 'r' && state.started) resetRun();
  if (k === 'n') showToast(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.6);
  if (['w', 'a', 's', 'd'].includes(k)) state.moveTarget = null;
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

let dragging = false, dragMoved = 0, lastPX = 0, lastPY = 0;
canvas.addEventListener('pointerdown', (e) => {
  dragging = true; dragMoved = 0; lastPX = e.clientX; lastPY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastPX, dy = e.clientY - lastPY;
  lastPX = e.clientX; lastPY = e.clientY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  state.camYaw -= dx * 0.0052;
  state.camPitch = clamp(state.camPitch + dy * 0.004, 0.06, 1.15);
});
canvas.addEventListener('pointerup', (e) => {
  dragging = false;
  if (dragMoved < 6 && state.started && !state.mapOpen) clickToMove(e.clientX, e.clientY);
});
canvas.addEventListener('wheel', (e) => {
  state.camDist = clamp(state.camDist + Math.sign(e.deltaY) * 2.2, 9, 34);
}, { passive: true });

function clickToMove(clientX, clientY) {
  const ndcX = (clientX / window.innerWidth) * 2 - 1;
  const ndcY = 1 - (clientY / window.innerHeight) * 2;
  const f = [Math.sin(state.camYaw) * Math.cos(state.camPitch), -Math.sin(state.camPitch), Math.cos(state.camYaw) * Math.cos(state.camPitch)];
  const r = [-f[2], 0, f[0]];
  const rl = Math.hypot(r[0], r[2]) || 1; r[0] /= rl; r[2] /= rl;
  const up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const tanF = Math.tan(0.96 / 2), aspect = window.innerWidth / window.innerHeight;
  const dir = [0, 1, 2].map((i) => f[i] + r[i] * ndcX * tanF * aspect + up[i] * ndcY * tanF);
  const eye = cameraEye();
  for (let t = 2; t < 320; t += 1.5) {
    const x = eye[0] + dir[0] * t, y = eye[1] + dir[1] * t, z = eye[2] + dir[2] * t;
    if (y <= heightAt(x, z) + 0.2) {
      state.moveTarget = { x: clamp(x, -208, 208), z: clamp(z, -208, 208) };
      burst(state.moveTarget.x, heightAt(x, z) + 0.7, state.moveTarget.z, ['#ffd94d', '#fff3d0'], 14, 1.6);
      return;
    }
  }
}

function toggleMap() {
  state.mapOpen = !state.mapOpen;
  $('mapOverlay').style.display = state.mapOpen ? 'flex' : 'none';
}
$('mapOverlay').addEventListener('click', toggleMap);

function toggleMount() {
  if (player.mounted) {
    player.mounted = false;
    player.x = cart.x + Math.cos(cart.yaw) * 3.2;
    player.z = cart.z - Math.sin(cart.yaw) * 3.2;
    player.y = heightAt(player.x, player.z);
    player.speed = 0;
    showToast('On foot again. The road is yours.', 2.2);
  } else if (Math.hypot(player.x - cart.x, player.z - cart.z) < 6.5) {
    player.mounted = true;
    state.moveTarget = null;
    audio.mount();
    showToast('Riding the lantern cart — hold W and steer with A / D', 2.8);
  } else {
    showToast('Your cart is not near — its lanterns mark it on the road.', 2.6);
  }
}
function jump() {
  if (!state.started || player.mounted || !player.grounded) return;
  player.vy = 8.6; player.grounded = false;
  audio.jump();
}
function resetRun() {
  state.quest = 1; state.delivered.clear(); state.won = false; state.playTime = 0;
  player.x = START.x; player.z = START.z; player.yaw = START.yaw; player.mounted = false;
  cart.x = 9.5; cart.z = 156; cart.yaw = Math.PI + 0.25; cart.speed = 0;
  $('winOverlay').style.display = 'none';
  updateQuestCard();
  showToast('A new dusk, five dark lanterns. Ride, Wren.', 3);
}
function startGame() {
  if (state.started) return;
  state.started = true;
  $('tutorial').style.display = 'none';
  audio.start();
  showBanner('✦ SOLMERE VALE ✦', 'Five lanterns before nightfall — follow the golden road', 3.4);
  updateQuestCard();
}
$('startBtn').addEventListener('click', startGame);
$('againBtn').addEventListener('click', () => { resetRun(); });

// ---------- movement ----------
function collideCircle(p, radius) {
  for (const c of colliders) {
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.r + radius;
    if (d > 0.001 && d < min) { p.x = c.x + dx / d * min; p.z = c.z + dz / d * min; }
  }
  const dc = Math.hypot(p.x, p.z);
  if (dc > 210) { p.x *= 210 / dc; p.z *= 210 / dc; }
}

let stepTimer = 0;
function updatePlayer(dt) {
  const fwdIn = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const sideIn = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const sprint = keys.has('shift');

  if (player.mounted) {
    const maxSpeed = sprint ? 31 : 24;
    const accel = fwdIn !== 0 ? 15 : 0;
    cart.speed += (fwdIn * maxSpeed - cart.speed) * Math.min(1, dt * (fwdIn !== 0 ? 1.5 : 2.6));
    if (Math.abs(cart.speed) > 0.4) cart.yaw += sideIn * dt * 1.25 * Math.sign(cart.speed) * clamp(Math.abs(cart.speed) / 12, 0.3, 1);
    cart.x += Math.sin(cart.yaw) * cart.speed * dt;
    cart.z += Math.cos(cart.yaw) * cart.speed * dt;
    collideCircle(cart, 1.9);
    cart.y = heightAt(cart.x, cart.z);
    cart.wheelAngle += cart.speed * dt / 1.05;
    player.x = cart.x + Math.sin(cart.yaw) * 1.55;
    player.z = cart.z + Math.cos(cart.yaw) * 1.55;
    player.y = cart.y + 1.75;
    player.yaw = cart.yaw;
    player.speed = cart.speed;
    player.walkPhase += dt * 2;
    if (Math.abs(cart.speed) > 7 && Math.random() < dt * 22) {
      spawnParticle(cart.x - Math.sin(cart.yaw) * 2, cart.y + 0.5, cart.z - Math.cos(cart.yaw) * 2,
        (Math.random() - 0.5) * 2, 1 + Math.random() * 1.6, (Math.random() - 0.5) * 2,
        0.8, 6, '#e8d9b8', 1.2);
    }
    audio.setWind(Math.abs(cart.speed) / 30);
    return;
  }

  let moveX = 0, moveZ = 0;
  if (fwdIn !== 0 || sideIn !== 0) {
    const fx = Math.sin(state.camYaw), fz = Math.cos(state.camYaw);
    const rx = -fz, rz = fx;
    moveX = fx * fwdIn + rx * sideIn;
    moveZ = fz * fwdIn + rz * sideIn;
  } else if (state.moveTarget) {
    const dx = state.moveTarget.x - player.x, dz = state.moveTarget.z - player.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.4) state.moveTarget = null;
    else { moveX = dx / d; moveZ = dz / d; }
  }
  const moving = moveX !== 0 || moveZ !== 0;
  const ground = heightAt(player.x, player.z);
  const inWater = ground < WATER_Y - 0.15;
  const maxSpeed = (sprint ? 16.5 : 11) * (inWater ? 0.55 : 1);
  const targetSpeed = moving ? maxSpeed : 0;
  player.speed += (targetSpeed - player.speed) * Math.min(1, dt * 7);
  if (moving) {
    const desiredYaw = Math.atan2(moveX, moveZ);
    let dy = desiredYaw - player.yaw;
    while (dy > Math.PI) dy -= TAU;
    while (dy < -Math.PI) dy += TAU;
    player.yaw += dy * Math.min(1, dt * 11);
    const l = Math.hypot(moveX, moveZ) || 1;
    player.x += (moveX / l) * player.speed * dt;
    player.z += (moveZ / l) * player.speed * dt;
    player.walkPhase += dt * player.speed * 1.55;
    stepTimer -= dt * player.speed;
    if (stepTimer <= 0 && player.grounded) {
      stepTimer = 3.4;
      audio.step(inWater);
      if (inWater) burst(player.x, WATER_Y + 0.25, player.z, ['#bfeef2', '#7dd8dd'], 7, 1.8);
      else if (sprint) spawnParticle(player.x, player.y + 0.3, player.z, 0, 0.8, 0, 0.6, 4.5, '#e8d9b8', 1);
    }
  }
  collideCircle(player, 0.75);
  const floorY = Math.max(heightAt(player.x, player.z), WATER_Y - 0.55);
  if (!player.grounded || player.y > floorY + 0.02) {
    player.vy -= 24 * dt;
    player.y += player.vy * dt;
    if (player.y <= floorY) {
      player.y = floorY; player.vy = 0; player.grounded = true;
      burst(player.x, floorY + 0.3, player.z, ['#e8d9b8'], 8, 1.6);
    }
  } else {
    player.y = lerp(player.y, floorY, Math.min(1, dt * 14));
    player.grounded = true;
  }
  audio.setWind(player.speed / 22);
}

function cameraEye() {
  const focus = player.mounted ? cart : player;
  const fy = (player.mounted ? cart.y : player.y) + 3.1;
  if (state.shotCam) return state.shotCam.eye;
  const back = state.camDist * Math.cos(state.camPitch);
  let eye = [focus.x - Math.sin(state.camYaw) * back,
             fy + state.camDist * Math.sin(state.camPitch),
             focus.z - Math.cos(state.camYaw) * back];
  const minY = heightAt(eye[0], eye[2]) + 1.6;
  if (eye[1] < minY) eye[1] = minY;
  if (state.shake > 0.003) {
    eye = eye.map((v, i) => v + (Math.random() - 0.5) * state.shake * (i === 1 ? 0.7 : 1));
  }
  return eye;
}
function cameraTarget() {
  if (state.shotCam) return state.shotCam.look;
  const focus = player.mounted ? cart : player;
  return [focus.x + Math.sin(state.camYaw) * 7,
          (player.mounted ? cart.y : player.y) + 2.6,
          focus.z + Math.cos(state.camYaw) * 7];
}

function blobShadow(x, y, z, r) {
  const b = new MeshBuilder();
  b.sphere(x, y + 0.12, z, r, '#2c2430', 10, 0.06);
  return b;
}

function nearestRoadIndex(x, z) {
  let best = 0, bd = 1e18;
  roadPts.forEach(([px, , pz], i) => {
    const d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

// ---------- screenshot poses (deterministic, for the dossier) ----------
function setupShot(n) {
  state.shot = n; state.started = true;
  $('tutorial').style.display = 'none';
  state.time = 14.2;
  if (n === 1) { // Cover: village, cart, road unwinding to windmill + lighthouse.
    player.x = 0; player.z = 173; player.yaw = Math.PI - 0.15; player.speed = 6; player.walkPhase = 2.2;
    player.y = heightAt(player.x, player.z);
    cart.x = -6.5; cart.z = 170; cart.yaw = Math.PI + 0.2; cart.y = heightAt(cart.x, cart.z);
    state.camYaw = Math.PI - 0.14;
    state.shotCam = { eye: [11, heightAt(11, 190) + 7.5, 191], look: [-5, 7.5, 108] };
  } else if (n === 2) { // Full parchment map over the shrine bridge.
    player.x = 24; player.z = 4; player.yaw = Math.PI / 2 + 0.2;
    player.y = heightAt(player.x, player.z);
    state.quest = 3; state.delivered = new Set(['windmill']);
    state.shotCam = { eye: [2, 26, 34], look: [46, 2, -12] };
    toggleMap();
  } else if (n === 3) { // Delivering at Windmill Hill, sails turning, burst of light.
    player.x = -84; player.z = 58; player.yaw = Math.PI + 0.7; player.speed = 4; player.walkPhase = 1.1;
    player.y = heightAt(player.x, player.z);
    cart.x = -77; cart.z = 68; cart.yaw = Math.PI - 0.5; cart.y = heightAt(cart.x, cart.z);
    state.quest = 2; state.delivered = new Set(['windmill']);
    const gy = heightAt(-96, 56);
    for (let i = 0; i < 110; i++) {
      const a = Math.random() * TAU, r = Math.random() * 6.5;
      spawnParticle(-96 + Math.cos(a) * r * 0.4, gy + 2.6 + Math.random() * 4.5, 56 + Math.sin(a) * r * 0.4,
        Math.cos(a) * r * 0.55, 2.4 + Math.random() * 3.4, Math.sin(a) * r * 0.55,
        0.9 + Math.random(), 4 + Math.random() * 3.5, ['#ffd94d', '#ffb347', '#fff3d0'][i % 3], -3.4);
    }
    showBanner('✦ LANTERN LIT ✦', 'Windmill Hill glows again — 4 to go', 99);
    state.shotCam = { eye: [-54, heightAt(-54, 82) + 11, 83], look: [-97, gy + 7.5, 51] };
  } else if (n === 4) { // Finale at the observatory, looking back over the lit vale.
    player.x = 70; player.z = -141; player.yaw = 0.35; player.speed = 3; player.walkPhase = 0.6;
    player.y = heightAt(player.x, player.z);
    cart.x = 63; cart.z = -136; cart.yaw = 0.8; cart.y = heightAt(cart.x, cart.z);
    state.quest = 6; state.won = true;
    state.delivered = new Set(['windmill', 'shrine', 'lighthouse', 'castle', 'observatory']);
    const gy = heightAt(74, -148);
    for (let i = 0; i < 130; i++) {
      const a = Math.random() * TAU, r = Math.random() * 9;
      spawnParticle(74 + Math.cos(a) * r * 0.5, gy + 3 + Math.random() * 7, -148 + Math.sin(a) * r * 0.5,
        Math.cos(a) * r * 0.5, 2 + Math.random() * 3.6, Math.sin(a) * r * 0.5,
        1 + Math.random(), 4 + Math.random() * 3.5, ['#ffd94d', '#d9a0ff', '#fff3d0', '#7df0dd'][i % 4], -3.2);
    }
    showBanner('✦ THE VALE IS LIT ✦', 'Five lanterns burn from village to Sunspire', 99);
    state.shotCam = { eye: [120, heightAt(120, -198) + 24, -200], look: [8, 4, -38] };
  }
  updateQuestCard();
}
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) setupShot(parseInt(shotParam, 10) || 1);
updateQuestCard();

// ---------- frame ----------
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;
  if (state.shot) dt = 1 / 60;
  state.time += dt;
  state.shake *= Math.pow(0.02, dt);

  if (!state.started) {
    // Cinematic drift over Emberwick behind the title panel.
    state.camYaw = Math.PI + Math.sin(state.time * 0.07) * 0.34;
    state.camPitch = 0.3 + Math.sin(state.time * 0.11) * 0.05;
    state.camDist = 25;
    player.y = heightAt(player.x, player.z);
    cart.y = heightAt(cart.x, cart.z);
  } else if (!state.mapOpen && !state.shot) {
    state.playTime += dt;
    updatePlayer(dt);
    const t = target();
    if (t && !player.mounted && Math.hypot(player.x - t.x, player.z - t.z) < 4.4) deliver(t);
    else if (t && player.mounted && Math.hypot(cart.x - t.x, cart.z - t.z) < 5.2) deliver(t);
  }
  if (state.shot) { player.y = Math.max(player.y, heightAt(player.x, player.z)); cart.y = heightAt(cart.x, cart.z); }

  // Ambient drifting pollen / fireflies around the courier.
  if (Math.random() < dt * 14) {
    const a = Math.random() * TAU, r = 4 + Math.random() * 20;
    const x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r;
    spawnParticle(x, heightAt(x, z) + 0.8 + Math.random() * 2.6, z,
      (Math.random() - 0.5) * 0.7, 0.24, (Math.random() - 0.5) * 0.7,
      2.6, 3.6, Math.random() > 0.5 ? '#ffe9a8' : '#fff6dd', 0.12);
  }
  updateParticles(dt);

  const aspect = renderer.resize();
  const eye = cameraEye(), look = cameraTarget();
  const proj = mat4Perspective(0.96, aspect, 0.1, 1500);
  const view = mat4LookAt(eye, look);
  const mvp = mat4Multiply(proj, view);

  renderer.begin(mvp, state.time);
  const gl = renderer.gl;
  gl.depthMask(false);
  renderer.draw(meshSky, [eye[0] * 0.92, 0, eye[2] * 0.92]);
  gl.depthMask(true);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  renderer.draw(meshFar);
  renderer.draw(meshTerrain);
  renderer.draw(meshWater, [0, Math.sin(state.time * 0.8) * 0.05, 0], 0.93);
  renderer.draw(meshWorld);
  renderer.draw(meshClouds, [((state.time * 1.7) % 760) - 380, 0, 0], 0.92);

  const dynamic = [];
  const drawDyn = (builder, alpha = 1) => {
    const mesh = renderer.uploadDynamic(builder);
    renderer.draw(mesh, [0, 0, 0], alpha);
    dynamic.push(mesh.buf);
  };
  drawDyn(blobShadow(player.x, heightAt(player.x, player.z), player.z, player.mounted ? 0.01 : 1.05), 0.34);
  drawDyn(blobShadow(cart.x, cart.y, cart.z, 2.6), 0.34);
  drawDyn(buildCart(cart, state.time));
  drawDyn(buildCourier(player, state.time));
  drawDyn(buildWindmillSails(worldParts.windmillHub, state.time * 0.55));
  drawDyn(buildBirds(state.time));

  const t = target();
  if (t && state.started) {
    const beacon = buildBeacon(t, heightAt(t.x, t.z), state.time);
    drawDyn(beacon.solid);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    drawDyn(beacon.ghost, 0.17);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    // Chevrons along the road from here toward the target.
    const from = nearestRoadIndex(player.x, player.z);
    const to = nearestRoadIndex(t.x, t.z);
    const stretch = from <= to ? roadPts.slice(from, to + 1) : roadPts.slice(to, from + 1).reverse();
    if (stretch.length > 3) drawDyn(buildRouteChevrons(stretch, 2, state.time), 0.95);
  }
  const pa = particleArrays();
  renderer.drawParticles(mvp, pa.pos, pa.col, pa.siz);
  for (const buf of dynamic) gl.deleteBuffer(buf);

  // ---------- HUD ----------
  $('timer').textContent = fmtTime(state.playTime);
  if (state.time > state.bannerUntil) $('banner').style.opacity = 0;
  if (state.time > state.toastUntil) $('toast').style.opacity = 0;
  const hudState = { x: player.x, z: player.z, yaw: player.yaw, target: t, delivered: state.delivered, time: state.time };
  drawMinimap($('minimap'), hudState);
  let targetBearing = null;
  if (t) targetBearing = (Math.atan2(t.x - player.x, -(t.z - player.z)) * 180 / Math.PI + 360) % 360;
  drawCompass($('compass'), state.shot ? Math.atan2(look[0] - eye[0], look[2] - eye[2]) : state.camYaw, targetBearing);
  if (state.mapOpen) drawFullMap($('fullmap'), hudState);

  const marker = $('marker');
  if (t && state.started && !state.mapOpen) {
    const gy = heightAt(t.x, t.z);
    const p = projectPoint(mvp, [t.x, gy + 8.6, t.z], window.innerWidth, window.innerHeight);
    const dist = Math.round(Math.hypot(t.x - player.x, t.z - player.z));
    if (p && p.depth < 1) {
      marker.style.display = 'block';
      marker.style.left = `${clamp(p.x, 70, window.innerWidth - 70)}px`;
      marker.style.top = `${clamp(p.y, 90, window.innerHeight - 90)}px`;
      marker.querySelector('.dist').textContent = `${t.name} · ${dist}m`;
    } else {
      // Off-screen: pin the marker to the screen edge toward the target.
      marker.style.display = 'block';
      const rel = Math.atan2(Math.sin(Math.atan2(t.x - player.x, t.z - player.z) - state.camYaw),
                             Math.cos(Math.atan2(t.x - player.x, t.z - player.z) - state.camYaw));
      marker.style.left = `${window.innerWidth / 2 + Math.sin(rel) * window.innerWidth * 0.4}px`;
      marker.style.top = `${window.innerHeight * 0.42}px`;
      marker.querySelector('.dist').textContent = `${t.name} · ${dist}m`;
    }
  } else {
    marker.style.display = 'none';
  }
}
requestAnimationFrame(frame);
