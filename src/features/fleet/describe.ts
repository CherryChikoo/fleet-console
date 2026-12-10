import type { FleetVehicle } from '../../domain/fleet'
import { formatAgo, formatClock, formatDuration, formatSpeed } from '../../lib/format'

const since = (v: FleetVehicle, now: number) => (v.state_since ? formatDuration((now - Date.parse(v.state_since)) / 1000) : null)

/** The one number that matters for each status, for list rows. */
export function statusHeadline(v: FleetVehicle, now: number): string {
  switch (v.status) {
    case 'moving':
      return formatSpeed(v.speed_kmh ?? 0)
    case 'idling':
      return `Idle ${since(v, now) ?? ''}`.trim()
    case 'parked':
      return `Parked ${since(v, now) ?? ''}`.trim()
    case 'offline':
      return formatAgo(v.last_seen_at, now)
  }
}

/** Where the vehicle is, in the words an operator uses. */
export function whereabouts(v: FleetVehicle): string {
  if (v.current_trip_id && v.status !== 'parked') return `From ${v.current_trip_start_label}`
  if (v.last_trip_end_label) return `At ${v.last_trip_end_label}`
  return v.home_depot
}

/** A sentence-level summary for the detail panel. */
export function statusStory(v: FleetVehicle, now: number): { headline: string; sub: string } {
  switch (v.status) {
    case 'moving':
      return {
        headline: `Moving at ${formatSpeed(v.speed_kmh ?? 0)}`,
        sub: v.current_trip_started_at ? `On a trip from ${v.current_trip_start_label} since ${formatClock(v.current_trip_started_at)}` : 'On a trip',
      }
    case 'idling':
      return {
        headline: since(v, now) ? `Idling for ${since(v, now)}` : 'Idling',
        sub: `Engine on, not moving${v.current_trip_start_label ? ` · trip from ${v.current_trip_start_label}` : ''}`,
      }
    case 'parked':
      return {
        headline: since(v, now) ? `Parked for ${since(v, now)}` : 'Parked',
        sub: v.last_trip_end_label ? `Ignition off at ${v.last_trip_end_label}` : `Ignition off · ${v.home_depot}`,
      }
    case 'offline':
      return {
        headline: `No signal for ${formatAgo(v.last_seen_at, now).replace(' ago', '')}`,
        sub: v.last_seen_at ? `Last position at ${formatClock(v.last_seen_at)} IST is shown on the map` : 'Never reported',
      }
  }
}
