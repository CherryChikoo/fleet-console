// Keeps the free-tier Supabase project from pausing after a week without traffic.
// Vercel Cron calls this every 4 days (see vercel.json): it signs in as the read-only demo
// user and reads one row, which is real API and database activity.
// With CRON_SECRET set, Vercel sends it as a bearer token and other callers are refused.

export async function GET(request: Request) {
  const env = process.env
  if (env.CRON_SECRET && request.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 })
  }
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_ANON_KEY
  if (!url || !key || !env.VITE_DEMO_EMAIL || !env.VITE_DEMO_PASSWORD) {
    return Response.json({ ok: false, error: 'Supabase or demo account env vars are missing' }, { status: 500 })
  }

  const auth = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env.VITE_DEMO_EMAIL, password: env.VITE_DEMO_PASSWORD }),
  })
  const { access_token: token } = (await auth.json()) as { access_token?: string }
  if (!token) return Response.json({ ok: false, step: 'sign-in', status: auth.status }, { status: 502 })

  const read = await fetch(`${url}/rest/v1/vehicle_overview?select=id&limit=1`, {
    headers: { apikey: key, Authorization: `Bearer ${token}` },
  })
  return Response.json({ ok: read.ok, status: read.status, at: new Date().toISOString() }, { status: read.ok ? 200 : 502 })
}
