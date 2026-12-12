/**
 * CLIMAGUARD GPS Location Hook
 *
 * Handles the full GPS permission and detection flow.
 *
 * PRIVACY RULES:
 * - Never calls navigator.geolocation until the user explicitly triggers it.
 * - Does not poll or continuously track.
 * - Only resolves to city-level after reverse geocoding.
 */
import { useCallback } from 'react'
import { useLocationStore } from '@/stores/locationStore'
import { reverseGeocode } from '@/services/geocodingService'
import type { ResolvedLocation } from '@/stores/locationStore'

export function useGpsLocation() {
  const { gpsPermission, gpsError, setLocation, setGpsPermission } = useLocationStore()

  /**
   * Request GPS permission and detect location.
   * Only call this in direct response to a user action (button click).
   */
  const requestGpsLocation = useCallback(async () => {
    if (!navigator.geolocation) {
      setGpsPermission('unavailable', 'Your browser does not support location detection.')
      return
    }

    setGpsPermission('requesting')

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        setGpsPermission('detecting')

        const { latitude, longitude, accuracy } = position.coords

        try {
          const geocoded = await reverseGeocode(latitude, longitude)

          const resolved: ResolvedLocation = {
            lat: latitude,
            lng: longitude,
            city: geocoded.city,
            state: geocoded.state,
            country: geocoded.country,
            countryCode: geocoded.countryCode,
            timezone: geocoded.timezone,
            source: 'gps',
            resolvedAt: new Date().toISOString(),
            isApproximate: geocoded.city.includes('°'),  // fallback coordinate display
          }

          setLocation(resolved)
          setGpsPermission('success')
        } catch {
          // Geocoding failed — use raw coordinates as location name
          const resolved: ResolvedLocation = {
            lat: latitude,
            lng: longitude,
            city: `${latitude.toFixed(4)}°N, ${Math.abs(longitude).toFixed(4)}°${longitude >= 0 ? 'E' : 'W'}`,
            state: '',
            country: '',
            countryCode: '',
            timezone: 'UTC',
            source: 'gps',
            resolvedAt: new Date().toISOString(),
            isApproximate: true,
          }
          setLocation(resolved)
          setGpsPermission('success')
        }
      },
      (error) => {
        switch (error.code) {
          case error.PERMISSION_DENIED:
            setGpsPermission('denied', 'Location access was denied. You can select a city manually.')
            break
          case error.POSITION_UNAVAILABLE:
            setGpsPermission('unavailable', 'Location information is unavailable right now.')
            break
          case error.TIMEOUT:
            setGpsPermission('timeout', 'Location request timed out. Please try again.')
            break
          default:
            setGpsPermission('denied', 'An unknown error occurred.')
        }
      },
      {
        enableHighAccuracy: false,  // city-level accuracy is sufficient
        timeout: 12000,
        maximumAge: 5 * 60 * 1000, // accept cached position up to 5 min old
      }
    )
  }, [setGpsPermission, setLocation])

  /**
   * Check current browser permission state without requesting it.
   * Returns 'prompt' | 'granted' | 'denied' | 'unsupported'
   */
  const checkPermissionState = useCallback(async (): Promise<string> => {
    if (!navigator.permissions) return 'unsupported'
    try {
      const result = await navigator.permissions.query({ name: 'geolocation' })
      return result.state  // 'prompt' | 'granted' | 'denied'
    } catch {
      return 'unsupported'
    }
  }, [])

  return {
    gpsPermission,
    gpsError,
    isLoading: gpsPermission === 'requesting' || gpsPermission === 'detecting',
    hasLocation: gpsPermission === 'success',
    isDenied: gpsPermission === 'denied' || gpsPermission === 'revoked',
    requestGpsLocation,
    checkPermissionState,
  }
}
