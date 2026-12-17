// ============================================================
//  GHOST HUNTER - compass heading
//
//  The micro:bit V2's LSM303AGR gives an accelerometer and a
//  magnetometer (hw/arcadebit/tilt.cpp). From them we work out
//  which way the ARCADE:BIT is pointing, even when it is held
//  tilted like a game console:
//
//    up    = accelerometer direction (gravity pushes back up)
//    north = magnetic field with its up/down part removed
//    east  = north x up
//    forward (the way you face) = top edge minus screen normal,
//      so it works held flat (top edge forward) and held upright
//      (the back of the console forward)
//    heading = angle of forward from north, clockwise
//
//  Calibration (once, kept in flash): two slow full turns to
//  the right, the first with the console flat (screen up), the
//  second held the way you play (tilted up at least ~20 deg,
//  any tilt from there to fully upright works). They give:
//    * screen normal (gravity during turn 1) and top edge (the
//      way gravity moved for turn 2),
//    * the magnet offsets of this console (batteries, speaker):
//      the Earth's field has the same strength in every
//      direction, so all readings lie on a sphere around the
//      offset. Two circles in different planes pin that sphere
//      down (a least-squares sphere fit),
//    * which way round the sensor turns (turning right must
//      make the heading go up), so it works however the
//      micro:bit sits inside the ARCADE:BIT.
//  How far you have turned is measured for each turn on its
//  own: the field is flattened onto that turn's level plane and
//  the angle followed around the middle of that circle. That
//  needs no offsets at all, so the progress ring is right from
//  the start, whatever the tilt.
// ============================================================

namespace nav {
    export let ok = false             // sensors found
    export let calibrated = false
    export let heading = 0            // 0..359, 0 = north, 90 = east

    // calibration
    let off = [0, 0, 0]
    let sn = [0, 0, 1]                // screen normal, unit vector (sensor axes)
    let top = [0, 1, 0]               // top edge, unit vector
    let flip = 1

    // latest raw readings
    export let ax = 0
    export let ay = 0
    export let az = 1000
    export let mx = 0
    export let my = 0
    export let mz = 0

    // smoothed heading as a unit vector (no jump at 359 -> 0)
    let hc = 1
    let hs = 0

    export function init() {
        ok = tilt.available() && compass.available()
        load()
    }

    export function read() {
        if (!ok) return
        tilt.update()
        compass.update()
        ax = tilt.axis(0); ay = tilt.axis(1); az = tilt.axis(2)
        mx = compass.axis(0); my = compass.axis(1); mz = compass.axis(2)
    }

    /** heading in degrees for one reading, with the given magnet offsets (-1 = no field) */
    export function headingOf(gx: number, gy: number, gz: number,
        fx0: number, fy0: number, fz0: number,
        ox: number, oy: number, oz: number, fl: number): number {
        return headingFor(gx, gy, gz, fx0, fy0, fz0, ox, oy, oz, fl,
            top[0] - sn[0], top[1] - sn[1], top[2] - sn[2])
    }

    /** heading of the device direction (vx, vy, vz) */
    function headingFor(gx: number, gy: number, gz: number,
        fx0: number, fy0: number, fz0: number,
        ox: number, oy: number, oz: number, fl: number,
        vx: number, vy: number, vz: number): number {
        const gn = Math.sqrt(gx * gx + gy * gy + gz * gz)
        if (gn < 200) return -1                  // falling or shaking hard
        const ux = gx / gn, uy = gy / gn, uz = gz / gn
        const fx = fx0 - ox, fy = fy0 - oy, fz = fz0 - oz
        // north: field minus its vertical part
        const d = fx * ux + fy * uy + fz * uz
        let nx = fx - d * ux, ny = fy - d * uy, nz = fz - d * uz
        const nn = Math.sqrt(nx * nx + ny * ny + nz * nz)
        if (nn < 1) return -1
        nx /= nn; ny /= nn; nz /= nn
        // east = north x up
        const ex = ny * uz - nz * uy, ey = nz * ux - nx * uz, ez = nx * uy - ny * ux
        const vn = vx * nx + vy * ny + vz * nz
        const ve = vx * ex + vy * ey + vz * ez
        let deg = Math.atan2(ve, vn) * 180 / Math.PI * fl
        deg = Math.round(deg)
        while (deg < 0) deg += 360
        while (deg >= 360) deg -= 360
        return deg
    }

