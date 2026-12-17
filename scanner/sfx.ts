// ============================================================
//  GHOST HUNTER - sounds (all made here, played in the
//  background so the screen never waits for them)
// ============================================================

namespace sfx {
    function fx(wave: WaveShape, f0: number, f1: number, v0: number, v1: number, ms: number): music.SoundEffect {
        return music.createSoundEffect(wave, f0, f1, v0, v1, ms, SoundExpressionEffect.None, InterpolationCurve.Linear)
    }
    function bg(s: music.SoundEffect) {
        music.play(s, music.PlaybackMode.InBackground)
    }

    // a few notes in a row, on their own fiber
    let queue: number[] = []
    let running = false
    function tune(notes: number[], ms: number, wave: WaveShape) {
        for (let i = 0; i < notes.length; i++) queue.push(notes[i])
        if (running) return
        running = true
        control.runInParallel(function () {
            while (queue.length > 0) {
                const f = queue.shift()
                if (f > 0) music.play(fx(wave, f, f, 130, 60, ms), music.PlaybackMode.UntilDone)
                else pause(ms)
            }
            running = false
        })
    }

    /** sonar ping: a short sine "pip" that drops a little */
    export function sonar(hz: number) {
        bg(fx(WaveShape.Sine, hz, Math.idiv(hz * 85, 100), 150, 0, 110))
    }
    export function click() { bg(fx(WaveShape.Triangle, 1300, 1400, 90, 0, 30)) }
    export function select() { bg(fx(WaveShape.Square, 900, 1500, 100, 0, 80)) }
    export function back() { bg(fx(WaveShape.Triangle, 900, 500, 110, 0, 90)) }
    export function lockOn() { bg(fx(WaveShape.Square, 600, 1800, 120, 40, 700)) }
    export function zap() { bg(fx(WaveShape.Sawtooth, 2200, 300, 140, 0, 160)) }
    export function hit() { bg(fx(WaveShape.Square, 300, 1200, 160, 0, 140)) }
    export function miss() { bg(fx(WaveShape.Noise, 400, 100, 120, 0, 180)) }
    export function tick() { bg(fx(WaveShape.Triangle, 1800, 1800, 60, 0, 25)) }
    export function captured() {
        bg(fx(WaveShape.Sawtooth, 1500, 150, 150, 30, 550))
        tune([0, 0, 523, 659, 784, 1047, 0, 784, 1047], 110, WaveShape.Square)
    }
    export function escaped() {
        tune([392, 330, 262, 196], 160, WaveShape.Triangle)
    }
}
