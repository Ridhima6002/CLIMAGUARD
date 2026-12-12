import { apiClient } from './apiClient'
import type { Incident } from '@/types'

export interface IncidentsListResponse {
  incidents: Incident[]
  count: number
  status_counts: Record<string, number>
}

export async function fetchIncidentsAdmin(params?: {
  status?: string
  category?: string
  limit?: number
  offset?: number
}): Promise<IncidentsListResponse> {
  const { data } = await apiClient.get('/incidents/admin/list', {
    params: {
      status: params?.status,
      category: params?.category,
      limit: params?.limit ?? 50,
      offset: params?.offset ?? 0,
      is_simulation: false,
    },
  })
  return data
}

export async function fetchIncidentAdmin(id: string): Promise<Incident & { assignments?: unknown[]; audit_log?: unknown[] }> {
  const { data } = await apiClient.get(`/incidents/admin/${id}`)
  return data
}

export async function updateIncidentStatus(
  id: string,
  newStatus: string,
  note?: string
): Promise<Incident> {
  const { data } = await apiClient.patch(`/incidents/admin/${id}/status`, {
    new_status: newStatus,
    note,
  })
  return data
}

export async function assignResponder(
  incidentId: string,
  responderId: string,
  note?: string
): Promise<{ incident_id: string; assignment_id: string; incident_status: string; assignment_status: string; message: string }> {
  const { data } = await apiClient.post(`/incidents/admin/${incidentId}/assign`, {
    responder_id: responderId,
    note,
  })
  return data
}

export async function trackIncidentByRef(ref: string): Promise<{
  reference_code: string
  category: string
  status: string
  submitted_at: string
  updated_at: string
  is_simulation: boolean
}> {
  const clean = ref.toUpperCase().replace('CG-', '').trim()
  const { data } = await apiClient.get(`/incidents/track/${clean}`)
  return data
}
