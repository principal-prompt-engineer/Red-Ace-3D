'use strict';
/* sim.js - mission runtime: flight model, AI, weapons, damage, objectives, camera */
const GRAV = 9.8;
let G = null; // current game state
const D = { keys: {}, mx: 0, my: 0, lb: false, rb: false, mb: false, locked: false, wheel: 0, pressed: {} };
const hostile = (a, b) => a.team !== b.team && a.team !== 'neutral' && b.team !== 'neutral';
const hdist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

// ------------------------------------------------------------------ entities
function mkAir(type, team, grp, x, z, alt, hdg, mode, o = {}) {
  const S = PLANES[type], hp = S.hp * (o.hpMul || 1);
  return Object.assign({ ent: 'air', type, spec: S, team, grp, pos: [x, alt, z], hdg, pitch: 0, bank: 0, speed: S.cruise, thr: .6, hp, maxhp: hp, alive: true, dying: false, dyT: 0, bankRate: 0, pitchRate: 0, tBank: 0, tPitch: 0, err: 0, vel: [0, 0, 0], onGround: false,
    ai: Object.assign({ mode, wp: 0, t: rr(0, 5), home: [x, z], jink: 1, tgt: null, bombed: false }, o.ai || {}), gunCd: 0, burstT: rr(0, 1), burstOn: false, propA: rr(0, 6), smokeT: 0, hurtT: 0, ord: { bomb: 0, rocket: 0 }, escaped: false, active: true }, o.extra || {});
}
const GROUND_DEF = {
  tank: { hp: 24, r: 4.2, cy: 1.6, size: 3.5 }, aa: { hp: 14, r: 2.8, cy: 1.2, size: 2 }, truck: { hp: 8, r: 3, cy: 1.3, size: 3 }, balloon: { hp: 5, r: 5, cy: 0, size: 4 },
  factory: { hp: 120, r: 22, cy: 5, size: 18 }, depot: { hp: 120, r: 22, cy: 5, size: 18 }, pilot: { hp: 1, r: 0, cy: 1, size: 1 }, ring: { hp: 1, r: 0, cy: 0, size: 1 },
};
function mkGround(type, grp, x, z, o = {}) {
  const gd = GROUND_DEF[type], y = o.y != null ? o.y : G.T.height(x, z);
  return Object.assign({ ent: 'ground', type, gd, team: type === 'pilot' ? 'ally' : (type === 'ring' ? 'neutral' : 'enemy'), grp, pos: [x, y, z], hdg: rr(0, TAU), hp: gd.hp, maxhp: gd.hp, alive: true, cd: rr(1, 3), t: rr(0, 6), yaw: 0, gp: .3, dead: false, deadT: 0, hurtT: 0, rescued: false, pickT: 0, moving: false, wp: null, smokeT: 0, active: true }, o);
}
function spawnGroup(def) {
  const m = G.m, T = G.T, gs = G.gs[def.id], p = G.p, arrive = !!def.arriveIn;
  if (def.kind === 'air') {
    for (let i = 0; i < def.n; i++) {
      const o = { hpMul: (def.hpMul || 1) * (def.team === 'enemy' ? SKI.hp[G.skill] : 1), ai: {} }; const off = [(i - (def.n - 1) / 2) * 55, (i % 2) * 20];
      let x = def.at.x + off[0], z = def.at.z + off[1], hdg = Math.atan2(p.pos[0] - x, p.pos[2] - z);
      if (def.ai === 'route') { o.ai.route = def.route; hdg = Math.atan2(def.route[1][0] - def.route[0][0], def.route[1][1] - def.route[0][1]); o.ai.wp = 1; o.ai.bombs = def.bombs; }
      if (def.ai === 'wingman') { hdg = p.hdg; x = p.pos[0] + (i ? 40 : -40); z = p.pos[2] - 30; }
      const tx = x, tz = z; if (arrive) { const dx = x - p.pos[0], dz = z - p.pos[2], dl = Math.hypot(dx, dz) || 1, dist = PLANES[def.type].vmax * .8 * def.arriveIn; x += dx / dl * dist; z += dz / dl * dist; hdg = Math.atan2(tx - x, tz - z); }
      x = clamp(x, -WS + 150, WS - 150); z = clamp(z, -WS + 150, WS - 150); if (arrive) { hdg = Math.atan2(tx - x, tz - z); o.ai.transit = { x: tx, y: Math.max(def.alt || 200, T.height(tx, tz) + 120), z: tz, t: def.arriveIn + 6 }; }
      const a = mkAir(def.type, def.team, def.id, x, z, Math.max(def.alt || 200, T.height(x, z) + 120), hdg, def.ai, o); a.ai.slot = i; if (def.type === 'baron') { a.isBaron = true; }
      a.speed = a.spec.cruise; G.air.push(a); gs.ents.push(a);
    }
  } else if (def.type === 'ring') {
    def.pts.forEach((p3, i) => { const r = mkGround('ring', def.id, p3[0], p3[1], { y: p3[2] + T.height(p3[0], p3[1]), idx: i }); r.hdg = Math.atan2(def.pts[Math.min(i + 1, def.pts.length - 1)][0] - p3[0], def.pts[Math.min(i + 1, def.pts.length - 1)][1] - p3[1]); G.gr.push(r); gs.ents.push(r); });
  } else {
    for (let i = 0; i < def.n; i++) {
      let x, z; if (def.sites) { x = def.sites[i].x; z = def.sites[i].z; } else { x = def.at.x + rr(-1, 1) * 90 + (i - def.n / 2) * 30; z = def.at.z + rr(-1, 1) * 90; }
      x = clamp(x, -WS + 100, WS - 100); z = clamp(z, -WS + 100, WS - 100);
      const o = {}; if (def.type === 'balloon') { o.y = T.height(x, z) + rr(def.alt[0], def.alt[1]); }
      const e = mkGround(def.type, def.id, x, z, o); if (def.type === 'truck' && !def.static) { e.moving = true; e.hdg = Math.atan2(G.m.T.x - x, G.m.T.z - z) + (i % 2 ? 1.2 : -1.2); } if (def.type === 'factory' || def.type === 'depot') e.hdg = 0;
      G.gr.push(e); gs.ents.push(e);
    }
  }
}

const LOADOUTS = ['Standard', 'All bombs', 'All rockets', 'Mixed'];
function loadoutFor(S, m, idx) { const cap = m.ordN || S.ordN || 6; if (!idx) return { bomb: S.ord === 'bomb' ? cap : 0, rocket: S.ord === 'rocket' ? cap : 0 }; if (idx === 1) return { bomb: cap, rocket: 0 }; if (idx === 2) return { bomb: 0, rocket: cap }; return { bomb: Math.ceil(cap / 2), rocket: Math.floor(cap / 2) }; }
const SKI = { inn: [.5, .85, 1.15], hp: [.7, .9, 1.1], out: [1.6, 1.25, 1], lag: [1.6, 1, .8], tail: [4, 6, 9], turn: [.68, .8, .94], roll: [.7, .82, .95] };
function newGame(m, pilot, opts) {
  const T = new Terrain(m.map, [{ x: m.start.x, z: m.start.z, r: 150, kind: 'dirt' }, ...m.flats], m.seed);
  G = { m, T, pilot, t: 0, air: [], gr: [], bullets: [], fx: [], smokers: [], pending: [], gs: {}, msg: '', msgT: 0, state: 'play', endT: 0, score: 0, kills: 0, cam: { dir: [0, 0, 1], shake: 0, view: 0, hold: -1 }, flags: { takeoff: false, land: false }, auto: AUTO, cheat: pilot && pilot.cheat || {}, oobT: 0, diff: .45 + .55 * m.d, fail: '', ceil: m.ceil || 700, free: !!m.free, amb: [] };
  G.skill = opts && opts.skill != null ? opts.skill : 1;
  for (const g of m.groups) { G.gs[g.id] = { def: g, n: g.kind === 'ground' && g.type === 'ring' ? g.pts.length : g.n, dead: 0, escaped: 0, rescued: 0, passed: 0, ents: [] }; }
  const S = PLANES[m.plane];
  const p = mkAir(m.plane, 'ally', 'player', m.start.x, m.start.z, m.start.runway ? T.height(m.start.x, m.start.z) + 1.3 : Math.max(m.start.alt, T.height(m.start.x, m.start.z) + 140), m.start.hdg, 'player', { extra: { player: true, bankCmd: 0, stickY: 0, steer: 0, boost: false, meshKey: opts && opts.meshKey, flapMode: 0, gearMode: 0 } });
  const ld = loadoutFor(S, m, opts && opts.load); p.ord = { bomb: ld.bomb, rocket: ld.rocket }; p.maxOrd = { bomb: ld.bomb, rocket: ld.rocket }; p.thr = m.start.runway ? 0 : .65; p.speed = m.start.runway ? 0 : S.cruise; p.onGround = !!m.start.runway; p.gunSide = 0;
  G.p = p;
  G.airfield = { x: m.start.x, z: m.start.z, hdg: m.start.hdg, h: T.height(m.start.x, m.start.z) };
  for (const g of m.groups) { if (!g.delay) spawnGroup(g); else if (g.kind === 'air' && g.ai === 'hunt') { spawnGroup(Object.assign({}, g, { arriveIn: g.delay })); G.pending.push({ t: g.delay, msg: true }); } else G.pending.push({ t: g.delay, def: g }); }
  if (m.free && T.hasWater) { const cnt = m.map === 'ocean' ? 18 : m.map === 'metropolis' ? 9 : 4, kinds = m.map === 'ocean' || m.map === 'metropolis' ? ['ship', 'sail', 'freighter', 'sail', 'ship'] : ['sail']; srand(m.seed * 41 + 5);
    for (let t = 0; t < 900 && G.amb.length < cnt; t++) { const x = (rand() * 2 - 1) * (WS - 300), z = (rand() * 2 - 1) * (WS - 300); if (T.analytic(x, z) > T.sea - 8) continue; const kind = kinds[G.amb.length % kinds.length]; G.amb.push({ kind, x, z, hdg: rand() * TAU, v: kind === 'sail' ? 3 + rand() * 2 : kind === 'ship' ? 6 + rand() * 3 : 5 + rand(), turn: rand() < .5 ? -1 : 1, sc: kind === 'sail' ? 1 : 1 }); } }
  say(m.title, 5);
  return G;
}
const say = (s, t = 3) => { if (G) { G.msg = s; G.msgT = t; } };

