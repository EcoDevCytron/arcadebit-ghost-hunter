// ============================================================
//  GHOST HUNTER - screens: title, compass calibration, radar,
//  capture mini-game, trap, results
//
//  Drawing: the radar screen lives in one persistent 160x128
//  canvas. Each frame only the radar disc is restored from a
//  pre-drawn copy and the sweep/blip drawn on top; the side
//  panel is redrawn only when one of its values changes, and
//  the title bar and footer only when the screen is entered.
//  (MakeCode Arcade still sends the whole frame to the LCD, so
//  the saving is in drawing work, which is what costs time.)
// ============================================================

namespace gh {
    const M_TITLE = 0
    const M_CALIB = 1
    const M_RADAR = 2
    const M_CAPTURE = 3
    const M_TRAP = 4
    const M_CAUGHT = 5
    const M_ESCAPED = 6

    let mode = M_TITLE
    let modeAt = 0
    let lastT = 0

    // ---------- hunt / score ----------
    let hunt = 0
    let newPending = false      // NEW_HUNT not yet confirmed by the ghost
    let lastSend = 0
    let huntAt = 0
    let armed = false           // capture allowed (after the ghost was re-hidden)
    let holdAt = 0              // when "very close" started (0 = not now)
    let score = 0
    let caught = 0
    let best = 0
    let total = 0
    let lastPoints = 0
    let confirmed = false
    let soundOn = true
    let lastBeep = 0
    let pulseAt = 0

    // ---------- radar geometry ----------
    const CX = 56
    const CY = 68
    const R = 48
    let SIN: number[] = []      // x1024, index = degrees
    let COS: number[] = []
    let canvas: Image = null
    let disc: Image = null
    let panelKey = ""
    let lastNav = 0
    let lastBearingCalc = 0
    const BIG = image.scaledFont(image.font8, 2)

    // ---------- calibration ----------
    let calStep = 0             // 0 ready (flat), 1 turning flat, 2 ready (upright), 3 turning upright, 4 done, 5 failed
    let calMsg = ""

    // ---------- capture ----------
    let gx = 80
    let gy = 60
    let gtx = 80
    let gty = 60
    let gNext = 0
    let gHidden = 0             // invisible (blinking away) until this time
    let rx = 80
    let ry = 96
    let hits = 0
    let timeLeft = 0
    let lastZap = 0
    let zapUntil = 0
    let hitUntil = 0
    let lastSecond = 0
    let arena: Image = null
    let trapFromX = 0
    let trapFromY = 0
    /** test hook for the simulator tests only: the reticle follows the ghost */
    export let autoAim = false

    // =====================================================================
    export function init() {
        for (let d = 0; d < 360; d++) {
            SIN.push(Math.round(Math.sin(d * Math.PI / 180) * 1024))
            COS.push(Math.round(Math.cos(d * Math.PI / 180) * 1024))
        }
        art.init()
        canvas = image.create(160, 128)
        makeDisc()
        makeArena()
        best = settings.exists("gh_best") ? settings.readNumber("gh_best") : 0
        total = settings.exists("gh_total") ? settings.readNumber("gh_total") : 0
        soundOn = !settings.exists("gh_snd") || settings.readNumber("gh_snd") == 1
        lastT = game.runtime()
        setMode(M_TITLE)

        scene.setBackgroundColor(art.C_BLACK)
        scene.createRenderable(0, function (t: Image, cam: scene.Camera) { draw(t) })
        game.onUpdate(update)
        controller.A.onEvent(ControllerButtonEvent.Pressed, onA)
        controller.B.onEvent(ControllerButtonEvent.Pressed, onB)
        controller.menu.onEvent(ControllerButtonEvent.Pressed, onMenu)
    }

    function setMode(m: number) {
        mode = m
        modeAt = game.runtime()
        holdAt = 0
        if (m == M_RADAR) {
            panelKey = ""
            canvas.fill(art.C_PANEL)
            drawTopBar(canvas)
            footer(canvas, "B: sound  MENU: title")
        }
        if (m == M_TITLE || m == M_CALIB) leds.show(GHOST_LEDS)
        if (m == M_CAPTURE) leds.show(TARGET_LEDS)
        if (m == M_CAUGHT) leds.show(leds.HEART)
        if (m == M_ESCAPED) leds.show(leds.SAD)
    }

