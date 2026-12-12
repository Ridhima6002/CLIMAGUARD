/**
 * CLIMAGUARD API Client
 *
 * Uses RELATIVE paths (/api/v1/...) so all requests go through the
 * Vite dev-server proxy to http://localhost:8000.
 * This avoids CORS issues entirely during development.
 *
 * In production, nginx handles the same proxy role.
 */
import axios from 'axios'

// In development: Vite proxies /api -> http://localhost:8000
// In production:  nginx proxies /api -> backend container
// Never use an absolute URL here — that bypasses the proxy and causes CORS errors.
export const apiClient = axios.create({
  baseURL: '/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

// Inject JWT token from localStorage on every request
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('cg_access_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Normalise error responses to a plain Error with a readable message
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const detail = error.response?.data?.detail
    // FastAPI validation errors return an array
    const message = Array.isArray(detail)
      ? detail.map((d: { msg: string }) => d.msg).join(', ')
      : detail ??
        error.response?.data?.message ??
        error.message ??
        'Network error — is the backend running on port 8000?'
    return Promise.reject(new Error(message))
  }
)

// Auth token helpers
export function setAuthToken(token: string): void {
  localStorage.setItem('cg_access_token', token)
}

export function clearAuthToken(): void {
  localStorage.removeItem('cg_access_token')
}

export function getAuthToken(): string | null {
  return localStorage.getItem('cg_access_token')
}
