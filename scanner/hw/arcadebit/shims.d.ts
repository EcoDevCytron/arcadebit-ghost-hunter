// Auto-generated. Do not edit.
declare namespace ledmatrix {

    /**
     * Start scanning the LED matrix (safe to call more than once).
     */
    //% shim=ledmatrix::start
    function start(): void;

    /**
     * Set one row of the picture: bit 4 = left column ... bit 0 = right column.
     */
    //% shim=ledmatrix::setRow
    function setRow(row: int32, bits: int32): void;
}

declare namespace tilt {

    /**
     * True if the micro:bit's accelerometer was found.
     */
    //% shim=tilt::available
    function available(): boolean;

    /**
     * Read the accelerometer now (call once per frame, then use x/y/z).
     */
    //% shim=tilt::update
    function update(): void;

    /**
     * Last reading on one axis (0 = x, 1 = y, 2 = z), in milli-g.
     */
    //% shim=tilt::axis
    function axis(a: int32): int32;
}

declare namespace compass {

    /**
     * True if the micro:bit's magnetometer was found.
     */
    //% shim=compass::available
    function available(): boolean;

    /**
     * Read the magnetometer now (then use axis).
     */
    //% shim=compass::update
    function update(): void;

    /**
     * Last reading on one axis (0 = x, 1 = y, 2 = z), raw (1.5 mG per step).
     */
    //% shim=compass::axis
    function axis(a: int32): int32;
}
declare namespace rssi {

    /**
     * Signal strength of the most recent radio packet, in dBm (about -100 .. -30).
     * 0 = no packet yet.
     */
    //% shim=rssi::last
    function last(): int32;
}

// Auto-generated. Do not edit. Really.
