// =============================================================================
// CLIMAGUARD — Core Type Definitions
// =============================================================================

// -----------------------------------------------------------------------------
// Common
// -----------------------------------------------------------------------------
export type RiskLevel = 'low' | 'moderate' | 'high' | 'critical'
export type HazardType = 'flood' | 'heat' | 'storm' | 'other'
export type DayNightMode = 'day' | 'night' | 'auto'
export type UserRole = 'citizen' | 'admin' | 'responder' | 'researcher'
export type OperatingMode = 'realtime' | 'simulation'

// -----------------------------------------------------------------------------
// Weather
// -----------------------------------------------------------------------------
export interface WeatherObservation {
  temperature: number          // °C, near-surface air temperature
  feelsLike: number            // °C, apparent temperature
  humidity: number             // % relative humidity
  windSpeed: number            // km/h
  windDirection: number        // degrees
  precipitation: number        // mm in last hour
  precipitation24h: number     // mm in last 24 hours
  weatherCode: number          // WMO weather code
  weatherCondition: WeatherCondition
  pressure: number             // hPa
  uvIndex: number
  visibility: number           // km
  cloudCover: number           // %
  dewPoint: number             // °C
  sunrise: string              // ISO 8601 time
  sunset: string               // ISO 8601 time
  observedAt: string           // ISO 8601 timestamp
  isStale: boolean
  source: string
}

export interface WeatherForecastHour {
  time: string
  temperature: number
  precipitation: number
  precipitationProbability: number
  weatherCode: number
  windSpeed: number
}

export interface WeatherForecastDay {
  date: string
  tempMax: number
  tempMin: number
  precipitationSum: number
  precipitationProbabilityMax: number
  weatherCode: number
  sunrise: string
  sunset: string
}

export interface WeatherData {
  observation: WeatherObservation
  hourlyForecast: WeatherForecastHour[]
  dailyForecast: WeatherForecastDay[]
  fetchedAt: string
  sourceStatus: DataSourceStatus
}

export type WeatherCondition =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'overcast'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy_rain'
  | 'thunderstorm'
  | 'snow'
  | 'extreme_heat'

// WMO weather code to condition mapping helper type
export type WMOCode = number

// -----------------------------------------------------------------------------
// Risk Assessment
// -----------------------------------------------------------------------------
export interface RiskScore {
  value: number         // 0–100
  level: RiskLevel
  label: string
  confidence: number    // 0–1 confidence in the estimate
  isValidated: boolean  // has this been validated against ground truth
  modelVersion: string
  computedAt: string
  inputs: Record<string, number | string>
  explanation?: string  // human-readable explanation
}

export interface FloodRiskAssessment {
  locationId: string
  locationName: string
  overallRisk: RiskScore
  rainfallScore: number
  vulnerabilityScore: number
  rainfallMm1h: number
  rainfallMm24h: number
  forecastRainfallMm: number
  drainageCapacity?: number
  elevationM?: number
  imperviousSurfacePct?: number
  historicalFloodFrequency?: number
  tideLevel?: number
  isCurrentCondition: boolean
  isForecast: boolean
  dataNote: string
}

export interface HeatRiskAssessment {
  locationId: string
  locationName: string
  overallRisk: RiskScore
  temperatureScore: number
  humidityScore: number
  temperatureC: number
  feelsLikeC: number
  humidityPct: number
  heatIndexC?: number
  landSurfaceTemperatureC?: number  // satellite-derived, NOT air temp
  ndvi?: number                      // vegetation index
  builtUpDensityPct?: number
  dataNote: string
  lstDisclaimer: string              // always present to avoid confusion
}

// -----------------------------------------------------------------------------
// Locations and Geospatial
// -----------------------------------------------------------------------------
export interface Coordinates {
  lat: number
  lng: number
}

export interface BoundingBox {
  north: number
  south: number
  east: number
  west: number
}

export interface City {
  id: string
  name: string
  state: string
  country: string
  coordinates: Coordinates
  timezone: string
  bbox: BoundingBox
  population?: number
  isActive: boolean
}

export interface Ward {
  id: string
  name: string
  number: number
  cityId: string
  geometry: GeoJSON.Feature
  area: number  // sq km
  population?: number
}

export interface Locality {
  id: string
  name: string
  wardId: string
  cityId: string
  coordinates: Coordinates
  floodRisk?: RiskScore
  heatRisk?: RiskScore
  activeAdvisories: number
  reportedIncidents: number
}

// -----------------------------------------------------------------------------
// Facilities
// -----------------------------------------------------------------------------
export type FacilityType =
  | 'shelter'
  | 'hospital'
  | 'medical_centre'
  | 'relief_centre'
  | 'cooling_centre'
  | 'water_point'
  | 'food_distribution'

