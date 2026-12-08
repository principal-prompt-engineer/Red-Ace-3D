'use strict';
/* hud.js - cockpit instruments, radar, target indicators, damage display */
const HUD = { dmg: true, sweep: 0 };
const D2R = Math.PI / 180;
function attitude(e) { const cp = Math.cos(e.pitch); return { pitch: Math.asin(clamp(Math.sin(e.pitch), -1, 1)), roll: cp >= 0 ? e.bank : wrapPi(e.bank + Math.PI), hdg: cp >= 0 ? e.hdg : wrapPi(e.hdg + Math.PI) }; }
function hdgDeg(h) { return ((Math.round(-h * 180 / Math.PI) % 360) + 360) % 360; } // our heading increases to the left; compass wants clockwise from north (+Z is north)

// ---- instrument helpers
function bezel(c, x, y, R) {
  const g = c.createRadialGradient(x - R * .3, y - R * .3, R * .2, x, y, R * 1.05); g.addColorStop(0, '#6a6458'); g.addColorStop(.8, '#2f2c26'); g.addColorStop(1, '#14120f');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, R + 6, 0, TAU); c.fill(); c.strokeStyle = '#b8a77a'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, R + 5, 0, TAU); c.stroke();
  c.fillStyle = '#0f1412'; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill();
}
function glass(c, x, y, R) { const g = c.createLinearGradient(x - R, y - R, x + R * .4, y + R * .6); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(.45, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); }
const A0 = Math.PI * .75, ASW = Math.PI * 1.5; // dial sweep start / span (clockwise from lower-left)
function needle(c, x, y, a, len, w, col, tail = 8) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - Math.cos(a) * tail, y - Math.sin(a) * tail); c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke(); c.fillStyle = '#d8d0b4'; c.beginPath(); c.arc(x, y, 3.5, 0, TAU); c.fill(); }
function arc(c, x, y, r, a0, a1, col, w) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'butt'; c.beginPath(); c.arc(x, y, r, a0, a1); c.stroke(); }
function ticks(c, x, y, R, n, big, maxV, lab) {
  for (let i = 0; i <= n; i++) { const a = A0 + i / n * ASW, b = i % big === 0, r1 = R - 3, r2 = R - (b ? 12 : 7); c.strokeStyle = '#e8e0c0'; c.lineWidth = b ? 2 : 1; c.beginPath(); c.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); c.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); c.stroke();
    if (b && lab) txt(String(lab(i / n * maxV)), x + Math.cos(a) * (R - 22), y + Math.sin(a) * (R - 22) + 4, 10, '#e8e0c0', 'center'); }
}