    /** read the sensors and update the smoothed heading (call ~20 times a second) */
    export function update() {
        if (!ok) return
        read()
        const h = headingOf(ax, ay, az, mx, my, mz, off[0], off[1], off[2], flip)
        if (h < 0) return
        const r = h * Math.PI / 180
        hc += (Math.cos(r) - hc) * 0.35
        hs += (Math.sin(r) - hs) * 0.35
        let deg = Math.round(Math.atan2(hs, hc) * 180 / Math.PI)
        if (deg < 0) deg += 360
        heading = deg % 360
    }

    // ---------------- calibration ----------------
    function unit(x: number, y: number, z: number): number[] {
        const n = Math.sqrt(x * x + y * y + z * z)
        if (n < 1e-6) return null
        return [x / n, y / n, z / n]
    }

    /** screen normal from gravity while flat. false = no reading */
    export function setFlat(x: number, y: number, z: number): boolean {
        const u = unit(x, y, z)
        if (!u) return false
        sn = u
        return true
    }

    /** the second turn must be tilted at least this much from flat (cos of the angle) */
    const MIN_TILT_COS = 0.94      // about 20 degrees

    /** top edge from gravity while tilted up. false = too close to the flat position */
    export function setUpright(x: number, y: number, z: number): boolean {
        const u = unit(x, y, z)
        if (!u) return false
        const d = u[0] * sn[0] + u[1] * sn[1] + u[2] * sn[2]
        if (Math.abs(d) > MIN_TILT_COS) return false
        // keep only the part at right angles to the screen normal
        const t = unit(u[0] - d * sn[0], u[1] - d * sn[1], u[2] - d * sn[2])
        if (!t) return false
        top = t
        return true
    }

    // the two turns, recorded
    let rec: number[] = []          // ax, ay, az, mx, my, mz per sample
    let split = -1                  // sample index where turn 2 starts (-1 = still turn 1)
    let gsum = [0, 0, 0]            // gravity, added up during the current turn
    let gflat = [0, 0, 1]
    export let turned = 0           // degrees turned so far in this turn
    export let tiltDeg = 0          // tilt of turn 2 from turn 1 (shown when it fails)
    export let lastTurn1 = 0        // degrees measured for each turn (shown when it fails)
    export let lastTurn2 = 0

    function samples(): number { return Math.idiv(rec.length, 6) }

    function startTurn() {
        gsum = [0, 0, 0]
        turned = 0
    }

    /** turn 1 (flat) starts */
    export function spinStart() {
        rec = []
        split = -1
        startTurn()
    }

    export function spinSample() {
        read()
        gsum[0] += ax; gsum[1] += ay; gsum[2] += az
        if (rec.length >= 6 * 1800) return
        rec.push(ax); rec.push(ay); rec.push(az)
        rec.push(mx); rec.push(my); rec.push(mz)
        const n = samples()
        if (n % 8 == 0) turned = planeTurn(split < 0 ? 0 : split, n, 2)
    }

    /** turn 1 done, turn 2 starts. false = too few readings */
    export function spinNext(): boolean {
        if (samples() < 30) return false
        gflat = [gsum[0], gsum[1], gsum[2]]
        split = samples()
        startTurn()
        return true
    }

