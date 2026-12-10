// Mirrors supabase/migrations. Shaped like the output of `supabase gen types typescript`
// so the client is fully typed; regenerate or update this file when the schema changes.

type Timestamp = string

export interface Database {
  public: {
    Tables: {
      drivers: {
        Row: { id: string; full_name: string; phone: string | null; license_number: string | null; created_at: Timestamp }
        Insert: never
        Update: never
        Relationships: []
      }
      vehicles: {
        Row: {
          id: string
          registration_number: string
          label: string
          make: string
          model: string
          vehicle_type: 'van' | 'pickup' | 'truck'
          powertrain: 'diesel' | 'cng' | 'ev'
          home_depot: string
          assigned_driver_id: string | null
          created_at: Timestamp
        }
        Insert: never
        Update: never
        Relationships: []
      }
      trips: {
        Row: {
          id: string
          vehicle_id: string
          driver_id: string | null
          status: 'in_progress' | 'completed'
          started_at: Timestamp
          ended_at: Timestamp | null
          start_label: string
          end_label: string | null
          start_lat: number
          start_lng: number
          end_lat: number | null
          end_lng: number | null
          distance_km: number
          duration_s: number
          moving_s: number
          idle_s: number
          avg_speed_kmh: number
          max_speed_kmh: number
          halt_count: number
          overspeed_count: number
          long_idle_count: number
        }
        Insert: never
        Update: never
        Relationships: []
      }
      telemetry_points: {
        Row: {
          id: number
          vehicle_id: string
          trip_id: string | null
          recorded_at: Timestamp
          lat: number
          lng: number
          speed_kmh: number
          heading_deg: number | null
          ignition: boolean
          fuel_pct: number | null
          battery_soc: number | null
          odometer_km: number | null
        }
        Insert: never
        Update: never
        Relationships: []
      }
      vehicle_events: {
        Row: {
          id: string
          vehicle_id: string
          trip_id: string | null
          event_type: 'overspeed' | 'long_idle' | 'low_fuel' | 'low_battery'
          severity: 'warning' | 'critical'
          occurred_at: Timestamp
          duration_s: number | null
          lat: number | null
          lng: number | null
          value: number | null
          threshold: number | null
        }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: {
      vehicle_overview: {
        Row: {
          id: string
          label: string
          registration_number: string
          make: string
          model: string
          vehicle_type: 'van' | 'pickup' | 'truck'
          powertrain: 'diesel' | 'cng' | 'ev'
          home_depot: string
          driver_id: string | null
          driver_name: string | null
          driver_phone: string | null
          last_seen_at: Timestamp | null
          lat: number | null
          lng: number | null
          speed_kmh: number | null
          heading_deg: number | null
          ignition: boolean | null
          fuel_pct: number | null
          battery_soc: number | null
          odometer_km: number | null
          state_since: Timestamp | null
          current_trip_id: string | null
          current_trip_started_at: Timestamp | null
          current_trip_start_label: string | null
          last_trip_end_label: string | null
          last_trip_ended_at: Timestamp | null
          trips_today: number
          distance_today_km: number
          moving_today_s: number
          idle_today_s: number
          overspeed_24h: number
          max_overspeed_24h: number | null
        }
        Relationships: []
      }
      // The tables as the app reads them: same columns, timestamps brought up to the present.
      trips_live: { Row: Database['public']['Tables']['trips']['Row']; Relationships: [] }
      telemetry_live: { Row: Database['public']['Tables']['telemetry_points']['Row']; Relationships: [] }
      vehicle_events_live: { Row: Database['public']['Tables']['vehicle_events']['Row']; Relationships: [] }
    }
    Functions: {
      vehicle_trail: {
        Args: { p_vehicle_id: string; p_hours?: number; p_max_points?: number }
        Returns: { recorded_at: Timestamp; lat: number; lng: number; speed_kmh: number; trip_id: string }[]
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

type Public = Database['public']
export type VehicleOverview = Public['Views']['vehicle_overview']['Row']
export type Trip = Public['Views']['trips_live']['Row']
export type TelemetryPoint = Public['Views']['telemetry_live']['Row']
export type VehicleEvent = Public['Views']['vehicle_events_live']['Row']
export type TrailPoint = Public['Functions']['vehicle_trail']['Returns'][number]
