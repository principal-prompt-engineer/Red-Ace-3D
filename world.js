'use strict';
/* world.js - noise, terrain (3 maps), scenery scatter, procedural 3D models, generated fallback sprite sheets */
function hash2(x, y) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v); }
function fbm(x, y, o) { let s = 0, a = .5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); n += a; f *= 2; a *= .5; } return s / n; }
const smooth = t => t * t * (3 - 2 * t);

const WS = 3072, TN = 256, TC = WS * 2 / TN;
const MAPS = {
  country: { label: 'France', fog: [.72, .82, .9], sky0: [.30, .52, .85], sky1: [.72, .84, .93], fogN: 500, fogF: 2600 },
  trenches: { label: 'Belgium', fog: [.62, .64, .62], sky0: [.40, .45, .52], sky1: [.66, .68, .66], fogN: 350, fogF: 2200 },
  ocean: { label: 'Ocean Islands', fog: [.66, .82, .92], sky0: [.22, .5, .92], sky1: [.78, .9, .97], fogN: 700, fogF: 3300 },
  mountains: { label: 'Alps', fog: [.78, .84, .93], sky0: [.26, .46, .84], sky1: [.82, .89, .96], fogN: 600, fogF: 3400 },
  forest: { label: 'Forest', fog: [.66, .77, .74], sky0: [.32, .52, .8], sky1: [.78, .86, .86], fogN: 450, fogF: 2600 },
  metropolis: { label: 'Metropolis', fog: [.76, .79, .84], sky0: [.34, .5, .78], sky1: [.84, .86, .9], fogN: 700, fogF: 3500 },
  desert: { label: 'Africa', fog: [.93, .82, .62], sky0: [.38, .58, .88], sky1: [.95, .86, .68], fogN: 600, fogF: 2800 },
};

class Terrain {
  constructor(map, flats, seed) {
    this.map = map; this.flats = flats; this.seed = seed || 1; this.H = new Float32Array((TN + 1) * (TN + 1));
    this.craters = []; this.river = map === 'country'; srand(this.seed * 7919);
    this.sea = { ocean: 0, mountains: 7, forest: 4, metropolis: 0 }[map]; if (this.sea == null) this.sea = -1e9; this.hasWater = this.sea > -1e8;
    if (map === 'ocean') { this.islands = [{ x: 0, z: 0, r: 820, h: 50 }]; for (let i = 0; i < 17; i++) { const a = rand() * TAU, d = 1150 + rand() * 1750; this.islands.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 110 + rand() * 330, h: 16 + rand() * 62 }); } for (let i = 0; i < 9; i++) { const o = this.islands[1 + ((rand() * 17) | 0)], a = rand() * TAU; this.islands.push({ x: o.x + Math.cos(a) * o.r * 1.3, z: o.z + Math.sin(a) * o.r * 1.3, r: 50 + rand() * 90, h: 8 + rand() * 20 }); } }
    if (map === 'trenches') for (let i = 0; i < 160; i++) this.craters.push({ x: (rand() * 2 - 1) * WS, z: (rand() * 2 - 1) * WS, r: 14 + rand() * 40, d: 3 + rand() * 7 });
    for (const f of flats) f.h = this.base(f.x, f.z);
    for (let j = 0; j <= TN; j++) for (let i = 0; i <= TN; i++) this.H[j * (TN + 1) + i] = this.analytic(-WS + i * TC, -WS + j * TC);
  }
  riverX(z) { const s = this.seed * 1.3; return ((this.seed % 7) - 3) * 160 + 520 * Math.sin(z * .0013 + s) + 190 * Math.sin(z * .0041 + s * 2.3); }
  riverDx(z) { const s = this.seed * 1.3; return 520 * .0013 * Math.cos(z * .0013 + s) + 190 * .0041 * Math.cos(z * .0041 + s * 2.3); }
  vh(z) { return 9 + 12 * (z + WS) / (2 * WS); }
  base(x, z) {
    const s = this.seed * 13.7;
    if (this.map === 'country') {
      let h = Math.max(2, 34 + (fbm(x * .0011 + s, z * .0011, 4) - .5) * 170 + (fbm(x * .006, z * .006 + s, 2) - .5) * 8);
      const d = Math.abs(x - this.riverX(z)) / Math.sqrt(1 + this.riverDx(z) ** 2), w = smooth(clamp(1 - (d - 22) / 210, 0, 1)), v = this.vh(z);
      h = lerp(h, v + 3.5, w); if (d < 36) h = lerp(v - 3, h, smooth(d / 36)); return h;
    }
    if (this.map === 'trenches') { let h = 10 + (fbm(x * .0008 + s, z * .0008, 3) - .5) * 46; for (const c of this.craters) { const d = Math.hypot(x - c.x, z - c.z); if (d < c.r * 1.3) h -= c.d * Math.max(0, 1 - (d / c.r) ** 2) - (d > c.r * .8 ? 1.2 : 0); } return Math.max(1, h); }
    if (this.map === 'ocean') { let best = -16; for (let i = 0; i < this.islands.length; i++) { const o = this.islands[i], d = Math.hypot(x - o.x, z - o.z); if (d > o.r * 1.6) continue; const rim = o.r * (.72 + .55 * fbm(x * .006 + i * 7.3, z * .006 + i * 3.1, 3)), t = 1 - d / rim; if (t <= -.2) continue; const k = smooth(clamp((t + .05) * 1.3, 0, 1)), h = lerp(-16, o.h * (.5 + .9 * fbm(x * .004 + i, z * .004, 3)) + (fbm(x * .03, z * .03, 2) - .5) * 7, k); if (h > best) best = h; } return best; }
    if (this.map === 'mountains') { const ridge = 1 - Math.abs(2 * fbm(x * .0009 + s, z * .0009, 4) - 1), mask = smooth(clamp((fbm(x * .00045, z * .00045 + s, 2) - .25) * 2.4, 0, 1)); let h = 22 + (fbm(x * .002 + s, z * .002, 3) - .5) * 44 + Math.pow(ridge, 2.2) * mask * 440 + ridge * 55; const lake = fbm(x * .0013 + s * 2, z * .0013, 3); if (lake > .6 && h < 130) h = lerp(h, -8, smooth(clamp((lake - .6) * 9, 0, 1))); return h; }
    if (this.map === 'forest') { let h = 26 + (fbm(x * .0011 + s, z * .0011, 4) - .5) * 125 + (fbm(x * .008, z * .008 + s, 2) - .5) * 10; const lake = fbm(x * .0016 + s * 2, z * .0016, 3); if (lake > .64 && h < 70) h = lerp(h, -5, smooth(clamp((lake - .64) * 10, 0, 1))); return h; }
    if (this.map === 'metropolis') { let h = 8 + (fbm(x * .001 + s, z * .001, 2) - .5) * 9; const bay = -2150 + 260 * Math.sin(x * .0018 + s) + 120 * Math.sin(x * .005 + s * 2); if (z < bay) h = lerp(h, -14, smooth(clamp((bay - z) / 170, 0, 1))); return h; }
    const r = 1 - Math.abs(2 * fbm(x * .0016 + s, z * .0011, 3) - 1); return Math.max(2, 18 + r * r * 80 + (fbm(x * .0007, z * .0007 + s, 2) - .5) * 50);
  }
  analytic(x, z) {
    let h = this.base(x, z);
    for (const f of this.flats) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r) h = f.h; else if (d < f.r + 110) h = lerp(f.h, h, smooth((d - f.r) / 110)); }
    return h;
  }
  height(x, z) {
    const u = clamp((x + WS) / TC, 0, TN - .001), v = clamp((z + WS) / TC, 0, TN - .001), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, W1 = TN + 1, H = this.H;
    return Math.max(this.sea, lerp(lerp(H[j * W1 + i], H[j * W1 + i + 1], fu), lerp(H[(j + 1) * W1 + i], H[(j + 1) * W1 + i + 1], fu), fv));
  }
  normal(x, z) { const e = 12; return V.norm([(this.height(x - e, z) - this.height(x + e, z)), 2 * e, (this.height(x, z - e) - this.height(x, z + e))]); }
  onFlat(x, z) { for (const f of this.flats) if (Math.hypot(x - f.x, z - f.z) < f.r + 30) return f; return null; }
  color(x, z, h, n) {
    const m = this.map, ft = this.onFlat(x, z), noise = .88 + .24 * vnoise(x * .05, z * .05), slope = 1 - n[1];
    if (ft && Math.hypot(x - ft.x, z - ft.z) < ft.r) return shade(hex(ft.kind === 'dirt' ? '#8a7a55' : '#7f9a55'), noise);
    if (m === 'country') {
      const pal = ['#6f9a45', '#86a94c', '#a8b45a', '#5d8a3c', '#b59a58', '#7b8f3a', '#9aaa52'], p = vnoise(Math.floor(x / 120) * .7 + 3, Math.floor(z / 95) * .7 + 1);
      let c = hex(pal[Math.floor(p * pal.length) % pal.length]); if (h > 85) c = hex('#4f7a38'); if (slope > .22) c = hex('#8a7a5a');
      const hedge = (Math.abs(((x + 31) % 120)) < 6 || Math.abs(((z + 17) % 95)) < 6) ? .75 : 1; return shade(c, noise * hedge);
    }
    if (m === 'trenches') {
      let c = hex(['#6b5f43', '#756a4a', '#6a7050', '#5f5742'][Math.floor(vnoise(x * .004, z * .004) * 4) % 4]);
      for (const cr of this.craters) { const d = Math.hypot(x - cr.x, z - cr.z); if (d < cr.r * .9) { c = hex('#463d2e'); break; } }
      const tl = Math.abs(((z + 70 * Math.sin(x * .006) + 3000) % 800) - 400); if (tl < 14) c = hex('#3d3526');
      const tl2 = Math.abs(((z + 330 + 50 * Math.sin(x * .009 + 2) + 3000) % 800) - 400); if (tl2 < 12) c = hex('#42392a');
      return shade(c, noise);
    }
    const c = hex(['#d9b26a', '#e2bd78', '#cfa45e', '#dfb877'][Math.floor(vnoise(x * .003, z * .003) * 4) % 4]);
    return shade(c, (.8 + .4 * Math.max(0, V.dot(n, E.light))) * (.94 + .1 * vnoise(x * .04, z * .04)));
  }
  buildMesh(gl) {
    const W1 = TN + 1, d = new Float32Array(TN * TN * 6 * 9), N = [], C = [], P = [];
    let o = 0;
    for (let j = 0; j <= TN; j++) for (let i = 0; i <= TN; i++) { const x = -WS + i * TC, z = -WS + j * TC, h = this.H[j * W1 + i], n = this.normal(x, z); P.push([x, h, z]); N.push(n); C.push([1, 1, 1]); }
    const put = k => { const p = P[k], n = N[k], c = C[k]; d[o++] = p[0]; d[o++] = p[1]; d[o++] = p[2]; d[o++] = n[0]; d[o++] = n[1]; d[o++] = n[2]; d[o++] = c[0]; d[o++] = c[1]; d[o++] = c[2]; };
    for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) { const a = j * W1 + i, b = a + 1, c = a + W1, e = c + 1; put(a); put(c); put(e); put(a); put(e); put(b); }
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return { buf, n: d.length / 9 };
  }
}