    // the 5x5 LEDs of the ARCADE:BIT's micro:bit
    const GHOST_LEDS = ".###." + "#.#.#" + "#####" + "#####" + "#.#.#"
    const BLANK_LEDS = "....................."+"...."
    const TARGET_LEDS = "..#.." + ".#.#." + "##.##" + ".#.#." + "..#.."

    // =====================================================================
    //  hunting
    function startHunt() {
        hunt = ((sig.ghostHunt >= 0 ? sig.ghostHunt : Math.randomRange(0, 250)) + 1) & 0xff
        newPending = true
        huntAt = game.runtime()
        armed = false
        setMode(M_RADAR)
    }

    function send(type: number) {
        if (sig.ghostId < 0) return
        const b = control.createBuffer(4)
        b[0] = gproto.MAGIC
        b[1] = type
        b[2] = sig.ghostId
        b[3] = hunt
        radio.sendBuffer(b)
    }

    function startCapture() {
        sfx.lockOn()
        gx = 80; gy = 56; gtx = 80; gty = 56
        gNext = 0
        gHidden = 0
        rx = 80; ry = 96
        hits = 0
        timeLeft = tune.CAPTURE_SECONDS * 1000
        lastSecond = tune.CAPTURE_SECONDS
        lastZap = 0
        zapUntil = 0
        hitUntil = 0
        setMode(M_CAPTURE)
    }

    function ghostSpeed(): number {
        return 45 + Math.min(caught * 8, 50)      // pixels per second, faster every capture
    }

    // =====================================================================
    //  buttons
    function onA() {
        const now = game.runtime()
        if (mode == M_TITLE) {
            sfx.select()
            if (nav.ok && !nav.calibrated) { calStep = 0; calMsg = ""; setMode(M_CALIB) }
            else startHunt()
        } else if (mode == M_CALIB) {
            calA()
        } else if (mode == M_CAPTURE) {
            zap(now)
        } else if (mode == M_CAUGHT) {
            sfx.select()
            startHunt()
        } else if (mode == M_ESCAPED) {
            sfx.select()
            armed = false          // step back a little before it can start again
            huntAt = now
            setMode(M_RADAR)
        }
    }

    function onB() {
        if (mode == M_TITLE || mode == M_CAUGHT) {
            sfx.select()
            calStep = nav.ok ? 0 : 5
            calMsg = nav.ok ? "" : "No compass found on this micro:bit."
            setMode(M_CALIB)
        } else if (mode == M_CALIB) {
            sfx.back()
            setMode(M_TITLE)
        } else if (mode == M_RADAR) {
            soundOn = !soundOn
            settings.writeNumber("gh_snd", soundOn ? 1 : 0)
            sfx.click()
            panelKey = ""
        }
    }

    function onMenu() {
        if (mode == M_RADAR || mode == M_ESCAPED) { sfx.back(); setMode(M_TITLE) }
    }

    // ---------- calibration steps ----------
    function calA() {
        const now = game.runtime()
        if (calStep == 0) {
            nav.spinStart()
            calStep = 1
            calMsg = ""
            modeAt = now
            sfx.select()
        } else if (calStep == 1) {
            if (now - modeAt > 3000) endTurn1()
        } else if (calStep == 2) {
            if (nav.spinNext()) { calStep = 3; modeAt = now; sfx.select() }
            else { calStep = 5; calMsg = "Too short: turn for 8+ s."; sfx.miss() }
        } else if (calStep == 3) {
            if (now - modeAt > 3000) finishSpin()
        } else if (calStep == 4) {
            sfx.select()
            startHunt()
        } else if (calStep == 5) {
            calStep = nav.ok ? 0 : 5
            calMsg = ""
        }
    }

    function endTurn1() {
        calStep = 2
        sfx.select()
    }

    function finishSpin() {
        const r = nav.spinFinish()
        if (r == 0) { calStep = 4; sfx.captured() }
        else {
            calStep = 5
            if (r == 1) calMsg = "Turned " + Math.abs(nav.lastTurn1) + "/" + Math.abs(nav.lastTurn2) + " deg, need 300+"
            else if (r == 3) calMsg = "Tilted " + nav.tiltDeg + " deg, need 20+"
            else calMsg = "Too short: turn for 8+ s."
            sfx.miss()
        }
    }

