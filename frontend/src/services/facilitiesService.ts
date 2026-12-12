import { apiClient } from './apiClient'
import type { Facility } from '@/types'

export interface FacilitiesResponse {
  facilities: Array<Facility & { _distance_km?: number }>
  count: number
  sample_data_warning: string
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
  return data
}

export async function fetchFacility(id: string): Promise<Facility> {
  const { data } = await apiClient.get(`/facilities/${id}`)
  return data
}
