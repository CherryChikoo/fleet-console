import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

// Reads go through the *_live views, which bring the seeded week's timestamps up to the
// present as they are read (see the time-offset migration), so a load is current as soon as it lands.

/** PostgREST's default max-rows; anything at this size may have been cut off. */
const ROW_CAP = 1000
const TRIP_HISTORY_DAYS = 7

/** The fleet, one row per vehicle. */
export const fleetOverviewQuery = {
  queryKey: ['fleet-overview'],
  queryFn: async () => {
    const { data, error } = await supabase.from('vehicle_overview').select('*').order('label')
    if (error) throw error
    return data
  },
}

export function useFleetOverview() {
  return useQuery({ ...fleetOverviewQuery, refetchInterval: 30_000 })
}

export function useVehicleTrips(vehicleId: string | undefined) {
  return useQuery({
    queryKey: ['trips', vehicleId],
    enabled: Boolean(vehicleId),
    queryFn: async () => {
      const since = new Date(Date.now() - TRIP_HISTORY_DAYS * 86_400_000).toISOString()
      const { data, error } = await supabase
        .from('trips_live')
        .select('*')
        .eq('vehicle_id', vehicleId!)
        .gte('started_at', since)
        .order('started_at', { ascending: false })
      if (error) throw error
      return data
    },
    refetchInterval: 60_000,
  })
}

export function useVehicleTrail(vehicleId: string | undefined) {
  return useQuery({
    queryKey: ['trail', vehicleId],
    enabled: Boolean(vehicleId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('vehicle_trail', { p_vehicle_id: vehicleId!, p_hours: 24 })
      if (error) throw error
      return data
    },
    refetchInterval: 60_000,
  })
}

export function useTripDetail(tripId: string | undefined) {
  return useQuery({
    queryKey: ['trip', tripId],
    enabled: Boolean(tripId),
    queryFn: async () => {
      const [trip, points, events] = await Promise.all([
        supabase.from('trips_live').select('*').eq('id', tripId!).maybeSingle(),
        supabase.from('telemetry_live').select('*').eq('trip_id', tripId!).order('recorded_at').limit(ROW_CAP),
        supabase.from('vehicle_events_live').select('*').eq('trip_id', tripId!).order('occurred_at'),
      ])
      for (const r of [trip, points, events]) if (r.error) throw r.error
      return {
        trip: trip.data,
        points: points.data ?? [],
        events: events.data ?? [],
        truncated: (points.data?.length ?? 0) >= ROW_CAP,
      }
    },
  })
}