    // ---------- the zapper ----------
    function zap(now: number) {
        if (now - lastZap < 250) return
        lastZap = now
        zapUntil = now + 120
        sfx.zap()
        const dx = rx - gx, dy = ry - gy
        if (now >= gHidden && dx * dx + dy * dy <= 11 * 11) {
            hits++
            hitUntil = now + 300
            sfx.hit()
            gNext = 0                       // it panics: new direction right away
            if (hits >= tune.HITS_NEEDED) {
                const secs = Math.idiv(Math.max(0, timeLeft), 1000)
                lastPoints = 100 + secs * 10
                score += lastPoints
                caught++
                total++
                if (lastPoints > best) best = lastPoints
                settings.writeNumber("gh_best", best)
                settings.writeNumber("gh_total", total)
                confirmed = false
                trapFromX = gx
                trapFromY = gy
                sfx.captured()
                setMode(M_TRAP)
            }
        } else {
            timeLeft -= tune.MISS_PENALTY_MS
            sfx.miss()
        }
    }

    // =====================================================================
    function update() {
        const now = game.runtime()
        const dt = Math.min(100, now - lastT)
        lastT = now

        // the ghost must confirm a new hunt / a capture: repeat until it does
        if (newPending) {
            if (sig.ghostState == gproto.ST_HAUNTING && sig.ghostHunt == hunt) newPending = false
            else if (now - lastSend > 150) { lastSend = now; send(gproto.NEW_HUNT) }
        }
        if (mode == M_TRAP || (mode == M_CAUGHT && !confirmed)) {
            if (sig.ghostState == gproto.ST_CAUGHT && sig.ghostHunt == hunt) confirmed = true
            else if (now - lastSend > 120 && now - modeAt < 4000) { lastSend = now; send(gproto.CAUGHT) }
        }

        if (mode == M_RADAR || mode == M_TITLE) {
            if (now - lastNav > 50) { lastNav = now; nav.update() }
        }
        if (mode == M_CALIB && (calStep == 1 || calStep == 3) && now - lastNav > 50) {
            lastNav = now
            nav.spinSample()
            const full = Math.abs(nav.turned) >= 360 && now - modeAt > 4000
            if (full || now - modeAt > 40000) {
                if (calStep == 1) endTurn1()
                else finishSpin()
            }
        }

        if (mode == M_RADAR) updateRadar(now)
        else if (mode == M_CAPTURE) updateCapture(now, dt)
        else if (mode == M_TRAP && now - modeAt > 1600) setMode(M_CAUGHT)
    }

    function updateRadar(now: number) {
        if (now - lastBearingCalc > 250) { lastBearingCalc = now; sig.updateBearing() }
        const pct = sig.percent()
        const lv = sig.level()
        // capture is armed once the ghost has been re-hidden (signal not hot) or after 5 s
        if (!armed && (lv < 2 || now - huntAt > 5000)) armed = true
        if (armed && !newPending && sig.veryClose() && sig.ghostState == gproto.ST_HAUNTING) {
            if (!holdAt) holdAt = now
            if (now - holdAt >= tune.CAPTURE_HOLD_MS) { startCapture(); return }
        } else holdAt = 0
        // sonar beep
        if (!sig.lost()) {
            const interval = tune.BEEP_SLOW_MS - Math.idiv((tune.BEEP_SLOW_MS - tune.BEEP_FAST_MS) * pct, 100)
            if (now - lastBeep >= interval) {
                lastBeep = now
                pulseAt = now
                if (soundOn) sfx.sonar(tune.BEEP_LOW_HZ + Math.idiv((tune.BEEP_HIGH_HZ - tune.BEEP_LOW_HZ) * pct, 100))
            }
        }
        // 5x5 LEDs: a bar that grows as you get closer, the ghost when hot
        if (lv == 2) leds.show((now >> 8) & 1 ? GHOST_LEDS : BLANK_LEDS)
        else {
            const n = sig.lost() ? 0 : Math.idiv(pct + 19, 20)
            let p = ""
            for (let r = 0; r < 5; r++) p += 4 - r < n ? "#####" : "....."
            leds.show(p)
        }
    }

