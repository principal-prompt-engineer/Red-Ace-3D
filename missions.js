'use strict';
/* missions.js - 25 missions: 3 training, then France (country), Belgium (trenches), Africa (desert), Red Baron finale.
   Researched structure: group based objectives (destroy / protect), landing + takeoff, rescue, escort, intercept. */
const RANKS = ['Corporal', 'Sergeant', 'Flight Sergeant', 'Warrant Officer', 'Second Lieutenant', 'Lieutenant', 'Flight Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel'];
const PROMO = [700, 1800, 2800, 4000, 5400, 7000, 8800, 10800, 12600, 14400];
const rankIdx = s => PROMO.filter(t => s >= t).length;
const MAP_ORDER = n => n <= 11 ? 'country' : n <= 18 ? 'trenches' : n <= 24 ? 'desert' : 'trenches';

function buildMission(n) {
  srand(n * 7717 + 3);
  const R = (a, b) => a + rand() * (b - a), map = MAP_ORDER(n), d = clamp((n - 4) / 21, 0, 1), ri = (a, b) => Math.round(R(a, b));
  const start = { x: R(-800, 800), z: R(-800, 800), hdg: R(0, TAU), alt: 180, runway: false };
  const ang = R(0, TAU), dist = R(1500, 2000), T = { x: clamp(start.x + Math.sin(ang) * dist, -2300, 2300), z: clamp(start.z + Math.cos(ang) * dist, -2300, 2300) };
  const m = { n, map, d, start, T, groups: [], objectives: [], timeLimit: 0, brief: [], ordN: 0, seed: n * 131 + 7, flats: [] };
  const G = (g) => { g.id = g.id || ('g' + m.groups.length); m.groups.push(g); return g.id; };
  const away = (r0, r1) => { const a = R(0, TAU), r = R(r0, r1); return { x: clamp(start.x + Math.sin(a) * r, -2600, 2600), z: clamp(start.z + Math.cos(a) * r, -2600, 2600) }; };
  const nearT = (r) => ({ x: T.x + R(-r, r), z: T.z + R(-r, r) });
  const fighters = (c, delay, tag, hpMul = 1) => { const t = d > .55 && rand() < .6 ? 'fokker7' : 'albatros'; return G({ kind: 'air', type: t, n: c, team: 'enemy', at: away(1100, 1700), alt: R(150, 350), ai: 'hunt', delay, hpMul, label: tag || 'enemy fighters' }); };
  const wingmen = (c) => G({ kind: 'air', type: 'camel', n: c, team: 'ally', at: { x: start.x, z: start.z }, alt: 190, ai: 'wingman', delay: 0, label: 'wingmen' });
  const plane = ['bristol', 'camel', 'spad8', 'dh2'];
  m.plane = plane[n % 4]; m.start.hdg = Math.atan2(T.x - start.x, T.z - start.z) + R(-.5, .5);
  const flat = (x, z, r) => m.flats.push({ x, z, r, kind: 'dirt' });
  const kindOf = { 1: 'ring', 2: 'range', 3: 'takeoff' }[n] || ['patrol', 'strike', 'balloon', 'bomb', 'rescue', 'patrol', 'escort', 'intercept'][(n - 4) % 8];
  let title = '';
  if (n === 1) { // flight training
    title = 'Training 1: Flight School'; m.plane = 'bristol';
    const pts = []; for (let i = 0; i < 6; i++) { const a = start.hdg + i * .9; pts.push([start.x + Math.sin(a) * (400 + i * 90), start.z + Math.cos(a) * (400 + i * 90), 140 + 40 * Math.sin(i * 1.7)]); }
    const g = G({ kind: 'ground', type: 'ring', pts, label: 'rings' }); m.objectives.push({ type: 'rings', g, label: 'Fly through all 6 rings' });
    m.brief = ['Welcome to flight school, Corporal.', 'Fly through each yellow ring in order. Mouse (or W/S/A/D) steers: pull back to climb.', 'Shift/Z change throttle. Hold the arrow keys to look around (Down looks behind you).'];
  } else if (n === 2) { // gunnery + bombing
    title = 'Training 2: Gunnery Range'; m.plane = 'camel'; m.ordN = 4;
    const g1 = G({ kind: 'ground', type: 'balloon', n: 4, at: nearT(380), alt: [70, 160], label: 'target balloons' });
    const g2 = G({ kind: 'ground', type: 'truck', n: 3, at: nearT(250), static: true, label: 'target trucks' });
    m.objectives.push({ type: 'destroy', g: g1, pct: 1, label: 'Shoot down the target balloons (SPACE / left mouse)' }, { type: 'destroy', g: g2, pct: 1, label: 'Bomb the target trucks (B / right mouse)' });
    m.brief = ['Gunnery and bombing practice.', 'Machine guns for the balloons. Bombs fall in a curve: use the bomb marker on the ground and release as it passes over the truck.', 'Rockets (some aircraft) fly straight ahead.'];
  } else if (n === 3) { // takeoff + landing
    title = 'Training 3: Takeoff and Landing'; m.plane = 'camel'; m.start.runway = true; m.start.alt = 0; m.start.hdg = R(0, TAU);
    const pts = []; for (let i = 0; i < 3; i++) { const a = m.start.hdg + (i - 1) * .7; pts.push([start.x + Math.sin(a) * (500 + i * 150), start.z + Math.cos(a) * (500 + i * 150), 120]); }
    const g = G({ kind: 'ground', type: 'ring', pts, label: 'rings' });
    m.objectives.push({ type: 'takeoff', label: 'Take off' }, { type: 'rings', g, label: 'Fly through the 3 rings' }, { type: 'land', label: 'Land on the airfield: wings level, gentle descent, low speed' });
    m.brief = ['Full throttle (Shift), keep straight with A/D, pull back once above stall speed.', 'To land: throttle back to about half, line up with the runway, wings level, and settle gently. Sinking faster than 5 m/s is a crash.'];
  } else if (kindOf === 'patrol') {
    title = 'Patrol: Clear the Skies'; const a = ri(2, 2 + 3 * d), b = ri(1, 1 + 3 * d);
    const g1 = fighters(a, 0), g2 = fighters(b, 50, 'reinforcements'); const ids = [g1, g2];
    if (n % 2 === 0) wingmen(2);
    m.objectives.push({ type: 'destroy', g: ids, pct: 1, label: 'Destroy all enemy aircraft' });
    m.brief = ['Enemy fighters are active over the lines.', 'Shoot them all down. Reinforcements are expected.'];
  } else if (kindOf === 'strike') {
    title = 'Strike: Armour and Flak';
    const g1 = G({ kind: 'ground', type: 'tank', n: ri(3, 3 + 3 * d), at: nearT(200), label: 'enemy tanks' }), g2 = G({ kind: 'ground', type: 'aa', n: ri(2, 2 + 3 * d), at: nearT(240), label: 'AA guns' });
    if (d > .3) G({ kind: 'ground', type: 'truck', n: 3, at: nearT(260), label: 'supply trucks' });
    fighters(ri(1, 1 + 2 * d), 60);
    m.objectives.push({ type: 'destroy', g: g1, pct: 1, label: 'Destroy the tanks' }, { type: 'destroy', g: g2, pct: 1, label: 'Silence the anti-aircraft guns' });
    m.brief = ['A tank column is shelling our lines under flak cover.', 'Use rockets or bombs; guns alone are slow against armour.'];
  } else if (kindOf === 'balloon') {
    title = `Balloon Busting`;
    const g1 = G({ kind: 'ground', type: 'balloon', n: ri(4, 6), at: nearT(450), alt: [90, 220], label: 'observation balloons' }); G({ kind: 'ground', type: 'aa', n: 2 + Math.round(d * 2), at: nearT(300), label: 'AA guns' }); fighters(ri(2, 4), 20);
    m.objectives.push({ type: 'destroy', g: g1, pct: 1, label: 'Destroy the observation balloons' });
    m.brief = ['Enemy balloons are spotting for their artillery.', 'Expect flak and fighters.'];
  } else if (kindOf === 'bomb') {
    title = `Bombing Run ${Math.floor((n - 4) / 8) + 1}`; const cnt = 1 + (d > .45 ? 1 : 0) + (d > .8 ? 1 : 0); m.plane = (n % 2) ? 'spad8' : 'camel';
    const sites = []; for (let i = 0; i < cnt; i++) { const p = nearT(450); flat(p.x, p.z, 55); sites.push(p); }
    const g = G({ kind: 'ground', type: map === 'desert' ? 'depot' : 'factory', n: cnt, sites, label: 'enemy factories' }); G({ kind: 'ground', type: 'aa', n: 3 + ri(0, 3 * d), at: nearT(320), label: 'AA guns' }); fighters(ri(1, 1 + 2 * d), 40);
    m.objectives.push({ type: 'destroy', g, pct: 1, label: map === 'desert' ? 'Destroy the supply depots' : 'Destroy the factories' });
    m.brief = ['Strategic target: enemy production.', 'Bombs do the real damage: 2 direct hits per building. Use the bomb marker.'];
  } else if (kindOf === 'rescue') {
    title = 'Rescue Mission'; m.plane = (n % 2) ? 'camel' : 'bristol';
    const pts = []; const c = ri(2, 3); for (let i = 0; i < c; i++) { const p = nearT(500); flat(p.x, p.z, 45); pts.push(p); }
    const g = G({ kind: 'ground', type: 'pilot', n: c, sites: pts, label: 'downed pilots' }); G({ kind: 'ground', type: 'tank', n: 2, at: nearT(400), label: 'tanks' }); fighters(ri(2, 3), 70);
    m.objectives.push({ type: 'pickup', g, label: 'Land beside each stranded pilot and pick him up' });
    m.brief = ['Downed airmen are signalling from no-man’s-land.', 'Land close to each one (level, slow, then stop) and wait a few seconds.'];
  } else if (kindOf === 'escort') {
    title = 'Escort Duty'; m.plane = 'spad8'; const route = [[start.x + 200, start.z + 200], [T.x, T.z], [T.x + (T.x - start.x) * .6, T.z + (T.z - start.z) * .6]].map(p => [clamp(p[0], -2800, 2800), clamp(p[1], -2800, 2800)]);
    const g1 = G({ kind: 'air', type: 'hpbomb', n: 3, team: 'ally', at: { x: start.x + 200, z: start.z + 200 }, alt: 230, ai: 'route', route, bombs: { x: T.x, z: T.z }, hpMul: 2.4, label: 'bombers' });
    const tg = G({ kind: 'ground', type: map === 'desert' ? 'depot' : 'factory', n: 1, sites: [{ x: T.x, z: T.z }], label: 'target', noObj: true }); flat(T.x, T.z, 55);
    const g2 = fighters(ri(3, 3 + 3 * d), 15, 'interceptors'); G({ kind: 'ground', type: 'aa', n: 2, at: nearT(250), label: 'AA guns' });
    m.objectives.push({ type: 'protect', g: g1, pct: .67, label: 'Keep at least 2 of 3 bombers alive' }, { type: 'destroy', g: [g2], pct: 1, label: 'Destroy the interceptors' }, { type: 'destroy', g: tg, pct: 1, label: 'Bombers must destroy the target' });
    m.brief = ['Escort the bombers to the target and back out.', 'Enemy fighters will hunt them. Kill the interceptors first.'];
  } else { // intercept
    title = 'Intercept the Bomber Raid'; const from = away(2300, 2600), rt = [[from.x, from.z], [start.x, start.z], [-from.x, -from.z]].map(p => [clamp(p[0], -2900, 2900), clamp(p[1], -2900, 2900)]);
    const g = G({ kind: 'air', type: 'gotha', n: ri(2, 2 + 2 * d), team: 'enemy', at: from, alt: 260, ai: 'route', route: rt, label: 'Gotha bombers', hpMul: 1 }); const e = fighters(ri(2, 2 + 2 * d), 0, 'escort fighters'); if (n % 3 === 0) wingmen(2);
    m.objectives.push({ type: 'destroy', g: [g], pct: 1, label: 'Shoot down every Gotha before it escapes' }, { type: 'destroy', g: [e], pct: 1, label: 'Destroy the escorts' });
    m.brief = ['A formation of Gotha bombers is heading for our base.', 'They are heavily armed. Attack from above and behind, and stay out of their guns.'];
  }
  if (n === 25) { // the Red Baron
    m.groups.length = 0; m.objectives.length = 0; m.flats.length = 0; title = 'FINAL MISSION: The Red Baron'; m.plane = 'camel'; m.ordN = 4;
    const b = G({ kind: 'air', type: 'baron', n: 1, team: 'enemy', at: away(1000, 1400), alt: 300, ai: 'hunt', delay: 0, label: 'The Red Baron' }); G({ kind: 'air', type: 'albatros', n: 2, team: 'enemy', at: away(1000, 1500), alt: 260, ai: 'hunt', delay: 0, label: 'Baron’s escort' }); G({ kind: 'air', type: 'fokker7', n: 3, team: 'enemy', at: away(1200, 1800), alt: 300, ai: 'hunt', delay: 90, label: 'reinforcements' }); wingmen(2);
    m.objectives.push({ type: 'destroy', g: b, pct: 1, label: 'Shoot down the Red Baron' });
    m.brief = ['Intelligence reports the Baron’s circus is out hunting.', 'He flies a red Fokker triplane: fast, agile and deadly. End it.'];
  }
  m.title = title; m.kind = n === 25 ? 'baron' : kindOf; m.timeLimit = 0;
  return m;
}

