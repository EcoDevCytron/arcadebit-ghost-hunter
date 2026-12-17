// Ghost Hunter logic tests: compass maths + calibration (nav.ts) and
// signal smoothing / levels / direction memory (sig.ts), with fake sensors.
// Usage: node tests/test_logic.js <ArcadeBit_Ghost_Hunter dir> <typescript.js>
const fs = require("fs"), path = require("path"), vm = require("vm")
const root = process.argv[2]
const ts = require(path.resolve(process.argv[3]))
let fails = 0
function check(c, m) { if (!c) { fails++; console.log("FAIL: " + m) } else console.log("ok   " + m) }
Math.idiv = (a, b) => (a / b) | 0

// ---------- fake sensors ----------
// sensor frame: x = right, y = top edge, z = out of the screen
const B = 220, V = 300                  // Earth field: horizontal, downward part
const OFF = [140, -90, 60]              // this console's own magnets
// pose: degrees the console is tilted up from flat (0 = flat, 90 = upright)
let world = { h: 0, pose: 0, mirror: false, noise: 0, wobble: 0 }
let seed = 1
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5 }
function sensors() {
    const s = Math.sin(world.h * Math.PI / 180), c = Math.cos(world.h * Math.PI / 180)
    const th = (world.pose + world.wobble * rnd()) * Math.PI / 180, ts = Math.sin(th), tc = Math.cos(th)
    const a = [0, 1000 * ts, 1000 * tc]
    let m = [-B * s, B * c * tc - V * ts, -V * tc - B * c * ts]
    m = m.map((v, i) => v + OFF[i] + world.noise * rnd())
    if (world.mirror) { a[0] = -a[0]; m[0] = -m[0] }        // a sensor mounted mirror-wise
    return { a, m }
}
let now = 0
const ctx = {
    console, Math,
    tilt: { available: () => true, update() { }, axis: i => sensors().a[i] },
    compass: { available: () => true, update() { }, axis: i => sensors().m[i] },
    settings: { m: {}, exists(k) { return k in this.m }, readNumber(k) { return this.m[k] }, writeNumber(k, v) { this.m[k] = v }, remove(k) { delete this.m[k] } },
    game: { runtime: () => now },
    control: { deviceDalVersion: () => "sim" },
    radio: { setGroup() { }, onReceivedBuffer(h) { ctx.__rx = h }, receivedPacket: () => ctx.__rssi },
    RadioPacketProperty: { SignalStrength: 2 },
}
vm.createContext(ctx)
for (const f of ["shared/proto.ts", "scanner/tune.ts", "scanner/nav.ts", "scanner/sig.ts"])
    vm.runInContext(ts.transpile(fs.readFileSync(path.join(root, f), "utf8"), { target: ts.ScriptTarget.ES2017 }), ctx, { filename: f })
const { nav, sig, tune, gproto } = ctx
const angDiff = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180)

function calibrate(upPose) {
    world.pose = 0
    nav.spinStart()
    for (let h = 0; h <= 380; h += 4) { world.h = h % 360; nav.spinSample() }
    check(Math.abs(nav.turned) > 330, "turn 1 (flat): live progress " + Math.round(nav.turned) + " deg")
    world.pose = upPose === undefined ? 90 : upPose
    check(nav.spinNext(), "turn 2 starts")
    for (let h = 0; h <= 380; h += 4) { world.h = h % 360; nav.spinSample() }
    check(Math.abs(nav.turned) > 300, "turn 2 (upright): live progress " + Math.round(nav.turned) + " deg")
    return nav.spinFinish()
}

nav.init()
check(nav.ok && !nav.calibrated, "sensors found, not calibrated yet")
check(calibrate() == 0 && nav.calibrated, "two full turns to the right accepted")
function headingAt(h, pose) {
    world.h = h; world.pose = pose
    for (let i = 0; i < 30; i++) nav.update()      // let the smoothing settle
    return nav.heading
}
let worst = 0
for (const pose of [0, 30, 60, 90])
    for (let h = 0; h < 360; h += 30) worst = Math.max(worst, angDiff(headingAt(h, pose), h))
check(worst <= 2, "heading correct flat, tilted 30/60 and upright, all directions (worst error " + worst + " deg)")
check(ctx.settings.m.gh_cal == 1, "calibration saved to flash")

// the same console mounted mirror-wise: the turn must fix the direction
nav.forget(); world.mirror = true
check(calibrate() == 0, "mirrored sensor: calibration still works")
worst = 0
for (let h = 0; h < 360; h += 45) worst = Math.max(worst, angDiff(headingAt(h, 0), h), angDiff(headingAt(h, 60), h))
check(worst <= 2, "mirrored sensor: heading turns the right way (worst " + worst + ")")
world.mirror = false

