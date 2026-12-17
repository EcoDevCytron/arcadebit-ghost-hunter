// ============================================================
//  GHOST HUNTER - tuning for your room
//
//  RSSI is the signal strength of the ghost's ping in dBm. It is
//  negative: about -40 with the boards touching, -60 at arm's
//  length, -80 across a classroom, -95 at the edge of range.
//  Walls, bodies and metal change it a lot, so tune here:
//
//  1. Put the ghost down. Stand right next to it: note the RSSI
//     on the radar screen (small number under the %). That is
//     about RSSI_NEAR.
//  2. Walk to the far side of the room: that is about RSSI_FAR.
//  3. Capture starts when the smoothed RSSI stays at or above
//     RSSI_CAPTURE for CAPTURE_HOLD_MS. Make it a few dB below
//     RSSI_NEAR so you have to be within ~30-50 cm.
//  Small room? Lower gproto.GHOST_TX_POWER (shared/proto.ts) so
//  the signal falls off faster, then re-measure.
// ============================================================

namespace tune {
    export const RSSI_FAR = -88          // 0 %  (and below)
    export const RSSI_NEAR = -45         // 100 %
    export const RSSI_CAPTURE = -52      // "very close": capture starts above this ...
    export const CAPTURE_HOLD_MS = 1000  // ... held for this long

    export const WARM_PCT = 40           // below = COLD (blue)
    export const HOT_PCT = 72            // at or above = HOT (red); between = WARM (yellow)

    // smoothing: median of the last MEDIAN_N readings (kills spikes),
    // then an average that moves SMOOTH_PCT % of the way each reading
    export const MEDIAN_N = 5
    export const SMOOTH_PCT = 25

    export const LOST_MS = 1500          // no ping for this long = "no signal"

    // sonar beep: slow and low when cold, fast and high when hot
    export const BEEP_SLOW_MS = 1400
    export const BEEP_FAST_MS = 140
    export const BEEP_LOW_HZ = 380
    export const BEEP_HIGH_HZ = 1600

    // capture mini-game
    export const CAPTURE_SECONDS = 12
    export const HITS_NEEDED = 3
    export const MISS_PENALTY_MS = 1000
}
