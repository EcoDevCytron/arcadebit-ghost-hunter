# Ghost Hunter: a real-world radio radar for the ARCADE:BIT

One micro:bit V2 is the **ghost**: hide it somewhere in the room. The other micro:bit V2, inside the Cytron
ARCADE:BIT, is the **scanner**. Walk around: the radar shows how close the ghost is, from the strength of its radio
pings, and turns with you using the micro:bit's compass. Get very close and hold steady for a second, and a capture
mini-game starts.

| File | Goes on |
|---|---|
| `GhostHunter-BEACON.hex` | the hidden micro:bit V2 (the ghost) |
| `GhostHunter-SCANNER-ARCADEBIT.hex` | the micro:bit V2 in the ARCADE:BIT |

Drag each file onto that micro:bit's `MICROBIT` drive. The ghost needs power (a battery pack) while hidden.

![title](docs/screenshots/1_title.png) ![compass](docs/screenshots/2_compass.png) ![radar](docs/screenshots/3_radar_warm.png)
![hot](docs/screenshots/4_radar_hot.png) ![capture](docs/screenshots/5_capture.png) ![caught](docs/screenshots/6_caught.png)

## Playing

1. **Hide the ghost.** It scrolls `BOO`, then a faint ghost floats on its LEDs. Every 9 seconds it makes a soft
   "oooOOooo" hint sound. Ghost buttons:
   * **A**: hint sound on/off.
   * **B**: show its ID.
   * **A+B**: start haunting again by hand.
2. **First time only: compass setup** (the title screen offers it, or press **B** on the title screen).
   * Stand away from metal tables and radiators.
   * Turn slowly to your **right**, one full circle, holding the console **flat** with the screen up.
   * Then do another full circle with it **tilted up the way you hold it to play**. Any tilt from about 20° up to
     fully upright works; it doesn't need to be exact or perfectly steady.
   * Each turn ends by itself when the ring reaches 100% (or press **A** after 3 seconds).
   * If a try is refused, the screen says why: how many degrees each turn measured (300+ needed), or how far the
     second turn was tilted (20+ needed).
   * The setup is saved, so you don't repeat it.
3. **A: hunt.** The radar screen:
   * **Status box**: blue **COLD**, yellow **WARM**, red **HOT!**. Below it: proximity %, the raw signal in dBm,
     and a signal bar that pulses with each sonar beep.
   * **Sonar beep**: faster and higher as you get closer. **B** switches to **STEALTH** (silent).
   * **Radar disc**: "heading-up", so the top is the way you face and the **N** marker turns as you turn.
     * The dotted ring shows how far the ghost is (closer = smaller ring).
     * When one direction clearly has a stronger signal (see "Direction" below), a **blip** shows where the ghost
       probably is. It brightens as the sweep passes over it.
   * **5×5 LEDs** of the scanner: a bar that fills as you get closer, and a blinking ghost when HOT.
4. **Capture.** Stay **very close** for about a second: a red ring closes around the radar ("LOCKING ON"), then the
   capture game starts.
   * Aim the reticle with the D-pad and press **A** to zap. Three hits within 12 seconds traps the ghost.
   * A miss costs a second. The ghost gets faster with every capture, and from the third ghost on it sometimes
     blinks away.
5. **Captured.** The ghost gets the CAUGHT message: it plays a capture jingle and shows a happy face.
   * You score 100 points plus 10 per second left.
   * **A** starts the next hunt: re-hide the ghost.
   * **B** redoes the compass setup.

If the ghost escapes, press **A** to keep hunting. Capture can start again after you step back or after 5 seconds.
The **MENU** button goes back to the title screen.

## Radio protocol

Radio group **77**. Every packet starts with the magic byte `0x67`, so other games on the same group are ignored.
Defined in `shared/proto.ts`, copied into both projects at build time.

| Packet | From → to | Bytes |
|---|---|---|
| `PING` (1) | ghost → everyone, every 100 ms | `[0x67, 1, ghostId, state, hunt, seq]` |
| `CAUGHT` (2) | scanner → ghost | `[0x67, 2, ghostId, hunt]` |
| `NEW_HUNT` (3) | scanner → ghost | `[0x67, 3, ghostId, hunt]` |

