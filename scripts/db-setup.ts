// Applies supabase/migrations/*.sql in order, then supabase/seed.sql.
//
//   npm run db:setup            migrations + seed on an empty project
//   npm run db:setup -- --reset drop the fleet schema objects first (re-runnable)
//   npm run db:setup -- --seed  seed only (schema already exists)
//
// Needs SUPABASE_DB_URL in .env.local (Supabase dashboard → Connect → Session pooler URI).
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

try {
  process.loadEnvFile('.env.local')
} catch {
  // fall back to the real environment
}

const url = process.env.SUPABASE_DB_URL
if (!url) {
  console.error('SUPABASE_DB_URL is not set. Add it to .env.local (see .env.example).')
  process.exit(1)
}

const root = fileURLToPath(new URL('../supabase/', import.meta.url))
const args = new Set(process.argv.slice(2))

const RESET_SQL = `
  drop view if exists public.vehicle_overview, public.trips_live, public.telemetry_live, public.vehicle_events_live;
  drop function if exists public.vehicle_trail(uuid, integer, integer);
  drop function if exists public.advance_demo_clock();
  drop table if exists public.demo_snapshot, public.vehicle_events, public.telemetry_points, public.trips, public.vehicles, public.drivers cascade;
`

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
try {
  if (args.has('--reset')) {
    console.log('Dropping fleet schema objects…')
    await client.query(RESET_SQL)
  }
  if (!args.has('--seed')) {
    for (const file of readdirSync(`${root}migrations`).filter((f) => f.endsWith('.sql')).sort()) {
      console.log(`Applying ${file}`)
      await client.query(readFileSync(`${root}migrations/${file}`, 'utf8'))
    }
  }
  console.log('Seeding…')
  await client.query(readFileSync(`${root}seed.sql`, 'utf8'))
  const { rows } = await client.query(`
    select (select count(*) from public.vehicles) as vehicles,
           (select count(*) from public.trips) as trips,
           (select count(*) from public.telemetry_points) as points,
           (select count(*) from public.vehicle_events) as events,
           (select max(recorded_at) from public.telemetry_points) as latest`)
  console.log('Done:', rows[0])
} finally {
  await client.end()
}