    function updateCapture(now: number, dt: number) {
        timeLeft -= dt
        const s = Math.idiv(Math.max(0, timeLeft) + 999, 1000)
        if (s != lastSecond) { lastSecond = s; if (s <= 3) sfx.tick() }
        if (timeLeft <= 0) { sfx.escaped(); setMode(M_ESCAPED); return }
        // the ghost wanders to random spots, faster every capture
        if (now >= gNext) {
            gtx = Math.randomRange(20, 140)
            gty = Math.randomRange(30, 100)
            gNext = now + Math.randomRange(500, 1300)
            // from the third ghost on it sometimes blinks away
            if (caught >= 2 && Math.randomRange(0, 3) == 0) {
                gHidden = now + 280
                gx = gtx; gy = gty
            }
        }
        const dx = gtx - gx, dy = gty - gy
        const d = Math.sqrt(dx * dx + dy * dy)
        const step = ghostSpeed() * dt / 1000 * (now < hitUntil ? 0.3 : 1)
        if (d > step) { gx += dx * step / d; gy += dy * step / d }
        else { gx = gtx; gy = gty }
        // the reticle
        const rs = 95 * dt / 1000
        if (controller.left.isPressed()) rx -= rs
        if (controller.right.isPressed()) rx += rs
        if (controller.up.isPressed()) ry -= rs
        if (controller.down.isPressed()) ry += rs
        if (autoAim) { rx = gx; ry = gy }
        rx = Math.max(6, Math.min(154, rx))
        ry = Math.max(22, Math.min(112, ry))
    }

    // =====================================================================
    //  drawing
    function draw(t: Image) {
        if (mode == M_RADAR) { drawRadar(); t.drawImage(canvas, 0, 0); return }
        if (mode == M_TITLE) drawTitle(t)
        else if (mode == M_CALIB) drawCalib(t)
        else if (mode == M_CAPTURE) drawCapture(t)
        else if (mode == M_TRAP) drawTrap(t)
        else if (mode == M_CAUGHT) drawCaught(t)
        else if (mode == M_ESCAPED) drawEscaped(t)
    }

    function center(t: Image, s: string, y: number, c: number) {
        t.print(s, 80 - s.length * 3, y, c, image.font8)
    }

    function footer(t: Image, s: string) {
        t.fillRect(0, 118, 160, 10, art.C_BLACK)
        t.print(s, 2, 119, art.C_LIGHT, image.font8)
    }

    function drawTopBar(t: Image) {
        t.fillRect(0, 0, 160, 13, art.C_BLACK)
        t.fillRect(0, 13, 160, 1, art.C_GREEN3)
        t.print("GHOST HUNTER", 3, 3, art.C_GREEN, image.font8)
    }

    // pre-drawn radar disc: rings, cross, ticks (corners in panel colour)
    function makeDisc() {
        const D = 2 * R + 1
        disc = image.create(D, D)
        disc.fill(art.C_PANEL)
        disc.fillCircle(R, R, R, art.C_RADAR)
        disc.drawCircle(R, R, R, art.C_GREEN2)
        for (let k = 1; k <= 3; k++) disc.drawCircle(R, R, Math.idiv(R * k, 4), art.C_GREEN3)
        disc.drawLine(R, 2, R, D - 3, art.C_GREEN3)
        disc.drawLine(2, R, D - 3, R, art.C_GREEN3)
        for (let a = 0; a < 360; a += 30) {
            const x = R + Math.round(Math.sin(a * Math.PI / 180) * (R - 3))
            const y = R - Math.round(Math.cos(a * Math.PI / 180) * (R - 3))
            disc.fillRect(x - 1, y - 1, 2, 2, art.C_GREEN2)
        }
        // "you" at the centre: a little arrow pointing up (the way you face)
        disc.drawLine(R, R - 4, R - 3, R + 2, art.C_GREEN)
        disc.drawLine(R, R - 4, R + 3, R + 2, art.C_GREEN)
    }

    function pt(a: number, r: number): number[] {
        a = ((a % 360) + 360) % 360
        return [CX + ((SIN[a] * r) >> 10), CY - ((COS[a] * r) >> 10)]
    }

