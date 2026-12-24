// renderer.js — hand-written WebGL1 renderer: golden-hour sun, hemisphere sky light,
// peach distance fog, additive glow pass for lanterns and beacons, particles.
const VERT = `
attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol; attribute float aGlow;
uniform mat4 uMVP; uniform vec3 uOffset; uniform float uTime;
varying vec3 vCol; varying vec3 vNorm; varying float vGlow; varying float vDist; varying vec3 vWorld;
void main(){
  vec3 p = aPos + uOffset;
  vWorld = p; vCol = aCol; vNorm = aNorm; vGlow = aGlow;
  vec4 clip = uMVP * vec4(p, 1.0);
  vDist = clip.w;
  gl_Position = clip;
}`;
const FRAG = `
precision mediump float;
varying vec3 vCol; varying vec3 vNorm; varying float vGlow; varying float vDist; varying vec3 vWorld;
uniform vec3 uSunDir; uniform float uTime; uniform float uAlpha;
void main(){
  vec3 n = normalize(vNorm);
  float sun = max(dot(n, uSunDir), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 light = vec3(0.3, 0.34, 0.46) * hemi + vec3(0.88, 0.7, 0.5) * pow(sun, 1.2) + vec3(0.54, 0.48, 0.41);
  vec3 col = vCol * light;
  col += vCol * vGlow * 0.55 * (1.15 + 0.35 * sin(uTime * 3.0 + vWorld.x * 0.4 + vWorld.z * 0.3));
  float unlit = smoothstep(1.35, 1.9, vGlow);
  col = mix(col, vCol * 1.12, unlit);
  float fog = smoothstep(150.0, 560.0, vDist) * (1.0 - unlit * 0.85);
  col = mix(col, vec3(0.98, 0.76, 0.58), fog * 0.82);
  gl_FragColor = vec4(col, uAlpha);
}`;
const PVERT = `
attribute vec3 aPos; attribute vec3 aCol; attribute float aSize;
uniform mat4 uMVP; varying vec3 vCol;
void main(){
  vCol = aCol;
  vec4 clip = uMVP * vec4(aPos, 1.0);
  gl_PointSize = clamp(aSize * 320.0 / max(clip.w, 1.0), 1.0, 42.0);
  gl_Position = clip;
}`;
const PFRAG = `
precision mediump float; varying vec3 vCol;
void main(){
  vec2 d = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.08, length(d));
  gl_FragColor = vec4(vCol, a);
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  return p;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    this.prog = program(gl, VERT, FRAG);
    this.pprog = program(gl, PVERT, PFRAG);
    this.loc = {};
    for (const n of ['aPos', 'aNorm', 'aCol', 'aGlow']) this.loc[n] = gl.getAttribLocation(this.prog, n);
    this.uni = {};
    for (const n of ['uMVP', 'uOffset', 'uTime', 'uSunDir', 'uAlpha']) this.uni[n] = gl.getUniformLocation(this.prog, n);
    this.ploc = {};
    for (const n of ['aPos', 'aCol', 'aSize']) this.ploc[n] = gl.getAttribLocation(this.pprog, n);
    this.puni = gl.getUniformLocation(this.pprog, 'uMVP');
    this.sunDir = norm3([-0.55, 0.62, -0.42]);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.floor(this.canvas.clientWidth * dpr), h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    return this.canvas.width / this.canvas.height;
  }
  upload(builder) {
    const gl = this.gl, buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, builder.toArray(), gl.STATIC_DRAW);
    return { buf, count: builder.count };
  }
  uploadDynamic(builder) {
    const gl = this.gl, buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, builder.toArray(), gl.DYNAMIC_DRAW);
    return { buf, count: builder.count };
  }
  begin(mvp, time) {
    const gl = this.gl;
    gl.clearColor(0.98, 0.76, 0.58, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.uni.uMVP, false, mvp);
    gl.uniform3fv(this.uni.uSunDir, this.sunDir);
    gl.uniform1f(this.uni.uTime, time);
    gl.uniform1f(this.uni.uAlpha, 1);
    gl.uniform3f(this.uni.uOffset, 0, 0, 0);
    for (const n of ['aPos', 'aNorm', 'aCol', 'aGlow']) gl.enableVertexAttribArray(this.loc[n]);
  }
  draw(mesh, offset = [0, 0, 0], alpha = 1) {
    if (!mesh || mesh.count === 0) return;
    const gl = this.gl, S = 40; // 10 floats per vertex
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
    gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, S, 0);
    gl.vertexAttribPointer(this.loc.aNorm, 3, gl.FLOAT, false, S, 12);
    gl.vertexAttribPointer(this.loc.aCol, 3, gl.FLOAT, false, S, 24);
    gl.vertexAttribPointer(this.loc.aGlow, 1, gl.FLOAT, false, S, 36);
    gl.uniform3f(this.uni.uOffset, offset[0], offset[1], offset[2]);
    gl.uniform1f(this.uni.uAlpha, alpha);
    if (alpha < 1) gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    if (alpha < 1) gl.depthMask(true);
  }
  drawParticles(mvp, positions, colors, sizes) {
    const n = sizes.length;
    if (n === 0) return;
    const gl = this.gl;
    gl.useProgram(this.pprog);
    gl.uniformMatrix4fv(this.puni, false, mvp);
    const bind = (loc, arr, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return buf;
    };
    const bufs = [bind(this.ploc.aPos, positions, 3), bind(this.ploc.aCol, colors, 3), bind(this.ploc.aSize, sizes, 1)];
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(true);
    for (const b of bufs) gl.deleteBuffer(b);
    gl.useProgram(this.prog);
  }
}
export function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
