# Fleet Console

A small fleet operations console for an internal operations team. After signing in,
an operator can see within a few seconds **which vehicles need attention and why**,
**where every vehicle is**, and **what any vehicle or trip has been doing**: the route
it took, where it stopped, and where it went over the speed limit.

Built with React + TypeScript, Supabase (Auth + Postgres) and MapLibre GL.

---

## Live demo

| | |
|---|---|
| **App** | **https://fleet-console-ruby.vercel.app** |
| **Email** | `fleetdashboard@gmail.com` |
| **Password** | `fleetdashboard` |

The demo account is read-only, and public sign-up is disabled. The sign-in page also shows these
credentials, with a **Fill in** button.

> The backend runs on Supabase's free tier, which pauses projects after a week without
> traffic. If the app ever shows a connection error, please let me know and I'll wake it.

---

## Project overview

### What I built

One focused screen, not a platform:

- **Login** (Supabase Auth, email + password) with a working **Remember me**: unticked, the
  session is kept in session storage and ends when the browser closes. Every other route is protected.
- **Needs attention / All vehicles**, two tabs side by side at the top of the sidebar (attention
  opens first; searching switches to all vehicles). Every flagged vehicle says
  *why* in one sentence an operator can act on ("Stopped reporting 3h ago while on a trip.
  Check device power or call the driver."). Critical issues come first.
- **Vehicle list** with search (vehicle, plate, driver) and status filters with counts.
  Each row answers "what's going on with this vehicle?": status, the one number that
  matters for that status (speed / idle time / parked time / last seen), where it is,
  driver and fuel or charge.
- **Live map** of the fleet. Markers are coloured by status, point in the direction of
  travel and carry a severity dot if the vehicle needs attention. The map and the list
  are linked in both directions.
- **Vehicle panel**: current state in plain words, any issues, driver (tap to call),
  fuel/charge, odometer, **today's totals**, and **the last 7 days of trips grouped by
  day**. The map shows the vehicle's **movement over the last 24 h**, and hovering a
  trip in the list highlights that trip on the map.
- **Trip panel**: the route drawn **coloured by speed** (anything over 80 km/h in red),
  start/end markers, **halt markers** labelled with minutes stopped, and **overspeed
  markers** with the peak speed. Six key metrics, a moving vs. stationary split, an
  event timeline (click an event to fly to it), and a **speed profile chart that is
  linked to the map**: hovering the chart moves a cursor along the route.

### Design language

- **Map first, glass on top.** The map is a full-bleed canvas; the fleet list and details float
  over it on frosted-glass panels (translucent material with background blur, hairline borders,
  soft layered shadows), in the spirit of Apple Maps.
- **Type and colour.** Plus Jakarta Sans throughout, one royal-blue accent, and semantic status
  colours (moving, idle, parked, offline, warning, critical) defined once as CSS variables with
  light and dark values. Status is never shown by colour alone. Headings and key figures use a
  metallic gradient (graphite on light surfaces, brushed silver on dark ones). The logo is a smooth, round
  tire in a white sticker outline: a faint sidewall line, a white rim, and a hub whose five lug nuts
  sit exactly midway between hub and rim. It stays legible at 16 px.
- **Tables as row cards.** Vehicle lists, trip history and trip incidents share one pattern
  (`CardTable`): muted column headers over a soft tray of rounded row cards, columns aligned by a
  shared grid.
- **Familiar controls.** Inset grouped lists, segmented controls with a sliding thumb, circular
  glass map controls, and bottom sheets on phones.
- **Calm motion.** Panels slide in with a soft spring easing, buttons give press feedback, and
  everything respects *Reduce Motion*.
- **Appearance.** Follows the system until you choose; one tap on the sun/moon button switches
  light and dark, revealed in a circle growing from the button (View Transitions API), and the
  basemap switches with it.
- **Sign-in.** Two halves, in black and white: the photograph fills the left half edge to edge
  (responsive WebP, 62 KB on phones, 259 KB on large screens) with the product pitch and
  frosted-glass feature chips, and the form sits on the right. White in light mode, near-black in dark mode; it follows the
  theme chosen in the app. The logo keeps its colour. Remember me works; "Forgot password?" explains that an administrator resets accounts.
- **Buttons.** One construction everywhere: a soft vertical gradient, a fine top highlight and a
  crisp border. Charcoal (white in dark mode) on the sign-in screen, brand blue inside the app.

### Layout on every screen

| Width | Layout |
|---|---|
| ≥ 1280 px | Fleet list, map and details side by side |
| 1024–1279 px | The list steps aside into a compact rail while a vehicle is open, so the map keeps its space |
| 768–1023 px | One floating panel at a time over the map |
| < 768 px | Map first: a peeking sheet with the fleet summary expands to the list; vehicle details open at half height and expand to full screen |

On wide screens both panels can be collapsed (list → rail with the alert count; details →
a pill with the vehicle's status) to give the map the whole window. Map framing, controls
and legends follow whatever is open.

### Main product decisions

- **Attention first.** The question an operator opens a fleet console with is "is
  anything wrong?", so the attention queue is the tab the console opens on.
- **Explain, don't just flag.** A red dot without a reason creates work; every issue has
  a reason and, where useful, a suggested action.
- **A small set of metrics, each with a job.**

  | Where | Shown | Why |
  |---|---|---|
  | List row | Status, speed / idle / parked / offline duration, location, driver, fuel or charge | Triage at a glance |
  | Vehicle | Today's trips, distance, driving time, idle time; 7-day trip history | "What has it been doing?" |
  | Trip | Distance, duration, average speed *while moving*, max speed, halts, overspeed events, moving vs. stationary time | Efficiency (idle), safety (overspeed), and delivery behaviour (halts) |

  Deliberately left out: raw telemetry tables, heading, make/model in the list, and
  anything that doesn't change a decision.
- **Route visualisation that answers questions.** Colouring by speed, marking halts with
  their duration and overspeed points with their peak turns the route into "where did it
  stop, for how long, and where did it speed?" rather than a decorative line.
- **The URL is the state.** `/fleet/:vehicleId/trips/:tripId` makes every view
  shareable and the browser's Back button (and `Esc`) step back up one level.
- **Stable list order.** The vehicle list is alphabetical so operators build muscle
  memory; urgency is handled by the attention queue above it.
- **Desktop first, usable on a phone.** Operations teams work at desks. On phones the
  fleet list and vehicle details live in a bottom sheet over the map.

### Intended workflow

1. Sign in and land on the fleet view (there is no landing page).
2. Scan **Needs attention**. Click an item to open that vehicle.
3. Read its state and issues, check today's numbers, and see the last 24 h of movement.
4. Open a trip to inspect its route, stops and speeding. Hover the speed chart to find
   exactly where something happened.
5. `Esc` / Back to return. The list and map refresh every 30 s in the background.

### Definitions

| Term | Rule |
|---|---|
| Moving / Idling / Parked | Ignition on and ≥ 3 km/h / ignition on and < 3 km/h / ignition off |
| Offline | No telemetry for more than 30 min (parked trackers send a heartbeat every 15 min) |
| Trip | Ignition on → ignition off |
| Halt | Stationary for ≥ 2 min within a trip |
| Long idle | Stationary with engine on for ≥ 10 min |
| Overspeed event | Above 80 km/h for ≥ 15 s; dips shorter than 60 s don't split an event |
| Low fuel / battery | < 15% fuel or < 20% charge (critical below 8% / 10%) |

All thresholds live in [`src/domain/thresholds.ts`](src/domain/thresholds.ts).

---

## Local setup

Requires Node.js 20+.

```bash
npm install
cp .env.example .env.local    # then fill it in (see below)
npm run dev                   # http://localhost:5173
```

| Variable | Used by | Value |
|---|---|---|
| `VITE_SUPABASE_URL` | app | Project URL, e.g. `https://abcd.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | app | The **anon** (or publishable) key. Safe in a browser; RLS protects the data |
| `VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD` | app, keep-alive | Optional read-only demo account: shown on the sign-in page, and used by the keep-alive job |
| `VITE_SUPABASE_PROXY` | app (Vercel only) | `/sb`: the browser calls Supabase through the site's own domain (see Deployment) |
| `CRON_SECRET` | keep-alive (Vercel only) | Any long random string; Vercel Cron sends it, other callers are refused |
| `SUPABASE_DB_URL` | `npm run db:setup` only | Session pooler connection string. Never exposed to the browser. URL-encode special characters in the password (`@` → `%40`) |

Other scripts: `npm run build`, `npm test` (Vitest), `npm run lint`, `npm run typecheck`.

### Deployment

The live demo runs on **Vercel**, deployed with the Vercel CLI straight from the project folder:

```bash
npx vercel link
npx vercel env add VITE_SUPABASE_URL      # production + preview
npx vercel env add VITE_SUPABASE_ANON_KEY # production + preview
npx vercel env add VITE_DEMO_EMAIL        # optional, see the table above
npx vercel env add VITE_DEMO_PASSWORD
npx vercel env add CRON_SECRET
npx vercel deploy --prod
```

`vercel.json` rewrites every route except `/api/*` to `index.html`, so deep links such as
`/fleet/<vehicle>/trips/<trip>` survive a refresh, and `.vercelignore` keeps `.env.local` and
other local files out of the upload. The database URL and password are never configured on the host.

**Supabase through the site's own domain.** Some Indian ISPs and browser blockers refuse
`*.supabase.co`, which shows up as "Failed to fetch" on sign-in. In production `vercel.json`
forwards `/sb/*` to the Supabase project, and `VITE_SUPABASE_PROXY=/sb` points the client there,
so the browser only ever talks to the site itself. Locally the client calls Supabase directly.

**Keep-alive.** Supabase pauses a free project after a week without traffic, and the first visit
afterwards fails with "Failed to fetch" until it wakes. A Vercel Cron job
([api/keep-alive.ts](api/keep-alive.ts), scheduled in `vercel.json`) runs every 4 days: it signs
in as the demo user and reads one row, which is real activity, so the project stays awake.

---

## Supabase setup

To recreate the backend in your own Supabase project (about 5 minutes):

1. **Create a project** at [supabase.com](https://supabase.com/dashboard) (any region;
   I used Mumbai).
2. **Auth.** *Authentication → Sign In / Providers*: keep Email enabled, and turn **off**
   "Allow new users to sign up". *Authentication → Users → Add user*: create an operator
   account with **Auto Confirm User** ticked.
3. **Schema and data.** Put the connection string in `.env.local` as `SUPABASE_DB_URL`, then:

   ```bash
   npm run db:setup              # applies supabase/migrations/*.sql in order, then supabase/seed.sql
   npm run db:setup -- --reset   # same, but drops the fleet tables first (re-runnable)
   ```

   Without Node, the same files work with `psql` in this order:
   `20261027000100_schema.sql`, `20261027000200_views_functions.sql`,
   `20261027000300_security.sql`, `20261028000100_time_offset.sql`, then `seed.sql`. The migrations are small enough for
   the SQL Editor, but `seed.sql` (~9 MB) is better run through `psql` or the script.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` and run `npm run dev`.

### Tables and relationships

```
drivers 1──* vehicles          (current driver assignment)
vehicles 1──* trips ──* telemetry_points   (every point belongs to a vehicle;
                                            points recorded while the ignition is on
                                            also belong to that trip)
vehicles 1──* vehicle_events   (overspeed, long_idle, low_fuel, low_battery; optionally linked to a trip)
```

| Table | Purpose | Key columns |
|---|---|---|
| `drivers` | People | name, phone, licence number (unique) |
| `vehicles` | Assets | registration (unique), label, make/model, type, powertrain (`diesel`/`cng`/`ev`), home depot, assigned driver |
| `telemetry_points` | Raw movement history (≈60k rows) | vehicle, trip (nullable), recorded_at, lat/lng, speed, heading, ignition, fuel % or battery %, odometer. Unique on (vehicle, recorded_at) |
| `trips` | One row per ignition cycle, with a **stored summary** | start/end time, place and coordinates, distance, duration, moving/idle seconds, avg/max speed, halt/overspeed/long-idle counts |
| `vehicle_events` | Operational events | type, severity, time, location, value vs. threshold, duration |

Read models:

- **`vehicle_overview`** (view): one row per vehicle with its latest telemetry, when its
  state last changed, its current/last trip, today's totals and 24 h overspeed count.
  This is the whole fleet screen in one query.
- **`vehicle_trail(vehicle_id, hours, max_points)`** (function): the last 24 h of trip
  points, evenly thinned so a response never hits PostgREST's 1,000-row cap.

Indexes cover the access paths the UI uses: (vehicle, time desc) for latest position and
trails, (trip, time) for a trip's route, (vehicle, started_at desc) for trip history.

### Security

- **Row Level Security on every table.** Only `authenticated` users can `select`; there are
  no insert/update/delete policies, and default privileges for `anon` and
  `authenticated` are revoked so a missing policy can't become a write path.
- The view is created `with (security_invoker = true)` so it respects the caller's RLS
  (views bypass RLS by default).
- Public sign-up is disabled, so "authenticated" means "an account an admin created".
- The route guard in the app is UX only. The database is what actually protects the data.
  Verified by querying every table, view and function with only the anon key (all
  rejected) and by attempting writes as the demo user (all rejected).

### Seed data

`supabase/seed.sql` is **generated**, not hand-written: one week of operations for
12 vehicles out of two Bengaluru depots (≈565 trips, ≈60k points, ≈100 events).

- **Real roads.** Routes between 21 real places were fetched once from the public
  OSRM router and cached in `scripts/seed/routes.json` (`npm run seed:routes`).
- **Simulated driving.** A small 1 Hz simulator (`scripts/seed/simulate.ts`) drives those
  routes with time-of-day congestion, traffic-signal stops and jams on city roads,
  per-driver behaviour, and India's 80 km/h speed governor (one driver has bypassed it).
  Vans run two delivery loops a day with drops, a reload at the depot and a lunch
  stop; trucks run highway round trips to warehouses. Fuel is consumed by distance
  and idling, ICE vehicles refuel, EVs charge overnight at the depot.
- **Telematics-style reporting.** Points are emitted like a real tracker: every 30 s, plus
  on heading change, start/stop and overspeed.
- **Derived, not invented.** Trip summaries and events are computed from the stored points
  using the same functions the UI uses ([`src/domain/trip-metrics.ts`](src/domain/trip-metrics.ts)),
  so every number on screen agrees with the route on the map.
- **A story to tell.** At the snapshot moment, five vehicles need attention for different
  reasons: one tracker offline mid-trip, one habitual speeder, one truck almost out of
  fuel, one EV that didn't fully charge overnight, and one van idling at a drop.

Regenerate with `npm run seed:generate` (deterministic apart from the date).

### The demo clock

Seeded data goes stale: a week later every vehicle would be "offline for 7 days". So the stored
rows stay exactly as seeded, and the app reads them through views that add "time since the
snapshot" (`now() - demo_snapshot.taken_at`) to every timestamp: `trips_live`, `telemetry_live`,
`vehicle_events_live`, plus `vehicle_overview` and `vehicle_trail`. The newest telemetry always
reads as "now", on the first load after an hour or a month of inactivity, with no writes and
nothing to wait for. Filters compare the raw columns against shifted bounds, so the indexes
still apply (every read is well under 200 ms).

An earlier version instead rewrote all ~60k timestamps forward (`advance_demo_clock()`). After
a long idle, that rewrite ran into Supabase's statement timeout, so a first visit showed stale
data for minutes. The read-time offset replaced it.

**Load time.** The dashboard code and map engine download while the sign-in page is open, the
fleet query starts the moment sign-in succeeds, and the page preconnects to Supabase and the tile
server. Measured on the production build: about 0.6–1 s from pressing *Sign in* to vehicles on
screen, most of which is the Supabase sign-in call itself.
This exists only because the data is seeded; with real devices, telemetry keeps
arriving on its own. *Side effect:* clock times of past trips slide with real time, so a
trip's start time can differ between two visits.

---

## Technical decisions

### Architecture

- **Vite + React 19 + TypeScript (strict).** A single-page app; there is no server of my
  own, because Supabase provides auth, the API and the database.
- **TanStack Query** for server state: caching, background refresh (fleet every 30 s,
  trips and trail every 60 s), loading and error states, and retry.
- **React Router.** The selected vehicle and trip live in the URL; the dashboard route
  is lazy-loaded so the login page stays light.
- **Domain logic is plain, tested TypeScript** (`src/domain/`): status, attention rules,
  trip metrics and thresholds have no React or Supabase in them. Vitest covers them
  (`npm test`, 26 tests).
- **Tailwind CSS v4** with design tokens as CSS variables (`src/index.css`): status and
  severity colours, label/fill/separator levels and a `glass` material, each with light and
  dark values. A small component kit (`src/components/ui.tsx`) provides the segmented
  control, grouped sections, tiles, sheet handle and glass buttons.
- **Responsive layout in one place.** `useLayoutMode` (phone / tablet / laptop / desktop)
  decides which panels show; the page passes the map the space its floating UI covers, so
  camera framing, controls and legends never sit under a panel.
- **Typed data access**: `src/types/database.ts` mirrors the schema in the shape
  `supabase gen types` produces, so queries are type-checked end to end.

### Data model

- **Points + trips, not just points.** Raw points are the source of truth for routes;
  trips carry a stored summary so lists never aggregate thousands of rows. In production
  the summary would be written by the ingestion pipeline when a trip closes; here the
  seed generator plays that role.
- **Ignition-based trips.** That's how telematics devices naturally segment driving,
  and it makes "idle with engine on" a meaningful, measurable waste.
- **Latest state as a view, not a table.** At 12 vehicles a `DISTINCT ON`-style lateral
  join is instant. At thousands of vehicles I'd maintain a `vehicle_state` table on
  ingest.
- **No PostGIS.** Nothing here needs spatial queries (geofences, nearest vehicle), and
  plain lat/lng keeps the project easy to recreate.
- **Single organisation.** Every operator sees the whole fleet. Multi-tenant would add
  `org_id` to each table and check membership in the RLS policies.

### Map library

**MapLibre GL JS** via `react-map-gl`, with the free **OpenFreeMap** "Positron" basemap.

- Real vector map with no API key or billing, so reviewers and the deployment need no
  extra setup.
- GeoJSON layers with data-driven styling make the speed-coloured route and trail
  highlight a few lines of style, and stay smooth with thousands of points.
- A muted grey basemap so the operational data is the most saturated thing on screen.
- One basemap serves both themes: dark mode inverts it with a GPU filter that keeps hues, so the
  map changes in the same frame as the rest of the page instead of reloading a second style.

### Tradeoffs and assumptions

- **Polling, not Realtime.** The data is a seeded snapshot that never changes on disk, so
  Supabase Realtime would add complexity without benefit. A live system would subscribe
  to `telemetry_points` inserts.
- **Moving vehicles don't animate.** The snapshot is fixed; the demo clock keeps it
  current, but positions don't advance between refreshes.
- **Place names are stored, not geocoded.** Trip start/end labels come from known depots
  and customer sites instead of a reverse-geocoding API.
- **Assumptions:** Bengaluru operation, times shown in IST, 80 km/h policy limit for goods
  vehicles, and operators on desktop.

---

## AI usage

- **AI tools used:** [Claude Code](https://claude.com/claude-code) (Anthropic).
- **Where they were used:** planning from the assignment brief, writing code, generating the seed
  data, and testing the app.
- **How AI-assisted output was reviewed or modified:** every change was checked in the running app,
  against the real Supabase project and with screenshots, and corrected or redesigned where needed
  based on my feedback.

The full conversation is in [`ai-logs/`](ai-logs/).

---

## Project structure

```
src/
  auth/            sign-in screen, session context, route guard
  domain/          thresholds, vehicle status & attention rules, trip metrics (+ tests)
  features/
    fleet/         page layout, fleet panel (KPIs, attention queue, vehicle list), account menu
    vehicle/       vehicle panel and trip history
    trip/          trip panel and speed profile chart
    map/           MapLibre map, layers and markers
  hooks/           data fetching (TanStack Query), layout mode, clock
  lib/             Supabase client, formatting, appearance (light/dark)
  types/           database types
supabase/
  migrations/      schema, views & functions, security
  seed.sql         generated seed data
scripts/
  db-setup.ts      applies migrations + seed
  seed/            fleet definition, OSRM route cache, simulator, generator
ai-logs/           exported AI conversation
```
