import type { VehicleOverview } from '../types/database'
import {
  CRITICAL_BATTERY_PCT,
  CRITICAL_FUEL_PCT,
  LONG_IDLE_MIN,
  LOW_BATTERY_PCT,
  LOW_FUEL_PCT,
  MOVING_KMH,
  OFFLINE_AFTER_MIN,
  OVERSPEED_CRITICAL_COUNT,
  OVERSPEED_KMH,
} from './thresholds'

export type VehicleStatus = 'moving' | 'idling' | 'parked' | 'offline'
export type Severity = 'critical' | 'warning'
export type IssueKind = 'offline' | 'overspeed' | 'low_fuel' | 'low_battery' | 'long_idle'

export interface Issue {
  kind: IssueKind
  severity: Severity
  /** Short label for badges, e.g. "Fuel 7%" */
  label: string
  /** One sentence an operator can act on. */
  detail: string
}

export const STATUS_ORDER: VehicleStatus[] = ['moving', 'idling', 'parked', 'offline']

const minutesSince = (iso: string | null, now: number) => (iso ? (now - Date.parse(iso)) / 60_000 : Infinity)

export function vehicleStatus(v: Pick<VehicleOverview, 'last_seen_at' | 'ignition' | 'speed_kmh'>, now: number): VehicleStatus {
  if (minutesSince(v.last_seen_at, now) > OFFLINE_AFTER_MIN) return 'offline'
  if (!v.ignition) return 'parked'
  return (v.speed_kmh ?? 0) >= MOVING_KMH ? 'moving' : 'idling'
}

/** Charge or fuel, whichever this vehicle runs on. */
export function energyLevel(v: Pick<VehicleOverview, 'powertrain' | 'fuel_pct' | 'battery_soc'>) {
  const isEv = v.powertrain === 'ev'
  const pct = isEv ? v.battery_soc : v.fuel_pct
  if (pct === null) return null
  const [low, critical] = isEv ? [LOW_BATTERY_PCT, CRITICAL_BATTERY_PCT] : [LOW_FUEL_PCT, CRITICAL_FUEL_PCT]
  const level: Severity | 'ok' = pct < critical ? 'critical' : pct < low ? 'warning' : 'ok'
  return { pct, isEv, label: isEv ? 'Battery' : v.powertrain === 'cng' ? 'CNG' : 'Fuel', level }
}

const fmtMin = (min: number) => (min < 60 ? `${Math.round(min)} min` : `${Math.floor(min / 60)}h ${Math.round(min % 60)}m`)

/** Everything about a vehicle that an operator should look at, most severe first. */
export function vehicleIssues(v: VehicleOverview, now: number): Issue[] {
  const issues: Issue[] = []
  const status = vehicleStatus(v, now)

  if (status === 'offline') {
    const silent = minutesSince(v.last_seen_at, now)
    issues.push({
      kind: 'offline',
      severity: 'critical',
      label: 'No signal',
      detail: v.ignition
        ? `Stopped reporting ${fmtMin(silent)} ago while on a trip. Check device power or call the driver.`
        : `No heartbeat for ${fmtMin(silent)}. The tracker may be disconnected.`,
    })
  }

  if (v.overspeed_24h > 0) {
    const critical = v.overspeed_24h >= OVERSPEED_CRITICAL_COUNT
    issues.push({
      kind: 'overspeed',
      severity: critical ? 'critical' : 'warning',
      label: `${v.overspeed_24h}× overspeed`,
      detail: `${v.overspeed_24h} ${v.overspeed_24h === 1 ? 'event' : 'events'} above ${OVERSPEED_KMH} km/h in the last 24 h, peaking at ${Math.round(v.max_overspeed_24h ?? 0)} km/h.`,
    })
  }

  const energy = energyLevel(v)
  if (energy && energy.level !== 'ok') {
    issues.push({
      kind: energy.isEv ? 'low_battery' : 'low_fuel',
      severity: energy.level,
      label: `${energy.label} ${Math.round(energy.pct)}%`,
      detail: energy.isEv
        ? `Battery at ${Math.round(energy.pct)}%. Plan a charge before the next run.`
        : `${energy.label} at ${Math.round(energy.pct)}%. Refuel before dispatching again.`,
    })
  }

  if (status === 'idling') {
    const idleMin = minutesSince(v.state_since, now)
    if (idleMin >= LONG_IDLE_MIN) {
      issues.push({
        kind: 'long_idle',
        severity: 'warning',
        label: `Idling ${fmtMin(idleMin)}`,
        detail: `Engine running while stationary for ${fmtMin(idleMin)}. Wasting fuel.`,
      })
    }
  }

  return issues.sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || KIND_RANK[a.kind] - KIND_RANK[b.kind])
}

export const severityRank = (s: Severity) => (s === 'critical' ? 0 : 1)

/** Within a severity: an unknown state beats a known risk, which beats an inefficiency. */
const KIND_RANK: Record<IssueKind, number> = { offline: 0, overspeed: 1, low_fuel: 2, low_battery: 2, long_idle: 3 }

export interface FleetVehicle extends VehicleOverview {
  status: VehicleStatus
  issues: Issue[]
}

export const toFleetVehicle = (v: VehicleOverview, now: number): FleetVehicle => ({
  ...v,
  status: vehicleStatus(v, now),
  issues: vehicleIssues(v, now),
})

/** Vehicles that need attention: critical first, then by how many problems they have. */
export function attentionQueue(vehicles: FleetVehicle[]): FleetVehicle[] {
  return vehicles
    .filter((v) => v.issues.length > 0)
    .sort(
      (a, b) =>
        severityRank(a.issues[0].severity) - severityRank(b.issues[0].severity) ||
        KIND_RANK[a.issues[0].kind] - KIND_RANK[b.issues[0].kind] ||
        b.issues.length - a.issues.length ||
        a.label.localeCompare(b.label),
    )
}

/** Highest severity across a vehicle's issues, or null if there is nothing to look at. */
export const topSeverity = (issues: Issue[]): Severity | null => issues[0]?.severity ?? null
