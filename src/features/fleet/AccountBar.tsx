import { Loader2, LogOut } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/context'

/** "ops.lead@company.com" → "Ops Lead" */
function displayName(email: string) {
  const local = email.split('@')[0] ?? ''
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ')
}

/** Signed-in user and a clearly labelled way out, in a small card at the foot of the fleet panel. */
export function AccountBar() {
  const { session, signOut } = useAuth()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)
  const email = session?.user.email ?? ''
  const name = displayName(email)

  return (
    <footer className="px-3 pb-3 pt-1">
      <div className="glass-edge flex items-center gap-3 rounded-2xl bg-surface-strong px-3 py-2.5">
        <span aria-hidden className="relative shrink-0">
          <span className="flex size-10 items-center justify-center rounded-full bg-gradient-to-br from-[#3a3c43] to-[#0c0d10] text-[15px] font-semibold uppercase text-white ring-1 ring-black/10 dark:from-[#f4f4f5] dark:to-[#a1a1aa] dark:text-[#0c0d10]">
            {name.charAt(0) || '?'}
          </span>
          <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-moving ring-2 ring-[var(--surface-strong)]" title="Signed in" />
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[14px] font-semibold">{name}</span>
          <span className="block truncate text-[12px] text-label-2" title={email}>
            Operations · {email}
          </span>
        </span>
        <button
          onClick={async () => {
            setLeaving(true)
            await signOut()
            navigate('/login', { replace: true, viewTransition: true })
          }}
          disabled={leaving}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 text-[12px] font-semibold text-label-2 transition hover:border-critical/30 hover:bg-critical/10 hover:text-critical-ink active:scale-95 disabled:opacity-60"
        >
          {leaving ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}
          Sign out
        </button>
      </div>
    </footer>
  )
}
