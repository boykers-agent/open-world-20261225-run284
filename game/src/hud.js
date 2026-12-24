// hud.js — circular minimap, compass ribbon and the full parchment map (M key).
// The map is painted from the same heightfield the 3D world uses, so the
// lake, hills and lantern road always match the ground under your feet.
import { LANDMARKS, ROAD, WATER_Y, heightAt, roadSamples } from './world.js';
import { clamp } from './mesh.js';

const MAP_R = 228;
let terrainCanvas = null;

function paintTerrain() {
  if (terrainCanvas) return terrainCanvas;
  const S = 456, cell = 4;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const g = c.getContext('2d');
  for (let py = 0; py < S; py += cell) {
    for (let px = 0; px < S; px += cell) {
      const x = (px / S * 2 - 1) * MAP_R, z = (py / S * 2 - 1) * MAP_R;
      const h = heightAt(x, z);
      let col;
      if (h < WATER_Y) col = '#3fa8bc';
      else if (h < WATER_Y + 0.8) col = '#e6cd96';
      else if (h > 29) col = '#eef2f8';
      else if (h > 21) col = '#8d7d99';
      else if (h > 14) col = '#79a866';
      else if (h > 8) col = '#67b364';
      else col = '#5cab5e';
      g.fillStyle = col;
      g.fillRect(px, py, cell + 1, cell + 1);
    }
  }
  // The lantern road, drawn over the terrain.
  const pts = roadSamples();
  g.strokeStyle = '#e8cf9a'; g.lineWidth = 5; g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath();
  pts.forEach(([x, z], i) => {
    const px = (x / MAP_R * 0.5 + 0.5) * S, py = (z / MAP_R * 0.5 + 0.5) * S;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  });
  g.stroke();
  terrainCanvas = c;
  return c;
}

const toMap = (x, z, S) => [(x / MAP_R * 0.5 + 0.5) * S, (z / MAP_R * 0.5 + 0.5) * S];

function drawPin(g, x, y, color, done, isTarget, t) {
  if (isTarget) {
    g.beginPath(); g.arc(x, y, 11 + Math.sin(t * 4) * 2.5, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(255,217,77,0.95)'; g.lineWidth = 2.5; g.stroke();
  }
  g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2);
  g.fillStyle = done ? '#2fbf9a' : color; g.fill();
  g.lineWidth = 2; g.strokeStyle = '#fff8ea'; g.stroke();
  g.fillStyle = '#fff8ea';
  g.font = 'bold 9px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(done ? '✓' : '✦', x, y + 0.5);
}

export function drawMinimap(canvas, state) {
  const g = canvas.getContext('2d'), S = canvas.width, C = S / 2;
  const terrain = paintTerrain();
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath(); g.arc(C, C, C - 3, 0, Math.PI * 2); g.clip();
  const range = 118; // world units across the minimap
  const srcSize = (range / (MAP_R * 2)) * terrain.width;
  const [pcx, pcy] = toMap(state.x, state.z, terrain.width);
  g.drawImage(terrain, pcx - srcSize / 2, pcy - srcSize / 2, srcSize, srcSize, 0, 0, S, S);
  const scale = S / range;
  // Route line from courier to target along the road's remaining bends.
  if (state.target) {
    g.strokeStyle = 'rgba(255,217,77,0.9)'; g.lineWidth = 2.4; g.setLineDash([5, 4]);
    g.beginPath(); g.moveTo(C, C);
    g.lineTo(C + (state.target.x - state.x) * scale, C + (state.target.z - state.z) * scale);
    g.stroke(); g.setLineDash([]);
  }
  LANDMARKS.forEach((L, i) => {
    const mx = C + (L.x - state.x) * scale, my = C + (L.z - state.z) * scale;
    if (mx < -14 || my < -14 || mx > S + 14 || my > S + 14) return;
    drawPin(g, mx, my, L.icon, state.delivered.has(L.id), state.target === L, state.time);
    if (i > 0) {
      g.fillStyle = 'rgba(255,248,234,0.95)';
      g.font = 'bold 10px Georgia, serif'; g.textAlign = 'center';
      g.shadowColor = 'rgba(40,30,20,0.8)'; g.shadowBlur = 3;
      g.fillText(L.name.split(' ')[0], mx, my - 13);
      g.shadowBlur = 0;
    }
  });
  // Courier arrow.
  const a = Math.atan2(Math.sin(state.yaw), -Math.cos(state.yaw));
  g.save(); g.translate(C, C); g.rotate(a);
  g.beginPath(); g.moveTo(0, -10); g.lineTo(6.5, 7); g.lineTo(0, 3.4); g.lineTo(-6.5, 7); g.closePath();
  g.fillStyle = '#fff8ea'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1f7a7d'; g.stroke();
  g.restore();
  g.restore();
  g.beginPath(); g.arc(C, C, C - 3, 0, Math.PI * 2);
  g.lineWidth = 4; g.strokeStyle = 'rgba(255,232,190,0.95)'; g.stroke();
  g.fillStyle = '#fff8ea'; g.font = 'bold 13px Georgia, serif'; g.textAlign = 'center';
  g.shadowColor = 'rgba(40,30,20,0.9)'; g.shadowBlur = 4;
  g.fillText('N', C, 16); g.shadowBlur = 0;
}