// ------------------------------------------------------------------ effects, sound hooks
function fx(k, pos, dur, size, vel, o) { G.fx.push(Object.assign({ k, x: pos[0], y: pos[1], z: pos[2], t: 0, dur, size, vx: vel ? vel[0] : 0, vy: vel ? vel[1] : 0, vz: vel ? vel[2] : 0, rot: rr(0, TAU), vr: rr(-1, 1) }, o)); }
function boom(pos, big, scale = 1) {
  fx(big ? 'big_explosion' : 'small_burst', pos, big ? 1.1 : .6, (big ? 30 : 13) * scale); snd(big ? 'boom' : 'pop', pos);
  const d = V.dist(pos, G.p.pos); if (d < 600) G.cam.shake = Math.max(G.cam.shake, (big ? 1.6 : .6) * (1 - d / 600));
  if (big) for (let i = 0; i < 4; i++) fx('spark', pos, .5, 5, [rr(-25, 25), rr(5, 30), rr(-25, 25)]);
}
function snd(k, pos) { if (typeof sfx === 'function') sfx(k, pos ? V.dist(pos, G.p.pos) : 0); }

// ------------------------------------------------------------------ damage
function groupStat(ids) { ids = Array.isArray(ids) ? ids : [ids]; const s = { n: 0, dead: 0, escaped: 0, rescued: 0, passed: 0 }; for (const id of ids) { const g = G.gs[id]; if (!g) continue; s.n += g.n; s.dead += g.dead; s.escaped += g.escaped; s.rescued += g.rescued; s.passed += g.passed; } return s; }
function recordHit(e, pos, amt) {
  const B = planeBasis(e.hdg, e.pitch, e.bank), d = V.sub(pos, e.pos), x = V.dot(d, B.l), y = V.dot(d, B.u), z = V.dot(d, B.f), L = e.spec.mesh.len, hw = Math.max(1.2, (e.spec.mesh.fw || e.spec.mesh.fh * .8) * .7);
  const zone = z > L * .22 ? 'eng' : z < -L * .3 ? 'tail' : x > hw ? 'wl' : x < -hw ? 'wr' : 'fus', Z = e.dz || (e.dz = { eng: 0, tail: 0, wl: 0, wr: 0, fus: 0 });
  Z[zone] = Math.min(1, Z[zone] + Math.max(.06 + amt * .05, amt / e.maxhp * 1.7)); (e.hits || (e.hits = [])).push({ x, y, z, zone, t: G.t });
  if (e.player) { const W = { wl: ['Left wing hit: she drops to the left', 'LEFT WING BADLY DAMAGED: hold opposite aileron, keep speed up'], wr: ['Right wing hit: she drops to the right', 'RIGHT WING BADLY DAMAGED: hold opposite aileron, keep speed up'], eng: ['Engine hit: losing power', 'ENGINE FAILING: you are gliding'], tail: ['Tail hit: sluggish pitch', 'TAIL BADLY DAMAGED: nose drops, little elevator'], fus: ['Fuselage hit: controls stiffening', 'FUSELAGE BADLY DAMAGED'] }[zone], lv = Z[zone] > .7 ? 2 : Z[zone] > .3 ? 1 : 0; e.dw = e.dw || {}; if (lv > (e.dw[zone] || 0)) { e.dw[zone] = lv; say(W[lv - 1], 3); } } if (e.hits.length > 60) e.hits.shift();
}
function damage(e, amt, src, hpos) {
  if (!e.alive || amt <= 0) return; if (e.player && G.cheat.invincible) return;
  e.hp -= amt; e.hurtT = .5; if (e.player) G.hurtFlash = .25; if (e.ent === 'air') recordHit(e, hpos || e.pos, amt);
  if (e.hp <= 0) kill(e, src);
}
function kill(e, src) {
  e.alive = false; const gs = G.gs[e.grp];
  if (e.ent === 'air') {
    e.dying = true; e.dyT = 0; e.vel = [e.vel[0], e.vel[1], e.vel[2]]; if (gs) gs.dead++;
    if (e.team === 'enemy') { G.kills++; if (src && src.player) { /* credit */ } }
    if (e.player) { G.state = 'dying'; G.endT = 0; say('Your aircraft is going down!', 4); }
    fx('small_burst', e.pos, .5, 10); snd('pop', e.pos);
  } else {
    if (gs) gs.dead++; e.deadT = 0; boom(e.pos.map((v, i) => i === 1 ? v + e.gd.cy : v), e.type === 'factory' || e.type === 'depot' || e.type === 'tank', e.type === 'factory' || e.type === 'depot' ? 1.6 : 1);
    if (e.type !== 'balloon') G.smokers.push({ pos: e.pos.slice(), t: 0, big: e.type === 'factory' || e.type === 'depot' }); if (G.p.alive && e.team === 'enemy') { if (e.type === 'factory' || e.type === 'depot') say('Target destroyed!', 2); }
  }
}
function blast(pos, radius, dmg, team, src) {
  for (const e of G.gr) if (e.alive && hostile({ team }, e) && e.gd.r > 0) { const c = [e.pos[0], e.pos[1] + e.gd.cy, e.pos[2]], d = V.dist(pos, c) - e.gd.size; if (d < radius) damage(e, dmg * (1 - clamp(d / radius, 0, 1)) + (d < 2 ? dmg * .2 : 0), src); }
  const list = [...G.air, G.p]; for (const e of list) if (e.alive && !e.dying && hostile({ team }, e)) { const d = V.dist(pos, e.pos) - e.spec.r; if (d < radius) damage(e, dmg * .6 * (1 - clamp(d / radius, 0, 1)), src, pos); }
}
function segHit(p0, p1, c, r) {
  const d = V.sub(p1, p0), f = V.sub(p0, c), a = V.dot(d, d) || 1e-9, b = 2 * V.dot(f, d), cc = V.dot(f, f) - r * r, disc = b * b - 4 * a * cc; if (disc < 0) return false;
  const s = Math.sqrt(disc), t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a); return (t1 >= 0 && t1 <= 1) || (t2 >= 0 && t2 <= 1) || (t1 < 0 && t2 > 1);
}

