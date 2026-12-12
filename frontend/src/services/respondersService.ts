import { apiClient } from './apiClient'
import type { Assignment } from '@/types'

export interface AssignmentsResponse {
  assignments: Array<Assignment & { incident?: unknown }>
  count: number
  pending_acceptance: number
}

export async function fetchMyAssignments(status?: string): Promise<AssignmentsResponse> {
  const { data } = await apiClient.get('/responders/my/assignments', {
    params: { status },
  })
  return data
}

export async function acceptAssignment(assignmentId: string): Promise<{
  assignment_id: string
  assignment_status: string
  incident_status: string
  accepted_at: string
  message: string
}> {
  const { data } = await apiClient.post(`/responders/assignments/${assignmentId}/accept`)
  return data
}

export async function declineAssignment(assignmentId: string, reason?: string): Promise<unknown> {
  const { data } = await apiClient.post(`/responders/assignments/${assignmentId}/decline`, null, {
    params: { reason },
  })
  return data
}

export async function updateAssignmentProgress(
  assignmentId: string,
  note: string,
  newStatus?: 'in_progress' | 'completed'
): Promise<unknown> {
  const { data } = await apiClient.post(`/responders/assignments/${assignmentId}/update`, {
    note,
    new_status: newStatus,
  })
  return data
}
