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
  - the flock's random waves are replaced by the radio: engine.js (inserted
    whole) is what the flock does in each section of the mix
  - the piece's own sound, HUD, mode cycle and minted birds are off
  - diagram.js (inserted after engine.js) draws the magnetoreception
    infographic over the scene; I toggles it, ?clean starts without it
  - overlay.html handles the sound:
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
    "    const a = Math.random() * Math.PI * 2;\n    M.base.set(Math.cos(a) * 32, 23, Math.sin(a) * 32);\n    if (FIELD) M.base.set(0, 14, 0);")
# The camera frames the empty plot, so the flock roams less far from it.
sub("    M.base.x + Math.sin(M.t * 0.13) * 16,\n    M.base.y + Math.sin(M.t * 0.21) * 5,\n    M.base.z + Math.cos(M.t * 0.11) * 16);",
    "    M.base.x + Math.sin(M.t * 0.13) * (FIELD ? 7 : 16),\n    M.base.y + Math.sin(M.t * 0.21) * (FIELD ? 3 : 5),\n    M.base.z + Math.cos(M.t * 0.11) * (FIELD ? 7 : 16));")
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
  if (FIELD) _fieldFrame(M, dt);
}
""" + (here / 'engine.js').read_text(encoding='utf-8') + (here / 'diagram.js').read_text(encoding='utf-8'))
sub("      if (k > 0) desired.add(_flightTmp.set(-M.avgDir.z, 0.35, M.avgDir.x).multiplyScalar(k * 1.4 * M.pulseSign));\n    }\n",
    "      if (k > 0) desired.add(_flightTmp.set(-M.avgDir.z, 0.35, M.avgDir.x).multiplyScalar(k * 1.4 * M.pulseSign));\n    }\n    if (FIELD) _fieldSteer(bird, pos, desired, t);\n")
sub("  bd.flapPhase = (bd.flapPhase || 0) + dt * bd.flapSpd * (flying ? (bd.flapMul || 1) : 1);\n",
    "  bd.flapPhase = (bd.flapPhase || 0) + dt * bd.flapSpd * (flying ? (bd.flapMul || 1) : 1);\n  if (FIELD && flying) _fieldWing(bd, dt);\n")
# Grounded birds stay down until a tone or the time section lifts them.
sub("if (!b.murmur && (FIELD || b.bd.family === 1) && !b.departing",
    "if (!b.murmur && !b.grounded && (FIELD || b.bd.family === 1) && !b.departing")
sub("if (bird.stateT > bird.stateDur && Math.random() < flyChance", "if (!bird.grounded && bird.stateT > bird.stateDur && Math.random() < flyChance")
sub("if (!bird || bird.state === 'migrating' || bird.murmur) continue;", "if (!bird || bird.state === 'migrating' || bird.murmur || bird.grounded) continue;")
# Antenna keeps flying birds 3.8 m up; a bird coming down into the grass needs to go lower.
sub("  mesh.position.y = THREE.MathUtils.clamp(mesh.position.y, bounds.minY, bounds.maxY);\n  if ((mesh.position.y >= bounds.maxY",
    "  mesh.position.y = THREE.MathUtils.clamp(mesh.position.y, FIELD && bird.grounded ? -50 : bounds.minY, bounds.maxY);\n  if ((mesh.position.y >= bounds.maxY")
sub("function _updateBirdPopulation(dt, t) {", "function _updateBirdPopulation(dt, t) {\n  if (FIELD && _field.ending) return;   // after the mix the sky stays empty")
sub("!b.mintedEntry && !b.murmur);", "!b.mintedEntry && !b.murmur && !b.grounded);")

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
