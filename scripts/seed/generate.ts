// Generates supabase/seed.sql: one week of operations for the fleet in fleet.ts.
//
// Everything stored is derived from the reported telemetry points, using the same
// functions the dashboard uses, so trip summaries, events and routes always agree.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { haversineKm } from '../../src/domain/geo'
import { longIdleRuns, overspeedRuns, summarizeTrip, type TrackPoint } from '../../src/domain/trip-metrics'
import {
  CRITICAL_BATTERY_PCT,
  CRITICAL_FUEL_PCT,
  LONG_IDLE_MIN,
  LOW_BATTERY_PCT,
  LOW_FUEL_PCT,
  MOVING_KMH,
  OVERSPEED_KMH,
  SEVERE_OVERSPEED_KMH,
} from '../../src/domain/thresholds'
import { DEPOTS, DRIVERS, LINEHAUL, VEHICLES, ZONES, type Place, type VehicleSpec } from './fleet'
import { loadRoutes, routeKey } from './routes'
import {
  driveRoute,
  hashSeed,
  idleAt,
  istHour,
  mulberry32,
  randInt,
  reportedSamples,
  uniform,
  type Rng,
  type Sample,
} from './simulate'

const DAY_MS = 86_400_000
const MIN_MS = 60_000
const IST_OFFSET_MS = 5.5 * 3600_000
const HISTORY_DAYS = 7
const HEARTBEAT_MS = 15 * MIN_MS

const istMidnight = (ms: number) => Math.floor((ms + IST_OFFSET_MS) / DAY_MS) * DAY_MS - IST_OFFSET_MS
const roundSec = (ms: number) => Math.round(ms / 1000) * 1000

// The snapshot is 13:10 IST on the most recent day it has already happened. The demo
// clock in the database later slides the whole week forward so this moment becomes "now".
const SNAPSHOT_MS = (() => {
  const today = istMidnight(Date.now()) + (13 * 60 + 10) * MIN_MS
  return today <= Date.now() ? today : today - DAY_MS
})()

const routes = loadRoutes()

interface Leg {
  from: Place
  to: Place
  departAt: number
  /** engine on before moving off */
  warmupS: number
  /** engine left running after arriving */
  arrivalIdleS: number
  /** engine off at the destination before the next leg */
  parkS: number
}

interface SimTrip {
  leg: Leg
  samples: Sample[]
  truncated: boolean
}

function nearestNeighbourOrder(start: Place, stops: Place[]): Place[] {
  const remaining = [...stops]
  const ordered: Place[] = []
  let cur = start
  while (remaining.length) {
    remaining.sort((a, b) => haversineKm(cur.lat, cur.lng, a.lat, a.lng) - haversineKm(cur.lat, cur.lng, b.lat, b.lng))
    cur = remaining.shift()!
    ordered.push(cur)
  }
  return ordered
}

