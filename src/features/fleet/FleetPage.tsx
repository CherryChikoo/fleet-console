import clsx from 'clsx'
import { PanelLeftOpen, PanelRightOpen, X } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { attentionQueue, toFleetVehicle, type FleetVehicle, type VehicleStatus } from '../../domain/fleet'
import { BrandMark } from '../../components/BrandMark'
import { STATUS_META } from '../../components/meta'
import { IconButton, SheetHandle } from '../../components/ui'
import { VehicleAvatar } from '../../components/VehicleAvatar'
import { useFleetOverview, useTripDetail, useVehicleTrail } from '../../hooks/useFleetData'
import { PANEL_GAP, PANEL_WIDTH, useLayoutMode } from '../../hooks/useLayoutMode'
import { useNow } from '../../hooks/useNow'
import type { MapInsets } from '../map/FleetMap'
import { useBottomSheet } from '../../hooks/useBottomSheet'
import { TripPanel } from '../trip/TripPanel'
import { VehiclePanel } from '../vehicle/VehiclePanel'
import { statusHeadline } from './describe'
import { FleetPanel } from './FleetPanel'

export type StatusFilter = VehicleStatus | 'all'

// The map engine is the heaviest download; it loads in its own chunk so the fleet list and
// data appear without waiting for it (main.tsx starts fetching it at page load).
const FleetMap = lazy(() => import('../map/FleetMap').then((m) => ({ default: m.FleetMap })))

const subscribeResize = (cb: () => void) => {
  window.addEventListener('resize', cb)
  return () => window.removeEventListener('resize', cb)
}
const useViewportHeight = () => useSyncExternalStore(subscribeResize, () => window.innerHeight)