function gaugeASI(c, p, x, y, R) {
  const S = p.spec, kmh = p.speed * 3.6, MAX = 260, ang = v => A0 + clamp(v / MAX, 0, 1) * ASW, st = S.stall * 3.6, stE = st * (1 - .14 * flapAmt(p));
  bezel(c, x, y, R); arc(c, x, y, R - 6, ang(stE * .98), ang(st * 1.25), '#e2c23a', 5); arc(c, x, y, R - 6, ang(st * 1.25), ang(S.vmax * 3.6 * .98), '#4fc25a', 5); arc(c, x, y, R - 6, ang(S.vmax * 3.6 * .98), ang(MAX), '#d8443a', 5);
  c.strokeStyle = '#fff'; c.lineWidth = 3; const a = ang(stE); c.beginPath(); c.moveTo(x + Math.cos(a) * (R - 3), y + Math.sin(a) * (R - 3)); c.lineTo(x + Math.cos(a) * (R - 15), y + Math.sin(a) * (R - 15)); c.stroke();
  ticks(c, x, y, R - 8, 13, 2, MAX, v => Math.round(v / 10)); txt('AIRSPEED', x, y + 22, 9, '#b8a77a', 'center'); txt('km/h x10', x, y + 33, 8, '#8a8068', 'center'); txt(String(Math.round(kmh)), x, y + R * .6, 13, p.stallWarn ? (Math.floor(tNow * 6) % 2 ? '#ff5a4a' : '#ffd34a') : '#fff', 'center');
  needle(c, x, y, ang(kmh), R - 14, 3, '#ffb347'); glass(c, x, y, R);
}
function gaugeHorizon(c, p, x, y, R) {
  const at = attitude(p); bezel(c, x, y, R); c.save(); c.beginPath(); c.arc(x, y, R - 2, 0, TAU); c.clip(); c.translate(x, y); c.rotate(-at.roll);
  const k = R / .55, off = at.pitch * k; // pixels per radian
  c.fillStyle = '#4f86c6'; c.fillRect(-R * 2, -R * 3 + off, R * 4, R * 3); c.fillStyle = '#7a5a36'; c.fillRect(-R * 2, off, R * 4, R * 3);
  const sg = c.createLinearGradient(0, off - 40, 0, off + 40); sg.addColorStop(0, 'rgba(255,255,255,.25)'); sg.addColorStop(.5, 'rgba(255,255,255,0)'); c.fillStyle = sg; c.fillRect(-R * 2, off - 40, R * 4, 40);
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-R * 2, off); c.lineTo(R * 2, off); c.stroke();
  c.lineWidth = 1.5; c.font = 'bold 9px monospace'; c.fillStyle = '#fff'; c.textAlign = 'center';
  for (let d = -80; d <= 80; d += 10) { if (!d) continue; const yy = off - d * D2R * k, w = d % 20 ? 10 : 22; c.beginPath(); c.moveTo(-w, yy); c.lineTo(w, yy); c.stroke(); if (!(d % 20)) { c.fillText(String(Math.abs(d)), -w - 10, yy + 3); c.fillText(String(Math.abs(d)), w + 10, yy + 3); } }
  c.restore();
  // roll scale
  c.save(); c.translate(x, y); c.strokeStyle = '#fff'; c.lineWidth = 2; for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const a = -Math.PI / 2 + d * D2R, r1 = R - 3, r2 = R - (d % 30 === 0 ? 12 : 8); c.beginPath(); c.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); c.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); c.stroke(); }
  c.rotate(-at.roll); c.fillStyle = '#ffd34a'; c.beginPath(); c.moveTo(0, -R + 3); c.lineTo(-6, -R + 15); c.lineTo(6, -R + 15); c.closePath(); c.fill(); c.restore();
  c.strokeStyle = '#ffb347'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 30, y); c.lineTo(x - 10, y); c.lineTo(x - 10, y + 6); c.moveTo(x + 30, y); c.lineTo(x + 10, y); c.lineTo(x + 10, y + 6); c.stroke(); c.fillStyle = '#ffb347'; c.fillRect(x - 2, y - 2, 4, 4);
  txt('HORIZON', x, y + R - 6, 8, 'rgba(255,255,255,.7)', 'center'); glass(c, x, y, R);
}
function gaugeAlt(c, p, x, y, R) {
  const alt = Math.max(0, p.pos[1]), agl = Math.max(0, p.pos[1] - G.T.height(p.pos[0], p.pos[2])), vs = p.vel[1];
  bezel(c, x, y, R); ticks(c, x, y, R - 8, 10, 1, 1000, v => Math.round(v / 100)); const a = A0 + clamp((alt % 1000) / 1000, 0, 1) * ASW, a2 = A0 + clamp(alt / 4000, 0, 1) * ASW;
  txt('ALTITUDE', x, y - 22, 9, '#b8a77a', 'center'); txt('m  x100', x, y - 12, 8, '#8a8068', 'center');
  c.fillStyle = '#0a0d0b'; c.fillRect(x - 24, y + 14, 48, 15); txt(String(Math.round(alt)), x, y + 26, 12, '#fff', 'center'); txt('AGL ' + Math.round(agl), x, y + R * .66, 10, agl < 60 ? '#ffd34a' : '#9fd', 'center');
  // vertical speed arrow
  c.fillStyle = vs > 1 ? '#7dff9a' : vs < -1 ? '#ff8a6a' : '#9aa'; c.font = 'bold 10px monospace'; c.textAlign = 'center'; c.fillText((vs > 0 ? '+' : '') + vs.toFixed(0) + ' m/s', x, y - R * .55);
  needle(c, x, y, a2, R * .45, 3, '#aaa', 3); needle(c, x, y, a, R - 14, 3, '#ffb347'); glass(c, x, y, R);
}
function gaugeCompass(c, p, x, y, R) {
  const at = attitude(p); bezel(c, x, y, R); c.save(); c.translate(x, y); c.rotate(at.hdg); // card rotates with heading (north is +Z, our hdg increases to the left)
  for (let d = 0; d < 360; d += 10) { const a = -Math.PI / 2 + d * D2R, b = d % 30 === 0; c.strokeStyle = d === 0 ? '#ff5a4a' : '#e8e0c0'; c.lineWidth = b ? 2 : 1; c.beginPath(); c.moveTo(Math.cos(a) * (R - 3), Math.sin(a) * (R - 3)); c.lineTo(Math.cos(a) * (R - (b ? 12 : 7)), Math.sin(a) * (R - (b ? 12 : 7))); c.stroke(); }
  for (const [l, d] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) { const a = -Math.PI / 2 + d * D2R; c.save(); c.translate(Math.cos(a) * (R - 24), Math.sin(a) * (R - 24)); c.rotate(-at.hdg); c.font = 'bold 13px monospace'; c.textAlign = 'center'; c.fillStyle = l === 'N' ? '#ff5a4a' : '#fff'; c.fillText(l, 0, 4); c.restore(); }
  c.restore();
  c.fillStyle = '#ffb347'; c.beginPath(); c.moveTo(x, y - R + 4); c.lineTo(x - 5, y - R + 14); c.lineTo(x + 5, y - R + 14); c.closePath(); c.fill();
  c.strokeStyle = '#ddd'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x, y + 14); c.moveTo(x - 12, y + 2); c.lineTo(x + 12, y + 2); c.moveTo(x - 4, y + 12); c.lineTo(x + 4, y + 12); c.stroke();
  txt(String(hdgDeg(at.hdg)).padStart(3, '0') + '°', x, y + R * .62, 12, '#fff', 'center'); txt('HEADING', x, y - R * .38, 8, '#b8a77a', 'center'); glass(c, x, y, R);
}
function lamp(c, x, y, w, label, on, col) { c.fillStyle = on ? col : 'rgba(30,30,30,.8)'; c.fillRect(x, y, w, 15); c.strokeStyle = '#6a6458'; c.lineWidth = 1; c.strokeRect(x + .5, y + .5, w - 1, 15); txt(label, x + w / 2, y + 11, 10, on ? '#111' : '#777', 'center'); }
function drawInstruments(c, p, W, H) {
  const S = p.spec, sc = Math.min(1, W / 1240), R = 60, by = H - 88 - 10, xs = [74, 204, 334, 464];
  c.save(); c.translate(0, H); c.scale(sc, sc); c.translate(0, -H);
  // panel backing
  const g = c.createLinearGradient(0, by - R - 18, 0, H); g.addColorStop(0, 'rgba(20,18,14,0)'); g.addColorStop(.35, 'rgba(20,18,14,.55)'); g.addColorStop(1, 'rgba(20,18,14,.8)'); c.fillStyle = g; c.fillRect(0, by - R - 22, 760, H - by + R + 22);
  gaugeASI(c, p, xs[0], by, R); gaugeHorizon(c, p, xs[1], by, R); gaugeAlt(c, p, xs[2], by, R); gaugeCompass(c, p, xs[3], by, R);
  // throttle quadrant
  const tx = 548, ty = by - R, th = R * 2; c.fillStyle = '#14120f'; c.fillRect(tx - 8, ty - 4, 26, th + 8); c.strokeStyle = '#b8a77a'; c.lineWidth = 1.5; c.strokeRect(tx - 7.5, ty - 3.5, 25, th + 7); c.fillStyle = '#2a2824'; c.fillRect(tx + 3, ty, 4, th);
  for (let i = 0; i <= 10; i++) { c.fillStyle = '#9a9072'; c.fillRect(tx - 5, ty + th - i / 10 * th - .5, i % 5 ? 5 : 9, 1); }
  const ky = ty + th - p.thr * th; c.fillStyle = '#c8442e'; c.fillRect(tx - 5, ky - 6, 22, 12); c.fillStyle = '#e8e0c0'; c.fillRect(tx - 5, ky - 1, 22, 2); txt('THR', tx + 5, ty - 10, 9, '#b8a77a', 'center'); txt(Math.round(p.thr * 100) + '%', tx + 5, ty + th + 18, 10, '#fff', 'center');
  // annunciators + weapons
  const ax = 588, ay = by - R; const gearDown = p.cs ? p.cs.gear < .5 : p.onGround, flaps = p.cs ? p.cs.flap : 0, fm = ['AUTO', 'UP', 'HALF', 'FULL'][p.flapMode || 0], gm = ['AUTO', 'DOWN', 'UP'][p.gearMode || 0];
  const blink = Math.floor(tNow * 5) % 2;
  lamp(c, ax, ay, 66, p.stalled ? 'STALL' : 'STALL', p.stallWarn && (p.stalled || blink), '#ff5a4a'); lamp(c, ax + 72, ay, 66, 'GEAR', gearDown, '#58d66a'); lamp(c, ax, ay + 20, 66, 'FLAPS', flaps > .1, '#ffd34a'); lamp(c, ax + 72, ay + 20, 66, p.onGround ? 'GROUND' : 'AIR', p.onGround, '#6fb8ff');
  txt(`V flaps: ${fm}   G gear: ${gm}`, ax, ay + 52, 10, '#cfc6a6');
  txt(S.label, ax, ay + 70, 14, '#bfe3ff');
  const wy = ay + 90; txt(`BOMBS   ${p.ord.bomb}`, ax, wy, 14, p.ord.bomb ? '#ffd36b' : (p.maxOrd.bomb ? '#f66' : '#666')); txt('[B]', ax + 112, wy, 11, '#9a9072'); txt(`ROCKETS ${p.ord.rocket}`, ax, wy + 18, 14, p.ord.rocket ? '#ffd36b' : (p.maxOrd.rocket ? '#f66' : '#666')); txt('[X]', ax + 112, wy + 18, 11, '#9a9072');
  const hb = 138; c.fillStyle = '#222'; c.fillRect(ax, wy + 28, hb, 9); c.fillStyle = p.hp / p.maxhp > .35 ? '#5fd35f' : '#e24a3a'; c.fillRect(ax, wy + 28, hb * clamp(p.hp / p.maxhp, 0, 1), 9);
  c.restore();
}

