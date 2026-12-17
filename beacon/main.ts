// ============================================================
//  GHOST HUNTER - the ghost beacon (micro:bit V2, hidden)
//
//  * Broadcasts a PING every gproto.PING_MS on radio group
//    gproto.GROUP (see proto.ts). The scanner measures how
//    strong each ping arrives.
//  * Looks alive: a faint ghost floats on the 5x5 LEDs, and
//    every few seconds it gives a soft "oooOOooo" hint sound.
//  * When the scanner captures it (CAUGHT), it plays a capture
//    jingle and shows a happy captured face until the next hunt
//    (NEW_HUNT from the scanner, or A+B here).
//
//  Buttons on the ghost:
//    A      hint sound on / off (stealth ghost)
//    B      show this ghost's ID number (to check which ghost is which)
//    A+B    back to haunting (start a new hunt by hand)
// ============================================================

// ---------- settings you may want to change ----------
const HINT_EVERY_MS = 9000      // a hint sound this often (if hint sound is on)
const HAUNT_BRIGHTNESS = 24     // 0..255: faint LEDs while hiding
const CAUGHT_BRIGHTNESS = 200

// ---------- state ----------
const GHOST_ID = (control.deviceSerialNumber() & 0xff) || 1
let state = gproto.ST_HAUNTING
let hunt = 0
let seq = 0
let hintOn = true
let lastHint = 0
let busyLeds = false            // a message is on the LEDs: don't animate over it

// ---------- pictures ----------
const GHOST_A = images.createImage(`
    . # # # .
    # . # . #
    # # # # #
    # # # # #
    # . # . #
    `)
const GHOST_B = images.createImage(`
    . # # # .
    # . # . #
    # # # # #
    # # # # #
    . # . # .
    `)
const HAPPY = images.createImage(`
    # # # # #
    # . . . #
    # # . # #
    # . . . #
    # # # # #
    `)
const SMILE = images.createImage(`
    . . . . .
    . # . # .
    . . . . .
    # . . . #
    . # # # .
    `)

// ---------- sounds ----------
function ghostHint() {
    // a soft rising-and-falling "oooOOooo"
    music.play(music.createSoundExpression(WaveShape.Sine, 330, 520, 70, 10, 700,
        SoundExpressionEffect.Vibrato, InterpolationCurve.Curve), music.PlaybackMode.InBackground)
}

function captureJingle() {
    control.inBackground(function () {
        // sucked into the trap ...
        music.play(music.createSoundExpression(WaveShape.Sawtooth, 1400, 120, 160, 40, 600,
            SoundExpressionEffect.Warble, InterpolationCurve.Linear), music.PlaybackMode.UntilDone)
        // ... and a little victory tune
        const notes = [523, 659, 784, 1047]
        for (let i = 0; i < notes.length; i++) {
            music.play(music.createSoundExpression(WaveShape.Square, notes[i], notes[i], 140, 100, i == 3 ? 300 : 110,
                SoundExpressionEffect.None, InterpolationCurve.Linear), music.PlaybackMode.UntilDone)
        }
    })
}

function hauntAgainSound() {
    music.play(music.createSoundExpression(WaveShape.Triangle, 200, 700, 120, 0, 350,
        SoundExpressionEffect.None, InterpolationCurve.Curve), music.PlaybackMode.InBackground)
}

// ---------- state changes ----------
function setCaught(h: number) {
    state = gproto.ST_CAUGHT
    hunt = h
    led.setBrightness(CAUGHT_BRIGHTNESS)
    busyLeds = true
    captureJingle()
    control.inBackground(function () {
        for (let i = 0; i < 4; i++) {
            HAPPY.showImage(0)
            basic.pause(250)
            basic.clearScreen()
            basic.pause(120)
        }
        busyLeds = false
    })
}

function setHaunting(h: number) {
    state = gproto.ST_HAUNTING
    hunt = h
    led.setBrightness(HAUNT_BRIGHTNESS)
    lastHint = control.millis()
    hauntAgainSound()
}

// ---------- radio ----------
radio.setGroup(gproto.GROUP)
radio.setTransmitPower(gproto.GHOST_TX_POWER)

radio.onReceivedBuffer(function (b: Buffer) {
    if (b.length < 4 || b[0] != gproto.MAGIC || b[2] != GHOST_ID) return
    const t = b[1]
    const h = b[3]
    if (t == gproto.CAUGHT) {
        if (state != gproto.ST_CAUGHT || hunt != h) setCaught(h)
    } else if (t == gproto.NEW_HUNT) {
        if (state != gproto.ST_HAUNTING || hunt != h) setHaunting(h)
    }
})

// the ping: the scanner reads its signal strength
control.inBackground(function () {
    const p = pins.createBuffer(gproto.PACKET_LEN)
    while (true) {
        p[0] = gproto.MAGIC
        p[1] = gproto.PING
        p[2] = GHOST_ID
        p[3] = state
        p[4] = hunt
        p[5] = seq
        seq = (seq + 1) & 0xff
        radio.sendBuffer(p)
        // a little jitter, so two ghosts never stay in step and collide
        basic.pause(gproto.PING_MS - 10 + Math.randomRange(0, 20))
    }
})

// ---------- buttons ----------
input.onButtonPressed(Button.A, function () {
    hintOn = !hintOn
    busyLeds = true
    basic.showIcon(hintOn ? IconNames.Yes : IconNames.No, 0)
    basic.pause(600)
    busyLeds = false
})
input.onButtonPressed(Button.B, function () {
    busyLeds = true
    led.setBrightness(CAUGHT_BRIGHTNESS)
    basic.showNumber(GHOST_ID, 120)
    led.setBrightness(state == gproto.ST_CAUGHT ? CAUGHT_BRIGHTNESS : HAUNT_BRIGHTNESS)
    busyLeds = false
})
input.onButtonPressed(Button.AB, function () {
    setHaunting((hunt + 1) & 0xff)
})

// ---------- start ----------
music.setVolume(90)
led.setBrightness(CAUGHT_BRIGHTNESS)
basic.showString("BOO", 110)
led.setBrightness(HAUNT_BRIGHTNESS)
lastHint = control.millis()

// floating ghost animation + hint sound
let frame = 0
basic.forever(function () {
    if (!busyLeds) {
        if (state == gproto.ST_HAUNTING) {
            // drift up and down a pixel by switching between two frames,
            // and blink the eyes now and then
            (frame % 2 == 0 ? GHOST_A : GHOST_B).showImage(0)
            if (frame % 9 == 8) { led.unplot(1, 1); led.unplot(3, 1) }
        } else {
            SMILE.showImage(0)
        }
    }
    frame++
    if (state == gproto.ST_HAUNTING && hintOn && control.millis() - lastHint > HINT_EVERY_MS) {
        lastHint = control.millis()
        ghostHint()
    }
    basic.pause(450)
})