export function FleetPage() {
  const params = useParams()
  const vehicleId = params.vehicleId
  const tripId = params.tripSegment === 'trips' ? params.tripId : undefined
  const navigate = useNavigate()
  const mode = useLayoutMode()
  const phone = mode === 'phone'

  const overview = useFleetOverview()
  const now = useNow()
  const vehicles = useMemo(() => (overview.data ?? []).map((v) => toFleetVehicle(v, now)), [overview.data, now])
  const selected = vehicles.find((v) => v.id === vehicleId)

  const trail = useVehicleTrail(vehicleId)
  const tripDetail = useTripDetail(tripId)

  const [filter, setFilter] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const [hoveredVehicleId, setHoveredVehicleId] = useState<string | null>(null)
  const [hoveredTripId, setHoveredTripId] = useState<string | null>(null)
  // The speed-profile cursor belongs to one trip; switching trips implicitly clears it.
  const [cursor, setCursor] = useState<{ tripId: string; index: number } | null>(null)
  const cursorIndex = cursor && cursor.tripId === tripId ? cursor.index : null
  const setCursorIndex = useCallback((index: number | null) => setCursor(index === null || !tripId ? null : { tripId, index }), [tripId])
  const [focusPoint, setFocusPoint] = useState<{ lat: number; lng: number; key: number } | null>(null)

  // Panel visibility. "auto" lets the layout decide: on narrower screens the fleet list
  // steps aside while a vehicle is open so the map keeps most of the space.
  const [leftPref, setLeftPref] = useState<'auto' | 'open' | 'closed'>('auto')
  // Minimising belongs to the vehicle it was done on; opening another vehicle shows it in full.
  const [minimizedFor, setMinimizedFor] = useState<string | null>(null)
  // Phones: draggable bottom sheets. The fleet sheet rests at its summary (peek) or open; vehicle
  // details rest at half height (map stays visible) or full screen.
  const vh = useViewportHeight()
  const [fleetSheetIndex, setFleetSheetIndex] = useState(0)
  const [peekHeight, setPeekHeight] = useState(320)
  const fleetSnaps = useMemo(() => [peekHeight, Math.round(vh * 0.82)], [peekHeight, vh])
  const detailSnaps = useMemo(() => [Math.round(vh * 0.56), Math.round(vh * 0.9)], [vh])
  const [phoneFullFor, setPhoneFullFor] = useState<string | null>(null)
  const phoneDetailFull = phoneFullFor === vehicleId

  const selectVehicle = useCallback((id: string | null) => navigate(id ? `/fleet/${id}` : '/fleet'), [navigate])
  const openTrip = useCallback((id: string) => vehicleId && navigate(`/fleet/${vehicleId}/trips/${id}`), [navigate, vehicleId])

  // Esc steps back up one level: trip → vehicle → fleet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement)?.closest('input, textarea, [role="menu"]')) return
      if (tripId) navigate(`/fleet/${vehicleId}`)
      else if (vehicleId) navigate('/fleet')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, tripId, vehicleId])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return vehicles.filter(
      (v) =>
        (filter === 'all' || v.status === filter) &&
        (!q || [v.label, v.registration_number, v.driver_name ?? ''].some((s) => s.toLowerCase().includes(q))),
    )
  }, [vehicles, filter, query])

  const unknownVehicle = Boolean(vehicleId && overview.isSuccess && !selected)
  const detailOpen = Boolean(selected || unknownVehicle)
  const detailMinimized = detailOpen && minimizedFor === vehicleId
  const rightVisible = detailOpen && !detailMinimized
  const leftVisible = !phone && (leftPref === 'open' || (leftPref === 'auto' && (mode === 'desktop' || !rightVisible)))

  // What the floating UI covers, so the map frames vehicles and routes in the clear area.
  const insets: MapInsets = phone
    ? { top: 0, left: 0, right: 0, bottom: detailOpen ? detailSnaps[phoneDetailFull ? 1 : 0] : fleetSnaps[fleetSheetIndex] }
    : {
        top: !leftVisible || detailMinimized ? 64 : 0,
        left: leftVisible ? PANEL_WIDTH.left[mode] + PANEL_GAP : 0,
        right: rightVisible ? PANEL_WIDTH.right[mode] + PANEL_GAP : 0,
        bottom: 0,
      }

  const attentionCount = useMemo(() => attentionQueue(vehicles).length, [vehicles])

  return (
    <div className="relative h-dvh overflow-hidden bg-canvas">
      {/* The map is the canvas; everything else floats above it. */}
      <Suspense fallback={<div className="absolute inset-0 bg-canvas" />}>
      <FleetMap
        vehicles={visible}
        selected={selected ?? null}
        hoveredVehicleId={hoveredVehicleId}
        onSelectVehicle={selectVehicle}
        onHoverVehicle={setHoveredVehicleId}
        trail={vehicleId && !tripId ? (trail.data ?? null) : null}
        hoveredTripId={hoveredTripId}
        trip={tripId && tripDetail.data && tripDetail.data.trip?.vehicle_id === vehicleId ? tripDetail.data : null}
        cursorIndex={cursorIndex}
        focusPoint={focusPoint}
        insets={insets}
        phone={phone}
        tripPending={Boolean(tripId) && !(tripDetail.data && tripDetail.data.trip?.vehicle_id === vehicleId)}
      />
      </Suspense>

      {/* Fleet list: a floating column, or a bottom sheet on phones. */}
      {(leftVisible || (phone && !detailOpen)) && (
        <FleetPanel
          className={clsx(
            'absolute z-10',
            phone ? 'inset-x-2 bottom-0 rounded-t-[26px]' : 'animate-sheet-in left-3 top-3 bottom-3 rounded-[24px]',
          )}
          style={phone ? undefined : { width: PANEL_WIDTH.left[mode] }}
          overview={overview}
          vehicles={vehicles}
          visible={visible}
          now={now}
          filter={filter}
          onFilterChange={setFilter}
          query={query}
          onQueryChange={setQuery}
          selectedId={vehicleId ?? null}
          onSelect={selectVehicle}
          onHover={setHoveredVehicleId}
          onCollapse={phone ? undefined : () => setLeftPref('closed')}
          sheet={phone ? { index: fleetSheetIndex, snaps: fleetSnaps, onIndexChange: setFleetSheetIndex, onPeekMeasured: setPeekHeight } : undefined}
        />
      )}

      {/* Collapsed fleet list: a compact rail that keeps the alert count in view. */}
      {!phone && !leftVisible && (
        <button
          onClick={() => setLeftPref('open')}
          className="glass absolute left-3 top-3 z-10 flex animate-pop-in items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3.5 transition active:scale-[0.98]"
          aria-label="Show fleet list"
          title="Show fleet list"
        >
          <BrandMark size={30} />
          <span className="text-[14px] font-semibold">Fleet</span>
          <span className="text-[13px] text-label-2 tabular">{vehicles.length}</span>
          {attentionCount > 0 && <span className="rounded-full bg-critical px-2 py-px text-[11px] font-bold text-white tabular">{attentionCount} alerts</span>}
          <PanelLeftOpen className="size-4 text-label-2" />
        </button>
      )}

      {/* Minimised vehicle details on wide screens. */}
      {!phone && detailMinimized && selected && (
        <MinimizedDetail vehicle={selected} now={now} onExpand={() => setMinimizedFor(null)} onClose={() => selectVehicle(null)} />
      )}

      {detailOpen && !(detailMinimized && !phone) && (
        <DetailShell
          key={vehicleId}
          phone={phone}
          snaps={detailSnaps}
          index={phoneDetailFull ? 1 : 0}
          onIndexChange={(i) => setPhoneFullFor(i === 1 ? (vehicleId ?? null) : null)}
          onDismiss={() => selectVehicle(null)}
          width={phone ? undefined : PANEL_WIDTH.right[mode]}
          label={tripId ? 'Trip details' : 'Vehicle details'}
        >
          {phone && (
            <SheetHandle
              expanded={phoneDetailFull}
              onToggle={() => setPhoneFullFor(phoneDetailFull ? null : (vehicleId ?? null))}
              label={phoneDetailFull ? 'Shrink details to see the map' : 'Expand details to full screen'}
            />
          )}
          {unknownVehicle ? (
            <div className="p-8 text-center text-[15px] text-label-2">
              This vehicle isn’t in the fleet.{' '}
              <button className="font-semibold text-accent" onClick={() => selectVehicle(null)}>
                Show all vehicles
              </button>
            </div>
          ) : tripId ? (
            <div key={tripId} className="flex min-h-0 flex-1 animate-content-in flex-col">
            <TripPanel
              vehicle={selected!}
              query={tripDetail}
              now={now}
              cursorIndex={cursorIndex}
              onCursorChange={setCursorIndex}
              onFocusPoint={(lat, lng) => setFocusPoint({ lat, lng, key: Date.now() })}
              onBack={() => navigate(`/fleet/${vehicleId}`)}
              onMinimize={() => setMinimizedFor(vehicleId ?? null)}
            />
            </div>
          ) : (
            <div key="vehicle" className="flex min-h-0 flex-1 animate-content-in flex-col">
            <VehiclePanel
              vehicle={selected!}
              now={now}
              trailTripIds={new Set(trail.data?.map((p) => p.trip_id))}
              onClose={() => selectVehicle(null)}
              onMinimize={() => setMinimizedFor(vehicleId ?? null)}
              onOpenTrip={openTrip}
              onHoverTrip={setHoveredTripId}
            />
            </div>
          )}
        </DetailShell>
      )}
    </div>
  )
}

