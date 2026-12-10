/** Shown instead of the app when the Supabase env vars are missing, rather than a blank page. */
export function SetupNotice() {
  return (
    <main className="flex h-full items-center justify-center p-6">
      <div className="max-w-md rounded-2xl glass p-6">
        <h1 className="font-semibold">Supabase isn’t configured</h1>
        <p className="mt-2 text-sm text-label-2">
          Copy <code className="rounded bg-fill px-1">.env.example</code> to{' '}
          <code className="rounded bg-fill px-1">.env.local</code>, set{' '}
          <code className="rounded bg-fill px-1">VITE_SUPABASE_URL</code> and{' '}
          <code className="rounded bg-fill px-1">VITE_SUPABASE_ANON_KEY</code>, then restart the dev server.
        </p>
      </div>
    </main>
  )
}
