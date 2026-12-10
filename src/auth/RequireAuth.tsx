import { Navigate, Outlet, useLocation } from 'react-router'
import { FullScreenSpinner } from '../components/ui'
import { useAuth } from './context'

/**
 * Keeps signed-out users away from the dashboard. This is the UX layer only:
 * the data itself is protected by Row Level Security in the database.
 */
export function RequireAuth() {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenSpinner />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}