/** The vehicle/trip detail panel: a floating column on wide screens, a draggable sheet on phones. */
function DetailShell({ phone, snaps, index, onIndexChange, onDismiss, width, label, children }: {
  phone: boolean
  snaps: number[]
  index: number
  onIndexChange: (i: number) => void
  onDismiss: () => void
  width?: number
  label: string
  children: ReactNode
}) {
  const { ref: sheetRef, style: sheetStyle } = useBottomSheet<HTMLElement>({ snaps, index, onIndexChange, onDismiss, enabled: phone })
  return (
    <aside
      ref={sheetRef}
      className={clsx(
        'glass absolute z-20 flex flex-col overflow-hidden',
        phone ? 'inset-x-2 bottom-0 rounded-t-[26px]' : 'right-3 top-3 bottom-3 animate-panel-in rounded-[24px]',
      )}
      style={phone ? sheetStyle : { width }}
      aria-label={label}
    >
      {children}
    </aside>
  )
}

function MinimizedDetail({ vehicle: v, now, onExpand, onClose }: { vehicle: FleetVehicle; now: number; onExpand: () => void; onClose: () => void }) {
  return (
    <div className="glass absolute right-3 top-3 z-20 flex animate-pop-in items-center gap-3 rounded-full py-1.5 pl-1.5 pr-2">
      <button onClick={onExpand} className="flex items-center gap-3 text-left" aria-label={`Show details for ${v.label}`} title="Show details">
        <VehicleAvatar vehicle={v} />
        <span className="leading-tight">
          <span className="block text-[14px] font-semibold">{v.label}</span>
          <span className={clsx('text-[12px] font-medium', STATUS_META[v.status].ink)}>{statusHeadline(v, now)}</span>
        </span>
        <PanelRightOpen className="ml-1 size-4 text-label-2" />
      </button>
      <IconButton onClick={onClose} aria-label="Close vehicle details" title="Close (Esc)">
        <X className="size-4" strokeWidth={2.5} />
      </IconButton>
    </div>
  )
}