// ------------------------------------------------------------------ free flight
const FREE_MAPS = ['country', 'trenches', 'desert', 'ocean', 'mountains', 'forest', 'metropolis'];
function buildFreeMission(o) {
  const seed = o.seed || 1, map = FREE_MAPS[o.map || 0], T0 = new Terrain(map, [], seed); srand(seed * 17 + 3); let best = null;
  for (let t = 0; t < 500; t++) {
    const x = (rand() * 2 - 1) * 1700, z = (rand() * 2 - 1) * 1700, h = T0.analytic(x, z); if (h < T0.sea + 5 || (map === 'mountains' && h > 100) || (map === 'metropolis' && Math.hypot(x - 350, z - 450) < 1500)) continue;
    let dev = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, r = k % 2 ? 160 : 240; dev = Math.max(dev, Math.abs(T0.analytic(x + Math.cos(a) * r, z + Math.sin(a) * r) - h)); if (T0.analytic(x + Math.cos(a) * r, z + Math.sin(a) * r) < T0.sea + 1) dev += 80; }
    if (!best || dev < best.dev) best = { x, z, dev };
  }
  best = best || { x: 0, z: 0 }; const hdg = rand() * TAU;
  const m = { n: 0, free: true, title: 'Free flight - ' + MAPS[map].label, map, d: .5, seed, plane: o.plane, ordN: 0, start: { x: best.x, z: best.z, hdg, alt: 320, runway: !!o.runway }, T: { x: 0, z: 0 }, groups: [], objectives: [], brief: [], flats: [], timeLimit: 0, ceil: map === 'mountains' ? 1300 : 900 };
  if (o.combat) {
    const away = (r0, r1) => { const a = rand() * TAU, r = r0 + rand() * (r1 - r0); return { x: clamp(best.x + Math.sin(a) * r, -2600, 2600), z: clamp(best.z + Math.cos(a) * r, -2600, 2600) }; };
    m.groups.push({ id: 'f1', kind: 'air', type: 'albatros', n: 2, team: 'enemy', at: away(1000, 1500), alt: 300, ai: 'hunt', delay: 8, label: 'enemy fighters' }, { id: 'f2', kind: 'air', type: 'fokker7', n: 2, team: 'enemy', at: away(1300, 1900), alt: 350, ai: 'hunt', delay: 50, label: 'enemy fighters' });
    if (map !== 'ocean') for (const [i, ty] of ['tank', 'aa', 'truck'].entries()) { const a = away(700, 1500); if (T0.analytic(a.x, a.z) > T0.sea + 3) m.groups.push({ id: 'e' + i, kind: 'ground', type: ty, n: 3, at: a, label: ty }); }
  }
  return m;
}