// ---- radar
function drawRadar(c, p, W, H) {
  const sc0 = Math.min(1, W / 1240), rx = W - 118 * sc0 - 10, ry = H - 118 * sc0 - 8, R = 98 * sc0, RANGE = 1700, sc = R / RANGE; HUD.sweep = (HUD.sweep + .045) % TAU;
  const g = c.createRadialGradient(rx - R * .3, ry - R * .3, 0, rx, ry, R * 1.15); g.addColorStop(0, '#6a6458'); g.addColorStop(1, '#14120f'); c.fillStyle = g; c.beginPath(); c.arc(rx, ry, R + 9, 0, TAU); c.fill(); c.strokeStyle = '#b8a77a'; c.lineWidth = 2; c.beginPath(); c.arc(rx, ry, R + 8, 0, TAU); c.stroke();
  const bg = c.createRadialGradient(rx, ry, 0, rx, ry, R); bg.addColorStop(0, '#12301f'); bg.addColorStop(1, '#0a1a12'); c.fillStyle = bg; c.beginPath(); c.arc(rx, ry, R, 0, TAU); c.fill();
  c.save(); c.beginPath(); c.arc(rx, ry, R, 0, TAU); c.clip();
  if (HUD.map) { // terrain map mode: the real ground under and around you, scaled to the radar range and turning with your heading
    if (!G.mapImg || G.mapImgFor !== G.T) { G.mapImg = terrainCanvas(G.T, G.m.map, G.m.seed, 256, 2 * WS); G.mapImgFor = G.T; }
    const ch = Math.cos(p.hdg), sh = Math.sin(p.hdg), ss = sc * 2 * WS / 256 / (2 * WS / 256), a0 = -sc * ch, b0 = -sc * sh, c0 = sc * sh, d0 = -sc * ch, e0 = rx - (a0 * p.pos[0] + c0 * p.pos[2]), f0 = ry - (b0 * p.pos[0] + d0 * p.pos[2]);
    c.save(); c.transform(a0, b0, c0, d0, e0, f0); c.scale(1, -1); c.imageSmoothingEnabled = true; c.globalAlpha = .92; c.drawImage(G.mapImg, -WS, -WS, 2 * WS, 2 * WS); c.restore(); c.fillStyle = 'rgba(4,12,8,.18)'; c.fillRect(rx - R, ry - R, R * 2, R * 2);
  }
  // terrain-ish grid that rotates with the world
  const fx0 = [Math.sin(p.hdg), Math.cos(p.hdg)], lf = [Math.cos(p.hdg), -Math.sin(p.hdg)], rp = (pos) => { const d = [pos[0] - p.pos[0], pos[2] - p.pos[2]]; return [rx - (d[0] * lf[0] + d[1] * lf[1]) * sc, ry - (d[0] * fx0[0] + d[1] * fx0[1]) * sc]; };
  c.strokeStyle = 'rgba(80,200,120,.10)'; c.lineWidth = 1; const gs = 500 * sc, ox = ((p.pos[0] % 500) + 500) % 500, oz = ((p.pos[2] % 500) + 500) % 500;
  for (let i = -5; i <= 5; i++) for (const ax of [0, 1]) { const a = [(i * 500 - (ax ? 0 : ox)) , 0], pa = ax ? [p.pos[0] - 4000, 0, p.pos[2] - oz + i * 500] : [p.pos[0] - ox + i * 500, 0, p.pos[2] - 4000], pb = ax ? [p.pos[0] + 4000, 0, p.pos[2] - oz + i * 500] : [p.pos[0] - ox + i * 500, 0, p.pos[2] + 4000]; const A = rp(pa), B = rp(pb); c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); }
  c.strokeStyle = 'rgba(110,230,150,.28)'; for (const f of [1 / 3, 2 / 3, 1]) { c.beginPath(); c.arc(rx, ry, R * f, 0, TAU); c.stroke(); }
  c.beginPath(); c.moveTo(rx, ry - R); c.lineTo(rx, ry + R); c.moveTo(rx - R, ry); c.lineTo(rx + R, ry); c.stroke();
  // view cone
  c.fillStyle = 'rgba(120,255,170,.07)'; c.beginPath(); c.moveTo(rx, ry); c.arc(rx, ry, R, -Math.PI / 2 - .6, -Math.PI / 2 + .6); c.closePath(); c.fill();
  // sweep
  if (c.createConicGradient) { const cg = c.createConicGradient(HUD.sweep - Math.PI / 2 - 1.1, rx, ry); cg.addColorStop(0, 'rgba(110,255,160,0)'); cg.addColorStop(.17, 'rgba(110,255,160,.28)'); cg.addColorStop(.175, 'rgba(110,255,160,0)'); cg.addColorStop(1, 'rgba(110,255,160,0)'); c.fillStyle = cg; c.beginPath(); c.arc(rx, ry, R, 0, TAU); c.fill(); }
  const blip = (pos, col, sz, shape, alt, hd) => { let q = rp(pos), dd = Math.hypot(q[0] - rx, q[1] - ry), edge = false; if (dd > R - 6) { const k = (R - 6) / dd; q = [rx + (q[0] - rx) * k, ry + (q[1] - ry) * k]; edge = true; }
    c.shadowColor = col; c.shadowBlur = edge ? 0 : 8; c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 1.5; c.globalAlpha = edge ? .65 : 1;
    if (shape === 'sq') c.fillRect(q[0] - sz, q[1] - sz, sz * 2, sz * 2); else if (shape === 'dia') { c.beginPath(); c.moveTo(q[0], q[1] - sz); c.lineTo(q[0] + sz, q[1]); c.lineTo(q[0], q[1] + sz); c.lineTo(q[0] - sz, q[1]); c.closePath(); c.stroke(); }
    else if (shape === 'air') { const a = hd != null ? hd - p.hdg : 0; c.save(); c.translate(q[0], q[1]); c.rotate(-a); c.beginPath(); c.moveTo(0, -sz * 1.6); c.lineTo(sz, sz); c.lineTo(0, sz * .4); c.lineTo(-sz, sz); c.closePath(); c.fill(); c.restore(); } else { c.beginPath(); c.arc(q[0], q[1], sz, 0, TAU); c.fill(); }
    c.shadowBlur = 0; c.globalAlpha = 1;
    if (alt != null && !edge && Math.abs(alt) > 35) { c.fillStyle = col; c.beginPath(); const sy = alt > 0 ? -1 : 1; c.moveTo(q[0] + sz + 3, q[1] + sy * -3); c.lineTo(q[0] + sz + 7, q[1] + sy * 3); c.lineTo(q[0] + sz - 1, q[1] + sy * 3); c.closePath(); c.fill(); } };
  for (const e of G.gr) if (e.alive && !e.rescued && e.gd.r >= 0 && e.type !== 'ring') blip(e.pos, e.type === 'pilot' ? '#5ff' : '#ffd34a', 3, 'sq');
  for (const o of G.m.objectives) if (o.type === 'rings') { const nxt = G.gs[o.g].ents.find(r => !r.passed); if (nxt) blip(nxt.pos, '#ffd34a', 5, 'dia'); }
  if (G.m.objectives.some(o => o.type === 'land' && !objDone(o))) blip([G.airfield.x, 0, G.airfield.z], '#7dff9a', 5, 'dia');
  for (const a of G.air) if (a.alive && !a.dying) blip(a.pos, a.team === 'enemy' ? '#ff4a3a' : '#6fe66f', a.spec.bomber ? 4.5 : 3.5, 'air', a.pos[1] - p.pos[1], a.hdg);
  for (const b of G.bullets) if (b.kind === 'flak' && V.dist(b.pos || [b.x, b.y, b.z], p.pos) < 1400) blip([b.x, b.y, b.z], '#ff9a3a', 1.6, 'dot');
  c.restore();
  // compass ring ticks (rotate with heading)
  c.save(); c.translate(rx, ry); c.rotate(p.hdg); for (let d = 0; d < 360; d += 15) { const a = d * D2R, r1 = R + 1, r2 = R - (d % 90 === 0 ? 8 : d % 45 === 0 ? 6 : 3); c.strokeStyle = d === 0 ? '#ff5a4a' : '#d8d0b4'; c.lineWidth = d % 90 === 0 ? 2 : 1; c.beginPath(); c.moveTo(Math.sin(a) * r1, -Math.cos(a) * r1); c.lineTo(Math.sin(a) * r2, -Math.cos(a) * r2); c.stroke(); }
  c.restore();
  txt('N', rx + Math.sin(p.hdg) * (R - 15), ry - Math.cos(p.hdg) * (R - 15) + 4, 11, '#ff7a6a', 'center');
  // player marker
  c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 1; c.beginPath(); c.moveTo(rx, ry - 9); c.lineTo(rx + 6, ry + 7); c.lineTo(rx, ry + 3); c.lineTo(rx - 6, ry + 7); c.closePath(); c.fill(); c.stroke();
  txt('RANGE 1.7 km', rx, ry + R + 24, 10, '#9a9072', 'center'); glassCircle(c, rx, ry, R);
}
function glassCircle(c, x, y, R) { const g = c.createLinearGradient(x - R, y - R, x + R * .3, y + R * .5); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(.4, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); }

