'use strict';
/* scenery2.js - extra free-flight maps: ocean islands, alps, forest, metropolis (plan, instances, ground painting, sea, boats) */
const NEWMAPS = ['ocean', 'mountains', 'forest', 'metropolis'];
const planNew = (T) => ({ villages: [], roads: [], fields: [], bridges: [], roadPts: [], map: T.map, forests: [], trenches: [] });

// ------------------------------------------------------------------ builders
function bPine(mb, i) {
  const s = i.s, h = (12 + rand() * 9) * s, col = hex(['#2f5a3a', '#2a5034', '#38683f', '#335f3a'][i.v % 4]);
  upr(mb, () => { mb.frust(0, 0, -.6, h * .3, .45 * s, .45 * s, .3 * s, .3 * s, 5, hex('#4f3a24'), false); for (let k = 0; k < 3; k++) { const y0 = h * (.16 + .24 * k), r = (3.9 - k * 1.05) * s; mb.frust(0, 0, y0, y0 + h * .4, r, r, 0, 0, 6, shade(col, 1 + k * .07)); } });
}
function bBoulder(mb, i) { const s = i.s, c = hex(['#8a8780', '#7c7a74', '#9a968c'][i.v % 3]); mb.push(M.rotY(i.rot)); mb.sphere(0, .9 * s, 0, 2.4 * s, 1.6 * s, 2 * s, 6, c); mb.sphere(1.8 * s, .6 * s, .8 * s, 1.4 * s, 1.1 * s, 1.2 * s, 5, shade(c, .9)); mb.pop(); }
function bBldg(mb, i) {
  const w = i.w, d = i.d, h = i.h, wc = i.wall, glass = i.win; mb.box(0, (h - 6) / 2, 0, w, h + 6, d, wc); mb.box(0, h + .35, 0, w * .94, .7, d * .94, shade(wc, .78));
  const fl = h > 40 ? 6 : 4.5; if (h > 10) for (let y = 3.2; y < h - 2; y += fl) mb.box(0, y, 0, w + .3, fl * .46, d + .3, glass);
  if (h > 25) { mb.box(w * .15, h + 1.6, d * .1, w * .3, 1.8, d * .3, shade(wc, .7)); if (i.spire) { mb.beam([0, h + .7, 0], [0, h + .7 + i.spire, 0], .45, hex('#b8b8b8')); } }
  else if (rand() < .6) mb.box(-w * .2, h + 1.1, 0, w * .25, 1.2, d * .25, shade(wc, .72));
}
function bShack(mb, i) { mb.box(0, 1.4, 0, 6, 2.8, 8, hex('#a8825a')); mb.prism(0, 3.6, 0, 7, 2, 9, hex('#5a4a3a')); mb.box(0, 1, 4.04, 1.2, 2, .1, hex('#3a2a1c')); }
Object.assign(BUILD, { pine: bPine, boulder: bBoulder, bldg: bBldg, shack: bShack });

