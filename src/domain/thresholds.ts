// Operational thresholds. These are product decisions, kept in one module so the
// seed generator, the UI and the tests all agree on what "overspeed" or "idle" means.

/** Fleet speed policy for goods carriers. */
export const OVERSPEED_KMH = 80
/** Overspeed peaks at or above this are treated as critical. */
export const SEVERE_OVERSPEED_KMH = 90
/** Below this speed a vehicle is considered stationary (GPS jitter tolerance). */
export const MOVING_KMH = 3
/** No telemetry for this long means the device is offline. Parked devices heartbeat every 15 min. */
export const OFFLINE_AFTER_MIN = 30
/** Engine on and stationary for at least this long is wasted idle. */
export const LONG_IDLE_MIN = 10
/** A stationary stretch inside a trip that lasts at least this long counts as a halt. */
export const HALT_MIN = 2
/** Overspeed events in the last 24 h at or above which the vehicle is flagged critical. */
export const OVERSPEED_CRITICAL_COUNT = 3

export const LOW_FUEL_PCT = 15
export const CRITICAL_FUEL_PCT = 8
export const LOW_BATTERY_PCT = 20
export const CRITICAL_BATTERY_PCT = 10

/** The fleet operates in Bengaluru; all clock times are shown in IST. */
export const FLEET_TIMEZONE = 'Asia/Kolkata'
