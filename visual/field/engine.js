// OO RADIO FIELD: what the flock does with the radio. Inserted by patch.py right
// after Antenna 137's _flightFrame. overlay.html listens to the mix and calls
// window.__field; nothing here draws anything.
//
// The flock is a compass. At rest it holds magnetic north (the site's declination,
// about 13 degrees west of true north in the Bronx), as migrating birds do.
// Broadband static disorients it, as man-made radio noise disorients robins
// (Engels et al. 2014). Each buzz is a displacement: the bearing jumps and the
// flock flinches and re-locks, like reed warblers that reoriented when their
// declination was virtually shifted from Rybachy to Scotland (Chernetsov 2017).
// Then the sections of the mix take over:
//   carrier   one flock, buzz by buzz; it locks on faster the more buzzes it hears
//   markers   the flock splits in two, one per marker, and they drift apart
//   voices    each voice grounds a few birds in the grass
//   polytone  each tone lifts grounded birds back up; the flock stacks in layers
//             and its height follows the pitch
//   time      the time signal's ticks bring every wingbeat into unison; at the
//             end of the mix the flock leaves and the sky is empty
const FIELD_DECLINATION = -12.9;   // degrees, west negative; world north is -Z
const _fieldNorth = (() => {
  const b = FIELD_DECLINATION * Math.PI / 180;
  return new THREE.Vector3(Math.sin(b), 0, -Math.cos(b));
})();
Object.assign(_field, {
  section: 'carrier',
  learn: 0,          // carrier: how readily the flock locks on (grows per buzz)
  split: 0,          // markers: 0 one flock, 1 two flocks apart
  layers: 0,         // polytone: 0 one body, 1 stacked layers
  sync: 0,           // time: 0 free wingbeats, 1 unison
  flap: 0,           // the shared wingbeat phase
  noise: 0,          // 0 clean signal, 1 heavy static: disorientation
  baseY: 14,         // the height the flock circles at (the camera frames about 5 to 24)
  ending: false,
  groups: [new THREE.Vector3(), new THREE.Vector3()],
  side: new THREE.Vector3(),
});
_field.heading.copy(_fieldNorth);
const _fieldTmp = new THREE.Vector3();
const _fieldLift = new THREE.Vector3();

function _fieldFrame(M, dt) {
  _diagStart();
  const F = _field, ease = (v, to, rate) => v + (to - v) * (1 - Math.exp(-rate * dt));
  F.split = ease(F.split, F.section === 'markers' ? 1 : 0, 0.25);
  F.layers = ease(F.layers, F.section === 'polytone' ? 1 : 0, 0.3);
  if (F.section !== 'time') F.sync = ease(F.sync, 0, 0.5);
  if (F.section !== 'carrier') F.learn = ease(F.learn, 0, 0.05);
  F.flap += dt * Math.PI * 2 * 2.2;
  M.base.y = ease(M.base.y, F.baseY, 0.4);
  // The camera circles the plot close in with a wide lens, so the flock's home
  // stays beyond the middle, on the far side from wherever the camera is.
  _fieldTmp.copy(camera.position).setY(0);
  if (_fieldTmp.lengthSq() > 1) {
    _fieldTmp.normalize().multiplyScalar(-22);
    M.base.x = ease(M.base.x, _fieldTmp.x, 0.2);
    M.base.z = ease(M.base.z, _fieldTmp.z, 0.2);
  }
  // Between buzzes the bearing relaxes back toward magnetic north.
  if (!F.gate) F.heading.lerp(_fieldNorth, 1 - Math.exp(-0.08 * dt)).normalize();
  // How hard the flock holds its bearing: hard while a buzz sounds, gently
  // otherwise, and hardly at all in static.
  const hold = (F.gate ? 3 + F.learn * 9 : 0.6) * (1 - 0.85 * F.noise);
  M.avgDir.lerp(F.heading, 1 - Math.exp(-hold * dt)).normalize();
  // Two flocks either side of the shared centre, across the heading.
  F.side.set(-F.heading.z, 0, F.heading.x);
  for (let g = 0; g < 2; g++) F.groups[g].copy(M.center).addScaledVector(F.side, (g ? 1 : -1) * 11 * F.split);
  // In the time section, grounded birds rise one by one to join the flock.
  if (F.section === 'time' && !F.ending) for (const b of birds) if (b.grounded && Math.random() < dt * 0.4) _fieldRaise(b);
}

// Per bird, inside the murmuration's steering.
function _fieldSteer(bird, pos, desired, t) {
  const F = _field;
  if (F.split > 0.01) desired.addScaledVector(_fieldTmp.subVectors(F.groups[bird.id & 1], pos), 0.035 * F.split);
  if (F.layers > 0.01) desired.y += ((bird.id % 3) - 1) * 4.5 * F.layers * 0.05;
  if (F.noise > 0.02) {
    // Each bird drifts toward its own wrong bearing.
    const a = t * 0.6 + bird.id * 2.399;
    desired.x += Math.cos(a) * F.noise * 1.5;
    desired.z += Math.sin(a * 1.31) * F.noise * 1.5;
  }
}

// Inside animateBird: pull each wingbeat toward the shared one.
function _fieldWing(bd, dt) {
  if (_field.sync < 0.001) return;
  if (_field.sync > 0.4) bd.gliding = false;
  let d = (_field.flap - bd.phase) - bd.flapPhase;
  d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
  bd.flapPhase += d * Math.min(1, _field.sync * dt * 6);
}

