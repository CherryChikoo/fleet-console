import clsx from 'clsx'
import { Truck, Van } from '@phosphor-icons/react'
import type { FleetVehicle } from '../domain/fleet'
import { STATUS_META } from './meta'

/** Status-tinted vehicle glyph on a rounded tile. Severity and powertrain are shown in text, not badges. */
export function VehicleAvatar({ vehicle: v, size = 'md' }: { vehicle: FleetVehicle; size?: 'md' | 'lg' }) {
  const meta = STATUS_META[v.status]
  const Icon = v.vehicle_type === 'van' ? Van : Truck
  return (
    <span
      className={clsx(
        'flex shrink-0 items-center justify-center transition-colors duration-300',
        meta.tint,
        meta.ink,
        size === 'lg' ? 'size-12 rounded-[14px]' : 'size-10 rounded-[12px]',
      )}
    >
      <Icon weight="duotone" className={size === 'lg' ? 'size-7' : 'size-[22px]'} />
    </span>
  )
}
