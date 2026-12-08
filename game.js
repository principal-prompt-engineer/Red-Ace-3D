'use strict';
/* game.js - rendering, HUD, screens, pilots, audio, input, main loop */
const qs = new URLSearchParams(location.search), AUTO = qs.has('auto');
let lastFree = false, screen = 'title', paused = false, tNow = 0, pilots = [], slot = 0, sky = null, tmesh = null, afMesh = null, assets = null, decor = [], clouds = [], loadMsg = '';
const VIEWS = ['Chase', 'Behind', 'Left', 'Right', 'Above', 'Rear look'];

// ------------------------------------------------------------------ audio
let AC = null, eng = null, noiseBuf = null;
function audioInit() {
  if (AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return; }
  const o = AC.createOscillator(); o.type = 'sawtooth'; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const g = AC.createGain(); g.gain.value = 0; o.connect(f); f.connect(g); g.connect(AC.destination); o.start(); eng = { o, g };
  noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function sfx(k, dist = 0) {
  if (!AC) return; const att = 1 / (1 + dist / 120); if (att < .03) return;
  try {
    const P = { mg: [.04, 2600, .1], boom: [.7, 500, .55], pop: [.3, 900, .3], bomb: [.4, 700, .2], rocket: [.5, 1500, .22], flak: [.2, 800, .25], hit: [.05, 3500, .08], tick: [.03, 5200, .22], ring: [.15, 4000, .12] }[k] || [.1, 1000, .1];
    const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; f.type = k === 'ring' ? 'bandpass' : 'lowpass'; f.frequency.value = P[1]; g.gain.setValueAtTime(P[2] * att, AC.currentTime); g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + P[0]);
    s.connect(f); f.connect(g); g.connect(AC.destination); s.start(AC.currentTime, Math.random() * .5, P[0]);
  } catch (_) { }
}
function engineSound() { if (!eng) return; const on = screen === 'play' && G && G.p.alive && !paused; eng.g.gain.value = on ? .035 + .03 * G.p.thr : 0; if (on) eng.o.frequency.value = 36 + G.p.thr * 40 + G.p.speed * .25; }

// ------------------------------------------------------------------ pilots (6 slots, localStorage)
function loadPilots() { try { pilots = JSON.parse(localStorage.getItem('redace3d.pilots') || '[]'); } catch (_) { pilots = []; } for (let i = 0; i < 6; i++) if (!pilots[i]) pilots[i] = null; }
function savePilots() { try { localStorage.setItem('redace3d.pilots', JSON.stringify(pilots)); } catch (_) { } }
const newPilot = (n) => ({ name: n, max: 1, cur: 1, score: 0, kills: 0, finished: false, cheat: {} });
loadPilots();
const curPilot = () => pilots[slot];

// ------------------------------------------------------------------ generated effect + cloud sheets (all procedural, no external art)
const SHEET_NAMES = ['ace_fx', 'ace_cloud'];
function useFallback(name) { const f = name === 'ace_fx' ? fallbackFx() : fallbackClouds(); E.setSheet(name, f.atlas, f.canvas, true); }

// ------------------------------------------------------------------ hangar (free flight set-up)
const LIVERIES = [{ n: 'Factory' }, { n: 'Crimson', c: { body: '#b01e1e', top: '#b01e1e', under: '#b01e1e', cowl: '#7a1212', tail: '#b01e1e' } }, { n: 'Royal blue', c: { body: '#2a4a9a', top: '#2a4a9a', under: '#8ea2d0', cowl: '#c8c8c8', tail: '#e8e8e8' } },
  { n: 'Black & gold', c: { body: '#1c1c20', top: '#1c1c20', under: '#b8962e', cowl: '#b8962e', tail: '#b8962e' } }, { n: 'Desert sand', c: { body: '#c9a96e', top: '#b8935a', under: '#e0d0a8', cowl: '#6a5a40', tail: '#c9a96e' } }, { n: 'Arctic white', c: { body: '#eeeeea', top: '#e0e4e6', under: '#f4f4f0', cowl: '#7a8a96', tail: '#d03a30' } },
  { n: 'Forest green', c: { body: '#3a5a34', top: '#2f4a2c', under: '#a8b890', cowl: '#2a2a2a', tail: '#3a5a34' } }, { n: 'Sunburst', c: { body: '#e0b020', top: '#d8a418', under: '#f2dc90', cowl: '#8a1818', tail: '#e0b020' } }, { n: 'Navy grey', c: { body: '#5a6672', top: '#48545e', under: '#aab4bc', cowl: '#2a2e34', tail: '#5a6672' } }, { n: 'Purple haze', c: { body: '#6a3a8a', top: '#5a2e7a', under: '#c0a8d8', cowl: '#e0c040', tail: '#6a3a8a' } }];
const MARKS = [['roundel', 'British roundel'], ['roundel2', 'French roundel'], ['cross', 'Iron cross'], ['star', 'Star'], ['none', 'None']];
const BANDS = [[null, 'None'], ['#f2f2ee', 'White'], ['#e0b020', 'Yellow'], ['#c0202a', 'Red'], ['#1c1c20', 'Black'], ['#2a46a8', 'Blue']];
const NOSES = [[null, 'Factory'], ['#c0202a', 'Red'], ['#e0b020', 'Yellow'], ['#f2f2ee', 'White'], ['#1c1c20', 'Black'], ['#b8bcc0', 'Silver'], ['#2a46a8', 'Blue']];
const PLANE_KEYS = Object.keys(PLANES), LOAD_NAMES = ['Standard', 'All bombs', 'All rockets', 'Mixed'];
const SKILLS = ['Easy', 'Normal', 'Hard'], skillIdx = () => (HG.skill == null ? 1 : HG.skill);
let HG = { skill: 1, plane: 0, liv: 0, mark: 0, band: 0, nose: 0, map: 3, runway: 1, combat: 0, load: 0, seed: 3, row: 0 };
try { Object.assign(HG, JSON.parse(localStorage.getItem('redace3d.hangar') || '{}')); } catch (_) { }
const freeOpts = () => ({ map: HG.map, plane: PLANE_KEYS[HG.plane], runway: !!HG.runway, combat: !!HG.combat, seed: HG.seed });
function applyHangar() {
  const key = PLANE_KEYS[HG.plane], base = PLANES[key].mesh, liv = LIVERIES[HG.liv], col = Object.assign({}, liv.c || {}); if (NOSES[HG.nose][0]) col.cowl = NOSES[HG.nose][0];
  buildPlane(E.gl, key, { col, mark: MARKS[HG.mark][0], band: BANDS[HG.band][0] }, 'plane_custom'); try { localStorage.setItem('redace3d.hangar', JSON.stringify(HG)); } catch (_) { }
}
const HROWS = [['Aircraft', () => PLANES[PLANE_KEYS[HG.plane]].label, PLANE_KEYS.length], ['Livery', () => LIVERIES[HG.liv].n, LIVERIES.length], ['Markings', () => MARKS[HG.mark][1], MARKS.length], ['Fuselage stripe', () => BANDS[HG.band][1], BANDS.length], ['Nose colour', () => NOSES[HG.nose][1], NOSES.length],
  ['Map', () => MAPS[FREE_MAPS[HG.map]].label, FREE_MAPS.length], ['Map seed', () => String(HG.seed), 99], ['Start', () => HG.runway ? 'On the runway' : 'In the air', 2], ['Ordnance', () => LOAD_NAMES[HG.load], 4], ['Opponents', () => HG.combat ? 'Enemy patrols + targets' : 'Peaceful', 2], ['Dogfight skill', () => SKILLS[skillIdx()], 3]];
