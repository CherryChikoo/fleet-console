import { createBrowserRouter, Navigate } from 'react-router'
import { LoginPage } from './auth/LoginPage'
import { RequireAuth } from './auth/RequireAuth'
import { NotFound } from './components/NotFound'
import { FullScreenSpinner } from './components/ui'

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    hydrateFallbackElement: <FullScreenSpinner />,
    children: [
      { index: true, element: <Navigate to="/fleet" replace /> },
      // One screen; the URL holds the selection (/fleet/:vehicleId/trips/:tripId) so views
      // can be shared and the Back button works. Loaded lazily so the login page stays light.
      {
        path: '/fleet/:vehicleId?/:tripSegment?/:tripId?',
        lazy: async () => ({ Component: (await import('./features/fleet/FleetPage')).FleetPage }),
      },
    ],
  },
  { path: '*', element: <NotFound /> },
])