// ---- target indicators
function buildMarks(p) {
  const marks = []; const af = G.airfield;
  for (const a of G.air) if (a.alive && !a.dying && a.team === 'enemy') marks.push({ pos: a.pos, col: '#ff4a3a', tag: a.spec.bomber ? 'BOMBER' : '', ent: a });
  for (const o of G.m.objectives) if (o.type === 'destroy' || o.type === 'pickup') for (const id of (Array.isArray(o.g) ? o.g : [o.g])) for (const e of G.gs[id].ents) if (e.ent === 'ground' && e.alive && !e.rescued && e.type !== 'ring') marks.push({ pos: [e.pos[0], e.pos[1] + e.gd.cy + 6, e.pos[2]], col: o.type === 'pickup' ? '#5ff' : '#ffd34a', tag: o.type === 'pickup' ? 'PILOT' : '' });
  for (const o of G.m.objectives) if (o.type === 'rings') { const nxt = G.gs[o.g].ents.find(r => !r.passed); if (nxt) marks.push({ pos: nxt.pos, col: '#ffd34a', tag: 'RING', prio: 1 }); }
  const lo = G.m.objectives.find(o => o.type === 'land' && !objDone(o)); if (lo && G.flags.takeoff) marks.push({ pos: [af.x, af.h + 12, af.z], col: '#7dff9a', tag: 'RUNWAY', prio: 2 });
  for (const m of marks) m.d = V.dist(m.pos, p.pos); marks.sort((a, b) => (b.prio || 0) - (a.prio || 0) || a.d - b.d); return marks;
}
function drawMarks(c, p, W, H) {
  const marks = buildMarks(p), B = planeBasis(p.hdg, p.pitch, p.bank); let off = 0;
  marks.slice(0, 14).forEach((m, i) => {
    const q = proj(m.pos), dv = V.sub(m.pos, p.pos), lx = V.dot(dv, B.l), uy = V.dot(dv, B.u), fz = V.dot(dv, B.f), dy = m.pos[1] - p.pos[1], inView = q && q[0] > 30 && q[0] < W - 30 && q[1] > 30 && q[1] < H - 60;
    const hl = m.tag === 'RUNWAY' ? 'RWY' : '';
    if (inView) { c.strokeStyle = m.col; c.fillStyle = m.col; c.lineWidth = 2; c.beginPath(); c.moveTo(q[0], q[1] - 11); c.lineTo(q[0] + 11, q[1]); c.lineTo(q[0], q[1] + 11); c.lineTo(q[0] - 11, q[1]); c.closePath(); c.stroke();
      if (m.tag === 'RUNWAY') { c.beginPath(); c.moveTo(q[0], q[1] + 16); c.lineTo(q[0] - 7, q[1] + 28); c.lineTo(q[0] + 7, q[1] + 28); c.closePath(); c.fill(); }
      if (i < 5 || m.prio) { txt(Math.round(m.d) + 'm' + (Math.abs(dy) > 30 ? (dy > 0 ? '  ▲' : '  ▼') + Math.abs(Math.round(dy)) : ''), q[0], q[1] + 28 + (m.tag === 'RUNWAY' ? 14 : 0), 12, m.col, 'center'); if (m.tag) txt(m.tag, q[0], q[1] - 18, 11, m.col, 'center'); } }
    else if (off < 3 && (i < 6 || m.prio)) { off++;
      // edge arrow toward target in the plane's own frame (screen right = -left)
      let sx = -lx, sy = -uy; if (fz < 0 && Math.hypot(sx, sy) < Math.abs(fz) * .35) { sx = 0; sy = 1; } const n = Math.hypot(sx, sy) || 1; sx /= n; sy /= n;
      const mx = W / 2 - 70, my = H / 2 - 190, t = Math.min(sx ? mx / Math.abs(sx) : 1e9, sy ? my / Math.abs(sy) : 1e9), ax = W / 2 + sx * t, ay = H / 2 + sy * t * .96 - 20, ang = Math.atan2(sy, sx), pulse = .75 + .25 * Math.sin(tNow * 8);
      c.save(); c.translate(ax, ay); c.rotate(ang); c.globalAlpha = pulse; c.fillStyle = m.col; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(22, 0); c.lineTo(-10, -16); c.lineTo(-3, 0); c.lineTo(-10, 16); c.closePath(); c.stroke(); c.fill(); c.restore();
      const where = fz < 0 ? 'BEHIND' : Math.abs(uy) > Math.abs(lx) * .8 ? (uy > 0 ? 'ABOVE' : 'BELOW') : (lx > 0 ? 'LEFT' : 'RIGHT'), extra = fz < 0 && Math.abs(uy) > 60 ? (uy > 0 ? ' / ABOVE' : ' / BELOW') : fz < 0 ? (lx > 0 ? ' LEFT' : ' RIGHT') : '';
      const ty = ay + (ay > H / 2 ? -26 : 34), tag = m.tag ? m.tag + ' ' : '';
      txt(tag + where + extra, ax, ty, 13, m.col, 'center'); txt(Math.round(m.d) + 'm  ' + (Math.abs(dy) > 20 ? (dy > 0 ? '▲' : '▼') + Math.abs(Math.round(dy)) + 'm' : 'level'), ax, ty + 15, 11, m.col, 'center'); }
  });
}

