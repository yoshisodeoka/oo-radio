// OO RADIO FIELD: the infographic layer. Inserted by patch.py after engine.js.
// Drawn in the manner of the magnetoreception figures it comes from: thin
// field lines with arrowheads, geographic and magnetic north, isogonic lines on
// the ground, flight tracks, recovery dots for grounded birds, and an Emlen
// funnel style orientation circle beside the flock. Everything is placed in
// the 3D scene and projected, so it moves with the camera.
//   I              toggles the layer
//   ?clean         starts with it hidden
const FIELD_INCLINATION = 66;     // degrees, the Bronx
const FIELD_INTENSITY = 51;       // microtesla, the Bronx
const _diag = {
  on: !urlParams.has('clean'), started: false, cv: null, cx: null, w: 0, h: 0, dpr: 1,
  lastTrack: 0, flash: 0, rects: [],
};
const _dv = new THREE.Vector3(), _dv2 = new THREE.Vector3();
const DIAG = {
  field: 'rgba(228,232,238,0.5)', geo: '#3fb560', mag: '#f0b43c', heading: 'rgba(255,255,255,0.85)',
  iso: 'rgba(222,60,160,0.75)', track: 'rgba(95,155,235,0.4)', drop: '#f4c64e', ink: 'rgba(255,255,255,0.92)',
  font: '500 11px "Helvetica Neue", Helvetica, Arial, sans-serif',
};

function _diagStart() {
  if (_diag.started) return;
  _diag.started = true;
  const cv = _diag.cv = document.createElement('canvas');
  cv.id = 'field-diagram';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9;pointer-events:none';
  document.body.appendChild(cv);
  _diag.cx = cv.getContext('2d');
  const size = () => {
    _diag.dpr = Math.min(2, devicePixelRatio || 1);
    _diag.w = cv.width = Math.round(innerWidth * _diag.dpr);
    _diag.h = cv.height = Math.round(innerHeight * _diag.dpr);
  };
  size(); addEventListener('resize', size);
  addEventListener('keydown', e => {
    if ((e.key === 'i' || e.key === 'I') && !e.metaKey && !e.ctrlKey) { _diag.on = !_diag.on; if (!_diag.on) _diag.cx.clearRect(0, 0, _diag.w, _diag.h); }
  });
  const loop = () => { requestAnimationFrame(loop); if (_diag.on) _diagDraw(); };
  requestAnimationFrame(loop);
}

// World point to canvas pixels; null when behind the camera or far off screen.
function _dp(v) {
  _dv2.copy(v).project(camera);
  if (_dv2.z > 1 || _dv2.z < -1 || Math.abs(_dv2.x) > 3 || Math.abs(_dv2.y) > 3) return null;
  return [(_dv2.x + 1) / 2 * _diag.w, (1 - _dv2.y) / 2 * _diag.h];
}
// A polyline through world points, broken wherever a point cannot be drawn.
function _dLine(pts, dash) {
  const c = _diag.cx; let pen = false;
  c.setLineDash(dash || []);
  c.beginPath();
  for (const p of pts) { const s = _dp(p); if (!s) { pen = false; continue; } pen ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); pen = true; }
  c.stroke(); c.setLineDash([]);
}
function _dArrow(a, b, size) {
  const A = _dp(a), B = _dp(b); if (!A || !B) return;
  const c = _diag.cx, ang = Math.atan2(B[1] - A[1], B[0] - A[0]), s = size * _diag.dpr;
  c.beginPath(); c.moveTo(B[0] - Math.cos(ang - 0.5) * s, B[1] - Math.sin(ang - 0.5) * s);
  c.lineTo(B[0], B[1]); c.lineTo(B[0] - Math.cos(ang + 0.5) * s, B[1] - Math.sin(ang + 0.5) * s); c.stroke();
}
function _dText(v, text, color, dx = 6, dy = -6, align = 'left') {
  const s = _dp(v); if (!s) return;
  const c = _diag.cx; c.font = DIAG.font.replace('11px', 11 * _diag.dpr + 'px'); c.textAlign = align;
  // A label that would overlap one already drawn this frame is left out.
  const x = s[0] + dx * _diag.dpr, y = s[1] + dy * _diag.dpr, w = c.measureText(text).width, hgt = 13 * _diag.dpr;
  const x0 = align === 'left' ? x : x - w / 2;
  if (_diag.rects.some(r => x0 < r[0] + r[2] && x0 + w > r[0] && y - hgt < r[1] && y > r[1] - r[3])) return;
  _diag.rects.push([x0, y, w, hgt]);
  c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillText(text, s[0] + dx * _diag.dpr + 1, s[1] + dy * _diag.dpr + 1);
  c.fillStyle = color; c.fillText(text, s[0] + dx * _diag.dpr, s[1] + dy * _diag.dpr);
}
const _ground = (x, z, lift = 0.08) => new THREE.Vector3(x, terrainHeightAt(x, z) + lift, z);
const _bearing = v => ((Math.atan2(v.x, -v.z) * 180 / Math.PI) + 360) % 360;