function buildBoats(gl) {
  const B = m => m.build(gl);
  { const m = new MB(), hull = hex('#5e6870'), top = hex('#8c949a'), red = hex('#8a2e24'); // gunboat / small warship
    m.frust(0, .5, -17, 10, 3.0, 1.5, 3.6, 1.8, 8, hull); m.frust(0, .5, 10, 19, 3.6, 1.8, .2, .4, 8, hull); m.frust(0, -.1, -17, 10, 3.0, .7, 3.4, .7, 8, red, false);
    m.box(0, 2.7, -2, 5.2, .35, 22, hex('#9a8b6a')); m.box(0, 4.2, -6, 4, 2.8, 8, top); m.box(0, 6.3, -6.5, 3, 1.6, 4, shade(top, .9)); upr(m, () => { m.frust(0, 0, 5, 11, 1, 1, .8, .8, 8, hex('#2a2a2a')); });
    upr(m, () => { m.frust(-.0, 5.5, 1, 8.5, .8, .8, .6, .6, 8, hex('#2a2a2a')); }); m.sphere(0, 3.6, 10, 1.3, .8, 1.3, 6, shade(hull, .85)); m.beam([0, 3.6, 10], [0, 3.9, 15], .25, hex('#222')); m.beam([0, 6, -6], [0, 12, -6], .18, hex('#333')); MESH.ship = B(m); }
  { const m = new MB(), hull = hex('#f0ece0'); m.frust(0, .2, -3.6, 1.8, 1.2, .7, 1.4, .8, 8, hull); m.frust(0, .2, 1.8, 4.4, 1.4, .8, .1, .2, 8, hull); m.box(0, .95, -.5, 2, .12, 6.4, hex('#a8825a'));
    m.beam([0, .9, .6], [0, 8.4, .6], .13, hex('#6a5a44')); m.tri([0, 8.2, .5], [0, 1.4, .5], [0, 1.4, -3.4], hex('#fdfcf6'), [3, 4, 0]); m.tri([0, 8.2, .5], [0, 1.4, -3.4], [0, 1.4, .5], hex('#fdfcf6'), [-3, 4, 0]); m.tri([0, 7.4, .8], [0, 1.4, 3.8], [0, 1.4, .8], hex('#e6e2d0'), [3, 4, 0]); m.tri([0, 7.4, .8], [0, 1.4, .8], [0, 1.4, 3.8], hex('#e6e2d0'), [-3, 4, 0]); MESH.sail = B(m); }
  { const m = new MB(), hull = hex('#3a3f46'), col = ['#b8452e', '#2e5ea8', '#d8b03a', '#3a8a4a', '#9a9a9a'];
    m.frust(0, .5, -40, 32, 7, 3.4, 8, 3.8, 8, hull); m.frust(0, .5, 32, 46, 8, 3.8, .3, .8, 8, hull); m.frust(0, -.3, -40, 32, 7, 1.1, 8, 1.1, 8, hex('#7a2a22'), false); m.box(0, 4, 0, 14, .4, 70, hex('#6a6a64'));
    m.box(0, 8, -33, 11, 8, 9, hex('#e8e6e0')); m.box(0, 13, -33, 12, 1.4, 10, hex('#d8d6d0')); upr(m, () => { m.frust(0, -33 + 3, 13.5, 20, 1.2, 1.2, 1, 1, 8, hex('#3a3a3a')); });
    for (let k = 0; k < 8; k++) for (let r = 0; r < 2; r++) m.box((r ? 1 : -1) * 3.3, 6, -14 + k * 6, 5.4, 4.2, 5.6, hex(col[(k * 3 + r * 2) % 5])); MESH.freighter = B(m); }
  { const m = new MB(); m.tri([0, 0, 2], [-1.5, 0, -28], [1.5, 0, -28], [1, 1, 1], [0, -5, 0]); m.tri([0, 0, 2], [1.5, 0, -28], [-1.5, 0, -28], [1, 1, 1], [0, 5, 0]); MESH.wake = B(m); }
}
function buildSea(gl, T) {
  const m = new MB(), N = 48, step = WS * 2 / N, y = T.sea - .15, c0 = [.1, .4, .56], c1 = [.2, .56, .68], P = (i, j) => [-WS + i * step, y, -WS + j * step];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const n = fbm(i * .35 + 3, j * .35, 3), c = [lerp(c0[0], c1[0], n), lerp(c0[1], c1[1], n), lerp(c0[2], c1[2], n)]; m.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), c, [-WS + i * step, -1e4, -WS + j * step]); }
  return m.build(gl);
}