// ------------------------------------------------------------------ weapons
function addBullet(kind, pos, vel, team, o = {}) { G.bullets.push(Object.assign({ kind, x: pos[0], y: pos[1], z: pos[2], vx: vel[0], vy: vel[1], vz: vel[2], team, life: kind === 'mg' ? 1.3 : 6, dmg: 1, ox: pos[0], oy: pos[1], oz: pos[2], tr: kind === 'mg' }, o)); }
function fwdVec(a) { const cp = Math.cos(a.pitch); return [Math.sin(a.hdg) * cp, Math.sin(a.pitch), Math.cos(a.hdg) * cp]; }
function planeBasis(h, p, b) {
  const f = [Math.sin(h) * Math.cos(p), Math.sin(p), Math.cos(h) * Math.cos(p)], l0 = [Math.cos(h), 0, -Math.sin(h)], u0 = V.cross(f, l0), cb = Math.cos(b), sb = Math.sin(b);
  return { f, l: V.add(V.mul(l0, cb), V.mul(u0, sb)), u: V.sub(V.mul(u0, cb), V.mul(l0, sb)) };
}
function muzzlePos(a) { const B = planeBasis(a.hdg, a.pitch, a.bank), mz = MESH[a.meshKey || ('plane_' + a.type)].muzzle[a.gunSide ? 1 : 0]; a.gunSide ^= 1; return V.add(a.pos, V.add(V.add(V.mul(B.l, mz[0]), V.mul(B.u, mz[1])), V.mul(B.f, mz[2]))); }
function fireGun(a, spread, dmg, speed = 360) {
  const f = fwdVec(a), jx = rr(-spread, spread), jy = rr(-spread, spread), B = planeBasis(a.hdg, a.pitch, a.bank);
  const d = V.norm(V.add(V.add(f, V.mul(B.l, jx)), V.mul(B.u, jy)));
  const mz = muzzlePos(a); a.tc = (a.tc || 0) + 1; const tr = a.tc % 3 === 1; addBullet('mg', mz, V.add(V.mul(d, speed), a.vel), a.team, { dmg, src: a, tr, ox: mz[0], oy: mz[1], oz: mz[2] }); if (tr && (a.player || V.dist(a.pos, G.p.pos) < 700)) fx('flash', mz, .07, a.player ? 2.2 : 1.8); if (a.player || V.dist(a.pos, G.p.pos) < 500) snd('mg', a.pos);
}
function dropOrd(a, kind) {
  const S = a.spec; kind = kind || S.ord; if (!kind || !(a.ord[kind] > 0)) return false; a.ord[kind]--; const B = planeBasis(a.hdg, a.pitch, a.bank), f = B.f;
  if (kind === 'bomb') { addBullet('bomb', V.add(a.pos, V.mul(B.u, -1.6)), [a.vel[0], a.vel[1], a.vel[2]], a.team, { src: a, dmg: 75, life: 25 }); snd('bomb', a.pos); }
  else { a.rside = -(a.rside || 1); const o = V.add(a.pos, V.add(V.mul(B.f, 2.4), V.add(V.mul(B.l, a.rside * 2.2), V.mul(B.u, -.7)))); addBullet('rocket', o, V.add(V.mul(f, 150), a.vel), a.team, { src: a, dmg: 50, life: 3, smk: 0 }); fx('flash', o, .15, 4); snd('rocket', a.pos); }
  return true;
}
// Machine-gun rounds are tested against the actual shape of the aircraft (fuselage, wings, tailplane and fin as boxes), swept along the bullet's path.
function slabT(a, b, lo, hi) { let t0 = 0, t1 = 1; for (let i = 0; i < 3; i++) { const d = b[i] - a[i]; if (Math.abs(d) < 1e-9) { if (a[i] < lo[i] || a[i] > hi[i]) return null; } else { let u = (lo[i] - a[i]) / d, v = (hi[i] - a[i]) / d; if (u > v) { const t = u; u = v; v = t; } t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return null; } } return t0; }
function planeBoxes(e, pad) {
  const M = e.spec.mesh, L = M.len, fw = M.fw || M.fh * .8, fh = M.fh, half = M.span / 2, ch = M.chord, wz = L * .05, wy = ((M.wings || 2) - 1) * (M.gap || 1.2) / 2 + .25;
  return [[[-fw / 2 - pad, -fh / 2 - pad, -L / 2 - .1], [fw / 2 + pad, fh / 2 + pad, L / 2 + .5]], [[-half - pad, -wy - pad, wz - ch / 2 - pad], [half + pad, wy + pad, wz + ch / 2 + pad]], [[-Math.max(1, M.span * .2) - pad, -.3, -L / 2 - .1], [Math.max(1, M.span * .2) + pad, .3 + pad, -L / 2 + .9]], [[-.3, 0, -L / 2 - .1], [.3, 1.4, -L / 2 + 1]]];
}
function planeBoxHit(e, p0, p1, dt, pad) {
  const B = planeBasis(e.hdg, e.pitch, e.bank), v = e.vel || [0, 0, 0], a = [p0[0] - (e.pos[0] - v[0] * dt), p0[1] - (e.pos[1] - v[1] * dt), p0[2] - (e.pos[2] - v[2] * dt)], b = [p1[0] - e.pos[0], p1[1] - e.pos[1], p1[2] - e.pos[2]];
  const la = [V.dot(a, B.l), V.dot(a, B.u), V.dot(a, B.f)], lb = [V.dot(b, B.l), V.dot(b, B.u), V.dot(b, B.f)]; let best = null;
  for (const bx of planeBoxes(e, pad)) { const t = slabT(la, lb, bx[0], bx[1]); if (t != null && (best == null || t < best)) best = t; }
  if (best == null) return null; const lx = la[0] + (lb[0] - la[0]) * best, ly = la[1] + (lb[1] - la[1]) * best, lz = la[2] + (lb[2] - la[2]) * best;
  return [e.pos[0] + B.l[0] * lx + B.u[0] * ly + B.f[0] * lz, e.pos[1] + B.l[1] * lx + B.u[1] * ly + B.f[1] * lz, e.pos[2] + B.l[2] * lx + B.u[2] * ly + B.f[2] * lz];
}
function hitFeedback(e, pos) {
  const kill = !e.alive; (G.hm || (G.hm = [])).push({ t: G.t, pos: pos.slice(), kill }); if (G.hm.length > 8) G.hm.shift(); G.lastHit = { e, t: G.t, name: e.ent === 'air' ? e.spec.label : e.type.toUpperCase() };
  snd(kill ? 'ring' : 'tick'); if (kill && e.ent === 'air') say('Enemy aircraft down!', 1.8);
}
function updateBullets(dt) {
  const T = G.T, list = [...G.air, G.p];
  for (const b of G.bullets) {
    const p0 = [b.x, b.y, b.z]; if (b.kind === 'bomb') b.vy -= GRAV * dt; else if (b.kind === 'mg') b.vy -= 2.5 * dt; else if (b.kind === 'rocket') { b.vx *= 1 + .35 * dt; b.vz *= 1 + .35 * dt; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.life -= dt; const p1 = [b.x, b.y, b.z];
    if (b.kind === 'rocket') { b.smk -= dt; if (b.smk <= 0) { b.smk = .035; fx('smoke', p1, .9, 3.2, [rr(-.5, .5), .8, rr(-.5, .5)]); } }
    if (b.kind === 'bomb' && b.life < 24.9) { /* falling */ }
    if (b.kind === 'flak') { if (b.life <= 0) { fx('small_burst', p1, .6, 14); snd('pop', p1); for (const e of list) if (e.alive && !e.dying && e.team === 'ally' && V.dist(p1, e.pos) < 16) damage(e, 2.5 * (e.spec.bomber ? .3 : 1) * (1 - V.dist(p1, e.pos) / 16), null, p1); b.dead = true; } continue; }
    if (b.life <= 0) { if (b.kind === 'rocket') { boom(p1, false); } b.dead = true; continue; }
    const gh = T.height(b.x, b.z);
    if (b.y < gh) { b.dead = true; if (b.kind === 'bomb') { boom([b.x, gh + 2, b.z], true); blast([b.x, gh, b.z], 30, b.dmg, b.team, b.src); } else if (b.kind === 'rocket') { boom([b.x, gh + 1, b.z], false); blast([b.x, gh, b.z], 20, b.dmg, b.team, b.src); } else { fx('spark', [b.x, gh + .5, b.z], .3, 2.5); if (b.team === 'ally' && Math.random() < .5) fx('smoke', [b.x, gh + .8, b.z], .5, 2.2, [0, 1.5, 0]); } continue; }
    // plane hits
    if (b.kind !== 'bomb') for (const e of list) if (e.alive && !e.dying && e.team !== b.team) {
      let hp = null; if (b.kind === 'mg') { if (segHit(p0, p1, e.pos, e.spec.r + 3)) hp = planeBoxHit(e, p0, p1, dt, e.player ? [.1, .4, .9][G.skill] : [.9, .6, .4][G.skill]); } else if (segHit(p0, p1, e.pos, e.spec.r)) hp = p1;
      if (!hp) continue;
      b.dead = true; if (b.kind === 'mg') { damage(e, b.dmg, b.src, hp); fx('spark', hp, .3, 2.5); if (e.player) snd('hit'); else if (b.src && b.src.player) hitFeedback(e, hp); } else { boom(p1, false); blast(p1, 20, b.dmg, b.team, b.src); } break;
    }
    if (b.dead) continue;
    for (const e of G.gr) if (e.alive && e.gd.r > 0 && e.team !== b.team && e.team !== 'neutral') {
      const c = [e.pos[0], e.pos[1] + e.gd.cy, e.pos[2]];
      if (segHit(p0, p1, c, e.gd.r * (b.kind === 'bomb' ? .8 : 1))) {
        b.dead = true; if (b.kind === 'mg') { damage(e, (e.type === 'factory' || e.type === 'depot') ? .25 : 1, b.src); fx('spark', p1, .3, 2.5); if (b.src && b.src.player) hitFeedback(e, p1); } else if (b.kind === 'bomb') { boom(p1, true); blast(p1, 30, b.dmg, b.team, b.src); } else { boom(p1, false); blast(p1, 20, b.dmg, b.team, b.src); } break;
      }
    }
  }
  G.bullets = G.bullets.filter(b => !b.dead);
}

// ------------------------------------------------------------------ part damage -> handling (player and AI alike)
const DFX0 = { vmax: 1, roll: 1, pitch: 1, turn: 1, stall: 1, drift: 0, asym: 0, sink: 0, trim: 0 };
function dfx(p) {
  const Z = p.dz; if (!Z) return DFX0; const eng = Z.eng || 0, wl = Z.wl || 0, wr = Z.wr || 0, tail = Z.tail || 0, fus = Z.fus || 0, wa = (wl + wr) / 2;
  return { vmax: eng > .95 ? .3 : 1 - .55 * Math.pow(eng, 1.2), roll: (1 - .5 * wa) * (1 - .25 * fus), pitch: (1 - .65 * tail) * (1 - .2 * fus), turn: 1 - .25 * wa - .25 * tail, stall: 1 + .22 * wa + .1 * fus, drift: (wr - wl) * .9, asym: wl - wr, sink: wa * 5 + fus * 2, trim: tail * .16 };
}
function dmgSmoke(a, dt) { const Z = a.dz; if (!Z || !a.alive) return; const worst = Math.max(Z.eng || 0, Z.wl || 0, Z.wr || 0, Z.tail || 0); if (worst > .5 && !(a.hp < a.maxhp * .5)) smokeTrail(a, dt, Z.eng > .8); }

// ------------------------------------------------------------------ flight model (shared by player and AI)
function flapAmt(p) { return p.cs ? clamp(p.cs.flap / .8, 0, 1) : 0; }
function flight(p, dt) {
  const S = p.spec, T = G.T, free = !!p.player;
  if (p.onGround) return groundRoll(p, dt);
  const X = dfx(p), stallV = S.stall * (1 - .14 * flapAmt(p)) * X.stall, auth = free ? clamp((p.speed - stallV * .55) / (stallV * .5), .2, 1) : 1;
  const br0 = p.bankRate * auth * X.roll * (p.player ? 1 : SKI.roll[G.skill]), br = (X.asym ? br0 * (br0 * X.asym < 0 ? 1 + .25 * Math.abs(X.asym) : 1 - .5 * Math.abs(X.asym)) : br0) + X.drift, pr = p.pitchRate * auth * X.pitch - X.trim, vmaxEff = Math.max(S.vmax * X.vmax, stallV * .9);
  p.bank = free ? wrapPi(p.bank + br * dt) : clamp(p.bank + br * dt, -1.45, 1.45);
  const cb = Math.cos(p.bank), sb = Math.sin(p.bank), v = Math.max(p.speed, 15);
  p.pitch = free ? wrapPi(p.pitch + pr * cb * dt) : clamp(p.pitch + pr * cb * dt, -1.45, 1.45);
  const cp = Math.cos(p.pitch), cps = Math.abs(cp) < .4 ? (cp < 0 ? -.4 : .4) : cp, tl = free ? sb / Math.max(.38, cb) : Math.tan(clamp(p.bank, -1.2, 1.2)), yw = (p.yawS || 0) * .55 * auth;
  p.hdg = wrapPi(p.hdg + (-GRAV * tl / v * S.turn * .9 * X.turn * (p.player ? 1 : SKI.turn[G.skill]) - pr * sb / cps + yw * cb) * dt);
  if (yw) p.pitch = wrapPi(p.pitch + yw * sb * dt);
  const vt = lerp(stallV * 1.1, vmaxEff, p.thr) * (p.boost ? 1.5 : 1);
  p.speed = clamp(p.speed + ((vt - p.speed) * .5 - GRAV * .9 * Math.sin(p.pitch) - (free ? Math.abs(pr) * .035 * p.speed + Math.abs(yw) * .02 * p.speed : Math.abs(pr) * (p.player ? .02 : .04) * p.speed)) * dt, 0, S.vmax * 1.6);
  let sink = (1 - clamp(p.speed / (stallV * 1.6), 0, 1)) ** 2 * S.cruise * .5 + X.sink * clamp(p.speed / S.cruise, .4, 1); p.stalled = p.speed < stallV && !p.onGround; p.stallWarn = p.speed < stallV * 1.2;
  if (p.stalled) {
    const k = 1 - p.speed / stallV;
    if (free) { const d = wrapPi(-1.25 - p.pitch); p.pitch = wrapPi(p.pitch + Math.sign(d) * Math.min(Math.abs(d), (.6 + 1.5 * k) * dt)); if (!p.stallSide) p.stallSide = Math.random() < .5 ? -1 : 1; p.bank = wrapPi(p.bank + p.stallSide * (.5 + 1.4 * k) * dt); }
    else p.pitch -= (.5 + 1.2 * k) * dt;
    sink += k * 20;
  } else p.stallSide = 0;
  if (free && p.stallWarn && p.player) G.cam.shake = Math.max(G.cam.shake, p.stalled ? .55 : .2);
  const ceil = G.ceil || 700; if (p.pos[1] > ceil) p.pitch = free ? wrapPi(p.pitch - (p.pos[1] - ceil) * .004 * dt * 10 * Math.sign(Math.cos(p.pitch) || 1)) : p.pitch - (p.pos[1] - ceil) * .004 * dt * 10;
  const cp2 = Math.cos(p.pitch); p.vel = [Math.sin(p.hdg) * cp2 * p.speed, Math.sin(p.pitch) * p.speed - sink, Math.cos(p.hdg) * cp2 * p.speed];
  for (let i = 0; i < 3; i++) p.pos[i] += p.vel[i] * dt;
  const gh = T.height(p.pos[0], p.pos[2]);
  if (p.pos[1] < gh + 1.3) {
    const level = Math.abs(p.bank) < .35 && p.pitch > -.2 && p.pitch < .5;
    if (p.vel[1] > -5.5 && level) { p.onGround = true; p.pos[1] = gh + 1.3; if (p.player) say('Touchdown. Throttle back to stop.', 2.5); }
    else { p.pos[1] = gh + 1.3; crash(p); }
  }
}
function groundRoll(p, dt) {
  const S = p.spec, T = G.T, steer = p.player ? clamp(p.steer - (p.yawS || 0), -1, 1) : clamp(p.tBank, -1, 1) * .6;
  p.bank *= Math.exp(-3 * dt); p.hdg = wrapPi(p.hdg - steer * .45 * clamp(p.speed / 14, 0, 1) * dt); p.stalled = false; p.stallWarn = false;
  const target = p.thr * S.vmax * .9; if (p.speed < target) p.speed += (target - p.speed) * .1 * dt + 1.2 * dt * (p.thr > .2 ? 1 : 0); else p.speed -= 4 * dt;
  if (p.thr < .05) p.speed = Math.max(0, p.speed - 7 * dt); p.speed = Math.max(0, p.speed);
  const f = [Math.sin(p.hdg), Math.cos(p.hdg)]; p.pos[0] += f[0] * p.speed * dt; p.pos[2] += f[1] * p.speed * dt;
  const gh = T.height(p.pos[0], p.pos[2]), ah = T.height(p.pos[0] + f[0] * 5, p.pos[2] + f[1] * 5), tp = Math.atan2(ah - gh, 5); p.pos[1] = gh + 1.3;
  // rotation: the nose can only come up gradually once the wings are flying
  const vr = p.speed / S.stall, cap = vr > 1 ? .5 : vr > .8 ? .1 + (vr - .8) * 2 : .04;
  if (p.pitchRate > .05 && vr > .5) p.pitch = Math.max(tp, Math.min(p.pitch + p.pitchRate * .55 * dt, cap));
  else if (p.pitchRate < -.05) p.pitch = Math.max(tp - .05, p.pitch + p.pitchRate * .6 * dt);
  else p.pitch = lerp(p.pitch, tp, 1 - Math.exp(-2.5 * dt));
  if (p.player && vr > 1.2 && p.pitchRate > -.05 && p.pitch < .12) p.pitch = Math.min(.12, p.pitch + .35 * dt); // gentle auto-rotation well above stall speed
  p.vel = [f[0] * p.speed, 0, f[1] * p.speed];
  if (p.pitch > .1 && p.speed > S.stall * 1.04 * (1 - .14 * flapAmt(p))) { p.onGround = false; p.liftT = 0; }
}
function crash(p) { if (!p.alive) { return; } p.hp = 0; p.alive = false; p.dying = true; p.crashed = true; const gs = G.gs[p.grp]; if (gs) gs.dead++; boom(V.add(p.pos, [0, 2, 0]), true, 1.3); if (p.player) { G.state = 'dying'; G.endT = 0; say('You crashed!', 4); } else p.gone = true; }
function fall(p, dt) {
  p.dyT += dt; p.vel[1] -= 16 * dt; p.vel[0] *= 1 - .15 * dt; p.vel[2] *= 1 - .15 * dt; for (let i = 0; i < 3; i++) p.pos[i] += p.vel[i] * dt;
  p.pitch = clamp(p.pitch - .9 * dt, -1.3, 1.3); p.bank += (p.hdg > 0 ? 1 : -1) * 1.8 * dt; p.speed = Math.hypot(p.vel[0], p.vel[2]);
  smokeTrail(p, dt, true);
  if (p.pos[1] < G.T.height(p.pos[0], p.pos[2]) + 1 || p.dyT > 8) { if (!p.crashed) { p.crashed = true; boom(V.add(p.pos, [0, 2, 0]), true, p.spec.bomber ? 1.6 : 1.1); } p.gone = true; }
}
function smokeTrail(p, dt, fire) { p.smokeT -= dt; if (p.smokeT > 0) return; p.smokeT = fire ? .045 : .09; const B = planeBasis(p.hdg, p.pitch, p.bank); const pos = V.add(p.pos, V.mul(B.f, p.spec.bomber ? 1 : 2.2)); fx('smoke', pos, 1.1, fire ? 8 : 5, [rr(-1, 1), 2.5, rr(-1, 1)]); if (fire) fx('fire', pos, .35, 4); }

// ------------------------------------------------------------------ AI
// Enemy senses: like the player they only SEE what is in front of them (a forward cone, limited range). Out of sight they only have a rough
// radar fix (stale, with an error radius) and a short memory of where you were heading. Tune the numbers per skill level here [easy, normal, hard].
const SENSE = { half: [1.2, 1.4, 1.55], range: [800, 1000, 1200], radarErr: [350, 250, 160], radarEvery: [6, 4.5, 3], radarR: 1500, mem: [5, 8, 11], react: [4, 2.6, 1.4] };
function canSee(a, e) {
  if (e.player && a.ai && a.ai.glance > 0) return true; // just got shot at / sensed someone on his tail: he looks round
  const r = V.sub(e.pos, a.pos), d = V.len(r); if (d < 1) return true; if (d > SENSE.range[G.skill]) return false;
  return V.dot(r, fwdVec(a)) / d > Math.cos(SENSE.half[G.skill]);
}
function foes(a, maxD, airOnly, vis) { let best = null, bd = maxD; for (const e of [...G.air, G.p]) { if (e === a || !e.alive || e.dying || !e.active || !hostile(a, e)) continue; if (vis && !canSee(a, e)) continue; let d = V.dist(a.pos, e.pos); if (e.player && a.team === 'enemy') d *= .8; else if (e.spec && e.spec.bomber && a.team === 'enemy' && a.ai && a.ai.mode === 'hunt') d *= .6; if (d < bd) { bd = d; best = e; } } return best; }
function steerTo(a, tx, ty, tz) {
  const dx = tx - a.pos[0], dz = tz - a.pos[2], dy = ty - a.pos[1], hd = Math.hypot(dx, dz);
  a.err = wrapPi(Math.atan2(dx, dz) - a.hdg); a.tBank = clamp(-a.err * 1.9, -1.2, 1.2); a.tPitch = clamp(Math.atan2(dy, Math.max(hd, 40)), -.8, .9); a.dist = Math.hypot(hd, dy);
}
function guard(a) {
  const T = G.T, f = [Math.sin(a.hdg), Math.cos(a.hdg)], ah = Math.max(T.height(a.pos[0] + f[0] * 100, a.pos[2] + f[1] * 100), T.height(a.pos[0] + f[0] * 40, a.pos[2] + f[1] * 40), T.height(a.pos[0], a.pos[2])), clr = a.pos[1] - ah;
  if (clr < 70) { a.tPitch = Math.max(a.tPitch, .35 + (70 - clr) / 70 * .55); a.tBank *= .35; a.thr = 1; }
  if (a.pos[1] > 600) a.tPitch = Math.min(a.tPitch, -.2);
  if (Math.abs(a.pos[0]) > WS - 250 || Math.abs(a.pos[2]) > WS - 250) { const e = wrapPi(Math.atan2(-a.pos[0], -a.pos[2]) - a.hdg); a.tBank = clamp(-e * 1.9, -1.2, 1.2); }
}
function autopilot(a) {
  const S = a.spec; a.bankRate = clamp((a.tBank - a.bank) * 3, -S.roll, S.roll); let q = clamp((a.tPitch - a.pitch) * 2.5, -S.pr, S.pr);
  if (Math.abs(a.err) > .4 && Math.abs(a.bank) > .7 && a.tPitch > a.pitch - .25) q = Math.max(q, S.pr * .55 * Math.min(1, Math.abs(a.err))); if (a.pitch > .5) q = Math.min(q, 0); a.pitchRate = q;
}
function aiFire(a, tgt, dt, range, spread) {
  a.burstT -= dt; if (a.burstT <= 0) { a.burstOn = !a.burstOn; a.burstT = a.burstOn ? rr(.6, 1.1) : rr(.9, 2) * (1.5 - G.diff * .6); }
  const aligned = Math.abs(a.err) < .13 && Math.abs(a.tPitch - a.pitch) < .2 && a.dist < range;
  a.gunCd -= dt; if (a.burstOn && aligned && a.gunCd <= 0) { a.gunCd = .11; fireGun(a, spread, (a.isBaron ? 1 : .65) * SKI.inn[G.skill], 340); }
}
// What an enemy hunter currently believes about its target: the real aircraft if it can see it, otherwise a "ghost" at the last known
// (or radar-estimated) position, otherwise nothing (-> back to patrol).
function perceive(a, dt) {
  const ai = a.ai, k = G.skill, P = G.p; ai.glance = Math.max(0, (ai.glance || 0) - dt);
  if (a.hurtT > 0 && P.alive && V.dist(a.pos, P.pos) < 700) ai.glance = 2;
  const f = foes(a, 1700, false, true);
  if (f) { ai.mem = { e: f, pos: f.pos.slice(), vel: f.vel.slice(), t: 0 }; ai.alertT = 0; return f; }
  if (P.alive && !P.dying && P.active) {
    const d = V.dist(a.pos, P.pos);
    // somebody sitting unseen in the blind zone close behind: after a reaction time he notices (hears the guns, sees tracer) and breaks
    if (d < 380) { ai.alertT = (ai.alertT || 0) + dt; if (ai.alertT > SENSE.react[k]) { ai.alertT = 0; ai.glance = 1.6; ai.breakT = 2.5; ai.jink *= -1; } } else ai.alertT = Math.max(0, (ai.alertT || 0) - dt);
    // radar: a rough, periodic fix on where you are, never exact
    ai.radarT = (ai.radarT || 0) - dt;
    if (d < SENSE.radarR && ai.radarT <= 0) { ai.radarT = SENSE.radarEvery[k] * rr(.8, 1.2); const er = SENSE.radarErr[k]; ai.mem = { e: P, pos: [P.pos[0] + rr(-er, er), P.pos[1] + rr(-er * .4, er * .4), P.pos[2] + rr(-er, er)], vel: P.vel.slice(), t: 0 }; }
  }
  const m = ai.mem; if (!m) return null; m.t += dt; if (m.t > SENSE.mem[k] || !m.e.alive || m.e.dying) { ai.mem = null; return null; }
  const g = ai.ghost || (ai.ghost = { ghost: true, alive: true, vel: [0, 0, 0], pos: [0, 0, 0] }), ex = Math.min(m.t, 3);
  g.player = !!m.e.player; g.spec = m.e.spec; g.vel = m.vel; g.pos = [m.pos[0] + m.vel[0] * ex, m.pos[1] + m.vel[1] * ex, m.pos[2] + m.vel[2] * ex];
  return g;
}
function updateAI(a, dt) {
  const S = a.spec, ai = a.ai; ai.t -= dt; a.hurtT = Math.max(0, a.hurtT - dt);
  if (ai.mode === 'route') {
    const wp = ai.route[ai.wp]; if (!wp) { a.escaped = true; a.gone = true; const gs = G.gs[a.grp]; if (gs) gs.escaped++; return; }
    steerTo(a, wp[0], ai.alt || 230 + (a.alive ? 0 : 0), wp[1]); a.tBank = clamp(a.tBank, -.6, .6); a.tPitch = clamp((230 - a.pos[1]) * .012, -.15, .2); a.thr = .6;
    if (hdist(a.pos, [wp[0], 0, wp[1]]) < 140) ai.wp++;
    if (ai.bombs && !ai.bombed && hdist(a.pos, [ai.bombs.x, 0, ai.bombs.z]) < 150) { ai.bombed = true; for (const e of G.gr) if (e.alive && e.team === 'enemy' && e.gd.r > 0 && hdist(e.pos, [ai.bombs.x, 0, ai.bombs.z]) < 120) { damage(e, 45, a); } for (let i = 0; i < 2; i++) addBullet('bomb', V.add(a.pos, [rr(-3, 3), -2, rr(-3, 3)]), a.vel.slice(), 'ally', { src: a, dmg: 75, life: 25 }); }
    const f = foes(a, 480, true); if (f) { const sv = [a.err, a.dist, a.tBank, a.tPitch]; steerTo(a, f.pos[0], f.pos[1], f.pos[2]); const e2 = a.err; a.err = Math.abs(e2) < 1.1 ? 0 : 9; a.dist = V.dist(a.pos, f.pos); aiFire(a, f, dt, 450, .07); [a.err, a.dist, a.tBank, a.tPitch] = sv; }
  } else if (ai.mode === 'wingman') {
    const f = foes(a, 900, true), P = G.p;
    if (f) { steerTo(a, f.pos[0] + f.vel[0] * .5, f.pos[1], f.pos[2] + f.vel[2] * .5); a.thr = clamp(.5 + (a.dist - 150) / 400, .45, 1); aiFire(a, f, dt, 350, .04); }
    else { const B = planeBasis(P.hdg, 0, 0), side = ai.slot ? 1 : -1, tp = V.add(P.pos, V.add(V.mul(B.l, side * 35), V.mul(B.f, -25))); steerTo(a, tp[0], tp[1], tp[2]); a.thr = clamp(.55 + (a.dist - 30) / 120, .3, 1); }
  } else { // hunt / patrol
    if (ai.transit && ai.transit.t > 0) { // arriving from far off: fly to the contact point, engage anything that gets close on the way
      ai.transit.t -= dt; const tr = ai.transit, near = foes(a, 650, false, a.team === 'enemy');
      if (!near && hdist(a.pos, [tr.x, 0, tr.z]) > 220) { steerTo(a, tr.x, tr.y, tr.z); a.tBank = clamp(a.tBank, -.7, .7); a.thr = .9; guard(a); autopilot(a); return; }
      tr.t = 0;
    }
    const f = a.team === 'enemy' ? perceive(a, dt) : foes(a, 1700, false);
    if (a.hurtT > 0 && a.alive && Math.random() < .02) ai.jink *= -1;
    ai.breakT = Math.max(0, (ai.breakT || 0) - dt);
    if (f && ai.breakT > 0) { steerTo(a, f.pos[0], f.pos[1] + 40, f.pos[2]); a.tBank = ai.jink * 1.05; a.tPitch = .3; a.thr = 1; guard(a); autopilot(a); return; }
    if (f) {
      // the AI reads where you are going a moment late, so a hard break or a sudden change of speed throws its aim off
      if (ai.lvf !== f) { ai.lvf = f; ai.lv = f.vel.slice(); } const kl = 1 - Math.exp(-dt / ((.75 - .45 * G.diff) * SKI.lag[G.skill])); for (let i = 0; i < 3; i++) ai.lv[i] += (f.vel[i] - ai.lv[i]) * kl;
      const lead = a.dist ? a.dist / 340 : .5; steerTo(a, f.pos[0] + ai.lv[0] * lead * .8, f.pos[1] + ai.lv[1] * lead * .8, f.pos[2] + ai.lv[2] * lead * .8);
      if (f.player && !f.ghost && a.dist < 450 && Math.abs(a.err) < .35) { ai.tailT = (ai.tailT || 0) + dt; if (ai.tailT > SKI.tail[G.skill] + ai.slot * 1.3) { ai.breakT = 3.2; ai.tailT = 0; ai.jink *= -1; } } else ai.tailT = Math.max(0, (ai.tailT || 0) - 2 * dt);
      if (a.hurtT > 0 && a.dist > 200) a.tBank = ai.jink * 1.1; a.thr = clamp(.55 + (a.dist - 120) / 300, .5, 1);
      if (S.bomber) { a.tBank = clamp(a.tBank, -.5, .5); } else if (a.dist < 90 && Math.abs(a.err) < .5) { a.tPitch = clamp(a.tPitch + .5, -.5, .9); a.tBank = ai.jink * 1; } // overshoot: break
      if (!f.ghost) aiFire(a, f, dt, 380, .05 - .02 * G.diff); // no shooting at a position he cannot actually see
    } else { if (ai.t < 0) { ai.t = rr(8, 16); ai.wp = [ai.home[0] + rr(-600, 600), rr(150, 300), ai.home[1] + rr(-600, 600)]; } const w = ai.wp || [ai.home[0], 220, ai.home[1]]; steerTo(a, w[0], w[1], w[2]); a.thr = .55; }
  }
  guard(a); autopilot(a);
}

// ------------------------------------------------------------------ ground AI
function updateGround(e, dt) {
  e.t += dt; e.hurtT = Math.max(0, e.hurtT - dt); const P = G.p;
  if (!e.alive) { e.deadT += dt; return; }
  if (e.type === 'pilot' || e.type === 'ring' || e.type === 'balloon') { if (e.type === 'balloon') { e.pos[1] += Math.sin(e.t * .8) * .04; } return; }
  if (e.type === 'truck' && e.moving) { const f = [Math.sin(e.hdg), Math.cos(e.hdg)]; e.pos[0] += f[0] * 6 * dt; e.pos[2] += f[1] * 6 * dt; e.pos[1] = G.T.height(e.pos[0], e.pos[2]); if (Math.abs(e.pos[0]) > WS - 200 || Math.abs(e.pos[2]) > WS - 200) e.hdg += Math.PI; }
  if (e.type === 'tank' && !e.fixed) { if (e.t % 40 < 20) { const f = [Math.sin(e.hdg), Math.cos(e.hdg)]; e.pos[0] += f[0] * 2.2 * dt; e.pos[2] += f[1] * 2.2 * dt; e.pos[1] = G.T.height(e.pos[0], e.pos[2]); } }
  if (e.type === 'aa' || e.type === 'tank') {
    const tg = [G.p, ...G.air.filter(a => a.team === 'ally' && a.alive && !a.dying)].filter(x => x.alive && !x.dying).sort((a, b) => V.dist(a.pos, e.pos) - V.dist(b.pos, e.pos))[0];
    if (tg) {
      const d = V.dist(e.pos, tg.pos), lead = d / 300, tp = V.add(tg.pos, V.mul(tg.vel, lead)); e.yaw = Math.atan2(tp[0] - e.pos[0], tp[2] - e.pos[2]); e.gp = Math.atan2(tp[1] - e.pos[1] - 2, Math.hypot(tp[0] - e.pos[0], tp[2] - e.pos[2]));
      const range = e.type === 'aa' ? 1000 : 600; e.cd -= dt;
      if (d < range && e.cd <= 0 && tg.pos[1] - e.pos[1] > 8) {
        const inacc = 14 + d * .03 - 6 * G.diff;
        if (e.type === 'aa') { const aim = V.add(tp, [rr(-inacc, inacc), rr(-inacc, inacc), rr(-inacc, inacc)]), dir = V.norm(V.sub(aim, V.add(e.pos, [0, 2, 0]))); addBullet('flak', V.add(e.pos, [0, 2, 0]), V.mul(dir, 300), 'enemy', { life: V.dist(aim, e.pos) / 300 }); e.cd = 2.1 - .8 * G.diff; e.flash = .15; snd('flak', e.pos); fx('flash', V.add(e.pos, V.mul(dir, 3)), .15, 3); }
        else { for (let i = 0; i < 4; i++) { const dir = V.norm(V.add(V.sub(tp, V.add(e.pos, [0, 2, 0])), [rr(-inacc, inacc), rr(-inacc, inacc), rr(-inacc, inacc)])); addBullet('mg', V.add(e.pos, [0, 2.4, 0]), V.mul(dir, 330), 'enemy', { dmg: 1 }); } e.cd = 2.4 - G.diff * .8; e.flash = .15; snd('mg', e.pos); }
      }
    }
  }
}
function smokersUpdate(dt) { for (const s of G.smokers) { s.t += dt; s.n = (s.n || 0) - dt; if (s.n <= 0 && s.t < (s.big ? 40 : 14)) { s.n = s.big ? .22 : .4; fx('smoke', V.add(s.pos, [rr(-2, 2), 3, rr(-2, 2)]), 2.2, s.big ? 20 : 9, [rr(-1, 1) + 2, 7, rr(-1, 1)]); if (s.big && s.t < 25) fx('fire', V.add(s.pos, [rr(-6, 6), 5, rr(-4, 4)]), .35, 7); } } G.smokers = G.smokers.filter(s => s.t < 40); }

// ------------------------------------------------------------------ player control
const CTL = { sens: 1 }; try { CTL.sens = clamp(+localStorage.getItem('redace3d.sens') || 1, .4, 1.6); } catch (_) { }
function playerControl(p, dt) {
  const k = D.keys, S = p.spec, Z = p.dz || {};
  if (k.ShiftLeft || k.ShiftRight) p.thr += .4 * dt; if (k.KeyZ) p.thr -= .4 * dt; p.thr = clamp(p.thr + D.wheel * .0004, 0, 1); D.wheel = 0;
  const rollIn = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0), mx = D.locked ? D.mx : 0, inDir = rollIn || Math.sign(mx);
  // control feel: a sensitivity setting (, and . keys), and fine aim while Ctrl is held
  if (D.pressed.Comma) CTL.sens = Math.max(.4, CTL.sens - .15); if (D.pressed.Period) CTL.sens = Math.min(1.6, CTL.sens + .15); if (D.pressed.Comma || D.pressed.Period) { say('Control sensitivity ' + Math.round(CTL.sens * 100) + '%', 1.2); try { localStorage.setItem('redace3d.sens', CTL.sens); } catch (_) { } }
  // fine aim: hold Ctrl (or F). It lets go by itself when the ground is close ahead, so it can never stop you pulling out of a dive.
  let fine = (k.ControlLeft || k.ControlRight || k.KeyF) ? .5 : 1;
  { const agl = p.pos[1] - G.T.height(p.pos[0], p.pos[2]), vy = p.vel ? p.vel[1] : 0; if (!p.onGround && (agl < 60 || (vy < -2 && agl / -vy < 4.5))) fine = 1; }
  p.fine = (p.fine || 1) + (fine - (p.fine || 1)) * Math.min(1, dt * 6); const sens = CTL.sens * p.fine;
  if (D.locked) { p.bankCmd += D.mx * .0045 * sens; p.stickY += D.my * .006 * sens; } D.mx = D.my = 0;
  if (rollIn) p.bankCmd += rollIn * 1.25 * sens * dt; else if (!D.locked && !p.rolling) p.bankCmd *= Math.exp(-1.4 * dt);
  if (k.KeyS) p.stickY = Math.min(1, p.stickY + 3.2 * sens * dt); if (k.KeyW) p.stickY = Math.max(-1, p.stickY - 3.2 * sens * dt);
  // holding a roll past the bank limit turns into a full roll
  const lim = 1.35;
  if (inDir && Math.abs(p.bankCmd) >= lim - .01 && Math.sign(p.bankCmd) === inDir) p.rollT = (p.rollT || 0) + dt; else if (!p.rolling) p.rollT = 0;
  if ((p.rollT || 0) > .3 && inDir) p.rolling = inDir;
  if (p.rolling) { if (!inDir || inDir !== p.rolling) { p.rolling = 0; p.rollT = 0; p.bankCmd = wrapPi(p.bank); if (Math.abs(p.bankCmd) > lim && !D.locked) p.bankCmd = p.bankCmd; } else p.bankCmd = wrapPi(p.bank + p.rolling * 1.25); }
  else p.bankCmd = Math.abs(p.bank) > lim + .2 ? clamp(p.bankCmd, -Math.PI, Math.PI) : clamp(p.bankCmd, -lim, lim);
  p.stickY = clamp(p.stickY, -1, 1); p.steer = clamp(p.bankCmd / lim, -1, 1);
  const wd = 1, td = 1;
  p.bankRate = clamp(wrapPi(p.bankCmd - p.bank) * 4, -S.roll * wd, S.roll * wd); p.pitchRate = Math.sign(p.stickY) * Math.pow(Math.abs(p.stickY), 2.1) * S.pr * td; if (!k.KeyW && !k.KeyS) p.stickY *= Math.exp(-6 * dt);
  const yt = (k.KeyQ ? 1 : 0) - (k.KeyE ? 1 : 0); p.yawS = (p.yawS || 0) + (yt - (p.yawS || 0)) * Math.min(1, dt * 7);
  p.boost = !!(G.cheat.booster && k.KeyT);
  p.gunCd -= dt; if ((k.Space || D.lb) && p.gunCd <= 0) { p.gunCd = 1 / 12; fireGun(p, .012, SKI.out[G.skill], 380); }
  p.ordCd = (p.ordCd || 0) - dt;
  const tryOrd = (kind) => { if (G.cheat.unlimited) p.ord[kind] = Math.max(p.ord[kind] || 0, 2); if (dropOrd(p, kind)) p.ordCd = kind === 'bomb' ? .45 : .3; else { say(p.maxOrd[kind] ? 'Out of ' + (kind === 'bomb' ? 'bombs' : 'rockets') : 'No ' + (kind === 'bomb' ? 'bombs' : 'rockets') + ' loaded', 1.5); p.ordCd = 1; } };
  if (p.ordCd <= 0) { if (k.KeyB || D.rb) tryOrd('bomb'); else if (k.KeyX || k.KeyR || D.mb) tryOrd('rocket'); }
  if (D.pressed.KeyV) p.flapMode = ((p.flapMode || 0) + 1) % 4; if (D.pressed.KeyG) p.gearMode = ((p.gearMode || 0) + 1) % 3;
}
function botControl(p, dt) {
  // test autopilot: hunt foes, else attack mission targets
  const S = p.spec;
  const lo = G.m.objectives.find(o => o.type === 'land' && !objDone(o)), others = G.m.objectives.filter(o => o !== lo && o.type !== 'protect').every(objDone);
  if (lo && others && G.flags.takeoff) {  // landing approach
    const af = G.airfield, rh = af.hdg, fx = Math.sin(rh), fz = Math.cos(rh), rx = p.pos[0] - af.x, rz = p.pos[2] - af.z, along = rx * fx + rz * fz, side = rx * fz - rz * fx;
    const aim = along < -900 ? -300 : -120, tx = af.x + fx * (along < -150 ? aim : 120) + fz * side * .0, tz = af.z + fz * (along < -150 ? aim : 120);
    steerTo(p, tx, 0, tz); const d = Math.hypot(tx - p.pos[0], tz - p.pos[2]), gh = G.T.height(p.pos[0], p.pos[2]), alt = p.pos[1] - gh;
    const want = clamp(d * .09, 3, 220); p.tPitch = clamp((want - alt) * .02, -.18, .3); if (d < 160) p.tBank = clamp(wrapPi(rh - p.hdg) * -1.2, -.3, .3) * 1;
    p.thr = alt < 25 ? .2 : .4; if (alt < 2.5) { p.tPitch = Math.max(p.tPitch, 0); p.thr = 0; } else if (alt < 14) p.tPitch = Math.min(p.tPitch, -.05); if (d > 700) guard(p); if (alt < 40 && d < 400) p.tPitch = clamp((want - alt) * .02, -.12, .2);
    if (p.onGround) { p.thr = 0; p.tBank = 0; } autopilot(p); return;
  }
  let tgt = foes(p, 1500, true), mode = 'air';
  if (!tgt) { const obj = G.m.objectives.find(o => !objDone(o) && o.g); const ids = obj ? (Array.isArray(obj.g) ? obj.g : [obj.g]) : []; let best = null, bd = 1e9; for (const id of ids) for (const e of G.gs[id].ents) if (e.alive && !e.rescued && !e.passed) { const d = V.dist(p.pos, e.pos); if (d < bd) { bd = d; best = e; } } if (best) { tgt = best; mode = 'ground'; } }
  p.thr = .7; if (!tgt) { p.tBank = .4; p.tPitch = 0; p.err = 0; autopilot(p); return; }
  if (mode === 'air') { steerTo(p, tgt.pos[0] + tgt.vel[0] * .4, tgt.pos[1] + tgt.vel[1] * .4, tgt.pos[2] + tgt.vel[2] * .4); }
  else if (tgt.type === 'ring') { steerTo(p, tgt.pos[0], tgt.pos[1], tgt.pos[2]); if (p.dist < 190 && Math.abs(p.err) > .6) { p.tBank = 0; p.tPitch = clamp(p.tPitch, -.12, .12); } }
  else { const hd = hdist(p.pos, tgt.pos), big = tgt.type === 'factory' || tgt.type === 'depot', cy = tgt.pos[1] + (tgt.gd ? tgt.gd.cy : 0); steerTo(p, tgt.pos[0], cy + (hd > 400 ? 45 : 0) + (big ? 30 : 0), tgt.pos[2]); if (hd < 420 && !big) p.tPitch = clamp(Math.atan2(cy - p.pos[1], hd), -.45, .12); if (big && hd < 500) p.tPitch = clamp(Math.atan2(cy + 25 - p.pos[1], hd), -.2, .1); }
  guard(p); autopilot(p); p.gunCd -= dt; p.ordCd = (p.ordCd || 0) - dt;
  const d = V.dist(p.pos, tgt.pos); if (Math.abs(p.err) < .1 && Math.abs(p.tPitch - p.pitch) < .09 && d < (mode === 'air' ? 380 : 420) && p.gunCd <= 0 && !(tgt.type === 'factory' || tgt.type === 'depot')) { p.gunCd = 1 / 12; fireGun(p, .012, 1, 380); }
  if (mode === 'ground' && S.ord && tgt.type !== 'balloon') { const hd = hdist(p.pos, tgt.pos), tfall = Math.sqrt(2 * Math.max(p.pos[1] - tgt.pos[1], 5) / GRAV), lead = Math.hypot(p.vel[0], p.vel[2]) * (S.ord === 'bomb' ? tfall : 0) + (S.ord === 'rocket' ? 250 : 0); if (p.ordCd <= 0 && hd < lead + 25 && hd > lead - 60 && Math.abs(p.err) < .3 && p.ord[S.ord] > 0) { dropOrd(p); p.ordCd = .6; } }
}