// ---- aircraft damage display (toggle with K)
function dmgColor(v) { const r = v < .5 ? lerp(70, 230, v * 2) : 235, g = v < .5 ? 205 : lerp(205, 50, (v - .5) * 2); return `rgb(${r | 0},${g | 0},60)`; }
function drawDamage(c, p, W, H) {
  if (!HUD.dmg) return; const M = p.spec.mesh, Z = p.dz || { eng: 0, tail: 0, wl: 0, wr: 0, fus: 0 }, x0 = W - 128, y0 = 150, sc = 15 / Math.max(M.span, M.len) * 9;
  c.fillStyle = 'rgba(8,12,18,.55)'; c.fillRect(x0 - 112, y0 - 58, 224, 262); c.strokeStyle = 'rgba(184,167,122,.6)'; c.strokeRect(x0 - 111.5, y0 - 57.5, 223, 261); txt('AIRCRAFT STATUS  [K]', x0, y0 - 40, 11, '#ffd36b', 'center');
  c.save(); c.translate(x0, y0 + 24); c.scale(1, -1); const sp = M.span * sc, L = M.len * sc, ch = M.chord * sc, fw = Math.max(5, (M.fw || M.fh * .8) * sc * .9);
  // zones: y axis points forward (up the screen)
  const zone = (path, v, lbl) => { c.fillStyle = dmgColor(v); c.globalAlpha = .88; path(); c.fill(); c.globalAlpha = 1; c.strokeStyle = '#111'; c.lineWidth = 1; path(); c.stroke(); };
  const wingY = -L * .05, rect = (x, y, w, h) => () => { c.beginPath(); c.rect(x, y, w, h); };
  zone(rect(-sp / 2, wingY - ch / 2, sp / 2, ch), Z.wl, 'L'); zone(rect(0, wingY - ch / 2, sp / 2, ch), Z.wr, 'R');
  zone(() => { c.beginPath(); c.moveTo(0, L * .5); c.lineTo(fw / 2, L * .25); c.lineTo(fw / 2, -L * .28); c.lineTo(-fw / 2, -L * .28); c.lineTo(-fw / 2, L * .25); c.closePath(); }, Z.fus, 'F');
  zone(() => { c.beginPath(); c.moveTo(-fw / 2, L * .5); c.lineTo(fw / 2, L * .5); c.lineTo(fw / 2, L * .27); c.lineTo(-fw / 2, L * .27); c.closePath(); }, Z.eng, 'E');
  zone(() => { c.beginPath(); c.moveTo(-sp * .17, -L * .4); c.lineTo(sp * .17, -L * .4); c.lineTo(sp * .17, -L * .5); c.lineTo(-sp * .17, -L * .5); c.closePath(); c.moveTo(-fw / 2, -L * .28); c.lineTo(fw / 2, -L * .28); c.lineTo(fw / 4, -L * .5); c.lineTo(-fw / 4, -L * .5); c.closePath(); }, Z.tail, 'T');
  // hit marks sit inside the zone that was hit, placed in proportion to where on that zone the bullet landed
  const hw = Math.max(1.2, (M.fw || M.fh * .8) * .7), z0 = -L / sc * .3, z1 = L / sc * .22, tl = (v, a, b) => clamp((v - a) / (b - a), 0, 1), Lw = M.len, Sw = M.span;
  const place = (hh) => { const x = hh.x, z = hh.z;
    switch (hh.zone) {
      case 'wl': return [-tl(x, hw, Sw / 2) * sp / 2, wingY - ch / 2 + tl(z, -Lw * .3, Lw * .22) * ch];
      case 'wr': return [tl(-x, hw, Sw / 2) * sp / 2, wingY - ch / 2 + tl(z, -Lw * .3, Lw * .22) * ch];
      case 'eng': return [-clamp(x / hw, -1, 1) * fw / 2, L * .27 + tl(z, Lw * .22, Lw * .5) * L * .23];
      case 'tail': return [-clamp(x / hw, -1, 1) * sp * .17, -L * .5 + tl(z, -Lw * .5, -Lw * .3) * L * .1];
      default: return [-clamp(x / hw, -1, 1) * fw / 2, -L * .28 + tl(z, -Lw * .3, Lw * .22) * L * .53];
    } };
  const age = G.t, mr = clamp(sc * .5, 2, 4); for (const hh of p.hits || []) { const [px, py] = place(hh), a = clamp(1 - (age - hh.t) / 40, .4, 1); c.fillStyle = `rgba(20,0,0,${a})`; c.beginPath(); c.arc(px, py, mr, 0, TAU); c.fill(); c.strokeStyle = `rgba(255,236,150,${a})`; c.lineWidth = 1; c.beginPath(); c.arc(px, py, mr + .9, 0, TAU); c.stroke(); }
  c.restore(); c.font = 'bold 10px monospace'; c.textAlign = 'left'; const rows = [['ENGINE', Z.eng], ['L WING', Z.wl], ['R WING', Z.wr], ['TAIL', Z.tail], ['BODY', Z.fus]];
  rows.forEach((r, i) => { const yy = y0 + 104 + i * 13, xx = x0 - 104; txt(r[0], xx, yy + 8, 9, '#cfc6a6'); c.fillStyle = '#222'; c.fillRect(xx + 56, yy, 100, 7); c.fillStyle = dmgColor(r[1]); c.fillRect(xx + 56, yy, 100 * r[1], 7); });
  txt('Hits ' + ((p.hits || []).length), x0 + 70, y0 + 192, 10, '#cfc6a6');
}