function planDay(spec: VehicleSpec, dayStart: number, rng: Rng): Leg[] {
  const driver = DRIVERS.find((d) => d.key === spec.driver)!
  const legs: Leg[] = []
  const warmup = () => uniform(rng, 30, rng() < driver.idleProne ? 300 : 120)

  if (spec.duty === 'linehaul') {
    let t = dayStart + uniform(rng, 6.5, 8) * 3600_000
    const rounds = rng() < 0.65 ? 2 : 1
    const destinations = [...LINEHAUL].sort(() => rng() - 0.5).slice(0, rounds)
    for (const [i, dest] of destinations.entries()) {
      legs.push({ from: DEPOTS.peenya, to: dest, departAt: t, warmupS: warmup(), arrivalIdleS: uniform(rng, 40, 240), parkS: uniform(rng, 40, 90) * 60 })
      legs.push({ from: dest, to: DEPOTS.peenya, departAt: NaN, warmupS: warmup(), arrivalIdleS: uniform(rng, 30, 120), parkS: i < rounds - 1 ? uniform(rng, 30, 60) * 60 : 0 })
      t = NaN
    }
    return legs
  }

  // Two delivery loops a day: morning drops, back to the depot to reload, afternoon drops.
  const depot = spec.duty === 'city-north' ? DEPOTS.peenya : DEPOTS.ecity
  const zone = spec.duty === 'city-north' ? ZONES.north : ZONES.south
  const shuffled = [...zone].sort(() => rng() - 0.5)
  const morning = randInt(rng, 3, spec.powertrain === 'ev' ? 4 : 5)
  const loops = [
    nearestNeighbourOrder(depot, shuffled.slice(0, morning)),
    nearestNeighbourOrder(depot, shuffled.slice(morning, morning + randInt(rng, 2, 4))),
  ]
  for (const [loop, drops] of loops.entries()) {
    const stops = [depot, ...drops, depot]
    for (let i = 0; i < stops.length - 1; i++) {
      const atDrop = i < stops.length - 2
      let parkS = atDrop ? uniform(rng, 12, 35) * 60 : uniform(rng, 35, 55) * 60 // reload between loops
      if (loop === 1 && i === 0) parkS += uniform(rng, 25, 40) * 60 // lunch at the first afternoon drop
      if (loop === 1 && !atDrop) parkS = 0
      let arrivalIdleS = uniform(rng, 20, 90)
      // Some drivers keep the engine running through the whole drop (AC, music, habit).
      if (atDrop && rng() < driver.idleProne) {
        arrivalIdleS = Math.min(parkS, uniform(rng, 12, 40) * 60)
        parkS = Math.max(60, parkS - arrivalIdleS)
      }
      legs.push({
        from: stops[i],
        to: stops[i + 1],
        departAt: loop === 0 && i === 0 ? dayStart + uniform(rng, 7.75, 9) * 3600_000 : NaN,
        warmupS: warmup(),
        arrivalIdleS,
        parkS,
      })
    }
  }
  return legs
}

/** Drive a day's legs back to back. Legs with NaN departAt leave when the previous park ends. */
function simulateDay(spec: VehicleSpec, legs: Leg[], rng: Rng, cutoff: number): SimTrip[] {
  const driver = DRIVERS.find((d) => d.key === spec.driver)!
  const profile = { aggression: driver.aggression, topSpeedKmh: spec.topSpeedKmh, heavy: spec.type === 'truck' }
  const trips: SimTrip[] = []
  let readyAt = 0
  for (const leg of legs) {
    const t0 = roundSec(Number.isNaN(leg.departAt) ? readyAt : leg.departAt)
    leg.departAt = t0
    if (t0 >= cutoff) break
    const route = routes[routeKey(leg.from, leg.to)]
    if (!route) throw new Error(`Missing route ${routeKey(leg.from, leg.to)}; run npm run seed:routes`)
    const origin: Sample = { t: t0, lat: route.coords[0][1], lng: route.coords[0][0], speedKmh: 0, heading: 0 }
    const warm = idleAt(origin, t0, leg.warmupS)
    const drive = driveRoute(route, t0 + warm.length * 1000, profile, rng)
    const last = drive[drive.length - 1]
    const arrive = idleAt(last, last.t + 1000, leg.arrivalIdleS)
    let samples = [...warm, ...drive, ...arrive]
    const truncated = samples[samples.length - 1].t > cutoff
    if (truncated) samples = samples.filter((s) => s.t <= cutoff)
    trips.push({ leg, samples, truncated })
    readyAt = samples[samples.length - 1].t + 1000 + leg.parkS * 1000
    if (truncated) break
  }
  return trips
}

const toTrack = (s: Sample): TrackPoint => ({ t: s.t, lat: s.lat, lng: s.lng, speedKmh: s.speedKmh })

function stateAt(trips: SimTrip[], t: number) {
  const trip = trips.find((tr) => tr.samples[0].t <= t && tr.samples[tr.samples.length - 1].t >= t)
  if (!trip) return { inTrip: false as const }
  const i = trip.samples.findIndex((s) => s.t >= t)
  const window = trip.samples.slice(0, i + 1)
  let stillSince = t
  for (let j = window.length - 1; j >= 0 && window[j].speedKmh < MOVING_KMH; j--) stillSince = window[j].t
  return { inTrip: true as const, speedKmh: trip.samples[i].speedKmh, stillForMin: (t - stillSince) / MIN_MS }
}