// ------------------------------------------------------------------ instances
function genNew(T, P) {
  srand(T.seed * 7001 + 3); const out = [], map = T.map;
  const add = (o) => { o.y = T.height(o.x, o.z); out.push(o); return o; };
  const land = (x, z, min = 1.5) => Math.abs(x) < WS - 60 && Math.abs(z) < WS - 60 && T.analytic(x, z) > T.sea + min && !T.onFlat(x, z);
  const nrm = (x, z) => T.normal(x, z)[1];
  const houseCols = ['#e3d9bd', '#d8c9a3', '#cdbf9f', '#e8e2d0', '#c9b79a'], roofCols = ['#a8472f', '#9b3f2a', '#5d646b', '#6a4a3a', '#b25a3a'];
  const house = (x, z, rot, chalet) => { if (!land(x, z, 2) || nrm(x, z) < .93) return; add({ k: 'house', x, z, rot, w: 5.5 + rand() * 3, d: 8 + rand() * 5, h: 3 + rand() * 1.4, wall: hex(chalet ? pick(['#9a7448', '#8a6a42', '#b08a58']) : pick(houseCols)), roofc: hex(chalet ? pick(['#5a3a28', '#6a4a3a']) : pick(roofCols)), win: rand() }); };
  const villageAt = (x, z, n) => { const ang = rand() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang); for (let k = 0; k < n; k++) { const al = (rand() * 2 - 1) * 55, lt = (rand() < .5 ? -1 : 1) * (12 + rand() * 20); house(x + ca * al - sa * lt, z + sa * al + ca * lt, Math.atan2(ca, sa) + (rand() - .5) * .15, map !== 'ocean'); } P.villages.push({ x, z, r: 70, ang }); };
  const scatter = (tries, test, fn) => { for (let t = 0; t < tries; t++) { const x = (rand() * 2 - 1) * WS * .96, z = (rand() * 2 - 1) * WS * .96; if (test(x, z)) fn(x, z); } };
  if (map === 'ocean') {
    for (let i = 0; i < 9; i++) { const o = T.islands[i < 3 ? 0 : 1 + ((rand() * 17) | 0)]; for (let t = 0; t < 40; t++) { const a = rand() * TAU, d = rand() * o.r * .8, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d; if (land(x, z, 4) && nrm(x, z) > .95 && T.analytic(x, z) < 30 && !P.villages.some(v => Math.hypot(v.x - x, v.z - z) < 260)) { villageAt(x, z, 8 + ((rand() * 8) | 0)); break; } } }
    scatter(9000, (x, z) => { const h = T.analytic(x, z); return h > 1 && h < 7 && !T.onFlat(x, z); }, (x, z) => { if (rand() < .55) add({ k: 'palm', x, z, s: .85 + rand() * .55, rot: rand() * TAU, v: (rand() * 4) | 0 }); });
    scatter(6000, (x, z) => { const h = T.analytic(x, z); return h >= 7 && h < 60 && nrm(x, z) > .8 && !T.onFlat(x, z) && !P.villages.some(v => Math.hypot(v.x - x, v.z - z) < 40); }, (x, z) => { if (rand() < .45) add({ k: rand() < .3 ? 'bush' : 'tree', x, z, s: .8 + rand() * .6, rot: rand() * TAU, v: (rand() * 5) | 0 }); else if (rand() < .3) add({ k: 'palm', x, z, s: .9 + rand() * .5, rot: rand() * TAU, v: (rand() * 4) | 0 }); });
    scatter(2500, (x, z) => { const h = T.analytic(x, z); return h > .5 && (h < 3 || nrm(x, z) < .8) && !T.onFlat(x, z); }, (x, z) => { if (rand() < .3) add({ k: 'boulder', x, z, s: .6 + rand() * 1.2, rot: rand() * TAU, v: (rand() * 3) | 0 }); });
  } else if (map === 'mountains') {
    for (let i = 0; i < 5; i++) scatter(500, (x, z) => land(x, z, 6) && T.analytic(x, z) < 120 && nrm(x, z) > .965 && !P.villages.some(v => Math.hypot(v.x - x, v.z - z) < 500), (x, z) => { if (!P.villages.some(v => Math.hypot(v.x - x, v.z - z) < 500)) villageAt(x, z, 9 + ((rand() * 6) | 0)); });
    scatter(26000, (x, z) => { const h = T.analytic(x, z); return h > T.sea + 1.5 && h < 245 && nrm(x, z) > .78 && !T.onFlat(x, z); }, (x, z) => { const h = T.analytic(x, z), p = h < 160 ? .5 : lerp(.5, .06, (h - 160) / 85); if (rand() < p && !P.villages.some(v => Math.hypot(v.x - x, v.z - z) < 55)) add({ k: 'pine', x, z, s: .8 + rand() * .7, rot: rand() * TAU, v: (rand() * 4) | 0 }); });
    scatter(6000, (x, z) => { const h = T.analytic(x, z); return h > 90 && nrm(x, z) < .8 && !T.onFlat(x, z); }, (x, z) => { if (rand() < .1) add({ k: 'boulder', x, z, s: 1 + rand() * 2.4, rot: rand() * TAU, v: (rand() * 3) | 0 }); });
  } else if (map === 'forest') {
    for (let i = 0; i < 4; i++) scatter(400, (x, z) => land(x, z, 6) && nrm(x, z) > .97 && !P.villages.some(v => Math.hypot(v.x - x, v.z - z) < 700), (x, z) => { if (!P.villages.some(v => Math.hypot(v.x - x, v.z - z) < 700)) villageAt(x, z, 8 + ((rand() * 6) | 0)); });
    scatter(36000, (x, z) => land(x, z, 1.2) && nrm(x, z) > .8 && fbm(x * .004 + 50, z * .004, 2) < .68 && !P.villages.some(v => Math.hypot(v.x - x, v.z - z) < 75), (x, z) => { if (rand() < .62) add({ k: rand() < .72 ? 'pine' : 'tree', x, z, s: .8 + rand() * .7, rot: rand() * TAU, v: (rand() * 5) | 0 }); });
    scatter(2500, (x, z) => land(x, z, 1) && nrm(x, z) < .85, (x, z) => { if (rand() < .3) add({ k: 'boulder', x, z, s: .8 + rand() * 1.6, rot: rand() * TAU, v: (rand() * 3) | 0 }); });
  } else { // metropolis
    const pitch = 150, cx = 350, cz = 450, blocks = []; P.city = { pitch, cx, cz, blocks };
    const wallCols = ['#b8b4aa', '#a8a49a', '#c9c3b4', '#9aa0a6', '#d6cfc0', '#8f8a82', '#b09a86', '#7f8a96'], glassCols = ['#33414f', '#2d3b46', '#3a4a5a', '#2a343c'];
    for (let bz = -WS + pitch / 2; bz < WS; bz += pitch) for (let bx = -WS + pitch / 2; bx < WS; bx += pitch) {
      const dd = Math.hypot(bx - cx, bz - cz), core = Math.exp(-Math.pow(dd / 1150, 2)); if (dd > 2750 || !land(bx, bz, 2.5) || !land(bx + 60, bz + 60, 2) || !land(bx - 60, bz - 60, 2) || T.flats.some(f => Math.hypot(f.x - bx, f.z - bz) < f.r + 130)) continue;
      const park = rand() < .09 && dd > 250, blk = { x: bx, z: bz, park, core }; blocks.push(blk); if (park) { for (let k = 0; k < 14; k++) add({ k: rand() < .6 ? 'tree' : 'bush', x: bx + (rand() - .5) * 110, z: bz + (rand() - .5) * 110, s: .8 + rand() * .5, rot: rand() * TAU, v: (rand() * 5) | 0 }); continue; }
      const nb = core > .5 ? 1 + ((rand() * 2) | 0) : core > .15 ? 2 + ((rand() * 2) | 0) : 2 + ((rand() * 3) | 0), lots = [[-1, -1], [1, -1], [-1, 1], [1, 1]].sort(() => rand() - .5).slice(0, Math.min(4, nb + 1));
      for (const [lx, lz] of lots) { const w = 38 + rand() * 24, d = 38 + rand() * 24, x = bx + lx * (pitch / 4 - 3) + (rand() - .5) * 4, z = bz + lz * (pitch / 4 - 3) + (rand() - .5) * 4; let h = 8 + rand() * 14 + core * rand() * 150; if (core > .45 && rand() < .12) h += 70 + rand() * 60; if (core < .2) h = 7 + rand() * 14;
        const wc = hex(pick(wallCols)); add({ k: 'bldg', x, z, w: core < .2 ? w * .75 : w, d: core < .2 ? d * .75 : d, h, wall: shade(wc, .85 + rand() * .3), win: hex(pick(glassCols)), spire: h > 100 && rand() < .5 ? 10 + rand() * 20 : 0, rot: 0 }); }
    }
    T.bldgGrid = new Map(); for (const b of out) if (b.k === 'bldg') { const key = ((b.x / 80) | 0) + ',' + ((b.z / 80) | 0); (T.bldgGrid.get(key) || T.bldgGrid.set(key, []).get(key)).push(b); }
    scatter(1500, (x, z) => land(x, z, 1.2) && Math.hypot(x - cx, z - cz) > 2500 && !T.onFlat(x, z), (x, z) => { add({ k: rand() < .7 ? 'tree' : 'bush', x, z, s: .8 + rand() * .6, rot: rand() * TAU, v: (rand() * 5) | 0 }); });
  }
  return out;
}
function hitBuilding(T, pos) { if (!T.bldgGrid) return null; const cx = (pos[0] / 80) | 0, cz = (pos[2] / 80) | 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = T.bldgGrid.get((cx + i) + ',' + (cz + j)); if (l) for (const b of l) if (Math.abs(pos[0] - b.x) < b.w / 2 + 1.5 && Math.abs(pos[2] - b.z) < b.d / 2 + 1.5 && pos[1] < b.y + b.h + 2) return b; } return null; }