const HKEYS = ['plane', 'liv', 'mark', 'band', 'nose', 'map', 'seed', 'runway', 'load', 'combat', 'skill'];
function hangarInput(k) {
  if (k.ArrowUp) HG.row = (HG.row + HROWS.length - 1) % HROWS.length; if (k.ArrowDown) HG.row = (HG.row + 1) % HROWS.length;
  const d = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0); if (d) { const key = HKEYS[HG.row], n = HROWS[HG.row][2]; HG[key] = key === 'seed' ? ((HG.seed - 1 + d + 99) % 99) + 1 : (HG[key] + d + n) % n; if (key === 'plane') HG.liv = 0; applyHangar(); }
  if (k.Enter) { applyHangar(); startMission(0, true); } if (k.Escape) screen = 'title';
}

// ------------------------------------------------------------------ hangar map thumbnail
const THUMB = { key: '', cv: null };
const MAP_PAL = { country: { lo: [92, 138, 62], hi: [150, 160, 90], water: [70, 120, 170] }, trenches: { lo: [98, 104, 70], hi: [140, 130, 96], water: [80, 100, 110] }, ocean: { lo: [200, 190, 130], hi: [70, 130, 70], water: [30, 100, 170] }, mountains: { lo: [70, 110, 62], hi: [235, 238, 245], water: [50, 110, 160] }, forest: { lo: [40, 90, 44], hi: [90, 120, 70], water: [50, 100, 140] }, metropolis: { lo: [120, 122, 128], hi: [150, 150, 150], water: [40, 90, 150] }, desert: { lo: [214, 178, 110], hi: [188, 140, 84], water: [70, 120, 170] } };
function terrainCanvas(T, name, seed, N, span) {
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'), pal = MAP_PAL[name] || MAP_PAL.country, img = x.createImageData(N, N);
  let mn = 1e9, mx = -1e9; const hs = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const hh = T.height(-span / 2 + i / N * span, span / 2 - j / N * span); hs[j * N + i] = hh; mn = Math.min(mn, hh); mx = Math.max(mx, hh); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const hh = hs[j * N + i], wet = T.hasWater && hh <= T.sea + .01, t = clamp((hh - Math.max(mn, T.hasWater ? T.sea : mn)) / Math.max(1, mx - mn) * 1.3, 0, 1);
    const hx = hs[j * N + Math.min(N - 1, i + 1)] - hs[j * N + Math.max(0, i - 1)], hz = hs[Math.min(N - 1, j + 1) * N + i] - hs[Math.max(0, j - 1) * N + i], sh = clamp(1 + (hx - hz) * .0016 * 40 / Math.max(1, (mx - mn) / 40), .55, 1.35);
    let col = wet ? pal.water.map((v, k) => v * (1 - clamp((T.sea - hh) / 40, 0, .45))) : pal.lo.map((v, k) => (v + (pal.hi[k] - v) * t) * sh);
    if (name === 'metropolis' && !wet) { const bx = (i / 6 | 0), bz = (j / 6 | 0), r = Math.abs(Math.sin(bx * 12.9 + bz * 78.2 + (seed || 1)) * 43758.5) % 1; if (i % 6 < 4 && j % 6 < 4) col = [90 + r * 110, 94 + r * 106, 104 + r * 100]; else col = [70, 72, 76]; }
    if (name === 'forest' && !wet && ((i * 7 + j * 13) % 5 === 0)) col = col.map(v => v * .75);
    if (name === 'country' && !wet) { const fld = ((i / 5 | 0) * 7 + (j / 5 | 0) * 13) % 4; col = col.map((v, k) => v * (.9 + .06 * fld)); }
    const o = (j * N + i) * 4; img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0); return cv;
}
function mapThumb(mapIdx, seed) {
  const key = mapIdx + ':' + seed; if (THUMB.key === key && THUMB.cv) return THUMB.cv;
  const name = FREE_MAPS[mapIdx]; THUMB.cv = terrainCanvas(new Terrain(name, [], seed || 1), name, seed, 200, 2 * WS * .96); THUMB.key = key; return THUMB.cv;
}

// ------------------------------------------------------------------ hangar: plane over the real terrain of the chosen map
const HV = { key: '', want: '', wantT: 0, T: null, tmesh: null, assets: null, sky: null, spot: [0, 0] };
function hangarSpot(T) {
  let best = null, bs = 1e9;
  for (let r = 0; r < 2400; r += 120) for (let k = 0; k < (r ? 12 : 1); k++) { const a = k / 12 * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r, hh = T.height(x, z); if (T.hasWater && hh < T.sea + 4) continue; const sl = Math.abs(T.height(x + 40, z) - hh) + Math.abs(T.height(x, z + 40) - hh); const sc = sl + r * .01; if (sc < bs) { bs = sc; best = [x, z]; } }
  return best || [0, 0];
}
function hangarWorld() {
  const key = HG.map + ':' + HG.seed, now = performance.now(); if (key !== HV.want) { HV.want = key; HV.wantT = now; }
  if (HV.key !== key && (!HV.T || now - HV.wantT > 300)) {
    try { const name = FREE_MAPS[HG.map], T = new Terrain(name, [], HG.seed || 1); HV.tmesh = T.buildMesh(E.gl); HV.assets = buildGroundAssets(E.gl, T); HV.sky = buildSky(E.gl, name); HV.spot = hangarSpot(T); HV.T = T; HV.key = key; } catch (err) { HV.key = key; HV.T = null; }
  }
  return HV.T ? HV : null;
}
function renderHangarView() {
  const gl = E.gl, mm = MESH.plane_custom, mp = MAPS[FREE_MAPS[HG.map]], W = hangarWorld(), sp = PLANES[PLANE_KEYS[HG.plane]].mesh.span; demoA += .012;
  if (!W || !mm) { renderPlaneViewer('custom', mp.fog, 'plane_custom'); return; }
  const T = W.T, px = W.spot[0], pz = W.spot[1], agl = HG.map === 6 ? 170 : 34, py = T.height(px, pz) + agl, ang = Math.sin(demoA * .35) * .5 + .4, d = sp * 2.3;
  const eye = [px + Math.sin(ang) * d, py + (HG.map === 6 ? 20 : 8), pz - Math.cos(ang) * d]; const g = T.height(eye[0], eye[2]) + 3; if (eye[1] < g) eye[1] = g;
  E.begin(eye, [px, py - 1.5, pz], 55, mp.fog, mp.fogN, mp.fogF, [0, 1, 0]);
  gl.disable(gl.DEPTH_TEST); E.mesh(W.sky, M.trans(eye[0], eye[1], eye[2]), 1, true); gl.enable(gl.DEPTH_TEST);
  E.terrain(W.tmesh, W.assets.map, W.assets.det, WS); if (W.assets.water) E.mesh(W.assets.water, null);
  for (const c of W.assets.chunks) if (Math.hypot(c.cx - px, c.cz - pz) < 1800) E.mesh(c.mesh, null);
  const M0 = M.mul(M.trans(px, py, pz), M.mul(M.rotY(demoA * .6 + 2.4), M.rotZ(Math.sin(demoA * 2) * .1)));
  E.mesh(mm.body, M0); for (const pp of mm.props) E.mesh(mm.prop, M.mul(M0, M.mul(M.trans(pp[0], pp[1], pp[2]), M.rotZ(demoA * 30))));
  E.blendMeshes(true); for (const pp of mm.props) E.mesh(mm.disc, M.mul(M0, M.trans(pp[0], pp[1], pp[2] + .02)), .3, true); if (W.assets.sea) E.mesh(W.assets.sea, null, .8, true); E.blendMeshes(false);
}
function renderHangar() {
  const c = h(); c.clearRect(0, 0, E.W, E.H); renderHangarView(); c.fillStyle = 'rgba(8,12,18,.25)'; c.fillRect(0, 0, E.W, E.H);
  txt('FREE FLIGHT HANGAR', 60, 80, 40, '#ffd36b'); txt('Pick your aircraft, paint and markings, then choose where to fly.', 60, 110, 16, '#bfe3ff');
  HROWS.forEach((r, i) => { const y = 170 + i * 44, sel = i === HG.row; c.fillStyle = sel ? 'rgba(255,211,107,.25)' : 'rgba(8,12,18,.55)'; c.fillRect(50, y - 26, 460, 38); txt(r[0], 66, y, 18, sel ? '#ffd36b' : '#cfe'); txt((sel ? '\u25c0  ' : '') + r[1]() + (sel ? '  \u25b6' : ''), 496, y, 18, '#fff', 'right'); });
  { const sz = 250, tx = E.W - 60 - sz, ty = 150; c.fillStyle = 'rgba(8,12,18,.7)'; c.fillRect(tx - 8, ty - 30, sz + 16, sz + 64); txt('MAP PREVIEW', tx, ty - 10, 13, '#ffd36b'); try { c.imageSmoothingEnabled = true; c.drawImage(mapThumb(HG.map, HG.seed), tx, ty, sz, sz); } catch (_) { }
    c.strokeStyle = 'rgba(184,167,122,.8)'; c.strokeRect(tx + .5, ty + .5, sz - 1, sz - 1); c.fillStyle = HG.runway ? '#ffd36b' : '#fff'; c.beginPath(); c.arc(tx + sz / 2, ty + sz / 2, 4, 0, TAU); c.fill(); txt(HG.runway ? 'runway' : 'start', tx + sz / 2 + 8, ty + sz / 2 + 4, 11, '#fff');
    txt(MAPS[FREE_MAPS[HG.map]].label + '  \u00b7  seed ' + HG.seed, tx, ty + sz + 22, 14, '#fff'); }
  const S = PLANES[PLANE_KEYS[HG.plane]]; txt(`${S.label}   speed ${Math.round(S.vmax * 3.6)} km/h   stall ${Math.round(S.stall * 3.6)} km/h   ${S.team === 'enemy' ? 'ENEMY TYPE' : ''}`, E.W - 60, E.H - 100, 17, '#fff', 'right');
  txt('Up/Down: choose     Left/Right: change     ENTER: take off     Esc: back', E.W / 2, E.H - 30, 18, '#ffd36b', 'center');
}

