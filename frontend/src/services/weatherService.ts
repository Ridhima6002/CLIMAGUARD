// =============================================================================
// CLIMAGUARD — Open-Meteo Weather Service
// Data source: https://open-meteo.com (free, no API key required for basic use)
// Architecture supports future IMD and other source adapters
// =============================================================================

import type {
  WeatherData,
  WeatherObservation,
  WeatherForecastHour,
  WeatherForecastDay,
  DataSourceStatus,
} from '@/types'
import { OPEN_METEO_CONFIG, DEFAULT_CITY } from '@/lib/constants'
import { wmoCodeToCondition } from '@/lib/utils'

interface FetchWeatherOptions {
  lat?: number
  lng?: number
}

// Open-Meteo raw response shapes (partial — only fields we use)
interface OpenMeteoCurrentWeather {
  time: string
  temperature_2m: number
  apparent_temperature: number
  relative_humidity_2m: number
  wind_speed_10m: number
  wind_direction_10m: number
  precipitation: number
  rain: number
  weather_code: number
  surface_pressure: number
  cloud_cover: number
  visibility: number
  is_day: number
  uv_index: number
  dew_point_2m: number
}

interface OpenMeteoHourly {
  time: string[]
  temperature_2m: number[]
  precipitation: number[]
  precipitation_probability: number[]
  weather_code: number[]
  wind_speed_10m: number[]
}

interface OpenMeteoDaily {
  time: string[]
  temperature_2m_max: number[]
  temperature_2m_min: number[]
  precipitation_sum: number[]
  precipitation_probability_max: number[]
  weather_code: number[]
  sunrise: string[]
  sunset: string[]
}

interface OpenMeteoResponse {
  latitude: number
  longitude: number
  timezone: string
  current: OpenMeteoCurrentWeather
  current_units: Record<string, string>
  hourly: OpenMeteoHourly
  daily: OpenMeteoDaily
}

// -----------------------------------------------------------------------------
// Fetch current weather + forecast from Open-Meteo
// -----------------------------------------------------------------------------
export async function fetchWeather(options: FetchWeatherOptions = {}): Promise<WeatherData> {
  const lat = options.lat ?? DEFAULT_CITY.coordinates.lat
  const lng = options.lng ?? DEFAULT_CITY.coordinates.lng

  const params = new URLSearchParams({
    latitude: lat.toString(),
    longitude: lng.toString(),
    current: OPEN_METEO_CONFIG.currentVariables.join(','),
    hourly: OPEN_METEO_CONFIG.hourlyVariables.join(','),
    daily: OPEN_METEO_CONFIG.dailyVariables.join(','),
    timezone: OPEN_METEO_CONFIG.timezone,
    forecast_days: OPEN_METEO_CONFIG.forecastDays.toString(),
    past_days: OPEN_METEO_CONFIG.pastDays.toString(),
  })

  const url = `${OPEN_METEO_CONFIG.baseUrl}/forecast?${params}`
  const fetchedAt = new Date().toISOString()

  let raw: OpenMeteoResponse
  let isAvailable = true
  let errorMessage: string | undefined

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10000), // 10 second timeout
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    raw = await response.json() as OpenMeteoResponse
  } catch (err) {
    isAvailable = false
    errorMessage = err instanceof Error ? err.message : 'Unknown error'
    throw new WeatherFetchError(
      `Weather data unavailable: ${errorMessage}. Last known data may be shown.`,
      errorMessage
    )
  }

  const sourceStatus: DataSourceStatus = {
    id: 'open-meteo',
    name: 'Open-Meteo',
    category: 'weather',
    isAvailable,
    lastSuccessfulFetch: fetchedAt,
    lastAttempt: fetchedAt,
    errorMessage,
    freshnessMinutes: 15,
    isStale: false,
  }

  const observation = parseObservation(raw, fetchedAt)
  const hourlyForecast = parseHourlyForecast(raw.hourly)
  const dailyForecast = parseDailyForecast(raw.daily)

  return {
    observation,
    hourlyForecast,
    dailyForecast,
    fetchedAt,
    sourceStatus,
  }
}

