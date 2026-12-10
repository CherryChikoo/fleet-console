import type { UseQueryResult } from '@tanstack/react-query'
import clsx from 'clsx'
import { Bell, CheckCircle, MagnifyingGlass, Truck as TruckDuo } from '@phosphor-icons/react'
import { PanelLeftClose, Truck, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useBottomSheet } from '../../hooks/useBottomSheet'
import { attentionQueue, energyLevel, STATUS_ORDER, type FleetVehicle } from '../../domain/fleet'
import { BrandMark } from '../../components/BrandMark'
import { cardRowClass, SEVERITY_META, STATUS_META } from '../../components/meta'
import { ThemeToggle } from '../../components/ThemeToggle'
import { SeverityBadge, CardTable, EmptyState, ErrorState, IconButton, Segmented, SeverityIcon, SheetHandle, Skeleton, type Column } from '../../components/ui'
import { VehicleAvatar } from '../../components/VehicleAvatar'
import { formatAgo, formatKm } from '../../lib/format'
import { AccountBar } from './AccountBar'
import { statusHeadline, whereabouts } from './describe'
import type { StatusFilter } from './FleetPage'

interface Props {
  className?: string
  style?: CSSProperties
  overview: UseQueryResult<unknown>
  vehicles: FleetVehicle[]
  visible: FleetVehicle[]
  now: number
  filter: StatusFilter
  onFilterChange: (f: StatusFilter) => void
  query: string
  onQueryChange: (q: string) => void
  selectedId: string | null
  onSelect: (id: string) => void
  onHover: (id: string | null) => void
  /** Wide screens: hide the panel to give the map the space. */
  onCollapse?: () => void
  /** Phones: the panel is a draggable bottom sheet resting at `snaps` (peek, full). */
  sheet?: { index: number; snaps: number[]; onIndexChange: (i: number) => void; onPeekMeasured: (px: number) => void }
}

const FILTER_LABEL: Record<StatusFilter, string> = { all: 'All', moving: 'Moving', idling: 'Idle', parked: 'Parked', offline: 'Offline' }