// ------------------------------------------------------------------ input
addEventListener('keydown', e => {
  // keep the browser out of the way: no save/find/bookmark/print/quick-find dialogs while flying
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Slash', 'Quote', 'Backspace', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.code) || e.ctrlKey || e.metaKey || e.altKey || /^F([1-9]|10)$/.test(e.code)) e.preventDefault();
  if (!D.keys[e.code]) D.pressed[e.code] = true; D.keys[e.code] = true; audioInit();
});
addEventListener('beforeunload', e => { if (typeof screen !== 'undefined' && screen === 'play' && !AUTO) { e.preventDefault(); e.returnValue = ''; } }); // browser asks before closing mid-flight (Ctrl+W)
addEventListener('keyup', e => { D.keys[e.code] = false; });
addEventListener('mousemove', e => { if (D.locked) { D.mx += e.movementX; D.my += e.movementY; } });
addEventListener('mousedown', e => { audioInit(); if (screen === 'play' && !D.locked && !AUTO) { try { E.hudc.requestPointerLock(); } catch (_) { } try { navigator.keyboard && navigator.keyboard.lock && navigator.keyboard.lock().catch(() => { }); } catch (_) { } return; } if (e.button === 0) D.lb = true; if (e.button === 2) D.rb = true; if (e.button === 1) { D.mb = true; e.preventDefault(); } D.pressed.Click = true; });
addEventListener('mouseup', e => { if (e.button === 0) D.lb = false; if (e.button === 2) D.rb = false; if (e.button === 1) D.mb = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { D.wheel -= e.deltaY; }, { passive: true });
document.addEventListener('pointerlockchange', () => { D.locked = document.pointerLockElement === E.hudc; if (!D.locked && screen === 'play' && !AUTO) paused = true; });

// ------------------------------------------------------------------ mission setup
function startMission(n, free) {
  const m = free ? buildFreeMission(freeOpts()) : buildMission(n); loadMsg = free ? 'Loading free flight...' : `Loading mission ${n}...`; screen = 'loading'; paused = false; lastFree = !!free;
  setTimeout(() => {
    newGame(m, curPilot(), free ? { load: HG.load, meshKey: 'plane_custom', skill: skillIdx() } : { load: (curPilot() && curPilot().load) || 0, skill: skillIdx() });
    tmesh = G.T.buildMesh(E.gl); sky = buildSky(E.gl, m.map); assets = buildGroundAssets(E.gl, G.T);
    afMesh = buildAirfield(E.gl, G.T, G.airfield);
    srand(n * 31 + 9); decor = [];
    clouds = []; for (let i = 0; i < 40; i++) clouds.push({ x: (rand() * 2 - 1) * 3000, z: (rand() * 2 - 1) * 3000, y: 520 + rand() * 260, id: 'cloud_' + (1 + (rand() * 8 | 0)), s: 170 + rand() * 230 });
    screen = AUTO ? 'play' : 'play'; if (!AUTO) paused = false; D.pressed = {};
  }, 30);
}

// ------------------------------------------------------------------ camera
function camera(dt) {
  const p = G.p, c = G.cam, B = planeBasis(p.hdg, p.pitch, p.bank), held = D.keys.ArrowLeft ? 2 : D.keys.ArrowRight ? 3 : D.keys.ArrowUp ? 4 : D.keys.ArrowDown ? 5 : -1, view = held >= 0 ? held : c.view;
  const fh = V.norm([Math.sin(p.hdg), 0, Math.cos(p.hdg)]), sh = [Math.sin(c.shake * 3 + G.t * 50) * c.shake * .5, Math.cos(c.shake * 4 + G.t * 60) * c.shake * .5, 0];
  // camera up follows the aircraft through loops so the view never flips abruptly
  const w = clamp((Math.abs(B.f[1]) - .5) / .35, 0, 1), want = V.norm(V.add(V.mul([0, 1, 0], 1 - w), V.mul(B.u, w))), k = Math.min(1, 5 * dt); c.up = c.up ? V.norm(V.add(V.mul(c.up, 1 - k), V.mul(want, k))) : want; const up0 = c.up;
  let eye, tgt, up = up0;
  if (view === 0) { const lag = Math.acos(clamp(V.dot(c.dir, B.f), -1, 1)), rate = 3.5 + 11 * clamp((lag - .25) / .7, 0, 1), kk = Math.min(1, rate * dt), mix = V.add(V.mul(c.dir, 1 - kk), V.mul(B.f, kk)), f = V.dot(mix, mix) < 1e-4 ? B.f : V.norm(mix); c.dir = f; eye = V.add(V.add(p.pos, V.mul(f, -17)), V.mul(up0, 5)); tgt = V.add(p.pos, V.mul(f, 40)); }
  else if (view === 5) { c.dir = B.f; eye = V.add(V.add(p.pos, V.mul(B.f, 22)), V.mul(B.u, 5.5)); tgt = V.add(p.pos, V.mul(B.f, -30)); up = B.u; }
  else { c.dir = B.f; if (view === 1) { eye = V.add(V.add(p.pos, V.mul(B.f, -11)), V.mul(up0, 3.6)); tgt = V.add(p.pos, V.mul(B.f, 35)); } else if (view === 2) { eye = V.add(V.add(p.pos, V.mul(B.l, window.__cd || 17)), [0, window.__cd ? 1 : 3, 0]); tgt = V.add(p.pos, V.mul(B.f, window.__cd ? 0 : 4)); up = [0, 1, 0]; } else if (view === 3) { eye = V.add(V.add(p.pos, V.mul(B.l, -17)), [0, 3, 0]); tgt = V.add(p.pos, V.mul(B.f, 4)); up = [0, 1, 0]; } else { eye = V.add(V.add(p.pos, [0, 26, 0]), V.mul(fh, -9)); tgt = V.add(p.pos, V.mul(fh, 6)); up = fh; } }
  eye = V.add(eye, sh); const gh = G.T.height(eye[0], eye[2]) + 3; if (eye[1] < gh) eye[1] = gh; return { eye, tgt, up, view };
}

// ------------------------------------------------------------------ render
function matFor(e) { const B = planeBasis(e.hdg, e.pitch, e.bank); return M.basis(B.l, B.u, B.f, e.pos); }
function updateSurfaces(e, dt) {
  const c = e.cs || (e.cs = { ail: 0, ele: 0, rud: 0, flap: 0, gear: e.onGround ? 0 : 1 });
  if (dt <= 0) return; const S = e.spec, k = Math.min(1, dt * 10);
  c.ail += (clamp((e.bankRate || 0) / S.roll, -1, 1) * .85 - c.ail) * k;                 // + = roll right: left aileron down, right aileron up
  c.ele += (clamp(-(e.pitchRate || 0) / S.pr, -1, 1) * .75 - c.ele) * k;                  // trailing-edge-down positive (pulling back raises it)
  c.rud += ((e.player ? (e.yawS || 0) * .8 : clamp(-(e.tBank || 0) * .5, -.5, .5)) - c.rud) * k;
  const clr = e.pos[1] - G.T.height(e.pos[0], e.pos[2]), slow = e.speed < S.stall * 1.45, fm = e.flapMode || 0;
  let fT = fm === 1 ? 0 : fm === 2 ? .4 : fm === 3 ? .8 : (e.onGround ? (e.thr > .4 && e.speed < S.stall * 1.2 ? .4 : e.speed < 1 ? 0 : .6) : (slow && clr < 450 ? .7 : 0));
  c.flap += (fT - c.flap) * Math.min(1, dt * 2.5);
  const gm = e.gearMode || 0, down = gm === 1 || e.onGround || (gm === 0 && clr < 45 && e.speed < S.cruise * .95), gT = gm === 2 && !e.onGround ? 1 : down ? 0 : 1; c.gear += clamp(gT - c.gear, -dt * 1.1, dt * 1.1);
}
function drawPlane(e, blend) {
  const mm = MESH[e.meshKey || ('plane_' + e.type)]; if (!mm) return; const M0 = matFor(e), c = e.cs || { ail: 0, ele: 0, rud: 0, flap: 0, gear: 0 };
  if (!blend) {
    E.mesh(mm.body, M0);
    for (const pt of mm.parts) { let m;
      switch (pt.kind) {
        case 'ailL': m = M.rotX(-c.ail); break; case 'ailR': m = M.rotX(c.ail); break;                  // rotX(-a) lowers the trailing edge
        case 'flapL': case 'flapR': m = M.rotX(-c.flap); break;
        case 'ele': m = M.rotX(-c.ele); break; case 'rud': m = M.rotY(c.rud); break;
        case 'gear': { const g = c.gear; if (g > .985) continue; const u = 1 - g; m = M.mul(M.trans(0, pt.drop * u, 0), M.scale(1 - .72 * u, 1, 1)); break; }
        case 'skid': { if (c.gear > .985) continue; m = M.rotX((1 - c.gear) * 1.4); break; }
      }
      E.mesh(pt.mesh, M.mul(M0, M.mul(M.trans(pt.pivot[0], pt.pivot[1], pt.pivot[2]), m))); }
    for (const pp of mm.props) { E.mesh(mm.prop, M.mul(M0, M.mul(M.trans(pp[0], pp[1], pp[2]), M.rotZ(e.propA))), 1); } }
  else { for (const pp of mm.props) E.mesh(mm.disc, M.mul(M0, M.trans(pp[0], pp[1], pp[2] + .02)), .22 + .2 * e.thr, true); }
}
function drawGroundEnt(e, blend) {
  const T = G.T; let st = e.alive ? (e.hp > e.maxhp * .66 ? 0 : e.hp > e.maxhp * .33 ? 1 : 2) : 3, M0 = M.mul(M.trans(e.pos[0], e.pos[1], e.pos[2]), M.rotY(e.hdg));
  if (blend) { if (e.type === 'ring' && e.alive) { const gs = G.gs[e.grp], nxt = gs.ents.find(r => !r.passed); E.mesh(MESH.ring, M.mul(M0, M.scale(1, 1, 1)), e === nxt ? .85 : .25, true); } return; }
  if (e.type === 'tank') E.mesh(MESH.tank[st], M0); else if (e.type === 'aa') { E.mesh(MESH.aa[st], M0); if (st < 3) { const Bb = planeBasis(e.yaw, e.gp, 0); E.mesh(MESH.aaBarrel, M.basis(Bb.l, Bb.u, Bb.f, [e.pos[0], e.pos[1] + 1.5, e.pos[2]])); } }
  else if (e.type === 'factory') E.mesh(MESH.factory[st], M0); else if (e.type === 'depot') E.mesh(MESH.depot[st], M0); else if (e.type === 'truck') E.mesh(MESH.truck[st === 3 ? 1 : 0], M0); else if (e.type === 'balloon') { if (e.alive) { E.mesh(MESH.balloon, M.mul(M.trans(e.pos[0], e.pos[1], e.pos[2]), M.rotY(e.hdg))); } }
  else if (e.type === 'pilot' && !e.rescued) { const toP = Math.atan2(G.p.pos[0] - e.pos[0], G.p.pos[2] - e.pos[2]), Mp = M.mul(M.trans(e.pos[0], e.pos[1], e.pos[2]), M.rotY(toP)); E.mesh(MESH.pilot, Mp); E.mesh(MESH.pilotArm, M.mul(Mp, M.mul(M.trans(-.42, 1.5, 0), M.rotZ(2.5 + Math.sin(G.t * 7) * .45)))); E.mesh(MESH.pilotArm, M.mul(Mp, M.mul(M.trans(.42, 1.5, 0), M.rotZ(-2.5 - Math.sin(G.t * 7 + 1.5) * .35)))); }
}
function renderWorld(dt) {
  const T = G.T, m = G.m, mp = MAPS[m.map], cam = camera(dt), gl = E.gl, p = G.p;
  E.begin(cam.eye, cam.tgt, 70, mp.fog, mp.fogN, mp.fogF, cam.up);
  gl.disable(gl.DEPTH_TEST); E.mesh(sky, M.trans(cam.eye[0], cam.eye[1], cam.eye[2]), 1, true); gl.enable(gl.DEPTH_TEST);
  E.terrain(tmesh, assets.map, assets.det, WS); if (assets.water) E.mesh(assets.water, null); E.mesh(afMesh.strip, null); for (const c of assets.chunks) if (Math.abs(c.cx - cam.eye[0]) < 2500 && Math.abs(c.cz - cam.eye[2]) < 2500 && Math.hypot(c.cx - cam.eye[0], c.cz - cam.eye[2]) < 2250 + 362) E.mesh(c.mesh, null); for (const a of afMesh.props) E.mesh(a.mesh, M.mul(M.trans(a.x, a.y, a.z), M.rotY(G.airfield.hdg + 1.57)));
  for (const e of G.gr) if (e.type !== 'ring' && Math.hypot(e.pos[0] - cam.eye[0], e.pos[2] - cam.eye[2]) < 2700) drawGroundEnt(e, false);
  for (const b of G.amb || []) if (Math.hypot(b.x - cam.eye[0], b.z - cam.eye[2]) < 2800) E.mesh(MESH[b.kind], M.mul(M.trans(b.x, G.T.sea + (b.kind === 'sail' ? .05 : .3), b.z), M.mul(M.rotY(b.hdg), M.mul(M.rotZ(Math.sin(G.t * .9 + b.x) * .03), M.scale(b.sc, b.sc, b.sc)))));
  for (const a of G.air) { if (a.alive) updateSurfaces(a, dt); drawPlane(a, false); } if (p.alive) updateSurfaces(p, dt); drawPlane(p, false);
  for (const b of G.bullets) { if (b.kind === 'bomb') { const d = V.norm([b.vx, b.vy, b.vz]), l = V.norm(V.cross([0, 1, 0], d)), u = V.cross(d, l); E.mesh(MESH.bomb, M.basis(l, u, d, [b.x, b.y, b.z])); } else if (b.kind === 'rocket') { const d = V.norm([b.vx, b.vy, b.vz]), l = V.norm(V.cross([0, 1, 0], d)), u = V.cross(d, l); E.mesh(MESH.rocket, M.basis(l, u, d, [b.x, b.y, b.z])); E.sprite('ace_fx', E.sheets.ace_fx.animFrame('fire', (G.t * 12) % 1), b.x - d[0] * 1.2, b.y - d[1] * 1.2, b.z - d[2] * 1.2, .03, { air: true }); } }
  // clouds sit in the background: drawn before rings, prop discs and effects
  for (const c of clouds) if (Math.hypot(c.x - cam.eye[0], c.z - cam.eye[2]) < 3300) E.sprite('ace_cloud', c.id, c.x, c.y, c.z, c.s * 1.3 / 256, { air: true, col: [.97, .97, .97, .97] });
  E.flushBillboards();
  // translucent: prop discs, rings, shadows
  E.blendMeshes(true); for (const a of G.air) if (a.alive) drawPlane(a, true); if (p.alive) drawPlane(p, true); for (const e of G.gr) if (e.type === 'ring') drawGroundEnt(e, true);
  if (G.m.objectives.some(o => o.type === 'land' && !objDone(o)) && G.flags.takeoff && MESH.beacon) { const af = G.airfield, c = Math.cos(af.hdg), s2 = Math.sin(af.hdg), pul = .35 + .15 * Math.sin(tNow * 4); for (const a of [-170, 170]) for (const b of [-11, 11]) E.mesh(MESH.beacon, M.trans(af.x + s2 * a + c * b, af.h, af.z + c * a - s2 * b), pul, true); }
  if (assets.sea) E.mesh(assets.sea, null, .8, true);
  for (const b of G.amb || []) if (Math.hypot(b.x - cam.eye[0], b.z - cam.eye[2]) < 2800) { const Mb = M.mul(M.trans(b.x, G.T.sea, b.z), M.rotY(b.hdg)); E.mesh(MESH.wake, M.mul(Mb, M.scale(b.sc * .8, 1, b.sc * (b.kind === 'freighter' ? 1.8 : 1))), .5, true); }
  if (!E._shadow) { const sm = new MB(); sm.push(M.rotX(-Math.PI / 2)); sm.disc(0, 0, 0, 1, 12, [0, 0, 0]); sm.pop(); E._shadow = sm.build(gl); }
  for (const a of [...G.air, p]) if (!a.dying) { const gh = T.height(a.pos[0], a.pos[2]), h = a.pos[1] - gh; if (h < 260) E.mesh(E._shadow, M.mul(M.trans(a.pos[0], gh + .25, a.pos[2]), M.mul(M.rotY(a.hdg), M.scale(a.spec.mesh.span * .42, 1, a.spec.mesh.len * .4))), .32 * (1 - h / 260), true); }
  E.blendMeshes(false);
  // billboards: scenery (trees, clouds), effects, tracers
  const S = E.sheets.ace_fx, fl = G.fx.slice().sort((a, b) => ((b.x - cam.eye[0]) ** 2 + (b.z - cam.eye[2]) ** 2 + (b.y - cam.eye[1]) ** 2) - ((a.x - cam.eye[0]) ** 2 + (a.z - cam.eye[2]) ** 2 + (a.y - cam.eye[1]) ** 2));
  for (const f of fl) { const pr = f.t / f.dur, id = S.animFrame(f.k, pr); if (!id) continue; const a = f.k === 'smoke' ? .85 * (1 - pr * .85) : 1; E.sprite('ace_fx', id, f.x, f.y, f.z, f.size / 105 * (f.k === 'smoke' ? .6 + pr * .8 : 1), { air: true, rot: f.k === 'smoke' ? f.rot : 0, col: [a, a, a, a] }); }
  // machine-gun tracers: every third round glows. Slim dashes that widen with distance so they stay visible, and never trail back into the gun.
  for (const b of G.bullets) if (b.kind === 'mg' && b.tr) {
    const P = [b.x, b.y, b.z], sp = Math.hypot(b.vx, b.vy, b.vz) || 1, run = Math.hypot(b.x - b.ox, b.y - b.oy, b.z - b.oz); if (run < 1.5) continue;
    const dist = V.dist(P, E.camPos), len = Math.min(Math.max(sp * .032, dist * .035), run), t = len / sp, Q = [b.x - b.vx * t, b.y - b.vy * t, b.z - b.vz * t], al = b.team === 'ally', fade = clamp(b.life / .5, 0, 1);
    tracer(P, Q, dist, al, fade); }
  E.flushBillboards();
  return cam;
}

// ------------------------------------------------------------------ HUD
const h = () => E.h;

// ------------------------------------------------------------------ tracer: a glowing round with a long tapering comet tail
function whiteBatch() { if (!E.batches.__white) { E.batches.__white = new Batch(3000); E.sheets.__white = { tex: E.white }; } return E.batches.__white; }
function taperQuad(p1, p2, w1, w2, col) {
  const d = V.sub(p2, p1), mid = V.add(p1, V.mul(d, .5)), v = V.sub(mid, E.camPos); let s = V.cross(d, v); const l = V.len(s); if (l < 1e-6) return; s = V.mul(s, 1 / l);
  whiteBatch().quad(V.add(p1, V.mul(s, w1 / 2)), V.add(p2, V.mul(s, w2 / 2)), V.sub(p2, V.mul(s, w2 / 2)), V.sub(p1, V.mul(s, w1 / 2)), .5, .5, .5, .5, col);
}
function blob(P, r, col) { // camera-facing octagon (two squares, one turned 45 degrees)
  const v = V.norm(V.sub(P, E.camPos)); let rt = V.cross(v, [0, 1, 0]); if (V.len(rt) < 1e-4) rt = [1, 0, 0]; rt = V.norm(rt); const up = V.cross(rt, v), B = whiteBatch();
  for (const ang of [0, Math.PI / 4]) { const c = Math.cos(ang) * r, s = Math.sin(ang) * r, a = V.add(V.mul(rt, c), V.mul(up, s)), b = V.add(V.mul(rt, -s), V.mul(up, c)); B.quad(V.add(P, V.add(a, b)), V.add(P, V.sub(b, a)), V.sub(P, V.add(a, b)), V.sub(P, V.sub(b, a)), .5, .5, .5, .5, col); }
}
function tracer(P, Q, dist, al, fade) {
  const N = 8, wH = Math.max(.16, dist * .0042), tint = al ? [1, .62, .16] : [1, .22, .1], D = V.sub(Q, P);
  for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N, p1 = V.add(P, V.mul(D, a)), p2 = V.add(P, V.mul(D, b)), k = Math.pow(1 - a, 1.6) * fade, w1 = wH * Math.pow(1 - a, .9), w2 = wH * Math.pow(1 - b, .9);
    taperQuad(p1, p2, w1 * 2.6, w2 * 2.6, [tint[0] * .5 * k, tint[1] * .4 * k, tint[2] * .4 * k, 0]);   // soft glow
    taperQuad(p1, p2, w1, w2, [tint[0] * k, (tint[1] + .14) * k, (tint[2] + .1) * k, 0]);           // hot core
  }
  blob(P, wH * 2.4, [tint[0] * .35 * fade, tint[1] * .3 * fade, tint[2] * .25 * fade, 0]); blob(P, wH * .95, [1 * fade, .96 * fade, .8 * fade, 0]);
}
function proj(pos) { const m = E.vp, x = pos[0], y = pos[1], z = pos[2], w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w <= .1) return null; const cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w; return [(cx * .5 + .5) * E.W, (1 - (cy * .5 + .5)) * E.H, w]; }
function txt(s, x, y, size = 18, col = '#fff', al = 'left', bold = true) { const c = h(); c.font = `${bold ? 'bold ' : ''}${size}px "Courier New", monospace`; c.textAlign = al; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillText(s, x + 1.5, y + 1.5); c.fillStyle = col; c.fillText(s, x, y); }
function rankOf(pl) { return RANKS[rankIdx(pl ? pl.score : 0)]; }
function objText(o) { const s = o.g ? groupStat(o.g) : null; let t = o.label; if (s && o.type === 'destroy') t += ` (${s.dead}/${s.n})`; if (s && o.type === 'protect') t += ` (${s.n - s.dead}/${s.n} alive)`; if (s && o.type === 'rings') t += ` (${s.passed}/${s.n})`; if (s && o.type === 'pickup') t += ` (${s.rescued}/${s.n})`; return t; }
// predicted bomb impact point (3 passes so it follows the terrain under the fall line)
function bombImpact(p) {
  if (!(p.ord.bomb > 0 && p.alive && !p.onGround)) return null;
  let gh = G.T.height(p.pos[0], p.pos[2]), t = 0, lx = p.pos[0], lz = p.pos[2];
  for (let i = 0; i < 3; i++) { const hh = Math.max(1, p.pos[1] - gh), vy = p.vel[1]; t = (vy + Math.sqrt(vy * vy + 2 * GRAV * hh)) / GRAV; lx = p.pos[0] + p.vel[0] * t; lz = p.pos[2] + p.vel[2] * t; gh = G.T.height(lx, lz); }
  return { bp: proj([lx, gh, lz]), d: Math.hypot(lx - p.pos[0], lz - p.pos[2]) };
}
function drawBombMark(c, bi, W, H) {
  let x = bi.bp ? bi.bp[0] : W / 2, y = bi.bp ? bi.bp[1] : H + 50; const nx = clamp(x, 30, W - 30), ny = clamp(y, 70, H - 34), off = nx !== x || ny !== y;
  c.save(); c.strokeStyle = '#ff8a3a'; c.fillStyle = '#ff8a3a'; c.lineWidth = 2.5; c.beginPath(); c.arc(nx, ny, 11, 0, TAU); c.moveTo(nx - 17, ny); c.lineTo(nx + 17, ny); c.moveTo(nx, ny - 17); c.lineTo(nx, ny + 17); c.stroke();
  if (off) { const a = Math.atan2(y - ny, x - nx); c.translate(nx + Math.cos(a) * 26, ny + Math.sin(a) * 26); c.rotate(a); c.beginPath(); c.moveTo(8, 0); c.lineTo(-6, -7); c.lineTo(-6, 7); c.closePath(); c.fill(); }
  c.restore(); txt(Math.round(bi.d) + ' m', nx, ny + 32, 12, '#ffb070', 'center');
}
function drawHUD(cam) {
  const c = h(), p = G.p, S = p.spec, W = E.W, H = E.H; c.clearRect(0, 0, W, H);
  // gun sight + bomb marker
  const f = fwdVec(p), sp = proj(V.add(p.pos, V.mul(f, 350)));
  if (sp && p.alive && cam.view <= 1) { c.strokeStyle = 'rgba(255,255,200,.85)'; c.lineWidth = 2; c.beginPath(); c.arc(sp[0], sp[1], 14, 0, TAU); c.moveTo(sp[0] - 24, sp[1]); c.lineTo(sp[0] - 14, sp[1]); c.moveTo(sp[0] + 14, sp[1]); c.lineTo(sp[0] + 24, sp[1]); c.moveTo(sp[0], sp[1] - 24); c.lineTo(sp[0], sp[1] - 14); c.stroke(); c.fillStyle = 'rgba(255,255,200,.9)'; c.fillRect(sp[0] - 1.5, sp[1] - 1.5, 3, 3); }
  const bi = bombImpact(p);
  drawMarks(c, p, W, H);
  // objectives (top-left)
  const objs = G.m.objectives; if (objs.length) { c.fillStyle = 'rgba(8,12,18,.5)'; c.fillRect(14, 14, 520, 34 + objs.length * 24); txt(`${rankOf(curPilot())}  -  Mission ${G.m.n}/25  -  ${MAPS[G.m.map].label}`, 26, 38, 16, '#ffd36b');
    objs.forEach((o, i) => txt((objDone(o) ? '[x] ' : '[ ] ') + objText(o), 26, 62 + i * 24, 15, objDone(o) ? '#8f8' : '#fff')); }
  else { c.fillStyle = 'rgba(8,12,18,.45)'; c.fillRect(14, 14, 330, 34); txt(`FREE FLIGHT  -  ${MAPS[G.m.map].label}`, 26, 38, 16, '#ffd36b'); }
  txt(G.free ? `View: ${VIEWS[cam.view]}` : `Kills ${G.kills}   View: ${VIEWS[cam.view]}`, W - 20, 36, 15, '#fff', 'right');
  // the instrument panel and radar fade out when the bomb impact point would be underneath them (H hides them completely)
  { const sc0 = Math.min(1, W / 1240), rr0 = 98 * sc0, rx = W - 118 * sc0 - 10, ry = H - 118 * sc0 - 8; let ta = 1;
    if (bi) { const bx = bi.bp ? bi.bp[0] : W / 2, by = bi.bp ? bi.bp[1] : H; if ((bx < 790 * sc0 && by > H - 215 * sc0) || Math.hypot(bx - rx, by - ry) < rr0 + 60) ta = .2; }
    HUD.fade = (HUD.fade == null ? 1 : HUD.fade) + (ta - (HUD.fade == null ? 1 : HUD.fade)) * .2;
    if (!HUD.clean) { c.globalAlpha = HUD.fade; drawInstruments(c, p, W, H); drawRadar(c, p, W, H); c.globalAlpha = 1; } }
  if (!HUD.clean) drawDamage(c, p, W, H); drawTail(c, p, W, H); drawLead(c, p, W, H); drawHitFx(c, W, H);
  if (bi) drawBombMark(c, bi, W, H); // drawn last so nothing covers it
  // warnings & messages
  if (G.msgT > 0) txt(G.msg, W / 2, 110, 26, '#fff', 'center');
  const warn = []; if (p.stalled && p.alive && !p.onGround) warn.push('STALL - NOSE DOWN, ADD POWER'); else if (p.stallWarn && p.alive && !p.onGround) warn.push('STALL WARNING'); const clr = p.pos[1] - G.T.height(p.pos[0], p.pos[2]); if (p.alive && !p.onGround && clr < 45 && p.vel[1] < -3) warn.push('PULL UP'); if (G.oobT > 0) warn.push(`RETURN TO BATTLE AREA ${Math.ceil(12 - G.oobT)}`);
  warn.forEach((w, i) => txt(w, W / 2, 160 + i * 30, 28, Math.floor(tNow * 4) % 2 ? '#ff5a4a' : '#ffd34a', 'center'));
  if (p.onGround) txt(p.speed < 1 ? 'ON GROUND - Shift: throttle up, A/D or Q/E steer, then ease back (S) once the speed builds' : (p.speed < p.spec.stall ? 'TAXIING - ' + Math.round(p.speed / p.spec.stall * 100) + '% of take-off speed' : 'ROTATE - pull back gently (S)'), W / 2, 190, 17, '#cfe', 'center');
  if (G.hurtFlash > 0) { c.fillStyle = `rgba(255,50,30,${G.hurtFlash * .8})`; c.fillRect(0, 0, W, H); }
  txt('WASD/mouse fly (hold A/D to roll over)  Q/E rudder  Shift/Z throttle  Ctrl/F fine aim  H hide panels  Space guns  B bomb  X rocket  V flaps  G gear  K damage  M radar/map  , . sensitivity  Arrows look (Down = behind)  1-5 view  P pause', W / 2, 14, 11, 'rgba(255,255,255,.55)', 'center', false);
}
function panel(lines, sub, dim = .62) { const c = h(); c.fillStyle = `rgba(8,12,18,${dim})`; c.fillRect(0, 0, E.W, E.H); let y = 150; for (const [s, sz, col] of lines) { txt(s, E.W / 2, y, sz, col || '#fff', 'center'); y += sz + 14; } if (sub) txt(sub, E.W / 2, E.H - 50, 20, '#ffd36b', 'center'); }
function wrapLines(lines, maxChars) { const out = []; for (const l of lines) { let cur = ''; for (const w of l.split(' ')) { if ((cur + ' ' + w).length > maxChars) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; } out.push(cur); } return out; }

