import clsx from 'clsx'
import type { FeatureCollection, LineString } from 'geojson'
import { Flag, LocateFixed, Minus, Navigation2, Plus } from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react'
import MapGL, { Layer, Marker, Source, type MapRef } from 'react-map-gl/maplibre'
import type { FleetVehicle } from '../../domain/fleet'
import { OVERSPEED_KMH } from '../../domain/thresholds'
import { haltRuns, type TrackPoint } from '../../domain/trip-metrics'
import { SEVERITY_META, STATUS_META } from '../../components/meta'
import { formatClock, formatDuration } from '../../lib/format'
import type { TelemetryPoint, TrailPoint, Trip, VehicleEvent } from '../../types/database'
import maplibregl from './maplibre'
import { SPEED_BANDS, speedBand } from './speedBands'
import { MAP_STYLES } from './styles'

const BENGALURU = { longitude: 77.6, latitude: 12.97, zoom: 10.3 }

/** How much of the map each edge's floating UI covers, in px. */
export interface MapInsets {
  top: number
  right: number
  bottom: number
  left: number
}

interface TripData {
  trip: Trip | null
  points: TelemetryPoint[]
  events: VehicleEvent[]
}

interface Props {
  vehicles: FleetVehicle[]
  selected: FleetVehicle | null
  hoveredVehicleId: string | null
  onSelectVehicle: (id: string | null) => void
  onHoverVehicle: (id: string | null) => void
  trail: TrailPoint[] | null
  hoveredTripId: string | null
  trip: TripData | null
  cursorIndex: number | null
  focusPoint: { lat: number; lng: number; key: number } | null
  insets: MapInsets
  phone: boolean
  /** A trip is open but its route hasn't arrived yet: hold the camera still. */
  tripPending: boolean
}

type Bounds = [[number, number], [number, number]]

function boundsOf(coords: [number, number][]): Bounds | null {
  if (!coords.length) return null
  let [minLng, minLat] = coords[0]
  let [maxLng, maxLat] = coords[0]
  for (const [lng, lat] of coords) {
    minLng = Math.min(minLng, lng)
    maxLng = Math.max(maxLng, lng)
    minLat = Math.min(minLat, lat)
    maxLat = Math.max(maxLat, lat)
  }
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ]
}