// ------------------------------------------------------------------ aircraft specs + models
const PLANES = {
  camel:    { label: 'Sopwith Camel', team: 'ally', cruise: 46, vmax: 57, stall: 24, turn: 2.2, pr: 1.5, roll: 2.2, hp: 20, ord: 'bomb', ordN: 6, r: 4, mesh: { span: 8.5, chord: 1.55, wings: 2, gap: 1.35, len: 5.7, fh: .95, engine: 'rotary', col: { body: '#6b6b3a', top: '#6b6b3a', under: '#d9c9a0', cowl: '#555a60', tail: '#6b6b3a' }, mark: 'roundel' } },
  dh2:      { label: 'Airco DH.2', team: 'ally', cruise: 40, vmax: 50, stall: 21, turn: 1.9, pr: 1.3, roll: 1.8, hp: 24, ord: 'rocket', ordN: 8, r: 4, mesh: { span: 8.6, chord: 1.4, wings: 2, gap: 1.3, len: 6.4, fh: .9, engine: 'pusher', col: { body: '#9a8f5c', top: '#7c7a4a', under: '#d8cfa8', cowl: '#555a60', tail: '#9a8f5c' }, mark: 'roundel' } },
  bristol:  { label: 'Bristol Scout', team: 'ally', cruise: 52, vmax: 63, stall: 27, turn: 2.0, pr: 1.5, roll: 2.4, hp: 16, ord: 'rocket', ordN: 6, r: 3.6, mesh: { span: 7.5, chord: 1.3, wings: 2, gap: 1.15, len: 5.1, fh: .85, engine: 'rotary', col: { body: '#b8b090', top: '#8d8a63', under: '#d8d0b0', cowl: '#6a6e74', tail: '#b8b090' }, mark: 'roundel' } },
  spad8:    { label: 'SPAD VIII', team: 'ally', cruise: 54, vmax: 66, stall: 28, turn: 1.7, pr: 1.3, roll: 1.8, hp: 30, ord: 'bomb', ordN: 8, r: 4.2, mesh: { span: 8.1, chord: 1.5, wings: 2, gap: 1.4, len: 6.1, fh: 1.0, engine: 'inline', col: { body: '#8f959c', top: '#7d8a8f', under: '#d5d8d4', cowl: '#444a52', tail: '#8f959c' }, mark: 'roundel2' } },
  albatros: { label: 'Albatros D.III', team: 'enemy', cruise: 46, vmax: 55, stall: 24, turn: 1.9, pr: 1.4, roll: 2.0, hp: 14, ord: null, ordN: 0, r: 4, mesh: { span: 9, chord: 1.5, wings: 2, gap: 1.4, len: 6.4, fh: .95, engine: 'inline', col: { body: '#b8895a', top: '#5f7048', under: '#c9d3b8', cowl: '#8f959c', tail: '#e8e8e0' }, mark: 'cross' } },
  fokker7:  { label: 'Fokker D.VII', team: 'enemy', cruise: 50, vmax: 60, stall: 26, turn: 2.1, pr: 1.5, roll: 2.2, hp: 20, ord: null, ordN: 0, r: 4, mesh: { span: 8.9, chord: 1.7, wings: 2, gap: 1.3, len: 6.9, fh: 1.0, engine: 'inline', col: { body: '#7f95a8', top: '#8b6f8f', under: '#a9b5a0', cowl: '#6a6e74', tail: '#e8e8e0' }, mark: 'cross' } },
  fokker3:  { label: 'Fokker Dr.I', team: 'enemy', cruise: 42, vmax: 52, stall: 20, turn: 2.6, pr: 1.7, roll: 2.6, hp: 18, ord: null, ordN: 0, r: 3.8, mesh: { span: 7.2, chord: 1.5, wings: 3, gap: .85, len: 5.8, fh: 1.0, engine: 'rotary', col: { body: '#6f7a4a', top: '#6f7a4a', under: '#a9b08a', cowl: '#555a60', tail: '#6f7a4a' }, mark: 'cross' } },
  baron:    { label: 'Fokker Dr.I (Red Baron)', team: 'enemy', cruise: 46, vmax: 56, stall: 20, turn: 2.8, pr: 1.9, roll: 2.8, hp: 45, ord: null, ordN: 0, r: 4, mesh: { span: 7.2, chord: 1.5, wings: 3, gap: .85, len: 5.8, fh: 1.0, engine: 'rotary', col: { body: '#b01e1e', top: '#b01e1e', under: '#b01e1e', cowl: '#7a1212', tail: '#b01e1e' }, mark: 'cross' } },
  gotha:    { label: 'Gotha G.V bomber', team: 'enemy', cruise: 34, vmax: 40, stall: 18, turn: .8, pr: .8, roll: 1.0, hp: 60, ord: null, ordN: 0, r: 9, bomber: true, mesh: { span: 24, chord: 2.6, wings: 2, gap: 2.2, len: 12, fh: 1.7, engine: 'twin', col: { body: '#7c8a6a', top: '#6d7a5a', under: '#bda87a', cowl: '#555a60', tail: '#7c8a6a' }, mark: 'cross' } },
  hpbomb:   { label: 'Handley Page O/400', team: 'ally', cruise: 32, vmax: 38, stall: 17, turn: .8, pr: .8, roll: 1.0, hp: 70, ord: null, ordN: 0, r: 10, bomber: true, mesh: { span: 26, chord: 2.8, wings: 2, gap: 2.4, len: 13, fh: 1.8, engine: 'twin', col: { body: '#8a8454', top: '#7a7a48', under: '#cfc7a0', cowl: '#555a60', tail: '#8a8454' }, mark: 'roundel' } },
};
const MESH = {};