// -----------------------------------------------------------------------------
// Parse current observation
// -----------------------------------------------------------------------------
function parseObservation(raw: OpenMeteoResponse, _fetchedAt: string): WeatherObservation {
  const c = raw.current
  const condition = wmoCodeToCondition(c.weather_code)
  const isExtremeHeat = c.temperature_2m >= 40 || c.apparent_temperature >= 42

  return {
    temperature: c.temperature_2m,
    feelsLike: c.apparent_temperature,
    humidity: c.relative_humidity_2m,
    windSpeed: c.wind_speed_10m,
    windDirection: c.wind_direction_10m,
    precipitation: c.precipitation,
    precipitation24h: 0, // derived from hourly
    weatherCode: c.weather_code,
    weatherCondition: isExtremeHeat ? 'extreme_heat' : condition,
    pressure: c.surface_pressure,
    uvIndex: c.uv_index,
    visibility: c.visibility / 1000, // m to km
    cloudCover: c.cloud_cover,
    dewPoint: c.dew_point_2m,
    sunrise: raw.daily.sunrise[0] ?? '',
    sunset: raw.daily.sunset[0] ?? '',
    observedAt: c.time,
    isStale: false,
    source: 'Open-Meteo',
  }
}

// -----------------------------------------------------------------------------
// Parse hourly forecast
// -----------------------------------------------------------------------------
function parseHourlyForecast(hourly: OpenMeteoHourly): WeatherForecastHour[] {
  const now = new Date()
  const results: WeatherForecastHour[] = []

  for (let i = 0; i < hourly.time.length; i++) {
    const time = new Date(hourly.time[i])
    // Only return future hours within next 48h
    if (time <= now) continue
    if (time > new Date(now.getTime() + 48 * 60 * 60 * 1000)) break

    results.push({
      time: hourly.time[i],
      temperature: hourly.temperature_2m[i],
      precipitation: hourly.precipitation[i],
      precipitationProbability: hourly.precipitation_probability[i] ?? 0,
      weatherCode: hourly.weather_code[i],
      windSpeed: hourly.wind_speed_10m[i],
    })
  }

  return results
}

// -----------------------------------------------------------------------------
// Parse daily forecast
// -----------------------------------------------------------------------------
function parseDailyForecast(daily: OpenMeteoDaily): WeatherForecastDay[] {
  return daily.time.map((time, i) => ({
    date: time,
    tempMax: daily.temperature_2m_max[i],
    tempMin: daily.temperature_2m_min[i],
    precipitationSum: daily.precipitation_sum[i],
    precipitationProbabilityMax: daily.precipitation_probability_max[i] ?? 0,
    weatherCode: daily.weather_code[i],
    sunrise: daily.sunrise[i],
    sunset: daily.sunset[i],
  }))
}

// -----------------------------------------------------------------------------
// Custom error class
// -----------------------------------------------------------------------------
export class WeatherFetchError extends Error {
  constructor(
    message: string,
    public readonly cause?: string
  ) {
    super(message)
    this.name = 'WeatherFetchError'
  }
}

// -----------------------------------------------------------------------------
// Stale data detection
// -----------------------------------------------------------------------------
export function isWeatherDataStale(fetchedAt: string, thresholdMinutes = 15): boolean {
  const fetchTime = new Date(fetchedAt).getTime()
  const now = Date.now()
  return (now - fetchTime) / 60000 > thresholdMinutes
}

// -----------------------------------------------------------------------------
// Wind direction label
// -----------------------------------------------------------------------------
export function windDirectionLabel(degrees: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
  const index = Math.round(((degrees % 360) / 360) * 16) % 16
  return dirs[index]
}