export function FleetMap(props: Props) {
  const { vehicles, selected, trail, trip, cursorIndex } = props
  const mapRef = useRef<MapRef>(null)
  const [loaded, setLoaded] = useState(false)
  const [tileError, setTileError] = useState(false)
  // If the map hasn't finished loading after a few seconds (tile server blocked, WebGL off,
  // flaky network), say so plainly instead of leaving an empty area.
  const [stalled, setStalled] = useState(false)

  useEffect(() => {
    if (loaded) return
    const id = setTimeout(() => setStalled(true), 8000)
    return () => clearTimeout(id)
  }, [loaded])

  const located = useMemo(() => vehicles.filter((v) => v.lat !== null && v.lng !== null), [vehicles])

  // Keep what we frame clear of the floating panels. Every camera move goes through
  // fitBounds with this padding (passing padding to flyTo would persist it on the map,
  // and later fitBounds calls would add theirs on top).
  const padding = () => {
    const { top, right, bottom, left } = props.insets
    const margin = props.phone ? 32 : 56
    return { top: top + margin, right: right + margin + (props.phone ? 36 : 0), bottom: bottom + margin, left: left + margin }
  }

  const fit = (bounds: Bounds | null, maxZoom = 15) => {
    if (!bounds || !mapRef.current) return
    mapRef.current.fitBounds(bounds, { padding: padding(), maxZoom, duration: 800 })
  }
  const fitPoint = (lng: number, lat: number, zoom: number) => fit([[lng, lat], [lng, lat]], zoom)
  const fleetBounds = () => boundsOf(located.map((v) => [v.lng!, v.lat!]))

  // Camera: frame the whole fleet, the selected vehicle's movement, or the selected trip.
  // It re-frames only when *what* is being looked at changes, never on a data refresh,
  // so polling doesn't yank the map away from wherever the operator has panned.
  const frame = useEffectEvent(() => {
    if (!loaded) return
    if (trip?.points.length) fit(boundsOf(trip.points.map((p) => [p.lng, p.lat])))
    else if (props.tripPending) return // wait for the route, then frame it in one move
    else if (selected?.lng != null) fitPoint(selected.lng, selected.lat!, 13)
    else if (!selected) fit(fleetBounds(), 12)
  })
  const cameraKey = `${loaded}|${selected?.id ?? ''}|${trip?.trip?.id ?? ''}|${props.tripPending}|${located.length > 0}`
  // On phones the detail sheet slides up first; moving the camera at the same time makes both
  // compete for the same frames, so the map follows once the sheet has settled.
  useEffect(() => {
    if (!props.phone) return frame()
    const id = setTimeout(frame, 380)
    return () => clearTimeout(id)
  }, [cameraKey, props.phone])

  const focus = useEffectEvent(() => {
    if (props.focusPoint) fitPoint(props.focusPoint.lng, props.focusPoint.lat, 15)
  })
  useEffect(() => focus(), [props.focusPoint?.key])

  // Movement history: one line per trip in the last 24 h.
  const trailGeo = useMemo<FeatureCollection<LineString, { tripId: string }> | null>(() => {
    if (!trail?.length) return null
    const byTrip = new Map<string, [number, number][]>()
    for (const p of trail) {
      const line = byTrip.get(p.trip_id) ?? []
      line.push([p.lng, p.lat])
      byTrip.set(p.trip_id, line)
    }
    return {
      type: 'FeatureCollection',
      features: [...byTrip].map(([tripId, coordinates]) => ({ type: 'Feature', properties: { tripId }, geometry: { type: 'LineString', coordinates } })),
    }
  }, [trail])

  // Trip route split into runs of the same speed band, so speeding stands out in red.
  const tripGeo = useMemo<FeatureCollection<LineString, { band: number }> | null>(() => {
    const pts = trip?.points
    if (!pts || pts.length < 2) return null
    const features: FeatureCollection<LineString, { band: number }>['features'] = []
    let band = speedBand(Math.max(pts[0].speed_kmh, pts[1].speed_kmh))
    let coords: [number, number][] = [[pts[0].lng, pts[0].lat]]
    for (let i = 1; i < pts.length; i++) {
      const b = speedBand(Math.max(pts[i - 1].speed_kmh, pts[i].speed_kmh))
      if (b !== band) {
        features.push({ type: 'Feature', properties: { band }, geometry: { type: 'LineString', coordinates: coords } })
        coords = [[pts[i - 1].lng, pts[i - 1].lat]]
        band = b
      }
      coords.push([pts[i].lng, pts[i].lat])
    }
    features.push({ type: 'Feature', properties: { band }, geometry: { type: 'LineString', coordinates: coords } })
    return { type: 'FeatureCollection', features }
  }, [trip])

  const halts = useMemo(() => {
    if (!trip) return []
    const track: TrackPoint[] = trip.points.map((p) => ({ t: Date.parse(p.recorded_at), lat: p.lat, lng: p.lng, speedKmh: p.speed_kmh }))
    return haltRuns(track).map((r) => ({ ...trip.points[r.startIndex], durationS: r.durationS }))
  }, [trip])

  const cursor = trip && cursorIndex !== null ? trip.points[cursorIndex] : null
  const first = trip?.points[0]
  const last = trip?.points[trip.points.length - 1]
  const tripDone = trip?.trip?.status === 'completed'
  // One basemap for both themes: dark mode is a colour filter on the map canvas (see index.css),
  // so the map changes in the same frame as the panels with no style reload. Paint colours here
  // are the light-theme ones; the filter maps them to their dark equivalents.
  const casing = '#ffffff'
  const accent = '#3b47f0'

  return (
    <div className="absolute inset-0">
      <MapGL
        ref={mapRef}
        mapLib={maplibregl}
        initialViewState={BENGALURU}
        // The fleet is city-based: stopping at region level avoids fetching country-wide tiles
        // over a mobile connection. Phones render at most 2x density (vs 3x): ~44% fewer pixels
        // per frame, still sharp, and much cheaper with the dark-mode filter on top.
        minZoom={6}
        pixelRatio={props.phone ? Math.min(window.devicePixelRatio, 2) : undefined}
        mapStyle={MAP_STYLES.light}
        onLoad={(e) => {
          setLoaded(true)
          // Development only: lets automated checks read the camera.
          if (import.meta.env.DEV) Object.assign(window, { __fleetMap: e.target })
        }}
        onError={() => {
          setTileError(true)
          if (!loaded) setStalled(true)
        }}
        onClick={() => props.selected && !props.trip && props.onSelectVehicle(null)}
        attributionControl={{ compact: true }}
        dragRotate={false}
        touchPitch={false}
        style={{ width: '100%', height: '100%' }}
      >
        {trailGeo && (
          <Source id="trail" type="geojson" data={trailGeo}>
            <Layer id="trail-casing" type="line" layout={{ 'line-join': 'round', 'line-cap': 'round' }} paint={{ 'line-color': casing, 'line-width': 7, 'line-opacity': 0.9 }} />
            <Layer
              id="trail-line"
              type="line"
              layout={{ 'line-join': 'round', 'line-cap': 'round' }}
              paint={{
                'line-color': ['case', ['==', ['get', 'tripId'], props.hoveredTripId ?? ''], accent, '#636366'],
                'line-width': ['case', ['==', ['get', 'tripId'], props.hoveredTripId ?? ''], 5, 3.5],
                'line-opacity': props.hoveredTripId ? ['case', ['==', ['get', 'tripId'], props.hoveredTripId], 1, 0.3] : 0.8,
              }}
            />
          </Source>
        )}

        {tripGeo && (
          <Source id="trip" type="geojson" data={tripGeo}>
            <Layer id="trip-casing" type="line" layout={{ 'line-join': 'round', 'line-cap': 'round' }} paint={{ 'line-color': casing, 'line-width': 9 }} />
            <Layer
              id="trip-line"
              type="line"
              layout={{ 'line-join': 'round', 'line-cap': 'round' }}
              paint={{ 'line-color': ['match', ['get', 'band'], ...SPEED_BANDS.flatMap((b, i) => [i, b.color]), '#8e8e93'] as never, 'line-width': 5 }}
            />
          </Source>
        )}

        {/* Trip annotations: where it stopped and where it sped. */}
        {halts.map((h) => (
          <MapPin key={`halt-${h.id}`} lng={h.lng} lat={h.lat} tip={`Halted ${formatDuration(h.durationS)} · ${formatClock(h.recorded_at)}`}>
            <span className={clsx('flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-bold shadow-md ring-2 ring-white dark:ring-[#1c1c1e]', h.durationS >= 600 ? 'bg-warning text-white' : 'bg-idle text-black')}>
              {Math.round(h.durationS / 60)}′
            </span>
          </MapPin>
        ))}
        {trip?.events
          .filter((e) => e.event_type === 'overspeed' && e.lat !== null)
          .map((e) => (
            <MapPin key={e.id} lng={e.lng!} lat={e.lat!} tip={`${Math.round(e.value ?? 0)} km/h at ${formatClock(e.occurred_at)} · limit ${OVERSPEED_KMH}`}>
              <span className="flex h-6 items-center rounded-full bg-critical px-2 text-[11px] font-bold text-white shadow-md ring-2 ring-white tabular dark:ring-[#1c1c1e]">{Math.round(e.value ?? 0)}</span>
            </MapPin>
          ))}
        {first && (
          <MapPin lng={first.lng} lat={first.lat} tip={`Start · ${formatClock(first.recorded_at)} · ${trip?.trip?.start_label ?? ''}`}>
            <span className="flex size-7 items-center justify-center rounded-full bg-moving text-[11px] font-bold text-white shadow-lg ring-[3px] ring-white dark:ring-[#1c1c1e]">A</span>
          </MapPin>
        )}
        {last && tripDone && (
          <MapPin lng={last.lng} lat={last.lat} tip={`End · ${formatClock(last.recorded_at)} · ${trip?.trip?.end_label ?? ''}`}>
            <span className="flex size-7 items-center justify-center rounded-full bg-label text-canvas shadow-lg ring-[3px] ring-white dark:ring-[#1c1c1e]">
              <Flag className="size-3.5" />
            </span>
          </MapPin>
        )}
        {cursor && (
          <Marker longitude={cursor.lng} latitude={cursor.lat} anchor="center" style={{ zIndex: 5 }}>
            <span className="block size-5 rounded-full bg-accent shadow-lg ring-4 ring-white dark:ring-[#1c1c1e]" />
          </Marker>
        )}
        {/* Where a timeline event put us: a brief pulse so the eye finds it. */}
        {props.focusPoint && (
          <Marker key={props.focusPoint.key} longitude={props.focusPoint.lng} latitude={props.focusPoint.lat} anchor="center" style={{ zIndex: 6, pointerEvents: 'none' }}>
            <span className="block size-14 rounded-full border-[3px] border-accent bg-accent/15 animate-focus-ping" />
          </Marker>
        )}

        {located.map((v) => {
          const isSelected = v.id === selected?.id
          if (props.trip && !isSelected) return null
          return (
            <VehicleMarker
              key={v.id}
              vehicle={v}
              selected={isSelected}
              dimmed={Boolean(selected) && !isSelected}
              hovered={v.id === props.hoveredVehicleId}
              onSelect={() => props.onSelectVehicle(v.id)}
              onHover={(h) => props.onHoverVehicle(h ? v.id : null)}
            />
          )
        })}
      </MapGL>

      {/* Map controls: top-right on phones, bottom-right (clear of the detail panel) elsewhere. */}
      <div
        className="absolute z-[5] flex flex-col gap-2 transition-[right] duration-500 ease-apple"
        style={props.phone ? { top: 12, right: 12 } : { bottom: 16, right: props.insets.right + 16 }}
      >
        <div className="glass flex flex-col overflow-hidden rounded-full">
          <ControlButton label="Zoom in" onClick={() => mapRef.current?.zoomIn()}>
            <Plus className="size-[18px]" />
          </ControlButton>
          <span className="mx-2.5 h-px bg-hairline" />
          <ControlButton label="Zoom out" onClick={() => mapRef.current?.zoomOut()}>
            <Minus className="size-[18px]" />
          </ControlButton>
        </div>
        <div className="glass overflow-hidden rounded-full">
          <ControlButton label="Show whole fleet" onClick={() => fit(fleetBounds(), 12)}>
            <LocateFixed className="size-[18px]" />
          </ControlButton>
        </div>
      </div>

      {!props.phone && trip && <SpeedLegend left={props.insets.left + 16} compact={window.innerWidth - props.insets.left - props.insets.right < 680} />}
      {!props.phone && trail && !trip && selected && (
        <div
          className="glass pointer-events-none absolute bottom-4 z-[5] flex items-center gap-2 rounded-full px-4 py-2 text-[12px] font-medium transition-[left] duration-500 ease-apple"
          style={{ left: props.insets.left + 16 }}
        >
          <span className="h-1 w-6 rounded-full bg-label-2" /> Movement in the last 24 h
          <span className="text-label-3">· hover a trip to highlight it</span>
        </div>
      )}
      {/* Loading veil over the basemap only, then a clear message if it never arrives. */}
      <div
        aria-hidden={loaded}
        className={clsx(
          'absolute inset-0 z-[1] flex items-center justify-center bg-canvas transition-opacity duration-300 ease-out',
          loaded ? 'pointer-events-none opacity-0' : 'opacity-100',
        )}
      />
      {!loaded && stalled && (
        <div className="pointer-events-none absolute inset-0 z-[7] flex items-center justify-center">
          <div className="glass pointer-events-auto mx-4 max-w-sm rounded-2xl p-5 text-center" role="alert">
            <p className="text-[15px] font-semibold">The map couldn’t load</p>
            <p className="mt-1 text-[13px] text-label-2">
              Vehicle data is still current in the list. Check your connection, or allow <span className="font-medium">tiles.openfreemap.org</span> if an ad or content blocker is on.
            </p>
            <button onClick={() => window.location.reload()} className="btn-accent mt-4 inline-flex h-9 items-center rounded-xl px-4 text-[13px] font-semibold">
              Retry
            </button>
          </div>
        </div>
      )}
      {loaded && tileError && (
        <p className="glass absolute left-1/2 top-3 z-[5] -translate-x-1/2 rounded-full px-4 py-2 text-[12px] font-medium text-warning-ink">
          Some map tiles didn’t load. Vehicle data is still current.
        </p>
      )}
    </div>
  )
}

function ControlButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="flex size-10 items-center justify-center text-label transition hover:bg-fill-2 active:bg-fill">
      {children}
    </button>
  )
}

function MapPin({ lng, lat, tip, children }: { lng: number; lat: number; tip: string; children: ReactNode }) {
  return (
    <Marker longitude={lng} latitude={lat} anchor="center">
      <span className="group relative block cursor-default" aria-label={tip}>
        {children}
        <span className="glass pointer-events-none absolute bottom-full left-1/2 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium text-label group-hover:block">
          {tip}
        </span>
      </span>
    </Marker>
  )
}

interface MarkerProps {
  vehicle: FleetVehicle
  selected: boolean
  dimmed: boolean
  hovered: boolean
  onSelect: () => void
  onHover: (hovering: boolean) => void
}

function VehicleMarker({ vehicle: v, selected, dimmed, hovered, onSelect, onHover }: MarkerProps) {
  const meta = STATUS_META[v.status]
  const issue = v.issues[0]
  return (
    <Marker
      longitude={v.lng!}
      latitude={v.lat!}
      anchor="center"
      style={{ zIndex: selected ? 4 : hovered ? 3 : issue ? 2 : 1 }}
      onClick={(e) => {
        e.originalEvent.stopPropagation()
        onSelect()
      }}
    >
      <button
        className={clsx('relative flex animate-pop-in cursor-pointer items-center justify-center transition-opacity duration-300', dimmed && !hovered && 'opacity-40')}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        aria-label={`${v.label}, ${meta.label}`}
      >
        {selected && (
          <>
            <span className="absolute size-14 rounded-full bg-accent/30 animate-pulse-ring" />
            <span className="absolute size-[52px] rounded-full border-2 border-accent bg-accent/10" />
          </>
        )}
        <span
          className={clsx(
            'relative flex items-center justify-center rounded-full shadow-[0_4px_12px_rgb(0_0_0/0.3)] ring-white transition-[width,height] duration-300 ease-apple dark:ring-[#1c1c1e]',
            selected ? 'size-10 ring-[3px]' : hovered ? 'size-7 ring-[2.5px]' : 'size-6 ring-[2.5px]',
            v.status === 'offline' ? 'bg-[#aeaeb2] dark:bg-[#48484a]' : meta.dot,
          )}
        >
          {v.status === 'moving' ? (
            <Navigation2 className={clsx('fill-white text-white', selected ? 'size-4' : 'size-3')} style={{ transform: `rotate(${v.heading_deg ?? 0}deg)` }} />
          ) : (
            <span className={clsx('rounded-full bg-white', selected ? 'size-2.5' : 'size-2')} />
          )}
        </span>
        {issue && <span className={clsx('absolute -right-1 -top-1 size-3 rounded-full ring-2 ring-white dark:ring-[#1c1c1e]', SEVERITY_META[issue.severity].dot)} />}
        {(selected || hovered) && (
          <span
            className={clsx(
              'absolute bottom-full animate-pop-in whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-semibold shadow-lg',
              selected ? 'mb-4 bg-accent text-white' : 'glass mb-2 text-label',
            )}
          >
            {v.label}
          </span>
        )}
      </button>
    </Marker>
  )
}

function SpeedLegend({ left, compact }: { left: number; compact: boolean }) {
  return (
    <div
      className="glass pointer-events-none absolute bottom-4 z-[5] flex items-center gap-3.5 rounded-full px-4 py-2 text-[12px] font-medium text-label-2 transition-[left] duration-500 ease-apple"
      style={{ left }}
    >
      <span className="text-label">Speed (km/h)</span>
      {SPEED_BANDS.map((b) => (
        <span key={b.label} className="flex items-center gap-1.5">
          <span className="h-1.5 w-5 rounded-full" style={{ background: b.color }} />
          {b.label}
        </span>
      ))}
      {!compact && (
        <>
          <span className="h-4 w-px bg-hairline" />
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-idle" /> Halt (min)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-critical" /> Overspeed peak
          </span>
        </>
      )}
    </div>
  )
}
