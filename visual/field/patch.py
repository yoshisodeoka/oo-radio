"""Build the OO Radio field from Antenna 137.

    python patch.py path/to/antenna_137/index.html

Writes index.html beside this script. Antenna 137 embeds its textures and trees, so
the one file is the whole piece.

What changes, and nothing else:
  - no tower: the tower group is built (perches, shadows and the bird logic still
    use it) but never shown, and its warning lights are switched off
  - the clock starts just before sunset and runs in real time, so an hour-long
    show goes from low sun to dusk
  - the murmuration runs for as long as the page is open, with every bird in it
  - the flock's random waves are replaced by the Buzzer: each onset sends a wave
    through the flock and a flinch, and while a buzz sounds the whole flock turns
    to one bearing, as if it could read the signal
  - the piece's own sound, HUD, mode cycle and minted birds are off
  - nothing is drawn over the scene; overlay.html only handles the sound:
    click (without dragging) to play or stop the stand-in, drop a file or
    press L to load a take
"""
import re, sys, pathlib

src = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8')
here = pathlib.Path(__file__).parent

def sub(old, new, count=1):
    global src
    n = src.count(old)
    if n < 1 or (count and n != count):
        sys.exit(f'patch failed ({n} matches): {old[:70]!r}')
    src = src.replace(old, new)

sub('<title>Antenna 137</title>', '<title>Field</title>')

# The cache-busting reload fights an embedded page; the field does not need it.
src, n = re.subn(r"<script>\(function\(\)\{var u=new URL\(location\.href\),cb=.*?</script>\n", '', src, count=1)
assert n == 1, 'cache-buster not found'

sub("const urlParams = new URLSearchParams(location.search);",
    """const urlParams = new URLSearchParams(location.search);
// OO RADIO FIELD. See patch.py.
const FIELD = true;
const _field = {
  t0: performance.now(),
  hour0: +(urlParams.get('hour') || 16.05),   // site hour at load; runs in real time
  gate: false,                                  // a buzz is sounding
  heading: new THREE.Vector3(1, 0, 0),          // the bearing the flock turns to
};""")

sub("function getSiteHour() {",
    "function getSiteHour() {\n  if (FIELD) return (_field.hour0 + (performance.now() - _field.t0) / 3.6e6) % 24;")

# No tower.
sub("scene.add(towerGroup);", "scene.add(towerGroup);\nif (FIELD) towerGroup.visible = false;")
sub("towerGroup.visible = true;", "towerGroup.visible = !FIELD;", count=0)
sub("function updateModeCycle(dt) {", "function updateModeCycle(dt) {\n  if (FIELD) return;")
sub("function syncMintedBirds() {", "function syncMintedBirds() {\n  if (FIELD) return;")
sub("async function startAudio() {", "async function startAudio() {\n  if (FIELD) return;")

# The murmuration never ends and takes every bird.
sub("const want = (month >= 9 || month <= 2)", "const want = FIELD || (month >= 9 || month <= 2)")
sub("    const a = Math.random() * Math.PI * 2;\n    M.base.set(Math.cos(a) * 32, 23, Math.sin(a) * 32);",
    "    const a = Math.random() * Math.PI * 2;\n    M.base.set(Math.cos(a) * 32, 23, Math.sin(a) * 32);\n    if (FIELD) M.base.set(0, 17, 0);")
sub("if (!want || M.t > 540) {", "if (!want || (!FIELD && M.t > 540)) {")
sub("if (!b.murmur && b.bd.family === 1 && !b.departing",
    "if (!b.murmur && (FIELD || b.bd.family === 1) && !b.departing")
sub("b.state !== 'migrating' && Math.random() < dt * 0.3) {",
    "b.state !== 'migrating' && Math.random() < dt * (FIELD ? 4 : 0.3)) {")
sub("const MURMUR_VISITORS = [40, 75, 110];",
    "const MURMUR_VISITORS = FIELD ? [110, 190, 260] : [40, 75, 110];")
sub("M.t < 50 && Math.random() < dt * 3.5) _murmurVisitor();",
    "M.t < 50 && Math.random() < dt * (FIELD ? 9 : 3.5)) _murmurVisitor();")
# Waves come from the radio, not the dice.
sub("} else if (M.t > M.nextPulse) {", "} else if (!FIELD && M.t > M.nextPulse) {")
sub("    M.nextPulse = M.t + 4 + Math.random() * 7;\n  }\n}",
    """    M.nextPulse = M.t + 4 + Math.random() * 7;
  }
  // While the buzz sounds, the flock's heading is the signal's, not its own.
  if (FIELD && _field.gate) M.avgDir.lerp(_field.heading, 1 - Math.exp(-7 * dt)).normalize();
}

// Called by the overlay on each buzz onset and release.
window.__fieldBuzz = function (on) {
  const M = _flight.murmur;
  _field.gate = on;
  if (!on || !M.active) return;
  // A new bearing, near the last one, sometimes reversed.
  const a = Math.atan2(_field.heading.z, _field.heading.x) + (Math.random() - 0.5) * 0.9 + (Math.random() < 0.3 ? Math.PI : 0);
  _field.heading.set(Math.cos(a), 0, Math.sin(a));
  // A wave runs through the flock.
  M.pulseT = 0;
  M.pulseSign = Math.random() < 0.5 ? -1 : 1;
  M.pulseDir.copy(_field.heading);
  // And every bird flinches at the same instant: up and away from the middle.
  for (const b of birds) {
    if (!b.murmur || b.state !== 'flying') continue;
    _flightTmp.subVectors(b.bd.mesh.position, M.centroid).setY(0);
    if (_flightTmp.lengthSq() > 1e-6) _flightTmp.normalize();
    b.vel.addScaledVector(_flightTmp, 0.05).add(_flightTmp2.set(0, 0.05 + Math.random() * 0.04, 0));
    b.air.copy(b.vel);
  }
  return Math.round(((Math.atan2(_field.heading.x, -_field.heading.z) * 180 / Math.PI) + 360) % 360);
};""")

# The construction guides (golden-ratio frame, polarity spiral, tower guides and
# rulers) are 3D line groups; pin them invisible whatever the frame loop says.
sub("const _towerRulerGroup = new THREE.Group();", """const _towerRulerGroup = new THREE.Group();
if (FIELD) for (const g of [_mathFrameGroup, _polarityGroup, _towerGuideGroup, _towerRulerGroup])
  Object.defineProperty(g, 'visible', { get: () => false, set: () => {} });""")

# No overlay graphics at all: the piece's HUD, its tracking canvas and the
# tower's light canvas are hidden, and the overlay below draws nothing.
sub("</head>", """<style>
  #title,#hud,#bottom-hud-group,#embed-bar,#wallet-group,#perf-controls,#seed-mark,#mint-overlay,#scan,#warnlights,#rec-badge,#math-annotations,#math-construction,#scan-annotations,#tower-rings,#tower-structure,#drawing-boundary,#ground-wire,#flight-paths,#radio-signals,#data-stamp,#camera-readout{display:none!important}
</style>
</head>""")

overlay = (here / 'overlay.html').read_text(encoding='utf-8')
sub("</body>", overlay + "\n</body>")

(here / 'index.html').write_text(src, encoding='utf-8')
print('wrote', here / 'index.html', len(src), 'bytes')
