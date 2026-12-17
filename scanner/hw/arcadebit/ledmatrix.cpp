#include "pxt.h"
#include "nrf.h"

// ------------------------------------------------------------
//  micro:bit V2 5x5 LED matrix driver for MakeCode Arcade
//  (added for Love Catcher). A hardware-timer event every 2 ms
//  is handled straight in the interrupt (IMMEDIATE listener),
//  so the LEDs keep scanning smoothly even while the game is
//  busy drawing the screen: no flicker.
//
//  rows  (HIGH = on): P0.21 P0.22 P0.15 P0.24 P0.19
//  cols  (LOW  = on): P0.28 P0.11 P0.31 P1.05 P0.30
// ------------------------------------------------------------

#define LEDMX_EVENT_ID 3071

namespace ledmatrix {

static const uint8_t ROW_PIN[5] = {21, 22, 15, 24, 19};
static const uint32_t ROW_MASK = (1u << 21) | (1u << 22) | (1u << 15) | (1u << 24) | (1u << 19);
static const uint32_t COL_MASK_P0 = (1u << 28) | (1u << 11) | (1u << 31) | (1u << 30);
static const uint32_t COL_MASK_P1 = (1u << 5);

static volatile uint8_t frame[5];
static uint8_t current = 0;
static bool started = false;

static void allOff() {
    NRF_P0->OUTCLR = ROW_MASK;        // rows low
    NRF_P0->OUTSET = COL_MASK_P0;     // columns high
    NRF_P1->OUTSET = COL_MASK_P1;
}

static void scanRow(Event) {
    allOff();
    current = (current + 1) % 5;
    uint8_t bits = frame[current];
    uint32_t clr0 = 0;
    if (bits & 0x10) clr0 |= (1u << 28);   // column 1
    if (bits & 0x08) clr0 |= (1u << 11);   // column 2
    if (bits & 0x04) clr0 |= (1u << 31);   // column 3
    if (bits & 0x01) clr0 |= (1u << 30);   // column 5
    NRF_P0->OUTCLR = clr0;
    if (bits & 0x02) NRF_P1->OUTCLR = COL_MASK_P1;   // column 4
    if (bits) NRF_P0->OUTSET = (1u << ROW_PIN[current]);
}

/**
 * Start scanning the LED matrix (safe to call more than once).
 */
//%
void start() {
    if (started)
        return;
    started = true;
    for (int i = 0; i < 5; i++)
        frame[i] = 0;
    NRF_P0->DIRSET = ROW_MASK | COL_MASK_P0;
    NRF_P1->DIRSET = COL_MASK_P1;
    allOff();
    devMessageBus.listen(LEDMX_EVENT_ID, 1, scanRow, MESSAGE_BUS_LISTENER_IMMEDIATE);
    system_timer_event_every_us(2000, LEDMX_EVENT_ID, 1);
}

/**
 * Set one row of the picture: bit 4 = left column ... bit 0 = right column.
 */
//%
void setRow(int row, int bits) {
    if (row >= 0 && row < 5)
        frame[row] = (uint8_t)(bits & 0x1f);
}

} // namespace ledmatrix
