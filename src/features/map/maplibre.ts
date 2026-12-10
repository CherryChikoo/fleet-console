// MapLibre 6 resolves its web worker relative to its own module. Bundlers rename and move
// that module, so the worker 404s and the basemap never renders. Point it at the worker
// file explicitly; Vite emits it as a hashed asset in production.
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

maplibregl.setWorkerUrl(workerUrl)

export default maplibregl
