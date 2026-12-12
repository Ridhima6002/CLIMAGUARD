import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { DayNightMode, OperatingMode, City, SimulationState } from '@/types'
import { DEFAULT_CITY } from '@/lib/constants'
import { isNightTime } from '@/lib/utils'

interface AppState {
  // Theme
  dayNightMode: DayNightMode
  resolvedTheme: 'day' | 'night'
  setDayNightMode: (mode: DayNightMode) => void
  refreshResolvedTheme: () => void

  // Operating mode
  operatingMode: OperatingMode
  setOperatingMode: (mode: OperatingMode) => void

  // City
  selectedCity: City
  setSelectedCity: (city: City) => void

  // Simulation
  simulation: SimulationState
  setSimulation: (simulation: Partial<SimulationState>) => void
  resetSimulation: () => void

  // UI state
  isSidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  activeMapLayer: 'flood' | 'heat' | 'incidents' | 'facilities'
  setActiveMapLayer: (layer: 'flood' | 'heat' | 'incidents' | 'facilities') => void
}

const DEFAULT_SIMULATION: SimulationState = {
  isActive: false,
  status: 'idle',
  scenario: undefined,
  startedAt: undefined,
  pausedAt: undefined,
  elapsedSeconds: 0,
  simulatedRiskOverrides: {},
  simulatedAlerts: [],
  simulatedIncidents: [],
}

function getResolvedTheme(mode: DayNightMode): 'day' | 'night' {
  if (mode === 'day') return 'day'
  if (mode === 'night') return 'night'
  return isNightTime() ? 'night' : 'day'
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Theme
      dayNightMode: 'auto',
      resolvedTheme: getResolvedTheme('auto'),
      setDayNightMode: (mode) => {
        const resolved = getResolvedTheme(mode)
        set({ dayNightMode: mode, resolvedTheme: resolved })
        // Apply to document class for Tailwind dark mode
        if (resolved === 'night') {
          document.documentElement.classList.add('dark')
        } else {
          document.documentElement.classList.remove('dark')
        }
      },
      refreshResolvedTheme: () => {
        const { dayNightMode } = get()
        if (dayNightMode === 'auto') {
          const resolved = getResolvedTheme('auto')
          set({ resolvedTheme: resolved })
          if (resolved === 'night') {
            document.documentElement.classList.add('dark')
          } else {
            document.documentElement.classList.remove('dark')
          }
        }
      },

      // Operating mode
      operatingMode: 'realtime',
      setOperatingMode: (mode) => set({ operatingMode: mode }),

      // City
      selectedCity: { ...DEFAULT_CITY, isActive: true } as City,
      setSelectedCity: (city) => set({ selectedCity: city }),

      // Simulation
      simulation: DEFAULT_SIMULATION,
      setSimulation: (partial) =>
        set((state) => ({ simulation: { ...state.simulation, ...partial } })),
      resetSimulation: () => set({ simulation: DEFAULT_SIMULATION }),

      // UI
      isSidebarOpen: false,
      setSidebarOpen: (open) => set({ isSidebarOpen: open }),
      activeMapLayer: 'flood',
      setActiveMapLayer: (layer) => set({ activeMapLayer: layer }),
    }),
    {
      name: 'climaguard-app',
      version: 1,
      // Validate persisted values so stale/corrupt localStorage can't break startup.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Pick<AppState, 'dayNightMode' | 'selectedCity'>>
        const mode = p.dayNightMode
        const validMode = mode === 'day' || mode === 'night' || mode === 'auto'
        const city = p.selectedCity
        const validCity = !!city && typeof city === 'object'
          && typeof city.name === 'string'
          && Number.isFinite(city.coordinates?.lat) && Number.isFinite(city.coordinates?.lng)
        return {
          ...current,
          ...(validMode ? { dayNightMode: mode, resolvedTheme: getResolvedTheme(mode) } : {}),
          ...(validCity ? { selectedCity: city } : {}),
        }
      },
      migrate: (persisted) => persisted as AppState,
      partialize: (state) => ({
        dayNightMode: state.dayNightMode,
        selectedCity: state.selectedCity,
      }),
    }
  )
)
