/**
 * CLIMAGUARD Auth Service
 * Wraps login, register, and logout with token management.
 */
import { apiClient, setAuthToken, clearAuthToken } from './apiClient'
import type { User } from '@/types'

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  email: string
  password: string
  display_name: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  user: User
}

export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/login', payload)
  setAuthToken(data.access_token)
  return data
}

export async function registerUser(payload: RegisterPayload): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/register', payload)
  setAuthToken(data.access_token)
  return data
}

export async function fetchCurrentUser(): Promise<User> {
  const { data } = await apiClient.get<User>('/auth/me')
  return data
}

export function logoutUser(): void {
  clearAuthToken()
}