// ------------------------------------------------------------------ objectives
function objDone(o) {
  const s = o.g ? groupStat(o.g) : null;
  switch (o.type) { case 'destroy': return s.n > 0 && s.dead / s.n >= (o.pct || 1) - 1e-6; case 'protect': return G.state === 'play' ? false : true; case 'rings': return s.passed >= s.n; case 'takeoff': return G.flags.takeoff; case 'land': return G.flags.land; case 'pickup': return s.rescued >= s.n; }
  return false;
}
function objFailed(o) {
  const s = o.g ? groupStat(o.g) : null;
  if (o.type === 'destroy') { const possible = s.n - s.escaped; return possible / s.n < (o.pct || 1) - 1e-6; }
  if (o.type === 'protect') { return (s.n - s.dead) / s.n < (o.pct || .5) - 1e-6; }
  return false;
}
function updateObjectives(dt) {
  const m = G.m, p = G.p, T = G.T;
  if (!G.flags.takeoff && !p.onGround && p.pos[1] - T.height(p.pos[0], p.pos[2]) > 25 && p.alive) { G.flags.takeoff = true; if (m.start.runway) say('Airborne!', 2); }
  if (m.start.runway && G.flags.takeoff && p.onGround && p.speed < 6 && hdist(p.pos, [G.airfield.x, 0, G.airfield.z]) < 170) G.flags.land = true;
  // rings
  for (const id in G.gs) { const gs = G.gs[id]; if (gs.def.type !== 'ring') continue; const nxt = gs.ents.find(r => !r.passed); if (nxt && V.dist(p.pos, nxt.pos) < 26) { nxt.passed = true; nxt.alive = false; gs.passed++; say(`Ring ${gs.passed}/${gs.n}`, 1.2); snd('ring'); } }
  // pickups
  for (const e of G.gr) if (e.type === 'pilot' && !e.rescued && p.onGround && p.alive) { if (hdist(p.pos, e.pos) < 45 && p.speed < 3) { e.pickT += dt; if (e.pickT === dt) say('Picking up the pilot... hold still', 2); if (e.pickT > 2.5) { e.rescued = true; G.gs[e.grp].rescued++; say('Pilot rescued!', 2.5); snd('ring'); } } else e.pickT = 0; }
  // mission result
  if (G.free && G.state === 'play') { // free flight: no objectives; turn back gently at the edge of the map
    if (Math.abs(p.pos[0]) > WS - 300 || Math.abs(p.pos[2]) > WS - 300) { const want = Math.atan2(-p.pos[0], -p.pos[2]), d = wrapPi(want - p.hdg); if (p.alive && !p.onGround) { p.hdg = wrapPi(p.hdg + clamp(d, -1, 1) * .9 * dt); p.bank = wrapPi(p.bank + (clamp(-d * .6, -.9, .9) - p.bank) * Math.min(1, dt * 2)); } if (!G.edgeMsg || G.t - G.edgeMsg > 4) { say('Turning back to the flying area', 2); G.edgeMsg = G.t; } }
    return;
  }
  if (G.state === 'play') {
    const objs = m.objectives, main = objs.filter(o => o.type !== 'protect');
    if (objs.some(objFailed)) { G.state = 'lost'; G.endT = 0; G.fail = objs.find(objFailed).type === 'protect' ? 'Too many friendly aircraft were lost.' : 'The target escaped. The mission cannot be completed.'; }
    else if (main.every(objDone)) { G.state = 'won'; G.endT = 0; say('MISSION COMPLETE!', 4); }
    if (Math.abs(p.pos[0]) > WS - 80 || Math.abs(p.pos[2]) > WS - 80) { G.oobT += dt; if (G.oobT > 12) { G.state = 'lost'; G.endT = 0; G.fail = 'You strayed too far from the battle area.'; } } else G.oobT = 0;
  }
}
function computeScore() {
  let s = 500; for (const o of G.m.objectives) { const st = groupStat(o.g || []); if (o.type === 'destroy' && st.n) s += Math.round(100 * st.dead / st.n); else if (o.type === 'protect' && st.n) s += Math.round(100 * (st.n - st.dead) / st.n); else s += 100; }
  s += Math.round(100 * G.p.hp / G.p.maxhp); return s;
}

