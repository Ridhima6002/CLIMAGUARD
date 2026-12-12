import { Routes, Route, useLocation } from 'react-router-dom'
import { useTheme } from '@/hooks/useTheme'
import { AppLayout } from '@/components/layout/AppLayout'
import { LocationPicker } from '@/components/location/LocationPicker'
import { ErrorBoundary } from '@/components/ErrorBoundary'

// Public pages
import { LandingPage }        from '@/pages/LandingPage'
import { LoginPage }           from '@/pages/LoginPage'
import { CitizenPortalPage }   from '@/pages/CitizenPortalPage'
import { IncidentSubmitPage }  from '@/pages/IncidentSubmitPage'

// Operational platform (inside AppLayout)
import { DashboardPage }       from '@/pages/DashboardPage'
import { MapPage }             from '@/pages/MapPage'
import { AlertsPage }          from '@/pages/AlertsPage'
import { FacilitiesPage }      from '@/pages/FacilitiesPage'
import { IncidentsPage }       from '@/pages/IncidentsPage'
import { IncidentDetailPage }  from '@/pages/IncidentDetailPage'
import { RespondersPage }      from '@/pages/RespondersPage'
import { SimulationPage }      from '@/pages/SimulationPage'
import { AnalyticsPage }       from '@/pages/AnalyticsPage'
import { AssistantPage }       from '@/pages/AssistantPage'
import { SettingsPage }        from '@/pages/SettingsPage'

import { NotFoundPage }        from '@/pages/NotFoundPage'

export default function App() {
  useTheme() // apply day/night class on mount
  const { pathname } = useLocation()

  return (
    <>
      {/* Global location picker modal — renders over all pages.
          Isolated so a picker failure can never blank the page underneath. */}
      <ErrorBoundary variant="silent" name="Location picker">
        <LocationPicker />
      </ErrorBoundary>

      {/* Route-level boundary: a crashing page shows a recovery card and
          resets automatically when the user navigates elsewhere. */}
      <ErrorBoundary variant="app" name="Page" resetKeys={[pathname]}>
      <Routes>
      {/* ── Public (no auth required) ───────────────────────────── */}
      <Route path="/"                  element={<LandingPage />} />
      <Route path="/login"             element={<LoginPage />} />
      <Route path="/portal"            element={<CitizenPortalPage />} />
      <Route path="/incidents/submit"  element={<IncidentSubmitPage />} />

      {/* ── Operational platform (AppLayout sidebar) ────────────── */}
      {/* AppLayout handles auth redirect for protected pages       */}
      <Route element={<AppLayout />}>
        {/* Phase 1 */}
        <Route path="/dashboard"       element={<DashboardPage />} />

        {/* Phase 3 */}
        <Route path="/map"             element={<MapPage />} />
        <Route path="/alerts"          element={<AlertsPage />} />
        <Route path="/facilities"      element={<FacilitiesPage />} />

        {/* Phase 4 */}
        <Route path="/incidents"       element={<IncidentsPage />} />
        <Route path="/incidents/:id"   element={<IncidentDetailPage />} />
        <Route path="/responders"      element={<RespondersPage />} />

        {/* Phase 5 */}
        <Route path="/simulation"      element={<SimulationPage />} />

        {/* Phase 6 */}
        <Route path="/analytics"       element={<AnalyticsPage />} />
        <Route path="/assistant"       element={<AssistantPage />} />

        {/* Phase 7 */}
        <Route path="/settings"        element={<SettingsPage />} />
      </Route>

      {/* 404 */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
      </ErrorBoundary>
    </>
  )
}