function discXZ(mb, x, y, z, r, col) { mb.push(M.rotX(-Math.PI / 2)); mb.disc(x, -z, y, r, 14, col); mb.pop(); }
function discYZ(mb, x, y, z, r, col) { mb.push(M.rotY(Math.PI / 2)); mb.disc(-z, y, x, r, 14, col); mb.pop(); }
function roundel(mb, kind, plane, x, y, z, r, side) {
  const fn = plane === 'xz' ? (px, py, pz, pr, c) => discXZ(mb, px, py, pz, pr, c) : (px, py, pz, pr, c) => discYZ(mb, px, py, pz, pr, c), e = side * .02;
  const pos = (k) => plane === 'xz' ? [x, y + e * k, z] : [x + e * k, y, z];
  if (kind === 'cross') {
    const sg = side; mb.push(M.trans(0, 0, 0));
    const P = pos(1); mb.box(P[0], P[1], P[2], plane === 'xz' ? r * 2 : .03, plane === 'xz' ? .03 : r * 2, r * 2, hex('#eeeeee'));
    const P2 = pos(2); mb.box(P2[0], P2[1], P2[2], plane === 'xz' ? r * 1.7 : .04, plane === 'xz' ? .04 : r * .5, plane === 'xz' ? r * .5 : r * 1.7, hex('#111111'));
    mb.box(P2[0], P2[1], P2[2], plane === 'xz' ? r * .5 : .04, plane === 'xz' ? .04 : r * 1.7, plane === 'xz' ? r * 1.7 : r * .5, hex('#111111')); mb.pop();
  } else {
    const cols = kind === 'roundel2' ? ['#2a46a8', '#ffffff', '#c0202a'] : ['#c0202a', '#ffffff', '#2a46a8'];
    cols.forEach((c, i) => { const P = pos(i + 1); fn(P[0], P[1], P[2], r * (1 - i * .3), hex(c)); });
  }
}
function buildPlane(gl, key, opts, outKey) {
  opts = opts || {}; const P = PLANES[key], s = Object.assign({}, P.mesh, opts.mark ? { mark: opts.mark } : {}), C = {}; for (const k in s.col) C[k] = hex((opts.col && opts.col[k]) || s.col[k]);
  const mb = new MB(), L = s.len, fh = s.fh, fw = s.fw || fh * .8, span = s.span, ch = s.chord, big = P.bomber, parts = [], strut = hex('#3a3a36');
  const part = (kind, pivot, fn, extra) => { const pm = new MB(); fn(pm); parts.push(Object.assign({ kind, pivot, mesh: pm.build(gl) }, extra || {})); };
  const slab = (m, xc, w, yc, zc, d, cu, ct) => { if (w <= .01) return; m.box(xc, yc, zc, w, .07, d, cu); m.box(xc, yc + .045, zc, w * .995, .03, d * .99, ct); };
  const lowY = s.wings === 1 ? fh * .35 : -fh * .32, ys = []; for (let i = 0; i < s.wings; i++) ys.push(lowY + i * s.gap * (s.wings === 3 ? .8 : 1));
  const wz = L * .05, half = span / 2, CF = .26, surfT = shade(C.top, .62), surfU = shade(C.under, .8), flapT = shade(C.top, 1.5), flapU = shade(C.under, .95);
  ys.forEach((y, i) => {
    const z = wz + i * (s.stagger || .12), top = i === ys.length - 1, bottom = i === 0, zL = z + ch / 2, zT = z - ch / 2, mc = ch * (1 - CF), zc = zL - mc / 2, zTc = zT + ch * CF / 2, zH = zT + ch * CF;
    slab(mb, 0, span, y, zc, mc, C.under, C.top);
    for (let r = -5; r <= 5; r++) if (r) mb.box(r * span * .085, y + .066, zc, .05, .01, mc * .98, shade(C.top, .8)); // rib lines
    const aileron = (xa, xb) => { for (const sx of [-1, 1]) part(sx > 0 ? 'ailL' : 'ailR', [sx * (xa + xb) / 2, y, zH], pm => slab(pm, 0, xb - xa, 0, -ch * CF / 2, ch * CF, surfU, surfT)); };
    const flap = (xa, xb) => { for (const sx of [-1, 1]) part(sx > 0 ? 'flapL' : 'flapR', [sx * (xa + xb) / 2, y, zH], pm => slab(pm, 0, xb - xa, 0, -ch * CF / 2, ch * CF, flapU, flapT)); };
    if (top) { const xi = half * .56; slab(mb, 0, xi * 2, y, zTc, ch * CF, C.under, surfT); aileron(xi, half * .995); }
    else if (bottom) { const x0 = half * .1, x1 = half * .52; slab(mb, 0, x0 * 2, y, zTc, ch * CF, C.under, shade(C.top, 1)); for (const sx of [-1, 1]) slab(mb, sx * (x1 + half * .995) / 2, half * .995 - x1, y, zTc, ch * CF, C.under, surfT); flap(x0, x1); }
    else slab(mb, 0, span * .995, y, zTc, ch * CF, C.under, shade(C.top, 1));
    if (s.mark === 'cross' || s.mark === 'roundel' || s.mark === 'roundel2' || s.mark === 'star') for (const sx of [-1, 1]) { if (top) roundel(mb, s.mark === 'star' ? 'roundel' : s.mark, 'xz', sx * span * .22, y + .06, zc, ch * .3, 1); if (bottom && !big) roundel(mb, s.mark === 'star' ? 'roundel' : s.mark, 'xz', sx * span * .22, y - .04, zc, ch * .3, -1); }
  });
  const bays = big ? 3 : 1;
  for (let i = 0; i + 1 < ys.length; i++) for (const sx of [-1, 1]) for (let b = 0; b < bays; b++) { const x = sx * span * (.12 + (.3 / bays) * b + .08); mb.beam([x, ys[i], wz + i * .12], [x, ys[i + 1], wz + (i + 1) * .12], .07, strut); mb.beam([x * 1.0, ys[i], wz + i * .12 + ch * .35], [x, ys[i + 1], wz + (i + 1) * .12 - ch * .35], .05, strut); }
  const top = ys[ys.length - 1];
  for (const sx of [-1, 1]) mb.beam([sx * fw * .3, fh * .5, wz], [sx * .5, top - .05, wz + ys.length * .1], .07, strut);
  // fuselage cross-section (octagon) at z, used by decals so they follow the body
  const fseg = (z) => { const t = z < L * .12 ? clamp((z + L * .5) / (L * .62), 0, 1) : 0, a = z < L * .12 ? [lerp(.1, fw / 2, t), lerp(.13, fh / 2, t)] : [lerp(fw / 2, fw * .47, clamp((z - L * .12) / (L * .18), 0, 1)), lerp(fh / 2, fh * .47, clamp((z - L * .12) / (L * .18), 0, 1))]; return a; };
  const surfX = (y, z) => { const [rx, ry] = fseg(z), pts = [[0, -ry], [rx * .7071, -ry * .7071], [rx, 0], [rx * .7071, ry * .7071], [0, ry]]; y = clamp(y, -ry, ry); for (let i = 0; i < 4; i++) if (y >= pts[i][1] && y <= pts[i + 1][1]) { const k = (y - pts[i][1]) / ((pts[i + 1][1] - pts[i][1]) || 1); return lerp(pts[i][0], pts[i + 1][0], k); } return rx; };
  const wrapPt = (sx, y, z, layer) => [sx * (surfX(y, z) + .012 + layer * .008), y, z];
  const wrapPoly = (sx, yc, zc, Rfn, col, layer, n = 36, rings = 3) => { for (let j = 0; j < n; j++) { const a0 = j / n * TAU, a1 = (j + 1) / n * TAU; for (let r = 0; r < rings; r++) { const t0 = r / rings, t1 = (r + 1) / rings, R0 = Rfn(a0), R1 = Rfn(a1), P = (a, R, t) => wrapPt(sx, yc + Math.sin(a) * R * t, zc + Math.cos(a) * R * t, layer); mb.quad(P(a0, R0, t0), P(a1, R1, t0), P(a1, R1, t1), P(a0, R0, t1), col, [-sx * 1e3, yc, zc]); } } };
  const wrapRect = (sx, yc, zc, hy, hz, col, layer) => { const n = 4; for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const y0 = yc - hy + 2 * hy * i / n, y1 = yc - hy + 2 * hy * (i + 1) / n, z0 = zc - hz + 2 * hz * k / n, z1 = zc - hz + 2 * hz * (k + 1) / n; mb.quad(wrapPt(sx, y0, z0, layer), wrapPt(sx, y1, z0, layer), wrapPt(sx, y1, z1, layer), wrapPt(sx, y0, z1, layer), col, [-sx * 1e3, yc, zc]); } };
  const starR = (a) => { const k = ((a / TAU * 5) % 1 + 1) % 1, t = Math.abs(k - .5) * 2; return lerp(.45, 1, 1 - t) ; };
  const sideMark = (kind, sx, zc, r) => { const yc = 0;
    if (kind === 'cross') { wrapRect(sx, yc, zc, r, r, hex('#f2f2ee'), 1); wrapRect(sx, yc, zc, r * .22, r * .86, hex('#111'), 2); wrapRect(sx, yc, zc, r * .86, r * .22, hex('#111'), 2); }
    else if (kind === 'star') { wrapPoly(sx, yc, zc, () => r, hex('#2a46a8'), 1); wrapPoly(sx, yc, zc, a => r * .85 * starR(a), hex('#f4f4f0'), 2, 40, 3); }
    else if (kind && kind !== 'none') { const cols = kind === 'roundel2' ? ['#2a46a8', '#ffffff', '#c0202a'] : ['#c0202a', '#ffffff', '#2a46a8']; cols.forEach((c, i) => wrapPoly(sx, yc, zc, () => r * (1 - i * .3), hex(c), i + 1)); } };
  // fuselage stripe (custom paint)
  if (opts.band) { const bz = -L * .22, bw = L * .06, a0 = fseg(bz - bw / 2), a1 = fseg(bz + bw / 2); mb.frust(0, 0, bz - bw / 2, bz + bw / 2, a0[0] * 1.03, a0[1] * 1.03, a1[0] * 1.03, a1[1] * 1.03, 8, hex(opts.band), false); }
  // fuselage + tail
  if (s.engine === 'pusher') {
    mb.frust(0, 0, -L * .12, L * .44, .06, .1, fw * .5, fh * .5, 8, C.body); mb.frust(0, 0, L * .44, L * .5, fw * .5, fh * .5, .05, .05, 8, C.cowl);
    for (const sx of [-1, 1]) { mb.beam([sx * .8, 0, -L * .12], [sx * .8, 0, -L * .5], .09, hex('#6a5a3a')); mb.beam([sx * .15, fh * .15, -L * .12], [sx * .8, 0, -L * .12], .08, hex('#6a5a3a')); }
    const tz = -L * .5; mb.box(0, .1, tz + .175, 1.7, .07, .4, C.body); part('ele', [0, .1, tz - .025], pm => pm.box(0, 0, -.175, 1.7, .07, .35, shade(C.body, .7)));
    mb.box(0, fh * .5 + .1, tz, .06, .8, .7, C.tail);
    for (const sx of [-1, 1]) { mb.box(sx * .8, .3, tz + .125, .06, .6, .35, C.tail); part('rud', [sx * .8, .3, tz - .05], pm => pm.box(0, 0, -.125, .06, .6, .25, shade(C.tail, .68))); }
    mb.frust(0, 0, -L * .09, -L * .04, .35, .35, .3, .3, 10, hex('#555a60'));
  } else {
    mb.frust(0, 0, -L * .5, L * .12, .1, .13, fw / 2, fh / 2, 8, C.body); mb.frust(0, 0, L * .12, L * .3, fw / 2, fh / 2, fw * .47, fh * .47, 8, C.body);
    if (s.engine === 'rotary') { mb.frust(0, 0, L * .3, L * .4, fh * .54, fh * .54, fh * .5, fh * .5, 12, C.cowl); mb.disc(0, 0, L * .4 + .005, fh * .4, 12, shade(C.cowl, .6)); mb.frust(0, 0, L * .4, L * .4 + .22, fh * .2, fh * .2, .02, .02, 10, shade(C.cowl, 1.25)); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; mb.box(Math.cos(a) * fh * .54, Math.sin(a) * fh * .54, L * .35, .06, .06, .06, hex('#222')); } }
    else if (s.engine === 'inline') { mb.frust(0, 0, L * .3, L * .46, fw * .46, fh * .46, fw * .3, fh * .3, 8, C.cowl); mb.frust(0, 0, L * .46, L * .46 + .26, fw * .2, fh * .2, .02, .02, 8, shade(C.cowl, 1.3)); mb.box(0, -fh * .45, L * .22, fw * .7, .28, .5, hex('#444a52')); for (const sx of [-1, 1]) mb.beam([sx * .2, fh * .42, L * .3], [sx * .2, fh * .75, L * .05], .07, hex('#2a2a2a')); }
    else if (s.engine === 'twin') { mb.sphere(0, 0, L * .42, fw * .52, fh * .5, L * .1, 10, C.body); mb.box(0, fh * .5 + .1, L * .3, .6, .4, .8, hex('#444')); mb.box(0, fh * .5 + .1, -L * .38, .6, .4, .8, hex('#444')); }
    const tz = -L * .46, sw = span * .34;
    mb.box(0, .1, tz + .225, sw, .07, .55, C.body); part('ele', [0, .1, tz - .05], pm => { pm.box(0, 0, -.225, sw, .07, .45, shade(C.body, .7)); });
    for (const fx of (big ? [0, span * .07, -span * .07] : [0])) { const fy = fx ? .55 : .5; mb.box(fx, fy, tz + .22, .07, 1.1, .56, C.tail); part('rud', [fx, fy, tz - .06], pm => pm.box(0, 0, -.2, .07, 1.1, .4, shade(C.tail, .68))); }
  }
  // cockpit + pilot + windscreen
  mb.box(0, fh * .48, -.05, .6, .1, 1.0, hex('#2a2622')); mb.sphere(0, fh * .5 + .3, -.15, .2, .2, .2, 8, hex('#e0b090')); mb.sphere(0, fh * .5 + .36, -.15, .22, .16, .22, 8, hex('#6b4a2b')); mb.box(0, fh * .5 + .55, -.15, .02, .02, .02, hex('#222'));
  if (!big) { mb.box(0, fh * .5 + .22, L * .1, .55, .26, .04, hex('#9fb8c4')); for (const sx of [-1, 1]) mb.beam([sx * .15, fh * .52, L * .05], [sx * .15, fh * .52, L * .3], .05, hex('#222')); }
  for (const sx of [-1, 1]) sideMark(s.mark, sx, -L * .3, fh * .3);
  // retractable undercarriage + tail skid
  const gy0 = -fh * .5 - .85, gz = L * .1, pY = -fh * .4, drop = pY - gy0, tyre = hex('#1c1c1a'), hubc = hex('#a8a89c');
  part('gear', [0, pY, gz], pm => { for (const sx of [-1, 1]) {
    pm.beam([sx * .3, 0, .05], [sx * .78, -drop, 0], .08, strut); pm.beam([sx * .3, 0, -.5], [sx * .78, -drop, 0], .05, strut); pm.beam([sx * .3, .05, .5], [sx * .78, -drop, 0], .05, strut);
    pm.push(M.mul(M.trans(sx * .78, -drop, 0), M.rotY(Math.PI / 2))); pm.frust(0, 0, -.11, .11, .36, .36, .36, .36, 12, tyre); pm.frust(0, 0, -.125, .125, .17, .17, .17, .17, 8, hubc); pm.pop(); }
    pm.beam([-.78, -drop, 0], [.78, -drop, 0], .05, strut); }, { drop });
  part('skid', [0, -.2, -L * .45], pm => { pm.beam([0, 0, 0], [0, -.38, -.06], .06, strut); pm.box(0, -.4, -.08, .08, .05, .26, hex('#222')); });
  // twin engine nacelles
  const props = []; let pr = 1.2;
  if (s.engine === 'twin') { for (const sx of [-1, 1]) { mb.frust(sx * span * .2, lowY + .35, -1.4, 1.5, .5, .5, .42, .42, 10, C.cowl); mb.beam([sx * span * .2, lowY + .35, 0], [sx * span * .2, lowY + s.gap, 0], .1, strut); props.push([sx * span * .2, lowY + .35, 1.6]); } pr = 1.7; mb.sphere(0, 0, L * .5, .6, .6, .8, 8, hex('#cfd8dc')); }
  else if (s.engine === 'pusher') { props.push([0, 0, -L * .09 - .1]); pr = 1.15; }
  else { props.push([0, 0, L * .4 + (s.engine === 'inline' ? L * .06 : 0) + .04]); pr = fh * 1.2; }
  const pb = new MB(); pb.box(0, 0, 0, .16, pr * 2, .05, hex('#5a3a1c')); pb.box(0, 0, 0, .2, .2, .12, hex('#333'));
  const pd = new MB(); pd.disc(0, 0, 0, pr, 14, hex('#c8c8c8'));
  MESH[outKey || ('plane_' + key)] = { body: mb.build(gl), parts, prop: pb.build(gl), disc: pd.build(gl), props, pr, muzzle: [[-.28, fh * .5, L * .5 + .9], [.28, fh * .5, L * .5 + .9]] };
}