// ------------------------------------------------------------------ chased from behind: warning and a tip
const TAIL_TIPS = ['BREAK: roll hard (A/D) and pull (S) across his nose', 'CUT THROTTLE (Z) + FLAPS (V): make him overshoot, then reverse', 'LOOP over the top (hold S): a stalling chaser falls behind', 'DIVE for speed, then zoom-climb away', 'Hold the DOWN arrow to look behind you'];
function drawTail(c, p, W, H) {
  if (!p.alive || G.state !== 'play') return; const B = planeBasis(p.hdg, p.pitch, p.bank); let worst = null, wd = 1e9;
  for (const e of G.air) { if (!e.alive || e.dying || e.team !== 'enemy' || !e.active) continue; const d = V.sub(e.pos, p.pos), l = V.len(d); if (l > 520 || l < 1) continue; if (V.dot(V.mul(d, 1 / l), V.mul(B.f, -1)) > .82 && l < wd) { wd = l; worst = e; } }
  HUD.tailT = worst ? (HUD.tailT || 0) + 1 / 60 : Math.max(0, (HUD.tailT || 0) - .05); if (!worst || HUD.tailT < .6) return;
  const flash = .65 + .35 * Math.sin(G.t * 9); c.fillStyle = `rgba(160,20,10,${.55 * flash})`; c.fillRect(W / 2 - 250, 62, 500, 52); c.strokeStyle = `rgba(255,120,90,${flash})`; c.lineWidth = 2; c.strokeRect(W / 2 - 250, 62, 500, 52);
  txt(`BOGEY ON YOUR TAIL  ${Math.round(wd)} m`, W / 2, 85, 20, '#fff', 'center'); txt(TAIL_TIPS[Math.floor(G.t / 4) % TAIL_TIPS.length], W / 2, 106, 13, '#ffe9a8', 'center');
}

