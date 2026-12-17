// ============================================================
//  GHOST HUNTER - radio protocol, shared by the ghost beacon
//  and the ARCADE:BIT scanner. The build scripts copy this file
//  into beacon/ and scanner/. Edit it HERE only.
//
//  The ghost does the talking: it broadcasts a short PING every
//  PING_MS. The scanner only listens while it hunts, so every
//  reading comes from the same transmitter at the same power,
//  and two scanners never collide with each other's replies.
//  (Ping/pong would halve the useful readings and add the
//  scanner's own transmissions to the air.)
//
//  Every packet: [MAGIC, type, ghostId, ...]
// ------------------------------------------------------------
//  PING      ghost -> all      [MAGIC, PING, ghostId, state, hunt, seq]
//  CAUGHT    scanner -> ghost  [MAGIC, CAUGHT, ghostId, hunt]
//  NEW_HUNT  scanner -> ghost  [MAGIC, NEW_HUNT, ghostId, hunt]
//
//  The scanner repeats CAUGHT / NEW_HUNT until the ghost's PING
//  shows the new state (state + hunt number), so a lost packet
//  never leaves the two sides out of step.
// ============================================================

namespace gproto {
    export const GROUP = 77          // radio group: change it if another class plays nearby
    export const MAGIC = 0x67        // 'g': ignore packets from other games on the same group

    export const PING = 1
    export const CAUGHT = 2
    export const NEW_HUNT = 3

    export const ST_HAUNTING = 0     // hiding, waiting to be found
    export const ST_CAUGHT = 1       // captured: happy icon, quiet

    export const PING_MS = 100       // ghost broadcast period (10 readings a second)
    export const GHOST_TX_POWER = 7  // 0..7: lower = shorter range, steeper change up close
    export const PACKET_LEN = 6
}
