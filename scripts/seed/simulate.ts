// A small 1 Hz driving simulator. It is deliberately simple physics (accelerate towards a
// target speed, brake for the next stop) but the inputs are realistic: real road geometry
// and free-flow speeds from OSRM, Bengaluru time-of-day congestion, traffic-signal stops,
// occasional jams, and per-driver behaviour.
import { bearingDeg, headingDelta } from '../../src/domain/geo'
import { MOVING_KMH, OVERSPEED_KMH } from '../../src/domain/thresholds'
import type { Route } from './routes'

export interface Sample {
  t: number
  lat: number
  lng: number
  speedKmh: number
  heading: number
}

export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const hashSeed = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)
export const uniform = (rng: Rng, min: number, max: number) => min + rng() * (max - min)
export const randInt = (rng: Rng, min: number, max: number) => Math.floor(uniform(rng, min, max + 1))
export const gaussian = (rng: Rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())

export interface DriveProfile {
  aggression: number
  topSpeedKmh: number
  heavy: boolean
}

const IST_OFFSET_MS = 5.5 * 3600_000
export const istHour = (ms: number) => (((ms + IST_OFFSET_MS) / 3600_000) % 24 + 24) % 24

/** Share of free-flow speed achievable at this time of day. */
function congestion(hour: number, highway: boolean): number {
  const city = hour < 7 ? 0.95 : hour < 10.5 ? 0.55 : hour < 16.5 ? 0.7 : hour < 20.5 ? 0.5 : 0.85
  return highway ? Math.min(1, city + 0.35) : city
}

const HIGHWAY_FREE_FLOW_KMH = 68
/** Below this (smoothed) free-flow speed a road has junctions and signals. */
const URBAN_FREE_FLOW_KMH = 55
const CITY_CAP_KMH = 60
const ROAD_WINDOW_M = 300

interface Stop {
  at: number
  durationS: number
}

/**
 * Free-flow speed averaged over ±300 m of road. OSRM speeds vary segment to segment
 * (ramps, bridges, short links); judging the road over a few hundred metres stops a
 * highway from flickering into "city street" every few seconds.
 */
function smoothedRoadSpeeds(speeds: number[], cumulative: number[]): number[] {
  return speeds.map((_, i) => {
    const mid = (cumulative[i] + cumulative[i + 1]) / 2
    let weighted = 0
    let length = 0
    for (let j = i; j >= 0 && cumulative[j + 1] >= mid - ROAD_WINDOW_M; j--) {
      const len = cumulative[j + 1] - cumulative[j]
      weighted += speeds[j] * len
      length += len
    }
    for (let j = i + 1; j < speeds.length && cumulative[j] <= mid + ROAD_WINDOW_M; j++) {
      const len = cumulative[j + 1] - cumulative[j]
      weighted += speeds[j] * len
      length += len
    }
    return length > 0 ? weighted / length : speeds[i]
  })
}

/** Where traffic signals and jams will stop the vehicle along the route. */
function planStops(road: number[], cumulative: number[], total: number, rng: Rng, hour: number): Stop[] {
  const stops: Stop[] = []
  const peak = hour >= 8 && hour < 11 || hour >= 17 && hour < 21
  let next = -Math.log(1 - rng()) * 900
  for (let seg = 0; seg < road.length; seg++) {
    const segEnd = cumulative[seg + 1]
    if (road[seg] >= URBAN_FREE_FLOW_KMH) {
      // No signals on fast roads: the next one comes after this stretch, not on it.
      if (next < segEnd) next = segEnd + -Math.log(1 - rng()) * 900
      continue
    }
    while (next < segEnd) {
      if (next > 150 && next < total - 150) {
        if (rng() < 0.45) stops.push({ at: next, durationS: uniform(rng, 15, 75) })
        // Roughly one jam every 25 km of city road off-peak, one every 12 km at peak.
        if (rng() < (peak ? 0.075 : 0.035)) stops.push({ at: next + 1, durationS: uniform(rng, 130, 380) })
      }
      next += -Math.log(1 - rng()) * 900
    }
  }
  return stops.sort((a, b) => a.at - b.at)
}

