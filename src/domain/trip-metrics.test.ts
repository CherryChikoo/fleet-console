import { describe, expect, it } from 'vitest'
import { haversineKm } from './geo'
import { haltRuns, overspeedRuns, summarizeTrip, type TrackPoint } from './trip-metrics'

/** A straight track heading north; each step is [seconds since start, speed km/h, metres moved]. */
function track(steps: [number, number, number][]): TrackPoint[] {
  let lat = 13
  return steps.map(([s, speedKmh, metres]) => {
    lat += metres / 111_195
    return { t: s * 1000, lat, lng: 77.5, speedKmh }
  })
}

describe('haversineKm', () => {
  it('matches a known distance (MG Road to Peenya Depot, ~11 km)', () => {
    expect(haversineKm(12.9756, 77.6066, 13.0291, 77.5196)).toBeCloseTo(11.1, 0)
  })
})

describe('summarizeTrip', () => {
  const pts = track([
    [0, 0, 0],
    [30, 36, 150], // pulling away
    [60, 36, 300],
    [90, 0, 150], // stopped at a signal
    [240, 0, 0], // 2.5 min stationary → a halt
    [270, 36, 150],
    [300, 36, 300],
  ])
  const s = summarizeTrip(pts)

  it('sums distance between reported points', () => {
    expect(s.distanceKm).toBeCloseTo(1.05, 2)
  })
  it('splits time into moving and stationary', () => {
    expect(s.durationS).toBe(300)
    expect(s.idleS).toBe(150)
    expect(s.movingS).toBe(150)
  })
  it('averages speed over moving time only', () => {
    expect(s.avgSpeedKmh).toBeCloseTo(25.2, 1)
  })
  it('counts stops of two minutes or more as halts', () => {
    expect(s.haltCount).toBe(1)
    expect(haltRuns(pts)[0].durationS).toBe(150)
  })
  it('handles an empty or single-point trip', () => {
    expect(summarizeTrip([]).distanceKm).toBe(0)
    expect(summarizeTrip(pts.slice(0, 1)).durationS).toBe(0)
  })
})

describe('overspeedRuns', () => {
  it('ignores momentary spikes', () => {
    expect(overspeedRuns(track([[0, 70, 0], [5, 85, 100], [10, 70, 100]]))).toHaveLength(0)
  })
  it('reports the peak of a sustained run', () => {
    const runs = overspeedRuns(track([[0, 70, 0], [10, 84, 200], [30, 93, 500], [50, 82, 500], [60, 70, 200]]))
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({ peakKmh: 93, durationS: 40 })
  })
  it('merges dips under a minute into one event, splits longer ones', () => {
    const merged = track([[0, 85, 0], [20, 85, 400], [40, 75, 400], [60, 85, 400], [80, 85, 400]])
    expect(overspeedRuns(merged)).toHaveLength(1)
    const split = track([[0, 85, 0], [20, 85, 400], [60, 75, 800], [120, 85, 1200], [140, 85, 400]])
    expect(overspeedRuns(split)).toHaveLength(2)
  })
})