export function FleetPanel(props: Props) {
  const { overview, vehicles, visible, now, selectedId, onSelect, onHover, filter, query, sheet } = props
  const loading = overview.isPending
  const queue = useMemo(() => attentionQueue(vehicles), [vehicles])
  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { all: vehicles.length, moving: 0, idling: 0, parked: 0, offline: 0 }
    for (const v of vehicles) c[v.status]++
    return c
  }, [vehicles])
  const onRoad = counts.moving + counts.idling
  const kmToday = vehicles.reduce((s, v) => s + Number(v.distance_today_km), 0)
  const browsing = filter === 'all' && !query.trim()
  // Two views side by side: the attention queue (the default, it is what an operator opens the
  // console for) and the full vehicle list. Searching always looks across all vehicles.
  const [tab, setTab] = useState<'attention' | 'vehicles'>('attention')
  const view = query.trim() ? 'vehicles' : tab

  const updatedAt = overview.dataUpdatedAt ? new Date(overview.dataUpdatedAt).toISOString() : null
  const stale = overview.isError && Boolean(overview.data)

  // Phones: a draggable sheet. Peeking shows everything above the list (summary, search, tabs);
  // touching any of it, or dragging up, opens the list.
  const full = sheet?.index === 1
  const expandSheet = sheet && !full ? () => sheet.onIndexChange(1) : undefined
  const { ref: sheetRef, style: sheetStyle } = useBottomSheet<HTMLElement>({
    snaps: sheet?.snaps ?? [0],
    index: sheet?.index ?? 0,
    onIndexChange: sheet?.onIndexChange ?? (() => {}),
    enabled: Boolean(sheet),
  })
  const onPeekMeasured = sheet?.onPeekMeasured
  useLayoutEffect(() => {
    const list = sheetRef.current?.querySelector<HTMLElement>('[data-sheet-scroll]')
    if (onPeekMeasured && list) onPeekMeasured(list.offsetTop + 6)
  }, [onPeekMeasured, sheetRef, loading])

  return (
    <nav ref={sheetRef} aria-label="Fleet" className={clsx('glass flex min-h-0 flex-col overflow-hidden', props.className)} style={{ ...props.style, ...sheetStyle }}>
      {sheet && <SheetHandle expanded={full} onToggle={() => sheet.onIndexChange(full ? 0 : 1)} label={full ? 'Shrink list to see the map' : 'Show the full fleet list'} />}

      <header className={clsx('flex items-center gap-3 px-4 pb-3', sheet ? 'pt-1' : 'pt-4')}>
        <BrandMark size={34} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-metal truncate font-display text-[17px] font-semibold tracking-tight">Fleet Console</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-label-2" title="Refreshes every 30 seconds">
            <span className={clsx('size-1.5 shrink-0 rounded-full', stale ? 'bg-warning' : 'bg-moving')} />
            <span className="truncate">
              {stale ? `Reconnecting · data from ${formatAgo(updatedAt, now)}` : updatedAt ? `Bengaluru · updated ${formatAgo(updatedAt, now)}` : 'Bengaluru · connecting…'}
            </span>
          </p>
        </div>
        <ThemeToggle />
        {props.onCollapse && (
          <IconButton onClick={props.onCollapse} aria-label="Hide fleet list" title="Hide fleet list">
            <PanelLeftClose className="size-4" />
          </IconButton>
        )}
      </header>

      <dl className="stagger grid grid-cols-3 gap-2 px-3" onClick={expandSheet}>
        <Kpi label="On the road" title={`${counts.moving} moving + ${counts.idling} idling, of ${counts.all} vehicles`} value={loading ? '–' : <>{onRoad}<span className="text-label-3">/{counts.all}</span></>} />
        <Kpi label="Need attention" title="Vehicles with at least one active alert" value={loading ? '–' : queue.length} tone={queue.length ? 'critical' : undefined} />
        <Kpi label="Driven today" title="Total distance across the fleet since midnight IST" value={loading ? '–' : formatKm(kmToday)} />
      </dl>

      <div className="space-y-2.5 px-3 pb-3 pt-3" onClick={expandSheet}>
        <label className="relative block">
          <MagnifyingGlass weight="duotone" className="pointer-events-none absolute left-3 top-1/2 size-[17px] -translate-y-1/2 text-label-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              props.onQueryChange(e.target.value)
              if (e.target.value.trim()) setTab('vehicles')
            }}
            placeholder="Search vehicle, plate or driver"
            aria-label="Search vehicles"
            className="h-9 w-full rounded-[10px] bg-fill pl-9 pr-9 text-[14px] placeholder:text-label-3 focus:outline-none focus:ring-2 focus:ring-accent/40 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              onClick={() => props.onQueryChange('')}
              className="absolute right-2 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-full bg-label-3 text-white"
              aria-label="Clear search"
            >
              <X className="size-3" strokeWidth={3} />
            </button>
          )}
        </label>
        <Segmented<'attention' | 'vehicles'>
          label="View"
          value={view}
          onChange={(v) => {
            setTab(v)
            // The status filter belongs to the vehicle list; leaving it resets the map too.
            if (v === 'attention') {
              props.onQueryChange('')
              props.onFilterChange('all')
            }
          }}
          options={[
            {
              value: 'attention',
              label: (
                <>
                  <Bell weight="duotone" className="size-4" />
                  Needs attention
                  {queue.length > 0 && <span className="rounded-full bg-critical px-1.5 text-[11px] font-bold leading-[18px] text-white tabular">{queue.length}</span>}
                </>
              ),
            },
            { value: 'vehicles', label: <><TruckDuo weight="duotone" className="size-4" />All vehicles <span className="text-[12px] text-label-3 tabular">{counts.all}</span></> },
          ]}
        />
        {view === 'vehicles' && (
        <Segmented<StatusFilter>
          label="Filter by status"
          size="sm"
          value={filter}
          onChange={props.onFilterChange}
          options={(['all', ...STATUS_ORDER] as StatusFilter[]).map((s) => ({
            value: s,
            title: `${FILTER_LABEL[s]}: ${counts[s]}`,
            label: (
              <>
                {FILTER_LABEL[s]}
                <span className="text-[11px] text-label-3 tabular">{counts[s]}</span>
              </>
            ),
          }))}
        />
        )}
      </div>

      <div data-sheet-scroll className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 pb-[calc(var(--sheet-hidden,0px)+1.5rem)] scrollbar-thin [contain:content] lg:[mask-image:linear-gradient(to_bottom,black_calc(100%-28px),transparent)]">
        {overview.error && !vehicles.length && <ErrorState message={overview.error.message} onRetry={() => overview.refetch()} />}

        {view === 'attention' ? (
          <section aria-label="Vehicles that need attention" className="animate-content-in">
            {loading ? (
              <Skeleton className="h-36" />
            ) : queue.length === 0 ? (
              <p className="flex items-center gap-2.5 rounded-2xl bg-moving/12 px-4 py-3 text-[14px] font-medium text-moving-ink">
                <CheckCircle weight="duotone" className="size-5" /> All vehicles are healthy
              </p>
            ) : (
              <CardTable columns={ALERT_COLUMNS} template={ALERT_GRID}>
                {queue.map((v) => (
                  <li key={v.id}>
                    <AttentionRow vehicle={v} now={now} selected={v.id === selectedId} onSelect={onSelect} onHover={onHover} />
                  </li>
                ))}
              </CardTable>
            )}
          </section>
        ) : (
        <section aria-label="Vehicles" className="animate-content-in">
          {!browsing && (
            <p className="mb-1.5 flex items-center justify-between px-1 text-[12px] text-label-2">
              <span>{`${FILTER_LABEL[filter]}${query.trim() ? ` matching “${query.trim()}”` : ''}`}</span>
              <span className="tabular">
                {visible.length} of {vehicles.length}
              </span>
            </p>
          )}
          {loading ? (
            <Skeleton className="h-96" />
          ) : visible.length === 0 ? (
            <div className="rounded-2xl bg-surface">
              <EmptyState icon={<Truck className="size-8" />} title="No Vehicles">
                Nothing matches this search or status.{' '}
                <button
                  className="font-semibold text-accent"
                  onClick={() => {
                    props.onQueryChange('')
                    props.onFilterChange('all')
                  }}
                >
                  Clear filters
                </button>
              </EmptyState>
            </div>
          ) : (
            <CardTable columns={VEHICLE_COLUMNS} template={VEHICLE_GRID}>
              {visible.map((v) => (
                <li key={v.id}>
                  <VehicleRow vehicle={v} now={now} selected={v.id === selectedId} onSelect={onSelect} onHover={onHover} />
                </li>
              ))}
            </CardTable>
          )}
        </section>
        )}
      </div>
      <AccountBar />
    </nav>
  )
}

