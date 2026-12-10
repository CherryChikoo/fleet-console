import clsx from 'clsx'
import type { Severity, VehicleStatus } from '../domain/fleet'

export const STATUS_META: Record<VehicleStatus, { label: string; dot: string; ink: string; tint: string }> = {
  moving: { label: 'Moving', dot: 'bg-moving', ink: 'text-moving-ink', tint: 'bg-moving/14' },
  idling: { label: 'Idling', dot: 'bg-idle', ink: 'text-idle-ink', tint: 'bg-idle/16' },
  parked: { label: 'Parked', dot: 'bg-parked', ink: 'text-parked-ink', tint: 'bg-parked/14' },
  offline: { label: 'Offline', dot: 'bg-offline', ink: 'text-label-2', tint: 'bg-fill' },
}

export const SEVERITY_META: Record<Severity, { ink: string; tint: string; dot: string; ring: string }> = {
  critical: { ink: 'text-critical-ink', tint: 'bg-critical/10', dot: 'bg-critical', ring: 'ring-critical/25' },
  warning: { ink: 'text-warning-ink', tint: 'bg-warning/12', dot: 'bg-warning', ring: 'ring-warning/25' },
}

/** Classes for one row card inside a CardTable (pair with style={{ gridTemplateColumns }}). */
export const cardRowClass = (selected = false) =>
  clsx(
    'glass-edge grid w-full items-center gap-3 rounded-2xl bg-surface-strong px-3 py-2.5 text-left transition-[transform,box-shadow,background-color] duration-200 ease-apple',
    selected
      ? '!bg-white dark:!bg-white/[0.11] !shadow-[inset_0_0_0_1.5px_#111113,0_4px_12px_-6px_rgb(0_0_0/0.25)] dark:!shadow-[inset_0_0_0_1.5px_#f4f4f5,0_4px_12px_-6px_rgb(0_0_0/0.6)]'
      : 'shadow-[0_1px_2px_rgb(0_0_0/0.05)] hover:-translate-y-px hover:shadow-[0_6px_16px_-6px_rgb(0_0_0/0.18)] active:translate-y-0',
  )
