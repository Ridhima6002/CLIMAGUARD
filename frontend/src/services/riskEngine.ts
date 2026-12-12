// =============================================================================
// CLIMAGUARD — Prototype Risk Engine (Frontend)
// Rule-based configurable risk calculator
// IMPORTANT: These are prototype-level estimates, not validated scientific models
// =============================================================================

import type {
  FloodRiskAssessment,
  HeatRiskAssessment,
  RiskScore,
  RiskLevel,
  WeatherObservation,
} from '@/types'
import {
  FLOOD_RISK_WEIGHTS,
  HEAT_RISK_WEIGHTS,
  RISK_THRESHOLDS,
  PROTOTYPE_MODEL_DISCLAIMER,
} from '@/lib/constants'
import { getRiskLevel } from '@/lib/utils'

const MODEL_VERSION = 'rule-based-v0.1'

// -----------------------------------------------------------------------------
// Rainfall scoring (0–100)
// Based on: IMD rainfall intensity classifications as a rough reference
// Low: < 2.5 mm/h | Moderate: 2.5–7.5 | Heavy: 7.5–15 | Very Heavy: 15–35 | Extreme: >35
// These thresholds are illustrative starting points, not official standards
// -----------------------------------------------------------------------------
function computeRainfallScore(mm1h: number, mm24h: number): number {
  // Weight recent 1h rainfall more heavily
  const hourlyScore = Math.min(100, (mm1h / 35) * 100)
  const dailyScore = Math.min(100, (mm24h / 150) * 100)
  return hourlyScore * 0.7 + dailyScore * 0.3
}

// -----------------------------------------------------------------------------
// Vulnerability score (0–100)
// Placeholder until real geospatial data (elevation, drainage, land use) is loaded
// Returns a default moderate score with a note
// -----------------------------------------------------------------------------
function computeVulnerabilityScore(
  elevationM?: number,
  imperviousPct?: number,
  historicalFrequency?: number
): { score: number; note: string } {
  if (elevationM === undefined && imperviousPct === undefined && historicalFrequency === undefined) {
    return {
      score: 40, // default moderate vulnerability — no data
      note: 'Vulnerability score is a default estimate. Real geospatial inputs (elevation, drainage, land use) are not yet loaded.',
    }
  }

  let score = 0
  let components = 0

  if (elevationM !== undefined) {
    // Lower elevation = higher vulnerability (rough heuristic)
    const elevScore = Math.max(0, 100 - elevationM * 2)
    score += elevScore
    components++
  }

  if (imperviousPct !== undefined) {
    score += imperviousPct
    components++
  }

  if (historicalFrequency !== undefined) {
    // Frequency: 0 (never flooded) to 1 (floods every year) → 0–100
    score += historicalFrequency * 100
    components++
  }

  return {
    score: components > 0 ? score / components : 40,
    note: 'Computed from available geospatial inputs.',
  }
}

// -----------------------------------------------------------------------------
// Temperature score (0–100)
// Based on: 25°C = 0, 35°C = moderate, 42°C+ = critical
// -----------------------------------------------------------------------------
function computeTemperatureScore(tempC: number): number {
  if (tempC <= 25) return 0
  if (tempC >= 48) return 100
  return ((tempC - 25) / (48 - 25)) * 100
}

// -----------------------------------------------------------------------------
// Humidity score (0–100) for heat stress
// High humidity at high temperatures increases apparent heat stress
// -----------------------------------------------------------------------------
function computeHumidityScore(humidityPct: number, tempC: number): number {
  // Humidity matters more at high temperatures
  const tempFactor = Math.max(0, (tempC - 25) / 20)
  return Math.min(100, humidityPct * tempFactor)
}

// -----------------------------------------------------------------------------
// Build a RiskScore object
// -----------------------------------------------------------------------------
function buildRiskScore(value: number, inputs: Record<string, number | string>): RiskScore {
  const clamped = Math.max(0, Math.min(100, value))
  const level = getRiskLevel(clamped)
  return {
    value: Math.round(clamped),
    level,
    label: getLevelLabel(level),
    confidence: 0.5, // low confidence — prototype model
    isValidated: false,
    modelVersion: MODEL_VERSION,
    computedAt: new Date().toISOString(),
    inputs,
    explanation: buildExplanation(level, inputs),
  }
}

function getLevelLabel(level: RiskLevel): string {
  return { low: 'Low Risk', moderate: 'Moderate Risk', high: 'High Risk', critical: 'Critical Risk' }[level]
}

function buildExplanation(level: RiskLevel, inputs: Record<string, number | string>): string {
  const lines: string[] = [PROTOTYPE_MODEL_DISCLAIMER]
  if (level === 'critical') lines.push('Multiple high-stress inputs detected.')
  else if (level === 'high') lines.push('Elevated risk indicators detected.')
  else if (level === 'moderate') lines.push('Moderate risk indicators detected.')
  else lines.push('Risk indicators are within normal ranges.')
  return lines.join(' ')
}