* **Why the ghost broadcasts instead of ping/pong:**
  * Every reading comes from the same transmitter at the same power.
  * The scanner gets twice as many readings for the same airtime.
  * Several scanners can hunt the same ghost without colliding.
* **Reliability:** `state` (0 haunting, 1 caught) and `hunt` in each PING act as the acknowledgement. The scanner
  repeats CAUGHT or NEW_HUNT until the ghost's PING shows the new state, so a lost packet never leaves the two out
  of step.
* **ghostId:** the last byte of the ghost micro:bit's serial number. The scanner follows the first ghost it hears,
  until it is switched off.

## Tuning for your room: `scanner/tune.ts`

RSSI is negative dBm: about -40 with the boards touching, -60 at arm's length, -80 across a classroom, -95 at the
edge of range. Walls, people and metal change it a lot. The radar shows the live dBm under the %, so you can measure.

| Constant | Default | Meaning |
|---|---|---|
| `RSSI_FAR` | -88 | 0 % (and anything weaker) |
| `RSSI_NEAR` | -45 | 100 % |
| `RSSI_CAPTURE` | -52 | "very close": capture starts at or above this ... |
| `CAPTURE_HOLD_MS` | 1000 | ... held this long |
| `WARM_PCT` / `HOT_PCT` | 40 / 72 | COLD below 40 %, HOT from 72 % |
| `MEDIAN_N` | 5 | median of the last 5 readings: throws away single spikes |
| `SMOOTH_PCT` | 25 | then moves 25 % of the way to each new value: no wild jumps |
| `LOST_MS` | 1500 | no ping for this long = NO SIGNAL |
| `BEEP_SLOW_MS` / `BEEP_FAST_MS` | 1400 / 140 | sonar beep interval, cold to hot |
| `BEEP_LOW_HZ` / `BEEP_HIGH_HZ` | 380 / 1600 | sonar beep pitch, cold to hot |
| `CAPTURE_SECONDS`, `HITS_NEEDED`, `MISS_PENALTY_MS` | 12, 3, 1000 | capture mini-game |

In `shared/proto.ts`: `GROUP` (77), `PING_MS` (100) and `GHOST_TX_POWER` (7).

**Quick tuning:**
1. Stand next to the ghost and note the dBm: that is about `RSSI_NEAR`.
2. Stand at the far side of the room and note the dBm: that is about `RSSI_FAR`.
3. Set `RSSI_CAPTURE` 5–8 dB below `RSSI_NEAR`.
4. In a small room, lower `GHOST_TX_POWER` (for example to 3) so the signal drops faster with distance, then
   measure again. Rebuild both hex files after changing `proto.ts`.

## How it works

* **Smoothing:** a median of 5 readings removes spikes from reflections. A moving average then makes the value glide.
  After a signal loss the scanner starts again from the first new reading.
* **Signal strength** (`scanner/hw/arcadebit/rssi.cpp`): on the ARCADE:BIT, MakeCode Arcade's
  `radio.receivedPacket(SignalStrength)` always returns -73 (its nRF52 radio code has a "TODO: RSSI support").
  The radio chip does measure every packet, so `rssi.last()` reads that measurement from the low-level driver.
  The simulator still uses `radio.receivedPacket`, which works there.
* **Compass** (`scanner/nav.ts`, driver in `scanner/hw/arcadebit/tilt.cpp`):
  * The micro:bit V2's LSM303AGR is read directly over its internal I2C bus: accelerometer at 0x19, magnetometer at
    0x1E. The standard Arcade libraries don't reach it on the ARCADE:BIT.
  * Heading is tilt-compensated:
    * *up* comes from gravity;
    * *north* is the magnetic field minus its vertical part;
    * *east* is north × up;
    * the "forward" direction is the top edge minus the screen normal. So it reads correctly held flat, upright,
      or anywhere between.
  * The two calibration turns learn several things at once:
    * the screen normal and top edge (from gravity);
    * this console's magnet offsets, from the batteries and speaker. The Earth's field is equally strong in every
      direction, so all readings lie on a sphere around the offset; the two turns are circles in different planes,
      which pin that sphere down (a least-squares sphere fit). One flat turn alone can't see the vertical axis;
    * which way round the sensor turns, so it works however the micro:bit is mounted.
  * The progress ring measures each turn on its own: the field is flattened onto that turn's level plane and its
    angle is followed around the middle of the circle. This needs no offsets, so it is right at any tilt.