// ------------------------------------------------------------------ main step
function stepSim(dt) {
  if (!G) return; const p = G.p, T = G.T; G.t += dt; G.msgT -= dt; G.cam.shake *= Math.exp(-3 * dt); G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - dt);
  for (const pe of G.pending) { pe.t -= dt; if (pe.t <= 0) { if (pe.def) spawnGroup(pe.def); pe.done = true; if (!G.auto) say('Enemy aircraft sighted!', 2.5); } } G.pending = G.pending.filter(x => !x.done);
  // player
  if (p.alive) { if (G.state === 'play' || G.state === 'won') { if (G.auto) botControl(p, dt); else playerControl(p, dt); } else { p.bankRate = 0; p.pitchRate = 0; } flight(p, dt); }
  else if (p.dying && !p.crashed) fall(p, dt);
  // buildings crash
  if (p.alive && !p.onGround) for (const e of G.gr) if (e.alive || e.type === 'factory') { if ((e.type === 'factory' || e.type === 'depot') && Math.abs(p.pos[0] - e.pos[0]) < 21 && Math.abs(p.pos[2] - e.pos[2]) < 12 && p.pos[1] < e.pos[1] + 11 && e.alive) { crash(p); } }
  // AI + collisions
  for (const a of G.air) { if (!a.alive) { if (a.dying) fall(a, dt); a.propA += dt * 20; continue; } updateAI(a, dt); flight(a, dt); a.propA += dt * (20 + a.thr * 25); if (a.hp < a.maxhp * .5) smokeTrail(a, dt, a.hp < a.maxhp * .25); else dmgSmoke(a, dt); }
  G.air = G.air.filter(a => !a.gone);
  p.propA += dt * (20 + p.thr * 25); if (p.alive && p.hp < p.maxhp * .5) smokeTrail(p, dt, p.hp < p.maxhp * .25); else dmgSmoke(p, dt);
  const all = [...G.air, p]; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (!a.alive || !b.alive || a.dying || b.dying || a.team === b.team) continue; if (V.dist(a.pos, b.pos) < (a.spec.r + b.spec.r) * .7 && !((a.colT || 0) > G.t) ) { a.colT = b.colT = G.t + .6; damage(a, 6, b, V.mul(V.add(a.pos, b.pos), .5)); damage(b, 6, a, V.mul(V.add(a.pos, b.pos), .5)); fx('small_burst', V.mul(V.add(a.pos, b.pos), .5), .5, 8); } }
  for (const e of G.gr) updateGround(e, dt);
  if (p.alive && !p.onGround && T.bldgGrid) { const b = hitBuilding(T, p.pos); if (b) { say('You hit a building!', 3); crash(p); } }
  for (const b of G.amb || []) { const f = [Math.sin(b.hdg), Math.cos(b.hdg)], ax = b.x + f[0] * 90, az = b.z + f[1] * 90; if (T.analytic(ax, az) > T.sea - 3 || Math.abs(ax) > WS - 200 || Math.abs(az) > WS - 200) b.hdg += b.turn * 1.2 * dt; else { b.x += f[0] * b.v * dt; b.z += f[1] * b.v * dt; } }
  updateBullets(dt); smokersUpdate(dt);
  for (const f of G.fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.rot += f.vr * dt; } G.fx = G.fx.filter(f => f.t < f.dur);
  updateObjectives(dt);
  if (G.state !== 'play') { G.endT += dt; }
}
