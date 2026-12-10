import { AlertTriangle, BatteryCharging, Bell, Check, Copy, Eye, EyeOff, Gauge, KeyRound, Loader2, MapPinned, Route } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { BrandMark } from '../components/BrandMark'
import { FullScreenSpinner } from '../components/ui'
import { fleetOverviewQuery } from '../hooks/useFleetData'
import { getRememberMe, setRememberMe } from '../lib/supabase'
import { useAuth } from './context'

const FEATURES: { icon: ReactNode; label: string }[] = [
  { icon: <MapPinned className="size-4" />, label: 'Live fleet map' },
  { icon: <Route className="size-4" />, label: 'Trip replay' },
  { icon: <Gauge className="size-4" />, label: 'Overspeed alerts' },
  { icon: <BatteryCharging className="size-4" />, label: 'Fuel & charge levels' },
  { icon: <Bell className="size-4" />, label: 'Attention queue' },
]

/** Read-only demo account, shown on the sign-in card when both are set. */
const DEMO_EMAIL = import.meta.env.VITE_DEMO_EMAIL as string | undefined
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD as string | undefined

export function LoginPage() {
  const { session, loading, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/fleet'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(getRememberMe)
  const [showPassword, setShowPassword] = useState(false)
  const [showResetHelp, setShowResetHelp] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const queryClient = useQueryClient()

  // Download the dashboard (and its map engine) while the user is typing, not after they sign in.
  useEffect(() => {
    void import('../features/fleet/FleetPage')
    void import('../features/map/FleetMap')
  }, [])

  if (loading) return <FullScreenSpinner />
  if (session) return <Navigate to={from} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    setRememberMe(remember)
    const message = await signIn(email.trim(), password)
    setSubmitting(false)
    if (message) setError(message)
    else {
      // Start loading the fleet in parallel with the page change.
      void queryClient.prefetchQuery(fleetOverviewQuery)
      navigate(from, { replace: true, viewTransition: true })
    }
  }

  return (
    <main className="grid min-h-dvh animate-fade-in grid-cols-1 bg-white text-label dark:bg-[#0c0d10] lg:grid-cols-2">
      {/* Left half: the photograph, edge to edge, with the pitch on it. */}
      <section aria-hidden className="hidden min-w-0 lg:block">
        <div className="relative isolate h-full min-h-dvh overflow-hidden bg-black">
          <img
            src="/login-bg.webp"
            srcSet="/login-bg-small.webp 1200w, /login-bg.webp 2400w"
            sizes="50vw"
            alt=""
            fetchPriority="high"
            className="absolute inset-0 -z-10 h-full w-full animate-fade-in object-cover"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/55 via-black/10 to-black/60" />

          <div className="flex h-full flex-col justify-between p-12 text-white xl:p-14">
            <div>
              <div className="flex items-center gap-3">
                <BrandMark size={38} />
                <span className="text-silver text-[16px] font-semibold">Fleet Console</span>
              </div>
              <p className="mt-16 text-[15px] font-medium text-white/70">Fleet operations, simplified</p>
              <h2 className="text-silver mt-3 max-w-[560px] text-[44px] font-semibold leading-[1.08] tracking-[-0.035em] xl:text-[52px]">
                See every vehicle, trip and alert in one place.
              </h2>
            </div>
            <ul className="flex flex-wrap gap-2.5">
              {FEATURES.map((f) => (
                <li
                  key={f.label}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-4 py-2 text-[14px] font-medium text-white/90 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] backdrop-blur-xl"
                >
                  {f.icon}
                  {f.label}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Right frame: the form */}
      <section className="relative flex min-h-dvh items-center justify-center px-5 py-12 sm:px-10">
        <div className="stagger w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <BrandMark size={36} />
            <span className="text-[16px] font-semibold">Fleet Console</span>
          </div>

          <h1 className="text-metal text-[40px] font-semibold leading-[1.1] tracking-[-0.035em]">Welcome back</h1>
          <p className="mt-2 text-[15px] text-label-2">Sign in to your operations account to continue.</p>

          <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-[13px] font-semibold">
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className={INPUT}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="text-[13px] font-semibold">
                  Password
                </label>
                <button type="button" onClick={() => setShowResetHelp((v) => !v)} className="text-[13px] font-medium text-label-2 transition hover:text-label">
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`${INPUT} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-label-3 transition hover:text-label-2"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                </button>
              </div>
              {showResetHelp && (
                <p className="mt-2 animate-fade-in rounded-lg bg-fill-2 px-3 py-2 text-[13px] text-label-2">
                  Accounts are managed by your fleet administrator. Ask them to reset your password.
                </p>
              )}
            </div>

            <label className="flex w-fit cursor-pointer select-none items-center gap-2.5 text-[13px] text-label-2">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 cursor-pointer rounded accent-[#111] dark:accent-white" />
              Remember me
            </label>

            {error && (
              <p role="alert" className="flex animate-fade-in items-start gap-2 rounded-lg bg-critical/10 px-3 py-2.5 text-[13px] font-medium text-critical-ink">
                <AlertTriangle className="mt-px size-4 shrink-0" /> {error}
              </p>
            )}

            <button type="submit" disabled={submitting || !email || !password} className="btn-primary flex h-12 w-full items-center justify-center rounded-xl text-[15px] font-medium">
              {submitting ? <Loader2 className="size-5 animate-spin" /> : 'Sign in'}
            </button>
          </form>

          {DEMO_EMAIL && DEMO_PASSWORD && (
            <DemoAccount
              email={DEMO_EMAIL}
              password={DEMO_PASSWORD}
              onUse={() => {
                setEmail(DEMO_EMAIL)
                setPassword(DEMO_PASSWORD)
                setError(null)
              }}
            />
          )}

          <p className="mt-6 text-center text-[13px] text-label-2">
            Need access? <span className="font-semibold text-label">Contact your administrator</span>
          </p>
        </div>
      </section>
    </main>
  )
}

function DemoAccount({ email, password, onUse }: { email: string; password: string; onUse: () => void }) {
  return (
    <section aria-label="Demo account" className="mt-5 rounded-xl border border-dashed border-black/15 bg-black/[0.02] p-3.5 dark:border-white/15 dark:bg-white/[0.03]">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[13px] font-semibold">
          <KeyRound className="size-4 text-label-2" /> Demo account
        </p>
        <button
          type="button"
          onClick={onUse}
          className="rounded-lg border border-black/10 bg-white px-2.5 py-1 text-[12px] font-semibold shadow-sm transition hover:bg-black/[0.04] dark:border-white/12 dark:bg-white/[0.08] dark:hover:bg-white/[0.12]"
        >
          Fill in
        </button>
      </div>
      <dl className="mt-2.5 space-y-1 text-[13px]">
        <CopyRow label="Email" value={email} />
        <CopyRow label="Password" value={password} />
      </dl>
    </section>
  )
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }
  return (
    <div className="flex items-center gap-3">
      <dt className="w-[68px] shrink-0 text-label-2">{label}</dt>
      <dd className="min-w-0 flex-1 truncate font-mono text-[12.5px]">{value}</dd>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
        className="flex size-7 shrink-0 items-center justify-center rounded-md text-label-3 transition hover:bg-black/[0.05] hover:text-label dark:hover:bg-white/[0.08]"
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </button>
    </div>
  )
}

// Black-and-white sign-in: neutral focus ring rather than the app's blue accent.
const INPUT =
  'h-11 w-full rounded-[10px] border border-black/10 bg-white px-3.5 text-[14px] text-label placeholder:text-label-3 transition focus:border-[#111] focus:bg-white focus:outline-none focus:ring-4 focus:ring-black/10 dark:border-white/12 dark:bg-white/[0.06] dark:focus:border-white/60 dark:focus:bg-white/[0.09] dark:focus:ring-white/10'
