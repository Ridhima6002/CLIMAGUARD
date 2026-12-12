// =============================================================================
// CLIMAGUARD — Application Constants
// =============================================================================

export const APP_NAME = 'CLIMAGUARD'
export const APP_TAGLINE = 'Climate Intelligence, Early Warning & Community Resilience Network'
export const APP_MOTTO = 'Detect. Alert. Guide. Respond.'
export const APP_VERSION = '0.1.0'

// -----------------------------------------------------------------------------
// Default city configuration — Mumbai
// -----------------------------------------------------------------------------
export const DEFAULT_CITY = {
  id: 'mumbai',
  name: 'Mumbai',
  state: 'Maharashtra',
  country: 'India',
  coordinates: { lat: 19.0760, lng: 72.8777 },
  timezone: 'Asia/Kolkata',
  utcOffset: 5.5,
  bbox: {
    north: 19.2706,
    south: 18.8926,
    east: 72.9797,
    west: 72.7756,
  },
}

// -----------------------------------------------------------------------------
// Map configuration
// -----------------------------------------------------------------------------
export const MAP_CONFIG = {
  defaultZoom: 11,
  minZoom: 8,
  maxZoom: 18,
  defaultCenter: DEFAULT_CITY.coordinates,
  // OpenStreetMap-compatible style (use MapTiler free tier)
  styleUrl: 'https://api.maptiler.com/maps/streets-v2-dark/style.json?key=get_your_own_key',
  // Fallback OSM raster
  osmRasterUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
}

// -----------------------------------------------------------------------------
// Mumbai pilot localities (candidate areas — not pre-verified risk classifications)
// These are research candidates for investigation, not confirmed hazard zones
// -----------------------------------------------------------------------------
export const MUMBAI_PILOT_LOCALITIES = [
  { id: 'kurla', name: 'Kurla', lat: 19.0726, lng: 72.8795, note: 'Research candidate' },
  { id: 'sion', name: 'Sion', lat: 19.0411, lng: 72.8617, note: 'Research candidate' },
  { id: 'andheri', name: 'Andheri', lat: 19.1136, lng: 72.8697, note: 'Research candidate' },
  { id: 'powai', name: 'Powai', lat: 19.1176, lng: 72.9060, note: 'Research candidate' },
  { id: 'hindmata', name: 'Hindmata', lat: 19.0218, lng: 72.8347, note: 'Research candidate' },
  { id: 'parel', name: 'Parel', lat: 19.0033, lng: 72.8422, note: 'Research candidate' },
  { id: 'colaba', name: 'Colaba', lat: 18.9067, lng: 72.8147, note: 'Research candidate' },
]

// -----------------------------------------------------------------------------
// Open-Meteo weather API
// -----------------------------------------------------------------------------
export const OPEN_METEO_CONFIG = {
  baseUrl: 'https://api.open-meteo.com/v1',
  currentVariables: [
    'temperature_2m',
    'apparent_temperature',
    'relative_humidity_2m',
    'wind_speed_10m',
    'wind_direction_10m',
    'precipitation',
    'rain',
    'weather_code',
    'surface_pressure',
    'cloud_cover',
    'visibility',
    'is_day',
    'uv_index',
    'dew_point_2m',
  ],
  hourlyVariables: [
    'temperature_2m',
    'precipitation',
    'precipitation_probability',
    'weather_code',
    'wind_speed_10m',
  ],
  dailyVariables: [
    'temperature_2m_max',
    'temperature_2m_min',
    'precipitation_sum',
    'precipitation_probability_max',
    'weather_code',
    'sunrise',
    'sunset',
  ],
  timezone: 'Asia/Kolkata',
  forecastDays: 7,
  pastDays: 1,
}

// -----------------------------------------------------------------------------
// Risk engine — prototype parameters
// These are configurable initial values, not validated scientific standards
// -----------------------------------------------------------------------------
export const FLOOD_RISK_WEIGHTS = {
  rainfall: 0.6,
  vulnerability: 0.4,
}

export const HEAT_RISK_WEIGHTS = {
  temperature: 0.7,
  humidity: 0.3,
}

export const RISK_THRESHOLDS = {
  low: { min: 0, max: 30 },
  moderate: { min: 31, max: 60 },
  high: { min: 61, max: 80 },
  critical: { min: 81, max: 100 },
}

export const PROTOTYPE_MODEL_DISCLAIMER =
  'Risk scores are prototype-level estimates using a configurable rule-based model. ' +
  'These are not validated scientific predictions or official government warnings.'

// -----------------------------------------------------------------------------
// Alert severity order (higher = more urgent)
// -----------------------------------------------------------------------------
export const ALERT_SEVERITY_ORDER = {
  info: 0,
  advisory: 1,
  watch: 2,
  warning: 3,
  emergency: 4,
}

// -----------------------------------------------------------------------------
// Incident status display order
// -----------------------------------------------------------------------------
export const INCIDENT_STATUS_ORDER = [
  'submitted',
  'acknowledged',
  'under_review',
  'assigned',
  'accepted',
  'in_progress',
  'resolved',
  'escalated',
  'rejected',
  'cancelled',
]

// -----------------------------------------------------------------------------
// Data freshness thresholds (minutes)
// -----------------------------------------------------------------------------
export const FRESHNESS_THRESHOLDS = {
  weather: 15,       // weather data older than 15 min is stale
  forecast: 60,      // forecasts older than 60 min are stale
  riskScore: 30,     // risk scores older than 30 min are stale
  facility: 1440,    // facility data older than 24h should be revalidated
  incident: 5,       // incident updates older than 5 min are stale for live mode
}

// -----------------------------------------------------------------------------
// Facility type display labels and icons
// -----------------------------------------------------------------------------
export const FACILITY_TYPE_LABELS: Record<string, string> = {
  shelter: 'Emergency Shelter',
  hospital: 'Hospital',
  medical_centre: 'Medical Centre',
  relief_centre: 'Relief Centre',
  cooling_centre: 'Cooling Centre',
  water_point: 'Drinking Water',
  food_distribution: 'Food Distribution',
}

export const FACILITY_TYPE_COLORS: Record<string, string> = {
  shelter: '#35C6E8',
  hospital: '#FF5364',
  medical_centre: '#FF8A00',
  relief_centre: '#32D6A0',
  cooling_centre: '#56D4EE',
  water_point: '#1CAFD2',
  food_distribution: '#FFB547',
}

// -----------------------------------------------------------------------------
// Supported languages for the citizen assistant
// -----------------------------------------------------------------------------
export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া' },
]