function scenarioHolds(spec: VehicleSpec, today: SimTrip[]): boolean {
  const sc = spec.scenario
  const now = stateAt(today, SNAPSHOT_MS)
  switch (sc.kind) {
    case 'any':
      return true
    case 'parked':
      return !now.inTrip && today.length > 0
    case 'long-idle':
      return now.inTrip && now.stillForMin >= 18 && now.stillForMin <= 35
    case 'offline': {
      const then = stateAt(today, SNAPSHOT_MS - sc.silentForMin * MIN_MS)
      return then.inTrip && then.speedKmh > 15
    }
    case 'moving': {
      if (!now.inTrip || now.speedKmh < 12) return false
      const overspeeds = today.reduce((n, tr) => n + overspeedRuns(reportedSamples(tr.samples).map(toTrack)).length, 0)
      return overspeeds >= (sc.minOverspeedToday ?? 0) && (sc.minOverspeedToday ? true : overspeeds === 0)
    }
  }
}

// ---------------------------------------------------------------------------------------
// Rows

const uuidFrom = (rng: Rng) => {
  const h = Array.from({ length: 32 }, () => Math.floor(rng() * 16).toString(16))
  h[12] = '4'
  h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16)
  const s = h.join('')
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`
}

interface PointRow {
  vehicleId: string
  tripId: string | null
  t: number
  lat: number
  lng: number
  speedKmh: number
  heading: number
  ignition: boolean
  energy: number
  odometer: number
}

interface TripRow {
  id: string
  vehicleId: string
  driverId: string
  status: 'in_progress' | 'completed'
  from: Place
  to: Place
  points: PointRow[]
}

interface EventRow {
  vehicleId: string
  tripId: string | null
  type: 'overspeed' | 'long_idle' | 'low_fuel' | 'low_battery'
  severity: 'warning' | 'critical'
  t: number
  durationS: number | null
  lat: number
  lng: number
  value: number
  threshold: number
}

const ids = mulberry32(hashSeed('ids'))
const driverIds = new Map(DRIVERS.map((d) => [d.key, uuidFrom(ids)]))
const vehicleIds = new Map(VEHICLES.map((v) => [v.key, uuidFrom(ids)]))

const allTrips: TripRow[] = []
const allPoints: PointRow[] = []
const allEvents: EventRow[] = []
const stats: string[] = []

for (const spec of VEHICLES) {
  const vehicleId = vehicleIds.get(spec.key)!
  const rng = mulberry32(hashSeed(spec.key))
  const cutoff = spec.scenario.kind === 'offline' ? SNAPSHOT_MS - spec.scenario.silentForMin * MIN_MS : SNAPSHOT_MS
  const firstDay = istMidnight(SNAPSHOT_MS) - (HISTORY_DAYS - 1) * DAY_MS

  const simTrips: SimTrip[] = []
  for (let d = 0; d < HISTORY_DAYS - 1; d++) {
    if (rng() < 0.12) continue // weekly off / vehicle in for service
    simTrips.push(...simulateDay(spec, planDay(spec, firstDay + d * DAY_MS, rng), rng, Infinity))
  }
  let today: SimTrip[] | null = null
  for (let attempt = 0; attempt < 400 && !today; attempt++) {
    const r = mulberry32(hashSeed(`${spec.key}:today:${attempt}`))
    const candidate = simulateDay(spec, planDay(spec, istMidnight(SNAPSHOT_MS), r), r, cutoff)
    if (scenarioHolds(spec, candidate)) today = candidate
  }
  if (!today) throw new Error(`Could not satisfy scenario for ${spec.label}`)
  simTrips.push(...today)

  // Reported points for each trip, with parked heartbeats in between.
  const points: PointRow[] = []
  const trips: TripRow[] = []
  // Rounded to what the database stores, so every derived metric matches what the app reads back.
  const pt = (s: Sample, tripId: string | null, ignition: boolean): PointRow => ({
    vehicleId, tripId, t: s.t, lat: +s.lat.toFixed(5), lng: +s.lng.toFixed(5),
    speedKmh: ignition ? +s.speedKmh.toFixed(1) : 0,
    heading: Math.round(s.heading) % 360, ignition, energy: 0, odometer: 0,
  })
  const firstRoute = routes[routeKey(simTrips[0].leg.from, simTrips[0].leg.to)]
  let parkedAt: Sample = { t: firstDay, lat: firstRoute.coords[0][1], lng: firstRoute.coords[0][0], speedKmh: 0, heading: 0 }
  let parkedFrom = firstDay
  const heartbeats = (until: number) => {
    for (let t = parkedFrom; t < until && t <= cutoff; t += HEARTBEAT_MS) points.push(pt({ ...parkedAt, t }, null, false))
  }
  for (const sim of simTrips) {
    heartbeats(sim.samples[0].t - 1000)
    const tripId = uuidFrom(rng)
    const reported = reportedSamples(sim.samples).map((s) => pt(s, tripId, true))
    points.push(...reported)
    trips.push({
      id: tripId, vehicleId, driverId: driverIds.get(spec.driver)!,
      status: sim.truncated ? 'in_progress' : 'completed', from: sim.leg.from, to: sim.leg.to, points: reported,
    })
    parkedAt = sim.samples[sim.samples.length - 1]
    parkedFrom = parkedAt.t + 1000
  }
  if (!trips[trips.length - 1].status.startsWith('in')) heartbeats(cutoff + 1)

  // Odometer and energy, walking the timeline in order.
  const isEv = spec.powertrain === 'ev'
  let odometer = 18_000 + rng() * 140_000
  let level = uniform(rng, 60, 90)
  let lastDay = -1
  const depot = spec.duty === 'city-south' ? DEPOTS.ecity : DEPOTS.peenya
  const idleBurnPerHour = isEv ? 0.4 : spec.type === 'truck' ? 1.6 : 0.8
  const chargeKw = spec.energyCapacity > 30 ? 7.2 : 3.3
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (i > 0) {
      const prev = points[i - 1]
      const km = haversineKm(prev.lat, prev.lng, p.lat, p.lng)
      const hours = (p.t - prev.t) / 3600_000
      odometer += km
      let used = (km * spec.consumptionPer100Km) / 100
      if (prev.ignition && prev.speedKmh < MOVING_KMH && p.speedKmh < MOVING_KMH) used += idleBurnPerHour * hours
      level -= (used / spec.energyCapacity) * 100
      const atDepot = haversineKm(p.lat, p.lng, depot.lat, depot.lng) < 0.5
      const hour = istHour(p.t)
      if (isEv && !p.ignition && !prev.ignition && atDepot && (hour >= 19 || hour < 7)) {
        level = Math.min(100, level + ((chargeKw * hours) / spec.energyCapacity) * 100)
      }
    }
    const day = istMidnight(p.t)
    if (!isEv && p.ignition && day !== lastDay) {
      // Refuelled on the way out. CNG vans have a short range and top up most mornings.
      if (level < (spec.powertrain === 'cng' ? 65 : 40)) level = uniform(rng, 90, 98)
      lastDay = day
    }
    p.odometer = odometer
    p.energy = Math.max(0, level)
  }

  // Scenario energy: shift everything since the last top-up so the snapshot reads the target.
  if (spec.energyAtSnapshot !== undefined) {
    let top = points.length - 1
    while (top > 0 && points[top - 1].energy >= points[top].energy) top--
    const delta = spec.energyAtSnapshot - points[points.length - 1].energy
    const newTop = points[top].energy + delta
    if (newTop > 100 || newTop < spec.energyAtSnapshot) throw new Error(`Cannot reach energy target for ${spec.label}`)
    for (let i = 0; i < points.length; i++) {
      if (i >= top) points[i].energy += delta
      else if (points[i].t >= points[top].t - DAY_MS) points[i].energy = Math.min(points[i].energy, newTop)
    }
  }

  // Events derived from the reported points.
  for (const trip of trips) {
    const track = trip.points.map((p) => ({ t: p.t, lat: p.lat, lng: p.lng, speedKmh: p.speedKmh }))
    for (const run of overspeedRuns(track)) {
      const peak = trip.points[run.peakIndex]
      allEvents.push({
        vehicleId, tripId: trip.id, type: 'overspeed', severity: run.peakKmh >= SEVERE_OVERSPEED_KMH ? 'critical' : 'warning',
        t: peak.t, durationS: Math.round(run.durationS), lat: peak.lat, lng: peak.lng, value: +run.peakKmh.toFixed(1), threshold: OVERSPEED_KMH,
      })
    }
    for (const run of longIdleRuns(track)) {
      const start = trip.points[run.startIndex]
      allEvents.push({
        vehicleId, tripId: trip.id, type: 'long_idle', severity: run.durationS >= 30 * 60 ? 'critical' : 'warning',
        t: start.t, durationS: Math.round(run.durationS), lat: start.lat, lng: start.lng,
        value: Math.round(run.durationS / 60), threshold: LONG_IDLE_MIN,
      })
    }
  }
  const [lowAt, criticalAt] = isEv ? [LOW_BATTERY_PCT, CRITICAL_BATTERY_PCT] : [LOW_FUEL_PCT, CRITICAL_FUEL_PCT]
  for (let i = 1; i < points.length; i++) {
    for (const [limit, severity] of [[lowAt, 'warning'], [criticalAt, 'critical']] as const) {
      if (points[i - 1].energy >= limit && points[i].energy < limit) {
        const p = points[i]
        allEvents.push({
          vehicleId, tripId: p.tripId, type: isEv ? 'low_battery' : 'low_fuel', severity,
          t: p.t, durationS: null, lat: p.lat, lng: p.lng, value: +p.energy.toFixed(1), threshold: limit,
        })
      }
    }
  }

  allTrips.push(...trips)
  allPoints.push(...points)
  const last = points[points.length - 1]
  const recent = allEvents.filter((e) => e.vehicleId === vehicleId && e.t > SNAPSHOT_MS - DAY_MS)
  const overspeeds = recent.filter((e) => e.type === 'overspeed')
  stats.push(
    `${spec.label.padEnd(10)} trips=${String(trips.length).padStart(3)} points=${String(points.length).padStart(5)} ` +
      `energy=${last.energy.toFixed(1).padStart(5)}% speed=${last.speedKmh.toFixed(0).padStart(3)} ign=${String(last.ignition).padEnd(5)} ` +
      `lastSeen=-${Math.round((SNAPSHOT_MS - last.t) / MIN_MS)}m overspeed24h=${overspeeds.length}` +
      `(max ${Math.max(0, ...overspeeds.map((e) => e.value))}) longIdle24h=${recent.filter((e) => e.type === 'long_idle').length}`,
  )
}

// ---------------------------------------------------------------------------------------
// SQL

const q = (s: string | null) => (s === null ? 'null' : `'${s.replace(/'/g, "''")}'`)
const ts = (ms: number) => q(new Date(ms).toISOString())
const n = (x: number | null, digits = 1) => (x === null ? 'null' : x.toFixed(digits))