function _diagDraw() {
  const c = _diag.cx, M = _flight.murmur, F = _field, t = performance.now() / 1000, d = _diag.dpr;
  c.clearRect(0, 0, _diag.w, _diag.h);
  _diag.rects = [];
  c.lineCap = 'round'; c.lineJoin = 'round';
  _diag.flash = Math.max(0, _diag.flash - 0.03);
  const O = _ground(M.base.x, M.base.z, 0);
  const n = F.heading, s = _dv.set(-n.z, 0, n.x).clone();
  const up = new THREE.Vector3(0, 1, 0);

  // Field lines: a dipole lying along the bearing the flock reads, buried under
  // the field, so its lines rise out of the ground and dip back in toward north.
  // Static shakes them; each displacement swings them round with the flock.
  c.strokeStyle = DIAG.field; c.lineWidth = 1 * d;
  c.globalAlpha = 0.55 + _diag.flash * 0.45;
  const D = 14, wob = F.noise * 2.2;
  for (const k of [-36, -18, 0, 18, 36]) {
    for (const L of [44, 78, 120]) {
      const pts = [], heads = [];
      for (let i = 2; i <= 98; i++) {
        const th = Math.PI * i / 100, r = L * Math.sin(th) ** 2;
        const u = -r * Math.cos(th), v = r * Math.sin(th) - D;
        if (v < 0) { pts.push(null); continue; }
        const jit = wob * Math.sin(u * 0.35 + t * 4 + k + L);
        const p = O.clone().addScaledVector(n, u).addScaledVector(s, k + jit * 0.6).addScaledVector(up, v + jit);
        pts.push(p);
        // Arrowheads ride along the line, south to north.
        if (((i + Math.floor(t * 6)) % 24) === 0) heads.push(i);
      }
      _dLine(pts.filter(Boolean).length ? pts.map(p => p || new THREE.Vector3(1e9, 1e9, 1e9)) : []);
      for (const i of heads) if (pts[i] && pts[i - 1]) _dArrow(pts[i - 1], pts[i], 5);
    }
  }
  c.globalAlpha = 1;

  // Isogonic lines on the ground, labelled with their declination. A
  // displacement shifts the labels, as a virtual displacement shifts the field.
  const shift = ((_bearing(n) - (_bearing(_fieldNorth)) + 540) % 360) - 180;
  c.strokeStyle = DIAG.iso; c.lineWidth = 1.2 * d;
  for (let k = -3; k <= 3; k++) {
    const pts = [];
    for (let u = -40; u <= 150; u += 5) {
      const bend = Math.sin(u * 0.02 + k) * 3;
      const x = O.x + _fieldNorth.x * u + (-_fieldNorth.z) * (k * 16 + bend), z = O.z + _fieldNorth.z * u + _fieldNorth.x * (k * 16 + bend);
      pts.push(_ground(x, z));
    }
    _dLine(pts);
    const deg = Math.round(FIELD_DECLINATION + shift + k * 2);
    _dText(pts[3], (deg > 0 ? '+' : deg < 0 ? '−' : '') + Math.abs(deg) + '°', DIAG.iso, 4, -4);
  }

  // Geographic north, magnetic north, and the bearing the flock is holding.
  const ray = (dir, len) => { const pts = []; for (let u = 0; u <= len; u += 4) pts.push(_ground(O.x + dir.x * u, O.z + dir.z * u, 0.12)); return pts; };
  c.lineWidth = 2 * d;
  c.strokeStyle = DIAG.geo; const g = ray(new THREE.Vector3(0, 0, -1), 140); _dLine(g);
  _dText(g[12], 'Geographic north', DIAG.geo, 6, -8);
  c.strokeStyle = DIAG.mag; const m = ray(_fieldNorth, 140); _dLine(m);
  _dText(m[22], 'Magnetic north  ' + FIELD_DECLINATION.toFixed(1) + '°', DIAG.mag, 6, 12);
  c.lineWidth = 1.2 * d; c.strokeStyle = DIAG.heading; const h = ray(n, 110); _dLine(h, [6 * d, 5 * d]);
  _dText(h[6], 'Flock heading  ' + String(Math.round(_bearing(n))).padStart(3, '0') + '°', DIAG.heading, 6, -8);

  // Flight tracks and, for birds grounded by the voices, where they came down.
  if (t - _diag.lastTrack > 0.1) {
    _diag.lastTrack = t;
    for (const b of birds) {
      const tr = b._trk || (b._trk = []);
      if (b.state === 'perched') { tr.length = 0; continue; }
      tr.push(b.bd.mesh.position.clone()); if (tr.length > 10) tr.shift();
    }
  }
  c.strokeStyle = DIAG.track; c.lineWidth = 1 * d;
  for (const b of birds) if (b.id % 3 === 0 && b._trk && b._trk.length > 1) _dLine(b._trk);   // a sample, as in a tracking figure
  for (const b of birds) {
    if (!b.grounded || !b.perch) continue;
    const p = _dp(b.perch.pos); if (!p) continue;
    c.beginPath(); c.arc(p[0], p[1], 3.2 * d, 0, Math.PI * 2);
    c.fillStyle = DIAG.drop; c.fill(); c.lineWidth = 1 * d; c.strokeStyle = 'rgba(40,30,10,0.8)'; c.stroke();
  }

  // The orientation circle, as in an Emlen funnel figure: each dot a bird's
  // bearing, the arrow the mean vector, gN at the top, mN at the declination.
  const air = birds.filter(b => b.murmur && b.state === 'flying' && b.vel.lengthSq() > 1e-8);
  const C = _dp(M.centroid);
  if (air.length && C) {
    const R = 54 * d;
    let cx = C[0] + 150 * d, cy = C[1] + 30 * d;
    cx = Math.min(_diag.w - R - 30 * d, Math.max(R + 30 * d, cx)); cy = Math.min(_diag.h - R - 80 * d, Math.max(R + 40 * d, cy));
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1 * d;
    c.beginPath(); c.moveTo(C[0], C[1]); c.lineTo(cx - R * 0.72, cy - R * 0.72); c.stroke();
    c.fillStyle = 'rgba(10,12,16,0.28)'; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
    c.strokeStyle = DIAG.ink; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    c.setLineDash([3 * d, 3 * d]); c.strokeStyle = 'rgba(255,255,255,0.45)';
    for (const f of [0.35, 0.6]) { c.beginPath(); c.arc(cx, cy, R * f, 0, Math.PI * 2); c.stroke(); }
    c.setLineDash([]);
    const at = (deg, r) => [cx + Math.sin(deg * Math.PI / 180) * r, cy - Math.cos(deg * Math.PI / 180) * r];
    // gN and mN ticks.
    c.strokeStyle = DIAG.geo; c.lineWidth = 2 * d; let a = at(0, R - 5 * d), b2 = at(0, R + 7 * d);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b2[0], b2[1]); c.stroke();
    c.strokeStyle = DIAG.mag; a = at(FIELD_DECLINATION, R - 5 * d); b2 = at(FIELD_DECLINATION, R + 7 * d);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b2[0], b2[1]); c.stroke();
    c.font = DIAG.font.replace('11px', 10 * d + 'px'); c.textAlign = 'center'; c.fillStyle = DIAG.ink;
    c.fillText('gN', cx, cy - R - 11 * d);
    // One dot per bird, stacked outward where bearings coincide.
    const bins = new Map(); let sx = 0, sy = 0;
    for (const b of air) {
      const deg = _bearing(b.vel), rad = deg * Math.PI / 180;
      sx += Math.sin(rad); sy += Math.cos(rad);
      const key = Math.round(deg / 6), k = bins.get(key) || 0; bins.set(key, k + 1);
      if (k > 3) continue;
      const p = at(key * 6, R + (4 + k * 4.5) * d);
      c.beginPath(); c.arc(p[0], p[1], 1.9 * d, 0, Math.PI * 2); c.fill();
    }
    const r = Math.hypot(sx, sy) / air.length, mean = (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360;
    c.strokeStyle = DIAG.ink; c.lineWidth = 1.6 * d;
    const tip = at(mean, R * r);
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(tip[0], tip[1]); c.stroke();
    const ang = Math.atan2(tip[1] - cy, tip[0] - cx), hs = 6 * d;
    c.beginPath(); c.moveTo(tip[0] - Math.cos(ang - 0.45) * hs, tip[1] - Math.sin(ang - 0.45) * hs); c.lineTo(tip[0], tip[1]);
    c.lineTo(tip[0] - Math.cos(ang + 0.45) * hs, tip[1] - Math.sin(ang + 0.45) * hs); c.stroke();
    c.beginPath(); c.arc(cx, cy, 2 * d, 0, Math.PI * 2); c.fill();
    c.textAlign = 'left'; c.font = DIAG.font.replace('11px', 10 * d + 'px');
    const lines = [`n ${air.length}   r ${r.toFixed(2)}   α ${String(Math.round(mean)).padStart(3, '0')}°`,
      `inclination ${FIELD_INCLINATION}°   ${FIELD_INTENSITY} µT`,
      F.noise > 0.15 ? `static ${Math.round(F.noise * 100)}%: disoriented` : F.gate ? 'buzz: displaced' : 'oriented'];
    lines.forEach((l, i) => { c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillText(l, cx - R + 1, cy + R + (40 + i * 14) * d + 1); c.fillStyle = DIAG.ink; c.fillText(l, cx - R, cy + R + (40 + i * 14) * d); });
  }
}
