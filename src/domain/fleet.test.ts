import { describe, expect, it } from 'vitest'
import type { VehicleOverview } from '../types/database'
import { attentionQueue, toFleetVehicle, vehicleIssues, vehicleStatus } from './fleet'

const NOW = Date.parse('2026-10-27T07:40:00Z')
const minsAgo = (m: number) => new Date(NOW - m * 60_000).toISOString()

const base: VehicleOverview = {
  id: 'v1', label: 'Van 01', registration_number: 'KA-01-AA-0001', make: 'Tata', model: 'Ace', vehicle_type: 'van',
  powertrain: 'diesel', home_depot: 'Peenya Depot', driver_id: 'd1', driver_name: 'Ravi', driver_phone: null,
  last_seen_at: minsAgo(1), lat: 13, lng: 77.5, speed_kmh: 40, heading_deg: 90, ignition: true, fuel_pct: 60,
  battery_soc: null, odometer_km: 1000, state_since: minsAgo(20), current_trip_id: 't1', current_trip_started_at: minsAgo(20),
  current_trip_start_label: 'Peenya Depot', last_trip_end_label: null, last_trip_ended_at: null, trips_today: 1,
  distance_today_km: 10, moving_today_s: 1200, idle_today_s: 60, overspeed_24h: 0, max_overspeed_24h: null,
}

describe('vehicleStatus', () => {
  it('is moving with ignition on above walking pace', () => {
    expect(vehicleStatus(base, NOW)).toBe('moving')
  })
  it('is idling with ignition on and stationary', () => {
    expect(vehicleStatus({ ...base, speed_kmh: 0 }, NOW)).toBe('idling')
  })
  it('is parked with ignition off', () => {
    expect(vehicleStatus({ ...base, ignition: false, speed_kmh: 0 }, NOW)).toBe('parked')
  })
  it('is offline after 30 minutes of silence, whatever the last report said', () => {
    expect(vehicleStatus({ ...base, last_seen_at: minsAgo(29) }, NOW)).toBe('moving')
    expect(vehicleStatus({ ...base, last_seen_at: minsAgo(31) }, NOW)).toBe('offline')
  })
  it('treats a vehicle that never reported as offline', () => {
    expect(vehicleStatus({ ...base, last_seen_at: null }, NOW)).toBe('offline')
  })
})

describe('vehicleIssues', () => {
  it('reports nothing for a healthy vehicle', () => {
    expect(vehicleIssues(base, NOW)).toEqual([])
  })
  it('flags low and critical fuel', () => {
    expect(vehicleIssues({ ...base, fuel_pct: 12 }, NOW)[0]).toMatchObject({ kind: 'low_fuel', severity: 'warning' })
    expect(vehicleIssues({ ...base, fuel_pct: 7 }, NOW)[0]).toMatchObject({ kind: 'low_fuel', severity: 'critical' })
  })
  it('uses battery thresholds for EVs', () => {
    const ev = { ...base, powertrain: 'ev' as const, fuel_pct: null, battery_soc: 16 }
    expect(vehicleIssues(ev, NOW)[0]).toMatchObject({ kind: 'low_battery', severity: 'warning', label: 'Battery 16%' })
  })
  it('escalates repeated overspeeding to critical', () => {
    expect(vehicleIssues({ ...base, overspeed_24h: 1, max_overspeed_24h: 84 }, NOW)[0].severity).toBe('warning')
    expect(vehicleIssues({ ...base, overspeed_24h: 3, max_overspeed_24h: 97 }, NOW)[0].severity).toBe('critical')
  })
  it('flags long idling only once it passes 10 minutes', () => {
    expect(vehicleIssues({ ...base, speed_kmh: 0, state_since: minsAgo(8) }, NOW)).toEqual([])
    expect(vehicleIssues({ ...base, speed_kmh: 0, state_since: minsAgo(24) }, NOW)[0]).toMatchObject({ kind: 'long_idle', label: 'Idling 24 min' })
  })
  it('lists critical issues before warnings', () => {
    const issues = vehicleIssues({ ...base, fuel_pct: 12, last_seen_at: minsAgo(200) }, NOW)
    expect(issues.map((i) => i.kind)).toEqual(['offline', 'low_fuel'])
  })
})

describe('attentionQueue', () => {
  it('orders vehicles by severity, then by number of issues, and drops healthy ones', () => {
    const fleet = [
      toFleetVehicle({ ...base, id: 'a', label: 'A', fuel_pct: 12 }, NOW),
      toFleetVehicle({ ...base, id: 'b', label: 'B' }, NOW),
      toFleetVehicle({ ...base, id: 'c', label: 'C', last_seen_at: minsAgo(90) }, NOW),
      toFleetVehicle({ ...base, id: 'd', label: 'D', fuel_pct: 12, overspeed_24h: 1, max_overspeed_24h: 85 }, NOW),
    ]
    expect(attentionQueue(fleet).map((v) => v.id)).toEqual(['c', 'd', 'a'])
  })
})
