#include "pxt.h"
#include "NRF52Radio.h"

// ------------------------------------------------------------
//  Real radio signal strength for Ghost Hunter.
//
//  MakeCode Arcade's radio library on nRF52 boards doesn't pass
//  the signal strength on: radio.receivedPacket(SignalStrength)
//  always gives -73 ("TODO: RSSI support" in its radio.cpp).
//  The low-level driver does measure it for every packet that
//  arrives (NRF52Radio::getRSSI), so read it from there.
//  Only use this in a project that also uses the radio library.
// ------------------------------------------------------------

namespace radio {
codal::NRF52Radio *getRadio();     // in the radio library's radio.cpp
}

namespace rssi {

/**
 * Signal strength of the most recent radio packet, in dBm (about -100 .. -30).
 * 0 = no packet yet.
 */
//%
int last() {
    codal::NRF52Radio *r = radio::getRadio();
    if (!r)
        return 0;
    int v = r->getRSSI();
    if (v >= 0 || v < -128)
        return 0;
    return v;
}

} // namespace rssi
