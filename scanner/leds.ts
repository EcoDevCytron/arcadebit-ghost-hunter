// ============================================================
//  GHOST HUNTER - the ARCADE:BIT micro:bit 5x5 LEDs
//  The scanning itself is done in C++ by a hardware timer
//  (hw/arcadebit/ledmatrix.cpp), so the LEDs never flicker.
//  This file just decides which picture to show.
// ============================================================

namespace leds {
    let ok = false
    let frame: number[] = [0, 0, 0, 0, 0]       // 5 bits per row, bit 4 = left column
    let flashFrame: number[] = [0, 0, 0, 0, 0]
    let flashUntil = 0
    let sent: number[] = [-1, -1, -1, -1, -1]   // what the driver is showing now

    // Patterns: 25 characters, "#" = on
    export const HEART = ".#.#." + "#####" + "#####" + ".###." + "..#.."
    export const STAR = "..#.." + "#####" + ".###." + ".#.#." + "#...#"
    export const RADIO = "#...#" + ".#.#." + "..#.." + ".#.#." + "#...#"
    export const SMILE = "....." + ".#.#." + "....." + "#...#" + ".###."
    export const SAD = "....." + ".#.#." + "....." + ".###." + "#...#"
    export const TICK = "....." + "....#" + "...#." + "#.#.." + ".#..."
    export const CROSS = "#...#" + ".#.#." + "..#.." + ".#.#." + "#...#"
    export const SWORD = "....#" + "...#." + "#.#.." + ".#..." + "#.#.."
    export const SKULL = ".###." + "#.#.#" + "#####" + ".###." + ".#.#."
    export const DIGITS = [
        ".###." + "#..##" + "#.#.#" + "##..#" + ".###.",
        "..#.." + ".##.." + "..#.." + "..#.." + ".###.",
        "###.." + "...#." + ".##.." + "#...." + "####.",
        "####." + "...#." + "..#.." + "#..#." + ".##..",
        "#..#." + "#..#." + "####." + "...#." + "...#.",
        "####." + "#...." + "###.." + "...#." + "###.."
    ]

    function parse(p: string, out: number[]) {
        for (let r = 0; r < 5; r++) {
            let bits = 0
            for (let c = 0; c < 5; c++) {
                bits = bits << 1
                if (p.charAt(r * 5 + c) == "#") bits |= 1
            }
            out[r] = bits
        }
    }

    // Steady picture (shown when no flash is active)
    export function show(p: string) {
        parse(p, frame)
        push()
    }

    // Steady picture built from row bits
    export function showBits(r0: number, r1: number, r2: number, r3: number, r4: number) {
        frame[0] = r0
        frame[1] = r1
        frame[2] = r2
        frame[3] = r3
        frame[4] = r4
        push()
    }

    // Short reaction picture on top of the steady one
    export function flash(p: string, ms: number) {
        parse(p, flashFrame)
        flashUntil = game.runtime() + ms
        push()
    }

    export function clear() {
        showBits(0, 0, 0, 0, 0)
    }

    // send only the rows that changed to the C++ driver
    function push() {
        if (!ok) return
        const useFlash = game.runtime() < flashUntil
        for (let r = 0; r < 5; r++) {
            const bits = useFlash ? flashFrame[r] : frame[r]
            if (bits != sent[r]) {
                ledmatrix.setRow(r, bits)
                sent[r] = bits
            }
        }
    }

    export function init() {
        if (control.deviceDalVersion() == "sim") return   // no LED matrix in the simulator
        ledmatrix.start()
        ok = true
        push()
    }
}
