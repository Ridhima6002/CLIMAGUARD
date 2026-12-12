/**
 * CLIMAGUARD Auth Service
 * Wraps login, register, and logout with token management.
 */
import { apiClient, setAuthToken, clearAuthToken } from './apiClient'
import type { User, UserRole } from '@/types'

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

// The backend returns snake_case user fields (display_name, is_active, ...);
// the UI uses the camelCase `User` type. Accept either shape.
export function normalizeUser(raw: unknown): User | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const role = r.role
  if (typeof r.id !== 'string' || typeof role !== 'string') return null
  const email = typeof r.email === 'string' ? r.email : ''
  const displayName = (r.displayName ?? r.display_name) as string | undefined
  return {
    id: r.id,
    email,
    displayName: displayName && displayName.trim() ? displayName : (email.split('@')[0] || 'User'),
    role: role as UserRole,
    isActive: Boolean(r.isActive ?? r.is_active ?? true),
    createdAt: String(r.createdAt ?? r.created_at ?? ''),
    lastLoginAt: (r.lastLoginAt ?? r.last_login_at ?? undefined) as string | undefined,
  }
}

function normalizeAuthResponse(data: AuthResponse): AuthResponse {
  const user = normalizeUser(data.user)
  if (!user) throw new Error('Unexpected response from the server: user details missing.')
  return { ...data, user }
}

export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/login', payload)
  const normalised = normalizeAuthResponse(data)
  setAuthToken(data.access_token)
  return normalised
}

export async function registerUser(payload: RegisterPayload): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/register', payload)
  const normalised = normalizeAuthResponse(data)
  setAuthToken(data.access_token)
  return normalised
}

export async function fetchCurrentUser(): Promise<User> {
  const { data } = await apiClient.get('/auth/me')
  const user = normalizeUser(data)
  if (!user) throw new Error('Unexpected response from the server: user details missing.')
  return user
}

export function logoutUser(): void {
  clearAuthToken()
}
