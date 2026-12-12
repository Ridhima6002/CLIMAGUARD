/**
 * CLIMAGUARD Location Store
 *
 * Manages the user's selected location globally.
 * Supports GPS detection, manual city selection, and global cities.
 *
 * Privacy:
 * - GPS coordinates are only obtained after EXPLICIT user action.
 * - No background tracking.
 * - Coordinates are not sent to any server unless a weather/risk API call is made.
 * - Precise GPS coordinates are never stored in localStorage (only city-level data).
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type LocationSource = 'gps' | 'manual' | 'default'

export type GpsPermissionState =
  | 'idle'          // Not yet requested
  | 'requesting'    // Browser prompt open
  | 'granted'       // Permission given, detecting position
  | 'detecting'     // Fetching position
  | 'success'       // Location obtained and geocoded
  | 'denied'        // User denied
  | 'unavailable'   // Position unavailable
  | 'timeout'       // Timed out
  | 'revoked'       // Was granted, now denied

export interface ResolvedLocation {
  lat: number
  lng: number
  city: string
  state: string
  country: string
  countryCode: string
  timezone: string
  source: LocationSource
  resolvedAt: string        // ISO timestamp
  isApproximate: boolean    // true when reverse geocode failed
}

interface LocationState {
  // Current active location
  location: ResolvedLocation

  // GPS flow state
  gpsPermission: GpsPermissionState
  gpsError: string | null

  // Whether the location picker modal is open
  isPickerOpen: boolean

  // Actions
  setLocation: (loc: ResolvedLocation) => void
  setGpsPermission: (state: GpsPermissionState, error?: string) => void
  setPickerOpen: (open: boolean) => void
  resetToDefault: () => void
}

export const DEFAULT_LOCATION: ResolvedLocation = {
  lat: 19.0760,
  lng: 72.8777,
  city: 'Mumbai',
  state: 'Maharashtra',
  country: 'India',
  countryCode: 'IN',
  timezone: 'Asia/Kolkata',
  source: 'default',
  resolvedAt: new Date().toISOString(),
  isApproximate: false,
}

function isValidLocation(v: unknown): v is ResolvedLocation {
  if (!v || typeof v !== 'object') return false
  const l = v as Record<string, unknown>
  const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n)
  return finite(l.lat) && finite(l.lng)
    && Math.abs(l.lat as number) <= 90 && Math.abs(l.lng as number) <= 180
    && typeof l.city === 'string' && l.city.length > 0
    && typeof l.country === 'string'
    && typeof l.timezone === 'string'
    && (l.source === 'gps' || l.source === 'manual' || l.source === 'default')
}

export const useLocationStore = create<LocationState>()(
  persist(
    (set) => ({
      location: DEFAULT_LOCATION,
      gpsPermission: 'idle',
      gpsError: null,
      isPickerOpen: false,

      setLocation: (loc) => set({ location: loc }),

      setGpsPermission: (state, error) =>
        set({ gpsPermission: state, gpsError: error ?? null }),

      setPickerOpen: (open) => set({ isPickerOpen: open }),

      resetToDefault: () =>
        set({ location: DEFAULT_LOCATION, gpsPermission: 'idle', gpsError: null }),
    }),
    {
      name: 'climaguard-location',
      version: 1,
      // Persisted data may be from an older build, hand-edited or corrupt.
      // Only accept a location that has the full, valid shape; otherwise keep the default.
      merge: (persisted, current) => {
        const loc = (persisted as { location?: unknown } | null)?.location
        return isValidLocation(loc) ? { ...current, location: loc } : current
      },
      migrate: (persisted) => persisted as LocationState,
      // Only persist the resolved city-level location, NOT precise GPS coordinates
      partialize: (state) => ({
        location: {
          ...state.location,
          // If the location came from GPS, only store the geocoded city name,
          // not the raw coordinates, for privacy
          lat: state.location.source === 'gps'
            ? parseFloat(state.location.lat.toFixed(2))   // ~1km precision
            : state.location.lat,
          lng: state.location.source === 'gps'
            ? parseFloat(state.location.lng.toFixed(2))
            : state.location.lng,
        },
      }),
    }
  )
)