// ------------------------------------------------------------------ ground / static models
function buildGround(gl) {
  const B = (m) => m.build(gl);
  const dmgCol = (c, st) => st === 0 ? c : st === 1 ? shade(c, .72) : st === 2 ? shade(c, .45) : [.1, .09, .08];
  // tank (A7V-like)
  MESH.tank = [0, 1, 2, 3].map(st => { const m = new MB(), g = dmgCol(hex('#6a7078'), st), k = hex('#2a2a26'), y = st === 3 ? .6 : 1;
    m.push(M.scale(1, y, 1));
    m.box(0, 1.1, 0, 3.0, 1.2, 7.2, g); m.prism(0, 2.2, -.4, 2.8, .9, 5.0, shade(g, .9)); m.box(0, 2.3, 2.4, 2.4, 1.3, 2.0, shade(g, 1.1));
    for (const sx of [-1, 1]) { m.box(sx * 1.75, .7, 0, .55, 1.3, 7.8, k); m.box(sx * 1.55, 1.5, 1.2, .4, .5, 1.0, shade(g, .8)); }
    m.beam([0, 2.4, 3.4], [0, 2.4, st === 3 ? 4.0 : 5.4], .28, hex('#33373c')); if (st === 1) m.box(.6, 3.0, -.4, .6, .3, .6, hex('#222')); m.pop(); return B(m); });
  // AA gun
  MESH.aa = [0, 1, 2, 3].map(st => { const m = new MB(), g = dmgCol(hex('#6a7078'), st);
    if (st === 3) { m.box(0, .3, 0, 2.2, .6, 2, g); m.box(.5, .4, .6, 1.5, .25, .25, g); return B(m); }
    m.frust(0, 0, 0, .5, 1.6, 1.6, 1.6, 1.6, 10, shade(g, .8)); m.push(M.rotX(Math.PI / 2)); m.pop();
    m.box(0, .8, 0, 1.6, .7, 1.6, g); m.box(0, 1.6, .5, 1.5, 1.2, .15, shade(g, 1.1)); m.sphere(1.1, 1.0, -.3, .12, .5, .5, 6, hex('#7a5a35')); m.sphere(-1.1, 1.0, -.3, .12, .5, .5, 6, hex('#7a5a35')); return B(m); });
  { const m = new MB(); m.beam([0, 0, -.4], [0, 0, 3.2], .22, hex('#33373c')); m.box(0, 0, -.4, .5, .5, .8, hex('#44484e')); MESH.aaBarrel = B(m); }
  // factory
  const hall = (st, desert) => { const m = new MB(), wall = dmgCol(hex(desert ? '#d2b27a' : '#9b4a32'), st), roof = dmgCol(hex(desert ? '#c9a96e' : '#5a6068'), st);
    const h = st === 3 ? 1.5 : 9; if (st === 3) { m.box(0, .9, 0, 36, 1.8, 20, wall); for (let i = 0; i < 8; i++) m.box(-14 + i * 4 + rand() * 2, 2.4, -6 + rand() * 12, 2 + rand() * 2, 1.5 + rand() * 2, 2, shade(wall, .8)); return B(m); }
    m.box(0, h / 2, 0, 40, h, 22, wall);
    if (desert) { for (const x of [-10, 10]) m.sphere(x, h, 0, 9, 7, 9, 10, shade(roof, 1.1)); m.box(17, h + 3, -6, 6, 7, 6, shade(wall, 1.1)); }
    else { for (let i = 0; i < 4; i++) m.prism(-15 + i * 10, h + 1.3, 0, 10, 2.6, 22, roof); for (const x of [-16, 16]) { const hh = st === 1 && x < 0 ? 12 : 24; m.push(M.rotX(-Math.PI / 2)); m.frust(x, -8, 0, hh, 1.6, 1.6, 1.1, 1.1, 8, shade(wall, .85)); m.pop(); } }
    if (st >= 1) { m.box(-4, h + .3, 2, 9, .3, 8, [.08, .07, .06]); }
    for (let i = 0; i < 6; i++) m.box(-16 + i * 6.4, 5, 11.05, 2.4, 2.4, .1, hex('#2a2622')); m.box(0, 2.2, 11.05, 5, 4.4, .1, hex('#2a2622')); return B(m); };
  MESH.factory = [0, 1, 2, 3].map(st => hall(st, false)); MESH.depot = [0, 1, 2, 3].map(st => hall(st, true));
  // houses and huts, ruins
  { const m = new MB(); m.box(0, 2.2, 0, 8, 4.4, 6, hex('#d8cdb0')); m.prism(0, 5.2, 0, 8.6, 2.6, 6.4, hex('#9b4a32')); m.box(2.5, 7, 1, 1, 2.4, 1, hex('#7a3626')); MESH.house = B(m); }
  { const m = new MB(); m.box(0, 1.6, 0, 5, 3.2, 5, hex('#d2b27a')); m.sphere(0, 3.2, 0, 2.8, 1.6, 2.8, 8, hex('#d9bd86')); MESH.hut = B(m); }
  { const m = new MB(); m.box(-2, 1.8, 0, .6, 3.6, 5, hex('#6e6250')); m.box(2, 1.2, 1, .6, 2.4, 3, hex('#6e6250')); m.box(0, .3, -3, 5, .6, .6, hex('#6e6250')); m.box(0, .3, 0, 4.6, .4, 5.2, hex('#4a4034')); MESH.ruin = B(m); }
  { const m = new MB(); m.box(0, 3, 0, 14, 6, 24, hex('#7d8c82')); m.prism(0, 7, 0, 15, 4, 24, hex('#5a6a60')); MESH.hangar = B(m); }
  { const m = new MB(); m.prism(0, 1.8, 0, 5, 3.6, 6, hex('#b8ae8a')); MESH.tent = B(m); }
  { const m = new MB(); m.box(0, 1.1, 1.2, 2.2, 1.4, 1.6, hex('#5a6a4a')); m.box(0, .9, -1.2, 2.3, 1.2, 3, hex('#7a7058')); for (const sx of [-1, 1]) for (const z of [1.5, -2]) m.sphere(sx * 1.2, .4, z, .15, .45, .45, 6, hex('#222')); MESH.truck = [B(m), (() => { const d = new MB(); d.box(0, .5, 0, 2.3, .8, 5, [.1, .09, .08]); return B(d); })()]; }
  { const m = new MB(); m.sphere(0, 0, 0, 3.4, 3.4, 6.5, 12, hex('#d8d2b8')); for (const sx of [-1, 1]) m.box(sx * 1.2, 2.6, -5, 1.5, 3, .2, hex('#8a8068')); MESH.balloon = B(m); }
  { const m = new MB(), n = 20; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; m.beam([Math.cos(a) * 22, Math.sin(a) * 22, 0], [Math.cos(b) * 22, Math.sin(b) * 22, 0], 1.4, hex('#ffd34a')); } MESH.ring = B(m); }
  { const m = new MB(); m.box(0, 70, 0, 2.2, 140, 2.2, [.35, 1, .5]); MESH.beacon = B(m); }
  { const m = new MB(); m.sphere(0, 0, 0, .22, .22, .7, 6, hex('#2d2f2a')); m.box(0, 0, -.6, .5, .05, .25, hex('#2d2f2a')); m.box(0, 0, -.6, .05, .5, .25, hex('#2d2f2a')); MESH.bomb = B(m); }
  { const m = new MB(); m.frust(0, 0, -.8, .8, .12, .12, .12, .12, 6, hex('#b8b8b0')); m.frust(0, 0, .8, 1.1, .12, .12, 0, 0, 6, hex('#c0202a')); MESH.rocket = B(m); }
  { const m = new MB(); m.box(0, .6, 0, .2, 1.2, .2, hex('#ddd')); MESH.post = B(m); }
  { const m = new MB(), sk = hex('#e0b090'), lt = hex('#8a6a3c'); m.box(-.14, .4, 0, .22, .8, .26, hex('#8f8460')); m.box(.14, .4, 0, .22, .8, .26, hex('#8f8460')); m.box(-.14, .08, .06, .24, .16, .36, hex('#3c2a1a')); m.box(.14, .08, .06, .24, .16, .36, hex('#3c2a1a'));
    m.box(0, 1.15, 0, .6, .8, .34, lt); m.box(0, 1.62, 0, .64, .14, .36, hex('#d9d0b8')); m.sphere(0, 1.88, 0, .2, .22, .2, 8, sk); m.sphere(0, 1.96, -.01, .22, .16, .22, 8, hex('#6b4a2b')); m.box(0, 1.98, .15, .3, .08, .05, hex('#222')); MESH.pilot = B(m); }
  { const m = new MB(); m.beam([0, 0, 0], [0, -.7, 0], .17, hex('#8a6a3c')); m.sphere(0, -.78, 0, .1, .1, .1, 6, hex('#e0b090')); MESH.pilotArm = B(m); }
}
function buildAirfield(gl, terrain, af) { // runway + markings as a flat mesh lying on terrain flat
  const m = new MB(), h = af.h + .12, c = Math.cos(af.hdg), s = Math.sin(af.hdg), L = 340, Wd = 22;
  const P = (a, b) => [af.x + s * a + c * b, h, af.z + c * a - s * b];
  m.quad(P(-L / 2, -Wd / 2), P(-L / 2, Wd / 2), P(L / 2, Wd / 2), P(L / 2, -Wd / 2), hex('#5d5d58'));
  for (let i = -7; i <= 7; i++) { const a = i * 20; m.quad(P(a - 4, -.5), P(a - 4, .5), P(a + 4, .5), P(a + 4, -.5), hex('#e8e8e0')); }
  const hy = (a, b, mesh) => { const p = P(a, b); return { mesh, x: p[0], z: p[2], y: af.h }; };
  return { strip: m.build(gl), props: [hy(-60, 60, MESH.hangar), hy(0, 70, MESH.tent), hy(40, 72, MESH.tent), hy(-100, 75, MESH.tent)] };
}