// -----------------------------------------------------------------------------
// Public: Compute flood risk assessment
// -----------------------------------------------------------------------------
export function computeFloodRisk(
  locationId: string,
  locationName: string,
  observation: WeatherObservation,
  forecastRainfallMm = 0,
  geoData?: {
    elevationM?: number
    imperviousPct?: number
    historicalFrequency?: number
  }
): FloodRiskAssessment {
  const rainfallScore = computeRainfallScore(
    observation.precipitation,
    observation.precipitation24h
  )

  const { score: vulnerabilityScore, note: vulnNote } = computeVulnerabilityScore(
    geoData?.elevationM,
    geoData?.imperviousPct,
    geoData?.historicalFrequency
  )

  const overallValue =
    FLOOD_RISK_WEIGHTS.rainfall * rainfallScore +
    FLOOD_RISK_WEIGHTS.vulnerability * vulnerabilityScore

  const overallRisk = buildRiskScore(overallValue, {
    rainfallScore: Math.round(rainfallScore),
    vulnerabilityScore: Math.round(vulnerabilityScore),
    rainfallWeighting: FLOOD_RISK_WEIGHTS.rainfall,
    vulnerabilityWeighting: FLOOD_RISK_WEIGHTS.vulnerability,
    formula: `(${FLOOD_RISK_WEIGHTS.rainfall} × RainfallScore) + (${FLOOD_RISK_WEIGHTS.vulnerability} × VulnerabilityScore)`,
  })

  return {
    locationId,
    locationName,
    overallRisk,
    rainfallScore,
    vulnerabilityScore,
    rainfallMm1h: observation.precipitation,
    rainfallMm24h: observation.precipitation24h,
    forecastRainfallMm,
    elevationM: geoData?.elevationM,
    imperviousSurfacePct: geoData?.imperviousPct,
    historicalFloodFrequency: geoData?.historicalFrequency,
    isCurrentCondition: true,
    isForecast: false,
    dataNote:
      `${vulnNote} ` +
      'This is a prototype estimate using live rainfall + placeholder vulnerability data. ' +
      'Street-level flooding is not detected from weather data alone.',
  }
}

// -----------------------------------------------------------------------------
// Public: Compute heat risk assessment
// -----------------------------------------------------------------------------
export function computeHeatRisk(
  locationId: string,
  locationName: string,
  observation: WeatherObservation,
  geoData?: {
    lstC?: number
    ndvi?: number
    builtUpDensityPct?: number
  }
): HeatRiskAssessment {
  const temperatureScore = computeTemperatureScore(observation.temperature)
  const humidityScore = computeHumidityScore(observation.humidity, observation.temperature)

  const overallValue =
    HEAT_RISK_WEIGHTS.temperature * temperatureScore +
    HEAT_RISK_WEIGHTS.humidity * humidityScore

  const overallRisk = buildRiskScore(overallValue, {
    temperatureScore: Math.round(temperatureScore),
    humidityScore: Math.round(humidityScore),
    temperatureWeighting: HEAT_RISK_WEIGHTS.temperature,
    humidityWeighting: HEAT_RISK_WEIGHTS.humidity,
    formula: `(${HEAT_RISK_WEIGHTS.temperature} × TempScore) + (${HEAT_RISK_WEIGHTS.humidity} × HumidityScore)`,
  })

  // Heat index (Steadman approximation)
  const heatIndex = computeHeatIndex(observation.temperature, observation.humidity)

  return {
    locationId,
    locationName,
    overallRisk,
    temperatureScore,
    humidityScore,
    temperatureC: observation.temperature,
    feelsLikeC: observation.feelsLike,
    humidityPct: observation.humidity,
    heatIndexC: heatIndex,
    landSurfaceTemperatureC: geoData?.lstC,
    ndvi: geoData?.ndvi,
    builtUpDensityPct: geoData?.builtUpDensityPct,
    dataNote:
      'Heat risk is a prototype estimate using near-surface air temperature and humidity. ' +
      PROTOTYPE_MODEL_DISCLAIMER,
    lstDisclaimer:
      geoData?.lstC !== undefined
        ? 'Land Surface Temperature (LST) is a satellite-derived surface measurement. ' +
          'It is NOT the same as near-surface air temperature and may be significantly higher, ' +
          'especially over urban surfaces in direct sunlight.'
        : 'Land Surface Temperature data not available for this location.',
  }
}

// -----------------------------------------------------------------------------
// Heat index (Steadman/NWS approximation)
// Valid for temperatures ≥ 27°C and humidity ≥ 40%
// -----------------------------------------------------------------------------
export function computeHeatIndex(tempC: number, humidityPct: number): number {
  if (tempC < 27 || humidityPct < 40) return tempC

  const T = tempC
  const R = humidityPct

  const HI =
    -8.78469475556 +
    1.61139411 * T +
    2.33854883889 * R -
    0.14611605 * T * R -
    0.012308094 * T * T -
    0.0164248277778 * R * R +
    0.002211732 * T * T * R +
    0.00072546 * T * R * R -
    0.000003582 * T * T * R * R

  return Math.round(HI * 10) / 10
}