// ------------------------------------------------------------------ ground painting
function pixelPaint(g, R, fn) { const im = g.createImageData(R, R); for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const x = -WS + (i + .5) / R * 2 * WS, z = -WS + (j + .5) / R * 2 * WS, c = fn(x, z), k = (j * R + i) * 4; im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255; }
  const t = document.createElement('canvas'); t.width = t.height = R; t.getContext('2d').putImageData(im, 0, 0); return t; }
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function paintNew(T, P, inst, g, cv) {
  const map = T.map, S = SCALE, X = x => (x + WS) * S, Z = z => (z + WS) * S, sea = T.sea, s = T.seed * 1.9; srand(T.seed * 977 + 5); const R = 768;
  const poly = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w * S; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.stroke(); };
  const slopeAt = (x, z, h) => Math.hypot(T.analytic(x + 30, z) - h, T.analytic(x, z + 30) - h) / 30;
  let base;
  if (map === 'ocean') base = pixelPaint(g, R, (x, z) => { const h = T.analytic(x, z), sl = slopeAt(x, z, h), n = fbm(x * .01, z * .01, 3), n2 = vnoise(x * .12, z * .12);
    if (h < 0) { let c = mixc([62, 172, 178], [10, 58, 102], Math.pow(clamp(-h / 14, 0, 1), .7)); if (h > -1.4) c = mixc(c, [236, 246, 240], clamp((h + 1.4) / 1.4, 0, 1) * .85); return c; }
    if (h < 3.2) return mixc([230, 212, 158], [214, 196, 142], n2).map(v => v * (.95 + n2 * .08)); if (h < 5.5) return mixc([226, 208, 154], [100, 142, 66], (h - 3.2) / 2.3);
    let c = mixc([98, 142, 66], [66, 112, 52], clamp(n * 1.4 - .1, 0, 1)); if (h > 38) c = mixc(c, [58, 98, 50], clamp((h - 38) / 30, 0, 1)); const rock = clamp((sl - .38) * 5, 0, 1); c = mixc(c, [128, 120, 106], Math.max(rock, clamp((h - 74) / 16, 0, 1))); return c.map(v => v * (.92 + n2 * .14)); });
  else if (map === 'mountains') base = pixelPaint(g, R, (x, z) => { const h = T.analytic(x, z), sl = slopeAt(x, z, h), n = fbm(x * .008 + s, z * .008, 3), n2 = vnoise(x * .1, z * .1);
    if (h < sea) return mixc([60, 130, 138], [24, 78, 102], clamp((sea - h) / 14, 0, 1)); if (h < sea + 2) return [168, 160, 126];
    let c = mixc([98, 134, 68], [78, 114, 58], n); if (h > 85) c = mixc(c, mixc([46, 80, 48], [58, 92, 54], n), clamp((h - 85) / 50, 0, 1)); if (h > 215) c = mixc(c, [118, 138, 84], clamp((h - 215) / 40, 0, 1)); const rock = clamp((sl - .5) * 4, 0, 1), alt = clamp((h - 255) / 30, 0, 1); c = mixc(c, mixc([128, 122, 112], [100, 96, 90], n2), Math.max(rock, alt));
    const snowH = 300 + n * 55; if (h > snowH && sl < 1.1) c = mixc(c, [248, 250, 252], clamp((h - snowH) / 25, 0, 1) * (sl < .75 ? 1 : .55)); return c.map(v => v * (.93 + n2 * .12)); });
  else if (map === 'forest') base = pixelPaint(g, R, (x, z) => { const h = T.analytic(x, z), sl = slopeAt(x, z, h), n = fbm(x * .01 + s, z * .01, 3), n2 = vnoise(x * .1, z * .1), meadow = fbm(x * .004 + 50, z * .004, 2);
    if (h < sea) return mixc([54, 118, 120], [26, 74, 90], clamp((sea - h) / 8, 0, 1)); if (h < sea + 1.6) return [160, 152, 112];
    let c = mixc([48, 86, 40], [70, 108, 48], n); if (meadow > .68) c = mixc(c, [128, 152, 76], clamp((meadow - .68) * 8, 0, 1)); c = mixc(c, [122, 114, 100], clamp((sl - .55) * 4, 0, 1)); return c.map(v => v * (.92 + n2 * .14)); });
  else base = pixelPaint(g, R, (x, z) => { const h = T.analytic(x, z), n2 = vnoise(x * .1, z * .1), n = fbm(x * .006 + s, z * .006, 2);
    if (h < 0) { let c = mixc([70, 150, 160], [14, 62, 96], clamp(-h / 14, 0, 1)); if (h > -1.4) c = mixc(c, [225, 235, 232], clamp((h + 1.4) / 1.4, 0, 1) * .8); return c; } if (h < 3.6) return [204, 190, 150];
    return mixc([112, 120, 84], [130, 134, 98], n).map(v => v * (.94 + n2 * .1)); });
  g.imageSmoothingEnabled = true; g.drawImage(base, 0, 0, TEXS, TEXS);
  if (map === 'forest') { const cols = ['rgba(26,58,28,.5)', 'rgba(36,74,34,.45)', 'rgba(18,44,24,.5)', 'rgba(58,100,44,.35)']; for (const i of inst) if (i.k === 'pine' || i.k === 'tree') { g.fillStyle = cols[i.v % 4]; g.beginPath(); g.arc(X(i.x), Z(i.z), (3 + i.s * 2.2) * S, 0, TAU); g.fill(); } }
  if (map === 'mountains') for (const i of inst) if (i.k === 'pine') { g.fillStyle = 'rgba(24,52,30,.32)'; g.beginPath(); g.arc(X(i.x), Z(i.z), 4 * i.s * S, 0, TAU); g.fill(); }
  if (map === 'ocean') for (const i of inst) if (i.k === 'tree') { g.fillStyle = 'rgba(30,70,30,.28)'; g.beginPath(); g.arc(X(i.x), Z(i.z), 4.5 * i.s * S, 0, TAU); g.fill(); }
  if (map === 'metropolis' && P.city) { const c = P.city, pt = c.pitch, st = 15;
    for (const b of c.blocks) { g.fillStyle = '#4c4c50'; g.fillRect(X(b.x - pt / 2), Z(b.z - pt / 2), pt * S + 1, pt * S + 1); }
    for (const b of c.blocks) { g.fillStyle = b.park ? '#5f9a52' : b.core > .35 ? '#8c8c88' : '#a69e90'; g.fillRect(X(b.x - pt / 2 + st / 2), Z(b.z - pt / 2 + st / 2), (pt - st) * S, (pt - st) * S); if (b.park) { g.strokeStyle = '#d8d2b8'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(b.x - 50), Z(b.z - 50)); g.lineTo(X(b.x + 50), Z(b.z + 50)); g.moveTo(X(b.x + 50), Z(b.z - 50)); g.lineTo(X(b.x - 50), Z(b.z + 50)); g.stroke(); } }
    g.strokeStyle = 'rgba(230,220,150,.5)'; g.lineWidth = 1; g.setLineDash([3, 3]); for (const b of c.blocks) { g.beginPath(); g.moveTo(X(b.x - pt / 2), Z(b.z - pt / 2)); g.lineTo(X(b.x + pt / 2), Z(b.z - pt / 2)); g.moveTo(X(b.x - pt / 2), Z(b.z - pt / 2)); g.lineTo(X(b.x - pt / 2), Z(b.z + pt / 2)); g.stroke(); } g.setLineDash([]);
    for (const i of inst) if (i.k === 'bldg') { const sh = Math.min(70, i.h * .55), L = E.light, sx = -L[0] / L[1] * sh * .5, sz = -L[2] / L[1] * sh * .5; g.fillStyle = 'rgba(10,12,16,.34)'; g.fillRect(X(i.x - i.w / 2 + sx), Z(i.z - i.d / 2 + sz), (i.w + Math.abs(sx)) * S, (i.d + Math.abs(sz)) * S); g.fillStyle = 'rgba(210,210,206,.35)'; g.fillRect(X(i.x - i.w / 2), Z(i.z - i.d / 2), i.w * S, i.d * S); } }
  T.flats.forEach((f, k) => { const gr = g.createRadialGradient(X(f.x), Z(f.z), f.r * .6 * S, X(f.x), Z(f.z), (f.r + 60) * S); gr.addColorStop(0, 'rgba(120,150,84,.92)'); gr.addColorStop(.55, 'rgba(120,150,84,.8)'); gr.addColorStop(1, 'rgba(120,150,84,0)'); g.fillStyle = gr; g.beginPath(); g.arc(X(f.x), Z(f.z), (f.r + 60) * S, 0, TAU); g.fill(); });
  for (const v of P.villages) { const ca = Math.cos(v.ang), sa = Math.sin(v.ang); poly([[v.x - ca * v.r * 1.4, v.z - sa * v.r * 1.4], [v.x + ca * v.r * 1.4, v.z + sa * v.r * 1.4]], 6, '#b8a37a'); }
  for (const i of inst) if (i.k === 'house') { g.fillStyle = 'rgba(8,14,4,.3)'; g.beginPath(); g.ellipse(X(i.x + 4), Z(i.z + 4), 10 * S, 9 * S, 0, 0, TAU); g.fill(); }
}
