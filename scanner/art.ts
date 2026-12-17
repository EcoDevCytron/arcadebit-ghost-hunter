// ============================================================
//  GHOST HUNTER - pictures (original art)
//  Palette (pxt.json): 1 white, 2 red, 3 yellow, 4 blue,
//  5 radar green, 6 mid green, 7 dark green, 8 radar black,
//  9 purple, a lavender, b pink, c grey, d light grey,
//  e panel, f black
// ============================================================

namespace art {
    export const C_WHITE = 1
    export const C_RED = 2
    export const C_YELLOW = 3
    export const C_BLUE = 4
    export const C_GREEN = 5
    export const C_GREEN2 = 6
    export const C_GREEN3 = 7
    export const C_RADAR = 8
    export const C_PURPLE = 9
    export const C_GHOST = 10
    export const C_PINK = 11
    export const C_GREY = 12
    export const C_LIGHT = 13
    export const C_PANEL = 14
    export const C_BLACK = 15

    /** status colour: 0 cold, 1 warm, 2 hot */
    export const LEVEL_COLOR = [C_BLUE, C_YELLOW, C_RED]
    export const LEVEL_NAME = ["COLD", "WARM", "HOT!"]

    export const GHOST_1 = img`
        . . . . . 9 9 9 9 9 9 . . . . .
        . . . 9 9 a a a a a a 9 9 . . .
        . . 9 a a a a a a a a a a 9 . .
        . 9 a a a a a a a a a a a a 9 .
        . 9 a a f f a a a a f f a a 9 .
        9 a a f f f a a a a f f f a a 9
        9 a a f 1 f a a a a f 1 f a a 9
        9 a a a f a a a a a a f a a a 9
        9 a b b a a a a a a a a b b a 9
        9 a a a a a a f f a a a a a a 9
        9 a a a a a f f f f a a a a a 9
        9 a a a a a a f f a a a a a a 9
        9 a a a a a a a a a a a a a a 9
        9 a a 9 a a a 9 9 a a a 9 a a 9
        9 a 9 . 9 a 9 . . 9 a 9 . 9 a 9
        . 9 . . . 9 . . . . 9 . . . 9 .
    `
    export const GHOST_2 = img`
        . . . . . 9 9 9 9 9 9 . . . . .
        . . . 9 9 a a a a a a 9 9 . . .
        . . 9 a a a a a a a a a a 9 . .
        . 9 a a a a a a a a a a a a 9 .
        . 9 a a f f a a a a f f a a 9 .
        9 a a f f f a a a a f f f a a 9
        9 a a f 1 f a a a a f 1 f a a 9
        9 a a a f a a a a a a f a a a 9
        9 a b b a a a a a a a a b b a 9
        9 a a a a a a f f a a a a a a 9
        9 a a a a a f f f f a a a a a 9
        9 a a a a a a f f a a a a a a 9
        9 a a a a a a a a a a a a a a 9
        9 a a a 9 a a a a a 9 a a a a 9
        . 9 a 9 . 9 a 9 9 a 9 . 9 a 9 .
        . . 9 . . . 9 . . 9 . . . 9 . .
    `
    /** the ghost, scared (white) - when hit */
    export let GHOST_HIT: Image = null
    export let GHOST_BIG: Image = null

    export const TRAP = img`
        . . . . c c c c c c c c . . . .
        . . c c d d d d d d d d c c . .
        . c d d 1 1 d d d d d d d d c .
        c d d 1 d d d d d d d d d d d c
        c c c c c c c c c c c c c c c c
        c 2 2 c 4 4 4 4 4 4 4 4 c 2 2 c
        c 2 2 c 4 5 5 4 4 5 5 4 c 2 2 c
        c c c c 4 4 4 4 4 4 4 4 c c c c
        c d d c c c c c c c c c c d d c
        . c c . . . . . . . . . . c c .
    `

    export function init() {
        GHOST_HIT = GHOST_1.clone()
        GHOST_HIT.replace(C_GHOST, C_WHITE)
        GHOST_HIT.replace(C_PURPLE, C_LIGHT)
        GHOST_BIG = image.create(32, 32)
        for (let y = 0; y < 32; y++)
            for (let x = 0; x < 32; x++) GHOST_BIG.setPixel(x, y, GHOST_1.getPixel(x >> 1, y >> 1))
    }
}