// half a turn is refused
nav.forget()
world.pose = 0
nav.spinStart(); for (let h = 0; h <= 380; h += 4) { world.h = h % 360; nav.spinSample() }
world.pose = 90; nav.spinNext()
for (let h = 0; h <= 180; h += 4) { world.h = h; nav.spinSample() }
check(nav.spinFinish() == 1 && !nav.calibrated, "half a second turn: 'not a full circle'")
check(calibrate(15) == 3 && !nav.calibrated, "second turn still nearly flat: refused")
check(calibrate(10) == 3 && !nav.calibrated, "second turn tilted only 10 deg: refused")
for (const up of [25, 35, 50]) {
    nav.forget()
    check(calibrate(up) == 0, "second turn tilted " + up + " deg (comfortable play angle): accepted")
    worst = 0
    for (const pose of [0, 30, 60, 90])
        for (let h = 0; h < 360; h += 30) worst = Math.max(worst, angDiff(headingAt(h, pose), h))
    check(worst <= 3, "  ...heading correct at all tilts (worst " + worst + " deg)")
}
// shaky hands: noisy magnet readings, tilt wobbling +-8 deg, uneven speed
nav.forget(); world.noise = 12; world.wobble = 16
{
    world.pose = 0; nav.spinStart()
    for (let h = 0; h <= 375; h += 2 + 6 * Math.abs(rnd())) { world.h = h % 360; nav.spinSample() }
    world.pose = 35; nav.spinNext()
    for (let h = 0; h <= 375; h += 2 + 6 * Math.abs(rnd())) { world.h = h % 360; nav.spinSample() }
    check(Math.abs(nav.turned) >= 340, "shaky turn 2: live progress " + Math.round(nav.turned) + " deg")
    check(nav.spinFinish() == 0, "shaky hands, 35 deg tilt: accepted")
}
world.noise = 0; world.wobble = 0
worst = 0
for (const pose of [0, 30, 60, 90])
    for (let h = 0; h < 360; h += 30) worst = Math.max(worst, angDiff(headingAt(h, pose), h))
check(worst <= 5, "  ...heading still good after a shaky calibration (worst " + worst + " deg)")
check(calibrate() == 0, "recalibrate")

// ---------- signal ----------
sig.init()
function ping(rssi, id, state, hunt) {
    ctx.__rssi = rssi
    const b = Buffer.from([gproto.MAGIC, gproto.PING, id === undefined ? 42 : id, state || 0, hunt || 0, 0])
    ctx.__rx(b)
    now += gproto.PING_MS
}
check(sig.lost() && sig.percent() == 0, "no ghost yet: no signal")
ping(-80)
check(sig.ghostId == 42 && !sig.lost(), "locks onto the first ghost")
ping(-40, 7)
check(sig.raw == -80, "ignores a second ghost")
for (let i = 0; i < 20; i++) ping(-80)
check(Math.abs(sig.smooth + 80) < 0.5 && sig.level() == 0, "far: COLD, " + sig.percent() + "%")
// a single spike does not move the reading
ping(-45)
check(Math.abs(sig.smooth + 80) < 0.5, "one spike to -45 is ignored by the median")
// walking closer: it glides, it doesn't jump
const seen = []
for (let i = 0; i < 25; i++) { ping(-60); seen.push(sig.smooth) }
let maxStep = 0
for (let i = 1; i < seen.length; i++) maxStep = Math.max(maxStep, Math.abs(seen[i] - seen[i - 1]))
check(maxStep < 6 && Math.abs(sig.smooth + 60) < 1, "step from -80 to -60 glides (biggest step " + maxStep.toFixed(1) + " dB)")
check(sig.level() == 1, "-60 dBm: WARM (" + sig.percent() + "%)")
for (let i = 0; i < 25; i++) ping(-48)
check(sig.level() == 2 && sig.veryClose(), "-48 dBm: HOT and very close (" + sig.percent() + "%)")
now += tune.LOST_MS + 10
check(sig.lost() && sig.percent() == 0, "silence for " + tune.LOST_MS + " ms: no signal")
ping(-70)
check(Math.abs(sig.smooth + 70) < 0.5, "signal back: starts from the new reading")

// direction memory: turn around; the ghost is east (body blocks it facing west)
for (let turn = 0; turn < 2; turn++)
    for (let h = 0; h < 360; h += 10) {
        world.h = h; for (let i = 0; i < 3; i++) nav.update()
        const facing = angDiff(h, 90)                      // 0 = facing the ghost
        ping(-62 - Math.round(facing / 30))               // up to 6 dB weaker facing away
    }
sig.updateBearing()
check(sig.bearing >= 0 && angDiff(sig.bearing, 90) <= 23, "radar blip points at the ghost: " + sig.bearing + " deg (stands out " + sig.bearingStrength.toFixed(1) + " dB)")
// no difference between directions: no blip
sig.reset(); ping(-70)
for (let h = 0; h < 360; h += 10) { world.h = h; for (let i = 0; i < 3; i++) nav.update(); ping(-70) }
sig.updateBearing()
check(sig.bearing == -1, "even signal all round: no direction shown, just the distance ring")

console.log(fails == 0 ? "ALL LOGIC TESTS PASSED" : fails + " FAILURE(S)")
process.exit(fails ? 1 : 0)
