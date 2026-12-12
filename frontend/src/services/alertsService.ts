import { apiClient } from './apiClient'
import type { Alert } from '@/types'

export interface AlertsResponse {
  alerts: Alert[]
  count: number
}

export async function fetchPublishedAlerts(params?: {
  hazardType?: string
  limit?: number
}): Promise<AlertsResponse> {
  const { data } = await apiClient.get('/alerts/', {
    params: {
      status: 'published',
      is_simulation: false,
      hazard_type: params?.hazardType,
      limit: params?.limit ?? 50,
    },
  })
  return data
}

export async function fetchAllAlertsAdmin(params?: {
  limit?: number
  offset?: number
}): Promise<AlertsResponse> {
  const { data } = await apiClient.get('/alerts/admin/all', {
    params: { limit: params?.limit ?? 100, offset: params?.offset ?? 0 },
  })
  return data
}

export async function createAlert(payload: {
  title: string
  message: string
  hazard_type: string
  severity: string
  source: string
  affected_area_ids: string[]
  affected_area_names: string[]
  expires_at?: string
  is_simulation: boolean
}): Promise<Alert> {
  const { data } = await apiClient.post('/alerts/', payload)
  return data
}

export async function updateAlertStatus(
  alertId: string,
  newStatus: string,
  note?: string
): Promise<Alert> {
  const { data } = await apiClient.patch(`/alerts/${alertId}/status`, {
    new_status: newStatus,
    note,
  })
  return data
}