function insert(table: string, columns: string[], rows: string[][], batch = 1000): string {
  const out: string[] = []
  for (let i = 0; i < rows.length; i += batch) {
    out.push(
      `insert into public.${table} (${columns.join(', ')}) values\n` +
        rows.slice(i, i + batch).map((r) => `(${r.join(',')})`).join(',\n') +
        ';',
    )
  }
  return out.join('\n')
}

const tripRows = allTrips.map((trip) => {
  const s = summarizeTrip(trip.points.map((p) => ({ t: p.t, lat: p.lat, lng: p.lng, speedKmh: p.speedKmh })))
  const first = trip.points[0]
  const last = trip.points[trip.points.length - 1]
  const done = trip.status === 'completed'
  return [
    q(trip.id), q(trip.vehicleId), q(trip.driverId), q(trip.status), ts(first.t), done ? ts(last.t) : 'null',
    q(trip.from.name), done ? q(trip.to.name) : 'null', n(first.lat, 5), n(first.lng, 5),
    done ? n(last.lat, 5) : 'null', done ? n(last.lng, 5) : 'null',
    n(s.distanceKm, 2), String(Math.round(s.durationS)), String(Math.round(s.movingS)), String(Math.round(s.idleS)),
    n(s.avgSpeedKmh), n(s.maxSpeedKmh), String(s.haltCount), String(s.overspeedCount), String(s.longIdleCount),
  ]
})