// ------------------------------------------------------------------ hit confirmation: X marker where rounds land, ring on a kill, target health bar
function drawHitFx(c, W, H) {
  if (!G.hm) return;
  for (const m of G.hm) { const age = G.t - m.t, life = m.kill ? 1 : .32; if (age > life) continue; const s = proj(m.pos); if (!s) continue; const k = age / life, r = (m.kill ? 14 + 40 * k : 7 + 9 * k), a = 1 - k;
    c.save(); c.translate(s[0], s[1]); c.lineCap = 'round'; c.strokeStyle = m.kill ? `rgba(255,70,40,${a})` : `rgba(255,255,255,${a})`; c.lineWidth = m.kill ? 3 : 2;
    c.beginPath(); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(x * r * .45, y * r * .45); c.lineTo(x * r, y * r); } c.stroke();
    if (m.kill) { c.beginPath(); c.arc(0, 0, r * 1.2, 0, TAU); c.stroke(); } c.restore(); }
  const L = G.lastHit; if (L && G.t - L.t < 2.2 && L.e) { const e = L.e, f = e.maxhp ? clamp(e.hp / e.maxhp, 0, 1) : 0, a = clamp(2.2 - (G.t - L.t), 0, 1), x = W / 2, y = 150;
    c.fillStyle = `rgba(8,12,18,${.6 * a})`; c.fillRect(x - 100, y - 18, 200, 34); txt(L.name, x, y - 4, 13, `rgba(255,255,255,${a})`, 'center'); c.fillStyle = `rgba(40,40,40,${a})`; c.fillRect(x - 90, y + 3, 180, 7); c.fillStyle = f > .5 ? `rgba(220,200,80,${a})` : `rgba(230,70,50,${a})`; c.fillRect(x - 90, y + 3, 180 * f, 7); }
}

