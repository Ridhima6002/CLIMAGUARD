import { apiClient } from './apiClient'
import type { Facility, FacilityType } from '@/types'

export type FacilityWithDistance = Facility & { _distance_km?: number }

export interface FacilitiesResponse {
  facilities: FacilityWithDistance[]
  count: number
  sample_data_warning: string
}

// The backend (FastAPI/Pydantic) returns snake_case fields; the UI uses the
// camelCase `Facility` type. Normalise here so components never receive
// `undefined` for required fields (previously this crashed the whole app).
type RawFacility = Record<string, unknown>

const OPERATING_STATUSES = ['open', 'closed', 'unknown'] as const
const VERIFICATION_STATUSES = ['verified', 'unverified', 'sample_data'] as const

function pick<T>(raw: RawFacility, camel: string, snake: string): T | undefined {
  return (raw[camel] ?? raw[snake]) as T | undefined
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback
}

export function normalizeFacility(raw: RawFacility): FacilityWithDistance {
  const coords = (raw.coordinates ?? {}) as { lat?: number; lng?: number }
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? 'Unnamed facility'),
    // Unknown types are passed through; FacilityCard falls back to a generic icon/colour.
    type: String(raw.type ?? '') as FacilityType,
    coordinates: { lat: Number(coords.lat ?? 0), lng: Number(coords.lng ?? 0) },
    address: String(raw.address ?? ''),
    wardId: pick<string>(raw, 'wardId', 'ward_id') ?? undefined,
    services: Array.isArray(raw.services) ? (raw.services as string[]) : [],
    operatingStatus: oneOf(pick(raw, 'operatingStatus', 'operating_status'), OPERATING_STATUSES, 'unknown'),
    capacity: pick<number>(raw, 'capacity', 'capacity') ?? undefined,
    currentOccupancy: pick<number>(raw, 'currentOccupancy', 'current_occupancy') ?? undefined,
    isAccessible: Boolean(pick(raw, 'isAccessible', 'is_accessible')),
    contactPhone: pick<string>(raw, 'contactPhone', 'contact_phone') ?? undefined,
    contactEmail: pick<string>(raw, 'contactEmail', 'contact_email') ?? undefined,
    lastVerified: pick<string>(raw, 'lastVerified', 'last_verified') ?? '',
    verificationStatus: oneOf(
      pick(raw, 'verificationStatus', 'verification_status'), VERIFICATION_STATUSES, 'unverified'),
    verificationNote: pick<string>(raw, 'verificationNote', 'verification_note') ?? '',
    operatingHours: pick<string>(raw, 'operatingHours', 'operating_hours') ?? undefined,
    _distance_km: typeof raw._distance_km === 'number' ? raw._distance_km : undefined,
  }
}

export async function fetchFacilities(params?: {
  facilityType?: string
  operatingStatus?: string
  lat?: number
  lng?: number
  radiusKm?: number
  limit?: number
}): Promise<FacilitiesResponse> {
  const { data } = await apiClient.get('/facilities/', {
    params: {
      facility_type: params?.facilityType,
      operating_status: params?.operatingStatus,
      lat: params?.lat,
      lng: params?.lng,
      radius_km: params?.radiusKm,
      limit: params?.limit ?? 100,
    },
  })
  const rawList: unknown = data?.facilities
  const facilities = Array.isArray(rawList) ? rawList.map(f => normalizeFacility(f as RawFacility)) : []
  return {
    facilities,
    count: typeof data?.count === 'number' ? data.count : facilities.length,
    sample_data_warning: String(data?.sample_data_warning ?? ''),
  }
}

export async function fetchFacility(id: string): Promise<Facility> {
  const { data } = await apiClient.get(`/facilities/${id}`)
  return normalizeFacility(data as RawFacility)
}