    function drawRadar() {
        const now = game.runtime()
        const c = canvas
        c.drawImage(disc, CX - R, CY - R)
        const heading = nav.heading
        const lv = sig.level()
        const col = art.LEVEL_COLOR[lv]
        const lost = sig.lost()
        const pct = sig.percent()

        // north marker (screen top = the way you face)
        if (nav.ok && nav.calibrated) {
            const p = pt(-heading, R - 8)
            c.print("N", p[0] - 2, p[1] - 3, art.C_WHITE, image.font5)
        }

        // the sweep and its fading trail
        const sweep = Math.idiv(now * 180, 1000) % 360
        for (let k = 5; k >= 0; k--) {
            const p = pt(sweep - k * 7, R - 1)
            c.drawLine(CX, CY, p[0], p[1], k == 0 ? art.C_GREEN : k < 3 ? art.C_GREEN2 : art.C_GREEN3)
        }

        if (!lost) {
            // distance ring: how far the ghost is (direction unknown)
            const dist = Math.max(5, Math.idiv(R * (100 - pct), 100))
            for (let a = 0; a < 360; a += 15) {
                const p = pt(a + (now >> 6), dist)
                c.setPixel(p[0], p[1], col)
            }
            // blip: where the signal was strongest while you turned
            if (sig.bearing >= 0) {
                const ang = sig.bearing - heading
                const p = pt(ang, dist)
                let age = ((sweep - ang) % 360 + 360) % 360       // how long since the sweep passed
                const sz = age < 60 ? 3 : age < 180 ? 2 : 1
                c.fillCircle(p[0], p[1], sz, age < 180 ? col : art.C_GREEN3)
                if (age < 60) c.drawCircle(p[0], p[1], sz + 2, col)
            }
        } else {
            c.print("NO SIGNAL", CX - 26, CY + 14, art.C_GREY, image.font8)
        }
        if (!nav.ok) c.print("no compass", CX - 24, CY - 22, art.C_GREY, image.font5)
        else if (!nav.calibrated) c.print("compass: B on title", CX - 46, CY - 22, art.C_GREY, image.font5)

        // locking on: a red ring closes around the rim
        if (holdAt) {
            const prog = Math.min(360, Math.idiv((now - holdAt) * 360, tune.CAPTURE_HOLD_MS))
            for (let a = 0; a < prog; a += 4) {
                const p = pt(a, R)
                c.fillRect(p[0] - 1, p[1] - 1, 2, 2, art.C_RED)
            }
            if ((now >> 7) & 1) c.print("LOCKING ON", CX - 30, CY + 24, art.C_RED, image.font8)
        }
        if (newPending && sig.ghostId >= 0) c.print("waking ghost...", CX - 45, CY + 34, art.C_LIGHT, image.font8)

        drawPanel(c, lv, pct, lost, heading, now)
    }

    // the side panel: only redrawn when something on it changed
    function drawPanel(c: Image, lv: number, pct: number, lost: boolean, heading: number, now: number) {
        const pulse = now - pulseAt < 120 && !lost
        const key = lv + "," + pct + "," + sig.raw + "," + lost + "," + soundOn + "," + Math.idiv(heading, 5) + "," + score + "," + pulse
        if (key == panelKey) return
        panelKey = key
        const X = 108
        c.fillRect(X, 14, 160 - X, 104, art.C_PANEL)
        c.drawLine(X, 14, X, 117, art.C_GREEN3)
        // status
        const col = lost ? art.C_GREY : art.LEVEL_COLOR[lv]
        c.fillRect(X + 4, 18, 46, 14, col)
        const name = lost ? "----" : art.LEVEL_NAME[lv]
        c.print(name, X + 27 - name.length * 3, 21, lv == 1 && !lost ? art.C_BLACK : art.C_WHITE, image.font8)
        // proximity %
        const ps = lost ? "--" : "" + pct
        c.print(ps, X + 27 - ps.length * 6 - 3, 37, art.C_WHITE, BIG)
        c.print("%", X + 27 + ps.length * 6 - 2, 45, art.C_LIGHT, image.font8)
        c.print(lost ? "" : sig.raw + " dBm", X + 5, 56, art.C_GREY, image.font5)
        // pulsing signal bar
        c.fillRect(X + 4, 65, 46, 8, art.C_BLACK)
        const w = Math.idiv(44 * pct, 100)
        c.fillRect(X + 5, 66, w, 6, pulse ? art.C_WHITE : col)
        for (let i = 1; i < 5; i++) c.setPixel(X + 5 + i * 9, 72, art.C_GREY)
        // sound
        c.print(soundOn ? "SOUND ON" : "STEALTH", X + 4, 80, soundOn ? art.C_GREEN : art.C_PINK, image.font8)
        // compass heading
        if (nav.ok && nav.calibrated) c.print("HDG " + heading, X + 4, 92, art.C_LIGHT, image.font8)
        // score
        c.print("PTS " + score, X + 4, 104, art.C_YELLOW, image.font8)
    }