// ------------------------------------------------------------------ screens
let demoA = 0;
function renderPlaneViewer(type, fogc, meshKey) {
  const gl = E.gl, mm = MESH[meshKey || ('plane_' + type)], mp = MAPS.country; demoA += .012; const sp = PLANES[meshKey ? PLANE_KEYS[HG.plane] : type].mesh.span;
  E.begin([Math.sin(demoA * .5) * sp * 1.7, 6, -sp * 2.1 + Math.cos(demoA * .5) * 3], [0, 0, 0], 50, fogc, 1e5, 2e5, [0, 1, 0]);
  gl.disable(gl.DEPTH_TEST); E.mesh(sky || (sky = buildSky(gl, 'country')), M.trans(0, 0, 0), 1, true); gl.enable(gl.DEPTH_TEST);
  const M0 = M.mul(M.rotY(demoA), M.mul(M.rotZ(Math.sin(demoA * 2) * .12), M.id())); E.mesh(mm.body, M0); for (const pp of mm.props) E.mesh(mm.prop, M.mul(M0, M.mul(M.trans(pp[0], pp[1], pp[2]), M.rotZ(demoA * 30))));
  E.blendMeshes(true); for (const pp of mm.props) E.mesh(mm.disc, M.mul(M0, M.trans(pp[0], pp[1], pp[2] + .02)), .3, true); E.blendMeshes(false);
}
function renderTitle() {
  const c = h(); c.clearRect(0, 0, E.W, E.H); renderPlaneViewer(['camel', 'dh2', 'bristol', 'spad8'][Math.floor(demoA / 6.28) % 4], MAPS.country.fog); c.fillStyle = 'rgba(8,12,18,.45)'; c.fillRect(0, 0, E.W, E.H);
  txt('RED ACE', E.W / 2, 120, 84, '#ffd36b', 'center'); txt('a 3D tribute to Master of the Skies: The Red Ace', E.W / 2, 160, 20, '#fff', 'center');
  txt('F: FREE FLIGHT (choose plane, paint & map)', E.W / 2, 205, 18, '#ffd36b', 'center');
  txt('SELECT PILOT  (Up/Down, Enter)    N rename    Del erase', E.W / 2, 230, 16, '#bfe3ff', 'center');
  for (let i = 0; i < 6; i++) { const y = 270 + i * 44, pl = pilots[i], sel = i === slot; c.fillStyle = sel ? 'rgba(255,211,107,.25)' : 'rgba(8,12,18,.5)'; c.fillRect(330, y - 26, 620, 38);
    txt(`${i + 1}.  ${pl ? pl.name : '-- empty --'}`, 345, y, 20, sel ? '#ffd36b' : '#fff'); if (pl) txt(`${RANKS[rankIdx(pl.score)]}   M${pl.max}   ${pl.score} pts`, 940, y, 16, '#cfe', 'right'); }
  
  if (curPilot() && curPilot().finished) txt('G: goodies (cheats unlocked)', E.W / 2, E.H - 24, 14, '#ffd36b', 'center');
}
function renderBrief() {
  const pl = curPilot(), m = buildMission(pl.cur), c = h(); c.clearRect(0, 0, E.W, E.H); renderPlaneViewer(m.plane, MAPS[m.map].fog); c.fillStyle = 'rgba(8,12,18,.35)'; c.fillRect(0, 0, E.W, E.H);
  txt(`MISSION ${pl.cur} OF 25`, 60, 80, 38, '#ffd36b'); txt(`${MAPS[m.map].label.toUpperCase()}   -   ${RANKS[rankIdx(pl.score)].toUpperCase()} ${pl.name.toUpperCase()}`, 60, 112, 18, '#bfe3ff');
  txt(m.title, 60, 160, 26, '#fff'); let y = 200; for (const l of wrapLines(m.brief, 62)) { txt(l, 60, y, 18, '#e8e8e8', 'left', false); y += 26; }
  y += 14; txt('OBJECTIVES', 60, y, 18, '#ffd36b'); y += 26; for (const o of m.objectives) { txt('- ' + o.label, 60, y, 16); y += 24; }
  txt(`Your aircraft (assigned by command): ${PLANES[m.plane].label}`, E.W - 60, E.H - 120, 22, '#fff', 'right'); const S = PLANES[m.plane]; txt(S.ord ? `Armed with ${m.ordN || S.ordN} ${S.ord === 'bomb' ? 'bombs' : 'rockets'} and machine guns` : 'Machine guns', E.W - 60, E.H - 92, 17, '#ccc', 'right');
  txt(pl.max > 1 && (pl.cur > 1 || pl.cur < pl.max) ? 'Left/Right: choose mission   ' : '', E.W / 2, E.H - 50, 16, '#bfe3ff', 'center'); txt(`L: ordnance  [${LOAD_NAMES[pl.load || 0]}]     D: dogfight skill  [${SKILLS[skillIdx()]}]`, E.W - 60, E.H - 64, 17, '#bfe3ff', 'right'); txt('ENTER: TAKE OFF     Esc: pilots', E.W / 2, E.H - 24, 20, '#ffd36b', 'center');
}
function renderDebrief() {
  const c = h(), win = G.state === 'won'; renderWorld(0); c.clearRect(0, 0, E.W, E.H); const pl = curPilot();
  if (win) { const sc = G.lastScore || (G.lastScore = computeScore()), rk = RANKS[rankIdx(pl.score)]; if (G.m.n === 25) panel([['THE RED BARON IS DOWN!', 52, '#ffd36b'], ['The skies are yours, Colonel.', 24], [`Mission score ${sc}   Total ${pl.score}   Rank ${rk}`, 22, '#8f8]'], ['Goodies unlocked: press G on the pilot screen', 18, '#bfe3ff']], 'ENTER: pilots'); else panel([['MISSION COMPLETE', 54, '#7dff7d'], [`Mission score: ${sc}`, 26], [`Total score ${pl.score}   -   Rank: ${rk}`, 22, '#ffd36b'], G.promoted ? [`Promoted to ${rk}!`, 26, '#ffd36b'] : ['', 10]], 'ENTER: next mission'); }
  else if (G.free) panel([['CRASHED', 54, '#ff6b5a'], [G.p.crashed ? 'You crashed.' : 'You were shot down.', 24]], 'ENTER: fly again     Esc: hangar');
  else panel([['MISSION FAILED', 54, '#ff6b5a'], [G.fail || (G.p.crashed ? 'You crashed.' : 'You were shot down.'), 24]], 'ENTER: try again     Esc: pilots');
}
function renderLoading() { const c = h(); c.clearRect(0, 0, E.W, E.H); E.gl.clearColor(.1, .12, .15, 1); E.gl.clear(E.gl.COLOR_BUFFER_BIT); txt(loadMsg, E.W / 2, E.H / 2, 28, '#fff', 'center'); }
function renderGoodies() { const c = h(), pl = curPilot(); c.clearRect(0, 0, E.W, E.H); renderPlaneViewer('baron', MAPS.country.fog); panel([['GOODIES', 50, '#ffd36b'], ['Unlocked by finishing the war. Toggle with the number keys.', 18], [`1  Invincibility:   ${pl.cheat.invincible ? 'ON' : 'off'}`, 24], [`2  Turbo booster (hold T):   ${pl.cheat.booster ? 'ON' : 'off'}`, 24], [`3  Unlimited bombs and rockets:   ${pl.cheat.unlimited ? 'ON' : 'off'}`, 24], ['4  Fly any mission (Left/Right on briefing)', 20, '#ccc']], 'Esc: back', .5); }