function Kpi({ label, value, tone, title }: { label: string; value: React.ReactNode; tone?: 'critical'; title: string }) {
  return (
    <div className="glass-edge min-w-0 rounded-2xl bg-surface px-3 py-2.5" title={title}>
      <dt className="truncate text-[11px] font-medium text-label-2">{label}</dt>
      <dd className={clsx('truncate font-display text-[20px] font-semibold leading-tight tracking-tight tabular', tone ? SEVERITY_META[tone].ink : 'text-metal')}>{value}</dd>
    </div>
  )
}

interface RowProps {
  vehicle: FleetVehicle
  now: number
  selected: boolean
  onSelect: (id: string) => void
  onHover: (id: string | null) => void
}

/** Keeps the selected row visible when the selection comes from the map. */
function useRevealWhenSelected(selected: boolean) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selected])
  return ref
}

const ALERT_COLUMNS: Column[] = [{ label: 'Vehicle & alert' }, { label: 'Reported', align: 'right' }]
const ALERT_GRID = 'minmax(0,1fr) auto'
const VEHICLE_COLUMNS: Column[] = [{ label: 'Vehicle' }, { label: 'Status' }, { label: 'Energy', align: 'right' }]
const VEHICLE_GRID = 'minmax(0,1fr) 96px 46px'

