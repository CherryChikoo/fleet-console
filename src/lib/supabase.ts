import { createClient, type SupportedStorage } from '@supabase/supabase-js'
import type { Database } from '../types/database'

const projectUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
/**
 * Optional same-origin path that the host forwards to Supabase (vercel.json: /sb/* → the project).
 * The browser then never contacts *.supabase.co directly, which some ISPs and blockers refuse.
 */
const proxyPath = import.meta.env.VITE_SUPABASE_PROXY as string | undefined
// Anything but a plain path ("/sb") is ignored, so a bad value can't take the app down.
const url = projectUrl && proxyPath?.startsWith('/') ? `${window.location.origin}${proxyPath.replace(/\/$/, '')}` : projectUrl

/** False when the env vars are missing; the app renders setup instructions instead of crashing. */
export const isSupabaseConfigured = Boolean(url && anonKey)

const REMEMBER_KEY = 'fleet-console.remember'

const safe = <T,>(fn: () => T, fallback: T): T => {
  try {
    return fn()
  } catch {
    return fallback
  }
}

/**
 * "Remember me": the session lives in localStorage (survives restarts) or sessionStorage
 * (ends when the browser closes). Reads check both so an existing session is always found.
 */
export function setRememberMe(remember: boolean) {
  safe(() => localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0'), undefined)
}
export const getRememberMe = () => safe(() => localStorage.getItem(REMEMBER_KEY) !== '0', true)

const sessionStore: SupportedStorage = {
  getItem: (key) => safe(() => localStorage.getItem(key) ?? sessionStorage.getItem(key), null),
  setItem: (key, value) =>
    safe(() => {
      const [keep, drop] = getRememberMe() ? [localStorage, sessionStorage] : [sessionStorage, localStorage]
      keep.setItem(key, value)
      drop.removeItem(key)
    }, undefined),
  removeItem: (key) =>
    safe(() => {
      localStorage.removeItem(key)
      sessionStorage.removeItem(key)
    }, undefined),
}

const REQUEST_TIMEOUT_MS = 12_000

/** fetch with a deadline: a stalled request (common on mobile networks) fails fast and is retried. */
const fetchWithTimeout: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout })
}

export const supabase = createClient<Database>(url ?? 'http://localhost', anonKey ?? 'missing-key', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storage: sessionStore,
    // Named after the project, not the (possibly proxied) URL, so sessions survive either way.
    storageKey: projectUrl ? `sb-${new URL(projectUrl).hostname.split('.')[0]}-auth-token` : undefined,
  },
  global: { fetch: fetchWithTimeout },
})
