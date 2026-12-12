/**
 * CLIMAGUARD Geocoding Service
 *
 * Uses Open-Meteo Geocoding API (free, no API key).
 * Supports:
 *  - Forward geocoding: city name → coordinates
 *  - Reverse geocoding: coordinates → city name
 *
 * No coordinates are sent to any server before the user explicitly requests them.
 */

export interface GeocodedCity {
  id: number
  name: string
  latitude: number
  longitude: number
  country: string
  countryCode: string
  admin1?: string       // State / region
  admin2?: string       // District
  timezone: string
  population?: number
  elevation?: number
}

// ── Forward geocoding: search cities by name ──────────────────────────────────
export async function searchCities(query: string, limit = 10): Promise<GeocodedCity[]> {
  if (query.trim().length < 2) return []

  const params = new URLSearchParams({
    name: query.trim(),
    count: limit.toString(),
    language: 'en',
    format: 'json',
  })

  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?${params}`,
      { signal: AbortSignal.timeout(8000) }
    )
    if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`)
    const data = await res.json()
    return (data.results ?? []) as GeocodedCity[]
  } catch (err) {
    console.warn('Geocoding search failed:', err)
    return []
  }
}

// ── Reverse geocoding: coordinates → city ────────────────────────────────────
// Open-Meteo doesn't provide reverse geocoding, so we use the Nominatim API
// (OpenStreetMap-based, free, attribution required).
export interface ReverseGeoResult {
  city: string
  state: string
  country: string
  countryCode: string
  timezone: string
  displayName: string
}

export async function reverseGeocode(lat: number, lng: number): Promise<ReverseGeoResult> {
  try {
    // Use Nominatim (OpenStreetMap) for reverse geocoding
    const params = new URLSearchParams({
      lat: lat.toString(),
      lon: lng.toString(),
      format: 'json',
      zoom: '10',
      addressdetails: '1',
    })

    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?${params}`,
      {
        headers: { 'User-Agent': 'CLIMAGUARD/1.0 (climate-intelligence-platform)' },
        signal: AbortSignal.timeout(8000),
      }
    )

    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`)
    const data = await res.json()

    const address = data.address ?? {}
    const city =
      address.city ||
      address.town ||
      address.village ||
      address.municipality ||
      address.county ||
      'Unknown location'

    const state = address.state || address.region || ''
    const country = address.country || ''
    const countryCode = (address.country_code || '').toUpperCase()

    // Determine timezone from coordinates using the Open-Meteo forecast endpoint
    // (it returns timezone in the response metadata)
    const timezone = await getTimezoneForCoords(lat, lng)

    return { city, state, country, countryCode, timezone, displayName: data.display_name ?? `${lat.toFixed(4)}, ${lng.toFixed(4)}` }
  } catch (err) {
    console.warn('Reverse geocoding failed:', err)
    // Fallback: return coordinates as city name
    return {
      city: `${lat.toFixed(4)}°N, ${Math.abs(lng).toFixed(4)}°${lng >= 0 ? 'E' : 'W'}`,
      state: '',
      country: '',
      countryCode: '',
      timezone: 'UTC',
      displayName: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    }
  }
}

// ── Get timezone from Open-Meteo (free, reliable) ────────────────────────────
async function getTimezoneForCoords(lat: number, lng: number): Promise<string> {
  try {
    const params = new URLSearchParams({
      latitude: lat.toString(),
      longitude: lng.toString(),
      timezone: 'auto',
      current: 'temperature_2m',   // minimal field — we just want the timezone metadata
    })
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return 'UTC'
    const data = await res.json()
    return data.timezone ?? 'UTC'
  } catch {
    return 'UTC'
  }
}

