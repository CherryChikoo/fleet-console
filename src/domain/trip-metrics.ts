import { haversineKm } from './geo'
import { HALT_MIN, LONG_IDLE_MIN, MOVING_KMH, OVERSPEED_KMH } from './thresholds'

/** The minimum a metric calculation needs from a telemetry point. */
export interface TrackPoint {
  /** epoch milliseconds */
  t: number
  lat: number
  lng: number
  speedKmh: number
}

export interface Run {
  startIndex: number
  endIndex: number
  startT: number
  endT: number
  durationS: number
}

export interface OverspeedRun extends Run {
  peakIndex: number
  peakKmh: number
}

export interface TripSummary {
  distanceKm: number
  durationS: number
  movingS: number
  idleS: number
  /** Average while moving, which is what a dispatcher compares between trips. */
  avgSpeedKmh: number
  maxSpeedKmh: number
  haltCount: number
  overspeedCount: number
  /** Halts long enough to count as wasted idling (engine on throughout a trip). */
  longIdleCount: number
}

const isStationary = (p: TrackPoint) => p.speedKmh < MOVING_KMH

/**
 * Maximal stretches where consecutive points are all stationary.
 * An interval counts as stationary only when both of its endpoints are, so the
 * acceleration and braking either side of a stop are counted as moving.
 */
export function stationaryRuns(points: TrackPoint[], minDurationS = 0): Run[] {
  const runs: Run[] = []
  let start = -1
  for (let i = 0; i <= points.length; i++) {
    const still = i < points.length && isStationary(points[i])
    if (still && start === -1) start = i
    if (!still && start !== -1) {
      const end = i - 1
      const durationS = (points[end].t - points[start].t) / 1000
      if (end > start && durationS >= minDurationS) {
        runs.push({ startIndex: start, endIndex: end, startT: points[start].t, endT: points[end].t, durationS })
      }
      start = -1
    }
  }
  return runs
}

export const haltRuns = (points: TrackPoint[]) => stationaryRuns(points, HALT_MIN * 60)
export const longIdleRuns = (points: TrackPoint[]) => stationaryRuns(points, LONG_IDLE_MIN * 60)

/** Dips below the limit shorter than this do not end an overspeed event. */
export const OVERSPEED_MERGE_GAP_S = 60
/** Overspeed has to be sustained this long to count; momentary spikes are ignored. */
export const OVERSPEED_MIN_S = 15

/**
 * Sustained stretches above the speed limit, with their peak. A vehicle cruising right at
 * the limit flickers across it, so stretches separated by under a minute count as one event.
 */
export function overspeedRuns(points: TrackPoint[], limitKmh = OVERSPEED_KMH): OverspeedRun[] {
  const runs: OverspeedRun[] = []
  let start = -1
  let end = -1
  const close = () => {
    if ((points[end].t - points[start].t) / 1000 < OVERSPEED_MIN_S) return
    let peakIndex = start
    for (let j = start; j <= end; j++) if (points[j].speedKmh > points[peakIndex].speedKmh) peakIndex = j
    runs.push({
      startIndex: start,
      endIndex: end,
      startT: points[start].t,
      endT: points[end].t,
      durationS: (points[end].t - points[start].t) / 1000,
      peakIndex,
      peakKmh: points[peakIndex].speedKmh,
    })
  }
  for (let i = 0; i < points.length; i++) {
    if (points[i].speedKmh <= limitKmh) continue
    if (start !== -1 && (points[i].t - points[end].t) / 1000 > OVERSPEED_MERGE_GAP_S) {
      close()
      start = -1
    }
    if (start === -1) start = i
    end = i
  }
  if (start !== -1) close()
  return runs
}

export function summarizeTrip(points: TrackPoint[]): TripSummary {
  let distanceKm = 0
  let movingS = 0
  let maxSpeedKmh = 0
  for (let i = 0; i < points.length; i++) {
    maxSpeedKmh = Math.max(maxSpeedKmh, points[i].speedKmh)
    if (i === 0) continue
    const a = points[i - 1]
    const b = points[i]
    distanceKm += haversineKm(a.lat, a.lng, b.lat, b.lng)
    if (!(isStationary(a) && isStationary(b))) movingS += (b.t - a.t) / 1000
  }
  const durationS = points.length > 1 ? (points[points.length - 1].t - points[0].t) / 1000 : 0
  return {
    distanceKm,
    durationS,
    movingS,
    idleS: durationS - movingS,
    avgSpeedKmh: movingS > 0 ? distanceKm / (movingS / 3600) : 0,
    maxSpeedKmh,
    haltCount: haltRuns(points).length,
    overspeedCount: overspeedRuns(points).length,
    longIdleCount: longIdleRuns(points).length,
  }
}