export interface Facility {
  id: string
  name: string
  type: FacilityType
  coordinates: Coordinates
  address: string
  wardId?: string
  services: string[]
  operatingStatus: 'open' | 'closed' | 'unknown'
  capacity?: number
  currentOccupancy?: number
  isAccessible: boolean
  contactPhone?: string
  contactEmail?: string
  lastVerified: string
  verificationStatus: 'verified' | 'unverified' | 'sample_data'
  verificationNote: string
  operatingHours?: string
}

// -----------------------------------------------------------------------------
// Alerts
// -----------------------------------------------------------------------------
export type AlertStatus = 'draft' | 'reviewed' | 'approved' | 'published' | 'expired' | 'cancelled'
export type AlertSeverity = 'info' | 'advisory' | 'watch' | 'warning' | 'emergency'
export type AlertSource = 'official_government' | 'platform_advisory' | 'community_report' | 'simulation'

export interface Alert {
  id: string
  title: string
  message: string
  hazardType: HazardType
  severity: AlertSeverity
  status: AlertStatus
  source: AlertSource
  affectedAreaIds: string[]
  affectedAreaNames: string[]
  issuedAt: string
  expiresAt?: string
  cancelledAt?: string
  issuedBy: string
  approvedBy?: string
  isSimulation: boolean
  supportingData?: Record<string, unknown>
  sourceDisclaimer: string
}

// -----------------------------------------------------------------------------
// Incidents
// -----------------------------------------------------------------------------
export type IncidentCategory =
  | 'flooding'
  | 'waterlogging'
  | 'road_blockage'
  | 'fallen_tree'
  | 'medical_emergency'
  | 'extreme_heat'
  | 'infrastructure_damage'
  | 'other'

export type IncidentStatus =
  | 'submitted'
  | 'acknowledged'
  | 'under_review'
  | 'assigned'
  | 'accepted'
  | 'in_progress'
  | 'resolved'
  | 'rejected'
  | 'cancelled'
  | 'escalated'

export interface Incident {
  id: string
  referenceCode: string    // secure reference for citizen tracking (not sequential)
  category: IncidentCategory
  title: string
  description: string
  status: IncidentStatus
  coordinates?: Coordinates
  landmark?: string
  wardId?: string
  affectedPeopleCount?: number
  hasPhotos: boolean
  isAnonymous: boolean
  submittedAt: string
  updatedAt: string
  resolvedAt?: string
  assignedTo?: string      // responder id
  isSimulation: boolean
  auditLog: IncidentAuditEntry[]
}

export interface IncidentAuditEntry {
  timestamp: string
  action: string
  actorRole: UserRole
  note?: string
  fromStatus?: IncidentStatus
  toStatus?: IncidentStatus
}

// -----------------------------------------------------------------------------
// Responders
// -----------------------------------------------------------------------------
export type AssignmentStatus = 'pending' | 'accepted' | 'declined' | 'in_progress' | 'completed' | 'cancelled'

export interface Responder {
  id: string
  displayName: string
  skills: string[]
  serviceArea: string[]
  isAvailable: boolean
  currentAssignmentCount: number
  verificationStatus: 'pending' | 'verified' | 'suspended'
}

export interface Assignment {
  id: string
  incidentId: string
  responderId: string
  status: AssignmentStatus
  assignedAt: string
  acceptedAt?: string
  completedAt?: string
  notes: string[]
  isSimulation: boolean
}

// -----------------------------------------------------------------------------
// Simulation
// -----------------------------------------------------------------------------
export type SimulationStatus = 'idle' | 'running' | 'paused' | 'completed' | 'cancelled'

export interface SimulationScenario {
  id: string
  name: string
  hazardType: HazardType
  severity: RiskLevel
  rainfallIntensityMmH?: number
  rainfallDurationHours?: number
  temperatureC?: number
  humidityPct?: number
  affectedAreaIds: string[]
  durationMinutes: number
  createdBy: string
  createdAt: string
}

export interface SimulationState {
  isActive: boolean
  status: SimulationStatus
  scenario?: SimulationScenario
  startedAt?: string
  pausedAt?: string
  elapsedSeconds: number
  simulatedRiskOverrides: Record<string, RiskScore>
  simulatedAlerts: Alert[]
  simulatedIncidents: Incident[]
}

// -----------------------------------------------------------------------------
// Data Sources
// -----------------------------------------------------------------------------
export interface DataSourceStatus {
  id: string
  name: string
  category: 'weather' | 'geospatial' | 'satellite' | 'sensor'
  isAvailable: boolean
  lastSuccessfulFetch?: string
  lastAttempt?: string
  errorMessage?: string
  freshnessMinutes: number
  isStale: boolean
}

// -----------------------------------------------------------------------------
// User and Auth
// -----------------------------------------------------------------------------
export interface User {
  id: string
  email: string
  displayName: string
  role: UserRole
  isActive: boolean
  createdAt: string
  lastLoginAt?: string
}

export interface AuthState {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
}