    /** degrees turned between two recorded readings, measured in that
     *  stretch's own level plane around the middle of its circle */
    function planeTurn(from: number, to: number, stride: number): number {
        if (to - from < 4) return 0
        // average gravity of this stretch
        let gx = 0, gy = 0, gz = 0
        for (let i = from; i < to; i += stride) { const k = i * 6; gx += rec[k]; gy += rec[k + 1]; gz += rec[k + 2] }
        const g = unit(gx, gy, gz)
        if (!g) return 0
        // two directions in the level plane: u, v
        let e = [1, 0, 0]
        if (Math.abs(g[0]) > 0.6) e = Math.abs(g[1]) < Math.abs(g[2]) ? [0, 1, 0] : [0, 0, 1]
        const u = unit(g[1] * e[2] - g[2] * e[1], g[2] * e[0] - g[0] * e[2], g[0] * e[1] - g[1] * e[0])
        if (!u) return 0
        const v = [g[1] * u[2] - g[2] * u[1], g[2] * u[0] - g[0] * u[2], g[0] * u[1] - g[1] * u[0]]
        // middle of the circle the field draws in that plane
        let lu = 999999, hu = -999999, lv = 999999, hv = -999999
        for (let i = from; i < to; i += stride) {
            const k = i * 6
            const pu = rec[k + 3] * u[0] + rec[k + 4] * u[1] + rec[k + 5] * u[2]
            const pv = rec[k + 3] * v[0] + rec[k + 4] * v[1] + rec[k + 5] * v[2]
            if (pu < lu) lu = pu
            if (pu > hu) hu = pu
            if (pv < lv) lv = pv
            if (pv > hv) hv = pv
        }
        const cu = (lu + hu) / 2, cv = (lv + hv) / 2
        if (hu - lu < 20 && hv - lv < 20) return 0          // not turning yet
        let total = 0
        let prev = 9999
        for (let i = from; i < to; i += stride) {
            const k = i * 6
            const pu = rec[k + 3] * u[0] + rec[k + 4] * u[1] + rec[k + 5] * u[2] - cu
            const pv = rec[k + 3] * v[0] + rec[k + 4] * v[1] + rec[k + 5] * v[2] - cv
            const a = Math.atan2(pv, pu) * 180 / Math.PI
            if (prev != 9999) {
                let d = a - prev
                if (d > 180) d -= 360
                if (d < -180) d += 360
                total += d
            }
            prev = a
        }
        return total
    }

    /** magnet offset = centre of the sphere through all readings (least squares).
     *  null = the readings don't pin the sphere down (both turns in one plane) */
    function sphereFit(): number[] {
        // |m - c|^2 = r^2  ->  2 c.m + (r^2 - |c|^2) = |m|^2 : linear in (cx, cy, cz, k)
        const A: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        const B = [0, 0, 0, 0]
        const n = samples()
        // centre the numbers first so the sums stay well-behaved
        let mx0 = 0, my0 = 0, mz0 = 0
        for (let i = 0; i < n; i++) { mx0 += rec[i * 6 + 3]; my0 += rec[i * 6 + 4]; mz0 += rec[i * 6 + 5] }
        mx0 /= n; my0 /= n; mz0 /= n
        for (let i = 0; i < n; i++) {
            const x = rec[i * 6 + 3] - mx0, y = rec[i * 6 + 4] - my0, z = rec[i * 6 + 5] - mz0
            const row = [2 * x, 2 * y, 2 * z, 1]
            const rhs = x * x + y * y + z * z
            for (let r = 0; r < 4; r++) {
                B[r] += row[r] * rhs
                for (let c = 0; c < 4; c++) A[r * 4 + c] += row[r] * row[c]
            }
        }
        // Gaussian elimination with partial pivoting
        const scale = A[0] + A[5] + A[10]
        for (let col = 0; col < 4; col++) {
            let piv = col
            for (let r = col + 1; r < 4; r++) if (Math.abs(A[r * 4 + col]) > Math.abs(A[piv * 4 + col])) piv = r
            if (Math.abs(A[piv * 4 + col]) < 1e-9 * (scale + 1)) return null
            if (piv != col) {
                for (let c = 0; c < 4; c++) { const t = A[col * 4 + c]; A[col * 4 + c] = A[piv * 4 + c]; A[piv * 4 + c] = t }
                const t = B[col]; B[col] = B[piv]; B[piv] = t
            }
            for (let r = 0; r < 4; r++) {
                if (r == col) continue
                const f = A[r * 4 + col] / A[col * 4 + col]
                if (f == 0) continue
                for (let c = col; c < 4; c++) A[r * 4 + c] -= f * A[col * 4 + c]
                B[r] -= f * B[col]
            }
        }
        const c = [B[0] / A[0], B[1] / A[5], B[2] / A[10]]
        const r2 = B[3] / A[15] + c[0] * c[0] + c[1] * c[1] + c[2] * c[2]
        if (r2 < 30 * 30) return null                     // no field? (sensor not working)
        return [c[0] + mx0, c[1] + my0, c[2] + mz0]
    }