// ------------------------------------------------------------------ main loop
function finishMission() {
  const pl = curPilot(); if (!pl || G.finished) return; G.finished = true;
  if (G.state === 'won') { const sc = computeScore(), before = rankIdx(pl.score); G.lastScore = sc; if (pl.cur >= pl.max || !pl.replayed) { pl.score += sc; } pl.kills += G.kills; if (pl.cur === pl.max) pl.max = Math.min(25, pl.max + 1); if (G.m.n === 25) pl.finished = true; else if (pl.cur === G.m.n) pl.cur = Math.min(25, pl.cur + 1); G.promoted = rankIdx(pl.score) > before; savePilots(); }
}
function handleInput() {
  const k = D.pressed;
  if (screen === 'title') {
    if (k.ArrowUp) slot = (slot + 5) % 6; if (k.ArrowDown) slot = (slot + 1) % 6; for (let i = 0; i < 6; i++) if (k['Digit' + (i + 1)]) slot = i;
    if (k.KeyN) { const nm = prompt('Pilot name:', pilots[slot] ? pilots[slot].name : 'Pilot ' + (slot + 1)); if (nm) { if (!pilots[slot]) pilots[slot] = newPilot(nm.slice(0, 16)); else pilots[slot].name = nm.slice(0, 16); savePilots(); } }
    if (k.Delete && pilots[slot] && confirm('Erase this pilot?')) { pilots[slot] = null; savePilots(); }
    if (k.KeyG && curPilot() && curPilot().finished) screen = 'goodies'; if (k.KeyF) { applyHangar(); screen = 'hangar'; }
    if (k.Enter || (AUTO && !pilots[slot])) { if (!pilots[slot]) { pilots[slot] = newPilot('Pilot ' + (slot + 1)); if (qs.get('m')) { pilots[slot].max = pilots[slot].cur = clamp(+qs.get('m'), 1, 25); } savePilots(); } screen = 'brief'; if (AUTO) startMission(curPilot().cur); }
  } else if (screen === 'hangar') { hangarInput(k);
  } else if (screen === 'brief') {
    const pl = curPilot(); if (k.ArrowLeft && pl.cur > 1) pl.cur--; if (k.ArrowRight && pl.cur < pl.max) pl.cur++; if (k.Escape) screen = 'title'; if (k.KeyD) { HG.skill = (skillIdx() + 1) % 3; try { localStorage.setItem('redace3d.hangar', JSON.stringify(HG)); } catch (_) { } } if (k.KeyL) pl.load = ((pl.load || 0) + 1) % 4; if (k.Enter) startMission(pl.cur);
  } else if (screen === 'goodies') { const pl = curPilot(); if (k.Digit1) pl.cheat.invincible = !pl.cheat.invincible; if (k.Digit2) pl.cheat.booster = !pl.cheat.booster; if (k.Digit3) pl.cheat.unlimited = !pl.cheat.unlimited; if (k.Digit4) { pl.max = 25; } if (k.Escape) screen = 'title'; savePilots(); }
  else if (screen === 'play') {
    if (k.KeyP || k.Escape) { paused = !paused; if (paused && document.pointerLockElement) document.exitPointerLock(); } if (k.KeyC) G.cam.view = (G.cam.view + 1) % 5; if (k.KeyK) HUD.dmg = !HUD.dmg; if (k.KeyH) HUD.clean = !HUD.clean; if (k.KeyM) HUD.map = !HUD.map; for (let i = 0; i < 5; i++) if (k['Digit' + (i + 1)]) G.cam.view = i;
    if (paused && (k.Enter || k.Click)) { paused = false; try { if (!AUTO) E.hudc.requestPointerLock(); } catch (_) { } }
    if (paused && k.KeyR) { paused = false; if (G.free) startMission(0, true); else startMission(G.m.n); }
    if (paused && k.KeyQ) { paused = false; screen = G && G.free ? 'hangar' : 'title'; }
    if (G.state === 'won' || G.state === 'lost' || (G.state === 'dying' && G.endT > 2.6)) { if (G.state === 'dying') G.state = 'lost'; if (G.endT > 2.5) { finishMission(); screen = 'debrief'; if (document.pointerLockElement) document.exitPointerLock(); } }
  } else if (screen === 'debrief') {
    if (G.free) { if (k.Enter) startMission(0, true); if (k.Escape) screen = 'hangar'; } else if (k.Enter || AUTO) { if (G.state === 'won') { if (G.m.n === 25) screen = 'title'; else { screen = 'brief'; } } else startMission(curPilot().cur); } if (!G.free && k.Escape) screen = 'title';
  }
  D.pressed = {};
}
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now; tNow += dt;
  try {
    handleInput();
    if (screen === 'play' && G && !paused) { acc += dt; let n = 0; while (acc >= 1 / 60 && n++ < 4) { stepSim(1 / 60); acc -= 1 / 60; } if (n >= 4) acc = 0; }
    draw(dt); engineSound();
  } catch (e) { console.error(e); const c = h(); c.fillStyle = '#000'; c.fillRect(0, 0, E.W, E.H); txt('ERROR: ' + e.message, 30, 60, 20, '#f66'); }
  requestAnimationFrame(frame);
}
function draw(dt) {
  if (screen === 'title') renderTitle(); else if (screen === 'hangar') renderHangar(); else if (screen === 'brief') renderBrief(); else if (screen === 'goodies') renderGoodies(); else if (screen === 'loading') renderLoading();
  else if (screen === 'play') { const cam = renderWorld(paused ? 0 : dt); drawHUD(cam); if (paused) panel([['PAUSED', 54], ['R: restart mission', 22, '#bfe3ff'], ['', 10], ['TAIL-GUNNER TIPS', 20, '#ffd36b'], ['1. Break hard: roll (A/D) and pull (S) across his nose. He cannot follow a tight turn at your speed.', 16, '#fff'], ['2. Cut the throttle (Z) and drop flaps (V): he overshoots, then you reverse onto his tail.', 16, '#fff'], ['3. Loop or half-loop over the top (hold S): a stalling chaser falls behind.', 16, '#fff'], ['4. Dive for speed, then zoom-climb. Hold the Down arrow to look behind you.', 16, '#fff']], 'ENTER / click: resume     R: restart mission     Q: quit'); if (D.keys.Tab) { const c = h(); c.fillStyle = 'rgba(8,12,18,.75)'; c.fillRect(300, 180, 680, 80 + G.m.objectives.length * 30); txt('OBJECTIVES', 330, 220, 22, '#ffd36b'); G.m.objectives.forEach((o, i) => txt(objText(o), 330, 256 + i * 30, 18)); } }
  else if (screen === 'debrief') renderDebrief();
}
window.RA = { startFree: () => { startMission(0, true); }, HG, applyHangar, set screenName(v) { screen = v; }, get G() { return G; }, get assets() { return assets; }, get screen() { return screen; }, set screen(v) { screen = v; }, startMission, step: (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) stepSim(dt); }, curPilot, draw: () => { draw(1 / 60); }, buildMission, pilots: () => pilots };
function boot() {
  E.init(document.getElementById('gl'), document.getElementById('hud'));
  for (const n of SHEET_NAMES) useFallback(n);
  for (const k in PLANES) buildPlane(E.gl, k); buildGround(E.gl); buildBoats(E.gl); try { applyHangar(); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}
try { boot(); } catch (e) { document.body.innerHTML = '<pre style="color:#f66;padding:20px">Could not start: ' + e.message + '</pre>'; console.error(e); }
