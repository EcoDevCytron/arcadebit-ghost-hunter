#include "pxt.h"

// ------------------------------------------------------------
//  micro:bit V2 accelerometer + magnetometer (compass) driver
//  for MakeCode Arcade (accelerometer added for Master Race,
//  magnetometer for Ghost Hunter).
//
//  The standard accelerometer library isn't set up for the
//  ARCADE:BIT, and the shield's buttons use the edge-connector
//  I2C pins. The V2's motion sensor (LSM303AGR) sits on the
//  separate internal I2C bus: SDA = P0.16, SCL = P0.08.
//  We talk to its accelerometer directly.
// ------------------------------------------------------------

#define ACC_ADDR 0x32        // LSM303AGR accelerometer (7-bit 0x19)
#define REG_WHO_AM_I 0x0F    // reads 0x33
#define REG_CTRL1 0x20
#define REG_CTRL4 0x23
#define REG_OUT_X_L 0x28
#define AUTO_INC 0x80

namespace tilt {

CODAL_I2C *bus = NULL;          // shared with the compass below
static int state = 0;        // 0 = not tried yet, 1 = working, -1 = not found
static int vals[3] = {0, 0, 0};

static bool init() {
    if (state)
        return state > 0;
    state = -1;
    bus = pxt::getI2C(pxt::lookupPin(16), pxt::lookupPin(8));
    if (!bus)
        return false;
    uint8_t who = 0;
    if (bus->readRegister(ACC_ADDR, REG_WHO_AM_I, &who, 1) != DEVICE_OK || who != 0x33)
        return false;
    bus->writeRegister(ACC_ADDR, REG_CTRL1, 0x57);   // 100 Hz, X/Y/Z on
    bus->writeRegister(ACC_ADDR, REG_CTRL4, 0x88);   // safe reads, +-2 g, high resolution
    state = 1;
    return true;
}

/**
 * True if the micro:bit's accelerometer was found.
 */
//%
bool available() {
    return init();
}

/**
 * Read the accelerometer now (call once per frame, then use x/y/z).
 */
//%
void update() {
    if (!init())
        return;
    uint8_t d[6];
    if (bus->readRegister(ACC_ADDR, REG_OUT_X_L | AUTO_INC, d, 6) != DEVICE_OK)
        return;
    for (int i = 0; i < 3; i++) {
        int16_t raw = (int16_t)(d[2 * i] | (d[2 * i + 1] << 8));
        vals[i] = raw >> 4;      // about 1 milli-g per step
    }
}

/**
 * Last reading on one axis (0 = x, 1 = y, 2 = z), in milli-g.
 */
//%
int axis(int a) {
    if (a < 0 || a > 2)
        return 0;
    return vals[a];
}

} // namespace tilt

// ------------------------------------------------------------
//  Magnetometer: the same LSM303AGR chip, second I2C address.
//  Raw axes are in the same frame as the accelerometer's.
//  The heading maths (calibration, tilt compensation) is done
//  in TypeScript (scanner/compass.ts).
// ------------------------------------------------------------
#define MAG_ADDR 0x3C        // LSM303AGR magnetometer (7-bit 0x1E)
#define REG_WHO_AM_I_M 0x4F  // reads 0x40
#define REG_CFG_A_M 0x60
#define REG_CFG_B_M 0x61
#define REG_CFG_C_M 0x62
#define REG_OUTX_L_M 0x68

namespace compass {

static int mstate = 0;       // 0 = not tried yet, 1 = working, -1 = not found
static int mvals[3] = {0, 0, 0};

static bool minit() {
    if (mstate)
        return mstate > 0;
    mstate = -1;
    if (!tilt::available())  // sets up the internal I2C bus
        return false;
    uint8_t who = 0;
    if (tilt::bus->readRegister(MAG_ADDR, REG_WHO_AM_I_M, &who, 1) != DEVICE_OK || who != 0x40)
        return false;
    tilt::bus->writeRegister(MAG_ADDR, REG_CFG_A_M, 0x8C);   // temperature compensation, 100 Hz, continuous
    tilt::bus->writeRegister(MAG_ADDR, REG_CFG_B_M, 0x03);   // offset cancellation + low-pass filter
    tilt::bus->writeRegister(MAG_ADDR, REG_CFG_C_M, 0x10);   // block data update
    mstate = 1;
    return true;
}

/**
 * True if the micro:bit's magnetometer was found.
 */
//%
bool available() {
    return minit();
}

/**
 * Read the magnetometer now (then use axis).
 */
//%
void update() {
    if (!minit())
        return;
    uint8_t d[6];
    // one register at a time: always safe on this chip
    for (int i = 0; i < 6; i++)
        if (tilt::bus->readRegister(MAG_ADDR, REG_OUTX_L_M + i, d + i, 1) != DEVICE_OK)
            return;
    for (int i = 0; i < 3; i++)
        mvals[i] = (int16_t)(d[2 * i] | (d[2 * i + 1] << 8));   // 1.5 milli-gauss per step
}

/**
 * Last reading on one axis (0 = x, 1 = y, 2 = z), raw (1.5 mG per step).
 */
//%
int axis(int a) {
    if (a < 0 || a > 2)
        return 0;
    return mvals[a];
}

} // namespace compass
