// ============================================================
//  GHOST HUNTER - the scanner (micro:bit V2 in the ARCADE:BIT)
//
//  Walk around with the ARCADE:BIT. The radar shows how close
//  the hidden ghost (a second micro:bit running the beacon) is,
//  from the strength of its radio pings. Get very close, and
//  catch it in the capture mini-game.
//
//  Tuning for your room: tune.ts. Radio protocol: proto.ts.
// ============================================================

leds.init()
nav.init()
sig.init()
gh.init()
