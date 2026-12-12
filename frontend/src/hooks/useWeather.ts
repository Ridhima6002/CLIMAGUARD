/**
 * useWeather — fetches weather for the CURRENTLY SELECTED LOCATION.
 * Automatically re-fetches when the user changes their location.
 */
import { useQuery } from '@tanstack/react-query'
import { fetchWeather, isWeatherDataStale } from '@/services/weatherService'
import { useLocationStore } from '@/stores/locationStore'
import type { WeatherData } from '@/types'

interface UseWeatherOptions {
  /** Override coordinates (for pages that manage their own location) */
  lat?: number
  lng?: number
  refetchIntervalMs?: number
}

export function useWeather(options: UseWeatherOptions = {}) {
  // Use the global selected location by default
  const { location } = useLocationStore()

  const lat = options.lat ?? location.lat
  const lng = options.lng ?? location.lng
  const refetchIntervalMs = options.refetchIntervalMs ?? 10 * 60 * 1000

  return useQuery<WeatherData, Error>({
    queryKey: ['weather', lat, lng],
    queryFn: () => fetchWeather({ lat, lng }),
    refetchInterval: refetchIntervalMs,
    staleTime: 5 * 60 * 1000,
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30000),
    select: (data) => ({
      ...data,
      observation: {
        ...data.observation,
        isStale: isWeatherDataStale(data.fetchedAt),
      },
    }),
  })
}