const sql = [
  '-- Generated by scripts/seed/generate.ts. Do not edit by hand; re-run `npm run seed:generate`.',
  `-- Snapshot ${new Date(SNAPSHOT_MS).toISOString()}: ${VEHICLES.length} vehicles, ${allTrips.length} trips, ${allPoints.length} telemetry points, ${allEvents.length} events.`,
  'begin;',
  'truncate table public.vehicle_events, public.telemetry_points, public.trips, public.vehicles, public.drivers restart identity cascade;',
  insert('drivers', ['id', 'full_name', 'phone', 'license_number'], DRIVERS.map((d) => [q(driverIds.get(d.key)!), q(d.fullName), q(d.phone), q(d.license)])),
  insert(
    'vehicles',
    ['id', 'registration_number', 'label', 'make', 'model', 'vehicle_type', 'powertrain', 'home_depot', 'assigned_driver_id'],
    VEHICLES.map((v) => [
      q(vehicleIds.get(v.key)!), q(v.registration), q(v.label), q(v.make), q(v.model), q(v.type), q(v.powertrain),
      q(v.duty === 'city-south' ? DEPOTS.ecity.name : DEPOTS.peenya.name), q(driverIds.get(v.driver)!),
    ]),
  ),
  insert(
    'trips',
    ['id', 'vehicle_id', 'driver_id', 'status', 'started_at', 'ended_at', 'start_label', 'end_label', 'start_lat', 'start_lng',
      'end_lat', 'end_lng', 'distance_km', 'duration_s', 'moving_s', 'idle_s', 'avg_speed_kmh', 'max_speed_kmh', 'halt_count', 'overspeed_count', 'long_idle_count'],
    tripRows,
  ),
  insert(
    'telemetry_points',
    ['vehicle_id', 'trip_id', 'recorded_at', 'lat', 'lng', 'speed_kmh', 'heading_deg', 'ignition', 'fuel_pct', 'battery_soc', 'odometer_km'],
    allPoints.map((p) => {
      const ev = VEHICLES.find((v) => vehicleIds.get(v.key) === p.vehicleId)!.powertrain === 'ev'
      return [
        q(p.vehicleId), q(p.tripId), ts(p.t), n(p.lat, 5), n(p.lng, 5), n(p.speedKmh), String(p.heading), String(p.ignition),
        ev ? 'null' : n(p.energy), ev ? n(p.energy) : 'null', n(p.odometer),
      ]
    }),
  ),
  insert(
    'vehicle_events',
    ['vehicle_id', 'trip_id', 'event_type', 'severity', 'occurred_at', 'duration_s', 'lat', 'lng', 'value', 'threshold'],
    allEvents.map((e) => [
      q(e.vehicleId), q(e.tripId), q(e.type), q(e.severity), ts(e.t), e.durationS === null ? 'null' : String(e.durationS),
      n(e.lat, 5), n(e.lng, 5), String(e.value), String(e.threshold),
    ]),
  ),
  '-- The *_live views add the time since this to every timestamp, so the snapshot reads as "now".',
  'insert into public.demo_snapshot (taken_at) select max(recorded_at) from public.telemetry_points\n' +
    'on conflict (id) do update set taken_at = excluded.taken_at;',
  'commit;',
  '',
].join('\n\n')

const out = fileURLToPath(new URL('../../supabase/seed.sql', import.meta.url))
writeFileSync(out, sql)
console.log(stats.join('\n'))
console.log(`\n${allTrips.length} trips, ${allPoints.length} points, ${allEvents.length} events -> supabase/seed.sql (${(sql.length / 1e6).toFixed(1)} MB)`)
