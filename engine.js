'use strict';
/* engine.js - tiny dependency-free WebGL1 engine: math, vertex-coloured meshes, fog, billboards, sprite sheets */
const TAU = Math.PI * 2, rad = d => d * Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const wrapPi = a => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; };
let _seed = 1; const srand = s => { _seed = s >>> 0 || 1; };
const rand = () => { _seed ^= _seed << 13; _seed >>>= 0; _seed ^= _seed >>> 17; _seed ^= _seed << 5; _seed >>>= 0; return _seed / 4294967296; };
const rr = (a, b) => a + Math.random() * (b - a);       // non-deterministic
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  madd: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
};
const M = {
  id: () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; },
  look(e, c, up) { const f = V.norm(V.sub(c, e)), s = V.norm(V.cross(f, up)), u = V.cross(s, f), m = new Float32Array(16);
    m[0] = s[0]; m[4] = s[1]; m[8] = s[2]; m[1] = u[0]; m[5] = u[1]; m[9] = u[2]; m[2] = -f[0]; m[6] = -f[1]; m[10] = -f[2];
    m[12] = -V.dot(s, e); m[13] = -V.dot(u, e); m[14] = V.dot(f, e); m[15] = 1; return m; },
  basis(l, u, f, p) { const m = M.id(); m.set([l[0], l[1], l[2], 0, u[0], u[1], u[2], 0, f[0], f[1], f[2], 0, p[0], p[1], p[2], 1]); return m; },
  trans(x, y, z) { const m = M.id(); m[12] = x; m[13] = y; m[14] = z; return m; },
  rotX(a) { const m = M.id(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
  rotY(a) { const m = M.id(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
  rotZ(a) { const m = M.id(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
  scale(x, y, z) { const m = M.id(); m[0] = x; m[5] = y; m[10] = z; return m; },
  pt(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; },
};
const hex = h => { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255]; };
const shade = (c, k) => [clamp(c[0] * k, 0, 1), clamp(c[1] * k, 0, 1), clamp(c[2] * k, 0, 1)];

// ------------------------------------------------------------------ mesh builder
class MB {
  constructor() { this.d = []; this.m = null; this.stack = []; }
  push(m) { this.stack.push(this.m); this.m = this.m ? M.mul(this.m, m) : m; return this; }
  pop() { this.m = this.stack.pop(); return this; }
  T(p) { return this.m ? M.pt(this.m, p) : p; }
  tri(a, b, c, col, hint) {
    a = this.T(a); b = this.T(b); c = this.T(c);
    let n = V.cross(V.sub(b, a), V.sub(c, a)); const l = V.len(n); if (l < 1e-9) return; n = V.mul(n, 1 / l);
    if (hint) { const h = this.T(hint); if (V.dot(n, V.sub(a, h)) < 0) n = V.mul(n, -1); }
    const d = this.d; for (const p of [a, b, c]) d.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2]);
  }
  quad(a, b, c, d, col, hint) { this.tri(a, b, c, col, hint); this.tri(a, c, d, col, hint); }
  box(cx, cy, cz, sx, sy, sz, col) {
    const x = sx / 2, y = sy / 2, z = sz / 2, P = (i, j, k) => [cx + i * x, cy + j * y, cz + k * z], h = [cx, cy, cz];
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), col, h); this.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), col, h);
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), shade(col, 1.08), h); this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), shade(col, .7), h);
    this.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), col, h); this.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), col, h);
    return this;
  }
  // frustum along Z from z0 to z1; elliptical radii (rx0,ry0)->(rx1,ry1)
  frust(cx, cy, z0, z1, rx0, ry0, rx1, ry1, segs, col, caps = true, colB) {
    const ring = (z, rx, ry) => { const r = []; for (let i = 0; i < segs; i++) { const a = i / segs * TAU; r.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z]); } return r; };
    const A = ring(z0, rx0, ry0), B = ring(z1, rx1, ry1), h = [cx, cy, (z0 + z1) / 2];
    for (let i = 0; i < segs; i++) { const j = (i + 1) % segs, up = Math.sin((i + .5) / segs * TAU); const c = colB ? [lerp(colB[0], col[0], up * .5 + .5), lerp(colB[1], col[1], up * .5 + .5), lerp(colB[2], col[2], up * .5 + .5)] : shade(col, .85 + .2 * up); this.quad(A[i], A[j], B[j], B[i], c, h); }
    if (caps) for (let i = 0; i < segs; i++) { const j = (i + 1) % segs; if (rx0 > 0) this.tri([cx, cy, z0], A[j], A[i], shade(col, .8), h); if (rx1 > 0) this.tri([cx, cy, z1], B[i], B[j], shade(col, .9), h); }
    return this;
  }
  disc(cx, cy, cz, r, segs, col) { for (let i = 0; i < segs; i++) { const a = i / segs * TAU, b = (i + 1) / segs * TAU; this.tri([cx, cy, cz], [cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz], [cx + Math.cos(b) * r, cy + Math.sin(b) * r, cz], col); } return this; }
  sphere(cx, cy, cz, rx, ry, rz, segs, col) {
    const P = (a, b) => [cx + Math.cos(b) * Math.cos(a) * rx, cy + Math.sin(b) * ry, cz + Math.cos(b) * Math.sin(a) * rz], h = [cx, cy, cz], rings = Math.max(3, segs >> 1);
    for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a0 = i / segs * TAU, a1 = (i + 1) / segs * TAU, b0 = -Math.PI / 2 + j / rings * Math.PI, b1 = -Math.PI / 2 + (j + 1) / rings * Math.PI; this.quad(P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1), shade(col, .75 + .35 * Math.sin(b0 + 1)), h); }
    return this;
  }
  // triangular prism along Z (roof): base width w at y=cy-h/2, apex at cy+h/2
  prism(cx, cy, cz, w, h, len, col) {
    const x = w / 2, z = len / 2, A = [cx - x, cy - h / 2, cz - z], B = [cx + x, cy - h / 2, cz - z], C = [cx, cy + h / 2, cz - z], A2 = [cx - x, cy - h / 2, cz + z], B2 = [cx + x, cy - h / 2, cz + z], C2 = [cx, cy + h / 2, cz + z], hh = [cx, cy, cz];
    this.tri(A, B, C, shade(col, .9), hh); this.tri(A2, C2, B2, shade(col, .9), hh); this.quad(A, C, C2, A2, shade(col, 1.1), hh); this.quad(B2, C2, C, B, col, hh); this.quad(A, A2, B2, B, shade(col, .6), hh);
    return this;
  }
  // thin box between two points
  beam(p1, p2, t, col) {
    const d = V.sub(p2, p1), L = V.len(d); if (L < 1e-6) return this; const f = V.mul(d, 1 / L); let up = Math.abs(f[1]) > .95 ? [1, 0, 0] : [0, 1, 0];
    const l = V.norm(V.cross(up, f)), u = V.cross(f, l);
    this.push(M.basis(l, u, f, V.mul(V.add(p1, p2), .5))); this.box(0, 0, 0, t, t, L, col); return this.pop();
  }
  build(gl) { const f = new Float32Array(this.d); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW); return { buf: b, n: f.length / 9 }; }
}

