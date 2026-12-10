-- Fleet domain schema.
--
--   drivers 1─* vehicles (current assignment)
--   vehicles 1─* trips ─* telemetry_points   (a point belongs to a vehicle, and to a trip while the ignition is on)
--   vehicles 1─* vehicle_events              (operational events: overspeed, long idle, low fuel/battery)
--
-- telemetry_points is the raw movement history; trips hold derived per-trip summaries
-- so lists and dashboards never have to aggregate thousands of points.

create table public.drivers (
  id              uuid primary key default gen_random_uuid(),
  full_name       text not null,
  phone           text,
  license_number  text unique,
  created_at      timestamptz not null default now()
);

create table public.vehicles (
  id                    uuid primary key default gen_random_uuid(),
  registration_number   text not null unique,
  label                 text not null,
  make                  text not null,
  model                 text not null,
  vehicle_type          text not null check (vehicle_type in ('van', 'pickup', 'truck')),
  powertrain            text not null check (powertrain in ('diesel', 'cng', 'ev')),
  home_depot            text not null,
  assigned_driver_id    uuid references public.drivers (id) on delete set null,
  created_at            timestamptz not null default now()
);

create table public.trips (
  id               uuid primary key default gen_random_uuid(),
  vehicle_id       uuid not null references public.vehicles (id) on delete cascade,
  driver_id        uuid references public.drivers (id) on delete set null,
  status           text not null check (status in ('in_progress', 'completed')),
  started_at       timestamptz not null,
  ended_at         timestamptz,
  start_label      text not null,
  end_label        text,
  start_lat        double precision not null,
  start_lng        double precision not null,
  end_lat          double precision,
  end_lng          double precision,
  -- Derived from the trip's telemetry points when the trip is written.
  distance_km      numeric(8, 2) not null default 0,
  duration_s       integer not null default 0,
  moving_s         integer not null default 0,
  idle_s           integer not null default 0,
  avg_speed_kmh    numeric(5, 1) not null default 0,
  max_speed_kmh    numeric(5, 1) not null default 0,
  halt_count       integer not null default 0,
  overspeed_count  integer not null default 0,
  long_idle_count  integer not null default 0,
  constraint trips_completed_has_end check (status = 'in_progress' or ended_at is not null),
  constraint trips_end_after_start check (ended_at is null or ended_at >= started_at)
);

create table public.telemetry_points (
  id           bigint generated always as identity primary key,
  vehicle_id   uuid not null references public.vehicles (id) on delete cascade,
  trip_id      uuid references public.trips (id) on delete cascade,
  recorded_at  timestamptz not null,
  lat          double precision not null check (lat between -90 and 90),
  lng          double precision not null check (lng between -180 and 180),
  speed_kmh    real not null default 0 check (speed_kmh >= 0),
  heading_deg  smallint check (heading_deg between 0 and 359),
  ignition     boolean not null,
  fuel_pct     real check (fuel_pct between 0 and 100),
  battery_soc  real check (battery_soc between 0 and 100),
  odometer_km  numeric(10, 1),
  -- Deferrable so the demo clock can shift every timestamp in one statement.
  constraint telemetry_points_vehicle_time_key unique (vehicle_id, recorded_at) deferrable initially deferred
);

create table public.vehicle_events (
  id           uuid primary key default gen_random_uuid(),
  vehicle_id   uuid not null references public.vehicles (id) on delete cascade,
  trip_id      uuid references public.trips (id) on delete cascade,
  event_type   text not null check (event_type in ('overspeed', 'long_idle', 'low_fuel', 'low_battery')),
  severity     text not null check (severity in ('warning', 'critical')),
  occurred_at  timestamptz not null,
  duration_s   integer,
  lat          double precision,
  lng          double precision,
  value        numeric,
  threshold    numeric
);

create index telemetry_points_vehicle_time_idx on public.telemetry_points (vehicle_id, recorded_at desc);
create index telemetry_points_trip_time_idx on public.telemetry_points (trip_id, recorded_at) where trip_id is not null;
create index trips_vehicle_started_idx on public.trips (vehicle_id, started_at desc);
create index vehicle_events_vehicle_time_idx on public.vehicle_events (vehicle_id, occurred_at desc);
create index vehicle_events_trip_idx on public.vehicle_events (trip_id) where trip_id is not null;