// ------------------------------------------------------------------ sky dome
function buildSky(gl, map) {
  const d = MAPS[map], m = new MB(), seg = 16, rings = 6;
  const P = (a, e) => [Math.cos(a) * Math.cos(e) * 3000, Math.sin(e) * 3000, Math.sin(a) * Math.cos(e) * 3000], col = e => { const k = Math.pow(clamp(e / 1.2, 0, 1), .7); return [lerp(d.sky1[0], d.sky0[0], k), lerp(d.sky1[1], d.sky0[1], k), lerp(d.sky1[2], d.sky0[2], k)]; };
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, e0 = -.35 + j / rings * 1.9, e1 = -.35 + (j + 1) / rings * 1.9, c0 = col(Math.max(0, e0)), c1 = col(Math.max(0, e1));
    const push = (p, c) => m.d.push(p[0], p[1], p[2], 0, 1, 0, c[0], c[1], c[2]);
    push(P(a0, e0), c0); push(P(a1, e0), c0); push(P(a1, e1), c1); push(P(a0, e0), c0); push(P(a1, e1), c1); push(P(a0, e1), c1);
  }
  return m.build(gl);
}

// ------------------------------------------------------------------ generated fallback sprite sheets (same ids as the kit projects)
function cellsAtlas(name, fw, fh, cols, anchor, rows) {
  const atlas = { name, image: '', frame: { w: fw, h: fh }, anchor, frames: {}, animations: {}, generated: true };
  const canvas = document.createElement('canvas'); canvas.width = fw * cols; canvas.height = fh * rows.length; const g = canvas.getContext('2d');
  rows.forEach((row, ri) => row.forEach((fr, ci) => { atlas.frames[fr.id] = { x: ci * fw, y: ri * fh, w: fw, h: fh, row: ri, col: ci }; g.save(); g.translate(ci * fw, ri * fh); g.beginPath(); g.rect(0, 0, fw, fh); g.clip(); fr.paint(g, fw, fh); g.restore(); }));
  const groups = {}; rows.forEach(row => row.forEach(fr => { const m = fr.id.match(/^(.*)_\d+$/); if (m) (groups[m[1]] = groups[m[1]] || []).push(fr.id); }));
  for (const k in groups) atlas.animations[k] = { frames: groups[k], fps: 12 };
  return { atlas, canvas };
}
function blob(g, x, y, r, c0, c1) { const gr = g.createRadialGradient(x, y, r * .1, x, y, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function fallbackFx() {
  const seq = (pre, n, fn) => Array.from({ length: n }, (_, i) => ({ id: pre + '_' + (i + 1), paint: (g, w, h) => { srand(hashStr(pre) + i * 17); fn(g, w, h, i / (n - 1 || 1), i); } }));
  const puff = (g, x, y, r, c0, c1, a = 1) => { const gr = g.createRadialGradient(x - r * .25, y - r * .3, r * .08, x, y, r); gr.addColorStop(0, c0.replace('A', a)); gr.addColorStop(.7, c0.replace('A', a * .75)); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const smokeBall = (g, cx, cy, R, p, tone, a) => { for (let k = 0; k < 14; k++) { const an = rand() * TAU, d = Math.sqrt(rand()) * R * .55, r = R * (.28 + rand() * .22), sh = tone * (.78 + .3 * (1 - (cy + Math.sin(an) * d) / 128)); puff(g, cx + Math.cos(an) * d, cy + Math.sin(an) * d * .85, r, `rgba(${sh | 0},${sh | 0},${(sh * 1.04) | 0},A)`, `rgba(${(tone * .6) | 0},${(tone * .6) | 0},${(tone * .6) | 0},0)`, a); } };
  const boom = (R) => (g, w, h, p) => {
    const grow = Math.min(1, .3 + p * 1.1), r = R * grow;
    if (p > .35) smokeBall(g, 64, 62 - p * 14, r * (.7 + p * .35), p, 70 + p * 50, Math.max(0, 1 - Math.max(0, p - .55) * 1.9));
    if (p < .75) { const f = 1 - p / .75; for (let k = 0; k < 11; k++) { const an = rand() * TAU, d = Math.sqrt(rand()) * r * .55; puff(g, 64 + Math.cos(an) * d, 66 + Math.sin(an) * d * .8, r * (.26 + rand() * .2) * (.6 + f * .6), k % 3 ? 'rgba(255,150,30,A)' : 'rgba(255,90,20,A)', 'rgba(150,40,10,0)', .95 * f + .1); } puff(g, 64, 66, r * .42 * (.5 + f), 'rgba(255,248,190,A)', 'rgba(255,190,60,0)', .95 * f); }
  };
  const rows = [
    seq('big_explosion', 8, boom(60)), seq('small_burst', 8, boom(34)),
    [...seq('smoke', 4, (g, w, h, p) => smokeBall(g, 64, 70 - p * 8, 34 + p * 22, p, 92 + p * 40, .95 - p * .55)), ...seq('fire', 4, (g, w, h, p, i) => { puff(g, 64, 84, 26, 'rgba(255,120,20,A)', 'rgba(200,40,10,0)', .8); for (let k = 0; k < 5; k++) { const x = 64 + (rand() - .5) * 26, y = 84 - k * 11 - rand() * 6, r = 15 - k * 2 + rand() * 4; puff(g, x, y, r, k < 2 ? 'rgba(255,170,40,A)' : 'rgba(255,110,20,A)', 'rgba(220,60,10,0)', .9 - k * .1); } puff(g, 64, 90, 11, 'rgba(255,250,190,A)', 'rgba(255,200,80,0)', .95); })],
    [...seq('spark', 4, (g, w, h, p) => { g.lineCap = 'round'; for (let k = 0; k < 14; k++) { const a = rand() * TAU, r0 = 6 + p * 22, r1 = r0 + 6 + rand() * 12; g.strokeStyle = `rgba(255,${200 + (rand() * 50 | 0)},90,${1 - p * .7})`; g.lineWidth = 2 - p; g.beginPath(); g.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0); g.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1); g.stroke(); } }), ...seq('flash', 4, (g, w, h, p) => { puff(g, 64, 64, 40 - p * 14, 'rgba(255,245,190,A)', 'rgba(255,150,30,0)', 1 - p * .5); g.fillStyle = `rgba(255,255,230,${1 - p * .6})`; g.beginPath(); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, r = (k % 2 ? 10 : 30) * (1 - p * .3); g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill(); })],
  ];
  return cellsAtlas('ace_fx', 128, 128, 8, { x: 64, y: 64 }, rows);
}
function fallbackClouds() {
  const f = (id) => ({ id, paint: (g, w, h) => { srand(hashStr(id) + 5); const n = 14 + (rand() * 8 | 0), cx = w / 2;
    const pts = []; for (let k = 0; k < n; k++) { const t = rand(), x = 30 + t * (w - 60), bump = Math.sin(t * Math.PI), y = h * .62 - bump * h * .22 * rand() - rand() * 8, r = 16 + bump * 22 * (.5 + rand() * .7) + rand() * 6; pts.push([x, y, r]); }
    pts.sort((a, b) => a[1] - b[1] * 0 + (b[2] - a[2]) * 0);
    for (const [x, y, r] of pts) { const gr = g.createRadialGradient(x - r * .15, y - r * .35, r * .1, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.98)'); gr.addColorStop(.55, 'rgba(240,244,250,.9)'); gr.addColorStop(.85, 'rgba(196,208,224,.55)'); gr.addColorStop(1, 'rgba(180,196,216,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    const base = g.createLinearGradient(0, h * .55, 0, h * .8); base.addColorStop(0, 'rgba(150,165,190,0)'); base.addColorStop(1, 'rgba(120,138,168,.35)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = base; g.fillRect(0, h * .5, w, h * .4); g.globalCompositeOperation = 'source-over'; } });
  return cellsAtlas('ace_cloud', 256, 128, 8, { x: 128, y: 64 }, [[1, 2, 3, 4, 5, 6, 7, 8].map(i => f('cloud_' + i))]);
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function shadeCss(c, k) { const v = hex(c); return `rgb(${Math.min(255, v[0] * 255 * k) | 0},${Math.min(255, v[1] * 255 * k) | 0},${Math.min(255, v[2] * 255 * k) | 0})`; }