// ------------------------------------------------------------------ shaders
const VS_MESH = `attribute vec3 aPos,aNor,aCol;uniform mat4 uVP,uModel;uniform vec3 uCam,uLight;uniform float uFogN,uFogF;varying vec3 vCol;varying float vFog;
void main(){vec4 w=uModel*vec4(aPos,1.);vec3 n=normalize(mat3(uModel)*aNor);float l=max(dot(n,uLight),0.);vCol=aCol*(.42+.2*n.y+.7*l);
vFog=clamp((distance(w.xyz,uCam)-uFogN)/(uFogF-uFogN),0.,1.);gl_Position=uVP*w;}`;
const FS_MESH = `precision mediump float;varying vec3 vCol;varying float vFog;uniform vec3 uFogC;uniform float uAlpha;
void main(){gl_FragColor=vec4(mix(vCol,uFogC,vFog),uAlpha);}`;
const VS_TER = `attribute vec3 aPos,aNor,aCol;uniform mat4 uVP;uniform vec3 uCam,uLight;uniform float uFogN,uFogF,uWS;varying vec3 vL;varying vec2 vUV,vW;varying float vFog,vD;
void main(){vec3 n=normalize(aNor);float l=max(dot(n,uLight),0.);vL=aCol*(.34+.22*n.y+.9*l);vUV=(aPos.xz+uWS)/(2.*uWS);vW=aPos.xz;float d=distance(aPos,uCam);vD=d;vFog=clamp((d-uFogN)/(uFogF-uFogN),0.,1.);gl_Position=uVP*vec4(aPos,1.);}`;
const FS_TER = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vL;varying vec2 vUV,vW;varying float vFog,vD;uniform sampler2D uMap,uDet;uniform vec3 uFogC;
void main(){vec3 c=texture2D(uMap,vUV).rgb;float k=1.-smoothstep(120.,900.,vD);float d1=texture2D(uDet,vW/23.).r,d2=texture2D(uDet,vW/5.3+.37).r;c*=1.+((d1-.5)*.7+(d2-.5)*.55)*k;
gl_FragColor=vec4(mix(c*vL,uFogC,vFog),1.);}`;
const VS_BB = `attribute vec3 aPos;attribute vec2 aUV;attribute vec4 aCol;uniform mat4 uVP;uniform vec3 uCam;uniform float uFogN,uFogF;varying vec2 vUV;varying vec4 vCol;varying float vFog;
void main(){vUV=aUV;vCol=aCol;vFog=clamp((distance(aPos,uCam)-uFogN)/(uFogF-uFogN),0.,1.);gl_Position=uVP*vec4(aPos,1.);}`;
const FS_BB = `precision mediump float;varying vec2 vUV;varying vec4 vCol;varying float vFog;uniform sampler2D uTex;uniform vec3 uFogC;uniform float uCut;
void main(){vec4 t=texture2D(uTex,vUV)*vCol;if(t.a<uCut)discard;t.rgb=mix(t.rgb,uFogC*t.a,vFog*.9);gl_FragColor=t;}`;

// ------------------------------------------------------------------ billboard batch
class Batch {
  constructor(cap) { this.cap = cap; this.f = new Float32Array(cap * 6 * 9); this.n = 0; }
  clear() { this.n = 0; }
  quad(p0, p1, p2, p3, u0, v0, u1, v1, c) { // p0 tl, p1 tr, p2 br, p3 bl
    if (this.n + 6 > this.cap * 6) return; const f = this.f; let o = this.n * 9;
    const w = (p, u, v) => { f[o++] = p[0]; f[o++] = p[1]; f[o++] = p[2]; f[o++] = u; f[o++] = v; f[o++] = c[0]; f[o++] = c[1]; f[o++] = c[2]; f[o++] = c[3]; };
    w(p0, u0, v0); w(p3, u0, v1); w(p2, u1, v1); w(p0, u0, v0); w(p2, u1, v1); w(p1, u1, v0); this.n += 6;
  }
}

// ------------------------------------------------------------------ sprite sheets (real or generated)
class SheetTex {
  constructor(E, name, atlas, img, generated) { this.E = E; this.name = name; this.atlas = atlas; this.img = img; this.generated = generated; this.tex = E.makeTex(img); }
  frame(id) { return this.atlas.frames[id]; }
  anim(name) { return this.atlas.animations[name]; }
  animFrame(name, p) { const a = this.atlas.animations[name]; if (!a) return null; return a.frames[Math.min(a.frames.length - 1, Math.floor(clamp(p, 0, .9999) * a.frames.length))]; }
}

const E = {
  W: 1280, H: 720, sheets: {}, batches: {}, camPos: [0, 0, 0], camR: [1, 0, 0], camU: [0, 1, 0], camF: [0, 0, 1],
  init(glc, hudc) {
    E.glc = glc; E.hudc = hudc; glc.width = hudc.width = E.W; glc.height = hudc.height = E.H;
    const gl = E.gl = glc.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true }) || glc.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL is not available in this browser');
    E.h = hudc.getContext('2d');
    E.pm = E.prog(VS_MESH, FS_MESH, ['aPos', 'aNor', 'aCol'], ['uVP', 'uModel', 'uCam', 'uLight', 'uFogN', 'uFogF', 'uFogC', 'uAlpha']);
    E.pb = E.prog(VS_BB, FS_BB, ['aPos', 'aUV', 'aCol'], ['uVP', 'uCam', 'uFogN', 'uFogF', 'uFogC', 'uTex', 'uCut']);
    E.pt = E.prog(VS_TER, FS_TER, ['aPos', 'aNor', 'aCol'], ['uVP', 'uCam', 'uLight', 'uFogN', 'uFogF', 'uFogC', 'uWS', 'uMap', 'uDet']);
    E.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    E.dyn = gl.createBuffer();
    const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4);
    E.white = E.makeTex(c);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    E.light = V.norm([-.45, .8, .35]);
  },
  prog(vs, fs, attrs, unis) {
    const gl = E.gl, mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const o = { p, u: {} }; for (const u of unis) o.u[u] = gl.getUniformLocation(p, u); return o;
  },
  makeTex(src) {
    const gl = E.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  },
  mipTex(src, repeat) {
    const gl = E.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    if (E.aniso) gl.texParameterf(gl.TEXTURE_2D, E.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(E.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  },
  // textured terrain: m = {buf,n}, map/det = textures, ws = half world size
  terrain(m, map, det, ws) {
    const gl = E.gl, u = E.pt.u; gl.useProgram(E.pt.p); gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.disableVertexAttribArray(3);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
    gl.uniformMatrix4fv(u.uVP, false, E.vp); gl.uniform3fv(u.uCam, E.camPos); gl.uniform3fv(u.uLight, E.light); gl.uniform3fv(u.uFogC, E.fogC); gl.uniform1f(u.uFogN, E.fogN); gl.uniform1f(u.uFogF, E.fogF); gl.uniform1f(u.uWS, ws);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, map); gl.uniform1i(u.uMap, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, det); gl.uniform1i(u.uDet, 1); gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLES, 0, m.n);
  },
  setSheet(name, atlas, img, generated) { E.sheets[name] = new SheetTex(E, name, atlas, img, generated); if (!E.batches[name]) E.batches[name] = new Batch(6000); return E.sheets[name]; },
  // ---- frame
  begin(eye, target, fovDeg, fogC, fogN, fogF, up) {
    const gl = E.gl; E.fogC = fogC; E.fogN = fogN; E.fogF = fogF; E.camPos = eye;
    const view = M.look(eye, target, up || [0, 1, 0]); E.vp = M.mul(M.persp(rad(fovDeg), E.W / E.H, 1, 6000), view);
    E.camF = V.norm(V.sub(target, eye)); E.camR = V.norm(V.cross(E.camF, up || [0, 1, 0])); E.camU = V.cross(E.camR, E.camF);
    gl.viewport(0, 0, E.W, E.H); gl.clearColor(fogC[0], fogC[1], fogC[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const k in E.batches) E.batches[k].clear();
    gl.disable(gl.BLEND); gl.depthMask(true);
    gl.useProgram(E.pm.p); const u = E.pm.u;
    gl.uniformMatrix4fv(u.uVP, false, E.vp); gl.uniform3fv(u.uCam, eye); gl.uniform3fv(u.uLight, E.light); gl.uniform3fv(u.uFogC, fogC);
    gl.uniform1f(u.uFogN, fogN); gl.uniform1f(u.uFogF, fogF); gl.uniform1f(u.uAlpha, 1);
  },
  mesh(m, model, alpha = 1, noFog = false) {
    const gl = E.gl, u = E.pm.u; gl.useProgram(E.pm.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.disableVertexAttribArray(3);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
    gl.uniformMatrix4fv(u.uModel, false, model || (E._id || (E._id = M.id()))); gl.uniform1f(u.uAlpha, alpha);
    if (noFog) { gl.uniform1f(u.uFogN, 1e8); gl.uniform1f(u.uFogF, 2e8); }
    gl.drawArrays(gl.TRIANGLES, 0, m.n);
    if (noFog) { gl.uniform1f(u.uFogN, E.fogN); gl.uniform1f(u.uFogF, E.fogF); }
  },
  blendMeshes(on) { const gl = E.gl; if (on) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); } else { gl.disable(gl.BLEND); gl.depthMask(true); } },
  // ---- sprite billboards. sc = metres per sprite pixel. opts: upright (cylindrical), rot, col[4], air (centre anchor)
  sprite(sheet, id, x, y, z, sc, opts = {}) {
    const S = E.sheets[sheet]; if (!S) return false; const f = S.atlas.frames[id]; if (!f) return false;
    const a = S.atlas.anchor, iw = S.img.width, ih = S.img.height;
    let R = E.camR, U = E.camU;
    if (opts.upright) { const dx = x - E.camPos[0], dz = z - E.camPos[2]; const l = Math.hypot(dx, dz) || 1; R = [dz / l, 0, -dx / l]; U = [0, 1, 0]; }
    if (opts.rot) { const c = Math.cos(opts.rot), s = Math.sin(opts.rot); const R2 = [R[0] * c + U[0] * s, R[1] * c + U[1] * s, R[2] * c + U[2] * s], U2 = [U[0] * c - R[0] * s, U[1] * c - R[1] * s, U[2] * c - R[2] * s]; R = R2; U = U2; }
    const ax = opts.air || S.atlas.air ? f.w / 2 : a.x, ay = opts.air ? f.h / 2 : a.y, k = sc * (opts.k || 1);
    const l = -ax * k, r = (f.w - ax) * k, t = ay * k, b = -(f.h - ay) * k;
    const P = (h, v) => [x + R[0] * h + U[0] * v, y + R[1] * h + U[1] * v, z + R[2] * h + U[2] * v];
    E.batches[sheet].quad(P(l, t), P(r, t), P(r, b), P(l, b), f.x / iw, f.y / ih, (f.x + f.w) / iw, (f.y + f.h) / ih, opts.col || [1, 1, 1, 1]);
    return true;
  },
  // streak between two world points (tracers) using the 1x1 white batch
  streak(p1, p2, w, col) {
    if (!E.batches.__white) { E.batches.__white = new Batch(3000); E.sheets.__white = { tex: E.white }; }
    const d = V.sub(p2, p1), mid = V.add(p1, V.mul(d, .5)), v = V.sub(mid, E.camPos); let s = V.cross(d, v); const l = V.len(s); if (l < 1e-6) return; s = V.mul(s, w / 2 / l);
    E.batches.__white.quad(V.add(p1, s), V.add(p2, s), V.sub(p2, s), V.sub(p1, s), .5, .5, .5, .5, col);
  },
  flushBillboards() {
    const gl = E.gl, u = E.pb.u; gl.useProgram(E.pb.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.uniformMatrix4fv(u.uVP, false, E.vp); gl.uniform3fv(u.uCam, E.camPos); gl.uniform3fv(u.uFogC, E.fogC); gl.uniform1f(u.uFogN, E.fogN); gl.uniform1f(u.uFogF, E.fogF); gl.uniform1i(u.uTex, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, E.dyn); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.disableVertexAttribArray(3);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, 20);
    const order = Object.keys(E.batches).sort((a, b) => (a === 'ace_scenery' ? -1 : 0) - (b === 'ace_scenery' ? -1 : 0));
    for (const k of order) {
      const b = E.batches[k]; if (!b.n) continue; const S = E.sheets[k]; if (!S) continue;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.tex); gl.uniform1f(u.uCut, k === 'ace_scenery' ? .35 : 0);
      gl.bufferData(gl.ARRAY_BUFFER, b.f.subarray(0, b.n * 9), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, b.n);
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
  },
};