* **Direction:** radio signal strength has no direction by itself, but your body blocks a few dB when it is between
  the scanner and the ghost.
  * While you turn, each of 16 compass slices remembers the signal it saw in the last 8 seconds.
  * The blip appears only when one slice is at least 2.5 dB stronger than the average of the others.
  * Turn slowly on the spot to get a direction. The dotted distance ring is always there.
* **Drawing:**
  * The radar screen is kept in one persistent canvas.
  * Each frame only the radar disc is copied back from a pre-drawn image, and the sweep, distance ring and blip are
    drawn on top.
  * The side panel is redrawn only when one of its values changes. The title bar and footer are redrawn only when
    the screen opens.
  * The sweep uses a sine/cosine table in whole numbers.
  * MakeCode Arcade still sends the full frame to the LCD each time; the saving is in drawing work.

## Project layout and rebuilding

```
shared/proto.ts        radio protocol (edit here only; builds copy it)
beacon/                micro:bit project for the ghost (main.ts)
scanner/               MakeCode Arcade project for the ARCADE:BIT
  tune.ts              room tuning
  nav.ts               compass heading + calibration
  sig.ts               signal smoothing, levels, direction slices
  game.ts              title, compass setup, radar, capture, trap, results
  art.ts, sfx.ts, leds.ts, main.ts
  hw/arcadebit/        ARCADE:BIT hardware package + accelerometer/compass driver (tilt.cpp) + real RSSI (rssi.cpp)
tests/test_logic.js    compass maths/calibration and signal tests with fake sensors
```

```bash
cd beacon  && npm run build     # -> GhostHunter-BEACON.hex
cd scanner && npm run build     # -> GhostHunter-SCANNER-ARCADEBIT.hex
node tests/test_logic.js . ../ArcadeBit_ZoomCode/robot/node_modules/pxt-core/built/web/typescript.js
```

* `scanner/node_modules` links to the shared Arcade toolchain in `ArcadeBit_Retro_Arcade`, and `beacon/node_modules`
  to the micro:bit toolchain in `ArcadeBit_ZoomCode/robot`.
* Builds use the MakeCode cloud compiler for the C++ parts, so they need internet.

## What was tested

| What | How | Result |
|---|---|---|
| Compass maths and calibration (`tests/test_logic.js`) | fake sensors | correct to within 2° flat, tilted 30°/60° and upright, also with a mirror-mounted sensor; second turn tilted 25°, 35°, 50° or 90° all accepted and accurate; shaky hands (noise, ±8° wobble, uneven speed) accepted to within 4°; half circles and a second turn under 20° are refused |
| Signal handling (`tests/test_logic.js`) | fake pings | spike rejection, smooth glide, COLD/WARM/HOT, signal loss and recovery, direction blip only when one direction stands out |
| Radio signal strength | two real micro:bit V2 boards: the beacon, and an Arcade build that prints each packet over USB serial | pings arrive about 10 times a second; Arcade's built-in reading is stuck at -73, `rssi.last()` gives the real value (-30 dBm with the boards side by side) |
| Whole scanner game | MakeCode Arcade simulator, with a fake ghost and simulated signal strength | calibration, radar levels, stealth, lock-on, capture, trap, the ghost confirming CAUGHT, next hunt |

**Not yet tested on real hardware** (no micro:bit was connected):
* the compass chip readings through the new driver;
* real RSSI values in your room;
* the beacon's LEDs and sounds.

Check these first, and tune `tune.ts` to your room.
