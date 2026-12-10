-- Access control.
--
-- Single-organisation assumption: every signed-in operations user may read the whole fleet.
-- Anonymous visitors get nothing. Clients never write fleet data; the seed runs as the owner.
-- Public sign-ups are disabled in Auth settings, so "authenticated" means "invited by an admin".

alter table public.drivers          enable row level security;
alter table public.vehicles         enable row level security;
alter table public.trips            enable row level security;
alter table public.telemetry_points enable row level security;
alter table public.vehicle_events   enable row level security;

create policy "Ops users can read drivers"   on public.drivers          for select to authenticated using (true);
create policy "Ops users can read vehicles"  on public.vehicles         for select to authenticated using (true);
create policy "Ops users can read trips"     on public.trips            for select to authenticated using (true);
create policy "Ops users can read telemetry" on public.telemetry_points for select to authenticated using (true);
create policy "Ops users can read events"    on public.vehicle_events   for select to authenticated using (true);

-- Supabase grants broad table privileges to anon/authenticated by default; narrow them
-- so a missing policy can never turn into a write path.
revoke all on public.drivers, public.vehicles, public.trips, public.telemetry_points, public.vehicle_events, public.vehicle_overview
  from anon, authenticated;
grant select on public.drivers, public.vehicles, public.trips, public.telemetry_points, public.vehicle_events, public.vehicle_overview
  to authenticated;

revoke execute on function public.vehicle_trail(uuid, integer, integer) from public, anon;
revoke execute on function public.advance_demo_clock() from public, anon;
grant execute on function public.vehicle_trail(uuid, integer, integer) to authenticated;
grant execute on function public.advance_demo_clock() to authenticated;
