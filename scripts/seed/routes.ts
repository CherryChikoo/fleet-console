// Road-snapped route cache. `npm run seed:routes` fills routes.json from the public OSRM
// demo server (run once, results are committed); the generator only ever reads the cache.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DEPOTS, LINEHAUL, ZONES, type Place } from './fleet'

export interface Route {
  /** metres */
  distance: number
  /** [lng, lat] vertices */
  coords: [number, number][]
  /** free-flow speed in km/h for each segment (coords.length - 1 entries) */
  speeds: number[]
}

const CACHE_PATH = fileURLToPath(new URL('./routes.json', import.meta.url))
const OSRM = 'https://router.project-osrm.org/route/v1/driving'

export const routeKey = (from: Place, to: Place) => `${from.id}>${to.id}`

export function loadRoutes(): Record<string, Route> {
  return existsSync(CACHE_PATH) ? JSON.parse(readFileSync(CACHE_PATH, 'utf8')) : {}
}

/** Every ordered pair of places a vehicle can drive between. */
export function requiredPairs(): [Place, Place][] {
  const groups: Place[][] = [
    [DEPOTS.peenya, ...ZONES.north],
    [DEPOTS.ecity, ...ZONES.south],
    [DEPOTS.peenya, ...LINEHAUL],
  ]
  const pairs: [Place, Place][] = []
  for (const group of groups)
    for (const a of group) for (const b of group) if (a !== b) pairs.push([a, b])
  return pairs
}

async function fetchRoute(from: Place, to: Place): Promise<Route> {
  const url = `${OSRM}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&annotations=speed,distance`
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url)
    if (res.ok) {
      const body = (await res.json()) as {
        routes: { distance: number; geometry: { coordinates: number[][] }; legs: { annotation: { speed: number[] } }[] }[]
      }
      const route = body.routes[0]
      const annotation = route.legs[0].annotation
      return {
        distance: Math.round(route.distance),
        coords: route.geometry.coordinates.map(([lng, lat]: number[]) => [+lng.toFixed(5), +lat.toFixed(5)]),
        speeds: annotation.speed.map((s: number) => Math.round(s * 3.6)),
      }
    }
    if (attempt === 5) throw new Error(`OSRM ${res.status} for ${from.id}>${to.id}`)
    await new Promise((r) => setTimeout(r, 2000 * attempt))
  }
}

async function main() {
  const cache = loadRoutes()
  const missing = requiredPairs().filter(([a, b]) => !cache[routeKey(a, b)])
  console.log(`${missing.length} routes to fetch`)
  for (const [i, [a, b]] of missing.entries()) {
    cache[routeKey(a, b)] = await fetchRoute(a, b)
    if (i % 10 === 9) writeFileSync(CACHE_PATH, JSON.stringify(cache))
    process.stdout.write('.')
    await new Promise((r) => setTimeout(r, 1100)) // stay within the demo server's fair-use rate
  }
  writeFileSync(CACHE_PATH, JSON.stringify(cache))
  console.log(`\nSaved ${Object.keys(cache).length} routes`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main()
}