/** Simulate driving a route, one sample per second, starting and ending at rest. */
export function driveRoute(route: Route, startMs: number, profile: DriveProfile, rng: Rng): Sample[] {
  const { coords } = route
  const cumulative = [0]
  for (let i = 1; i < coords.length; i++) {
    const [aLng, aLat] = coords[i - 1]
    const [bLng, bLat] = coords[i]
    const dLat = (bLat - aLat) * 111_320
    const dLng = (bLng - aLng) * 111_320 * Math.cos((aLat * Math.PI) / 180)
    cumulative.push(cumulative[i - 1] + Math.hypot(dLat, dLng))
  }
  const total = cumulative[cumulative.length - 1]
  const road = smoothedRoadSpeeds(route.speeds, cumulative)
  const stops = planStops(road, cumulative, total, rng, istHour(startMs))

  const samples: Sample[] = []
  let s = 0
  let v = 0
  let t = startMs
  let seg = 0
  let stopIndex = 0
  let holdUntil = 0
  let drift = 1 // slowly varying "how the driver feels" multiplier
  const accel = profile.heavy ? 0.6 : 1.0

  const push = () => {
    while (seg < coords.length - 2 && cumulative[seg + 1] < s) seg++
    const [aLng, aLat] = coords[seg]
    const [bLng, bLat] = coords[seg + 1]
    const span = cumulative[seg + 1] - cumulative[seg]
    const f = span > 0 ? Math.min(1, Math.max(0, (s - cumulative[seg]) / span)) : 0
    samples.push({
      t,
      lat: aLat + (bLat - aLat) * f,
      lng: aLng + (bLng - aLng) * f,
      speedKmh: v * 3.6,
      heading: bearingDeg(aLat, aLng, bLat, bLng),
    })
  }

  push()
  while (true) {
    t += 1000
    if (t < holdUntil) {
      v = 0
      push()
      continue
    }
    drift = Math.min(1.08, Math.max(0.85, drift + (1 - drift) * 0.02 + gaussian(rng) * 0.012))
    const free = Math.max(15, road[Math.min(seg, road.length - 1)])
    const highway = free >= HIGHWAY_FREE_FLOW_KMH
    let targetKmh = free * congestion(istHour(t), highway) * profile.aggression * drift
    if (highway) {
      if (profile.heavy) targetKmh *= 0.88
      // Goods vehicles in India carry an 80 km/h speed governor. Most drivers sit just under
      // it; a mildly aggressive one occasionally pushes past; a reckless one has bypassed it.
      const governor = profile.aggression > 1.08 ? profile.topSpeedKmh : profile.aggression > 1.04 ? 84 : 78
      targetKmh = Math.min(targetKmh, profile.topSpeedKmh, governor)
    } else {
      targetKmh = Math.min(targetKmh, CITY_CAP_KMH)
    }
    const nextStopAt = stopIndex < stops.length ? stops[stopIndex].at : total
    const toStop = nextStopAt - s
    const brakeLimit = Math.sqrt(2 * 1.8 * Math.max(0, toStop - 2))
    const target = Math.min(targetKmh / 3.6, brakeLimit)
    v = v < target ? Math.min(target, v + accel) : Math.max(target, v - 3)

    if (toStop <= 3 || v < 0.3 && toStop < 25) {
      s = nextStopAt
      v = 0
      if (stopIndex >= stops.length) {
        push()
        break
      }
      holdUntil = t + stops[stopIndex].durationS * 1000
      stopIndex++
      push()
      continue
    }
    s = Math.min(total, s + v)
    push()
  }
  return samples
}

/** Stand still for a while with the engine on (warm-up, waiting at a gate, idling at a drop). */
export function idleAt(at: Sample, fromMs: number, seconds: number): Sample[] {
  const out: Sample[] = []
  for (let i = 0; i < Math.round(seconds); i++) out.push({ ...at, t: fromMs + i * 1000, speedKmh: 0 })
  return out
}

/**
 * Which 1 Hz samples a telematics unit would actually report: a 30 s timer, plus extra
 * reports when heading changes, when the vehicle starts or stops, and around overspeed.
 * This is how real trackers keep routes accurate without sending every second.
 */
export function reportedSamples(samples: Sample[]): Sample[] {
  if (samples.length === 0) return []
  const keep = new Set<number>([0, samples.length - 1])
  let reference = 0
  let peak = -1
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1]
    const cur = samples[i]
    if (prev.speedKmh < MOVING_KMH !== cur.speedKmh < MOVING_KMH) keep.add(i - 1).add(i)
    if (prev.speedKmh > OVERSPEED_KMH !== cur.speedKmh > OVERSPEED_KMH) keep.add(i - 1).add(i)
    if (cur.speedKmh > OVERSPEED_KMH) {
      if (peak === -1 || cur.speedKmh > samples[peak].speedKmh) peak = i
    } else if (peak !== -1) {
      keep.add(peak)
      peak = -1
    }
    const sinceRef = cur.t - samples[reference].t
    if (
      cur.speedKmh >= MOVING_KMH &&
      sinceRef >= 10_000 &&
      headingDelta(cur.heading, samples[reference].heading) >= 35
    ) keep.add(i)
    if ((cur.t - samples[0].t) % 30_000 === 0) keep.add(i)
    if (keep.has(i)) reference = i
  }
  if (peak !== -1) keep.add(peak)
  return [...keep].sort((a, b) => a - b).map((i) => samples[i])
}
