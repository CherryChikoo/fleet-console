import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import 'maplibre-gl/dist/maplibre-gl.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { SetupNotice } from './components/SetupNotice'
import './index.css'
import './lib/theme'
import { isSupabaseConfigured } from './lib/supabase'
import { MAP_STYLES } from './features/map/styles'
import { router } from './router'

// Start the slow downloads straight away, in parallel with the sign-in check, instead of
// after it: the dashboard code (mostly the map engine) and the map style for this theme.
if (location.pathname !== '/login') {
  void import('./features/fleet/FleetPage')
  void import('./features/map/FleetMap')
}
document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href: MAP_STYLES.light }))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: 2, refetchOnWindowFocus: true },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isSupabaseConfigured ? (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>
    ) : (
      <SetupNotice />
    )}
  </StrictMode>,
)