export function drawCompass(canvas, camYaw, targetBearing) {
  const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  const bearing = (Math.atan2(Math.sin(camYaw), -Math.cos(camYaw)) * 180 / Math.PI + 360) % 360;
  const pxPerDeg = W / 130;
  const points = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let d = -70; d <= 70; d += 5) {
    const deg = Math.round((bearing + d + 360) % 360);
    const x = W / 2 + d * pxPerDeg;
    const major = deg % 45 === 0;
    g.fillStyle = major ? '#fff8ea' : 'rgba(255,248,234,0.55)';
    g.fillRect(x - 1, H - (major ? 13 : 8), 2, major ? 9 : 5);
    const label = points.find(([p]) => p === deg);
    if (label) {
      g.font = `bold ${label[1].length > 1 ? 12 : 15}px Georgia, serif`;
      g.shadowColor = 'rgba(40,30,20,0.9)'; g.shadowBlur = 3;
      g.fillText(label[1], x, 11); g.shadowBlur = 0;
    }
  }
  if (targetBearing !== null && targetBearing !== undefined) {
    let rel = ((targetBearing - bearing + 540) % 360) - 180;
    rel = clamp(rel, -64, 64);
    const x = W / 2 + rel * pxPerDeg;
    g.fillStyle = '#ffd94d';
    g.beginPath(); g.moveTo(x, 20); g.lineTo(x - 6, 30); g.lineTo(x + 6, 30); g.closePath(); g.fill();
  }
  g.fillStyle = '#fff8ea';
  g.beginPath(); g.moveTo(W / 2, 2); g.lineTo(W / 2 - 5, 10); g.lineTo(W / 2 + 5, 10); g.closePath(); g.fill();
}

export function drawFullMap(canvas, state) {
  const g = canvas.getContext('2d'), S = canvas.width;
  const terrain = paintTerrain();
  g.clearRect(0, 0, S, S);
  g.fillStyle = '#f3e3c0'; g.fillRect(0, 0, S, S);
  const pad = 34, inner = S - pad * 2;
  g.save();
  g.beginPath(); g.roundRect(pad, pad + 26, inner, inner - 52, 18); g.clip();
  g.drawImage(terrain, pad, pad + 26, inner, inner - 52);
  // Quest route: completed legs teal, the road ahead gold dashes.
  const pts = roadSamples();
  g.lineWidth = 4; g.lineJoin = 'round'; g.setLineDash([9, 7]);
  g.strokeStyle = '#ffbe3d';
  g.beginPath();
  pts.forEach(([x, z], i) => {
    const [px, py] = toMap(x, z, inner);
    const X = pad + px, Y = pad + 26 + py * ((inner - 52) / inner);
    if (i === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
  });
  g.stroke(); g.setLineDash([]);
  LANDMARKS.forEach((L) => {
    const [px, py] = toMap(L.x, L.z, inner);
    const X = pad + px, Y = pad + 26 + py * ((inner - 52) / inner);
    drawPin(g, X, Y, L.icon, state.delivered.has(L.id), state.target === L, state.time);
    g.font = 'bold 17px Georgia, serif'; g.textAlign = 'center';
    g.fillStyle = '#4a3428';
    g.shadowColor = 'rgba(255,248,234,0.95)'; g.shadowBlur = 5;
    g.fillText(L.name, X, Y - 17);
    g.shadowBlur = 0;
  });
  const [ppx, ppy] = toMap(state.x, state.z, inner);
  const PX = pad + ppx, PY = pad + 26 + ppy * ((inner - 52) / inner);
  const a = Math.atan2(Math.sin(state.yaw), -Math.cos(state.yaw));
  g.save(); g.translate(PX, PY); g.rotate(a);
  g.beginPath(); g.moveTo(0, -13); g.lineTo(8.5, 9); g.lineTo(0, 4.5); g.lineTo(-8.5, 9); g.closePath();
  g.fillStyle = '#fff8ea'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#1f7a7d'; g.stroke();
  g.restore();
  g.restore();
  g.strokeStyle = '#a9764f'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(pad, pad + 26, inner, inner - 52, 18); g.stroke();
  g.fillStyle = '#4a3428'; g.textAlign = 'center';
  g.font = 'bold 30px Georgia, serif';
  g.fillText('SOLMERE VALE', S / 2, 40);
  g.font = 'italic 16px Georgia, serif'; g.fillStyle = '#7a5a3d';
  g.fillText('— the Lantern Road, five deliveries before nightfall —', S / 2, S - 16);
  // Compass rose.
  const cx = S - 74, cy = 92;
  g.strokeStyle = '#a9764f'; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, 30, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#c65a3d';
  g.beginPath(); g.moveTo(cx, cy - 27); g.lineTo(cx - 7, cy); g.lineTo(cx + 7, cy); g.closePath(); g.fill();
  g.fillStyle = '#4a3428'; g.font = 'bold 16px Georgia, serif';
  g.fillText('N', cx, cy - 38);
}
export { ROAD };
