import { Link } from 'react-router'

export function NotFound() {
  return (
    <main className="flex h-full flex-col items-center justify-center gap-2 text-center">
      <p className="text-sm font-medium text-label">This page doesn’t exist.</p>
      <Link to="/fleet" className="text-sm font-medium text-accent">
        Back to the fleet
      </Link>
    </main>
  )
}