    /** both turns done: 0 = calibrated, 1 = a turn wasn't a full circle,
     *  2 = too few readings, 3 = the second turn wasn't tilted up enough */
    export function spinFinish(): number {
        const n = samples()
        if (split < 30 || n - split < 30) return 2
        lastTurn1 = Math.round(planeTurn(0, split, 1))
        lastTurn2 = Math.round(planeTurn(split, n, 1))
        const g1 = unit(gflat[0], gflat[1], gflat[2]), g2 = unit(gsum[0], gsum[1], gsum[2])
        tiltDeg = g1 && g2 ? Math.round(Math.acos(Math.max(-1, Math.min(1, g1[0] * g2[0] + g1[1] * g2[1] + g1[2] * g2[2]))) * 180 / Math.PI) : 0
        if (Math.abs(lastTurn1) < 300 || Math.abs(lastTurn2) < 300) return 1
        const oldSn = sn, oldTop = top
        if (!setFlat(gflat[0], gflat[1], gflat[2]) || !setUpright(gsum[0], gsum[1], gsum[2])) {
            sn = oldSn; top = oldTop
            return 3
        }
        const o = sphereFit()
        if (!o) { sn = oldSn; top = oldTop; return 3 }
        // which way does the heading go when turning right? (turn 1, with the new offsets)
        let total = 0
        let prev = -1
        for (let i = 0; i < split; i++) {
            const k = i * 6
            const h = headingOf(rec[k], rec[k + 1], rec[k + 2], rec[k + 3], rec[k + 4], rec[k + 5], o[0], o[1], o[2], 1)
            if (h < 0) continue
            if (prev >= 0) {
                let d = h - prev
                if (d > 180) d -= 360
                if (d < -180) d += 360
                total += d
            }
            prev = h
        }
        rec = []
        off = o
        flip = total > 0 ? 1 : -1      // turning right must make the heading go up
        calibrated = true
        save()
        return 0
    }

    export function forget() {
        calibrated = false
        off = [0, 0, 0]
        sn = [0, 0, 1]
        top = [0, 1, 0]
        flip = 1
        settings.remove("gh_cal")
    }

    // ---------------- flash ----------------
    // numbers are stored x1000 as whole numbers
    function save() {
        const v = [off[0], off[1], off[2], sn[0], sn[1], sn[2], top[0], top[1], top[2], flip]
        for (let i = 0; i < v.length; i++) settings.writeNumber("gh_c" + i, Math.round(v[i] * 1000))
        settings.writeNumber("gh_cal", 1)
    }

    function load() {
        if (!settings.exists("gh_cal") || !settings.exists("gh_c9")) return
        const v: number[] = []
        for (let i = 0; i < 10; i++) v.push(settings.readNumber("gh_c" + i) / 1000)
        off = [v[0], v[1], v[2]]
        sn = [v[3], v[4], v[5]]
        top = [v[6], v[7], v[8]]
        flip = v[9] < 0 ? -1 : 1
        calibrated = true
    }
}