// ------------------------------------------------------------------ gun sight lead marker: aim here and your rounds meet the nearest enemy ahead
function drawLead(c, p, W, H) {
  if (!p.alive || G.state !== 'play') return; const B = planeBasis(p.hdg, p.pitch, p.bank); let best = null, bd = 800;
  for (const e of G.air) { if (!e.alive || e.dying || e.team !== 'enemy' || !e.active) continue; const r = V.sub(e.pos, p.pos), d = V.len(r); if (d < bd && V.dot(r, B.f) > d * .3) { bd = d; best = e; } }
  if (!best) return; const r = V.sub(best.pos, p.pos), w = V.sub(best.vel || [0, 0, 0], p.vel || [0, 0, 0]), s = 380; let t = V.len(r) / s;
  for (let i = 0; i < 4; i++) { const q = V.add(r, V.mul(w, t)); t = V.len(q) / s; } const lp = V.add(best.pos, V.mul(V.sub(best.vel || [0, 0, 0], p.vel || [0, 0, 0]), t)), P = V.add(p.pos, V.sub(lp, p.pos)), sp = proj(P);
  if (!sp) return; const near = bd < 450; c.save(); c.strokeStyle = near ? 'rgba(255,230,90,.95)' : 'rgba(255,230,90,.5)'; c.fillStyle = c.strokeStyle; c.lineWidth = 2; c.beginPath(); c.arc(sp[0], sp[1], 14, 0, TAU); c.stroke(); c.beginPath(); c.arc(sp[0], sp[1], 2.2, 0, TAU); c.fill();
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; c.beginPath(); c.moveTo(sp[0] + Math.cos(a) * 14, sp[1] + Math.sin(a) * 14); c.lineTo(sp[0] + Math.cos(a) * 20, sp[1] + Math.sin(a) * 20); c.stroke(); } c.restore();
}