function _fieldFlinch(filter) {
  const M = _flight.murmur;
  for (const b of birds) {
    if (!b.murmur || b.state !== 'flying' || (filter && !filter(b))) continue;
    _fieldTmp.subVectors(b.bd.mesh.position, M.centroid).setY(0);
    if (_fieldTmp.lengthSq() > 1e-6) _fieldTmp.normalize();
    b.vel.addScaledVector(_fieldTmp, 0.05).add(_fieldLift.set(0, 0.05 + Math.random() * 0.04, 0));
    b.air.copy(b.vel);
  }
}

// Down into the grass near where it is, and it stays there.
function _fieldGround(bird) {
  const p = bird.bd.mesh.position;
  const x = p.x + (Math.random() - 0.5) * 10, z = p.z + (Math.random() - 0.5) * 10;
  const spot = { pos: new THREE.Vector3(x, terrainHeightAt(x, z), z), yaw: Math.random() * Math.PI * 2, reserved: bird.id, near: [] };
  bird.murmur = false;
  bird.grounded = true;
  bird.perch = spot;
  bird.target.copy(spot.pos).add(_fieldTmp.set(0, bird.bd.perchLift, 0));
  bird.kite = bird.soar = null;
  bird.whiffT = bird.whiffAt = -1;
  bird.state = 'landing';
  bird.stateT = 0;
  bird.stateDur = 9;
  bird.landingSettleT = 0;
}

function _fieldRaise(bird) {
  bird.grounded = false;
  bird.murmur = true;
  setBirdFlying(bird);
  bird.stateDur = 1e9;
}

window.__field = {
  section(name) {
    if (_field.section === name) return;
    _field.section = name;
    if (name === 'carrier') _field.learn = 0;
  },
  noise(level) { _field.noise = level; },
  buzz(on) {
    const M = _flight.murmur;
    _field.gate = on;
    if (!on || !M.active || _field.ending) return;
    _field.learn = Math.min(1, _field.learn + 0.04);
    _diag.flash = 1;
    // Displaced: a new bearing, near the last, sometimes reversed.
    const a = Math.atan2(_field.heading.z, _field.heading.x) + (Math.random() - 0.5) * 0.9 + (Math.random() < 0.25 ? Math.PI : 0);
    _field.heading.set(Math.cos(a), 0, Math.sin(a));
    M.pulseT = 0;
    M.pulseSign = Math.random() < 0.5 ? -1 : 1;
    M.pulseDir.copy(_field.heading);
    _fieldFlinch();
  },
  // A marker pulse; group 0 or 1 is the lower or higher of the two markers.
  marker(group) {
    if (_field.ending) return;
    _fieldFlinch(b => (b.id & 1) === group);
  },
  // A voice: a few of the lowest birds go down into the grass.
  voice() {
    if (_field.ending) return;
    const air = birds.filter(b => b.murmur && b.state === 'flying').sort((a, b) => a.bd.mesh.position.y - b.bd.mesh.position.y);
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n && i < air.length - 12; i++) _fieldGround(air[Math.floor(Math.random() * Math.min(air.length, 30))]);
  },
  // A tone, pitch 0..1 low to high: grounded birds rise, the flock follows the pitch.
  tone(pitch) {
    if (_field.ending) return;
    _field.baseY = 9 + pitch * 10;
    let n = 3 + Math.floor(Math.random() * 4);
    for (const b of birds) if (b.grounded && n-- > 0) _fieldRaise(b);
  },
  // A second tick: the shared downstroke lands on it, and unison tightens.
  tick() {
    _field.flap = Math.ceil(_field.flap / (Math.PI * 2)) * Math.PI * 2;
    if (_field.section === 'time') _field.sync = Math.min(1, _field.sync + 0.025);
  },
  // The mix is over: every bird leaves, and the sky stays empty.
  end() {
    _field.ending = true;
    _field.gate = false;
    for (const b of birds) if (!b.departing) { b.grounded = false; _birdDepart(b); }
  },
  // For testing: what the flock is doing now.
  stats() {
    const r = x => Math.round(x * 100) / 100;
    return { section: _field.section, birds: birds.filter(b => !b.departing).length,
      murmur: birds.filter(b => b.murmur).length, grounded: birds.filter(b => b.grounded && b.state === 'perched').length,
      split: r(_field.split), layers: r(_field.layers), sync: r(_field.sync), noise: r(_field.noise), learn: r(_field.learn),
      height: r(_flight.murmur.centroid.y),
      onScreen: (v => [r(v.x), r(v.y)])(_flight.murmur.centroid.clone().project(camera)) };
  },
  // For testing on machines too slow to render: step only the birds.
  simulate(seconds) {
    let t = clock.elapsedTime;
    for (let i = 0; i < seconds * 30; i++) { t += 1 / 30; _birdFrame(1 / 30, t); for (const b of birds) updateBird(b, t, 1 / 30); }
  },
  // A new play: the flock gathers again.
  reset() {
    const M = _flight.murmur;
    Object.assign(_field, { ending: false, section: 'carrier', learn: 0, split: 0, layers: 0, sync: 0, noise: 0, baseY: 14 });
    _field.heading.copy(_fieldNorth);
    for (const b of birds) if (b.grounded) _fieldRaise(b);
    // After an ending the sky is empty: start a new murmuration.
    if (birds.filter(b => !b.departing).length < 60) { M.active = false; M.done = false; }
  },
};
