import { OVERSPEED_KMH } from '../../domain/thresholds'

/** Blues for normal driving get deeper with speed; anything over the limit is red. */
export const SPEED_BANDS = [
  { max: 20, color: '#8ec5ff', label: '< 20' },
  { max: 50, color: '#2f8cff', label: '20–50' },
  { max: OVERSPEED_KMH, color: '#1d4ed8', label: `50–${OVERSPEED_KMH}` },
  { max: Infinity, color: '#ff3b30', label: `> ${OVERSPEED_KMH}` },
] as const

export const speedBand = (kmh: number) => SPEED_BANDS.findIndex((b) => kmh <= b.max)