// ── Parse coordinates from string ────────────────────────────────────────────
export function parseCoordinateString(input: string): { lat: number; lng: number } | null {
  // Formats: "19.0760, 72.8777" or "19.0760 72.8777" or "19.076°N 72.877°E"
  const clean = input.trim().replace(/°[NnSs]?\s*/g, ' ').replace(/°[EeWw]?\s*/g, ' ')
  const parts = clean.split(/[\s,]+/).filter(Boolean)

  if (parts.length < 2) return null

  const lat = parseFloat(parts[0])
  const lng = parseFloat(parts[1])

  if (isNaN(lat) || isNaN(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null

  return { lat, lng }
}

// ── Featured / curated locations ─────────────────────────────────────────────
export const FEATURED_LOCATIONS: Array<GeocodedCity & { section: string }> = [
  // India
  { id: 1, section: 'India', name: 'Mumbai',    admin1: 'Maharashtra',    country: 'India', countryCode: 'IN', latitude: 19.0760, longitude: 72.8777, timezone: 'Asia/Kolkata' },
  { id: 2, section: 'India', name: 'Guwahati',  admin1: 'Assam',          country: 'India', countryCode: 'IN', latitude: 26.1445, longitude: 91.7362, timezone: 'Asia/Kolkata' },
  { id: 3, section: 'India', name: 'Gangtok',   admin1: 'Sikkim',         country: 'India', countryCode: 'IN', latitude: 27.3314, longitude: 88.6138, timezone: 'Asia/Kolkata' },
  { id: 4, section: 'India', name: 'Delhi',     admin1: 'Delhi',          country: 'India', countryCode: 'IN', latitude: 28.6139, longitude: 77.2090, timezone: 'Asia/Kolkata' },
  { id: 5, section: 'India', name: 'Chennai',   admin1: 'Tamil Nadu',     country: 'India', countryCode: 'IN', latitude: 13.0827, longitude: 80.2707, timezone: 'Asia/Kolkata' },
  { id: 6, section: 'India', name: 'Bengaluru', admin1: 'Karnataka',      country: 'India', countryCode: 'IN', latitude: 12.9716, longitude: 77.5946, timezone: 'Asia/Kolkata' },
  { id: 7, section: 'India', name: 'Kolkata',   admin1: 'West Bengal',    country: 'India', countryCode: 'IN', latitude: 22.5726, longitude: 88.3639, timezone: 'Asia/Kolkata' },
  { id: 8, section: 'India', name: 'Hyderabad', admin1: 'Telangana',      country: 'India', countryCode: 'IN', latitude: 17.3850, longitude: 78.4867, timezone: 'Asia/Kolkata' },
  // International
  { id: 9,  section: 'International', name: 'Dhaka',     admin1: '',                     country: 'Bangladesh', countryCode: 'BD', latitude: 23.8103, longitude: 90.4125, timezone: 'Asia/Dhaka' },
  { id: 10, section: 'International', name: 'Jakarta',   admin1: '',                     country: 'Indonesia',  countryCode: 'ID', latitude: -6.2088, longitude: 106.8456, timezone: 'Asia/Jakarta' },
  { id: 11, section: 'International', name: 'Bangkok',   admin1: '',                     country: 'Thailand',   countryCode: 'TH', latitude: 13.7563, longitude: 100.5018, timezone: 'Asia/Bangkok' },
  { id: 12, section: 'International', name: 'Singapore', admin1: '',                     country: 'Singapore',  countryCode: 'SG', latitude: 1.3521,  longitude: 103.8198, timezone: 'Asia/Singapore' },
  { id: 13, section: 'International', name: 'London',    admin1: 'England',              country: 'United Kingdom', countryCode: 'GB', latitude: 51.5074, longitude: -0.1278, timezone: 'Europe/London' },
  { id: 14, section: 'International', name: 'New York',  admin1: 'New York',             country: 'United States', countryCode: 'US', latitude: 40.7128, longitude: -74.0060, timezone: 'America/New_York' },
  { id: 15, section: 'International', name: 'Tokyo',     admin1: 'Tokyo',                country: 'Japan',      countryCode: 'JP', latitude: 35.6762, longitude: 139.6503, timezone: 'Asia/Tokyo' },
  { id: 16, section: 'International', name: 'Dubai',     admin1: 'Dubai',                country: 'UAE',        countryCode: 'AE', latitude: 25.2048, longitude: 55.2708, timezone: 'Asia/Dubai' },
]