function AttentionRow({ vehicle: v, now, selected, onSelect, onHover }: RowProps) {
  const [top, ...rest] = v.issues
  const meta = SEVERITY_META[top.severity]
  return (
    <button
      onClick={() => onSelect(v.id)}
      onMouseEnter={() => onHover(v.id)}
      onMouseLeave={() => onHover(null)}
      aria-current={selected ? 'true' : undefined}
      className={clsx(cardRowClass(selected), 'items-start')}
      style={{ gridTemplateColumns: ALERT_GRID }}
    >
      <span className="flex min-w-0 gap-3">
        <span className={clsx('flex size-9 shrink-0 items-center justify-center rounded-full', meta.tint)}>
          <SeverityIcon severity={top.severity} className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14px] font-semibold">{v.label}</span>
            <SeverityBadge severity={top.severity} />
          </span>
          <span className={clsx('block text-[13px] font-medium', meta.ink)}>{top.label}</span>
          <span className="mt-0.5 line-clamp-2 block text-[12px] leading-snug text-label-2">{top.detail}</span>
          {rest.length > 0 && (
            <span className="mt-1 block text-[11px] font-medium text-label-2">Also: {rest.map((i) => i.label).join(', ')}</span>
          )}
        </span>
      </span>
      <span className="whitespace-nowrap pt-0.5 text-right text-[12px] text-label-2 tabular">{formatAgo(v.last_seen_at, now)}</span>
    </button>
  )
}

function VehicleRow({ vehicle: v, now, selected, onSelect, onHover }: RowProps) {
  const ref = useRevealWhenSelected(selected)
  const energy = energyLevel(v)
  const top = v.issues[0]
  const where = whereabouts(v)
  return (
    <button
      ref={ref}
      onClick={() => onSelect(v.id)}
      onMouseEnter={() => onHover(v.id)}
      onMouseLeave={() => onHover(null)}
      aria-current={selected ? 'true' : undefined}
      className={cardRowClass(selected)}
      style={{ gridTemplateColumns: VEHICLE_GRID }}
      title={`${v.label} · ${v.driver_name ?? 'No driver'} · ${where}`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <VehicleAvatar vehicle={v} />
        <span className="min-w-0 leading-tight">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[14px] font-semibold">{v.label}</span>
            {top && <span className={clsx('size-1.5 shrink-0 rounded-full', SEVERITY_META[top.severity].dot)} />}
          </span>
          <span className="mt-0.5 block truncate text-[12px] text-label-2">{v.driver_name ?? 'No driver'}</span>
        </span>
      </span>
      <span className="min-w-0 leading-tight">
        <span className={clsx('block truncate text-[13px] font-semibold tabular', STATUS_META[v.status].ink)}>{statusHeadline(v, now)}</span>
        <span className="mt-0.5 block truncate text-[12px] text-label-2">{where.replace(/^(At|From) /, '')}</span>
      </span>
      <span
        className={clsx('text-right text-[13px] font-medium tabular', !energy || energy.level === 'ok' ? 'text-label' : SEVERITY_META[energy.level].ink)}
        title={energy ? `${energy.label} ${Math.round(energy.pct)}%` : undefined}
      >
        {energy ? `${Math.round(energy.pct)}%` : '—'}
      </span>
    </button>
  )
}
