/**
 * Frontend risk engine tests
 * Run with: npm run test (from frontend/)
 */
import { describe, it, expect } from 'vitest'
import { getRiskLevel, interpolateRiskColor, formatPrecipitation, formatTemperature, formatTimeAgo } from '../../frontend/src/lib/utils'
import { computeFloodRisk, computeHeatRisk, computeHeatIndex } from '../../frontend/src/services/riskEngine'
import type { WeatherObservation } from '../../frontend/src/types'

const mockObservation: WeatherObservation = {
  temperature: 32,
  feelsLike: 36,
  humidity: 75,
  windSpeed: 15,
  windDirection: 220,
  precipitation: 5,
  precipitation24h: 30,
  weatherCode: 61,
  weatherCondition: 'rain',
  pressure: 1008,
  uvIndex: 4,
  visibility: 8,
  cloudCover: 80,
  dewPoint: 26,
  sunrise: '2026-06-01T06:00:00',
  sunset: '2026-06-01T19:00:00',
  observedAt: new Date().toISOString(),
  isStale: false,
  source: 'open-meteo',
}

// ── getRiskLevel ─────────────────────────────────────────────────────────────
describe('getRiskLevel', () => {
  it('returns low for 0', () => expect(getRiskLevel(0)).toBe('low'))
  it('returns low for 30', () => expect(getRiskLevel(30)).toBe('low'))
  it('returns moderate for 31', () => expect(getRiskLevel(31)).toBe('moderate'))
  it('returns moderate for 60', () => expect(getRiskLevel(60)).toBe('moderate'))
  it('returns high for 61', () => expect(getRiskLevel(61)).toBe('high'))
  it('returns high for 80', () => expect(getRiskLevel(80)).toBe('high'))
  it('returns critical for 81', () => expect(getRiskLevel(81)).toBe('critical'))
  it('returns critical for 100', () => expect(getRiskLevel(100)).toBe('critical'))
})

// ── Formatters ────────────────────────────────────────────────────────────────
describe('formatPrecipitation', () => {
  it('formats small values as < 0.1 mm', () => expect(formatPrecipitation(0.05)).toBe('< 0.1 mm'))
  it('formats normal values', () => expect(formatPrecipitation(12.5)).toBe('12.5 mm'))
})

describe('formatTemperature', () => {
  it('formats temperature with degree symbol', () => expect(formatTemperature(29)).toBe('29°C'))
  it('rounds to 0 decimal by default', () => expect(formatTemperature(29.7)).toBe('30°C'))
})

describe('formatTimeAgo', () => {
  it('formats recent time as Just now', () => {
    const now = new Date().toISOString()
    expect(formatTimeAgo(now)).toBe('Just now')
  })
})

// ── computeHeatIndex ─────────────────────────────────────────────────────────
describe('computeHeatIndex', () => {
  it('returns null below 27°C', () => expect(computeHeatIndex(25, 80)).toBeNull())
  it('returns null below 40% humidity', () => expect(computeHeatIndex(35, 30)).toBeNull())
  it('returns a value higher than air temp in hot humid conditions', () => {
    const hi = computeHeatIndex(35, 70)
    expect(hi).not.toBeNull()
    expect(hi!).toBeGreaterThan(35)
  })
})

// ── computeFloodRisk ─────────────────────────────────────────────────────────
describe('computeFloodRisk', () => {
  it('returns valid risk structure', () => {
    const result = computeFloodRisk('test', 'Test', mockObservation)
    expect(result.overallRisk).toBeDefined()
    expect(result.overallRisk.value).toBeGreaterThanOrEqual(0)
    expect(result.overallRisk.value).toBeLessThanOrEqual(100)
  })

  it('zero rain gives low risk', () => {
    const dryObs: WeatherObservation = { ...mockObservation, precipitation: 0, precipitation24h: 0 }
    const result = computeFloodRisk('test', 'Test', dryObs)
    expect(result.overallRisk.level).toBe('low')
  })

  it('heavy rain elevates risk', () => {
    const wetObs: WeatherObservation = { ...mockObservation, precipitation: 50, precipitation24h: 200 }
    const result = computeFloodRisk('test', 'Test', wetObs)
    expect(['high', 'critical']).toContain(result.overallRisk.level)
  })

  it('is not marked as validated', () => {
    const result = computeFloodRisk('test', 'Test', mockObservation)
    expect(result.overallRisk.isValidated).toBe(false)
  })

  it('includes data note', () => {
    const result = computeFloodRisk('test', 'Test', mockObservation)
    expect(result.dataNote.length).toBeGreaterThan(0)
  })
})

// ── computeHeatRisk ───────────────────────────────────────────────────────────
describe('computeHeatRisk', () => {
  it('returns valid risk structure', () => {
    const result = computeHeatRisk('test', 'Test', mockObservation)
    expect(result.overallRisk.value).toBeGreaterThanOrEqual(0)
    expect(result.overallRisk.value).toBeLessThanOrEqual(100)
  })

  it('mild temperature gives low risk', () => {
    const coolObs: WeatherObservation = { ...mockObservation, temperature: 24, feelsLike: 24 }
    const result = computeHeatRisk('test', 'Test', coolObs)
    expect(result.overallRisk.level).toBe('low')
  })

  it('extreme heat gives critical risk', () => {
    const hotObs: WeatherObservation = { ...mockObservation, temperature: 46, feelsLike: 50, humidity: 85 }
    const result = computeHeatRisk('test', 'Test', hotObs)
    expect(['high', 'critical']).toContain(result.overallRisk.level)
  })

  it('lst disclaimer is always present', () => {
    const result = computeHeatRisk('test', 'Test', mockObservation)
    expect(result.lstDisclaimer.length).toBeGreaterThan(0)
  })

  it('is not marked as validated', () => {
    const result = computeHeatRisk('test', 'Test', mockObservation)
    expect(result.overallRisk.isValidated).toBe(false)
  })
})

// ── interpolateRiskColor ─────────────────────────────────────────────────────
describe('interpolateRiskColor', () => {
  it('returns a valid rgb string', () => {
    const color = interpolateRiskColor(50)
    expect(color).toMatch(/^rgb\(\d+,\s*\d+,\s*\d+\)$/)
  })
  it('handles 0', () => expect(interpolateRiskColor(0)).toBeTruthy())
  it('handles 100', () => expect(interpolateRiskColor(100)).toBeTruthy())
})
