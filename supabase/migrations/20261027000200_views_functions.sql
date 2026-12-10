-- Read models for the dashboard.

-- One row per vehicle: its latest telemetry plus the few aggregates the fleet view needs.
-- security_invoker makes the view respect the caller's RLS instead of the owner's.
create view public.vehicle_overview with (security_invoker = true) as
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
  lp.recorded_at          as last_seen_at,
  lp.lat,
  lp.lng,
  lp.speed_kmh,
  lp.heading_deg,
  lp.ignition,
  lp.fuel_pct,
  lp.battery_soc,
  lp.odometer_km,
  -- When the vehicle last changed between parked / moving / stationary-with-engine-on.
  sc.changed_at           as state_since,
  ct.id                   as current_trip_id,
  ct.started_at           as current_trip_started_at,
  ct.start_label          as current_trip_start_label,
  lt.end_label            as last_trip_end_label,
  lt.ended_at             as last_trip_ended_at,
  coalesce(td.trips_today, 0)        as trips_today,
  coalesce(td.distance_today_km, 0)  as distance_today_km,
  coalesce(td.moving_today_s, 0)     as moving_today_s,
  coalesce(td.idle_today_s, 0)       as idle_today_s,
  coalesce(os.overspeed_24h, 0)      as overspeed_24h,
  os.max_overspeed_24h
from public.vehicles v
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
    and t.started_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')
) td on true
left join lateral (
  select count(*)::int as overspeed_24h, max(e.value) as max_overspeed_24h
  from public.vehicle_events e
  where e.vehicle_id = v.id and e.event_type = 'overspeed' and e.occurred_at >= now() - interval '24 hours'
) os on true;

-- Movement history for one vehicle: the points recorded while it was on a trip,
-- evenly thinned to at most p_max_points so a response never hits PostgREST's row cap.
create function public.vehicle_trail(p_vehicle_id uuid, p_hours integer default 24, p_max_points integer default 900)
returns table (recorded_at timestamptz, lat double precision, lng double precision, speed_kmh real, trip_id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  with pts as (
    select p.recorded_at, p.lat, p.lng, p.speed_kmh, p.trip_id,
           row_number() over (order by p.recorded_at) as rn,
           count(*) over () as n
    from public.telemetry_points p
    where p.vehicle_id = p_vehicle_id
      and p.trip_id is not null
      and p.recorded_at >= now() - make_interval(hours => p_hours)
  )
  select recorded_at, lat, lng, speed_kmh, trip_id
  from pts
  where n <= p_max_points or (rn - 1) % ceil(n::numeric / p_max_points)::int = 0 or rn = n
  order by recorded_at
$$;

-- Demo clock. The seed is a fixed snapshot of a week of operations; this shifts every
-- timestamp forward so the newest telemetry is always "now". It is a no-op while the data
-- is less than two minutes behind (so polling does not rewrite the table every time), and
-- an advisory lock stops two concurrent callers from shifting twice.
-- Not something a production system would have: real telemetry keeps arriving on its own.
create function public.advance_demo_clock()
returns interval
language plpgsql
security definer
set search_path = ''
as $$
declare
  shift interval;
begin
  perform pg_advisory_xact_lock(hashtext('advance_demo_clock'));
  select date_trunc('minute', now() - max(recorded_at)) into shift from public.telemetry_points;
  if shift is null or (shift < interval '2 minutes' and shift > interval '-1 minute') then
    return interval '0';
  end if;
  -- "where true": Supabase's safeupdate guard rejects UPDATEs without a WHERE clause.
  update public.telemetry_points set recorded_at = recorded_at + shift where true;
  update public.trips set started_at = started_at + shift, ended_at = ended_at + shift where true;
  update public.vehicle_events set occurred_at = occurred_at + shift where true;
  return shift;
end;
$$;