    // ---------- title ----------
    function drawTitle(t: Image) {
        const now = game.runtime()
        t.fill(art.C_RADAR)
        for (let k = 1; k <= 4; k++) t.drawCircle(80, 64, k * 22, art.C_GREEN3)
        t.print("GHOST", 51, 8, art.C_GREEN2, BIG)
        t.print("GHOST", 50, 7, art.C_GREEN, BIG)
        t.print("HUNTER", 45, 26, art.C_GREEN2, BIG)
        t.print("HUNTER", 44, 25, art.C_WHITE, BIG)
        const bob = (SIN[(now >> 2) % 360] * 4) >> 10
        t.drawTransparentImage(art.GHOST_BIG, 64, 48 + bob)
        let st = "compass ready"
        if (!nav.ok) st = "no compass (radar still works)"
        else if (!nav.calibrated) st = "compass: needs calibration"
        center(t, st, 86, nav.ok && nav.calibrated ? art.C_GREEN2 : art.C_YELLOW)
        center(t, "caught " + total + "   best " + best + " pts", 98, art.C_LIGHT)
        footer(t, "A: hunt    B: calibrate")
    }

    // ---------- calibration ----------
    function drawCalib(t: Image) {
        const now = game.runtime()
        t.fill(art.C_PANEL)
        t.fillRect(0, 0, 160, 13, art.C_BLACK)
        t.print("COMPASS SETUP" + (calStep < 4 ? "  turn " + (calStep < 2 ? 1 : 2) + "/2" : ""), 3, 3, art.C_GREEN, image.font8)
        let lines: string[] = []
        if (calStep == 0) lines = ["Away from metal, hold", "it FLAT, screen up.", "Press A, then turn", "slowly to your RIGHT", "one full circle."]
        else if (calStep == 2) lines = ["Now tilt it UP, the", "way you hold it to play.", "Press A, then turn", "slowly to your RIGHT", "one full circle again."]
        else if (calStep == 1 || calStep == 3) lines = ["Keep turning RIGHT...", "", "", "", ""]
        else if (calStep == 4) lines = ["Compass ready!", "", "The radar now turns", "with you.", "A: start hunting"]
        else lines = [calMsg, "", nav.ok ? "A: try the turn again" : "", "", ""]
        for (let i = 0; i < lines.length; i++) center(t, lines[i], 22 + i * 12, i == 0 && calStep >= 3 ? art.C_YELLOW : art.C_WHITE)
        if (calStep == 1 || calStep == 3) {
            // a ring that fills as you turn
            const done = Math.min(360, Math.abs(nav.turned))
            t.drawCircle(80, 72, 26, art.C_GREEN3)
            for (let a = 0; a < done; a += 6) {
                const x = 80 + ((SIN[a] * 26) >> 10), y = 72 - ((COS[a] * 26) >> 10)
                t.fillRect(x - 1, y - 1, 3, 3, art.C_GREEN)
            }
            center(t, Math.idiv(done * 100, 360) + "%", 69, art.C_WHITE)
            footer(t, now - modeAt > 3000 ? "A: done    B: cancel" : "B: cancel")
            if (calStep == 3 && Math.abs(nav.turned) >= 360) center(t, "checking...", 104, art.C_GREY)
        } else footer(t, calStep == 4 ? "A: hunt   B: title" : "A: next   B: cancel")
    }

    // ---------- capture ----------
    function makeArena() {
        arena = image.create(160, 128)
        arena.fill(art.C_RADAR)
        for (let x = 0; x < 160; x += 16) arena.drawLine(x, 14, x, 117, art.C_GREEN3)
        for (let y = 14; y < 118; y += 16) arena.drawLine(0, y, 159, y, art.C_GREEN3)
        arena.fillRect(0, 0, 160, 14, art.C_BLACK)
        arena.fillRect(0, 118, 160, 10, art.C_BLACK)
        arena.print("A: zap   D-pad: aim", 2, 119, art.C_LIGHT, image.font8)
    }

