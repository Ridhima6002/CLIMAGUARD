import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { RiskLevel, WeatherCondition, WMOCode } from '@/types'

// -----------------------------------------------------------------------------
// Tailwind class merging
// -----------------------------------------------------------------------------
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// -----------------------------------------------------------------------------
// Risk level utilities
// -----------------------------------------------------------------------------
export const RISK_COLORS: Record<RiskLevel, string> = {
  low: '#32D6A0',
  moderate: '#FFB547',
  high: '#FF8A00',
  critical: '#FF5364',
}

export const RISK_BG_CLASSES: Record<RiskLevel, string> = {
  low: 'bg-emerald-400/10 text-emerald-400 border-emerald-400/20',
  moderate: 'bg-amber-400/10 text-amber-400 border-amber-400/20',
  high: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  critical: 'bg-danger-400/10 text-danger-400 border-danger-400/20',
}

export const RISK_TEXT_CLASSES: Record<RiskLevel, string> = {
  low: 'text-emerald-400',
  moderate: 'text-amber-400',
  high: 'text-orange-400',
  critical: 'text-danger-400',
}

export function getRiskLevel(score: number): RiskLevel {
  if (score <= 30) return 'low'
  if (score <= 60) return 'moderate'
  if (score <= 80) return 'high'
  return 'critical'
}

export function getRiskLabel(level: RiskLevel): string {
  return { low: 'Low', moderate: 'Moderate', high: 'High', critical: 'Critical' }[level]
}

// -----------------------------------------------------------------------------
// WMO weather code to condition mapping
// Based on: https://open-meteo.com/en/docs#weathervariables
// -----------------------------------------------------------------------------
export function wmoCodeToCondition(code: WMOCode): WeatherCondition {
  if (code === 0) return 'clear'
  if (code <= 2) return 'partly_cloudy'
  if (code === 3) return 'overcast'
  if (code <= 49) return 'fog'
  if (code <= 57) return 'drizzle'
  if (code <= 67) return 'rain'
  if (code <= 69) return 'snow'
  if (code <= 79) return 'snow'
  if (code <= 82) return 'rain'
  if (code <= 84) return 'heavy_rain'
  if (code <= 86) return 'snow'
  if (code <= 94) return 'thunderstorm'
  return 'thunderstorm'
}

export const WEATHER_CONDITION_LABELS: Record<WeatherCondition, string> = {
  clear: 'Clear',
  partly_cloudy: 'Partly Cloudy',
  cloudy: 'Cloudy',
  overcast: 'Overcast',
  fog: 'Fog',
  drizzle: 'Drizzle',
  rain: 'Rain',
  heavy_rain: 'Heavy Rain',
  thunderstorm: 'Thunderstorm',
  snow: 'Snow',
  extreme_heat: 'Extreme Heat',
}

export const WEATHER_ICONS: Record<WeatherCondition, string> = {
  clear: '☀️',
  partly_cloudy: '⛅',
  cloudy: '☁️',
  overcast: '☁️',
  fog: '🌫️',
  drizzle: '🌦️',
  rain: '🌧️',
  heavy_rain: '⛈️',
  thunderstorm: '⛈️',
  snow: '❄️',
  extreme_heat: '🌡️',
}

// -----------------------------------------------------------------------------
// Time and formatting utilities
// -----------------------------------------------------------------------------
export function getMumbaiLocalTime(): Date {
  // Mumbai is UTC+5:30
  const now = new Date()
  const utc = now.getTime() + now.getTimezoneOffset() * 60000
  return new Date(utc + 5.5 * 60 * 60 * 1000)
}

export function isNightTime(city?: string): boolean {
  // Default to Mumbai
  const localTime = getMumbaiLocalTime()
  const hour = localTime.getHours()
  return hour < 6 || hour >= 20
}

export function formatTemperature(celsius: number, decimals = 0): string {
  return `${celsius.toFixed(decimals)}°C`
}

export function formatHumidity(pct: number): string {
  return `${Math.round(pct)}%`
}

export function formatWindSpeed(kmh: number): string {
  return `${Math.round(kmh)} km/h`
}

export function formatPrecipitation(mm: number): string {
  if (mm < 0.1) return '< 0.1 mm'
  return `${mm.toFixed(1)} mm`
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
}

export function formatTimeAgo(iso: string): string {
  const now = new Date()
  const then = new Date(iso)
  const diffMs = now.getTime() - then.getTime()
  const diffMins = Math.floor(diffMs / 60000)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  return `${Math.floor(diffHours / 24)}d ago`
}

export function formatShorTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
}

// -----------------------------------------------------------------------------
// Number formatting
// -----------------------------------------------------------------------------
export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-IN').format(n)
}

export function formatPercent(value: number, total: number): string {
  if (total === 0) return '0%'
  return `${Math.round((value / total) * 100)}%`
}

// -----------------------------------------------------------------------------
// Colour interpolation for risk gradients
// -----------------------------------------------------------------------------
export function interpolateRiskColor(score: number): string {
  // 0=emerald, 30=emerald, 60=amber, 80=orange, 100=red
  const stops: Array<{ at: number; r: number; g: number; b: number }> = [
    { at: 0, r: 50, g: 214, b: 160 },    // emerald
    { at: 30, r: 50, g: 214, b: 160 },
    { at: 60, r: 255, g: 181, b: 71 },   // amber
    { at: 80, r: 255, g: 138, b: 0 },    // orange
    { at: 100, r: 255, g: 83, b: 100 },  // danger
  ]

  const clampedScore = Math.max(0, Math.min(100, score))
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]
    const b = stops[i + 1]
    if (clampedScore >= a.at && clampedScore <= b.at) {
      const t = (clampedScore - a.at) / (b.at - a.at)
      const r = Math.round(a.r + t * (b.r - a.r))
      const g = Math.round(a.g + t * (b.g - a.g))
      const bl = Math.round(a.b + t * (b.b - a.b))
      return `rgb(${r}, ${g}, ${bl})`
    }
  }
  return '#FF5364'
}

// -----------------------------------------------------------------------------
// Incident category labels and icons
// -----------------------------------------------------------------------------
export const INCIDENT_CATEGORY_LABELS: Record<string, string> = {
  flooding: 'Flooding',
  waterlogging: 'Waterlogging',
  road_blockage: 'Road Blockage',
  fallen_tree: 'Fallen Tree',
  medical_emergency: 'Medical Emergency',
  extreme_heat: 'Extreme Heat',
  infrastructure_damage: 'Infrastructure Damage',
  other: 'Other',
}

// -----------------------------------------------------------------------------
// Generate a secure-looking incident reference code (frontend display only)
// The backend generates the actual secure code
// -----------------------------------------------------------------------------
export function formatIncidentRef(ref: string): string {
  return `CG-${ref.toUpperCase()}`
}
