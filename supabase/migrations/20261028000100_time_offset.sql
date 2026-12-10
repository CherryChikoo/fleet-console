-- Demo time, applied on read.
--
-- The seed is a fixed snapshot of a week of operations. Instead of rewriting every row to keep
-- it current (advance_demo_clock: tens of thousands of updates, slow enough to hit the statement
-- timeout after a long idle), the app reads through views that add "time since the snapshot" to
-- each timestamp. The stored rows never change and every read is already current, however long
-- the project sat idle. Filters compare raw columns against shifted bounds so indexes still apply.
-- Not something a production system would have: real telemetry keeps arriving on its own.

drop function if exists public.advance_demo_clock();

-- When the seeded snapshot was taken (its newest telemetry). One row; the seed refreshes it.
create table public.demo_snapshot (
  id        boolean primary key default true check (id),
  taken_at  timestamptz not null
);
insert into public.demo_snapshot (taken_at)
select coalesce(max(recorded_at), now()) from public.telemetry_points;

create view public.trips_live with (security_invoker = true) as
select
  t.id, t.vehicle_id, t.driver_id, t.status,
  t.started_at + s.shift as started_at,
  t.ended_at + s.shift   as ended_at,
  t.start_label, t.end_label, t.start_lat, t.start_lng, t.end_lat, t.end_lng,
  t.distance_km, t.duration_s, t.moving_s, t.idle_s, t.avg_speed_kmh, t.max_speed_kmh,
  t.halt_count, t.overspeed_count, t.long_idle_count
from public.trips t
cross join (select now() - taken_at as shift from public.demo_snapshot) s;

create view public.telemetry_live with (security_invoker = true) as
select
  p.id, p.vehicle_id, p.trip_id,
  p.recorded_at + s.shift as recorded_at,
  p.lat, p.lng, p.speed_kmh, p.heading_deg, p.ignition, p.fuel_pct, p.battery_soc, p.odometer_km
from public.telemetry_points p
cross join (select now() - taken_at as shift from public.demo_snapshot) s;

create view public.vehicle_events_live with (security_invoker = true) as
select
  e.id, e.vehicle_id, e.trip_id, e.event_type, e.severity,
  e.occurred_at + s.shift as occurred_at,
  e.duration_s, e.lat, e.lng, e.value, e.threshold
from public.vehicle_events e
cross join (select now() - taken_at as shift from public.demo_snapshot) s;

-- Same columns as before; timestamps out are shifted, and the "today" / "last 24 h" windows
-- are shifted back onto the stored rows.
create or replace view public.vehicle_overview with (security_invoker = true) as
select
  v.id,
  v.label,
  v.registration_number,
  v.make,
  v.model,
  v.vehicle_type,
  v.powertrain,
  v.home_depot,
  d.id                    as driver_id,
  d.full_name             as driver_name,
  d.phone                 as driver_phone,
  lp.recorded_at + s.shift as last_seen_at,
  lp.lat,
  lp.lng,
  lp.speed_kmh,
  lp.heading_deg,
  lp.ignition,
  lp.fuel_pct,
  lp.battery_soc,
  lp.odometer_km,
  sc.changed_at + s.shift as state_since,
  ct.id                   as current_trip_id,
  ct.started_at + s.shift as current_trip_started_at,
  ct.start_label          as current_trip_start_label,
  lt.end_label            as last_trip_end_label,
  lt.ended_at + s.shift   as last_trip_ended_at,
  coalesce(td.trips_today, 0)        as trips_today,
  coalesce(td.distance_today_km, 0)  as distance_today_km,
  coalesce(td.moving_today_s, 0)     as moving_today_s,
  coalesce(td.idle_today_s, 0)       as idle_today_s,
  coalesce(os.overspeed_24h, 0)      as overspeed_24h,
  os.max_overspeed_24h
from public.vehicles v
cross join (select now() - taken_at as shift from public.demo_snapshot) s
left join public.drivers d on d.id = v.assigned_driver_id
left join lateral (
  select p.* from public.telemetry_points p
  where p.vehicle_id = v.id
  order by p.recorded_at desc
  limit 1
) lp on true
left join lateral (
  select max(p.recorded_at) as changed_at from public.telemetry_points p
  where p.vehicle_id = v.id
    and p.recorded_at <= lp.recorded_at
    and (case when not p.ignition then 0 when p.speed_kmh >= 3 then 1 else 2 end)
     <> (case when not lp.ignition then 0 when lp.speed_kmh >= 3 then 1 else 2 end)
) sc on true
left join lateral (
  select t.* from public.trips t
  where t.vehicle_id = v.id and t.status = 'in_progress'
  order by t.started_at desc
  limit 1
) ct on true
left join lateral (
  select t.* from public.trips t
  where t.vehicle_id = v.id and t.status = 'completed'
  order by t.ended_at desc
  limit 1
) lt on true
left join lateral (
  select count(*)::int        as trips_today,
         sum(t.distance_km)   as distance_today_km,
         sum(t.moving_s)::int as moving_today_s,
         sum(t.idle_s)::int   as idle_today_s
  from public.trips t
  where t.vehicle_id = v.id
    and t.started_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') - s.shift
) td on true
left join lateral (
  select count(*)::int as overspeed_24h, max(e.value) as max_overspeed_24h
  from public.vehicle_events e
  where e.vehicle_id = v.id and e.event_type = 'overspeed' and e.occurred_at >= now() - interval '24 hours' - s.shift
) os on true;

create or replace function public.vehicle_trail(p_vehicle_id uuid, p_hours integer default 24, p_max_points integer default 900)
returns table (recorded_at timestamptz, lat double precision, lng double precision, speed_kmh real, trip_id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  with s as (
    select now() - taken_at as shift from public.demo_snapshot
  ), pts as (
    select p.recorded_at + s.shift as recorded_at, p.lat, p.lng, p.speed_kmh, p.trip_id,
           row_number() over (order by p.recorded_at) as rn,
           count(*) over () as n
    from public.telemetry_points p, s
    where p.vehicle_id = p_vehicle_id
      and p.trip_id is not null
      and p.recorded_at >= now() - make_interval(hours => p_hours) - s.shift
  )
  select recorded_at, lat, lng, speed_kmh, trip_id
  from pts
  where n <= p_max_points or (rn - 1) % ceil(n::numeric / p_max_points)::int = 0 or rn = n
  order by recorded_at
$$;

-- Access: same rules as the tables they read.
alter table public.demo_snapshot enable row level security;
create policy "Ops users can read the demo snapshot" on public.demo_snapshot for select to authenticated using (true);

revoke all on public.demo_snapshot, public.trips_live, public.telemetry_live, public.vehicle_events_live
  from anon, authenticated;
grant select on public.demo_snapshot, public.trips_live, public.telemetry_live, public.vehicle_events_live
  to authenticated;

notify pgrst, 'reload schema';