    function drawCapture(t: Image) {
        const now = game.runtime()
        t.drawImage(arena, 0, 0)
        // time bar + hits
        const w = Math.idiv(Math.max(0, timeLeft) * 100, tune.CAPTURE_SECONDS * 1000)
        t.fillRect(2, 3, 102, 8, art.C_GREY)
        t.fillRect(3, 4, w, 6, timeLeft < 3000 ? art.C_RED : art.C_YELLOW)
        for (let i = 0; i < tune.HITS_NEEDED; i++) {
            const x = 112 + i * 15
            if (i < hits) t.fillCircle(x + 5, 7, 5, art.C_GREEN)
            else t.drawCircle(x + 5, 7, 5, art.C_GREEN2)
        }
        // ghost
        if (now >= gHidden) {
            const bob = (SIN[(now >> 1) % 360] * 3) >> 10
            const g = now < hitUntil ? art.GHOST_HIT : ((now >> 8) & 1 ? art.GHOST_1 : art.GHOST_2)
            t.drawTransparentImage(g, Math.round(gx) - 8, Math.round(gy) - 8 + bob)
        } else {
            // blinking away: a puff
            t.drawCircle(Math.round(gx), Math.round(gy), 6 + ((now >> 5) & 3), art.C_GHOST)
        }
        // zap beam
        const x = Math.round(rx), y = Math.round(ry)
        if (now < zapUntil) {
            t.drawLine(80, 117, x, y, art.C_YELLOW)
            t.drawLine(81, 117, x + 1, y, art.C_WHITE)
            t.fillCircle(x, y, 4, art.C_WHITE)
        }
        // reticle
        const rc = (now >> 7) & 1 ? art.C_RED : art.C_PINK
        t.drawCircle(x, y, 9, rc)
        t.drawLine(x - 13, y, x - 5, y, rc)
        t.drawLine(x + 5, y, x + 13, y, rc)
        t.drawLine(x, y - 13, x, y - 5, rc)
        t.drawLine(x, y + 5, x, y + 13, rc)
        t.setPixel(x, y, art.C_WHITE)
        if (now - modeAt < 900) center(t, "CAPTURE IT!", 60, (now >> 7) & 1 ? art.C_WHITE : art.C_YELLOW)
    }

    // ---------- trap: the ghost is sucked into the trap ----------
    function drawTrap(t: Image) {
        const now = game.runtime()
        const k = Math.min(1000, Math.idiv((now - modeAt) * 1000, 1200))
        t.drawImage(arena, 0, 0)
        const tx = 80, ty = 104
        const x = Math.round(trapFromX + (tx - trapFromX) * k / 1000)
        const y = Math.round(trapFromY + (ty - 8 - trapFromY) * k / 1000)
        for (let i = -2; i <= 2; i++) t.drawLine(tx + i * 3, ty, x + i * 2, y, (now >> 6) & 1 ? art.C_YELLOW : art.C_WHITE)
        if (k < 1000) t.drawTransparentImage((now >> 6) & 1 ? art.GHOST_HIT : art.GHOST_1, x - 8, y - 8)
        t.drawTransparentImage(art.TRAP, tx - 8, ty)
        center(t, "TRAPPED!", 30, art.C_YELLOW)
    }

    function drawCaught(t: Image) {
        const now = game.runtime()
        t.fill(art.C_RADAR)
        drawTopBar(t)
        center(t, "GHOST CAPTURED!", 20, art.C_GREEN)
        t.drawTransparentImage(art.TRAP, 72, 44)
        if ((now >> 8) & 1) t.fillRect(76, 49, 8, 2, art.C_GHOST)   // something wriggles inside
        center(t, "+" + lastPoints + " points", 60, art.C_YELLOW)
        center(t, "score " + score + "   ghosts " + caught, 72, art.C_WHITE)
        center(t, "best " + best, 84, art.C_LIGHT)
        center(t, confirmed ? "ghost says: caught!" : (now - modeAt > 4000 ? "(ghost didn't answer)" : "telling the ghost..."), 98, confirmed ? art.C_GREEN2 : art.C_GREY)
        footer(t, "A: next hunt  B: compass")
    }

    function drawEscaped(t: Image) {
        const now = game.runtime()
        t.fill(art.C_RADAR)
        drawTopBar(t)
        center(t, "IT GOT AWAY!", 28, art.C_RED)
        const dx = Math.idiv((now - modeAt) * 60, 1000)
        t.drawTransparentImage((now >> 8) & 1 ? art.GHOST_1 : art.GHOST_2, 72 + dx, 52 - (dx >> 2))
        center(t, "It's still close by...", 86, art.C_WHITE)
        footer(t, "A: keep hunting")
    }
}
