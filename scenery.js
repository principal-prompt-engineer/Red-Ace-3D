'use strict';
/* scenery.js - world plan (villages, roads, fields, river), 3D static scenery baked into chunk meshes, ground texture painter */
const TEXS = 2048, CELL = 512, SCALE = TEXS / (2 * WS);
const pick = a => a[Math.floor(rand() * a.length) % a.length];
const jit = (c, k) => { const f = 1 + (rand() * 2 - 1) * k; return [clamp(c[0] * f, 0, 1), clamp(c[1] * f * (1 + (rand() - .5) * k * .4), 0, 1), clamp(c[2] * f, 0, 1)]; };
const rotUp = () => M.rotX(-Math.PI / 2);
const upr = (mb, fn) => { mb.push(rotUp()); fn(); mb.pop(); };   // frust() is along Z; this makes it along +Y
const dirRot = (dx, dz) => Math.atan2(dx, dz);                   // local +Z -> world (dx,dz)

// ------------------------------------------------------------------ world plan
function meander(a, b) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = Math.max(4, Math.ceil(d / 45)), nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d, amp = Math.min(70, d * .1), p1 = rand() * 6, p2 = rand() * 6, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n, env = Math.pow(Math.sin(t * Math.PI), .7), o = (Math.sin(t * 5 + p1) * .7 + Math.sin(t * 11 + p2) * .3) * amp * env; pts.push([a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + nz * o]); }
  return pts;
}
function planWorld(T) {
  if (typeof NEWMAPS !== 'undefined' && NEWMAPS.includes(T.map)) return planNew(T);
  srand(T.seed * 5003 + 11); const map = T.map, P = { villages: [], roads: [], fields: [], bridges: [], roadPts: [], map };
  const nV = { country: 9, trenches: 6, desert: 6 }[map];
  for (let t = 0; P.villages.length < nV && t < 800; t++) {
    const x = (rand() * 2 - 1) * WS * .8, z = (rand() * 2 - 1) * WS * .8;
    if (T.onFlat(x, z) || T.normal(x, z)[1] < .94) continue;
    if (T.river && Math.abs(x - T.riverX(z)) < 220) continue;
    if (P.villages.some(v => Math.hypot(v.x - x, v.z - z) < 700)) continue;
    P.villages.push({ x, z, r: 60 + rand() * 45, ang: rand() * Math.PI });
  }
  const nodes = [...P.villages.map(v => [v.x, v.z]), ...T.flats.map(f => [f.x, f.z])];
  if (nodes.length > 1) {
    const inT = [0], rest = nodes.map((_, i) => i).slice(1);
    while (rest.length) { let best = null; for (const a of inT) for (const b of rest) { const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); if (!best || d < best.d) best = { a, b, d }; } P.roads.push(meander(nodes[best.a], nodes[best.b])); inT.push(best.b); rest.splice(rest.indexOf(best.b), 1); }
    for (let k = 0; k < 2; k++) { const a = nodes[(rand() * nodes.length) | 0], b = nodes[(rand() * nodes.length) | 0]; if (a !== b && Math.hypot(a[0] - b[0], a[1] - b[1]) > 600) P.roads.push(meander(a, b)); }
  }
  for (const r of P.roads) for (const p of r) P.roadPts.push(p);
  if (T.river) for (const r of P.roads) for (let i = 1; i < r.length; i++) { const s0 = r[i - 1][0] - T.riverX(r[i - 1][1]), s1 = r[i][0] - T.riverX(r[i][1]); if (s0 * s1 < 0 && Math.abs(s0) + Math.abs(s1) < 400) { const t = Math.abs(s0) / (Math.abs(s0) + Math.abs(s1)), x = lerp(r[i - 1][0], r[i][0], t), z = lerp(r[i - 1][1], r[i][1], t); P.bridges.push({ x, z, rot: dirRot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) }); break; } }
  if (map === 'country') {
    const split = (x0, z0, x1, z1) => { const w = x1 - x0, h = z1 - z0; if (w > 420 || h > 420 || (w > 300 && h > 300 && rand() < .5)) { if (w >= h) { const c = x0 + w * (.35 + rand() * .3); split(x0, z0, c, z1); split(c, z0, x1, z1); } else { const c = z0 + h * (.35 + rand() * .3); split(x0, z0, x1, c); split(x0, c, x1, z1); } } else P.fields.push({ x0, z0, x1, z1, t: rand(), dir: w > h ? 0 : 1, hedge: rand() < .75 }); };
    split(-WS, -WS, WS, WS);
  }
  if (map === 'trenches') { // trench systems: bands of zig-zag fire trenches, support trenches and a few communication trenches
    P.trenches = []; const zig = (x0, z0, x1, z1, amp, step) => { const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step)), nx = -(z1 - z0), nz = (x1 - x0), nl = Math.hypot(nx, nz) || 1, pts = []; for (let i = 0; i <= n; i++) { const t = i / n, o = (i % 2 ? 1 : -1) * amp; pts.push([lerp(x0, x1, t) + nx / nl * o, lerp(z0, z1, t) + nz / nl * o]); } return pts; };
    for (let k = -3; k <= 3; k++) { const zc = k * 800 + (T.seed * 37 % 200), wob = z => 70 * Math.sin(z * .006), pts = [], pts2 = []; for (let x = -WS; x <= WS; x += 36) { pts.push([x, zc + 70 * Math.sin(x * .006) + (((x / 36) | 0) % 2 ? 6 : -6)]); pts2.push([x, zc + 70 * Math.sin(x * .006) + 55 + 50 * Math.sin(x * .009 + 2)]); } P.trenches.push({ pts, w: 5 }, { pts: pts2, w: 4 });
      for (let j = 0; j < 7; j++) { const x = -WS + 300 + j * 820 + rand() * 120, zz = zc + 70 * Math.sin(x * .006); P.trenches.push({ pts: zig(x, zz, x + (rand() - .5) * 40, zz + 55 + 50 * Math.sin(x * .009 + 2), 4, 30), w: 3 }); } }
  }
  return P;
}
const nearRoad = (P, x, z, d) => { for (const p of P.roadPts) if (Math.abs(p[0] - x) < d && Math.abs(p[1] - z) < d && Math.hypot(p[0] - x, p[1] - z) < d) return true; return false; };

