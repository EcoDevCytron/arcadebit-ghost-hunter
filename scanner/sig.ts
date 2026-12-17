// ============================================================
//  GHOST HUNTER - the ghost's signal
//
//  Every PING from the ghost gives one RSSI reading (dBm).
//  Raw readings jump around by 5-10 dB as you move (reflections,
//  your own body in the way), so:
//    1. median of the last tune.MEDIAN_N readings throws away
//       single spikes,
//    2. a moving average (tune.SMOOTH_PCT) makes it glide.
//
//  Direction: RSSI has no direction by itself, but your body
//  blocks a few dB when it is between the scanner and the ghost.
//  So while you turn around, each compass direction (16 slices
//  of 22.5 degrees) remembers the signal it saw. The strongest
//  recent slice is where the radar draws the ghost blip, but
//  only when it stands out clearly from the other slices.
// ============================================================

namespace sig {
    export const SECTORS = 16

    export let ghostId = -1          // the ghost we follow (first one heard)
    export let raw = -100            // last reading
    export let smooth = -100         // smoothed dBm
    export let lastAt = -100000      // when the last ping arrived
    export let ghostState = -1
    export let ghostHunt = -1
    export let pings = 0

    let window: number[] = []

    // per compass slice: smoothed dBm and when it was last updated
    let secVal: number[] = []
    let secAt: number[] = []
    export let bearing = -1          // best direction in degrees, -1 = not sure
    export let bearingStrength = 0   // how much it stands out (dB)

    export function init() {
        for (let i = 0; i < SECTORS; i++) {
            secVal.push(-100)
            secAt.push(-100000)
        }
        radio.setGroup(gproto.GROUP)
        radio.onReceivedBuffer(onPacket)
    }

    export function reset() {
        ghostId = -1
        smooth = -100
        raw = -100
        window = []
        lastAt = -100000
        ghostState = -1
        ghostHunt = -1
        for (let i = 0; i < SECTORS; i++) { secVal[i] = -100; secAt[i] = -100000 }
        bearing = -1
    }

    function median(a: number[]): number {
        const s = a.slice(0)
        s.sort(function (x: number, y: number) { return x - y })
        return s[s.length >> 1]
    }

    const IN_SIM = control.deviceDalVersion() == "sim"

    /** signal strength of the packet just received, in dBm. On the ARCADE:BIT
     *  Arcade's radio.receivedPacket(SignalStrength) is always -73, so read
     *  the radio chip's own measurement (rssi.cpp) instead */
    function packetRssi(): number {
        if (IN_SIM) return radio.receivedPacket(RadioPacketProperty.SignalStrength)
        return rssi.last()
    }

    function onPacket(b: Buffer) {
        if (b.length < gproto.PACKET_LEN || b[0] != gproto.MAGIC || b[1] != gproto.PING) return
        if (ghostId < 0) ghostId = b[2]
        if (b[2] != ghostId) return                  // another ghost
        const r = packetRssi()
        if (r >= 0 || r < -128) return               // no reading
        const now = game.runtime()
        ghostState = b[3]
        ghostHunt = b[4]
        pings++
        raw = r
        if (now - lastAt > tune.LOST_MS) window = []         // signal back: forget old readings
        window.push(r)
        if (window.length > tune.MEDIAN_N) window.shift()
        const m = median(window)
        if (now - lastAt > tune.LOST_MS) smooth = m          // signal back: start from here
        else smooth += (m - smooth) * tune.SMOOTH_PCT / 100
        lastAt = now
        // remember it for the direction the scanner points now
        if (nav.ok && nav.calibrated) {
            const s = Math.idiv((nav.heading + 11) % 360 * SECTORS, 360) % SECTORS
            if (now - secAt[s] > 4000) secVal[s] = m
            else secVal[s] += (m - secVal[s]) * 0.4
            secAt[s] = now
        }
    }

    export function lost(): boolean {
        return game.runtime() - lastAt > tune.LOST_MS
    }

    /** 0..100 % */
    export function percent(): number {
        if (lost()) return 0
        const p = Math.round((smooth - tune.RSSI_FAR) * 100 / (tune.RSSI_NEAR - tune.RSSI_FAR))
        return Math.max(0, Math.min(100, p))
    }

    /** 0 cold, 1 warm, 2 hot */
    export function level(): number {
        const p = percent()
        return p >= tune.HOT_PCT ? 2 : p >= tune.WARM_PCT ? 1 : 0
    }

    export function veryClose(): boolean {
        return !lost() && smooth >= tune.RSSI_CAPTURE
    }

    /** work out the direction from the compass slices (call a few times a second) */
    export function updateBearing() {
        const now = game.runtime()
        let best = -1
        let bestV = -200
        let sum = 0
        let n = 0
        for (let i = 0; i < SECTORS; i++) {
            if (now - secAt[i] > 8000) continue        // too old: you have moved since
            n++
            sum += secVal[i]
            if (secVal[i] > bestV) { bestV = secVal[i]; best = i }
        }
        // need a good part of the circle, and a clear winner
        if (n < 5 || best < 0) { bearing = -1; return }
        const others = (sum - bestV) / (n - 1)
        bearingStrength = bestV - others
        bearing = bearingStrength >= 2.5 ? Math.idiv(best * 360, SECTORS) : -1
    }
}