// ------------------------------------------------------------------ instances
function genInstances(T, P) {
  if (NEWMAPS.includes(T.map)) return genNew(T, P);
  srand(T.seed * 7001 + 3); const out = [], map = T.map, forests = [];
  const free = (x, z, rv = 40) => Math.abs(x) < WS - 60 && Math.abs(z) < WS - 60 && !T.onFlat(x, z) && !(T.river && Math.abs(x - T.riverX(z)) < rv);
  const add = (o) => { o.y = T.height(o.x, o.z); out.push(o); return o; };
  const houseCols = { country: ['#e3d9bd', '#d8c9a3', '#cdbf9f', '#e8e2d0', '#c9b79a', '#bfae92'], trenches: ['#a39a86', '#968d7a', '#b0a68f'], desert: ['#d8bb85', '#cfae78', '#e0c791', '#c9a56f'] }[map];
  const roofCols = ['#a8472f', '#9b3f2a', '#5d646b', '#6a4a3a', '#a99a62', '#b25a3a'];
  const vHouse = (x, z, rot, ruin) => { if (!free(x, z, 60) || nearRoad(P, x, z, 5)) return; const w = 5.5 + rand() * 3, d = 8 + rand() * 6, desert = map === 'desert'; add({ k: 'house', x, z, rot, w, d, h: 3 + rand() * 1.6 + (rand() < .25 ? 3 : 0), wall: hex(pick(houseCols)), roofc: hex(pick(roofCols)), flat: desert, dome: desert && rand() < .3, ruin: ruin ? 1 : 0, win: rand() }); };
  for (const v of P.villages) {
    const ca = Math.cos(v.ang), sa = Math.sin(v.ang), ruin = map === 'trenches', n = (map === 'desert' ? 11 : 15) + ((rand() * 8) | 0);
    for (const side of [-1, 1]) for (let i = 0; i < n / 2; i++) { const al = -v.r * 1.4 + (i / (n / 2)) * v.r * 2.8 + rand() * 8, lt = side * (11 + rand() * 5), x = v.x + ca * al - sa * lt, z = v.z + sa * al + ca * lt; vHouse(x, z, dirRot(ca, sa) + (rand() - .5) * .12, ruin); }
    for (let i = 0; i < 5; i++) { const side = i % 2 ? 1 : -1, al = (i >> 1) * 22 + 20, x = v.x - sa * al * side + ca * (rand() * 8 - 4), z = v.z + ca * al * side + sa * (rand() * 8 - 4); vHouse(x, z, dirRot(-sa, ca) * 1 + (rand() - .5) * .1, ruin); }
    if (map === 'country' && rand() < .8) add({ k: 'church', x: v.x + ca * 6 - sa * 30, z: v.z + sa * 6 + ca * 30, rot: dirRot(ca, sa), ruin: 0 });
    if (map === 'trenches' && rand() < .7) add({ k: 'church', x: v.x + ca * 6 - sa * 30, z: v.z + sa * 6 + ca * 30, rot: dirRot(ca, sa), ruin: 1 });
    if (map === 'desert') { add({ k: 'mosque', x: v.x - sa * 32, z: v.z + ca * 32, rot: dirRot(ca, sa) }); for (let i = 0; i < 7; i++) { const a = rand() * TAU, d = v.r * (1.4 + rand() * .8); add({ k: 'palm', x: v.x + Math.cos(a) * d, z: v.z + Math.sin(a) * d, s: .9 + rand() * .5, rot: rand() * TAU, v: (rand() * 4) | 0 }); } }
    if (map === 'country') for (let i = 0; i < 10; i++) { const a = rand() * TAU, d = v.r * (.6 + rand() * 1.2), x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d; if (free(x, z) && !nearRoad(P, x, z, 9)) add({ k: 'tree', x, z, s: .8 + rand() * .5, rot: rand() * TAU, v: (rand() * 5) | 0 }); }
  }
  const spot = (tries, fn) => { for (let t = 0; t < tries; t++) { const x = (rand() * 2 - 1) * WS * .94, z = (rand() * 2 - 1) * WS * .94; if (free(x, z) && !nearRoad(P, x, z, 12) && !P.villages.some(v => Math.hypot(v.x - x, v.z - z) < v.r * 1.6)) return fn(x, z); } };
  if (map === 'country') {
    for (let i = 0; i < 10; i++) { const c = spot(40, (x, z) => ({ x, z })); if (!c) continue; const r = 80 + rand() * 150, n = Math.floor(Math.PI * r * r / 420); forests.push({ x: c.x, z: c.z, r }); for (let k = 0; k < n; k++) { const a = rand() * TAU, d = Math.sqrt(rand()) * r, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (free(x, z, 50) && !nearRoad(P, x, z, 9) && !P.villages.some(v => Math.hypot(v.x - x, v.z - z) < v.r * 1.5)) add({ k: rand() < .12 ? 'poplar' : 'tree', x, z, s: .8 + rand() * .6, rot: rand() * TAU, v: (rand() * 5) | 0 }); } }
    for (let i = 0; i < 260; i++) spot(20, (x, z) => add({ k: rand() < .25 ? 'poplar' : rand() < .5 ? 'bush' : 'tree', x, z, s: .75 + rand() * .6, rot: rand() * TAU, v: (rand() * 5) | 0 }));
    for (const r of P.roads) for (let i = 1; i < r.length; i += 1) { if (((i * 7 + r.length) % 4) > 1) continue; const a = r[i - 1], b = r[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; for (const side of [-1, 1]) { if (rand() < .35) continue; const x = (a[0] + b[0]) / 2 - dz / l * 8 * side, z = (a[1] + b[1]) / 2 + dx / l * 8 * side; if (free(x, z) && !P.villages.some(v => Math.hypot(v.x - x, v.z - z) < v.r * 1.2)) add({ k: 'poplar', x, z, s: .9 + rand() * .4, rot: 0, v: (rand() * 2) | 0 }); } }
    for (let i = 0; i < 14; i++) spot(60, (x, z) => { if (T.normal(x, z)[1] < .96) return; const rot = rand() * TAU; add({ k: 'house', x, z, rot, w: 7.5, d: 12, h: 4.4, wall: hex(pick(houseCols)), roofc: hex(pick(roofCols)), win: rand() }); const c = Math.cos(rot), s = Math.sin(rot); add({ k: 'barn', x: x + c * 22 + s * 0, z: z - s * 22, rot }); for (let h = 0; h < 2; h++) add({ k: 'stack', x: x + s * (28 + h * 7) + c * 18, z: z + c * (28 + h * 7) - s * 18, s: .9 + rand() * .4 }); });
    for (let i = 0; i < 3; i++) spot(60, (x, z) => { if (T.height(x, z) > 40) add({ k: 'windmill', x, z, rot: rand() * TAU, a: rand() * TAU }); });
  } else if (map === 'trenches') {
    for (let i = 0; i < 360; i++) spot(20, (x, z) => add({ k: rand() < .62 ? 'dead' : 'stump', x, z, s: .7 + rand() * .7, rot: rand() * TAU, v: (rand() * 4) | 0 }));
    for (let i = 0; i < 70; i++) spot(20, (x, z) => add({ k: 'wire', x, z, rot: rand() * TAU, len: 30 + rand() * 90 }));
    for (let i = 0; i < 40; i++) spot(20, (x, z) => add({ k: 'sandbags', x, z, rot: rand() * TAU, len: 10 + rand() * 24 }));
    for (let i = 0; i < 7; i++) spot(40, (x, z) => add({ k: 'tower', x, z, rot: rand() * TAU }));
    for (let i = 0; i < 12; i++) spot(40, (x, z) => add({ k: 'camp', x, z, rot: rand() * TAU }));
  } else {
    for (let i = 0; i < 5; i++) { const c = spot(40, (x, z) => ({ x, z })); if (!c) continue; P.oases = P.oases || []; P.oases.push({ x: c.x, z: c.z, r: 60 + rand() * 40 }); const n = 16 + ((rand() * 14) | 0); for (let k = 0; k < n; k++) { const a = rand() * TAU, d = 28 + Math.sqrt(rand()) * 90, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (free(x, z)) add({ k: 'palm', x, z, s: .85 + rand() * .55, rot: rand() * TAU, v: (rand() * 4) | 0 }); } }
    for (let i = 0; i < 340; i++) spot(20, (x, z) => add({ k: rand() < .55 ? 'scrub' : 'rock', x, z, s: .6 + rand() * 1.4, rot: rand() * TAU, v: (rand() * 3) | 0 }));
    for (let i = 0; i < 18; i++) spot(20, (x, z) => add({ k: 'camp', x, z, rot: rand() * TAU }));
    for (let i = 0; i < 30; i++) spot(20, (x, z) => add({ k: 'palm', x, z, s: .8 + rand() * .5, rot: rand() * TAU, v: (rand() * 4) | 0 }));
  }
  for (const b of P.bridges) add({ k: 'bridge', x: b.x, z: b.z, rot: b.rot, y2: T.vh(b.z) });
  P.forests = forests; return out;
}

// ------------------------------------------------------------------ builders (all in local space; origin on the ground)
const GREENS = ['#4f7f36', '#5a8a3a', '#45723a', '#6a9440', '#3f6d34'];
function bTree(mb, i) { const s = i.s, h = (10 + rand() * 5) * s, cr = (4.2 + rand() * 1.6) * s, g = hex(GREENS[i.v % 5]);
  upr(mb, () => mb.frust(0, 0, -1, h * .62, .55 * s, .55 * s, .3 * s, .3 * s, 5, hex('#5a3d24'), false));
  mb.sphere(0, h * .66, 0, cr, cr * .85, cr, 6, g); mb.sphere(cr * .3, h * .9, cr * .2, cr * .66, cr * .6, cr * .66, 6, shade(g, 1.14)); mb.sphere(-cr * .4, h * .5, -cr * .25, cr * .55, cr * .45, cr * .55, 5, shade(g, .86)); }
function bPoplar(mb, i) { const s = i.s, h = (17 + rand() * 6) * s, g = hex(i.v ? '#5f8f3c' : '#4a7a34'); upr(mb, () => mb.frust(0, 0, -1, h * .3, .4 * s, .4 * s, .25 * s, .25 * s, 5, hex('#6a5a44'), false)); mb.sphere(0, h * .58, 0, 1.9 * s, h * .46, 1.9 * s, 6, g); mb.sphere(0, h * .85, 0, 1.2 * s, h * .2, 1.2 * s, 5, shade(g, 1.12)); }
function bBush(mb, i) { const s = i.s, g = hex(GREENS[i.v % 5]); mb.sphere(0, .8 * s, 0, 1.8 * s, 1.1 * s, 1.6 * s, 6, shade(g, .95)); mb.sphere(1.1 * s, .6 * s, .6 * s, 1.1 * s, .8 * s, 1.0 * s, 5, shade(g, 1.1)); }
function bDead(mb, i) { const s = i.s, h = (7 + rand() * 6) * s, c = hex(i.v % 2 ? '#5a4a3a' : '#4b3d30'), lean = (rand() - .5) * .5;
  mb.beam([0, -.5, 0], [lean * h * .5, h * .55, 0], .8 * s, c); mb.beam([lean * h * .5, h * .55, 0], [lean * h * .6 + (rand() - .5) * 1.5, h, (rand() - .5) * 1.2], .45 * s, c);
  const nb = 3 + ((rand() * 3) | 0); for (let k = 0; k < nb; k++) { const a = rand() * TAU, y0 = h * (.3 + rand() * .45), l = (2 + rand() * 2.6) * s, p0 = [lean * y0 * .9, y0, 0]; mb.beam(p0, [p0[0] + Math.cos(a) * l, y0 + l * (.5 + rand() * .5), Math.sin(a) * l], .22 * s, shade(c, 1.1)); } }
function bStump(mb, i) { const s = i.s, h = (.9 + rand() * 1.4) * s; upr(mb, () => mb.frust(0, 0, -.3, h, .7 * s, .7 * s, .5 * s, .5 * s, 6, hex('#5a4634'))); mb.box(.1 * s, h, 0, .5 * s, .9 * s, .3 * s, hex('#8a7a60')); }
function bHouse(mb, i) {
  const w = i.w, d = i.d, h = i.h, wc = i.ruin ? shade(i.wall, .8) : i.wall, k = hex('#2d2a28');
  mb.box(0, -1, 0, w + .5, 2.6, d + .5, hex('#7a7466'));
  if (i.ruin) { // broken shell: partial walls and charred beams
    mb.box(-w / 2 + .15, h * .5, 0, .3, h, d, wc); mb.box(w / 2 - .15, h * .35, -d * .15, .3, h * .7, d * .7, shade(wc, .92)); mb.box(0, h * .45, d / 2 - .15, w, h * .9, .3, shade(wc, .95)); mb.box(w * .1, h * .22, -d / 2 + .15, w * .6, h * .44, .3, wc);
    mb.beam([-w / 2, h, -d * .3], [w * .3, h + 1.8, d * .25], .22, hex('#2a2018')); mb.beam([-w / 2, h * .95, d * .2], [w * .1, h + 1.3, -d * .3], .2, hex('#2a2018'));
    mb.box(w * .1, .35, 0, w * .6, .7, d * .5, hex('#6e6556')); return;
  }
  mb.box(0, h / 2, 0, w, h, d, wc);
  if (i.flat) { mb.box(0, h + .2, 0, w + .3, .4, d + .3, shade(wc, .9)); if (i.dome) mb.sphere(0, h + .4, 0, w * .32, w * .26, w * .32, 8, shade(wc, 1.08)); else mb.box(w * .2, h + .9, d * .15, w * .35, 1.0, d * .25, shade(wc, 1.0)); }
  else { const rh = w * .52; mb.prism(0, h + rh / 2, 0, w + 1.0, rh, d + 1.0, i.roofc); mb.box(w * .22, h + rh * .8, d * .22, .8, rh * .9, .8, hex('#7a3626')); }
  const nw = Math.max(1, Math.floor(d / 3.6));
  for (const sx of [-1, 1]) for (let n = 0; n < nw; n++) { const z = -d / 2 + (n + .5) * d / nw; if (sx === 1 && n === 0) { mb.box(sx * (w / 2 + .04), 1.05, z, .1, 2.1, 1.0, hex('#5a3a24')); continue; } mb.box(sx * (w / 2 + .04), h * .58, z, .1, 1.1, .9, hex(i.flat ? '#3a3330' : '#38424c')); if (!i.flat) mb.box(sx * (w / 2 + .06), h * .58, z - .65, .1, 1.15, .22, shade(hex('#5d7a52'), 1)), mb.box(sx * (w / 2 + .06), h * .58, z + .65, .1, 1.15, .22, hex('#5d7a52')); }
  mb.box(0, h * .6, d / 2 + .04, .9, 1.1, .1, hex('#38424c')); mb.box(0, h * .6, -d / 2 - .04, .9, 1.1, .1, hex('#38424c'));
}
function bChurch(mb, i) { const wc = i.ruin ? hex('#8d8574') : hex('#d6ccb4'), rc = hex('#59606a');
  mb.box(0, -1, 0, 8, 2.6, 22, hex('#77716a')); mb.box(0, 3.2, 0, 7, 6.4, 14, wc);
  if (!i.ruin) mb.prism(0, 7.6, 0, 8, 3.2, 14.4, rc); else { mb.box(-2.5, 7.0, -2, .4, 1.6, 8, shade(wc, .9)); mb.box(2.5, 6.6, 3, .4, 1.0, 6, shade(wc, .9)); }
  for (const sx of [-1, 1]) for (let n = 0; n < 3; n++) mb.box(sx * 3.54, 3.4, -4.5 + n * 4.5, .1, 2.6, 1.1, hex('#3a4650'));
  mb.box(0, 7, 9, 5, 14, 5, wc);
  if (i.ruin) { mb.box(0.8, 15, 9, 3, 2, 3, shade(wc, .9)); mb.beam([-1.5, 14, 9], [1, 17.5, 8], .3, hex('#2a2018')); }
  else { upr(mb, () => mb.frust(0, 0, 14, 23, 3.2, 3.2, 0, 0, 4, rc)); mb.box(0, 13, 11.6, 1.2, 2.2, .1, hex('#2a2a2a')); mb.box(0, 13, 6.4, 1.2, 2.2, .1, hex('#2a2a2a')); mb.beam([0, 23, 9], [0, 25, 9], .2, hex('#cc9')); }
}
function bMosque(mb, i) { const wc = hex('#e6d9b5'); mb.box(0, -1, 0, 14, 2, 14, hex('#9a8a6a')); mb.box(0, 3, 0, 12, 6, 12, wc); mb.sphere(0, 6, 0, 5.2, 4.2, 5.2, 10, hex('#e9dfc4'));
  for (const sx of [-1, 1]) { upr(mb, () => { mb.frust(sx * 7.5, -7.5, 0, 14, 1.1, 1.1, .9, .9, 8, wc); mb.frust(sx * 7.5, -7.5, 14, 14.6, 1.5, 1.5, 1.5, 1.5, 8, shade(wc, .9)); }); mb.sphere(sx * 7.5, 15.3, 7.5, 1.0, 1.2, 1.0, 6, hex('#e9dfc4')); } mb.box(0, 1.5, 6.04, 2, 3, .1, hex('#3a2e24')); }
function bBarn(mb, i) { mb.box(0, -1, 0, 9, 2.4, 15, hex('#6a6458')); mb.box(0, 3, 0, 8, 6, 14, hex('#8a4a32')); mb.prism(0, 7.4, 0, 9, 3.4, 14.6, hex('#5a5048')); mb.box(0, 2.2, 7.04, 4, 4.4, .1, hex('#3a2a20')); }
function bStack(mb, i) { const s = i.s; upr(mb, () => mb.frust(0, 0, 0, 2.6 * s, 2.0 * s, 2.0 * s, 1.5 * s, 1.5 * s, 7, hex('#c9b058'))); mb.sphere(0, 2.6 * s, 0, 1.5 * s, 1.1 * s, 1.5 * s, 6, hex('#d4ba62')); }
function bWindmill(mb, i) { mb.box(0, -1, 0, 8, 2, 8, hex('#6a665c')); upr(mb, () => mb.frust(0, 0, 0, 11, 3.3, 3.3, 2.1, 2.1, 8, hex('#d8cfb8'))); mb.sphere(0, 11, 0, 2.6, 1.6, 2.6, 8, hex('#6a4a3a'));
  mb.push(M.mul(M.trans(0, 10.6, 2.6), M.rotZ(i.a))); for (let k = 0; k < 4; k++) { mb.push(M.rotZ(k * Math.PI / 2)); mb.box(0, 5.2, 0, .5, 10.4, .2, hex('#5a4634')); mb.box(.8, 6, .12, 1.3, 7.2, .08, hex('#e8e0c8')); mb.pop(); } mb.sphere(0, 0, 0, .6, .6, .6, 6, hex('#333')); mb.pop(); }
function bPalm(mb, i) { const s = i.s, h = (9 + rand() * 4) * s, lean = (rand() - .5) * 3.2, la = rand() * TAU, tc = hex('#8b6b43'), top = [Math.cos(la) * lean, h, Math.sin(la) * lean];
  const seg = 4; let prev = [0, -.3, 0]; for (let k = 1; k <= seg; k++) { const t = k / seg, p = [top[0] * t * t, h * t, top[2] * t * t]; mb.beam(prev, p, (.7 - .3 * t) * s, k % 2 ? tc : shade(tc, .88)); prev = p; }
  const nf = 8, g = hex(i.v % 2 ? '#4f8a3a' : '#5a9440'); for (let k = 0; k < nf; k++) { const a = k / nf * TAU + rand() * .3, c = Math.cos(a), sn = Math.sin(a), L = (4.6 + rand() * 1.2) * s, p0 = [top[0], top[1], top[2]], p1 = [p0[0] + c * L * .5, p0[1] + L * .28, p0[2] + sn * L * .5], p2 = [p0[0] + c * L, p0[1] - L * .22, p0[2] + sn * L], sx = -sn * .55 * s, sz = c * .55 * s, col = shade(g, .9 + rand() * .25);
    mb.quad([p0[0], p0[1], p0[2]], [p1[0] + sx, p1[1], p1[2] + sz], [p2[0], p2[1], p2[2]], [p1[0] - sx, p1[1], p1[2] - sz], col, [p0[0], p0[1] - 5, p0[2]]); }
  mb.sphere(top[0], top[1] - .3, top[2], .5 * s, .45 * s, .5 * s, 5, hex('#5a4a2a')); }
function bRock(mb, i) { const s = i.s, c = hex(['#b79a6a', '#a8895a', '#9a8a70'][i.v % 3]); mb.push(M.rotY(i.rot)); mb.sphere(0, .8 * s, 0, 2.2 * s, 1.4 * s, 1.8 * s, 6, c); mb.sphere(1.6 * s, .6 * s, .8 * s, 1.3 * s, 1 * s, 1.1 * s, 5, shade(c, .92)); if (s > 1.1) mb.sphere(-1.2 * s, 1.5 * s, -.4 * s, 1.5 * s, 1.3 * s, 1.4 * s, 5, shade(c, 1.1)); mb.pop(); }
function bScrub(mb, i) { const s = i.s, c = hex(['#8a8f5a', '#7d8250', '#9a9a62'][i.v % 3]); mb.sphere(0, .45 * s, 0, 1.2 * s, .6 * s, 1.1 * s, 5, c); mb.sphere(.9 * s, .3 * s, .4 * s, .7 * s, .4 * s, .7 * s, 5, shade(c, 1.1)); }
function bWire(mb, i) { const L = i.len, post = hex('#4a3a2a'), wire = hex('#2a2a2a'); const n = Math.floor(L / 3.2); for (let k = 0; k <= n; k++) mb.beam([0, -.2, k * 3.2], [0, 1.5, k * 3.2], .14, post);
  mb.beam([0, 1.25, 0], [0, 1.25, n * 3.2], .05, wire); mb.beam([0, .75, 0], [0, .75, n * 3.2], .05, wire); mb.beam([0, .3, 0], [0, .3, n * 3.2], .05, wire); for (let k = 0; k < n; k++) mb.beam([0, 1.25, k * 3.2], [0, .35, k * 3.2 + 3.2], .04, wire); }
function bSandbags(mb, i) { const L = i.len, c = hex('#a89a74'); for (let k = 0; k < L / 1.4; k++) { mb.sphere(0, .35, k * 1.4, .75, .35, .75, 5, shade(c, .9 + (k % 3) * .06)); if (k % 2) mb.sphere(0, .9, k * 1.4 - .7, .7, .33, .7, 5, shade(c, 1.05)); } }
function bTower(mb, i) { const c = hex('#5a4634'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.beam([sx * 2.2, -.3, sz * 2.2], [sx * 1.4, 9, sz * 1.4], .35, c); mb.box(0, 9.2, 0, 4, .4, 4, shade(c, 1.1)); mb.box(0, 10.4, 0, 3.6, 2, 3.6, shade(c, .9)); mb.prism(0, 11.9, 0, 4.4, 1.4, 4.4, shade(c, .8)); for (let k = 0; k < 5; k++) mb.beam([-2.2, k * 1.9, -2.2], [2.2, k * 1.9 + 1, -2.2], .12, c); }
function bCamp(mb, i) { const c = hex('#b8ae8a'); for (let k = 0; k < 3; k++) mb.push(M.trans(Math.cos(k * 2.1) * 9, 0, Math.sin(k * 2.1) * 9)), mb.prism(0, 1.8, 0, 4.6, 3.6, 6.4, shade(c, .9 + k * .08)), mb.box(0, 1.2, 3.22, 1.4, 2.4, .08, hex('#3a3228')), mb.pop(); mb.sphere(0, .5, 0, 1.3, .5, 1.3, 6, hex('#444')); }
function bBridge(mb, i) { const y = i.y2 - i.y + 2.2, wd = hex('#7a6a50'), st = hex('#8d867a'); mb.box(0, y, 0, 8, .8, 86, wd); for (const sx of [-1, 1]) { mb.box(sx * 4.2, y + 1, 0, .3, 1.1, 86, shade(wd, .8)); } for (const z of [-22, 22]) mb.box(0, y - 3, z, 6.5, 6.4, 3, st); for (const z of [-41, 41]) mb.box(0, y - 1.4, z, 8.6, 3, 4, st); }
const BUILD = { tree: bTree, poplar: bPoplar, bush: bBush, dead: bDead, stump: bStump, house: bHouse, church: bChurch, mosque: bMosque, barn: bBarn, stack: bStack, windmill: bWindmill, palm: bPalm, rock: bRock, scrub: bScrub, wire: bWire, sandbags: bSandbags, tower: bTower, camp: bCamp, bridge: bBridge };

function buildChunks(gl, T, inst) {
  const cells = new Map(); srand(T.seed * 31 + 7);
  for (const i of inst) { const f = BUILD[i.k]; if (!f) continue; const key = ((i.x + WS) / CELL | 0) + ',' + ((i.z + WS) / CELL | 0); let c = cells.get(key); if (!c) { c = { mb: new MB(), cx: ((i.x + WS) / CELL | 0) * CELL - WS + CELL / 2, cz: ((i.z + WS) / CELL | 0) * CELL - WS + CELL / 2 }; cells.set(key, c); }
    let y = i.y; if (i.k === 'house' || i.k === 'church' || i.k === 'mosque' || i.k === 'barn') { const c2 = Math.cos(i.rot), s2 = Math.sin(i.rot); y = Math.min(i.y, ...[[8, 8], [-8, 8], [8, -8], [-8, -8]].map(p => T.height(i.x + p[0] * c2 + p[1] * s2, i.z - p[0] * s2 + p[1] * c2))); }
    i.y = y; c.mb.push(M.mul(M.trans(i.x, y, i.z), M.rotY(i.rot || 0))); f(c.mb, i); c.mb.pop(); }
  const list = []; for (const c of cells.values()) list.push({ mesh: c.mb.build(gl), cx: c.cx, cz: c.cz });
  return list;
}
function buildWater(gl, T) {
  if (!T.river) return null; const m = new MB(), pts = []; for (let z = -WS; z <= WS; z += 36) pts.push([T.riverX(z), z]);
  const wc = [.28, .45, .52], wc2 = [.36, .55, .6];
  for (let k = 0; k + 1 < pts.length; k++) { const a = pts[k], b = pts[k + 1], hw = 15, y = p => Math.min(T.vh(p[1]) - 1, T.height(p[0], p[1]) + .3);
    const A = [[a[0] - hw, y(a), a[1]], [a[0] + hw, y(a), a[1]]], B = [[b[0] - hw, y(b), b[1]], [b[0] + hw, y(b), b[1]]]; m.quad(A[0], B[0], B[1], A[1], k % 2 ? wc : wc2, [a[0], -1e4, a[1]]); }
  return m.build(gl);
}

// ------------------------------------------------------------------ ground texture
function noiseTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), im = g.createImageData(256, 256); srand(99);
  const grid = []; for (let o = 0; o < 3; o++) { const n = 8 << o, a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rand(); grid.push(a); }
  const samp = (a, n, x, y) => { const xi = Math.floor(x * n), yi = Math.floor(y * n), fx = x * n - xi, fy = y * n - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), P = (i, j) => a[((j % n + n) % n) * n + ((i % n + n) % n)]; return lerp(lerp(P(xi, yi), P(xi + 1, yi), u), lerp(P(xi, yi + 1), P(xi + 1, yi + 1), u), v); };
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { let v = 0, w = .5, t = 0; for (let o = 0; o < 3; o++) { v += w * samp(grid[o], 8 << o, x / 256, y / 256); t += w; w *= .6; } v = v / t * .75 + rand() * .25; const k = (y * 256 + x) * 4, b = clamp(v * 255, 0, 255); im.data[k] = im.data[k + 1] = im.data[k + 2] = b; im.data[k + 3] = 255; }
  g.putImageData(im, 0, 0); return c;
}
function paintMap(T, P, inst) {
  const cv = document.createElement('canvas'); cv.width = cv.height = TEXS; const g = cv.getContext('2d'), map = T.map, S = SCALE, X = x => (x + WS) * S, Z = z => (z + WS) * S; srand(T.seed * 977 + 5);
  if (NEWMAPS.includes(map)) { paintNew(T, P, inst, g, cv); return cv; }
  if (NEWMAPS.includes(map)) { paintNew(T, P, inst, g, cv); return cv; }
  const poly = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w * S; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.stroke(); };
  const blob = (x, z, r, col, a) => { const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), r * S); gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(.6, col.replace('A', a * .6)); gr.addColorStop(1, col.replace('A', 0)); g.fillStyle = gr; g.fillRect(X(x - r), Z(z - r), r * 2 * S, r * 2 * S); };
  const rgba = (c, a) => `rgba(${c},A)`;
  if (map === 'country') {
    g.fillStyle = '#6f9a45'; g.fillRect(0, 0, TEXS, TEXS);
    const pal = [['#6d9a47', '#7aa84f', '#86b055'], ['#c9b65c', '#d3c068', '#bfae56'], ['#5c8a3a', '#4f7d36', '#639040'], ['#8a6f4a', '#7a6140', '#94784f'], ['#9fae58', '#a9b560'], ['#d2c53f']], wgt = [.34, .2, .18, .14, .1, .04];
    for (const f of P.fields) { let t = f.t, k = 0; while (k < wgt.length - 1 && t > wgt[k]) { t -= wgt[k]; k++; } const col = pick(pal[k]), x = X(f.x0), z = Z(f.z0), w = (f.x1 - f.x0) * S, h = (f.z1 - f.z0) * S;
      g.fillStyle = col; g.fillRect(x, z, w, h); g.save(); g.beginPath(); g.rect(x, z, w, h); g.clip(); g.lineWidth = 1; const sp = k === 3 ? 2.2 : k === 1 ? 2.6 : 3.2; g.strokeStyle = k === 3 ? 'rgba(40,24,10,.22)' : k === 1 ? 'rgba(255,240,170,.18)' : 'rgba(20,50,10,.14)';
      g.beginPath(); if (f.dir) for (let a = 0; a < w; a += sp) { g.moveTo(x + a, z); g.lineTo(x + a, z + h); } else for (let a = 0; a < h; a += sp) { g.moveTo(x, z + a); g.lineTo(x + w, z + a); } g.stroke();
      const gr = g.createLinearGradient(x, z, x + w, z + h); gr.addColorStop(0, 'rgba(255,255,255,.05)'); gr.addColorStop(1, 'rgba(0,0,0,.08)'); g.fillStyle = gr; g.fillRect(x, z, w, h); g.restore();
      if (f.hedge) { g.strokeStyle = 'rgba(36,66,28,.9)'; g.lineWidth = 2.4; g.strokeRect(x + 1, z + 1, w - 2, h - 2); g.strokeStyle = 'rgba(30,50,22,.35)'; g.lineWidth = 6; g.strokeRect(x + 1, z + 1, w - 2, h - 2); } }
    for (let i = 0; i < 260; i++) blob((rand() * 2 - 1) * WS, (rand() * 2 - 1) * WS, 60 + rand() * 170, rand() < .5 ? 'rgba(20,40,10,A)' : 'rgba(255,250,200,A)', .06 + rand() * .06);
    for (const f of P.forests) blob(f.x, f.z, f.r * 1.1, 'rgba(34,66,28,A)', .88);
  } else if (map === 'trenches') {
    const R = 1024, im = g.createImageData(R, R), s = T.seed * 3.1;
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const x = -WS + (i + .5) / R * 2 * WS, z = -WS + (j + .5) / R * 2 * WS, n1 = fbm(x * .004 + s, z * .004, 3), n2 = fbm(x * .02, z * .02 + s, 2), n3 = vnoise(x * .09, z * .09);
      let r = 104 + n1 * 34 + (n2 - .5) * 34, gg = 94 + n1 * 30 + (n2 - .5) * 30, b = 66 + n1 * 22 + (n2 - .5) * 22; if (n1 > .62) { r += 10; gg += 18; b -= 2; } /* patchy grass */ if (n1 < .3) { r -= 22; gg -= 18; b -= 10; } const k = (j * R + i) * 4, v = .92 + n3 * .16; im.data[k] = clamp(r * v, 0, 255); im.data[k + 1] = clamp(gg * v, 0, 255); im.data[k + 2] = clamp(b * v, 0, 255); im.data[k + 3] = 255; }
    const t2 = document.createElement('canvas'); t2.width = t2.height = R; t2.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(t2, 0, 0, TEXS, TEXS);
    for (let i = 0; i < 90; i++) { const x = (rand() * 2 - 1) * WS, z = (rand() * 2 - 1) * WS, r = 10 + rand() * 30; g.fillStyle = 'rgba(70,84,90,.5)'; g.beginPath(); g.ellipse(X(x), Z(z), r * S, r * S * .6, rand() * 3, 0, TAU); g.fill(); g.fillStyle = 'rgba(160,170,170,.18)'; g.beginPath(); g.ellipse(X(x) - r * S * .2, Z(z) - r * S * .15, r * S * .45, r * S * .2, 0, 0, TAU); g.fill(); }
    for (const c of T.craters) { const gr = g.createRadialGradient(X(c.x), Z(c.z), 0, X(c.x), Z(c.z), c.r * 1.35 * S); gr.addColorStop(0, 'rgba(38,31,22,.95)'); gr.addColorStop(.62, 'rgba(48,40,29,.9)'); gr.addColorStop(.74, 'rgba(150,130,96,.8)'); gr.addColorStop(1, 'rgba(120,104,76,0)'); g.fillStyle = gr; g.beginPath(); g.arc(X(c.x), Z(c.z), c.r * 1.4 * S, 0, TAU); g.fill(); }
    for (let i = 0; i < 40; i++) blob((rand() * 2 - 1) * WS, (rand() * 2 - 1) * WS, 40 + rand() * 90, 'rgba(18,14,10,A)', .35);
    for (const t of P.trenches) { poly(t.pts, t.w + 4, 'rgba(150,132,98,.75)'); poly(t.pts, t.w, '#2c251b'); }
  } else {
    const R = 1024, im = g.createImageData(R, R), s = T.seed * 1.7;
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const x = -WS + (i + .5) / R * 2 * WS, z = -WS + (j + .5) / R * 2 * WS, n = fbm(x * .003 + s, z * .003, 3), rp = Math.sin((x * .5 + z * .25) * .22 + fbm(x * .02, z * .02, 2) * 9) * .5 + .5, h = T.height(x, z), sl = 1 - T.normal(x, z)[1];
      let r = 214 + n * 24 - 20 * rp * .5, gg = 176 + n * 22 - 22 * rp * .5, b = 116 + n * 16 - 20 * rp * .5; const rock = clamp((sl - .1) * 6, 0, 1) * .8; r = lerp(r, 150 + n * 30, rock); gg = lerp(gg, 120 + n * 26, rock); b = lerp(b, 86 + n * 16, rock); const k = (j * R + i) * 4; im.data[k] = r; im.data[k + 1] = gg; im.data[k + 2] = b; im.data[k + 3] = 255; }
    const t2 = document.createElement('canvas'); t2.width = t2.height = R; t2.getContext('2d').putImageData(im, 0, 0); g.drawImage(t2, 0, 0, TEXS, TEXS);
    for (let i = 0; i < 220; i++) blob((rand() * 2 - 1) * WS, (rand() * 2 - 1) * WS, 30 + rand() * 90, rand() < .6 ? 'rgba(122,128,70,A)' : 'rgba(255,236,190,A)', .12 + rand() * .15);
    for (const o of P.oases || []) { blob(o.x, o.z, o.r * 2.1, 'rgba(84,124,48,A)', .85); g.fillStyle = '#3f7e8c'; g.beginPath(); g.ellipse(X(o.x), Z(o.z), o.r * .55 * S, o.r * .4 * S, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(70,60,40,.5)'; g.lineWidth = 2; g.stroke(); }
  }
  if (T.river) { const pts = []; for (let z = -WS; z <= WS; z += 30) pts.push([T.riverX(z), z]); poly(pts, 120, 'rgba(120,112,80,.35)'); poly(pts, 62, 'rgba(150,138,100,.65)'); poly(pts, 36, '#4b7a8f'); }
  // flats: airfield / sites
  T.flats.forEach((f, k) => { const gr = g.createRadialGradient(X(f.x), Z(f.z), f.r * .6 * S, X(f.x), Z(f.z), (f.r + 60) * S), c0 = map === 'country' ? (k === 0 ? '128,160,84' : '138,122,88') : map === 'desert' ? '176,142,92' : '112,96,68';
    gr.addColorStop(0, `rgba(${c0},.92)`); gr.addColorStop(.55, `rgba(${c0},.8)`); gr.addColorStop(1, `rgba(${c0},0)`); g.fillStyle = gr; g.beginPath(); g.arc(X(f.x), Z(f.z), (f.r + 60) * S, 0, TAU); g.fill(); });
  // roads
  const rc = map === 'country' ? ['#8c7a58', '#b8a37a'] : map === 'desert' ? ['#a8834f', '#c9a566'] : ['#2a2218', '#4a4030'];
  for (const r of P.roads) { poly(r, (map === 'desert' ? 5 : 8) + 3, rc[0] + 'cc'); poly(r, map === 'desert' ? 5 : 8, rc[1]); if (map !== 'desert') poly(r, 1.8, 'rgba(255,255,255,.12)'); }
  for (const v of P.villages) { const ca = Math.cos(v.ang), sa = Math.sin(v.ang); poly([[v.x - ca * v.r * 1.6, v.z - sa * v.r * 1.6], [v.x + ca * v.r * 1.6, v.z + sa * v.r * 1.6]], 7, rc[1]); poly([[v.x + sa * v.r * .9, v.z - ca * v.r * .9], [v.x - sa * v.r * .9, v.z + ca * v.r * .9]], 5, rc[1]); }
  // shadows & footprints
  const L = E.light, sdx = -L[0] / L[1], sdz = -L[2] / L[1];
  for (const i of inst) { let h = 0, r = 0, a = .26;
    if (i.k === 'tree') { h = 12 * i.s; r = 5 * i.s; } else if (i.k === 'poplar') { h = 20 * i.s; r = 2 * i.s; a = .3; } else if (i.k === 'bush') { h = 1.5; r = 2 * i.s; } else if (i.k === 'palm') { h = 10 * i.s; r = 4 * i.s; a = .22; } else if (i.k === 'dead') { h = 6; r = 2; a = .18; } else if (i.k === 'rock') { h = 2 * i.s; r = 3 * i.s; a = .28; }
    else if (i.k === 'house' || i.k === 'barn') { h = 5; r = 8; a = .3; g.fillStyle = 'rgba(120,100,70,.35)'; g.beginPath(); g.ellipse(X(i.x), Z(i.z), 11 * S, 10 * S, 0, 0, TAU); g.fill(); } else if (i.k === 'church' || i.k === 'windmill') { h = 14; r = 6; a = .3; } else continue;
    g.fillStyle = `rgba(8,14,4,${a})`; g.beginPath(); g.ellipse(X(i.x + sdx * h * .5), Z(i.z + sdz * h * .5), (r + h * .35) * S, r * .8 * S, Math.atan2(sdz, sdx), 0, TAU); g.fill(); }
  return cv;
}
function buildGroundAssets(gl, T) {
  const P = planWorld(T), inst = genInstances(T, P), cv = paintMap(T, P, inst);
  return { plan: P, chunks: buildChunks(gl, T, inst), water: buildWater(gl, T), sea: T.hasWater ? buildSea(gl, T) : null, map: E.mipTex(cv, false), det: E.mipTex(noiseTex(), true), inst };
}
